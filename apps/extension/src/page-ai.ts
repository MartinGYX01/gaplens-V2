import { useEffect, useState } from "react";
import type { EvidenceSignal } from "@gaplens/types";
import { recommendationInstructions, analysisWorkflow } from "../../../backend/intelligence/accounts";
import { validateRecommendations, type ModelRecommendation } from "../../../backend/intelligence/providers";

/**
 * "Claude in this page": when GapLens is opened as a published claude.ai page, the page can ask Claude on the
 * viewer's own Claude account (the viewer is asked to allow it on first use). No server, key or GapLens
 * account is involved, and the same citation checks apply as for every other model.
 */
type SampleFn = ((input: string, options?: Record<string, unknown>) => Promise<{ text: string }>) & {
  json: <T = unknown>(input: string, options?: Record<string, unknown>) => Promise<T>;
};
let pending: Promise<SampleFn | null> | null = null;
export function pageSample(): Promise<SampleFn | null> {
  const claude = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
  if (!claude?.use) return Promise.resolve(null);
  pending ||= claude
    .use("sample")
    .then((s) => (typeof s === "function" ? (s as SampleFn) : null))
    .catch(() => null);
  return pending;
}
/** True once this page can ask Claude; stays false everywhere else (local app, extension, tests). */
export function usePageClaude() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    void pageSample().then((s) => live && setAvailable(!!s));
    return () => {
      live = false;
    };
  }, []);
  return available;
}
const messages: Record<string, string> = {
  not_granted: "Claude wasn't allowed for this page. Reload the page to be asked again.",
  sampling_disabled: "Claude isn't available for this account.",
  rate_limited: "Your Claude usage limit was reached. Try again later.",
  session_expired: "Sign in to Claude again, then retry.",
  invalid_json: "Claude replied, but not in the report format GapLens needs. Try again.",
  prompt_too_large: "Too much text for one AI report. Remove a few long comments and retry.",
  refused: "Claude declined to analyze these comments.",
  cancelled: "AI generation cancelled. Your previous report and comments are retained.",
};
export async function analyzeWithPageClaude(
  signals: EvidenceSignal[],
  profile: unknown,
  options: { language: string; refresh?: boolean; signal?: AbortSignal },
): Promise<{ recommendations: ModelRecommendation[]; analyzed_count: number; model: string }> {
  const sample = await pageSample();
  if (!sample) throw new Error("Claude isn't available on this page.");
  const prompt =
    recommendationInstructions(options.language,analysisWorkflow(profile)) +
    "\nDATA:\n" +
    JSON.stringify({
      language: options.language === "zh" ? "zh" : "en",
      profile,
      evidence: signals.map((s) => ({ id: s.id, text: s.raw_evidence, source: s.source })),
    });
  let value: unknown;
  try {
    value = await sample.json(prompt, {
      signal: options.signal,
      ...(options.refresh ? { cache: false } : {}),
    });
  } catch (e) {
    const code = (e as { code?: string })?.code || "";
    throw new Error(messages[code] || "Claude could not finish this report. Your comments are retained; try again.");
  }
  let recommendations: ModelRecommendation[];
  try {
    recommendations = validateRecommendations((value as { recommendations?: unknown })?.recommendations, signals);
  } catch {
    throw new Error("Claude's citations did not match the supplied comments, so the advice was not shown. Try again.");
  }
  return { recommendations, analyzed_count: signals.length, model: "Claude" };
}
