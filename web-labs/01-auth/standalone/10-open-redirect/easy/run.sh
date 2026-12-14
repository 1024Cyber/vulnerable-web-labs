#!/bin/bash
# web-labs :: 01-auth :: 10-open-redirect (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8901}" node server.js
