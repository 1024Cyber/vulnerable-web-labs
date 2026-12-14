#!/bin/bash
# web-labs :: 07-api :: 03-bfla (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15203}" node server.js
