#!/usr/bin/env bash
# Builds the app and runs the built files locally, to check a build before it is deployed. Ctrl+C stops it.
set -euo pipefail
cd "$(dirname "$0")/.."

scripts/prepare.sh
pnpm build

node --env-file=.env apps/api/dist/main.js &
api=$!
trap 'kill "$api" 2>/dev/null || true; wait "$api" 2>/dev/null || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

api_port=$(node --env-file=.env -p 'process.env.API_PORT ?? 4000')
until curl -sf -o /dev/null "http://localhost:$api_port/api/health"; do
  kill -0 "$api" 2>/dev/null || {
    echo "✖ API ishga tushmadi" >&2
    exit 1
  }
  sleep 0.3
done

cd apps/web
API_PROXY_TARGET="http://localhost:$api_port" node_modules/.bin/vite preview --port 5200 --strictPort &
web=$!
trap 'kill "$web" "$api" 2>/dev/null || true; wait 2>/dev/null || true' EXIT
wait "$web"
