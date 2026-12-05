#!/bin/bash
# Builds GapLens, runs all checks, and deploys a shareable Cloudflare Worker (shared-preview mode).
# Uses a separate Worker name, so the existing gaplens-redesign site is left unchanged.
set -euo pipefail
cd "$(dirname "$0")/.." || exit 1
mkdir -p .backup
NAME="${1:-gaplens-darkroom}"
echo "1/2 Checking and building (log: .backup/deploy-check.log)…"
if ! npm run check > .backup/deploy-check.log 2>&1; then
  echo "Checks failed — nothing was deployed. See .backup/deploy-check.log"; exit 1
fi
grep -E "Test Files|Tests " .backup/deploy-check.log
echo "2/2 Deploying Worker \"$NAME\" (log: .backup/deploy.log)…"
cd deploy && npx --yes wrangler deploy --config wrangler.jsonc --keep-vars --name "$NAME" 2>&1 | tee ../.backup/deploy.log
