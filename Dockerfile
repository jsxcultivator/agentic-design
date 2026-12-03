# syntax=docker/dockerfile:1
# One image, two targets:
#   docker build --target api -t adi-api .
#   docker build --target web -t adi-web .

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

# ---------- dependencies (cached on manifests only)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/mcp-server/package.json apps/mcp-server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/design-system/package.json packages/design-system/
COPY packages/graphics-engine/package.json packages/graphics-engine/
COPY packages/ui-engine/package.json packages/ui-engine/
COPY packages/renderer/package.json packages/renderer/
COPY packages/export-engine/package.json packages/export-engine/
COPY packages/asset-manager/package.json packages/asset-manager/
COPY packages/design-engine/package.json packages/design-engine/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ---------- API + MCP server (TypeScript is run directly with tsx; there is no build step)
FROM base AS api
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production ADI_CHROME_PATH=/usr/bin/chromium ADI_CHROME_NO_SANDBOX=1 ADI_DATA_DIR=/data PORT=8787
COPY --from=deps /app /app
COPY . .
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["tini", "--"]
CMD ["node_modules/.bin/tsx", "apps/api/src/main.ts"]

# ---------- dashboard build
FROM base AS web-build
ARG NEXT_PUBLIC_ADI_API_URL=http://localhost:8787
ENV NEXT_PUBLIC_ADI_API_URL=$NEXT_PUBLIC_ADI_API_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app /app
COPY . .
RUN pnpm --filter @adi/web build

FROM node:22-bookworm-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
