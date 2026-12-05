# GapLens competition edition — 16 October 2026

Open the existing local demo:

- Home: http://127.0.0.1:5173/
- Complete illustrative YouTube workflow: http://127.0.0.1:5173/?demo=creator-tutorial
- Captured YouTube study: http://127.0.0.1:5173/?example=youtube
- Two-video comparison: http://127.0.0.1:5173/?compare=demo
- Bilingual user guide: http://127.0.0.1:5173/?guide=1

This edition is for the requested competition demo. The existing public Cloudflare deployment was not changed.

## What judges can try

1. Choose **Try the YouTube demo**. The 60 illustrative comments produce an immediate report: an evidence-linked decision, exact sample counts, highlighted words, smaller issues, a proposed next-video brief, curated reference videos and public industry/competitor research.
2. Open the real YouTube study. It contains **15 curated short originals** from freeCodeCamp's public Python course, captured on 16 October 2026, with native comment permalinks. One creator comment is identified and excluded from audience metrics. This is a saved snapshot, not a live API request or the complete discussion.
3. Choose **Analyze new video**, paste a public YouTube URL and choose **Analyze video**. The local competition edition now reads real public comment pages without a supplied API key and opens a source-backed report. The iPhone comparison `e9WGaciZgsc` returned **44 originals (34 main comments and 10 replies)**; the Python tutorial `rfscVS0vtbw` returned **200 live comments**. The explicitly labeled saved example remains available separately.
4. Press **Research this direction**. The working public-source connectors query Hacker News discussions and mapped GitHub repositories. The demonstrated `tutorial hell` / `freeCodeCamp` query returned **18 source excerpts**: 12 Hacker News discussions and 6 GitHub issues. Counts are separate from video comments.
5. Change the topic and competitor names. Unknown competitors receive explicit verification/search links instead of guessed ownership. A failed or invalid response retains the previous trusted result and reports its state.
6. Open references. Video titles and creators were verified through YouTube's public oEmbed endpoint. Web-development, Python and cooking references differ; unknown topics get targeted search links. Reference videos' comments, footage and retention were not analyzed.
7. Compare two saved studies or use the 60/40-comment comparison demo. Each source has its own count and originals. The report offers reference-video links without inventing a quality winner.
8. Export a brief. It includes the complete original comment sample, reference links, public research excerpts and competitive-positioning sources. The 60-comment export was checked against all 60 original texts.
9. Switch English / 简体中文. UI and suggestions switch together; source comments, real titles, authors and URLs remain original.

## YouTube capture

The Chrome developer extension is version **2.2.0**. Download it from the local site's Extension panel or use `GapLens-Competition-Chrome-2.2.0.zip` next to this document.

Unzip, open `chrome://extensions`, enable Developer mode, choose Load unpacked, and select the extracted folder. Refresh a normal YouTube watch page and open GapLens's side panel.

**Load & capture comments** is user-triggered. With loading enabled it temporarily scrolls, reads a bounded visible sample, and restores the prior position. It handles hidden comment placeholders and identifies the creator by the channel link. The maximum is 100 comments per batch, not the full comment section. Replies appear only if actually loaded. Shorts are not supported.

The shared production capture function was exercised on the actual YouTube Python-course page: **20 comments**, including **1 creator comment**, were retrieved with source permalinks and the original scroll position restored. DOM fixture tests cover cancellation, changed videos, hidden placeholders, deduplication and bounds. Installed-extension browser-permission/messaging end-to-end testing was not performed in the user's Chrome profile.

## Real API entry points

As selected by the user, this edition does not invent credentials or pretend that live LLM access has been enabled.

- YouTube public-web collection: enabled on the local development server and portable competition bundle. Experimental, logged-out, fixed YouTube endpoints, no private credentials. Bounded to 200 comments, 12 network requests and 28 seconds. Disabled, sign-in-only, blocked and changed-format pages return actionable notices; this is not guaranteed complete coverage.
- YouTube official server API: key not configured. The official collector supports bounded pagination of comments and replies, with preserved partial results and safe error reasons. The old collection route now uses the same collector and supports Shorts URL parsing.
- AI: Qwen and DeepSeek keys are not configured. Standard reports use explicit local rules and prepared source data, not live model output.
- Future AI routing: `/api/analyze` accepts `provider: "auto"`, selects only configured providers, and attempts a fallback within a shared budget. Invalid credentials receive a cooldown. Selection is based on availability and language preference, not a claimed universal quality ranking.
- Qwen accepts official regional endpoints, including Singapore. Match `QWEN_REGION` and the key region; use the blank `.env.example` template. DeepSeek keeps its documented `deepseek-flash` contract.
- Configuration links remain in Connections → Analysis providers → Connect a real API later. Keys belong on the server, never in browser storage or a public URL.
- Instagram, TikTok, Facebook and X retain honest access/import paths. Domestic platforms are absent from the main picker and homepage; existing historical data/adapters remain readable.

## Design and psychology

The design uses editorial typography, a restrained blue accent, a strong decision card, thin rules and a single comment-to-insight motion. The report is one continuous view with sticky section navigation. Numeric emphasis uses actual sample counts and denominators, not invented scores.

Design references:

