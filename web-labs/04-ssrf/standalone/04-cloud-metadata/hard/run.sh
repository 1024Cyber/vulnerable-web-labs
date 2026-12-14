#!/bin/bash
# web-labs :: 04-ssrf :: Cloud Metadata SSRF — Hard
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12303}" node server.js
