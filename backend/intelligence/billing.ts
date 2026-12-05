import { analyzeWithUserModel } from "./accounts.ts";

/**
 * GapLens AI plan: RM9 / month via Stripe, powered by DeepSeek V4 Flash on the operator's key,
 * with a fixed monthly report allowance (not unlimited).
 *
 * Disabled unless every server variable is present. Nothing here fabricates a payment: a pass is only issued
 * after Stripe reports a completed checkout with an active subscription, and every AI run re-checks the
 * subscription (cached briefly) and the per-period usage count before calling DeepSeek.
 */
type Env = Record<string, string | undefined>;
type Fetcher = typeof fetch;
export interface PlanStore {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}
export const PLAN_DEFAULTS = { price: "RM9", interval: "month", model: "deepseek-flash", reports: 100 } as const;

export function planConfig(env: Env) {
  const reports = Math.max(1, Math.min(1000, Number(env.GAPLENS_PLAN_MONTHLY_REPORTS) || PLAN_DEFAULTS.reports));
  const model = env.GAPLENS_PLAN_MODEL && /^deepseek-[a-z0-9.-]+$/.test(env.GAPLENS_PLAN_MODEL)
    ? env.GAPLENS_PLAN_MODEL
    : PLAN_DEFAULTS.model;
  const missing = [
    "STRIPE_SECRET_KEY",
    "STRIPE_PRICE_ID",
    "GAPLENS_PASS_SECRET",
    "GAPLENS_PLAN_DEEPSEEK_API_KEY",
  ].filter((k) => !env[k]);
  if (env.GAPLENS_PASS_SECRET && env.GAPLENS_PASS_SECRET.length < 32) missing.push("GAPLENS_PASS_SECRET (≥32 chars)");
  return {
    enabled: missing.length === 0 && env.GAPLENS_PLAN_ENABLED === "1",
    missing,
    price: PLAN_DEFAULTS.price,
    interval: PLAN_DEFAULTS.interval,
    model,
    reports,
  };
}
export function planCapability(env: Env, hasStore: boolean) {
  const c = planConfig(env);
  return {
    enabled: c.enabled && hasStore,
    price: c.price,
    interval: c.interval,
    model: c.model,
    monthly_reports: c.reports,
  };
}
export class PlanError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PlanError";
  }
}
function requireEnabled(env: Env, store?: PlanStore) {
  const c = planConfig(env);
  if (!c.enabled || !store)
    throw new PlanError("The GapLens AI plan isn't switched on for this site yet. No payment was taken.", 503);
  return c;
}

/* Signed pass ------------------------------------------------------------- */
const encoder = new TextEncoder();
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) =>
    c.charCodeAt(0),
  );
async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}
function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!;
  return d === 0;
}
export async function issuePass(env: Env, subscription: string, customer: string) {
  const payload = b64url(encoder.encode(JSON.stringify({ s: subscription, c: customer, i: Date.now() })));
  return "gpl1." + payload + "." + b64url(await hmac(env.GAPLENS_PASS_SECRET!, payload));
}
export async function readPass(env: Env, pass: unknown) {
  if (typeof pass !== "string" || pass.length > 600) throw new PlanError("Your plan access code is missing.", 401);
  const [version, payload, signature] = pass.split(".");
  if (version !== "gpl1" || !payload || !signature) throw new PlanError("This plan access code is not valid.", 401);
  let ok = false;
  try {
    ok = sameBytes(fromB64url(signature), await hmac(env.GAPLENS_PASS_SECRET || "", payload));
  } catch {}
  if (!ok) throw new PlanError("This plan access code is not valid.", 401);
  const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  if (typeof data.s !== "string" || !/^sub_[A-Za-z0-9]+$/.test(data.s) || typeof data.c !== "string")
    throw new PlanError("This plan access code is not valid.", 401);
  return { subscription: data.s as string, customer: data.c as string };
}

