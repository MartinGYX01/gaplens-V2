import { drawAtlas } from "./atlas";
import { frustum, lookAt, rng } from "./glmath";
import { createSlips, frameAt, LENS_RADIUS, SLIT, type Frame } from "./timeline";
import * as S from "./shaders";

/** Where the film should place its final composition, in CSS pixels of the canvas. */
export interface Framing { cx: number; cy: number; height: number }

export interface LensScene {
  /** u: normalised film time 0…1. framing: optional off-centre frame (the specimen card). */
  render(u: number, framing?: Framing | null, parallax?: [number, number]): void;
  resize(width: number, height: number, dpr: number): void;
  readonly finalAspect: number;
  /** Where the wall's slit sits in the frame (used to land it on the headline mark). */
  slitProjection(u: number): { qx: number; qy: number; qh: number };
  setFinalAspect(aspect: number): void;
  setDarkStart(dark: boolean): void;
  dispose(): void;
  readonly lost: boolean;
}

type GL = WebGL2RenderingContext;

function program(gl: GL, vs: string, fs: string) {
  const make = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error("GapLens intro shader: " + gl.getShaderInfoLog(sh));
    return sh;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("GapLens intro program: " + gl.getProgramInfoLog(p));
  const cache = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    return cache.get(name)!;
  };
  return { p, u };
}

/** Unit box (−0.5…0.5). Front face (+z) carries UVs; back face −1; edges −2. */
function boxGeometry() {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const face = (n: [number, number, number], u: [number, number, number], v: [number, number, number], tag: number) => {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push((n[0] + u[0] * a + v[0] * b) * 0.5, (n[1] + u[1] * a + v[1] * b) * 0.5, (n[2] + u[2] * a + v[2] * b) * 0.5);
      nor.push(...n);
      uv.push(tag === 0 ? (a + 1) / 2 : -tag, tag === 0 ? (b + 1) / 2 : -tag);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  face([0, 0, 1], [1, 0, 0], [0, 1, 0], 0);
  face([0, 0, -1], [-1, 0, 0], [0, 1, 0], 1);
  face([1, 0, 0], [0, 0, -1], [0, 1, 0], 2);
  face([-1, 0, 0], [0, 0, 1], [0, 1, 0], 2);
  face([0, 1, 0], [1, 0, 0], [0, 0, -1], 2);
  face([0, -1, 0], [1, 0, 0], [0, 0, 1], 2);
  return { pos, nor, uv, idx };
}

/** Biconvex lens: an ellipsoid whose symmetry axis is world x. */
function lensGeometry(R: number, half: number, seg = 48, rings = 28) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const th = (i / rings) * Math.PI;
    for (let j = 0; j <= seg; j++) {
      const ph = (j / seg) * Math.PI * 2;
      const x = Math.cos(th), y = Math.sin(th) * Math.cos(ph), z = Math.sin(th) * Math.sin(ph);
      pos.push(x * half, y * R, z * R);
      const n = [x / half, y / R, z / R];
      const l = Math.hypot(n[0]!, n[1]!, n[2]!);
      nor.push(n[0]! / l, n[1]! / l, n[2]! / l);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return { pos, nor, idx };
}

function torusGeometry(R: number, r: number, seg = 72, tube = 14) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    for (let j = 0; j <= tube; j++) {
      const b = (j / tube) * Math.PI * 2;
      const cy = Math.cos(a), cz = Math.sin(a);
      const nx = Math.sin(b), nr = Math.cos(b);
      pos.push(nx * r, cy * (R + nr * r), cz * (R + nr * r));
      nor.push(nx, cy * nr, cz * nr);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
    const a = i * (tube + 1) + j, b = a + tube + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return { pos, nor, idx };
}

/** Open cylinder along x (0…1), unit radius. */
function tubeGeometry(seg = 24, len = 40) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= len; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2;
    pos.push(i / len, Math.cos(a), Math.sin(a));
    nor.push(0, Math.cos(a), Math.sin(a));
  }
  for (let i = 0; i < len; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return { pos, nor, idx };
}

