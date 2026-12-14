#!/bin/bash
# web-labs :: 03-xss :: JSON/JS-Context Injection — Medium
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11502}" node server.js
