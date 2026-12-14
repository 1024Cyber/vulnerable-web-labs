#!/bin/bash
# web-labs :: 08-business-logic :: 02-coupon-discount-abuse (medium)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16102}" node server.js
