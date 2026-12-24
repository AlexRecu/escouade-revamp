// Panneaux d'interaction de ville (temps réel).
//
// Selon le bâtiment actif, affiche : boutique (acheter / revendre), auberge
// (nuit), sanctuaire (ranimer) ou tableau des quêtes (accepter). Chaque
// action passe par le socket (voir `useGame`). Chaque panneau est dans son
// propre fichier (./city/*) ; ce fichier ne fait que le dispatch.

import type { GameState } from '../types/game';
import type { GameActions } from '../game/useGame';
import ShopPanel from './city/ShopPanel';
import InnPanel from './city/InnPanel';
import SanctuaryPanel from './city/SanctuaryPanel';
import QuestPanel from './city/QuestPanel';
import CaravanPanel from './city/CaravanPanel';
import ResidentPanel from './city/ResidentPanel';

type Props = {
  activeBuilding: string | null;
  state: GameState | null;
  actions: GameActions;
  /** Destinations de caravane (villes révélées au-delà d'une zone adjacente). */
  caravanDestinations: { id: string; name: string }[];
  onClose: () => void;
};

export default function CityPanels({ activeBuilding, state, actions, caravanDestinations, onClose }: Props) {
  if (!activeBuilding) {
    return (
      <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
        Aucun bâtiment sélectionné.
      </p>
    );
  }
  if (!state) {
    return <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>Chargement…</p>;
  }

  switch (activeBuilding) {
    case 'shop':
      return <ShopPanel state={state} actions={actions} onClose={onClose} />;
    case 'inn':
      return <InnPanel state={state} actions={actions} onClose={onClose} />;
    case 'church':
      return <SanctuaryPanel state={state} actions={actions} onClose={onClose} />;
    case 'questBoard':
      return <QuestPanel state={state} actions={actions} onClose={onClose} />;
    case 'caravan':
      return <CaravanPanel state={state} actions={actions} destinations={caravanDestinations} />;
    default:
      if (activeBuilding.startsWith('resident:')) {
        return <ResidentPanel state={state} actions={actions} npcName={activeBuilding.slice('resident:'.length)} onClose={onClose} />;
      }
      return (
        <div>
          <p style={{ fontSize: 13 }}>{activeBuilding}</p>
          <button onClick={onClose}>Fermer</button>
        </div>
      );
  }
}
