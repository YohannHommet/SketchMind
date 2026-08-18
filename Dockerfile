# Stage 1: Build Frontend and Server Bundle
FROM node:20-alpine AS builder

WORKDIR /app

# Install all dependencies (including devDependencies required for build)
COPY package*.json ./
RUN npm ci

# Copy source code and build project (Vite client + esbuild bundled server)
COPY . .
RUN npm run build

# Stage 2: Production Runtime
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Install only production runtime dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled distribution artifacts from builder stage
COPY --from=builder /app/dist ./dist

# Expose port 3000
EXPOSE 3000

# Run compiled CommonJS server
CMD ["node", "dist/server.cjs"]
