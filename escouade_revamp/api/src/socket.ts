import { Server, Socket } from 'socket.io';
import { authMiddlewareSocket } from './middleware/authMiddleware';
import { HubSessionService } from './services/Hub/HubSessionService';
import { PartyRoomService } from './services/Hub/PartyRoomService';
import { ExplorationSessionService, Direction } from './services/dungeon/ExplorationSessionService';
import { WorldService } from './services/World/WorldService';
import { CombatSessionService } from './services/Battle/CombatSessionService';
import { PlayerModel } from './models/player.model';

/**
 * Câblage Socket.IO du mode ville (temps réel).
 *
 * Le front se connecte avec le token JWT (handshake.auth.token). Une fois
 * authentifié, le joueur envoie des **actions de ville** et reçoit l'état
 * sérialisé en retour. Chaque action est persistée (voir `HubSessionService`).
 *
 * Événements (client → serveur) :
 *  - `hub:join`        {}            → rejoint la ville courante
 *  - `hub:buy`         { itemName }  → achète un objet (consommable ou arme)
 *  - `hub:sell`        { itemId }    → revend un objet du sac
 *  - `hub:equip`       { memberId, itemId, hand } → équipe une arme (right/left)
 *  - `hub:rest`        {}            → nuit à l'auberge
 *  - `hub:sanctuary`   { targetId }  → ranime un allié mort
 *  - `hub:questBoard`  {}            → liste les quêtes disponibles
 *  - `hub:acceptQuest` { questId }   → accepte une quête
 *  - `hub:changeHub`   { hubId }     → entre dans une autre ville
 *  - `hub:completeZone`{ zoneId }    → termine une zone (démo) : monte worldLevel
 *  - `hub:leave`       {}            → quitte la ville
 *
 * Événements (serveur → client) :
 *  - `hub:state`  { state }   → état de session complet (après chaque action)
 *  - `hub:log`    { logs }    → logs de l'action
 *  - `hub:quests` { quests }  → quêtes disponibles (tableau)
 *  - `error`      { message } → erreur
 */
