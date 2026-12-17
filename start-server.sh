#!/usr/bin/env sh
# STUDYBUD Web: start a local server (macOS / Linux).
cd "$(dirname "$0")" && echo "Open http://localhost:8080" && exec python3 -m http.server 8080
