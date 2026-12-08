#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
	echo "[entrypoint] applying database migrations"
	./node_modules/.bin/prisma migrate deploy
fi

echo "[entrypoint] starting Weight Tracker"
exec node .output/server/index.mjs
