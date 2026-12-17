import { LootEngine } from "../../classes/Progression/LootEngine";
import { HubSerializer } from "../Hub/HubSerializer";
import { Consumable } from "../../classes/Items/Consumable";
import { Thief } from "../../classes/Jobs/Thief";
import type { DungeonSession } from "./ExplorationSessionService";

/**
 * Sérialisation de la session d'exploration pour le front + snapshot
 * persistable (reconnexion / redémarrage backend).
 *
 * Logique **pure** : ne lit que le `DungeonSession` passé en paramètre, ne
 * touche ni la registry de sessions ni la persistance.
 */
export class ExplorationSerializer {
  /**
   * Snapshot sérialisable de la session d'exploration.
   *
   * Le donjon est régénéré depuis un **seed** : il suffit de persister le seed
   * + l'étage + l'état des coffres/feux de camp pour reconstruire exactement
   * la même grille à la reconnexion. La position et les tuiles visitées sont
   * déjà dans `party` (persistée séparément).
   */
  static serializeSnapshot(session: DungeonSession): any {
    const openedChests: { row: number; col: number; floor: number }[] = [];
    const usedCampfires: { row: number; col: number; floor: number }[] = [];
    // Coffres révélés par un jet de Perception (créés à la volée, hors grille
    // régénérée) — persistés pour survivre à une reconnexion.
    const perceptionChests: { row: number; col: number; floor: number }[] = [];
    // Portes de sang **ouvertes** (Phase D) : la grille est régénérée depuis le
    // seed (la porte est re-ancrée bloquée), donc on persiste les cases
    // débloquées par le rituel pour les restaurer à la reconnexion.
    const openedBloodDoors: { row: number; col: number; floor: number }[] = [];
    session.dungeon.levels.forEach((zone, floor) => {
      for (const c of zone.chests) {
        if (c.opened) openedChests.push({ row: c.position.row, col: c.position.col, floor });
        if (c.perception) perceptionChests.push({ row: c.position.row, col: c.position.col, floor });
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
      // Coffres révélés par Perception (à recréer à la restauration).
      perceptionChests,
      // Impasses déjà fouillées (pas de re-roll au passage suivant).
      searchedDeadEnds: session.searchedDeadEnds ?? [],
    };
  }

  /** Sérialise la session pour le front (grille + position + résumé équipe). */
  static serialize(session: DungeonSession): any {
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
      // Impasses déjà fouillées (jet de Perception déjà effectué).
      searchedDeadEnds: (session.searchedDeadEnds ?? [])
        .filter((d) => d.floor === session.currentFloor)
        .map((d) => ({ row: d.row, col: d.col })),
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
          // Outils ninja (Ninja) : nb créés + capacité max (null hors Ninja).
          nbTools: m.job instanceof Thief ? m.job.nbTools ?? 0 : null,
          nbToolsCap: m.job instanceof Thief ? m.job.nbToolsCap ?? 0 : null,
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
