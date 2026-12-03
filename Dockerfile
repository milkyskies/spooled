# Deployed on ceres as a Dokploy Application. See docs/20-services/spooled.md in the venus-desk repo.
# The image runs from source, because server.ts finds apps/web/dist by relative path.
FROM node:24-slim AS web
WORKDIR /app
RUN npm install -g pnpm@11.18.0
COPY . .
RUN pnpm install --frozen-lockfile && VITE_API_URL= pnpm --filter @spooled/web build

FROM node:24-slim AS api-deps
WORKDIR /app
RUN npm install -g pnpm@11.18.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json ./apps/api/
RUN pnpm install --prod --frozen-lockfile --filter @spooled/api

# 1.3.14 and 1.4.0 break printer FTPS.
FROM oven/bun:1.4.5-slim
# ffmpeg reads the printer's camera stream and turns it into JPEG pictures.
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ffmpeg \
	&& rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=api-deps /app/node_modules ./node_modules
COPY --from=api-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY apps/api ./apps/api
COPY --from=web /app/apps/web/dist ./apps/web/dist
WORKDIR /app/apps/api
ENV NODE_ENV=production PORT=3000 LOG_FORMAT=json
EXPOSE 3000
# exec makes Bun receive SIGTERM.
CMD ["sh", "-c", "bun scripts/migrate.ts && exec bun src/main.ts"]
