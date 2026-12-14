#!/bin/bash
# web-labs :: 01-auth :: 02-user-enumeration (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8103}" node server.js
