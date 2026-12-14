#!/bin/bash
# web-labs :: 04-ssrf :: SSRF via File Parsing (XXE) — Hard
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12403}" node server.js
