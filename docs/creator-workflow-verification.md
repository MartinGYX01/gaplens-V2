# Creator workflow upgrade — 19 October 2026

## Delivered in the existing application

The final report chapter includes a production brief, audience/time/equipment settings, transcript import and review, a saved-reference coverage table, and a persistent action tracker. Detailed coverage is collapsed so users see the production brief without reading six repeated topic cards. The report remains continuous, with navigation and a direct next-steps shortcut.

Source-backed studies can invoke the signed-in local Claude Code subscription for comment recommendations and transcript coverage review. Excerpts cannot establish absence. Covered/partial findings must cite real supplied transcript indices and comment IDs belonging to the topic. Invalid model references, stale responses, changed profiles/transcripts and mixed sample/real follow-ups are rejected. Every imported transcript defaults to excerpt scope; changing the text clears the completeness declaration.

## Local verification

- `npm run check`: type checks, **369 tests across 23 files**, Chrome extension build and web production build passed.
- Real browser journey: pasted `https://www.youtube.com/watch?v=e9WGaciZgsc`, collected **54 public comments** (42 top-level, 12 replies) through 11 bounded requests, and opened the report automatically. One identified creator comment was excluded from the 53-comment audience denominator.
- Real local AI: Claude Sonnet returned three source-cited recommendations from a 12-comment subset of the actual collection. Opposing opinions about sound tests remained distinct. All 54 originals stayed in the report.
- Real new AI endpoint: an explicitly controlled integration fixture containing two comments and three transcript segments returned HTTP 200. It distinguished a macOS activation command from a Windows request, retained segment citations and generated a plan for a 15-minute screen recording. **This was a fixture test, not a claim to have transcribed or watched a real video.**
- Live public-caption attempt on the same YouTube video failed because its caption response could not be read. The UI retains the comment report and offers paste / SRT / VTT / TXT import. Automatic captions are optional, not guaranteed.
- UI checks at 1440px and 390px: no document horizontal overflow, visible new-video action, English/Chinese production brief, and persisted 54-comment study after reload. Fresh reload produced no uncaught application errors. External thumbnails can fail offline and use the existing fallback.
- New regression cases cover SRT/VTT/plain transcripts, timestamp validation, excerpt limits, fabricated references/URLs, creator exclusion and deduplication, foreign/synthetic sources, fixed-host caption fetching, storage corruption/quota, manual review persistence, stale AI responses, profile invalidation, duplicate actions, denominator comparisons and bilingual exports.

Build warnings remain for the existing native-loader extensionless imports and a ~555 KB minified main web bundle. They did not fail compilation; further code splitting is a performance improvement, not a completed feature here.

## Main changed files

- `packages/core/src/creator-workflow.ts`: transcript parsing, coverage validation, tracker and comparison contracts.
- `packages/core/src/creator-insights.ts`: installation/environment request topic.
- `packages/core/src/index.ts`: public exports.
- `backend/intelligence/creator-audit.ts`: bounded source-only local AI review.
- `backend/intelligence/youtube-transcript.ts`: optional fixed-host public-caption lookup.
- `backend/intelligence/api.ts`: local endpoints.
- `backend/intelligence/claude-local.ts`: stronger comment-only uncertainty and production constraints.
- `apps/extension/src/CreatorWorkbench.tsx` and `creator-workbench.css`: production workflow UI and bilingual exports.
- `apps/extension/src/creator-workflow-storage.ts`: validated persistent state.
- `apps/extension/src/SocialStudio.tsx`: report integration, profile-aware AI input, export and backup/restore.
- `apps/extension/src/GuideBook.tsx` and `i18n/studio-zh.ts`: seventh guide chapter and new UI translations.
- `tests/creator-workflow.test.ts`, `tests/creator-workbench.test.ts`, `tests/social-studio.test.ts`: regression coverage.

## Run and try

From the original project directory, run `npm run dev`, then open `http://127.0.0.1:5173/`. The current dev server is running. Start a new video, paste a YouTube link and choose Analyze video. In the final report chapter, set creator constraints; optionally import a transcript and run coverage review. Track one next step and attach a saved follow-up study later. Exports and backups are in the existing report/library controls.

The shared Cloudflare deployment has **not** been updated by this change. Local subscription access remains restricted to localhost; it must not be exposed to anonymous hosted visitors. Instagram, Facebook, TikTok and X do not gain new arbitrary-comment access in this upgrade. Saved-reference matching is not a global video search or a claim to analyze footage/retention. No claim of improved views, retention or purchase intent is established by these tests.

## AI entry correction — 19 October, evening

A user screenshot exposed a confusing primary action: transcript coverage was the prominent AI button, disabled without subtitles. The comment AI report entry was farther down. This was an interface failure even though local Claude was connected.

The primary **Generate AI report** action and source-cited results now sit immediately below creator settings. They require comments, not a transcript. Transcript review is explicitly optional and collapsed. Completed comment AI reports are cached in this browser (latest eight contexts) and restored after reload. The cache is matched against source comments, video context, creator profile, focus and language; stale or foreign citations are rejected. Profile changes clear old advice and cancel an in-flight model call without cancelling an unrelated comment-collection request. The cache is separate from workspace backups; Markdown export remains the portable way to keep the generated advice.

Live verification used the user's existing 46-comment study about the Vivian Balakrishnan interview: local Claude reviewed a 12-comment subset and returned two source-cited recommendations, without a transcript. A full reload restored both recommendations and kept the primary AI button enabled. Desktop layout showed no horizontal overflow.

`npm run check` passed: **377 tests across 24 files**, type checks, web build and extension build. Added cases cover no-transcript retry, report restoration without a second model call, changed-audience regeneration, invalid citations/counts, malformed storage, empty successful recommendations and quota preservation.

## Regeneration correction — 19 October, 19:17 local time

The user's next screenshot exposed another interaction problem: repeated clicks returned the server's 20-minute cached result, without a visible completion receipt. On the user's current 71-comment Jensen Huang study, a request trace reproduced HTTP 200 with `cached: true` and identical recommendations.

Existing reports now show **Regenerate AI report**. Manual regeneration sends `refresh: true`, bypassing the local Claude result cache; automatic initial analysis retains normal caching. Progress and elapsed time, cancellation, errors, completion count and last-completed time are beside the action. Successful generation scrolls to the result. Cancelling, timing out or failing preserves the previous report. Restored reports are explicitly labeled saved rather than newly generated.

The actual current study was regenerated in-browser: HTTP 200, `refresh: true`, `cached: false`, Claude Sonnet, 12 audience comments reviewed, three new recommendations. Completed at `2026-10-19T11:17:36.999Z` (19:17 local). The three recommendation titles differed from the previous cached generation. This demonstrates a fresh model call, not merely an HTTP success or a restored browser cache.

Full verification: **381 tests across 24 files**, type checks, web build and extension build passed. Added tests verify cache bypass, retention of the previous cache on failure, progress and completion feedback, cancel/late-response handling, and inline error/retry behavior.

Chinese live regeneration also passed on the same current study: HTTP 200, refresh=true, cached=false, 12 audience comments, three recommendations. The UI displayed completion at 19:20:55 local and re-enabled the regeneration button.