- Linear, [How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui): reduced visual noise and clearer hierarchy.
- [Stripe Payments](https://stripe.com/payments): demonstrate a working output alongside the proposition.
- [Lusion](https://lusion.co/): a deliberate signature interaction rather than motion on every element.

Decision-support references:

- NN/G, [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/): keep setup and specialist controls secondary.
- NN/G, [Recognition rather than recall](https://www.nngroup.com/articles/recognition-and-recall/): visible examples and contextual next actions reduce the need to remember instructions.
- NN/G, [Trustworthy design](https://www.nngroup.com/articles/trustworthy-design/): inspectable evidence, clear limitations and source links.

These inform the implementation; willingness to subscribe has not been measured. No invented customers, conversion claims, awards or payment functionality were added.

## Verification

- TypeScript: passed for the app, shared packages and extension.
- Automated tests: **327 passed across 20 files**, including 317 original-project tests and hosted transport coverage. Added regressions for public page/entity parsing, reply pagination, deduplication, caps, denied access, preserved partial records, the prominent new-video action and sound-demo intent.
- Production app, extension and hosted-package builds: passed. No publication was performed.
- Browser layout: home, English report, Chinese report and comparison checked at **320, 375, 768, 1200 and 1440 pixels**. No horizontal overflow, duplicate IDs in comparison or JavaScript page errors were observed.
- Offline presentation: blocking external browser requests still produced the 60-comment demo, 18 saved research excerpts and reference metadata. External videos/links require connectivity to open.
- Live public research: working HN and GitHub results verified through the UI; failures and invalid payloads retain the prior trusted result.
- Export: all **60/60** original demo texts preserved, plus reference, market and competitor sections.
- Guide: six bilingual chapters; print-to-PDF produced four nonempty pages.
- ZIP: local download returns a real ZIP, version 2.2.0, YouTube host permissions only.
- AI routing: request contract, region validation, exact evidence citations, fallback, cooldown and short original quotes tested with controlled provider fixtures. No live-key test was possible without credentials.

## Main changes

- `SocialStudio.tsx`: YouTube-first presentation, source snapshot, report orchestration and export integration.
- `CompetitionKit.tsx`, `competition-v3.css`: decision highlights, reference videos, public research and visual redesign.
- `reference-catalog.ts`, `reference-videos.json`, `competitor-positioning.json`: verified reference metadata and published-positioning sources.
- `research-export.ts`: report appendices with source links.
- `youtube-snapshot.json`, `market-snapshot.json`: disclosed, captured public examples.
- `PlatformIntake.tsx`: overseas-first platform picker.
- `GuideBook.tsx`, `i18n/*`: updated bilingual instructions.
- `youtube/loaded-comments.ts`, `youtube.content.ts`, `ExtensionCapture.tsx`: bounded user-triggered batch capture.
- `market-research.ts`: public-source retrieval, ownership mapping, short excerpts and validation.
- `providers.ts`, `api.ts`: international Qwen configuration and availability-based AI routing.
- `social.ts`, `collectors.ts`, `youtube-comments.ts`: consistent collection, exact example fallback and actionable errors.
- `vite.demo.config.ts`: local extension ZIP download.
- Existing tests expanded for relevance, data integrity, regional configuration, routing and capture.

The original project is retained at `outputs/gaplens` (the existing symlink); no replacement repository was created.

## Portable presentation package

`GapLens-Competition-Demo.zip` contains a self-contained server and all bundled assets. Unzip, run `node start.mjs` with Node.js 22.12+, and open http://127.0.0.1:5190/?demo=creator-tutorial. It needs no dependency installation and starts without private API credentials. The bundle was started and checked through the browser: 60-comment demo, 18 research excerpts, reference links, live public YouTube collection and extension download all worked.

## 16 October follow-up: verified link-to-report fix

The previous edition only requested oEmbed metadata when no API key existed. Browser capture tests did not verify the website submit path. This edition fixes that missing path instead of requiring users to copy every comment.

The interface returns to a warm off-white, forest and lime palette. The homepage places the input beside the headline rather than below a decorative preview. **Analyze new video** stays visible in the sticky header and at the beginning of each report. It clears the form, switches back to link mode and focuses the input while preserving saved studies.

A real sound-test request is classified as a request to demonstrate the product, not an unsupported diagnosis of poor narration/music. Opposing “no need” comments are excluded from the supporting count.

Further live browser checks: all 44 originals appeared in the Markdown export, all had native comment permalinks, the report survived a reload, and a simulated failed refresh retained all 44 saved originals. English/Chinese report coverage and actions were checked. Five viewport sizes passed with no overflow or page errors. Official API pagination remains fixture-tested rather than live-key tested.

New/updated files: `backend/intelligence/youtube-public.ts`, `api.ts`, `social.ts`, `packages/core/src/social-study.ts`, `creator-insights.ts`, `packages/shared/types/src/index.ts`, `SocialStudio.tsx`, `PlatformIntake.tsx`, `GuideBook.tsx`, `workspace-v4.css`, bilingual copy, favicon and regression tests. The portable runtime opts in with `GAPLENS_LOCAL_DEMO=1`; the existing public Cloudflare deployment is unchanged. The local Vite server enables the reader by default; `YOUTUBE_PUBLIC_WEB=0` disables it.
