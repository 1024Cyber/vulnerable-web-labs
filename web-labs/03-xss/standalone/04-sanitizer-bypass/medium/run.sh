#!/bin/bash
# web-labs :: 03-xss :: Sanitizer Bypass — Medium
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11302}" node server.js
