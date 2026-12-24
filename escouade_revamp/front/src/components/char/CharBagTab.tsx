// Onglet Sac de la fiche personnage : consommables / armes / spéciaux.

import type { PartyMember, BagItem } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import { weaponIconKey, weaponStatLabel, weaponRangeLabel } from '../../utils/weapons';
import { consumableIconKey } from '../../utils/consumables';
import MonstronomiconView from '../MonstronomiconView';
import Icon from '../Icon';
import { NON_TARGETABLE_ITEMS } from './charUtils';

type Props = {
  member: PartyMember;
  actions: GameActions;
  /** true si un combat est en cours (désactive l'équipement/usage). */
  inCombat?: boolean;
  /** Membres de l'équipe (PV/MP à jour) — pour cibler un objet. */
  members?: PartyMember[];
  /** Consommables du sac commun groupés par nom. */
  consumableGroups: { name: string; count: number; description: string; id: string; revive: boolean }[];
  /** Armes du sac commun non portées par le membre affiché. */
  bagWeapons: BagItem[];
  /** Objets spéciaux du sac commun (type "special" ou "quest"). */
  specialItems: BagItem[];
  /** Onglet actif du sac : consommables, armes ou spéciaux. */
  bagTab: 'consumable' | 'weapon' | 'special';
  setBagTab: (v: 'consumable' | 'weapon' | 'special') => void;
  /** Consommable en cours de ciblage (id, null = aucun). */
  useItemTarget: string | null;
  setUseItemTarget: (v: string | null) => void;
  /** Monstronomicon ouvert (fiche consultable). */
  monoOpen: boolean;
  setMonoOpen: (v: boolean) => void;
};

