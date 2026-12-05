import { INTRO } from "../motion/config";
import { decideIntro, lowPowerDevice, markIntroSeen, type IntroMode } from "./policy";
import type { Framing, LensScene } from "./scene";
import { resolvedTheme } from "../motion/theme";

/**
 * Orchestrates the film overlay and the hero specimen it lands in.
 * One canvas, one WebGL context: the overlay canvas is moved into the specimen card at
 * the end, so the last frame of the film *is* the first frame of the page.
 */
type Phase = "idle" | "loading" | "playing" | "settling" | "done";
export interface IntroState { mode: IntroMode; phase: Phase; progress: number }

let state: IntroState = { mode: "static", phase: "idle", progress: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<IntroState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
export const introStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => listeners.delete(l); },
};

let scene: LensScene | null = null;
let canvas: HTMLCanvasElement | null = null;
let stage: HTMLElement | null = null;   // overlay mount
let host: HTMLElement | null = null;    // specimen mount
let raf = 0;
let cleanups: (() => void)[] = [];
const root = () => document.documentElement;

const dpr = () => Math.min(window.devicePixelRatio || 1, lowPowerDevice() ? INTRO.dprCapLowPower : INTRO.dprCap);
const compact = () => window.innerWidth < 720;

function hostRect(): DOMRect | null {
  if (!host) return null;
  const r = host.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

async function loadScene(target: HTMLCanvasElement, aspect: number) {
  const mod = await import("./scene");
  return mod.createLensScene(target, { slips: compact() ? INTRO.slipsCompact : INTRO.slips, finalAspect: aspect });
}

function fail() {
  cancelAnimationFrame(raf);
  scene?.dispose();
  scene = null;
  canvas?.remove();
  canvas = null;
  root().dataset.intro = "static";
  delete root().dataset.introStage;
  set({ mode: "static", phase: "done" });
  cleanups.forEach((c) => c()); cleanups = [];
}

/* ---------- Hero specimen (repeat visits and the film's landing place) ---------- */

let parallax: [number, number] = [0, 0];
let parallaxTarget: [number, number] = [0, 0];
let visible = true;

function renderStill() {
  if (!scene || !host || !canvas || state.phase !== "done") return;
  const r = hostRect();
  if (!r) return;
  scene.resize(r.width, r.height, dpr());
  scene.setFinalAspect(r.width / r.height);
  scene.render(1, null, parallax);
}

function animateParallax() {
  cancelAnimationFrame(raf);
  const step = () => {
    parallax = [parallax[0] + (parallaxTarget[0] - parallax[0]) * 0.12, parallax[1] + (parallaxTarget[1] - parallax[1]) * 0.12];
    renderStill();
    const settled = Math.abs(parallaxTarget[0] - parallax[0]) + Math.abs(parallaxTarget[1] - parallax[1]) < 0.0004;
    if (!settled && visible && !document.hidden) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

function adoptIntoHost() {
  if (!host || !canvas) return;
  canvas.className = "gl-specimen-canvas";
  canvas.removeAttribute("style");
  host.appendChild(canvas);
  host.dataset.ready = "true";
  renderStill();
  const el = host;
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    parallaxTarget = [((e.clientX - r.left) / r.width - 0.5) * -0.16, ((e.clientY - r.top) / r.height - 0.5) * 0.08];
    animateParallax();
  };
  const leave = () => { parallaxTarget = [0, 0]; animateParallax(); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerleave", leave);
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => renderStill());
  ro?.observe(el);
  const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; });
  io?.observe(el);
  cleanups.push(() => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); ro?.disconnect(); io?.disconnect(); });
}

