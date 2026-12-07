import { Party } from "../../classes/Exploration/Party";
import { QuestSystem } from "../../classes/Progression/QuestSystem";
import { Dungeon } from "../../classes/World/Dungeon";
import { Zone, ZoneType } from "../../classes/World/Zone";
import { Campfire } from "../../classes/Progression/Campfire";
import { Position, Statistics } from "../../classes/Types";
import { WorldService } from "../World/WorldService";
import { PartyService } from "../Hub/PartyService";
import { PartyRoomService } from "../Hub/PartyRoomService";
import { ZoneFactory } from "../factory/ZoneFactory";
import { CampfireService } from "./CampfireService";
import { ChestService } from "./ChestService";
import { Chest } from "../../classes/Types";
import { EncounterEngine } from "../../classes/Exploration/EncounterEngine";
import { CombatService } from "../Battle/CombatService";
import { CombatSessionService } from "../Battle/CombatSessionService";
import { LootEngine } from "../../classes/Progression/LootEngine";
import { HubSerializer } from "../Hub/HubSerializer";
import { Weapon } from "../../classes/Items/Weapon";
import { Consumable } from "../../classes/Items/Consumable";
import { BlueMage } from "../../classes/Jobs/BlueMage";
import { QuestService } from "../Progression/QuestService";
import { ItemFactory } from "../factory/ItemFactory";

/** Direction de déplacement (4 directions, pas de diagonale). */
export type Direction = "north" | "south" | "east" | "west";

/**
 * Démons de zone ancrés par biome (Phase B). Le flux live **régénère** les
 * zones à chaque entrée (nouveau seed), il n'utilise pas les zones du
 * `WorldMap` : l'ancrage est donc refait ici, à la construction de la session.
 *
 * Mapping (livret) :
 *  - Adrammelech → Forêt des soupirs (Forest) — auto-présent si la quête
 *    « kidnappeur » est acceptée.
 *  - Bélias → Tour du serment (Tower).
 *  - Hashmal → Vallée des cendres (Canyon).
 *
 * (Zeromus / porte de sang = Phase D, géré séparément.)
 */
const ZONE_DEMONS: { biome: ZoneType; demonName: string; requiresQuest?: string }[] = [
  { biome: "Forest", demonName: "Adrammelech, le Grand Courroux", requiresQuest: "quest_kidnappeur" },
  { biome: "Tower", demonName: "Bélias, le Titan" },
  { biome: "Canyon", demonName: "Hashmal, le Grand Ordonnateur" },
];

/**
 * Backend de persistance d'une session de donjon.
 *
 *  - `player` : mode solo — l'équipe est celle du joueur (`PartyService`).
 *  - `room`   : mode multi-joueurs — l'équipe est **partagée** par la partie
 *    (`PartyRoomService`) ; la session est cléée par `roomId` et commune à
 *    tous les membres de la room.
 */
export type DungeonStorage =
  | { kind: "player"; playerId: string }
  | { kind: "room"; roomId: string };

const DIRECTIONS: Record<Direction, { row: number; col: number }> = {
  north: { row: -1, col: 0 },
  south: { row: 1, col: 0 },
  east: { row: 0, col: 1 },
  west: { row: 0, col: -1 },
};

/**
 * Session d'exploration d'un donjon (mode déplacement, temps réel).
 *
 * Pont entre la session de ville (`HubSessionService`) et le moteur
 * d'exploration : le joueur entre dans un donjon depuis la mappemonde, se
 * déplace case par case sur la grille, se repose aux feux de camp, et quitte
 * le donjon (ce qui persiste l'équipe).
 *
 * **Régénération** : à chaque entrée, le donjon est régénéré avec un nouveau
 * seed (nouvelle grille) et un nombre d'étages dynamique (`2 + niveau`).
 *
 * NB : le combat n'est pas encore branché (périmètre = déplacement). Les
 * rencontres aléatoires et le butin seront ajoutés ensuite.
 */
export class ExplorationSessionService {
  /** Sessions en mémoire (playerId → session de donjon). */
  private static sessions: Map<string, DungeonSession> = new Map();

  /**
   * Entre dans un donjon en **mode solo** : charge l'équipe du joueur,
   * **régénère** le donjon (nouveau seed, nb d'étages dynamique) et démarre à
   * l'étage 1.
   *
   * @returns l'état sérialisé pour le front.
   */
  static async enterDungeon(playerId: string, dungeonId: string): Promise<any> {
    const game = await PartyService.loadGame(playerId);
    if (!game) throw new Error("Aucune partie trouvée. Rejoignez d'abord une ville.");
    // **Blocage des déplacements** : la zone doit être la position actuelle
    // (re-entrée immédiate depuis la sortie) OU adjacente à la position
    // (hub en ville, ou donjon à la sortie d'une zone). Pas de téléportation
    // d'un bout à l'autre de la carte.
    if (game.currentNodeId !== dungeonId && !(await WorldService.isAdjacent(game.currentNodeId, dungeonId))) {
      throw new Error("Cette zone n'est pas accessible depuis votre position actuelle.");
    }
    await this.assertLakeAccess(game.party, dungeonId);
    const session = await this.buildSession(game.party, game.questSystem, dungeonId);
    session.storage = { kind: "player", playerId };
    session.hubId = game.currentHubId;
    session.currentNodeId = dungeonId; // la position de l'équipe devient la zone
    this.sessions.set(playerId, session);
    // Persiste la position (nœud = la zone) pour que le cercle blanc la suive.
    await PartyService.saveGame(playerId, game.party, game.questSystem, game.currentHubId, dungeonId);
    return this.serialize(session);
  }

  /**
   * Entre dans un donjon en **mode multi-joueurs** : charge l'équipe **partagée**
   * de la room, régénère le donjon et démarre à l'étage 1. La session est cléée
   * par `roomId` (commune à tous les membres).
   *
   * @returns l'état sérialisé pour le front.
   */
  static async enterDungeonRoom(roomId: string, dungeonId: string): Promise<any> {
    const game = await PartyRoomService.loadParty(roomId);
    // **Blocage des déplacements** : la zone doit être la position actuelle
    // (re-entrée immédiate depuis la sortie) OU adjacente à la position
    // (hub en ville, ou donjon à la sortie d'une zone). Pas de téléportation
    // d'un bout à l'autre de la carte.
    if (game.currentNodeId !== dungeonId && !(await WorldService.isAdjacent(game.currentNodeId, dungeonId, game.worldSeed))) {
      throw new Error("Cette zone n'est pas accessible depuis votre position actuelle.");
    }
    await this.assertLakeAccess(game.party, dungeonId, game.worldSeed);
    const session = await this.buildSession(game.party, game.questSystem, dungeonId, undefined, game.worldSeed);
    session.storage = { kind: "room", roomId };
    session.hubId = game.currentHubId;
    session.currentNodeId = dungeonId; // la position de l'équipe devient la zone
    session.difficulty = game.difficulty;
    session.worldSeed = game.worldSeed;
    this.sessions.set(roomId, session);
    // Persiste la position (nœud = la zone) + le snapshot du donjon (seed,
    // étage, position) pour que la reconnexion restaure le donjon en cours.
    await PartyRoomService.setCurrentNodeId(roomId, dungeonId);
    await this.persistAll(session);
    return this.serialize(session);
  }

  /**
   * **Accès au Lac de Qual-Chen** : il faut l'**Embarcation** (objet de quête
   * remis par le Pêcheur) dans le sac commun pour traverser. Bloque l'entrée
   * dans toute zone de biome `Lake` tant que l'objet n'est pas récupéré.
   */
  private static async assertLakeAccess(party: Party, dungeonId: string, worldSeed?: number): Promise<void> {
    const dungeon = await WorldService.getDungeonById(dungeonId, worldSeed);
    if (!dungeon || dungeon.biome !== "Lake") return;
    const hasBoat = party.bag.some((i) => i.name === "Embarcation");
    if (!hasBoat) {
      throw new Error("Il vous faut une embarcation pour traverser le lac. Parlez au Pêcheur de Qual-Chen.");
    }
  }

