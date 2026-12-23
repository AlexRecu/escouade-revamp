import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Prototype des **animations de sorts de zone** (Séisme, Colère de Gaïa).
 *
 * Écran purement visuel, accessible sans connexion : ouvrir
 * http://localhost:5173/?fx=1. Sert à valider le look des deux animations
 * avant de les brancher dans le vrai combat (`CombatView`).
 *
 *  - **Séisme** : secousse du damier + fissures (fissure + trou) sur toutes
 *    les cases.
 *  - **Colère de Gaïa** : piliers de terre qui sortent du sol et se propagent
 *    en **vague circulaire** autour du lanceur.
 *
 * Les deux animations concernent **tous** les lanceurs (mage, démon, monstre)
 * : ici on simule un lanceur (démon) au centre + quelques cibles.
 */

const GRID = 8;

/** Position du lanceur (centre du plateau). */
const CASTER = { row: 3, col: 3 };

/** Quelques cibles (héros) pour visualiser l'impact. */
const TARGETS = [
  { row: 5, col: 2 },
  { row: 5, col: 5 },
  { row: 6, col: 3 },
];

type FxKind = 'none' | 'quake' | 'gaia';

export default function FxPrototype({ onBack }: { onBack: () => void }) {
  const [fx, setFx] = useState<FxKind>('none');
  const [runId, setRunId] = useState(0); // force un re-run (remount) des animations
  const timerRef = useRef<number | null>(null);

  // Relance l'animation : on incrémente runId (remount) puis on nettoie après
  // la durée de l'effet.
  const play = useCallback((kind: FxKind) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setFx('none');
    // Petit délai pour laisser le remount se faire avant de ré-appliquer la classe.
    requestAnimationFrame(() => {
      setRunId((n) => n + 1);
      setFx(kind);
      const duration = kind === 'quake' ? 1700 : 1900;
      timerRef.current = window.setTimeout(() => setFx('none'), duration);
    });
  }, []);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  // Distance (Chebyshev) d'une case au lanceur → délai de la vague circulaire.
  const waveDelay = (row: number, col: number) =>
    Math.max(Math.abs(row - CASTER.row), Math.abs(col - CASTER.col));

  const tiles = [];
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const isCaster = row === CASTER.row && col === CASTER.col;
      const isTarget = TARGETS.some((t) => t.row === row && t.col === col);
      const isEven = (row + col) % 2 === 0;
      tiles.push(
        <div
          key={`${row},${col}`}
          className={`combat-tile ${isEven ? 'tile-light' : 'tile-dark'} fx-prototype-tile`}
        >
          {/* Piliers de Colère de Gaïa (un par case, montent du sol).
              Le délai est sur le PILIER (pas le tile) pour que la vague
              se propage anneau par anneau. */}
          {fx === 'gaia' && !isCaster && (
            <span className="fx-gaia-pillar" style={{ animationDelay: `${waveDelay(row, col) * 200}ms` }} />
          )}
          {/* Séisme : 3 phases superposées (petites fissures → grandes fissures
              → trou avec fissures autour). Chaque couche a son propre délai. */}
          {fx === 'quake' && (
            <>
              <span className="fx-quake-crack fx-quake-phase1" />
              <span className="fx-quake-crack fx-quake-phase2" />
              <span className="fx-quake-crack fx-quake-phase3" />
            </>
          )}
          {/* Tokens (lanceur + cibles) pour situer l'animation. */}
          {isCaster && <span className="fx-prototype-token token-caster">👹</span>}
          {isTarget && <span className="fx-prototype-token token-target">🛡️</span>}
        </div>
      );
    }
  }

  return (
    <div className="fx-prototype">
      <div className="fx-prototype-header">
        <h2>Prototype des animations de sorts de zone</h2>
        <p>
          Validation du look avant branchement dans le combat. Les deux
          animations concernent tous les lanceurs (mage, démon, monstre).
        </p>
        <button className="icon-prototype-back" onClick={onBack}>
          ← Retour
        </button>
      </div>

      <div className="fx-prototype-controls">
        <button onClick={() => play('quake')} disabled={fx !== 'none'}>
          🌍 Séisme (fissures + secousse)
        </button>
        <button onClick={() => play('gaia')} disabled={fx !== 'none'}>
          ⛰️ Colère de Gaïa (piliers en vague)
        </button>
      </div>

      <div className="fx-prototype-stage">
        <div
          key={runId}
          className={`combat-board fx-prototype-board ${fx === 'quake' ? 'fx-quake' : ''} ${fx === 'gaia' ? 'fx-gaia' : ''}`}
        >
          {tiles}
        </div>
      </div>

      <div className="fx-prototype-legend">
        <span><span className="fx-prototype-token token-caster">👹</span> Lanceur</span>
        <span><span className="fx-prototype-token token-target">🛡️</span> Cibles</span>
      </div>
    </div>
  );
}
