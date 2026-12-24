// Types de quêtes (quêtes classiques + quêtes de chasse).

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
