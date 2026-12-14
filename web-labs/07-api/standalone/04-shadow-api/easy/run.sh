#!/bin/bash
# web-labs :: 07-api :: 04-shadow-api (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15301}" node server.js
