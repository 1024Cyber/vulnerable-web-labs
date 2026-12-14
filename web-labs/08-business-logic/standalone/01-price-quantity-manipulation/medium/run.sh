#!/bin/bash
# web-labs :: 08-business-logic :: 01-price-quantity-manipulation (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16002}" node server.js
