// Types du front — miroir de l'état de session sérialisé par le backend
// (HubSessionService.serialize).

import type { Hub } from './world';

export type BagItem = {
  id: string;
  name: string;
  type: string;
  description: string;
  purchasePrice: number;
  // Détails d'arme (présents si l'objet est une arme).
  weaponType?: string;
  mainStat?: string;
  /** Stat secondaire (lances : Dextérité en plus de la Force). */
  subStat?: string;
  weaponStat?: number;
  /** Bonus de la stat secondaire (lances). */
  weaponSubStat?: number;
  /** Portée de l'arme (1 = mêlée, 2 = lance, 3 = arc). */
  range?: number;
  element?: string;
  /** Statut d'arme (ex. "Saignée") — affiché dans le sac / l'équipement. */
  status?: string | null;
  /** Objet de réanimation (Queue de phénix) : ciblable sur un allié KO. */
  revive?: boolean;
};

/**
 * Une entrée du Monstronomicon (monstre/classe étudié par le Mage bleu).
 * Les détails (PV par zone, rang, attaques) sont dérivés du bestiaire côté
 * serveur ; `isMonster=false` pour une classe étudiée (pas de bestiaire).
 */
export type MonstronomiconEntry = {
  name: string;
  isLearned: boolean;
  learnedAttack?: string;
  isMonster: boolean;
  rank?: number;
  attackType?: 'Physique' | 'Magique';
  /** PV par zone (6 valeurs, zone 1 → 6). */
  pvByZone?: number[];
  attacks?: string[];
  /** Faiblesses élémentaires (dégâts augmentés) — vide si aucune. */
  weakness?: string[];
  /** Résistances élémentaires (dégâts réduits) — vide si aucune. */
  resistance?: string[];
  /** Immunités élémentaires (dégâts annulés) — vide si aucune. */
  immunity?: string[];
};

/** Arme équipée (main droite ou gauche). */
export type EquippedWeapon = {
  id: string;
  name: string;
  weaponType: string;
  subType: string;
  mainStat: string;
  subStat: string;
  weaponStat: number;
  weaponSubStat: number;
  range: number;
  element: string;
  status: string | null;
};

export type PartyMember = {
  id: string;
  name: string;
  job: string;
  jobLevel: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  gold: number;
  level: number;
  /** XP cumulée (somme des niveaux précédents + progression courante). */
  xp?: number;
  /** XP restante avant le prochain niveau (`null` = niveau max). */
  xpToNext?: number | null;
  /** XP totale requise pour le niveau courant (`null` = niveau max). */
  xpNeeded?: number | null;
  isDead: boolean;
  /** Types d'armes que ce personnage peut équiper (selon sa classe). */
  equippableWeapons: string[];
  /** Peut-il tenir une arme en main gauche (passif Double Armement) ? */
  canDualWield: boolean;
  /** Passifs de classe (spécialité + passifs dérivés) — fiche perso. */
  passives?: string[];
  /** Monstronomicon (Mage bleu) : monstres/classes étudiés. `null` sinon. */
  monstronomicon?: MonstronomiconEntry[] | null;
  /** Niveau du Monstronomicon (Mage bleu) : rang max scannable. `null` sinon. */
  monstronomiconLevel?: number | null;
  /** Slots d'apprentissage (Mage bleu) : `{ learned, slots }`. `null` sinon. */
  learnSlots?: { learned: number; slots: number } | null;
  /** Outils ninja créés (Ninja). `null` hors Ninja. */
  nbTools?: number | null;
  /** Capacité max d'outils ninja (Ninja). `null` hors Ninja. */
  nbToolsCap?: number | null;
  /** Statistiques détaillées (7 stats) — pour le panneau de détail. */
  stats?: Statistics;
  /** Compétences de classe débloquées — pour le panneau de détail. */
  skills?: { name: string; apCost: number; mpCost: number; hpCost?: number; target: string; type: string; range: number; move?: number; status?: { name: string; statusType?: string; nbTurnEffect?: number | null }[]; offensive?: boolean; description: string }[];
  /** Sorts débloqués — pour le panneau de détail. */
  spells?: { name: string; mpCost: number | null; hpCost: number | null; target: string; element: string; power?: number | null; hp?: number | null; status?: { name: string; statusType?: string; nbTurnEffect?: number | null } | null; description: string }[];
  rightHand: EquippedWeapon | null;
  leftHand: EquippedWeapon | null;
  bag: BagItem[];
  /** Id du joueur qui contrôle ce personnage (multi-joueurs). `null` = perso IA. */
  ownerId: string | null;
  /** Avatar personnalisé : nom du fichier de token choisi (ex. "Guerrier.png"). */
  avatar: string | null;
};

