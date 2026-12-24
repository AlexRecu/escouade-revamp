import { useEffect, useMemo, useRef, useState } from 'react';
import type { CombatState, CombatUnit } from '../types/game';
import { classTokenUrl, monsterTokenUrl } from '../utils/tokens';
import { spellProjectileIconKey } from '../utils/elementIcon';
import Icon from './Icon';
import CollapsibleLog from './CollapsibleLog';
import { BIOME_KEY, type Submenu } from './combat/combatUtils';
import { useCombatFx } from './combat/useCombatFx';
import CombatActionMenu from './combat/CombatActionMenu';
import CombatBoard from './combat/CombatBoard';

type Props = {
  combat: CombatState;
  logs: string[];
  /** Phase de placement : repositionne un héros sur les 2 lignes du bas. */
  onPlace: (unitId: string, position: { row: number; col: number }) => void;
  /** Valide le placement et démarre le combat. */
  onConfirmPlacement: () => void;
  onMove: (unitId: string, position: { row: number; col: number }) => void;
  onAct: (
    unitId: string,
    action: 'attack' | 'spell' | 'skill' | 'item' | 'combo' | 'summonEon',
    targetId: string | null,
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any; combo?: string[]; eon?: { name: string }; position?: { row: number; col: number } }
  ) => void;
  onEndTurn: (unitId: string) => void;
  /** Un tour IA à la fois (animation des ennemis un par un). */
  onAiStep: () => void;
  onFlee: () => void;
  /** true si on est en phase de validation de fin de combat (relecture). */
  combatEndPending?: boolean;
  /** Logs de butin/XP capturés pendant la relecture (complément du journal). */
  combatEndLogs?: string[];
  /** Valide la fin du combat (quitte l'écran de relecture). */
  onConfirmEnd?: () => void;
  /** Biome du donjon (pour les textures du plateau). */
  biome?: string;
};

/**
 * Vue de combat interactif (temps réel, tour par tour).
 *
 * Affiche le plateau 8×8 avec les unités (héros en bas, ennemis en haut), le
 * menu d'actions de l'unité courante (Attaque / Compétences / Sorts / Objets /
 * Fuir / Fin de tour), le ciblage visuel (cibles valides qui clignotent) et le
 * journal du combat.
 *
 * Flux : le joueur clique sur une case pour se déplacer (si déplacement
 * disponible), puis choisit une action dans le menu. Si l'action a des cibles,
 * les cibles valides clignotent et le joueur clique sur la cible pour valider.
 */
