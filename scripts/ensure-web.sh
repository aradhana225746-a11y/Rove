#!/bin/sh
# Use only if Docker/service management is unavailable. Localhost only.
set -eu
cd "$(dirname "$0")/.."
mkdir -p data
if [ -e data/deploying ]; then
  flock -n data/deploy.lock true || exit 0
  rm -f data/deploying
fi
exec 9>data/web.lock
flock -n 9 || exit 0
if curl -fsS --max-time 3 http://127.0.0.1:39128/ >/dev/null 2>&1; then exit 0; fi
exec /usr/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 39128 >>data/web.log 2>&1