export function createLensScene(canvas: HTMLCanvasElement, opts: { slips: number; finalAspect: number }): LensScene {
  const maybeGl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, premultipliedAlpha: false, powerPreference: "high-performance" });
  if (!maybeGl) throw new Error("WebGL2 unavailable");
  const gl: GL = maybeGl;
  let lost = false;
  const onLost = (e: Event) => { e.preventDefault(); lost = true; };
  canvas.addEventListener("webglcontextlost", onLost);

  const paper = program(gl, S.PAPER_VS, S.PAPER_FS);
  const rim = program(gl, S.LENS_VS, S.RIM_FS);
  const glass = program(gl, S.LENS_VS, S.GLASS_FS);
  const beam = program(gl, S.BEAM_VS, S.BEAM_FS);
  const bright = program(gl, S.QUAD_VS, S.BRIGHT_FS);
  const blur = program(gl, S.QUAD_VS, S.BLUR_FS);
  const composite = program(gl, S.QUAD_VS, S.COMPOSITE_FS);

  const buffers: WebGLBuffer[] = [];
  const vaos: WebGLVertexArrayObject[] = [];
  const attrib = (loc: number, data: number[] | Float32Array, size: number, divisor = 0, usage: number = gl.STATIC_DRAW) => {
    const b = gl.createBuffer()!;
    buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    if (divisor) gl.vertexAttribDivisor(loc, divisor);
    return b;
  };
  const indexed = (idx: number[]) => {
    const b = gl.createBuffer()!;
    buffers.push(b);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return idx.length;
  };
  const vao = () => { const v = gl.createVertexArray()!; vaos.push(v); gl.bindVertexArray(v); return v; };

  // Paper (instanced): slips, wall, brief.
  const slips = createSlips(opts.slips);
  const maxInstances = slips.length + 4;
  const box = boxGeometry();
  const paperVao = vao();
  attrib(0, box.pos, 3); attrib(1, box.nor, 3); attrib(2, box.uv, 2);
  const iPos = new Float32Array(maxInstances * 3), iQuat = new Float32Array(maxInstances * 4);
  const iScale = new Float32Array(maxInstances * 3), iData = new Float32Array(maxInstances * 4);
  const bPos = attrib(3, iPos, 3, 1, gl.DYNAMIC_DRAW), bQuat = attrib(4, iQuat, 4, 1, gl.DYNAMIC_DRAW);
  const bScale = attrib(5, iScale, 3, 1, gl.DYNAMIC_DRAW), bData = attrib(6, iData, 4, 1, gl.DYNAMIC_DRAW);
  const boxCount = indexed(box.idx);

  const lens = lensGeometry(LENS_RADIUS * 0.97, 0.2);
  const lensVao = vao(); attrib(0, lens.pos, 3); attrib(1, lens.nor, 3); const lensCount = indexed(lens.idx);
  const torus = torusGeometry(LENS_RADIUS, 0.05);
  const rimVao = vao(); attrib(0, torus.pos, 3); attrib(1, torus.nor, 3); const rimCount = indexed(torus.idx);
  const tube = tubeGeometry();
  const beamVao = vao(); attrib(0, tube.pos, 3); attrib(1, tube.nor, 3); const beamCount = indexed(tube.idx);
  const quadVao = vao(); attrib(0, [-1, -1, 1, -1, -1, 1, 1, 1], 2);
  gl.bindVertexArray(null);

  const atlasTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(rng(41)));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  // Render targets.
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  let W = 1, H = 1, cssW = 1, cssH = 1;
  const msFbo = gl.createFramebuffer()!, colorRb = gl.createRenderbuffer()!, depthRb = gl.createRenderbuffer()!;
  const tex = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const targets = [0, 1, 2, 3, 4].map(() => ({ tex: tex(), fbo: gl.createFramebuffer()!, w: 1, h: 1 }));
  const [sceneT, finalT, bloomA, bloomB, streakT] = targets as [typeof targets[0], typeof targets[0], typeof targets[0], typeof targets[0], typeof targets[0]];
  const sizeTarget = (t: typeof sceneT, w: number, h: number) => {
    t.w = w; t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  };
  let finalAspect = opts.finalAspect;
  let darkStart = false;

  function resize(width: number, height: number, dpr: number) {
    cssW = Math.max(1, width); cssH = Math.max(1, height);
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (w === W && h === H) return;
    W = w; H = h;
    canvas.width = W; canvas.height = H;
    gl.bindRenderbuffer(gl.RENDERBUFFER, colorRb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, W, H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    sizeTarget(sceneT, W, H);
    sizeTarget(finalT, W, H);
    sizeTarget(bloomA, Math.max(1, W >> 2), Math.max(1, H >> 2));
    sizeTarget(bloomB, Math.max(1, W >> 2), Math.max(1, H >> 2));
    sizeTarget(streakT, Math.max(1, W >> 2), Math.max(1, H >> 3));
  }

  const resolveTo = (t: typeof sceneT) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
  };

  const setCommon = (pr: ReturnType<typeof program>, f: Frame, view: Float32Array, proj: Float32Array) => {
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u("uView"), false, view);
    gl.uniformMatrix4fv(pr.u("uProj"), false, proj);
    gl.uniform3fv(pr.u("uEye"), f.eye);
    gl.uniform3fv(pr.u("uFog"), f.bg);
    gl.uniform1f(pr.u("uDark"), f.dark);
    gl.uniform1f(pr.u("uBeam"), f.beam);
    gl.uniform1f(pr.u("uBeamEnd"), f.beamEnd);
    gl.uniform1f(pr.u("uSlitGlow"), f.slitGlow);
    gl.uniform1f(pr.u("uRing"), f.ring);
    const dx = f.eye[0] - f.target[0], dy = f.eye[1] - f.target[1], dz = f.eye[2] - f.target[2];
    gl.uniform1f(pr.u("uFogScale"), Math.hypot(dx, dy, dz) / 9.1);
  };

  let clock = 0;
  function render(u: number, framing?: Framing | null, parallax: [number, number] = [0, 0]) {
    if (lost) return;
    clock += 1 / 60;
    const f = frameAt(u, slips, finalAspect, parallax, darkStart);
    const near = 0.1, far = 60;
    const top = near * Math.tan(((f.fov * Math.PI) / 180) / 2);
    let proj: Float32Array;
    if (framing && framing.height > 0) {
      const k = top / (framing.height / 2);
      proj = frustum(-framing.cx * k, (cssW - framing.cx) * k, -(cssH - framing.cy) * k, framing.cy * k, near, far);
    } else {
      const aspect = cssW / cssH;
      proj = frustum(-top * aspect, top * aspect, -top, top, near, far);
    }
    const view = lookAt(f.eye, f.target);

    f.instances.forEach((inst, i) => {
      iPos.set(inst.pos, i * 3); iQuat.set(inst.quat, i * 4); iScale.set(inst.scale, i * 3);
      iData[i * 4] = inst.tile; iData[i * 4 + 1] = inst.marked; iData[i * 4 + 2] = inst.dissolve; iData[i * 4 + 3] = inst.glow;
    });
    const n = f.instances.length;
    for (const [b, d] of [[bPos, iPos], [bQuat, iQuat], [bScale, iScale], [bData, iData]] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
    gl.viewport(0, 0, W, H);
    gl.clearColor(f.bg[0], f.bg[1], f.bg[2], 1);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.CULL_FACE); // thin paper: both faces are lit
    setCommon(paper, f, view, proj);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(paper.u("uAtlas"), 0);
    gl.uniform1f(paper.u("uBrief"), f.briefReveal);
    gl.bindVertexArray(paperVao);
    gl.drawElementsInstanced(gl.TRIANGLES, boxCount, gl.UNSIGNED_SHORT, 0, n);

    const lensOn = f.lensVisible > 0;
    if (lensOn) {
      setCommon(rim, f, view, proj);
      gl.uniform3fv(rim.u("uLensPos"), f.lensPos);
      gl.uniform4fv(rim.u("uLensQuat"), f.lensQuat);
      gl.uniform1f(rim.u("uRimGlow"), f.rimGlow);
      gl.enable(gl.CULL_FACE);
      gl.bindVertexArray(rimVao);
      gl.drawElements(gl.TRIANGLES, rimCount, gl.UNSIGNED_SHORT, 0);
    }

    resolveTo(sceneT);

    if (lensOn) {
      // Lens centre on screen, for magnification.
      const p = f.lensPos;
      const clip = mulPoint(proj, mulPoint(view, [p[0], p[1], p[2], 1]));
      setCommon(glass, f, view, proj);
      gl.uniform3fv(glass.u("uLensPos"), f.lensPos);
      gl.uniform4fv(glass.u("uLensQuat"), f.lensQuat);
      gl.uniform2f(glass.u("uRes"), W, H);
      gl.uniform2f(glass.u("uLensScreen"), clip[0] / clip[3] * 0.5 + 0.5, clip[1] / clip[3] * 0.5 + 0.5);
      gl.uniform1f(glass.u("uObserve"), f.observe);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
      gl.uniform1i(glass.u("uScene"), 0);
      gl.enable(gl.CULL_FACE);
      gl.bindVertexArray(lensVao);
      gl.drawElements(gl.TRIANGLES, lensCount, gl.UNSIGNED_SHORT, 0);
    }

    if (f.beam > 0) {
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      setCommon(beam, f, view, proj);
      gl.uniform1f(beam.u("uStart"), f.beamStart);
      gl.bindVertexArray(beamVao);
      for (const [radius, power, intensity] of [[0.16, 2.2, 0.32], [0.03, 1.2, 1.25]] as const) {
        gl.uniform1f(beam.u("uRadius"), radius);
        gl.uniform1f(beam.u("uPow"), power);
        gl.uniform1f(beam.u("uIntensity"), intensity);
        gl.drawElements(gl.TRIANGLES, beamCount, gl.UNSIGNED_SHORT, 0);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    resolveTo(finalT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(quadVao);
    const pass = (pr: ReturnType<typeof program>, src: WebGLTexture, dst: typeof sceneT | null, setup?: () => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fbo : null);
      gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H);
      gl.useProgram(pr.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(pr.u("uTex"), 0);
      setup?.();
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    pass(bright, finalT.tex, bloomA);
    for (let k = 0; k < 2; k++) {
      pass(blur, bloomA.tex, bloomB, () => gl.uniform2f(blur.u("uStep"), (1 + k) / bloomA.w, 0));
      pass(blur, bloomB.tex, bloomA, () => gl.uniform2f(blur.u("uStep"), 0, (1 + k) / bloomA.h));
    }
    // Streak: three widening horizontal passes over the bloom (only while there is a flare).
    if (f.flare > 0.01) {
      pass(blur, bloomA.tex, streakT, () => gl.uniform2f(blur.u("uStep"), 4 / bloomA.w, 0));
      pass(blur, streakT.tex, bloomB, () => gl.uniform2f(blur.u("uStep"), 12 / bloomA.w, 0));
      pass(blur, bloomB.tex, streakT, () => gl.uniform2f(blur.u("uStep"), 30 / bloomA.w, 0));
    }
    pass(composite, finalT.tex, null, () => {
      gl.uniform1i(composite.u("uScene"), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(composite.u("uBloom"), 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, streakT.tex);
      gl.uniform1i(composite.u("uStreak"), 2);
      gl.uniform1f(composite.u("uFlare"), f.flare);
      gl.uniform1f(composite.u("uDark"), f.dark);
      gl.uniform1f(composite.u("uTime"), clock);
      gl.uniform2f(composite.u("uRes"), W, H);
    });
    gl.bindVertexArray(null);
  }

  function dispose() {
    canvas.removeEventListener("webglcontextlost", onLost);
    if (gl.isContextLost()) return;
    buffers.forEach((b) => gl.deleteBuffer(b));
    vaos.forEach((v) => gl.deleteVertexArray(v));
    targets.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); });
    gl.deleteTexture(atlasTex);
    gl.deleteFramebuffer(msFbo); gl.deleteRenderbuffer(colorRb); gl.deleteRenderbuffer(depthRb);
    for (const pr of [paper, rim, glass, beam, bright, blur, composite]) gl.deleteProgram(pr.p);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  /** The slit's projected centre and height, in units of the frustum half-height. */
  function slitProjection(u: number) {
    const f = frameAt(u, slips, finalAspect);
    const view = lookAt(f.eye, f.target);
    const top = Math.tan(((f.fov * Math.PI) / 180) / 2);
    const q = (p: readonly number[]) => {
      const v = mulPoint(view, [p[0]!, p[1]!, p[2]!, 1]);
      return [v[0] / -v[2] / top, v[1] / -v[2] / top] as const;
    };
    const a = q(SLIT.top), b = q(SLIT.bottom);
    return { qx: (a[0] + b[0]) / 2, qy: (a[1] + b[1]) / 2, qh: Math.max(0.01, a[1] - b[1]) };
  }

  return {
    render, resize, dispose, slitProjection,
    get finalAspect() { return finalAspect; },
    setFinalAspect(a: number) { finalAspect = a; },
    setDarkStart(d: boolean) { darkStart = d; },
    get lost() { return lost || gl.isContextLost(); },
  };
}

function mulPoint(m: Float32Array, p: [number, number, number, number]): [number, number, number, number] {
  return [0, 1, 2, 3].map((r) => m[r]! * p[0] + m[4 + r]! * p[1] + m[8 + r]! * p[2] + m[12 + r]! * p[3]) as [number, number, number, number];
}
