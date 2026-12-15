// src/services/Battle/CombatSessionService.ts
import { BattleManager } from "../../classes/Combat/BattleManager";
import { CombatState, GRID_SIZE } from "../../classes/Combat/CombatState";
import { Unit } from "../../classes/UnitTypes/Unit";
import { Character } from "../../classes/UnitTypes/Character";
import { Monster } from "../../classes/UnitTypes/Monster";
import { Demon } from "../../classes/UnitTypes/Demon";
import { Eon } from "../../classes/UnitTypes/Eon";
import { Encounter } from "../../classes/Exploration/Encounter";
import { Party } from "../../classes/Exploration/Party";
import { Position, EonSkill } from "../../classes/Types";
import { getValidTargets } from "../../utils/DamageUtils";
import { LootEngine } from "../../classes/Progression/LootEngine";
import { QuestService } from "../Progression/QuestService";
import { HuntQuestService } from "../Progression/HuntQuestService";
import { BlackMage } from "../../classes/Jobs/BlackMage";
import { BlueMage } from "../../classes/Jobs/BlueMage";
import { Tools } from "../../classes/Items/Tools";
import {
  ExplorationSessionService,
  DungeonSession,
} from "../dungeon/ExplorationSessionService";
import { PartyRoomService } from "../Hub/PartyRoomService";
import { WorldService } from "../World/WorldService";

/**
 * Vue sérialisée d'une unité pour le front (plateau de combat).
 */
export interface CombatUnitView {
  id: string;
  name: string;
  type: "Hero" | "Enemy";
  position: Position;
  currentHp: number;
  maxHp: number;
  isDead: boolean;
  isReplaced: boolean;
  status: { name: string; statusType?: "boon" | "curse"; nbTurnEffect: number | null }[];
  /** Héros : id du joueur qui contrôle l'unité. */
  ownerId?: string | null;
  /** Héros : nom de la classe. */
  jobName?: string;
  /** Héros : mana / AP. */
  currentMp?: number;
  maxMp?: number;
  currentAp?: number;
  maxAp?: number;
  /** Ennemi : rang (≈ vitesse). */
  rank?: number;
  /** Ennemi : nature de l'attaque ("Physique" corps-à-corps / "Magique" à distance). */
  attackType?: "Physique" | "Magique";
  /** Eon invoqué : true si l'unité est un Eon (contrôlé par le joueur). */
  isEon?: boolean;
  /** Eon : points de transe restants (remplacent AP/MP). */
  currentTransePoint?: number;
  /** Eon : points de transe max (10). */
  maxTransePoint?: number;
  /** Eon : id de l'Invocateur (pour retrouver le lanceur à la restauration). */
  summonerId?: string;
  /** Eon : nom de l'Invocateur (affichage). */
  summonerName?: string;
  /** Eon : classe de l'Invocateur (pour le token — l'Eon est « possédé » par lui). */
  summonerJob?: string;
  /**
   * Clé du sprite sheet `eon_demon_sprites.png` (nom court, ex. "Phoenix",
   * "Bélias"). Présente pour les Eons invoqués et les démons (zone/pacte).
   * Le front y lit le token ; à défaut, il retombe sur le token par défaut.
   */
  spriteKey?: string;
}

/**
 * Récapitulatif de **défaite / game over** (équipe anéantie).
 * Affiché au front : le dernier héros tombé (sprite vaincu) + l'ennemi qui
 * l'a tué (sprite) + le log du dernier tour de combat.
 *
 * - **hard** : game over définitif (partie supprimée, retour au lobby).
 * - **easy** : « Vous avez péri » — l'équipe est ramenée en ville, le joueur
 *   paie le sanctuaire pour ranimer les morts restants.
 */
export interface GameOverRecap {
  /** "hard" = game over définitif ; "easy" = wipe survivable (retour en ville). */
  mode: "easy" | "hard";
  /** Nom du dernier héros tombé. */
  heroName: string;
  /** Classe du dernier héros (pour le sprite vaincu). */
  heroJob: string;
  /** Nom de l'ennemi qui l'a tué (pour son sprite). */
  killerName: string;
  /** Log du dernier tour de combat (les dernières entrées du journal). */
  lastTurnLog: string[];
  /** Nom de la ville de retour (mode easy). */
  hubName?: string;
  /** Coût max pour ranimer l'équipe au sanctuaire (200 or × morts restants). */
  reviveCost?: number;
}

/** Cibles valides d'une action (ids d'unités). */
export interface ActionTargetView {
  validTargets: string[];
}

/** Sort utilisable par l'unité courante. */
export interface SpellView {
  name: string;
  mpCost: number | null;
  target: "ally" | "self" | "enemy";
  description: string;
  validTargets: string[];
}

/** Compétence utilisable par l'unité courante. */
export interface SkillView {
  name: string;
  apCost: number;
  /** Coût en MP (0 = aucun). Affiché en évidence si > 0. */
  mpCost: number;
  /** Coût en PV (0 = aucun). Affiché en évidence si > 0. */
  hpCost: number;
  target: "ally" | "self" | "enemy";
  type: "single" | "multi";
  /** Portée de base (0 = illimitée). La portée de ciblage effective est
   *  `range + move` (la compétence peut se rapprocher avant d'agir). */
  range: number;
  /** Déplacement inclus dans la compétence (ex. charge). */
  move: number;
  description: string;
  validTargets: string[];
  /** Compétence inutilisable (ex. "Apprendre" sans slot d'apprentissage). */
  disabled?: boolean;
  /** Raison de la grisaille, affichée en tooltip. */
  disabledReason?: string;
  /** Si true, le skill déplace la cible vers une case choisie par le joueur
   *  (Chebyshev ≤ Intelligence du lanceur). Le front passe `extra.position`. */
  moveEnemy?: boolean;
}

/** Objet utilisable par l'unité courante. */
export interface ItemView {
  id: string;
  name: string;
  target: "ally" | "self" | "enemy";
  validTargets: string[];
}

/** Compétence d'Eon utilisable par l'unité courante (coût en PT). */
export interface EonSkillView {
  name: string;
  /** Coût en points de transe. */
  tp: number;
  type: "single" | "multi";
  /** Portée de base (0 = illimitée). */
  range: number;
  description: string;
  validTargets: string[];
}

/** Ensemble des actions disponibles pour l'unité courante. */
export interface ActionsView {
  canMove: boolean;
  /** Budget de déplacement **restant** ce tour (cases). Le héros peut faire
   *  tout ce déplacement d'un coup (Chebyshev ≤ moveRange) ou le splitter. */
  moveRange: number;
  /** Le héros peut-il encore agir ce tour ? (false après une action.) */
  canAct: boolean;
  attack: ActionTargetView;
  spells: SpellView[];
  skills: SkillView[];
  items: ItemView[];
  /** Outils ninja (parchemins) du sac commun — cible **ennemie**. Vide hors Ninja. */
  tools: ItemView[];
  canFlee: boolean;
  /** Compétences de l'Eon courant (coût en PT). Vide si l'unité n'est pas un Eon. */
  eonSkills: EonSkillView[];
  /** L'unité est un Invocateur qui peut invoquer un Eon (choix du joueur). */
  canSummonEon: boolean;
  /** Noms des Eons invocables (si `canSummonEon`). */
  summonableEons: string[];
  /** Portée de déplacement ennemi (Intelligence du lanceur) pour les skills
   *  `moveEnemy`. Le front affiche les cases à Chebyshev ≤ moveEnemyRange. */
  moveEnemyRange?: number;
}

/** Entrée de la file d'ordre des actions (pour l'affichage au-dessus du plateau). */
export interface ActionOrderEntry {
  id: string;
  name: string;
  type: "Hero" | "Enemy";
  /** Vitesse (Dextérité du héros / rang du monstre). */
  speed: number;
  /** true si l'unité a déjà agi ce tour (grisé dans la file). */
  acted: boolean;
}

/** État complet du combat pour le front. */
export interface CombatStateView {
  units: CombatUnitView[];
  gridSize: number;
  turn: number;
  result: "victory" | "defeat" | "fled" | "ongoing";
  /** Id de l'unité dont c'est le tour (héros contrôlé par le joueur), ou null. */
  currentUnitId: string | null;
  /** Actions disponibles pour l'unité courante (null si pas de tour joueur). */
  actions: ActionsView | null;
  /** File d'ordre des actions du tour courant (héros + ennemis, par vitesse). */
  actionOrder: ActionOrderEntry[];
  /** true si le combat est en phase de placement (le joueur doit positionner
   *  ses héros sur les 2 lignes du bas avant de valider). */
  placement: boolean;
  /** Journal du combat (dernières entrées). */
  log: string[];
  /** Métadonnées de la dernière action exécutée (pour l'animation front :
   *  potion, sort, compétence, attaque de zone). `seq` croît à chaque action
   *  pour que le front détecte un changement même si deux actions identiques
   *  se suivent. */
  lastAction: {
    actorId: string;
    targetId: string | null;
    targetIds: string[];
    kind: "attack" | "spell" | "skill" | "item" | "combo";
    name?: string;
    /** Élément du sort (animation projectile front). */
    element?: string;
    seq: number;
  } | null;
}

