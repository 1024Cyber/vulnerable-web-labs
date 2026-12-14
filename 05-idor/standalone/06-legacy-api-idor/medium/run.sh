#!/bin/bash
# web-labs :: 05-idor :: 06-legacy-api-idor (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13502}" node server.js
