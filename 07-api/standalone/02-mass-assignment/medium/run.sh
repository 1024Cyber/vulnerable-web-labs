#!/bin/bash
# web-labs :: 07-api :: 02-mass-assignment (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15102}" node server.js
