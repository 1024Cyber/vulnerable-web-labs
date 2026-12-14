#!/bin/bash
cd "$(dirname "$0")"
[ ! -d node_modules ] && npm install
PORT=${PORT:-10301} node server.js