/** Called by the specimen card. Returns a cleanup. */
export function registerSpecimenHost(el: HTMLElement) {
  host = el;
  const mode = state.phase === "idle" ? decideIntro() : state.mode;
  if (state.phase === "idle") set({ mode });
  if (mode === "still" && !scene) {
    const start = () => {
      if (scene || host !== el) return;
      const r = hostRect();
      const c = document.createElement("canvas");
      loadScene(c, r ? r.width / r.height : 2)
        .then((s) => { if (host !== el) { s.dispose(); return; } scene = s; canvas = c; set({ phase: "done" }); adoptIntoHost(); })
        .catch(() => fail());
    };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(start, { timeout: 900 }); else setTimeout(start, 200);
  } else if (scene && state.phase === "done" && canvas && !el.contains(canvas)) {
    adoptIntoHost();
  }
  return () => {
    if (host === el) {
      cancelAnimationFrame(raf);
      cleanups.forEach((c) => c()); cleanups = [];
      if (canvas && el.contains(canvas)) canvas.remove();
      host = null;
    }
  };
}

/* ---------- The film ---------- */

let skipRequested = false;
let pendingReplay = false;
let clipK = 0;
export function skipIntro() { skipRequested = true; onSkip?.(); }

export function registerFilmStage(el: HTMLElement) {
  stage = el;
  const mode = decideIntro();
  if (pendingReplay || (state.phase === "idle" && (mode === "film" || mode === "light"))) {
    pendingReplay = false;
    if (mode === "light") playLight(); else play();
  }
  return () => { if (stage === el) stage = null; };
}

/** Skip on any intent to use the page; Tab is left alone so the keyboard reaches Skip first. */
function listenForSkip() {
  const onKey = (e: KeyboardEvent) => { if (!["Tab", "Shift", "Meta", "Control", "Alt"].includes(e.key)) skipRequested = true; onSkip?.(); };
  const onIntent = () => { skipRequested = true; onSkip?.(); };
  const onFocus = (e: FocusEvent) => { if (!(e.target as HTMLElement).closest?.(".gl-intro")) { skipRequested = true; onSkip?.(); } };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("wheel", onIntent, { passive: true });
  window.addEventListener("touchstart", onIntent, { passive: true });
  window.addEventListener("pointerdown", onIntent, true);
  document.addEventListener("focusin", onFocus);
  cleanups.push(() => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("wheel", onIntent);
    window.removeEventListener("touchstart", onIntent);
    window.removeEventListener("pointerdown", onIntent, true);
    document.removeEventListener("focusin", onFocus);
  });
}
let onSkip: (() => void) | null = null;

/**
 * The CSS version of the film (no WebGL2, data saver, or a renderer that arrived too late):
 * a beam reaches the slit, "gap|lens." forms around it, and the page comes in.
 */
function playLight() {
  cancelAnimationFrame(raf);
  cleanups.forEach((c) => c()); cleanups = [];
  scene?.dispose(); scene = null; canvas?.remove(); canvas = null;
  skipRequested = false;
  set({ mode: "light", phase: "playing", progress: 0 });
  root().dataset.intro = "film";
  delete root().dataset.introStage;
  const timers: number[] = [];
  const end = (fast: boolean) => {
    timers.forEach(clearTimeout);
    if (fast) root().dataset.introStage = "reveal-fast";
    window.setTimeout(() => finishLight(), fast ? INTRO.settleMs : 0);
  };
  onSkip = () => { onSkip = null; stage?.closest<HTMLElement>(".gl-intro")?.setAttribute("data-leaving", ""); end(true); };
  timers.push(window.setTimeout(() => { root().dataset.introStage = "reveal"; stage?.closest<HTMLElement>(".gl-intro")?.setAttribute("data-leaving", ""); }, INTRO.lightMs - 700));
  timers.push(window.setTimeout(() => { onSkip = null; end(false); }, INTRO.lightMs));
  listenForSkip();
}
function finishLight() {
  cleanups.forEach((c) => c()); cleanups = [];
  onSkip = null;
  markIntroSeen();
  set({ phase: "done", mode: "static" });
  window.setTimeout(() => {
    root().dataset.intro = "static";
    delete root().dataset.introStage;
    if (host) { const h = host; host = null; set({ mode: "still" }); registerSpecimenHost(h); }
  }, 1300);
}

/** The headline's slit mark: where the darkroom contracts to at the end of the film. */
function markRect(): DOMRect | null {
  const el = document.querySelector<HTMLElement>(".s-gap-mark");
  const r = el?.getBoundingClientRect();
  return r && r.height > 0 ? r : null;
}

