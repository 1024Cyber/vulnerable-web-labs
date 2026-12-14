#!/bin/bash
# web-labs :: 08-business-logic :: 07-inventory-exhaustion (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16602}" node server.js
