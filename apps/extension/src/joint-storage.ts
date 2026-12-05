import {
  canonicalVideoUrl,
  comparisonFingerprint,
  verifyJointAnalysis,
  type CreatorTranscript,
  type JointAnalysis,
  type JointComparison,
  type VideoStudyInput,
} from "@gaplens/core";

/** Browser-local results of the joint analysis. Separate from the study library and creator settings. */
export const JOINT_KEY = "gaplens:joint-analysis:v1";
export const JOINT_COMPARE_KEY = "gaplens:joint-comparison:v1";
const MAX = 24;
type Store<T> = Record<string, T>;
function read<T>(key: string): Store<T> {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function write<T>(key: string, store: Store<T>) {
  const keys = Object.keys(store);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete store[k];
  localStorage.setItem(key, JSON.stringify(store));
  window.dispatchEvent(new Event("gaplens:joint-analysis"));
}
const analysisKey = (url: string, language: string) => canonicalVideoUrl(url) + "|" + language;

/** Returns the saved analysis only if it still matches the current comments, transcript and language. */
export function readJointAnalysis(input: VideoStudyInput, transcript: CreatorTranscript | undefined, language: string) {
  const saved = read<JointAnalysis>(JOINT_KEY)[analysisKey(input.post.url, language)];
  if (!saved) return { analysis: null, stale: false };
  const analysis = verifyJointAnalysis(saved, input, transcript, language);
  return { analysis, stale: !analysis };
}
export function saveJointAnalysis(input: VideoStudyInput, analysis: JointAnalysis) {
  const store = read<JointAnalysis>(JOINT_KEY);
  const key = analysisKey(input.post.url, analysis.language);
  delete store[key];
  store[key] = analysis;
  write(JOINT_KEY, store);
}
export function readJointComparison(a: JointAnalysis, b: JointAnalysis, language: string): JointComparison | null {
  const saved = read<JointComparison>(JOINT_COMPARE_KEY)[comparisonFingerprint(a, b, language)];
  return saved && saved.version === 1 ? saved : null;
}
export function saveJointComparison(value: JointComparison) {
  const store = read<JointComparison>(JOINT_COMPARE_KEY);
  delete store[value.fingerprint];
  store[value.fingerprint] = value;
  write(JOINT_COMPARE_KEY, store);
}
