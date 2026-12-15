import { Campfire } from "../../classes/Progression/Campfire";
import { Weapon } from "../../classes/Items/Weapon";
import { Consumable } from "../../classes/Items/Consumable";
import { BlueMage } from "../../classes/Jobs/BlueMage";
import { CampfireService } from "./CampfireService";
import { ChestService } from "./ChestService";
import { ItemFactory } from "../factory/ItemFactory";
import { HubSerializer } from "../Hub/HubSerializer";
import { CombatSessionService } from "../Battle/CombatSessionService";
import { ExplorationSerializer } from "./ExplorationSerializer";
import { ExplorationPersistence } from "./ExplorationPersistence";
import type { DungeonSession } from "./ExplorationSessionService";

/**
 * Interactions de l'équipe dans le donjon : repos au feu de camp, feu de bois,
 * coffre, rituel de la porte de sang, pêche (lac), équipement, objets, sorts
 * de soin hors combat, oubli de capacité (Mage bleu).
 *
 * Opère sur le `DungeonSession` passé en paramètre (l'équipe en mémoire du
 * donjon, **pas** la partie DB qui serait stale). `sessionKey` est transmis
 * aux appels `CombatSessionService` (pêche → combat de Mateus).
 */
export class DungeonInteraction {
  /**
   * Se repose au feu de camp courant (si l'équipe est dessus et qu'il est
   * encore utilisable).
   */
  static async restAtCampfire(session: DungeonSession): Promise<any> {
    if (!session.activeCampfire) {
      return { logs: ["Il n'y a pas de feu de camp ici."], state: ExplorationSerializer.serialize(session) };
    }
    const logs = CampfireService.restAtCampfire(session.party, session.activeCampfire);
    await ExplorationPersistence.persistAll(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
  }

  /**
   * Crée un outil ninja (parchemin) pour le membre indiqué (donjon). Opère sur
   * `session.party` puis persiste (l'outil + le compteur `nbTools` du Ninja).
   */
  static async craftTool(
    session: DungeonSession,
    memberId: string,
    toolName: "Doton" | "Katon" | "Raiton" | "Hyuton" | "Futon" | "Bunshin" | "Shuriken Fuma"
  ): Promise<any> {
    const logs = session.party.craftTool(memberId, toolName);
    await ExplorationPersistence.persist(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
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
  static async useWood(session: DungeonSession): Promise<any> {
    const wood = DungeonInteraction.lightWoodCampfire(session);
    if (wood.error) return { logs: [wood.error], state: ExplorationSerializer.serialize(session) };
    await ExplorationPersistence.persistAll(session);
    return { logs: wood.logs!, state: ExplorationSerializer.serialize(session) };
  }

  /**
   * Allume un **feu de bois** sur la case courante (qui doit être **vide** :
   * pas de feu de camp, pas de coffre, pas de sortie/escalier) et s'y repose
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
  static async openChest(session: DungeonSession): Promise<any> {
    const chest = session.activeChest;
    if (!chest) {
      return { logs: ["Il n'y a pas de coffre ici."], state: ExplorationSerializer.serialize(session) };
    }
    if (chest.opened) {
      return { logs: ["Ce coffre est déjà vide."], state: ExplorationSerializer.serialize(session) };
    }

    const zone = session.dungeon.levels[session.currentFloor];
    const items = ChestService.rollChestContents(chest.type, zone.zoneLevel);

    // Les objets rejoignent le **sac commun** de l'équipe (partagé par tous).
    for (const item of items) session.party.bag.push(item);

    // Marque le coffre comme ouvert (session courante).
    chest.opened = true;
    session.activeChest = chest;
    await ExplorationPersistence.persistAll(session);

    const label = chest.type === "rare" ? "rare" : "commun";
    const logs: string[] = [`Vous ouvrez un coffre ${label}.`];
    if (items.length === 0) {
      logs.push("Il est vide...");
    } else {
      logs.push(`L'équipe récupère : ${items.map((i) => i.name).join(", ")}.`);
    }
    return { logs, state: ExplorationSerializer.serialize(session) };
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
  static async performBloodRitual(session: DungeonSession): Promise<any> {
    const zone = session.dungeon.levels[session.currentFloor];
    const pos = session.party.position;

    // Trouve la porte de sang adjacente (case bloquée à 1 pas).
    const neighbors: { row: number; col: number }[] = [
      { row: pos.row - 1, col: pos.col },
      { row: pos.row + 1, col: pos.col },
      { row: pos.row, col: pos.col - 1 },
      { row: pos.row, col: pos.col + 1 },
    ];
    const door = neighbors.find((n) => zone.isBlocked(n));
    if (!door) {
      return { logs: ["Il n'y a pas de porte de sang à proximité."], state: ExplorationSerializer.serialize(session) };
    }

    // Consomme le « Cœur de sang » du sac commun.
    const idx = session.party.bag.findIndex((i) => i.name === "Cœur de sang");
    if (idx === -1) {
      return { logs: ["Le rituel échoue : il faut le Cœur de sang."], state: ExplorationSerializer.serialize(session) };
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
    await ExplorationPersistence.persistAll(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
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
  static async fish(session: DungeonSession): Promise<any> {
    const zone = session.dungeon.levels[session.currentFloor];
    if (zone.biome !== "Lake") {
      return { logs: ["On ne peut pêcher que sur le lac."], state: ExplorationSerializer.serialize(session) };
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
        return { outcome: "mateus", atSecond, onMateusTile: true, state: ExplorationSerializer.serialize(session) };
      }
      // Poisson : ajouté au sac commun.
      const fish = ItemFactory.create("Poisson");
      if (fish) session.party.bag.push(fish);
      await ExplorationPersistence.persist(session);
      return { outcome: "fish", atSecond, onMateusTile, state: ExplorationSerializer.serialize(session) };
    }

    // Aucune prise.
    return { outcome: "nothing", atSecond: 10, onMateusTile, state: ExplorationSerializer.serialize(session) };
  }

  /**
   * **Combat contre Mateus** (Lac de Qual-Chen) : appelé par le front à la fin
   * de l'animation de pêche quand la prise est Mateus. Démarre le combat de
   * démon (comme les autres démons de zone). Une seule fois (defeatedDemons).
   */
  static async fishMateus(session: DungeonSession, sessionKey: string): Promise<any> {
    const zone = session.dungeon.levels[session.currentFloor];
    if (zone.biome !== "Lake") {
      return { logs: ["On ne peut pêcher que sur le lac."], state: ExplorationSerializer.serialize(session) };
    }
    const MATEUS = "Mateus, le Corrompu";
    if (session.defeatedDemonsThisZone.includes(MATEUS)) {
      return { logs: ["Mateus a déjà été vaincu."], state: ExplorationSerializer.serialize(session) };
    }
    const combatState = CombatSessionService.startDemonCombat(sessionKey, session, MATEUS);
    return {
      logs: ["⚔️ Mateus, le Corrompu, surgit de l'eau !"],
      state: ExplorationSerializer.serialize(session),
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
  static async equip(session: DungeonSession, memberId: string, itemId: string, hand: "right" | "left"): Promise<any> {
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: ExplorationSerializer.serialize(session) };
    const item = session.party.bag.find((i) => i.id === itemId);
    if (!item || item.type !== "weapon") {
      return { logs: ["Cette arme n'est pas dans le sac commun."], state: ExplorationSerializer.serialize(session) };
    }
    if (hand === "left" && !HubSerializer.canDualWield(member)) {
      return {
        logs: [`${member.name} ne peut pas s'équiper d'une arme en main gauche (passif Double Armement requis).`],
        state: ExplorationSerializer.serialize(session),
      };
    }
    try {
      const weapon = item as unknown as Weapon;
      if (hand === "right") member.equipRightHand(weapon);
      else member.equipLeftHand(weapon);
      // Succès : retire l'arme du sac commun (après l'équipement, sinon un
      // throw d'incompatibilité la ferait disparaître du sac).
      const idx = session.party.bag.indexOf(item);
      if (idx !== -1) session.party.bag.splice(idx, 1);
      session.party.migrateMemberBags();
      const logs = [`${member.name} équipe ${item.name} en main ${hand === "right" ? "droite" : "gauche"}.`];
      await ExplorationPersistence.persist(session);
      return { logs, state: ExplorationSerializer.serialize(session) };
    } catch (err: any) {
      // Échec : l'arme reste dans le sac (pas de splice).
      return { logs: [err?.message ?? "Impossible d'équiper cette arme."], state: ExplorationSerializer.serialize(session) };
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
  static async useItem(session: DungeonSession, memberId: string, itemId: string, targetId?: string, onExit?: () => Promise<any>): Promise<any> {
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: ExplorationSerializer.serialize(session) };
    // Un personnage KO (0 PV) ne peut plus utiliser d'objet.
    if (member.isDead()) return { logs: [`${member.name} est KO et ne peut pas utiliser d'objet.`], state: ExplorationSerializer.serialize(session) };
    const item = session.party.bag.find((i) => i.id === itemId);
    if (!item || item.type !== "consumable") {
      return { logs: ["Cet objet n'est pas utilisable."], state: ExplorationSerializer.serialize(session) };
    }

    // **Bois** : feu de camp sur la case courante (partagé avec `useWood`).
    if (item.name === "Bois") {
      const wood = DungeonInteraction.lightWoodCampfire(session);
      if (wood.error) return { logs: [wood.error], state: ExplorationSerializer.serialize(session) };
      await ExplorationPersistence.persistAll(session);
      return { logs: wood.logs!, state: ExplorationSerializer.serialize(session) };
    }

    // **Repousse** : annule les rencontres aléatoires pendant 3 pas.
    if (item.name === "Repousse") {
      session.party.bag.splice(session.party.bag.indexOf(item), 1);
      session.repousseTurnsLeft = 3;
      await ExplorationPersistence.persist(session);
      return { logs: ["🛡️ Le Repousse est actif : plus de rencontre aléatoire pendant 3 tours."], state: ExplorationSerializer.serialize(session) };
    }

    // **Corde Sortie** : quitte le donjon (retour au hub de départ).
    if (item.name === "Corde Sortie") {
      session.party.bag.splice(session.party.bag.indexOf(item), 1);
      const exitResult = onExit ? await onExit() : { logs: [] as string[] };
      return { logs: ["🪢 Vous utilisez la Corde Sortie.", ...exitResult.logs], exited: true };
    }

    // **Consommable ciblé** (soin, réanimation, statut) : la cible est
    // `targetId` (défaut : l'utilisateur lui-même).
    const target = session.party.members.find((m) => m.id === (targetId ?? memberId)) ?? member;
    // Un soin (non-réanimation) ne peut pas cibler un allié KO.
    const isRevive = item instanceof Consumable && item.revive;
    if (target.isDead() && !isRevive) {
      return { logs: [`${target.name} est KO : utilisez un objet de réanimation.`], state: ExplorationSerializer.serialize(session) };
    }
    session.party.bag.splice(session.party.bag.indexOf(item), 1);
    const logs = member.useItem(item, target);
    await ExplorationPersistence.persist(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
  }

  /**
   * Lance un **sort de soin** (cible alliée) **hors combat** pendant le donjon :
   * le lanceur (`casterId`) soigne/ranime un allié (`targetId`). Opère sur
   * l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
   */
  static async castSpell(session: DungeonSession, casterId: string, targetId: string, spellName: string): Promise<any> {
    const caster = session.party.members.find((m) => m.id === casterId);
    const target = session.party.members.find((m) => m.id === targetId);
    if (!caster || !target) return { logs: ["Personnage introuvable."], state: ExplorationSerializer.serialize(session) };
    // Un personnage KO (0 PV) ne peut plus lancer de sort.
    if (caster.isDead()) return { logs: [`${caster.name} est KO et ne peut pas lancer de sort.`], state: ExplorationSerializer.serialize(session) };
    const logs = caster.castHealSpell(spellName, target);
    await ExplorationPersistence.persist(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
  }

  /**
   * Oublie une compétence/sort **appris** par un Mage bleu **pendant** le donjon :
   * opère sur l'équipe en mémoire de la session (pas sur la partie DB, stale ici).
   */
  static async forgetAbility(session: DungeonSession, memberId: string, abilityName: string): Promise<any> {
    const member = session.party.members.find((m) => m.id === memberId);
    if (!member) return { logs: ["Personnage introuvable."], state: ExplorationSerializer.serialize(session) };
    if (!(member.job instanceof BlueMage)) {
      return { logs: ["Seul un Mage bleu peut oublier une capacité apprise."], state: ExplorationSerializer.serialize(session) };
    }
    const logs = [member.job.forget(abilityName)];
    await ExplorationPersistence.persist(session);
    return { logs, state: ExplorationSerializer.serialize(session) };
  }
}