/** Session de combat en mémoire. */
interface CombatSession {
  battle: BattleManager;
  sessionKey: string;
  exploration: DungeonSession;
  /**
   * **Budget de déplacement** restant ce tour (nombre de cases). Le héros peut
   * se déplacer de 1 case par clic, avant ET/OU après son action, tant que le
   * budget n'est pas épuisé. Réinitialisé à `getMovementRange()` à chaque tour
   * de héros (1 par défaut, 2 pour le Voleur, Dextérité pour le Moine Maître).
   */
  moveBudget: number;
  /** Id de l'unité à qui `moveBudget` s'applique (pour réinitialiser au changement de tour). */
  moveBudgetFor?: string;
  /** Le héros courant a-t-il déjà agi ce tour ? (1 action par tour.) */
  hasActed: boolean;
  /**
   * Clé du tour courant (`turn:actionIndex`) pour détecter un **nouveau tour**
   * et réinitialiser le budget de déplacement / le flag d'action du héros.
   */
  turnKey?: string;
  /** Phase de placement initial : tant que false, le joueur peut repositionner
   *  ses héros sur les 2 lignes du bas avant le début du combat. */
  placementDone: boolean;
  /** Montées de niveau **reportées** (stat à choisir par le joueur) — remplies
   *  par `applyEnd` en cas de victoire avec montée, consommées par
   *  `submitStatChoices`. Une entrée = une montée = un +1 stat à choisir. */
  pendingLevelUps?: PendingLevelUpView[];
  /**
   * La fin de combat a-t-elle déjà été appliquée ? En mode multi, chaque front
   * envoie `combat:end` → `applyEnd` est appelé une fois par joueur. Ce flag
   * rend `applyEnd` idempotent : le butin / la fin ne s'appliquent qu'une fois
   * (sinon l'or/XP serait distribué N fois et les logs émis N fois).
   */
  endApplied?: boolean;
}

/** Évolution de classe proposée au front (fenêtre d'évolution). */
export interface EvolutionView {
  name: string;
  /** Passif accordé par l'évolution (affiché en tooltip / badge). */
  specialAbility: string;
  /** Description de l'orientation de la classe. */
  description: string;
  /** Bonus de stats accordés par l'évolution. */
  bonuses: {
    strength: number; dexterity: number; endurance: number;
    mana: number; intelligence: number; perception: number; charisma: number;
  };
  /** Bonus d'AP maximum (ex. Samouraï : +2). */
  apBonus?: number;
  /** Compétences débloquées par l'évolution (avec leur niveau). */
  skills: { level: number; name: string; description: string }[];
  /** Sorts débloqués par l'évolution (avec leur niveau). */
  spells: { level: number; name: string }[];
}

/** Montée de niveau reportée, vue pour le front (écran de choix de stat). */
/**
 * Montée de niveau reportée, vue pour le front (écran de choix de stat).
 * **Une entrée par personnage** (les montées multiples sont fusionnées) :
 * `statPoints` = le nombre de points de stat à répartir (1 par montée).
 */
export interface PendingLevelUpView {
  characterId: string;
  name: string;
  /** Niveau final du personnage (après les montées). */
  level: number;
  /** Nombre de **points de stat à répartir** (1 par montée de niveau). */
  statPoints: number;
  /** Compétences débloquées par les montées en attente. */
  newSkills?: string[];
  /** Sorts débloqués par les montées en attente. */
  newSpells?: string[];
  /** Évolutions de classe **disponibles** (niveau d'évolution atteint, pas
   *  encore évolué) : le front propose le choix d'évolution. */
  evolutions?: EvolutionView[];
  /** true si le joueur doit choisir une **évolution** (obligatoire). */
  evolution?: boolean;
}

/**
 * Gère une **session de combat interactive** (temps réel, pilotée par le
 * joueur) liée à une session d'exploration.
 *
 * Contrairement à `CombatService.runCombat` (mode automatique, IA vs IA), ce
 * service pilote le combat **acteur par acteur** : les ennemis sont exécutés
 * par l'IA, les héros attendent l'input du joueur (déplacement + action).
 *
 * Cycle de vie :
 *  1. `startCombat` : une rencontre se déclenche → on construit le plateau
 *     (équipe en bas, ennemis en haut) et on avance jusqu'au 1er héros.
 *  2. `move` / `act` / `endTurn` / `flee` : le joueur pilote son héros.
 *  3. Quand le combat est terminé, `applyEnd` distribue le butin (victoire) ou
 *     gère la défaite, persiste l'équipe et retourne l'état d'exploration.
 */
export class CombatSessionService {
  private static sessions: Map<string, CombatSession> = new Map();

  /** La session de combat est-elle active pour cette clé ? */
  static isActive(sessionKey: string): boolean {
    return this.sessions.has(sessionKey);
  }

  /**
   * Démarre un combat à partir d'une rencontre.
   *
   * Place l'équipe en bas du plateau (lignes 6-7) et les ennemis en haut
   * (lignes 0-3, aléatoire). Le combat **ne démarre pas** immédiatement :
   * on entre en **phase de placement** où le joueur peut repositionner ses
   * héros sur les 2 lignes du bas. Quand il valide (`confirmPlacement`), le
   * combat avance jusqu'au premier héros.
   *
   * @returns l'état sérialisé du combat (en phase de placement).
   */
  static startCombat(
    sessionKey: string,
    exploration: DungeonSession,
    encounter: Encounter
  ): CombatStateView {
    // On nettoie une éventuelle session précédente. Les points de stat non
    // alloués sont **persistés sur les personnages** (`pendingStatPoints`) :
    // si le joueur enchaîne un combat sans passer par l'écran de choix, ils ne
    // sont pas perdus (la fenêtre se réaffichera après le combat suivant).
    this.sessions.delete(sessionKey);

    const units: Unit[] = [];

    // Héros vivants en bas du plateau (lignes 6-7).
    const aliveHeroes = exploration.party.getAliveMembers();
    aliveHeroes.forEach((hero, i) => {
      hero.position = { row: 6 + Math.floor(i / 4), col: i % 4 };
      // Chaque combat démarre avec l'AP **pleine** (le livret : 10 AP au
      // départ). L'AP n'est pas portée d'un combat à l'autre.
      if (hero instanceof Character) hero.currentAp = hero.maxAp;
      units.push(hero);
    });

    // Ennemis en haut du plateau (lignes 0-3), répartis aléatoirement.
    encounter.enemies.forEach((monster, i) => {
      monster.position = {
        row: Math.floor(Math.random() * 4), // rows 0-3
        col: (i * 2 + Math.floor(Math.random() * 2)) % GRID_SIZE,
      };
      units.push(monster);
    });

    const battle = new BattleManager(units);
    // Pas de stepToPlayer ici : on attend la validation du placement.

    const session: CombatSession = {
      battle,
      sessionKey,
      exploration,
      moveBudget: 0,
      hasActed: false,
      placementDone: false,
    };
    this.sessions.set(sessionKey, session);
    // Persiste le snapshot (reconnexion) : le combat existe, même en placement.
    this.persistCombatSnapshot(session);

    return this.serialize(battle, session);
  }

  /**
   * Démarre un **combat de démon de zone** (Phase B) : l'équipe en bas, le
   * démon seul en haut. Même mécanique que `startCombat` (placement, tour par
   * tour) mais l'ennemi est un `Demon` (pas de PV : il s'épuise en perdant de
   * l'endurance, cf. `Demon.isDead`).
   *
   * @param demonName nom exact du démon (cf. `demons_data.json`).
   * @returns l'état sérialisé du combat (en phase de placement).
   */
  static startDemonCombat(
    sessionKey: string,
    exploration: DungeonSession,
    demonName: string
  ): CombatStateView {
    // On nettoie une éventuelle session précédente. Les points de stat non
    // alloués sont persistés sur les personnages (pas perdus, cf. startCombat).
    this.sessions.delete(sessionKey);

    const units: Unit[] = [];

    // Héros vivants en bas du plateau (lignes 6-7).
    const aliveHeroes = exploration.party.getAliveMembers();
    aliveHeroes.forEach((hero, i) => {
      hero.position = { row: 6 + Math.floor(i / 4), col: i % 4 };
      if (hero instanceof Character) hero.currentAp = hero.maxAp;
      units.push(hero);
    });

    // Le démon seul, en haut du plateau (ligne 1, centré).
    const demon = new Demon(demonName, "Enemy", { row: 1, col: 3 });
    units.push(demon);

    const battle = new BattleManager(units);

    const session: CombatSession = {
      battle,
      sessionKey,
      exploration,
      moveBudget: 0,
      hasActed: false,
      placementDone: false,
    };
    this.sessions.set(sessionKey, session);
    // Persiste le snapshot (reconnexion) : le combat existe, même en placement.
    this.persistCombatSnapshot(session);

    return this.serialize(battle, session);
  }

