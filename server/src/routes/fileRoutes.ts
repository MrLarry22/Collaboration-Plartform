import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { DatabaseService } from '../services/DatabaseService';
import { uploadRateLimitMiddleware } from '../middleware/rateLimitMiddleware';
import { asyncHandler, createError } from '../middleware/errorHandler';

const router = Router();
const databaseService = new DatabaseService();

// Apply upload rate limiting
router.use(uploadRateLimitMiddleware);

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const roomId = req.body.roomId || 'general';
    const roomDir = path.join(uploadsDir, roomId);
    
    if (!fs.existsSync(roomDir)) {
      fs.mkdirSync(roomDir, { recursive: true });
    }
    
    cb(null, roomDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

// File filter for security
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  // Allowed file types
  const allowedMimes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
    'application/zip',
    'application/x-zip-compressed',
    'application/json'
  ];

  // Check file type
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('File type not allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit
    files: 5 // Maximum 5 files per request
  }
});

// Upload files
router.post('/upload', upload.array('files', 5), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { roomId } = req.body;
  const userId = req.user?.id;
  const files = req.files as Express.Multer.File[];

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  if (!roomId) {
    throw createError('Room ID is required', 400);
  }

  if (!files || files.length === 0) {
    throw createError('No files uploaded', 400);
  }

  // Verify user has access to the room
  const hasAccess = await verifyRoomAccess(roomId, userId);
  if (!hasAccess) {
    throw createError('Access denied to this room', 403);
  }

  try {
    const uploadedFiles = [];

    for (const file of files) {
      // Save file info to database
      const result = await databaseService.executeQuery(`
        INSERT INTO Files (RoomId, UploadedBy, FileName, FileSize, FileType, FilePath)
        OUTPUT INSERTED.Id, INSERTED.CreatedAt
        VALUES (@roomId, @userId, @fileName, @fileSize, @fileType, @filePath)
      `, {
        roomId,
        userId,
        fileName: file.originalname,
        fileSize: file.size,
        fileType: file.mimetype,
        filePath: file.path
      });

      const fileRecord = result.recordset[0];

      uploadedFiles.push({
        id: fileRecord.Id,
        fileName: file.originalname,
        fileSize: file.size,
        fileType: file.mimetype,
        uploadedAt: fileRecord.CreatedAt,
        downloadUrl: `/api/files/download/${fileRecord.Id}`
      });
    }

    res.status(201).json({
      success: true,
      data: uploadedFiles,
      message: `${uploadedFiles.length} file(s) uploaded successfully`
    });
  } catch (error) {
    // Clean up uploaded files if database save fails
    files.forEach(file => {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    });
    throw createError('Failed to upload files', 500);
  }
}));

// Download file
router.get('/download/:fileId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { fileId } = req.params;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  try {
    // Get file info from database
    const result = await databaseService.executeQuery(`
      SELECT f.*, u.DisplayName as UploaderName
      FROM Files f
      JOIN Users u ON f.UploadedBy = u.Id
      WHERE f.Id = @fileId AND f.IsDeleted = 0
    `, { fileId });

    if (result.recordset.length === 0) {
      throw createError('File not found', 404);
    }

    const file = result.recordset[0];

    // Verify user has access to the room
    const hasAccess = await verifyRoomAccess(file.RoomId, userId);
    if (!hasAccess) {
      throw createError('Access denied to this file', 403);
    }

    // Check if file exists on disk
    if (!fs.existsSync(file.FilePath)) {
      throw createError('File not found on server', 404);
    }

    // Set appropriate headers
    res.setHeader('Content-Disposition', `attachment; filename="${file.FileName}"`);
    res.setHeader('Content-Type', file.FileType);
    res.setHeader('Content-Length', file.FileSize);

    // Stream the file
    const fileStream = fs.createReadStream(file.FilePath);
    fileStream.pipe(res);
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to download file', 500);
  }
}));

