# syntax=docker/dockerfile:1

# Production image for the Weight Tracker. Build it from the repository root:
#   docker build --build-arg S3_ENDPOINT=http://192.168.1.10:3900 -t weight-tracker .
#
# S3_ENDPOINT is a build argument because it is baked into the Content-Security
# Policy. It must be the URL a browser uses to reach Garage/S3.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Skip postinstall scripts here: the i18n compile needs project.inlang and
# messages, which are copied in the build stage.
RUN npm ci --ignore-scripts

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

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

# The Prisma CLI is a dev dependency, so keep node_modules in the runtime image
# to allow `prisma migrate deploy` on start. The application itself only needs
# .output.
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/.output ./.output
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN chmod +x /usr/local/bin/entrypoint.sh && chown -R node:node /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
