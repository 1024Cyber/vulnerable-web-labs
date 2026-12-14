#!/bin/bash
# web-labs :: 06-injection :: 05-ssti (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14403}" node server.js
