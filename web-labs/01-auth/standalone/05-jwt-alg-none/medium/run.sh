#!/bin/bash
# web-labs :: 01-auth :: 05-jwt-alg-none (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8402}" node server.js
