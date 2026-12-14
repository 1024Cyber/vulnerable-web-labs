#!/bin/bash
# web-labs :: 08-business-logic :: 04-workflow-state-bypass (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16301}" node server.js
