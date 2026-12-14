#!/bin/bash
# web-labs :: 05-idor :: 02-indirect-reference-bypass (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13103}" node server.js
