#!/bin/bash
# Optional demo-device reader for the hosted preview: public YouTube comments and caption tracks,
# fetched from this computer when YouTube blocks the cloud server. Keep this window open while judging.
# Needs cloudflared (brew install cloudflared). The token stays in the git-ignored .env.comment-relay-token.
cd "$(dirname "$0")/.." || exit 1
NAME="${1:-gaplens-joint}"
command -v cloudflared >/dev/null || { echo "Install cloudflared first: brew install cloudflared"; exit 1; }
node scripts/public-comment-relay.mjs & RELAY=$!
trap 'kill $RELAY 2>/dev/null' EXIT
sleep 2
LOG=$(mktemp)
cloudflared tunnel --no-autoupdate --url http://127.0.0.1:5178 > "$LOG" 2>&1 & TUNNEL=$!
trap 'kill $RELAY $TUNNEL 2>/dev/null' EXIT
for i in $(seq 1 30); do URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1); [ -n "$URL" ] && break; sleep 1; done
[ -z "$URL" ] && { echo "Tunnel did not start. See $LOG"; exit 1; }
echo "Reader online at $URL — sending it to the \"$NAME\" worker as secrets…"
printf '%s/' "$URL" | npx --yes wrangler secret put YOUTUBE_RELAY_URL --name "$NAME"
tr -d '\n' < .env.comment-relay-token | npx --yes wrangler secret put YOUTUBE_RELAY_TOKEN --name "$NAME"
echo "Done. Leave this window open. Press Ctrl+C to stop the reader."
wait $TUNNEL
