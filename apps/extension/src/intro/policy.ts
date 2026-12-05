import { INTRO, prefersReducedMotion } from "../motion/config";

/**
 * film   – first visit on a capable device: the full WebGL sequence.
 * light  – first visit without WebGL2 (older phones, some in-app browsers) or with data saver:
 *          a short CSS version of the same story (beam → slit → "gap|lens." → headline mark).
 *          With "Reduce Motion" switched on, the same CSS version plays as fades only.
 * still  – seen earlier in this browser session / deep link: no film; the hero specimen renders its final 3D frame.
 * static – the extension side panel, or a repeat visit with reduced motion: the designed SVG only.
 */
export type IntroMode = "film" | "light" | "still" | "static";

function webgl2Available() {
  try {
    const canvas = document.createElement("canvas");
    // No failIfMajorPerformanceCaveat: it rejects many phone GPUs; the frame-time guard handles slow devices.
    const gl = canvas.getContext("webgl2");
    const ok = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

export function lowPowerDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  const cores = nav.hardwareConcurrency || 8;
  const memory = nav.deviceMemory || 8;
  return cores <= 2 || memory <= 2;
}

/**
 * The film plays on every fresh visit: a new tab, or the link opened again from a chat app.
 * Reloads and in-page navigation within the same browser session go straight to the page.
 * If storage is blocked (private mode, some in-app browsers) the film still plays.
 */
function seenRecently() {
  try {
    return !!sessionStorage.getItem(INTRO.storageKey);
  } catch {
    return false;
  }
}

export function markIntroSeen() {
  try {
    sessionStorage.setItem(INTRO.storageKey, String(Date.now()));
  } catch {}
}

/** Query parameters the app itself reads. Anything else (utm_*, fbclid, WeChat's from= …) is ignored. */
const APP_PARAMS = new Set(["demo", "example", "compare", "guide", "workflow"]);
/** Hashes added by share sheets and redirects, not by GapLens. */
const JUNK_HASH = /^#(rd|wechat_redirect|_=_|)$|[=&?]/i;

function isDeepLink(params: URLSearchParams) {
  if ([...params.keys()].some((key) => APP_PARAMS.has(key))) return true;
  return location.hash.length > 1 && !JUNK_HASH.test(location.hash);
}

let decided: IntroMode | null = null;
/** For tests: forget the cached decision. */
export function resetIntroDecision() { decided = null; }

export function decideIntro(): IntroMode {
  if (decided) return decided;
  decided = compute();
  return decided;
}

function compute(): IntroMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "static";
  if (["chrome-extension:", "moz-extension:"].includes(location.protocol)) return "static";
  const params = new URLSearchParams(location.search);
  const flag = params.get("intro");
  const reduced = prefersReducedMotion();
  const gl = !reduced && webgl2Available();
  const quiet: IntroMode = gl ? "still" : "static";
  if (flag === "off") return quiet;
  if (flag === "light") return "light";
  if (flag === "play" || flag === "frame") return gl ? "film" : "light";
  if (!INTRO.enabled) return quiet;
  // Deep links, report anchors and workflow parameters go straight to their content.
  if (isDeepLink(params) || seenRecently()) return quiet;
  // Reduce Motion: no film, but a short fade-only version so the brand moment is not lost.
  if (reduced) return "light";
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return "light";
  return gl ? "film" : "light";
}

export function introReason() {
  return document.documentElement.dataset.intro || "";
}

/** Applied before React's first render so the first paint already matches the chosen mode. */
export function prepareIntro() {
  const mode = decideIntro();
  document.documentElement.dataset.intro = mode === "light" ? "film" : mode;
  // Start fetching the renderer now, in parallel with the app itself, so slow phone networks
  // still have it before the load budget runs out.
  if (mode === "film") void import("./scene").catch(() => {});
  return mode;
}
