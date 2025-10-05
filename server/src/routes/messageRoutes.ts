import { Router, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { DatabaseService } from '../services/DatabaseService';
import { asyncHandler, createError } from '../middleware/errorHandler';

const router = Router();
const databaseService = new DatabaseService();

// Get messages for a room
router.get('/room/:roomId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { roomId } = req.params;
  const { page = 1, limit = 50 } = req.query;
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
        m.Id,
        m.Content,
        m.MessageType,
        m.CreatedAt,
        m.UpdatedAt,
        u.Id as SenderId,
        u.DisplayName as SenderName,
        u.ProfilePicture as SenderAvatar
      FROM Messages m
      JOIN Users u ON m.SenderId = u.Id
      WHERE m.RoomId = @roomId AND m.IsDeleted = 0
      ORDER BY m.CreatedAt DESC
      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY
    `, { roomId, offset, limit: Number(limit) });

    // Get total count
    const countResult = await databaseService.executeQuery(`
      SELECT COUNT(*) as Total
      FROM Messages
      WHERE RoomId = @roomId AND IsDeleted = 0
    `, { roomId });

    const total = countResult.recordset[0].Total;
    const messages = result.recordset.reverse(); // Reverse to show oldest first

    res.json({
      success: true,
      data: {
        messages,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (error) {
    throw createError('Failed to fetch messages', 500);
  }
}));

// Send a message
router.post('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { roomId, content, messageType = 'text' } = req.body;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  if (!roomId || !content) {
    throw createError('Room ID and content are required', 400);
  }

  if (content.length > 10000) {
    throw createError('Message content too long', 400);
  }

  // Verify user has access to the room
  const hasAccess = await verifyRoomAccess(roomId, userId);
  if (!hasAccess) {
    throw createError('Access denied to this room', 403);
  }

  try {
    const result = await databaseService.executeQuery(`
      INSERT INTO Messages (RoomId, SenderId, Content, MessageType)
      OUTPUT INSERTED.Id, INSERTED.CreatedAt
      VALUES (@roomId, @userId, @content, @messageType)
    `, { roomId, userId, content, messageType });

    const newMessage = result.recordset[0];

    // Get sender info
    const senderResult = await databaseService.executeQuery(`
      SELECT DisplayName, ProfilePicture
      FROM Users
      WHERE Id = @userId
    `, { userId });

    const sender = senderResult.recordset[0];

    const messageResponse = {
      id: newMessage.Id,
      roomId,
      senderId: userId,
      senderName: sender.DisplayName,
      senderAvatar: sender.ProfilePicture,
      content,
      messageType,
      timestamp: newMessage.CreatedAt
    };

    res.status(201).json({
      success: true,
      data: messageResponse,
      message: 'Message sent successfully'
    });
  } catch (error) {
    throw createError('Failed to send message', 500);
  }
}));

// Update a message
router.put('/:messageId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { messageId } = req.params;
  const { content } = req.body;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  if (!content) {
    throw createError('Content is required', 400);
  }

  if (content.length > 10000) {
    throw createError('Message content too long', 400);
  }

  try {
    // Verify user owns the message
    const messageResult = await databaseService.executeQuery(`
      SELECT SenderId, RoomId
      FROM Messages
      WHERE Id = @messageId AND IsDeleted = 0
    `, { messageId });

    if (messageResult.recordset.length === 0) {
      throw createError('Message not found', 404);
    }

    const message = messageResult.recordset[0];
    if (message.SenderId !== userId) {
      throw createError('You can only edit your own messages', 403);
    }

    // Update the message
    await databaseService.executeQuery(`
      UPDATE Messages
      SET Content = @content, UpdatedAt = GETUTCDATE()
      WHERE Id = @messageId
    `, { messageId, content });

    res.json({
      success: true,
      message: 'Message updated successfully'
    });
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to update message', 500);
  }
}));

// Delete a message
router.delete('/:messageId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { messageId } = req.params;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  try {
    // Verify user owns the message
    const messageResult = await databaseService.executeQuery(`
      SELECT SenderId, RoomId
      FROM Messages
      WHERE Id = @messageId AND IsDeleted = 0
    `, { messageId });

    if (messageResult.recordset.length === 0) {
      throw createError('Message not found', 404);
    }

    const message = messageResult.recordset[0];
    if (message.SenderId !== userId) {
      throw createError('You can only delete your own messages', 403);
    }

    // Mark message as deleted
    await databaseService.executeQuery(`
      UPDATE Messages
      SET IsDeleted = 1, UpdatedAt = GETUTCDATE()
      WHERE Id = @messageId
    `, { messageId });

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to delete message', 500);
  }
}));

// Get message by ID
router.get('/:messageId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { messageId } = req.params;
  const userId = req.user?.id;

  if (!userId) {
    throw createError('User not authenticated', 401);
  }

  try {
    const result = await databaseService.executeQuery(`
      SELECT 
        m.Id,
        m.RoomId,
        m.Content,
        m.MessageType,
        m.CreatedAt,
        m.UpdatedAt,
        u.Id as SenderId,
        u.DisplayName as SenderName,
        u.ProfilePicture as SenderAvatar
      FROM Messages m
      JOIN Users u ON m.SenderId = u.Id
      WHERE m.Id = @messageId AND m.IsDeleted = 0
    `, { messageId });

    if (result.recordset.length === 0) {
      throw createError('Message not found', 404);
    }

    const message = result.recordset[0];

    // Verify user has access to the room
    const hasAccess = await verifyRoomAccess(message.RoomId, userId);
    if (!hasAccess) {
      throw createError('Access denied to this message', 403);
    }

    res.json({
      success: true,
      data: message
    });
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createError('Failed to fetch message', 500);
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

export { router as messageRoutes };
