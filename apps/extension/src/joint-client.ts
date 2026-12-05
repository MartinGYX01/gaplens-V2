import {
  jointFingerprint,
  jointMaterials,
  runJointAnalysis,
  runJointComparison,
  type CreatorTranscript,
  type JointAnalysis,
  type JointAsk,
  type JointComparison,
  type VideoStudyInput,
} from "@gaplens/core";
import { readApi } from "./api-json";
import { credentialFor, type AIRoute } from "./ai-accounts";
import { pageSample } from "./page-ai";

export type JointRoute = AIRoute | { kind: "server"; label: string; limit: number } | null;

/** Which AI routes can run the transcript + comment analysis. */
export function jointRouteSupport(route: JointRoute, language: "en" | "zh"): { ok: boolean; reason: string } {
  const zh = language === "zh";
  if (!route)
    return { ok: false, reason: zh ? "请先在“AI 模型”中选择并验证一个模型。" : "Choose and verify a model under AI model first." };
  if (route.kind === "local" || route.kind === "user" || route.kind === "page") return { ok: true, reason: "" };
  return {
    ok: false,
    reason: zh
      ? "联合分析目前支持：本机 Claude Code、你自己验证过的 AI 连接，或 claude.ai 页面内的 Claude。当前选择的模型暂不支持。"
      : "Joint analysis currently runs on local Claude Code, your own verified AI connection, or Claude in this claude.ai page. The selected model is not supported yet.",
  };
}

async function routing(route: JointRoute) {
  if (route?.kind === "user") return { provider: "user", credential: await credentialFor(route.connection) };
  if (route?.kind === "local") return { provider: "claude-local" };
  throw Error("This AI route cannot run joint analysis.");
}
async function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await readApi(response);
  if (!response.ok) throw Object.assign(new Error(data.error || "Joint analysis failed."), { reason: data.reason });
  return data as T;
}
/** Claude in a claude.ai page: the same two-pass flow and the same code checks run in the browser. */
async function pageAsk(signal: AbortSignal): Promise<JointAsk> {
  const sample = await pageSample();
  if (!sample) throw Error("Claude isn't available on this page.");
  return async (instructions, data) => {
    try {
      return await sample.json(instructions + "\nDATA:\n" + data, { signal, cache: false });
    } catch {
      throw Error("Claude could not finish this step. Your transcript and comments are retained; try again.");
    }
  };
}

export async function requestJointAnalysis(
  input: VideoStudyInput,
  transcript: CreatorTranscript,
  route: JointRoute,
  language: "en" | "zh",
  signal: AbortSignal,
): Promise<JointAnalysis> {
  if (route?.kind === "page") {
    const materials = jointMaterials(input, transcript);
    return runJointAnalysis(materials, await pageAsk(signal), {
      language,
      model: "Claude · claude.ai",
      fingerprint: jointFingerprint(input, transcript, language),
    });
  }
  // Only the fields the server checks are sent: the study, its comments and the transcript.
  const study = {
    id: input.id,
    name: input.name,
    sample: input.sample,
    coverage: input.coverage,
    post: { ...input.post },
    signals: input.signals
      .filter((s) => s.competitor_id === input.id)
      .map((s) => ({
        id: s.id,
        competitor_id: s.competitor_id,
        raw_evidence: s.raw_evidence,
        source_url: s.source_url,
        source: s.source,
        timestamp: s.timestamp,
        author_id: s.author_id,
        author_role: s.author_role,
        provenance: s.provenance,
      })),
  };
  return post<JointAnalysis>("/api/joint/analyze", { ...(await routing(route)), language, input: study, transcript }, signal);
}

export async function requestJointComparison(
  a: JointAnalysis,
  b: JointAnalysis,
  route: JointRoute,
  language: "en" | "zh",
  signal: AbortSignal,
): Promise<JointComparison> {
  if (route?.kind === "page") return runJointComparison(a, b, await pageAsk(signal), { language, model: "Claude · claude.ai" });
  return post<JointComparison>("/api/joint/compare", { ...(await routing(route)), language, a, b }, signal);
}
