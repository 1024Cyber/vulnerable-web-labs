#!/bin/bash
# web-labs :: 03-xss :: Reflected XSS — Hard
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11003}" node server.js
