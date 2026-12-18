# ============================================
# STAGE 1: Build Stage
# ============================================
FROM node:22-alpine AS builder

# Set working directory
WORKDIR /app

# Install pnpm globally
RUN npm install -g pnpm

# Copy workspace and lock files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/
COPY patches/ ./patches/

# Install dependencies using workspace filter
RUN pnpm install --filter kyreqo-frontend... --no-frozen-lockfile

# Copy frontend source code
COPY frontend/ ./frontend/

# Build the Vite application
RUN pnpm --filter kyreqo-frontend build


# ============================================
# STAGE 2: Production Stage (Nginx)
# ============================================
FROM nginx:alpine AS production

RUN apk update && apk upgrade --no-cache && apk add --no-cache "expat>=2.10.0-r0" "busybox>=1.37.0-r35" "busybox-binsh>=1.37.0-r35" "ssl_client>=1.37.0-r35"

# Copy the built files from builder stage
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

# Copy custom nginx configuration
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]