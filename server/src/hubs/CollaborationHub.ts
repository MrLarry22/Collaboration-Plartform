import { Server as SocketIOServer, Socket } from 'socket.io';
import { DatabaseService } from '../services/DatabaseService';
import { AzureServiceBusService } from '../services/AzureServiceBusService';
import { AuthService } from '../services/AuthService';

export interface ConnectedUser {
  socketId: string;
  userId: string;
  displayName: string;
  email: string;
  currentRoom?: string;
  joinedAt: Date;
}

export interface RoomInfo {
  id: string;
  name: string;
  memberCount: number;
  members: ConnectedUser[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: 'text' | 'file' | 'image';
  timestamp: Date;
}

export class CollaborationHub {
  private io: SocketIOServer;
  private databaseService: DatabaseService;
  private serviceBusService: AzureServiceBusService;
  private authService: AuthService;
  private connectedUsers: Map<string, ConnectedUser> = new Map();
  private userSockets: Map<string, string> = new Map(); // userId -> socketId

  constructor(
    io: SocketIOServer,
    databaseService: DatabaseService,
    serviceBusService: AzureServiceBusService
  ) {
    this.io = io;
    this.databaseService = databaseService;
    this.serviceBusService = serviceBusService;
    this.authService = new AuthService();
    
    this.setupSocketHandlers();
    this.setupServiceBusSubscriptions();
  }

  private setupSocketHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      console.log(`📱 Client connected: ${socket.id}`);

      // Authentication
      socket.on('authenticate', async (data: { token: string }) => {
        await this.handleAuthentication(socket, data.token);
      });

      // Room management
      socket.on('joinRoom', async (data: { roomId: string }) => {
        await this.handleJoinRoom(socket, data.roomId);
      });

      socket.on('leaveRoom', async (data: { roomId: string }) => {
        await this.handleLeaveRoom(socket, data.roomId);
      });

      socket.on('createRoom', async (data: { name: string; description?: string }) => {
        await this.handleCreateRoom(socket, data);
      });

      // Messaging
      socket.on('sendMessage', async (data: { roomId: string; content: string; messageType?: string }) => {
        await this.handleSendMessage(socket, data);
      });

      socket.on('deleteMessage', async (data: { messageId: string; roomId: string }) => {
        await this.handleDeleteMessage(socket, data);
      });

      // File sharing
      socket.on('fileUploaded', async (data: { roomId: string; fileInfo: any }) => {
        await this.handleFileUploaded(socket, data);
      });

      // Typing indicators
      socket.on('typing', (data: { roomId: string; isTyping: boolean }) => {
        this.handleTyping(socket, data);
      });

      // User presence
      socket.on('updatePresence', (data: { status: 'online' | 'away' | 'busy' }) => {
        this.handlePresenceUpdate(socket, data);
      });