/** Statistiques d'un personnage (7 stats). */
export type Statistics = {
  strength: number;
  dexterity: number;
  endurance: number;
  mana: number;
  intelligence: number;
  perception: number;
  charisma: number;
};

/** Job disponible pour la création de personnage (GET /api/world/jobs). */
export type JobInfo = {
  name: string;
  description: string;
  defaultStats: Statistics;
  gold: number;
};

export type QuestStep = {
  id: string;
  description: string;
  type: string;
  target: string;
  done: boolean;
};

export type Quest = {
  id: string;
  name: string;
  giver: { npc: string; hub: string; dialogue: string } | null;
  steps: QuestStep[];
  reward: { demon?: string; gold?: number; xp?: number; description: string };
  accepted: boolean;
  completed: boolean;
};

/**
 * Quête de chasse : tuer un certain nombre de monstres d'une famille
 * (monstres de même rang regroupés sous une bannière). Paliers d'XP tous
 * les 10%. Générée à la découverte d'une ville (1 par donjon adjacent).
 */
export type HuntQuest = {
  id: string;
  /** Famille ciblée (ex. "Bombo", "Dragon", "Frelon"). */
  family: string;
  /** Rang des monstres de la famille. */
  rank: number;
  /** Noms des monstres de la famille (tous comptent pour les kills). */
  monsters: string[];
  /** Nombre total de kills requis. */
  totalKills: number;
  /** Kills effectués. */
  kills: number;
  /** XP par kill. */
  xpPerKill: number;
  /** Paliers atteints (1-10). */
  milestonesReached: number[];
  /** Ville (hub) où la quête est proposée. */
  hubId: string;
  /** Zone (donjon) d'origine. */
  zoneId: string;
  /** true si la quête est terminée. */
  completed: boolean;
};

export type ShopItem = {
  name: string;
  /** "weapon" (arme) ou "consommable". */
  kind: 'weapon' | 'consumable';
  price: number;
  effect: string;
  // Champs d'arme (présents si kind === "weapon").
  subType?: string;
  /** Clé normalisée du type d'arme (ex. "epee") — pour le grisé côté front. */
  weaponType?: string;
  mainStat?: string;
  /** Stat secondaire (lances : Dextérité en plus de la Force). */
  subStat?: string;
  weaponStat?: number;
  /** Bonus de la stat secondaire (lances). */
  weaponSubStat?: number;
  /** Portée de l'arme (1 = mêlée, 2 = lance, 3 = arc). */
  range?: number;
  element?: string;
  status?: string | null;
};

/** État de session complet renvoyé par le serveur après chaque action. */
/** Membre d'une partie (room) multi-joueurs. */
export type RoomMember = {
  playerId: string;
  username: string;
  isSpectator: boolean;
};

/** Bloc `room` présent dans l'état quand le joueur est dans une partie. */
export type RoomInfo = {
  roomId: string;
  name: string;
  hostId: string;
  hostName: string;
  isPublic: boolean;
  maxPlayers: number;
  /** Difficulté de la partie (easy/hard). */
  difficulty?: 'easy' | 'hard';
  /** Seed du monde de la partie (topologie de mappemonde). `null` = monde par défaut. */
  worldSeed?: number | null;
  members: RoomMember[];
};

