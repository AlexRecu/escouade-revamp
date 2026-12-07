// Utilitaires d'affichage des armes : emoji par type, libellé français et
// test d'équipabilité (selon les types autorisés par la classe).
//
// Les clés correspondent aux `weaponType` normalisés du backend
// (voir `ItemFactory.normalizeWeaponType`) : "epee", "katana", "marteau",
// "masse", "lance", "poing", "dague", "arc", "sceptre", "bouclier".

/** Emoji distinct par type d'arme. */
export const WEAPON_EMOJI: Record<string, string> = {
  poing: '🤛',
  lance: '🦯',
  masse: '🪒',
  dague: '🗡',
  epee: '🗡️',
  marteau: '🔨',
  katana: '🥢',
  arc: '🏹',
  sceptre: '🪄',
  bouclier: '🛡️',
};

/** Clé d'icône pixel-art (voir `game/iconArt`) par type d'arme. */
export const WEAPON_ICON: Record<string, string> = {
  poing: 'fist',
  lance: 'spear',
  masse: 'mace',
  dague: 'dagger',
  epee: 'sword',
  marteau: 'hammer',
  katana: 'katana',
  arc: 'bow',
  sceptre: 'staff',
  bouclier: 'shield',
};

/** Libellé français (singulier) par type d'arme. */
export const WEAPON_LABEL: Record<string, string> = {
  poing: 'Poings',
  lance: 'Lance',
  masse: 'Masse',
  dague: 'Dague',
  epee: 'Épée',
  marteau: 'Marteau',
  katana: 'Katana',
  arc: 'Arc',
  sceptre: 'Sceptre',
  bouclier: 'Bouclier',
};

/** Emoji d'un type d'arme (repli 🗡️ si inconnu). */
export function weaponEmoji(weaponType: string | null | undefined): string {
  return (weaponType && WEAPON_EMOJI[weaponType]) || '🗡️';
}

/** Clé d'icône pixel-art d'un type d'arme (repli `sword` si inconnu). */
export function weaponIconKey(weaponType: string | null | undefined): string {
  return (weaponType && WEAPON_ICON[weaponType]) || 'sword';
}

/** Libellé français d'un type d'arme (repli sur la clé si inconnu). */
export function weaponLabel(weaponType: string | null | undefined): string {
  if (!weaponType) return '';
  return WEAPON_LABEL[weaponType] ?? weaponType;
}

/**
 * Subtilité / passif mécanique d'un type d'arme (fiche perso, onglet Équipement).
 * Ces effets sont implémentés côté moteur mais n'étaient affichés nulle part.
 * - marteau : le multiplicateur de critique est +1 (3-8 au lieu de 2-7).
 * - masse : repousse la cible d'une case si l'attaque touche.
 * - lance : portée 2 + la Dextérité secondaire s'ajoute aux dégâts.
 * - arc : portée 3 (tir à distance).
 * - sceptre : bonus d'Intelligence effective (Résonance arcanique).
 * - poing : le Moine peut en tenir un dans chaque main (Double poings).
 * - bouclier : défense (pas d'attaque).
 */
export const WEAPON_TRAIT: Record<string, string> = {
  marteau: 'Frappe dévastatrice : le multiplicateur de critique est +1 (3-8 au lieu de 2-7).',
  masse: 'Écrasement : repousse la cible d\'une case si l\'attaque touche.',
  lance: 'Portée 2 — la Dextérité secondaire s\'ajoute aux dégâts (seuil de réussite).',
  arc: 'Portée 3 — attaque à distance.',
  sceptre: 'Résonance arcanique : bonus d\'Intelligence effective (booste les sorts).',
  poing: 'Le Moine peut en tenir un dans chaque main (Double poings).',
  bouclier: 'Défense — ne fait pas de dégâts.',
};

/** Subtilité d'un type d'arme (repli vide si inconnu). */
export function weaponTrait(weaponType: string | null | undefined): string {
  return (weaponType && WEAPON_TRAIT[weaponType]) || '';
}

/**
 * Le personnage peut-il équiper ce type d'arme ?
 *
 * `equippableWeapons` est la liste des `weaponType` autorisés par la classe
 * (ex. un Guerrier : ["epee", "marteau", "masse", "lance", "poing"]).
 */
export function canEquip(
  equippableWeapons: string[] | undefined,
  weaponType: string | null | undefined
): boolean {
  if (!weaponType) return false;
  return (equippableWeapons ?? []).includes(weaponType);
}

/**
 * Libellé compact de la statistique d'attaque d'une arme.
 *
 * - Arme à une stat : `Force +5` / `Dextérité +5`.
 * - Arme à deux stats (lance) : `Force/Dextérité +2/+2`.
 *
 * Remplace l'ancien affichage séparé « type d'arme + stat + Atq X ».
 */
export function weaponStatLabel(w: {
  mainStat?: string;
  subStat?: string;
  weaponStat?: number;
  weaponSubStat?: number;
}): string {
  const main = w.mainStat;
  if (!main) return '';
  const mainVal = w.weaponStat ?? 0;
  const subVal = w.weaponSubStat ?? 0;
  // Arme sans attaque (ex. bouclier) : pas de libellé de stat.
  if (mainVal === 0 && subVal === 0) return '';
  if (w.subStat && subVal > 0) {
    return `${main}/${w.subStat} +${mainVal}/+${subVal}`;
  }
  return `${main} +${mainVal}`;
}

/**
 * Libellé de la portée (affiché seulement si > 1, ex. lances et arcs).
 * Un émoji + la valeur de range signale la portée augmentée.
 */
export function weaponRangeLabel(w: { range?: number }): string {
  const r = w.range ?? 1;
  return r > 1 ? `📏 ${r}` : '';
}

/**
 * Libellé de la **portée de ciblage** d'une compétence.
 *
 * La portée effective est `range + move` : une compétence de charge (ex.
 * Rapace, range 1 + move 3) peut viser une cible jusqu'à 4 cases plus loin
 * (on se rapproche de 3 puis on frappe à 1). `range === 0` (ou absent) =
 * portée **illimitée** (ex. Scan, Apprendre).
 */
export function skillRangeLabel(s: { range?: number | null; move?: number }): string {
  const range = s.range ?? 0;
  if (range === 0) return '📏 ∞';
  return `📏 ${range + (s.move ?? 0)}`;
}
