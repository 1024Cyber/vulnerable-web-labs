#!/bin/bash
# web-labs :: 08-business-logic :: MegaStore (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16000}" node server.js
