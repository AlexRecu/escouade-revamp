import { Party } from "../../classes/Exploration/Party";
import { QuestSystem } from "../../classes/Progression/QuestSystem";
import { Dungeon } from "../../classes/World/Dungeon";
import { Campfire } from "../../classes/Progression/Campfire";
import { Chest, Position } from "../../classes/Types";
import { WorldService } from "../World/WorldService";
import { PartyService } from "../Hub/PartyService";
import { PartyRoomService } from "../Hub/PartyRoomService";
import { DungeonBuilder } from "./DungeonBuilder";
import type { Direction } from "./DungeonBuilder";
import { ExplorationMove } from "./ExplorationMove";
import { DungeonInteraction } from "./DungeonInteraction";
import { ExplorationPersistence } from "./ExplorationPersistence";
import { ExplorationSerializer } from "./ExplorationSerializer";

/** Direction de déplacement (4 directions, pas de diagonale). */
export type { Direction } from "./DungeonBuilder";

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

/**
 * **Façade** de la session d'exploration d'un donjon (mode déplacement, temps réel).
 *
 * Pont entre la session de ville (`HubSessionService`) et le moteur
 * d'exploration : le joueur entre dans un donjon depuis la mappemonde, se
 * déplace case par case sur la grille, se repose aux feux de camp, et quitte
 * le donjon (ce qui persiste l'équipe).
 *
 * Cette classe ne porte que la **registry de sessions en mémoire**
 * (`sessions`) et l'orchestration (résolution de la session par clé,
 * suppression à la sortie). Toute la logique métier est déléguée à :
 *  - {@link DungeonBuilder} : construction du donjon + géométrie de grille.
 *  - {@link ExplorationMove} : déplacement + événements de case + sortie.
 *  - {@link DungeonInteraction} : repos, bois, coffre, rituel, pêche, équipement,
 *    objets, sorts de soin, oubli de capacité.
 *  - {@link ExplorationPersistence} : persistance / restauration (reconnexion).
 *  - {@link ExplorationSerializer} : sérialisation front + snapshot.
 */
export class ExplorationSessionService {
  /** Sessions en mémoire (playerId ou roomId → session de donjon). */
  private static sessions: Map<string, DungeonSession> = new Map();

  // ── Entrée dans un donjon ────────────────────────────────────────────────

  /**
   * Entre dans un donjon en **mode solo** : charge l'équipe du joueur,
   * **régénère** le donjon (nouveau seed, nb d'étages dynamique) et démarre à
   * l'étage 1.
   */
  static async enterDungeon(playerId: string, dungeonId: string): Promise<any> {
    const game = await PartyService.loadGame(playerId);
    if (!game) throw new Error("Aucune partie trouvée. Rejoignez d'abord une ville.");
    // **Blocage des déplacements** : la zone doit être la position actuelle
    // (re-entrée immédiate depuis la sortie) OU adjacente à la position.
    if (game.currentNodeId !== dungeonId && !(await WorldService.isAdjacent(game.currentNodeId, dungeonId))) {
      throw new Error("Cette zone n'est pas accessible depuis votre position actuelle.");
    }
    await DungeonBuilder.assertLakeAccess(game.party, dungeonId);
    const session = await DungeonBuilder.buildSession(game.party, game.questSystem, dungeonId);
    session.storage = { kind: "player", playerId };
    session.hubId = game.currentHubId;
    session.currentNodeId = dungeonId; // la position de l'équipe devient la zone
    this.sessions.set(playerId, session);
    // Persiste la position (nœud = la zone) pour que le cercle blanc la suive.
    await PartyService.saveGame(playerId, game.party, game.questSystem, game.currentHubId, dungeonId);
    return ExplorationSerializer.serialize(session);
  }

