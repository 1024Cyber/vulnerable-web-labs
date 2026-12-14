#!/bin/bash
# web-labs :: 01-auth :: 07-password-reset (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8601}" node server.js
