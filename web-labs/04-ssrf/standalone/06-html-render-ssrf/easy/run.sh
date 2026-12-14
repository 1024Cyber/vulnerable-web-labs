#!/bin/bash
# web-labs :: 04-ssrf :: SSRF via HTML-to-PDF Rendering — Easy
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-12501}" node server.js
