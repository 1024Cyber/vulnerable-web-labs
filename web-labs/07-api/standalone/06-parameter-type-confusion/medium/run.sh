#!/bin/bash
# web-labs :: 07-api :: 06-parameter-type-confusion (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15502}" node server.js
