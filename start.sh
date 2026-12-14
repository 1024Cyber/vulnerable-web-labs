#!/bin/bash
# ============================================================
# web-labs :: Start Dashboard
# ============================================================
# Run this once from anywhere inside the web-labs folder.
# A management UI starts on port 9999 — open it in your browser,
# then start and stop any lab/tier with a single click.
# ============================================================

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DASHBOARD_DIR="$SCRIPT_DIR/dashboard"

# Colour helpers
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; RESET='\033[0m'

echo -e "${CYAN}"
echo "  ██╗   ██╗██╗   ██╗██╗     ███╗   ██╗      ██╗      █████╗ ██████╗ ███████╗"
echo "  ██║   ██║██║   ██║██║     ████╗  ██║      ██║     ██╔══██╗██╔══██╗██╔════╝"
echo "  ██║   ██║██║   ██║██║     ██╔██╗ ██║█████╗██║     ███████║██████╔╝███████╗"
echo "  ╚██╗ ██╔╝██║   ██║██║     ██║╚██╗██║╚════╝██║     ██╔══██║██╔══██╗╚════██║"
echo "   ╚████╔╝ ╚██████╔╝███████╗██║ ╚████║      ███████╗██║  ██║██████╔╝███████║"
echo "    ╚═══╝   ╚═════╝ ╚══════╝╚═╝  ╚═══╝      ╚══════╝╚═╝  ╚═╝╚═════╝ ╚══════╝"
echo -e "${RESET}"
echo -e "  Web Security Training Labs — Bug Bounty Prep"
echo -e "  Category 01-auth | 12 labs × 3 tiers = 36 vulnerable apps"
echo ""

# Check Node.js
if ! command -v node &>/dev/null; then
  echo -e "${RED}[!] Node.js is not installed. Install it first.${RESET}"
  exit 1
fi

# Install dashboard dependencies if needed
if [ ! -d "$DASHBOARD_DIR/node_modules" ]; then
  echo -e "${YELLOW}[*] Installing dashboard dependencies...${RESET}"
  cd "$DASHBOARD_DIR" && npm install --no-audit --no-fund --silent
  cd "$SCRIPT_DIR"
fi

# Check if dashboard is already running
if curl -s -o /dev/null -w "%{http_code}" http://localhost:9999 2>/dev/null | grep -q "200"; then
  echo -e "${YELLOW}[!] Dashboard already running at http://localhost:9999${RESET}"
  echo -e "    Open ${CYAN}http://localhost:9999${RESET} in your browser."
  exit 0
fi

DASHBOARD_PORT="${PORT:-9999}"
echo -e "${GREEN}[*] Starting dashboard on port ${DASHBOARD_PORT}...${RESET}"
echo ""
echo -e "  ${CYAN}→ Open http://localhost:${DASHBOARD_PORT} in your browser${RESET}"
echo ""
echo -e "  Tip: Point Burp Suite proxy at your browser (127.0.0.1:8080),"
echo -e "  then start any lab from the dashboard and browse to it."
echo ""
echo -e "  Press ${YELLOW}Ctrl+C${RESET} to stop the dashboard (all running labs stop too)."
echo ""

cd "$DASHBOARD_DIR"
PORT="$DASHBOARD_PORT" node server.js
