import { HubState } from "../../classes/World/HubState";
import { Party } from "../../classes/Exploration/Party";
import { Character } from "../../classes/UnitTypes/Character";
import { Item } from "../../classes/Items/Item";
import { Quest } from "../../classes/Progression/QuestSystem";
import { BlackMage } from "../../classes/Jobs/BlackMage";
import { BlueMage } from "../../classes/Jobs/BlueMage";
import { Thief } from "../../classes/Jobs/Thief";
import { ItemFactory } from "../factory/ItemFactory";
import { LootEngine } from "../../classes/Progression/LootEngine";

/**
 * Sérialisation partagée de l'état de ville (`HubState`) pour le front.
 *
 * Utilisée à la fois par `HubSessionService` (partie solo, 1 joueur) et par
 * `PartyRoomService` (partie partagée multi-joueurs) : le format renvoyé au
 * front est **identique** dans les deux cas, ce qui permet au front de ne pas
 * distinguer solo / multi (il reçoit toujours le même `GameState`).
 */
export class HubSerializer {
  /**
   * Objets de **classe** : ne sont **ni achetables ni revendables** (donnés à
   * la création du personnage).
   */
  private static readonly CLASS_ITEMS = new Set(["Monstronomicon", "Pièce marquée"]);
  /** Objets non achetables (butin de pêche) : présents dans le sac mais pas en boutique. */
  private static readonly NON_PURCHASABLE = new Set(["Poisson"]);

