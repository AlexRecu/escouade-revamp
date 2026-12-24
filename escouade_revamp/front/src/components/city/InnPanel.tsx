// Panneau auberge (nuit : soin de toute l'équipe).

import type { GameState } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import Icon from '../Icon';

export default function InnPanel({ state, actions, onClose }: { state: GameState; actions: GameActions; onClose: () => void }) {
  const cost = 20;
  const gold = state.party.gold; // pot commun
  return (
    <div>
      <p style={{ fontSize: 13 }}>
        Passez la nuit : tout le monde est soigné (PV/MP) pour <b>{cost} or</b>
        (pot commun).
      </p>
      <button onClick={() => actions.rest()} disabled={gold < cost}>
        <Icon k="inn" size={16} /> Dormir ({cost} or)
      </button>
      <button onClick={onClose} style={{ marginTop: 8 }}>Fermer</button>
    </div>
  );
}
