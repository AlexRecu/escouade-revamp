import { useState } from 'react';
import type { Statistics, PartyMember } from '../types/game';
import type { PendingLevelUp, EvolutionView } from '../api/socket';
import Icon from './Icon';
import { classTokenUrl } from '../utils/tokens';

type Props = {
  /** Montées de niveau reportées (**une entrée par personnage**, points à répartir). */
  levelUps: PendingLevelUp[];
  /** Membres fusionnés (stats/PV/MP à jour) pour afficher les valeurs courantes. */
  members: PartyMember[];
  /** Soumet les choix : `allocations` = { stat → nb de points } (répartition
   *  libre) + l'évolution éventuelle (obligatoire si `lu.evolution`). */
  onSubmit: (choices: { characterId: string; allocations?: Record<string, number>; evolution?: string }[]) => void;
};

/**
 * Ordre d'affichage des 7 stats + leur rôle.
 */
const STAT_META: { key: keyof Statistics; label: string; short: string; desc: string }[] = [
  { key: 'strength', label: 'Force', short: 'F', desc: 'Fait plus de dégâts avec les armes basées sur la Force.' },
  { key: 'dexterity', label: 'Dextérité', short: 'D', desc: 'Fait plus de dégâts avec les armes basées sur la Dextérité.' },
  { key: 'endurance', label: 'Endurance', short: 'E', desc: 'Détermine le nombre de points de vie (PV). +1 Endu = +2 PV.' },
  { key: 'mana', label: 'Mana', short: 'M', desc: 'Détermine la quantité de points de magie (PM). +1 Mana = +1 PM.' },
  { key: 'intelligence', label: 'Intelligence', short: 'I', desc: 'Fait plus de dégâts avec les sorts.' },
  { key: 'perception', label: 'Perception', short: 'P', desc: 'Détecte les objets cachés et réduit les attaques des monstres.' },
  { key: 'charisma', label: 'Charisme', short: 'C', desc: 'Permet de négocier (baisser) les prix chez les marchands.' },
];

/** Libellés des stats pour l'affichage des bonus d'évolution. */
const EVO_STAT_LABELS: Record<string, string> = {
  strength: 'Force',
  dexterity: 'Dextérité',
  endurance: 'Endurance',
  mana: 'Mana',
  intelligence: 'Intelligence',
  perception: 'Perception',
  charisma: 'Charisme',
};

/**
 * Collapse d'une évolution de classe : en-tête cliquable (image + nom +
 * description) qui déplie le détail (passif, bonus de stats, capacités
 * débloquées) + un bouton de validation. La sélection est **obligatoire**
 * (pas de « Aucune ») : le joueur doit en choisir une.
 */
