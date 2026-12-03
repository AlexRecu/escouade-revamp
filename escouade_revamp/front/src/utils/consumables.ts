// Utilitaire d'affichage des consommables : clé d'icône pixel-art (voir
// `game/iconArt`) par nom d'objet. Les noms correspondent aux `name` des
// objets de type « Consommable » dans `all_items.json`.

/** Clé d'icône pixel-art par nom de consommable. */
export const CONSUMABLE_ICON: Record<string, string> = {
  'Bois': 'wood',
  'Poisson': 'fish',
  'Potion': 'potionRed',
  'Potion+': 'potionRedPlus',
  'Potion X': 'potionRedX',
  'Éther': 'ether',
  'Éther +': 'etherPlus',
  'Éther X': 'etherX',
  'Élixir': 'elixir',
  'Queue de phénix': 'phoenixTail',
  'Antidote universel': 'potion',
  'Sérum': 'serum',
  'Repousse': 'repousse',
  'Corde Sortie': 'rope',
};

/**
 * Clé d'icône d'un consommable (null si inconnu → on n'affiche pas d'icône).
 */
export function consumableIconKey(name: string | null | undefined): string | null {
  return (name && CONSUMABLE_ICON[name]) || null;
}