  /**
   * Repositionne un héros pendant la phase de placement (lignes 6-7 uniquement,
   * case libre).
   * @returns l'état sérialisé du combat.
   */
  static placeHero(sessionKey: string, unitId: string, position: Position): CombatStateView {
    const session = this.require(sessionKey);
    if (session.placementDone) throw new Error("Le placement est déjà terminé.");
    const { battle } = session;
    const unit = battle.combatState.units.find((u) => u.id === unitId);
    if (!unit || unit.type !== "Hero") throw new Error("Unité invalide.");
    // Limité aux 2 lignes du bas (rows 6-7).
    if (position.row < GRID_SIZE - 2 || position.row >= GRID_SIZE) {
      throw new Error("Vous ne pouvez vous placer que sur les deux dernières lignes.");
    }
    if (position.col < 0 || position.col >= GRID_SIZE) {
      throw new Error("Position hors du plateau.");
    }
    const occupant = battle.combatState.units.find(
      (u) => u !== unit && u.position.row === position.row && u.position.col === position.col
    );
    if (occupant) throw new Error(`La case est occupée par ${occupant.name}.`);
    unit.position = { ...position };
    return this.serialize(battle, session);
  }

  /**
   * Valide le placement et démarre réellement le combat (avance les IA jusqu'au
   * premier héros).
   * @returns l'état sérialisé du combat.
   */
  static confirmPlacement(sessionKey: string): CombatStateView {
    const session = this.require(sessionKey);
    if (session.placementDone) return this.serialize(session.battle, session);
    session.placementDone = true;
    // On avance jusqu'au premier acteur « interactif » (héros → tour joueur,
    // ennemi → le front le pilotera via `aiStep`, un tour à la fois).
    session.battle.advanceAfterPlayerTurn();
    // Réinitialise le budget de déplacement / le flag d'action du héros courant.
    this.syncTurnState(session);
    return this.serialize(session.battle, session);
  }

  /**
   * Déplace le héros courant de **jusqu'à `moveBudget` cases** (Chebyshev). Le
   * héros peut faire tout son déplacement d'un coup (ex. le Voleur : 2 cases)
   * ou le **splitter** en plusieurs déplacements (1 avant + 1 après l'action).
   * Le budget est décrémenté de la distance parcourue.
   * @returns l'état sérialisé du combat.
   */
  static move(sessionKey: string, unitId: string, position: Position): CombatStateView {
    const session = this.requireStarted(sessionKey);
    this.syncTurnState(session);
    const { battle } = session;
    const unit = battle.combatState.units.find((u) => u.id === unitId);
    if (!unit || unit.type !== "Hero") throw new Error("Unité invalide.");
    if (session.moveBudgetFor !== unit.id) throw new Error("Ce n'est pas le tour de ce héros.");
    if (session.moveBudget <= 0) {
      throw new Error("Vous avez déjà utilisé tout votre déplacement ce tour.");
    }
    // Distance de Chebyshev (la diagonale compte pour 1 case) : on autorise
    // jusqu'au budget restant d'un coup, ou moins (split).
    const dist = Math.max(
      Math.abs(position.row - unit.position.row),
      Math.abs(position.col - unit.position.col)
    );
    if (dist < 1) throw new Error("Vous ne pouvez pas vous déplacer sur votre case.");
    if (dist > session.moveBudget) {
      throw new Error(`Trop loin : il vous reste ${session.moveBudget} case(s) de déplacement ce tour.`);
    }

    const msg = battle.playerMove(unitId, position);
    if (msg.includes("occupée") || msg.includes("hors du plateau") || msg.includes("KO")) {
      throw new Error(msg);
    }
    session.moveBudget -= dist;
    // Fin de tour auto si le héros a agi ET épuisé son déplacement.
    this.maybeAutoEndTurn(session);
    return this.serialize(battle, session);
  }

  /**
   * Exécute l'action du héros courant **sans terminer son tour** (fin de tour
   * manuelle). Le héros peut encore se déplacer (budget de cases) puis cliquer
   * « Fin de tour ». Le tour se termine automatiquement seulement s'il a agi
   * ET épuisé son déplacement.
   * @returns l'état sérialisé du combat.
   */
  static act(
    sessionKey: string,
    unitId: string,
    action: "attack" | "spell" | "skill" | "item" | "combo" | "summonEon",
    targetId: string | null,
    extra: { spell?: { name: string }; skill?: { name: string }; item?: any; combo?: string[]; eon?: { name: string }; position?: { row: number; col: number } } = {}
  ): CombatStateView {
    const session = this.requireStarted(sessionKey);
    this.syncTurnState(session);
    const { battle } = session;
    const unit = battle.combatState.units.find((u) => u.id === unitId);

    // **Eon** : plusieurs compétences par tour (limitées par les PT) → pas de
    // blocage `hasActed` (l'Eon enchaîne tant qu'il a des PT). Les autres
    // unités restent limitées à 1 action/tour.
    const isEon = unit instanceof Eon;
    if (!isEon && session.hasActed) throw new Error("Vous avez déjà agi ce tour.");

    // **Invocation d'Eon** (choix du joueur) : l'Invocateur invoque l'Eon
    // choisi à sa place. Consomme le tour de l'Invocateur ; l'Eon agit ensuite
    // à son propre tour (l'ordre d'action est reconstruit au tour suivant).
    if (action === "summonEon") {
      if (!extra.eon?.name) throw new Error("Aucun Eon spécifié.");
      const logs = battle.summonEon(unit as Character, extra.eon.name);
      battle.combatState.pushLogMany(logs);
      // L'invocation **consomme le tour** de l'Invocateur : on termine son
      // tour (avance le combat). L'Eon, ajouté au plateau, n'est pas dans
      // l'ordre d'action du tour courant → il agira au **tour suivant**.
      battle.playerEndTurn(unitId);
      this.syncTurnState(session);
      return this.serialize(battle, session);
    }

    // Résout l'objet en **instance** depuis le **sac commun**. Le front envoie
    // `extra.item` comme objet sérialisé `{ id, name }` (pas une instance) :
    // on le retrouve par son id dans le sac pour que `useItem` (qui teste
    // `instanceof Consumable`) fonctionne. `targetId` est l'id de la **cible**,
    // pas celui de l'objet. Les objets sont dans `party.bag` (les sacs
    // individuels sont vidés par `migrateMemberBags`).
    if (action === "item") {
      const itemId = extra.item?.id ?? targetId;
      const item = session.exploration.party.bag.find((it) => it.id === itemId);
      if (item) extra.item = item;
    }

    // **Contrôle mental (moveEnemy)** : le front envoie `extra.position`
    // (case de destination choisie par le joueur). On valide la distance
    // (Chebyshev ≤ Intelligence) et on déplace l'ennemi AVANT d'exécuter
    // la formule (qui loggue le résultat).
    if (action === "skill" && extra.skill?.name && targetId) {
      const skill = unit instanceof Character
        ? unit.getAvailableAbilities().find((s) => s.name === extra.skill!.name)
        : undefined;
      if (skill?.moveEnemy) {
        const target = battle.combatState.units.find((u) => u.id === targetId);
        if (!target) throw new Error("Cible introuvable.");
        const pos = extra.position as { row: number; col: number } | undefined;
        if (!pos) throw new Error("Position de destination requise.");
        const dist = Math.max(
          Math.abs(pos.row - target.position.row),
          Math.abs(pos.col - target.position.col)
        );
        const maxDist = unit instanceof Character ? unit.stats.intelligence : 1;
        if (dist < 1) throw new Error("La destination doit être différente de la position actuelle.");
        if (dist > maxDist) throw new Error(`Trop loin : maximum ${maxDist} case(s).`);
        if (pos.row < 0 || pos.row >= 8 || pos.col < 0 || pos.col >= 8) throw new Error("Position hors du plateau.");
        const occupant = battle.combatState.units.find(
          (u) => u !== target && u.position.row === pos.row && u.position.col === pos.col
        );
        if (occupant) throw new Error(`La case est occupée par ${occupant.name}.`);
        target.position = { row: pos.row, col: pos.col };
      }
    }

    // **Fin de tour manuelle** : l'action ne termine plus le tour (le héros
    // peut encore se déplacer). La fin de combat est quand même détectée
    // (`performAction` appelle `checkEnd`).
    battle.playerActNoEnd(unitId, action, targetId, extra);
    if (!isEon) session.hasActed = true;
    // L'objet consommé est retiré du **sac commun** : `Character.consumeItem`
    // opère sur le sac individuel (vide ici). Le front ne permet de cibler que
    // des cibles valides → l'objet est bien consommé.
    if (action === "item" && extra.item?.id) {
      const idx = session.exploration.party.bag.findIndex((it) => it.id === extra.item.id);
      if (idx !== -1) session.exploration.party.bag.splice(idx, 1);
    }
    // **Eon** : si l'invocation s'est terminée (PT épuisés), on termine le tour
    // de l'Eon → `cleanupFinishedInvocations` renvoie l'Eon et démasque
    // l'Invocateur. Sinon, l'Eon peut enchaîner (fin de tour manuelle).
    if (isEon && unit.isDead()) {
      battle.playerEndTurn(unitId);
      this.syncTurnState(session);
      return this.serialize(battle, session);
    }
    // Fin de tour auto si le héros a agi ET épuisé son déplacement.
    this.maybeAutoEndTurn(session);
    return this.serialize(battle, session);
  }

  /**
   * Termine le tour du héros courant (fin de tour manuelle), puis avance le
   * combat vers le prochain acteur.
   * @returns l'état sérialisé du combat.
   */
  static endTurn(sessionKey: string, unitId: string): CombatStateView {
    const session = this.requireStarted(sessionKey);
    this.syncTurnState(session);
    const { battle } = session;
    battle.playerEndTurn(unitId);
    // Le tour a avancé → réinitialise l'état du prochain héros (s'il y en a un).
    this.syncTurnState(session);
    return this.serialize(battle, session);
  }

