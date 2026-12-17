#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

command -v python3 >/dev/null || { echo "Python 3.11+ is required" >&2; exit 1; }
command -v npm >/dev/null || { echo "Node.js 20+ and npm are required" >&2; exit 1; }

if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build

mkdir -p data/uploads data/qdrant
cat <<'EOF'

Kioo AI is ready.
Run: ./scripts/start.sh
Open: http://127.0.0.1:8000

For full generative answers, start LM Studio's local server on port 1234.
Kioo remains usable with its extractive fallback when LM Studio is off.
EOF
