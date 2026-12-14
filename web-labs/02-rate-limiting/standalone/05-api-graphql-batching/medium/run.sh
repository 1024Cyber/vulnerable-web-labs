#!/bin/bash
cd "$(dirname "$0")"
[ ! -d node_modules ] && npm install
PORT=${PORT:-10402} node server.js
