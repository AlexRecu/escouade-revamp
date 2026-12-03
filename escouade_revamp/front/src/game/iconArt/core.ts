/**
 * iconArt/core — Constantes, palette, primitives et helpers partagés.
 */

// ── Constantes de rendu ──────────────────────────────────────────────────
export const SIZE = 32; // taille finale de l'icône (pixel-art)
export const SS = 4; // facteur de sur-échantillonnage (128×128 → 32×32)
export const BIG = SIZE * SS;

// ── Palette ──────────────────────────────────────────────────────────────
export const C = {
  // métaux
  steel: '#c9d1dc', steelHi: '#eef2f7', steelLo: '#7c8794', steelDk: '#4a525c',
  iron: '#8b93a0', ironDk: '#565d68',
  gold: '#f4c542', goldHi: '#ffe9a8', goldLo: '#c8901c', goldDk: '#8a5f10',
  // bois
  wood: '#a06a34', woodHi: '#c98d4e', woodLo: '#6f4520', woodDk: '#4a2d13',
  // rouge / sang
  red: '#d8453f', redHi: '#f07a6a', redLo: '#8f231f', blood: '#a01818',
  // bleu / eau / glace
  blue: '#4a90d9', blueHi: '#8ec8f0', blueLo: '#2a5a9a', ice: '#bfe8f5', iceLo: '#6cc0e0',
  // vert
  green: '#5aa84a', greenHi: '#8fd07a', greenLo: '#356b2a', poison: '#7ed321',
  // violet / magie
  purple: '#9a5ad9', purpleHi: '#c99af0', purpleLo: '#5f2f9a',
  // orange / feu
  orange: '#f08a2a', orangeHi: '#ffc06a', orangeLo: '#c05a10',
  yellow: '#ffd84a', yellowHi: '#fff0a8',
  // peau / divers
  skin: '#e8b88a', skinLo: '#c08a5a',
  white: '#f4f6f8', black: '#141414', gray: '#6a7078', grayDk: '#3a3f45',
  brown: '#7a4a24',
};

// ── Primitives (espace 32×32) ────────────────────────────────────────────
export type Ctx = CanvasRenderingContext2D;

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
export function circle(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}
export function ring(ctx: Ctx, cx: number, cy: number, r: number, w: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}
export function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
export function poly(ctx: Ctx, pts: [number, number][], color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}
export function path(ctx: Ctx, fn: () => void, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  fn();
  ctx.fill();
}
export function strokePath(ctx: Ctx, fn: () => void, w: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  fn();
  ctx.stroke();
}
export function vgrad(ctx: Ctx, x: number, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x, y0, x, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
export function lgrad(ctx: Ctx, x0: number, y: number, x1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y, x1, y);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/**
 * Sprite pixel : liste de rectangles [x, y, largeur, couleur] (hauteur 1px).
 * `map` permet de remapper les couleurs source vers la palette C.
 */
export function pxl(ctx: Ctx, pixels: [number, number, number, string][], map?: Record<string, string>) {
  for (const [x, y, w, color] of pixels) {
    ctx.fillStyle = map?.[color] ?? color;
    ctx.fillRect(x, y, w, 1);
  }
}

/**
 * Rasterise un polygone en pixels 1×1 (test point-dans-polygone),
 * pour intégrer des modèles vectoriels en pixel-art net.
 */
export function polyPixels(ctx: Ctx, points: [number, number][], color: string) {
  ctx.fillStyle = color;
  const minX = Math.max(0, Math.floor(Math.min(...points.map(p => p[0]))));
  const maxX = Math.min(31, Math.ceil(Math.max(...points.map(p => p[0]))));
  const minY = Math.max(0, Math.floor(Math.min(...points.map(p => p[1]))));
  const maxY = Math.min(31, Math.ceil(Math.max(...points.map(p => p[1]))));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi > y + 0.5) !== (yj > y + 0.5) &&
            x + 0.5 < (xj - xi) * (y + 0.5 - yi) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      if (inside) ctx.fillRect(x, y, 1, 1);
    }
  }
}

/**
 * Fiole paramétrable : corps rond + col + bouchon + reflet + bulles.
 * `mark` optionnel : '+' ou 'X' en blanc (variante supérieure).
 */
export function vial(ctx: Ctx, hi: string, mid: string, lo: string, mark?: '+' | 'X') {
  // corps
  const g = ctx.createRadialGradient(13, 18, 2, 16, 20, 11);
  g.addColorStop(0, hi);
  g.addColorStop(0.7, mid);
  g.addColorStop(1, lo);
  circle(ctx, 16, 20, 9, g as unknown as string);
  // col
  rect(ctx, 13, 6, 6, 8, lo);
  rect(ctx, 13, 6, 2, 8, hi);
  // bouchon
  rect(ctx, 12, 4, 8, 3, C.wood);
  // reflet du verre
  path(ctx, () => {
    ctx.moveTo(11, 15);
    ctx.quadraticCurveTo(9, 19, 11, 23);
    ctx.lineTo(13, 22);
    ctx.quadraticCurveTo(11, 19, 13, 16);
    ctx.closePath();
  }, 'rgba(255,255,255,0.5)');
  // bulles
  circle(ctx, 18, 17, 1.4, hi);
  circle(ctx, 20, 21, 1, hi);
  circle(ctx, 16, 23, 0.8, hi);
  // marqueur (variante supérieure) : trait épais blanc sur contour sombre
  if (mark) {
    const stroke = (w: number, color: string) => {
      if (mark === '+') {
        line(ctx, 16, 14.5, 16, 25.5, w, color);
        line(ctx, 10.5, 20, 21.5, 20, w, color);
      } else {
        line(ctx, 11.5, 15.5, 20.5, 24.5, w, color);
        line(ctx, 20.5, 15.5, 11.5, 24.5, w, color);
      }
    };
    stroke(4.5, C.black);
    stroke(2.2, C.white);
  }
}

// ── Définition d'une icône ───────────────────────────────────────────────
export interface IconDef {
  /** Emoji actuel (pour comparaison dans le prototype). */
  emoji: string;
  /** Libellé lisible. */
  label: string;
  /** Dessin de l'icône (espace 32×32). */
  draw: (ctx: Ctx) => void;
}
