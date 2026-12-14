#!/bin/bash
# web-labs :: 07-api :: 03-bfla (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15201}" node server.js
