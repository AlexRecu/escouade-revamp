// Onglet Équipement de la fiche personnage : armes équipables + équipement.

import type { PartyMember } from '../../types/game';
import { weaponIconKey, weaponLabel, weaponStatLabel, weaponRangeLabel, weaponTrait } from '../../utils/weapons';
import Icon from '../Icon';

type Props = {
  member: PartyMember;
};

export default function CharEquipTab({ member }: Props) {
  return (
    <>
      <section className="char-detail-section">
        <h4><Icon k="sword" size={16} /> Armes équipables</h4>
        {member.equippableWeapons && member.equippableWeapons.length > 0 ? (
          <div className="char-detail-equipable">
            {member.equippableWeapons.map((wt) => (
              <span key={wt} className="char-detail-equipable-chip">
                <Icon k={weaponIconKey(wt)} size={16} /> {weaponLabel(wt)}
              </span>
            ))}
          </div>
        ) : (
          <p className="char-detail-empty">Aucune arme.</p>
        )}
      </section>

      {/* Subtilités des types d'armes équipables (passifs mécaniques). */}
      {member.equippableWeapons && member.equippableWeapons.length > 0 && (
        <section className="char-detail-section">
          <h4><Icon k="sword" size={16} /> Subtilités des armes</h4>
          <ul className="char-detail-traits">
            {member.equippableWeapons
              .map((wt) => ({ wt, trait: weaponTrait(wt) }))
              .filter((x) => x.trait)
              .map((x) => (
                <li key={x.wt} className="char-detail-trait">
                  <span className="char-detail-trait-name">
                    <Icon k={weaponIconKey(x.wt)} size={14} /> {weaponLabel(x.wt)}
                  </span>
                  <span className="char-detail-trait-desc">{x.trait}</span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* Équipement (armes équipées, avec attaque et statut) */}
      <section className="char-detail-section">
        <h4><Icon k="sword" size={16} /> Équipement</h4>
        <div className="char-detail-equip">
          <div className="char-detail-equip-row">
            <span className="char-detail-equip-label">Main droite</span>
            {member.rightHand ? (
              <span className="char-detail-weapon">
                <span className="shop-weapon-emoji"><Icon k={weaponIconKey(member.rightHand.weaponType)} size={18} /></span>
                {member.rightHand.name}
                {weaponStatLabel(member.rightHand) ? (
                  <span className="char-detail-atq">{weaponStatLabel(member.rightHand)}</span>
                ) : null}
                {weaponRangeLabel(member.rightHand) ? (
                  <span className="char-detail-range" title="Portée">{weaponRangeLabel(member.rightHand)}</span>
                ) : null}
                {member.rightHand.status ? (
                  <span className="char-detail-status">{member.rightHand.status}</span>
                ) : null}
              </span>
            ) : (
              <span>—</span>
            )}
          </div>
          <div className="char-detail-equip-row">
            <span className="char-detail-equip-label">Main gauche</span>
            {member.leftHand ? (
              <span className="char-detail-weapon">
                <span className="shop-weapon-emoji"><Icon k={weaponIconKey(member.leftHand.weaponType)} size={18} /></span>
                {member.leftHand.name}
                {weaponStatLabel(member.leftHand) ? (
                  <span className="char-detail-atq">{weaponStatLabel(member.leftHand)}</span>
                ) : null}
                {weaponRangeLabel(member.leftHand) ? (
                  <span className="char-detail-range" title="Portée">{weaponRangeLabel(member.leftHand)}</span>
                ) : null}
                {member.leftHand.status ? (
                  <span className="char-detail-status">{member.leftHand.status}</span>
                ) : null}
              </span>
            ) : (
              <span>—</span>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
