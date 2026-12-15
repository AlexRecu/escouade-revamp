import { Item } from "../../classes/Items/Item";
import { Weapon } from "../../classes/Items/Weapon";
import { Consumable } from "../../classes/Items/Consumable";
import { Tools } from "../../classes/Items/Tools";
import { Job } from "../../classes/Jobs/Job";
import { BlackMage } from "../../classes/Jobs/BlackMage";
import { BlueMage } from "../../classes/Jobs/BlueMage";
import { Thief } from "../../classes/Jobs/Thief";
import { Status } from "../../classes/Status";
import { Position } from "../../classes/Types";
import { Character } from "../../classes/UnitTypes/Character";
import { JobFactory } from "./JobFactory";
import { ItemFactory } from "./ItemFactory";

/**
 * Fabrique / (dé)sérialise des `Character`.
 *
 * La sérialisation est **complète** (round-trip) : elle capture tout l'état
 * nécessaire pour reconstruire un personnage identique — PV/MP/AP, XP, or,
 * niveau, stats, statuts, job (niveau + évolution + pactes), armes et sac.
 */
export class CharacterFactory {
  /**
   * Recrée un `Character` depuis ses données sérialisées (produites par
   * `toSerialized`).
   */
  static fromSerialized(data: any): Character {
    const job: Job = JobFactory.fromSerialized(data.classe);
    // Restaure les compétences/sorts **appris** (Mage bleu) : le tableau
    // sérialisé contient base + évolution + appris, on le remplace tel quel
    // (les statuts imbriqués sont désérialisés). Sans ça, les sorts appris
    // pendant le combat seraient perdus à la re-persistance.
    if (Array.isArray(data.classe?.skills)) {
      job.skills = data.classe.skills.map((s: any) => ({
        level: s.level,
        skill: { ...s.skill, status: (s.skill.status ?? []).map((st: any) => this.deserializeStatus(st)) },
      }));
    }
    if (Array.isArray(data.classe?.spells)) {
      job.spells = data.classe.spells.map((s: any) => ({ level: s.level, spell: s.spell }));
    }
    // Restaure les monstres/classes **étudiés** (Mage bleu).
    if (job instanceof BlueMage && Array.isArray(data.classe?.monstronomiconEntries)) {
      job.monstronomicon.entries = data.classe.monstronomiconEntries.map((e: any) => ({
        name: e.name,
        isLearned: !!e.isLearned,
        learnedAttack: e.learnedAttack,
      }));
    }
    const position: Position = data.position ?? { row: 0, col: 0 };

    const rightHand = data.rightHand ? this.deserializeWeapon(data.rightHand) : null;
    const leftHand = data.leftHand ? this.deserializeWeapon(data.leftHand) : null;

    const items = (data.items ?? []).map((itemData: any) => this.deserializeItem(itemData));

    const char = new Character(
      data.id,
      data.name,
      data.type ?? "Hero",
      position,
      data.currentHp,
      data.maxHp,
      data.status ?? [],
      data.currentMp ?? 0,
      data.maxMp ?? 0,
      data.currentAp ?? 10,
      data.maxAp ?? 10,
      job,
      rightHand,
      leftHand,
      items
    );

    char.characterLevel = data.characterLevel ?? 1;
    char.currentXp = data.currentXp ?? 0;
    char.gold = data.gold ?? 0;
    char.stats = data.stats ?? job.defaultStats;
    // Migration : la formule des PV max a changé (2 PV par point d'Endurance
    // + 10, au lieu de 1 PV). On recalcule les max depuis les stats et on
    // ajuste les PV/PM courants du même delta pour préserver le ratio (un
    // perso plein reste plein, un perso blessé garde sa blessure relative).
    const newMaxHp = char.stats.endurance * 2 + 10;
    const newMaxMp = char.stats.mana + 10;
    char.currentHp = Math.max(0, Math.min(char.currentHp + (newMaxHp - char.maxHp), newMaxHp));
    char.currentMp = Math.max(0, Math.min(char.currentMp + (newMaxMp - char.maxMp), newMaxMp));
    char.maxHp = newMaxHp;
    char.maxMp = newMaxMp;
    // Le constructeur écrase `job.jobLevel` à 1 (arg12 non fourni) : on le
    // restaure ici depuis les données sérialisées.
    char.job.jobLevel = data.classe?.jobLevel ?? 1;
    // Joueur qui contrôle le perso + avatar personnalisé (multi-joueurs).
    char.ownerId = data.ownerId ?? null;
    char.avatar = data.avatar ?? null;
    // Points de stat non alloués + évolution en attente (persistés pour ne
    // jamais perdre un point de montée de niveau en cas de bug/redémarrage).
    char.pendingStatPoints = data.pendingStatPoints ?? 0;
    char.pendingEvolution = !!data.pendingEvolution;
    char.pendingNewSkills = Array.isArray(data.pendingNewSkills) ? data.pendingNewSkills : [];
    char.pendingNewSpells = Array.isArray(data.pendingNewSpells) ? data.pendingNewSpells : [];

    return char;
  }

