// Onglet Compétences de la fiche personnage.

import type { PartyMember } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import { skillRangeLabel } from '../../utils/weapons';
import SkillDemo from '../SkillDemo';
import Icon from '../Icon';
import { targetLabel } from './charUtils';

type Props = {
  member: PartyMember;
  actions: GameActions;
  /** true si le membre est un Mage bleu (peut oublier les capacités). */
  isBlueMage: boolean;
  /** Compétence dépliée pour la démo animée (nom, null = aucune). */
  demoSkill: string | null;
  setDemoSkill: (v: string | null) => void;
};

export default function CharSkillsTab({ member, actions, isBlueMage, demoSkill, setDemoSkill }: Props) {
  return (
    <section className="char-detail-section">
      <h4>
        <Icon k="skill" size={16} /> Compétences
        {isBlueMage && member.learnSlots && (
          <span
            className={`char-detail-slots ${member.learnSlots.learned >= member.learnSlots.slots ? 'char-detail-slots-full' : ''}`}
            title="Capacités apprises (sorts + compétences) / slots d'apprentissage disponibles. Oubliez une capacité pour libérer un slot."
          >
            {member.learnSlots.learned}/{member.learnSlots.slots} slots
          </span>
        )}
      </h4>
      {member.skills && member.skills.length > 0 ? (
        <ul className="char-detail-list">
          {member.skills.map((s) => {
            const open = demoSkill === s.name;
            return (
              <li
                key={s.name}
                className={`char-detail-skill-row${open ? ' open' : ''}`}
                title={s.description}
                onClick={() => setDemoSkill(open ? null : s.name)}
              >
                <span className="char-detail-item-name">
                  {s.name}
                  <span className="char-detail-skill-hint" aria-hidden>{open ? ' ▲' : ' ▶'}</span>
                </span>
                <span className="char-detail-item-meta">
                  {s.apCost} AP{s.mpCost ? ` · ${s.mpCost} PM` : ''}{s.hpCost ? ` · ${s.hpCost} PV` : ''} · {targetLabel(s.target)} · {skillRangeLabel(s)}
                </span>
                {isBlueMage && s.name !== 'Scan' && s.name !== 'Apprendre' && (
                  <button
                    className="char-detail-bag-btn char-detail-forget-btn"
                    onClick={(e) => { e.stopPropagation(); actions.forgetAbility(member.id, s.name); }}
                    title="Oublier cette compétence apprise (libère un emplacement)"
                  >
                    Oublier
                  </button>
                )}
                {open && <SkillDemo member={member} skill={s} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="char-detail-empty">Aucune compétence débloquée.</p>
      )}
    </section>
  );
}
