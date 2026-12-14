#!/bin/bash
# web-labs :: 01-auth :: 01-sqli-login-bypass (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8002}" node server.js
