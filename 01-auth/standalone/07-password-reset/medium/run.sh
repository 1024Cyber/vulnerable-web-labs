#!/bin/bash
# web-labs :: 01-auth :: 07-password-reset (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8602}" node server.js
