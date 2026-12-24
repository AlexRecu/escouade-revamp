// Types d'exploration de donjon (mode déplacement).

import type { BagItem, EquippedWeapon, MonstronomiconEntry } from './items';
import type { Statistics } from './party';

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
