// Client Socket.IO typé pour les interactions de ville (temps réel).

import { io, Socket } from 'socket.io-client';
import { getToken } from './auth';
import type { GameState, ExplorationState, GameOverRecap } from '../types/game';

let socket: Socket | null = null;

/**
 * Connecte (ou reconnecte) le socket avec le token JWT.
 * En dev, Vite proxy `/` vers le backend (même origine) → on ne précise pas
 * d'URL : le socket utilise l'origine courante.
 */
export function connectSocket(): Socket {
  if (socket?.connected) return socket;
  const token = getToken();
  socket = io({
    auth: { token: token ?? '' },
    transports: ['websocket', 'polling'],
  });
  return socket;
}

/** Déconnecte le socket. */
export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}

// ── Actions (client → serveur) ─────────────────────────────────────────────

export const hubJoin = (): void => { socket?.emit('hub:join', {}); };
export const hubBuy = (itemName: string): void => { socket?.emit('hub:buy', { itemName }); };
export const hubSell = (itemId: string): void => { socket?.emit('hub:sell', { itemId }); };
export const hubEquip = (memberId: string, itemId: string, hand: 'right' | 'left'): void => {
  socket?.emit('hub:equip', { memberId, itemId, hand });
};
export const hubUseItem = (memberId: string, itemId: string): void => {
  socket?.emit('hub:useItem', { memberId, itemId });
};
export const hubRest = (): void => { socket?.emit('hub:rest', {}); };
export const hubSanctuary = (targetId: string): void => { socket?.emit('hub:sanctuary', { targetId }); };
/** Lance un sort de soin (cible alliée) hors combat en ville. */
export const hubCastSpell = (casterId: string, targetId: string, spellName: string): void => {
  socket?.emit('hub:castSpell', { casterId, targetId, spellName });
};
/** Oublie une compétence/sort appris (Mage bleu) en ville. */
export const hubForgetAbility = (memberId: string, abilityName: string): void => {
  socket?.emit('hub:forgetAbility', { memberId, abilityName });
};
export const hubQuestBoard = (): void => { socket?.emit('hub:questBoard', {}); };
export const hubAcceptQuest = (questId: string): void => { socket?.emit('hub:acceptQuest', { questId }); };
/** Parler à un PNJ de la ville (dialogue + étapes de quête + récompenses). */
export const hubTalk = (npcName: string): void => { socket?.emit('hub:talk', { npcName }); };
export const hubChangeHub = (hubId: string): void => { socket?.emit('hub:changeHub', { hubId }); };
export const hubCaravan = (destHubId: string): void => { socket?.emit('hub:caravan', { destHubId }); };
export const hubCompleteZone = (zoneId: string): void => { socket?.emit('hub:completeZone', { zoneId }); };
export const hubLeave = (): void => { socket?.emit('hub:leave', {}); };

// ── Exploration des donjons (client → serveur) ─────────────────────────────

export type ExplorationDirection = 'north' | 'south' | 'east' | 'west';

export const explorationEnter = (dungeonId: string): void => {
  socket?.emit('exploration:enter', { dungeonId });
};
export const explorationMove = (direction: ExplorationDirection): void => {
  socket?.emit('exploration:move', { direction });
};
export const explorationRest = (): void => { socket?.emit('exploration:rest', {}); };
/** Utilise l'objet « Bois » : allume un feu de camp sur la case courante (vide). */
export const explorationUseWood = (): void => { socket?.emit('exploration:useWood', {}); };
export const explorationChest = (): void => { socket?.emit('exploration:chest', {}); };
/** Rituel de la porte de sang (Phase D) : consomme le « Cœur de sang » et débloque la porte adjacente. */
export const explorationBloodRitual = (): void => { socket?.emit('exploration:bloodRitual', {}); };
/** Pêche (Lac de Qual-Chen) : le serveur fait le roll et renvoie le résultat. */
export const explorationFish = (): void => { socket?.emit('exploration:fish', {}); };
/** Combat contre Mateus (appelé à la fin de l'animation de pêche). */
export const explorationFishMateus = (): void => { socket?.emit('exploration:fishMateus', {}); };
export const explorationExit = (): void => { socket?.emit('exploration:exit', {}); };
/** Équipe une arme du sac en main droite/gauche pendant le donjon. */
export const explorationEquip = (memberId: string, itemId: string, hand: 'right' | 'left'): void => {
  socket?.emit('exploration:equip', { memberId, itemId, hand });
};
/** Utilise un consommable du sac pendant le donjon (cible = `targetId`, défaut soi). */
export const explorationUseItem = (memberId: string, itemId: string, targetId?: string): void => {
  socket?.emit('exploration:useItem', { memberId, itemId, targetId });
};
/** Lance un sort de soin (cible alliée) hors combat pendant le donjon. */
export const explorationCastSpell = (casterId: string, targetId: string, spellName: string): void => {
  socket?.emit('exploration:castSpell', { casterId, targetId, spellName });
};
/** Oublie une compétence/sort appris (Mage bleu) pendant le donjon. */
export const explorationForgetAbility = (memberId: string, abilityName: string): void => {
  socket?.emit('exploration:forgetAbility', { memberId, abilityName });
};
/** Crée un outil ninja (parchemin) pendant le donjon (Ninja uniquement). */
export const explorationCraftTool = (memberId: string, toolName: string): void => {
  socket?.emit('exploration:craftTool', { memberId, toolName });
};
/** Crée un outil ninja (parchemin) en ville (Ninja uniquement). */
export const hubCraftTool = (memberId: string, toolName: string): void => {
  socket?.emit('hub:craftTool', { memberId, toolName });
};

