import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale } from "./i18n";
import {
  CHATGPT_REDIRECT,
  DEFAULT_MODEL,
  KEY_PAGES,
  KIND_LABEL,
  chatgptHostId,
  loadModels,
  patchConnection,
  pkceChallenge,
  postJSON,
  randomToken,
  readAISettings,
  rememberSignIn,
  takeSignIn,
  updateAISettings,
  useAISettings,
  verifyConnection,
  type AccountCapabilities,
  type AIConnection,
  type ConnectionKind,
  type PlanCapability,
} from "./ai-accounts";

const CHATGPT_AUTHORIZE = "https://auth.openai.com/api/accounts/authorize";
const CHATGPT_SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";

function addConnection(kind: ConnectionKind, secret: string, extra: Partial<AIConnection> = {}) {
  const id = crypto.randomUUID();
  updateAISettings((s) => ({
    ...s,
    connections: [
      ...s.connections.filter((c) => !(c.kind === kind && c.secret === secret)),
      { id, kind, secret, model: DEFAULT_MODEL[kind] || "", status: "unverified", ...extra },
    ],
  }));
  return id;
}
async function connectAndTest(id: string, language: string) {
  await loadModels(id);
  await verifyConnection(id, language);
}

/** Handles returns from OpenRouter, ChatGPT and Stripe, then opens the panel with an honest status line. */
export function useAccountReturn(language: string, open: (notice: string) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(location.href);
    const q = url.searchParams;
    const zh = language === "zh";
    const c = (cn: string, en: string) => (zh ? cn : en);
    const clean = (...keys: string[]) => {
      keys.forEach((k) => url.searchParams.delete(k));
      history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
    };
    const fail = (e: unknown, fallback: string) => open(e instanceof Error ? e.message : fallback);
    if (q.get("connect") === "openrouter" && q.get("code")) {
      const code = q.get("code")!;
      clean("connect", "code");
      const flow = takeSignIn();
      if (flow?.flow !== "openrouter") {
        open(c("登录已过期，请重新登录 OpenRouter。", "The sign-in expired. Sign in to OpenRouter again."));
        return;
      }
      open(c("正在连接 OpenRouter 并运行测试分析…", "Connecting OpenRouter and running a test analysis…"));
      void postJSON<{ key: string }>("/api/models/openrouter/exchange", {
        code,
        code_verifier: flow.verifier,
      })
        .then(({ key }) => connectAndTest(addConnection("openrouter", key), language))
        .then(() => open(""))
        .catch((e) => fail(e, "OpenRouter sign-in failed."));
      return;
    }
    if (q.get("chatgpt_code") || q.get("chatgpt_error")) {
      const code = q.get("chatgpt_code"),
        state = q.get("chatgpt_state"),
        client = q.get("chatgpt_client_id"),
        error = q.get("chatgpt_error_description") || q.get("chatgpt_error");
      clean(
        "chatgpt_code",
        "chatgpt_state",
        "chatgpt_client_id",
        "chatgpt_error",
        "chatgpt_error_description",
      );
      const flow = takeSignIn();
      if (error || !code) {
        open(c("ChatGPT 登录未完成：", "ChatGPT sign-in did not finish: ") + (error || ""));
        return;
      }
      if (flow?.flow !== "chatgpt" || flow.state !== state) {
        open(
          c(
            "登录状态不匹配，已拒绝。请重新登录。",
            "The sign-in response did not match this browser and was rejected. Sign in again.",
          ),
        );
        return;
      }
      const clientId = client || flow.client_id;
      try {
        if (clientId) localStorage.setItem("gaplens:chatgpt-client", clientId);
      } catch {}
      open(c("正在连接 ChatGPT 并运行测试分析…", "Connecting ChatGPT and running a test analysis…"));
      void postJSON<{ access_token: string; refresh_token: string; expires_at: string }>(
        "/api/models/chatgpt/exchange",
        {
          code,
          code_verifier: flow.verifier,
          client_id: clientId,
          redirect_uri: CHATGPT_REDIRECT,
        },
      )
        .then((t) =>
          connectAndTest(
            addConnection("chatgpt", t.access_token, {
              refresh_token: t.refresh_token,
              expires_at: t.expires_at,
              client_id: clientId || "",
            }),
            language,
          ),
        )
        .then(() => open(""))
        .catch((e) => fail(e, "ChatGPT sign-in failed."));
      return;
    }
    if (q.get("plan") === "cancelled") {
      clean("plan");
      open(c("已取消付款，未产生任何费用。", "Checkout cancelled. No payment was taken."));
      return;
    }
    if (q.get("plan") === "success" && q.get("session_id")) {
      const session = q.get("session_id")!;
      clean("plan", "session_id");
      open(c("正在确认付款…", "Confirming your payment…"));
      void postJSON<{ pass: string }>("/api/plan/claim", { session_id: session })
        .then(({ pass }) => {
          updateAISettings((s) => ({ ...s, pass, choice: "plan" }));
          open(
            c(
              "GapLens AI 已开通，可以生成 AI 报告。",
              "GapLens AI is active. You can generate AI reports now.",
            ),
          );
        })
        .catch((e) => fail(e, "Payment could not be confirmed."));
    }
  }, []);
}

