#!/bin/bash
# web-labs :: 08-business-logic :: 07-inventory-exhaustion (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16601}" node server.js
