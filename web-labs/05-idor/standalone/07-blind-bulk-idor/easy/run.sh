#!/bin/bash
# web-labs :: 05-idor :: 07-blind-bulk-idor (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13601}" node server.js
