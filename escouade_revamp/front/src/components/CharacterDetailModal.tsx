// Panneau de détail d'un personnage : shell (header + barre d'onglets + state).
//
// Les 5 onglets (stats / compétences / sorts / équipement / sac) sont dans
// ./char/* ; ce fichier ne fait que le wiring (state partagé + props).

import { useMemo, useState } from 'react';
import type { PartyMember, BagItem } from '../types/game';
import type { GameActions } from '../game/useGame';
import { classTokenUrl, tokenUrl, defeatedTokenStyle } from '../utils/tokens';
import Icon from './Icon';
import CharStatsTab from './char/CharStatsTab';
import CharSkillsTab from './char/CharSkillsTab';
import CharSpellsTab from './char/CharSpellsTab';
import CharEquipTab from './char/CharEquipTab';
import CharBagTab from './char/CharBagTab';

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

  // Le Mage bleu peut oublier les capacités apprises (hors "Scan"/"Apprendre").
  const isBlueMage = member.job === 'Mage Bleu' || member.job === 'Mage bleu';

  // Le Ninja (Voleur évolué) crée et utilise des outils (parchemins). L'onglet
  // « Sorts » devient « Outil » (le Ninja n'a pas de sorts).
  const isNinja = member.job === 'Ninja';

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
          {mainTab === 'stats' && (
            <CharStatsTab member={member} scepterIntBonus={scepterIntBonus} />
          )}
          {mainTab === 'skills' && (
            <CharSkillsTab member={member} actions={actions} isBlueMage={isBlueMage} demoSkill={demoSkill} setDemoSkill={setDemoSkill} />
          )}
          {mainTab === 'spells' && (
            <CharSpellsTab
              member={member} actions={actions} inCombat={inCombat} members={members}
              isNinja={isNinja} isBlueMage={isBlueMage}
              demoSpell={demoSpell} setDemoSpell={setDemoSpell}
              healSpell={healSpell} setHealSpell={setHealSpell}
            />
          )}
          {mainTab === 'equip' && (
            <CharEquipTab member={member} />
          )}
          {mainTab === 'bag' && (
            <CharBagTab
              member={member} actions={actions} inCombat={inCombat} members={members}
              consumableGroups={consumableGroups} bagWeapons={bagWeapons} specialItems={specialItems}
              bagTab={bagTab} setBagTab={setBagTab}
              useItemTarget={useItemTarget} setUseItemTarget={setUseItemTarget}
              monoOpen={monoOpen} setMonoOpen={setMonoOpen}
            />
          )}
        </div>
      </div>
    </div>
  );
}
