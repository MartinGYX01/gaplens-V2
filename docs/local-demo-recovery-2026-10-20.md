# Local demonstration recovery — 20 October 2026

The user selected a local-only demonstration and explicitly declined a login-persistent service. No LaunchAgent was installed. The temporary comment reader/tunnel used for diagnostics were stopped after local verification. No new public Cloudflare release was published during this recovery.

The old screenshot's 530 came from the stopped temporary public relay/tunnel. The old localhost app process was also no longer running. The current delivery starts the existing original project locally, without needing a public tunnel.

## Actual local browser result

- URL: http://127.0.0.1:5173/
- Video read from the current failed Safari input: https://www.youtube.com/watch?v=6poBPhfB-WY
- Title: How To Become Dangerously Self-Educated (with AI)
- Fresh link submission in the actual browser returned **200 real top-level public comments**, up to the bounded sample limit; coverage is labeled partial.
- The report opened automatically and showed 200 captured comments, without an access error.
- Local Claude completed an actual 12-audience-comment review at 13:57:39 Malaysia time, generating **3 source-cited personalized recommendations**. This was a real local subscription call, not a sample response. Qwen and DeepSeek remain unconfigured.
- The page was retained at http://127.0.0.1:5173/#study-decision . Evidence screenshot: local-ai-proof.png in this task's work/reader-recovery-2026-10-20 folder.

## Source changes and checks

- Added authenticated reader health checks; a dead relay can be distinguished from a configured one. The intake shows online/reconnecting state when available, and refreshes capabilities on focus and every 30 seconds while visible.
- Empty collections no longer describe zero records as a partial sample. A live YouTube failure keeps the link/retry action available instead of forcing the visitor into manual upload; the explicit paste option still opens the upload fields.
- Added full English/Chinese labels for these states.
- 408 tests across 28 files, type checks, web build and Chrome build passed. One regression caught a shared-preview import assumption; the fix preserves automatic import guidance when live collection is not configured.
- Created outputs/启动GapLens本机演示.command. Syntax checked. It starts the existing project; the user keeps its terminal window open during a demonstration. Nothing starts automatically at login.

## Limits

The local server must be running and the Mac must stay online. The experimental public reader is bounded to 200 comments and 12 requests and does not promise every video or the complete discussion. Saved browser studies survive reload. The public website's old temporary tunnel is not the delivery path for this local-only demonstration.

## Additional live local check

While the local demo remained open, a further video, `https://www.youtube.com/watch?v=HwLYFj-0S-E` (iPhone 16 Pro vs iPhone 17 - Choose Wisely.), produced 182 actual comments and a completed Claude review of 12 audience comments with 2 recommendations at 14:00:37 Malaysia time. No access-recovery or error panel was present. The page was left untouched for the user's live demonstration.
