#!/bin/bash
# web-labs :: 07-api :: VendorAPI (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15000}" node server.js
