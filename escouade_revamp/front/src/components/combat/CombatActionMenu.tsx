// Menu d'actions de l'unité courante (grille 3×2 + sous-menus + fin de tour).
//
// Réutilisé par le panneau latéral (desktop) ET le bottom-sheet (mobile).
// Le state d'interaction (mode, submenu, pendingAction…) reste dans
// `CombatView` ; ce composant le reçoit en props et émet les actions.

import type { CombatUnit, CombatActions } from '../../types/game';
import { skillRangeLabel } from '../../utils/weapons';
import { consumableIconKey } from '../../utils/consumables';
import Icon from '../Icon';
import type { Submenu } from './combatUtils';

type Props = {
  currentUnit: CombatUnit;
  actions: CombatActions;
  mode: 'idle' | 'move' | 'target' | 'moveEnemy';
  submenu: Submenu;
  pendingAction: {
    action: 'attack' | 'spell' | 'skill' | 'item';
    name?: string;
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any };
  } | null;
  /** Objets du sac groupés par nom (doublons empilés ×N). */
  groupedItems: { name: string; id: string; count: number; validTargets: string[] }[];
  isSamurai: boolean;
  isNinja: boolean;
  launchAction: (
    action: 'attack' | 'spell' | 'skill' | 'item',
    name?: string,
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any },
    validTargets?: string[]
  ) => void;
  toggleSubmenu: (cat: Submenu) => void;
  setSubmenu: (v: Submenu) => void;
  setMode: (v: 'idle' | 'move' | 'target' | 'moveEnemy') => void;
  setPendingAction: (v: Props['pendingAction']) => void;
  setMobileMenuOpen: (v: boolean) => void;
  onAct: (
    unitId: string,
    action: 'attack' | 'spell' | 'skill' | 'item' | 'combo' | 'summonEon',
    targetId: string | null,
    extra?: { spell?: { name: string }; skill?: { name: string }; item?: any; combo?: string[]; eon?: { name: string }; position?: { row: number; col: number } }
  ) => void;
  onFlee: () => void;
};

