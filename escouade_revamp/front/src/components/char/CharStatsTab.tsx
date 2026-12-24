// Onglet Stats de la fiche personnage : XP + 7 stats + passifs.

import type { PartyMember } from '../../types/game';
import Icon from '../Icon';
import { STAT_LABELS } from './charUtils';

type Props = {
  member: PartyMember;
  /** Bonus d'Intelligence du passif Sceptre « Résonance arcanique ». */
  scepterIntBonus: number;
};

export default function CharStatsTab({ member, scepterIntBonus }: Props) {
  const stats = member.stats;
  return (
    <>
      <section className="char-detail-section">
        <h4><Icon k="xp" size={16} /> Expérience</h4>
        <div className="char-detail-xp">
          <div className="char-detail-xp-row">
            <span className="char-detail-xp-label">XP cumulée</span>
            <span className="char-detail-xp-value">{member.xp ?? 0}</span>
          </div>
          {member.xpToNext != null && member.xpNeeded ? (
            <>
              <div className="char-detail-xpbar">
                <div
                  className="char-detail-xpfill"
                  style={{
                    width: `${Math.min(100, Math.max(0, ((member.xpNeeded - member.xpToNext) / member.xpNeeded) * 100))}%`,
                  }}
                />
              </div>
              <div className="char-detail-xp-row">
                <span className="char-detail-xp-label">Prochain niveau</span>
                <span className="char-detail-xp-value">
                  {member.xpToNext} XP restantes
                </span>
              </div>
            </>
          ) : (
            <p className="char-detail-empty">Niveau maximum atteint.</p>
          )}
        </div>
      </section>

      {/* Statistiques */}
      {stats && (
        <section className="char-detail-section">
          <h4>📊 Statistiques</h4>
          <div className="char-detail-stats">
            {STAT_LABELS.map((s) => (
              <div key={s.key} className="char-detail-stat" data-desc={s.desc}>
                <span className="char-detail-stat-label">{s.label}</span>
                <span className="char-detail-stat-value">
                  {stats[s.key]}
                  {s.key === 'intelligence' && scepterIntBonus > 0 && (
                    <span className="char-detail-stat-bonus" title="Focus arcanique du sceptre">
                      {' '}+{scepterIntBonus}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Passifs de classe (spécialité + passifs dérivés). */}
      {member.passives && member.passives.length > 0 && (
        <section className="char-detail-section">
          <h4><Icon k="skill" size={16} /> Passifs</h4>
          <ul className="char-detail-passives">
            {member.passives.map((p, i) => (
              <li key={i} className="char-detail-passive">{p}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
