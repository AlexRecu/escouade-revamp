// Plateau de combat : file d'ordre, grille de tuiles (textures du biome,
// surlignages déplacement/cible/placement, animations de zone), couche des
// unités (overlay) et projectile.
//
// Le state d'interaction (mode, cibles…) reste dans `CombatView` ; ce
// composant le reçoit en props et émet les clics via `onTileClick`.

import type { CombatUnit } from '../../types/game';
import { tileFor, type BiomeKey } from '../../game/tileArt';
import Icon from '../Icon';
import CombatUnitToken from './CombatUnitToken';
import type { ActionFx } from './useCombatFx';

type Projectile = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  iconKey: string;
  key: string;
};

type ZoneFx = { type: 'quake' | 'gaia'; caster: null | { row: number; col: number } } | null;

type Props = {
  gridSize: number;
  biomeKey?: BiomeKey;
  units: CombatUnit[];
  /** Unité par position (clé "row,col"). */
  unitAt: Map<string, CombatUnit>;
  currentUnitId: string | null;
  actionOrder: { id: string; name: string; type: string; speed: number; acted: boolean }[];
  mode: 'idle' | 'move' | 'target' | 'moveEnemy';
  moveTargets: Set<string>;
  targetPositions: Set<string>;
  moveEnemyTargets: Set<string>;
  placement: boolean;
  placementTargets: Set<string>;
  placingHeroId: string | null;
  effects: Record<string, string[]>;
  actionFx: ActionFx | null;
  shieldFx: string | null;
  actionZonePositions: Set<string>;
  zoneFx: ZoneFx;
  projectile: Projectile | null;
  isOver: boolean;
  unitTokenUrl: (u: CombatUnit) => string;
  onTileClick: (row: number, col: number) => void;
  onUnitClick: () => void;
};

