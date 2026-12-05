# GapLens

**Your audience already told you what to create next. GapLens finds it.**

Analyse audience comments alongside a video transcript, compare two videos, trace suggestions to source quotes, and export a concise PDF. Analysis covers transcript text and comments; it does not inspect video footage or sound.

## Run locally

Requires Node.js 22.12 or later:

```sh
npm ci
npm run dev
```

Open the address printed by the server. Examples and comment imports work without an AI key. For generative joint analysis, choose a supported personal model connection or a signed-in local Claude Code installation. Hosted visitors cannot use the operator's local subscription.

```sh
npm run check
```

## Reviewed source release — 5 December 2026

The December joint-analysis source extends the pre-existing GapLens project. This release fixes shared YouTube quota abuse, incomplete A/B evidence in PDF exports, stale transcript findings, and a development dependency advisory. **541 tests, type checks and both builds passed.** See [release verification](docs/release-security-2026-12-05.md).

Hosted collection requires the `PUBLIC_COLLECTION_GATE` Durable Object binding and migration included in both Wrangler configs. A missing or unavailable binding blocks public collection; manual comment import remains usable. The default shared limits are 20 requests per network per UTC day, 200 per site per day, 4 per network per minute, with bounded concurrency. Failed and cached collection attempts count; this is an application limit, not an account billing cap.

Secrets belong in local environment files or hosting Secret bindings. Do not commit real keys, local caches or user research. The supplied source differs from the earlier Darkroom free-beta deployment; uploading this repository does not update that website. For a separate preview use `deploy/wrangler.joint.jsonc` and configure its own secrets.

The test suite uses simulated model/platform responses. Live credentialed AI analysis and current production behaviour were not revalidated for this release. Existing project eligibility for the hackathon still needs the organiser's confirmation.

---

The following are historical development notes. Their older features, pricing and test results are not claims about this release or the current hosted site.

# GapLens 联合分析升级 · 2026-12-04

新增“视频内容 × 观众评论”联合分析：逐字稿（公开字幕 / SRT / VTT / TXT / 粘贴）与真实评论一起分析，引文与时间戳经程序逐字校验，并由第二轮独立复核“引用是否支持结论”；双视频分别分析、单侧可重试后再对比；精简 PDF 与网页结论一致。分析范围仅为逐字稿文字与评论，不分析画面或声音。详见 [联合分析升级记录](docs/joint-analysis-2026-12-04.md)。本轮未部署。

---

# GapLens 演示版 · 2026-10-25

本次演示包、API 状态及 PDF 使用方法见 [演示与 API 说明](docs/demo-2026-10-25.md)。

- 推荐直接使用 `GapLens-Demo` 中的 `Start GapLens.command`，无需安装项目依赖；需要 Node.js 22.12+。
- 本机网站：`http://127.0.0.1:5194/`。Claude Code 已登录且有额度时可真实分析评论。
- 开发模式：`npm ci`，然后 `npm run dev`；默认端口 5173，也支持 `npm run dev -- --port 5194`。
- 验证：`npm run check`；重新生成独立演示包：`npm run build:portable`。
- “下载精简 PDF”直接生成文件；“Full evidence (.md)”保留完整评论证据。规则报告与真实 AI 报告会分别标记。
- 公共网站不使用本机 Claude 账号。公开版可使用访客自己的受支持 API Key，经连接测试后运行。

以下为历史功能说明，旧测试数量和旧网络测试结果不代表本次验证结果。

---

# Redesign + AI model choice · 20 October 2026

- New single design system in `apps/extension/src/styles/` (tokens, base, shell, home, report, plan, panels) replaces the layered `social-studio` / `competition-v3` / `workspace-v4` / `clarity` / `creator-workbench` stylesheets. Type is self-hosted (Bricolage Grotesque for the product voice, Newsreader for audience comments).
- Header → **AI model**: GapLens AI plan (RM9/month, DeepSeek V4 Flash, 100 reports), Sign in with OpenRouter, Sign in with ChatGPT (local edition), or a DeepSeek/OpenAI/Anthropic/Gemini API key. Every connection must pass a real test analysis before it can be used; failing ones are switched off. See [docs/ai-models-and-plan.md](docs/ai-models-and-plan.md).

# Creator workflow edition · 19 October 2026

YouTube-first examples, a continuous decision report, reference videos, public-source industry research and English/Chinese UI. Read [the competition guide](docs/competition-demo.md) for exact demo steps, verified capabilities and remaining API setup.

# GapLens — Your next idea is in the comments

An English-first social research experience for students, creators, product teams and curious people. Paste a post or video link, inspect exactly what was retrieved, and follow audience statements into pain points and testable next steps. Built by extending the existing GapLens React / WXT workspace; the previous workspace and data contracts remain available internally.

## Run locally

