/**
 * Paper textures drawn at runtime: comment slips with abstract text bars (no readable
 * wording, so nothing can be mistaken for a real comment) and one decision-brief sheet.
 * Tiles 0–5: plain slips; 6–11: slips carrying a repeated signal (marker band); 15: brief.
 */
export const TILE = 256;
export const ATLAS_COLS = 4;
export const BRIEF_TILE = 15;

export function drawAtlas(rand: () => number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE * ATLAS_COLS;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fcfcf8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const bar = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    // roundRect is missing on iOS 15; a plain bar reads the same at this size.
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, h / 2); else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  for (let i = 0; i < 16; i++) {
    const ox = (i % ATLAS_COLS) * TILE;
    const oy = Math.floor(i / ATLAS_COLS) * TILE;
    ctx.save();
    ctx.translate(ox, oy);
    // Faces are 1.72:1; draw in that space and stretch vertically into the square tile.
    ctx.scale(1, TILE / 149);
    ctx.fillStyle = "#fcfcf8";
    ctx.fillRect(0, 0, TILE, 149);
    if (i === BRIEF_TILE) {
      bar(18, 18, 58, 14, "#d8f06a");
      bar(18, 44, 168, 13, "#142019");
      bar(18, 68, 210, 7, "#c9cfc4");
      bar(18, 84, 190, 7, "#c9cfc4");
      bar(18, 100, 150, 7, "#c9cfc4");
      for (let k = 0; k < 3; k++) {
        bar(18 + k * 52, 120, 44, 16, "#e8ecfb");
        bar(28 + k * 52, 126, 22, 4, "#2742b8");
      }
      ctx.restore();
      continue;
    }
    const marked = i >= 6 && i < 12;
    ctx.fillStyle = "#d9ded4";
    ctx.beginPath();
    ctx.arc(22, 22, 8, 0, Math.PI * 2);
    ctx.fill();
    bar(38, 18, 40 + rand() * 40, 7, "#b9c1b5");
    const lines = 3 + Math.floor(rand() * 2);
    const hl = Math.floor(rand() * lines);
    for (let l = 0; l < lines; l++) {
      const y = 46 + l * 21;
      const w = l === lines - 1 ? 70 + rand() * 80 : 160 + rand() * 60;
      if (marked && l === hl) bar(14, y - 5, Math.min(w, 120 + rand() * 60) + 8, 17, "#d8f06a");
      bar(18, y, w, 7, marked && l === hl ? "#59645c" : "#c9cfc4");
    }
    bar(18, 132, 18, 6, "#d9ded4");
    bar(44, 132, 26, 6, "#d9ded4");
    ctx.restore();
  }
  return canvas;
}