// ── Combat interactif (client → serveur) ───────────────────────────────────

/** Phase de placement : repositionne un héros sur les 2 lignes du bas. */
export const combatPlace = (unitId: string, position: { row: number; col: number }): void => {
  socket?.emit('combat:place', { unitId, position });
};
/** Valide le placement et démarre le combat. */
export const combatConfirmPlacement = (): void => {
  socket?.emit('combat:confirmPlacement', {});
};
export const combatMove = (unitId: string, position: { row: number; col: number }): void => {
  socket?.emit('combat:move', { unitId, position });
};
export const combatAct = (
  unitId: string,
  action: 'attack' | 'spell' | 'skill' | 'item' | 'combo' | 'summonEon',
  targetId: string | null,
  extra?: { spell?: { name: string }; skill?: { name: string }; item?: any; combo?: string[]; eon?: { name: string } }
): void => {
  socket?.emit('combat:act', { unitId, action, targetId, extra });
};
export const combatEndTurn = (unitId: string): void => {
  socket?.emit('combat:endTurn', { unitId });
};
/** Un tour IA à la fois (animation des ennemis un par un). */
export const combatAiStep = (): void => { socket?.emit('combat:aiStep', {}); };
export const combatFlee = (): void => { socket?.emit('combat:flee', {}); };
/** Fin de combat : le serveur applique le butin / la défaite et renvoie l'état d'exploration. */
export const combatEnd = (): void => { socket?.emit('combat:end', {}); };
/** Soumet les choix de stat / évolution pour les montées de niveau reportées.
 *  Une entrée par personnage : `allocations` = { stat → nb de points à
 *  allouer } (répartition libre, bornée par les points disponibles). */
export const combatSubmitStats = (choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[]): void => {
  socket?.emit('combat:submitStats', { choices });
};

// ── Abonnements (serveur → client) ─────────────────────────────────────────

export function onState(cb: (state: GameState) => void): void {
  socket?.on('hub:state', ({ state }: { state: GameState }) => cb(state));
}

export function onLog(cb: (logs: string[]) => void): void {
  socket?.on('hub:log', ({ logs }: { logs: string[] }) => cb(logs));
}

export function onQuests(cb: (quests: unknown[]) => void): void {
  socket?.on('hub:quests', ({ quests }: { quests: unknown[] }) => cb(quests));
}

export function onError(cb: (message: string) => void): void {
  socket?.on('error', ({ message }: { message: string }) => cb(message));
}

/** Émis par le serveur pour une notification éphémère (toast) : sauvegarde,
 *  nouvel aventurier, renommage de partie… */
export function onToast(cb: (toast: { message: string; type: 'info' | 'success' | 'error' }) => void): void {
  socket?.on('toast', (t: { message: string; type: 'info' | 'success' | 'error' }) => cb(t));
}

// ── Abonnements exploration (serveur → client) ─────────────────────────────

export function onExplorationState(cb: (state: ExplorationState) => void): void {
  socket?.on('exploration:state', ({ state }: { state: ExplorationState }) => cb(state));
}

export function onExplorationLog(cb: (logs: string[]) => void): void {
  socket?.on('exploration:log', ({ logs }: { logs: string[] }) => cb(logs));
}

/** Émis quand le donjon est terminé (porte de sortie atteinte) → auto-sortie. */
export function onExplorationExited(cb: () => void): void {
  socket?.on('exploration:exited', () => cb());
}

/** Évolution de classe proposée (fenêtre d'évolution). */
export type EvolutionView = {
  name: string;
  /** Passif accordé par l'évolution. */
  specialAbility: string;
  /** Description de l'orientation de la classe. */
  description: string;
  /** Bonus de stats accordés par l'évolution. */
  bonuses: {
    strength: number; dexterity: number; endurance: number;
    mana: number; intelligence: number; perception: number; charisma: number;
  };
  /** Bonus d'AP maximum (ex. Samouraï : +2). */
  apBonus?: number;
  /** Compétences débloquées par l'évolution (avec leur niveau). */
  skills: { level: number; name: string; description: string }[];
  /** Sorts débloqués par l'évolution (avec leur niveau). */
  spells: { level: number; name: string }[];
};

/** Montée de niveau reportée (stat à choisir) + compétences/sorts appris. */
/**
 * Montée de niveau reportée, vue pour le front. **Une entrée par personnage**
 * (les montées multiples sont fusionnées) : `statPoints` = le nombre de points
 * de stat à répartir (1 par montée).
 */