  /**
   * Une compétence est **offensive** si sa formule inflige des dégâts : elle
   * appelle `this.attack(...)`, retire directement des PV (`currentHp -=`) ou
   * lance un sort offensif (`useSpellFromName`). Les utilitaires (Scan,
   * Apprendre, Vol, buffs…) ne le sont pas. Utilisé par la démo animée du
   * front pour ne pas montrer de dégâts sur une compétence non offensive.
   */
  static isOffensiveSkill(formula: string): boolean {
    if (!formula) return false;
    return /this\.attack\s*\(|currentHp\s*-=|useSpellFromName\s*\(/.test(formula);
  }

  /**
   * Inventaire du marchand (consommables + armes) **filtré par `zoneThreshold`**
   * : un objet n'est en vente que si `zoneThreshold <= worldLevel`.
   */
  static shopInventory(worldLevel: number): {
    name: string;
    kind: "weapon" | "consumable";
    price: number;
    effect: string;
    subType?: string;
    /** Clé normalisée du type d'arme (ex. "epee") — pour le grisé côté front. */
    weaponType?: string;
    mainStat?: string;
    subStat?: string;
    weaponStat?: number;
    weaponSubStat?: number;
    range?: number;
    element?: string;
    status?: string | null;
  }[] {
    const out: {
      name: string;
      kind: "weapon" | "consumable";
      price: number;
      effect: string;
      subType?: string;
      weaponType?: string;
      mainStat?: string;
      subStat?: string;
      weaponStat?: number;
      weaponSubStat?: number;
      range?: number;
      element?: string;
      status?: string | null;
    }[] = [];
    for (const data of ItemFactory.DATA) {
      if (this.CLASS_ITEMS.has(data.name)) continue; // objet de classe, pas en vente
      if (this.NON_PURCHASABLE.has(data.name)) continue; // butin (pêche), pas en vente
      const threshold = data.zoneThreshold ?? 0;
      if (threshold > worldLevel) continue; // trop puissant pour le niveau actuel
      if (data.type === "Consommable") {
        out.push({
          name: data.name,
          kind: "consumable",
          price: data.purchasePrice ?? 0,
          effect: data.effect ?? "",
        });
      } else if (data.type === "Arme") {
        out.push({
          name: data.name,
          kind: "weapon",
          price: data.purchasePrice ?? 0,
          effect: data.effect ?? "",
          subType: data.subType,
          weaponType: ItemFactory.weaponTypeOf(data.subType),
          mainStat: data.mainStat,
          subStat: data.subStat ?? null,
          weaponStat: data.weaponStat,
          weaponSubStat: data.weaponSubStat ?? 0,
          range: data.range ?? 1,
          element: data.element,
          status: data.status ?? null,
        });
      }
    }
    return out;
  }

  /** Noms des démons déjà recrutés (pactes du Démoniste). */
  static recruitedDemons(party: Party): string[] {
    const demons: string[] = [];
    for (const m of party.members) {
      if (m.job instanceof BlackMage) {
        demons.push(...(m.job.recruitedDemons ?? []));
      }
    }
    return demons;
  }

  /** Le personnage peut-il tenir une arme en main gauche (Double Armement ou
   *  Double poings du Moine) ? Délègue à `Character.canHoldSecondWeapon`. */
  static canDualWield(member: Character): boolean {
    return member.canHoldSecondWeapon();
  }

  /**
   * Passifs de classe du personnage (fiche perso). Combine le passif déclaré
   * (`specialAbility`) avec les passifs dérivés qui n'y figurent pas toujours :
   * Chi / Absorption du mana (+1 PM/tour), Double poings (Moine), déplacement
   * augmenté (Voleur 2 cases, Pied véloce). Dédupliqué sur le texte.
   */
  static passives(member: Character): string[] {
    const out: string[] = [];
    const sa = member.job.specialAbility ?? "";
    if (sa) out.push(sa);
    // Chi (Moine) / Absorption du mana (Mages) : +1 PM à chaque tour.
    if (member.job.mpRegenPerTurn > 0 && !/PM/i.test(sa)) {
      out.push(member.job.baseName === "Moine"
        ? "Chi : +1 PM à chaque tour"
        : "Absorption du mana : +1 PM à chaque tour");
    }
    // Double poings (Moine) : capacité d'arts martiaux, pas dans specialAbility.
    if (member.job.baseName === "Moine" && member.job.weapons.includes("poing") && !/poing/i.test(sa)) {
      out.push("Double poings : un poing dans chaque main");
    }
    // Déplacement augmenté (Voleur 2 cases ; le Pied véloce est déjà dans specialAbility).
    const move = member.getMovementRange();
    if (move > 1 && !/d\u00e9placement/i.test(sa)) {
      out.push(`Déplacement : ${move} cases par tour`);
    }
    return out;
  }

  /**
   * Données du Monstronomicon pour le front (fiche consultable). `null` si le
   * membre n'est pas un Mage bleu (seul le Sage bleu peut l'ouvrir).
   */
  static monstronomiconData(member: Character): any[] | null {
    if (member.job instanceof BlueMage) return member.job.getMonstronomiconData();
    return null;
  }

  /**
   * Niveau du Monstronomicon (Mage bleu) : rang maximal de monstre scannable.
   * `null` si le membre n'est pas un Mage bleu. Affiché dans le sac pour que
   * le joueur sache jusqu'à quel rang il peut étudier.
   */
  static monstronomiconLevel(member: Character): number | null {
    if (member.job instanceof BlueMage) return member.job.monstronomiconLevel;
    return null;
  }

  /**
   * Compteur de slots d'apprentissage (Mage bleu) : `{ learned, slots }`.
   * `null` si le membre n'est pas un Mage bleu. Affiché dans la fiche perso
   * pour que le joueur sache combien de capacités il peut encore apprendre.
   */
  static learnSlotsData(member: Character): { learned: number; slots: number } | null {
    if (member.job instanceof BlueMage) {
      return { learned: member.job.learnedCount, slots: member.job.learnSlots };
    }
    return null;
  }

  /** Sérialise une quête pour le front. */
  static serializeQuest(q: Quest): any {
    return {
      id: q.id,
      name: q.name,
      giver: q.giver,
      steps: q.steps.map((s) => ({ id: s.id, description: s.description, type: s.type, target: s.target, done: s.done })),
      reward: q.reward,
      accepted: q.accepted,
      completed: q.completed,
    };
  }

  /** Sérialise une arme (équipée ou dans le sac) pour le front. */
  static serializeWeapon(w: any): any {
    return {
      id: w.id,
      name: w.name,
      weaponType: w.weaponType,
      subType: w.weaponType,
      mainStat: w.mainStat,
      subStat: w.subStat ?? "",
      weaponStat: w.weaponStat,
      weaponSubStat: w.weaponSubStat ?? 0,
      range: w.range ?? 1,
      element: w.element,
      status: w.status ? w.status.name : null,
    };
  }

  /** Sérialise l'état de session complet pour le front. */
  static serializeHubState(session: HubState): any {
    const recruited = this.recruitedDemons(session.party);
    const available = session.questSystem.availableQuests(session.party.members, recruited);
    const accepted = session.questSystem.allQuests().filter((q) => q.accepted && !q.completed);
    return {
      // Nœud de position de l'équipe (id d'un hub OU d'un donjon) — c'est ce
      // que suit le cercle blanc de la mappemonde. Quand l'équipe est en ville,
      // c'est l'id du hub ; dans une zone d'exploration, l'id du donjon.
      currentNodeId: session.currentNodeId,
      hub: {
        id: session.hub.id,
        name: session.hub.name,
        services: session.hub.services,
        layout: session.hub.layout,
      },
      party: {
        id: session.party.id,
        worldLevel: session.party.worldLevel,
        completedZones: Array.from(session.party.completedZones),
        visitedHubs: Array.from(session.party.visitedHubs),
        gold: session.party.gold,
        seenMonsters: Array.from(session.party.seenMonsters),
        // Quêtes de chasse (chasses de monstres, paliers d'XP).
        huntQuests: session.party.huntQuests,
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
        })),
        members: session.party.members.map((m) => ({
          id: m.id,
          name: m.name,
          job: m.job.name,
          jobLevel: m.job.jobLevel,
          hp: m.currentHp,
          maxHp: m.maxHp,
          mp: m.currentMp,
          maxMp: m.maxMp,
          gold: m.gold,
          level: m.characterLevel,
          // XP cumulée + XP restante avant le prochain niveau (fiche perso).
          ...LootEngine.xpInfo(m),
          isDead: m.isDead(),
          // Joueur qui contrôle ce perso + avatar (multi-joueurs).
          ownerId: m.ownerId ?? null,
          avatar: m.avatar ?? null,
          // Types d'armes que ce personnage peut équiper (selon sa classe).
          equippableWeapons: m.job.weapons,
          // Peut-il tenir une arme en main gauche (passif Double Armement) ?
          canDualWield: this.canDualWield(m),
          // Passifs de classe (fiche perso) : spécialité + passifs dérivés.
          passives: this.passives(m),
          // Monstronomicon (Mage bleu) : monstres/classes étudiés (fiche).
          monstronomicon: this.monstronomiconData(m),
          // Niveau du Monstronomicon (Mage bleu) : rang max scannable, ou null.
          monstronomiconLevel: this.monstronomiconLevel(m),
          // Slots d'apprentissage (Mage bleu) : { learned, slots } ou null.
          learnSlots: this.learnSlotsData(m),
          // Outils ninja (Ninja) : nb créés + capacité max (null hors Ninja).
          nbTools: m.job instanceof Thief ? m.job.nbTools ?? 0 : null,
          nbToolsCap: m.job instanceof Thief ? m.job.nbToolsCap ?? 0 : null,
          // Statistiques détaillées (pour le panneau de détail du personnage).
          stats: m.stats,
          // Compétences de classe débloquées (selon le niveau de classe).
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
          // Sorts débloqués (selon le niveau de classe).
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
          rightHand: m.rightHandWeapon ? this.serializeWeapon(m.rightHandWeapon) : null,
          leftHand: m.leftHandWeapon ? this.serializeWeapon(m.leftHandWeapon) : null,
          bag: m.bag.map((i: Item) => ({
            id: i.id,
            name: i.name,
            type: i.type,
            description: i.description,
            purchasePrice: i.purchasePrice,
            // Détails d'arme (si l'objet est une arme) pour l'équipement.
            weaponType: (i as any).weaponType,
            mainStat: (i as any).mainStat,
            subStat: (i as any).subStat ?? null,
            weaponStat: (i as any).weaponStat,
            weaponSubStat: (i as any).weaponSubStat ?? 0,
            range: (i as any).range ?? 1,
            element: (i as any).element,
            // Statut d'arme (ex. "Saignée") — affiché dans le sac / l'équipement.
            status: (i as any).status ? (i as any).status.name : null,
          })),
        })),
      },
      quests: {
        available: available.map((q) => this.serializeQuest(q)),
        accepted: accepted.map((q) => this.serializeQuest(q)),
      },
      shop: this.shopInventory(session.party.worldLevel),
    };
  }
}
