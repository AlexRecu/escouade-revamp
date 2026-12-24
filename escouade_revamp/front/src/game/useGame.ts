// Hook de partie : gère la connexion Socket.IO et l'état de session (temps réel).
//
// Découpage :
//  - les types (`GameActions`, `Toast`, `UseGame`) sont dans `./types`.
//  - le bloc d'abonnements socket est dans `./socketEvents`
//    (`subscribeGameEvents`). Le hook ne fait plus que l'état + les actions.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameState, ExplorationState, RoomSummary, CombatState, GameOverRecap, FishResult } from '../types/game';
import {
  connectSocket,
  hubJoin,
  hubBuy,
  hubSell,
  hubEquip,
  hubUseItem,
  hubCraftTool,
  hubRest,
  hubSanctuary,
  hubCastSpell,
  hubForgetAbility,
  hubQuestBoard,
  hubAcceptQuest,
  hubTalk,
  hubCompleteZone,
  hubChangeHub,
  hubCaravan,
  hubLeave,
  explorationEnter,
  explorationMove,
  explorationRest,
  explorationUseWood,
  explorationChest,
  explorationBloodRitual,
  explorationFish,
  explorationFishMateus,
  explorationExit,
  explorationEquip,
  explorationUseItem,
  explorationCastSpell,
  explorationForgetAbility,
  explorationCraftTool,
  combatPlace,
  combatConfirmPlacement,
  combatMove,
  combatAct,
  combatEndTurn,
  combatAiStep,
  combatFlee,
  combatEnd,
  combatSubmitStats,
  partyList,
  partyCreate,
  partyJoin,
  partyLeave,
  partySave,
  partyRename,
  partyDelete,
  partyCreateCharacter,
  type PendingLevelUp,
} from '../api/socket';
import { subscribeGameEvents } from './socketEvents';
import type { GameActions, Toast, UseGame } from './types';

// Types re-exportés depuis ./types (pour ne pas casser les imports existants).
export type { GameActions, Toast, UseGame } from './types';

/**
 * Hook qui connecte le socket (avec le token JWT), rejoint la ville courante
 * et expose l'état de session + les actions. L'état est mis à jour en temps
 * réel à chaque action (le serveur renvoie l'état sérialisé).
 *
 * @param token le token JWT courant (null si pas connecté). Quand il passe de
 *   null à une valeur (premier login), le socket est **re-connecté** avec le
 *   token — sinon il serait connecté sans token et refusé par le middleware.
 */
