import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import dotenv from 'dotenv';
import { DatabaseService } from './services/DatabaseService';
import { AzureServiceBusService } from './services/AzureServiceBusService';
import { AuthService } from './services/AuthService';
import { CollaborationHub } from './hubs/CollaborationHub';
import { authRoutes } from './routes/authRoutes';
import { messageRoutes } from './routes/messageRoutes';
import { fileRoutes } from './routes/fileRoutes';
import { errorHandler } from './middleware/errorHandler';
import { authMiddleware } from './middleware/authMiddleware';
import { rateLimitMiddleware } from './middleware/rateLimitMiddleware';

// Load environment variables
dotenv.config();

const app = express();
const httpServer = createServer(app);

// Socket.IO setup for real-time communication
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Initialize services
const databaseService = new DatabaseService();
const serviceBusService = new AzureServiceBusService();
const authService = new AuthService();

// Middleware
app.use(helmet()); // Security headers
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(rateLimitMiddleware);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/messages', authMiddleware, messageRoutes);
app.use('/api/files', authMiddleware, fileRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// SignalR Hub setup
const collaborationHub = new CollaborationHub(io, databaseService, serviceBusService);

// Error handling
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Initialize database connection
    await databaseService.initialize();
    console.log('✅ Database connected successfully');

    // Initialize Azure Service Bus
    await serviceBusService.initialize();
    console.log('✅ Azure Service Bus connected successfully');

    // Start HTTP server
    httpServer.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔗 API: http://localhost:${PORT}/api`);
      console.log(`⚡ WebSocket: http://localhost:${PORT}`);
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('🔄 SIGTERM received, shutting down gracefully...');
  
  httpServer.close(async () => {
    await databaseService.close();
    await serviceBusService.close();
    console.log('✅ Server shut down successfully');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  console.log('🔄 SIGINT received, shutting down gracefully...');
  
  httpServer.close(async () => {
    await databaseService.close();
    await serviceBusService.close();
    console.log('✅ Server shut down successfully');
    process.exit(0);
  });
});

// Start the server
startServer();

export { app, io };
