// Panneau boutique (acheter / revendre / équiper).

import { useEffect, useMemo, useState } from 'react';
import type { GameState, ShopItem, BagItem } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import type { Status } from '../../types/world';
import { fetchStatuses } from '../../api/client';
import { weaponIconKey, weaponStatLabel, weaponRangeLabel, canEquip } from '../../utils/weapons';
import { consumableIconKey } from '../../utils/consumables';
import Icon from '../Icon';

/** Effet d'un élément (affiché au survol de la chip). */
const ELEMENT_EFFECTS: Record<string, string> = {
  "Feu": "Élément Feu.",
  "Glace": "Élément Glace.",
  "Foudre": "Élément Foudre.",
  "Air": "Élément Air.",
  "Sacré": "Élément Sacré.",
  "Ténèbre": "Élément Ténèbre.",
};

/**
 * Ligne d'objet de la boutique (layout compact) :
 *  - Ligne 1 : nom (+ catégorie en sous-titre) · « Atq X » · prix · [Acheter] · « En stock : N »
 *  - Ligne 2 : description (italique, petite).
 */
function ShopItemRow({
  item,
  stock,
  onBuy,
  canBuy,
  statuses,
  equippable,
}: {
  item: ShopItem;
  stock: number;
  onBuy: () => void;
  canBuy: boolean;
  /** Statuts chargés depuis l'API (pour les tooltips + icônes des chips). */
  statuses: Map<string, Status>;
  /**
   * Pour une arme : le personnage courant peut-il l'équiper ? `false` → la
   * ligne est grisée et l'achat désactivé (prévenir le "Cannot equip").
   * `undefined` = pas une arme (pas de grisé).
   */
  equippable?: boolean;
}) {
  const isWeapon = item.kind === 'weapon';
  // Stat compacte (ex. « Force +5 », « Force/Dextérité +2/+2 ») + portée.
  const statLabel = isWeapon ? weaponStatLabel(item) : '';
  const rangeLabel = isWeapon ? weaponRangeLabel(item) : '';
  // Chips statut / élément (armes) : affichées à côté de la stat.
  const statusChip = isWeapon && item.status ? item.status : null;
  const elementChip = isWeapon && item.element ? item.element : null;
  // Clé d'icône : type d'arme (ex. sword) ou consommable (ex. potionRed).
  const iconKey = isWeapon
    ? weaponIconKey(item.weaponType)
    : item.kind === 'consumable'
      ? consumableIconKey(item.name)
      : null;
  // Tooltip du statut : effet + contre-statut (depuis statuses_data.json).
  const statusInfo = statusChip ? statuses.get(statusChip) : undefined;
  const statusTitle = statusInfo
    ? statusInfo.counterItem
      ? `${statusInfo.description} (Contre : ${statusInfo.counterItem})`
      : statusInfo.description
    : statusChip ?? '';
  const greyed = equippable === false;
  return (
    <li className={`shop-item${greyed ? ' shop-item-disabled' : ''}`}>
      <div className="shop-item-row">
        <span className="shop-name">
          {iconKey ? <span className="shop-weapon-emoji"><Icon k={iconKey} size={18} /> {item.name}</span> : <span>{item.name}</span>} 
          {(statusChip || elementChip) ? (
            <span className="shop-meta">
              {statusChip ? (
                <span
                  className={`shop-chip shop-chip-status ${statusInfo?.statusType === 'boon' ? 'shop-chip-boon' : ''}`}
                  title={statusTitle}
                >
                  {statusInfo?.icon ? `${statusInfo.icon} ` : ''}{statusChip}
                </span>
              ) : null}
              {elementChip ? (
                <span
                  className="shop-chip shop-chip-element"
                  title={ELEMENT_EFFECTS[elementChip] ?? elementChip}
                >
                  {elementChip}
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
        {(statLabel || rangeLabel) ? (
            <span className="shop-meta">
              {statLabel ? <span className="shop-stat">{statLabel}</span> : null}
              {rangeLabel ? (
                <span className="shop-range" title="Portée augmentée">{rangeLabel}</span>
              ) : null}
            </span>
          ) : null}
        <span className="shop-price">{item.price} or</span>
        <button
          onClick={onBuy}
          disabled={!canBuy || greyed}
          title={greyed ? 'Votre classe ne peut pas équiper ce type d\'arme' : undefined}
        >
          Acheter
        </button>
      </div>
      {/* Stock en dessous de l'or / acheter, aligné en fin de ligne. */}
      <div className="shop-item-foot">
        <span className="shop-stock">En stock : {stock}</span>
      </div>
      {item.effect ? <p className="shop-desc">{item.effect}</p> : null}
    </li>
  );
}

export default function ShopPanel({ state, actions, onClose }: { state: GameState; actions: GameActions; onClose: () => void }) {
  const [tab, setTab] = useState<'buy' | 'sell'>('buy');
  // Statuts (armes + sorts) chargés depuis l'API — source unique des effets.
  const [statuses, setStatuses] = useState<Map<string, Status>>(new Map());
  useEffect(() => {
    let cancelled = false;
    fetchStatuses()
      .then((list) => {
        if (!cancelled) setStatuses(new Map(list.map((s) => [s.name, s])));
      })
      .catch(() => { /* les chips retombent sur leur nom */ });
    return () => { cancelled = true; };
  }, []);
  const buyer = state.party.members[0];
  const gold = state.party.gold; // pot commun
  // Armes dans l'ordre d'apparition du fichier all_items.json (pas de
  // séparation Force / Dextérité — la catégorie est portée par le sous-titre).
  const weapons = state.shop.filter((i) => i.kind === 'weapon');
  const consumables = state.shop.filter((i) => i.kind === 'consumable');
  const sharedBag = state.party.bag ?? [];
  const bagWeapons = sharedBag.filter((i) => i.type === 'weapon');

  // Nombre d'objets déjà en stock, **sur toute l'équipe** (sac commun + armes
  // équipées en main droite/gauche), par nom. On **dédoublonne par id** pour
  // ne compter qu'une fois (le bouclier de classe n'est que dans la main gauche).
  const stockByName = new Map<string, number>();
  {
    const seen = new Set<string>();
    const add = (it: { id: string; name: string }) => {
      if (seen.has(it.id)) return;
      seen.add(it.id);
      stockByName.set(it.name, (stockByName.get(it.name) ?? 0) + 1);
    };
    for (const it of sharedBag) add(it);
    for (const m of state.party.members) {
      if (m.rightHand) add(m.rightHand);
      if (m.leftHand) add(m.leftHand);
    }
  }
  const stockOf = (name: string) => stockByName.get(name) ?? 0;

  // **Tri automatique du sac commun** : on suit l'ordre d'apparition de
  // all_items.json (représenté par `state.shop`, déjà ordonné). Les objets
  // absents de la boutique (armes rares, objets de classe…) sont rangés à la
  // fin, triés par nom. Les **doublons** sont regroupés (x2, x3…) : on vend
  // l'instance représentative, le compteur indique le stock.
  const bagGroups = useMemo(() => {
    const shopOrder = new Map<string, number>();
    state.shop.forEach((s, i) => {
      if (!shopOrder.has(s.name)) shopOrder.set(s.name, i);
    });
    // Une arme portée par n'importe quel membre ne peut pas être revendue.
    const equippedIds = new Set<string>();
    for (const m of state.party.members) {
      if (m.rightHand) equippedIds.add(m.rightHand.id);
      if (m.leftHand) equippedIds.add(m.leftHand.id);
    }
    const groups = new Map<string, { item: BagItem; count: number }>();
    for (const it of sharedBag) {
      if (equippedIds.has(it.id)) continue;
      // Les objets spéciaux (Monstronomicon, pièce marquée) et de quête ne
      // sont **pas revendables** : on ne les liste pas dans le sac à revendre.
      if (it.type === 'special' || it.type === 'quest') continue;
      const g = groups.get(it.name);
      if (g) g.count += 1;
      else groups.set(it.name, { item: it, count: 1 });
    }
    const arr = Array.from(groups.values());
    arr.sort((a, b) => {
      const ia = shopOrder.get(a.item.name) ?? Number.MAX_SAFE_INTEGER;
      const ib = shopOrder.get(b.item.name) ?? Number.MAX_SAFE_INTEGER;
      if (ia !== ib) return ia - ib;
      return a.item.name.localeCompare(b.item.name, 'fr');
    });
    return arr;
  }, [sharedBag, state.party.members, state.shop]);

  return (
    <div className="panel-scroll">
      <div className="shop-tabs">
        <button
          className={tab === 'buy' ? 'shop-tab active' : 'shop-tab'}
          onClick={() => setTab('buy')}
        >
          Acheter
        </button>
        <button
          className={tab === 'sell' ? 'shop-tab active' : 'shop-tab'}
          onClick={() => setTab('sell')}
        >
          Vendre
        </button>
      </div>

      <p className="hint">Pot commun : <b>{Math.round(gold * 100) / 100}</b> or</p>

      {tab === 'buy' ? (
        <>
          {weapons.length > 0 && (
            <>
              <h5>Armes</h5>
              <ul className="shop-list">
                {weapons.map((item) => (
                  <ShopItemRow
                    key={item.name}
                    item={item}
                    stock={stockOf(item.name)}
                    onBuy={() => actions.buy(item.name)}
                    canBuy={gold >= item.price}
                    statuses={statuses}
                    equippable={canEquip(buyer?.equippableWeapons, item.weaponType)}
                  />
                ))}
              </ul>
            </>
          )}

          <h5>Consommables</h5>
          <ul className="shop-list">
            {consumables.map((item) => (
              <ShopItemRow
                key={item.name}
                item={item}
                stock={stockOf(item.name)}
                onBuy={() => actions.buy(item.name)}
                canBuy={gold >= item.price}
                statuses={statuses}
              />
            ))}
          </ul>

          {bagWeapons.length > 0 && (
            <>
              <h5>Équiper (sac)</h5>
              <ul className="shop-list">
                {bagWeapons.map((item) => (
                  <li key={item.id} className="shop-equip">
                    <span className="shop-name">{item.name}</span>
                    <button onClick={() => actions.equip(buyer!.id, item.id, 'right')}>Main D</button>
                    <button
                      onClick={() => actions.equip(buyer!.id, item.id, 'left')}
                      disabled={!buyer!.canDualWield}
                      title={
                        buyer!.canDualWield
                          ? 'Équiper en main gauche'
                          : 'Réservé au passif Double Armement (Chevalier Noir)'
                      }
                    >
                      Main G
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          {buyer && bagGroups.length > 0 ? (
            <>
              <h5>Revendre (sac)</h5>
              <ul className="shop-list">
                {bagGroups.map(({ item, count }) => (
                  <li key={item.id} className="shop-item">
                    <div className="shop-item-row">
                      <span className="shop-name">
                        {item.name}
                        {count > 1 && <span className="bag-count"> ×{count}</span>}
                      </span>
                      <span className="shop-price">~{Math.floor(item.purchasePrice / 2)} or</span>
                      <button onClick={() => actions.sell(item.id)}>Vendre</button>
                    </div>
                    {item.description ? <p className="shop-desc">{item.description}</p> : null}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="hint">Le sac est vide : rien à revendre.</p>
          )}
        </>
      )}
      <button onClick={onClose}>Fermer</button>
    </div>
  );
}
