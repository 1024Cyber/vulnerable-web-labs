#!/bin/bash
# web-labs :: 01-auth :: 08-mass-assignment (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8702}" node server.js
