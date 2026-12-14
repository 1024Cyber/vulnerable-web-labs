#!/bin/bash
# web-labs :: 08-business-logic :: 03-race-condition-toctou (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16202}" node server.js
