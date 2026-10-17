# One image recipe for the whole monorepo; pick a target:
#   docker build --target api .      API, worker (APP_ROLE), migrations and CLI
#   docker build --target scraper .  the scraper node
#   docker build --target web .      Next.js
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

FROM base AS build
WORKDIR /repo
# Next.js bakes rewrites at build time: the browser's /api calls inside the
# compose network go to the api service (Caddy normally routes /api before Next)
ARG API_URL=http://api:4000
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm -r run build
# self-contained production folders: own node_modules, workspace deps included
RUN pnpm deploy --filter=@coursehub/api --prod /out/api \
 && pnpm deploy --filter=@coursehub/scraper --prod /out/scraper

FROM base AS api
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build /out/api ./
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/fixtures ./fixtures
EXPOSE 4000
USER node
CMD ["node", "dist/main"]

FROM base AS scraper
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build /out/scraper ./
COPY --from=build /repo/apps/scraper/dist ./dist
COPY --from=build /repo/fixtures ./fixtures
USER node
CMD ["node", "dist/main"]

FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
EXPOSE 3000
USER node
CMD ["node", "apps/web/server.js"]
