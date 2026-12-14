#!/bin/bash
# web-labs :: 01-auth :: 04-session-fixation (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8303}" node server.js
