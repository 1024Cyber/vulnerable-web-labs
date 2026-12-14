#!/bin/bash
# web-labs :: 06-injection :: 06-crlf-header-injection (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14502}" node server.js
