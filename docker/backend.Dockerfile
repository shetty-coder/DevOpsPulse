# Stage 1: Build backend TypeScript and generate Prisma client
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

RUN npm ci --workspace=backend --include-workspace-root=false

COPY backend ./backend
RUN npm --workspace=backend run db:generate && npm --workspace=backend run build

# Stage 2: Production non-root runtime
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_URL="file:/app/data/devopspulse.db"

RUN addgroup -S devops && adduser -S devops -G devops && mkdir -p /app/data /app/reports && chown -R devops:devops /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/backend/package.json ./backend/package.json
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/prisma ./backend/prisma

USER devops
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1

CMD ["sh", "-c", "cd backend && npx prisma migrate deploy && node dist/index.js"]
