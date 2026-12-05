import { prefersReducedMotion } from "./config";

/**
 * Workspace motion that is about provenance, not decoration.
 * - Dialog origin: a cited comment opens from the element that was used to open it.
 * - Return mark: closing a dialog briefly rings the element focus returns to.
 * All of it is pointer-transparent and removed on scroll, so reading is never blocked.
 */
let lastOrigin: DOMRect | null = null;

export function installWorkspaceMotion() {
  const cleanups: (() => void)[] = [];
  const remember = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.("button, a, summary, [role='button']");
    if (el) lastOrigin = el.getBoundingClientRect();
  };
  const rememberKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") remember(e); };
  document.addEventListener("pointerdown", remember, true);
  document.addEventListener("keydown", rememberKey, true);
  cleanups.push(() => {
    document.removeEventListener("pointerdown", remember, true);
    document.removeEventListener("keydown", rememberKey, true);
  });
  return () => cleanups.forEach((c) => c());
}

/** Call right after showModal(): the quote card grows from where it was opened. */
export function applyDialogOrigin(dialog: HTMLDialogElement | null) {
  if (!dialog || !lastOrigin || prefersReducedMotion()) return;
  const r = dialog.getBoundingClientRect();
  const o = lastOrigin;
  lastOrigin = null;
  const dx = o.left + o.width / 2 - (r.left + r.width / 2);
  const dy = o.top + o.height / 2 - (r.top + r.height / 2);
  // Travel part of the way only: enough to say "from there", not a full fly-in.
  dialog.style.setProperty("--from-x", `${Math.round(dx * 0.35)}px`);
  dialog.style.setProperty("--from-y", `${Math.round(dy * 0.35)}px`);
}

export function markReturn(el: HTMLElement | null) {
  if (!el || !el.isConnected || prefersReducedMotion()) return;
  el.classList.remove("gl-returned");
  void el.offsetWidth;
  el.classList.add("gl-returned");
  window.setTimeout(() => el.classList.remove("gl-returned"), 900);
}

/** Briefly marks a report section as "you are here" after an outline jump. */
export function markArrival(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.removeAttribute("data-arrive");
  void el.offsetWidth;
  el.setAttribute("data-arrive", "");
  window.setTimeout(() => el.removeAttribute("data-arrive"), 1200);
}