function EvolutionCollapse({
  evolution,
  selected,
  onConfirm,
}: {
  evolution: EvolutionView;
  selected: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const bonusEntries = (Object.entries(evolution.bonuses) as [string, number][]).filter(
    ([, v]) => v !== 0
  );
  return (
    <div className={`evo-collapse ${selected ? 'selected' : ''}`}>
      <button type="button" className="evo-collapse-header" onClick={() => setOpen((o) => !o)}>
        <img className="evo-collapse-img" src={classTokenUrl(evolution.name)} alt={evolution.name} />
        <div className="evo-collapse-titles">
          <span className="evo-collapse-name">{evolution.name}</span>
          <span className="evo-collapse-desc">{evolution.description}</span>
        </div>
        <span className={`evo-collapse-chevron ${open ? 'open' : ''}`}>▾</span>
      </button>
      {open && (
        <div className="evo-collapse-body">
          {evolution.specialAbility && (
            <div className="evo-collapse-passive">
              <span className="evo-collapse-passive-label">
                <Icon k="skill" size={13} /> Passif
              </span>
              <span>{evolution.specialAbility}</span>
            </div>
          )}
          <div className="evo-collapse-bonuses">
            <span className="evo-collapse-bonuses-label">Bonus de stats</span>
            <div className="evo-collapse-bonus-list">
              {bonusEntries.map(([k, v]) => (
                <span key={k} className={`evo-bonus ${v > 0 ? 'plus' : 'minus'}`}>
                  {EVO_STAT_LABELS[k]} {v > 0 ? `+${v}` : v}
                </span>
              ))}
              {evolution.apBonus ? (
                <span className="evo-bonus plus">AP +{evolution.apBonus}</span>
              ) : null}
            </div>
          </div>
          {(evolution.skills.length > 0 || evolution.spells.length > 0) && (
            <div className="evo-collapse-skills">
              <span className="evo-collapse-skills-label">Capacités débloquées</span>
              <div className="evo-collapse-skill-list">
                {evolution.skills.map((s) => (
                  <span key={s.name} className="evo-skill" title={s.description}>
                    <em>L{s.level}</em> {s.name}
                  </span>
                ))}
                {evolution.spells.map((s) => (
                  <span key={s.name} className="evo-skill spell" title="Sort">
                    <em>L{s.level}</em> {s.name}
                  </span>
                ))}
              </div>
            </div>
          )}
          <button type="button" className="evo-collapse-confirm" onClick={onConfirm}>
            {selected ? '✓ Évolution choisie' : `Évoluer en ${evolution.name}`}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Écran de choix de stat après un combat victorieux avec montée de niveau.
 *
 * Affiche les stats courantes du personnage + PV/MP. Quand le joueur
 * sélectionne une stat, l'impact est prévisualisé en **vert** (la stat
 * augmente de 1, et PV/MP augmentent si c'est Endurance/Mana). L'effet
 * n'est appliqué qu'à la validation.
 */
export default function StatChoiceModal({ levelUps, members, onSubmit }: Props) {
  // Répartition **libre** : allocations[characterId][stat] = nb de points
  // alloués à cette stat. Le joueur clique sur une stat pour +1 point.
  const [allocations, setAllocations] = useState<Record<string, Record<string, number>>>({});
  // Choix d'évolution par personnage (obligatoire si `lu.evolution`).
  const [evolutionChoices, setEvolutionChoices] = useState<Record<string, string>>({});

  // Le perso doit choisir une évolution (obligatoire) s'il y a des
  // évolutions disponibles.
  const isEvolutionLevel = (lu: PendingLevelUp) => !!lu.evolution && !!lu.evolutions?.length;

  const allocatedFor = (characterId: string) =>
    Object.values(allocations[characterId] ?? {}).reduce((a, b) => a + b, 0);
  const remainingFor = (lu: PendingLevelUp) => lu.statPoints - allocatedFor(lu.characterId);

  // Validation : chaque perso a réparti **tous** ses points ET (si évolution
  // disponible) a choisi une évolution.
  const allChosen = levelUps.every(
    (lu) => remainingFor(lu) === 0 && (!isEvolutionLevel(lu) || evolutionChoices[lu.characterId] != null)
  );

  const addPoint = (characterId: string, stat: keyof Statistics) => {
    setAllocations((prev) => {
      const forChar = { ...(prev[characterId] ?? {}) };
      forChar[stat] = (forChar[stat] ?? 0) + 1;
      return { ...prev, [characterId]: forChar };
    });
  };

  const removePoint = (characterId: string, stat: keyof Statistics) => {
    setAllocations((prev) => {
      const forChar = { ...(prev[characterId] ?? {}) };
      const cur = forChar[stat] ?? 0;
      if (cur <= 0) return prev;
      if (cur === 1) delete forChar[stat];
      else forChar[stat] = cur - 1;
      return { ...prev, [characterId]: forChar };
    });
  };

  const pickEvolution = (characterId: string, name: string) => {
    setEvolutionChoices((prev) => ({ ...prev, [characterId]: name }));
  };

  const submit = () => {
    if (!allChosen) return;
    onSubmit(
      levelUps.map((lu) => {
        const alloc = allocations[lu.characterId] ?? {};
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(alloc)) if (v > 0) clean[k] = v;
        return {
          characterId: lu.characterId,
          allocations: Object.keys(clean).length ? clean : undefined,
          evolution: isEvolutionLevel(lu) ? evolutionChoices[lu.characterId] : undefined,
        };
      })
    );
  };

  return (
    <div className="stat-choice-overlay">
      <div className="stat-choice-modal">
        <h3>🎉 Montée de niveau !</h3>
        <p className="stat-choice-intro">
          Répartissez vos points de stat (clic sur une stat = +1 point).
          {levelUps.some(isEvolutionLevel) && (
            <> Choisissez aussi votre évolution de classe (obligatoire).</>
          )}
        </p>

        {levelUps.map((lu) => {
          const member = members.find((m) => m.id === lu.characterId);
          const stats = member?.stats;
          const alloc = allocations[lu.characterId] ?? {};
          const remaining = remainingFor(lu);
          const allocEndu = alloc['endurance'] ?? 0;
          const allocMana = alloc['mana'] ?? 0;

          // Aperçu PV/MP si des points sont alloués à Endurance / Mana.
          const previewHp = allocEndu > 0 && stats ? (stats.endurance + allocEndu) * 2 + 10 : null;
          const previewMp = allocMana > 0 && stats ? (stats.mana + allocMana) + 10 : null;

          return (
            <div key={lu.characterId} className="stat-choice-block">
              <div className="stat-choice-title">
                <span className="stat-choice-name">{lu.name}</span>
                <span className="stat-choice-level">Niveau {lu.level}</span>
              </div>

              {/* PV / MP courants (avec aperçu en vert si Endu/Mana alloués). */}
              {member && (
                <div className="stat-choice-vitals">
                  <span className="stat-choice-vital">
                    <Icon k="hp" size={14} /> PV : {member.maxHp}
                    {previewHp != null && (
                      <em className="stat-choice-impact"> → {previewHp}</em>
                    )}
                  </span>
                  <span className="stat-choice-vital">
                    <Icon k="mp" size={14} /> PM : {member.maxMp}
                    {previewMp != null && (
                      <em className="stat-choice-impact"> → {previewMp}</em>
                    )}
                  </span>
                </div>
              )}

              {/* Nouvelles capacités débloquées par les montées en attente. */}
              {(lu.newSkills?.length || lu.newSpells?.length) && (
                <div className="stat-choice-learned">
                  <span className="stat-choice-learned-label">
                    <Icon k="skill" size={14} /> Nouvelle capacité :
                  </span>
                  <span className="stat-choice-learned-list">
                    {lu.newSkills?.map((n) => (
                      <span key={n} className="stat-choice-learned-item">{n}</span>
                    ))}
                    {lu.newSpells?.map((n) => (
                      <span key={n} className="stat-choice-learned-item spell">{n}</span>
                    ))}
                  </span>
                </div>
              )}

              {/* Évolution (obligatoire) : d'abord, avant les points. */}
              {isEvolutionLevel(lu) && (
                <div className="stat-choice-evolution-collapses">
                  <span className="stat-choice-evolution-label">
                    <Icon k="skill" size={14} /> Choisissez votre évolution :
                  </span>
                  {lu.evolutions!.map((e) => (
                    <EvolutionCollapse
                      key={e.name}
                      evolution={e}
                      selected={evolutionChoices[lu.characterId] === e.name}
                      onConfirm={() => pickEvolution(lu.characterId, e.name)}
                    />
                  ))}
                </div>
              )}

              {/* Points de stat à répartir (si le perso en a). */}
              {lu.statPoints > 0 && (
                <>
                  <div className="stat-choice-points">
                    <span className="stat-choice-points-label">Points à répartir :</span>
                    <span className={`stat-choice-points-count ${remaining === 0 ? 'done' : ''}`}>
                      {remaining}
                    </span>
                  </div>
                  <div className="stat-choice-grid">
                    {STAT_META.map((s) => {
                      const current = stats?.[s.key] ?? 0;
                      const allocated = alloc[s.key] ?? 0;
                      return (
                        <div key={s.key} className="stat-choice-btn-wrap">
                          <button
                            className={`stat-choice-btn ${allocated > 0 ? 'active' : ''}`}
                            title={s.desc}
                            disabled={remaining <= 0}
                            onClick={() => addPoint(lu.characterId, s.key)}
                          >
                            <span className="stat-choice-short">{s.short}</span>
                            <span className="stat-choice-label">{s.label}</span>
                            <span className={`stat-choice-value ${allocated > 0 ? 'stat-choice-value-preview' : ''}`}>
                              {current}
                              {allocated > 0 && <em> → {current + allocated}</em>}
                            </span>
                          </button>
                          {allocated > 0 && (
                            <button
                              className="stat-choice-minus"
                              title="Retirer un point"
                              onClick={() => removePoint(lu.characterId, s.key)}
                            >
                              −
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          );
        })}

        <button className="stat-choice-submit" disabled={!allChosen} onClick={submit}>
          ✅ Valider les choix
        </button>
      </div>
    </div>
  );
}
