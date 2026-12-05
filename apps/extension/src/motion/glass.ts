/**
 * Liquid glass for interface controls.
 * - Injects one SVG lens filter (edge refraction) used by backdrop-filter in Chromium.
 *   Other engines keep blur/saturation and the specular rim, without the lensing.
 * - Tracks the pointer on glass controls so the inner highlight follows the finger/cursor.
 */
/** Surfaces that react to the pointer (glass controls plus cards that carry a soft light). */
const TRACK_SELECTOR = ".s-case, .s-workflow-card, .s-example";
export const GLASS_SELECTOR = [
  ".s-primary", ".s-secondary", ".s-new-video", ".s-menu-toggle", ".gl-intro-skip",
  ".s-pdf-export .s-pdf-button", ".s-study-toolbar a", ".s-study-toolbar button", ".s-theme",
].join(",");

const edge = (axis: "x" | "y") => {
  const [x2, y2, ch] = axis === "x" ? ["1", "0", "r"] : ["0", "1", "g"];
  const c = (v: number) => (ch === "r" ? `rgb(${v},0,0)` : `rgb(0,${v},0)`);
  return "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${c(255)}"/><stop offset=".16" stop-color="${c(128)}"/><stop offset=".84" stop-color="${c(128)}"/><stop offset="1" stop-color="${c(0)}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/></svg>`,
  );
};

function chromium() {
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
}

export function installGlass() {
  if (document.getElementById("gl-glass-defs")) return () => {};
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = "gl-glass-defs";
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  // Edge lens with chromatic dispersion: R, G and B are displaced by different amounts at the
  // rims, then recombined. The centre of the map is neutral, so the middle stays clear.
  svg.innerHTML = `<filter id="gl-lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="${edge("x")}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="ex"/>
    <feImage href="${edge("y")}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="ey"/>
    <feComposite in="ex" in2="ey" operator="arithmetic" k2="1" k3="1" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="30" xChannelSelector="R" yChannelSelector="G" result="dr"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="24" xChannelSelector="R" yChannelSelector="G" result="dg"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="18" xChannelSelector="R" yChannelSelector="G" result="db"/>
    <feColorMatrix in="dr" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    <feColorMatrix in="dg" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
    <feColorMatrix in="db" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feBlend in="r" in2="g" mode="screen" result="rg"/>
    <feBlend in="rg" in2="b" mode="screen"/>
  </filter>`;
  document.body.appendChild(svg);
  if (chromium()) document.documentElement.dataset.glass = "lens";

  let frame = 0;
  let pending: { el: HTMLElement; x: number; y: number; w: number; h: number } | null = null;
  const move = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(GLASS_SELECTOR + "," + TRACK_SELECTOR);
    if (!el) return;
    const r = el.getBoundingClientRect();
    pending = { el, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (!pending) return;
      const p = pending;
      p.el.style.setProperty("--gx", `${p.x}px`);
      p.el.style.setProperty("--gy", `${p.y}px`);
      // The rim's brightest point turns toward the light source: the pointer or finger.
      const angle = (Math.atan2(p.y - p.h / 2, p.x - p.w / 2) * 180) / Math.PI + 90;
      p.el.style.setProperty("--g-angle", `${Math.round(angle)}deg`);
    });
  };
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerdown", move, { passive: true });
  return () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerdown", move);
    cancelAnimationFrame(frame);
    svg.remove();
    delete document.documentElement.dataset.glass;
  };
}
