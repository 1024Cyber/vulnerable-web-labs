#!/bin/bash
# web-labs :: 04-ssrf :: Webhook SSRF (TOCTOU) — Easy
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12601}" node server.js