/** Résumé d'une partie pour le lobby (liste des parties en cours). */
export type RoomSummary = {
  roomId: string;
  name: string;
  hostId: string;
  hostName: string;
  isPublic: boolean;
  maxPlayers: number;
  playerCount: number;
  memberCount: number;
  /** Difficulté de la partie (easy/hard). */
  difficulty?: 'easy' | 'hard';
  members: { username: string; isSpectator: boolean }[];
};

/** Récapitulatif de **défaite / game over** (équipe anéantie). */
export type GameOverRecap = {
  /** "hard" = game over définitif ; "easy" = wipe survivable (retour en ville). */
  mode: 'easy' | 'hard';
  /** Nom du dernier héros tombé. */
  heroName: string;
  /** Classe du dernier héros (pour le sprite vaincu). */
  heroJob: string;
  /** Nom de l'ennemi qui l'a tué (pour son sprite). */
  killerName: string;
  /** Log du dernier tour de combat. */
  lastTurnLog: string[];
  /** Nom de la ville de retour (mode easy). */
  hubName?: string;
  /** Coût max pour ranimer l'équipe au sanctuaire (200 or × morts restants). */
  reviveCost?: number;
};

export type GameState = {
  /**
   * Nœud de **position** de l'équipe (id d'un hub OU d'un donjon). C'est ce
   * que suit le cercle blanc de la mappemonde. Quand l'équipe est en ville,
   * c'est l'id du hub ; dans une zone d'exploration, l'id du donjon.
   */
  currentNodeId: string;
  hub: Hub;
  party: {
    id: string;
    worldLevel: number;
    completedZones: string[];
    /** Villes visitées (ids de hubs) — source de vérité du brouillard de guerre des villes. */
    visitedHubs: string[];
    /** Pot commun d'or de l'équipe (source de vérité des transactions de ville). */
    gold: number;
    /** Monstres déjà vus (bestiaire, persisté côté serveur). */
    seenMonsters: string[];
    /** Quêtes de chasse (chasses de monstres, paliers d'XP). */
    huntQuests: HuntQuest[];
    /** Sac commun de l'équipe (objets partagés, accessibles par tous). */
    bag: BagItem[];
    members: PartyMember[];
  };
  quests: {
    available: Quest[];
    accepted: Quest[];
  };
  shop: ShopItem[];
  /** Partie courante (présent si le joueur est dans une room multi-joueurs). */
  room?: RoomInfo;
};

// ── Exploration des donjons (mode déplacement) ─────────────────────────────

/** Résumé d'un membre de l'équipe dans la vue donjon. */
export type DungeonMember = {
  id: string;
  name: string;
  job: string;
  /** Niveau du personnage (à jour pendant le donjon, ex. après une montée). */
  level?: number;
  /** XP cumulée (somme des niveaux précédents + progression courante). */
  xp?: number;
  /** XP restante avant le prochain niveau (`null` = niveau max). */
  xpToNext?: number | null;
  /** XP totale requise pour le niveau courant (`null` = niveau max). */
  xpNeeded?: number | null;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  isDead: boolean;
  // ── Détails de fiche (présents en donjon pour que la fiche perso soit à jour) ──
  ownerId?: string | null;
  avatar?: string | null;
  equippableWeapons?: string[];
  canDualWield?: boolean;
  /** Passifs de classe (spécialité + passifs dérivés) — fiche perso. */
  passives?: string[];
  /** Niveau du Monstronomicon (Mage bleu) : rang max scannable. `null` sinon. */
  monstronomiconLevel?: number | null;
  /** Monstronomicon (Mage bleu) : monstres/classes étudiés. `null` sinon. */
  monstronomicon?: MonstronomiconEntry[] | null;
  /** Slots d'apprentissage (Mage bleu) : `{ learned, slots }`. `null` sinon. */
  learnSlots?: { learned: number; slots: number } | null;
  /** Outils ninja créés (Ninja). `null` hors Ninja. */
  nbTools?: number | null;
  /** Capacité max d'outils ninja (Ninja). `null` hors Ninja. */
  nbToolsCap?: number | null;
  stats?: Statistics;
  skills?: { name: string; apCost: number; mpCost: number; hpCost?: number; target: string; type: string; range: number; move?: number; status?: { name: string; statusType?: string; nbTurnEffect?: number | null }[]; offensive?: boolean; description: string }[];
  spells?: { name: string; mpCost: number | null; hpCost: number | null; target: string; element: string; power?: number | null; hp?: number | null; status?: { name: string; statusType?: string; nbTurnEffect?: number | null } | null; description: string }[];
  rightHand?: EquippedWeapon | null;
  leftHand?: EquippedWeapon | null;
  bag?: BagItem[];
};

