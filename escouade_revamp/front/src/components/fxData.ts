// Données du prototype d'animations de sorts (?fx=1).
//
// Chaque **élément** regroupe les **sorts spéciaux** de ses démons / eons.
// Chaque sort porte :
//  - `fx` : l'**animation** (effet visuel) — icône élémentaire, projectile,
//    spirale, bouclier, soin, éclairs…
//  - `pattern` : le **motif de ciblage** réel (d'après la description) →
//    détermine QUELLES cases sont affectées.
//  - `icon` / `size` : icône pixel-art + échelle (les versions + / X sont
//    plus grosses pour suggérer l'augmentation de puissance).
//
// Écran purement visuel : sert à valider le look avant branchement dans le
// vrai combat (`CombatView`). Terre (Séisme, Colère de Gaïa) est déjà branché.

export type FxKind =
  | 'none'
  | 'quake'          // Terre — Séisme (fissures + secousse)
  | 'gaia'           // Terre — Colère de Gaïa (piliers en vague)
  | 'firewave'       // Feu — flammes montant en vague (zone)
  | 'icecrystal'     // Glace — cristaux de glace (zone)
  | 'gale'           // Air — rafales de vent
  | 'lightning'      // Foudre — éclairs (zone, Tempête de foudre)
  | 'holybeam'       // Sacré — rayons dorés
  | 'darkvoid'       // Ténèbre — vide sombre
  | 'elemental'      // icône élémentaire qui arrive sur la cible (taille variable)
  | 'rock'           // projectile parabolique (rocher) : rise + courbe + impact
  | 'fire-spiral'    // spirale de flammes autour du lanceur
  | 'shield-rise'    // bouclier qui se lève sur le lanceur
  | 'heal-rise'      // croix de soin (heal) qui montent
  | 'lightning-line' // éclairs tombant en ligne du lanceur vers la cible
  | 'lightning-triple'; // 3 éclairs séquentiels sur la cible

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
  /** Clé d'icône pixel-art (elemental, rock, shield-rise, heal-rise). */
  icon?: string;
  /** Facteur d'échelle de l'icône (1 = normal, 1.3 = +, 1.6 = X). */
  size?: number;
  /** Un bouclier se lève aussi sur le lanceur (ex. Onde incendiaire). */
  shield?: boolean;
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
      { name: 'Rocher', emoji: '🪨', caster: 'Hashmal (démon)', fx: 'rock', pattern: 'single', duration: 1400, icon: 'earth' },
      { name: 'Tumulte', emoji: '🪨', caster: 'Titan (eon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'earth' },
      { name: 'Crochet tellurique', emoji: '🪨', caster: 'Titan (eon)', fx: 'gaia', pattern: 'radial', duration: 1400 },
      { name: 'Fureur tellurique', emoji: '💥', caster: 'Titan (eon)', fx: 'gaia', pattern: 'push', duration: 1400 },
      { name: 'Blocage de Titan', emoji: '🛡️', caster: 'Titan (eon)', fx: 'shield-rise', pattern: 'self', duration: 1200, icon: 'shield' },
    ],
  },
  {
    key: 'Feu',
    label: '🔥 Feu',
    spells: [
      { name: "Flammes de l'enfer", emoji: '🔥', caster: 'Bélias (démon)', fx: 'firewave', pattern: 'board', duration: 1900 },
      { name: 'Brasier X', emoji: '🔥', caster: 'Bélias (démon)', fx: 'elemental', pattern: 'single', duration: 1000, icon: 'fire', size: 1.6 },
      { name: 'Combustion', emoji: '🔥', caster: 'Bélias (démon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'fire' },
      { name: 'Cyclone écarlate', emoji: '🌀', caster: 'Phoenix (eon)', fx: 'fire-spiral', pattern: 'self', duration: 1800 },
      { name: 'Onde incendiaire', emoji: '🔥', caster: 'Phoenix (eon)', fx: 'elemental', pattern: 'single', duration: 1100, icon: 'fire', shield: true },
      { name: 'Feu résurrecteur', emoji: '☄️', caster: 'Phoenix (eon)', fx: 'heal-rise', pattern: 'radial', duration: 1600, icon: 'heal' },
      { name: 'Éclipse de Phoenix', emoji: '✨', caster: 'Phoenix (eon)', fx: 'fire-spiral', pattern: 'teleport', duration: 1000 },
    ],
  },
  {
    key: 'Glace',
    label: '❄️ Glace',
    spells: [
      { name: 'Glacier X', emoji: '🧊', caster: 'Mateus (démon)', fx: 'elemental', pattern: 'single', duration: 1000, icon: 'ice', size: 1.6 },
      { name: 'Onde glacière', emoji: '❄️', caster: 'Mateus (démon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'ice' },
      { name: 'Congélation', emoji: '🧊', caster: 'Mateus (démon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'ice' },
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
      { name: 'Virevolte captivante', emoji: '🌀', caster: 'Garuda (eon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'air' },
      { name: 'Étreinte de Garuda', emoji: '🌀', caster: 'Garuda (eon)', fx: 'gale', pattern: 'pull', duration: 1400 },
    ],
  },
  {
    key: 'Foudre',
    label: '⚡ Foudre',
    spells: [
      { name: 'Foudre du jugement', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'lightning-triple', pattern: 'single', duration: 1600, icon: 'lightning' },
      { name: 'Foudre X', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'elemental', pattern: 'single', duration: 1000, icon: 'lightning', size: 1.6 },
      { name: 'Fulguration', emoji: '⚡', caster: 'Adrammelech (démon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'lightning' },
      { name: 'Tempête de foudre', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning', pattern: 'board', duration: 1600 },
      { name: 'Tonnerre grondant', emoji: '🌩️', caster: 'Ramuh (eon)', fx: 'lightning-line', pattern: 'line', duration: 1500, icon: 'lightning' },
      { name: 'Justice de Ramuh', emoji: '⚡', caster: 'Ramuh (eon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'lightning' },
    ],
  },
  {
    key: 'Sacré',
    label: '✨ Sacré',
    spells: [
      { name: 'Météore', emoji: '☀️', caster: 'Ultima (démon)', fx: 'holybeam', pattern: 'board', duration: 1800 },
      { name: 'Sidéral', emoji: '🌟', caster: 'Ultima (démon)', fx: 'holybeam', pattern: 'radial', duration: 1400 },
      { name: 'Aérolithe', emoji: '💫', caster: 'Ultima (démon)', fx: 'elemental', pattern: 'single', duration: 900, icon: 'holy' },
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
      { name: 'Prestesse pérenne', emoji: '🛡️', caster: 'Odin (eon)', fx: 'shield-rise', pattern: 'self', duration: 1200, icon: 'shield' },
    ],
  },
];