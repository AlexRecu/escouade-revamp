// Panneau sanctuaire (ranimer un allié mort).

import type { GameState } from '../../types/game';
import type { GameActions } from '../../game/useGame';

export default function SanctuaryPanel({ state, actions, onClose }: { state: GameState; actions: GameActions; onClose: () => void }) {
  const gold = state.party.gold; // pot commun
  const dead = state.party.members.filter((m) => m.isDead);
  return (
    <div>
      <p style={{ fontSize: 13 }}>
        Ranime un allié mort (à moitié PV) pour <b>200 or</b> (pot commun).
      </p>
      {dead.length === 0 ? (
        <p className="hint">Personne n'est mort. Le sanctuaire est inutile.</p>
      ) : (
        <ul className="shop-list">
          {dead.map((m) => (
            <li key={m.id}>
              <span className="shop-name">{m.name}</span>
              <button onClick={() => actions.sanctuary(m.id)} disabled={gold < 200}>
                Ranimé (200 or)
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={onClose} style={{ marginTop: 8 }}>Fermer</button>
    </div>
  );
}