  /**
   * Sérialise un `Character` en objet JSON (round-trip avec `fromSerialized`).
   */
  static toSerialized(char: Character): any {
    return {
      id: char.id,
      name: char.name,
      type: char.type,
      position: char.position,
      currentHp: char.currentHp,
      maxHp: char.maxHp,
      currentMp: char.currentMp,
      maxMp: char.maxMp,
      currentAp: char.currentAp,
      maxAp: char.maxAp,
      currentXp: char.currentXp,
      gold: char.gold,
      characterLevel: char.characterLevel,
      stats: char.stats,
      // Joueur qui contrôle le perso + avatar personnalisé (multi-joueurs).
      ownerId: char.ownerId ?? null,
      avatar: char.avatar ?? null,
      // Points de stat non alloués + évolution en attente (persistés pour ne
      // jamais perdre un point de montée de niveau en cas de bug/redémarrage).
      pendingStatPoints: char.pendingStatPoints,
      pendingEvolution: char.pendingEvolution,
      pendingNewSkills: char.pendingNewSkills,
      pendingNewSpells: char.pendingNewSpells,
      status: char.status.map((s) => this.serializeStatus(s)),
      classe: {
        name: char.job.baseName,
        jobLevel: char.job.jobLevel,
        evolvedName: char.job.evolvedName,
        recruitedDemons:
          char.job instanceof BlackMage ? char.job.recruitedDemons : undefined,
        // Compétences/sorts **appris** (Mage bleu) : le tableau complet
        // (base + évolution + appris) est sérialisé pour survivre à la
        // persistance. Sans ça, `JobFactory.fromSerialized` recrée un job
        // neuf et les sorts appris pendant le combat sont perdus.
        skills: char.job.skills.map((s) => ({
          level: s.level,
          skill: { ...s.skill, status: (s.skill.status ?? []).map((st) => this.serializeStatus(st)) },
        })),
        spells: char.job.spells.map((s) => ({ level: s.level, spell: s.spell })),
        // Monstres/classes **étudiés** (Mage bleu) : sérialisés pour survivre
        // à la persistance (même pattern que les sorts appris).
        monstronomiconEntries:
          char.job instanceof BlueMage ? char.job.monstronomicon.entries : undefined,
        // Ninja : outils créés + capacité max (persistés pour la feature
        // « outils ninja »). Les getters retournent undefined hors Ninja.
        nbTools: char.job instanceof Thief ? char.job.nbTools : undefined,
        nbToolsCap: char.job instanceof Thief ? char.job.nbToolsCap : undefined,
      },
      rightHand: char.rightHandWeapon ? this.serializeWeapon(char.rightHandWeapon) : null,
      leftHand: char.leftHandWeapon ? this.serializeWeapon(char.leftHandWeapon) : null,
      items: char.bag.map((item) => this.serializeItem(item)),
    };
  }

  // ── Armes ──────────────────────────────────────────────────────────────

  private static serializeWeapon(w: Weapon): any {
    return {
      id: w.id,
      name: w.name,
      type: "weapon",
      description: w.description,
      purchasePrice: w.purchasePrice,
      zoneThreshold: w.zoneThreshold,
      weaponType: w.weaponType,
      mainStat: w.mainStat,
      subStat: w.subStat,
      weaponStat: w.weaponStat,
      weaponSubStat: w.weaponSubStat,
      range: w.range,
      element: w.element,
      status: w.status ? this.serializeStatus(w.status) : null,
    };
  }