      // Disconnect
      socket.on('disconnect', () => {
        this.handleDisconnect(socket);
      });
    });
  }

  private async setupServiceBusSubscriptions(): Promise<void> {
    // Subscribe to message events from Service Bus
    await this.serviceBusService.subscribeToMessageEvents(async (event) => {
      if (event.type === 'message.sent' && event.roomId) {
        this.io.to(`room-${event.roomId}`).emit('messageReceived', event.data);
      }
    });

    // Subscribe to file events
    await this.serviceBusService.subscribeToFileEvents(async (event) => {
      if (event.type === 'file.uploaded' && event.roomId) {
        this.io.to(`room-${event.roomId}`).emit('fileUploaded', event.data);
      }
    });

    // Subscribe to user activity events
    await this.serviceBusService.subscribeToUserActivityEvents(async (event) => {
      if (event.userId) {
        this.io.emit('userActivity', {
          userId: event.userId,
          activity: event.type,
          data: event.data,
          timestamp: event.timestamp
        });
      }
    });
  }

  private async handleAuthentication(socket: Socket, token: string): Promise<void> {
    try {
      const userProfile = this.authService.validateJwtToken(token);
      
      if (!userProfile) {
        socket.emit('authError', { message: 'Invalid token' });
        socket.disconnect();
        return;
      }

      // Store user connection info
      const connectedUser: ConnectedUser = {
        socketId: socket.id,
        userId: userProfile.id,
        displayName: userProfile.displayName,
        email: userProfile.email,
        joinedAt: new Date()
      };

      this.connectedUsers.set(socket.id, connectedUser);
      this.userSockets.set(userProfile.id, socket.id);

      // Store user data in socket for easy access
      socket.data.user = connectedUser;

      // Notify successful authentication
      socket.emit('authenticated', {
        user: {
          id: userProfile.id,
          displayName: userProfile.displayName,
          email: userProfile.email
        }
      });

      // Publish user activity
      await this.serviceBusService.publishUserActivityEvent(
        userProfile.id,
        'connected',
        { socketId: socket.id }
      );

      console.log(`✅ User authenticated: ${userProfile.displayName} (${socket.id})`);

    } catch (error) {
      console.error('Authentication error:', error);
      socket.emit('authError', { message: 'Authentication failed' });
      socket.disconnect();
    }
  }

  private async handleJoinRoom(socket: Socket, roomId: string): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Join the socket room
      await socket.join(`room-${roomId}`);
      
      // Update user's current room
      user.currentRoom = roomId;
      this.connectedUsers.set(socket.id, user);

      // Get room info and recent messages
      const roomInfo = await this.getRoomInfo(roomId);
      const recentMessages = await this.getRecentMessages(roomId, 50);

      // Send room data to user
      socket.emit('roomJoined', {
        room: roomInfo,
        messages: recentMessages
      });

      // Notify other room members
      socket.to(`room-${roomId}`).emit('userJoined', {
        userId: user.userId,
        displayName: user.displayName,
        timestamp: new Date()
      });

      // Publish user activity
      await this.serviceBusService.publishUserActivityEvent(
        user.userId,
        'joinedRoom',
        { roomId, roomName: roomInfo.name }
      );

      console.log(`👥 ${user.displayName} joined room ${roomId}`);

    } catch (error) {
      console.error('Join room error:', error);
      socket.emit('error', { message: 'Failed to join room' });
    }
  }

  private async handleLeaveRoom(socket: Socket, roomId: string): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) return;

      // Leave the socket room
      await socket.leave(`room-${roomId}`);
      
      // Update user's current room
      user.currentRoom = undefined;
      this.connectedUsers.set(socket.id, user);

      // Notify other room members
      socket.to(`room-${roomId}`).emit('userLeft', {
        userId: user.userId,
        displayName: user.displayName,
        timestamp: new Date()
      });

      // Publish user activity
      await this.serviceBusService.publishUserActivityEvent(
        user.userId,
        'leftRoom',
        { roomId }
      );

      socket.emit('roomLeft', { roomId });
      console.log(`👋 ${user.displayName} left room ${roomId}`);

    } catch (error) {
      console.error('Leave room error:', error);
    }
  }

  private async handleCreateRoom(socket: Socket, data: { name: string; description?: string }): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Create room in database
      const roomId = await this.createRoom(data.name, data.description, user.userId);

      socket.emit('roomCreated', {
        roomId,
        name: data.name,
        description: data.description
      });

      console.log(`🏠 ${user.displayName} created room: ${data.name}`);

    } catch (error) {
      console.error('Create room error:', error);
      socket.emit('error', { message: 'Failed to create room' });
    }
  }

  private async handleSendMessage(socket: Socket, data: { roomId: string; content: string; messageType?: string }): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) {
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      // Save message to database
      const messageId = await this.saveMessage(
        data.roomId,
        user.userId,
        data.content,
        data.messageType || 'text'
      );

      const message: ChatMessage = {
        id: messageId,
        roomId: data.roomId,
        senderId: user.userId,
        senderName: user.displayName,
        content: data.content,
        messageType: (data.messageType as any) || 'text',
        timestamp: new Date()
      };

      // Publish to Service Bus for event-driven processing
      await this.serviceBusService.publishMessageEvent(
        data.roomId,
        user.userId,
        message
      );

      // Emit to room members (including sender)
      this.io.to(`room-${data.roomId}`).emit('messageReceived', message);

      console.log(`💬 Message sent by ${user.displayName} in room ${data.roomId}`);

    } catch (error) {
      console.error('Send message error:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  }

  private async handleDeleteMessage(socket: Socket, data: { messageId: string; roomId: string }): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) return;

      // Mark message as deleted in database
      await this.deleteMessage(data.messageId, user.userId);

      // Notify room members
      this.io.to(`room-${data.roomId}`).emit('messageDeleted', {
        messageId: data.messageId,
        deletedBy: user.userId,
        timestamp: new Date()
      });

    } catch (error) {
      console.error('Delete message error:', error);
    }
  }

  private async handleFileUploaded(socket: Socket, data: { roomId: string; fileInfo: any }): Promise<void> {
    try {
      const user = socket.data.user as ConnectedUser;
      if (!user) return;

      // Publish file event
      await this.serviceBusService.publishFileEvent(
        data.roomId,
        user.userId,
        data.fileInfo
      );

      // Notify room members
      socket.to(`room-${data.roomId}`).emit('fileUploaded', {
        ...data.fileInfo,
        uploadedBy: user.displayName,
        timestamp: new Date()
      });

    } catch (error) {
      console.error('File upload notification error:', error);
    }
  }

  private handleTyping(socket: Socket, data: { roomId: string; isTyping: boolean }): void {
    const user = socket.data.user as ConnectedUser;
    if (!user) return;

    socket.to(`room-${data.roomId}`).emit('userTyping', {
      userId: user.userId,
      displayName: user.displayName,
      isTyping: data.isTyping
    });
  }

  private handlePresenceUpdate(socket: Socket, data: { status: 'online' | 'away' | 'busy' }): void {
    const user = socket.data.user as ConnectedUser;
    if (!user) return;

    this.io.emit('userPresenceUpdate', {
      userId: user.userId,
      status: data.status,
      timestamp: new Date()
    });
  }

  private handleDisconnect(socket: Socket): void {
    const user = this.connectedUsers.get(socket.id);
    
    if (user) {
      // Remove from connected users
      this.connectedUsers.delete(socket.id);
      this.userSockets.delete(user.userId);

      // Notify current room if user was in one
      if (user.currentRoom) {
        socket.to(`room-${user.currentRoom}`).emit('userLeft', {
          userId: user.userId,
          displayName: user.displayName,
          timestamp: new Date()
        });
      }

      // Publish user activity
      this.serviceBusService.publishUserActivityEvent(
        user.userId,
        'disconnected',
        { socketId: socket.id }
      );

      console.log(`📱 User disconnected: ${user.displayName} (${socket.id})`);
    }
  }

  // Database helper methods
  private async getRoomInfo(roomId: string): Promise<RoomInfo> {
    const result = await this.databaseService.executeQuery(`
      SELECT r.Id, r.Name, r.Description, COUNT(rm.UserId) as MemberCount
      FROM Rooms r
      LEFT JOIN RoomMembers rm ON r.Id = rm.RoomId
      WHERE r.Id = @roomId
      GROUP BY r.Id, r.Name, r.Description
    `, { roomId });

    const room = result.recordset[0];
    const connectedMembers = Array.from(this.connectedUsers.values())
      .filter(user => user.currentRoom === roomId);

    return {
      id: room.Id,
      name: room.Name,
      memberCount: room.MemberCount,
      members: connectedMembers
    };
  }

  private async getRecentMessages(roomId: string, limit: number): Promise<ChatMessage[]> {
    const result = await this.databaseService.executeQuery(`
      SELECT TOP (@limit) m.Id, m.Content, m.MessageType, m.CreatedAt,
             u.Id as SenderId, u.DisplayName as SenderName
      FROM Messages m
      JOIN Users u ON m.SenderId = u.Id
      WHERE m.RoomId = @roomId AND m.IsDeleted = 0
      ORDER BY m.CreatedAt DESC
    `, { roomId, limit });

    return result.recordset.reverse().map(row => ({
      id: row.Id,
      roomId: roomId,
      senderId: row.SenderId,
      senderName: row.SenderName,
      content: row.Content,
      messageType: row.MessageType,
      timestamp: row.CreatedAt
    }));
  }

  private async createRoom(name: string, description: string | undefined, createdBy: string): Promise<string> {
    const result = await this.databaseService.executeQuery(`
      INSERT INTO Rooms (Name, Description, CreatedBy)
      OUTPUT INSERTED.Id
      VALUES (@name, @description, @createdBy)
    `, { name, description, createdBy });

    return result.recordset[0].Id;
  }

  private async saveMessage(roomId: string, senderId: string, content: string, messageType: string): Promise<string> {
    const result = await this.databaseService.executeQuery(`
      INSERT INTO Messages (RoomId, SenderId, Content, MessageType)
      OUTPUT INSERTED.Id
      VALUES (@roomId, @senderId, @content, @messageType)
    `, { roomId, senderId, content, messageType });

    return result.recordset[0].Id;
  }

  private async deleteMessage(messageId: string, userId: string): Promise<void> {
    await this.databaseService.executeQuery(`
      UPDATE Messages 
      SET IsDeleted = 1, UpdatedAt = GETUTCDATE()
      WHERE Id = @messageId AND SenderId = @userId
    `, { messageId, userId });
  }

  // Public methods for external access
  public getConnectedUsers(): ConnectedUser[] {
    return Array.from(this.connectedUsers.values());
  }

  public getConnectedUserCount(): number {
    return this.connectedUsers.size;
  }

  public sendToUser(userId: string, event: string, data: any): void {
    const socketId = this.userSockets.get(userId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
    }
  }

  public sendToRoom(roomId: string, event: string, data: any): void {
    this.io.to(`room-${roomId}`).emit(event, data);
  }
}
