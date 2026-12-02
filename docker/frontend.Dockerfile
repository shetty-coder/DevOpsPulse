# Stage 1: Build React + Vite frontend
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

RUN npm ci --workspace=frontend --include-workspace-root=false

COPY frontend ./frontend
RUN npm --workspace=frontend run build

# Stage 2: Serve static assets with unprivileged Nginx + API reverse proxy
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ || exit 1