  private static deserializeWeapon(data: any): Weapon {
    return new Weapon(
      data.id,
      data.name,
      data.description,
      data.purchasePrice,
      data.zoneThreshold,
      data.weaponType,
      data.mainStat,
      data.subStat,
      data.weaponStat,
      data.weaponSubStat,
      data.range,
      data.element,
      this.resolveWeaponStatus(data)
    );
  }

  /**
   * Résout le statut d'une arme sérialisée.
   *
   * Les armes créées **avant** le fix de `ItemFactory` ont un `status`
   * malformé en base (le nom du statut était une string sérialisée comme
   * objet → `{ name: null, ... }`). On reconstruit alors le statut depuis le
   * nom de l'arme (recherche dans `all_items.json`) pour que l'effet
   * (Saignée, Poison, Crit+…) fonctionne à nouveau.
   */
  private static resolveWeaponStatus(data: any): Status | null {
    const s = data.status;
    // Statut bien formé (name défini) : on le réutilise tel quel.
    if (s && typeof s === "object" && s.name) return this.deserializeStatus(s);
    // Statut malformé ou absent : on se fie au nom de l'arme.
    const def = ItemFactory.findData(data.name);
    return ItemFactory.buildWeaponStatus(def?.status ?? null);
  }

  // ── Objets (sac) ───────────────────────────────────────────────────────

  /** Sérialise un objet (arme/consommable/outil) — public pour le sac commun. */
  static serializeItem(item: Item): any {
    const base: any = {
      id: item.id,
      name: item.name,
      type: item.type,
      description: item.description,
      purchasePrice: item.purchasePrice,
      zoneThreshold: item.zoneThreshold,
    };
    if (item instanceof Weapon) {
      return this.serializeWeapon(item);
    }
    if (item instanceof Tools) {
      base.element = item.element;
      base.target = item.target;
      base.power = item.power;
      base.status = item.status ? this.serializeStatus(item.status) : null;
      base.isTool = true;
      return base;
    }
    if (item instanceof Consumable) {
      base.hp = item.hp;
      base.mp = item.mp;
      base.revive = item.revive;
      base.healingStatus = item.healingStatus;
      base.hpPercent = item.hpPercent;
      base.fullHeal = item.fullHeal;
      base.fullMp = item.fullMp;
    }
    return base;
  }

  /** Désérialise un objet — public pour le sac commun. */
  static deserializeItem(data: any): Item {
    if (data.type === "weapon") {
      return this.deserializeWeapon(data);
    }
    if (data.type === "consumable") {
      if (data.isTool) {
        return new Tools(
          data.id,
          data.name,
          data.description,
          data.element,
          data.target,
          data.power,
          data.status ? this.deserializeStatus(data.status) : null
        );
      }
      const c = new Consumable(
        data.id,
        data.name,
        data.description,
        data.purchasePrice,
        data.zoneThreshold,
        data.hp ?? 0,
        data.mp ?? 0,
        data.revive ?? false,
        data.healingStatus ?? []
      );
      c.hpPercent = data.hpPercent;
      c.fullHeal = data.fullHeal;
      c.fullMp = data.fullMp;
      return c;
    }
    // "quest" (et tout autre type) : objet simple.
    return new Item(
      data.id,
      data.name,
      data.type,
      data.description,
      data.purchasePrice,
      data.zoneThreshold
    );
  }

  // ── Statuts ────────────────────────────────────────────────────────────

  private static serializeStatus(s: Status): any {
    return {
      name: s.name,
      description: s.description,
      statusType: s.statusType,
      nbTurnEffect: s.nbTurnEffect,
      aoe: s.aoe,
      chance: s.chance,
    };
  }

  private static deserializeStatus(data: any): Status {
    const s = new Status();
    s.name = data.name;
    s.description = data.description;
    s.statusType = data.statusType;
    s.nbTurnEffect = data.nbTurnEffect ?? null;
    s.aoe = data.aoe;
    s.chance = data.chance;
    return s;
  }
}