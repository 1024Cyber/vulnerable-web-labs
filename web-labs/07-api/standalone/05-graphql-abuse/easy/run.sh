#!/bin/bash
# web-labs :: 07-api :: 05-graphql-abuse (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-15401}" node server.js
