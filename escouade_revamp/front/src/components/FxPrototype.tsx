import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FX_ELEMENTS, type FxKind, type FxSpell } from './fxData';

/**
 * Prototype des **animations de sorts de zone** par élément.
 *
 * Écran purement visuel, accessible sans connexion : ouvrir
 * http://localhost:5173/?fx=1. Sert à valider le look des animations avant de
 * les brancher dans le vrai combat (`CombatView`).
 *
 * Un **menu déroulant** permet de choisir l'élément (Terre, Feu, Glace, Air,
 * Foudre, Sacré, Ténèbre) ; les boutons affichent les **sorts spéciaux** des
 * démons / eons de cet élément, chacun déclenchant son animation de zone.
 *
 * Les animations concernent **tous** les lanceurs (mage, démon, monstre) :
 * ici on simule un lanceur (démon) au centre + quelques cibles.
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

export default function FxPrototype({ onBack }: { onBack: () => void }) {
  const [elementKey, setElementKey] = useState(FX_ELEMENTS[0].key);
  const [activeSpell, setActiveSpell] = useState<FxSpell | null>(null);
  const [runId, setRunId] = useState(0); // force un re-run (remount) des animations
  const timerRef = useRef<number | null>(null);

  const element = FX_ELEMENTS.find((e) => e.key === elementKey) ?? FX_ELEMENTS[0];
  // Effet visuel en cours (dérivé du sort actif) — 'none' = plateau neutre.
  const fx: FxKind = activeSpell?.fx ?? 'none';

  // Relance l'animation : on incrémente runId (remount) puis on nettoie après
  // la durée de l'effet.
  const play = useCallback((spell: FxSpell) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setActiveSpell(null);
    // Petit délai pour laisser le remount se faire avant de ré-appliquer la classe.
    requestAnimationFrame(() => {
      setRunId((n) => n + 1);
      setActiveSpell(spell);
      timerRef.current = window.setTimeout(() => setActiveSpell(null), spell.duration);
    });
  }, []);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  // Distance (Chebyshev) d'une case au lanceur → délai de la vague circulaire.
  const waveDelay = (row: number, col: number) =>
    Math.max(Math.abs(row - CASTER.row), Math.abs(col - CASTER.col));

  // Cases affectées par le **motif de ciblage** du sort actif (clé "row,col").
  // C'est ce qui distingue une mono-cible d'une vraie zone : seules ces cases
  // affichent l'effet visuel.
  const affected = useMemo(() => {
    const s = new Set<string>();
    if (!activeSpell) return s;
    const add = (r: number, c: number) => {
      if (r >= 0 && r < GRID && c >= 0 && c < GRID) s.add(`${r},${c}`);
    };
    const T = TARGETS[0]; // cible principale (mono-cible / ligne)
    switch (activeSpell.pattern) {
      case 'board':
        for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) add(r, c);
        break;
      case 'radial':
        for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
          const d = Math.max(Math.abs(r - CASTER.row), Math.abs(c - CASTER.col));
          if (d >= 1 && d <= 2) add(r, c);
        }
        break;
      case 'single':
        add(T.row, T.col);
        break;
      case 'line':
        for (let c = 0; c < GRID; c++) add(T.row, c);
        break;
      case 'self':
        add(CASTER.row, CASTER.col);
        break;
      case 'teleport':
        add(CASTER.row, CASTER.col);
        add(T.row, T.col);
        break;
      case 'pull':
        add(T.row, T.col);
        add(CASTER.row, CASTER.col);
        break;
      case 'push': {
        add(T.row, T.col);
        const dr = Math.sign(T.row - CASTER.row);
        const dc = Math.sign(T.col - CASTER.col);
        add(T.row + dr * 2, T.col + dc * 2);
        break;
      }
    }
    return s;
  }, [activeSpell]);

  // Rendu des spans d'animation d'une case, selon le type d'effet.
  const renderTileFx = (row: number, col: number, isCaster: boolean) => {
    // Seules les cases affectées par le motif de ciblage affichent l'effet.
    if (!affected.has(`${row},${col}`)) return null;
    const delay = `${waveDelay(row, col) * 200}ms`;
    switch (fx) {
      case 'gaia':
        // Piliers de Colère de Gaïa (un par case, montent du sol). Le délai est
        // sur le PILIER pour que la vague se propage anneau par anneau.
        return !isCaster ? (
          <span className="fx-gaia-pillar" style={{ animationDelay: delay }} />
        ) : null;
      case 'quake':
        // Séisme : 3 phases superposées (petites fissures → grandes fissures
        // → trou avec fissures autour).
        return (
          <>
            <span className="fx-quake-crack fx-quake-phase1" />
            <span className="fx-quake-crack fx-quake-phase2" />
            <span className="fx-quake-crack fx-quake-phase3" />
          </>
        );
      case 'firewave':
        return <span className="fx-fire-flame" style={{ animationDelay: delay }} />;
      case 'icecrystal':
        return <span className="fx-ice-crystal" style={{ animationDelay: delay }} />;
      case 'gale':
        return (
          <>
            <span className="fx-gale-streak fx-gale-s1" style={{ animationDelay: delay }} />
            <span className="fx-gale-streak fx-gale-s2" style={{ animationDelay: delay }} />
            <span className="fx-gale-streak fx-gale-s3" style={{ animationDelay: delay }} />
          </>
        );
      case 'lightning':
        return <span className="fx-lightning-bolt" style={{ animationDelay: delay }} />;
      case 'holybeam':
        return <span className="fx-holy-beam" style={{ animationDelay: delay }} />;
      case 'darkvoid':
        return <span className="fx-dark-void" style={{ animationDelay: delay }} />;
      default:
        return null;
    }
  };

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
          {renderTileFx(row, col, isCaster)}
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
        <h2>Prototype des animations de sorts</h2>
        <p>
          Validation du look avant branchement dans le combat. Chaque élément
          regroupe les sorts spéciaux de ses démons / eons ; le motif de
          ciblage (mono-cible, ligne, zone, tout le plateau…) détermine les
          cases affectées.
        </p>
        <button className="icon-prototype-back" onClick={onBack}>
          ← Retour
        </button>
      </div>

      <div className="fx-prototype-controls">
        {/* Menu déroulant : choix de l'élément. */}
        <label className="fx-prototype-select">
          <span>Élément :</span>
          <select
            value={elementKey}
            onChange={(e) => {
              setElementKey(e.target.value);
              setActiveSpell(null);
            }}
            disabled={fx !== 'none'}
          >
            {FX_ELEMENTS.map((el) => (
              <option key={el.key} value={el.key}>
                {el.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Boutons des sorts spéciaux de l'élément sélectionné. */}
      <div className="fx-prototype-spells">
        {element.spells.map((spell) => (
          <button
            key={spell.name}
            onClick={() => play(spell)}
            disabled={fx !== 'none'}
            title={spell.caster}
          >
            {spell.emoji} {spell.name}
            <span className="fx-spell-caster">{spell.caster}</span>
          </button>
        ))}
      </div>

      <div className="fx-prototype-stage">
        <div
          key={runId}
          className={`combat-board fx-prototype-board ${fx !== 'none' ? `fx-${fx}` : ''}`}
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
