#!/bin/bash
# web-labs :: 07-api :: 04-shadow-api (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15303}" node server.js