/* Stripe ------------------------------------------------------------------ */
async function stripe(env: Env, path: string, init: { method?: string; form?: Record<string, string> } = {}, fetcher: Fetcher = fetch) {
  const r = await fetcher("https://api.stripe.com/v1/" + path, {
    method: init.method || (init.form ? "POST" : "GET"),
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + env.STRIPE_SECRET_KEY,
      ...(init.form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: init.form ? new URLSearchParams(init.form).toString() : undefined,
  });
  const body = (await r.json().catch(() => ({}))) as any;
  if (!r.ok) throw new PlanError("The payment service could not complete this request. No change was made.", 502);
  return body;
}
function safeOrigin(origin: string) {
  const u = new URL(origin);
  if (!["http:", "https:"].includes(u.protocol)) throw new PlanError("Invalid site address.", 400);
  return u.origin;
}
export async function createCheckout(env: Env, origin: string, store?: PlanStore, fetcher?: Fetcher) {
  requireEnabled(env, store);
  const site = safeOrigin(env.GAPLENS_PUBLIC_URL || origin);
  const session = await stripe(
    env,
    "checkout/sessions",
    {
      form: {
        mode: "subscription",
        "line_items[0][price]": env.STRIPE_PRICE_ID!,
        "line_items[0][quantity]": "1",
        success_url: site + "/?plan=success&session_id={CHECKOUT_SESSION_ID}",
        cancel_url: site + "/?plan=cancelled",
        "subscription_data[metadata][product]": "gaplens-ai",
      },
    },
    fetcher,
  );
  if (typeof session.url !== "string" || !session.url.startsWith("https://"))
    throw new PlanError("The payment page could not be opened.", 502);
  return { url: session.url as string };
}
const activeStatus = (s: unknown) => s === "active" || s === "trialing";
function period(sub: any) {
  const item = sub?.items?.data?.[0];
  const start = Number(sub?.current_period_start ?? item?.current_period_start);
  const end = Number(sub?.current_period_end ?? item?.current_period_end);
  return { start: Number.isFinite(start) ? start : 0, end: Number.isFinite(end) ? end : 0 };
}
export async function claimPass(env: Env, sessionId: unknown, store?: PlanStore, fetcher?: Fetcher) {
  requireEnabled(env, store);
  if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]+$/.test(sessionId))
    throw new PlanError("This checkout reference is not valid.", 400);
  const session = await stripe(env, "checkout/sessions/" + sessionId + "?expand[]=subscription", {}, fetcher);
  const sub = session.subscription;
  if (session.status !== "complete" || !sub || typeof sub !== "object" || !activeStatus(sub.status))
    throw new PlanError("Payment is not complete yet. If you were charged, wait a minute and retry.", 402);
  return { pass: await issuePass(env, sub.id, String(session.customer || sub.customer || "")) };
}
async function subscriptionState(env: Env, id: string, store: PlanStore, fetcher?: Fetcher) {
  const key = "plan:sub:" + id;
  try {
    const cached = (await store.get(key, "json")) as any;
    if (cached && cached.until > Date.now()) return cached.value as { active: boolean; start: number; end: number };
  } catch {}
  const sub = await stripe(env, "subscriptions/" + id, {}, fetcher);
  const value = { active: activeStatus(sub.status), ...period(sub) };
  try {
    await store.put(key, JSON.stringify({ until: Date.now() + 10 * 60 * 1000, value }), { expirationTtl: 3600 });
  } catch {}
  return value;
}
const usageKey = (sub: string, start: number) => "plan:usage:" + sub + ":" + start;
async function usage(store: PlanStore, key: string) {
  try {
    const v = Number(await store.get(key, "json"));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}
export async function planStatus(env: Env, pass: unknown, store?: PlanStore, fetcher?: Fetcher) {
  const c = requireEnabled(env, store);
  const { subscription } = await readPass(env, pass);
  const state = await subscriptionState(env, subscription, store!, fetcher);
  const used = state.active ? await usage(store!, usageKey(subscription, state.start)) : 0;
  return {
    active: state.active,
    used,
    limit: c.reports,
    renews_at: state.end ? new Date(state.end * 1000).toISOString() : "",
    model: c.model,
  };
}
export async function createPortal(env: Env, pass: unknown, origin: string, store?: PlanStore, fetcher?: Fetcher) {
  requireEnabled(env, store);
  const { customer } = await readPass(env, pass);
  if (!/^cus_[A-Za-z0-9]+$/.test(customer)) throw new PlanError("No billing account is linked to this code.", 400);
  const site = safeOrigin(env.GAPLENS_PUBLIC_URL || origin);
  const portal = await stripe(env, "billing_portal/sessions", { form: { customer, return_url: site + "/" } }, fetcher);
  return { url: String(portal.url || "") };
}
export async function analyzeWithPlan(
  env: Env,
  pass: unknown,
  signals: unknown,
  profile: unknown,
  options: { language?: string; store?: PlanStore; fetcher?: Fetcher; signal?: AbortSignal } = {},
) {
  const c = requireEnabled(env, options.store);
  const { subscription } = await readPass(env, pass);
  const state = await subscriptionState(env, subscription, options.store!, options.fetcher);
  if (!state.active) throw new PlanError("Your GapLens AI plan is not active. Renew it to continue.", 402);
  const key = usageKey(subscription, state.start);
  const used = await usage(options.store!, key);
  if (used >= c.reports)
    throw new PlanError(
      `You have used all ${c.reports} AI reports for this month. Your evidence reports still work; AI resets on renewal.`,
      429,
    );
  const result = await analyzeWithUserModel(
    { kind: "deepseek", secret: env.GAPLENS_PLAN_DEEPSEEK_API_KEY, model: c.model },
    signals,
    profile,
    { language: options.language, fetcher: options.fetcher, signal: options.signal },
  );
  const ttl = Math.max(86400, (state.end || Date.now() / 1000 + 35 * 86400) - Date.now() / 1000 + 86400);
  try {
    await options.store!.put(key, JSON.stringify(used + 1), { expirationTtl: Math.round(ttl) });
  } catch {}
  return { ...result, provider: "gaplens-plan", plan: { used: used + 1, limit: c.reports } };
}

/** Local edition store: a small JSON file next to the project (never committed). */
export function fileStore(path: string): PlanStore {
  let memory: Record<string, { v: string; exp: number }> | null = null;
  const load = async () => {
    if (memory) return memory;
    try {
      const { readFile } = await import("node:fs/promises");
      memory = JSON.parse(await readFile(path, "utf8"));
    } catch {
      memory = {};
    }
    return memory!;
  };
  return {
    async get(key) {
      const m = await load();
      const row = m[key];
      if (!row || row.exp < Date.now()) return null;
      return JSON.parse(row.v);
    },
    async put(key, value, { expirationTtl }) {
      const m = await load();
      m[key] = { v: value, exp: Date.now() + expirationTtl * 1000 };
      const { writeFile, mkdir } = await import("node:fs/promises");
      const { dirname } = await import("node:path");
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify(m), { mode: 0o600 });
    },
  };
}
