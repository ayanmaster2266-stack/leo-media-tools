FROM node:22-bookworm-slim AS node_runtime

FROM oven/bun:1-debian

WORKDIR /app

# Provide Node.js 22 binary for Node-compatible tsx/Express execution and install FFmpeg + FFprobe
COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html tsconfig.json vite.config.ts metadata.json server.ts ./
COPY src ./src

RUN bun run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["bun", "run", "start"]
