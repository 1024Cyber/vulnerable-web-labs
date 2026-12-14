#!/bin/bash
# web-labs :: 05-idor :: 05-method-verb-bypass (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13402}" node server.js
