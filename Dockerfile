# OPTIONAL. The primary way to run Tarpin Haut is systemd + nginx (deploy/LISEZ-MOI.md); this image is for a fresh machine
# where nothing else holds ports 80/443 (docker-compose.yml puts Caddy in front for TLS). Built on the machine itself (arm64 or x64).
# The game's data (levels/, vendor/, data/, landing/, ~450 MB) is not in the image: docker-compose mounts it read-only.

FROM node:22-bookworm-slim AS build
WORKDIR /app
# build tools in case better-sqlite3 has no prebuilt binary for this platform
RUN apt-get update -q && apt-get install -y -q --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund
COPY . .
ARG VITE_API_BASE=
RUN npm run build && npm prune --omit=dev --legacy-peer-deps

FROM node:22-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DB_PATH=/var/lib/tarpin/tarpin.sqlite BACKUP_DIR=/var/lib/tarpin/backups ASSETS_DIR=/app
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json /app/server.ts ./
COPY --from=build /app/server ./server
COPY --from=build /app/src/daily.ts ./src/daily.ts
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/game-src ./game-src
RUN mkdir -p /var/lib/tarpin && chown node:node /var/lib/tarpin
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "server.ts"]
