#!/bin/bash
# web-labs :: 01-auth :: 12-clickjacking (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-9103}" node server.js
