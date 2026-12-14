#!/bin/bash
# web-labs :: 07-api :: 01-excessive-data-exposure (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15001}" node server.js
