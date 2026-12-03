import { useMemo } from 'react';
import { ICONS, renderIcon, renderIconDef } from '../game/iconArt';
import { iconProposals } from '../game/iconArt/proposals';

/**
 * Prototype des icônes pixel-art (Canvas 2D) destinées à remplacer les emojis
 * de l'UI. Pour chaque icône : l'emoji actuel à gauche, l'icône pixel-art à
 * droite (rendue en 48px, `image-rendering: pixelated`). Sert à valider le
 * look avant de brancher les icônes dans les composants.
 *
 * Accessible sans connexion : ouvrir http://localhost:5173/?icons=1
 */

/** Groupes d'affichage (ordre + titre). */
const GROUPS: { title: string; keys: string[] }[] = [
  {
    title: 'Actions de combat',
    keys: ['attack', 'bow', 'hammer', 'staff', 'shield', 'potion', 'spell', 'skill', 'lightning', 'combo', 'move', 'flee', 'bag', 'eon', 'summon', 'fleeResult', 'endTurn'],
  },
  {
    title: 'Armes',
    keys: ['sword', 'fist', 'spear', 'mace', 'dagger', 'katana'],
  },
  {
    title: 'Consommables',
    keys: ['potion', 'potionRed', 'potionRedPlus', 'potionRedX', 'ether', 'etherPlus', 'etherX', 'elixir', 'serum', 'repousse', 'phoenixTail', 'rope'],
  },
  {
    title: 'États & éléments',
    keys: ['poison', 'fire', 'ice', 'air', 'earth', 'holy', 'dark', 'hp', 'mp'],
  },
  {
    title: 'Statuts (intégrés)',
    keys: ['stun', 'sleep', 'confusion', 'dispel', 'heal', 'death', 'torture', 'mute', 'blind', 'provoke', 'bleed', 'rage', 'esuna', 'clone', 'crit', 'critPlus', 'magicImmune', 'exalt'],
  },
  {
    title: 'Donjon',
    keys: ['door', 'ladder', 'chest', 'chestRare', 'chestEmpty', 'bloodDoor', 'start', 'team', 'fish', 'fishing', 'demon', 'campfire', 'campfireOut', 'wood', 'boatUp', 'boatRight', 'boatDown', 'boatLeft'],
  },
  {
    title: 'Monde & ville',
    keys: ['hub', 'dungeon', 'shop', 'inn', 'church', 'quest', 'caravan', 'resident', 'lock'],
  },
  {
    title: 'Divers',
    keys: ['gold', 'victory', 'defeat', 'hero', 'key', 'book', 'xp', 'medal'],
  },
];

/**
 * Icônes **à créer** (TODO) : emojis utilisés dans l'UI mais sans icône
 * pixel-art pour l'instant. Listés ici pour un traitement futur (dessin dans
 * Paint → intégration `pxl()`). Affichés en fin de page avec un badge « À créer ».
 */
const TODO_ICONS: { key: string; emoji: string; label: string; usage: string }[] = [
  { key: 'blindAlt', emoji: '🙈', label: 'Aveuglement (alt)', usage: 'Proposition 2 (lunettes 3/4, Paint) — non câblée' },
];

export default function IconPrototype({ onBack }: { onBack: () => void }) {
  // Rend toutes les icônes une fois (dataURLs en cache).
  const rendered = useMemo(
    () => Object.fromEntries(Object.keys(ICONS).map((k) => [k, renderIcon(k)])),
    [],
  );
  // Rend les propositions (icônes à créer) une fois.
  const proposalRendered = useMemo(
    () => Object.fromEntries(Object.entries(iconProposals).map(([k, def]) => [k, renderIconDef(def, 'prop_' + k)])),
    [],
  );

  return (
    <div className="icon-prototype">
      <div className="icon-prototype-header">
        <h2>Prototype des icônes pixel-art</h2>
        <p>
          Remplacement des emojis par des icônes dessinées en Canvas 2D
          (vectoriel 32×32, downscalé en pixel-art). Emoji actuel → icône
          proposée.
        </p>
        <button className="icon-prototype-back" onClick={onBack}>
          ← Retour
        </button>
      </div>

      {GROUPS.map((group) => (
        <section key={group.title} className="icon-prototype-group">
          <h3>{group.title}</h3>
          <div className="icon-prototype-grid">
            {group.keys.map((key) => {
              const def = ICONS[key];
              return (
                <div key={key} className="icon-prototype-cell">
                  <div className="icon-prototype-pair">
                    <span className="icon-prototype-emoji" title="Emoji actuel">
                      {def.emoji}
                    </span>
                    <span className="icon-prototype-arrow">→</span>
                    <img
                      className="icon-prototype-icon"
                      src={rendered[key]}
                      alt={def.label}
                      width={48}
                      height={48}
                    />
                  </div>
                  <span className="icon-prototype-label">{def.label}</span>
                  <code className="icon-prototype-key">{key}</code>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Icônes à créer (TODO) : propositions vectorielles à valider. */}
      <section className="icon-prototype-group">
        <h3>À créer (TODO) — propositions</h3>
        <p className="icon-prototype-todo-hint">
          Proposition alternative d'aveuglement (lunettes 3/4, Paint) — non
          câblée. Les statuts, la barque, la médaille, les boutons de combat
          (Eon/Invoquer/Fuite/Fin de tour), le verrou, le PNJ et les ténèbres
          sont désormais intégrés (voir les groupes ci-dessus).
        </p>
        <div className="icon-prototype-grid">
          {TODO_ICONS.map((t) => (
            <div key={t.key} className="icon-prototype-cell icon-prototype-cell-todo">
              <div className="icon-prototype-pair">
                <span className="icon-prototype-emoji" title="Emoji actuel">
                  {t.emoji}
                </span>
                <span className="icon-prototype-arrow">→</span>
                {proposalRendered[t.key] ? (
                  <img
                    className="icon-prototype-icon"
                    src={proposalRendered[t.key]}
                    alt={t.label}
                    width={48}
                    height={48}
                  />
                ) : (
                  <span className="icon-prototype-todo-slot" title="À créer">?</span>
                )}
              </div>
              <span className="icon-prototype-label">{t.label}</span>
              <code className="icon-prototype-key">{t.key}</code>
              <span className="icon-prototype-todo-usage">{t.usage}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
