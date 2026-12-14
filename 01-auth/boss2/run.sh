#!/bin/bash
# web-labs :: 01-auth :: InternalHub (Boss App)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8999}" node server.js
