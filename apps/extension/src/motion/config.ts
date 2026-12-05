/**
 * GapLens motion settings — one place to tune or switch off the brand intro.
 *
 * The intro ("the darkroom") is a ~5 s WebGL2 sequence that never blocks the page:
 * every key, click, scroll or touch settles it to its final frame in ~0.4 s.
 *
 * - Disable the intro everywhere:           INTRO.enabled = false
 * - Disable for one visit:                  ?intro=off
 * - Force a replay (testing / demos):       ?intro=play   (or the "Replay intro" footer button)
 * - Change the length: edit INTRO.duration (the 3D story; beats in intro/timeline.ts are
 *   fractions of it) and INTRO.titleHold (how long the "gaplens." wordmark holds before the
 *   page). Total ≈ duration + titleHold, about 6 s by default.
 * - Repeat visits: the film plays on each fresh visit (new tab or link reopened) and is skipped
 *   on reloads within the same browser session. Tracking parameters on shared links are ignored.
 */
export const INTRO = {
  enabled: true,
  /** Creative length of the film in seconds. */
  duration: 5,
  /** Seconds the wordmark holds in the darkroom before the page comes in. 0 removes the beat. */
  titleHold: 1.0,
  /** sessionStorage key: set once the film has played in this browser session. */
  storageKey: "gaplens:intro:v2",
  /** If the 3D renderer is not ready this long after first paint, the CSS version plays instead. */
  loadBudgetMs: 3000,
  /** Length of the CSS version used without WebGL2 (ms). */
  lightMs: 2800,
  /** Median frame time (ms) over the first frames above which the CSS version takes over. */
  slowFrameMs: 42,
  /** Render scale caps (device pixel ratio). */
  dprCap: 1.75,
  dprCapLowPower: 1.15,
  /** Number of paper comment slips. Mobile uses the smaller value. */
  slips: 132,
  slipsCompact: 84,
  /** Time to settle when the viewer skips (ms). */
  settleMs: 420,
} as const;

/** Workspace motion tokens. Interaction motion stays short and interruptible. */
export const MOTION = {
  instant: 0,
  quick: 140,
  base: 240,
  arrive: 420,
} as const;

export function prefersReducedMotion() {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