export function useGame(token: string | null, confirmCombatEnd = false): UseGame {
  const [state, setState] = useState<GameState | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const [exploration, setExploration] = useState<ExplorationState | null>(null);
  const [combat, setCombat] = useState<CombatState | null>(null);
  // Phase de validation de fin de combat (relecture du journal avant de
  // passer à la suite). `combatEndPending` = on est en relecture ;
  // `combatEndLogs` = logs de butin/XP capturés pendant la relecture.
  const [combatEndPending, setCombatEndPending] = useState(false);
  const [combatEndLogs, setCombatEndLogs] = useState<string[]>([]);
  // Résultat de pêche en cours (Lac de Qual-Chen) : le front anime la phase
  // de pêche puis révèle le résultat à la seconde `atSecond`.
  const [fishResult, setFishResult] = useState<FishResult | null>(null);
  const [pendingLevelUps, setPendingLevelUps] = useState<PendingLevelUp[]>([]);
  const [gameOver, setGameOver] = useState<GameOverRecap | null>(null);
  // Refs miroir (lues par les handlers socket, qui sont dans une closure aux
  // deps [pushLogs, pushToast, token] — on évite de resouscrire le socket à
  // chaque changement de réglage).
  const confirmEndRef = useRef(confirmCombatEnd);
  confirmEndRef.current = confirmCombatEnd;
  const combatEndPendingRef = useRef(false);
  combatEndPendingRef.current = combatEndPending;
  // Sortie de donjon différée : si le combat se termine ET que le donjon est
  // quitté (cas rare), on diffère la navigation vers la mappemonde jusqu'à la
  // validation de fin de combat.
  const exitedDeferredRef = useRef(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  // true tant que la 1re liste des parties n'a pas été reçue (spinner lobby).
  const [roomsLoading, setRoomsLoading] = useState(true);
  // Notifications éphémères (toasts) : sauvegarde, nouvel aventurier, renommage.
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Compteur d'ids de toasts (stable, hors render).
  const toastIdRef = useRef(0);
  // Dernière erreur serveur (ex. création de personnage refusée) — affichée
  // dans l'écran courant puis effacée au prochain état valide.
  const [error, setError] = useState<string | null>(null);
  const joinedRef = useRef(false);
  // Callback d'auto-sortie (donjon terminé) — stocké en ref pour ne pas
  // resouscrire l'abonnement à chaque render.
  const exitedHandlerRef = useRef<(() => void) | null>(null);
  // Id de la room courante (pour détecter le changement de partie et vider
  // le journal — les logs sont purement client, le serveur ne pousse pas
  // d'historique).
  const lastRoomIdRef = useRef<string | null>(null);
  // Callback d'erreur d'auth (token invalide/expiré) — renvoie vers le login.
  const authErrorHandlerRef = useRef<(() => void) | null>(null);

  const pushLogs = useCallback((newLogs: string[]) => {
    setLogs((prev) => [...prev, ...newLogs].slice(-60));
  }, []);

  // Ajoute un toast (auto-dismiss après 3,5 s). L'auto-dismiss est géré par
  // setTimeout : on retire le toast par son id quand le délai est écoulé.
  const pushToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const setExplorationExitedHandler = useCallback((cb: (() => void) | null) => {
    exitedHandlerRef.current = cb;
  }, []);

  const setAuthErrorHandler = useCallback((cb: (() => void) | null) => {
    authErrorHandlerRef.current = cb;
  }, []);

  const dismissGameOver = useCallback(() => {
    const mode = gameOver?.mode;
    setGameOver(null);
    if (mode === 'hard') {
      // Game over définitif : retour au lobby.
      setState(null);
      setExploration(null);
      setCombat(null);
      partyList();
    }
    // mode easy : on reste en ville (l'état est déjà à jour via hub:state).
  }, [gameOver, partyList]);

  useEffect(() => {
    // Pas de token (pas connecté) → pas de socket. On attend le login.
    if (!token) {
      setConnected(false);
      return;
    }

    // Nouveau token = nouveau joueur → on doit re-rejoindre la ville.
    joinedRef.current = false;

    const socket = connectSocket();
    // Tout le câblage des événements est dans ./socketEvents (subscribeGameEvents).
    const cleanup = subscribeGameEvents(socket, {
      setConnected, setState, setError, setExploration, setCombat, setLogs,
      setCombatEndPending, setCombatEndLogs, setPendingLevelUps, setFishResult,
      setRooms, setRoomsLoading, setGameOver, pushLogs, pushToast,
      joinedRef, lastRoomIdRef, combatEndPendingRef, exitedDeferredRef,
      exitedHandlerRef, authErrorHandlerRef, confirmEndRef,
    });

    return cleanup;
  }, [pushLogs, pushToast, token]);

  // Le joueur est dans une partie si l'état reçu porte un bloc `room`.
  const inRoom = !!state?.room;

  const actions: GameActions = {
    join: hubJoin,
    buy: hubBuy,
    sell: hubSell,
    // En donjon, l'équipement/les objets opèrent sur l'équipe en mémoire de la
    // session (pas sur la partie DB, stale pendant le donjon).
    equip: (memberId, itemId, hand) =>
      exploration ? explorationEquip(memberId, itemId, hand) : hubEquip(memberId, itemId, hand),
    useItem: (memberId, itemId, targetId) =>
      exploration ? explorationUseItem(memberId, itemId, targetId) : hubUseItem(memberId, itemId),
    craftTool: (memberId, toolName) =>
      exploration ? explorationCraftTool(memberId, toolName) : hubCraftTool(memberId, toolName),
    rest: hubRest,
    sanctuary: hubSanctuary,
    // Sort de soin hors combat : en donjon, opère sur l'équipe en mémoire de
    // la session ; sinon (ville / mappemonde), sur la partie.
    castSpell: (casterId, targetId, spellName) =>
      exploration ? explorationCastSpell(casterId, targetId, spellName) : hubCastSpell(casterId, targetId, spellName),
    // Oublier une capacité apprise : en donjon, opère sur l'équipe en mémoire
    // de la session ; sinon (ville / mappemonde), sur la partie.
    forgetAbility: (memberId, abilityName) =>
      exploration ? explorationForgetAbility(memberId, abilityName) : hubForgetAbility(memberId, abilityName),
    questBoard: hubQuestBoard,
    acceptQuest: hubAcceptQuest,
    talk: hubTalk,
    completeZone: hubCompleteZone,
    changeHub: hubChangeHub,
    caravan: hubCaravan,
    leave: hubLeave,
    explorationEnter,
    explorationMove,
    explorationRest,
    explorationUseWood,
    explorationChest,
    explorationBloodRitual,
    explorationFish,
    explorationFishMateus,
    clearFishResult: () => setFishResult(null),
    explorationExit,
    combatPlace,
    combatConfirmPlacement,
    combatMove,
    combatAct,
    combatEndTurn,
    combatAiStep,
    combatFlee,
    combatEnd,
    confirmCombatEnd: () => {
      // Quitte l'écran de relecture → exploration (le butin/XP est déjà
      // appliqué par combatEnd, appelé à la détection de la fin du combat).
      setCombatEndPending(false);
      combatEndPendingRef.current = false;
      setCombatEndLogs([]);
      setCombat(null);
      // Si la sortie de donjon avait été différée, on la déclenche maintenant.
      if (exitedDeferredRef.current) {
        exitedDeferredRef.current = false;
        setExploration(null);
        setPendingLevelUps([]);
        exitedHandlerRef.current?.();
      }
    },
    combatSubmitStats: (choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[]) => {
      combatSubmitStats(choices);
      // On ferme l'écran de choix dès la soumission (l'état d'exploration
      // renvoyé par le serveur confirmera la mise à jour des stats).
      setPendingLevelUps([]);
    },
    partyList: () => {
      // Bouton « Actualiser » du lobby : on remonte le spinner le temps de la
      // requête (les rafraîchissements internes appellent `partyList` direct,
      // sans spinner, pour ne pas faire clignoter à chaque update).
      setRoomsLoading(true);
      partyList();
    },
    partyCreate,
    partyJoin,
    partyLeave,
    partySave,
    partyRename,
    partyDelete,
    partyCreateCharacter,
  };

  return { state, logs, connected, actions, rooms, roomsLoading, error, inRoom, exploration, combat, fishResult, combatEndPending, combatEndLogs, pendingLevelUps, gameOver, dismissGameOver, setExplorationExitedHandler, setAuthErrorHandler, toasts };
}