function play() {
  if (!stage) return;
  skipRequested = false;
  set({ mode: "film", phase: "loading", progress: 0 });
  root().dataset.intro = "film";
  delete root().dataset.introStage;
  const c = document.createElement("canvas");
  c.className = "gl-intro-canvas";
  stage.appendChild(c);
  canvas = c;
  // A renderer that is still loading after the budget hands over to the CSS version.
  const budget = window.setTimeout(() => { if (state.phase === "loading") playLight(); }, INTRO.loadBudgetMs);
  const r = hostRect();
  loadScene(c, r ? r.width / r.height : 2.2)
    .then((s) => {
      clearTimeout(budget);
      if (state.phase !== "loading") { s.dispose(); return; }
      scene = s;
      s.setDarkStart(resolvedTheme() === "dark");
      const params = new URLSearchParams(location.search);
      if (params.get("intro") === "frame") {
        // Inspection mode: hold one frame of the film; window.__gaplensIntro.seek(u) scrubs.
        set({ phase: "playing" });
        cleanups.forEach((c) => c()); cleanups = [];
        (window as Window & { __gaplensIntro?: unknown }).__gaplensIntro = { seek: seekIntro, probe: () => ({ q: scene?.slitProjection(1), mark: markRect()?.toJSON(), vw: innerWidth, vh: innerHeight }) };
        if (c.parentElement) c.parentElement.dataset.live = "true";
        seekIntro(Number(params.get("t") || 0));
        return;
      }
      run();
    })
    .catch(() => { clearTimeout(budget); if (state.phase === "loading") playLight(); else fail(); });

  listenForSkip();
}

/** Frame timings of the last film, for performance checks (window.__gaplensIntroStats). */
const stats = { frames: [] as number[], startedAt: 0, endedAt: 0, skipped: false };
(window as Window & { __gaplensIntroStats?: typeof stats }).__gaplensIntroStats = stats;

