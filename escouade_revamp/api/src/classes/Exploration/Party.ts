// src/classes/Exploration/Party.ts
import { Character } from "../UnitTypes/Character";
import { Item } from "../Items/Item";
import { Position, HuntQuest } from "../Types";
import { IdGenerator } from "../../utils/IdGeneratorUtils";

export class Party {
  id: string;
  members: Character[];
  position: Position; // Position actuelle du groupe dans la zone
  visitedTiles: Set<string>; // Historique des positions explorées
  /**
   * **Sac commun** de l'équipe : les objets (coffres, achats, butin) y sont
   * stockés et sont accessibles/utilisables par **tous** les membres. Les sacs
   * individuels (`Character.bag`) ne servent plus qu'à l'équipement (armes
   * portées) ; tout le reste migre ici (voir `migrateMemberBags`).
   */
  bag: Item[] = [];
  defeatedEnemies: number = 0;
  /** Niveau de progression du monde (0 → 6). Monte à chaque zone complétée. */
  worldLevel: number = 0;
  /** Noms des donjons déjà complétés (scaling dynamique des zones). */
  completedZones: Set<string> = new Set();
  /**
   * **Pot commun d'or** de l'équipe (source de vérité pour les transactions
   * de ville : marchand, auberge, sanctuaire…). L'or par membre (`Character.gold`)
   * n'est plus utilisé en ville ; il est migré vers ce pot à la création/chargement.
   */
  gold: number = 0;
  /**
   * **Bestiaire** : noms des monstres déjà rencontrés (sur l'ensemble des
   * explorations). Persisté pour que la mappemonde affiche les monstres connus
   * (et « ? » pour les inconnus) même après rechargement.
   */
  seenMonsters: Set<string> = new Set();
  /**
   * **Villes visitées** (ids de hubs). Source de vérité du brouillard de guerre
   * des villes : on ne peut voyager en caravane que vers des villes qu'on a
   * déjà vues. Une ville est marquée visitée quand on y arrive (caravane ou
   * transition) ou quand la partie y démarre.
   */
  visitedHubs: Set<string> = new Set();
  /**
   * **Quêtes de chasse** : chasses de monstres générées à la découverte des
   * villes (1 par donjon adjacent). Trackées au fil des combats (kills) avec
   * des paliers d'XP. Voir `HuntQuestService`.
   */
  huntQuests: HuntQuest[] = [];
  /**
   * **Familles déjà chassées** (terminées) : une famille ne peut être
   * proposée qu'une fois (toutes villes confondues).
   */
  huntedFamilies: Set<string> = new Set();

  constructor(id: string, members: Character[], startPosition: Position) {
    this.id = id ?? IdGenerator.generate("Party");
    this.members = members;
    this.position = startPosition;
    this.visitedTiles = new Set();
    this.markTileVisited(startPosition);
  }

  /** Ajoute un monstre au bestiaire (idempotent). */
  markMonsterSeen(monsterName: string): void {
    this.seenMonsters.add(monsterName);
  }

  /** Marque une ville comme visitée (idempotent) — révèle la ville au brouillard. */
  markHubVisited(hubId: string): void {
    if (hubId) this.visitedHubs.add(hubId);
  }

  /**
   * Migre le contenu des sacs individuels vers le **sac commun** (idempotent).
   *
   * Historiquement les objets (coffres, achats) étaient stockés dans le sac du
   * 1er membre (`members[0].bag`) — les autres joueurs n'y avaient pas accès.
   * Désormais tout le contenu des sacs migre vers `party.bag`. Les armes
   * **portées** (main droite/gauche) ne sont pas dans le sac (modèle
   * déplacement de `Character`), donc elles ne sont pas touchées.
   *
   * Appelé à la sérialisation pour que la migration soit persistée une seule
   * fois (les sacs individuels sont vidés, donc l'appel suivant est un no-op).
   */
  migrateMemberBags(): void {
    for (const m of this.members) {
      if (m.bag.length === 0) continue;
      for (const item of m.bag) {
        // Évite les doublons (même id) si l'objet est déjà dans le sac commun.
        if (!this.bag.some((b) => b.id === item.id)) this.bag.push(item);
      }
      m.bag = [];
    }
  }

