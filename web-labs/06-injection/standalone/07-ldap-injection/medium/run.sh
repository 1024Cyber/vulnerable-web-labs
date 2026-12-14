#!/bin/bash
# web-labs :: 06-injection :: 07-ldap-injection (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-14602}" node server.js