  /**
   * Exécute **un seul** tour d'acteur piloté par l'IA (ennemi / invocation),
   * puis renvoie l'état. Le front appelle cette méthode en boucle (avec un
   * délai pour l'animation) tant que l'acteur courant est un ennemi ; dès que
   * c'est un héros, il s'arrête et rend la main au joueur. C'est ce qui permet
   * de voir les ennemis agir **un par un** au lieu de tout en même temps.
   *
   * @returns l'état sérialisé du combat.
   */
  static aiStep(sessionKey: string): CombatStateView {
    const session = this.requireStarted(sessionKey);
    const { battle } = session;
    battle.stepOneAiTurn();
    // Un tour de héros peut avoir démarré → réinitialise son budget de
    // déplacement / son flag d'action.
    this.syncTurnState(session);
    return this.serialize(battle, session);
  }

  /**
   * Tente la fuite (décision commune de l'escouade).
   * @returns l'état sérialisé du combat.
   */
  static flee(sessionKey: string): CombatStateView {
    const session = this.require(sessionKey);
    const { battle } = session;
    battle.attemptFlee();
    return this.serialize(battle, session);
  }

  /**
   * Renvoie l'état sérialisé du combat courant.
   */
  static getState(sessionKey: string): CombatStateView {
    const session = this.require(sessionKey);
    return this.serialize(session.battle, session);
  }

  /**
   * Fusionne les montées reportées **par personnage** et **persiste** les
   * points de stat non alloués sur les personnages (en base, via
   * `pendingStatPoints` / `pendingEvolution`).
   *
   * - Une entrée par personnage (les montées multiples sont regroupées).
   * - `statPoints` = nombre de points à répartir (1 par montée, moins 1 si le
   *   perso doit choisir une évolution — le niveau d'évolution ne donne pas de
   *   point de stat).
   * - Les points sont persistés sur le personnage pour qu'un bug / redémarrage
   *   ne les fasse jamais perdre (la fenêtre se réaffiche tant que > 0).
   */
  private static persistPendingLevelUps(
    party: Party,
    pending: { character: Character; stat: keyof import("../../classes/Types").Statistics | null; level?: number }[],
    skillsBefore: Map<string, Set<string>>,
    spellsBefore: Map<string, Set<string>>
  ): PendingLevelUpView[] {
    // Regrouper les montées par personnage (compter le nombre de montées).
    const countByChar = new Map<string, number>();
    for (const lu of pending) {
      countByChar.set(lu.character.id, (countByChar.get(lu.character.id) ?? 0) + 1);
    }
    const views: PendingLevelUpView[] = [];
    for (const [charId, count] of countByChar) {
      const c = party.members.find((m) => m.id === charId);
      if (!c) continue;
      // Nouvelles capacités débloquées (diff avant/après la montée).
      const beforeSkills = skillsBefore.get(c.id) ?? new Set<string>();
      const beforeSpells = spellsBefore.get(c.id) ?? new Set<string>();
      const newSkills = c.job.getAvailableAbilities().map((s) => s.name).filter((n) => !beforeSkills.has(n));
      const newSpells = c.job.getAvailableSpells().filter((n) => !beforeSpells.has(n));
      // Évolutions disponibles (niveau d'évolution atteint, pas encore évolué).
      const evolutions: EvolutionView[] = c.availableEvolutions().map((e) => ({
        name: e.name,
        specialAbility: e.specialAbility,
        description: e.description,
        bonuses: e.bonuses,
        ...(e.apBonus ? { apBonus: e.apBonus } : {}),
        skills: e.skills.map((s) => ({ level: s.level, name: s.skill.name, description: s.skill.description })),
        spells: e.spells.map((s) => ({ level: s.level, name: s.spell })),
      }));
      const hasEvolution = evolutions.length > 0;
      // Le niveau d'évolution ne donne pas de point de stat : on retire 1 point
      // si le perso doit choisir une évolution.
      const statPoints = Math.max(0, count - (hasEvolution ? 1 : 0));
      // **Persistance** : les points non alloués sont stockés sur le personnage
      // (en base) pour survivre à un bug / redémarrage.
      c.pendingStatPoints += statPoints;
      if (hasEvolution) c.pendingEvolution = true;
      c.pendingNewSkills = Array.from(new Set([...c.pendingNewSkills, ...newSkills]));
      c.pendingNewSpells = Array.from(new Set([...c.pendingNewSpells, ...newSpells]));
      views.push({
        characterId: c.id,
        name: c.name,
        level: c.characterLevel,
        statPoints,
        ...(newSkills.length > 0 ? { newSkills } : {}),
        ...(newSpells.length > 0 ? { newSpells } : {}),
        ...(evolutions.length > 0 ? { evolutions } : {}),
        ...(hasEvolution ? { evolution: true } : {}),
      });
    }
    return views;
  }

  /**
   * Construit la vue des montées en attente **depuis les personnages** (points
   * persistés). Utilisé à la reconnexion pour réafficher la fenêtre tant que
   * des points / une évolution restent à choisir.
   */
  static buildPendingLevelUpsFromParty(party: Party): PendingLevelUpView[] {
    const views: PendingLevelUpView[] = [];
    for (const c of party.members) {
      if (c.pendingStatPoints <= 0 && !c.pendingEvolution) continue;
      const evolutions: EvolutionView[] = c.availableEvolutions().map((e) => ({
        name: e.name,
        specialAbility: e.specialAbility,
        description: e.description,
        bonuses: e.bonuses,
        ...(e.apBonus ? { apBonus: e.apBonus } : {}),
        skills: e.skills.map((s) => ({ level: s.level, name: s.skill.name, description: s.skill.description })),
        spells: e.spells.map((s) => ({ level: s.level, name: s.spell })),
      }));
      views.push({
        characterId: c.id,
        name: c.name,
        level: c.characterLevel,
        statPoints: c.pendingStatPoints,
        ...(c.pendingNewSkills.length > 0 ? { newSkills: c.pendingNewSkills } : {}),
        ...(c.pendingNewSpells.length > 0 ? { newSpells: c.pendingNewSpells } : {}),
        ...(evolutions.length > 0 ? { evolutions } : {}),
        ...(c.pendingEvolution ? { evolution: true } : {}),
      });
    }
    return views;
  }

