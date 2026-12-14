#!/bin/bash
# web-labs :: 06-injection :: 04-command-injection (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14303}" node server.js
