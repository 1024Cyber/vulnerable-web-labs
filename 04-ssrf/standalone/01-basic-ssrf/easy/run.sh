#!/bin/bash
# web-labs :: 04-ssrf :: Basic SSRF — Easy
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12001}" node server.js
