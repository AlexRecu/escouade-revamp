// Types du hook de partie (useGame) : actions exposées, toasts, retour du hook.

import type {
  GameState,
  ExplorationState,
  RoomSummary,
  CombatState,
  GameOverRecap,
  FishResult,
} from '../types/game';
import type { ExplorationDirection, PendingLevelUp } from '../api/socket';

export type GameActions = {
  join: () => void;
  buy: (itemName: string) => void;
  sell: (itemId: string) => void;
  equip: (memberId: string, itemId: string, hand: 'right' | 'left') => void;
  useItem: (memberId: string, itemId: string, targetId?: string) => void;
  /** Crée un outil ninja (parchemin) — Ninja uniquement (ville ou donjon). */
  craftTool: (memberId: string, toolName: string) => void;
  rest: () => void;
  sanctuary: (targetId: string) => void;
  /** Lance un sort de soin (cible alliée) hors combat (ville ou donjon). */
  castSpell: (casterId: string, targetId: string, spellName: string) => void;
  /** Oublie une compétence/sort appris (Mage bleu) — ville ou donjon. */
  forgetAbility: (memberId: string, abilityName: string) => void;
  questBoard: () => void;
  acceptQuest: (questId: string) => void;
  /** Parler à un PNJ de la ville (dialogue + étapes de quête + récompenses). */
  talk: (npcName: string) => void;
  completeZone: (zoneId: string) => void;
  changeHub: (hubId: string) => void;
  caravan: (destHubId: string) => void;
  leave: () => void;
  // Exploration des donjons.
  explorationEnter: (dungeonId: string) => void;
  explorationMove: (direction: ExplorationDirection) => void;
  explorationRest: () => void;
  explorationUseWood: () => void;
  explorationChest: () => void;
  explorationBloodRitual: () => void;
  explorationFish: () => void;
  explorationFishMateus: () => void;
  /** Réinitialise le résultat de pêche (après révélation). */
  clearFishResult: () => void;
  explorationExit: () => void;
  // Combat interactif.
  combatPlace: (unitId: string, position: { row: number; col: number }) => void;
  combatConfirmPlacement: () => void;
  combatMove: (unitId: string, position: { row: number; col: number }) => void;
  combatAct: (
    unitId: string,
    action: 'attack' | 'spell' | 'skill' | 'item' | 'combo' | 'summonEon',
    targetId: string | null,
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any; combo?: string[]; eon?: { name: string } }
  ) => void;
  combatEndTurn: (unitId: string) => void;
  combatAiStep: () => void;
  combatFlee: () => void;
  combatEnd: () => void;
  /** Valide la fin du combat (quitte l'écran de relecture → exploration). */
  confirmCombatEnd: () => void;
  /** Soumet les choix de stat / évolution pour les montées de niveau
   *  reportées. Une entrée par personnage : `allocations` = { stat → nb de
   *  points à allouer } (répartition libre). */
  combatSubmitStats: (choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[]) => void;
  // Lobby de parties (multi-joueurs).
  partyList: () => void;
  partyCreate: (opts: { name?: string; isPublic?: boolean; maxPlayers?: number }) => void;
  partyJoin: (roomId: string, isSpectator?: boolean) => void;
  partyLeave: () => void;
  /** Sauvegarde explicite de la partie (bouton disquette). */
  partySave: () => void;
  /** Renomme la partie courante (bouton crayon, hôte uniquement). */
  partyRename: (name: string) => void;
  /** Supprime définitivement la partie (bouton poubelle, hôte uniquement).
   *  `roomId` optionnel : suppression depuis le lobby (room ciblée) ou room courante. */
  partyDelete: (roomId?: string) => void;
  /** Crée le personnage du joueur (job + stats réparties + avatar). */
  partyCreateCharacter: (data: {
    name: string;
    job: string;
    stats: Record<string, number>;
    avatar?: string | null;
  }) => void;
};

/** Notification éphémère (toast) affichée en surimpression. */
export type Toast = { id: number; message: string; type: 'info' | 'success' | 'error' };

export type UseGame = {
  state: GameState | null;
  logs: string[];
  connected: boolean;
  actions: GameActions;
  /** Notifications éphémères (toasts) à afficher en surimpression. */
  toasts: Toast[];
  /** Liste des parties publiques (pour le lobby). */
  rooms: RoomSummary[];
  /** true tant que la liste des parties n'a pas été reçue (spinner lobby). */
  roomsLoading: boolean;
  /** Dernière erreur serveur (ex. création de personnage refusée). */
  error: string | null;
  /** true si le joueur est dans une partie (room) — sinon il est au lobby. */
  inRoom: boolean;
  /** État d'exploration courant (null si l'équipe n'est pas dans un donjon). */
  exploration: ExplorationState | null;
  /** État de combat courant (null si pas de combat en cours). */
  combat: CombatState | null;
  /** Résultat de pêche en cours (Lac de Qual-Chen) — null si pas de pêche. */
  fishResult: FishResult | null;
  /** true si on est en phase de **validation de fin de combat** (relecture du
   *  journal : dégâts + butin/XP + montée de niveau) avant de passer à la suite. */
  combatEndPending: boolean;
  /** Logs de butin/XP capturés pendant la phase de validation (pour l'écran
   *  de relecture, en complément du journal de combat). */
  combatEndLogs: string[];
  /** Montées de niveau reportées (stat à choisir) — non vide = afficher
   *  l'écran de choix de stat. */
  pendingLevelUps: PendingLevelUp[];
  /** Récap de **game over** (mode difficile) — non null = afficher l'écran. */
  gameOver: GameOverRecap | null;
  /** Ferme l'écran de game over (retour au lobby). */
  dismissGameOver: () => void;
  /**
   * Enregistre un callback appelé quand le donjon est terminé (porte de
   * sortie atteinte) → le front peut revenir à la mappemonde (auto-sortie).
   */
  setExplorationExitedHandler: (cb: (() => void) | null) => void;
  /**
   * Enregistre un callback appelé quand la connexion socket est **refusée**
   * (token invalide ou expiré) → le front peut renvoyer vers l'écran de
   * connexion (re-login).
   */
  setAuthErrorHandler: (cb: (() => void) | null) => void;
};
