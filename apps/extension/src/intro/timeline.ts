import {
  catmull, clamp01, easeInOutCubic, easeOutCubic, easeOutQuart, lerp, quatAxisAngle, quatMul, range, rng, slerp,
  smooth, smoother, v3lerp, type Q, type V3,
} from "./glmath";
import { BRIEF_TILE } from "./atlas";

/**
 * "The darkroom" — GapLens in five seconds (beats are fractions of the duration).
 *  起 0.00–0.26  Scattered: paper comment slips drift in daylight, nothing lines up.
 *  承 0.26–0.52  Observe: a glass lens slides into the line of sight; the room dims;
 *                through the glass, repeated signals (marker bands) brighten.
 *  转 0.52–0.69  Relate: only the slips that repeat snap into one line behind the lens,
 *                the rest dissolve. Their bands light up together — the memorable beat.
 *  合 0.69–1.00  Focus: a beam fires from the lens, threads the slit in a paper wall
 *                (the gap) and lights a brief. The camera swings round and settles into
 *                the hero's specimen card, which keeps this exact frame.
 */
export const SLIP_SIZE: V3 = [0.62, 0.36, 0.014];
export const LENS_RADIUS = 0.92;
export const WALL_X = 4.2;
export const BRIEF_X = 5.35;
export const MARKED = 24;
/** The slit in the wall: the point the film hands over to the headline mark. */
/** The wall turns about its slit to face the final camera, so the gap reads as an opening. */
export const WALL_TURN = 0.72;
const FACE_OFFSET = 0.08;
export const SLIT: { top: V3; bottom: V3 } = {
  top: [4.2 - Math.cos(WALL_TURN) * FACE_OFFSET, 1.15, Math.sin(WALL_TURN) * FACE_OFFSET],
  bottom: [4.2 - Math.cos(WALL_TURN) * FACE_OFFSET, -1.15, Math.sin(WALL_TURN) * FACE_OFFSET],
};

export interface Instance { pos: V3; quat: Q; scale: V3; tile: number; marked: number; dissolve: number; glow: number }
export interface Frame {
  eye: V3; target: V3; fov: number;
  bg: V3; dark: number; observe: number;
  lensPos: V3; lensQuat: Q; lensVisible: number; rimGlow: number;
  beamStart: number; beamEnd: number; beam: number; slitGlow: number; briefReveal: number;
  /** Anamorphic lens flare strength, and the shock ring expanding on the wall (0…1, 0 = off). */
  flare: number; ring: number;
  instances: Instance[];
}

const PAPER: V3 = [0.953, 0.957, 0.933];
const ROOM: V3 = [0.047, 0.094, 0.071];
const DIM_ROOM: V3 = [0.031, 0.055, 0.043];
/** Aligned slips lean toward the lens yet stay legible from the final camera. */
const FACE_X: Q = quatAxisAngle([0, 1, 0], 0.62);
const IDENTITY: Q = [0, 0, 0, 1];

interface Slip { p0: V3; v: V3; q0: Q; axis: V3; spin: number; tile: number; marked: boolean; seed: number; rank: number; front: boolean }

export function createSlips(count: number): Slip[] {
  const r = rng(0x9a71e5);
  const slips: Slip[] = [];
  for (let i = 0; i < count; i++) {
    const marked = i < MARKED;
    const front = !marked && i < MARKED + 10;
    const p0: V3 = front
      ? [0.7 + r() * 1.9, -0.9 + r() * 1.8, -0.9 + r() * 1.8]
      : [-7.4 + r() * 8.2, -2.5 + r() * 5, -3.3 + r() * 5.3];
    const axis: V3 = [r() - 0.5, r() - 0.5, r() - 0.5];
    slips.push({
      p0,
      v: [(r() - 0.5) * 0.22, (r() - 0.5) * 0.12 + (front ? 0.08 : 0), (r() - 0.5) * 0.18],
      q0: quatMul(quatAxisAngle([r() - 0.5, r() - 0.5, r() - 0.5], r() * Math.PI * 2), quatAxisAngle([0, 1, 0], (r() - 0.5) * 2)),
      axis, spin: 0.25 + r() * 0.55,
      tile: marked ? 6 + (i % 6) : i % 6,
      marked, seed: r(), rank: i, front,
    });
  }
  return slips;
}

