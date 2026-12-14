#!/bin/bash
# web-labs :: 01-auth :: 06-2fa-otp-bypass (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8502}" node server.js
