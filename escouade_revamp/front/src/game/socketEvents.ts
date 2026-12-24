// Abonnement aux événements Socket.IO de la partie.
//
// Regroupe tout le bloc d'abonnements (`onState`, `onCombatState`,
// `onExploration*`, `onParty*`, `onGameOver`…) qui, dans le hook `useGame`,
// occupait la quasi-totalité du `useEffect` de connexion. Le hook ne fait
// plus que `subscribeGameEvents(socket, cbs)` : l'état (setters/refs) est
// passé en paramètre, la logique de câblage est ici.
//
// ⚠️ La logique est déplacée **telle quelle** (pas de changement de
// comportement) : les refs miroir (`combatEndPendingRef`, `confirmEndRef`,
// `exitedDeferredRef`) et les commentaires de race conditions sont conservés.

import type { Socket } from 'socket.io-client';
import {
  disconnectSocket,
  hubJoin,
  partyList,
  combatEnd,
  onState,
  onLog,
  onError,
  onToast,
  onExplorationState,
  onExplorationLog,
  onExplorationExited,
  onExplorationLevelUps,
  onExplorationFishResult,
  onCombatState,
  onPartyList,
  onPartyUpdated,
  onPartyRenamed,
  onPartyLeft,
  onGameOver,
} from '../api/socket';
import type {
  GameState,
  ExplorationState,
  RoomSummary,
  CombatState,
  GameOverRecap,
  FishResult,
} from '../types/game';
import type { PendingLevelUp } from '../api/socket';

/**
 * Setters + refs miroir + callbacks dont le bloc d'abonnements a besoin.
 * Passés par le hook `useGame` (qui en est le propriétaire).
 */
export type GameEventCbs = {
  setConnected: (v: boolean) => void;
  setState: React.Dispatch<React.SetStateAction<GameState | null>>;
  setError: (v: string | null) => void;
  setExploration: (v: ExplorationState | null) => void;
  setCombat: (v: CombatState | null) => void;
  setLogs: React.Dispatch<React.SetStateAction<string[]>>;
  setCombatEndPending: (v: boolean) => void;
  setCombatEndLogs: React.Dispatch<React.SetStateAction<string[]>>;
  setPendingLevelUps: (v: PendingLevelUp[]) => void;
  setFishResult: (v: FishResult | null) => void;
  setRooms: (v: RoomSummary[]) => void;
  setRoomsLoading: (v: boolean) => void;
  setGameOver: (v: GameOverRecap | null) => void;
  pushLogs: (newLogs: string[]) => void;
  pushToast: (message: string, type: 'info' | 'success' | 'error') => void;
  // Refs miroir (mutées par les handlers, lues sans resouscrire le socket).
  joinedRef: React.MutableRefObject<boolean>;
  lastRoomIdRef: React.MutableRefObject<string | null>;
  combatEndPendingRef: React.MutableRefObject<boolean>;
  exitedDeferredRef: React.MutableRefObject<boolean>;
  exitedHandlerRef: React.MutableRefObject<(() => void) | null>;
  authErrorHandlerRef: React.MutableRefObject<(() => void) | null>;
  confirmEndRef: React.MutableRefObject<boolean>;
};

/**
 * Câble tous les événements de la partie sur le socket. Retourne la fonction
 * de nettoyage (à appeler dans le `return` du `useEffect`).
 */
