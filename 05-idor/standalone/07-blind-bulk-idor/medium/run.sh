#!/bin/bash
# web-labs :: 05-idor :: 07-blind-bulk-idor (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13602}" node server.js
