import { ConfidentialClientApplication, AuthenticationResult } from '@azure/msal-node';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  profilePicture?: string;
}

export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  authority: string;
}

export class AuthService {
  private msalInstance: ConfidentialClientApplication;
  private config: AuthConfig;

  constructor() {
    this.config = {
      clientId: process.env.AZURE_CLIENT_ID || '',
      clientSecret: process.env.AZURE_CLIENT_SECRET || '',
      tenantId: process.env.AZURE_TENANT_ID || '',
      authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID || 'common'}`
    };

    // Initialize MSAL instance
    this.msalInstance = new ConfidentialClientApplication({
      auth: {
        clientId: this.config.clientId,
        clientSecret: this.config.clientSecret,
        authority: this.config.authority
      }
    });
  }

  async validateToken(accessToken: string): Promise<UserProfile | null> {
    try {
      // In a real implementation, you would validate the token against Azure AD
      // For now, we'll simulate token validation
      
      if (!accessToken || accessToken === 'invalid') {
        return null;
      }

      // Simulate token validation and user info extraction
      // In production, use Microsoft Graph API to get user details
      const userProfile: UserProfile = {
        id: 'user-' + Date.now(), // In reality, this would come from the token
        email: 'user@example.com',
        displayName: 'Demo User',
        profilePicture: undefined
      };

      return userProfile;
    } catch (error) {
      console.error('Error validating token:', error);
      return null;
    }
  }

  async getUserProfile(accessToken: string): Promise<UserProfile | null> {
    try {
      // In production, this would call Microsoft Graph API
      // https://graph.microsoft.com/v1.0/me
      
      const userProfile = await this.validateToken(accessToken);
      return userProfile;
    } catch (error) {
      console.error('Error fetching user profile:', error);
      return null;
    }
  }

  async getAuthUrl(redirectUri: string, scopes: string[] = ['User.Read']): Promise<string> {
    try {
      const authCodeUrlParameters = {
        scopes: scopes,
        redirectUri: redirectUri,
      };

      const authUrl = await this.msalInstance.getAuthCodeUrl(authCodeUrlParameters);
      return authUrl;
    } catch (error) {
      console.error('Error generating auth URL:', error);
      throw error;
    }
  }

  async exchangeCodeForToken(
    code: string, 
    redirectUri: string, 
    scopes: string[] = ['User.Read']
  ): Promise<AuthenticationResult> {
    try {
      const tokenRequest = {
        code: code,
        scopes: scopes,
        redirectUri: redirectUri,
      };

      const response = await this.msalInstance.acquireTokenByCode(tokenRequest);
      return response;
    } catch (error) {
      console.error('Error exchanging code for token:', error);
      throw error;
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthenticationResult> {
    try {
      const refreshTokenRequest = {
        refreshToken: refreshToken,
        scopes: ['User.Read'],
      };

      const response = await this.msalInstance.acquireTokenByRefreshToken(refreshTokenRequest);
      return response;
    } catch (error) {
      console.error('Error refreshing token:', error);
      throw error;
    }
  }

  generateJwtToken(userProfile: UserProfile): string {
    // In production, use a proper JWT library like jsonwebtoken
    // For now, we'll create a simple token
    const payload = {
      userId: userProfile.id,
      email: userProfile.email,
      displayName: userProfile.displayName,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24) // 24 hours
    };

    // In production, sign this with a secret key
    return Buffer.from(JSON.stringify(payload)).toString('base64');
  }

  validateJwtToken(token: string): UserProfile | null {
    try {
      // In production, verify the signature
      const payload = JSON.parse(Buffer.from(token, 'base64').toString());
      
      // Check expiration
      if (payload.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      return {
        id: payload.userId,
        email: payload.email,
        displayName: payload.displayName,
        profilePicture: payload.profilePicture
      };
    } catch (error) {
      console.error('Error validating JWT token:', error);
      return null;
    }
  }

  // Demo method for development - remove in production
  createDemoToken(): string {
    const demoUser: UserProfile = {
      id: 'demo-user-' + Math.random().toString(36).substr(2, 9),
      email: 'demo@example.com',
      displayName: 'Demo User'
    };

    return this.generateJwtToken(demoUser);
  }
}
