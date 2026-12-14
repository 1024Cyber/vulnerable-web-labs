#!/bin/bash
# web-labs :: 05-idor :: 01-basic-idor (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13001}" node server.js