export const initializeSocket = (io: Server) => {
  io.use(authMiddlewareSocket);

  io.on('connection', async (socket: Socket) => {
    const playerId = socket.data.playerId as string;
    console.log(`🔌 Joueur connecté : ${playerId}`);

    // Charge le joueur (pseudo + room courante). Si le joueur est dans une
    // partie (room), on l'ajoute à la room Socket.IO pour recevoir le broadcast.
    const playerDoc = await PlayerModel.findById(playerId);
    const username = playerDoc?.username ?? 'Joueur';
    socket.data.username = username;
    socket.data.roomId = (playerDoc?.currentRoomId as string | null) ?? null;
    if (socket.data.roomId) socket.join(socket.data.roomId as string);

    /** Renvoie la room courante du joueur (null = mode solo). */
    const currentRoomId = (): string | null => (socket.data.roomId as string | null) ?? null;

    /**
     * Exécute une action de ville et diffuse le résultat.
     * - `broadcast=true` : émet à **toute la room** (multi-joueurs, l'équipe
     *   est partagée → tous les membres voient la mise à jour).
     * - `broadcast=false` : émet au seul joueur (solo).
     */
    const reply = async (action: () => Promise<any>, broadcast = false) => {
      try {
        const result = await action();
        const target = broadcast ? io.to(currentRoomId()!) : socket;
        if (result && result.state) target.emit('hub:state', { state: result.state });
        if (result && result.logs) target.emit('hub:log', { logs: result.logs });
        if (result && result.quests) target.emit('hub:quests', { quests: result.quests });
      } catch (err: any) {
        socket.emit('error', { message: err?.message ?? 'Erreur inconnue' });
      }
    };

    // ── Actions de ville (routées room / solo) ──────────────────────────────
    // Si le joueur est dans une partie (room), l'action mute l'état **partagé**
    // (PartyRoomService) et est diffusée à tous les membres. Sinon, mode solo
    // (HubSessionService).
    /**
     * Envoie l'état de la room courante au joueur (si le joueur en est dans
     * une) : état de ville, puis exploration, puis combat en cours. Sinon
     * (pas de room) ne renvoie **rien** → le front reste au lobby.
     *
     * Réutilisé par `hub:join` (demande du client) ET par le **push initial**
     * à la connexion (voir fin du handler) : le serveur pousse l'état de
     * lui-même, ce qui évite de perdre la 1re demande du client (envoyée
     * avant que les `socket.on` ne soient enregistrés, pendant le `findById`).
     */
    const sendInitialRoomState = async (s: Socket) => {
      try {
        const roomId = currentRoomId();
        if (!roomId) return; // pas de room → pas d'état (le front reste au lobby)
        const { room, session } = await PartyRoomService.getHubState(roomId);
        // On émet **d'abord** l'état de ville, **puis** l'état d'exploration :
        // le front `onState` remet `exploration` à null, donc l'état du donjon
        // doit arriver après pour que le front bascule bien sur la vue donjon.
        s.emit('hub:state', { state: PartyRoomService.serializeRoom(room, session) });
        const isDungeon = !!(await WorldService.getDungeonById(room.currentNodeId, room.worldSeed ?? undefined));
        if (isDungeon) {
          const explorationState = await ExplorationSessionService.ensureSession(roomId);
          if (explorationState) s.emit('exploration:state', { state: explorationState });
          // **Combat en cours** : si un combat était en cours avant la
          // reconnexion, on le restaure (la session d'exploration doit être en
          // mémoire d'abord — `ensureCombat` en a besoin pour les héros).
          const combatState = await CombatSessionService.ensureCombat(roomId);
          if (combatState) s.emit('combat:state', { state: combatState });
          // **Montées de niveau en attente** : si des points de stat / une
          // évolution restent à choisir (persistés sur les personnages), on
          // ré-émet l'écran de choix pour qu'il se réaffiche (plus de perte de
          // point en cas de bug / redémarrage).
          const explorationSession = ExplorationSessionService.getSession(roomId);
          if (explorationSession) {
            const pending = CombatSessionService.buildPendingLevelUpsFromParty(explorationSession.party);
            if (pending.length > 0) s.emit('exploration:levelUps', { levelUps: pending });
          }
        }
      } catch (err: any) {
        s.emit('error', { message: err?.message ?? 'Erreur inconnue' });
      }
    };

    // `hub:join` : si le joueur est dans une partie (room), renvoie l'état de
    // la room (partagé). Sinon (pas de room), ne renvoie **rien** → le front
    // reste au lobby (plus de création de partie solo automatique).
    socket.on('hub:join', () => sendInitialRoomState(socket));
    socket.on('hub:buy', (data: { itemName: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.buy(roomId, data.itemName, playerId), true);
      return reply(() => HubSessionService.buy(playerId, data.itemName));
    });
    socket.on('hub:sell', (data: { itemId: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.sell(roomId, data.itemId, playerId), true);
      return reply(() => HubSessionService.sell(playerId, data.itemId));
    });
    socket.on('hub:equip', (data: { memberId: string; itemId: string; hand: 'right' | 'left' }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.equip(roomId, data.memberId, data.itemId, data.hand), true);
      return reply(() => HubSessionService.equip(playerId, data.memberId, data.itemId, data.hand));
    });
    socket.on('hub:useItem', (data: { memberId: string; itemId: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.useItem(roomId, data.memberId, data.itemId), true);
      return reply(() => HubSessionService.useItem(playerId, data.memberId, data.itemId));
    });
    socket.on('hub:rest', () => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.rest(roomId), true);
      return reply(() => HubSessionService.rest(playerId));
    });
    socket.on('hub:sanctuary', (data: { targetId: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.sanctuary(roomId, data.targetId), true);
      return reply(() => HubSessionService.sanctuary(playerId, data.targetId));
    });
    // Sort de soin (cible alliée) **hors combat** en ville : le lanceur soigne
    // un allié (Soin/Grâce/Vie). Le soin est garanti (pas de roll).
    socket.on('hub:castSpell', (data: { casterId: string; targetId: string; spellName: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.castSpell(roomId, data.casterId, data.targetId, data.spellName), true);
      return reply(() => HubSessionService.castSpell(playerId, data.casterId, data.targetId, data.spellName));
    });
    // Oublie une compétence/sort appris (Mage bleu) : retire la capacité du job
    // (l'entrée du Monstronomicon reste). Diffusé à la room (le job change).
    socket.on('hub:forgetAbility', (data: { memberId: string; abilityName: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.forgetAbility(roomId, data.memberId, data.abilityName), true);
      return reply(() => HubSessionService.forgetAbility(playerId, data.memberId, data.abilityName));
    });
    // Crée un outil ninja (parchemin) **en ville** (Ninja uniquement).
    socket.on('hub:craftTool', (data: { memberId: string; toolName: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.craftTool(roomId, data.memberId, data.toolName as any), true);
      return reply(() => HubSessionService.craftTool(playerId, data.memberId, data.toolName as any));
    });
    socket.on('hub:questBoard', () => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.questBoard(roomId));
      return reply(() => HubSessionService.questBoard(playerId));
    });
    socket.on('hub:acceptQuest', (data: { questId: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.acceptQuest(roomId, data.questId), true);
      return reply(() => HubSessionService.acceptQuest(playerId, data.questId));
    });
    // Parler à un PNJ de la ville (dialogue + étapes de quête talk/retrieve +
    // récompenses). Diffusé à la room (l'équipe est partagée).
    socket.on('hub:talk', (data: { npcName: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.talk(roomId, data.npcName), true);
      return reply(() => HubSessionService.talk(playerId, data.npcName));
    });
    socket.on('hub:changeHub', (data: { hubId: string }) =>
      reply(async () => {
        const roomId = currentRoomId();
        if (roomId) return { state: await PartyRoomService.changeHub(roomId, data.hubId) };
        return { state: await HubSessionService.changeHub(playerId, data.hubId) };
      }, currentRoomId() !== null)
    );
    // `hub:caravan` — voyage vers une ville au-delà d'une zone de transition
    // (coût 20 or + risque gobelins/brûleur). Diffusé à toute la room.
    socket.on('hub:caravan', (data: { destHubId: string }) => {
      const roomId = currentRoomId();
      if (roomId) return reply(() => PartyRoomService.takeCaravan(roomId, data.destHubId), true);
      return reply(() => HubSessionService.takeCaravan(playerId, data.destHubId));
    });
    socket.on('hub:completeZone', (data: { zoneId: string }) =>
      reply(async () => {
        const roomId = currentRoomId();
        if (roomId) return { state: await PartyRoomService.completeZone(roomId, data.zoneId) };
        return { state: await HubSessionService.completeZone(playerId, data.zoneId) };
      }, currentRoomId() !== null)
    );
    socket.on('hub:leave', () => {
      HubSessionService.leave(playerId);
      socket.emit('hub:log', { logs: ['Vous quittez la ville.'] });
    });

    // ── Lobby de parties (multi-joueurs) ────────────────────────────────────
    // Liste / crée / rejoint / quitte des parties. `party:updated` est émis à
    // tous pour rafraîchir le lobby (une room a été créée/rejointe/quitte).
    socket.on('party:list', () => {
      PartyRoomService.list()
        .then((rooms) => socket.emit('party:list', { rooms }))
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    socket.on('party:create', (data: { name?: string; isPublic?: boolean; maxPlayers?: number; difficulty?: 'easy' | 'hard' }) => {
      PartyRoomService.create(
        playerId,
        username,
        data?.name ?? '',
        data?.isPublic ?? true,
        data?.maxPlayers ?? 4,
        data?.difficulty ?? 'easy'
      )
        .then(async (room) => {
          socket.data.roomId = room.roomId;
          socket.join(room.roomId);
          io.emit('party:updated', {}); // rafraîchit le lobby de tous
          const { session } = await PartyRoomService.getHubState(room.roomId);
          socket.emit('hub:state', { state: PartyRoomService.serializeRoom(room, session) });
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    socket.on('party:join', (data: { roomId: string; isSpectator?: boolean }) => {
      PartyRoomService.join(playerId, username, data.roomId, data?.isSpectator ?? false)
        .then(async (room) => {
          const oldRoom = socket.data.roomId as string | null;
          if (oldRoom && oldRoom !== room.roomId) socket.leave(oldRoom);
          socket.data.roomId = room.roomId;
          socket.join(room.roomId);
          io.emit('party:updated', {}); // rafraîchit le lobby de tous
          // Notifie la room (liste des membres à jour) + renvoie l'état au
          // joueur qui rejoint.
          const { session } = await PartyRoomService.getHubState(room.roomId);
          const state = PartyRoomService.serializeRoom(room, session);
          io.to(room.roomId).emit('hub:state', { state });
          // **Donjon / combat en cours** : comme dans `hub:join`, on renvoie
          // l'état d'exploration puis de combat au joueur qui rejoint (sinon
          // le front, remis à la mappemonde par `hub:state`, ne reprendrait
          // pas le donjon/combat sans un rechargement).
          const isDungeon = !!(await WorldService.getDungeonById(room.currentNodeId, room.worldSeed ?? undefined));
          if (isDungeon) {
            const explorationState = await ExplorationSessionService.ensureSession(room.roomId);
            if (explorationState) socket.emit('exploration:state', { state: explorationState });
            const combatState = await CombatSessionService.ensureCombat(room.roomId);
            if (combatState) socket.emit('combat:state', { state: combatState });
          }
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    socket.on('party:leave', () => {
      const roomId = currentRoomId();
      if (!roomId) return;
      PartyRoomService.leave(playerId, roomId)
        .then(async () => {
          socket.leave(roomId);
          socket.data.roomId = null;
          io.emit('party:updated', {}); // rafraîchit le lobby de tous
          // Si la room n'est plus vide, on met à jour les membres restants.
          const remaining = await PartyRoomService.model.findOne({ roomId });
          if (remaining) {
            const { session } = await PartyRoomService.getHubState(roomId);
            io.to(roomId).emit('hub:state', { state: PartyRoomService.serializeRoom(remaining, session) });
          }
          socket.emit('party:left', {}); // le joueur retourne au lobby
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    // `party:save` — sauvegarde explicite (bouton disquette). Force une
    // ré-persistance et renvoie une confirmation au joueur.
    socket.on('party:save', () => {
      const roomId = currentRoomId();
      if (!roomId) return;
      PartyRoomService.save(roomId)
        .then((result) => {
          socket.emit('hub:log', { logs: result.logs });
          socket.emit('toast', { message: '💾 Partie sauvegardée.', type: 'success' });
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    // `party:rename` — renomme la partie courante (bouton crayon). Seul l'hôte
    // peut le faire (vérifié dans le service). Le lobby est rafraîchi pour tous
    // (`party:updated`) et le nouveau nom est diffusé aux membres via
    // `party:renamed` (événement léger — PAS `hub:state` qui resetterait
    // l'exploration/combat en cours).
    socket.on('party:rename', (data: { name?: string }) => {
      const roomId = currentRoomId();
      if (!roomId) return;
      PartyRoomService.renameRoom(playerId, roomId, data?.name ?? '')
        .then((room) => {
          io.emit('party:updated', {}); // rafraîchit le lobby de tous
          io.to(room.roomId).emit('party:renamed', { name: room.name });
          io.to(room.roomId).emit('toast', { message: `✏️ La partie a été renommée « ${room.name} ».`, type: 'info' });
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    // `party:delete` — supprime définitivement la partie (bouton poubelle).
    // Seul l'hôte peut le faire. La room est retirée de la base et les
    // membres sont détachés (currentRoomId effacé). Le `roomId` est optionnel :
    // s'il est fourni (suppression depuis le lobby), on l'utilise ; sinon on
    // supprime la room courante du joueur.
    socket.on('party:delete', (data?: { roomId?: string }) => {
      const roomId = data?.roomId ?? currentRoomId();
      if (!roomId) return;
      PartyRoomService.deleteRoom(playerId, roomId)
        .then(async () => {
          socket.leave(roomId);
          if (socket.data.roomId === roomId) socket.data.roomId = null;
          io.emit('party:updated', {}); // rafraîchit le lobby de tous
          socket.emit('party:left', {}); // le joueur retourne au lobby
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    // `party:createCharacter` — un joueur crée SON personnage (job + stats
    // réparties + avatar). Le perso est ajouté à l'équipe partagée et l'état
    // est diffusé à toute la partie (chaque joueur voit l'équipe se compléter
    // en temps réel).
    socket.on('party:createCharacter', (data: { name: string; job: string; stats: Record<string, number>; avatar?: string }) => {
      const roomId = currentRoomId();
      if (!roomId) {
        socket.emit('error', { message: "Vous n'êtes dans aucune partie." });
        return;
      }
      PartyRoomService.createCharacter(roomId, playerId, data)
        .then(({ logs, state }) => {
          io.to(roomId).emit('hub:log', { logs });
          io.to(roomId).emit('hub:state', { state });
          // Toast à toute la partie : un nouvel aventurier a rejoint l'équipe.
          if (logs[0]) io.to(roomId).emit('toast', { message: `🎉 ${logs[0]}`, type: 'info' });
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    });

    // ── Exploration des donjons (mode déplacement) ──────────────────────────
    // Exécute une action d'exploration et renvoie l'état de la grille au
    // client via `exploration:state` (+ logs via `exploration:log`). En mode
    // room, l'état est **diffusé** à tous les membres (donjon partagé).
    const replyExploration = async (action: () => Promise<any>, broadcast = false) => {
      try {
        const result = await action();
        // **Anti course** : si un combat est déjà actif et que cette réponse ne
        // porte pas de nouveau combat, on l'ignore. Sinon l'émission de
        // `exploration:state` ferait `setCombat(null)` côté front et annulerait
        // le combat en cours (ex. un `move` en retard pendant le chargement).
        if (CombatSessionService.isActive(explorationKey()) && !result?.combat) return;
        const target = broadcast ? io.to(currentRoomId()!) : socket;
        if (result && result.state) target.emit('exploration:state', { state: result.state });
        if (result && result.logs) target.emit('exploration:log', { logs: result.logs });
        // Rencontre → le front bascule sur la vue de combat.
        if (result && result.combat) target.emit('combat:state', { state: result.combat });
        // Sortie de donjon (fin atteinte) → le front revient à la mappemonde.
        if (result && result.exited) target.emit('exploration:exited', {});
        // Montées de niveau reportées → le front affiche l'écran de choix de
        // stat (après une victoire avec montée de niveau).
        if (result && result.pendingLevelUps) target.emit('exploration:levelUps', { levelUps: result.pendingLevelUps });
      } catch (err: any) {
        socket.emit('error', { message: err?.message ?? 'Erreur inconnue' });
      }
    };

    /**
     * Répond à une action de combat : émet l'état du combat (diffusé à la room
     * en mode multi). En cas d'erreur, renvoie le message au client.
     */
    const replyCombat = (action: () => any, broadcast = false) => {
      try {
        const state = action();
        // Persiste le snapshot du combat (reconnexion) : après chaque action,
        // l'état est sauvegardé en base pour survivre à un rechargement.
        CombatSessionService.persist(explorationKey());
        const target = broadcast ? io.to(currentRoomId()!) : socket;
        target.emit('combat:state', { state });
      } catch (err: any) {
        socket.emit('error', { message: err?.message ?? 'Erreur inconnue' });
      }
    };

    /** Clé de la session d'exploration (roomId en room, playerId en solo). */
    const explorationKey = (): string => currentRoomId() ?? playerId;

    /**
     * Après une sortie de donjon (volontaire ou auto), resynchronise la session
     * de ville et émet `hub:state` → le front met à jour `completedZones` /
     * `worldLevel` (brouillard de guerre + boutique).
     */
    const refreshHub = async (broadcast = false) => {
      const roomId = currentRoomId();
      if (roomId) {
        const { room, session } = await PartyRoomService.getHubState(roomId);
        const state = PartyRoomService.serializeRoom(room, session);
        (broadcast ? io.to(roomId) : socket).emit('hub:state', { state });
      } else {
        const state = await HubSessionService.refresh(playerId);
        if (state) socket.emit('hub:state', { state });
      }
    };

    socket.on('exploration:enter', (data: { dungeonId: string }) =>
      replyExploration(async () => {
        const roomId = currentRoomId();
        if (roomId) return { state: await ExplorationSessionService.enterDungeonRoom(roomId, data.dungeonId) };
        return { state: await ExplorationSessionService.enterDungeon(playerId, data.dungeonId) };
      }, currentRoomId() !== null)
    );
    socket.on('exploration:move', (data: { direction: Direction }) =>
      replyExploration(async () => {
        const result = await ExplorationSessionService.move(explorationKey(), data.direction);
        if (result.exited) await refreshHub(currentRoomId() !== null);
        return result;
      }, currentRoomId() !== null)
    );
    socket.on('exploration:rest', () =>
      replyExploration(() => ExplorationSessionService.restAtCampfire(explorationKey()), currentRoomId() !== null)
    );
    // Utilise l'objet « Bois » : allume un feu de camp sur la case courante
    // (qui doit être vide) et s'y repose. Laisse une bûche (feu consommé).
    socket.on('exploration:useWood', () =>
      replyExploration(() => ExplorationSessionService.useWood(explorationKey()), currentRoomId() !== null)
    );
    socket.on('exploration:chest', () =>
      replyExploration(() => ExplorationSessionService.openChest(explorationKey()), currentRoomId() !== null)
    );
    // Rituel de la porte de sang (Phase D) : consomme le « Cœur de sang » et
    // débloque la porte adjacente (révèle Zeromus).
    socket.on('exploration:bloodRitual', () =>
      replyExploration(() => ExplorationSessionService.performBloodRitual(explorationKey()), currentRoomId() !== null)
    );
    // Pêche (Lac de Qual-Chen) : le serveur fait le roll et renvoie le résultat
    // (poisson / Mateus / rien + atSecond) via un événement dédié. Le front
    // anime la phase de pêche (emoji 🎣/🚣‍♂️ + ligne qui grossit) puis révèle
    // le résultat à la bonne seconde. L'état (sac) est aussi diffusé.
    socket.on('exploration:fish', () => {
      ExplorationSessionService.fish(explorationKey())
        .then((result) => {
          const target = currentRoomId() !== null ? io.to(currentRoomId()!) : socket;
          if (result.state) target.emit('exploration:state', { state: result.state });
          target.emit('exploration:fishResult', {
            outcome: result.outcome,
            atSecond: result.atSecond,
            onMateusTile: result.onMateusTile,
          });
        })
        .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur inconnue' }));
    });
    // Combat contre Mateus (appelé par le front à la fin de l'animation de
    // pêche quand la prise est Mateus).
    socket.on('exploration:fishMateus', () =>
      replyExploration(() => ExplorationSessionService.fishMateus(explorationKey()), currentRoomId() !== null)
    );
    // Équipement / utilisation d'objet **pendant** le donjon : opère sur
    // l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
    socket.on('exploration:equip', (data: { memberId: string; itemId: string; hand: 'right' | 'left' }) =>
      replyExploration(
        () => ExplorationSessionService.equip(explorationKey(), data.memberId, data.itemId, data.hand),
        currentRoomId() !== null
      )
    );
    socket.on('exploration:useItem', (data: { memberId: string; itemId: string; targetId?: string }) =>
      replyExploration(
        () => ExplorationSessionService.useItem(explorationKey(), data.memberId, data.itemId, data.targetId),
        currentRoomId() !== null
      )
    );
    // Sort de soin (cible alliée) **hors combat** pendant le donjon : opère sur
    // l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
    socket.on('exploration:castSpell', (data: { casterId: string; targetId: string; spellName: string }) =>
      replyExploration(
        () => ExplorationSessionService.castSpell(explorationKey(), data.casterId, data.targetId, data.spellName),
        currentRoomId() !== null
      )
    );
    // Oublie une compétence/sort appris (Mage bleu) **pendant** le donjon.
    socket.on('exploration:forgetAbility', (data: { memberId: string; abilityName: string }) =>
      replyExploration(
        () => ExplorationSessionService.forgetAbility(explorationKey(), data.memberId, data.abilityName),
        currentRoomId() !== null
      )
    );
    // Crée un outil ninja (parchemin) **pendant** le donjon (Ninja uniquement).
    socket.on('exploration:craftTool', (data: { memberId: string; toolName: string }) =>
      replyExploration(
        () => ExplorationSessionService.craftTool(explorationKey(), data.memberId, data.toolName as any),
        currentRoomId() !== null
      )
    );
    socket.on('exploration:exit', () =>
      replyExploration(async () => {
        const result = await ExplorationSessionService.exitDungeon(explorationKey());
        await refreshHub(currentRoomId() !== null);
        return result;
      }, currentRoomId() !== null)
    );

    // ── Combat interactif (temps réel, tour par tour) ───────────────────────
    // Le front pilote le combat via ces événements. L'état du combat est
    // renvoyé via `combat:state` (diffusé à la room en mode multi). Quand le
    // combat est terminé, le front envoie `combat:end` → le serveur applique
    // le butin / la défaite, persiste l'équipe et renvoie l'état
    // d'exploration (le front reprend le déplacement).
    // Phase de placement : repositionne un héros sur les 2 lignes du bas.
    socket.on('combat:place', (data: { unitId: string; position: { row: number; col: number } }) =>
      replyCombat(() => CombatSessionService.placeHero(explorationKey(), data.unitId, data.position), currentRoomId() !== null)
    );
    // Valide le placement et démarre le combat.
    socket.on('combat:confirmPlacement', () =>
      replyCombat(() => CombatSessionService.confirmPlacement(explorationKey()), currentRoomId() !== null)
    );
    socket.on('combat:move', (data: { unitId: string; position: { row: number; col: number } }) =>
      replyCombat(() => CombatSessionService.move(explorationKey(), data.unitId, data.position), currentRoomId() !== null)
    );
    socket.on('combat:act', (data: { unitId: string; action: 'attack' | 'spell' | 'skill' | 'item' | 'combo' | 'summonEon'; targetId: string | null; extra?: any }) =>
      replyCombat(() => CombatSessionService.act(explorationKey(), data.unitId, data.action, data.targetId, data.extra ?? {}), currentRoomId() !== null)
    );
    socket.on('combat:endTurn', (data: { unitId: string }) =>
      replyCombat(() => CombatSessionService.endTurn(explorationKey(), data.unitId), currentRoomId() !== null)
    );
    // Un tour IA à la fois (animation des ennemis un par un). Le front
    // enchaîne cet événement tant que l'acteur courant est un ennemi.
    socket.on('combat:aiStep', () =>
      replyCombat(() => CombatSessionService.aiStep(explorationKey()), currentRoomId() !== null)
    );
    socket.on('combat:flee', () =>
      replyCombat(() => CombatSessionService.flee(explorationKey()), currentRoomId() !== null)
    );
    // Fin de combat : applique le résultat (butin / défaite), persiste, et
    // renvoie l'état d'exploration pour reprendre le déplacement.
    socket.on('combat:end', async () => {
      try {
        const result = await CombatSessionService.applyEnd(explorationKey());
        // **Game over définitif** (mode difficile) : on supprime la room et
        // on diffuse l'écran de récap à tous les membres.
        if (result.gameOver?.mode === 'hard') {
          const roomId = currentRoomId();
          if (roomId) {
            await PartyRoomService.deleteRoomById(roomId);
            io.to(roomId).emit('game:over', { recap: result.gameOver });
          }
          return;
        }
        const target = currentRoomId() !== null ? io.to(currentRoomId()!) : socket;
        if (result.state) target.emit('exploration:state', { state: result.state });
        if (result.logs) target.emit('exploration:log', { logs: result.logs });
        if (result.exited) {
          target.emit('exploration:exited', {});
          await refreshHub(currentRoomId() !== null);
        }
        if (result.pendingLevelUps) target.emit('exploration:levelUps', { levelUps: result.pendingLevelUps });
        // **Wipe survivable** (mode facile) : l'équipe est ramenée en ville ;
        // on affiche l'écran « Vous avez péri » par-dessus (retour au sanctuaire).
        if (result.gameOver) target.emit('game:over', { recap: result.gameOver });
      } catch (err: any) {
        socket.emit('error', { message: err?.message ?? 'Erreur inconnue' });
      }
    });
    // Choix des stats de montée de niveau (après l'écran de choix du front).
    // Applique les stats choisies et renvoie l'état d'exploration.
    socket.on('combat:submitStats', (data: { choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[] }) =>
      replyExploration(async () => {
        const result = await CombatSessionService.submitStatChoices(
          explorationKey(),
          (data.choices ?? []).map((c) => ({ characterId: c.characterId, allocations: c.allocations, evolution: c.evolution }))
        );
        return result;
      }, currentRoomId() !== null)
    );

    // ── État initial poussé par le SERVEUR ──────────────────────────────────
    // Tous les `socket.on` ci-dessus sont maintenant enregistrés. On pousse
    // l'état de départ **de nous-mêmes** : la liste des parties (lobby) +
    // l'état de la room courante (si le joueur en est dans une).
    //
    // Pourquoi : le front envoie `party:list` / `hub:join` **immédiatement** à
    // la connexion, mais ce handler est `async` et attend `PlayerModel.findById`
    // avant d'enregistrer les `socket.on` → la 1re demande du client arrive
    // pendant le `findById` et est **perdue** (d'où le « il faut recharger
    // plusieurs fois »). En poussant l'état ici, le 1er chargement est fiable.
    // Le front garde aussi ses demandes (idempotent) + le hook `party:updated`
    // pour rester à jour.
    PartyRoomService.list()
      .then((rooms) => socket.emit('party:list', { rooms }))
      .catch((err) => socket.emit('error', { message: err?.message ?? 'Erreur' }));
    sendInitialRoomState(socket);

    socket.on('disconnect', () => {
      // Libère les sessions en mémoire (l'état est déjà persisté).
      HubSessionService.leave(playerId);
      // En mode **room**, la session d'exploration est **partagée** et
      // persistée en base : on ne la détruit PAS à la déconnexion (sinon un
      // rechargement de l'hôte ferait disparaître le donjon pour les autres).
      // Elle sera restaurée par `ensureSession` au prochain `hub:join`.
      // En mode **solo**, on libère la session (le joueur quitte vraiment).
      if (!currentRoomId()) {
        ExplorationSessionService.exitDungeon(explorationKey()).catch(() => {});
      }
      console.log(`🔌 Joueur déconnecté : ${playerId}`);
    });
  });
};