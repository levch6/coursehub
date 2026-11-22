# syntax=docker/dockerfile:1
# check=error=true

# One image recipe for the whole monorepo; pick a target:
#   docker build --target api .      API, worker (APP_ROLE), migrations and CLI
#   docker build --target scraper .  the scraper node
#   docker build --target web .      Next.js
FROM node:26.13.1-alpine3.24@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS base

FROM base AS build
# pnpm from its official image: a static binary, since Node no longer ships corepack.
# Keep the tag in step with packageManager in package.json.
COPY --from=ghcr.io/pnpm/pnpm:12.21.0-alpine@sha256:0251e9865e906e94d68a1267b4b4bc10e07f6350b850b4532404ee65dc1bfbb8 /opt/pnpm /opt/pnpm
ENV PATH=/opt/pnpm:$PATH pnpm_config_store_dir=/pnpm/store
WORKDIR /repo
# Next.js bakes rewrites at build time: the browser's /api calls inside the
# compose network go to the api service (Caddy normally routes /api before Next)
ARG API_URL=http://api:4000
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm -r run build
# self-contained production folders: own node_modules, workspace deps included
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm deploy --filter=@coursehub/api --prod /out/api \
 && pnpm deploy --filter=@coursehub/scraper --prod /out/scraper

FROM base AS api
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build /out/api ./
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/fixtures ./fixtures
EXPOSE 4000
# the image's `node` user, by id: a runtime can then check that it is not root
USER 1000:1000
CMD ["node", "dist/main"]

FROM base AS scraper
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build /out/scraper ./
COPY --from=build /repo/apps/scraper/dist ./dist
COPY --from=build /repo/fixtures ./fixtures
USER 1000:1000
CMD ["node", "dist/main"]

FROM base AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=1000:1000 /repo/apps/web/.next/standalone ./
COPY --from=build --chown=1000:1000 /repo/apps/web/.next/static ./apps/web/.next/static
EXPOSE 3000
USER 1000:1000
CMD ["node", "apps/web/server.js"]
