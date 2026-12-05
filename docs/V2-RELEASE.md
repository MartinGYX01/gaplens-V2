# GapLens V2 release and verification

Date: 15 October 2026
Website: https://gaplens.gaplens-cloudflare-deployment.workers.dev/

## Changes in this release

- Reworked the existing homepage into an editorial introduction and one visible platform-aware intake.
- Added direct pasted-comment analysis and TXT/CSV import before any source request is required. Kept file preview, source URL, deduplication and unknown metadata handling.
- Added Facebook, X and YouTube illustrative scenarios; reordered all six to lead with Instagram, Facebook and X. Preserved the genuine recorded Bilibili example separately.
- Added clear platform access groups for API setup, uploads, optimization and planned connections. No launch dates or unrestricted scraping claims.
- Made the four signal counts open their actual matching originals, with a filter selector and a useful zero-result state.
- Added report section navigation and searchable browser-local studies. Retained report export and workspace backup/restore.
- Added contextual validation suggestions for workshops, subscriptions and recipes alongside skincare.
- Fixed stale example URL parameters overriding personal studies after refresh. Example links now reflect the selected demo; personal studies clear those parameters.
- Refined mobile platform selection, file-switch behavior, reduced-motion scrolling and repeated copy.

## Files changed in the existing application

- apps/extension/src/PlatformIntake.tsx — new platform chooser, access directory, direct paste/upload workflow.
- apps/extension/src/SocialStudio.tsx — direct-import data flow, signal filters, study search, report anchors, example routing and revised homepage composition.
- apps/extension/src/social-studio.css — responsive V2 layout and interaction styles.
- apps/extension/src/studio-examples.ts — six clearly synthetic international scenarios.
- apps/extension/src/StudioIllustration.tsx — original vector illustrations for workshops, subscriptions and cooking.
- apps/extension/src/FeedbackUploadFields.tsx — singular/plural preview detail.
- packages/core/src/social-insights.ts — scenario-specific suggested next steps and validation experiments.
- tests/social-studio.test.ts — import, platform, filtering, file-race, library and route regression checks.

The original checkout and deployment source snapshot contain matching copies of these files. The Cloudflare package receives the compiled application in gaplens-runtime.js; worker.js continues to disable Sites operator-header trust on the independent host.

## Verification completed

- Original project: type checks, 229 tests in 13 files, extension production build, website production build.
- Deployment source: type checks, 238 tests in 14 files, hosted Worker build.
- Cloudflare package: Wrangler deployment dry run; no new bindings.
- Browser walkthrough: direct paste, actual CSV selection/preview/import, source detection, behavior filters, original dialog, Escape close, report export, refresh persistence, library search and backup/restore. No page errors in isolated successful test sessions.
- Six illustrative examples open with six sample comments each and scenario-specific findings. The genuine example retains its three-comment snapshot badge and curated translation.
- Source-correct direct-comment imports tested for all thirteen listed social platforms; these tests validate uploads, not external API authorization or live-comment coverage.
- Responsive home checked at 320, 375, 768, 1200, 1440 and 1920 px widths without horizontal overflow. Primary link CTA ends around y649 on a 375×812 viewport and y442 on a 1200×684 viewport.
- Keyboard skip link focuses the link input. Native dialog Escape close and reduced-motion preference were checked. The expanded platform directory did not overflow a 320 px viewport.
- Built Worker served locally with its own API; V2, direct upload and personal-study refresh checked against the compiled bundle.

## Practical limits

The six international demos are invented, not live platform data. The public deployment has no YouTube API key or connected Qwen/DeepSeek model. Instagram/Facebook approvals, Douyin/RED authorized access and experimental public collectors retain their access restrictions. There is no universal automatic comment collection, screenshot OCR, cloud-synced library or public personal-report sharing in this release. The standard draft is rule-based and requires judgment; UI tests do not establish semantic research accuracy.

## Local start

In the existing GapLens application directory, run `npm run dev`, then open http://127.0.0.1:5173/. Production hosting is independent of that process. Tests: `npm run check`. The deployment source additionally supports `npm run build:site`.

## Next real source

Configure a YouTube Data API key on the server, validate collection against public videos with enabled/disabled comments, and expose actual returned coverage. Keep Instagram/Facebook uploads available while applying for permitted account-owned access. Add curated international recorded cases only after obtaining and documenting real source material.

## Published build

Cloudflare Worker version: 3393ece6-1af5-48c7-b3b3-8462dc7094a8. Public HTTPS returned 200 and the V2 marker. A real YouTube request returned collected metadata, requires_connection for comments, and zero returned comments, matching the missing API key. Public direct import and refresh persistence were exercised. Final screenshots show aligned metric counts and no decorative overlap with the report.