  /**
   * Applique la fin du combat (butin / défaite), persiste l'équipe et supprime
   * la session de combat.
   *
   * @returns l'état d'exploration mis à jour (pour que le front reprenne le
   *          déplacement) + les logs de fin.
   */
  static async applyEnd(sessionKey: string): Promise<{ state: any; logs: string[]; exited?: boolean; pendingLevelUps?: PendingLevelUpView[]; gameOver?: GameOverRecap }> {
    const session = this.sessions.get(sessionKey);
    if (!session) throw new Error("Aucun combat en cours.");
    // **Idempotence** : en mode multi, chaque front envoie `combat:end` →
    // `applyEnd` est appelé une fois par joueur. On n'applique le butin / la
    // fin qu'une seule fois (sinon l'or/XP serait distribué N fois et les logs
    // émis N fois). Les appels suivants renvoient un résultat vide.
    if (session.endApplied) return { state: null, logs: [], exited: false };
    session.endApplied = true;
    const { battle, exploration } = session;
    const result = battle.result;
    const logs: string[] = [];
    let exited = false;
    let pendingLevelUps: PendingLevelUpView[] | undefined;
    let gameOver: GameOverRecap | undefined;

    if (result === "victory") {
      // Butin : gold + XP partagés entre les survivants. Le choix de la stat
      // de montée de niveau est **reporté** (deferStats) : le front affiche un
      // écran de choix après le combat, puis `submitStatChoices` applique.
      // Un combat de **démon** n'a pas de butin or/XP (le « butin » est le
      // pacte, géré plus bas) : on ne distribue que s'il y a des monstres.
      const survivors = battle.combatState.aliveHeroes.filter(
        (u) => u instanceof Character
      ) as Character[];
      const defeated = battle.combatState.enemies.filter(
        (u) => u instanceof Monster && u.isDead()
      ) as Monster[];
      // Message de victoire : loggé ici (logs de fin de combat) pour que le
      // front l'affiche avec le style « loot » (comme les lignes de butin).
      logs.push("🏆 Victoire ! Tous les ennemis ont été vaincus.");
      if (defeated.length > 0) {
        // Compétences/sorts disponibles **avant** la montée de niveau : on en
        // fait la différence après pour détecter ce que le personnage a appris
        // (affiché dans l'écran de choix de stat).
        const skillsBefore = new Map(
          survivors.map((c) => [c.id, new Set(c.job.getAvailableAbilities().map((s) => s.name))])
        );
        const spellsBefore = new Map(
          survivors.map((c) => [c.id, new Set(c.job.getAvailableSpells())])
        );
        const loot = LootEngine.distributeLoot(survivors, defeated, () => "strength", "easy", true);
        logs.push(...loot.logs);
        // L'or gagné est d'abord sur les personnages : on le migre dans le pot
        // commun pour que l'interface (qui affiche `party.gold`) soit à jour
        // immédiatement, sans attendre la sortie du donjon.
        exploration.party.consolidateGold();
        // Marque les monstres comme vus (bestiaire).
        defeated.forEach((m) => exploration.party.markMonsterSeen(m.name));
        // Quêtes de chasse : tracke les kills + distribue les paliers d'XP.
        // Les montées de palier sont **reportées** (comme le butin) : elles
        // rejoignent `pendingLevelUps` pour l'écran de choix de stat.
        const hunt = HuntQuestService.recordKills(exploration.party, defeated);
        logs.push(...hunt.logs);
        // Montées reportées (stat = null) → à choisir par le joueur.
        // Butin de combat + paliers de quête de chasse (les deux reportés).
        // **Fusion par personnage** : les montées multiples d'un même perso sont
        // regroupées en une seule entrée (compteur de points), et les points
        // sont **persistés sur le personnage** (en base) pour qu'un bug /
        // redémarrage ne les fasse jamais perdre.
        const pending = [...loot.levelUps, ...hunt.levelUps].filter((lu) => lu.stat === null);
        if (pending.length > 0) {
          pendingLevelUps = this.persistPendingLevelUps(exploration.party, pending, skillsBefore, spellsBefore);
          // On **conserve** la session : `submitStatChoices` appliquera les
          // stats choisies. (Le front a un délai de sécurité : sans réponse,
          // les stats sont appliquées par défaut.)
          session.pendingLevelUps = pendingLevelUps;
        }
      }

      // **Démon de zone vaincu** (Phase B) : le « butin » d'un démon n'est pas
      // de l'or/XP mais son **pacte**. On marque le démon vaincu (il ne se
      // re-détecte plus dans la session), on signale la quête (`defeat`), et
      // un Démoniste avec un slot libre récupère le pacte (`recruit`).
      const defeatedDemons = battle.combatState.enemies.filter(
        (u) => u instanceof Demon && u.isDead()
      ) as Demon[];
      for (const demon of defeatedDemons) {
        if (!exploration.defeatedDemonsThisZone.includes(demon.name)) {
          exploration.defeatedDemonsThisZone.push(demon.name);
        }
        logs.push(`${demon.name} est vaincu !`);
        // Quêtes : le démon est vaincu (étapes `defeat` — ex. quête 2 : Adrammelech).
        QuestService.onDefeat(exploration.questSystem, demon.name);
        // Récupération du pacte : un Démoniste avec un slot libre.
        const demonist = exploration.party.members.find(
          (c) => c.job instanceof BlackMage && c.job.name === "Démoniste"
        ) as Character | undefined;
        if (demonist) {
          const bm = demonist.job as BlackMage;
          if (bm.canRecruit()) {
            logs.push(...bm.recruitDemon(demon.name));
            // Quêtes : signale le recrutement du démon (étapes `recruit`).
            QuestService.onRecruit(exploration.questSystem, demon.name);
          } else {
            logs.push(`Aucun pacte libre : le pacte de ${demon.name} est perdu.`);
          }
        } else {
          logs.push(`Aucun Démoniste dans l'équipe : le pacte de ${demon.name} est perdu.`);
        }
      }
    } else if (result === "defeat") {
      // **Défaite (wipe)** : toute l'équipe est KO. Logique à 3 paliers :
      //  1. Or ≥ 200 × nb de morts → on déduit, on ranime **tous** à la
      //     moitié des PV max (comme le sanctuaire).
      //  2. Or ≥ 200 mais < total → on ranime autant que l'or permet
      //     (200 chacun, à la moitié des PV max), le reste reste à 0 PV
      //     (à ranimer au sanctuaire en ville).
      //  3. Or < 200 (personne ne peut être ranimé) :
      //     - **easy** : seul le dernier à mourir revient à 1 PV.
      //     - **hard** : game over → partie supprimée + écran de récap.
      const difficulty = exploration.difficulty ?? "easy";
      const dead = exploration.party.members.filter((m) => m.isDead());
      const SANCTUARY_COST = 200;
      const totalCost = dead.length * SANCTUARY_COST;
      let revived: string[] = [];

      if (exploration.party.gold >= totalCost) {
        // Cas 1 : assez d'or pour tout le monde.
        exploration.party.gold -= totalCost;
        dead.forEach((m) => {
          m.currentHp = Math.floor(m.maxHp / 2);
          revived.push(m.name);
        });
        logs.push(`💰 ${totalCost} or dépensés pour ranimer toute l'équipe.`);
      } else {
        // Cas 2 : on ranime autant que l'or permet (200 chacun).
        for (const m of dead) {
          if (exploration.party.gold >= SANCTUARY_COST) {
            exploration.party.gold -= SANCTUARY_COST;
            m.currentHp = Math.floor(m.maxHp / 2);
            revived.push(m.name);
          }
        }
        if (revived.length > 0) {
          logs.push(`💰 ${revived.length} allié(s) ranimé(s) avec l'or disponible.`);
        }
      }

      const stillDead = exploration.party.members.filter((m) => m.isDead());
      const lastDeath = battle.combatState.lastHeroDeath;
      const lastTurnLog = this.extractLastTurnLog(battle.combatState.log);
      const hub = exploration.hubId ? await WorldService.getHubById(exploration.hubId, exploration.worldSeed) : null;
      const hubName = hub?.name;

      if (difficulty === "hard" && stillDead.length > 0) {
        // Cas 3 + hard : **game over**. On renvoie le récap ; le socket
        // supprime la room et diffuse l'écran à tous les membres.
        gameOver = {
          mode: "hard",
          heroName: lastDeath?.heroName ?? stillDead[stillDead.length - 1].name,
          heroJob: lastDeath?.heroJob ?? "",
          killerName: lastDeath?.killerName ?? "",
          lastTurnLog,
        };
        logs.push("💀 Game over… L'équipe est anéantie.");
        // On ne sort pas du donjon normalement : le front bascule sur
        // l'écran de récap (la room sera supprimée par le socket).
        return { state: null, logs, exited: true, gameOver };
      }

      if (difficulty === "easy") {
        // **Wipe survivable** (mode facile) : à chaque défaite, on affiche
        // l'écran « Vous avez péri » (dernier héros tombé + tueur + dernier
        // tour). L'équipe est ramenée en ville ; le joueur paie le sanctuaire
        // pour les morts restants.
        const lastHero = lastDeath
          ? exploration.party.members.find((m) => m.id === lastDeath.heroId)
          : stillDead[stillDead.length - 1];
        if (stillDead.length > 0 && lastHero) {
          // Seul le dernier à mourir revient à 1 PV (les autres restent à
          // 0 PV, à ranimer au sanctuaire en ville).
          lastHero.currentHp = 1;
          logs.push(`💀 Défaite… ${lastHero.name} revient à 1 PV. L'équipe est ramenée à ${hubName ?? "la dernière ville"}.`);
        } else {
          logs.push(`💀 Défaite… L'équipe est ramenée à ${hubName ?? "la dernière ville"}.`);
        }
        // Coût **réel restant** au sanctuaire : les membres encore à 0 PV
        // (après ranimation par l'or + dernier héros revenu à 1 PV) × 200.
        // Les morts déjà ranimés par l'or (à moitié PV) ne coûtent plus rien.
        const remainingDead = exploration.party.members.filter((m) => m.isDead()).length;
        gameOver = {
          mode: "easy",
          heroName: lastDeath?.heroName ?? lastHero?.name ?? "",
          heroJob: lastDeath?.heroJob ?? "",
          killerName: lastDeath?.killerName ?? "",
          lastTurnLog,
          hubName,
          reviveCost: remainingDead * SANCTUARY_COST,
        };
      } else {
        // hard + stillDead vide : l'or a tout ranimé, pas de game over.
        logs.push("💀 Défaite… L'équipe est ramenée à la dernière ville.");
      }

      // Retour au hub d'origine (sortie du donjon) — sauf game over (retour
      // ci-dessus). Les membres restés à 0 PV seront ranimés au sanctuaire.
      exploration.currentNodeId = exploration.hubId ?? "";
      exploration.activeCampfire = undefined;
      exploration.activeChest = undefined;
      exited = true;
    } else if (result === "fled") {
      logs.push("💨 L'équipe s'est échappée du combat.");
    }

    // **Re-détection de la case** : si le combat s'est déclenché en marchant
    // sur un coffre / un feu / une échelle / une porte, l'événement de la case
    // doit être re-calculé à la fin du combat (sinon il faudrait se déplacer
    // d'une case et revenir). On ne le fait pas en cas de défaite (on sort du
    // donjon) ni si des stats sont à choisir (re-détecté dans submitStatChoices).
    // Migre les sacs individuels vers le sac commun (objets volés par le
    // Voleur, etc.) pour qu'ils soient visibles dans l'interface, quel que
    // soit le résultat du combat.
    exploration.party.migrateMemberBags();

    let finalState = ExplorationSessionService.serializeForCombat(exploration);
    if (result !== "defeat" && !pendingLevelUps) {
      const tileResult = await ExplorationSessionService.resolveTileEvents(
        exploration, exploration.party.position, sessionKey
      );
      logs.push(...(tileResult.logs ?? []));
      finalState = tileResult.state;
      if (tileResult.exited) exited = true;
    }

    // Persiste l'équipe (PV, or, XP mis à jour). En cas de défaite, la
    // position est le hub d'origine (sortie du donjon).
    await ExplorationSessionService.persistForCombat(exploration);

    // On supprime la session **sauf** s'il reste des stats à choisir.
    if (!pendingLevelUps) {
      this.clearCombatSnapshot(session);
      this.sessions.delete(sessionKey);
    }
    if (exited) ExplorationSessionService.deleteSession(sessionKey);
    return { state: finalState, logs, exited, pendingLevelUps, gameOver };
  }

