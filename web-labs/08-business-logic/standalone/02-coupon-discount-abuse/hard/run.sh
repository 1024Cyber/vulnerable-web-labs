#!/bin/bash
# web-labs :: 08-business-logic :: 02-coupon-discount-abuse (hard)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16103}" node server.js
