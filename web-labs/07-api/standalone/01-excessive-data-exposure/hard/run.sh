#!/bin/bash
# web-labs :: 07-api :: 01-excessive-data-exposure (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15003}" node server.js