export function subscribeGameEvents(socket: Socket, cbs: GameEventCbs): () => void {
  const {
    setConnected, setState, setError, setExploration, setCombat, setLogs,
    setCombatEndPending, setCombatEndLogs, setPendingLevelUps, setFishResult,
    setRooms, setRoomsLoading, setGameOver, pushLogs, pushToast,
    joinedRef, lastRoomIdRef, combatEndPendingRef, exitedDeferredRef,
    exitedHandlerRef, authErrorHandlerRef, confirmEndRef,
  } = cbs;

  socket.on('connect', () => setConnected(true));
  socket.on('disconnect', () => setConnected(false));
  // Connexion refusée par le serveur (token invalide/expiré) → on renvoie
  // vers l'écran de connexion pour que le joueur se reconnecte.
  socket.on('connect_error', (err: Error) => {
    if (err?.message?.includes('Authentication error')) {
      setConnected(false);
      authErrorHandlerRef.current?.();
    }
  });

  onState((s) => {
    setState(s);
    setError(null); // un état valide efface la dernière erreur
    // Un état de **ville** reçu = l'équipe n'est plus dans le donjon. On
    // invalide l'état d'exploration/combat en mémoire : sinon un ancien état
    // d'exploration (PV bas, avant un soin à l'auberge) persisterait et le
    // PartySidebar le fusionnerait sur l'état de ville → PV « redescendus ».
    setExploration(null);
    setCombat(null);
    // Changement de partie (ou retour au lobby) : on vide le journal pour
    // ne pas afficher les logs de l'ancienne session (le serveur ne pousse
    // pas d'historique, le journal est purement client).
    const roomId = s?.room?.roomId ?? null;
    if (roomId !== lastRoomIdRef.current) {
      lastRoomIdRef.current = roomId;
      setLogs([]);
      setCombatEndLogs([]);
    }
  });
  onLog(pushLogs);
  onError((msg) => {
    setError(msg);
    pushLogs([`⚠️ ${msg}`]);
  });
  onToast((t) => pushToast(t.message, t.type));
  onExplorationState((s) => {
    setExploration(s);
    // Un nouvel état d'exploration = le combat est terminé (butin/défaite
    // appliqués). En phase de validation de fin de combat, on NE quitte PAS
    // la vue de combat (le joueur relit le journal) ; sinon on quitte.
    if (!combatEndPendingRef.current) setCombat(null);
  });
  onExplorationLog((newLogs) => {
    pushLogs(newLogs);
    // En phase de validation, on capture les logs de butin/XP pour l'écran
    // de relecture (ils arrivent via exploration:log après combatEnd).
    if (combatEndPendingRef.current) {
      setCombatEndLogs((prev) => [...prev, ...newLogs]);
    }
  });
  onExplorationExited(() => {
    // Sortie de donjon : en phase de validation, on diffère la navigation
    // vers la mappemonde (le joueur valide d'abord la fin du combat).
    if (combatEndPendingRef.current) {
      exitedDeferredRef.current = true;
      return;
    }
    setExploration(null);
    setPendingLevelUps([]);
    exitedHandlerRef.current?.();
  });
  // Montées de niveau reportées → on affiche l'écran de choix de stat.
  onExplorationLevelUps((levelUps) => {
    setPendingLevelUps(levelUps);
  });
  // Résultat de pêche (Lac de Qual-Chen) : le front anime puis révèle.
  onExplorationFishResult((r) => {
    setFishResult(r);
  });
  // Combat : on met à jour l'état du plateau. Quand le combat est terminé
  // (result !== "ongoing"), on demande au serveur d'appliquer le résultat
  // (butin / défaite) → il renvoie l'état d'exploration et on quitte le combat.
  // Si le réglage « valider la fin du combat » est actif, on entre en phase
  // de relecture (on garde l'écran de combat visible) au lieu de quitter.
  onCombatState((s) => {
    setCombat(s);
    if (s.result !== 'ongoing') {
      // La relecture (butin/XP/XP) n'a de sens que pour une **victoire**.
      // Défaite / fuite : pas de butin à relire → on ne capture PAS les
      // logs d'exploration suivants (sinon « Rencontre », … seraient
      // stylés comme du butin en haut du journal, comme pour une victoire).
      if (s.result === 'victory' && confirmEndRef.current) {
        setCombatEndPending(true);
        // Synchronisation **immédiate** du ref miroir : la réponse du serveur
        // (exploration:state) arrive avant le re-rendu React. Sans ça,
        // onExplorationState lit combatEndPendingRef.current = false et fait
        // setCombat(null) → on quitte l'écran de relecture, et la popup de
        // choix de stat est masquée par !combatEndPending (race condition).
        combatEndPendingRef.current = true;
        setCombatEndLogs([]);
        exitedDeferredRef.current = false;
      } else {
        setCombatEndPending(false);
        combatEndPendingRef.current = false;
        setCombatEndLogs([]);
      }
      combatEnd();
    } else if (!combatEndPendingRef.current) {
      // Nouveau combat en cours : on remet l'état de relecture à zéro.
      // Sinon, après une défaite (qui ramène à l'auberge sans écran de
      // relecture à valider), `combatEndPending` resterait `true` et les
      // logs d'aventure du combat suivant (Rencontre, …) seraient capturés
      // dans `combatEndLogs` → affichés en haut du narrateur avec le
      // highlight loot, alors que le combat vient de commencer.
      setCombatEndPending(false);
      setCombatEndLogs([]);
    }
  });

  // Lobby de parties : liste des parties publiques + rafraîchissement à
  // chaque création/rejoindre/quitte. Quand le joueur quitte sa partie,
  // on retourne au lobby (state nulle → inRoom false).
  onPartyList((rs) => {
    setRooms(rs);
    setRoomsLoading(false);
  });
  onPartyUpdated(() => partyList());
  onPartyRenamed((name) => {
    // Met à jour le nom de la room SANS toucher à exploration/combat.
    setState((prev) => prev?.room ? { ...prev, room: { ...prev.room, name } } : prev);
  });
  onPartyLeft(() => {
    setState(null);
    setExploration(null);
    partyList();
  });
  // Game over (mode difficile) : on affiche l'écran de récap. La partie est
  // supprimée côté serveur ; le joueur retourne au lobby en fermant l'écran.
  onGameOver((recap) => {
    setCombat(null);
    setExploration(null);
    setGameOver(recap);
  });

  // Une fois connecté : demande l'état de la room courante (si le joueur en
  // est dans une) + la liste des parties pour le lobby.
  const onConnect = () => {
    if (!joinedRef.current) {
      joinedRef.current = true;
      hubJoin();
      partyList();
    }
  };
  socket.on('connect', onConnect);
  if (socket.connected) onConnect();

  // Filet de sécurité : si la 1re liste des parties n'arrive pas (requête
  // échouée / socket instable au démarrage), on lève le spinner après 5 s
  // pour ne jamais bloquer le lobby (le bouton « Actualiser » reste dispo).
  const roomsTimeout = window.setTimeout(() => setRoomsLoading(false), 5000);

  return () => {
    socket.off('connect', onConnect);
    window.clearTimeout(roomsTimeout);
    disconnectSocket();
  };
}
