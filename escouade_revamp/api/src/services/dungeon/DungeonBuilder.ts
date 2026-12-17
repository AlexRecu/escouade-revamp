import { Party } from "../../classes/Exploration/Party";
import { QuestSystem } from "../../classes/Progression/QuestSystem";
import { Dungeon } from "../../classes/World/Dungeon";
import { Zone, ZoneType } from "../../classes/World/Zone";
import { Position } from "../../classes/Types";
import { WorldService } from "../World/WorldService";
import { ZoneFactory } from "../factory/ZoneFactory";
import { QuestService } from "../Progression/QuestService";
import type { DungeonSession } from "./ExplorationSessionService";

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

const DIRECTIONS: Record<Direction, { row: number; col: number }> = {
  north: { row: -1, col: 0 },
  south: { row: 1, col: 0 },
  east: { row: 0, col: 1 },
  west: { row: 0, col: -1 },
};

/**
 * Construction d'un donjon (régénération de la grille) + géométrie de grille
 * (ancrage des démons / porte de sang, praticabilité, blocage de la sortie).
 *
 * Logique **pure** : aucune dépendance à la registry de sessions ni à la
 * persistance. Opère sur des `Zone` / `Party` passés en paramètre.
 */
export class DungeonBuilder {
  /** Déplacement d'une case dans la direction donnée (delta de grille). */
  static delta(direction: Direction): { row: number; col: number } | undefined {
    return DIRECTIONS[direction];
  }

  /**
   * **Accès au Lac de Qual-Chen** : il faut l'**Embarcation** (objet de quête
   * remis par le Pêcheur) dans le sac commun pour traverser. Bloque l'entrée
   * dans toute zone de biome `Lake` tant que l'objet n'est pas récupéré.
   */
  static async assertLakeAccess(party: Party, dungeonId: string, worldSeed?: number): Promise<void> {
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
  static async buildSession(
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
    DungeonBuilder.anchorZoneDemons(levels[levels.length - 1]);

    // Porte de sang (Phase D) : une case **bloquante** sur le dernier étage de
    // la caverne, avec Zeromus ancré derrière. Le rituel (« Cœur de sang ») la
    // débloque. Défi optionnel (la porte ne bloque jamais la sortie).
    DungeonBuilder.anchorBloodDoor(levels[levels.length - 1]);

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
      searchedDeadEnds: [],
    };
  }

  /**
   * Vérifie si une case **bloque la sortie** : en la supprimant, il n'y a plus
   * de chemin entre le point de départ et la sortie. Le démon ne doit jamais
   * être placé sur une telle case (le combat serait obligatoire et un one-shot
   * comme Combustion (72 PV) serait fatal).
   */
  static blocksExit(zone: Zone, pos: Position): boolean {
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
  static anchorZoneDemons(zone: Zone): void {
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
      key(p) !== startKey && key(p) !== endKey && !chestKeys.has(key(p)) && !DungeonBuilder.blocksExit(zone, p);
    const deadEnd = zone.deadEnds.find(isSafe);
    let position = deadEnd ?? walkable.find(isSafe);
    let isDeadEnd = !!deadEnd;
    if (!position) {
      // Aucune case sûre (grille linéaire sans cul-de-sac) : on **crée** une
      // impasse reliée à une case qui n'est pas la sortie. Une impasse (feuille
      // du graphe) ne bloque jamais la sortie → le combat reste optionnel.
      // Le démon de zone est ainsi **toujours présent** (défi de fin de donjon).
      const created = DungeonBuilder.createSafeDeadEnd(zone);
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
  static createSafeDeadEnd(zone: Zone): Position | null {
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
  static anchorBloodDoor(zone: Zone): void {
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
      !DungeonBuilder.blocksExit(zone, p);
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

  /** Une case est praticable si elle est dans les bornes et `true` dans la map. */
  static isWalkable(zone: Zone, pos: Position): boolean {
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
}
