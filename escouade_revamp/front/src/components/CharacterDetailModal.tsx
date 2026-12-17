import { useMemo, useState } from 'react';
import type { PartyMember, Statistics, BagItem } from '../types/game';
import type { GameActions } from '../game/useGame';
import { classTokenUrl, tokenUrl, defeatedTokenStyle } from '../utils/tokens';
import { weaponIconKey, weaponLabel, weaponStatLabel, weaponRangeLabel, skillRangeLabel, weaponTrait } from '../utils/weapons';
import { consumableIconKey } from '../utils/consumables';
import MonstronomiconView from './MonstronomiconView';
import SkillDemo from './SkillDemo';
import Icon from './Icon';

type Props = {
  /** Membre à afficher (null = modal fermé). */
  member: PartyMember | null;
  /** Sac commun de l'équipe (objets partagés, accessibles par tous). */
  sharedBag: BagItem[];
  /** Ferme le panneau. */
  onClose: () => void;
  /** Actions de ville (équiper, utiliser un objet). */
  actions: GameActions;
  /** true si un combat est en cours : désactive l'équipement/usage depuis le sac. */
  inCombat?: boolean;
  /**
   * Liste des membres de l'équipe (PV/MP à jour) — pour cibler un allié avec
   * un sort de soin hors combat (Soin/Grâce/Vie).
   */
  members?: PartyMember[];
};

/** Libellés français des 7 stats (ordre d'affichage). */
const STAT_LABELS: { key: keyof Statistics; label: string; desc: string }[] = [
  { key: 'strength', label: 'Force', desc: 'Fait plus de dégâts avec les armes basées sur la Force.' },
  { key: 'dexterity', label: 'Dextérité', desc: 'Augmente l\'initiative et les dégâts d\'armes basées sur la Dextérité.' },
  { key: 'endurance', label: 'Endurance', desc: 'Détermine le nombre de points de vie (PV).' },
  { key: 'mana', label: 'Mana', desc: 'Détermine la quantité de points de magie (PM).' },
  { key: 'intelligence', label: 'Intelligence', desc: 'Fait plus de dégâts avec les sorts.' },
  { key: 'perception', label: 'Perception', desc: 'Détecte les objets cachés et réduit les attaques des monstres.' },
  { key: 'charisma', label: 'Charisme', desc: 'Permet de négocier (baisser) les prix chez les marchands.' },
];

/** Libellé d'une cible (ally/self/enemy). */
const targetLabel = (t: string): string =>
  t === 'self' ? 'soi' : t === 'ally' ? 'allié' : t === 'enemy' ? 'ennemi' : t;

/**
 * Un sort est **lançable hors combat** s'il est un sort de soin (cible
 * alliée/soi) : Soin / Grâce / Vie et leurs variantes. Les sorts offensifs
 * (cible ennemie) ne le sont pas.
 */
const isOutOfCombatHeal = (s: { name: string; target: string }): boolean =>
  (s.name.startsWith('Soin') || s.name.startsWith('Grace') || s.name.startsWith('Vie')) &&
  (s.target === 'ally' || s.target === 'self');

/**
 * Panneau de détail d'un personnage : statistiques (7 stats), compétences de
 * classe, sorts, types d'armes équipables, armes équipées (avec attaque et
 * statut) et sac (onglets Consommables / Armes, avec équipement et usage).
 * Ouvert en cliquant sur un membre de l'équipe dans la barre latérale.
 */
