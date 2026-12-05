import { useEffect, useState } from "react";

/**
 * The user's AI choices, stored only in this browser (never in workspace backups or exports).
 * A connection can be selected for reports only after the server verified it with a real test analysis.
 */
export type ConnectionKind = "deepseek" | "openai" | "anthropic" | "gemini" | "openrouter" | "chatgpt";
export type ConnectionStatus = "unverified" | "checking" | "verified" | "failed";
export interface AIConnection {
  id: string;
  kind: ConnectionKind;
  model: string;
  secret: string;
  models?: string[];
  refresh_token?: string;
  client_id?: string;
  expires_at?: string;
  status: ConnectionStatus;
  checked_at?: string;
  latency_ms?: number;
  error?: string;
}
/** "" means: use the local Claude Code subscription when this computer has it, otherwise ask. */
export type AIChoice = "" | "claude-local" | "page-claude" | "plan" | `conn:${string}`;
export interface AISettings {
  connections: AIConnection[];
  choice: AIChoice;
  pass: string;
}
export interface AccountCapabilities {
  keys: ConnectionKind[];
  openrouter: boolean;
  chatgpt: boolean;
}
export interface PlanCapability {
  enabled: boolean;
  price: string;
  interval: string;
  model: string;
  monthly_reports: number;
}

const KEY = "gaplens:ai-settings:v1";
const EVENT = "gaplens:ai-settings";
export const KIND_LABEL: Record<ConnectionKind, string> = {
  deepseek: "DeepSeek",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  chatgpt: "ChatGPT",
};
export const KEY_PAGES: Record<Exclude<ConnectionKind, "openrouter" | "chatgpt">, string> = {
  deepseek: "https://platform.deepseek.com/api_keys",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  gemini: "https://aistudio.google.com/apikey",
};
export const DEFAULT_MODEL: Partial<Record<ConnectionKind, string>> = {
  deepseek: "deepseek-flash",
  openrouter: "deepseek/deepseek-v4-pro",
};

function valid(value: unknown): AISettings {
  const v = value as Partial<AISettings> | null;
  const connections = Array.isArray(v?.connections)
    ? v!.connections.filter(
        (c): c is AIConnection =>
          !!c &&
          typeof c.id === "string" &&
          typeof c.secret === "string" &&
          typeof c.model === "string" &&
          ["deepseek", "openai", "anthropic", "gemini", "openrouter", "chatgpt"].includes(c.kind),
      )
    : [];
  const choice = typeof v?.choice === "string" ? (v.choice as AIChoice) : "";
  return {
    // A test that was interrupted by a reload is not a pass.
    connections: connections.map((c) => (c.status === "checking" ? { ...c, status: "unverified" } : c)),
    choice,
    pass: typeof v?.pass === "string" ? v.pass : "",
  };
}
export function readAISettings(): AISettings {
  try {
    return valid(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return { connections: [], choice: "", pass: "" };
  }
}
export function saveAISettings(next: AISettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
  return next;
}
export function updateAISettings(change: (s: AISettings) => AISettings) {
  return saveAISettings(change(readAISettings()));
}
export function patchConnection(id: string, patch: Partial<AIConnection>) {
  return updateAISettings((s) => ({
    ...s,
    connections: s.connections.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  }));
}
export function useAISettings() {
  const [settings, setSettings] = useState(readAISettings);
  useEffect(() => {
    const sync = () => setSettings(readAISettings());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return settings;
}

/* Which model will write the next AI report. */
export type AIRoute =
  | { kind: "local"; label: string; limit: number }
  | { kind: "page"; label: string; limit: number }
  | { kind: "user"; connection: AIConnection; label: string; limit: number }
  | { kind: "plan"; label: string; limit: number };
export function connectionLabel(c: AIConnection) {
  return KIND_LABEL[c.kind] + " · " + c.model;
}
export function resolveAIRoute(
  settings: AISettings,
  options: { localClaude: boolean; pageClaude?: boolean; plan?: PlanCapability | null },
): AIRoute | null {
  const local: AIRoute = { kind: "local", label: "Claude Code · local subscription", limit: 30 };
  const page: AIRoute = { kind: "page", label: "Claude · your claude.ai account", limit: 30 };
  if (settings.choice === "claude-local") return options.localClaude ? local : null;
  if (settings.choice === "page-claude") return options.pageClaude ? page : null;
  if (settings.choice === "plan")
    return options.plan?.enabled && settings.pass ? { kind: "plan", label: "GapLens AI · DeepSeek V4 Flash", limit: 30 } : null;
  if (settings.choice.startsWith("conn:")) {
    const c = settings.connections.find((x) => "conn:" + x.id === settings.choice);
    return c && c.status === "verified" ? { kind: "user", connection: c, label: connectionLabel(c), limit: 30 } : null;
  }
  return options.localClaude ? local : options.pageClaude ? page : null;
}

/* PKCE + helpers */
function b64url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function randomToken(bytes = 48) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function pkceChallenge(verifier: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}
const FLOW = "gaplens:ai-signin";
export function rememberSignIn(flow: Record<string, string>) {
  try {
    sessionStorage.setItem(FLOW, JSON.stringify({ ...flow, at: Date.now() }));
  } catch {}
}
export function takeSignIn(): Record<string, string> | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(FLOW) || "null");
    sessionStorage.removeItem(FLOW);
    return v && Date.now() - v.at < 15 * 60 * 1000 ? v : null;
  } catch {
    return null;
  }
}
export const CHATGPT_REDIRECT = "http://127.0.0.1:5173/auth/chatgpt/callback";
export function chatgptHostId() {
  try {
    let id = localStorage.getItem("gaplens:chatgpt-host");
    if (!id) {
      id = "urn:uuid:" + crypto.randomUUID();
      localStorage.setItem("gaplens:chatgpt-host", id);
    }
    return id;
  } catch {
    return "urn:uuid:" + crypto.randomUUID();
  }
}