export default function CombatActionMenu({
  currentUnit, actions, mode, submenu, pendingAction, groupedItems,
  isSamurai, isNinja, launchAction, toggleSubmenu, setSubmenu, setMode,
  setPendingAction, setMobileMenuOpen, onAct, onFlee,
}: Props) {
  return (
    <>
      {/* Grille de catégories (style Pokémon). L'**Eon** a un menu réduit
          (Déplacer / Eon / Fuir) : il ne peut que lancer ses compétences
          (coût en PT). L'**Invocateur** a un bouton « Invoquer » en plus. */}
      <div className="action-grid">
        <button
          className={`action-cat ${mode === 'move' ? 'active' : ''}`}
          disabled={!actions.canMove}
          onClick={() => { setMobileMenuOpen(false); setMode(mode === 'move' ? 'idle' : 'move'); setPendingAction(null); setSubmenu('none'); }}
        >
          <Icon k="move" size={16} /> Déplacer
        </button>
        {currentUnit.isEon ? (
          <>
            <button
              className={`action-cat ${submenu === 'eon' ? 'active' : ''}`}
              disabled={actions.eonSkills.length === 0}
              onClick={() => toggleSubmenu('eon')}
            >
              <Icon k="eon" size={16} /> Eon
            </button>
            <button className="action-cat action-flee" onClick={onFlee}>
              <Icon k="flee" size={16} /> Fuir
            </button>
          </>
        ) : (
          <>
            <button
              className={`action-cat ${pendingAction?.action === 'attack' ? 'active' : ''}`}
              disabled={!actions.canAct || actions.attack.validTargets.length === 0}
              onClick={() => { setSubmenu('none'); launchAction('attack', undefined, undefined, actions.attack.validTargets); }}
            >
              <Icon k="attack" size={16} /> Attaquer
            </button>
            <button
              className={`action-cat ${submenu === 'items' ? 'active' : ''}`}
              disabled={!actions.canAct || actions.items.length === 0}
              onClick={() => toggleSubmenu('items')}
            >
              <Icon k="bag" size={16} /> Objets
            </button>
            <button
              className={`action-cat ${submenu === 'skills' ? 'active' : ''}`}
              disabled={!actions.canAct || actions.skills.length === 0}
              onClick={() => toggleSubmenu('skills')}
            >
              {isSamurai
                ? <><Icon k="combo" size={16} /> Combo</>
                : <><Icon k="skill" size={16} /> Compétences</>}
            </button>
            {isNinja ? (
              /* Le Ninja n'a pas de sorts (ceux-ci appartiennent à l'Assassin) :
                  le bouton « Sorts » est remplacé par « Outil » (parchemins). */
              <button
                className={`action-cat ${submenu === 'tools' ? 'active' : ''}`}
                disabled={!actions.canAct || actions.tools.length === 0}
                onClick={() => toggleSubmenu('tools')}
              >
                <Icon k="scroll" size={16} /> Outil
              </button>
            ) : (
              <button
                className={`action-cat ${submenu === 'spells' ? 'active' : ''}`}
                disabled={!actions.canAct || actions.spells.length === 0}
                onClick={() => toggleSubmenu('spells')}
              >
                <Icon k="spell" size={16} /> Sorts
              </button>
            )}
            {actions.canSummonEon && (
              <button
                className={`action-cat action-summon ${submenu === 'summon' ? 'active' : ''}`}
                disabled={!actions.canAct}
                onClick={() => toggleSubmenu('summon')}
              >
                <Icon k="summon" size={16} /> Invoquer
              </button>
            )}
            <button className="action-cat action-flee" onClick={onFlee}>
              <Icon k="flee" size={16} /> Fuir
            </button>
          </>
        )}
      </div>

      {/* Sous-menu : liste de la catégorie sélectionnée. */}
      {submenu === 'items' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>Objets</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {groupedItems.map((g) => (
              <button
                key={g.id}
                className={`submenu-item ${pendingAction?.name === g.id ? 'active' : ''}`}
                disabled={g.validTargets.length === 0}
                onClick={() => launchAction('item', g.id, { item: { id: g.id, name: g.name } }, g.validTargets)}
              >
                <Icon k={consumableIconKey(g.name) ?? 'potion'} size={16} /> {g.name}
                {g.count > 1 && <span className="bag-count"> ×{g.count}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {submenu === 'tools' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>Outils</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {actions.tools.map((t) => (
              <button
                key={t.id}
                className={`submenu-item ${pendingAction?.name === t.id ? 'active' : ''}`}
                disabled={t.validTargets.length === 0}
                onClick={() => launchAction('item', t.id, { item: { id: t.id, name: t.name } }, t.validTargets)}
              >
                <Icon k="scroll" size={16} /> {t.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {submenu === 'skills' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>{isSamurai ? 'Combo' : 'Compétences'}</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {actions.skills.map((sk) => {
              const notEnoughAp = currentUnit.currentAp! < sk.apCost;
              const notEnoughMp = (currentUnit.currentMp ?? 0) < (sk.mpCost ?? 0);
              const notEnoughHp = currentUnit.currentHp <= (sk.hpCost ?? 0);
              const noTarget = sk.validTargets.length === 0;
              // Explication de la grisaille : AP/MP/PV insuffisants, hors
              // de portée, ou compétence intrinsèquement désactivée
              // (ex. "Apprendre" sans slot). Affichée en tooltip.
              const disabledReason = sk.disabled
                ? sk.disabledReason ?? 'Indisponible'
                : notEnoughAp
                  ? `AP insuffisante (${sk.apCost} requis, ${currentUnit.currentAp} dispo)`
                  : notEnoughMp
                    ? `MP insuffisants (${sk.mpCost} requis, ${currentUnit.currentMp ?? 0} dispo)`
                    : notEnoughHp
                      ? `PV insuffisants (${sk.hpCost} requis, ${currentUnit.currentHp} dispo)`
                      : noTarget
                        ? 'Hors de portée — rapprochez-vous de la cible'
                        : null;
              return (
                <button
                  key={sk.name}
                  className={`submenu-item ${pendingAction?.name === sk.name ? 'active' : ''}`}
                  disabled={sk.disabled || notEnoughAp || notEnoughMp || notEnoughHp || noTarget}
                  title={disabledReason ? `${sk.description}\n⚠️ ${disabledReason}` : sk.description}
                  onClick={() => launchAction('skill', sk.name, { skill: { name: sk.name } }, sk.validTargets)}
                >
                  {sk.name}{' '}
                  <span className="action-cost">({sk.apCost} AP)</span>
                  {(sk.mpCost ?? 0) > 0 && (
                    <span className="action-cost action-cost-mp">({sk.mpCost} MP)</span>
                  )}
                  {(sk.hpCost ?? 0) > 0 && (
                    <span className="action-cost action-cost-hp">({sk.hpCost} PV)</span>
                  )}{' '}
                  <span className="action-range" title="Portée de ciblage">{skillRangeLabel(sk)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {submenu === 'spells' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>Sorts</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {actions.spells.map((sp) => (
              <button
                key={sp.name}
                className={`submenu-item ${pendingAction?.name === sp.name ? 'active' : ''}`}
                disabled={(currentUnit.currentMp ?? 0) < (sp.mpCost ?? 0) || sp.validTargets.length === 0}
                title={sp.description}
                onClick={() => launchAction('spell', sp.name, { spell: { name: sp.name } }, sp.validTargets)}
              >
                {sp.name} <span className="action-cost">({sp.mpCost ?? 0} MP)</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sous-menu : compétences de l'Eon (coût en PT). L'Eon peut en
          enchaîner plusieurs par tour (limitées par les PT restants). */}
      {submenu === 'eon' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>Eon · {currentUnit.currentTransePoint ?? 0} PT</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {actions.eonSkills.map((sk) => {
              const notEnoughTp = (currentUnit.currentTransePoint ?? 0) < sk.tp;
              const noTarget = sk.validTargets.length === 0;
              const disabledReason = notEnoughTp
                ? `PT insuffisants (${sk.tp} requis, ${currentUnit.currentTransePoint ?? 0} dispo)`
                : noTarget
                  ? 'Aucune cible à portée'
                  : null;
              return (
                <button
                  key={sk.name}
                  className={`submenu-item ${pendingAction?.name === sk.name ? 'active' : ''}`}
                  disabled={notEnoughTp || noTarget}
                  title={disabledReason ? `${sk.description}\n⚠️ ${disabledReason}` : sk.description}
                  onClick={() => launchAction('skill', sk.name, { skill: { name: sk.name } }, sk.validTargets)}
                >
                  {sk.name} <span className="action-cost">({sk.tp} PT)</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sous-menu : choix de l'Eon à invoquer (Invocateur). L'invocation
          consomme le tour ; l'Eon agit au tour suivant. */}
      {submenu === 'summon' && (
        <div className="submenu">
          <div className="submenu-header">
            <span>Invoquer un Eon</span>
            <button className="submenu-close" onClick={() => setSubmenu('none')}>✕</button>
          </div>
          <div className="submenu-list">
            {actions.summonableEons.map((name) => (
              <button
                key={name}
                className="submenu-item"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSubmenu('none');
                  onAct(currentUnit.id, 'summonEon', null, { eon: { name } });
                }}
              >
                <Icon k="summon" size={16} /> {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'target' && (
        <p className="combat-hint">Cliquez sur une cible clignotante pour valider.</p>
      )}
      {mode === 'move' && (
        <p className="combat-hint">Cliquez sur une case verte pour vous déplacer.</p>
      )}
    </>
  );
}
