#!/bin/bash
# Deploys the joint-analysis preview as a SEPARATE Cloudflare Worker ("gaplens-joint" by default).
# Existing workers (gaplens-redesign, gaplens-darkroom, …) are not touched.
# Before the first deploy:  npx wrangler login
# Reliable comment collection: npx wrangler secret put YOUTUBE_API_KEY --name gaplens-joint
cd "$(dirname "$0")/.." || exit 1
mkdir -p .backup
NAME="${1:-gaplens-joint}"
bash scripts/deploy-share.sh "$NAME"
