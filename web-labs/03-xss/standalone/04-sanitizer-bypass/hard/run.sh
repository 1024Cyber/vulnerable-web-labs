#!/bin/bash
# web-labs :: 03-xss :: Sanitizer Bypass — Hard
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11303}" node server.js