  /**
   * Entre dans un donjon en **mode multi-joueurs** : charge l'équipe **partagée**
   * de la room, régénère le donjon et démarre à l'étage 1. La session est cléée
   * par `roomId` (commune à tous les membres).
   */
  static async enterDungeonRoom(roomId: string, dungeonId: string): Promise<any> {
    const game = await PartyRoomService.loadParty(roomId);
    if (game.currentNodeId !== dungeonId && !(await WorldService.isAdjacent(game.currentNodeId, dungeonId, game.worldSeed))) {
      throw new Error("Cette zone n'est pas accessible depuis votre position actuelle.");
    }
    await DungeonBuilder.assertLakeAccess(game.party, dungeonId, game.worldSeed);
    const session = await DungeonBuilder.buildSession(game.party, game.questSystem, dungeonId, undefined, game.worldSeed);
    session.storage = { kind: "room", roomId };
    session.hubId = game.currentHubId;
    session.currentNodeId = dungeonId;
    session.difficulty = game.difficulty;
    session.worldSeed = game.worldSeed;
    this.sessions.set(roomId, session);
    // Persiste la position (nœud = la zone) + le snapshot du donjon.
    await PartyRoomService.setCurrentNodeId(roomId, dungeonId);
    await ExplorationPersistence.persistAll(session);
    return ExplorationSerializer.serialize(session);
  }

  // ── Déplacement + événements de case ─────────────────────────────────────

  /** Déplace l'équipe d'une case (délègue à {@link ExplorationMove}). */
  static async move(sessionKey: string, direction: Direction): Promise<any> {
    const session = this.require(sessionKey);
    const result = await ExplorationMove.move(session, direction, sessionKey);
    if (result.exited) this.sessions.delete(sessionKey);
    return result;
  }

  /**
   * Résout les **événements de la case** courante (feu de camp, coffre,
   * escalier, porte de sortie). Appelé après chaque déplacement ET après un
   * combat (délègue à {@link ExplorationMove}).
   */
  static async resolveTileEvents(session: DungeonSession, to: Position, sessionKey: string): Promise<any> {
    const result = await ExplorationMove.resolveTileEvents(session, to, sessionKey);
    if (result.exited) this.sessions.delete(sessionKey);
    return result;
  }

  // ── Interactions (délèguent à {@link DungeonInteraction}) ────────────────

  static async restAtCampfire(sessionKey: string): Promise<any> {
    return DungeonInteraction.restAtCampfire(this.require(sessionKey));
  }

  static async useWood(sessionKey: string): Promise<any> {
    return DungeonInteraction.useWood(this.require(sessionKey));
  }

  static async openChest(sessionKey: string): Promise<any> {
    return DungeonInteraction.openChest(this.require(sessionKey));
  }

  static async performBloodRitual(sessionKey: string): Promise<any> {
    return DungeonInteraction.performBloodRitual(this.require(sessionKey));
  }

  static async fish(sessionKey: string): Promise<any> {
    return DungeonInteraction.fish(this.require(sessionKey));
  }

  static async fishMateus(sessionKey: string): Promise<any> {
    return DungeonInteraction.fishMateus(this.require(sessionKey), sessionKey);
  }

  static async equip(sessionKey: string, memberId: string, itemId: string, hand: "right" | "left"): Promise<any> {
    return DungeonInteraction.equip(this.require(sessionKey), memberId, itemId, hand);
  }

  static async useItem(sessionKey: string, memberId: string, itemId: string, targetId?: string): Promise<any> {
    // La Corde Sortie quitte le donjon : on passe la sortie de la façade
    // (qui gère la registry de sessions) comme callback.
    return DungeonInteraction.useItem(this.require(sessionKey), memberId, itemId, targetId, () => this.exitDungeon(sessionKey));
  }

  static async castSpell(sessionKey: string, casterId: string, targetId: string, spellName: string): Promise<any> {
    return DungeonInteraction.castSpell(this.require(sessionKey), casterId, targetId, spellName);
  }

  static async forgetAbility(sessionKey: string, memberId: string, abilityName: string): Promise<any> {
    return DungeonInteraction.forgetAbility(this.require(sessionKey), memberId, abilityName);
  }

