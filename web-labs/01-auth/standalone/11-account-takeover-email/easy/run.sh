#!/bin/bash
# web-labs :: 01-auth :: 11-account-takeover-email (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-9001}" node server.js
