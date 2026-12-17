#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -x .venv/bin/uvicorn ]]; then
  echo "Python dependencies are missing. Run ./scripts/setup.sh first." >&2
  exit 1
fi
if [[ ! -f frontend/dist/index.html ]]; then
  npm --prefix frontend run build
fi

# Loopback is the secure single-user default. Set HOST=0.0.0.0 only behind an
# approved firewall/reverse proxy (or for an isolated preview environment).
exec .venv/bin/uvicorn backend.app.main:app --host "${HOST:-127.0.0.1}" --port "${PORT:-8000}"
