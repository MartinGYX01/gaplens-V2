# Latest verification: 5 December 2026

See [release verification](docs/release-security-2026-12-05.md). 48 test files / 541 tests, type checks and both production builds passed. All-dependency audit: 0 known vulnerabilities. This is a source release, not a current live-integration certification.

---

## Historical records

# Joint transcript + comment analysis · 4 December 2026

Baseline before changes: type checks, 497 tests (44 files) and both builds passed. After the upgrade: type checks, 526 tests (45 files) and both builds passed. New tests cover exact-quote checks, transcript timestamps from source, excerpt vs complete transcripts, rejected model-written timestamps/counts/links, the second support pass, empty results, AI timeout, prompt injection kept as data, one-sided comparison failures, winner claims and EN/ZH PDF consistency (2 pages). UI checked in a headless browser (light/dark, EN/ZH, 1280/390 px) with a mocked AI reply and a placeholder transcript, for layout only. A real end-to-end run with a real video, transcript and model has not been done yet. See [the record](docs/joint-analysis-2026-12-04.md).

# Design clarity verification — 19 October 2026

384 tests, type checks, web/extension builds and 21 shared-package checks passed. Real YouTube collection, local Claude generation, CSV import, source citations, comparison/export and 320–1440px layouts were exercised. The simplified design was deployed and checked publicly. See [the design verification record](docs/design-clarity-verification.md).

# AI regeneration verification — 19 October 2026

381 tests, type checks and both builds passed. Manual regeneration now bypasses the server cache and displays progress, errors, completion and time beside the action. On the user's current 71-comment Jensen Huang study, both English and Chinese regeneration returned HTTP 200 with refresh=true and cached=false; the Chinese run completed at 19:20:55 local with three recommendations from 12 audience comments. The browser is left showing that completed report.

# AI entry correction — 19 October 2026

377 tests, type checks and both builds passed. The primary comment AI action now works without subtitles, restores completed advice after reload, and clears stale advice after profile changes. Verified against the user's existing 46-comment study, with 12 comments reviewed by local Claude and two recommendations returned. See the latest section in [the detailed verification record](docs/creator-workflow-verification.md).

# Latest verification — 19 October 2026

Creator workflow upgrade: 369 tests, type checks, web and extension builds passed. Live YouTube comments and local Claude were exercised. See [the detailed verification record](docs/creator-workflow-verification.md) for the tested inputs and remaining caption/hosting limits.

# GapLens social release verification — 14 October 2026

## Automated checks

Original `npm run check`: 202 tests across 13 files, type checks, web build and Chrome extension build passed. Deployment snapshot: 211 tests across 14 files, type checks and Worker production build passed. The original repository retains its legacy regression tests alongside production SocialStudio tests. The deployment snapshot adds Worker route and credential-scope tests. Fixtures verify protocol behavior; they do not prove access to a real approved account.

Covered: source host spoofing, HTTPS and private targets, bounded response size/timeouts, platform denials, TikTok short-link redirect constraints, Instagram own-media association and cursor reconstruction, Facebook post ownership, creator comment exclusion, positive versus negative expressions, comment upload/parser boundaries, duplicate records, storage/cache schema guards, request races, English-first UI, source dialog, genuine snapshot and existing-source reuse. Public hosted users cannot inherit operator Meta tokens or paid model keys.

## Browser checks

Real browser checks at desktop 1440, tablet 768 and mobile 375 pixels found no horizontal report overflow. Source dialog shows English translation plus retained Chinese original and a reply-level source URL. Escape closes it and returns focus to the invoking comment. Reduced-motion preference removes button transitions. A fresh source navigation showed no console errors.

Instagram permission-test URL immediately opened the supported upload fallback; no comments were scraped. Uploaded a two-row synthetic CSV, checked preview, resulting two originals and distinct switching/workaround/pay candidates, then repeated upload: remained two records with a deduplication notice. These browser fixtures are tests, not real market evidence. An observed fit-friction omission (earbuds falling out while running) was repaired with a regression covering positive negation.

## Actual network verification

Local social endpoint fetched Bilibili https://www.bilibili.com/video/BV1xorbBwEyk/ and returned three actual audience comments, captured at 2026-10-14T03:16:09.178Z. Original comment dates are 2026-01-12. The recorded case retains source IDs/URLs and curated English translations. This is a small returned page sample, not 140 collected comments, current survey data or complete coverage.

YouTube public context was retrieved live without a key; zero comments were returned, with a connection requirement. TikTok public oEmbed timed out in the live test. Bilibili requests from another network/client returned restriction responses. There is no claim that every public link or hosted network can collect comments.

Instagram and Facebook adapters were tested with simulated authorized responses and failure cases. No developer applications, approved permissions, tokens, Qwen key or DeepSeek key were available. Their real authorized calls remain unverified. Douyin/Xiaohongshu and other upload paths do not claim automatic collection.

## Design review

Reviewed type scale, readability, spacing, semantic grouping, color, purposeful motion, touch targets, keyboard dialogs, reduced motion and responsive layouts. The original “social field notes” system uses warm white, dark green ink and one lime accent; restrained editorial hierarchy highlights the finding and source-to-test connection. Award sites are references, not an award claim or a certification.

## Remaining limitations

Rules produce a draft, not comprehensive semantic understanding. Counts are expressions in captured records, not independent validated buyers or demand. Source-language originals remain source-language text; curated translations exist for the recorded case only. Upload supports TXT/CSV, not screenshots/PDF/XLSX. Studies stay in this browser unless exported. Published endpoints may experience platform restrictions; the recorded example and illustrative examples remain available independently.

Hosted browser testing caught an edge-runtime rejection of redirect:error. All outbound adapters now use redirect:manual and reject non-OK responses, without following redirect destinations or forwarding credentials. Added a redirect regression and rebuilt both outputs before republishing.

Repaired a hosted failed-refresh inconsistency: retained originals no longer appear beside zero-coverage replacement metadata. Failed access checks preserve the saved snapshot/context/coverage and add an explicit latest-check notice. The built-in live-case button no longer leaves a prefilled AirPods name attached to later unrelated link submissions.


## 19 October public YouTube repair

See `docs/public-youtube-verification.md` for the current 405-test result and real public browser checks: 193 and 54 actual comments, fresh-browser access, durable cache, export, source citations and failure preservation. This supersedes older upload-only public deployment notes. Public generative AI remains disabled.