export function AIModelPanel({
  accounts,
  plan,
  localClaude,
  pageClaude = false,
  notice,
}: {
  accounts: AccountCapabilities | null;
  plan: PlanCapability | null;
  localClaude: boolean;
  pageClaude?: boolean;
  notice: string;
}) {
  const { language } = useLocale();
  const zh = language === "zh";
  const c = (cn: string, en: string) => (zh ? cn : en);
  const settings = useAISettings();
  const keyKinds = (accounts?.keys || []) as ConnectionKind[];
  const [kind, setKind] = useState<ConnectionKind>(keyKinds[0] || "deepseek");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [planState, setPlanState] = useState<{
    active: boolean;
    used: number;
    limit: number;
    renews_at: string;
  } | null>(null);
  const [restore, setRestore] = useState("");
  const loopback = location.origin === "http://127.0.0.1:5173";

  useEffect(() => {
    if (!plan?.enabled || !settings.pass) {
      setPlanState(null);
      return;
    }
    let live = true;
    postJSON("/api/plan/status", { pass: settings.pass })
      .then((s) => live && setPlanState(s))
      .catch((e) => live && setMessage(e.message));
    return () => {
      live = false;
    };
  }, [plan?.enabled, settings.pass]);

  async function saveKey(e: FormEvent) {
    e.preventDefault();
    const value = secret.trim();
    if (value.length < 8 || /\s/.test(value)) {
      setMessage(c("请粘贴完整的 API key。", "Paste the complete API key."));
      return;
    }
    setSecret("");
    setMessage("");
    const id = addConnection(kind, value);
    await connectAndTest(id, language);
  }
  async function signInOpenRouter() {
    const verifier = randomToken(48);
    rememberSignIn({ flow: "openrouter", verifier });
    const callback = location.origin + "/?connect=openrouter";
    location.assign(
      "https://openrouter.ai/auth?" +
        new URLSearchParams({
          callback_url: callback,
          code_challenge: await pkceChallenge(verifier),
          code_challenge_method: "S256",
        }),
    );
  }
  async function signInChatGPT() {
    const verifier = randomToken(48),
      state = randomToken(24),
      nonce = randomToken(24);
    let saved = "";
    try {
      saved = localStorage.getItem("gaplens:chatgpt-client") || "";
    } catch {}
    rememberSignIn({ flow: "chatgpt", verifier, state, client_id: saved });
    const params = new URLSearchParams({
      response_type: "code",
      client_id: saved || "dynamic_agent_client",
      redirect_uri: CHATGPT_REDIRECT,
      scope: CHATGPT_SCOPES,
      state,
      nonce,
      code_challenge: await pkceChallenge(verifier),
      code_challenge_method: "S256",
      resource: "https://api.openai.com/v1",
    });
    if (!saved) {
      params.set("ext_agent_host_id", chatgptHostId());
      params.set("agent_name_hint", "GapLens");
    }
    location.assign(CHATGPT_AUTHORIZE + "?" + params);
  }
  async function subscribe() {
    setBusy("plan");
    setMessage("");
    try {
      const { url } = await postJSON<{ url: string }>("/api/plan/checkout", {});
      location.assign(url);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Checkout could not be opened.");
      setBusy("");
    }
  }
  async function manage() {
    setBusy("portal");
    try {
      const { url } = await postJSON<{ url: string }>("/api/plan/portal", { pass: settings.pass });
      location.assign(url);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Billing could not be opened.");
      setBusy("");
    }
  }
  const choose = (choice: typeof settings.choice) => updateAISettings((s) => ({ ...s, choice }));
  const statusText = (x: AIConnection) =>
    x.status === "verified"
      ? c("已通过测试", "Passed the test analysis")
      : x.status === "checking"
        ? c("正在运行测试分析…", "Running a test analysis…")
        : x.status === "failed"
          ? c("测试未通过 · 已停用", "Failed the test · switched off")
          : c("尚未测试", "Not tested yet");
  const time = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleString(zh ? "zh-CN" : "en-GB", { dateStyle: "medium", timeStyle: "short" })
      : "";

  return (
    <section className="ai-panel" aria-label={c("选择 AI 模型", "Choose an AI model")}>
      <h2>{c("选择为你写建议的 AI。", "Choose the AI that writes your advice.")}</h2>
      <p className="s-dialog-intro">
        {c(
          "证据报告不需要 AI。连接模型后，它会阅读最多 30 条观众评论，写出带原文引用的下一步建议。每个选项都会先用真实分析测试，未通过的选项会自动停用。",
          "Evidence reports never need AI. A connected model reads up to 30 audience comments and writes next steps that cite them. Every option runs a real test analysis first; options that fail stay switched off.",
        )}
      </p>
      {(notice || message) && (
        <p className="s-notice" role="status">
          {notice || message}
        </p>
      )}

      <h3 className="ai-group">{c("GapLens AI 会员", "GapLens AI plan")}</h3>
      <article className={"ai-plan" + (settings.choice === "plan" && planState?.active ? " is-chosen" : "")}>
        <div className="ai-plan-price">
          <strong>{plan?.price || "RM9"}</strong>
          <span>{c("/ 月", "/ month")}</span>
        </div>
        <ul>
          <li>{c("DeepSeek V4 Flash，由我们提供额度", "DeepSeek V4 Flash, tokens included")}</li>
          <li>
            {c(
              `每月 ${plan?.monthly_reports || 100} 份 AI 报告`,
              `${plan?.monthly_reports || 100} AI reports every month`,
            )}
          </li>
          <li>{c("通过 Stripe 按月付款，可随时取消", "Billed monthly by Stripe. Cancel anytime.")}</li>
        </ul>
        {!plan?.enabled ? (
          <div className="ai-plan-state">
            <span className="ai-chip">{c("尚未开通", "Not switched on yet")}</span>
            <p>
              {c(
                "网站尚未接入付款服务，因此不会产生任何收费。",
                "This site hasn't connected payments yet, so no payment can be taken here.",
              )}
            </p>
          </div>
        ) : planState?.active ? (
          <div className="ai-plan-state">
            <span className="ai-chip is-ok">{c("已开通", "Active")}</span>
            <p>
              <b>
                {planState.used} / {planState.limit}
              </b>{" "}
              {c("本月已用报告", "reports used this month")}
              {planState.renews_at && (
                <>
                  {" · "}
                  {c("续费日", "renews")} {time(planState.renews_at)}
                </>
              )}
            </p>
            <div className="ai-actions">
              <button
                type="button"
                className={settings.choice === "plan" ? "s-primary" : "s-secondary"}
                aria-pressed={settings.choice === "plan"}
                onClick={() => choose("plan")}
              >
                {settings.choice === "plan"
                  ? c("正在使用", "In use")
                  : c("使用 GapLens AI", "Use GapLens AI")}
              </button>
              <button
                type="button"
                className="s-secondary"
                disabled={busy === "portal"}
                onClick={() => void manage()}
              >
                {c("管理订阅", "Manage billing")} ↗
              </button>
            </div>
          </div>
        ) : (
          <div className="ai-plan-state">
            {settings.pass && planState && <span className="ai-chip">{c("未生效", "Not active")}</span>}
            <button
              type="button"
              className="s-primary"
              disabled={busy === "plan"}
              onClick={() => void subscribe()}
            >
              {busy === "plan"
                ? c("正在打开付款页…", "Opening checkout…")
                : c("订阅 · RM9/月", "Subscribe · RM9/month")}
            </button>
          </div>
        )}
        {plan?.enabled && (
          <details className="ai-restore">
            <summary>{c("在另一台设备使用", "Use on another device")}</summary>
            {settings.pass && (
              <p>
                {c("复制访问码到另一台设备：", "Copy this access code to your other device:")}{" "}
                <code>{settings.pass}</code>
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (restore.trim().startsWith("gpl1."))
                  updateAISettings((s) => ({ ...s, pass: restore.trim(), choice: "plan" }));
                setRestore("");
              }}
            >
              <label>
                {c("粘贴访问码", "Paste an access code")}
                <input value={restore} onChange={(e) => setRestore(e.target.value)} autoComplete="off" />
              </label>
              <button type="submit" className="s-secondary">
                {c("恢复", "Restore")}
              </button>
            </form>
          </details>
        )}
      </article>

      <h3 className="ai-group">{c("用你自己的账户登录", "Sign in with your own account")}</h3>
      <div className="ai-signin">
        <article>
          <h4>OpenRouter</h4>
          <p>
            {c(
              "一次登录，用你自己的额度选择 Claude、Gemini、GPT 或 DeepSeek。",
              "One sign-in for Claude, Gemini, GPT or DeepSeek, paid from your own OpenRouter credits.",
            )}
          </p>
          <button
            type="button"
            className="s-secondary"
            disabled={!accounts?.openrouter}
            onClick={() => void signInOpenRouter()}
          >
            {c("登录 OpenRouter", "Sign in with OpenRouter")} ↗
          </button>
        </article>
        <article>
          <h4>ChatGPT</h4>
          <p>
            {accounts?.chatgpt && loopback
              ? c("使用你的 ChatGPT Plus 或 Pro 套餐额度。", "Use your ChatGPT Plus or Pro allowance.")
              : c(
                  "仅限本机版使用。OpenAI 尚未向托管网站开放此功能。",
                  "Available in the local edition. OpenAI hasn't opened this to hosted sites yet.",
                )}
          </p>
          <button
            type="button"
            className="s-secondary"
            disabled={!accounts?.chatgpt || !loopback}
            onClick={() => void signInChatGPT()}
          >
            {c("用 ChatGPT 登录", "Sign in with ChatGPT")} ↗
          </button>
        </article>
      </div>
      <p className="ai-note">
        {c(
          "Claude 与 Gemini 的会员订阅不允许第三方应用使用。请通过 OpenRouter 登录，或使用下方各平台控制台的 API key。",
          "Claude and Gemini subscriptions can't be used by other apps. Use OpenRouter sign-in, or an API key from their developer console below.",
        )}
      </p>

      {keyKinds.length > 0 && (
        <>
          <h3 className="ai-group">{c("使用 API key", "Use an API key")}</h3>
          <form className="ai-key-form" onSubmit={(e) => void saveKey(e)}>
            <label>
              {c("服务商", "Provider")}
              <select value={kind} onChange={(e) => setKind(e.target.value as ConnectionKind)}>
                {keyKinds.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              API key
              <input
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={c("粘贴你的 key", "Paste your key")}
              />
            </label>
            <button type="submit" className="s-primary" disabled={!secret.trim()}>
              {c("保存并测试", "Save and test")}
            </button>
            {kind in KEY_PAGES && (
              <a href={KEY_PAGES[kind as keyof typeof KEY_PAGES]} target="_blank" rel="noreferrer">
                {c(`登录 ${KIND_LABEL[kind]} 获取 key`, `Sign in to ${KIND_LABEL[kind]} to get a key`)} ↗
              </a>
            )}
          </form>
        </>
      )}

      <h3 className="ai-group">{c("你的 AI 连接", "Your AI connections")}</h3>
      <div className="ai-connections">
        {pageClaude && (
          <article
            className={
              "ai-connection" +
              (settings.choice === "page-claude" || (!settings.choice && !localClaude) ? " is-chosen" : "")
            }
            data-status="verified"
          >
            <div className="ai-connection-head">
              <strong>{c("Claude（本页面）", "Claude in this page")}</strong>
              <span className="ai-chip is-ok">{c("无需 key", "No key needed")}</span>
            </div>
            <p>
              {c(
                "通过 claude.ai 使用你自己的 Claude 账户额度；首次生成报告时会请你确认授权。每次最多审阅 30 条评论。",
                "Uses your own Claude account through claude.ai. Your first report asks you to allow it. Reviews up to 30 comments per run.",
              )}
            </p>
            <div className="ai-actions">
              <button
                type="button"
                aria-pressed={settings.choice === "page-claude" || (!settings.choice && !localClaude)}
                className={
                  settings.choice === "page-claude" || (!settings.choice && !localClaude)
                    ? "s-primary"
                    : "s-secondary"
                }
                onClick={() => choose("page-claude")}
              >
                {settings.choice === "page-claude" || (!settings.choice && !localClaude)
                  ? c("正在使用", "In use")
                  : c("用于 AI 报告", "Use for AI reports")}
              </button>
            </div>
          </article>
        )}
        {localClaude && (
          <article
            className={
              "ai-connection" + (settings.choice === "claude-local" || !settings.choice ? " is-chosen" : "")
            }
            data-status="verified"
          >
            <div className="ai-connection-head">
              <strong>Claude Code</strong>
              <span className="ai-chip is-ok">{c("本机已登录", "Signed in on this computer")}</span>
            </div>
            <p>
              {c(
                "使用本机 Claude 订阅，每次最多审阅 12 条评论。",
                "Uses this computer's Claude subscription; reviews up to 12 comments per run.",
              )}
            </p>
            <div className="ai-actions">
              <button
                type="button"
                aria-pressed={settings.choice === "claude-local" || !settings.choice}
                className={
                  settings.choice === "claude-local" || !settings.choice ? "s-primary" : "s-secondary"
                }
                onClick={() => choose("claude-local")}
              >
                {settings.choice === "claude-local" || !settings.choice
                  ? c("正在使用", "In use")
                  : c("用于 AI 报告", "Use for AI reports")}
              </button>
            </div>
          </article>
        )}
        {settings.connections.map((x) => {
          const chosen = settings.choice === `conn:${x.id}`;
          return (
            <article
              key={x.id}
              className={"ai-connection" + (chosen ? " is-chosen" : "")}
              data-status={x.status}
            >
              <div className="ai-connection-head">
                <strong>{KIND_LABEL[x.kind]}</strong>
                <span
                  className={
                    "ai-chip" + (x.status === "verified" ? " is-ok" : x.status === "failed" ? " is-bad" : "")
                  }
                >
                  {statusText(x)}
                </span>
              </div>
              <label>
                {c("模型", "Model")}
                {x.models?.length ? (
                  <select
                    value={x.model}
                    disabled={x.status === "checking"}
                    onChange={(e) => {
                      patchConnection(x.id, { model: e.target.value, status: "unverified", error: "" });
                      if (chosen) choose("");
                    }}
                  >
                    {!x.models.includes(x.model) && (
                      <option value={x.model}>{x.model || c("选择模型", "Choose a model")}</option>
                    )}
                    {x.models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={x.model}
                    disabled={x.status === "checking"}
                    spellCheck={false}
                    placeholder={c("输入模型 ID", "Model ID")}
                    onChange={(e) => {
                      patchConnection(x.id, {
                        model: e.target.value.trim(),
                        status: "unverified",
                        error: "",
                      });
                      if (chosen) choose("");
                    }}
                  />
                )}
              </label>
              {x.status === "verified" && x.checked_at && (
                <p className="ai-meta">
                  {c("测试时间", "Tested")} {time(x.checked_at)}
                  {x.latency_ms ? " · " + (x.latency_ms / 1000).toFixed(1) + "s" : ""}
                </p>
              )}
              {x.status === "failed" && x.error && (
                <p className="ai-error" role="alert">
                  {x.error}
                </p>
              )}
              <div className="ai-actions">
                <button
                  type="button"
                  aria-pressed={chosen}
                  className={chosen ? "s-primary" : "s-secondary"}
                  disabled={x.status !== "verified"}
                  onClick={() => choose(`conn:${x.id}`)}
                >
                  {chosen ? c("正在使用", "In use") : c("用于 AI 报告", "Use for AI reports")}
                </button>
                <button
                  type="button"
                  disabled={x.status === "checking"}
                  onClick={() => void verifyConnection(x.id, language)}
                >
                  {x.status === "checking"
                    ? c("测试中…", "Testing…")
                    : x.status === "failed"
                      ? c("重新测试", "Retry test")
                      : c("再测一次", "Test again")}
                </button>
                <button
                  type="button"
                  className="ai-remove"
                  onClick={() =>
                    updateAISettings((s) => ({
                      ...s,
                      choice: s.choice === `conn:${x.id}` ? "" : s.choice,
                      connections: s.connections.filter((y) => y.id !== x.id),
                    }))
                  }
                >
                  {c("移除", "Remove")}
                </button>
              </div>
            </article>
          );
        })}
        {!localClaude && !pageClaude && !settings.connections.length && (
          <p className="ai-empty">
            {c(
              "还没有连接。登录账户或粘贴 API key 后，这里会显示测试结果。",
              "No connections yet. Sign in or paste a key and the test result appears here.",
            )}
          </p>
        )}
      </div>
      <p className="s-method">
        {c(
          "API key 与登录令牌只保存在此浏览器，不会写入工作区备份或导出文件。每次分析时经由本网站服务器转发给对应服务商，服务器不保存。费用由你的账户承担。",
          "Keys and sign-in tokens stay in this browser and are never included in workspace backups or exports. For each analysis they pass through this site's server to the provider and are not stored there. Usage is billed to your own account.",
        )}
      </p>
    </section>
  );
}
export { readAISettings };
