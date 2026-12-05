import { analyzeWithProvider, analyzeAutomatically, providerConfig, type ProviderId } from "./providers.ts";
import { analyzeJoint, compareJoint, JointTimeoutError } from "./joint.ts";
import { collectPublicYouTube } from "./youtube-public.ts";
import {
  collectWithPublicCache,
  publicCaptureSnapshot,
  type PublicCommentStore,
} from "./public-comments-cache.ts";
import { readerHealth } from "./reader-health.ts";
import { collectRelayYouTube, transcriptRelayYouTube } from "./youtube-relay.ts";
import { publicYouTubeTranscript } from "./youtube-transcript.ts";
import { researchMarket } from "./market-research.ts";
import { fetchPlatform, PLATFORM_ACCESS } from "./collectors.ts";
import { normalizePlatformRecords } from "../../packages/adapters/src/evidence-import.ts";
import { discoverFeedback } from "./discovery.ts";
import { researchSocial, socialConnections } from "./social.ts";
import type { Source, SocialStudy } from "@gaplens/types";
import {
  analyzeWithUserModel,
  exchangeOpenRouterCode,
  listUserModels,
  ModelAccessError,
  verifyUserModel,
} from "./accounts.ts";
import {
  analyzeWithPlan,
  claimPass,
  createCheckout,
  createPortal,
  planCapability,
  PlanError,
  planStatus,
  type PlanStore,
} from "./billing.ts";
export interface SiteAsset {
  body: string;
  type: string;
  encoding?: "base64";
  download?: string;
}
type SiteEnv = Record<string, string | undefined>;
const json = (status: number, body: unknown) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > 1_000_000)
    throw new Error("Request exceeds the 1 MB limit.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("A JSON request is required.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 1_000_000) {
      await reader.cancel();
      throw new Error("Request exceeds the 1 MB limit.");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  const body = JSON.parse(new TextDecoder().decode(merged));
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("A JSON object is required.");
  return body;
}
/** Hosted transport uses the original discovery, collection and model adapters. */
export function createSiteWorker(assets: Record<string, SiteAsset>) {
  // Share only public video evidence. Never cache request bodies, account data or model output.
  const completed = new Map<string, { until: number; study: SocialStudy }>();
  const inFlight = new Map<string, Promise<SocialStudy>>();
  async function publicComments(
    id: string,
    signal: AbortSignal,
    store?: PublicCommentStore,
    relay?: { endpoint: string; token: string },
  ) {
    const cached = completed.get(id);
    if (cached && cached.until > Date.now()) return publicCaptureSnapshot(cached.study);
    const pending = inFlight.get(id);
    if (pending) return pending;
    const job = collectWithPublicCache(
      id,
      async () => {
        const direct = await collectPublicYouTube(id, { signal });
        if (direct.records.length || !relay) return direct;
        try {
          return await collectRelayYouTube(id, relay.endpoint, relay.token, { signal });
        } catch (e) {
          console.warn("Public reader transport failed:", e instanceof Error ? e.message : "unknown");
          const reason =
            e instanceof Error &&
            /^(The demo-device public reader|The public reader|Invalid public reader)/.test(e.message)
              ? e.message
              : "The demo-device public reader could not be reached.";
          return { ...direct, notices: [...direct.notices, reason] };
        }
      },
      store,
    )
      .then((study) => {
        // Empty/blocked responses must be retryable, not mistaken for cached reports.
        if (study.records.length) {
          if (completed.size >= 32) completed.delete(completed.keys().next().value!);
          completed.set(id, { until: Date.now() + 300000, study });
        }
        return study;
      })
      .finally(() => inFlight.delete(id));
    inFlight.set(id, job);
    return job;
  }
  return {
    async fetch(
      request: Request,
      env: SiteEnv = {},
      runtime: { cache?: PublicCommentStore; plan?: PlanStore } = {},
    ) {
      const url = new URL(request.url);
      const sharedPreview = env.GAPLENS_SHARED_PREVIEW === "1";
      const publicYouTube =
        env.YOUTUBE_PUBLIC_WEB === "1" || (!sharedPreview && env.GAPLENS_LOCAL_DEMO === "1");
      // Platform-account credentials are operator-only; anonymous visitors keep the public workflow.
      const operator =
        !!env.GAPLENS_OPERATOR_USER_ID &&
        request.headers.get("oai-authenticated-user-id") === env.GAPLENS_OPERATOR_USER_ID;
      const scopedEnv = {
        ...env,
        IG_ACCESS_TOKEN: !sharedPreview && operator ? env.IG_ACCESS_TOKEN : undefined,
        FB_PAGE_ACCESS_TOKEN: !sharedPreview && operator ? env.FB_PAGE_ACCESS_TOKEN : undefined,
        DEEPSEEK_API_KEY:
          !sharedPreview && (operator || env.GAPLENS_PUBLIC_MODEL_ANALYSIS === "true")
            ? env.DEEPSEEK_API_KEY
            : undefined,
        DASHSCOPE_API_KEY:
          !sharedPreview && (operator || env.GAPLENS_PUBLIC_MODEL_ANALYSIS === "true")
            ? env.DASHSCOPE_API_KEY
            : undefined,
      };
      if (!url.pathname.startsWith("/api/")) {
        if (!["GET", "HEAD"].includes(request.method))
          return new Response("Method not allowed", { status: 405 });
        const asset = assets[url.pathname === "/" ? "/index.html" : url.pathname];
        if (!asset) return new Response("Not found", { status: 404 });
        const body =
          request.method === "HEAD"
            ? null
            : asset.encoding === "base64"
              ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0))
              : asset.body;
        return new Response(body, {
          headers: {
            "Content-Type": asset.type,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": url.pathname.startsWith("/assets/")
              ? "public, max-age=31536000, immutable"
              : "no-cache",
            ...(asset.download
              ? { "Content-Disposition": 'attachment; filename="' + asset.download + '"' }
              : {}),
          },
        });
      }
      const userModels = env.GAPLENS_USER_MODELS !== "0";
      const origin = request.headers.get("origin");
      if (origin && origin !== url.origin)
        return json(403, { error: "Cross-site requests are not allowed." });
      if (request.headers.get("sec-fetch-site") === "cross-site")
        return json(403, { error: "Cross-site requests are not allowed." });
      if (url.pathname === "/api/capabilities" && request.method === "GET") {
        const reader =
          env.YOUTUBE_RELAY_URL && env.YOUTUBE_RELAY_TOKEN
            ? await readerHealth(env.YOUTUBE_RELAY_URL, env.YOUTUBE_RELAY_TOKEN)
            : undefined;
        const providers = (["qwen", "deepseek"] as const).map((id) => {
          try {
            const c = providerConfig(id, scopedEnv);
            return { id, configured: !!c.key && !!c.endpoint, model: c.model, region: c.region };
          } catch {
            return { id, configured: false, model: "", region: "Invalid configuration" };
          }
        });
        return json(200, {
          providers,
          accounts: {
            keys: userModels ? ["deepseek", "openai", "anthropic", "gemini"] : [],
            openrouter: userModels,
            // OpenAI currently allows ChatGPT plan usage only for open-source and locally hosted apps.
            chatgpt: false,
          },
          plan: planCapability(env, !sharedPreview && !!runtime.plan),
          platforms: PLATFORM_ACCESS,
          deployment: {
            mode: sharedPreview
              ? "shared-preview"
              : env.GAPLENS_LOCAL_DEMO === "1"
                ? "local-portable"
                : "hosted",
            local_ai: false,
          },
          social: socialConnections(scopedEnv, publicYouTube).map((c) =>
            reader && c.platform === "YouTube"
              ? { ...c, reader_state: reader }
              : sharedPreview && !publicYouTube && !env.YOUTUBE_API_KEY && c.platform === "YouTube"
                ? {
                    ...c,
                    kind: "preview_upload",
                    configured: false,
                    requirements: [],
                    scope:
                      "Recorded YouTube examples and comment uploads are available. Live collection is restricted on this shared preview.",
                  }
                : c,
          ),
        });
      }
      if (
        ![
          "/api/research",
          "/api/collect",
          "/api/analyze",
          "/api/social/research",
          "/api/market/research",
          "/api/models/verify",
          "/api/models/list",
          "/api/models/openrouter/exchange",
          "/api/plan/checkout",
          "/api/plan/claim",
          "/api/plan/status",
          "/api/plan/portal",
          "/api/joint/analyze",
          "/api/joint/compare",
          "/api/creator/transcript",
        ].includes(url.pathname)
      )
        return json(404, { error: "Endpoint not found." });
      if (request.method !== "POST") return json(405, { error: "Method not allowed." });
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        return json(415, { error: "A JSON request is required." });
      try {
        const body = await readBody(request);
        if (url.pathname === "/api/social/research") {
          if (typeof body.url !== "string") throw new Error("Enter a post or video URL.");
          const result = await researchSocial(body.url, {
            env: scopedEnv,
            ...(publicYouTube
              ? {
                  publicYouTube: (id: string) =>
                    publicComments(
                      id,
                      request.signal,
                      runtime.cache,
                      env.YOUTUBE_RELAY_URL && env.YOUTUBE_RELAY_TOKEN
                        ? { endpoint: env.YOUTUBE_RELAY_URL, token: env.YOUTUBE_RELAY_TOKEN }
                        : undefined,
                    ),
                }
              : {}),
          });
          if (
            sharedPreview &&
            !publicYouTube &&
            !env.YOUTUBE_API_KEY &&
            result.post.platform === "YouTube" &&
            result.mode !== "snapshot"
          ) {
            result.access = "upload_required";
            result.coverage =
              "Live YouTube collection is restricted on this shared preview. Choose the recorded YouTube example, or add comments to this link to generate a report.";
            result.notices = result.notices.filter((n) => !n.includes("API key"));
          }
          return json(200, result);
        }
        if (url.pathname === "/api/market/research") {
          if (
            typeof body.query !== "string" ||
            (body.competitors !== undefined &&
              (!Array.isArray(body.competitors) ||
                body.competitors.some((n: unknown) => typeof n !== "string")))
          )
            throw Error("Invalid research topic.");
          return json(200, await researchMarket(body.query, body.competitors || []));
        }
        if (url.pathname === "/api/research")
          return json(200, await discoverFeedback(body.product, body.source_url || "", { env }));
        if (url.pathname === "/api/collect") {
          if (typeof body.url !== "string" || typeof body.source !== "string")
            throw new Error("Source and URL are required.");
          const fetched = await fetchPlatform(body.source, body.url, { env });
          return json(200, {
            records: normalizePlatformRecords(body.source as Source, fetched.payload),
            coverage: fetched.coverage,
            fetched_at: new Date().toISOString(),
          });
        }
        if (url.pathname === "/api/creator/transcript") {
          // Public caption tracks only: first from this server, then from the authenticated demo-device reader.
          if (typeof body.video_id !== "string" || !/^[\w-]{11}$/.test(body.video_id)) throw Error("Use a valid YouTube video link.");
          let direct = "";
          if (env.YOUTUBE_PUBLIC_CAPTIONS !== "0") {
            try {
              return json(200, await publicYouTubeTranscript(body.video_id, { signal: request.signal }));
            } catch (e) {
              direct = e instanceof Error ? e.message : "";
            }
          }
          if (env.YOUTUBE_RELAY_URL && env.YOUTUBE_RELAY_TOKEN) {
            try {
              return json(200, await transcriptRelayYouTube(body.video_id, env.YOUTUBE_RELAY_URL, env.YOUTUBE_RELAY_TOKEN, { signal: request.signal }));
            } catch {}
          }
          return json(400, { error: direct || "Public captions could not be read on this server. Import a subtitle file instead." });
        }
        if (url.pathname === "/api/joint/analyze" || url.pathname === "/api/joint/compare") {
          // Hosted: only the visitor's own verified AI connection. The operator's local subscription is never exposed.
          if (!userModels || body.provider !== "user")
            return json(403, { error: "Joint analysis on this site needs your own verified AI connection (AI model → connect)." });
          const options = { signal: request.signal, allowLocal: false };
          return json(200, url.pathname === "/api/joint/analyze" ? await analyzeJoint(body, options) : await compareJoint(body, options));
        }
        if (url.pathname.startsWith("/api/models/") || (url.pathname === "/api/analyze" && body.provider === "user")) {
          if (!userModels) return json(403, { error: "Your own AI accounts are not enabled on this site." });
          if (url.pathname === "/api/models/verify")
            return json(200, await verifyUserModel(body.credential, { language: body.language, signal: request.signal }));
          if (url.pathname === "/api/models/list") return json(200, { models: await listUserModels(body.credential) });
          if (url.pathname === "/api/models/openrouter/exchange")
            return json(200, await exchangeOpenRouterCode(body.code, body.code_verifier));
          return json(
            200,
            await analyzeWithUserModel(body.credential, body.signals, body.profile, {
              language: body.language,
              signal: request.signal,
            }),
          );
        }
        const planStore = sharedPreview ? undefined : runtime.plan;
        if (url.pathname === "/api/plan/checkout") return json(200, await createCheckout(env, url.origin, planStore));
        if (url.pathname === "/api/plan/claim") return json(200, await claimPass(env, body.session_id, planStore));
        if (url.pathname === "/api/plan/status") return json(200, await planStatus(env, body.pass, planStore));
        if (url.pathname === "/api/plan/portal")
          return json(200, await createPortal(env, body.pass, url.origin, planStore));
        if (url.pathname === "/api/analyze" && body.provider === "plan")
          return json(
            200,
            await analyzeWithPlan(env, body.pass, body.signals, body.profile, {
              language: body.language,
              store: planStore,
              signal: request.signal,
            }),
          );
        if (sharedPreview)
          return json(403, {
            error:
              "Generative AI is not enabled on this shared preview. Reports, examples and comment imports remain available.",
          });
        if (!["auto", "qwen", "deepseek"].includes(body.provider) || !Array.isArray(body.signals))
          throw new Error("Invalid model or evidence parameters.");
        return json(
          200,
          await (body.provider === "auto"
            ? analyzeAutomatically(body.signals, body.profile, { env: scopedEnv, language: body.language })
            : analyzeWithProvider(body.provider as ProviderId, body.signals, body.profile, {
                env: scopedEnv,
                language: body.language,
              })),
        );
      } catch (error) {
        if (error instanceof PlanError) return json(error.status, { error: error.message });
        if (error instanceof JointTimeoutError) return json(504, { error: error.message, reason: "timeout" });
        if (error instanceof ModelAccessError)
          return json(error.reason === "auth" ? 401 : error.reason === "quota" ? 429 : 400, {
            error: error.message,
            reason: error.reason,
          });
        return json(400, {
          error:
            error instanceof Error && error.name === "TimeoutError"
              ? "The platform timed out. Your workspace was not changed."
              : error instanceof Error
                ? error.message
                : "The request failed.",
        });
      }
    },
  };
}
