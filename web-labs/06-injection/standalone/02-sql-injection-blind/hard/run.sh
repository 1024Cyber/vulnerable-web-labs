#!/bin/bash
# web-labs :: 06-injection :: 02-sql-injection-blind (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14103}" node server.js
