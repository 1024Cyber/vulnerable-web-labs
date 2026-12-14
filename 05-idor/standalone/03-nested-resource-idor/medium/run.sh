#!/bin/bash
# web-labs :: 05-idor :: 03-nested-resource-idor (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13202}" node server.js