function run() {
  if (!scene || !canvas) return;
  if (canvas.parentElement) canvas.parentElement.dataset.live = "true";
  stats.frames = []; stats.startedAt = performance.now(); stats.endedAt = 0; stats.skipped = false;
  set({ phase: "playing" });
  const D = INTRO.duration;
  let t = 0;
  let last = performance.now();
  const frameTimes: number[] = [];
  let settleFrom = -1;
  let settleStart = 0;
  let revealed = false;
  let settleClip = 0;
  let drift = 0;
  let centre = 0;
  clipK = 0;

  const tick = (now: number) => {
    if (!scene || !canvas) return;
    if (scene.lost) { fail(); return; }
    const raw = now - last;
    const dt = Math.min(0.05, raw / 1000);
    last = now;
    stats.frames.push(Math.round(raw * 10) / 10);
    if (frameTimes.length < 16) {
      frameTimes.push(dt * 1000);
      if (frameTimes.length === 16) {
        const median = [...frameTimes].sort((a, b) => a - b)[8]!;
        // Too slow for the 3D film (older phones, in-app browsers): play the CSS version of the
        // same story instead of cutting straight to the page, so the intro is never just a flash.
        if (median > INTRO.slowFrameMs && !skipRequested && settleFrom < 0) { playLight(); return; }
      }
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    scene.resize(vw, vh, dpr());
    // During the film the bench is composed for the viewport it plays in.
    scene.setFinalAspect(vw / vh);
    const mark = markRect();

    if (skipRequested && settleFrom < 0) {
      settleFrom = t;
      settleStart = now;
      settleClip = clipK;
      set({ phase: "settling" });
    }
    let u: number;
    let hand: number; // 0 = full-screen framing, 1 = landed on the headline mark
    if (settleFrom >= 0) {
      const k = Math.min(1, (now - settleStart) / INTRO.settleMs);
      u = 1;
      drift = 0;
      applyTitle(0, 1);
      hand = settleClip + (1 - settleClip) * easeOut(k);
      if (!revealed) { revealed = true; root().dataset.introStage = "reveal-fast"; }
      if (k >= 1) { finish(false); return; }
    } else {
      const story = storyAt(Math.min(storyAt(0).total, t + dt));
      t = Math.min(story.total, t + dt);
      u = story.u;
      hand = handoffK(u);
      drift = story.drift;
      centre = story.centre;
      applyTitle(story.title, story.open);
      if (!revealed && story.reveal) { revealed = true; root().dataset.introStage = "reveal"; }
      if (t >= story.total) { finish(false); return; }
    }
    const framing = handoffFraming(vw, vh, mark, hand, centre);
    applyClip(framing, mark, vw, vh, hand, settleFrom >= 0 ? settleFrom / D : t / storyAt(0).total);
    scene.render(u, framing, [drift, 0]);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

const smoothstep = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/**
 * Film clock → story. The 3D story runs to the handoff point, pauses on the wordmark
 * for INTRO.titleHold seconds (the room keeps breathing), then hands over to the page.
 */
const HANDOFF_U = 0.86;
function storyAt(t: number) {
  const D = INTRO.duration, hold = INTRO.titleHold, holdStart = HANDOFF_U * D;
  const u = t < holdStart ? t / D : t < holdStart + hold ? HANDOFF_U : (t - hold) / D;
  const titleIn = smoothstep((t - (holdStart - 0.2)) / 0.45);
  const titleOut = smoothstep((t - (holdStart + hold - 0.05)) / 0.3);
  const open = smoothstep((t - (holdStart - 0.05)) / 0.6);
  const k = hold > 0 ? Math.max(0, Math.min(1, (t - holdStart) / hold)) : 0;
  return {
    u: Math.min(1, u),
    title: hold > 0 ? titleIn * (1 - titleOut) : 0,
    open,
    centre: hold > 0 ? smoothstep((t - (holdStart - 0.45)) / 0.65) : 0,
    reveal: t >= holdStart + hold - 0.2,
    drift: Math.sin(Math.PI * k) * 0.012,
    total: D + hold,
  };
}
function applyTitle(title: number, open: number) {
  const layer = canvas?.closest<HTMLElement>(".gl-intro");
  layer?.style.setProperty("--gl-title", title.toFixed(4));
  layer?.style.setProperty("--gl-open", open.toFixed(4));
}

const handoffK = (u: number) => { const t = Math.max(0, Math.min(1, (u - 0.86) / 0.14)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
/**
 * The handoff: the slit travels in a straight line to the headline mark while the frame zooms
 * (in log space) until the slit is exactly the mark's height. k = 0 full screen, 1 = landed.
 */
/** Where the slit is on screen this frame (set by handoffFraming). */
let slitNow: { x: number; y: number; h: number } | null = null;
function handoffFraming(vw: number, vh: number, mark: DOMRect | null, k: number, centre = 0): Framing {
  if (!scene) return { cx: vw / 2, cy: vh / 2, height: vh };
  const q = scene.slitProjection(1);
  // During the title beat the room re-centres on the slit, so the wordmark can form around it.
  const start = {
    x: vw / 2 + ((q.qx * vh) / 2) * (1 - centre),
    y: vh / 2 - ((q.qy * vh) / 2) * (1 - centre),
  };
  if (!mark || k <= 0) return { cx: start.x - (q.qx * vh) / 2, cy: start.y + (q.qy * vh) / 2, height: vh };
  const end = { x: mark.left + mark.width / 2, y: mark.top + mark.height / 2 };
  const endHeight = (2 * mark.height) / q.qh;
  const height = Math.exp(Math.log(vh) + (Math.log(endHeight) - Math.log(vh)) * k);
  const px = start.x + (end.x - start.x) * k, py = start.y + (end.y - start.y) * k;
  slitNow = { x: px, y: py, h: (q.qh * height) / 2 };
  return { cx: px - (q.qx * height) / 2, cy: py + (q.qy * height) / 2, height };
}



/**
 * The window onto the room is the room's own frame: it shrinks with the zoom and travels to
 * the headline, then closes sideways into the slit-shaped mark — the gap becomes typography.
 */
function applyClip(framing: Framing | null, mark: DOMRect | null, vw: number, vh: number, k: number, u: number) {
  if (!canvas) return;
  clipK = k;
  const layer = canvas.closest<HTMLElement>(".gl-intro");
  layer?.style.setProperty("--gl-progress", u.toFixed(4));
  layer?.style.setProperty("--gl-veil", (1 - Math.min(1, k * 1.6)).toFixed(4));
  if (!mark || !framing || k <= 0) {
    canvas.style.clipPath = "";
    canvas.style.opacity = mark ? "1" : String(1 - k);
    return;
  }
  const roomW = (framing.height * vw) / vh;
  const room = { l: framing.cx - roomW / 2, r: framing.cx + roomW / 2, t: framing.cy - framing.height / 2, b: framing.cy + framing.height / 2 };
  const close = smoothstep((k - 0.62) / 0.38);
  const pad = 3;
  // The opening closes around the slit where it is right now, so its light stays centred.
  const sx = slitNow?.x ?? mark.left + mark.width / 2, sy = slitNow?.y ?? mark.top + mark.height / 2;
  const halfW = mark.width / 2 + pad, halfH = mark.height / 2 + pad;
  const L = room.l + (sx - halfW - room.l) * close;
  const R = room.r + (sx + halfW - room.r) * close;
  const T = room.t + (sy - halfH - room.t) * close;
  const B = room.b + (sy + halfH - room.b) * close;
  const radius = 14 * Math.min(1, k * 4) * (1 - close) + 2 * close;
  canvas.style.clipPath = `inset(${Math.max(0, T)}px ${Math.max(0, vw - R)}px ${Math.max(0, vh - B)}px ${Math.max(0, L)}px round ${radius}px)`;
  canvas.style.opacity = String(1 - smoothstep((k - 0.9) / 0.1));
}

function finish(timedOut: boolean) {
  cancelAnimationFrame(raf);
  stats.endedAt = performance.now();
  stats.skipped = skipRequested;
  cleanups.forEach((c) => c()); cleanups = [];
  markIntroSeen();
  if (timedOut || !scene) {
    scene?.dispose(); scene = null; canvas?.remove(); canvas = null;
    root().dataset.intro = "still";
    delete root().dataset.introStage;
    set({ phase: "done", mode: "still" });
    if (host) { const h = host; host = null; registerSpecimenHost(h); }
    return;
  }
  set({ phase: "done", progress: 1 });
  adoptIntoHost();
  // Let the hero choreography finish before the page returns to its plain, print-safe state.
  window.setTimeout(() => {
    root().dataset.intro = "still";
    delete root().dataset.introStage;
  }, 1300);
}

/** Footer "Replay intro". */
export function replayIntro() {
  if (state.phase === "loading" || state.phase === "playing" || state.phase === "settling") return;
  cancelAnimationFrame(raf);
  cleanups.forEach((c) => c()); cleanups = [];
  scene?.dispose(); scene = null; canvas?.remove(); canvas = null;
  if (host) delete host.dataset.ready;
  window.scrollTo({ top: 0, behavior: "auto" });
  set({ mode: "film", phase: "idle", progress: 0 });
  root().dataset.intro = "film";
  // The overlay mounts on the next render and calls registerFilmStage → play().
  pendingReplay = true;
}

/** Test/inspection hook: render any moment (fraction of the whole film, title beat included). */
export function seekIntro(fraction: number) {
  if (!scene || !canvas) return false;
  cancelAnimationFrame(raf);
  const total = storyAt(0).total;
  const story = storyAt(Math.max(0, Math.min(1, fraction)) * total);
  const vw = window.innerWidth, vh = window.innerHeight;
  scene.resize(vw, vh, dpr());
  scene.setFinalAspect(vw / vh);
  const mark = markRect();
  const k = handoffK(story.u);
  const framing = handoffFraming(vw, vh, mark, k, story.centre);
  applyClip(framing, mark, vw, vh, k, fraction);
  applyTitle(story.title, story.open);
  if (story.reveal) root().dataset.introStage = "reveal"; else delete root().dataset.introStage;
  scene.render(story.u, framing, [story.drift, 0]);
  return true;
}
