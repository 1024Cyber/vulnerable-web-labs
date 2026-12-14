#!/bin/bash
# web-labs :: 03-xss :: SupportDeskPro (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11000}" node server.js
