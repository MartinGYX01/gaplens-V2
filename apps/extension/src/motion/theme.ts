import { useSyncExternalStore } from "react";
import { prefersReducedMotion } from "./config";

/**
 * Theme: "light" (paper), "dark" (the darkroom) or "system" (follow the device).
 * Stored per browser. Applied before the first render to avoid a flash.
 * html[data-theme] is set only for an explicit choice; with "system" the CSS follows
 * prefers-color-scheme, and html[data-resolved-theme] always says which one is showing.
 */
export type ThemeChoice = "light" | "dark" | "system";
const KEY = "gaplens:theme";
const listeners = new Set<() => void>();
let choice: ThemeChoice = "system";

const media = () => (typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null);
export const resolvedTheme = (c: ThemeChoice = choice): "light" | "dark" =>
  c === "system" ? (media()?.matches ? "dark" : "light") : c;

function apply() {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme; else root.dataset.theme = choice;
  root.dataset.resolvedTheme = resolvedTheme();
  listeners.forEach((l) => l());
}

export function prepareTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    choice = saved === "light" || saved === "dark" ? saved : "system";
  } catch {}
  apply();
  media()?.addEventListener?.("change", () => { if (choice === "system") apply(); });
}

/**
 * Switches theme. The new theme is revealed through an expanding lens from the control
 * that was used (View Transitions where available; an instant switch otherwise).
 */
export function setTheme(next: ThemeChoice, from?: HTMLElement | null) {
  const before = resolvedTheme();
  const commit = () => {
    choice = next;
    try { if (next === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, next); } catch {}
    apply();
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || prefersReducedMotion() || before === resolvedTheme(next)) { commit(); return; }
  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth - 40;
  const y = r ? r.top + r.height / 2 : 32;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.style.setProperty("--lens-x", `${x}px`);
  root.style.setProperty("--lens-y", `${y}px`);
  root.style.setProperty("--lens-r", `${Math.ceil(radius)}px`);
  root.dataset.themeSwitch = "true";
  const vt = doc.startViewTransition(commit);
  vt.ready.finally?.(() => window.setTimeout(() => delete root.dataset.themeSwitch, 700));
}

export function useTheme() {
  const c = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => choice,
    () => choice,
  );
  return { choice: c, resolved: resolvedTheme(c) };
}