  /**
   * Construit la session de donjon (régénération de la grille) à partir d'une
   * équipe. Commun au mode solo et au mode room.
   */
  private static async buildSession(
    party: Party,
    questSystem: QuestSystem,
    dungeonId: string,
    seed?: number,
    worldSeed?: number
  ): Promise<DungeonSession> {
    const world = await WorldService.getWorld(worldSeed);
    const node = world.nodes.find((n) => n.id === dungeonId);
    if (!(node instanceof Dungeon)) throw new Error(`Donjon introuvable : ${dungeonId}`);

    // Niveau effectif (scaling dynamique) — clé = dungeon.id (cohérent avec
    // le front qui stocke/détecte les zones complétées par id).
    const level = party.effectiveZoneLevel(dungeonId);
    // Le lac est une **zone unique** (pas d'étages) : on y entre, on explore,
    // on en repart par le même port. Les autres donjons ont 2 + niveau étages.
    const floors = node.biome === "Lake" ? 1 : 2 + level;

    // Régénération : un nouveau seed à chaque entrée → nouvelle grille. En mode
    // **restauration** (seed fourni), on réutilise le seed persisté pour
    // reconstruire exactement la même grille.
    const finalSeed = seed ?? Math.floor(Math.random() * 1_000_000);
    const levels: Zone[] = [];
    for (let f = 1; f <= floors; f++) {
      levels.push(
        ZoneFactory.create({
          name: `${node.name} E.${f}`,
          type: node.biome,
          zoneLevel: level,
          seed: finalSeed + f, // seed distinct par étage (grilles différentes)
          parentDungeonName: node.name,
          floor: f,
        })
      );
    }
    const dungeon = new Dungeon(node.id, node.name, level, node.biome, levels, finalSeed);

    // Ancrage des démons de zone (Phase B) : le flux live régénère les zones,
    // donc on re-cale le démon du biome sur une impasse du **dernier étage**
    // (le défi se joue en fin de donjon, pas à l'entrée).
    this.anchorZoneDemons(levels[levels.length - 1]);

    // Porte de sang (Phase D) : une case **bloquante** sur le dernier étage de
    // la caverne, avec Zeromus ancré derrière. Le rituel (« Cœur de sang ») la
    // débloque. Défi optionnel (la porte ne bloque jamais la sortie).
    this.anchorBloodDoor(levels[levels.length - 1]);

    // Quêtes : entrer dans la zone complète les étapes `goTo` dont la cible est
    // le nom du donjon (ex. « Aller pêcher au Lac de Qual-Chen »). Idempotent :
    // à la restauration, les étapes sont déjà faites → rien ne se passe. La
    // récompense d'une quête ainsi complétée est distribuée (démon + or/XP).
    const enterProgress = QuestService.onEnterZone(questSystem, node.name);
    QuestService.distributeCompletedRewards(enterProgress, party.members);

    // Position de départ : la tuile de départ du 1er étage. En mode
    // restauration, la position vient de la party (déjà à jour en base) → on
    // ne l'écrase pas.
    if (seed === undefined) {
      const firstZone = levels[0];
      party.moveTo({ ...firstZone.startTile });
    }

    return {
      party,
      questSystem,
      dungeon,
      currentFloor: 0,
      activeCampfire: undefined,
      completed: false,
      storage: { kind: "player", playerId: "" }, // rempli par l'appelant
      woodCampfires: [],
      defeatedDemonsThisZone: [],
      repousseTurnsLeft: 0,
    };
  }