export async function postJSON<T = any>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await r.json().catch(() => ({
    error: "The GapLens service isn't reachable from this page. Your studies are safe. Try an example, or paste comments instead.",
  }));
  if (!r.ok) {
    const error = new Error(data.error || "The request could not be completed.") as Error & {
      reason?: string;
      status?: number;
    };
    error.reason = data.reason;
    error.status = r.status;
    throw error;
  }
  return data as T;
}

/** Credential for one request; refreshes a ChatGPT token close to expiry. */
export async function credentialFor(c: AIConnection) {
  if (c.kind === "chatgpt" && c.refresh_token && c.client_id && c.expires_at && Date.parse(c.expires_at) < Date.now() + 60000) {
    const t = await postJSON<{ access_token: string; refresh_token: string; expires_at: string }>(
      "/api/models/chatgpt/refresh",
      { refresh_token: c.refresh_token, client_id: c.client_id },
    );
    patchConnection(c.id, { secret: t.access_token, refresh_token: t.refresh_token || c.refresh_token, expires_at: t.expires_at });
    return { kind: c.kind, secret: t.access_token, model: c.model };
  }
  return { kind: c.kind, secret: c.secret, model: c.model };
}

/** Run the server's real test analysis; failing connections are disabled with the reason shown. */
export async function verifyConnection(id: string, language: string) {
  const c = readAISettings().connections.find((x) => x.id === id);
  if (!c) return;
  if (!c.model) {
    patchConnection(id, { status: "failed", error: "Choose a model, then test again." });
    return;
  }
  patchConnection(id, { status: "checking", error: "" });
  try {
    const result = await postJSON<{ latency_ms: number; checked_at: string }>("/api/models/verify", {
      credential: await credentialFor(c),
      language,
    });
    patchConnection(id, { status: "verified", checked_at: result.checked_at, latency_ms: result.latency_ms, error: "" });
    updateAISettings((s) => (s.choice ? s : { ...s, choice: `conn:${id}` }));
  } catch (e) {
    patchConnection(id, {
      status: "failed",
      checked_at: new Date().toISOString(),
      error: e instanceof Error ? e.message : "The test analysis did not finish.",
    });
    updateAISettings((s) => (s.choice === `conn:${id}` ? { ...s, choice: "" } : s));
  }
}
export async function loadModels(id: string) {
  const c = readAISettings().connections.find((x) => x.id === id);
  if (!c) return [];
  try {
    const { models } = await postJSON<{ models: string[] }>("/api/models/list", { credential: await credentialFor(c) });
    const preferred = DEFAULT_MODEL[c.kind];
    const model = !models.length
      ? c.model
      : models.includes(c.model)
        ? c.model
        : preferred && models.includes(preferred)
          ? preferred
          : models.find((m) => /deepseek/i.test(m)) || models[0]!;
    patchConnection(id, { models, model });
    return models;
  } catch (e) {
    if (e instanceof Error && (e as any).reason === "auth")
      patchConnection(id, { status: "failed", error: e.message });
    return [];
  }
}
