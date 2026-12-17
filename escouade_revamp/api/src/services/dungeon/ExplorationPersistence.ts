import { Campfire } from "../../classes/Progression/Campfire";
import { PartyService } from "../Hub/PartyService";
import { PartyRoomService } from "../Hub/PartyRoomService";
import { DungeonBuilder } from "./DungeonBuilder";
import { ExplorationSerializer } from "./ExplorationSerializer";
import type { DungeonSession } from "./ExplorationSessionService";

/**
 * Persistance d'une session d'exploration (reconnexion / redémarrage backend).
 *
 * Le donjon est régénéré depuis un **seed** : il suffit de persister le seed
 * + l'étage + l'état des coffres/feux de camp pour reconstruire exactement
 * la même grille à la reconnexion. La position et les tuiles visitées sont
 * déjà dans `party` (persistée séparément via `persist`).
 *
 * Opère sur le `DungeonSession` passé en paramètre (son champ `storage`
 * détermine le backend : solo → `PartyService`, room → `PartyRoomService`).
 */
export class ExplorationPersistence {
  /**
   * Restaure une session d'exploration depuis un snapshot persisté.
   * Reconstruit le donjon (même seed → même grille), réapplique l'étage,
   * l'état des coffres/feux de camp, et re-dérive le coffre/feu actif depuis
   * la position courante (déjà à jour dans `party`).
   */
  static async restoreFromSnapshot(roomId: string, snapshot: any): Promise<DungeonSession | null> {
    try {
      const game = await PartyRoomService.loadParty(roomId);
      const session = await DungeonBuilder.buildSession(game.party, game.questSystem, snapshot.dungeonId, snapshot.seed, game.worldSeed);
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
      // Impasses déjà fouillées (pas de re-roll au passage suivant).
      session.searchedDeadEnds = snapshot.searchedDeadEnds ?? [];
      // Recrée les coffres révélés par Perception (créés à la volée, hors grille
      // régénérée) AVANT de réappliquer l'état des coffres ouverts.
      for (const pc of snapshot.perceptionChests ?? []) {
        const zone = session.dungeon.levels[pc.floor];
        if (!zone) continue;
        if (!zone.chests.some((c) => c.position.row === pc.row && c.position.col === pc.col)) {
          zone.chests.push({ position: { row: pc.row, col: pc.col }, type: "rare", opened: false, perception: true });
        }
      }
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

  /** Persiste le snapshot de la session en base (mode room uniquement). */
  static async persistSnapshot(session: DungeonSession): Promise<void> {
    if (session.storage.kind !== "room") return;
    await PartyRoomService.saveExploration(session.storage.roomId, ExplorationSerializer.serializeSnapshot(session));
  }

  /** Efface le snapshot persisté (sortie de donjon). */
  static async clearSnapshot(session: DungeonSession): Promise<void> {
    if (session.storage.kind !== "room") return;
    await PartyRoomService.clearExploration(session.storage.roomId);
  }

  /** Persiste l'équipe + le snapshot (mode room). */
  static async persistAll(session: DungeonSession): Promise<void> {
    await ExplorationPersistence.persist(session);
    await ExplorationPersistence.persistSnapshot(session);
  }

  /**
   * Persiste l'équipe selon le backend (solo → PartyService, room →
   * PartyRoomService). `currentNodeId` = le nœud de position (défaut : le hub
   * de la session).
   */
  static async persist(session: DungeonSession, currentNodeId?: string): Promise<void> {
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
}
