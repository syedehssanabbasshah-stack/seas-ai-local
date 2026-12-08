#!/usr/bin/env bash
# Seas AI — one-click setup (macOS / Linux)
# Double-click, or run: bash setup.sh
set -euo pipefail
cd "$(dirname "$0")"

echo
echo "  SEAS AI — one-click setup"
echo "  -------------------------"
echo

if ! command -v node >/dev/null 2>&1; then
  echo "  Node.js is not installed."
  echo "  Install the LTS build from https://nodejs.org (20 or newer), then run this again."
  echo
  exit 1
fi

echo "  Node.js $(node -p 'process.versions.node') found."
echo

if [ -d node_modules ]; then
  echo "  Dependencies already installed — skipping npm install."
else
  echo "  Installing dependencies (Electron, about 1-2 minutes)..."
  npm install --no-audit --no-fund
fi

echo
echo "  Starting Seas AI."
echo "  The offline brain (Qwen2.5 3B, about 2.1 GB) downloads by itself the first"
echo "  time the window opens. No command, no key — leave the window open."
echo
exec npm start
