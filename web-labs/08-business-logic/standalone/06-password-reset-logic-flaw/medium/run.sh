#!/bin/bash
# web-labs :: 08-business-logic :: 06-password-reset-logic-flaw (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16502}" node server.js