  /**
   * Applique les stats choisies par le joueur pour les montées de niveau
   * reportées (voir `applyEnd`). Appelé par le front après l'écran de choix.
   *
   * @param choices Tableau de `{ characterId, stat }` (un par montée reportée).
   * @returns l'état d'exploration mis à jour + les logs.
   */
  /**
   * Applique les choix de stat / évolution du joueur. **Robuste à la
   * reconnexion** : les points non alloués sont persistés sur les personnages
   * (`pendingStatPoints` / `pendingEvolution`), donc on les consomme depuis les
   * personnages (pas depuis la session de combat, qui peut être perdue).
   *
   * @param choices Une entrée par personnage : `{ characterId, allocations
   *   (stat → nb de points), evolution? }`. Les allocations sont bornées par
   *   `pendingStatPoints` (on ne dépasse jamais les points disponibles).
   */
  static async submitStatChoices(sessionKey: string, choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[]): Promise<{ state: any; logs: string[]; exited?: boolean }> {
    // Récupérer la session d'exploration : session de combat en mémoire, sinon
    // session d'exploration en mémoire, sinon restauration (reconnexion).
    let exploration =
      this.sessions.get(sessionKey)?.exploration ??
      ExplorationSessionService.getSession(sessionKey);
    if (!exploration) {
      await ExplorationSessionService.ensureSession(sessionKey);
      exploration = ExplorationSessionService.getSession(sessionKey);
    }
    if (!exploration) throw new Error("Aucune session d'exploration.");

    const logs: string[] = [];
    for (const choice of choices) {
      const character = exploration.party.members.find((m) => m.id === choice.characterId);
      if (!character) continue;
      // Allouer les points de stat (borné par `pendingStatPoints` : on ne
      // dépasse jamais les points disponibles, et les points restants restent
      // persistés → la fenêtre se réaffiche si besoin).
      for (const [stat, n] of Object.entries(choice.allocations ?? {})) {
        for (let i = 0; i < (n ?? 0); i++) {
          if (character.pendingStatPoints > 0) {
            LootEngine.applyPendingStat(character, stat as keyof import("../../classes/Types").Statistics);
            character.pendingStatPoints--;
            logs.push(`${character.name} gagne +1 ${stat}.`);
          }
        }
      }
      // Choix d'évolution de classe (obligatoire si `pendingEvolution`).
      if (choice.evolution && character.pendingEvolution) {
        try {
          logs.push(...character.evolveTo(choice.evolution));
          character.pendingEvolution = false;
        } catch (err: any) {
          logs.push(`Évolution refusée : ${err?.message ?? "erreur inconnue"}`);
        }
      }
    }

    // **Re-détection de la case** (comme dans applyEnd) : le combat s'est
    // terminé après le choix des stats, l'événement de la case doit être
    // re-calculé (coffre / feu / échelle / porte).
    let finalState = ExplorationSessionService.serializeForCombat(exploration);
    let exited = false;
    const tileResult = await ExplorationSessionService.resolveTileEvents(
      exploration, exploration.party.position, sessionKey
    );
    logs.push(...(tileResult.logs ?? []));
    finalState = tileResult.state;
    if (tileResult.exited) exited = true;

    await ExplorationSessionService.persistForCombat(exploration);
    // Nettoyer la session de combat si elle existe (elle est conservée tant que
    // des stats restent à choisir).
    const combatSession = this.sessions.get(sessionKey);
    if (combatSession) {
      this.clearCombatSnapshot(combatSession);
      this.sessions.delete(sessionKey);
    }
    if (exited) ExplorationSessionService.deleteSession(sessionKey);
    return { state: finalState, logs, exited };
  }

  // ── Persistance du combat en cours (reconnexion / redémarrage) ──────────
  // Le combat est en mémoire (Map cléée par sessionKey). Si l'hôte recharge
  // PENDANT un combat, la session est perdue. On persiste un snapshot à
  // chaque action et on le restaure à la reconnexion (cf. `hub:join`).
  //
  // Les **héros** sont déjà persistés dans `exploration.party` (via
  // `persistForCombat`) : à la restauration, on mute leur état de combat
  // (position / PV / statut) sur les instances de la partie. Les **ennemis**
  // (monstres / démons / Eons) se reconstruisent via leurs constructeurs,
  // puis on réapplique leur état (PV, position, statut, cooldowns…).

  /** Snapshot sérialisable de la session de combat. */
  private static serializeCombatSnapshot(session: CombatSession): any {
    const state = session.battle.combatState;
    return {
      turn: state.turn,
      actionIndex: state.actionIndex,
      result: state.result,
      log: state.log.slice(-40),
      lastHeroDeath: state.lastHeroDeath,
      placementDone: session.placementDone,
      moveBudget: session.moveBudget,
      moveBudgetFor: session.moveBudgetFor,
      hasActed: session.hasActed,
      turnKey: session.turnKey,
      pendingLevelUps: session.pendingLevelUps ?? [],
      units: state.units.map((u) => ({
        kind: u instanceof Character ? "hero"
          : u instanceof Monster ? "monster"
          : u instanceof Demon ? "demon"
          : u instanceof Eon ? "eon"
          : "unknown",
        id: u.id,
        name: u.name,
        type: u.type,
        position: { ...u.position },
        currentHp: u.currentHp,
        maxHp: u.maxHp,
        status: u.status.map((s) => ({ ...s })),
        isReplaced: u.isReplaced,
        isTargeted: u.isTargeted,
        canAct: u.canAct,
        // Héros : AP/MP (mutés pendant le combat, non persistés dans la partie).
        currentAp: u instanceof Character ? u.currentAp : undefined,
        maxAp: u instanceof Character ? u.maxAp : undefined,
        currentMp: u instanceof Character ? u.currentMp : undefined,
        maxMp: u instanceof Character ? u.maxMp : undefined,
        // Monstre :
        zoneLevel: u instanceof Monster ? u.zoneLevel : undefined,
        turnCount: u instanceof Monster ? u.turnCount : undefined,
        cooldowns: u instanceof Monster ? Array.from(u.cooldowns.entries()) : undefined,
        // Démon :
        currentTurn: u instanceof Demon ? u.currentTurn : undefined,
        // Eon :
        eonName: u instanceof Eon ? u.name.split("/")[1] : undefined,
        currentTransePoint: u instanceof Eon ? u.currentTransePoint : undefined,
        invocationEnded: u instanceof Eon ? u.invocationEnded : undefined,
        hpAtTurnStart: u instanceof Eon ? u.hpAtTurnStart : undefined,
        // L'id de l'Eon est désormais unique (≠ id de l'invocateur) : on
        // stocke l'id de l'invocateur pour le retrouver à la restauration.
        summonerId: u instanceof Eon ? u.summoner?.id : undefined,
      })),
    };
  }

  /** Persiste le snapshot de combat en base (mode room uniquement). */
  private static persistCombatSnapshot(session: CombatSession): void {
    const storage = session.exploration.storage;
    if (storage.kind !== "room") return;
    // Fire-and-forget : les méthodes de combat sont synchres (le front attend
    // l'état immédiatement), la persistance ne doit pas bloquer la réponse.
    PartyRoomService.saveCombat(storage.roomId, this.serializeCombatSnapshot(session)).catch(() => {});
  }

  /** Efface le snapshot de combat (fin de combat). */
  private static clearCombatSnapshot(session: CombatSession): void {
    const storage = session.exploration.storage;
    if (storage.kind !== "room") return;
    PartyRoomService.clearCombat(storage.roomId).catch(() => {});
  }

