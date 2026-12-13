# Stage 1: Build Vite frontend bundle
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json ./
RUN npm install

COPY index.html tsconfig.json vite.config.ts metadata.json ./
COPY src ./src

RUN npm run build

# Stage 2: Production runtime with Node.js 22, FFmpeg, FFprobe, and tsx
FROM node:22-bookworm-slim AS runner

WORKDIR /app

# Install FFmpeg (includes ffprobe) and CA certificates for HTTPS media fetching
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund \
  && npm cache clean --force

COPY server.ts ./
COPY --from=builder /app/dist ./dist

EXPOSE 3000

CMD ["npm", "start"]