Node.js 22.12+ is required. Run `npm ci` when dependencies are missing, then `npm run dev`. Open http://127.0.0.1:5173/. Run `npm run check` for type checks, the test suite and both web / extension production builds. No account or model key is needed for examples, upload, storage or explainable draft analysis.

## Creator workflow upgrade

The final report chapter now includes creator settings (audience, goal, available time and equipment), transcript import, coverage review, reference-study coverage comparisons and an action tracker. The same report remains the main interface, with a shortcut to next steps.

- Import an SRT, VTT or TXT transcript, or paste timestamped text once. Public YouTube captions can be tried but are not guaranteed; failed lookup preserves the supplied transcript. Imports default to excerpts. Only a user-declared full transcript permits “not located in full transcript”.
- Keyword matches are candidates, never automatic proof of coverage. Manual and local Claude reviews retain comment IDs and transcript indices, with timestamp links to the actual source. AI results with invalid citations are rejected.
- Creator settings, comment, transcript or language changes invalidate stale reviews. Sample studies remain separate from source-backed studies and never trigger the AI coverage endpoint.
- Save a proposed action, update its status and attach a follow-up study. Before/after counts use separate captured-sample denominators; they are not causal performance or retention claims.
- JSON workspace backups include creator settings, transcripts, reviews and actions. Markdown exports include the production workflow. Storage remains browser-local, without account sync.

See [the upgrade verification record](docs/creator-workflow-verification.md) for live-test results and limitations.

## Primary experience

- One social URL, optional research focus, one continuous report.
- Source context kept separate from audience evidence.
- Actual captured-record counts, source-scoped authors, original dates and coverage.
- Pain, switching, workaround and purchase/pay text-matched expressions. Expressions may overlap and are not verified transactions.
- Trace a specific quote to a suggested validation experiment; open full originals in a keyboard-accessible dialog.
- Upload UTF-8 TXT / CSV or paste comments directly. Preview before saving; preserve unknown dates and deduplicate repeated records. Files are read locally (5 MB / 500 records per file).
- English Markdown report export; local study library and JSON backup/restore. Restoring replaces the local workspace. Browser origins do not share storage.
- Optional Qwen / DeepSeek suggestions from up to 30 real comments, displayed separately with evidence citations. The signed-in local Claude Code subscription is available on the demo Mac. Hosted visitors do not inherit it.

## Platform access

| Platform | Implemented route | Actual boundary |
| --- | --- | --- |
| Bilibili | Experimental public web metadata / first comment page | Locally returned three records; can be blocked elsewhere. Not an official guaranteed API or full discussion. |
| YouTube | Experimental logged-out public reader; optional official API collector | Public reader: up to 200 comments / 12 requests, including accessible replies. Official API with a server key: up to 500 records. Network restrictions and disabled comments can prevent collection. |
| TikTok | Public oEmbed context | Adapter tested; live test timed out. No arbitrary comment retrieval. |
| Instagram | Official account-bound media / comments adapter | Requires professional account, developer app, reviewed permissions and server token. No actual app available for authorized live testing. |
| Facebook | Official numeric Page post / comments adapter | Requires approved Page permissions/token. Does not claim private/group/Reels/any competitor access. |
| X | Official public oEmbed context | Context adapter; no reply retrieval. |
| Douyin, Xiaohongshu, Reddit, LinkedIn, Threads, Pinterest, Snapchat | Link recognition and user-provided comments | No claim of automatic comment collection. Connections explains approved routes and current limits. |

There is a genuine recorded AirPods comparison at `?example=airpods`: three returned Chinese comments captured on 14 October 2026, with original source IDs and dates plus curated English translations. It is explicitly labeled a snapshot. The three other routes (`?demo=earbuds`, `?demo=skincare`, `?demo=learning`) contain invented, visibly labeled comments.

## Files and deployment

`apps/extension/src/SocialStudio.tsx` is the production UI; `src/styles/` defines the visual system; `AIModelPanel.tsx` and `ai-accounts.ts` hold the AI model choice, with server routes in `backend/intelligence/accounts.ts` and `billing.ts`. `verified-review.ts` and `verified-headphones.json` supply the recorded case. `studio-examples.ts` supplies illustrative cases. `packages/core/src/social-insights.ts` supplies explainable themes; `social-study.ts` validates metadata and cache payloads. `backend/intelligence/social.ts` implements platform collection and capability descriptions. The legacy workspace remains exported from App.tsx and its regression tests continue to run.

The Sites deployment snapshot adds `backend/intelligence/site-handler.ts`, `scripts/build-hosted-site.mjs` and `npm run build:site`. It packages this same UI and server routes as a Worker. Model and Meta secrets stay server-side; anonymous users do not inherit operator Meta credentials or paid model access. Actual hosted collection can differ from local collection because platforms apply network restrictions.

There is no background monitoring, complete-network crawler, cross-device account sync or automated video production in this release. The only user sign-ins are the AI-provider logins described above. Connections provides honest setup guides, not an unconfigured login button.