  /**
   * Restaure une session de combat depuis un snapshot persisté. Reconstruit
   * le plateau (héros depuis `exploration.party`, ennemis via leurs
   * constructeurs), réapplique l'état (PV, position, statut, tour, budget),
   * et remet la session en mémoire.
   *
   * @returns la session restaurée, ou null si impossible (ex. partie perdue).
   */
  static async restoreCombat(sessionKey: string, snapshot: any): Promise<CombatSession | null> {
    try {
      const exploration = ExplorationSessionService.getSession(sessionKey);
      if (!exploration) return null;

      const units: Unit[] = [];
      for (const su of snapshot.units ?? []) {
        if (su.kind === "hero") {
          // Le héros est déjà dans la partie (persistée) : on mute son état.
          const hero = exploration.party.members.find((m) => m.id === su.id);
          if (!hero) continue;
          hero.position = { ...su.position };
          hero.currentHp = su.currentHp;
          hero.maxHp = su.maxHp;
          hero.status = (su.status ?? []).map((s: any) => ({ ...s }));
          hero.isReplaced = !!su.isReplaced;
          hero.isTargeted = !!su.isTargeted;
          hero.canAct = su.canAct ?? true;
          // AP/MP (mutés pendant le combat, non persistés dans la partie).
          if (su.currentAp !== undefined) hero.currentAp = su.currentAp;
          if (su.maxAp !== undefined) hero.maxAp = su.maxAp;
          if (su.currentMp !== undefined) hero.currentMp = su.currentMp;
          if (su.maxMp !== undefined) hero.maxMp = su.maxMp;
          units.push(hero);
        } else if (su.kind === "monster") {
          const m = new Monster(su.name, { ...su.position }, su.type, su.zoneLevel ?? 1);
          m.id = su.id;
          m.currentHp = su.currentHp;
          m.maxHp = su.maxHp;
          m.status = (su.status ?? []).map((s: any) => ({ ...s }));
          m.isReplaced = !!su.isReplaced;
          m.isTargeted = !!su.isTargeted;
          m.canAct = su.canAct ?? true;
          m.turnCount = su.turnCount ?? 0;
          m.cooldowns = new Map(su.cooldowns ?? []);
          units.push(m);
        } else if (su.kind === "demon") {
          const d = new Demon(su.name, su.type, { ...su.position });
          d.currentTurn = su.currentTurn ?? 0;
          d.status = (su.status ?? []).map((s: any) => ({ ...s }));
          d.isReplaced = !!su.isReplaced;
          d.isTargeted = !!su.isTargeted;
          d.canAct = su.canAct ?? true;
          units.push(d);
        } else if (su.kind === "eon") {
          // L'Eon est invoqué à la place de son invocateur. L'id de l'Eon est
          // désormais **unique** (≠ id de l'invocateur) : on retrouve
          // l'invocateur via `summonerId` (fallback `su.id` pour les anciens
          // snapshots où l'Eon partageait l'id de l'invocateur).
          const invoker = exploration.party.members.find(
            (m) => m.id === (su.summonerId ?? su.id)
          );
          if (!invoker) continue;
          const eon = new Eon(invoker, su.eonName ?? "");
          eon.id = su.id;
          eon.position = { ...su.position };
          eon.currentHp = su.currentHp;
          eon.maxHp = su.maxHp;
          eon.status = (su.status ?? []).map((s: any) => ({ ...s }));
          eon.currentTransePoint = su.currentTransePoint ?? 10;
          eon.invocationEnded = !!su.invocationEnded;
          eon.hpAtTurnStart = su.hpAtTurnStart ?? 0;
          eon.isReplaced = !!su.isReplaced;
          eon.isTargeted = !!su.isTargeted;
          eon.canAct = su.canAct ?? true;
          // L'invocateur est masqué (remplacé par l'Eon sur le plateau).
          invoker.isReplaced = true;
          eon.summoner = invoker;
          units.push(eon);
        }
      }
      if (units.length === 0) return null;

      const battle = new BattleManager(units);
      const state = battle.combatState;
      state.turn = snapshot.turn ?? 1;
      state.result = snapshot.result ?? "ongoing";
      state.log = snapshot.log ?? [];
      state.lastHeroDeath = snapshot.lastHeroDeath ?? null;
      // Reconstruit l'ordre d'action du tour courant (unités vivantes triées
      // par vitesse, monstres lents dupliqués en fin de file) **sans** pousser
      // de marqueur `--- Tour N ---` : le log restauré contient déjà le
      // marqueur du tour courant.
      state.actionOrder = state.computeActionOrder();
      state.actionIndex = snapshot.actionIndex ?? 0;

      const session: CombatSession = {
        battle,
        sessionKey,
        exploration,
        moveBudget: snapshot.moveBudget ?? 0,
        moveBudgetFor: snapshot.moveBudgetFor,
        hasActed: snapshot.hasActed ?? false,
        turnKey: snapshot.turnKey,
        placementDone: snapshot.placementDone ?? true,
        pendingLevelUps: snapshot.pendingLevelUps ?? [],
      };
      this.sessions.set(sessionKey, session);
      return session;
    } catch {
      return null;
    }
  }

  /**
   * Garantit qu'une session de combat existe en mémoire pour la room. Si elle
   * est déjà en mémoire, la renvoie. Sinon, tente de la restaurer depuis le
   * snapshot persisté (reconnexion / redémarrage backend).
   *
   * @returns l'état sérialisé du combat, ou null si aucun combat à restaurer.
   */
  static async ensureCombat(sessionKey: string): Promise<CombatStateView | null> {
    const existing = this.sessions.get(sessionKey);
    if (existing) return this.serialize(existing.battle, existing);
    const snapshot = await PartyRoomService.getCombat(sessionKey);
    if (!snapshot) return null;
    const session = await this.restoreCombat(sessionKey, snapshot);
    if (!session) return null;
    return this.serialize(session.battle, session);
  }

