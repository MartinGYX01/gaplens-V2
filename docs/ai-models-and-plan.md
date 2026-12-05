# AI models, user accounts and the GapLens AI plan

Updated 20 October 2026. Evidence reports never need a model; every option below only adds written, comment-cited advice.

## What users can choose (header → **AI model**)

| Option | How the user connects | Who pays | Where it works |
| --- | --- | --- | --- |
| GapLens AI plan | Subscribe (Stripe Checkout, RM9/month) | Subscriber → operator's DeepSeek key | Local edition and hosted sites with a usage store |
| OpenRouter | **Sign in with OpenRouter** (official OAuth PKCE). One login covers Claude, Gemini, GPT, DeepSeek and others | The user's OpenRouter credits | Local and hosted |
| ChatGPT | **Sign in with ChatGPT** (official plan-usage OAuth, Plus/Pro) | The user's ChatGPT allowance | **Local edition only** — OpenAI limits plan usage to open-source/locally hosted apps; hosted/paid products need OpenAI approval (waitlist) |
| DeepSeek / OpenAI / Anthropic / Gemini API key | Paste a key; the panel links to each console's key page | The user's API account | Local and hosted |
| Claude Code (this computer) | Already signed in through the official CLI | The local subscription | Local demo device only (unchanged) |

Claude and Gemini consumer subscriptions cannot be used: Anthropic prohibits third-party use of subscription authentication (February 2026) and Google offers no sanctioned third-party subscription login. The panel says so and points to OpenRouter or an API key.

## "Verify, otherwise switch it off"

1. After a key is pasted or a sign-in completes, the server lists the account's real chat models (`/api/models/list`) so users pick an existing id.
2. `/api/models/verify` runs a **real analysis** on a fixed, clearly synthetic six-comment test set with the production prompt. It passes only if the reply is parseable and at least one recommendation cites the supplied comment ids.
3. Only a passed connection can be selected. A failure (rejected key, no credit/rate limit, unknown model, unusable output, network) marks it **Failed · switched off** with the reason; the user can fix and retest.
4. If a selected connection later fails during a real report with an auth, quota or model error, it is switched off automatically and the user is asked to choose again.

## Security

- Provider endpoints are fixed in `backend/intelligence/accounts.ts`; users choose a provider and model id, never a URL.
- Keys and OAuth tokens live only in the user's browser (`gaplens:ai-settings:v1`). They are excluded from workspace backups and exports, sent per request, used for one upstream call and never stored or logged by the server.
- ChatGPT redirect URIs are restricted to `http://127.0.0.1:<port>/auth/chatgpt/callback`; the callback state is checked against the browser's PKCE session.
- Illustrative (sample) comments are never sent to any model.

## GapLens AI plan (RM9/month)

- Model: DeepSeek V4 Flash (`deepseek-flash`, official API). Allowance: 100 AI reports per Stripe billing period, up to 30 audience comments each.
- Cost check (official DeepSeek prices, October 2026, peak hours): ≈ 8k input + 2k output tokens per report ≈ US$0.005; 100 reports ≈ US$0.5 ≈ RM2.2. Stripe Malaysia takes ≈ 3% + RM1 per card payment plus 0.7% Billing, so ≈ RM7.7 of each RM9 reaches you. Re-check prices before launch.
- Flow: `/api/plan/checkout` → Stripe Checkout (subscription) → return to `/?plan=success&session_id=…` → `/api/plan/claim` verifies the completed session and active subscription with Stripe and issues a signed access code → each `/api/analyze` with `provider: "plan"` re-checks the subscription (cached ≤10 min) and the period's usage count before calling DeepSeek. Cancelled or unpaid subscriptions stop immediately after the cache window.
- Subscribers manage/cancel via the Stripe customer portal (`/api/plan/portal`). The access code can be copied to another browser.
- Off by default. To switch on locally: set the variables in `.env.example` (`GAPLENS_PLAN_ENABLED=1`, Stripe keys, a recurring RM9 monthly Price, `GAPLENS_PASS_SECRET`, `GAPLENS_PLAN_DEEPSEEK_API_KEY`) and restart `npm run dev`. Enable the Stripe customer portal in the Dashboard.
- Hosted Worker: pass a KV namespace as `runtime.plan` (e.g. bind `PLAN_STORE` and call the worker with `{ cache: env.YOUTUBE_CACHE, plan: env.PLAN_STORE }`). Without a store the plan stays off. The current public deployment is a shared preview and keeps the plan off.

## Not done / needs your accounts

- No real Stripe, DeepSeek, OpenRouter, OpenAI, Anthropic or Gemini call was made from the build environment (network restricted). All flows are covered by mocked-upstream tests; run one real check of each before relying on it.
- No webhooks yet (status is read live from Stripe). KV usage counters are not atomic; concurrent requests at the limit can overshoot by a request or two.
- No account system: the plan is tied to a signed access code, not an email login. Losing the code means restoring through Stripe support/portal.
- Local-model coverage review (transcript audit) still uses Claude Code on the demo device only.
