#!/bin/bash
# web-labs :: 06-injection :: 06-crlf-header-injection (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14503}" node server.js
