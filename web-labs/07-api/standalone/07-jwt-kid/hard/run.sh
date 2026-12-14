#!/bin/bash
# web-labs :: 07-api :: 07-jwt-kid (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15603}" node server.js