// Get files for a room
router.get('/room/:roomId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { roomId } = req.params;
  const { page = 1, limit = 20 } = req.query;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  // Verify user has access to the room
  const hasAccess = await verifyRoomAccess(roomId, userId);
  if (!hasAccess) {
    throw createError('Access denied to this room', 403);
  }

  const offset = (Number(page) - 1) * Number(limit);

  try {
    const result = await databaseService.executeQuery(`
      SELECT 
        f.Id,
        f.FileName,
        f.FileSize,
        f.FileType,
        f.CreatedAt,
        u.DisplayName as UploaderName,
        u.Id as UploaderId
      FROM Files f
      JOIN Users u ON f.UploadedBy = u.Id
      WHERE f.RoomId = @roomId AND f.IsDeleted = 0
      ORDER BY f.CreatedAt DESC
      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY
    `, { roomId, offset, limit: Number(limit) });

    // Get total count
    const countResult = await databaseService.executeQuery(`
      SELECT COUNT(*) as Total
      FROM Files
      WHERE RoomId = @roomId AND IsDeleted = 0
    `, { roomId });

    const total = countResult.recordset[0].Total;
    const files = result.recordset.map(file => ({
      ...file,
      downloadUrl: `/api/files/download/${file.Id}`,
      fileSize: formatFileSize(file.FileSize)
    }));

    res.json({
      success: true,
      data: {
        files,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (error) {
    throw createError('Failed to fetch files', 500);
  }
}));

// Delete file
router.delete('/:fileId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { fileId } = req.params;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  try {
    // Get file info
    const result = await databaseService.executeQuery(`
      SELECT UploadedBy, FilePath, RoomId
      FROM Files
      WHERE Id = @fileId AND IsDeleted = 0
    `, { fileId });

    if (result.recordset.length === 0) {
      throw createError('File not found', 404);
    }

    const file = result.recordset[0];

    // Check if user owns the file or has admin access to the room
    if (file.UploadedBy !== userId) {
      const hasAccess = await verifyRoomAccess(file.RoomId, userId);
      if (!hasAccess) {
        throw createError('You can only delete your own files', 403);
      }
    }

    // Mark file as deleted in database
    await databaseService.executeQuery(`
      UPDATE Files
      SET IsDeleted = 1
      WHERE Id = @fileId
    `, { fileId });

    // Optionally delete the physical file
    if (fs.existsSync(file.FilePath)) {
      fs.unlinkSync(file.FilePath);
    }

    res.json({
      success: true,
      message: 'File deleted successfully'
    });
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to delete file', 500);
  }
}));

// Get file info
router.get('/:fileId/info', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { fileId } = req.params;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  try {
    const result = await databaseService.executeQuery(`
      SELECT 
        f.Id,
        f.FileName,
        f.FileSize,
        f.FileType,
        f.CreatedAt,
        f.RoomId,
        u.DisplayName as UploaderName,
        u.Id as UploaderId
      FROM Files f
      JOIN Users u ON f.UploadedBy = u.Id
      WHERE f.Id = @fileId AND f.IsDeleted = 0
    `, { fileId });

    if (result.recordset.length === 0) {
      throw createError('File not found', 404);
    }

    const file = result.recordset[0];

    // Verify user has access to the room
    const hasAccess = await verifyRoomAccess(file.RoomId, userId);
    if (!hasAccess) {
      throw createError('Access denied to this file', 403);
    }

    res.json({
      success: true,
      data: {
        ...file,
        fileSize: formatFileSize(file.FileSize),
        downloadUrl: `/api/files/download/${file.Id}`
      }
    });
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to fetch file info', 500);
  }
}));

// Helper function to verify room access
async function verifyRoomAccess(roomId: string, userId: string): Promise<boolean> {
  try {
    const result = await databaseService.executeQuery(`
      SELECT 1
      FROM RoomMembers rm
      JOIN Rooms r ON rm.RoomId = r.Id
      WHERE rm.RoomId = @roomId AND rm.UserId = @userId
      UNION
      SELECT 1
      FROM Rooms r
      WHERE r.Id = @roomId AND r.CreatedBy = @userId AND r.IsPrivate = 0
    `, { roomId, userId });

    return result.recordset.length > 0;
  } catch (error) {
    console.error('Error verifying room access:', error);
    return false;
  }
}

// Helper function to format file size
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export { router as fileRoutes };
