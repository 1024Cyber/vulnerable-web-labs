#!/bin/bash
# web-labs :: 01-auth :: 01-sqli-login-bypass (easy)
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[*] Installing dependencies (first run only)..."
  npm install
fi

PORT="${PORT:-8001}"

if [ "$PORT" -lt 1024 ] && [ "$EUID" -ne 0 ]; then
  echo "[!] Ports under 1024 require root privileges."
  echo "    Run:  sudo PORT=$PORT ./run.sh"
  echo "    Or:   just run ./run.sh with no PORT set (defaults to 8001, no root needed)"
  exit 1
fi

PORT="$PORT" node server.js
