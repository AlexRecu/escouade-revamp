// Types de partie (équipe, membres, rooms multi-joueurs, état de session).

import type { Hub } from './world';
import type { BagItem, EquippedWeapon, ShopItem, MonstronomiconEntry } from './items';
import type { Quest, HuntQuest } from './quests';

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

/** État de session complet renvoyé par le serveur après chaque action. */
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
