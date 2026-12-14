#!/bin/bash
# web-labs :: 01-auth :: 03-bruteforce-no-ratelimit (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8203}" node server.js
