// Bandeau de l'application : logo, badge de partie (renommer/sauvegarder),
// sous-titre de position (ville / donjon), boutons prototypes et menu
// utilisateur (réglages, changer de partie, déconnexion).

import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../types/game';
import type { GameActions } from '../game/types';
import type { Settings } from '../game/useSettings';

type Props = {
  user: string;
  inRoom: boolean;
  state: GameState | null;
  myPlayerId: string | null;
  actions: GameActions;
  /** Nom de la ville courante (vue ville) ou null. */
  cityName: string | null;
  /** Info donjon (nom + étage) ou null. */
  dungeonInfo: { name: string; floor: number; totalFloors: number } | null;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  onLogout: () => void;
  onShowTilePrototype: () => void;
  onShowIconPrototype: () => void;
};

export default function AppHeader({
  user, inRoom, state, myPlayerId, actions, cityName, dungeonInfo,
  settings, updateSettings, onLogout, onShowTilePrototype, onShowIconPrototype,
}: Props) {
  // Menu déroulant du bandeau (bouton pseudo → Changer de partie / Déconnexion).
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // Ferme le menu déroulant quand on clique en dehors.
  useEffect(() => {
    if (!userMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [userMenuOpen]);

  return (
    <header className="app-header">
      <img src="/pwa/favicon-32x32.png" alt="Escouade" className="app-header-logo" />
      <h1>ESCOUADE</h1>
      {inRoom && state?.room ? (
        <span className="room-badge" title="Partie en cours">
          🎮 {state.room.name}
          {myPlayerId != null && state.room.hostId === myPlayerId && (
            <button
              className="room-icon"
              onClick={() => {
                const current = state?.room?.name ?? '';
                const name = window.prompt('Nom de la partie :', current);
                if (name !== null && name.trim() !== '') actions.partyRename(name);
              }}
              title="Renommer la partie (hôte)"
            >
              ✏️
            </button>
          )}
          <button
            className="room-icon"
            onClick={() => actions.partySave()}
            title="Sauvegarder la partie"
          >
            💾
          </button>
        </span>
      ) : (
        <span className="room-badge" title="Pas de partie en cours">
          ⚪ Hors ligne
        </span>
      )}
      <span className="spacer" />
      {cityName && (
        <span className="subtitle">📍 {cityName}</span>
      )}
      {dungeonInfo && (
        <span className="subtitle">
          ⚔️ {dungeonInfo.name} — Étage {dungeonInfo.floor}/{dungeonInfo.totalFloors}
        </span>
      )}
      <button
        className="user-menu-toggle"
        onClick={onShowTilePrototype}
        title="Prototype des tuiles générées"
      >
        🎨
      </button>
      <button
        className="user-menu-toggle"
        onClick={onShowIconPrototype}
        title="Prototype des icônes pixel-art"
      >
        🖌️
      </button>
      <div className="user-menu" ref={userMenuRef}>
        <button
          className="user-menu-toggle"
          onClick={() => setUserMenuOpen((o) => !o)}
          title="Menu"
        >
          👤 {user} ▾
        </button>
        {userMenuOpen && (
          <div className="user-menu-dropdown">
            <div className="user-menu-settings">
              <label className="user-menu-setting">
                <input
                  type="checkbox"
                  checked={settings.confirmCombatEnd}
                  onChange={(e) => updateSettings({ confirmCombatEnd: e.target.checked })}
                />
                Valider la fin des combats
              </label>
              <label className="user-menu-setting">
                <input
                  type="checkbox"
                  checked={settings.combatTransition}
                  onChange={(e) => updateSettings({ combatTransition: e.target.checked })}
                />
                Animation d'entrée en combat
              </label>
            </div>
            {inRoom && (
              <button
                className="user-menu-item"
                onClick={() => {
                  setUserMenuOpen(false);
                  actions.partyLeave();
                }}
              >
                Changer de partie
              </button>
            )}
            <button
              className="user-menu-item"
              onClick={() => {
                setUserMenuOpen(false);
                onLogout();
              }}
            >
              Déconnexion
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
