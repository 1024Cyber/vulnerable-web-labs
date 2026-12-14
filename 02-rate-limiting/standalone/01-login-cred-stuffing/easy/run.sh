#!/bin/bash
cd "$(dirname "$0")"
[ ! -d node_modules ] && npm install
PORT=${PORT:-10001} node server.js
