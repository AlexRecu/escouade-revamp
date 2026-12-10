import { useState } from 'react';
import type { Statistics, PartyMember } from '../types/game';
import type { PendingLevelUp, EvolutionView } from '../api/socket';
import Icon from './Icon';
import { classTokenUrl } from '../utils/tokens';

type Props = {
  /** Montées de niveau reportées (une entrée = un +1 stat à choisir). */
  levelUps: PendingLevelUp[];
  /** Membres fusionnés (stats/PV/MP à jour) pour afficher les valeurs courantes. */
  members: PartyMember[];
  /** Soumet les stats choisies (une par montée) + l'évolution éventuelle.
   *  `stat` est absent sur le niveau d'évolution (où l'évolution est obligatoire). */
  onSubmit: (choices: { characterId: string; stat?: string; evolution?: string }[]) => void;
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
  // Choix par montée : clé = index de la montée, valeur = stat choisie.
  const [choices, setChoices] = useState<Record<number, keyof Statistics | null>>({});
  // Choix d'évolution par personnage : clé = characterId, valeur = nom de
  // l'évolution choisie. **Obligatoire** sur le niveau d'évolution (pas de
  // « Aucune ») : l'évolution donne déjà des bonus de stats, le joueur ne
  // choisit pas de stat sur ce niveau.
  const [evolutionChoices, setEvolutionChoices] = useState<Record<string, string>>({});

  // Une montée est un « niveau d'évolution » si le back l'a marquée
  // (evolutionLevel) et qu'il y a des évolutions disponibles.
  const isEvolutionLevel = (lu: PendingLevelUp) => !!lu.evolutionLevel && !!lu.evolutions?.length;

  // Validation : chaque montée doit être résolue — soit une stat (montée
  // normale), soit une évolution (niveau d'évolution).
  const allChosen = levelUps.every((lu, i) =>
    isEvolutionLevel(lu) ? evolutionChoices[lu.characterId] != null : choices[i] != null
  );

  const pick = (index: number, stat: keyof Statistics) => {
    setChoices((prev) => ({ ...prev, [index]: stat }));
  };

  const pickEvolution = (characterId: string, name: string) => {
    setEvolutionChoices((prev) => ({ ...prev, [characterId]: name }));
  };

  const submit = () => {
    if (!allChosen) return;
    onSubmit(
      levelUps.map((lu, i) => {
        if (isEvolutionLevel(lu)) {
          return { characterId: lu.characterId, evolution: evolutionChoices[lu.characterId] };
        }
        return { characterId: lu.characterId, stat: choices[i] as string };
      })
    );
  };

  return (
    <div className="stat-choice-overlay">
      <div className="stat-choice-modal">
        <h3>🎉 Montée de niveau !</h3>
        <p className="stat-choice-intro">
          Choisissez une statistique à augmenter pour chaque montée de niveau.
          {levelUps.some(isEvolutionLevel) && (
            <> Au niveau d'évolution, choisissez une évolution de classe (obligatoire).</>
          )}
        </p>

        {levelUps.map((lu, i) => {
          const member = members.find((m) => m.id === lu.characterId);
          const stats = member?.stats;
          const selected = choices[i];

          // Impact prévisualisé : la stat sélectionnée +1, et PV/MP si Endu/Mana.
          const previewHp = selected === 'endurance' && stats ? (stats.endurance + 1) * 2 + 10 : null;
          const previewMp = selected === 'mana' && stats ? (stats.mana + 1) + 10 : null;

          return (
            <div key={`${lu.characterId}-${i}`} className="stat-choice-block">
              <div className="stat-choice-title">
                <span className="stat-choice-name">{lu.name}</span>
                <span className="stat-choice-level">Niveau {lu.level}</span>
              </div>

              {/* PV / MP courants (avec aperçu en vert si Endu/Mana sélectionné). */}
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

              {/* Nouvelles capacités débloquées par cette montée (compétences
                  et/ou sorts) : le joueur sait ce qu'il a appris. */}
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

              {/* Niveau d'évolution : le joueur choisit une évolution
                  (obligatoire) via des collapses. Pas de point de stat. */}
              {isEvolutionLevel(lu) ? (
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
              ) : (
                /* Grille des 7 stats avec valeurs courantes + aperçu. */
                <div className="stat-choice-grid">
                  {STAT_META.map((s) => {
                    const current = stats?.[s.key] ?? 0;
                    const isSelected = selected === s.key;
                    const preview = isSelected ? current + 1 : null;
                    return (
                      <button
                        key={s.key}
                        className={`stat-choice-btn ${isSelected ? 'active' : ''}`}
                        title={s.desc}
                        onClick={() => pick(i, s.key)}
                      >
                        <span className="stat-choice-short">{s.short}</span>
                        <span className="stat-choice-label">{s.label}</span>
                        <span className={`stat-choice-value ${preview != null ? 'stat-choice-value-preview' : ''}`}>
                          {current}
                          {preview != null && <em> → {preview}</em>}
                        </span>
                      </button>
                    );
                  })}
                </div>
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
