#!/bin/bash
# web-labs :: 01-auth :: 09-oauth-state-csrf (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8802}" node server.js
