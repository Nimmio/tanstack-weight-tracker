# syntax=docker/dockerfile:1

# Production image for the Weight Tracker. Build it from the repository root:
#   docker build --build-arg S3_ENDPOINT=http://192.168.1.10:3900 -t weight-tracker .
#
# S3_ENDPOINT is a build argument because it is baked into the Content-Security
# Policy. It must be the URL a browser uses to reach Garage/S3.

FROM node:26-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Skip postinstall scripts here: the i18n compile needs project.inlang and
# messages, which are copied in the build stage.
RUN --mount=type=cache,id=npm,sharing=locked,target=/root/.npm npm ci --ignore-scripts

FROM deps AS build
WORKDIR /app
COPY . .
# Prisma's config file requires DATABASE_URL even for `prisma generate`, which
# does not connect to a database. This dummy value is build-time only.
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG S3_ENDPOINT=http://localhost:3900
ENV DATABASE_URL=$DATABASE_URL \
    S3_ENDPOINT=$S3_ENDPOINT
RUN npm run i18n:compile && npx prisma generate && npm run build

# Runtime dependencies only. `prisma` is a production dependency because the
# entrypoint runs `prisma migrate deploy` before starting the server.
FROM node:26-bookworm-slim AS prod-deps
WORKDIR /app
# Prisma detects the libssl version from the openssl CLI and its schema engine
# links against libssl3; the slim image ships neither.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# The root postinstall needs dev dependencies, so the Prisma engine is
# downloaded explicitly after skipping lifecycle scripts.
RUN --mount=type=cache,id=npm,sharing=locked,target=/root/.npm npm ci --omit=dev --ignore-scripts \
    && node node_modules/@prisma/engines/scripts/postinstall.js

FROM node:26-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0
# Required by the Prisma schema engine used by `prisma migrate deploy`.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
# Needed by `prisma migrate deploy` from docker/entrypoint.sh.
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=node:node /app/.output ./.output
COPY --chmod=755 --chown=node:node docker/entrypoint.sh /usr/local/bin/entrypoint.sh

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
