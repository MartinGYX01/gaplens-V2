import { describe, expect, it } from "vitest";
import {
  analyzeWithPlan,
  claimPass,
  createCheckout,
  issuePass,
  planCapability,
  planStatus,
  readPass,
  type PlanStore,
} from "../backend/intelligence/billing";
import { createSampleWorkspace } from "@gaplens/core";

const env = {
  GAPLENS_PLAN_ENABLED: "1",
  STRIPE_SECRET_KEY: "sk_test_123",
  STRIPE_PRICE_ID: "price_rm9",
  GAPLENS_PASS_SECRET: "x".repeat(40),
  GAPLENS_PLAN_DEEPSEEK_API_KEY: "sk-operator-123456",
};
function memoryStore(): PlanStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async get(key) {
      const v = data.get(key);
      return v === undefined ? null : JSON.parse(v);
    },
    async put(key, value) {
      data.set(key, value);
    },
  };
}
const comments = () =>
  createSampleWorkspace()
    .signals.slice(0, 2)
    .map((s) => ({ ...s, provenance: "manual" as const }));
function stripeAndDeepSeek(subscription: Record<string, unknown> = { status: "active", current_period_start: 1000, current_period_end: 2000 }) {
  const calls: string[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push(String(url));
    if (String(url).startsWith("https://api.stripe.com/v1/checkout/sessions/"))
      return Response.json({ status: "complete", customer: "cus_1", subscription: { id: "sub_1", ...subscription } });
    if (String(url) === "https://api.stripe.com/v1/checkout/sessions")
      return Response.json({ url: "https://checkout.stripe.com/c/pay/cs_test_1", body: init.body });
    if (String(url).startsWith("https://api.stripe.com/v1/subscriptions/")) return Response.json({ id: "sub_1", ...subscription });
    if (String(url) === "https://api.deepseek.com/chat/completions") {
      const body = JSON.parse(String(init.body));
      const ids = JSON.parse(body.messages[1].content.replace(/^DATA:\n/, "")).evidence.map((e: any) => e.id);
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                recommendations: [{ title: "T", rationale: "R", next_step: "N", evidence_ids: [ids[0]], model: body.model }],
              }),
            },
          },
        ],
      });
    }
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

describe("GapLens AI plan (RM9 / month, DeepSeek V4 Flash)", () => {
  it("stays off until every server setting and a usage store exist", () => {
    expect(planCapability({}, true).enabled).toBe(false);
    expect(planCapability({ ...env, GAPLENS_PLAN_ENABLED: undefined }, true).enabled).toBe(false);
    expect(planCapability(env, false).enabled).toBe(false);
    expect(planCapability(env, true)).toEqual({
      enabled: true,
      price: "RM9",
      interval: "month",
      model: "deepseek-flash",
      monthly_reports: 100,
    });
  });

  it("refuses to start checkout while disabled — no payment can be taken", async () => {
    await expect(createCheckout({}, "http://127.0.0.1:5173", memoryStore())).rejects.toMatchObject({ status: 503 });
  });

  it("creates a monthly subscription checkout with the configured RM9 price", async () => {
    let form = new URLSearchParams();
    const fetcher = (async (_url: string, init: RequestInit) => {
      form = new URLSearchParams(String(init.body));
      return Response.json({ url: "https://checkout.stripe.com/c/pay/cs_test_1" });
    }) as unknown as typeof fetch;
    const out = await createCheckout(env, "http://127.0.0.1:5173", memoryStore(), fetcher);
    expect(out.url).toMatch(/^https:\/\/checkout\.stripe\.com/);
    expect(form.get("mode")).toBe("subscription");
    expect(form.get("line_items[0][price]")).toBe("price_rm9");
    expect(form.get("success_url")).toContain("{CHECKOUT_SESSION_ID}");
  });

  it("issues a signed pass only for a completed, active subscription", async () => {
    const ok = stripeAndDeepSeek();
    const { pass } = await claimPass(env, "cs_test_1", memoryStore(), ok.fetcher);
    expect(await readPass(env, pass)).toEqual({ subscription: "sub_1", customer: "cus_1" });
    const unpaid = stripeAndDeepSeek({ status: "incomplete" });
    await expect(claimPass(env, "cs_test_2", memoryStore(), unpaid.fetcher)).rejects.toMatchObject({ status: 402 });
    await expect(readPass(env, pass.slice(0, -2) + "zz")).rejects.toMatchObject({ status: 401 });
    await expect(readPass({ ...env, GAPLENS_PASS_SECRET: "y".repeat(40) }, pass)).rejects.toMatchObject({ status: 401 });
  });

  it("runs DeepSeek V4 Flash on the operator key and counts usage per billing period", async () => {
    const store = memoryStore();
    const { calls, fetcher } = stripeAndDeepSeek();
    const pass = await issuePass(env, "sub_1", "cus_1");
    const out = await analyzeWithPlan(env, pass, comments(), {}, { store, fetcher });
    expect(out.provider).toBe("gaplens-plan");
    expect(out.model).toBe("deepseek-flash");
    expect(out.plan).toEqual({ used: 1, limit: 100 });
    expect(calls).toContain("https://api.deepseek.com/chat/completions");
    expect(await planStatus(env, pass, store, fetcher)).toMatchObject({ active: true, used: 1, limit: 100 });
  });

  it("stops at the monthly allowance without calling the model", async () => {
    const store = memoryStore();
    const { calls, fetcher } = stripeAndDeepSeek();
    const pass = await issuePass({ ...env }, "sub_1", "cus_1");
    await store.put("plan:usage:sub_1:1000", "100", { expirationTtl: 60 });
    await expect(analyzeWithPlan(env, pass, comments(), {}, { store, fetcher })).rejects.toMatchObject({ status: 429 });
    expect(calls).not.toContain("https://api.deepseek.com/chat/completions");
  });

  it("refuses a cancelled subscription", async () => {
    const { fetcher } = stripeAndDeepSeek({ status: "canceled", current_period_start: 1000 });
    const pass = await issuePass(env, "sub_1", "cus_1");
    await expect(analyzeWithPlan(env, pass, comments(), {}, { store: memoryStore(), fetcher })).rejects.toMatchObject({
      status: 402,
    });
  });

  it("reads the billing period from subscription items on newer Stripe API versions", async () => {
    const store = memoryStore();
    const { fetcher } = stripeAndDeepSeek({ status: "active", items: { data: [{ current_period_start: 5000, current_period_end: 9000 }] } });
    const pass = await issuePass(env, "sub_1", "cus_1");
    await analyzeWithPlan(env, pass, comments(), {}, { store, fetcher });
    expect(store.data.has("plan:usage:sub_1:5000")).toBe(true);
  });
});
