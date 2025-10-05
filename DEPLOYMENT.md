# Real-Time Collaboration Platform

## 🚀 Quick Start Guide

This project is a comprehensive real-time collaboration platform featuring messaging, file sharing, and event-driven architecture. Follow these steps to get it running locally or deploy to the cloud.

### Prerequisites
- Node.js 18+
- SQL Server (or Docker)
- Azure subscription (for production features)
- Git

### 1. Clone and Setup
```bash
git clone <your-repo-url>
cd real-time-collaboration-platform
npm run install:all
```

### 2. Environment Configuration
```bash
cp .env.example .env
# Edit .env with your database and Azure credentials
```

### 3. Database Setup
- Start SQL Server (locally or via Docker)
- The application will create tables automatically on first run

### 4. Development Mode
```bash
npm run dev
```
This starts both frontend (React) and backend (Node.js) in development mode.

### 5. Production Deployment

#### Docker Deployment
```bash
docker-compose up -d
```

#### Azure Container Instances
```bash
# Build and push to Azure Container Registry
az acr build --registry myregistry --image collaboration-platform .

# Deploy to Azure Container Instances
az container create --resource-group myResourceGroup \
  --name collaboration-platform \
  --image myregistry.azurecr.io/collaboration-platform:latest
```

## 🏗️ Architecture Overview

- **Frontend**: React + TypeScript + Material-UI
- **Backend**: Node.js + Express + TypeScript
- **Real-time**: SignalR for WebSocket communication
- **Database**: SQL Server with connection pooling
- **Message Queue**: Azure Service Bus for event processing
- **Authentication**: Azure Active Directory integration
- **Deployment**: Docker + Azure Container Instances

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/demo-login` - Demo login (development)
- `GET /api/auth/profile` - Get user profile
- `POST /api/auth/logout` - Logout user

### Message Endpoints
- `GET /api/messages/room/:roomId` - Get room messages
- `POST /api/messages` - Send message
- `PUT /api/messages/:id` - Update message
- `DELETE /api/messages/:id` - Delete message

### File Endpoints
- `POST /api/files/upload` - Upload files
- `GET /api/files/download/:id` - Download file
- `GET /api/files/room/:roomId` - Get room files
- `DELETE /api/files/:id` - Delete file

## 🔧 Development

### Available Scripts
- `npm run dev` - Start development servers
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm test` - Run tests
- `npm run lint` - Lint code

### Project Structure
```
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── contexts/       # React contexts
│   │   ├── pages/          # Page components
│   │   └── services/       # API services
├── server/                 # Node.js backend
│   ├── src/
│   │   ├── hubs/          # SignalR hubs
│   │   ├── middleware/    # Express middleware
│   │   ├── routes/        # API routes
│   │   └── services/      # Business services
├── docker-compose.yml     # Docker services
├── Dockerfile            # Container definition
└── nginx.conf           # Load balancer config
```

## 🔒 Security Features

- JWT token authentication
- Rate limiting on API endpoints
- File upload validation
- CORS protection
- Security headers via Helmet
- Input sanitization

## 📊 Performance Features

- Supports 200+ concurrent users
- Connection pooling for database
- Event-driven architecture with Azure Service Bus
- Optimized SignalR connections
- Load balancing with Nginx
- Horizontal scaling support

## 🚀 Deployment Options

### 1. Local Development
```bash
npm run dev
```

### 2. Docker
```bash
docker-compose up
```

### 3. Azure Container Instances
```bash
az container create --resource-group myRG \
  --name collaboration-platform \
  --image myregistry.azurecr.io/collaboration-platform
```

### 4. Azure App Service
Deploy directly to Azure App Service with GitHub Actions.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support, email support@example.com or create an issue in this repository.

---

**Built with ❤️ using TypeScript, SignalR, Azure Service Bus, and SQL Server**
