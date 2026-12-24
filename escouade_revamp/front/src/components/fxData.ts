// Données du prototype d'animations de sorts (?fx=1).
//
// Chaque **élément** regroupe les **sorts spéciaux** de ses démons / eons.
// Chaque sort porte :
//  - `pattern` : le **motif de ciblage** réel (d'après la description du sort)
//    → détermine QUELLES cases sont affectées.
//  - `fx` : l'**effet visuel** (animation de l'élément) appliqué à ces cases.
//
// Écran purement visuel : sert à valider le look avant branchement dans le
// vrai combat (`CombatView`). Terre (Séisme, Colère de Gaïa) est déjà branché.

export type FxKind =
  | 'none'
  | 'quake'      // Terre — Séisme (fissures + secousse)
  | 'gaia'       // Terre — Colère de Gaïa (piliers en vague)
  | 'firewave'   // Feu — flammes montant en vague
  | 'icecrystal' // Glace — cristaux de glace
  | 'gale'       // Air — rafales de vent
  | 'lightning'  // Foudre — éclairs
  | 'holybeam'   // Sacré — rayons dorés
  | 'darkvoid';  // Ténèbre — vide sombre

/** Motif de ciblage : quelles cases sont affectées. */
export type FxPattern =
  | 'single'   // une seule cible
  | 'line'     // une ligne (rangée) à travers la cible
  | 'radial'   // zone circulaire autour du lanceur
  | 'board'    // tout le plateau
  | 'self'     // le lanceur lui-même (buff / barrière)
  | 'teleport' // déplacement instantané du lanceur vers la cible
  | 'pull'     // attire la cible vers le lanceur
  | 'push';    // repousse la cible loin du lanceur

export type FxSpell = {
  name: string;
  emoji: string;
  /** Démon ou eon qui lance le sort (affiché en sous-titre). */
  caster: string;
  fx: FxKind;
  pattern: FxPattern;
  /** Durée de l'animation (ms) avant retour à l'état neutre. */
  duration: number;
};

export type FxElement = {
  key: string;
  label: string;
  spells: FxSpell[];
};