  /**
   * Ancre le **démon de zone** du biome sur l'étage donné (Phase B).
   *
   * Le flux live régénère les zones à chaque entrée (nouveau seed), il n'utilise
   * pas les zones du `WorldMap` : l'ancrage est donc refait ici. Le démon est
   * placé sur une **impasse** (cul-de-sac) de préférence, sinon sur une case
   * praticable (jamais le point de départ).
   *
   * @param zone l'étage du donjon qui porte le démon (le **dernier** étage).
   */
  /**
   * Vérifie si une case **bloque la sortie** : en la supprimant, il n'y a plus
   * de chemin entre le point de départ et la sortie. Le démon ne doit jamais
   * être placé sur une telle case (le combat serait obligatoire et un one-shot
   * comme Combustion (72 PV) serait fatal).
   */
  private static blocksExit(zone: Zone, pos: Position): boolean {
    const key = (p: Position) => `${p.row},${p.col}`;
    const blockedKey = key(pos);
    const startKey = key(zone.startTile);
    const endKey = key(zone.endTile);
    if (blockedKey === startKey || blockedKey === endKey) return true;

    const rows = zone.tileMap.length;
    const cols = zone.tileMap[0].length;
    const visited = new Set<string>([startKey]);
    const queue: Position[] = [zone.startTile];
    const dirs = [
      { row: -1, col: 0 }, { row: 1, col: 0 },
      { row: 0, col: -1 }, { row: 0, col: 1 },
    ];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (key(cur) === endKey) return false; // chemin trouvé → ne bloque pas
      for (const d of dirs) {
        const next = { row: cur.row + d.row, col: cur.col + d.col };
        const nk = key(next);
        if (visited.has(nk) || nk === blockedKey) continue;
        if (next.row < 0 || next.col < 0 || next.row >= rows || next.col >= cols) continue;
        if (!zone.tileMap[next.row][next.col]) continue;
        visited.add(nk);
        queue.push(next);
      }
    }
    return true; // pas de chemin → bloque la sortie
  }

  private static anchorZoneDemons(zone: Zone): void {
    const spec = ZONE_DEMONS.find((d) => d.biome === zone.biome);
    if (!spec) return;

    // Position : une impasse de préférence, sinon une case praticable. On
    // exclut le point de départ ET la sortie (endTile), et toute case qui
    // **bloque la sortie** (le combat doit rester optionnel ; un one-shot
    // comme Combustion (72 PV) serait fatal si le joueur est obligé de
    // passer par le démon pour sortir).
    const key = (p: Position) => `${p.row},${p.col}`;
    const startKey = key(zone.startTile);
    const endKey = key(zone.endTile);
    const walkable: Position[] = [];
    zone.tileMap.forEach((row, r) =>
      row.forEach((walkableTile, c) => {
        if (walkableTile) walkable.push({ row: r, col: c });
      })
    );
    const chestKeys = new Set(zone.chests.map((c) => key(c.position)));
    const isSafe = (p: Position) =>
      key(p) !== startKey && key(p) !== endKey && !chestKeys.has(key(p)) && !this.blocksExit(zone, p);
    const deadEnd = zone.deadEnds.find(isSafe);
    let position = deadEnd ?? walkable.find(isSafe);
    let isDeadEnd = !!deadEnd;
    if (!position) {
      // Aucune case sûre (grille linéaire sans cul-de-sac) : on **crée** une
      // impasse reliée à une case qui n'est pas la sortie. Une impasse (feuille
      // du graphe) ne bloque jamais la sortie → le combat reste optionnel.
      // Le démon de zone est ainsi **toujours présent** (défi de fin de donjon).
      const created = this.createSafeDeadEnd(zone);
      if (!created) return; // grille dégénérée (impossible en pratique).
      position = created;
      isDeadEnd = true;
    }

    zone.specialEncounters.push({
      demonName: spec.demonName,
      position,
      deadEnd: isDeadEnd,
      requiresQuest: spec.requiresQuest,
    });
  }

  /**
   * Crée une **impasse sûre** quand aucune case existante ne convient (grille
   * linéaire sans cul-de-sac). On ajoute une case libre adjacente à une case
   * praticable qui n'est pas la sortie : la nouvelle case est une feuille du
   * graphe, elle ne bloque donc jamais la sortie (le combat reste optionnel).
   *
   * @returns la position de la nouvelle impasse, ou `null` si impossible.
   */
  private static createSafeDeadEnd(zone: Zone): Position | null {
    const key = (p: Position) => `${p.row},${p.col}`;
    const endKey = key(zone.endTile);
    const rows = zone.tileMap.length;
    const cols = zone.tileMap[0].length;
    const dirs = [
      { row: -1, col: 0 }, { row: 1, col: 0 },
      { row: 0, col: -1 }, { row: 0, col: 1 },
    ];
    // On cherche une case praticable (≠ sortie) ayant un voisin libre.
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!zone.tileMap[r][c]) continue;
        if (key({ row: r, col: c }) === endKey) continue; // pas la sortie
        for (const d of dirs) {
          const nr = r + d.row;
          const nc = c + d.col;
          if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
          if (zone.tileMap[nr][nc]) continue; // déjà occupée
          // On crée l'impasse ici (feuille → ne bloque pas la sortie).
          zone.tileMap[nr][nc] = true;
          zone.deadEnds.push({ row: nr, col: nc });
          return { row: nr, col: nc };
        }
      }
    }
    return null;
  }

  /**
   * Ancre la **porte de sang** (Phase D) sur l'étage donné : une case
   * **bloquante** sur laquelle est ancré Zeromus.
   *
   * La porte n'est présente que dans la **caverne** (biome `Cave`). Tant que
   * la case est bloquée, on ne peut pas y marcher ; le rituel
   * (`performBloodRitual`, objet « Cœur de sang ») la débloque et révèle
   * Zeromus — un défi **optionnel** (la porte ne bloque jamais la sortie,
   * comme le démon de zone : on la place sur une case qui ne coupe pas le
   * chemin vers la sortie).
   *
   * @param zone l'étage du donjon qui porte la porte (le **dernier** étage).
   */
  private static anchorBloodDoor(zone: Zone): void {
    if (zone.biome !== "Cave") return;

    const key = (p: Position) => `${p.row},${p.col}`;
    const startKey = key(zone.startTile);
    const endKey = key(zone.endTile);
    const walkable: Position[] = [];
    zone.tileMap.forEach((row, r) =>
      row.forEach((walkableTile, c) => {
        if (walkableTile) walkable.push({ row: r, col: c });
      })
    );
    // Exclut le départ, la sortie, les coffres, les démons déjà ancrés, et
    // toute case qui **bloque la sortie** (le rituel + le combat doivent
    // rester optionnels).
    const used = new Set(zone.specialEncounters.map((se) => key(se.position)));
    const chestKeys = new Set(zone.chests.map((c) => key(c.position)));
    const isSafe = (p: Position) =>
      key(p) !== startKey &&
      key(p) !== endKey &&
      !used.has(key(p)) &&
      !chestKeys.has(key(p)) &&
      !this.blocksExit(zone, p);
    const deadEnd = zone.deadEnds.find(isSafe);
    const position = deadEnd ?? walkable.find(isSafe);
    if (!position) return; // aucune case sûre → pas de porte (défi optionnel).

    // La porte est une case **bloquante** ; Zeromus est ancré dessus.
    zone.blockedTiles.push(position);
    zone.specialEncounters.push({
      demonName: "Zeromus, le Condamnateur",
      position,
      deadEnd: !!deadEnd,
    });
  }

  /**
   * Déplace l'équipe d'une case dans la direction donnée.
   *
   * Valide que la case cible est adjacente et praticable. Gère la détection
   * de feu de camp et la progression d'étage (atteinte de la tuile de sortie).
   *
   * @param sessionKey clé de la session (`playerId` en solo, `roomId` en room).
   * @returns l'état sérialisé (ou une erreur si le déplacement est invalide).
   */
  static async move(sessionKey: string, direction: Direction): Promise<any> {
    const session = this.require(sessionKey);
    if (session.completed) {
      return { logs: ["Le donjon est terminé."], state: this.serialize(session), exited: true };
    }

    // **Garde-fou anti course** : si un combat est déjà actif (déclenché par le
    // pas précédent, mais le front n'a pas encore basculé sur la vue de combat),
    // on refuse le déplacement. Sans ça, un 2e `move` enchaîné pendant le
    // chargement du combat déplacerait l'équipe et relancerait un roll de
    // rencontre → le 1er combat serait orphelin (annulé).
    if (CombatSessionService.isActive(sessionKey)) {
      return { logs: ["Un combat est en cours."], state: this.serialize(session) };
    }

    const zone = session.dungeon.levels[session.currentFloor];
    const delta = DIRECTIONS[direction];
    if (!delta) throw new Error(`Direction invalide : ${direction}`);

    const from = session.party.position;
    const to: Position = { row: from.row + delta.row, col: from.col + delta.col };

    // Validation : dans les bornes + tuile praticable.
    if (!this.isWalkable(zone, to)) {
      return { logs: ["Vous ne pouvez pas vous déplacer dans cette direction."], state: this.serialize(session) };
    }

    session.party.moveTo(to);
    // Persiste l'équipe + le snapshot (position, tuiles visitées) pour que
    // la reconnexion restaure la même position dans le donjon.
    await this.persistAll(session);

    // **Rencontre spéciale (démon de zone)** : priorité sur la rencontre
    // aléatoire. Si l'équipe marche sur la case d'un démon ancré (impasse),
    // le combat se déclenche. Un démon conditionnel (`requiresQuest`) n'est
    // actif que si la quête correspondante est acceptée (ex. Adrammelech si la
    // quête « kidnappeur » l'est). Un démon déjà vaincu dans la session ne se
    // re-détecte plus (le défi est optionnel).
    const special = zone.getSpecialEncounterAt(to);
    if (special && !session.defeatedDemonsThisZone.includes(special.demonName)) {
      const questAccepted = special.requiresQuest
        ? session.questSystem.getQuest(special.requiresQuest)?.accepted ?? false
        : true;
      if (questAccepted) {
        const combatState = CombatSessionService.startDemonCombat(sessionKey, session, special.demonName);
        return {
          logs: [`Un démon se dresse sur votre route : ${special.demonName} !`],
          state: this.serialize(session),
          combat: combatState,
        };
      }
    }

    // **Repousse** : l'effet annule les rencontres aléatoires. Le compteur
    // (en pas) est décrémenté à chaque déplacement.
    const repousseActive = session.repousseTurnsLeft > 0;
    if (repousseActive) session.repousseTurnsLeft--;

    // **Rencontre aléatoire** : à chaque pas, le moteur de rencontre décide si
    // un combat se déclenche (formule du livret : aléatoire < P, P par biome).
    // Si rencontre → on démarre un **combat interactif** (le front bascule sur
    // la vue de combat et pilote le tour par tour).
    const encounter = EncounterEngine.roll(zone, session.party, repousseActive);
    if (encounter) {
      const combatState = CombatSessionService.startCombat(sessionKey, session, encounter);
      return { logs: ["⚔️ Rencontre !"], state: this.serialize(session), combat: combatState };
    }

    // Événements de la case (feu de camp, coffre, escalier, porte de sortie).
    return this.resolveTileEvents(session, to, sessionKey);
  }

  /**
   * Résout les **événements de la case** courante : feu de camp, coffre,
   * escalier (étage suivant) ou porte de sortie (fin du donjon).
   *
   * Appelé après **chaque déplacement** ET **après un combat** : si un combat
   * s'est déclenché en marchant sur un coffre / un feu / une échelle / une
   * porte, la détection est re-faite à la fin du combat pour que l'événement
   * soit disponible sans avoir à se déplacer d'une case et revenir.
   *
   * @returns l'objet à retourner au front (état courant, transition d'étage,
   *          ou sortie du donjon avec `exited: true`).
   */
  static async resolveTileEvents(
    session: DungeonSession,
    to: Position,
    sessionKey: string
  ): Promise<any> {
    const zone = session.dungeon.levels[session.currentFloor];

    // Détection de feu de camp sur la case.
    const camp = zone.checkpoints.find(
      (c) => c.position?.row === to.row && c.position?.col === to.col
    );
    session.activeCampfire = camp;

    // Détection de coffre sur la case (bouton d'ouverture).
    const chest = zone.chests.find(
      (c) => c.position.row === to.row && c.position.col === to.col
    );
    session.activeChest = chest;

    // Atteinte de la tuile d'arrivée (escalier ou porte de sortie).
    if (to.row === zone.endTile.row && to.col === zone.endTile.col) {
      const isLastFloor = session.currentFloor === session.dungeon.levels.length - 1;
      if (!isLastFloor) {
        // Escalier → étage suivant.
        session.currentFloor++;
        const nextZone = session.dungeon.levels[session.currentFloor];
        session.party.moveTo({ ...nextZone.startTile });
        session.activeCampfire = undefined;
        session.activeChest = undefined;
        await this.persistAll(session);
        return {
          logs: [`Vous montez à l'étage ${session.currentFloor + 1}.`],
          state: this.serialize(session),
        };
      }
      // Porte de sortie (dernier étage) → donjon terminé + **auto-sortie**.
      session.completed = true;
      // Le Lac de Qual-Chen n'a pas de montée de niveau prévue (sinon le
      // worldLevel dépasserait 6) : on marque la zone complétée sans incrémenter.
      const isLake = session.dungeon.biome === "Lake";
      session.party.completeZone(session.dungeon.id, !isLake);
      // **Position** : une zone de transition mène au hub au-delà ; une impasse
      // ramène l'équipe au hub de départ.
      const exit = await this.resolveExitPosition(session);
      await this.persist(session, exit.nodeId);
      await this.clearSnapshot(session);
      this.sessions.delete(sessionKey);
      const logs = ["Vous avez atteint la sortie du donjon ! Zone terminée."];
      if (exit.log) logs.push(exit.log);
      return { logs, state: this.serialize(session), exited: true };
    }

    return { state: this.serialize(session) };
  }

  /**
   * Détermine le **nœud de position** après la sortie d'une zone.
   *
   * L'équipe reste **sur le nœud du donjon** (pas téléportée dans une ville) :
   * elle se retrouve sur la mappemonde, positionnée sur la zone qu'elle vient
   * de terminer, et choisit alors sa destination parmi les villes adjacentes.
   *  - **transition** (le donjon relie 2 hubs) → les 2 villes sont adjacentes ;
   *    la ville au-delà est marquée comme découverte (brouillard de guerre).
   *  - **impasse** (le donjon n'a qu'un seul hub) → seule la ville de départ
   *    est adjacente.
   *
   * `session.hubId` (le hub de base, services de ville) reste le hub de
   * départ : il ne sera mis à jour que quand l'équipe entrera réellement dans
   * une ville (`changeHub`).
   */
  private static async resolveExitPosition(
    session: DungeonSession
  ): Promise<{ nodeId: string; log: string | null }> {
    const fromHubId = session.hubId ?? "";
    const beyond = await WorldService.getHubBeyondDungeon(session.dungeon.id, fromHubId, session.worldSeed);
    // L'équipe reste sur le donjon (le cercle blanc de la mappemonde la suit).
    session.currentNodeId = session.dungeon.id;
    if (beyond) {
      // Transition : la ville au-delà est découverte (visible sur la carte).
      session.party.markHubVisited(beyond.id);
      return {
        nodeId: session.dungeon.id,
        log: `Vous êtes à la sortie de la zone. Vous pouvez rejoindre ${beyond.name} ou revenir en arrière.`,
      };
    }
    // Impasse : seule la ville de départ est adjacente.
    return {
      nodeId: session.dungeon.id,
      log: "Vous êtes à la sortie de la zone.",
    };
  }

  /**
   * Se repose au feu de camp courant (si l'équipe est dessus et qu'il est
   * encore utilisable).
   */
  static async restAtCampfire(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    if (!session.activeCampfire) {
      return { logs: ["Il n'y a pas de feu de camp ici."], state: this.serialize(session) };
    }
    const logs = CampfireService.restAtCampfire(session.party, session.activeCampfire);
    await this.persistAll(session);
    return { logs, state: this.serialize(session) };
  }

  /**
   * Utilise l'objet **« Bois »** : crée un feu de camp sur la **case courante**
   * (qui doit être **vide** : pas de feu, pas de coffre, pas de sortie/escalier)
   * et s'y repose immédiatement (50% PV max, 50% PM max, comme un feu de camp
   * normal). Le feu est consommé (il laisse une **bûche**, `isUsed = true`).
   *
   * Le bois est consommé depuis le **sac commun** de l'équipe. Le feu créé est
   * persisté dans le snapshot (`woodCampfires`) pour survivre à la reconnexion.
   */
  static async useWood(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    const wood = this.lightWoodCampfire(session);
    if (wood.error) return { logs: [wood.error], state: this.serialize(session) };
    await this.persistAll(session);
    return { logs: wood.logs!, state: this.serialize(session) };
  }

  /**
   * Allume un **feu de bois** sur la case courante (qui doit être **vide** :
   * pas de feu, pas de coffre, pas de sortie/escalier) et s'y repose
   * immédiatement (50% PV max, 50% PM max, comme un feu de camp normal). Le
   * feu est consommé (il laisse une **bûche**, `isUsed = true`).
   *
   * Consomme un « Bois » du **sac commun**. Le feu créé est persisté dans le
   * snapshot (`woodCampfires`) pour survivre à la reconnexion.
   *
   * Partagé entre le bouton dédié (`useWood`) et l'usage depuis le sac
   * (`useItem`), pour que les deux aient exactement le même effet.
   */
  private static lightWoodCampfire(session: DungeonSession): { logs?: string[]; error?: string } {
    const zone = session.dungeon.levels[session.currentFloor];
    const pos = session.party.position;

    // La case doit être **vide** : pas de feu de camp, pas de coffre, pas de
    // sortie/escalier.
    if (zone.checkpoints.some((c) => c.position?.row === pos.row && c.position?.col === pos.col)) {
      return { error: "Il y a déjà un feu de camp sur cette case." };
    }
    if (zone.chests.some((c) => c.position.row === pos.row && c.position.col === pos.col)) {
      return { error: "Il y a un coffre sur cette case." };
    }
    if (pos.row === zone.endTile.row && pos.col === zone.endTile.col) {
      return { error: "On ne peut pas allumer un feu sur la sortie." };
    }

    // Consomme un « Bois » du sac commun.
    const woodIdx = session.party.bag.findIndex((i) => i.name === "Bois");
    if (woodIdx === -1) {
      return { error: "Vous n'avez pas de bois dans le sac commun." };
    }
    session.party.bag.splice(woodIdx, 1);

    // Crée le feu de camp sur la case courante et s'y repose (50% PV/MP max,
    // saute les morts). `rest()` marque le feu comme consommé (bûche).
    const camp = new Campfire("Feu de bois", 0.5, 0.5, { row: pos.row, col: pos.col });
    camp.createdByWood = true;
    camp.rest(session.party.members);
    zone.checkpoints.push(camp);
    session.woodCampfires.push({ row: pos.row, col: pos.col, floor: session.currentFloor });
    session.activeCampfire = camp;

    return { logs: ["🪵 Vous allumez un feu de bois et vous reposez (+50% PV/MP)."] };
  }

  /**
   * Ouvre le coffre sur la case courante (si l'équipe est dessus et qu'il est
   * encore fermé). Le contenu (1 à 3 objets) est tiré selon le type de coffre
   * et le niveau de la zone, puis ajouté au sac du premier membre (pot commun
   * de l'équipe, comme les achats du marchand).
   */
  static async openChest(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    const chest = session.activeChest;
    if (!chest) {
      return { logs: ["Il n'y a pas de coffre ici."], state: this.serialize(session) };
    }
    if (chest.opened) {
      return { logs: ["Ce coffre est déjà vide."], state: this.serialize(session) };
    }

    const zone = session.dungeon.levels[session.currentFloor];
    const items = ChestService.rollChestContents(chest.type, zone.zoneLevel);

    // Les objets rejoignent le **sac commun** de l'équipe (partagé par tous).
    for (const item of items) session.party.bag.push(item);

    // Marque le coffre comme ouvert (session courante).
    chest.opened = true;
    session.activeChest = chest;
    await this.persistAll(session);

    const label = chest.type === "rare" ? "rare" : "commun";
    const logs: string[] = [`Vous ouvrez un coffre ${label}.`];
    if (items.length === 0) {
      logs.push("Il est vide...");
    } else {
      logs.push(`L'équipe récupère : ${items.map((i) => i.name).join(", ")}.`);
    }
    return { logs, state: this.serialize(session) };
  }

  /**
   * Rituel de la **porte de sang** (Phase D) : débloque la case bloquée
   * **adjacente** en consommant l'objet « Cœur de sang » du sac commun.
   *
   * L'équipe doit être **adjacente** à la porte (la case est bloquante, on ne
   * peut pas y marcher). Conditions :
   *  - une case bloquée (porte de sang) est adjacente à la position courante ;
   *  - le sac commun contient le « Cœur de sang ».
   *
   * Succès : l'objet est consommé, la case est débloquée, et Zeromus (ancré
   * dessus) est révélé — un défi **optionnel** (l'équipe choisit d'y marcher
   * pour le combattre).
   */
  static async performBloodRitual(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    const zone = session.dungeon.levels[session.currentFloor];
    const pos = session.party.position;

    // Trouve la porte de sang adjacente (case bloquée à 1 pas).
    const neighbors: Position[] = [
      { row: pos.row - 1, col: pos.col },
      { row: pos.row + 1, col: pos.col },
      { row: pos.row, col: pos.col - 1 },
      { row: pos.row, col: pos.col + 1 },
    ];
    const door = neighbors.find((n) => zone.isBlocked(n));
    if (!door) {
      return { logs: ["Il n'y a pas de porte de sang à proximité."], state: this.serialize(session) };
    }

    // Consomme le « Cœur de sang » du sac commun.
    const idx = session.party.bag.findIndex((i) => i.name === "Cœur de sang");
    if (idx === -1) {
      return { logs: ["Le rituel échoue : il faut le Cœur de sang."], state: this.serialize(session) };
    }
    session.party.bag.splice(idx, 1);

    // Débloque la porte.
    zone.unblockTile(door);

    // Le démon ancré sur la case (Zeromus) est révélé.
    const revealed = zone.getSpecialEncounterAt(door);
    const logs: string[] = ["Le Cœur de sang pulse... La porte de sang s'ouvre dans un craquement de chair."];
    if (revealed) {
      logs.push(`${revealed.demonName} se dresse au-delà. (Défi optionnel : avancez pour l'affronter.)`);
    }
    await this.persistAll(session);
    return { logs, state: this.serialize(session) };
  }

  /**
   * **Pêche** (Lac de Qual-Chen) : l'équipe jette la ligne. Le serveur fait le
   * roll (10 s max, ~25 %/s de chance de prise) et renvoie le résultat.
   *
   * - **Prise** : un Poisson est ajouté au sac commun.
   * - **Mateus** : si l'équipe est sur l'une des 5 tuiles de la croix
   *   (`zone.fishingTiles`) et que Mateus n'est pas encore vaincu, la prise est
   *   **Mateus, le Corrompu** — le front joue l'animation puis appelle
   *   `fishMateus` pour démarrer le combat.
   * - **Rien** : « ça ne mord pas » (ou « quelque chose bloque la ligne » sur
   *   une tuile de Mateus).
   *
   * Le résultat porte `atSecond` (la seconde où la prise se fait, 10 si rien)
   * pour que le front anime la phase de pêche (emoji 🎣/🚣‍♂️ + ligne qui
   * grossit) avant de révéler le résultat. Le log de pêche est géré par le
   * front (animation) ; le back ne renvoie que le résultat + l'état (sac).
   */
  static async fish(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    const zone = session.dungeon.levels[session.currentFloor];
    if (zone.biome !== "Lake") {
      return { logs: ["On ne peut pêcher que sur le lac."], state: this.serialize(session) };
    }
    const pos = session.party.position;
    const onMateusTile = zone.fishingTiles.some(
      (t) => t.row === pos.row && t.col === pos.col
    );
    const MATEUS = "Mateus, le Corrompu";
    const mateusAvailable = onMateusTile && !session.defeatedDemonsThisZone.includes(MATEUS);

    // Roll : 10 s max, ~25 %/s de chance de prise.
    let atSecond = 10;
    let caught = false;
    for (let s = 1; s <= 10; s++) {
      if (Math.random() < 0.25) {
        atSecond = s;
        caught = true;
        break;
      }
    }

    if (caught) {
      if (mateusAvailable) {
        // Mateus : le front anime puis appelle fishMateus pour le combat.
        return { outcome: "mateus", atSecond, onMateusTile: true, state: this.serialize(session) };
      }
      // Poisson : ajouté au sac commun.
      const fish = ItemFactory.create("Poisson");
      if (fish) session.party.bag.push(fish);
      await this.persist(session);
      return { outcome: "fish", atSecond, onMateusTile, state: this.serialize(session) };
    }

    // Aucune prise.
    return { outcome: "nothing", atSecond: 10, onMateusTile, state: this.serialize(session) };
  }

  /**
   * **Combat contre Mateus** (Lac de Qual-Chen) : appelé par le front à la fin
   * de l'animation de pêche quand la prise est Mateus. Démarre le combat de
   * démon (comme les autres démons de zone). Une seule fois (defeatedDemons).
   */
  static async fishMateus(sessionKey: string): Promise<any> {
    const session = this.require(sessionKey);
    const zone = session.dungeon.levels[session.currentFloor];
    if (zone.biome !== "Lake") {
      return { logs: ["On ne peut pêcher que sur le lac."], state: this.serialize(session) };
    }
    const MATEUS = "Mateus, le Corrompu";
    if (session.defeatedDemonsThisZone.includes(MATEUS)) {
      return { logs: ["Mateus a déjà été vaincu."], state: this.serialize(session) };
    }
    const combatState = CombatSessionService.startDemonCombat(sessionKey, session, MATEUS);
    return {
      logs: ["⚔️ Mateus, le Corrompu, surgit de l'eau !"],
      state: this.serialize(session),
      combat: combatState,
    };
  }

  /**
   * Équipe une arme du sac en main droite/gauche **pendant** le donjon.
   *
   * Opère directement sur `session.party` (l'équipe en mémoire du donjon) —
   * et non via `PartyRoomService.equip` qui rechargerait la partie depuis la
   * DB (état **stale** pendant le donjon, risque d'écraser la progression).
   * Persiste ensuite pour conserver l'équipement.
   */
  static async equip(sessionKey: string, memberId: string, itemId: string, hand: "right" | "left"): Promise<any> {
    const session = this.require(sessionKey);
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: this.serialize(session) };
    const item = session.party.bag.find((i) => i.id === itemId);
    if (!item || item.type !== "weapon") {
      return { logs: ["Cette arme n'est pas dans le sac commun."], state: this.serialize(session) };
    }
    session.party.bag.splice(session.party.bag.indexOf(item), 1);
    if (hand === "left" && !HubSerializer.canDualWield(member)) {
      return {
        logs: [`${member.name} ne peut pas s'équiper d'une arme en main gauche (passif Double Armement requis).`],
        state: this.serialize(session),
      };
    }
    try {
      const weapon = item as unknown as Weapon;
      if (hand === "right") member.equipRightHand(weapon);
      else member.equipLeftHand(weapon);
      session.party.migrateMemberBags();
      const logs = [`${member.name} équipe ${item.name} en main ${hand === "right" ? "droite" : "gauche"}.`];
      await this.persist(session);
      return { logs, state: this.serialize(session) };
    } catch (err: any) {
      return { logs: [err?.message ?? "Impossible d'équiper cette arme."], state: this.serialize(session) };
    }
  }

  /**
   * Utilise un consommable du sac **pendant** le donjon. Opère sur
   * `session.party` puis persiste.
   *
   * - **Ciblage** : `targetId` (défaut = l'utilisateur) permet d'appliquer un
   *   soin / une réanimation / un statut sur un **allié en particulier**
   *   (ex. Queue de phénix sur un allié KO).
   * - **Bois** : allume un feu de camp sur la case courante (même effet que le
   *   bouton dédié `useWood`).
   * - **Repousse** : annule les rencontres aléatoires pendant 3 pas.
   * - **Corde Sortie** : quitte le donjon (retour au hub de départ).
   */
  static async useItem(sessionKey: string, memberId: string, itemId: string, targetId?: string): Promise<any> {
    const session = this.require(sessionKey);
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: this.serialize(session) };
    // Un personnage KO (0 PV) ne peut plus utiliser d'objet.
    if (member.isDead()) return { logs: [`${member.name} est KO et ne peut pas utiliser d'objet.`], state: this.serialize(session) };
    const item = session.party.bag.find((i) => i.id === itemId);
    if (!item || item.type !== "consumable") {
      return { logs: ["Cet objet n'est pas utilisable."], state: this.serialize(session) };
    }

    // **Bois** : feu de camp sur la case courante (partagé avec `useWood`).
    if (item.name === "Bois") {
      const wood = this.lightWoodCampfire(session);
      if (wood.error) return { logs: [wood.error], state: this.serialize(session) };
      await this.persistAll(session);
      return { logs: wood.logs!, state: this.serialize(session) };
    }

    // **Repousse** : annule les rencontres aléatoires pendant 3 pas.
    if (item.name === "Repousse") {
      session.party.bag.splice(session.party.bag.indexOf(item), 1);
      session.repousseTurnsLeft = 3;
      await this.persist(session);
      return { logs: ["🛡️ Le Repousse est actif : plus de rencontre aléatoire pendant 3 tours."], state: this.serialize(session) };
    }

    // **Corde Sortie** : quitte le donjon (retour au hub de départ).
    if (item.name === "Corde Sortie") {
      session.party.bag.splice(session.party.bag.indexOf(item), 1);
      const exitResult = await this.exitDungeon(sessionKey);
      return { logs: ["🪢 Vous utilisez la Corde Sortie.", ...exitResult.logs], exited: true };
    }

    // **Consommable ciblé** (soin, réanimation, statut) : la cible est
    // `targetId` (défaut : l'utilisateur lui-même).
    const target = session.party.members.find((m) => m.id === (targetId ?? memberId)) ?? member;
    // Un soin (non-réanimation) ne peut pas cibler un allié KO.
    const isRevive = item instanceof Consumable && item.revive;
    if (target.isDead() && !isRevive) {
      return { logs: [`${target.name} est KO : utilisez un objet de réanimation.`], state: this.serialize(session) };
    }
    session.party.bag.splice(session.party.bag.indexOf(item), 1);
    const logs = member.useItem(item, target);
    await this.persist(session);
    return { logs, state: this.serialize(session) };
  }

  /**
   * Lance un **sort de soin** (cible alliée) **hors combat** pendant le donjon :
   * le lanceur (`casterId`) soigne/ranime un allié (`targetId`). Opère sur
   * l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
   */
  static async castSpell(sessionKey: string, casterId: string, targetId: string, spellName: string): Promise<any> {
    const session = this.require(sessionKey);
    const caster = session.party.members.find((m) => m.id === casterId);
    const target = session.party.members.find((m) => m.id === targetId);
    if (!caster || !target) return { logs: ["Personnage introuvable."], state: this.serialize(session) };
    // Un personnage KO (0 PV) ne peut plus lancer de sort.
    if (caster.isDead()) return { logs: [`${caster.name} est KO et ne peut pas lancer de sort.`], state: this.serialize(session) };
    const logs = caster.castHealSpell(spellName, target);
    await this.persist(session);
    return { logs, state: this.serialize(session) };
  }

  /**
   * Oublie une compétence/sort **appris** par un Mage bleu **pendant** le donjon :
   * opère sur l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
   */
  static async forgetAbility(sessionKey: string, memberId: string, abilityName: string): Promise<any> {
    const session = this.require(sessionKey);
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: this.serialize(session) };
    if (!(member.job instanceof BlueMage)) {
      return { logs: ["Seul un Mage bleu peut oublier une capacité apprise."], state: this.serialize(session) };
    }
    const logs = [member.job.forget(abilityName)];
    await this.persist(session);
    return { logs, state: this.serialize(session) };
  }

  /**
   * Quitte le donjon : persiste l'équipe (or, HP, zones complétées) et libère
   * la session. Le front revient à la mappemonde et resynchronise la ville.
   */
  static async exitDungeon(sessionKey: string): Promise<any> {
    const session = this.sessions.get(sessionKey);
    if (!session) return { logs: ["Vous n'êtes pas dans un donjon."] };

    // Sortie volontaire : l'équipe revient au hub de départ (la position dans
    // la zone n'a pas d'intérêt : chaque entrée régénère le donjon).
    session.currentNodeId = session.hubId ?? "";
    await this.persist(session, session.currentNodeId);
    await this.clearSnapshot(session);
    this.sessions.delete(sessionKey);
    return { logs: ["Vous quittez le donjon."] };
  }

  /** Renvoie l'état courant (ou null si aucune session). */
  static getState(sessionKey: string): any {
    const session = this.sessions.get(sessionKey);
    return session ? this.serialize(session) : null;
  }

  /** Renvoie la session d'exploration brute (non sérialisée), ou null.
   *  Utilisé par `CombatSessionService` pour restaurer un combat en cours
   *  (il a besoin du `zoneLevel` des monstres, pas de l'état sérialisé). */
  static getSession(sessionKey: string): DungeonSession | null {
    return this.sessions.get(sessionKey) ?? null;
  }

  /** Supprime la session d'exploration (ex. défaite → retour au hub). */
  static deleteSession(sessionKey: string): void {
    this.sessions.delete(sessionKey);
  }

  // ── Persistance de la session (reconnexion / redémarrage backend) ────────
  // Le donjon est régénéré depuis un **seed** : il suffit de persister le seed
  // + l'étage + l'état des coffres/feux de camp pour reconstruire exactement
  // la même grille à la reconnexion. La position et les tuiles visitées sont
  // déjà dans `party` (persistée séparément via `persist`).

  /** Snapshot sérialisable de la session d'exploration. */
  static serializeSnapshot(session: DungeonSession): any {
    const openedChests: { row: number; col: number; floor: number }[] = [];
    const usedCampfires: { row: number; col: number; floor: number }[] = [];
    // Portes de sang **ouvertes** (Phase D) : la grille est régénérée depuis le
    // seed (la porte est re-ancrée bloquée), donc on persiste les cases
    // débloquées par le rituel pour les restaurer à la reconnexion.
    const openedBloodDoors: { row: number; col: number; floor: number }[] = [];
    session.dungeon.levels.forEach((zone, floor) => {
      for (const c of zone.chests) {
        if (c.opened) openedChests.push({ row: c.position.row, col: c.position.col, floor });
      }
      for (const c of zone.checkpoints) {
        if (c.isUsed && c.position) usedCampfires.push({ row: c.position.row, col: c.position.col, floor });
      }
      // Une porte ouverte = la case de Zeromus (le seul démon de porte) qui
      // n'est PLUS bloquée (le rituel a retiré la case de `blockedTiles`).
      // On filtre sur le nom pour ne pas confondre avec les démons de zone
      // normaux (jamais bloqués).
      for (const se of zone.specialEncounters) {
        if (se.demonName === "Zeromus, le Condamnateur" && !zone.isBlocked(se.position)) {
          openedBloodDoors.push({ row: se.position.row, col: se.position.col, floor });
        }
      }
    });
    return {
      dungeonId: session.dungeon.id,
      seed: session.dungeon.seed,
      currentFloor: session.currentFloor,
      completed: session.completed,
      openedChests,
      usedCampfires,
      // Feux de camp créés par l'objet « Bois » (hors grille régénérée).
      woodCampfires: session.woodCampfires ?? [],
      // Démons de zone vaincus (Phase B) — pour ne pas re-détecter un défi
      // déjà relevé après une reconnexion.
      defeatedDemonsThisZone: session.defeatedDemonsThisZone ?? [],
      // Pas restants de l'effet Repousse (annule les rencontres).
      repousseTurnsLeft: session.repousseTurnsLeft ?? 0,
      // Portes de sang ouvertes (Phase D).
      openedBloodDoors,
    };
  }

  /**
   * Restaure une session d'exploration depuis un snapshot persisté.
   * Reconstruit le donjon (même seed → même grille), réapplique l'étage,
   * l'état des coffres/feux de camp, et re-dérive le coffre/feu actif depuis
   * la position courante (déjà à jour dans `party`).
   */
  private static async restoreFromSnapshot(roomId: string, snapshot: any): Promise<DungeonSession | null> {
    try {
      const game = await PartyRoomService.loadParty(roomId);
      const session = await this.buildSession(game.party, game.questSystem, snapshot.dungeonId, snapshot.seed, game.worldSeed);
      session.storage = { kind: "room", roomId };
      session.hubId = game.currentHubId;
      session.currentNodeId = snapshot.dungeonId;
      session.difficulty = game.difficulty;
      session.worldSeed = game.worldSeed;
      session.currentFloor = snapshot.currentFloor ?? 0;
      session.completed = snapshot.completed ?? false;
      // Démons de zone vaincus (Phase B) — restaurés pour ne pas re-détecter
      // un défi déjà relevé.
      session.defeatedDemonsThisZone = snapshot.defeatedDemonsThisZone ?? [];
      // Pas restants de l'effet Repousse.
      session.repousseTurnsLeft = snapshot.repousseTurnsLeft ?? 0;
      // Réapplique l'état des coffres ouverts et feux de camp utilisés.
      for (const oc of snapshot.openedChests ?? []) {
        const zone = session.dungeon.levels[oc.floor];
        if (!zone) continue;
        const chest = zone.chests.find((c) => c.position.row === oc.row && c.position.col === oc.col);
        if (chest) chest.opened = true;
      }
      for (const uc of snapshot.usedCampfires ?? []) {
        const zone = session.dungeon.levels[uc.floor];
        if (!zone) continue;
        const camp = zone.checkpoints.find((c) => c.position?.row === uc.row && c.position?.col === uc.col);
        if (camp) camp.isUsed = true;
      }
      // Restaure les feux de camp créés par l'objet « Bois » (hors grille).
      session.woodCampfires = (snapshot.woodCampfires ?? []).map((w: any) => ({ ...w }));
      for (const w of session.woodCampfires) {
        const zone = session.dungeon.levels[w.floor];
        if (!zone) continue;
        // Ne recrée pas un feu déjà présent (idempotent).
        if (!zone.checkpoints.some((c) => c.position?.row === w.row && c.position?.col === w.col)) {
          zone.checkpoints.push(new Campfire("Feu de bois", 0.5, 0.5, { row: w.row, col: w.col }));
          const created = zone.checkpoints[zone.checkpoints.length - 1];
          created.isUsed = true;
          created.createdByWood = true;
        }
      }
      // Réapplique les portes de sang ouvertes (Phase D) : la grille est
      // régénérée depuis le seed (la porte est re-ancrée bloquée), donc on
      // débloque à nouveau les cases qui avaient été ouvertes par le rituel.
      for (const ob of snapshot.openedBloodDoors ?? []) {
        const z = session.dungeon.levels[ob.floor];
        if (!z) continue;
        z.unblockTile({ row: ob.row, col: ob.col });
      }
      // Re-dérive le coffre/feu de camp actif depuis la position courante.
      const pos = session.party.position;
      const zone = session.dungeon.levels[session.currentFloor];
      if (zone) {
        session.activeChest = zone.chests.find((c) => c.position.row === pos.row && c.position.col === pos.col);
        session.activeCampfire = zone.checkpoints.find((c) => c.position?.row === pos.row && c.position?.col === pos.col);
      }
      return session;
    } catch {
      return null;
    }
  }

  /**
   * Garantit qu'une session d'exploration existe en mémoire pour la room.
   * Si elle est déjà en mémoire, la renvoie. Sinon, tente de la restaurer
   * depuis le snapshot persisté (reconnexion / redémarrage backend).
   * @returns l'état sérialisé, ou null si aucune session à restaurer.
   */
  static async ensureSession(roomId: string): Promise<any | null> {
    const existing = this.sessions.get(roomId);
    if (existing) return this.serialize(existing);
    const snapshot = await PartyRoomService.getExploration(roomId);
    if (!snapshot) return null;
    const session = await this.restoreFromSnapshot(roomId, snapshot);
    if (!session) return null;
    this.sessions.set(roomId, session);
    return this.serialize(session);
  }

  /** Persiste le snapshot de la session en base (mode room uniquement). */
  private static async persistSnapshot(session: DungeonSession): Promise<void> {
    if (session.storage.kind !== "room") return;
    await PartyRoomService.saveExploration(session.storage.roomId, this.serializeSnapshot(session));
  }

  /** Efface le snapshot persisté (sortie de donjon). */
  private static async clearSnapshot(session: DungeonSession): Promise<void> {
    if (session.storage.kind !== "room") return;
    await PartyRoomService.clearExploration(session.storage.roomId);
  }

  /** Persiste l'équipe + le snapshot (mode room). */
  private static async persistAll(session: DungeonSession): Promise<void> {
    await this.persist(session);
    await this.persistSnapshot(session);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private static require(sessionKey: string): DungeonSession {
    const session = this.sessions.get(sessionKey);
    if (!session) throw new Error("Vous n'êtes pas dans un donjon. Entrez-en d'abord un.");
    return session;
  }

  /**
   * Persiste l'équipe selon le backend (solo → PartyService, room →
   * PartyRoomService). `currentNodeId` = le nœud de position (défaut : le hub
   * de la session).
   */
  private static async persist(session: DungeonSession, currentNodeId?: string): Promise<void> {
    const nodeId = currentNodeId ?? session.currentNodeId ?? session.hubId ?? "";
    if (session.storage.kind === "room") {
      await PartyRoomService.saveParty(session.storage.roomId, session.party, session.questSystem, session.hubId ?? "", nodeId);
    } else {
      const game = await PartyService.loadGame(session.storage.playerId);
      if (game) {
        await PartyService.saveGame(session.storage.playerId, session.party, session.questSystem, session.hubId ?? game.currentHubId, nodeId);
      }
    }
  }

  /**
   * Persiste l'équipe après un combat (appelé par `CombatSessionService`).
   * Public car le service de combat a besoin de sauvegarder l'état de l'équipe
   * (PV, or, XP) une fois le combat terminé.
   */
  static async persistForCombat(session: DungeonSession): Promise<void> {
    await this.persist(session);
  }

  /**
   * Sérialise l'état d'exploration après un combat (appelé par
   * `CombatSessionService`) pour que le front reprenne le déplacement.
   */
  static serializeForCombat(session: DungeonSession): any {
    return this.serialize(session);
  }

  /** Une case est praticable si elle est dans les bornes et `true` dans la map. */
  private static isWalkable(zone: Zone, pos: Position): boolean {
    const map = zone.tileMap;
    if (!map || pos.row < 0 || pos.row >= map.length) return false;
    const row = map[pos.row];
    if (!row || pos.col < 0 || pos.col >= row.length) return false;
    if (row[pos.col] !== true) return false;
    // Porte de sang (Phase D) : la case est **bloquante** tant que le rituel
    // (« Cœur de sang ») ne l'a pas débloquée. On ne peut pas y marcher.
    if (zone.isBlocked(pos)) return false;
    return true;
  }

  /**
   * Résout un combat de rencontre (mode automatique).
   *
   * - **Victoire** : distribue le butin (gold + XP) aux survivants, log.
   * - **Défaite (easy)** : l'équipe est ramenée au début du donjon (étage 1,
   *   tuile de départ), les morts sont ressuscités à 1 PV.
   *
   * @returns l'objet à retourner au front (logs + état).
   */
  private static resolveCombat(
    session: DungeonSession,
    encounter: import("../../classes/Exploration/Encounter").Encounter
  ): { logs: string[]; state: any } {
    const battle = CombatService.buildBattle(encounter, session.party);
    const outcome = CombatService.runCombat(battle);

    const logs: string[] = [`⚔️ Rencontre : ${encounter.enemies.map((e) => e.name).join(", ")} !`];

    if (outcome.result === "victory") {
      const loot = LootEngine.distributeLoot(
        outcome.survivors,
        outcome.defeated,
        () => "strength"
      );
      logs.push(...loot.logs);
      logs.push("Victoire !");
      return { logs, state: this.serialize(session) };
    }

    // Défaite (ou draw) : retour au début du donjon, morts ressuscités à 1 PV.
    const firstZone = session.dungeon.levels[0];
    session.currentFloor = 0;
    session.party.moveTo({ ...firstZone.startTile });
    session.party.members.forEach((m) => {
      if (m.isDead()) m.currentHp = 1;
    });
    session.activeCampfire = undefined;
    session.activeChest = undefined;
    logs.push("Défaite… L'équipe est ramenée à l'entrée du donjon.");
    return { logs, state: this.serialize(session) };
  }

  /** Sérialise la session pour le front (grille + position + résumé équipe). */
  private static serialize(session: DungeonSession): any {
    const zone = session.dungeon.levels[session.currentFloor];
    const isLastFloor = session.currentFloor === session.dungeon.levels.length - 1;
    return {
      dungeonId: session.dungeon.id,
      dungeonName: session.dungeon.name,
      biome: session.dungeon.biome,
      zoneLevel: session.dungeon.zoneLevel,
      floor: session.currentFloor + 1,
      totalFloors: session.dungeon.levels.length,
      completed: session.completed,
      // Pas restants de l'effet Repousse (0 = inactif).
      repousseTurnsLeft: session.repousseTurnsLeft ?? 0,
      // Grille : true = praticable, false = mur.
      tileMap: zone.tileMap,
      position: session.party.position,
      startTile: zone.startTile,
      endTile: zone.endTile,
      // Type de la tuile d'arrivée : "door" (porte de sortie) ou "stairs"
      // (escalier vers l'étage suivant). Le front affiche 🚪 ou 🪜.
      exitType: isLastFloor ? "door" : "stairs",
      // Tuiles de pêche (lac) : les 5 cases de la croix où l'on peut pêcher
      // Mateus. Vide pour les autres biomes. Le front affiche la barque 🚣‍♂️
      // et le bouton « Pêcher » sur le lac.
      fishingTiles: zone.fishingTiles.map((p) => ({ row: p.row, col: p.col })),
      campfires: zone.checkpoints.map((c) => ({
        row: c.position?.row,
        col: c.position?.col,
        used: c.isUsed,
      })),
      // Coffres de l'étage (position + type + état d'ouverture).
      chests: zone.chests.map((c) => ({
        row: c.position.row,
        col: c.position.col,
        type: c.type,
        opened: c.opened,
      })),
      // Coffre sur la case courante (pour le bouton d'ouverture).
      activeChest: session.activeChest
        ? {
            row: session.activeChest.position.row,
            col: session.activeChest.position.col,
            type: session.activeChest.type,
            opened: session.activeChest.opened,
          }
        : null,
      // Démon de zone ancré sur **cet étage** (pour afficher 👹 sur sa case).
      // Null si l'étage n'en porte pas, s'il a déjà été vaincu cette session,
      // s'il est derrière une **porte de sang fermée** (case bloquée — le
      // rituel le révèle), ou si son combat est conditionnel à une quête non
      // encore acceptée (ex. Adrammelech tant que la quête « kidnappeur » n'est
      // pas acceptée : le démon reste invisible pour éviter l'incohérence UI).
      demon: (() => {
        const se = zone.specialEncounters.find(
          (s) =>
            !session.defeatedDemonsThisZone.includes(s.demonName) &&
            !zone.isBlocked(s.position)
        );
        if (!se) return null;
        if (se.requiresQuest) {
          const accepted = session.questSystem.getQuest(se.requiresQuest)?.accepted ?? false;
          if (!accepted) return null;
        }
        return { name: se.demonName, row: se.position.row, col: se.position.col };
      })(),
      // Porte de sang (Phase D) : la case **bloquée** qui a un démon ancré
      // dessus (Zeromus). Null si la porte est absente ou déjà ouverte (le
      // rituel a débloqué la case → le démon est alors visible via `demon`).
      // Le front affiche l'icône porte + le bouton « Faire le rituel » quand
      // l'équipe est adjacente.
      bloodDoor: (() => {
        const door = zone.blockedTiles.find((b) => zone.getSpecialEncounterAt(b));
        return door ? { row: door.row, col: door.col } : null;
      })(),
      visited: Array.from(session.party.visitedTiles).map((key) => {
        const [row, col] = key.split(",").map(Number);
        return { row, col };
      }),
      activeCampfire: session.activeCampfire
        ? {
            location: session.activeCampfire.locationName,
            used: session.activeCampfire.isUsed,
            restoredHp: session.activeCampfire.restoredHealthPercentage,
            restoredMp: session.activeCampfire.restoredManaPercentage,
          }
        : null,
      // Résumé de l'équipe (pour l'affichage dans la vue donjon).
      // Inclut le sac + l'équipement + les détails de fiche pour que la fiche
      // perso reste à jour **pendant** le donjon (coffres, équipement, soins).
      party: {
        gold: session.party.gold,
        // Sac commun de l'équipe (objets partagés, accessibles par tous).
        bag: session.party.bag.map((i: any) => ({
          id: i.id,
          name: i.name,
          type: i.type,
          description: i.description,
          purchasePrice: i.purchasePrice,
          weaponType: i.weaponType,
          mainStat: i.mainStat,
          subStat: i.subStat ?? null,
          weaponStat: i.weaponStat,
          weaponSubStat: i.weaponSubStat ?? 0,
          range: i.range ?? 1,
          element: i.element,
          status: i.status ? i.status.name : null,
          // Réanimation (Queue de phénix) : le front peut alors cibler un allié KO.
          revive: i instanceof Consumable ? i.revive : false,
        })),
        members: session.party.members.map((m) => ({
          id: m.id,
          name: m.name,
          job: m.job.name,
          level: m.characterLevel,
          ...LootEngine.xpInfo(m),
          hp: m.currentHp,
          maxHp: m.maxHp,
          mp: m.currentMp,
          maxMp: m.maxMp,
          isDead: m.isDead(),
          // Fiche perso (détails) — mêmes champs que la sérialisation de ville.
          ownerId: m.ownerId ?? null,
          avatar: m.avatar ?? null,
          equippableWeapons: m.job.weapons,
          canDualWield: HubSerializer.canDualWield(m),
          // Passifs de classe (fiche perso) : spécialité + passifs dérivés.
          passives: HubSerializer.passives(m),
          // Monstronomicon (Mage bleu) : monstres/classes étudiés (fiche).
          monstronomicon: HubSerializer.monstronomiconData(m),
          // Niveau du Monstronomicon (Mage bleu) : rang max scannable, ou null.
          monstronomiconLevel: HubSerializer.monstronomiconLevel(m),
          // Slots d'apprentissage (Mage bleu) : { learned, slots } ou null.
          learnSlots: HubSerializer.learnSlotsData(m),
          stats: m.stats,
          skills: m.getAvailableAbilities().map((s) => ({
            name: s.name,
            apCost: s.apCost,
            mpCost: s.mpCost,
            hpCost: s.hpCost,
            target: s.target,
            type: s.type,
            range: s.range,
            move: s.move,
            status: s.status,
            // Offensive (dégâts) ? — pour la démo animée (pas de dégâts sur les utilitaires).
            offensive: HubSerializer.isOffensiveSkill(m.job.skills.find((r) => r.skill.name === s.name)?.skill.formula ?? ""),
            description: s.description,
          })),
          spells: m.getAvailableSpells().map((s) => ({
            name: s.name,
            mpCost: s.mpCost,
            hpCost: s.hpCost,
            target: s.target,
            element: s.element,
            power: s.power,
            hp: s.hp,
            status: s.status,
            description: s.description,
          })),
          rightHand: m.rightHandWeapon ? HubSerializer.serializeWeapon(m.rightHandWeapon) : null,
          leftHand: m.leftHandWeapon ? HubSerializer.serializeWeapon(m.leftHandWeapon) : null,
          bag: m.bag.map((i: any) => ({
            id: i.id,
            name: i.name,
            type: i.type,
            description: i.description,
            purchasePrice: i.purchasePrice,
            weaponType: i.weaponType,
            mainStat: i.mainStat,
            subStat: i.subStat ?? null,
            weaponStat: i.weaponStat,
            weaponSubStat: i.weaponSubStat ?? 0,
            range: i.range ?? 1,
            element: i.element,
            status: i.status ? i.status.name : null,
          })),
        })),
      },
    };
  }
}

