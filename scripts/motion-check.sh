#!/bin/bash
# Re-runs typecheck + tests + build and writes the log to .backup/<name>-check.log (default: after).
cd "$(dirname "$0")/.." || exit 1
LOG=".backup/${1:-after}-check.log"
echo "Running npm run check -> $LOG"
npm run check > "$LOG" 2>&1
echo "exit=$?" >> "$LOG"
grep -E "Test Files|Tests |exit=" "$LOG"
