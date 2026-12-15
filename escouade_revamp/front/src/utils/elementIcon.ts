/**
 * Mapping élément de sort → clé d'icône pixel-art (iconArt).
 *
 * Utilisé pour l'animation du projectile élémentaire : quand un sort est lancé
 * (en combat ou dans la démo), l'icône de l'élément part du lanceur vers la
 * cible. Si le sort n'a pas d'élément, on retombe sur le statut appliqué, puis
 * sur une icône de magie générique (`spell`).
 */

/** Clé d'icône par élément de sort (valeurs de `spells_data.json`). */
const ELEMENT_ICON_KEY: Record<string, string> = {
  Feu: 'fire',
  Glace: 'ice',
  Air: 'air',
  Foudre: 'lightning',
  Terre: 'earth',
  Sacré: 'holy',
  Ténèbre: 'dark',
  Ténèbres: 'dark',
};

/**
 * Clé d'icône pixel-art pour un **élément** de sort (ex. "Feu" → "fire").
 * Retourne `''` si l'élément est absent/inconnu.
 */
export function elementIconKey(element?: string | null): string {
  if (!element) return '';
  return ELEMENT_ICON_KEY[element] ?? '';
}

/**
 * Clé d'icône pixel-art pour un **statut** (fallback quand le sort n'a pas
 * d'élément). Correspondance par sous-chaîne sur le nom du statut.
 * Retourne `''` si aucun statut ne correspond.
 */
const STATUS_ICON_KEY: [RegExp, string][] = [
  [/brûl|feu|fureur|enflamm/, 'fire'],
  [/gel|glace|froid|congel/, 'ice'],
  [/célérité|celerite|foudre|éclair|electri|fulgur/, 'lightning'],
  [/vent|air|tourbillon|tornade|ouragan/, 'air'],
  [/fossile|terre|tremblement|roc|pierre/, 'earth'],
  [/foi|sacré|lumière|guérison|soin|régén|grâce|bénédic/, 'holy'],
  [/poison|empoison|venin/, 'poison'],
  [/ténèbre|ombre|sombre|obscur/, 'dark'],
];

export function statusIconKey(statusName?: string | null): string {
  if (!statusName) return '';
  const n = statusName.toLowerCase();
  for (const [re, k] of STATUS_ICON_KEY) if (re.test(n)) return k;
  return '';
}

/**
 * Clé d'icône du projectile pour un sort : élément d'abord, puis statut,
 * sinon magie générique (`spell`).
 */
export function spellProjectileIconKey(
  element?: string | null,
  statusName?: string | null
): string {
  return elementIconKey(element) || statusIconKey(statusName) || 'spell';
}
