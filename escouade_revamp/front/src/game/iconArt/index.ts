/**
 * iconArt — Icônes pixel-art (Canvas 2D) pour remplacer les emojis de l'UI.
 *
 * Approche : chaque icône est dessinée en **vectoriel** dans un espace 32×32
 * (arcs, béziers, dégradés, polygones) sur un canvas sur-échantillonné 4×
 * (128×128), puis **downscalé** en 32×32. Le downscale moyenne les couleurs et
 * produit un pixel-art aux arêtes nettes (technique classique de pixel-art).
 * L'affichage se fait en CSS avec `image-rendering: pixelated`.
 *
 * Structure :
 *   core.ts      — constantes, palette, primitives, helpers
 *   combat.ts    — actions de combat + consommables
 *   weapons.ts   — armes
 *   statuses.ts  — états & éléments
 *   dungeon.ts   — donjon
 *   world.ts     — monde & ville + divers
 *   index.ts     — ce fichier : combine tout, expose ICONS + renderIcon
 */
import { SIZE, SS, BIG } from './core';
import type { IconDef } from './core';
import { combatIcons } from './combat';
import { weaponIcons } from './weapons';
import { statusIcons } from './statuses';
import { dungeonIcons } from './dungeon';
import { treasureIcons } from './treasure';
import { campIcons } from './camp';
import { worldIcons } from './world';
import { iconProposals } from './proposals';

export type { IconDef } from './core';

// ── Icônes (fusion de tous les modules) ──────────────────────────────────
// `iconProposals` (proposals.ts) contient les icônes validées par l'utilisateur
// (statuts dédiés, barque, médaille, etc.) — désormais résolvables via ICONS.
export const ICONS: Record<string, IconDef> = {
  ...combatIcons,
  ...weaponIcons,
  ...statusIcons,
  ...dungeonIcons,
  ...treasureIcons,
  ...campIcons,
  ...worldIcons,
  ...iconProposals,
};

// ── Rendu ────────────────────────────────────────────────────────────────
const cache = new Map<string, string>();

/**
 * Rend une définition d'icône en dataURL (pixel-art 32×32). À afficher en CSS
 * avec `image-rendering: pixelated`. `cacheKey` sert de clé de cache.
 */
export function renderIconDef(def: IconDef, cacheKey: string): string {
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  // 1) dessin vectoriel sur-échantillonné (128×128, espace 32×32)
  const big = document.createElement('canvas');
  big.width = big.height = BIG;
  const bctx = big.getContext('2d');
  if (!bctx) return '';
  bctx.scale(SS, SS);
  def.draw(bctx);

  // 2) downscale en 32×32 (moyenne → pixel-art aux arêtes nettes)
  const small = document.createElement('canvas');
  small.width = small.height = SIZE;
  const sctx = small.getContext('2d');
  if (!sctx) return '';
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(big, 0, 0, SIZE, SIZE);

  const url = small.toDataURL();
  cache.set(cacheKey, url);
  return url;
}

/**
 * Rend une icône par clé en dataURL (pixel-art 32×32). Retourne `''` si la
 * clé est inconnue.
 */
export function renderIcon(key: string): string {
  const def = ICONS[key];
  if (!def) return '';
  return renderIconDef(def, key);
}
