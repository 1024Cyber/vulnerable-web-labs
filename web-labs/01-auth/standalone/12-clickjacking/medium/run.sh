#!/bin/bash
# web-labs :: 01-auth :: 12-clickjacking (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-9102}" node server.js
