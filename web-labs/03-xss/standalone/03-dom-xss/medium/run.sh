#!/bin/bash
# web-labs :: 03-xss :: DOM-based XSS — Medium
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11202}" node server.js
