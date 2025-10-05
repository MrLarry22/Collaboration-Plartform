# Multi-stage build for Node.js application
FROM node:18-alpine AS base

# Install dependencies for all stages
RUN apk add --no-cache dumb-init

# Create app directory
WORKDIR /usr/src/app
RUN chown node:node /usr/src/app
USER node

# Copy package files
COPY --chown=node:node package*.json ./

#########################################
# Dependencies stage
#########################################
FROM base AS dependencies

# Install all dependencies
RUN npm ci --only=production && npm cache clean --force

#########################################
# Build stage
#########################################
FROM base AS build

# Install all dependencies (including dev dependencies)
RUN npm ci

# Copy source code
COPY --chown=node:node . .

# Build the server
RUN npm run build:server

# Build the client
RUN npm run build:client

#########################################
# Production stage
#########################################
FROM base AS production

# Copy production dependencies
COPY --from=dependencies --chown=node:node /usr/src/app/node_modules ./node_modules

# Copy built application
COPY --from=build --chown=node:node /usr/src/app/dist ./dist
COPY --from=build --chown=node:node /usr/src/app/client/build ./client/build

# Copy package.json for metadata
COPY --chown=node:node package*.json ./

# Create uploads directory
RUN mkdir -p uploads && chown node:node uploads

# Expose ports
EXPOSE 3000 5000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node dist/server/healthcheck.js || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["npm", "start"]