export const FX_ELEMENTS: FxElement[] = [
  {
    key: 'Terre',
    label: '🌍 Terre',
    spells: [
      { name: 'Séisme', emoji: '🌍', caster: 'Hashmal (démon)', fx: 'quake', pattern: 'board', duration: 1700 },
      { name: 'Colère de Gaïa', emoji: '⛰️', caster: 'Hashmal (démon)', fx: 'gaia', pattern: 'board', duration: 1900 },
      { name: 'Rocher', emoji: '🪨', caster: 'Hashmal (démon)', fx: 'gaia', pattern: 'single', duration: 900 },
      { name: 'Tumulte', emoji: '🪨', caster: 'Titan (eon)', fx: 'gaia', pattern: 'single', duration: 900 },
      { name: 'Crochet tellurique', emoji: '🪨', caster: 'Titan (eon)', fx: 'gaia', pattern: 'radial', duration: 1400 },
      { name: 'Fureur tellurique', emoji: '💥', caster: 'Titan (eon)', fx: 'gaia', pattern: 'push', duration: 1400 },
      { name: 'Blocage de Titan', emoji: '🛡️', caster: 'Titan (eon)', fx: 'gaia', pattern: 'self', duration: 1000 },
    ],
  },
  {
    key: 'Feu',
    label: '🔥 Feu',
    spells: [
      { name: "Flammes de l'enfer", emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', pattern: 'board', duration: 1900 },
      { name: 'Brasier X', emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', pattern: 'radial', duration: 1400 },
      { name: 'Combustion', emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', pattern: 'single', duration: 900 },
      { name: 'Cyclone écarlate', emoji: '🌀', caster: 'Phoenix (eon)', fx: 'firewave', pattern: 'board', duration: 1900 },
      { name: 'Onde incendiaire', emoji: '🔥', caster: 'Phoenix (eon)', fx: 'firewave', pattern: 'single', duration: 900 },
      { name: 'Feu résurrecteur', emoji: '☄️', caster: 'Phoenix (eon)', fx: 'firewave', pattern: 'radial', duration: 1400 },
      { name: 'Éclipse de Phoenix', emoji: '✨', caster: 'Phoenix (eon)', fx: 'firewave', pattern: 'teleport', duration: 1000 },
    ],
  },
  {
    key: 'Glace',
    label: '❄️ Glace',
    spells: [
      { name: 'Glacier X', emoji: '🧊', caster: 'Mateus (démon)', fx: 'icecrystal', pattern: 'radial', duration: 1400 },
      { name: 'Onde glacière', emoji: '❄️', caster: 'Mateus (démon)', fx: 'icecrystal', pattern: 'single', duration: 900 },
      { name: 'Congélation', emoji: '🧊', caster: 'Mateus (démon)', fx: 'icecrystal', pattern: 'single', duration: 900 },
      { name: 'Poussière de diamant', emoji: '💎', caster: 'Shiva (eon)', fx: 'icecrystal', pattern: 'radial', duration: 1400 },
      { name: 'Eruption de glace', emoji: '🧊', caster: 'Shiva (eon)', fx: 'icecrystal', pattern: 'push', duration: 1400 },
      { name: 'Frimas frigorifiant', emoji: '❄️', caster: 'Shiva (eon)', fx: 'icecrystal', pattern: 'pull', duration: 1400 },
      { name: 'Glissade de Shiva', emoji: '✨', caster: 'Shiva (eon)', fx: 'icecrystal', pattern: 'teleport', duration: 1000 },
    ],
  },
  {
    key: 'Air',
    label: '🌪️ Air',
    spells: [
      { name: 'Rafale aérienne', emoji: '🌪️', caster: 'Garuda (eon)', fx: 'gale', pattern: 'radial', duration: 1400 },
      { name: 'Rapacité', emoji: '💨', caster: 'Garuda (eon)', fx: 'gale', pattern: 'board', duration: 1600 },
      { name: 'Virevolte captivante', emoji: '🌀', caster: 'Garuda (eon)', fx: 'gale', pattern: 'single', duration: 900 },
      { name: 'Étreinte de Garuda', emoji: '🌀', caster: 'Garuda (eon)', fx: 'gale', pattern: 'pull', duration: 1400 },
    ],
  },
  {
    key: 'Foudre',
    label: '⚡ Foudre',
    spells: [
      { name: 'Foudre du jugement', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning', pattern: 'radial', duration: 1400 },
      { name: 'Foudre X', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning', pattern: 'single', duration: 900 },
      { name: 'Fulguration', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning', pattern: 'single', duration: 900 },
      { name: 'Tempête de foudre', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning', pattern: 'board', duration: 1600 },
      { name: 'Tonnerre grondant', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning', pattern: 'line', duration: 1400 },
      { name: 'Justice de Ramuh', emoji: '⚡', caster: 'Ramuh (eon)', fx: 'lightning', pattern: 'single', duration: 900 },
    ],
  },
  {
    key: 'Sacré',
    label: '✨ Sacré',
    spells: [
      { name: 'Météore', emoji: '☀️', caster: 'Ultima (démon)', fx: 'holybeam', pattern: 'board', duration: 1800 },
      { name: 'Sidéral', emoji: '🌟', caster: 'Ultima (démon)', fx: 'holybeam', pattern: 'radial', duration: 1400 },
      { name: 'Aérolithe', emoji: '💫', caster: 'Ultima (démon)', fx: 'holybeam', pattern: 'single', duration: 900 },
    ],
  },
  {
    key: 'Ténèbre',
    label: '🌑 Ténèbre',
    spells: [
      { name: 'Big Bang', emoji: '🌌', caster: 'Zeromus (démon)', fx: 'darkvoid', pattern: 'board', duration: 1800 },
      { name: 'Ténèbres', emoji: '🌑', caster: 'Zeromus (démon)', fx: 'darkvoid', pattern: 'radial', duration: 1400 },
      { name: 'Puit gravitationnel', emoji: '🌀', caster: 'Zeromus (démon)', fx: 'darkvoid', pattern: 'pull', duration: 1400 },
      { name: 'Zantetsuken', emoji: '🗡️', caster: 'Odin (eon)', fx: 'darkvoid', pattern: 'radial', duration: 1400 },
      { name: 'Danse des lames', emoji: '⚔️', caster: 'Odin (eon)', fx: 'darkvoid', pattern: 'board', duration: 1600 },
      { name: "Lame d'Odin", emoji: '🗡️', caster: 'Odin (eon)', fx: 'darkvoid', pattern: 'single', duration: 900 },
      { name: 'Prestesse pérenne', emoji: '🛡️', caster: 'Odin (eon)', fx: 'darkvoid', pattern: 'self', duration: 1000 },
    ],
  },
];