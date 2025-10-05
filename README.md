# Real-Time Collaboration Platform

A modern real-time collaboration platform built with TypeScript, SignalR, Azure Service Bus, and SQL Server. Features real-time messaging, file sharing, and seamless user authentication.

## 🚀 Features

- **Real-time Messaging**: Instant messaging with SignalR WebSocket communication
- **File Sharing**: Secure file upload and sharing capabilities
- **Event-driven Architecture**: Scalable message processing with Azure Service Bus
- **User Authentication**: Azure Active Directory integration
- **Responsive Design**: Modern TypeScript frontend with responsive UI
- **High Performance**: Supports 200+ concurrent users with sub-second message delivery
- **Containerized**: Docker support for easy deployment
- **Cloud Ready**: Azure Container Instances deployment

## 🛠️ Technologies

- **Frontend**: TypeScript, React, Modern CSS
- **Backend**: Node.js, Express, SignalR
- **Database**: SQL Server
- **Message Queue**: Azure Service Bus
- **Authentication**: Azure Active Directory
- **Containerization**: Docker
- **Cloud**: Azure Container Instances

## 📋 Prerequisites

- Node.js (v18 or higher)
- SQL Server instance
- Azure subscription with Service Bus namespace
- Azure Active Directory app registration
- Docker (for containerization)

## 🔧 Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd real-time-collaboration-platform
   ```

2. **Install dependencies**
   ```bash
   npm run install:all
   ```

3. **Environment setup**
   Copy `.env.example` to `.env` and configure:
   ```env
   # Server Configuration
   PORT=5000
   NODE_ENV=development
   
   # Database
   DB_SERVER=your-sql-server
   DB_NAME=collaboration_db
   DB_USER=your-username
   DB_PASSWORD=your-password
   
   # Azure Service Bus
   SERVICE_BUS_CONNECTION_STRING=your-connection-string
   
   # Azure AD
   AZURE_CLIENT_ID=your-client-id
   AZURE_CLIENT_SECRET=your-client-secret
   AZURE_TENANT_ID=your-tenant-id
   ```

4. **Database setup**
   ```bash
   npm run db:migrate
   ```

## 🚀 Running the Application

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

### Docker
```bash
npm run docker:build
npm run docker:run
```

## 📁 Project Structure

```
├── client/                 # React TypeScript frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── services/       # API and SignalR services
│   │   ├── types/          # TypeScript type definitions
│   │   └── utils/          # Utility functions
├── server/                 # Node.js TypeScript backend
│   ├── src/
│   │   ├── controllers/    # Route controllers
│   │   ├── hubs/          # SignalR hubs
│   │   ├── models/        # Data models
│   │   ├── services/      # Business logic services
│   │   └── middleware/    # Express middleware
├── docker/                # Docker configuration
├── docs/                  # Documentation
└── infrastructure/        # Azure deployment scripts
```

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile

### Messages
- `GET /api/messages` - Get message history
- `POST /api/messages` - Send message
- `DELETE /api/messages/:id` - Delete message

### Files
- `POST /api/files/upload` - Upload file
- `GET /api/files/:id` - Download file
- `DELETE /api/files/:id` - Delete file

### Real-time Events (SignalR)
- `JoinRoom` - Join collaboration room
- `LeaveRoom` - Leave collaboration room
- `SendMessage` - Send real-time message
- `FileUploaded` - File upload notification

## 🧪 Testing

```bash
npm test
```

## 📊 Performance

- Supports 200+ concurrent users
- Sub-second message delivery
- Optimized for Azure cloud deployment
- Event-driven architecture for scalability

## 🔒 Security

- Azure Active Directory authentication
- JWT token validation
- File upload validation
- CORS protection
- Helmet security headers

## 🚀 Deployment

### Azure Container Instances
```bash
az container create --resource-group myResourceGroup \
  --name collaboration-platform \
  --image collaboration-platform:latest \
  --ports 3000 5000
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 📞 Support

For support, email your-email@example.com or create an issue in this repository.
