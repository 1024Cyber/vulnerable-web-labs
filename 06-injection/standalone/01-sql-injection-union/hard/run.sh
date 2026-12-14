#!/bin/bash
# web-labs :: 06-injection :: 01-sql-injection-union (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14003}" node server.js