export default function CombatBoard({
  gridSize, biomeKey, units, unitAt, currentUnitId, actionOrder, mode,
  moveTargets, targetPositions, moveEnemyTargets, placement, placementTargets,
  placingHeroId, effects, actionFx, shieldFx, actionZonePositions, zoneFx, projectile,
  isOver, unitTokenUrl, onTileClick, onUnitClick,
}: Props) {
  return (
    <div className="combat-board-wrap">
      {/* File d'ordre des actions du tour (héros + ennemis, par vitesse). */}
      {actionOrder.length > 0 && (
        <div className="combat-order">
          <span className="combat-order-label">Ordre :</span>
          {actionOrder.map((entry, i) => (
            <span
              key={`${entry.id}-${i}`}
              className={`order-chip ${entry.type === 'Hero' ? 'order-hero' : 'order-enemy'} ${entry.acted ? 'order-acted' : ''} ${entry.id === currentUnitId ? 'order-current' : ''}`}
              title={`${entry.name} (vitesse ${entry.speed})`}
            >
              <Icon k={entry.type === 'Hero' ? 'hero' : 'demon'} size={16} />{' '}
              {entry.name}
            </span>
          ))}
        </div>
      )}
      <div
        className={`combat-board ${zoneFx ? `fx-${zoneFx.type}` : ''}`}
        style={{
          gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
          gridTemplateRows: `repeat(${gridSize}, 1fr)`,
        }}
      >
        {Array.from({ length: gridSize * gridSize }).map((_, i) => {
          const row = Math.floor(i / gridSize);
          const col = i % gridSize;
          const key = `${row},${col}`;
          const unit = unitAt.get(key);
          const isCurrent = unit?.id === currentUnitId;
          const isMoveTarget = mode === 'move' && moveTargets.has(key);
          const isTarget = mode === 'target' && targetPositions.has(key);
          const isMoveEnemyTarget = mode === 'moveEnemy' && moveEnemyTargets.has(key);
          // Phase de placement : cases valides (lignes 6-7 libres) + héros sélectionné.
          const isPlacementTarget = placement && placementTargets.has(key);
          const isPlacingHero = placement && unit?.id === placingHeroId;
          const isEven = (row + col) % 2 === 0;

          let cls = `combat-tile ${isEven ? 'tile-light' : 'tile-dark'}`;
          if (isMoveTarget) cls += ' tile-move';
          if (isTarget) cls += ' tile-target';
          if (isMoveEnemyTarget) cls += ' tile-move';
          if (isCurrent) cls += ' tile-current';
          if (isPlacementTarget) cls += ' tile-placement';
          if (isPlacingHero) cls += ' tile-placing';
          // Case impactée par la dernière action (attaque de zone, soin…).
          if (actionFx && actionZonePositions.has(key)) cls += ' tile-action-zone';
          // Animation de zone : masque le débordement du pilier de Gaïa.
          if (zoneFx) cls += ' fx-zone-tile';

          // Texture du sol du biome (toutes les cases = floor).
          const tileUrl = biomeKey
            ? tileFor(biomeKey, 'floor', row, col, 0)
            : undefined;

          return (
            <div
              key={key}
              className={cls}
              style={tileUrl
                ? {
                    backgroundImage: `url(${tileUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    imageRendering: 'pixelated',
                  }
                : undefined}
              onClick={() => onTileClick(row, col)}
              title={unit ? `${unit.name} (${unit.currentHp}/${unit.maxHp})` : undefined}
            >
              {/* Séisme : fissures lézardées en 3 phases sur chaque case. */}
              {zoneFx?.type === 'quake' && (
                <>
                  <span className="fx-quake-crack fx-quake-phase1" />
                  <span className="fx-quake-crack fx-quake-phase2" />
                  <span className="fx-quake-crack fx-quake-phase3" />
                </>
              )}
              {/* Colère de Gaïa : pilier de terre par case, en vague
                  circulaire (délai = distance de Chebyshev au lanceur). */}
              {zoneFx?.type === 'gaia' && zoneFx.caster && (
                <span
                  className="fx-gaia-pillar"
                  style={{
                    animationDelay:
                      `${Math.max(Math.abs(row - zoneFx.caster.row), Math.abs(col - zoneFx.caster.col)) * 200}ms`,
                  }}
                />
              )}
            </div>
          );
        })}

        {/* Couche des unités (overlay) : positionnée en % de case, la
            transition CSS anime le déplacement (interpolation). Les unités
            mortes restent affichées (token vaincu) tant que le combat dure. */}
        <div className="combat-units-layer">
          {units
            .filter((u) => !u.isReplaced)
            .map((unit) => {
              const isCurrent = unit.id === currentUnitId;
              const isPlacingHero = placement && unit.id === placingHeroId;
              const fx = effects[unit.id] ?? [];
              // L'unité courante (tour du joueur) est **cliquable** : elle
              // ouvre le menu d'actions (bottom-sheet sur mobile). Mais
              // **uniquement en mode neutre** : en ciblage (target) ou en
              // déplacement (move), le clic doit passer à la tuile en
              // dessous (ex. cibler un objet sur soi-même) et non rouvrir
              // le menu — sinon l'overlay intercepte le clic (stopPropagation)
              // et rien ne se passe sur desktop.
              const isPlayerTurn =
                !placement && !isOver && unit.id === currentUnitId && mode === 'idle';
              return (
                <CombatUnitToken
                  key={unit.id}
                  unit={unit}
                  isCurrent={isCurrent}
                  isPlacingHero={isPlacingHero}
                  fx={fx}
                  actionFx={actionFx}
                  shieldFx={shieldFx}
                  unitTokenUrl={unitTokenUrl}
                  isPlayerTurn={isPlayerTurn}
                  onUnitClick={onUnitClick}
                />
              );
            })}
          {/* Projectile d'attaque à distance / sort (acteur → cible) :
              icône pixel-art de l'élément du sort (fire, ice, …). */}
          {projectile && (
            <div
              key={projectile.key}
              className="combat-projectile"
              style={{
                ['--from-x' as string]: `${projectile.from.x}%`,
                ['--from-y' as string]: `${projectile.from.y}%`,
                ['--to-x' as string]: `${projectile.to.x}%`,
                ['--to-y' as string]: `${projectile.to.y}%`,
              }}
            >
              <span className="combat-projectile-core">
                <Icon k={projectile.iconKey} size={22} />
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="combat-legend">
        <span><i className="legend-swatch swatch-move" /> Déplacement</span>
        <span><i className="legend-swatch swatch-target" /> Cible</span>
        <span><i className="legend-swatch swatch-current" /> Au tour</span>
      </div>
    </div>
  );
}
