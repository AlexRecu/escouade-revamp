// Rendu d'une unité sur le plateau : token (image/sprite), barres PV/AP/PT,
// icônes de statut, badge d'action, animation bouclier.
//
// Positionné en % de case (transform: translate) — la transition CSS anime
// le déplacement.

import type { CombatUnit } from '../../types/game';
import { DEFAULT_TOKEN_URL, defeatedTokenStyle, eonDemonTokenStyle } from '../../utils/tokens';
import Icon from '../Icon';
import { statusIcon, actionIcon } from './combatUtils';
import type { ActionFx } from './useCombatFx';

type Props = {
  unit: CombatUnit;
  isCurrent: boolean;
  isPlacingHero: boolean;
  /** Effets visuels actifs sur cette unité (classes CSS). */
  fx: string[];
  /** Dernière action (pour le badge). */
  actionFx: ActionFx | null;
  /** Id de l'unité avec animation bouclier. */
  shieldFx: string | null;
  /** URL du token (classe pour héros, nom pour monstres). */
  unitTokenUrl: (u: CombatUnit) => string;
  /** true si le joueur peut cliquer sur cette unité (ouvre le menu mobile). */
  isPlayerTurn: boolean;
  onUnitClick: (e: React.MouseEvent) => void;
};

export default function CombatUnitToken({
  unit, isCurrent, isPlacingHero, fx, actionFx, shieldFx,
  unitTokenUrl, isPlayerTurn, onUnitClick,
}: Props) {
  const fxCls = fx.length ? ` ${fx.join(' ')}` : '';
  // Token vaincu : sprite sheet (héros) ou token grisé (monstres).
  const defeatedStyle = unit.isDead
    ? unit.type === 'Hero'
      ? defeatedTokenStyle(unit.jobName ?? '')
      : null
    : null;
  // Token Eon / Démon : cellule du sprite sheet `eon_demon_sprites.png`.
  const spriteStyle = unit.spriteKey
    ? eonDemonTokenStyle(unit.spriteKey)
    : null;

  return (
    <div
      className={`combat-unit-overlay${isPlayerTurn ? ' unit-clickable' : ''}`}
      style={{
        transform: `translate(${unit.position.col * 100}%, ${unit.position.row * 100}%)`,
      }}
      onClick={
        isPlayerTurn
          ? (e) => {
              e.stopPropagation();
              onUnitClick(e);
            }
          : undefined
      }
    >
      <div
        className={`combat-unit ${unit.type === 'Hero' ? 'unit-hero' : 'unit-enemy'} ${isCurrent ? 'unit-active' : ''} ${isPlacingHero ? 'unit-placing' : ''} ${unit.isDead ? 'unit-dead' : ''}${fxCls}`}
      >
        {/* Token : vaincu (sprite sheet héros) > Eon/Démon (sprite sheet) > image. */}
        {defeatedStyle ? (
          <div className="unit-token unit-token-defeated" style={defeatedStyle} />
        ) : spriteStyle ? (
          <div className="unit-token unit-token-sprite" style={spriteStyle} />
        ) : (
          <img
            className="unit-token"
            src={unitTokenUrl(unit)}
            alt={unit.name}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_TOKEN_URL;
            }}
          />
        )}
        {/* Badge de la dernière action (potion / sort / compétence). */}
        {actionFx && actionFx.actorId === unit.id && (
          <span
            className={`unit-action-badge fx-action-${actionFx.kind}`}
            title={actionFx.name ?? actionFx.kind}
          >
            {(() => { const ic = actionIcon(actionFx.kind); return ic.k ? <Icon k={ic.k} size={16} fallback={ic.emoji} /> : ic.emoji; })()}
          </span>
        )}
        {/* Animation bouclier : gros 🛡️ quand la protection se déclenche. */}
        {shieldFx === unit.id && (
          <span className="unit-shield-fx">🛡️</span>
        )}
        {/* Infos superposées sur le token (nom + barres PV/AP avec valeurs). */}
        <div className="unit-overlay">
          <span className="unit-name">{unit.name}</span>
          <div className="unit-hpbar">
            <div
              className="unit-hpfill"
              style={{ width: `${(unit.currentHp / unit.maxHp) * 100}%` }}
            />
            <span className="unit-barval unit-hpval">{unit.currentHp}/{unit.maxHp}</span>
          </div>
          {/* Barre d'AP (jaune) — visible pour les héros qui ont des AP. */}
          {unit.type === 'Hero' && unit.maxAp ? (
            <div className="unit-apbar">
              <div
                className="unit-apfill"
                style={{ width: `${(unit.currentAp! / unit.maxAp) * 100}%` }}
              />
              <span className="unit-barval unit-apval">{unit.currentAp}/{unit.maxAp}</span>
            </div>
          ) : null}
          {/* Barre de PT (violet) — visible pour l'Eon invoqué. */}
          {unit.isEon && unit.maxTransePoint ? (
            <div className="unit-tpbar">
              <div
                className="unit-tpfill"
                style={{ width: `${((unit.currentTransePoint ?? 0) / unit.maxTransePoint) * 100}%` }}
              />
              <span className="unit-barval unit-tpval">{unit.currentTransePoint}/{unit.maxTransePoint}</span>
            </div>
          ) : null}
        </div>
        {(unit.status ?? []).length > 0 && (
          <span className="unit-status-icons">
            {unit.status.map((s, si) => (
              <span
                key={si}
                className={`status-icon ${fx.includes(`fx-status-${s.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`) ? 'fx-status-new' : ''}`}
                title={s.name}
              >
                {(() => { const ic = statusIcon(s.name); return ic.k ? <Icon k={ic.k} size={16} fallback={ic.emoji} /> : ic.emoji; })()}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
