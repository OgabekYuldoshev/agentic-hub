#!/usr/bin/env bash
# Everything the app needs before it starts: tools, .env, packages, free ports, containers. Safe to repeat.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() {
  echo "✖ $1" >&2
  exit 1
}

command -v node >/dev/null || fail "Node topilmadi (22 yoki yangiroq kerak)"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fail "Node 22 yoki yangiroq kerak, hozir $(node -v)"
command -v docker >/dev/null || fail "Docker topilmadi"
docker info >/dev/null 2>&1 || fail "Docker ishlamayapti (colima bo'lsa: colima start)"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "✔ .env yaratildi (.env.example dan)"
fi

# Before the containers start: a taken port would otherwise fail much later and less clearly
api_port=$(node --env-file=.env -p 'process.env.API_PORT ?? 4000')
for port in "$api_port" 5200; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null || (exec 3<>"/dev/tcp/::1/$port") 2>/dev/null; then
    fail "$port port band. Kim egallaganini ko'rish: lsof -nP -iTCP:$port -sTCP:LISTEN"
  fi
done

pnpm install --frozen-lockfile
scripts/compose.sh up -d --wait
echo "✔ Infratuzilma tayyor"
