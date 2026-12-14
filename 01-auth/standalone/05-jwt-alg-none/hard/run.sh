#!/bin/bash
# web-labs :: 01-auth :: 05-jwt-alg-none (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8403}" node server.js
