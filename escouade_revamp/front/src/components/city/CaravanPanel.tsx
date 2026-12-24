// Panneau caravane (voyage vers une ville au-delà d'une zone de transition).

import type { GameState } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import Icon from '../Icon';

/**
 * Panneau caravane : voyage vers une ville au-delà d'une zone de transition.
 * Les destinations sont filtrées par le brouillard de guerre (villes révélées)
 * — tant qu'aucune zone n'est explorée, il n'y a pas de destination.
 */
export default function CaravanPanel({
  state,
  actions,
  destinations,
}: {
  state: GameState;
  actions: GameActions;
  destinations: { id: string; name: string }[];
}) {
  return (
    <div>
      <p className="hint">
        Voyagez vers une ville au-delà d'une zone de transition. Coût : 20 or —
        risque de gobelins ou de brigands en route.
      </p>
      {destinations.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
          Aucune destination connue pour l'instant. Explorez une zone pour
          révéler les villes au-delà.
        </p>
      ) : (
        destinations.map((dest) => {
          const canAfford = state.party.gold >= 20;
          return (
            <button
              key={dest.id}
              className="caravan-btn"
              disabled={!canAfford}
              onClick={() => actions.caravan(dest.id)}
            >
              <Icon k="hub" size={16} /> {dest.name}
              <span className="caravan-cost">20 or</span>
            </button>
          );
        })
      )}
    </div>
  );
}
