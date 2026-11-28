# syntax=docker/dockerfile:1
# check=error=true

# One image recipe for the whole monorepo; pick a target:
#   docker build --target api .      API, worker (APP_ROLE), migrations and CLI
#   docker build --target scraper .  the scraper node
#   docker build --target web .      Next.js
FROM node:26.13.1-alpine3.24@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS base

FROM base AS deps
# pnpm from its official image: a static binary, since Node no longer ships corepack.
# Keep the tag in step with packageManager in package.json.
COPY --from=ghcr.io/pnpm/pnpm:12.21.0-alpine@sha256:0251e9865e906e94d68a1267b4b4bc10e07f6350b850b4532404ee65dc1bfbb8 /opt/pnpm /opt/pnpm
ENV PATH=/opt/pnpm:$PATH pnpm_config_store_dir=/pnpm/store
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# One build stage per target: BuildKit runs only the stages the requested target needs, so the
# scraper image does not build the web app and the other way round. `<pkg>...` = the package and
# its workspace dependencies. pnpm deploy makes a self-contained production folder.
FROM deps AS build-api
RUN pnpm --filter "@coursehub/api..." run build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm deploy --filter=@coursehub/api --prod /out/api

FROM deps AS build-scraper
RUN pnpm --filter "@coursehub/scraper..." run build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm deploy --filter=@coursehub/scraper --prod /out/scraper

FROM deps AS build-web
# Next.js bakes rewrites at build time: the browser's /api calls inside the
# compose network go to the api service (Caddy normally routes /api before Next)
ARG API_URL=http://api:4000
# the public address for absolute links in metadata, robots.txt and sitemap.xml (compose passes
# APP_URL from the server's .env); empty in CI and local builds: the local address
ARG SITE_URL=
RUN pnpm --filter "@coursehub/web..." run build

FROM base AS api
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build-api /out/api ./
COPY --from=build-api /repo/apps/api/dist ./dist
COPY --from=build-api /repo/fixtures ./fixtures
EXPOSE 4000
# the image's `node` user, by id: a runtime can then check that it is not root
USER 1000:1000
CMD ["node", "dist/main"]

FROM base AS scraper
WORKDIR /app
ENV NODE_ENV=production FIXTURES_DIR=/app/fixtures
COPY --from=build-scraper /out/scraper ./
COPY --from=build-scraper /repo/apps/scraper/dist ./dist
COPY --from=build-scraper /repo/fixtures ./fixtures
# the raw archive volume takes this owner on first use (the root filesystem is read-only)
RUN mkdir -p /var/lib/coursehub/raw && chown 1000:1000 /var/lib/coursehub/raw
USER 1000:1000
CMD ["node", "dist/main"]

FROM base AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build-web --chown=1000:1000 /repo/apps/web/.next/standalone ./
COPY --from=build-web --chown=1000:1000 /repo/apps/web/.next/static ./apps/web/.next/static
# apps/web/public, served as it is: the standalone server does not copy it
COPY --from=build-web --chown=1000:1000 /repo/apps/web/public ./apps/web/public
EXPOSE 3000
USER 1000:1000
CMD ["node", "apps/web/server.js"]
