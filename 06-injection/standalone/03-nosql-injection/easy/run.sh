#!/bin/bash
# web-labs :: 06-injection :: 03-nosql-injection (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14201}" node server.js
