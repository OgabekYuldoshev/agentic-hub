#!/usr/bin/env bash
# Docker Compose is either a plugin of docker or a program of its own, depending on the machine.
set -euo pipefail
cd "$(dirname "$0")/.."

if docker compose version >/dev/null 2>&1; then exec docker compose "$@"; fi
if command -v docker-compose >/dev/null; then exec docker-compose "$@"; fi
echo "✖ Docker Compose topilmadi" >&2
exit 1
