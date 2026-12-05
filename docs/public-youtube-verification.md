# Public YouTube collection repair — 19 October 2026

## Cause

The public deployment forcibly set `YOUTUBE_PUBLIC_WEB=0` and the shared-preview transport overwrote collection capability/results with upload-only status. Its UI repeated that restriction. The local server's successful collection therefore did not prove the public site could retrieve anything.

After enabling bounded public collection, repeated real hosted tests also encountered YouTube redirects/sign-in restrictions. A later fallback transport used `redirect:error`, which the edge runtime rejected. It now uses `redirect:manual` and rejects redirects rather than following them or forwarding credentials.

## Changes

- Compile the current maintained `backend/intelligence/site-handler.ts` and current collectors into the public Worker. The deployment no longer retains an obsolete compiled API prefix.
- Separate public YouTube collection capability from private generative-model availability. Shared-preview AI remains disabled; YouTube can collect.
- Add an authenticated demo-device reader as a fallback after direct public collection returns no comments. It accepts only a validated YouTube video ID on one route, uses logged-out requests to fixed YouTube hosts, limits concurrency/request volume and never exposes AI, files, shell, account credentials or arbitrary URL fetching.
- Store successful public originals in Cloudflare KV. Reuse captures for one hour; keep a successful capture for up to seven days if refresh fails. Cached reports show the actual capture timestamp and snapshot label. Empty responses never replace successful cached originals.
- Add an immediate retry action and translate new cache/recovery states into English and Chinese.

## Real public browser verification

Public site: https://gaplens.gaplens-cloudflare-deployment.workers.dev/

1. `https://www.youtube.com/watch?v=edIHPoWgIKU` — Local AI Explained, Tech With Tim: **193 actual comments** (190 top-level, 3 replies). Live retrieval through the fallback succeeded; subsequent public requests reused the timestamped capture. The report opened automatically at the top, displayed 193 originals and 192 audience comments (one creator comment excluded from audience metrics).
2. `https://youtu.be/e9WGaciZgsc` — Apple iPhone comparison: **54 actual comments** (42 top-level, 12 replies). Report and counts survived browser reload.
3. A completely fresh browser context, with no saved studies, pasted the first URL and received the 193-comment report. This did not rely on the operator browser's local storage.
4. A non-existent video returned zero comments, opened recovery with Retry, generated no empty report and left the six saved studies intact. Reopening the first study still showed 193 comments.
5. The evidence dialog linked to an exact `&lc=` comment URL and closed with Escape. Exported Markdown retained original wording, URLs and cached coverage. English/Chinese and 390px mobile layout were checked without horizontal overflow.
6. Reader HTTP checks: anonymous call 401, malformed ID 400, `/api/analyze` 404. Public model/creator endpoints remain blocked and capabilities never return private secrets.

## Automated validation

405 tests across 27 files passed, including hosted capability/result regressions, direct-to-reader fallback, cache freshness/expiry/failure/mismatched identity, input limits, SSRF guards, private-model boundaries and public frontend report opening. Type checks, web build, Chrome build/ZIP and 21 compiled-worker asset/security checks passed. Final locale-only changes were built and tested before deployment.

Evidence screenshots and Markdown export are in the current task's `work/youtube-public-fix-2026-10-19/` directory. No invented comments or seeded fixture data were used for these two public video reports.

## Operational limits

This remains a competition demo. Public-web collection is experimental and bounded to 200 comments/12 requests per run; it is not all comments or an official YouTube API integration. The alternate reader requires the demo Mac, its reader process and temporary tunnel to stay online. The public website and stored captures are separately hosted on Cloudflare, but uncached retrieval cannot be guaranteed if both public-web and the demo-device paths are unavailable. A production service should use an authorized server-side YouTube Data API key and explicit quotas.

The reader token is stored in an ignored local `.env.comment-relay-token` file and a Cloudflare Worker secret. It is never included in the frontend, exported report or this document.

## Final release

Worker version `a2e69dd0-a875-4b30-b2d7-4dfc56ec9dd9`, frontend `index-17aYMT4m.js`, release `public-youtube-fix-2026-10-19`. Post-deploy public browser reload rendered 193 comments and another API request returned the same timestamped 193-comment capture. Private model providers remained unconfigured. Final type checks and 103 affected tests passed after the locale update.