export type PendingLevelUp = {
  characterId: string;
  name: string;
  /** Niveau final du personnage (après les montées). */
  level: number;
  /** Nombre de **points de stat à répartir** (1 par montée de niveau). */
  statPoints: number;
  /** Compétences débloquées par les montées en attente. */
  newSkills?: string[];
  /** Sorts débloqués par les montées en attente. */
  newSpells?: string[];
  /** Évolutions de classe disponibles (niveau requis atteint, pas encore évolué). */
  evolutions?: EvolutionView[];
  /** true si le joueur doit choisir une **évolution** (obligatoire). */
  evolution?: boolean;
};

/** Émis après une victoire avec montée de niveau : les montées reportées
 *  (stat à choisir par le joueur) pour l'écran de choix. */
export function onExplorationLevelUps(cb: (levelUps: PendingLevelUp[]) => void): void {
  socket?.on('exploration:levelUps', ({ levelUps }: { levelUps: PendingLevelUp[] }) => cb(levelUps));
}

/** Résultat d'une pêche (Lac de Qual-Chen) : le front anime la phase de pêche
 *  puis révèle le résultat à la seconde `atSecond`. */
export function onExplorationFishResult(
  cb: (r: { outcome: 'fish' | 'mateus' | 'nothing'; atSecond: number; onMateusTile: boolean }) => void
): void {
  socket?.on('exploration:fishResult', (r: { outcome: 'fish' | 'mateus' | 'nothing'; atSecond: number; onMateusTile: boolean }) => cb(r));
}

/** Émis à chaque action de combat (état du plateau + actions disponibles). */
export function onCombatState(cb: (state: import('../types/game').CombatState) => void): void {
  socket?.on('combat:state', ({ state }: { state: import('../types/game').CombatState }) => cb(state));
}

// ── Lobby de parties (multi-joueurs) ───────────────────────────────────────

import type { RoomSummary } from '../types/game';

/** Liste les parties publiques (pour le lobby). */
export const partyList = (): void => { socket?.emit('party:list', {}); };

/** Crée une nouvelle partie (l'appelant en devient l'hôte). */
export const partyCreate = (opts: { name?: string; isPublic?: boolean; maxPlayers?: number; difficulty?: 'easy' | 'hard' }): void => {
  socket?.emit('party:create', opts);
};

/** Rejoint une partie existante (en tant que joueur ou spectateur). */
export const partyJoin = (roomId: string, isSpectator = false): void => {
  socket?.emit('party:join', { roomId, isSpectator });
};

/** Quitte la partie courante (retour au lobby). */
export const partyLeave = (): void => { socket?.emit('party:leave', {}); };

/** Sauvegarde explicite de la partie (bouton disquette). */
export const partySave = (): void => { socket?.emit('party:save', {}); };

/** Renomme la partie courante (bouton crayon, hôte uniquement). */
export const partyRename = (name: string): void => { socket?.emit('party:rename', { name }); };

/** Supprime définitivement la partie (bouton poubelle, hôte uniquement).
 *  `roomId` optionnel : s'il est fourni (suppression depuis le lobby), on
 *  supprime cette room ; sinon on supprime la room courante du joueur. */
export const partyDelete = (roomId?: string): void => { socket?.emit('party:delete', roomId ? { roomId } : {}); };

/** Crée le personnage du joueur (job + stats réparties + avatar). */
export const partyCreateCharacter = (data: {
  name: string;
  job: string;
  stats: Record<string, number>;
  avatar?: string | null;
}): void => { socket?.emit('party:createCharacter', data); };

/** Liste des parties (réponse à `party:list`). */
export function onPartyList(cb: (rooms: RoomSummary[]) => void): void {
  socket?.on('party:list', ({ rooms }: { rooms: RoomSummary[] }) => cb(rooms));
}

/** Émis quand une partie est créée/rejointe/quitte → rafraîchir le lobby. */
export function onPartyUpdated(cb: () => void): void {
  socket?.on('party:updated', () => cb());
}

/** Émis quand la partie est renommée (hôte) → met à jour le nom dans le header
 *  SANS réémettre `hub:state` (qui resetterait l'exploration/combat en cours). */
export function onPartyRenamed(cb: (name: string) => void): void {
  socket?.on('party:renamed', ({ name }: { name: string }) => cb(name));
}

/** Émis quand le joueur quitte sa partie → retour au lobby. */
export function onPartyLeft(cb: () => void): void {
  socket?.on('party:left', () => cb());
}

/** Émis en cas de **défaite / game over** (équipe anéantie) : récapitulatif
 *  (dernier héros tombé + tueur + log du dernier tour). En mode difficile la
 *  partie est supprimée ; en mode facile l'équipe est ramenée en ville. */
export function onGameOver(cb: (recap: GameOverRecap) => void): void {
  socket?.on('game:over', ({ recap }: { recap: GameOverRecap }) => cb(recap));
}
