import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchWorld } from './api/client';
import { getToken, getUsername, clearSession, getPlayerId } from './api/auth';
import type { WorldSummary, Hub } from './types/world';
import WorldTree from './components/WorldTree';
import City from './components/City';
import DungeonView from './components/DungeonView';
import TilePrototype from './components/TilePrototype';
import IconPrototype from './components/IconPrototype';
import FxPrototype from './components/FxPrototype';
import CombatView from './components/CombatView';
import AuthScreen from './components/AuthScreen';
import PartySidebar from './components/PartySidebar';
import LobbyScreen from './components/LobbyScreen';
import CharacterCreationScreen from './components/CharacterCreationScreen';
import StatChoiceModal from './components/StatChoiceModal';
import CharacterDetailModal from './components/CharacterDetailModal';
import GameOverScreen from './components/GameOverScreen';
import ToastContainer from './components/ToastContainer';
import CombatTransition from './components/CombatTransition';
import { useGame } from './game/useGame';
import { useSettings } from './game/useSettings';

type View =
  | { name: 'world' }
  | { name: 'city'; hub: Hub }
  | { name: 'dungeon'; dungeonId: string };

function App() {
  // Session (JWT) : null = pas connecté → écran d'auth.
  const [user, setUser] = useState<string | null>(() =>
    getToken() ? getUsername() : null
  );
  const [world, setWorld] = useState<WorldSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: 'world' });
  // Prototype des tuiles générées (Canvas 2D) — écran de validation du look.
  const [showTilePrototype, setShowTilePrototype] = useState(false);
  // Prototype des icônes pixel-art (remplacement des emojis).
  const [showIconPrototype, setShowIconPrototype] = useState(false);
  // Membre sélectionné pour le panneau de détail (id, null = fermé).
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  // Menu déroulant du bandeau (bouton pseudo → Changer de partie / Déconnexion).
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // Paramètres utilisateur (validation fin de combat, animation de
  // transition) — persistés en localStorage, réglables depuis le menu 👤.
  const { settings, update: updateSettings } = useSettings();

  // Partie temps réel (socket) : levée ici pour que l'équipe soit visible
  // sur la mappemonde ET en ville (colonne latérale permanente). Le token est
  // passé en paramètre : quand il devient disponible (premier login), le
  // socket est re-connecté avec le JWT (sinon il serait refusé par le back).
  const { state, logs: gameLogs, connected, actions, rooms, roomsLoading, error: gameError, inRoom, exploration, combat, fishResult, combatEndPending, combatEndLogs, pendingLevelUps, gameOver, dismissGameOver, setExplorationExitedHandler, setAuthErrorHandler, toasts } = useGame(getToken(), settings.confirmCombatEnd);

  // Animation de transition à l'entrée en combat (bandes noires, façon
  // Pokémon) : se déclenche quand `combat` passe de null à un état (entrée
  // en combat / phase de placement), si le réglage est actif.
  // Deux phases : `closing` (bandes se referment SUR L'EXPLORATION — le
  // CombatView n'est PAS encore rendu) puis `opening` (bandes s'ouvrent SUR
  // LE COMBAT — CombatView rendu). Sans ça on verrait d'abord l'écran de
  // combat puis les bandes par-dessus (l'inverse du souhaité).
  const [transitionPhase, setTransitionPhase] = useState<'closing' | 'opening' | null>(null);
  const prevCombatRef = useRef<typeof combat>(null);
  useEffect(() => {
    const wasInCombat = prevCombatRef.current !== null;
    prevCombatRef.current = combat;
    if (!wasInCombat && combat && settings.combatTransition) {
      setTransitionPhase('closing');
    }
  }, [combat, settings.combatTransition]);
  // Avance des phases : séparée du déclenchement (dépend de `transitionPhase`
  // seul) pour que le timer ne soit pas annulé si `combat` se met à jour
  // pendant l'animation (ex. placement d'un héros) → l'overlay ne resterait
  // pas bloqué à l'écran.
  useEffect(() => {
    if (!transitionPhase) return;
    // Durée d'une phase = animation (0.55 s) + décalage max des bandes
    // (7 × 0.03 s = 0.21 s).
    const t = setTimeout(() => {
      setTransitionPhase((p) => (p === 'closing' ? 'opening' : null));
    }, 760);
    return () => clearTimeout(t);
  }, [transitionPhase]);

  // Identité du joueur connecté (pour savoir s'il a déjà un personnage dans
  // la partie, et s'il est spectateur). Dépend de `user` : `<App />` n'est pas
  // remonté au changement de compte (pas de `key`), donc sans cette dépendance
  // l'id resterait figé sur l'ancien compte (ou null) → le front ne
  // reconnaîtrait pas le personnage existant et proposerait d'en créer un.
  const myPlayerId = useMemo(() => getPlayerId(), [user]);
  const hasCharacter = useMemo(
    () => (state?.party.members ?? []).some((m) => m.ownerId === myPlayerId),
    [state, myPlayerId]
  );
  const isSpectator = useMemo(
    () => state?.room?.members.find((m) => m.playerId === myPlayerId)?.isSpectator ?? false,
    [state, myPlayerId]
  );
  // Ferme le menu déroulant quand on clique en dehors.
  useEffect(() => {
    if (!userMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [userMenuOpen]);
  // Membre sélectionné (pour le panneau de détail) — résolu depuis l'état.
  // Pendant le donjon, l'état de ville n'est pas mis à jour : on fusionne les
  // données d'exploration (XP, PV, niveau…) sur le membre de base, comme le
  // fait `PartySidebar`. En combat, on fusionne aussi l'état du plateau
  // (PV/MP/isDead temps réel) pour que le token « vaincu » s'affiche.
  const selectedMember = useMemo(() => {
    if (!selectedMemberId) return null;
    const base = (state?.party.members ?? []).find((m) => m.id === selectedMemberId);
    if (!base) return null;
    const exp = exploration?.party.members.find((e) => e.id === base.id);
    const cu = combat?.units.find((u) => u.id === base.id);
    if (!exp && !cu) return base;
    return {
      ...base,
      // ⚠️ `xpToNext`/`xpNeeded` en **ternaires** (pas `??`) : au niveau max,
      // `exp.xpToNext`/`xpNeeded` sont `null` — un `??` retomberait sur la
      // valeur stale de `base` (ville) et la barre d'XP s'afficherait à tort
      // au niveau 30. `level`/`xp` gardent `??` (ils ne sont jamais `null`).
      level: exp?.level ?? base.level,
      xp: exp?.xp ?? base.xp,
      xpToNext: exp ? exp.xpToNext : base.xpToNext,
      xpNeeded: exp ? exp.xpNeeded : base.xpNeeded,
      hp: cu ? cu.currentHp : exp ? exp.hp : base.hp,
      maxHp: cu ? cu.maxHp : exp ? exp.maxHp : base.maxHp,
      mp: cu ? (cu.currentMp ?? base.mp) : exp ? exp.mp : base.mp,
      maxMp: cu ? (cu.maxMp ?? base.maxMp) : exp ? exp.maxMp : base.maxMp,
      isDead: cu ? cu.isDead : exp ? exp.isDead : base.isDead,
      // Détails de fiche à jour pendant le donjon (coffres, équipement, soins).
      avatar: exp?.avatar ?? base.avatar,
      equippableWeapons: exp?.equippableWeapons ?? base.equippableWeapons,
      canDualWield: exp?.canDualWield ?? base.canDualWield,
      stats: exp?.stats ?? base.stats,
      skills: exp?.skills ?? base.skills,
      spells: exp?.spells ?? base.spells,
      rightHand: exp?.rightHand ?? base.rightHand,
      leftHand: exp?.leftHand ?? base.leftHand,
      bag: exp?.bag ?? base.bag,
      monstronomicon: exp?.monstronomicon ?? base.monstronomicon,
      learnSlots: exp?.learnSlots ?? base.learnSlots,
      // Outils ninja (Ninja) : à jour pendant le donjon (création d'outil).
      nbTools: exp?.nbTools ?? base.nbTools,
      nbToolsCap: exp?.nbToolsCap ?? base.nbToolsCap,
    };
  }, [selectedMemberId, state, exploration, combat]);

  // Liste des membres avec PV/MP **à jour** (fusion exploration/combat sur
  // l'état de ville) — pour le ciblage des sorts de soin hors combat dans la
  // fiche perso. Même logique de fusion que `PartySidebar`.
  const mergedMembers = useMemo(() => {
    if (!state) return [];
    const base = state.party.members;
    const expMembers = exploration?.party.members ?? [];
    const combatUnits = combat?.units ?? [];
    return base.map((m) => {
      const exp = expMembers.find((e) => e.id === m.id);
      const cu = combatUnits.find((u) => u.id === m.id);
      return {
        ...m,
        hp: cu ? cu.currentHp : exp ? exp.hp : m.hp,
        maxHp: cu ? cu.maxHp : exp ? exp.maxHp : m.maxHp,
        mp: cu ? (cu.currentMp ?? m.mp) : exp ? exp.mp : m.mp,
        maxMp: cu ? (cu.maxMp ?? m.maxMp) : exp ? exp.maxMp : m.maxMp,
        isDead: cu ? cu.isDead : exp ? exp.isDead : m.isDead,
      };
    });
  }, [state, exploration, combat]);

  // Dans une partie, sans personnage, et non spectateur → écran de création.
  const needsCharacter = inRoom && !hasCharacter && !isSpectator;

  // L'équipe est-elle dans un donjon (exploration) ou en combat ? C'est un état
  // **partagé** (reçu par socket), pas un choix local : tous les membres de la
  // room voient le donjon/combat dès que l'un d'eux y entre (sinon le 2e joueur
  // resterait bloqué sur la mappemonde). La vue ville/mappemonde reste un choix
  // local (`view`), mais le donjon/combat est dérivé de l'état serveur.
  const inDungeon = !!(exploration || combat);

  // **Anti écran noir** : si la vue locale est sur le donjon mais que l'état
  // serveur ne porte plus d'exploration/combat (ex. après un wipe survivable
  // qui ramène l'équipe en ville, ou une sortie de donjon), on force le retour
  // à la mappemonde. Sans ça, `view.name === 'dungeon'` + `inDungeon === false`
  // → aucune vue ne se rend → écran noir.
  useEffect(() => {
    if (view.name === 'dungeon' && !inDungeon) {
      setView({ name: 'world' });
    }
  }, [view.name, inDungeon]);

  // Montées de niveau **du joueur connecté** seulement. Le serveur diffuse les
  // montées de TOUS les personnages à toute la room ; on ne doit afficher
  // l'écran de choix que pour les montées de SON personnage (sinon le mauvais
  // joueur verrait/validerait les stats d'un autre, et ne répartirait pas tous
  // les points). Croise `characterId` avec les membres dont `ownerId` = moi.
  const myPendingLevelUps = useMemo(() => {
    if (!myPlayerId) return [];
    const myCharIds = new Set(
      (state?.party.members ?? []).filter((m) => m.ownerId === myPlayerId).map((m) => m.id)
    );
    return pendingLevelUps.filter((lu) => myCharIds.has(lu.characterId));
  }, [pendingLevelUps, state, myPlayerId]);

  // Auto-sortie : quand le donjon est terminé (porte de sortie atteinte), le
  // serveur émet `exploration:exited` → on revient à la mappemonde.
  useEffect(() => {
    setExplorationExitedHandler(() => setView({ name: 'world' }));
  }, [setExplorationExitedHandler]);

  // Ville dans laquelle on est en train d'entrer (id de hub). Sert à ne pas
  // annuler l'entrée en ville pendant la fenêtre avant la réponse du serveur
  // (voir l'effet de synchro ci-dessous).
  const pendingCityRef = useRef<string | null>(null);

  // Fin de voyage en caravane : quand le hub de base change alors qu'on est
  // en ville, on revient sur la **mappemonde** (pas dans la ville). Le joueur
  // choisit alors d'entrer en ville ou de repartir à l'aventure. (Le seul
  // moyen de changer de hub en ville est la caravane — `changeHub` est bloqué
  // pour les autres villes.) On ignore le cas où on vient de demander
  // d'entrer dans la ville `view.hub` (sortie de zone) : le serveur n'a pas
  // encore confirmé, `state.hub` est encore l'ancien hub.
  useEffect(() => {
    if (view.name !== 'city' || !state?.hub) return;
    // Le serveur a confirmé l'entrée dans la ville `view.hub` → on peut
    // effacer la ville cible en attente.
    if (state.hub.id === view.hub.id) {
      pendingCityRef.current = null;
      return;
    }
    // Le hub de base a changé vers une autre ville (caravane) → mappemonde.
    // On ignore le cas où on vient de demander d'entrer dans `view.hub`
    // (sortie de zone) : le serveur n'a pas encore confirmé.
    if (view.hub.id !== pendingCityRef.current) {
      setView({ name: 'world' });
    }
  }, [state?.hub, view]);

  // Token expiré / invalide : le socket est refusé → on renvoie vers l'écran
  // de connexion (re-login) au lieu de rester bloqué sur « Connexion… ».
  useEffect(() => {
    setAuthErrorHandler(() => {
      clearSession();
      setUser(null);
      setWorld(null);
      setView({ name: 'world' });
    });
  }, [setAuthErrorHandler]);

  // Quand le joueur entre dans une partie (création / rejoindre), on repart
  // de la mappemonde. Quand il en sort (retour au lobby), idem.
  useEffect(() => {
    setView({ name: 'world' });
  }, [inRoom]);

  // **Source de vérité** : le niveau du monde, les zones terminées et le
  // bestiaire viennent de l'état serveur (state.party), pas d'un état local.
  // C'est ce qui garantit que la boutique (filtrée par worldLevel), la
  // mappemonde et le bestiaire restent synchronisés — et survivent au
  // rechargement de la page (persisté côté serveur).
  const worldLevel = state?.party.worldLevel ?? 0;
  const completedZones = useMemo(
    () => new Set(state?.party.completedZones ?? []),
    [state]
  );
  const seenMonsters = useMemo(
    () => new Set(state?.party.seenMonsters ?? []),
    [state]
  );
  // Villes visitées (brouillard de guerre des villes, source de vérité serveur).
  const visitedHubs = useMemo(
    () => new Set(state?.party.visitedHubs ?? []),
    [state]
  );
  // Hub de base (services de ville).
  const currentHubId = state?.hub.id ?? null;
  // Nœud de position (hub OU donjon) : le cercle blanc de la mappemonde suit
  // cette position. En ville c'est le hub ; dans une zone, l'id du donjon.
  const currentNodeId = state?.currentNodeId ?? state?.hub.id ?? null;

  // La topologie de la mappemonde dépend de la **seed du monde de la partie**
  // (chaque party a son propre monde). On re-charge le monde quand on entre
  // dans une room (seed définie) ou qu'on en sort (seed null → monde par défaut).
  const worldSeed = state?.room?.worldSeed ?? null;
  useEffect(() => {
    if (!user) return;
    fetchWorld(worldSeed)
      .then(setWorld)
      .catch((e) => setError(e.message));
  }, [user, worldSeed]);

  const logout = () => {
    clearSession();
    setUser(null);
    setWorld(null);
    setView({ name: 'world' });
  };

  // Prototype des tuiles accessible sans connexion (écran purement visuel) :
  // ouvrir http://localhost:5173/?tiles=1. Utile pour valider le look sans
  // avoir besoin du backend / d'un compte.
  if (new URLSearchParams(window.location.search).has('tiles')) {
    return <TilePrototype onBack={() => window.history.back()} />;
  }

  // Prototype des icônes pixel-art accessible sans connexion : ouvrir
  // http://localhost:5173/?icons=1.
  if (new URLSearchParams(window.location.search).has('icons')) {
    return <IconPrototype onBack={() => window.history.back()} />;
  }

  // Prototype des animations de sorts de zone (Séisme, Colère de Gaïa)
  // accessible sans connexion : ouvrir http://localhost:5173/?fx=1.
  if (new URLSearchParams(window.location.search).has('fx')) {
    return <FxPrototype onBack={() => window.history.back()} />;
  }

  // Pas connecté → écran d'authentification.
  if (!user) {
    return (
      <AuthScreen
        onAuthed={(username) => {
          setUser(username);
        }}
      />
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <img src="/pwa/favicon-32x32.png" alt="Escouade" className="app-header-logo" />
        <h1>ESCOUADE</h1>
        {inRoom && state?.room ? (
          <span className="room-badge" title="Partie en cours">
            🎮 {state.room.name}
            {myPlayerId != null && state.room.hostId === myPlayerId && (
              <button
                className="room-icon"
                onClick={() => {
                  const current = state?.room?.name ?? '';
                  const name = window.prompt('Nom de la partie :', current);
                  if (name !== null && name.trim() !== '') actions.partyRename(name);
                }}
                title="Renommer la partie (hôte)"
              >
                ✏️
              </button>
            )}
            <button
              className="room-icon"
              onClick={() => actions.partySave()}
              title="Sauvegarder la partie"
            >
              💾
            </button>
          </span>
        ) : (
          <span className="room-badge" title="Pas de partie en cours">
            ⚪ Hors ligne
          </span>
        )}
        <span className="spacer" />
        {view.name === 'city' && !inDungeon && (
          <span className="subtitle">📍 {view.hub.name}</span>
        )}
        {inDungeon && exploration && (
          <span className="subtitle">
            ⚔️ {exploration.dungeonName} — Étage {exploration.floor}/{exploration.totalFloors}
          </span>
        )}
        <button
          className="user-menu-toggle"
          onClick={() => setShowTilePrototype(true)}
          title="Prototype des tuiles générées"
        >
          🎨
        </button>
        <button
          className="user-menu-toggle"
          onClick={() => setShowIconPrototype(true)}
          title="Prototype des icônes pixel-art"
        >
          🖌️
        </button>
        <div className="user-menu" ref={userMenuRef}>
          <button
            className="user-menu-toggle"
            onClick={() => setUserMenuOpen((o) => !o)}
            title="Menu"
          >
            👤 {user} ▾
          </button>
          {userMenuOpen && (
            <div className="user-menu-dropdown">
              <div className="user-menu-settings">
                <label className="user-menu-setting">
                  <input
                    type="checkbox"
                    checked={settings.confirmCombatEnd}
                    onChange={(e) => updateSettings({ confirmCombatEnd: e.target.checked })}
                  />
                  Valider la fin des combats
                </label>
                <label className="user-menu-setting">
                  <input
                    type="checkbox"
                    checked={settings.combatTransition}
                    onChange={(e) => updateSettings({ combatTransition: e.target.checked })}
                  />
                  Animation d'entrée en combat
                </label>
              </div>
              {inRoom && (
                <button
                  className="user-menu-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    actions.partyLeave();
                  }}
                >
                  Changer de partie
                </button>
              )}
              <button
                className="user-menu-item"
                onClick={() => {
                  setUserMenuOpen(false);
                  logout();
                }}
              >
                Déconnexion
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="app-body">
        {/* Colonne latérale permanente : l'équipe (visible dans une partie). */}
        {inRoom && (
          <PartySidebar
            state={state}
            connected={connected}
            exploration={exploration}
            combat={combat}
            myPlayerId={myPlayerId}
            onSelectMember={(id) => setSelectedMemberId(id)}
          />
        )}
        <main className="app-main">
          {/* Prototype des tuiles générées : écran de validation du look,
              accessible depuis le header (🎨). Remplace le contenu principal. */}
          {showTilePrototype ? (
            <TilePrototype onBack={() => setShowTilePrototype(false)} />
          ) : showIconPrototype ? (
            <IconPrototype onBack={() => setShowIconPrototype(false)} />
          ) : (
          <>
          {/* Pas dans une partie → écran de lobby (créer / rejoindre / spectateur). */}
          {!inRoom && (
            <LobbyScreen
              rooms={rooms}
              roomsLoading={roomsLoading}
              connected={connected}
              myPlayerId={myPlayerId}
              onCreate={(opts) => actions.partyCreate(opts)}
              onJoin={(roomId, isSpectator) => actions.partyJoin(roomId, isSpectator)}
              onDelete={(roomId) => actions.partyDelete(roomId)}
              onRefresh={() => actions.partyList()}
            />
          )}
          {inRoom && error && <div className="worldmap">Erreur : {error}</div>}
          {inRoom && !world && !error && <div className="worldmap">Chargement du monde…</div>}
          {inRoom && needsCharacter && (
            <CharacterCreationScreen
              defaultName={user ?? ''}
              error={gameError}
              onCreate={(data) => actions.partyCreateCharacter(data)}
            />
          )}
          {inRoom && !needsCharacter && world && view.name === 'world' && !inDungeon && (
            <WorldTree
              world={world}
              completedZones={completedZones}
              visitedHubs={visitedHubs}
              worldLevel={worldLevel}
              seenMonsters={seenMonsters}
              currentHubId={currentHubId}
              currentNodeId={currentNodeId}
              hasBoat={(state?.party.bag ?? []).some((i) => i.name === 'Embarcation')}
              onEnterHub={(hub) => {
                // Le serveur persiste le hub courant (position de l'équipe) —
                // c'est ce que le cercle blanc de la mappemonde suit. On note
                // la ville cible pour que l'effet de synchro caravane ne
                // l'annule pas avant la réponse du serveur.
                pendingCityRef.current = hub.id;
                actions.changeHub(hub.id);
                setView({ name: 'city', hub });
              }}
              onEnterDungeon={(dungeonId) => {
                // Entre dans le donjon : le serveur régénère la map (nouveau
                // seed) et renvoie l'état d'exploration via `exploration:state`.
                actions.explorationEnter(dungeonId);
                setView({ name: 'dungeon', dungeonId });
              }}
            />
          )}
          {inRoom && !needsCharacter && world && view.name === 'city' && !inDungeon && (
            <City
              hub={view.hub}
              onBack={() => setView({ name: 'world' })}
              world={world}
              state={state}
              gameLogs={gameLogs}
              actions={actions}
            />
          )}
          {inRoom && !needsCharacter && inDungeon && (
            // Pendant la phase `closing` de la transition, le CombatView n'est
            // PAS rendu : on reste sur l'écran d'exploration (les bandes se
            // referment dessus), puis le CombatView apparaît quand les bandes
            // s'ouvrent.
            combat && transitionPhase !== 'closing' ? (
              <CombatView
                combat={combat}
                logs={gameLogs}
                onPlace={(unitId, position) => actions.combatPlace(unitId, position)}
                onConfirmPlacement={() => actions.combatConfirmPlacement()}
                onMove={(unitId, position) => actions.combatMove(unitId, position)}
                onAct={(unitId, action, targetId, extra) => actions.combatAct(unitId, action, targetId, extra)}
                onEndTurn={(unitId) => actions.combatEndTurn(unitId)}
                onAiStep={() => actions.combatAiStep()}
                onFlee={() => actions.combatFlee()}
                combatEndPending={combatEndPending}
                combatEndLogs={combatEndLogs}
                onConfirmEnd={() => actions.confirmCombatEnd()}
                biome={exploration?.biome}
              />
            ) : exploration ? (
              <DungeonView
                exploration={exploration}
                logs={gameLogs}
                fishResult={fishResult}
                onMove={(dir) => actions.explorationMove(dir)}
                onRest={() => actions.explorationRest()}
                onUseWood={() => actions.explorationUseWood()}
                onOpenChest={() => actions.explorationChest()}
                onBloodRitual={() => actions.explorationBloodRitual()}
                onFish={() => actions.explorationFish()}
                onFishMateus={() => actions.explorationFishMateus()}
                onClearFishResult={() => actions.clearFishResult()}
              />
            ) : (
              <div className="worldmap">Entrée dans le donjon…</div>
            )
          )}
          </>
          )}
        </main>
      </div>
      {/* Écran de choix de stat (montée de niveau reportée après un combat).
          Affiché uniquement pour les montées du personnage du joueur connecté.
          Masqué pendant la relecture de fin de combat (combatEndPending) : le
          joueur relit le journal d'abord, puis choisit ses stats après. */}
      {inRoom && myPendingLevelUps.length > 0 && !combatEndPending && (
        <StatChoiceModal
          levelUps={myPendingLevelUps}
          members={mergedMembers}
          onSubmit={(choices) => actions.combatSubmitStats(choices)}
        />
      )}
      {/* Panneau de détail d'un personnage (stats, compétences, sorts, équipement).
          Masqué pendant le combat : l'overlay bloquerait le panneau d'actions
          du CombatView (Déplacer, Attaquer, Compétences, Objets…). Les objets
          du sac restent désactivés via `inCombat` dans le PartySidebar. */}
      {inRoom && selectedMember && !combat && (
        <CharacterDetailModal
          member={selectedMember}
          sharedBag={exploration ? exploration.party.bag : state?.party.bag ?? []}
          members={mergedMembers}
          onClose={() => setSelectedMemberId(null)}
          actions={actions}
          inCombat={!!combat}
        />
      )}
      {/* Écran de game over (mode difficile) : overlay global, affiché même
          quand la room est supprimée (inRoom devient false). */}
      {gameOver && (
        <GameOverScreen recap={gameOver} onDismiss={dismissGameOver} />
      )}
      {/* Animation de transition à l'entrée en combat (bandes noires). */}
      {transitionPhase && <CombatTransition phase={transitionPhase} />}
      {/* Notifications éphémères (toasts) : sauvegarde, nouvel aventurier,
          renommage de partie… Affichées en surimpression, en haut à droite. */}
      <ToastContainer toasts={toasts} />
    </div>
  );
}

export default App;
