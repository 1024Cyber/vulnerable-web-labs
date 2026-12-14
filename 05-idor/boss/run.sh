#!/bin/bash
# web-labs :: 05-idor :: ClientPortal (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13000}" node server.js
