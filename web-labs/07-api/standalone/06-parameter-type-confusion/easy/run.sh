#!/bin/bash
# web-labs :: 07-api :: 06-parameter-type-confusion (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15501}" node server.js