  /**
   * Totalise l'or des membres dans le pot commun et le vide.
   * Appelé à la création/chargement d'une partie pour migrer l'or par membre
   * (les parties antérieures stockaient l'or sur chaque `Character`).
   */
  consolidateGold(): void {
    for (const m of this.members) {
      this.gold += m.gold;
      m.gold = 0;
    }
    // L'or est toujours un nombre entier : on arrondit le pot commun (corrige
    // aussi les fractions résiduelles d'anciennes versions).
    this.gold = Math.floor(this.gold);
  }

  /**
   * Crée un outil ninja (parchemin) pour le membre indiqué et le place dans le
   * **sac commun**. Seul un **Ninja** peut créer des outils (et dans la limite
   * de sa capacité `nbToolsCap`). Délègue à `Character.craftNinjaTool` puis
   * migre l'outil du sac individuel vers le sac commun.
   *
   * @returns les logs de résultat (succès ou échec).
   */
  craftTool(memberId: string, toolName: "Doton" | "Katon" | "Raiton" | "Hyuton" | "Futon" | "Bunshin" | "Shuriken Fuma"): string[] {
    const member = this.members.find((m) => m.id === memberId);
    if (!member) return ["Personnage introuvable."];
    if (member.job.name !== "Ninja") {
      return [`${member.name} n'est pas un Ninja : impossible de créer un outil.`];
    }
    const log = member.craftNinjaTool(toolName);
    // L'outil est créé dans le sac individuel : on le migre vers le sac commun
    // pour qu'il soit visible/utilisable par tous (et persisté avec le party).
    this.migrateMemberBags();
    return [log];
  }

  moveTo(position: Position) {
    this.position = position;
    this.markTileVisited(position);
  }

  markTileVisited(pos: Position) {
    const key = `${pos.row},${pos.col}`;
    this.visitedTiles.add(key);
  }

  hasVisited(pos: Position): boolean {
    const key = `${pos.row},${pos.col}`;
    return this.visitedTiles.has(key);
  }

  /**
   * Niveau effectif d'une zone selon la progression du monde.
   *  - Zone non complétée → worldLevel + 1
   *  - Zone complétée → worldLevel
   *  - Borné à [1, 6].
   */
  effectiveZoneLevel(zoneName: string): number {
    const base = this.completedZones.has(zoneName) ? this.worldLevel : this.worldLevel + 1;
    return Math.min(6, Math.max(1, base));
  }

  /**
   * Marque une zone comme complétée et fait monter le niveau du monde.
   * Idempotent : ne monte qu'une fois par zone.
   * @param incrementLevel false pour les zones sans montée de niveau prévue
   *   (ex. le Lac de Qual-Chen) : la zone est marquée complétée mais le
   *   `worldLevel` ne bouge pas.
   * @returns true si la zone a été complétée pour la 1re fois.
   */
  completeZone(zoneName: string, incrementLevel = true): boolean {
    if (this.completedZones.has(zoneName)) return false;
    this.completedZones.add(zoneName);
    if (incrementLevel && this.worldLevel < 6) this.worldLevel++;
    return true;
  }

  /**
   * Sérialise l'équipe en objet JSON (round-trip).
   *
   * Les membres sont sérialisés via `CharacterFactory.toSerialized` (import
   * paresseux pour éviter une dépendance circulaire factory ↔ classe).
   */
  toSerialized(): any {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { CharacterFactory } = require("../../services/factory/CharacterFactory");
    // NB : la migration des sacs individuels vers le sac commun se fait au
    // **chargement** (`PartyService.deserialize`), pas ici : muter l'état à la
    // sérialisation casserait la stabilité du round-trip (1re sérialisation
    // migre, 2e non). À ce stade les sacs individuels sont déjà vides.
    return {
      id: this.id,
      position: this.position,
      visitedTiles: Array.from(this.visitedTiles),
      defeatedEnemies: this.defeatedEnemies,
      worldLevel: this.worldLevel,
      completedZones: Array.from(this.completedZones),
      gold: this.gold,
      seenMonsters: Array.from(this.seenMonsters),
      visitedHubs: Array.from(this.visitedHubs),
      // Quêtes de chasse (état complet : kills, paliers, complétion).
      huntQuests: this.huntQuests,
      huntedFamilies: Array.from(this.huntedFamilies),
      // Sac commun de l'équipe (objets partagés).
      bag: this.bag.map((i) => CharacterFactory.serializeItem(i)),
      members: this.members.map((m) => CharacterFactory.toSerialized(m)),
    };
  }

  isDefeated(): boolean {
    return this.members.every(member => member.isDead());
  }

  getAliveMembers(): Character[] {
    return this.members.filter(member => !member.isDead());
  }
}