#!/bin/bash
# web-labs :: 05-idor :: 04-parameter-based-bypass (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-13301}" node server.js
