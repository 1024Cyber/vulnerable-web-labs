#!/bin/bash
# web-labs :: 07-api :: 07-jwt-kid (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15602}" node server.js
