<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

# Copilot Instructions for Real-Time Collaboration Platform

## Project Overview
This is a Real-Time Collaboration Platform built with TypeScript, SignalR, Azure Service Bus, SQL Server, and Docker. The platform supports real-time messaging, file sharing, and can handle 200+ concurrent users with sub-second message delivery.

## Key Technologies and Patterns
- **Frontend**: React with TypeScript, modern design patterns, responsive UI
- **Backend**: Node.js with Express and TypeScript
- **Real-time Communication**: SignalR for WebSocket communication
- **Message Processing**: Azure Service Bus for event-driven architecture
- **Database**: SQL Server with proper connection pooling
- **Authentication**: Azure Active Directory integration
- **Containerization**: Docker for deployment
- **Cloud**: Azure Container Instances

## Code Style Guidelines
- Use TypeScript for all code with strict type checking
- Follow functional programming patterns where appropriate
- Use async/await for asynchronous operations
- Implement proper error handling and logging
- Use dependency injection for services
- Follow SOLID principles
- Write comprehensive unit tests

## Architecture Guidelines
- Implement event-driven architecture using Azure Service Bus
- Use SignalR hubs for real-time communication
- Separate business logic into service layers
- Use middleware for cross-cutting concerns (auth, logging, error handling)
- Implement proper data validation and sanitization
- Use connection pooling for database operations

## Security Considerations
- Always validate user input and sanitize data
- Implement proper authentication and authorization
- Use HTTPS and secure headers
- Validate file uploads and implement size limits
- Log security events for monitoring

## Performance Guidelines
- Optimize for 200+ concurrent users
- Implement caching strategies where appropriate
- Use database indexes and query optimization
- Implement rate limiting for API endpoints
- Monitor and optimize SignalR connection handling

## File Organization
- Keep related functionality together in modules
- Use barrel exports for clean imports
- Separate types into dedicated files
- Organize components by feature, not by type
- Keep configuration in environment variables

## Testing Guidelines
- Write unit tests for all business logic
- Test SignalR hub methods and connections
- Mock external dependencies (Azure services)
- Test error scenarios and edge cases
- Maintain good test coverage
