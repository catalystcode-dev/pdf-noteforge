#!/bin/bash

# ─────────────────────────────────────────
#  start.sh — Start PDF Noteforge
#  For macOS and Linux. The first start on a computer takes a minute or two:
#  it installs and builds the app for that computer.
#
#  Another port:         PORT=3200 ./start.sh
#  Without the browser:  BROWSER=none ./start.sh
# ─────────────────────────────────────────

set -e
cd "$(dirname "$0")"
export PORT="${PORT:-3100}"
URL="http://127.0.0.1:$PORT"

if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' 2>/dev/null || ! command -v npm >/dev/null 2>&1; then
  echo "❌ PDF Noteforge needs Node.js 22.18 or newer, with npm. This computer has: $(node -v 2>/dev/null || echo "none")"
  echo "   Get it from https://nodejs.org"
  exit 1
fi

# What is the same on every kind of computer is in scripts/.
ask() { node --disable-warning=ExperimentalWarning scripts/start.ts "$@"; }

# Opens the page in this computer's browser.
show() {
  [ "$BROWSER" = "none" ] && return 0
  case "$(uname -s)" in
    Darwin) open "$1" ;;
    *) [ -n "$DISPLAY$WAYLAND_DISPLAY" ] && xdg-open "$1" ;;
  esac >/dev/null 2>&1 &
}

case "$(ask answers "$URL")" in
  app)
    echo "✅ The app is already running: $URL"
    show "$URL"
    exit 0
    ;;
  other)
    echo "❌ Another program is using port $PORT. Stop it, or use another port: PORT=$((PORT + 1)) ./start.sh"
    exit 1
    ;;
esac

# Installs and builds, each only when needed: the first time, after a change,
# and when this folder came from another computer.
ask prepare

# Open the browser as soon as the app answers.
(ask wait "$URL" $$ && show "$URL") &

echo ""
echo "🚀 PDF Noteforge: $URL"
echo "   Keep this window open. Press Ctrl+C to stop."
echo ""
exec npm start
