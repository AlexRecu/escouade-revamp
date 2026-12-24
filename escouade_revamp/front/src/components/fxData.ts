// Données du prototype d'animations de sorts de zone (?fx=1).
//
// Chaque **élément** regroupe les **sorts spéciaux** de ses démons / eons et
// l'animation de zone associée. Écran purement visuel : sert à valider le look
// des animations avant branchement dans le vrai combat (`CombatView`).
//
// Terre est déjà branché dans le combat (Séisme, Colère de Gaïa) ; les autres
// éléments sont ici pour valider leur animation signature.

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

export type FxSpell = {
  name: string;
  emoji: string;
  /** Démon ou eon qui lance le sort (affiché en sous-titre). */
  caster: string;
  fx: FxKind;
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
      { name: 'Séisme', emoji: '🌍', caster: 'Hashmal (démon)', fx: 'quake', duration: 1700 },
      { name: 'Colère de Gaïa', emoji: '⛰️', caster: 'Hashmal (démon)', fx: 'gaia', duration: 1900 },
      { name: 'Fureur tellurique', emoji: '🪨', caster: 'Titan (eon)', fx: 'gaia', duration: 1900 },
    ],
  },
  {
    key: 'Feu',
    label: '🔥 Feu',
    spells: [
      { name: "Flammes de l'enfer", emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', duration: 1900 },
      { name: 'Brasier X', emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', duration: 1900 },
      { name: 'Cyclone écarlate', emoji: '🌀', caster: 'Phoenix (eon)', fx: 'firewave', duration: 1900 },
      { name: 'Feu résurrecteur', emoji: '☄️', caster: 'Phoenix (eon)', fx: 'firewave', duration: 1900 },
    ],
  },
  {
    key: 'Glace',
    label: '❄️ Glace',
    spells: [
      { name: 'Glacier X', emoji: '🧊', caster: 'Mateus (démon)', fx: 'icecrystal', duration: 1800 },
      { name: 'Onde glacière', emoji: '❄️', caster: 'Mateus (démon)', fx: 'icecrystal', duration: 1800 },
      { name: 'Poussière de diamant', emoji: '💎', caster: 'Shiva (eon)', fx: 'icecrystal', duration: 1800 },
      { name: 'Eruption de glace', emoji: '🧊', caster: 'Shiva (eon)', fx: 'icecrystal', duration: 1800 },
    ],
  },
  {
    key: 'Air',
    label: '🌪️ Air',
    spells: [
      { name: 'Rafale aérienne', emoji: '🌪️', caster: 'Garuda (eon)', fx: 'gale', duration: 1600 },
      { name: 'Rapacité', emoji: '💨', caster: 'Garuda (eon)', fx: 'gale', duration: 1600 },
      { name: 'Virevolte captivante', emoji: '🌀', caster: 'Garuda (eon)', fx: 'gale', duration: 1600 },
    ],
  },
  {
    key: 'Foudre',
    label: '⚡ Foudre',
    spells: [
      { name: 'Foudre du jugement', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning', duration: 1400 },
      { name: 'Tempête de foudre', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning', duration: 1400 },
      { name: 'Fulguration', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning', duration: 1400 },
      { name: 'Tonnerre grondant', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning', duration: 1400 },
    ],
  },
  {
    key: 'Sacré',
    label: '✨ Sacré',
    spells: [
      { name: 'Météore', emoji: '☀️', caster: 'Ultima (démon)', fx: 'holybeam', duration: 1800 },
      { name: 'Sidéral', emoji: '🌟', caster: 'Ultima (démon)', fx: 'holybeam', duration: 1800 },
      { name: 'Aérolithe', emoji: '💫', caster: 'Ultima (démon)', fx: 'holybeam', duration: 1800 },
    ],
  },
  {
    key: 'Ténèbre',
    label: '🌑 Ténèbre',
    spells: [
      { name: 'Big Bang', emoji: '🌌', caster: 'Zeromus (démon)', fx: 'darkvoid', duration: 1800 },
      { name: 'Ténèbres', emoji: '🌑', caster: 'Zeromus (démon)', fx: 'darkvoid', duration: 1800 },
      { name: 'Zantetsuken', emoji: '🗡️', caster: 'Odin (eon)', fx: 'darkvoid', duration: 1800 },
      { name: 'Danse des lames', emoji: '⚔️', caster: 'Odin (eon)', fx: 'darkvoid', duration: 1800 },
    ],
  },
];
