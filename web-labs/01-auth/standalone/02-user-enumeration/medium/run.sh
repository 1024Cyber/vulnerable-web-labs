#!/bin/bash
# web-labs :: 01-auth :: 02-user-enumeration (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8102}" node server.js
