#!/bin/bash
# web-labs :: 06-injection :: 01-sql-injection-union (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14001}" node server.js
