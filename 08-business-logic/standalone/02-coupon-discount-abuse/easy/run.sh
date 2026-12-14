#!/bin/bash
# web-labs :: 08-business-logic :: 02-coupon-discount-abuse (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-16101}" node server.js
