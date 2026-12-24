// Helpers pures de la vue de combat (icônes, mapping biome, type sous-menu).

import type { BiomeKey } from '../../game/tileArt';

/** Biome (nom serveur) → clé de texture tileArt. */
export const BIOME_KEY: Record<string, BiomeKey> = {
  Forest: 'forest', Cave: 'cave', Tower: 'tower', Castle: 'castle',
  Canyon: 'canyon', FrozenLand: 'frozen', Lake: 'lake',
};

/** Catégorie de sous-menu (les qui ont une liste). */
export type Submenu = 'none' | 'items' | 'skills' | 'spells' | 'tools' | 'eon' | 'summon';

/** Icône d'un statut (pour l'affichage sur le token) : clé d'icône pixel-art. */
export const statusIcon = (name: string): { k: string; emoji: string } => {
  const n = name.toLowerCase();
  if (n.includes('étourdi') || n.includes('stun') || n.includes('paralys')) return { k: 'stun', emoji: '💫' };
  if (n.includes('endormi') || n.includes('sommeil') || n.includes('sleep')) return { k: 'sleep', emoji: '😴' };
  if (n.includes('confus')) return { k: 'confusion', emoji: '💫' };
  if (n.includes('dissipation')) return { k: 'dispel', emoji: '🌀' };
  if (n.includes('grâce') || n.includes('grace') || n.includes('soin') || n.includes('régén')) return { k: 'heal', emoji: '✨' };
  if (n.includes('mort') || n.includes('death')) return { k: 'death', emoji: '💀' };
  if (n.includes('torture')) return { k: 'torture', emoji: '⛓️' };
  if (n.includes('mute') || n.includes('silenc')) return { k: 'mute', emoji: '🤫' };
  if (n.includes('aveugl') || n.includes('blind')) return { k: 'blind', emoji: '🙈' };
  if (n.includes('provoq') || n.includes('provoc')) return { k: 'provoke', emoji: '❗' };
  if (n.includes('saign') || n.includes('bleed')) return { k: 'bleed', emoji: '🩸' };
  if (n.includes('rage') || n.includes('fureur') && !n.includes('feu')) return { k: 'rage', emoji: '😡' };
  if (n.includes('esuna') || n.includes('purif')) return { k: 'esuna', emoji: '🧹' };
  if (n.includes('clone') || n.includes('bunshin')) return { k: 'clone', emoji: '👥' };
  if (n.includes('crit++')) return { k: 'critPlus', emoji: '🎲' };
  if (n.includes('crit')) return { k: 'crit', emoji: '🎯' };
  if (n.includes('immunité') || n.includes('immunite')) return { k: 'magicImmune', emoji: '🛡️' };
  if (n.includes('exalt')) return { k: 'exalt', emoji: '⭐' };
  if (n.includes('bouclier') || n.includes('impénétrable') || n.includes('garde')) return { k: 'shield', emoji: '🛡️' };
  if (n.includes('poison') || n.includes('empoison')) return { k: 'poison', emoji: '☠️' };
  if (n.includes('brûlure') || n.includes('brûl') || n.includes('feu') || n.includes('fureur')) return { k: 'fire', emoji: '🔥' };
  if (n.includes('gel') || n.includes('glace') || n.includes('froid')) return { k: 'ice', emoji: '❄️' };
  if (n.includes('célérité') || n.includes('celerite')) return { k: 'lightning', emoji: '⚡' };
  if (n.includes('fossile')) return { k: 'earth', emoji: '🪨' };
  if (n.includes('argent')) return { k: 'gold', emoji: '💰' };
  if (n.includes('no roll')) return { k: 'bow', emoji: '🏹' };
  if (n.includes('renvoi')) return { k: 'flee', emoji: '💨' };
  if (n.includes('foi')) return { k: 'holy', emoji: '✨' };
  return { k: '', emoji: '•' };
};

/** Icône de la dernière action (potion / sort / compétence / attaque) : clé d'icône pixel-art. */
export const actionIcon = (kind: string): { k: string; emoji: string } => {
  switch (kind) {
    case 'item': return { k: 'potion', emoji: '🧪' };
    case 'spell': return { k: 'spell', emoji: '✨' };
    case 'skill': return { k: 'skill', emoji: '⚡' };
    case 'combo': return { k: 'combo', emoji: '🌀' };
    default: return { k: 'attack', emoji: '⚔️' };
  }
};
