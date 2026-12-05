import type { IncomingMessage, ServerResponse } from "node:http";
import { analyzeWithProvider, analyzeAutomatically, providerConfig, type ProviderId } from "./providers.ts";
import { fetchPlatform, PLATFORM_ACCESS } from "./collectors.ts";
import { normalizePlatformRecords } from "../../packages/adapters/src/evidence-import.ts";
import { discoverFeedback } from "./discovery.ts";
import { researchSocial, socialConnections } from "./social.ts";
import { collectPublicYouTube } from "./youtube-public.ts";
import { collectWithPublicCache } from "./public-comments-cache.ts";
import { localClaudeCapability, analyzeWithLocalClaude } from "./claude-local.ts";
import { triageWithLocalClaude, triageWithUserModel, validTriageSignals } from "./triage.ts";
import { researchMarket } from "./market-research.ts";
import { auditCreatorCoverage } from "./creator-audit.ts";
import { publicYouTubeTranscript } from "./youtube-transcript.ts";
import { analyzeJoint, compareJoint, JointTimeoutError } from "./joint.ts";
import type { Source } from "@gaplens/types";
import {
  analyzeWithUserModel,
  exchangeChatGPTCode,
  exchangeOpenRouterCode,
  listUserModels,
  ModelAccessError,
  refreshChatGPT,
  verifyUserModel,
} from "./accounts.ts";
import {
  analyzeWithPlan,
  claimPass,
  createCheckout,
  createPortal,
  fileStore,
  planCapability,
  PlanError,
  planStatus,
} from "./billing.ts";
import { join } from "node:path";
export function intelligenceMiddleware(env: Record<string, string | undefined> = process.env, localPort: () => number = () => 5173) {
  const planStore = fileStore(env.GAPLENS_PLAN_STORE || join(process.cwd(), ".gaplens", "plan-store.json"));
  const publicCommentStore = fileStore(env.GAPLENS_PUBLIC_COMMENT_STORE || join(process.cwd(), ".gaplens", "public-comments.json"));
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const port = localPort();
    const origin = `http://127.0.0.1:${port}`;
    const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    // Sign in with ChatGPT returns to a fixed loopback path; hand the parameters to the app shell.
    if (req.method === "GET" && req.url?.startsWith("/auth/chatgpt/callback")) {
      const query = new URL(req.url, origin).searchParams;
      const forward = new URLSearchParams();
      for (const k of ["code", "state", "client_id", "error", "error_description"]) {
        const v = query.get(k);
        if (v) forward.set("chatgpt_" + k, v.slice(0, 2048));
      }
      res.statusCode = 302;
      res.setHeader("Location", "/?" + forward.toString());
      res.setHeader("Cache-Control", "no-store");
      res.end();
      return;
    }
    if (!req.url?.startsWith("/api/")) {
      next();
      return;
    }
    const send = (status: number, body: unknown) => {
      if (res.destroyed) return;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(body));
    };
    // Local development API only: no remote access or permissive CORS.
    if (!hosts.includes(req.headers.host || "")) {
      send(403, { error: "仅供本机工作区使用。" });
      return;
    }
    if (
      req.headers.origin &&
      !hosts.map(host => "http://" + host).includes(req.headers.origin)
    ) {
      send(403, { error: "不允许跨站调用。" });
      return;
    }
    try {
      if (req.method === "GET" && req.url === "/api/capabilities") {
        const providers: { id: string; configured: boolean; model: string; region: string }[] = (
          ["qwen", "deepseek"] as const
        ).map((id) => {
          try {
            const c = providerConfig(id, env);
            return { id, configured: !!c.key && !!c.endpoint, model: c.model, region: c.region };
          } catch {
            return { id, configured: false, model: "", region: "配置无效" };
          }
        });
        providers.unshift(await localClaudeCapability(env));
        send(200, {
          providers,
          accounts: {
            keys: ["deepseek", "openai", "anthropic", "gemini"],
            openrouter: true,
            chatgpt: port === 5173,
          },
          plan: planCapability(env, true),
          platforms: PLATFORM_ACCESS,
          social: socialConnections(env, env.YOUTUBE_PUBLIC_WEB !== "0"),
        });
        return;
      }
      if (req.method !== "POST") {
        send(405, { error: "不支持的请求方式。" });
        return;
      }
      if (!req.headers["content-type"]?.startsWith("application/json")) {
        send(415, { error: "需要 JSON。" });
        return;
      }
      let raw = "";
      for await (const chunk of req) {
        raw += chunk.toString();
        if (raw.length > 1_000_000) throw new Error("请求超过 1 MB。");
      }
      const body = JSON.parse(raw);
      const abortOnClose = () => {
        const controller = new AbortController();
        res.on?.("close", () => {
          if (!res.writableEnded) controller.abort();
        });
        return controller.signal;
      };
      if (req.url === "/api/models/verify") {
        send(200, await verifyUserModel(body.credential, { language: body.language, signal: abortOnClose() }));
        return;
      }
      if (req.url === "/api/models/list") {
        send(200, { models: await listUserModels(body.credential) });
        return;
      }
      if (req.url === "/api/models/openrouter/exchange") {
        send(200, await exchangeOpenRouterCode(body.code, body.code_verifier));
        return;
      }
      if (req.url === "/api/models/chatgpt/exchange") {
        send(200, await exchangeChatGPTCode(body));
        return;
      }
      if (req.url === "/api/models/chatgpt/refresh") {
        send(200, await refreshChatGPT(body));
        return;
      }
      if (req.url === "/api/plan/checkout") {
        send(200, await createCheckout(env, origin, planStore));
        return;
      }
      if (req.url === "/api/plan/claim") {
        send(200, await claimPass(env, body.session_id, planStore));
        return;
      }
      if (req.url === "/api/plan/status") {
        send(200, await planStatus(env, body.pass, planStore));
        return;
      }
      if (req.url === "/api/plan/portal") {
        send(200, await createPortal(env, body.pass, origin, planStore));
        return;
      }
      if (req.url === "/api/creator/transcript") {
        send(200, await publicYouTubeTranscript(body.video_id));
        return;
      }
      if (req.url === "/api/creator/audit") {
        const abort = new AbortController();
        res.on?.("close", () => {
          if (!res.writableEnded) abort.abort();
        });
        send(200, await auditCreatorCoverage(body, { env, signal: abort.signal }));
        return;
      }
      if (req.url === "/api/joint/analyze" || req.url === "/api/joint/compare") {
        // Transcript + comment analysis. The local route uses the signed-in Claude Code subscription; "user" uses the
        // visitor's own verified connection. Credentials are used for this request only.
        const signal = abortOnClose();
        send(200, req.url === "/api/joint/analyze" ? await analyzeJoint(body, { env, signal }) : await compareJoint(body, { env, signal }));
        return;
      }
      if (req.url === "/api/social/research") {
        if (typeof body.url !== "string") throw new Error("Enter a post or video URL.");
        const signal = abortOnClose();
        send(
          200,
          await researchSocial(body.url, {
            env,
            ...(env.YOUTUBE_PUBLIC_WEB !== "0" ? {
              publicYouTube: (id: string) => collectWithPublicCache(id, () => collectPublicYouTube(id, { signal }), publicCommentStore),
            } : {}),
          }),
        );
        return;
      }
      if (req.url === "/api/market/research") {
        if (
          typeof body.query !== "string" ||
          (body.competitors !== undefined &&
            (!Array.isArray(body.competitors) ||
              body.competitors.some((n: unknown) => typeof n !== "string")))
        )
          throw Error("Invalid research topic.");
        send(200, await researchMarket(body.query, body.competitors || []));
        return;
      }
      if (req.url === "/api/research") {
        send(200, await discoverFeedback(body.product, body.source_url || "", { env }));
        return;
      }
      if (req.url === "/api/collect") {
        if (typeof body.url !== "string" || typeof body.source !== "string")
          throw new Error("来源与 URL 缺失。");
        const fetched = await fetchPlatform(body.source, body.url, { env });
        send(200, {
          records: normalizePlatformRecords(body.source as Source, fetched.payload),
          coverage: fetched.coverage,
          fetched_at: new Date().toISOString(),
        });
        return;
      }
      if (req.url === "/api/triage") {
        // AI sorting of the captured comments: questions, requests and problems, grouped by theme.
        const signals = validTriageSignals(body.signals);
        const signal = abortOnClose();
        if (body.provider === "user") {
          send(200, await triageWithUserModel(body.credential, signals, body.video, { language: body.language, signal }));
          return;
        }
        if (body.provider !== "claude-local") throw new Error("This AI route cannot sort comments.");
        const local = await localClaudeCapability(env);
        if (!local.configured) throw Error("Local Claude is not signed in. Open Claude Code and sign in to your subscription.");
        send(200, await triageWithLocalClaude(signals, body.video, { env, language: body.language, signal }));
        return;
      }
      if (req.url === "/api/analyze" && body.provider === "user") {
        send(
          200,
          await analyzeWithUserModel(body.credential, body.signals, body.profile, {
            language: body.language,
            signal: abortOnClose(),
          }),
        );
        return;
      }
      if (req.url === "/api/analyze" && body.provider === "plan") {
        send(
          200,
          await analyzeWithPlan(env, body.pass, body.signals, body.profile, {
            language: body.language,
            store: planStore,
            signal: abortOnClose(),
          }),
        );
        return;
      }
      if (req.url === "/api/analyze") {
        if (
          !["auto", "claude-local", "qwen", "deepseek"].includes(body.provider) ||
          !Array.isArray(body.signals)
        )
          throw new Error("模型与证据参数无效。");
        const local = await localClaudeCapability(env);
        if (body.provider === "claude-local" || (body.provider === "auto" && local.configured)) {
          if (!local.configured)
            throw Error("Local Claude is not signed in. Open Claude Code and sign in to your subscription.");
          const controller = new AbortController();
          res.on?.("close", () => {
            if (!res.writableEnded) controller.abort();
          });
          send(
            200,
            await analyzeWithLocalClaude(body.signals, body.profile, {
              env,
              language: body.language,
              signal: controller.signal,
              refresh: body.refresh === true,
            }),
          );
          return;
        }
        send(
          200,
          await (body.provider === "auto"
            ? analyzeAutomatically(body.signals, body.profile, { env, language: body.language })
            : analyzeWithProvider(body.provider as ProviderId, body.signals, body.profile, {
                env,
                language: body.language,
              })),
        );
        return;
      }
      send(404, { error: "接口不存在。" });
    } catch (error) {
      if (error instanceof PlanError) {
        send(error.status, { error: error.message });
        return;
      }
      if (error instanceof ModelAccessError) {
        send(error.reason === "auth" ? 401 : error.reason === "quota" ? 429 : 400, {
          error: error.message,
          reason: error.reason,
        });
        return;
      }
      if (error instanceof JointTimeoutError) {
        send(504, { error: error.message, reason: "timeout" });
        return;
      }
      send(400, {
        error:
          error instanceof Error && error.name === "TimeoutError"
            ? "上游请求超时；未修改工作区。"
            : error instanceof Error
              ? error.message
              : "请求失败。",
      });
    }
  };
}
