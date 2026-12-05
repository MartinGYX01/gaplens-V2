import { isCommentTriage, type CommentTriage } from "@gaplens/core";

/** AI comment sorting, saved per study in this browser. Re-validated on read; a changed comment set is ignored by its fingerprint. */
const KEY = "gaplens:triage:v1";
export function readTriageMap(): Record<string, CommentTriage> {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, t]) => id.length <= 300 && isCommentTriage(t))) as Record<string, CommentTriage>;
  } catch {
    return {};
  }
}
export function saveTriage(map: Record<string, CommentTriage>, id: string, triage: CommentTriage) {
  const next = { [id]: triage, ...Object.fromEntries(Object.entries(map).filter(([k]) => k !== id)) };
  const entries = Object.entries(next).slice(0, 12);
  try {
    while (entries.length > 1 && JSON.stringify(Object.fromEntries(entries)).length > 900_000) entries.pop();
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {}
  return Object.fromEntries(entries) as Record<string, CommentTriage>;
}
