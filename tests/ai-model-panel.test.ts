import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../apps/extension/entrypoints/sidepanel/App";
import { socialConnections } from "../backend/intelligence/social";
import { readAISettings } from "../apps/extension/src/ai-accounts";

let root: Root, host: HTMLDivElement;
const settings = (extra: object = {}) => ({
  connections: [
    { id: "ok", kind: "deepseek", model: "deepseek-flash", secret: "sk-test-000000", status: "verified", checked_at: "2026-10-20T00:00:00Z" },
    { id: "bad", kind: "openai", model: "gpt-x", secret: "sk-test-111111", status: "failed", error: "OpenAI rejected this key or sign-in. Reconnect the account." },
  ],
  choice: "conn:ok",
  pass: "",
  ...extra,
});
let analyze: (body: any) => Response;
const requests: { url: string; body: any }[] = [];
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  requests.length = 0;
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute("open", ""); }) });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.removeAttribute("open"); }) });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  analyze = (body) =>
    Response.json({
      provider: "user",
      model: "deepseek-flash",
      result: { classifications: [], recommendations: [{ title: "Explain setup", rationale: "Viewers ask.", next_step: "Film it.", evidence_ids: [body.signals[0].id] }] },
      analyzed_count: body.signals.length,
    });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ url, body });
    if (url === "/api/capabilities")
      return Response.json({
        social: socialConnections({}),
        providers: [],
        accounts: { keys: ["deepseek", "openai", "anthropic", "gemini"], openrouter: true, chatgpt: true },
        plan: { enabled: false, price: "RM9", interval: "month", model: "deepseek-flash", monthly_reports: 100 },
      });
    if (url === "/api/analyze") return analyze(body);
    return Response.json({ error: "unexpected" }, { status: 404 });
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});
async function mount() {
  await act(async () => root.render(createElement(App)));
  await act(async () => {});
}
const button = (text: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(text));

it("lists the RM9 plan honestly when payments are not switched on", async () => {
  await mount();
  await act(async () => button("AI model")!.click());
  const panel = host.querySelector(".ai-panel")!;
  expect(panel.textContent).toContain("RM9");
  expect(panel.textContent).toContain("100 AI reports every month");
  expect(panel.textContent).toContain("Not switched on yet");
  expect(panel.querySelector<HTMLButtonElement>(".ai-plan .s-primary")).toBeNull();
});

it("only verified connections can be chosen; failed ones stay switched off with the reason", async () => {
  localStorage.setItem("gaplens:ai-settings:v1", JSON.stringify(settings()));
  await mount();
  await act(async () => button("AI model")!.click());
  const cards = Array.from(host.querySelectorAll<HTMLElement>(".ai-connection"));
  const failed = cards.find((c) => c.dataset.status === "failed")!;
  expect(failed.textContent).toContain("rejected this key");
  expect(failed.querySelector<HTMLButtonElement>(".ai-actions button")!.disabled).toBe(true);
  const ok = cards.find((c) => c.dataset.status === "verified")!;
  expect(ok.className).toContain("is-chosen");
});

it("sends the chosen user model to the analysis endpoint and labels the report with it", async () => {
  localStorage.setItem("gaplens:ai-settings:v1", JSON.stringify(settings()));
  window.history.replaceState(null, "", "/?example=youtube");
  await mount();
  await act(async () => {});
  const generate = Array.from(host.querySelectorAll<HTMLButtonElement>(".s-model-section button")).find((b) =>
    b.textContent?.includes("Generate AI report"),
  )!;
  await act(async () => generate.click());
  await act(async () => {});
  const call = requests.find((r) => r.url === "/api/analyze")!;
  expect(call.body.provider).toBe("user");
  expect(call.body.credential).toEqual({ kind: "deepseek", secret: "sk-test-000000", model: "deepseek-flash" });
  expect(call.body.signals.length).toBeLessThanOrEqual(30);
  expect(call.body.signals.every((s: any) => s.provenance !== "sample")).toBe(true);
  expect(host.querySelector(".s-model-results")?.textContent).toContain("DeepSeek · deepseek-flash");
});

it("switches a connection off when its key is rejected during a real run", async () => {
  localStorage.setItem("gaplens:ai-settings:v1", JSON.stringify(settings()));
  window.history.replaceState(null, "", "/?example=youtube");
  analyze = () => Response.json({ error: "DeepSeek rejected this key or sign-in. Reconnect the account.", reason: "auth" }, { status: 401 });
  await mount();
  await act(async () => {});
  await act(async () =>
    Array.from(host.querySelectorAll<HTMLButtonElement>(".s-model-section button"))
      .find((b) => b.textContent?.includes("Generate AI report"))!
      .click(),
  );
  await act(async () => {});
  const saved = readAISettings();
  expect(saved.connections.find((c) => c.id === "ok")!.status).toBe("failed");
  expect(saved.choice).toBe("");
  expect(host.querySelector(".s-ai-status")?.textContent).toContain("rejected this key");
  expect(Array.from(host.querySelectorAll(".s-model-section button")).some((b) => b.textContent?.includes("Choose an AI model"))).toBe(true);
});

it("never puts AI keys into the workspace backup", async () => {
  localStorage.setItem("gaplens:ai-settings:v1", JSON.stringify(settings()));
  let exported = "";
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    const reader = new FileReader();
    reader.onload = () => (exported = String(reader.result));
    reader.readAsText(blob as Blob);
    return "blob:test";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await mount();
  await act(async () => button("Your studies")!.click());
  await act(async () => button("Export workspace backup")!.click());
  await act(async () => new Promise((r) => setTimeout(r, 20)));
  expect(exported).toContain("gaplens-social-backup-v1");
  expect(exported).not.toContain("sk-test-000000");
});
