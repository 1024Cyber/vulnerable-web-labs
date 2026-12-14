#!/bin/bash
# web-labs :: 03-xss :: Reflected XSS — Medium
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-11002}" node server.js
