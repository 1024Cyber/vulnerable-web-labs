#!/bin/bash
# web-labs :: 07-api :: 02-mass-assignment (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15101}" node server.js