function chaos(s: Slip, t: number): { pos: V3; quat: Q } {
  const w = Math.sin(t * 0.9 + s.seed * 20) * 0.08;
  return {
    pos: [s.p0[0] + s.v[0] * t, s.p0[1] + s.v[1] * t + w, s.p0[2] + s.v[2] * t],
    quat: quatMul(quatAxisAngle(s.axis, s.spin * t), s.q0),
  };
}

/** Camera: a spline through the slip cloud, then an orbit around the bench. */
const PATH: V3[] = [[4.6, 0.55, 2.6], [4.0, 0.4, 1.6], [3.4, 0.34, 0.95], [3.05, 0.3, 1.15]];
const AIMS: V3[] = [[-4.0, 0, -0.6], [-3.0, 0, -0.2], [-2.0, 0, 0], [-1.9, 0, -0.15]];
const PIVOT: V3 = [1.2, 0, 0];
const FINAL_TARGET: V3 = [1.0, -0.1, 0];
const FINAL = { r: 9.07, az: (111.3 * Math.PI) / 180, el: (14 * Math.PI) / 180 };

/**
 * Lens and distance that keep the whole bench (x −5.4…6.5) inside the given aspect.
 * Narrow screens dolly back instead of widening the lens past 50°.
 */
export function fitFov(aspect: number) {
  return Math.max(26, Math.min(50, fitNeeded(aspect)));
}
function fitNeeded(aspect: number) {
  const halfWidth = 5.7;
  return (2 * Math.atan(halfWidth / Math.max(0.3, aspect) / FINAL.r) * 180) / Math.PI;
}
function fitDistance(aspect: number) {
  const need = fitNeeded(aspect), fov = fitFov(aspect);
  return need <= fov ? 1 : Math.tan((need * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
}

function camera(u: number, finalAspect: number): { eye: V3; target: V3; fov: number } {
  const split = 0.69;
  if (u <= split) {
    const s = smoother(u / split);
    return { eye: catmull(PATH, s), target: catmull(AIMS, s), fov: lerp(52, 40, s) };
  }
  const k = easeInOutCubic(range(u, split, 0.87));
  const start = PATH[3]!;
  const rel: V3 = [start[0] - PIVOT[0], start[1] - PIVOT[1], start[2] - PIVOT[2]];
  const r0 = Math.hypot(...rel), az0 = Math.atan2(rel[2], rel[0]), el0 = Math.asin(rel[1] / r0);
  const r = lerp(r0, FINAL.r * fitDistance(finalAspect), k), az = lerp(az0, FINAL.az, k), el = lerp(el0, FINAL.el, k);
  const eye: V3 = [PIVOT[0] + r * Math.cos(el) * Math.cos(az), PIVOT[1] + r * Math.sin(el), PIVOT[2] + r * Math.cos(el) * Math.sin(az)];
  return { eye, target: v3lerp(AIMS[3]!, FINAL_TARGET, k), fov: lerp(40, fitFov(finalAspect), k) };
}

/** u = normalised time 0…1. finalAspect = aspect ratio of the specimen card the film lands in. */
/** darkStart: the page is already dark, so the film opens inside a dim room, not on paper. */
export function frameAt(u: number, slips: Slip[], finalAspect: number, parallax: [number, number] = [0, 0], darkStart = false): Frame {
  const cam = camera(u, finalAspect);
  if (parallax[0] || parallax[1]) {
    const rel: V3 = [cam.eye[0] - PIVOT[0], cam.eye[1] - PIVOT[1], cam.eye[2] - PIVOT[2]];
    const r = Math.hypot(...rel);
    const az = Math.atan2(rel[2], rel[0]) + parallax[0];
    const el = Math.asin(rel[1] / r) + parallax[1];
    cam.eye = [PIVOT[0] + r * Math.cos(el) * Math.cos(az), PIVOT[1] + r * Math.sin(el), PIVOT[2] + r * Math.cos(el) * Math.sin(az)];
  }
  const t = u * 5; // the beats below are authored in seconds of a 5 s film
  const dark = darkStart ? lerp(0.62, 1, smooth(range(t, 0.6, 2.4))) : smooth(range(t, 1.0, 2.5));
  const enter = easeOutCubic(range(t, 1.05, 2.2));
  const wobble = Math.sin(t * 5.2) * 0.05 * (1 - range(t, 2.2, 3.2)) * enter;
  const lensQuat = slerp(
    quatMul(quatAxisAngle([0, 0, 1], 0.7), quatAxisAngle([0, 1, 0], -0.55)),
    quatMul(quatAxisAngle([0, 0, 1], wobble), IDENTITY),
    enter,
  );
  const ignite = range(t, 3.18, 3.3);
  const rimGlow = ignite * (1 - 0.62 * smooth(range(t, 3.35, 3.9)));
  const beamEnd = lerp(0.12, BRIEF_X - 0.04, easeOutQuart(range(t, 3.2, 3.75)));

  const instances: Instance[] = slips.map((s) => {
    const c = chaos(s, t);
    if (s.marked) {
      const a = easeInOutCubic(range(t, 2.45 + s.rank * 0.018, 3.15 + s.rank * 0.018));
      const twist = (1 - a) * 0.8;
      const target: V3 = [-0.7 - s.rank * 0.17, Math.sin(s.rank * 1.7) * 0.012, Math.cos(s.rank * 1.3) * 0.012];
      const glow = range(t, 2.95 + (MARKED - s.rank) * 0.011, 3.12 + (MARKED - s.rank) * 0.011);
      return {
        pos: v3lerp(c.pos, target, a),
        quat: slerp(c.quat, quatMul(FACE_X, quatAxisAngle([0, 0, 1], twist)), a),
        scale: SLIP_SIZE, tile: s.tile, marked: 1, dissolve: 0, glow: 0.55 * glow + 0.45 * glow * (1 - smooth(range(t, 3.3, 4.2))),
      };
    }
    const away = Math.max(0, t - 2.5);
    const dir = Math.hypot(c.pos[1], c.pos[2]) || 1;
    const pos: V3 = [c.pos[0] - away * 0.3, c.pos[1] + (c.pos[1] / dir) * away * away * 0.9 - away * away * 0.35, c.pos[2] + (c.pos[2] / dir) * away * away * 0.9];
    const exitStart = s.front ? 2.2 : 2.55;
    const leave = clamp01((t - exitStart - s.seed * 0.45) / 0.7);
    const shrink = 1 - 0.45 * leave;
    pos[0] -= leave * leave * 2.2;
    pos[1] -= leave * leave * 0.9;
    return { pos, quat: c.quat, scale: [SLIP_SIZE[0] * shrink, SLIP_SIZE[1] * shrink, SLIP_SIZE[2]], tile: s.tile, marked: 0, dissolve: leave, glow: 0 };
  });

  // The paper wall with a vertical slit, and the brief it lights.
  const wallH = 2.3;
  const turn = quatAxisAngle([0, 1, 0], WALL_TURN);
  const along = (z: number): V3 => [WALL_X + Math.sin(WALL_TURN) * z, 0, Math.cos(WALL_TURN) * z];
  instances.push(
    { pos: along(-0.935), quat: turn, scale: [0.16, wallH, 1.73], tile: -1, marked: 0, dissolve: 0, glow: 0 },
    { pos: along(0.51), quat: turn, scale: [0.16, wallH, 0.88], tile: -1, marked: 0, dissolve: 0, glow: 0 },
    // Light filling the gap once the beam has threaded it.
    { pos: along(0), quat: turn, scale: [0.12, wallH * 0.995, 0.13], tile: -3, marked: 0, dissolve: 0, glow: 0 },
    { pos: [BRIEF_X, 0.1, 0], quat: quatAxisAngle([0, 1, 0], -0.73), scale: [1.5, 0.88, 0.02], tile: BRIEF_TILE, marked: 0, dissolve: 0, glow: 0 },
  );

  return {
    ...cam,
    bg: darkStart ? v3lerp(DIM_ROOM, ROOM, smooth(range(t, 0.6, 2.4))) : v3lerp(PAPER, ROOM, dark),
    dark,
    observe: smooth(range(t, 1.4, 2.3)),
    lensPos: v3lerp([0.3, -2.7, 1.5], [0, 0, 0], enter),
    lensQuat, lensVisible: range(t, 1.0, 1.1), rimGlow,
    beamStart: 0.12, beamEnd, beam: ignite, slitGlow: range(t, 3.3, 3.5),
    briefReveal: smooth(range(t, 3.55, 4.3)),
    // Two flashes — the beam igniting, then threading the gap — settling to a faint steady glint.
    flare: Math.max(Math.exp(-Math.pow((t - 3.24) / 0.07, 2)), 0.85 * Math.exp(-Math.pow((t - 3.42) / 0.09, 2))) + 0.18 * smooth(range(t, 3.3, 3.8)),
    // Timed for when the orbit has brought the wall into view.
    ring: t >= 3.72 && t <= 4.5 ? range(t, 3.72, 4.5) : 0,
    instances,
  };
}