  /** Crée un outil ninja (parchemin) pour le membre indiqué (donjon). */
  static async craftTool(
    sessionKey: string,
    memberId: string,
    toolName: "Doton" | "Katon" | "Raiton" | "Hyuton" | "Futon" | "Bunshin" | "Shuriken Fuma"
  ): Promise<any> {
    return DungeonInteraction.craftTool(this.require(sessionKey), memberId, toolName);
  }

  // ── Sortie du donjon ─────────────────────────────────────────────────────

  /**
   * Quitte le donjon : persiste l'équipe (or, HP, zones complétées) et libère
   * la session. Le front revient à la mappemonde et resynchronise la ville.
   */
  static async exitDungeon(sessionKey: string): Promise<any> {
    const session = this.sessions.get(sessionKey);
    if (!session) return { logs: ["Vous n'êtes pas dans un donjon."] };
    // Sortie volontaire : l'équipe revient au hub de départ.
    session.currentNodeId = session.hubId ?? "";
    await ExplorationPersistence.persist(session, session.currentNodeId);
    await ExplorationPersistence.clearSnapshot(session);
    this.sessions.delete(sessionKey);
    return { logs: ["Vous quittez le donjon."] };
  }

  // ── Accès à la session ───────────────────────────────────────────────────

  /** Renvoie l'état courant (ou null si aucune session). */
  static getState(sessionKey: string): any {
    const session = this.sessions.get(sessionKey);
    return session ? ExplorationSerializer.serialize(session) : null;
  }

  /** Renvoie la session d'exploration brute (non sérialisée), ou null. */
  static getSession(sessionKey: string): DungeonSession | null {
    return this.sessions.get(sessionKey) ?? null;
  }

  /** Supprime la session d'exploration (ex. défaite → retour au hub). */
  static deleteSession(sessionKey: string): void {
    this.sessions.delete(sessionKey);
  }

  // ── Persistance / restauration (délèguent à {@link ExplorationPersistence}) ─

  /** Snapshot sérialisable de la session d'exploration. */
  static serializeSnapshot(session: DungeonSession): any {
    return ExplorationSerializer.serializeSnapshot(session);
  }

  /**
   * Garantit qu'une session d'exploration existe en mémoire pour la room.
   * Si elle est déjà en mémoire, la renvoie. Sinon, tente de la restaurer
   * depuis le snapshot persisté (reconnexion / redémarrage backend).
   */
  static async ensureSession(roomId: string): Promise<any | null> {
    const existing = this.sessions.get(roomId);
    if (existing) return ExplorationSerializer.serialize(existing);
    const snapshot = await PartyRoomService.getExploration(roomId);
    if (!snapshot) return null;
    const session = await ExplorationPersistence.restoreFromSnapshot(roomId, snapshot);
    if (!session) return null;
    this.sessions.set(roomId, session);
    return ExplorationSerializer.serialize(session);
  }

  /** Persiste l'équipe après un combat (appelé par `CombatSessionService`). */
  static async persistForCombat(session: DungeonSession): Promise<void> {
    await ExplorationPersistence.persist(session);
  }

  /** Sérialise l'état d'exploration après un combat (appelé par `CombatSessionService`). */
  static serializeForCombat(session: DungeonSession): any {
    return ExplorationSerializer.serialize(session);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private static require(sessionKey: string): DungeonSession {
    const session = this.sessions.get(sessionKey);
    if (!session) throw new Error("Vous n'êtes pas dans un donjon. Entrez-en d'abord un.");
    return session;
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
   * vaincu ne se re-détecte plus sur sa case (le défi est optionnel).
   */
  defeatedDemonsThisZone: string[];
  /**
   * Pas restants de l'effet **Repousse** (annule les rencontres aléatoires).
   * Activé par l'objet « Repousse » (3 pas). Décrémenté à chaque déplacement.
   */
  repousseTurnsLeft: number;
  /**
   * Impasses **déjà fouillées** (jet de Perception déjà effectué). Une impasse
   * fouillée ne re-déclenche plus de jet : les joueurs savent qu'ils ont
   * cherché ici. Persisté dans le snapshot (position + étage).
   */
  searchedDeadEnds: { row: number; col: number; floor: number }[];
}
