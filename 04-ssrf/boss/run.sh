#!/bin/bash
# web-labs :: 04-ssrf :: CloudVault (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12000}" node server.js
