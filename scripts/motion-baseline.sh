#!/bin/bash
# Runs the existing checks, logs them to .backup/, then starts the local preview on 5194.
cd "$(dirname "$0")/.." || exit 1
LOG=".backup/${1:-baseline}-check.log"
echo "Running npm run check -> $LOG"
npm run check > "$LOG" 2>&1
echo "exit=$?" >> "$LOG"
tail -3 "$LOG"
echo "Starting preview at http://127.0.0.1:5194/"
exec npx vite --config apps/extension/vite.demo.config.ts --port 5194
