#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

command -v node >/dev/null 2>&1 || { echo "Error: node is required (20.11+)."; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "Error: ffmpeg is required on PATH."; exit 1; }

if [ ! -d "$ROOT_DIR/server/node_modules" ]; then
  (cd "$ROOT_DIR/server" && npm install)
fi

if [ ! -d "$ROOT_DIR/client/dist" ]; then
  (cd "$ROOT_DIR/client" && npm install && npm run build)
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Note: cloudflared not found on PATH; only local/LAN sharing will be active."
fi

PORT="${PORT:-3000}"
HOST_NAME="$(hostname)"
echo "Host upload URL: http://localhost:${PORT}"
echo "LAN URL:         http://${HOST_NAME}:${PORT}"

exec node "$ROOT_DIR/server/index.js"
