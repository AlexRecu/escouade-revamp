// Types de combat interactif (temps réel, tour par tour).

/** Unité sur le plateau de combat (héros ou ennemi). */
export type CombatUnit = {
  id: string;
  name: string;
  type: 'Hero' | 'Enemy';
  position: { row: number; col: number };
  currentHp: number;
  maxHp: number;
  isDead: boolean;
  isReplaced: boolean;
  status: { name: string; statusType?: 'boon' | 'curse'; nbTurnEffect: number | null }[];
  /** Héros : id du joueur qui contrôle l'unité. */
  ownerId?: string | null;
  /** Héros : nom de la classe. */
  jobName?: string;
  currentMp?: number;
  maxMp?: number;
  currentAp?: number;
  maxAp?: number;
  /** Ennemi : rang (≈ vitesse). */
  rank?: number;
  /** Ennemi : nature de l'attaque ("Physique" / "Magique"). */
  attackType?: 'Physique' | 'Magique';
  /** Eon invoqué : true si l'unité est un Eon (contrôlé par le joueur). */
  isEon?: boolean;
  /** Eon : points de transe restants (remplacent AP/MP). */
  currentTransePoint?: number;
  /** Eon : points de transe max (10). */
  maxTransePoint?: number;
  /** Eon : id de l'Invocateur. */
  summonerId?: string;
  /** Eon : nom de l'Invocateur (affichage). */
  summonerName?: string;
  /** Eon : classe de l'Invocateur (pour le token). */
  summonerJob?: string;
  /**
   * Clé du sprite sheet `eon_demon_sprites.png` (nom court, ex. "Phoenix",
   * "Bélias"). Présente pour les Eons invoqués et les démons de zone → le
   * token est une cellule du sprite sheet (pas un fichier token dédié).
   */
  spriteKey?: string;
};

/** Cibles valides d'une action (ids d'unités). */
export type ActionTargetView = { validTargets: string[] };

/** Sort utilisable par l'unité courante. */
export type CombatSpell = {
  name: string;
  mpCost: number | null;
  target: 'ally' | 'self' | 'enemy';
  description: string;
  validTargets: string[];
};

/** Compétence utilisable par l'unité courante. */
export type CombatSkill = {
  name: string;
  apCost: number;
  /** Coût en MP (0 = aucun). Affiché en évidence si > 0. */
  mpCost: number;
  /** Coût en PV (0 = aucun). Affiché en évidence si > 0. */
  hpCost: number;
  target: 'ally' | 'self' | 'enemy';
  type: 'single' | 'multi';
  /** Portée de base (0 = illimitée). Portée de ciblage effective = range + move. */
  range: number;
  /** Déplacement inclus dans la compétence (ex. charge). */
  move: number;
  description: string;
  validTargets: string[];
  /** Compétence inutilisable (ex. "Apprendre" sans slot d'apprentissage). */
  disabled?: boolean;
  /** Raison de la grisaille, affichée en tooltip. */
  disabledReason?: string;
  /** Si true, le skill déplace la cible vers une case choisie par le joueur. */
  moveEnemy?: boolean;
};

/** Objet utilisable par l'unité courante. */
export type CombatItem = {
  id: string;
  name: string;
  target: 'ally' | 'self' | 'enemy';
  validTargets: string[];
};

/** Compétence d'Eon utilisable par l'unité courante (coût en PT). */
export type CombatEonSkill = {
  name: string;
  /** Coût en points de transe. */
  tp: number;
  type: 'single' | 'multi';
  /** Portée de base (0 = illimitée). */
  range: number;
  description: string;
  validTargets: string[];
};

/** Ensemble des actions disponibles pour l'unité courante. */
export type CombatActions = {
  canMove: boolean;
  /** Budget de déplacement restant (cases) — le héros peut tout faire d'un
   *  coup (Chebyshev ≤ moveRange) ou le splitter. */
  moveRange: number;
  /** Le héros peut-il encore agir ce tour ? (false après une action.) */
  canAct: boolean;
  attack: ActionTargetView;
  spells: CombatSpell[];
  skills: CombatSkill[];
  items: CombatItem[];
  /** Outils ninja (parchemins) du sac commun — cible ennemie. Vide hors Ninja. */
  tools: CombatItem[];
  canFlee: boolean;
  /** Compétences de l'Eon courant (coût en PT). Vide si l'unité n'est pas un Eon. */
  eonSkills: CombatEonSkill[];
  /** L'unité est un Invocateur qui peut invoquer un Eon (choix du joueur). */
  canSummonEon: boolean;
  /** Noms des Eons invocables (si `canSummonEon`). */
  summonableEons: string[];
  /** Portée de déplacement ennemi (Intelligence) pour les skills moveEnemy. */
  moveEnemyRange?: number;
};

/** Entrée de la file d'ordre des actions (affichée au-dessus du plateau). */
export type ActionOrderEntry = {
  id: string;
  name: string;
  type: 'Hero' | 'Enemy';
  /** Vitesse (Dextérité du héros / rang du monstre). */
  speed: number;
  /** true si l'unité a déjà agi ce tour (grisé dans la file). */
  acted: boolean;
};

/** État complet du combat renvoyé par le serveur. */
export type CombatState = {
  units: CombatUnit[];
  gridSize: number;
  turn: number;
  result: 'victory' | 'defeat' | 'fled' | 'ongoing';
  /** Id de l'unité dont c'est le tour (héros contrôlé), ou null. */
  currentUnitId: string | null;
  /** Actions disponibles pour l'unité courante (null si pas de tour joueur). */
  actions: CombatActions | null;
  /** File d'ordre des actions du tour courant (héros + ennemis, par vitesse). */
  actionOrder: ActionOrderEntry[];
  /** true si le combat est en phase de placement (positionner les héros). */
  placement: boolean;
  /** Journal du combat (dernières entrées). */
  log: string[];
  /** Métadonnées de la dernière action (animation : potion, sort, compétence,
   *  attaque de zone). `seq` croît à chaque action pour détecter un changement
   *  même si deux actions identiques se suivent. */
  lastAction: {
    actorId: string;
    targetId: string | null;
    targetIds: string[];
    kind: 'attack' | 'spell' | 'skill' | 'item' | 'combo';
    name?: string;
    /** Élément du sort (animation projectile : icône de l'élément). */
    element?: string;
    seq: number;
  } | null;
};
