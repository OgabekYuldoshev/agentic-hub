#!/usr/bin/env bash
# Development: prepares everything, then runs the API and the web app with hot reload. Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."

scripts/prepare.sh
echo "▶ http://localhost:5200"
exec pnpm dev
