// Types d'objets (sac, équipement, boutique, Monstronomicon).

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
