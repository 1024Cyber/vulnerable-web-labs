#!/bin/bash
# web-labs :: 05-idor :: 04-parameter-based-bypass (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13302}" node server.js