export default function CharBagTab({
  member, actions, inCombat, members,
  consumableGroups, bagWeapons, specialItems,
  bagTab, setBagTab, useItemTarget, setUseItemTarget, monoOpen, setMonoOpen,
}: Props) {
  return (
    <section className="char-detail-section">
      <h4><Icon k="bag" size={16} /> Sac commun</h4>
      <div className="char-detail-bag-tabs">
        <button
          className={bagTab === 'consumable' ? 'char-detail-bag-tab active' : 'char-detail-bag-tab'}
          onClick={() => setBagTab('consumable')}
        >
          Consommables
        </button>
        <button
          className={bagTab === 'weapon' ? 'char-detail-bag-tab active' : 'char-detail-bag-tab'}
          onClick={() => setBagTab('weapon')}
        >
          Armes
        </button>
        <button
          className={bagTab === 'special' ? 'char-detail-bag-tab active' : 'char-detail-bag-tab'}
          onClick={() => setBagTab('special')}
        >
          Spéciaux
        </button>
      </div>

      {bagTab === 'consumable' ? (
        consumableGroups.length > 0 ? (
          <ul className="char-detail-list">
            {consumableGroups.map((g) => {
              const cIcon = consumableIconKey(g.name);
              return (
              <li key={g.name} className="char-detail-bag-item" title={g.description}>
                <span className="char-detail-item-name">
                  {cIcon && <span className="shop-weapon-emoji"><Icon k={cIcon} size={18} /></span>}
                  {g.name}
                  {g.count > 1 && <span className="bag-count"> ×{g.count}</span>}
                </span>
                <button
                  className="char-detail-bag-btn"
                  onClick={() => {
                    // Objet d'équipe (Bois / Repousse / Corde Sortie) :
                    // usage direct, pas de cible. Sinon : ciblage d'un allié.
                    if (NON_TARGETABLE_ITEMS.has(g.name)) {
                      actions.useItem(member.id, g.id);
                    } else {
                      setUseItemTarget(useItemTarget === g.id ? null : g.id);
                    }
                  }}
                  disabled={inCombat || member.isDead}
                  title={
                    inCombat
                      ? 'Indisponible pendant le combat (voir Objets)'
                      : member.isDead
                        ? 'KO : indisponible'
                        : NON_TARGETABLE_ITEMS.has(g.name)
                          ? 'Utiliser'
                          : 'Choisir une cible'
                  }
                >
                  {NON_TARGETABLE_ITEMS.has(g.name) ? 'Utiliser' : 'Cibler'}
                </button>
              </li>
              );
            })}
          </ul>
        ) : (
          <p className="char-detail-empty">Aucun consommable.</p>
        )
      ) : bagTab === 'weapon' ? (
        bagWeapons.length > 0 ? (
        <ul className="char-detail-list">
          {bagWeapons.map((item) => {
            const canRight = member.equippableWeapons?.includes(item.weaponType ?? '');
            return (
              <li key={item.id} className="char-detail-bag-item" title={item.description}>
                <span className="char-detail-item-name">
                  <span className="shop-weapon-emoji"><Icon k={weaponIconKey(item.weaponType)} size={18} /></span>
                  {item.name}
                  {weaponStatLabel(item) ? (
                    <span className="char-detail-atq"> {weaponStatLabel(item)}</span>
                  ) : null}
                  {weaponRangeLabel(item) ? (
                    <span className="char-detail-range" title="Portée"> {weaponRangeLabel(item)}</span>
                  ) : null}
                  {item.status ? (
                    <span className="char-detail-status"> {item.status}</span>
                  ) : null}
                </span>
                <span className="char-detail-bag-actions">
                  <button
                    className="char-detail-bag-btn"
                    onClick={() => actions.equip(member.id, item.id, 'right')}
                    disabled={inCombat || !canRight}
                    title={
                      inCombat
                        ? 'Indisponible pendant le combat'
                        : canRight
                          ? 'Équiper en main droite'
                          : 'Type d\'arme non équipables par cette classe'
                    }
                  >
                    Main D
                  </button>
                  <button
                    className="char-detail-bag-btn"
                    onClick={() => actions.equip(member.id, item.id, 'left')}
                    disabled={inCombat || !member.canDualWield || !canRight}
                    title={
                      inCombat
                        ? 'Indisponible pendant le combat'
                        : !member.canDualWield
                          ? 'Réservé au passif Double Armement / Double poings'
                          : !canRight
                            ? 'Type d\'arme non équipables par cette classe'
                            : 'Équiper en main gauche'
                    }
                  >
                    Main G
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
        ) : (
          <p className="char-detail-empty">Aucune arme dans le sac.</p>
        )
      ) : (
        /* Onglet Spéciaux : objets de quête, Monstronomicon, pièce marquée. */
        specialItems.length > 0 ? (
          <ul className="char-detail-list">
            {specialItems.map((item) => {
              const isMono = item.name === 'Monstronomicon';
              const canOpen = isMono && !!member.monstronomicon;
              const monoLevel = member.monstronomiconLevel;
              return (
                <li key={item.id} className="char-detail-bag-item" title={item.description}>
                  <span className="char-detail-item-name">
                    <Icon k={isMono ? 'book' : 'medal'} size={16} />{' '}
                    {item.name}
                    {isMono && monoLevel != null && (
                      <span
                        className="char-detail-mono-level"
                        title={`Peut étudier les monstres de rang ${monoLevel} et moins (les classes sont toujours scannables).`}
                      >
                        · Niv. {monoLevel}
                      </span>
                    )}
                  </span>
                  {isMono ? (
                    <button
                      className="char-detail-bag-btn"
                      onClick={() => setMonoOpen(!monoOpen)}
                      disabled={!canOpen}
                      title={canOpen ? (monoOpen ? 'Fermer' : 'Ouvrir le Monstronomicon') : 'Réservé au Mage bleu'}
                    >
                      {monoOpen ? 'Fermer' : 'Ouvrir'}
                    </button>
                  ) : (
                    <span className="char-detail-special-tag">non vendable</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="char-detail-empty">Aucun objet spécial.</p>
        )
      )}

      {/* Fiche du Monstronomicon (Monstres étudiés). */}
      {bagTab === 'special' && monoOpen && member.monstronomicon && (
        <MonstronomiconView entries={member.monstronomicon} />
      )}

      {/* Ciblage d'un consommable : liste des alliés à soigner/ranimer. */}
      {useItemTarget && members && (() => {
        const g = consumableGroups.find((x) => x.id === useItemTarget);
        if (!g) return null;
        const isRevive = g.revive;
        return (
          <div className="char-detail-heal-targets">
            <p className="char-detail-heal-title">
              Cible de <b>{g.name}</b> :
            </p>
            <div className="char-detail-heal-list">
              {members.map((m) => {
                // Réanimation (Queue de phénix) : allié mort. Soin/statut :
                // allié vivant.
                const valid = isRevive ? m.isDead : !m.isDead;
                return (
                  <button
                    key={m.id}
                    className="char-detail-heal-target"
                    disabled={!valid}
                    title={
                      valid
                        ? `Utiliser ${g.name} sur ${m.name}`
                        : isRevive
                          ? `${m.name} n'est pas mort`
                          : `${m.name} est KO`
                    }
                    onClick={() => {
                      actions.useItem(member.id, g.id, m.id);
                      setUseItemTarget(null);
                    }}
                  >
                    <span>{m.name}</span>
                    <span className="char-detail-heal-hp">
                      {m.isDead ? 'KO' : `${m.hp}/${m.maxHp} PV`}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              className="char-detail-heal-cancel"
              onClick={() => setUseItemTarget(null)}
            >
              Annuler
            </button>
          </div>
        );
      })()}
    </section>
  );
}
