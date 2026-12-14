#!/bin/bash
# web-labs :: 08-business-logic :: 01-price-quantity-manipulation (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16003}" node server.js
