import { Position, Chest } from "../../classes/Types";
import { Zone } from "../../classes/World/Zone";
import { WorldService } from "../World/WorldService";
import { EncounterEngine } from "../../classes/Exploration/EncounterEngine";
import { CombatSessionService } from "../Battle/CombatSessionService";
import { DungeonBuilder, type Direction } from "./DungeonBuilder";
import { ExplorationSerializer } from "./ExplorationSerializer";
import { ExplorationPersistence } from "./ExplorationPersistence";
import type { DungeonSession } from "./ExplorationSessionService";

/**
 * Déplacement de l'équipe dans le donjon + résolution des événements de case
 * (feu de camp, coffre, escalier, porte de sortie) + sortie de zone.
 *
 * Opère sur le `DungeonSession` passé en paramètre (la registry de sessions
 * est gérée par la façade `ExplorationSessionService`). `sessionKey` est
 * transmis aux appels `CombatSessionService` (clé de la session de combat).
 */
export class ExplorationMove {
  /**
   * Déplace l'équipe d'une case dans la direction donnée.
   *
   * Valide que la case cible est adjacente et praticable. Gère la détection
   * de feu de camp et la progression d'étage (atteinte de la tuile de sortie).
   *
   * @param sessionKey clé de la session (`playerId` en solo, `roomId` en room).
   * @returns l'état sérialisé (ou une erreur si le déplacement est invalide).
   */
  static async move(session: DungeonSession, direction: Direction, sessionKey: string): Promise<any> {
    if (session.completed) {
      return { logs: ["Le donjon est terminé."], state: ExplorationSerializer.serialize(session), exited: true };
    }

    // **Garde-fou anti course** : si un combat est déjà actif (déclenché par le
    // pas précédent, mais le front n'a pas encore basculé sur la vue de combat),
    // on refuse le déplacement. Sans ça, un 2e `move` enchaîné pendant le
    // chargement du combat déplacerait l'équipe et relancerait un roll de
    // rencontre → le 1er combat serait orphelin (annulé).
    if (CombatSessionService.isActive(sessionKey)) {
      return { logs: ["Un combat est en cours."], state: ExplorationSerializer.serialize(session) };
    }

    const zone = session.dungeon.levels[session.currentFloor];
    const delta = DungeonBuilder.delta(direction);
    if (!delta) throw new Error(`Direction invalide : ${direction}`);

    const from = session.party.position;
    const to: Position = { row: from.row + delta.row, col: from.col + delta.col };

    // Validation : dans les bornes + tuile praticable.
    if (!DungeonBuilder.isWalkable(zone, to)) {
      return { logs: ["Vous ne pouvez pas vous déplacer dans cette direction."], state: ExplorationSerializer.serialize(session) };
    }

    session.party.moveTo(to);
    // Persiste l'équipe + le snapshot (position, tuiles visitées) pour que
    // la reconnexion restaure la même position dans le donjon.
    await ExplorationPersistence.persistAll(session);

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
          state: ExplorationSerializer.serialize(session),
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
      return { logs: ["⚔️ Rencontre !"], state: ExplorationSerializer.serialize(session), combat: combatState };
    }

    // Événements de la case (feu de camp, coffre, escalier, porte de sortie).
    return ExplorationMove.resolveTileEvents(session, to, sessionKey);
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

    // **Perception** : sur une **impasse** sans coffre visible, l'équipe
    // fouille la case. Un jet de Perception (moyenne des membres vivants + D6
    // ≥ 8) peut révéler un **coffre rare caché**. L'impasse est marquée comme
    // fouillée (pas de re-roll) et le résultat est toujours annoncé aux
    // joueurs (succès OU échec) pour inciter à explorer les impasses.
    const tileLogs: string[] = [];
    if (!chest && zone.deadEnds.some((d) => d.row === to.row && d.col === to.col)) {
      const perceptionLogs = ExplorationMove.tryPerceptionChest(session, zone, to);
      if (perceptionLogs.length > 0) {
        tileLogs.push(...perceptionLogs);
        await ExplorationPersistence.persistAll(session);
      }
    }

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
        await ExplorationPersistence.persistAll(session);
        return {
          logs: [`Vous montez à l'étage ${session.currentFloor + 1}.`],
          state: ExplorationSerializer.serialize(session),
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
      const exit = await ExplorationMove.resolveExitPosition(session);
      await ExplorationPersistence.persist(session, exit.nodeId);
      await ExplorationPersistence.clearSnapshot(session);
      const logs = ["Vous avez atteint la sortie du donjon ! Zone terminée."];
      if (exit.log) logs.push(exit.log);
      return { logs, state: ExplorationSerializer.serialize(session), exited: true };
    }

    return tileLogs.length > 0
      ? { logs: tileLogs, state: ExplorationSerializer.serialize(session) }
      : { state: ExplorationSerializer.serialize(session) };
  }

  /**
   * **Fouille d'une impasse** : l'équipe fouille la case. Si la moyenne de la
   * Perception des membres vivants + un D6 atteint le seuil (8), un **coffre
   * rare** apparaît. L'impasse est marquée comme **fouillée** (pas de re-roll
   * au passage suivant) et le résultat est **toujours annoncé** (succès OU
   * échec) pour que les joueurs sachent qu'ils ont cherché ici.
   *
   * @returns les logs (vide si l'impasse a déjà été fouillée ou si un coffre
   *          est déjà présent sur la case).
   */
  private static tryPerceptionChest(session: DungeonSession, zone: Zone, pos: Position): string[] {
    // Un coffre (normal ou Perception) est déjà sur la case → rien à fouiller.
    if (zone.chests.some((c) => c.position.row === pos.row && c.position.col === pos.col)) return [];
    // Impasse déjà fouillée → pas de re-roll.
    const floor = session.currentFloor;
    if (session.searchedDeadEnds.some((d) => d.row === pos.row && d.col === pos.col && d.floor === floor)) return [];
    const living = session.party.members.filter((m) => !m.isDead());
    if (living.length === 0) return [];
    // Marque l'impasse comme fouillée (avant le roll : même un échec compte).
    session.searchedDeadEnds.push({ row: pos.row, col: pos.col, floor });
    const avgPerception = Math.round(living.reduce((s, m) => s + m.stats.perception, 0) / living.length);
    const roll = Math.floor(Math.random() * 6) + 1;
    const best = living.reduce((a, b) => (b.stats.perception > a.stats.perception ? b : a));
    if (roll + avgPerception < 8) {
      return [`L'équipe fouille l'impasse… rien à signaler. (Perception ${best.name} : D6 = ${roll})`];
    }
    const chest: Chest = { position: { row: pos.row, col: pos.col }, type: "rare", opened: false, perception: true };
    zone.chests.push(chest);
    session.activeChest = chest;
    return [`La Perception de ${best.name} (D6 = ${roll}) perçoit un coffre caché !`];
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
}
