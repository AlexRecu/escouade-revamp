// Onglet Sorts (ou Outil pour le Ninja) de la fiche personnage.

import type { PartyMember } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import SkillDemo from '../SkillDemo';
import Icon from '../Icon';
import { targetLabel, isOutOfCombatHeal, NINJA_TOOL_MP_COST, NINJA_TOOLS } from './charUtils';

type Props = {
  member: PartyMember;
  actions: GameActions;
  /** true si un combat est en cours (désactive l'usage). */
  inCombat?: boolean;
  /** Membres de l'équipe (PV/MP à jour) — pour cibler un soin hors combat. */
  members?: PartyMember[];
  /** true si le membre est un Ninja (l'onglet devient « Outil »). */
  isNinja: boolean;
  /** true si le membre est un Mage bleu (peut oublier les sorts). */
  isBlueMage: boolean;
  /** Sort déplié pour la démo animée (nom, null = aucun). */
  demoSpell: string | null;
  setDemoSpell: (v: string | null) => void;
  /** Sort de soin en cours de ciblage (nom, null = aucun). */
  healSpell: string | null;
  setHealSpell: (v: string | null) => void;
};

export default function CharSpellsTab({
  member, actions, inCombat, members, isNinja, isBlueMage,
  demoSpell, setDemoSpell, healSpell, setHealSpell,
}: Props) {
  return (
    <section className="char-detail-section">
      {isNinja ? (
        <>
          <h4><Icon k="scroll" size={16} /> Outils ninja</h4>
          <p className="char-detail-empty">
            Créez un parchemin ninja (utilisable en combat sur un ennemi).
            Chaque outil coûte <b>{NINJA_TOOL_MP_COST} PM</b> à infuser.
            Capacité : <b>{member.nbTools ?? 0}/{member.nbToolsCap ?? 0}</b> · PM : <b>{member.mp}/{member.maxMp}</b>.
          </p>
          <ul className="char-detail-list">
            {NINJA_TOOLS.map((t) => {
              const atCap = (member.nbTools ?? 0) >= (member.nbToolsCap ?? 0);
              const noMp = (member.mp ?? 0) < NINJA_TOOL_MP_COST;
              return (
                <li key={t.name} className="char-detail-spell-row char-detail-skill-row">
                  <span className="char-detail-item-name">
                    <Icon k="scroll" size={14} /> {t.name}
                  </span>
                  <span className="char-detail-item-meta">{t.desc} · {NINJA_TOOL_MP_COST} PM</span>
                  <button
                    className="char-detail-bag-btn"
                    disabled={atCap || inCombat || noMp}
                    title={atCap ? 'Capacité d\'outils atteinte' : inCombat ? 'Indisponible en combat' : noMp ? `Pas assez de PM (${NINJA_TOOL_MP_COST} requis)` : `Créer ${t.name} (-${NINJA_TOOL_MP_COST} PM)`}
                    onClick={() => actions.craftTool(member.id, t.name)}
                  >
                    Créer
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <h4><Icon k="spell" size={16} /> Sorts</h4>
          {member.spells && member.spells.length > 0 ? (
            <ul className="char-detail-list">
              {member.spells.map((s) => {
                // Un personnage KO (0 PV) ne peut plus lancer de sort de soin.
                const canCast = !inCombat && !member.isDead && isOutOfCombatHeal(s);
                const isRevive = s.name.startsWith('Vie');
                const open = demoSpell === s.name;
                return (
                  <li
                    key={s.name}
                    title={s.description}
                    className={`char-detail-spell-row char-detail-skill-row${open ? ' open' : ''}`}
                    onClick={() => setDemoSpell(open ? null : s.name)}
                  >
                    <span className="char-detail-item-name">
                      {s.name}
                      <span className="char-detail-skill-hint" aria-hidden>{open ? ' ▲' : ' ▶'}</span>
                    </span>
                    <span className="char-detail-item-meta">
                      {s.mpCost != null ? `${s.mpCost} PM` : '—'} · {targetLabel(s.target)}
                    </span>
                    {canCast && (
                      <button
                        className="char-detail-bag-btn"
                        onClick={(e) => { e.stopPropagation(); setHealSpell(healSpell === s.name ? null : s.name); }}
                        title={isRevive ? 'Ranime un allié mort' : 'Soigne un allié (hors combat)'}
                      >
                        {healSpell === s.name ? 'Annuler' : 'Lancer'}
                      </button>
                    )}
                    {isBlueMage && (
                      <button
                        className="char-detail-bag-btn char-detail-forget-btn"
                        onClick={(e) => { e.stopPropagation(); actions.forgetAbility(member.id, s.name); }}
                        title="Oublier ce sort appris (libère un emplacement)"
                      >
                        Oublier
                      </button>
                    )}
                    {open && (
                      <SkillDemo
                        member={member}
                        kind="spell"
                        skill={{
                          name: s.name,
                          target: s.target,
                          description: s.description,
                          range: 0,
                          power: s.power ?? null,
                          hp: s.hp ?? null,
                          hpCost: s.hpCost ?? 0,
                          status: s.status ?? null,
                          element: s.element,
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="char-detail-empty">Aucun sort débloqué.</p>
          )}

          {/* Ciblage d'un sort de soin : liste des alliés à soigner/ranimer. */}
          {healSpell && members && (
            <div className="char-detail-heal-targets">
              <p className="char-detail-heal-title">
                Cible de <b>{healSpell}</b> :
              </p>
              <div className="char-detail-heal-list">
                {members.map((m) => {
                  const isRevive = healSpell.startsWith('Vie');
                  // Soin/Grâce : allié vivant pas à PV pleins. Vie : allié mort.
                  const valid = isRevive
                    ? m.isDead
                    : !m.isDead && m.hp < m.maxHp;
                  return (
                    <button
                      key={m.id}
                      className="char-detail-heal-target"
                      disabled={!valid}
                      title={
                        valid
                          ? `Lancer ${healSpell} sur ${m.name}`
                          : isRevive
                            ? `${m.name} n'est pas mort`
                            : m.isDead
                              ? `${m.name} est KO`
                              : `${m.name} est à PV pleins`
                      }
                      onClick={() => {
                        actions.castSpell(member.id, m.id, healSpell);
                        setHealSpell(null);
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
            </div>
          )}
        </>
      )}
    </section>
  );
}
