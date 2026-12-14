#!/bin/bash
# web-labs :: 08-business-logic :: 05-self-approval-flaw (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16402}" node server.js
