// Constantes et helpers partagés par les onglets de la fiche personnage.

import type { Statistics } from '../../types/game';

/** Libellés français des 7 stats (ordre d'affichage). */
export const STAT_LABELS: { key: keyof Statistics; label: string; desc: string }[] = [
  { key: 'strength', label: 'Force', desc: 'Fait plus de dégâts avec les armes basées sur la Force.' },
  { key: 'dexterity', label: 'Dextérité', desc: 'Augmente l\'initiative et les dégâts d\'armes basées sur la Dextérité.' },
  { key: 'endurance', label: 'Endurance', desc: 'Détermine le nombre de points de vie (PV).' },
  { key: 'mana', label: 'Mana', desc: 'Détermine la quantité de points de magie (PM).' },
  { key: 'intelligence', label: 'Intelligence', desc: 'Fait plus de dégâts avec les sorts.' },
  { key: 'perception', label: 'Perception', desc: 'Détecte les objets cachés et réduit les attaques des monstres.' },
  { key: 'charisma', label: 'Charisme', desc: 'Permet de négocier (baisser) les prix chez les marchands.' },
];

/** Libellé d'une cible (ally/self/enemy). */
export const targetLabel = (t: string): string =>
  t === 'self' ? 'soi' : t === 'ally' ? 'allié' : t === 'enemy' ? 'ennemi' : t;

/**
 * Un sort est **lançable hors combat** s'il est un sort de soin (cible
 * alliée/soi) : Soin / Grâce / Vie et leurs variantes. Les sorts offensifs
 * (cible ennemie) ne le sont pas.
 */
export const isOutOfCombatHeal = (s: { name: string; target: string }): boolean =>
  (s.name.startsWith('Soin') || s.name.startsWith('Grace') || s.name.startsWith('Vie')) &&
  (s.target === 'ally' || s.target === 'self');

/** Coût en PM pour infuser un outil ninja (doit rester en sync avec
 *  NINJA_TOOL_MP_COST côté back). */
export const NINJA_TOOL_MP_COST = 1;

/** Outils ninja créables (nom + description courte). */
export const NINJA_TOOLS: { name: string; desc: string }[] = [
  { name: 'Doton', desc: 'Dégâts de Terre · Puissance 25' },
  { name: 'Katon', desc: 'Dégâts de Feu · Puissance 25' },
  { name: 'Raiton', desc: 'Dégâts de Foudre · Puissance 25' },
  { name: 'Hyuton', desc: 'Dégâts de Glace · Puissance 25' },
  { name: 'Futon', desc: 'Dégâts de Vent · Puissance 25' },
  { name: 'Bunshin', desc: 'Clone qui encaisse une attaque à votre place' },
  { name: 'Shuriken Fuma', desc: 'Shuriken géant qui frappe l\'ennemi éloigné · Puissance 30' },
];

/** Objets d'**équipe** (effet global, pas ciblable sur un allié) : usage
 *  direct, sans sélection de cible. */
export const NON_TARGETABLE_ITEMS = new Set(['Bois', 'Repousse', 'Corde Sortie']);
