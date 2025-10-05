import { Router, Request, Response } from 'express';
import { AuthService } from '../services/AuthService';
import { DatabaseService } from '../services/DatabaseService';
import { authRateLimitMiddleware } from '../middleware/rateLimitMiddleware';
import { asyncHandler, createError } from '../middleware/errorHandler';

const router = Router();
const authService = new AuthService();
const databaseService = new DatabaseService();

// Apply rate limiting to auth routes
router.use(authRateLimitMiddleware);

// Azure AD OAuth login
router.get('/login', asyncHandler(async (req: Request, res: Response) => {
  try {
    const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/callback`;
    const authUrl = await authService.getAuthUrl(redirectUri);
    
    res.json({
      success: true,
      authUrl,
      message: 'Redirect to this URL for authentication'
    });
  } catch (error) {
    throw createError('Failed to generate authentication URL', 500);
  }
}));

// OAuth callback handler
router.get('/callback', asyncHandler(async (req: Request, res: Response) => {
  const { code, error } = req.query;

  if (error) {
    throw createError(`Authentication failed: ${error}`, 400);
  }

  if (!code) {
    throw createError('Authorization code not provided', 400);
  }

  try {
    const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/callback`;
    const tokenResponse = await authService.exchangeCodeForToken(
      code as string,
      redirectUri
    );

    // Get user profile from token
    const userProfile = await authService.getUserProfile(tokenResponse.accessToken);
    
    if (!userProfile) {
      throw createError('Failed to get user profile', 400);
    }

    // Store/update user in database
    await storeOrUpdateUser(userProfile);

    // Generate JWT token for the application
    const jwtToken = authService.generateJwtToken(userProfile);

    res.json({
      success: true,
      token: jwtToken,
      user: {
        id: userProfile.id,
        email: userProfile.email,
        displayName: userProfile.displayName,
        profilePicture: userProfile.profilePicture
      }
    });
  } catch (error) {
    throw createError('Token exchange failed', 500);
  }
}));

// Demo login for development (remove in production)
router.post('/demo-login', asyncHandler(async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    throw createError('Demo login not available in production', 403);
  }

  const { email, displayName } = req.body;

  if (!email || !displayName) {
    throw createError('Email and display name are required', 400);
  }

  // Create demo user profile
  const demoUser = {
    id: `demo-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    email,
    displayName,
    profilePicture: undefined
  };

  // Store demo user in database
  await storeOrUpdateUser(demoUser);

  // Generate JWT token
  const token = authService.generateJwtToken(demoUser);

  res.json({
    success: true,
    token,
    user: demoUser,
    message: 'Demo login successful'
  });
}));

// Get current user profile
router.get('/profile', asyncHandler(async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw createError('Access token is required', 401);
  }

  const token = authHeader.substring(7);
  const userProfile = authService.validateJwtToken(token);

  if (!userProfile) {
    throw createError('Invalid or expired token', 401);
  }

  res.json({
    success: true,
    user: userProfile
  });
}));

// Logout (invalidate token)
router.post('/logout', asyncHandler(async (req: Request, res: Response) => {
  // In a production app, you might want to maintain a blacklist of tokens
  // For now, we'll just return success since JWT tokens are stateless
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
}));

// Refresh token
router.post('/refresh', asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw createError('Refresh token is required', 400);
  }

  try {
    const tokenResponse = await authService.refreshToken(refreshToken);
    const userProfile = await authService.getUserProfile(tokenResponse.accessToken);
    
    if (!userProfile) {
      throw createError('Failed to get user profile', 400);
    }

    const newJwtToken = authService.generateJwtToken(userProfile);

    res.json({
      success: true,
      token: newJwtToken,
      user: userProfile
    });
  } catch (error) {
    throw createError('Token refresh failed', 401);
  }
}));

// Helper function to store or update user in database
async function storeOrUpdateUser(userProfile: any): Promise<void> {
  try {
    const pool = await databaseService.getPool();
    const request = pool.request();

    // Check if user exists
    const existingUser = await request
      .input('azureAdId', userProfile.id)
      .query('SELECT Id FROM Users WHERE AzureAdId = @azureAdId');

    if (existingUser.recordset.length === 0) {
      // Create new user
      await request
        .input('azureAdId', userProfile.id)
        .input('email', userProfile.email)
        .input('displayName', userProfile.displayName)
        .input('profilePicture', userProfile.profilePicture)
        .query(`
          INSERT INTO Users (AzureAdId, Email, DisplayName, ProfilePicture)
          VALUES (@azureAdId, @email, @displayName, @profilePicture)
        `);
    } else {
      // Update existing user
      await request
        .input('azureAdId', userProfile.id)
        .input('email', userProfile.email)
        .input('displayName', userProfile.displayName)
        .input('profilePicture', userProfile.profilePicture)
        .query(`
          UPDATE Users 
          SET Email = @email, DisplayName = @displayName, ProfilePicture = @profilePicture, UpdatedAt = GETUTCDATE()
          WHERE AzureAdId = @azureAdId
        `);
    }
  } catch (error) {
    console.error('Error storing/updating user:', error);
    throw error;
  }
}

export { router as authRoutes };