export default function CharacterDetailModal({ member, sharedBag, onClose, actions, inCombat, members }: Props) {
  // Onglet principal du menu (esthétique menu RPG) : stats / compétences /
  // sorts / équipement / sac. Remplace l'ancienne pile de sections (scroll).
  const [mainTab, setMainTab] = useState<'stats' | 'skills' | 'spells' | 'equip' | 'bag'>('stats');
  // Compétence dépliée pour la démo animée (nom, null = aucune).
  const [demoSkill, setDemoSkill] = useState<string | null>(null);
  // Sort déplié pour la démo animée (nom, null = aucun).
  const [demoSpell, setDemoSpell] = useState<string | null>(null);
  // Onglet actif du sac : consommables, armes ou spéciaux.
  const [bagTab, setBagTab] = useState<'consumable' | 'weapon' | 'special'>('consumable');
  // Sort de soin en cours de ciblage (nom du sort, null = aucun). Quand non
  // null, on affiche la liste des alliés à cibler.
  const [healSpell, setHealSpell] = useState<string | null>(null);
  // Consommable en cours de ciblage (id de l'objet, null = aucun). Quand non
  // null, on affiche la liste des alliés à cibler (soin / réanimation / statut).
  const [useItemTarget, setUseItemTarget] = useState<string | null>(null);
  // Monstronomicon ouvert (fiche consultable) : true = afficher la fiche.
  const [monoOpen, setMonoOpen] = useState(false);

  // Objets d'**équipe** (effet global, pas ciblable sur un allié) : usage
  // direct, sans sélection de cible.
  const NON_TARGETABLE_ITEMS = useMemo(
    () => new Set(['Bois', 'Repousse', 'Corde Sortie']),
    []
  );

  // Consommables du **sac commun** groupés par nom (les doublons identiques
  // sont empilés ×N). On garde un id représentatif pour l'usage.
  const consumableGroups = useMemo(() => {
    const map = new Map<string, { name: string; count: number; description: string; id: string; revive: boolean }>();
    for (const it of sharedBag) {
      if (it.type !== 'consumable') continue;
      const g = map.get(it.name);
      if (g) g.count += 1;
      else map.set(it.name, { name: it.name, count: 1, description: it.description, id: it.id, revive: it.revive ?? false });
    }
    return Array.from(map.values());
  }, [sharedBag]);

  // Armes du **sac commun** non portées par le membre affiché (les armes
  // équipées sont dans la section Équipement — on ne les liste pas deux fois).
  const bagWeapons = useMemo(() => {
    if (!member) return [];
    const equippedIds = new Set([member.rightHand?.id, member.leftHand?.id].filter(Boolean));
    return sharedBag.filter((i) => i.type === 'weapon' && !equippedIds.has(i.id));
  }, [sharedBag, member]);

  // Objets **spéciaux** du sac commun (type "special" ou "quest") : objets de
  // quête, Monstronomicon, pièce marquée… Non vendables, non consommables.
  const specialItems = useMemo(
    () => sharedBag.filter((i) => i.type === 'special' || i.type === 'quest'),
    [sharedBag]
  );

  if (!member) return null;

  const stats = member.stats;

  // Le Mage bleu peut oublier les capacités apprises (hors "Scan"/"Apprendre").
  const isBlueMage = member.job === 'Mage Bleu' || member.job === 'Mage bleu';

  // Le Ninja (Voleur évolué) crée et utilise des outils (parchemins). L'onglet
  // « Sorts » devient « Outil » (le Ninja n'a pas de sorts).
  const isNinja = member.job === 'Ninja';
  // Coût en PM pour infuser un outil ninja (doit rester en sync avec
  // NINJA_TOOL_MP_COST côté back). Le Ninja planifie ses outils + son Mana.
  const NINJA_TOOL_MP_COST = 1;
  // Outils ninja créables (nom + description courte).
  const NINJA_TOOLS: { name: string; desc: string }[] = [
    { name: 'Doton', desc: 'Dégâts de Terre · Puissance 25' },
    { name: 'Katon', desc: 'Dégâts de Feu · Puissance 25' },
    { name: 'Raiton', desc: 'Dégâts de Foudre · Puissance 25' },
    { name: 'Hyuton', desc: 'Dégâts de Glace · Puissance 25' },
    { name: 'Futon', desc: 'Dégâts de Vent · Puissance 25' },
    { name: 'Bunshin', desc: 'Clone qui encaisse une attaque à votre place' },
    { name: 'Shuriken Fuma', desc: 'Shuriken géant qui frappe l\'ennemi éloigné · Puissance 30' },
  ];

  // Passif Sceptre « Résonance arcanique » : bonus d'Intelligence apporté par
  // les sceptres équipés (main droite et/ou gauche), scalable selon la
  // puissance du sceptre (floor(weaponStat / 2)). Affiché en vert à côté de
  // l'Intelligence. Miroir du getter `scepterIntBonus` côté back.
  const scepterIntBonus = [member.rightHand, member.leftHand].reduce(
    (sum, w) => (w && w.weaponType === 'sceptre' ? sum + Math.floor(w.weaponStat / 2) : sum),
    0
  );

  return (
    <div className="char-detail-overlay" onClick={onClose}>
      <div className="char-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="char-detail-head">
          {member.isDead && defeatedTokenStyle(member.job) ? (
            <div
              className="char-detail-token char-detail-token-defeated"
              style={defeatedTokenStyle(member.job)!}
              title="Personnage vaincu"
            />
          ) : (
            <img
              className={`char-detail-token${member.isDead ? ' char-detail-token-dead' : ''}`}
              src={member.avatar ? tokenUrl(member.avatar) : classTokenUrl(member.job)}
              alt={member.job}
              onError={(e) => {
                // Avatar stocké en casse erronée (ex. "voleur.png" vs
                // "Voleur.png") → 404 sous Docker. On retombe sur le token
                // de classe (corrigé), puis default.png en dernier recours.
                const img = e.currentTarget as HTMLImageElement;
                const fallback = classTokenUrl(member.job);
                img.src = img.src === fallback
                  ? '/assets/tokens/default.png'
                  : fallback;
              }}
            />
          )}
          <div className="char-detail-id">
            <h3>{member.name}</h3>
            <span className="char-detail-job">{member.job} · niveau {member.level}</span>
            {/* Barres PV/PM visuelles (menu RPG) + valeurs. */}
            <div className="char-detail-vitals">
              <div className="char-detail-vital" title={`Points de vie ${member.hp}/${member.maxHp}`}>
                <span className="char-detail-vital-label">PV</span>
                <div className="char-detail-vital-bar">
                  <div className="char-detail-vital-fill hp" style={{ width: `${(member.hp / member.maxHp) * 100}%` }} />
                </div>
                <span className="char-detail-vital-val">{member.hp}/{member.maxHp}</span>
              </div>
              <div className="char-detail-vital" title={`Points de magie ${member.mp}/${member.maxMp}`}>
                <span className="char-detail-vital-label">PM</span>
                <div className="char-detail-vital-bar">
                  <div className="char-detail-vital-fill mp" style={{ width: `${(member.mp / member.maxMp) * 100}%` }} />
                </div>
                <span className="char-detail-vital-val">{member.mp}/{member.maxMp}</span>
              </div>
            </div>
          </div>
          <button className="char-detail-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>

        {/* Barre d'onglets du menu (esthétique console/JRPG). */}
        <div className="char-detail-tabs" role="tablist">
          <button role="tab" aria-selected={mainTab === 'stats'} className={mainTab === 'stats' ? 'char-detail-tab active' : 'char-detail-tab'} onClick={() => setMainTab('stats')}>📊 Stats</button>
          <button role="tab" aria-selected={mainTab === 'skills'} className={mainTab === 'skills' ? 'char-detail-tab active' : 'char-detail-tab'} onClick={() => setMainTab('skills')}><Icon k="skill" size={14} /> Compétences</button>
          <button role="tab" aria-selected={mainTab === 'spells'} className={mainTab === 'spells' ? 'char-detail-tab active' : 'char-detail-tab'} onClick={() => setMainTab('spells')}>{isNinja ? <><Icon k="scroll" size={14} /> Outil</> : <><Icon k="spell" size={14} /> Sorts</>}</button>
          <button role="tab" aria-selected={mainTab === 'equip'} className={mainTab === 'equip' ? 'char-detail-tab active' : 'char-detail-tab'} onClick={() => setMainTab('equip')}><Icon k="sword" size={14} /> Équipement</button>
          <button role="tab" aria-selected={mainTab === 'bag'} className={mainTab === 'bag' ? 'char-detail-tab active' : 'char-detail-tab'} onClick={() => setMainTab('bag')}><Icon k="bag" size={14} /> Sac</button>
        </div>

        <div className="char-detail-body">
          {/* Onglet Stats : XP + statistiques. */}
          {mainTab === 'stats' && (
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
          )}

          {/* Onglet Compétences */}
          {mainTab === 'skills' && (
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
          )}

          {/* Onglet Sorts (ou Outil pour le Ninja). */}
          {mainTab === 'spells' && (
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
          )}

          {/* Onglet Équipement : armes équipables + équipement. */}
          {mainTab === 'equip' && (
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
          )}

          {/* Onglet Sac */}
          {mainTab === 'bag' && (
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
                            onClick={() => setMonoOpen((o) => !o)}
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
          )}
        </div>
      </div>
    </div>
  );
}