/** Feu de camp présent sur la grille. */
export type DungeonCampfire = {
  row: number;
  col: number;
  used: boolean;
};

/** Coffre présent sur la grille (commun ou rare). */
export type DungeonChest = {
  row: number;
  col: number;
  type: 'common' | 'rare';
  opened: boolean;
};

/** Résultat d'une pêche (Lac de Qual-Chen). */
export type FishResult = {
  outcome: 'fish' | 'mateus' | 'nothing';
  /** Seconde (1..10) à laquelle le résultat se révèle. */
  atSecond: number;
  /** Les joueurs étaient sur l'une des 5 cases de la croix (Mateus). */
  onMateusTile: boolean;
};

/** État d'exploration renvoyé par le serveur après chaque action de donjon. */
export type ExplorationState = {
  dungeonId: string;
  dungeonName: string;
  biome: string;
  zoneLevel: number;
  floor: number;
  totalFloors: number;
  completed: boolean;
  /** Pas restants de l'effet Repousse (0 = inactif). */
  repousseTurnsLeft: number;
  /** Grille : true = praticable, false = mur. */
  tileMap: boolean[][];
  position: { row: number; col: number };
  startTile: { row: number; col: number };
  endTile: { row: number; col: number };
  /** Type de la tuile d'arrivée : "door" (porte de sortie) ou "stairs" (escalier). */
  exitType: 'door' | 'stairs';
  /** Tuiles de pêche (lac) : les 5 cases de la croix où l'on peut pêcher Mateus. */
  fishingTiles: { row: number; col: number }[];
  campfires: DungeonCampfire[];
  /** Coffres de l'étage (position + type commun/rare + état d'ouverture). */
  chests: DungeonChest[];
  /** Coffre sur la case courante (pour le bouton d'ouverture). */
  activeChest: {
    row: number;
    col: number;
    type: 'common' | 'rare';
    opened: boolean;
  } | null;
  /** Démon de zone ancré sur cet étage (pour afficher 👹 sur sa case). */
  demon: { name: string; row: number; col: number } | null;
  /** Porte de sang (Phase D) : case bloquée avec Zeromus derrière. `null` si
   *  absente ou déjà ouverte (le rituel l'a débloquée → le démon est alors
   *  visible via `demon`). Le front affiche l'icône porte + le bouton
   *  « Faire le rituel » quand l'équipe est adjacente. */
  bloodDoor: { row: number; col: number } | null;
  visited: { row: number; col: number }[];
  activeCampfire: {
    location: string;
    used: boolean;
    restoredHp: number;
    restoredMp: number;
  } | null;
  party: {
    gold: number;
    /** Sac commun de l'équipe (objets partagés, accessibles par tous). */
    bag: BagItem[];
    members: DungeonMember[];
  };
};

// ── Combat interactif (temps réel, tour par tour) ──────────────────────────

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