export default function CombatView({ combat, onPlace, onConfirmPlacement, onMove, onAct, onEndTurn, onAiStep, onFlee, combatEndPending = false, combatEndLogs = [], onConfirmEnd, biome }: Props) {
  const { units, gridSize, turn, result, currentUnitId, actions, log, actionOrder, placement } = combat;

  // Textures du plateau : toutes les cases sont des sols du biome du donjon.
  const biomeKey = biome ? BIOME_KEY[biome] : undefined;

  // Unité courante (dont c'est le tour, contrôlée par le joueur).
  const currentUnit = useMemo(
    () => units.find((u) => u.id === currentUnitId) ?? null,
    [units, currentUnitId]
  );

  // Objets du sac **groupés par nom** (les doublons identiques sont empilés
  // avec un compteur ×N, comme dans l'onglet Vendre de la ville). On conserve
  // l'id du premier objet du groupe pour l'utiliser au clic.
  const groupedItems = useMemo(() => {
    const map = new Map<string, { name: string; id: string; count: number; validTargets: string[] }>();
    for (const it of actions?.items ?? []) {
      const g = map.get(it.name);
      if (g) {
        g.count += 1;
      } else {
        map.set(it.name, { name: it.name, id: it.id, count: 1, validTargets: it.validTargets });
      }
    }
    return Array.from(map.values());
  }, [actions?.items]);

  // Phase de placement : id du héros sélectionné à repositionner (null = aucun).
  const [placingHeroId, setPlacingHeroId] = useState<string | null>(null);
  // Mode de sélection : "move" (déplacement) ou "target" (ciblage d'une action).
  const [mode, setMode] = useState<'idle' | 'move' | 'target' | 'moveEnemy'>('idle');
  // Sous-menu ouvert (items / skills / spells) ou fermé.
  const [submenu, setSubmenu] = useState<Submenu>('none');
  // Action en cours de ciblage (spell / skill / item / attack).
  const [pendingAction, setPendingAction] = useState<{
    action: 'attack' | 'spell' | 'skill' | 'item';
    name?: string;
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any };
  } | null>(null);
  // Cible ennemi sélectionnée pour un skill moveEnemy (phase 2 : choisir la destination).
  const [pendingMoveEnemyTarget, setPendingMoveEnemyTarget] = useState<string | null>(null);
  // Menu d'actions mobile (bottom-sheet) : ouvert quand le joueur touche le
  // personnage dont c'est le tour. Masqué sur desktop (CSS).
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Effets visuels (bouclier, dégâts/soin/statuts, action) — dans ./combat/useCombatFx.
  const { shieldFx, effects, actionFx } = useCombatFx(combat);

  // ── Enchaînement des tours IA (animation un ennemi à la fois) ────────────
  // Quand l'état de combat arrive et que l'acteur courant est un **ennemi**
  // (`currentUnitId` null, combat en cours, placement validé), on demande au
  // serveur d'exécuter **un seul** tour IA après un délai : le temps que la
  // transition CSS du déplacement + les effets visuels du tour précédent se
  // jouent. Le serveur renvoie l'état suivant ; si c'est encore un ennemi,
  // l'effet se ré-enchaine. Dès que c'est un héros, `currentUnitId` est défini
  // et on rend la main au joueur.
  const onAiStepRef = useRef(onAiStep);
  onAiStepRef.current = onAiStep;
  useEffect(() => {
    if (placement || result !== 'ongoing') return;
    if (currentUnitId !== null) return; // tour du joueur → on ne pilote pas l'IA.
    const t = setTimeout(() => onAiStepRef.current(), 950);
    return () => clearTimeout(t);
  }, [combat, placement, result, currentUnitId]);

  // Cases de déplacement valides : toutes les cases à **Chebyshev ≤ moveRange**
  // (budget de déplacement restant), libres. Le héros peut donc faire tout son
  // déplacement d'un coup (ex. Voleur : 2 cases) ou le splitter (1 case à la
  // fois) — le backend valide la distance et décrémente le budget.
  const moveTargets = useMemo(() => {
    if (!currentUnit || !actions?.canMove) return new Set<string>();
    const range = actions.moveRange;
    if (range <= 0) return new Set<string>();
    const s = new Set<string>();
    // Les morts comptent comme occupés (le backend bloque le déplacement sur
    // une case occupée, même par un héros KO) — sinon la case d'un mort serait
    // surlignée en vert et cliquable.
    const occupied = new Set(units.filter((u) => !u.isReplaced).map((u) => `${u.position.row},${u.position.col}`));
    for (let dr = -range; dr <= range; dr++) {
      for (let dc = -range; dc <= range; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = currentUnit.position.row + dr;
        const c = currentUnit.position.col + dc;
        if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) continue;
        if (occupied.has(`${r},${c}`)) continue;
        s.add(`${r},${c}`);
      }
    }
    return s;
  }, [currentUnit, actions, units, gridSize]);

  // Cases de destination valides pour un skill moveEnemy : toutes les cases
  // libres à Chebyshev ≤ moveEnemyRange de la position de l'ennemi ciblé.
  const moveEnemyTargets = useMemo(() => {
    if (!pendingMoveEnemyTarget || !actions?.moveEnemyRange) return new Set<string>();
    const enemy = units.find((u) => u.id === pendingMoveEnemyTarget);
    if (!enemy) return new Set<string>();
    const range = actions.moveEnemyRange;
    const s = new Set<string>();
    const occupied = new Set(units.filter((u) => !u.isReplaced && u.id !== pendingMoveEnemyTarget).map((u) => `${u.position.row},${u.position.col}`));
    for (let dr = -range; dr <= range; dr++) {
      for (let dc = -range; dc <= range; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = enemy.position.row + dr;
        const c = enemy.position.col + dc;
        if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) continue;
        if (occupied.has(`${r},${c}`)) continue;
        s.add(`${r},${c}`);
      }
    }
    return s;
  }, [pendingMoveEnemyTarget, actions, units, gridSize]);

  // Cibles valides de l'action en cours de ciblage.
  const targetIds = useMemo(() => {
    if (!pendingAction) return new Set<string>();
    if (pendingAction.action === 'attack') return new Set(actions?.attack.validTargets ?? []);
    if (pendingAction.action === 'spell') {
      const spell = actions?.spells.find((s) => s.name === pendingAction.name);
      return new Set(spell?.validTargets ?? []);
    }
    if (pendingAction.action === 'skill') {
      const skill = actions?.skills.find((s) => s.name === pendingAction.name);
      return new Set(skill?.validTargets ?? []);
    }
    if (pendingAction.action === 'item') {
      // Les objets ET les outils ninja réutilisent l'action 'item' : on cherche
      // l'entrée dans `items` (consommables) puis `tools` (parchemins ninja).
      const item =
        actions?.items.find((i) => i.id === pendingAction.name) ??
        actions?.tools.find((i) => i.id === pendingAction.name);
      return new Set(item?.validTargets ?? []);
    }
    return new Set<string>();
  }, [pendingAction, actions]);

  // Positions (clé "row,col") des cibles valides : `targetIds` contient des
  // **ids d'unités**, or le plateau est indexé par position. On convertit pour
  // pouvoir surligner les tuiles et résoudre le clic.
  const targetPositions = useMemo(() => {
    const s = new Set<string>();
    for (const u of units) {
      if (targetIds.has(u.id)) s.add(`${u.position.row},${u.position.col}`);
    }
    return s;
  }, [targetIds, units]);

  // Positions (clé "row,col") des cases **impactées par la dernière action**
  // (attaques de zone, soins de zone…) : on surligne chaque case pendant
  // l'animation pour montrer visuellement la zone touchée.
  const actionZonePositions = useMemo(() => {
    if (!actionFx) return new Set<string>();
    const s = new Set<string>();
    for (const u of units) {
      if (actionFx.targetIds.includes(u.id)) s.add(`${u.position.row},${u.position.col}`);
    }
    return s;
  }, [actionFx, units]);

  // Animation de zone plein plateau (Séisme / Colère de Gaïa) : type d'effet +
  // position du lanceur (pour la vague de piliers de Gaïa, qui part de lui).
  const zoneFx = useMemo(() => {
    if (!actionFx) return null;
    if (actionFx.name === 'Séisme') return { type: 'quake' as const, caster: null as null | { row: number; col: number } };
    if (actionFx.name === 'Colère de Gaïa') {
      const actor = units.find((u) => u.id === actionFx.actorId);
      return { type: 'gaia' as const, caster: actor ? { row: actor.position.row, col: actor.position.col } : null };
    }
    return null;
  }, [actionFx, units]);

  // Trajectoire du projectile (attaques à distance / sorts) : de la position de
  // l'acteur à celle de la cible, en % de la couche d'unités (case = 12.5%).
  // Affiché uniquement pour les actions de type "spell" (sorts de héros et
  // attaques magiques des monstres).
  const projectile = useMemo(() => {
    if (!actionFx || actionFx.kind !== 'spell') return null;
    // Les sorts de zone plein plateau (Séisme, Colère de Gaïa) ont leur propre
    // animation (fissures / piliers) : pas de projectile en plus.
    if (actionFx.name === 'Séisme' || actionFx.name === 'Colère de Gaïa') return null;
    const actor = units.find((u) => u.id === actionFx.actorId);
    const target = units.find((u) => actionFx.targetIds.includes(u.id));
    if (!actor || !target) return null;
    const cell = 100 / gridSize;
    const center = (p: { row: number; col: number }) => ({
      x: (p.col + 0.5) * cell,
      y: (p.row + 0.5) * cell,
    });
    const from = center(actor.position);
    const to = center(target.position);
    // Icône de l'élément du sort (fire, ice, …) ; fallback magie générique.
    const iconKey = spellProjectileIconKey(actionFx.element);
    return { from, to, iconKey, key: actionFx.actorId + actionFx.targetIds.join(',') };
  }, [actionFx, units, gridSize]);

  // Unité par position (pour afficher sur le plateau).
  const unitAt = useMemo(() => {
    const m = new Map<string, CombatUnit>();
    for (const u of units) {
      if (u.isDead || u.isReplaced) continue;
      m.set(`${u.position.row},${u.position.col}`, u);
    }
    return m;
  }, [units]);

  // Phase de placement : cases valides (lignes 6-7, libres).
  const placementTargets = useMemo(() => {
    if (!placement) return new Set<string>();
    const s = new Set<string>();
    const occupied = new Set(units.filter((u) => !u.isDead && !u.isReplaced).map((u) => `${u.position.row},${u.position.col}`));
    for (let row = gridSize - 2; row < gridSize; row++) {
      for (let col = 0; col < gridSize; col++) {
        if (!occupied.has(`${row},${col}`)) s.add(`${row},${col}`);
      }
    }
    return s;
  }, [placement, units, gridSize]);

  // Clic sur une case du plateau.
  const handleTileClick = (row: number, col: number) => {
    const key = `${row},${col}`;
    // Phase de placement : cliquer sur un héros le sélectionne ; cliquer sur
    // une case libre (lignes 6-7) y déplace le héros sélectionné.
    if (placement) {
      const unitHere = unitAt.get(key);
      if (unitHere?.type === 'Hero') {
        setPlacingHeroId(unitHere.id === placingHeroId ? null : unitHere.id);
        return;
      }
      if (placingHeroId && placementTargets.has(key)) {
        onPlace(placingHeroId, { row, col });
        setPlacingHeroId(null);
      }
      return;
    }
    if (!currentUnit) return;
    if (mode === 'move' && moveTargets.has(key)) {
      onMove(currentUnit.id, { row, col });
      setMode('idle');
      return;
    }
    if (mode === 'target' && targetPositions.has(key)) {
      const unit = unitAt.get(key);
      if (unit && pendingAction) {
        // Skill moveEnemy : phase 1 → sélectionner l'ennemi, puis phase 2 → choisir la destination.
        const skill = actions?.skills.find((s) => s.name === pendingAction.name);
        if (skill?.moveEnemy) {
          setPendingMoveEnemyTarget(unit.id);
          setMode('moveEnemy');
          return;
        }
        onAct(currentUnit.id, pendingAction.action, unit.id, pendingAction.extra);
        setPendingAction(null);
        setMode('idle');
        setSubmenu('none');
      }
      return;
    }
    if (mode === 'moveEnemy' && moveEnemyTargets.has(key)) {
      if (pendingAction && pendingMoveEnemyTarget) {
        onAct(currentUnit.id, 'skill', pendingMoveEnemyTarget, {
          ...pendingAction.extra,
          position: { row, col },
        });
        setPendingAction(null);
        setPendingMoveEnemyTarget(null);
        setMode('idle');
        setSubmenu('none');
      }
      return;
    }
    // Clic sur une case sans action valide → retour à l'état neutre.
    setMode('idle');
    setPendingAction(null);
  };

  // Lance une action de ciblage (ou l'exécute si auto-cible).
  const launchAction = (
    action: 'attack' | 'spell' | 'skill' | 'item',
    name?: string,
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any },
    validTargets?: string[]
  ) => {
    if (!currentUnit) return;
    // Les **objets** exigent toujours de désigner une cible (même un objet
    // auto-cible) : le joueur choisit explicitement sur qui l'appliquer.
    // Les autres actions (sort/sort auto-cible unique) peuvent s'exécuter
    // directement.
    // Ferme le bottom-sheet mobile : l'action est lancée, le joueur passe au
    // ciblage sur le plateau (aucune autre action n'est requise dans le menu).
    setMobileMenuOpen(false);
    if (
      action !== 'item' &&
      validTargets &&
      validTargets.length === 1 &&
      validTargets[0] === currentUnit.id
    ) {
      onAct(currentUnit.id, action, currentUnit.id, extra);
      setSubmenu('none');
      return;
    }
    setPendingAction({ action, name, extra });
    setMode('target');
  };

  // Ouvre/ferme un sous-menu de catégorie.
  const toggleSubmenu = (cat: Submenu) => {
    setSubmenu(submenu === cat ? 'none' : cat);
    setPendingAction(null);
    setMode('idle');
  };

  const isOver = result !== 'ongoing';
  const isSamurai = currentUnit?.jobName === 'Samouraï';
  // Le Ninja (Voleur évolué) n'a pas de sorts : le bouton « Sorts » devient
  // « Outil » (parchemins ninja).
  const isNinja = currentUnit?.jobName === 'Ninja';

  // Menu d'actions de l'unité courante (grille 3×2 + sous-menus + fin de tour).
  // Réutilisé par le panneau latéral (desktop) ET le bottom-sheet (mobile).
  const renderActionMenu = () => {
    if (!currentUnit || !actions) return null;
    return (
      <CombatActionMenu
        currentUnit={currentUnit}
        actions={actions}
        mode={mode}
        submenu={submenu}
        pendingAction={pendingAction}
        groupedItems={groupedItems}
        isSamurai={isSamurai}
        isNinja={isNinja}
        launchAction={launchAction}
        toggleSubmenu={toggleSubmenu}
        setSubmenu={setSubmenu}
        setMode={setMode}
        setPendingAction={setPendingAction}
        setMobileMenuOpen={setMobileMenuOpen}
        onAct={onAct}
        onFlee={onFlee}
      />
    );
  };

  // Token (image) d'une unité : classe pour les héros, nom du monstre sinon.
  // L'**Eon** est « possédé » par son Invocateur → token de la classe du
  // lanceur (l'Eon n'a pas de classe propre).
  const unitTokenUrl = (u: CombatUnit): string => {
    if (u.isEon) return classTokenUrl(u.summonerJob ?? '');
    return u.type === 'Hero' ? classTokenUrl(u.jobName ?? '') : monsterTokenUrl(u.name);
  };

  return (
    <div className={`combat-view${isOver ? ' combat-over' : ''}`}>
      <div className="combat-header">
        <h2 className="combat-title"><Icon k="attack" size={18} /> Combat</h2>
        <p className="combat-meta">
          Tour <b>{turn}</b>
          {currentUnit && !isOver && (
            <span className="combat-turn-unit"> · Au tour de <b>{currentUnit.name}</b></span>
          )}
          {isOver && (
            <span className={`combat-result combat-result-${result}`}>
              {result === 'victory'
                ? <> · <Icon k="victory" size={16} /> Victoire !</>
                : result === 'defeat'
                ? <> · <Icon k="defeat" size={16} /> Défaite…</>
                : <> · <Icon k="fleeResult" size={16} /> Fuite !</>}
            </span>
          )}
        </p>
      </div>

      <div className="combat-body">
        {/* Plateau 8x8 */}
        <CombatBoard
          gridSize={gridSize}
          biomeKey={biomeKey}
          units={units}
          unitAt={unitAt}
          currentUnitId={currentUnitId}
          actionOrder={actionOrder}
          mode={mode}
          moveTargets={moveTargets}
          targetPositions={targetPositions}
          moveEnemyTargets={moveEnemyTargets}
          placement={!!placement}
          placementTargets={placementTargets}
          placingHeroId={placingHeroId}
          effects={effects}
          actionFx={actionFx}
          shieldFx={shieldFx}
          actionZonePositions={actionZonePositions}
          zoneFx={zoneFx}
          projectile={projectile}
          isOver={isOver}
          unitTokenUrl={unitTokenUrl}
          onTileClick={handleTileClick}
          onUnitClick={() => setMobileMenuOpen(true)}
        />

        {/* Panneau latéral : actions + journal */}
        <div className="combat-side">
          {/* Bouton « Actions » **visible** sur mobile (`.combat-mobile-cta`,
              display:none sur desktop) : ouvre le bottom-sheet d'actions en
              plus du tap sur le héros. C'est le point d'entrée principal des
              commandes sur petit écran. */}
          {currentUnit && actions && !placement && !isOver && (
            <button
              className="combat-mobile-cta"
              onClick={() => setMobileMenuOpen(true)}
              aria-haspopup="dialog"
            >
              <Icon k="attack" size={16} /> Actions — {currentUnit.name}
            </button>
          )}
          {/* action-mode = le menu d'actions est affiché (masqué sur mobile,
              remplacé par le bottom-sheet). Le placement / la fin de combat
              restent visibles (pas de action-mode). */}
          <div
            className={`combat-actions${currentUnit && actions && !placement && !isOver ? ' action-mode' : ''}`}
          >
            {placement ? (
              <>
                <h4 className="placement-title">📍 Placement de l'équipe</h4>
                <p className="placement-hint">
                  Cliquez sur un héros pour le sélectionner, puis sur une case
                  libre des <b>deux dernières lignes</b> pour le repositionner.
                </p>
                <button className="action-endturn placement-confirm" onClick={onConfirmPlacement}>
                  ✅ Valider le placement
                </button>
              </>
            ) : isOver && combatEndPending ? (
              <div className="combat-end-review">
                <p className="combat-over-msg">
                  {result === 'victory'
                    ? <><Icon k="victory" size={16} /> Victoire !</>
                    : result === 'defeat'
                    ? <><Icon k="defeat" size={16} /> Défaite…</>
                    : <><Icon k="fleeResult" size={16} /> Fuite !</>}
                </p>
                <p className="combat-end-hint">
                  Relisez le narrateur (dernière attaque, butin, XP, montée de
                  niveau) puis validez pour continuer.
                </p>
                <button className="action-endturn combat-end-confirm" onClick={onConfirmEnd}>
                  ✅ Valider la fin du combat
                </button>
              </div>
            ) : isOver ? (
              <p className="combat-over-msg">
                {result === 'victory'
                  ? <><Icon k="victory" size={16} /> Victoire ! Le butin est en train d'être distribué…</>
                  : result === 'defeat'
                  ? <><Icon k="defeat" size={16} /> Défaite… L'équipe est ramenée à l'entrée.</>
                  : <><Icon k="fleeResult" size={16} /> L'équipe s'est échappée.</>}
              </p>
            ) : currentUnit && actions ? (
              renderActionMenu()
            ) : (
              <p className="combat-waiting">En attente…</p>
            )}
          </div>

          {/* Fin de tour **permanent** : toujours visible (desktop + mobile),
              hors du menu d'actions. Sur mobile, c'est le seul élément du
              panneau visible (le menu est dans le bottom-sheet, le journal
              dans le repliable 📜). */}
          {currentUnit && actions && !placement && !isOver && (
            <button className="action-endturn combat-endturn-persistent" onClick={() => onEndTurn(currentUnit.id)}>
              <Icon k="endTurn" size={16} /> Fin de tour
            </button>
          )}

          {/* Journal du combat (uniquement les événements de combat, pas
              les logs d'exploration qui noieraient les actions). En phase de
              validation de fin de combat, on ajoute les logs de butin/XP. */}
          <div className="combat-log">
            <h4>Narrateur</h4>
            <div className="combat-log-entries">
              {/* Ordre chronologique : combat d'abord, puis fin de combat
                  (butin/XP/victoire). Affiché le plus récent en premier →
                  les logs de fin apparaissent au-dessus du combat. */}
              {[...log, ...(combatEndPending ? combatEndLogs ?? [] : [])].reverse().map((entry, i) => (
                <p key={i} className={i < (combatEndPending ? combatEndLogs.length : 0) ? 'log-entry log-entry-loot' : 'log-entry'}>{entry}</p>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Journal repliable (mobile) : bouton 📜 + feuille. */}
      <CollapsibleLog entries={[...log, ...(combatEndPending ? combatEndLogs ?? [] : [])]} />

      {/* Menu d'actions mobile (bottom-sheet) : s'ouvre en touchant le
          personnage dont c'est le tour. Masqué sur desktop (CSS). */}
      {currentUnit && actions && !placement && !isOver && (
        <>
          <div
            className={`combat-menu-backdrop${mobileMenuOpen ? ' open' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className={`combat-menu-sheet${mobileMenuOpen ? ' open' : ''}`}>
            <div className="combat-menu-head">
              <span className="combat-menu-title">
                {currentUnit.name} — au tour
              </span>
              <button
                className="combat-menu-close"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu"
              >
                ✕
              </button>
            </div>
            <div className="combat-menu-body">{renderActionMenu()}</div>
          </div>
        </>
      )}
    </div>
  );
}
