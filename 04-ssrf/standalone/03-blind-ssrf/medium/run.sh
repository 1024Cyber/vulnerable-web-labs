#!/bin/bash
# web-labs :: 04-ssrf :: Blind SSRF — Medium
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12202}" node server.js