/** État interne d'une session de donjon. */
export interface DungeonSession {
  party: Party;
  questSystem: QuestSystem;
  dungeon: Dungeon;
  currentFloor: number;
  activeCampfire?: Campfire;
  /** Coffre sur la case courante (pour le bouton d'ouverture). */
  activeChest?: Chest;
  completed: boolean;
  /** Backend de persistance (solo ou room). */
  storage: DungeonStorage;
  /** Hub d'origine (celui d'où l'on est entré dans la zone). */
  hubId?: string;
  /** Nœud de position courant (l'id de la zone explorée). */
  currentNodeId?: string;
  /** Difficulté de la partie (easy/hard) — pour la gestion de la défaite. */
  difficulty?: "easy" | "hard";
  /**
   * Seed du **monde** de la partie (topologie de mappemonde). Propagée aux
   * appels `WorldService` (adjacence, hub au-delà d'un donjon) pour que la
   * sortie de zone suive le monde de la partie. `undefined` = monde par défaut.
   */
  worldSeed?: number;
  /**
   * Feux de camp **créés par l'objet « Bois »** (position + étage). Ils ne
   * font pas partie de la grille régénérée (seed) → persistés séparément dans
   * le snapshot pour survivre à la reconnexion.
   */
  woodCampfires: { row: number; col: number; floor: number }[];
  /**
   * Démons de zone **déjà vaincus** dans cette session (Phase B). Un démon
   * vaincu ne se re-détecte plus sur sa case (le défi est optionnel : on peut
   * le rebattre en quittant et re-entrant dans la zone). Persisté dans le
   * snapshot pour survivre à la reconnexion.
   */
  defeatedDemonsThisZone: string[];
  /**
   * Pas restants de l'effet **Repousse** (annule les rencontres aléatoires).
   * Activé par l'objet « Repousse » (3 pas). Décrémenté à chaque déplacement.
   * Persisté dans le snapshot pour survivre à la reconnexion.
   */
  repousseTurnsLeft: number;
}