  /**
   * Persiste le snapshot du combat courant (appelé par le socket après chaque
   * action de combat). Ne persiste pas un combat déjà terminé (le front va
   * appeler `combat:end` → `applyEnd` qui efface le snapshot).
   */
  static persist(sessionKey: string): void {
    const session = this.sessions.get(sessionKey);
    if (session && !session.battle.isOver) {
      this.persistCombatSnapshot(session);
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  /**
   * Extrait le log du **dernier tour** de combat (pour l'écran de récap de
   * game over). Le log est structuré par marqueurs `--- Tour N ---` : on
   * prend tout ce qui suit le dernier marqueur.
   */
  private static extractLastTurnLog(log: string[]): string[] {
    let lastTurnIdx = -1;
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].startsWith("--- Tour")) {
        lastTurnIdx = i;
        break;
      }
    }
    return lastTurnIdx >= 0 ? log.slice(lastTurnIdx) : log.slice(-10);
  }

  private static require(sessionKey: string): CombatSession {
    const session = this.sessions.get(sessionKey);
    if (!session) throw new Error("Aucun combat en cours.");
    return session;
  }

  /**
   * Renvoie la session **une fois le placement validé** (le combat a démarré).
   * Refuse les actions de combat pendant la phase de placement.
   */
  private static requireStarted(sessionKey: string): CombatSession {
    const session = this.require(sessionKey);
    if (!session.placementDone) {
      throw new Error("Validez d'abord le placement de l'équipe.");
    }
    return session;
  }

  /**
   * Synchronise l'état de tour du héros courant (fin de tour manuelle).
   *
   * À chaque **nouveau tour** de héros (détection via la clé `turn:actionIndex`),
   * on réinitialise le **budget de déplacement** (portée de déplacement : 1 par
   * défaut, 2 pour le Voleur, Dextérité pour le Moine Maître) et le flag
   * d'action. Le joueur peut alors se déplacer (1 case par clic) avant ET/OU
   * après son action, et termine son tour manuellement (« Fin de tour »).
   *
   * Appelé en début de chaque opération de combat (move / act / endTurn /
   * aiStep / confirmPlacement) pour que l'état soit à jour.
   */
  private static syncTurnState(session: CombatSession): void {
    const state = session.battle.combatState;
    const actor = state.currentActor;
    if (!actor || actor.type !== "Hero") return;
    const key = `${state.turn}:${state.actionIndex}`;
    if (session.turnKey !== key) {
      session.turnKey = key;
      session.moveBudgetFor = actor.id;
      session.moveBudget = actor.getMovementRange();
      session.hasActed = false;
    }
  }

  /**
   * **Fin de tour automatique** : si le héros a agi ET épuisé tout son budget
   * de déplacement, on termine son tour (avance le combat). Sinon, le joueur
   * doit cliquer « Fin de tour » (fin de tour manuelle).
   */
  private static maybeAutoEndTurn(session: CombatSession): void {
    const state = session.battle.combatState;
    if (state.isOver) return;
    const actor = state.currentActor;
    if (!actor || actor.type !== "Hero") return;
    if (session.hasActed && session.moveBudget <= 0) {
      session.battle.playerEndTurn(actor.id);
      // Le tour a avancé → réinitialise l'état du prochain héros (budget de
      // déplacement + flag d'action) pour que `canMove` soit juste.
      this.syncTurnState(session);
    }
  }

  /** Sérialise l'état du combat pour le front. */
  private static serialize(battle: BattleManager, session: CombatSession): CombatStateView {
    const state: CombatState = battle.combatState;
    const units = state.units.map((u) => this.serializeUnit(u));
    const currentUnit = state.currentActor;
    // Pas de tour joueur pendant la phase de placement (le combat n'a pas
    // encore démarré).
    const isPlayerTurn =
      session.placementDone &&
      currentUnit !== null &&
      currentUnit.type === "Hero" &&
      !currentUnit.isDead() &&
      !state.isOver;

    // File d'ordre des actions du tour courant (unités vivantes, par vitesse).
    // Les unités déjà passées (index < actionIndex) sont marquées "acted".
    const actionOrder: ActionOrderEntry[] = state.actionOrder
      .filter((u) => !u.isDead() && !u.isReplaced)
      .map((u, i) => ({
        id: u.id,
        name: u.name,
        type: u.type,
        speed: state.getSpeed(u),
        acted: i < state.actionIndex,
      }));

    return {
      units,
      gridSize: GRID_SIZE,
      turn: state.turn,
      result: state.result,
      currentUnitId: isPlayerTurn ? currentUnit!.id : null,
      actions: isPlayerTurn
        ? this.getAvailableActions(currentUnit!, state.units, session)
        : null,
      actionOrder,
      placement: !session.placementDone,
      log: state.log.slice(-40),
      lastAction: state.lastAction
        ? {
            actorId: state.lastAction.actorId,
            targetId: state.lastAction.targetId,
            targetIds: state.lastAction.targetIds,
            kind: state.lastAction.kind,
            name: state.lastAction.name,
            ...(state.lastAction.element ? { element: state.lastAction.element } : {}),
            seq: state.lastAction.seq,
          }
        : null,
    };
  }

  /** Sérialise une unité pour le plateau. */
  private static serializeUnit(u: Unit): CombatUnitView {
    const view: CombatUnitView = {
      id: u.id,
      name: u.name,
      type: u.type,
      position: { ...u.position },
      currentHp: u.currentHp,
      maxHp: u.maxHp,
      isDead: u.isDead(),
      isReplaced: u.isReplaced,
      status: u.status.map((s) => ({
        name: s.name,
        statusType: s.statusType,
        nbTurnEffect: s.nbTurnEffect,
      })),
    };
    if (u instanceof Character) {
      view.ownerId = u.ownerId;
      view.jobName = u.job.name;
      view.currentMp = u.currentMp;
      view.maxMp = u.maxMp;
      view.currentAp = u.currentAp;
      view.maxAp = u.maxAp;
    }
    if (u instanceof Monster) {
      view.rank = u.rank;
      view.attackType = u.attackType;
    }
    if (u instanceof Eon) {
      view.isEon = true;
      view.currentTransePoint = u.currentTransePoint;
      view.maxTransePoint = 10;
      view.summonerId = u.summoner?.id;
      view.summonerName = u.summoner?.name;
      view.summonerJob = u.summoner?.job.name;
      // Token : sprite sheet des Eons (nom court, ex. "Phoenix").
      view.spriteKey = u.eonName;
    }
    if (u instanceof Demon) {
      // Token : sprite sheet des démons (nom court, ex. "Bélias" depuis
      // "Bélias, le Titan").
      view.spriteKey = u.name.split(",")[0].trim();
    }
    return view;
  }

  /** Calcule les actions disponibles pour l'unité courante (ciblage inclus). */
  private static getAvailableActions(
    unit: Unit,
    allUnits: Unit[],
    session: CombatSession
  ): ActionsView {
    const alive = allUnits.filter((u) => !u.isDead() && !u.isReplaced);

    // Attaque : ennemis à portée de l'arme équipée (portée 1 par défaut,
    // lance = 2, arc = 3). L'Eon ne peut pas attaquer (seulement ses
    // compétences) → pas de cibles d'attaque.
    const attackRange = unit.getAttackRange();
    const attackTargets = unit instanceof Eon
      ? []
      : alive
          .filter(
            (u) =>
              u.type === "Enemy" &&
              Math.max(
                Math.abs(u.position.row - unit.position.row),
                Math.abs(u.position.col - unit.position.col)
              ) <= attackRange
          )
          .map((u) => u.id);

    let spells: SpellView[] = [];
    let skills: SkillView[] = [];
    let items: ItemView[] = [];
    let tools: ItemView[] = [];
    let eonSkills: EonSkillView[] = [];
    let canSummonEon = false;
    let summonableEons: string[] = [];

    if (unit instanceof Character) {
      // Sorts : portée illimitée (le type Spell ne porte pas de range).
      spells = unit.getAvailableSpells().map((s) => ({
        name: s.name,
        mpCost: s.mpCost,
        target: s.target,
        description: s.description,
        validTargets: this.targetsByType(unit, s.target, alive),
      }));

      // Compétences : portée selon le range du skill.
      skills = unit.getAvailableAbilities().map((sk) => {
        // "Apprendre" (Mage bleu) est grisé quand plus aucun slot n'est libre.
        let disabled: boolean | undefined;
        let disabledReason: string | undefined;
        if (sk.name === "Apprendre" && unit.job instanceof BlueMage) {
          const bm = unit.job as BlueMage;
          if (bm.learnedCount >= bm.learnSlots) {
            disabled = true;
            disabledReason = `Plus de slot d'apprentissage (${bm.learnedCount}/${bm.learnSlots})`;
          }
        }
        return {
          name: sk.name,
          apCost: sk.apCost,
          mpCost: sk.mpCost,
          hpCost: sk.hpCost,
          target: sk.target,
          type: sk.type,
          range: sk.range,
          move: sk.move ?? 0,
          description: sk.description,
          validTargets: this.skillTargets(unit, sk, allUnits),
          disabled,
          disabledReason,
          moveEnemy: sk.moveEnemy,
        };
      });

      // Objets : consommables (soin → allié/soi) ET outils ninja (parchemins
      // → cible selon l'outil, en général ennemi). Les objets sont dans le
      // **sac commun** (les sacs individuels sont vidés par `migrateMemberBags`)
      // : on liste depuis `party.bag`, pas `unit.bag`.
      for (const it of session.exploration.party.bag) {
        if (it.type !== "consumable") continue;
        if (it instanceof Tools) {
          // Outil ninja : cible selon l'outil (enemy / self / ally).
          const t = it.target;
          tools.push({
            id: it.id,
            name: it.name,
            target: t,
            validTargets: this.targetsByType(unit, t, alive),
          });
        } else {
          items.push({
            id: it.id,
            name: it.name,
            target: "ally",
            validTargets: this.targetsByType(unit, "ally", alive),
          });
        }
      }

      // **Invocateur** (Mage bleu évolué) : peut invoquer un Eon à sa place
      // (choix du joueur). L'invocation consomme le tour ; l'Eon agit ensuite
      // à son propre tour. Masqué s'il a déjà invoqué (l'Eon est sur le plateau).
      if (unit.job.name === "Invocateur" && !unit.isReplaced) {
        canSummonEon = true;
        summonableEons = (unit.job as BlueMage).listEon();
      }
    } else if (unit instanceof Eon) {
      // **Eon** : le menu est remplacé par ses compétences (coût en PT). On
      // perd Attaque/Compétences/Sorts/Objets, on gagne l'option « Eon ».
      // Plusieurs compétences par tour sont possibles (limitées par les PT).
      eonSkills = unit.skills.map((sk) => ({
        name: sk.name,
        tp: sk.tp,
        type: sk.type as "single" | "multi",
        range: sk.range,
        description: sk.description,
        validTargets: getValidTargets(unit, sk, allUnits, true).map((u) => u.id),
      }));
    }

    // Portée de déplacement ennemi (Intelligence) pour les skills moveEnemy.
    const moveEnemyRange = unit instanceof Character
      ? unit.stats.intelligence
      : undefined;

    return {
      // Déplacement autorisé tant que le budget de cases n'est pas épuisé
      // (peu importe si le héros a déjà agi : on peut bouger après l'action).
      canMove: session.moveBudget > 0 && session.moveBudgetFor === unit.id,
      // Budget de déplacement **restant** : le front affiche les cases à
      // Chebyshev ≤ moveRange (le héros peut tout faire d'un coup ou splitter).
      moveRange: session.moveBudgetFor === unit.id ? session.moveBudget : 0,
      // Le héros peut-il encore agir ce tour ? (1 action par tour.)
      canAct: !session.hasActed,
      attack: { validTargets: attackTargets },
      spells,
      skills,
      items,
      tools,
      canFlee: true,
      eonSkills,
      canSummonEon,
      summonableEons,
      moveEnemyRange,
    };
  }

  /** Cibles valides selon le type de cible (ally / self / enemy), portée illimitée. */
  private static targetsByType(
    unit: Unit,
    target: "ally" | "self" | "enemy",
    alive: Unit[]
  ): string[] {
    if (target === "self") return [unit.id];
    if (target === "ally") {
      return alive.filter((u) => u.type === "Hero").map((u) => u.id);
    }
    return alive.filter((u) => u.type === "Enemy").map((u) => u.id);
  }

  /**
   * Cibles valides d'une compétence (portée selon `range` + `move`, type de
   * cible selon `target`). Reprend la logique de `getValidTargets` sans exiger
   * le champ `formula` (absent de `Omit<Skill, "formula">`).
   */
  private static skillTargets(
    unit: Unit,
    skill: { target: "ally" | "self" | "enemy"; range: number; move: number; type: "single" | "multi" },
    allUnits: Unit[]
  ): string[] {
    const move = skill.move ?? 0;
    const valid = allUnits.filter((u) => {
      if (u.isReplaced || u.isDead()) return false;
      const distance = Math.max(
        Math.abs(u.position.row - unit.position.row),
        Math.abs(u.position.col - unit.position.col)
      );
      if (skill.range > 0 && distance > skill.range + move) return false;
      if (skill.target === "self") return u === unit;
      if (skill.target === "ally") return u.type === "Hero" || u === unit;
      if (skill.target === "enemy") return u.type === "Enemy";
      return false;
    });
    // On renvoie **toutes** les cibles valides (même pour un skill mono-cible)
    // : le front laisse le joueur choisir la cible (ex. Percée sur le Vautour
    // en diagonale plutôt que le Loup en face). Le backend respecte ensuite la
    // cible choisie (voir `performAction` → `useAbilityByName`).
    return valid.map((u) => u.id);
  }
}
