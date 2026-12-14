#!/bin/bash
# web-labs :: 01-auth :: ResetMe (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8998}" node server.js
