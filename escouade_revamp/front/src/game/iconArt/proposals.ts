/**
 * iconArt/proposals — Propositions vectorielles pour les icônes manquantes.
 *
 * Fichier de **prévisualisation** : ces icônes ne sont PAS encore dans `ICONS`
 * (elles n'ont pas été validées / dessinées dans Paint). Elles sont affichées
 * dans la section « À créer (TODO) » de la page prototype (`?icons=1`) pour
 * proposer un look. Si une proposition est validée, on la déplace dans le
 * fichier iconArt adéquat (et on la remplace éventuellement par un modèle
 * Paint en `pxl()`).
 */
import { C, rect, circle, ring, line, poly, path, strokePath, vgrad, pxl } from './core';
import type { IconDef, Ctx } from './core';

/**
 * Barque en vue de dessus, pointant vers le **haut** (proue en haut).
 * `rot` (radians) tourne la barque autour du centre (16,16) pour les 4
 * orientations. Coque + rameur (tête) + 2 rames.
 */
function drawBoatTop(ctx: Ctx, rot: number) {
  ctx.save();
  ctx.translate(16, 16);
  ctx.rotate(rot);
  ctx.translate(-16, -16);
  // coque (pointe en haut)
  path(ctx, () => {
    ctx.moveTo(16, 5);
    ctx.quadraticCurveTo(23, 12, 22, 24);
    ctx.lineTo(10, 24);
    ctx.quadraticCurveTo(9, 12, 16, 5);
    ctx.closePath();
  }, C.wood);
  // liseré intérieur
  path(ctx, () => {
    ctx.moveTo(16, 8);
    ctx.quadraticCurveTo(20.5, 13, 19.5, 22);
    ctx.lineTo(12.5, 22);
    ctx.quadraticCurveTo(11.5, 13, 16, 8);
    ctx.closePath();
  }, C.woodHi);
  // rames (gauche + droite)
  line(ctx, 11, 14, 6, 18, 1.6, C.woodLo);
  line(ctx, 21, 14, 26, 18, 1.6, C.woodLo);
  poly(ctx, [[5, 17], [7, 19], [5, 20]], C.wood);
  poly(ctx, [[25, 17], [27, 19], [25, 20]], C.wood);
  // rameur (tête vue de dessus)
  circle(ctx, 16, 16, 3, C.skin);
  circle(ctx, 16, 16, 1.4, C.skinLo);
  ctx.restore();
}

/** Carré arrondi (base d'un dé). */
function roundedSquare(ctx: Ctx, x: number, y: number, s: number, color: string) {
  const r = s * 0.22;
  path(ctx, () => {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + s - r, y);
    ctx.quadraticCurveTo(x + s, y, x + s, y + r);
    ctx.lineTo(x + s, y + s - r);
    ctx.quadraticCurveTo(x + s, y + s, x + s - r, y + s);
    ctx.lineTo(x + r, y + s);
    ctx.quadraticCurveTo(x, y + s, x, y + s - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }, color);
}

/** Dé 6 faces (carré + 6 pips). */
function die(ctx: Ctx, x: number, y: number, s: number, color: string, pips: number = 6) {
  roundedSquare(ctx, x, y, s, color);
  roundedSquare(ctx, x + s * 0.06, y + s * 0.06, s * 0.88, 'rgba(255,255,255,0.12)');
  const pip = (px: number, py: number) => circle(ctx, px, py, s * 0.1, C.black);
  const o = s * 0.3;
  const c = s / 2;
  if (pips === 4) {
    pip(x + o, y + o); pip(x + s - o, y + o);
    pip(x + o, y + s - o); pip(x + s - o, y + s - o);
  } else if (pips === 5) {
    pip(x + o, y + o); pip(x + s - o, y + o);
    pip(x + c, y + c);
    pip(x + o, y + s - o); pip(x + s - o, y + s - o);
  } else {
    pip(x + o, y + o); pip(x + s - o, y + o);
    pip(x + o, y + c); pip(x + s - o, y + c);
    pip(x + o, y + s - o); pip(x + s - o, y + s - o);
  }
}

/** Étoile à 5 branches. */
function star5(ctx: Ctx, cx: number, cy: number, ro: number, ri: number, color: string) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  poly(ctx, pts, color);
}

/** Un « Z » (pour le Zzz du sommeil). */
function zzz(ctx: Ctx, x: number, y: number, s: number, color: string) {
  strokePath(ctx, () => {
    ctx.moveTo(x, y);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x + s, y + s);
  }, Math.max(1.4, s * 0.2), color);
}

export const iconProposals: Record<string, IconDef> = {
  // ── Statut : étourdi / paralysie (💫) ──────────────────────────────────
  stun: {
    emoji: '💫', label: 'Étourdi',
    draw(ctx) {
      // Trois étoiles jaunes en orbite (effet « tête qui tourne »).
      const star = (cx: number, cy: number, r: number, color: string) => {
        poly(ctx, [
          [cx, cy - r], [cx + r * 0.28, cy - r * 0.28], [cx + r, cy],
          [cx + r * 0.28, cy + r * 0.28], [cx, cy + r], [cx - r * 0.28, cy + r * 0.28],
          [cx - r, cy], [cx - r * 0.28, cy - r * 0.28],
        ], color);
      };
      star(11, 12, 5, C.yellow);
      star(21, 10, 3.5, C.yellowHi);
      star(20, 20, 4, C.yellow);
      star(12, 21, 3, C.yellowHi);
    },
  },

  // ── Statut : soin / régénération (✨) ──────────────────────────────────
  heal: {
    emoji: '✨', label: 'Soin',
    draw(ctx) {
      // Croix verte (soin) + étincelles.
      rect(ctx, 13, 6, 6, 20, C.green);
      rect(ctx, 6, 13, 20, 6, C.green);
      rect(ctx, 13, 6, 6, 20, C.greenHi);
      rect(ctx, 14, 7, 4, 18, C.green);
      rect(ctx, 7, 14, 18, 4, C.greenHi);
      // étincelles
      circle(ctx, 25, 8, 1.4, C.greenHi);
      circle(ctx, 7, 24, 1.2, C.greenHi);
    },
  },

  // ── Eon (🌀) ───────────────────────────────────────────────────────────
  eon: {
    emoji: '🌀', label: 'Eon',
    draw(ctx) {
      // Orbe violette en spirale (énergie d'Eon).
      const g = ctx.createRadialGradient(14, 14, 2, 16, 16, 12);
      g.addColorStop(0, C.purpleHi);
      g.addColorStop(0.6, C.purple);
      g.addColorStop(1, C.purpleLo);
      circle(ctx, 16, 16, 11, g as unknown as string);
      // spirale
      strokePath(ctx, () => {
        ctx.arc(16, 16, 7, 0, Math.PI * 1.5);
        ctx.arc(16, 16, 4, Math.PI * 1.5, Math.PI * 3);
      }, 2, C.white);
      // reflet
      circle(ctx, 12, 11, 2, C.purpleHi);
    },
  },

  // ── Invoquer / summon (✨) ─────────────────────────────────────────────
  summon: {
    emoji: '✨', label: 'Invoquer',
    draw(ctx) {
      // Main ouverte + orbe lumineuse au-dessus (geste d'invocation).
      // orbe
      const g = ctx.createRadialGradient(16, 10, 1, 16, 11, 7);
      g.addColorStop(0, C.yellowHi);
      g.addColorStop(0.7, C.yellow);
      g.addColorStop(1, C.orange);
      circle(ctx, 16, 11, 6, g as unknown as string);
      // rayons
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        line(ctx, 16 + Math.cos(a) * 7, 11 + Math.sin(a) * 7, 16 + Math.cos(a) * 9, 11 + Math.sin(a) * 9, 1.2, C.yellowHi);
      }
      // main (paume)
      path(ctx, () => {
        ctx.moveTo(10, 28);
        ctx.quadraticCurveTo(9, 20, 12, 18);
        ctx.lineTo(13, 16);
        ctx.lineTo(15, 18);
        ctx.lineTo(16, 15);
        ctx.lineTo(18, 18);
        ctx.lineTo(19, 16);
        ctx.lineTo(21, 19);
        ctx.quadraticCurveTo(23, 22, 22, 28);
        ctx.closePath();
      }, C.skin);
      // doigts
      line(ctx, 13, 17, 13, 22, 1.4, C.skinLo);
      line(ctx, 16, 16, 16, 22, 1.4, C.skinLo);
      line(ctx, 19, 17, 19, 22, 1.4, C.skinLo);
    },
  },

  // ── Fuite (résultat) (💨) ──────────────────────────────────────────────
  fleeResult: {
    emoji: '💨', label: 'Fuite',
    draw(ctx) {
      // Traînées de vent (fuite).
      strokePath(ctx, () => {
        ctx.moveTo(4, 12);
        ctx.quadraticCurveTo(14, 10, 24, 12);
      }, 2.4, C.steelHi);
      strokePath(ctx, () => {
        ctx.moveTo(6, 17);
        ctx.quadraticCurveTo(16, 15, 27, 17);
      }, 2.4, C.steel);
      strokePath(ctx, () => {
        ctx.moveTo(4, 22);
        ctx.quadraticCurveTo(13, 20, 22, 22);
      }, 2.4, C.steelLo);
      // pointe de vitesse
      poly(ctx, [[24, 10], [29, 12], [24, 14]], C.steelHi);
    },
  },

  // ── Fin de tour (⏭️) ───────────────────────────────────────────────────
  endTurn: {
    emoji: '⏭️', label: 'Fin de tour',
    draw(ctx) {
      // Double flèche « saut » (passer au tour suivant).
      poly(ctx, [[6, 8], [18, 16], [6, 24]], C.gold);
      poly(ctx, [[16, 8], [28, 16], [16, 24]], C.goldHi);
      // liseré
      poly(ctx, [[6, 8], [18, 16], [6, 24]], C.goldLo);
      poly(ctx, [[6, 8], [16, 15], [6, 22]], C.gold);
      poly(ctx, [[16, 8], [26, 15], [16, 22]], C.goldHi);
    },
  },

  // ── Barque (🚣‍♂️) — 4 orientations (vue de dessus, grille du donjon) ────
  // Une seule géométrie (barque pointant vers le haut), tournée par rotation
  // autour du centre (16,16). À l'intégration, l'algorithme de rotation simple
  // de DungeonView sera remplacé par le choix de la bonne icône selon la
  // direction (TODO DungeonView).
  boatUp: {
    emoji: '🚣‍♂️', label: 'Barque (haut)',
    draw(ctx) { drawBoatTop(ctx, 0); },
  },
  boatRight: {
    emoji: '🚣‍♂️', label: 'Barque (droite)',
    draw(ctx) { drawBoatTop(ctx, Math.PI / 2); },
  },
  boatDown: {
    emoji: '🚣‍♂️', label: 'Barque (bas)',
    draw(ctx) { drawBoatTop(ctx, Math.PI); },
  },
  boatLeft: {
    emoji: '🚣‍♂️', label: 'Barque (gauche)',
    draw(ctx) { drawBoatTop(ctx, -Math.PI / 2); },
  },

  // ── Verrou (🔒) ────────────────────────────────────────────────────────
  lock: {
    emoji: '🔒', label: 'Verrou',
    draw(ctx) {
      // Cadenas : corps + anse + trou de serrure.
      // anse
      strokePath(ctx, () => {
        ctx.arc(16, 13, 6, Math.PI, 0);
      }, 3, C.iron);
      strokePath(ctx, () => {
        ctx.arc(16, 13, 6, Math.PI, 0);
      }, 1.2, C.steelHi);
      // corps
      const g = vgrad(ctx, 16, 16, 28, [[0, C.steel], [0.5, C.iron], [1, C.ironDk]]);
      rect(ctx, 8, 16, 16, 12, g as unknown as string);
      rect(ctx, 8, 16, 16, 2, C.steelHi);
      // serrure
      circle(ctx, 16, 21, 2.4, C.black);
      rect(ctx, 15, 21, 2, 4, C.black);
    },
  },

  // ── PNJ / résident (🧑) ────────────────────────────────────────────────
  resident: {
    emoji: '🧑', label: 'PNJ',
    draw(ctx) {
      // Buste générique (tête + épaules).
      // épaules
      path(ctx, () => {
        ctx.moveTo(6, 28);
        ctx.quadraticCurveTo(6, 20, 16, 20);
        ctx.quadraticCurveTo(26, 20, 26, 28);
        ctx.closePath();
      }, C.blueLo);
      // cou
      rect(ctx, 14, 17, 4, 4, C.skinLo);
      // tête
      circle(ctx, 16, 12, 6, C.skin);
      // cheveux
      path(ctx, () => {
        ctx.arc(16, 11, 6, Math.PI, 0);
        ctx.lineTo(22, 13);
        ctx.quadraticCurveTo(16, 10, 10, 13);
        ctx.closePath();
      }, C.woodDk);
    },
  },

  // ── Ténèbres (🌑) ──────────────────────────────────────────────────────
  dark: {
    emoji: '🌑', label: 'Ténèbres',
    draw(ctx) {
      // Croissant de lune sombre sur fond nuit.
      const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 12);
      g.addColorStop(0, C.grayDk);
      g.addColorStop(1, C.black);
      circle(ctx, 16, 16, 11, g as unknown as string);
      // croissant (découpe par un cercle décalé)
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      circle(ctx, 21, 13, 9, C.white);
      ctx.restore();
      // liseré
      ring(ctx, 16, 16, 11, 1, C.gray);
      // étoiles
      circle(ctx, 22, 22, 1, C.gray);
      circle(ctx, 25, 18, 0.8, C.gray);
    },
  },

  // ── Médaille gravée (pièce marquée) ────────────────────────────────────
  // Objet spécial « pièce marquée » : une médaille dorée avec un motif gravé
  // (étoile centrale + liseré). Remplace l'icône `key` (clé) qui n'avait pas
  // de sens pour cet objet.
  medal: {
    emoji: '🏅', label: 'Médaille gravée',
    draw(ctx) {
      // Médaille gravée : pièce dorée vive + motif central en losange (orientation diagonale).
      // corps (cercle, gradient doré vif)
      const g = ctx.createRadialGradient(13, 13, 2, 16, 16, 13);
      g.addColorStop(0, C.goldHi);
      g.addColorStop(0.55, C.gold);
      g.addColorStop(1, C.goldLo);
      circle(ctx, 16, 16, 12, g as unknown as string);
      // liseré gravé
      ring(ctx, 16, 16, 12, 1.4, C.goldDk);
      ring(ctx, 16, 16, 9, 1, C.goldLo);
      // motif central : losange (orientation diagonale)
      poly(ctx, [[16, 8], [24, 16], [16, 24], [8, 16]], C.goldDk);
      poly(ctx, [[16, 11], [21, 16], [16, 21], [11, 16]], C.goldHi);
      // reflet
      circle(ctx, 11, 11, 1.8, C.goldHi);
    },
  },

  // ══════════════════════════════════════════════════════════════════════
  // STATUTS — icônes dédiées (groupe B : sommeil / confusion / dissipation)
  // ══════════════════════════════════════════════════════════════════════

  // ── Sommeil (💤) : Zzz ─────────────────────────────────────────────────
  sleep: {
    emoji: '💤', label: 'Sommeil',
    draw(ctx) {
      // Trois Z décroissants en diagonale, du grand (bas-gauche) au petit (haut-droite).
      // Réduits pour laisser une marge de ~2px autour du dessin.
      zzz(ctx, 7, 17, 10, C.blueHi);
      zzz(ctx, 16, 10, 7, C.blue);
      zzz(ctx, 22, 4, 5, C.blueLo);
    },
  },

  // ── Confusion (💫) : étoile filante qui tourne ─────────────────────────
  confusion: {
    emoji: '💫', label: 'Confusion',
    draw(ctx) {
      // Boucle (trajectoire circulaire) + étoile filante en tête.
      strokePath(ctx, () => {
        ctx.arc(16, 17, 9, Math.PI * 0.15, Math.PI * 1.85);
      }, 2.4, C.purpleLo);
      // traînée
      strokePath(ctx, () => {
        ctx.arc(16, 17, 9, Math.PI * 0.15, Math.PI * 1.1);
      }, 1.2, C.purpleHi);
      // étoile filante (tête de la boucle)
      star5(ctx, 24, 11, 5, 2, C.yellow);
      star5(ctx, 24, 11, 3, 1.2, C.yellowHi);
    },
  },

  // ── Dissipation (🌀) : dispersion en spirale ───────────────────────────
  dispel: {
    emoji: '🌀', label: 'Dissipation',
    draw(ctx) {
      // Spirale qui se disperse (statut qui se dissout).
      // Rayon final ~14 → marge de 2px autour du dessin.
      strokePath(ctx, () => {
        let a = 0, r = 1;
        ctx.moveTo(16, 16);
        for (let i = 0; i < 60; i++) {
          a += 0.32; r += 0.22;
          ctx.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
        }
      }, 2.2, C.iceLo);
      // éclats qui s'échappent
      circle(ctx, 25, 9, 1.4, C.ice);
      circle(ctx, 8, 24, 1.2, C.ice);
      circle(ctx, 24, 24, 1, C.blueHi);
    },
  },

  // ══════════════════════════════════════════════════════════════════════
  // STATUTS — icônes à créer (groupe C)
  // ══════════════════════════════════════════════════════════════════════

  // ── Mort (💀) : crâne ──────────────────────────────────────────────────
  death: {
    emoji: '💀', label: 'Mort',
    draw(ctx) {
      // crâne (dôme + joues + mâchoire)
      const g = ctx.createRadialGradient(13, 12, 2, 16, 15, 13);
      g.addColorStop(0, C.white);
      g.addColorStop(1, C.steelLo);
      path(ctx, () => {
        ctx.arc(16, 14, 10, Math.PI, 0);
        ctx.lineTo(25, 19);
        ctx.quadraticCurveTo(25, 23, 22, 24);
        ctx.lineTo(22, 27);
        ctx.quadraticCurveTo(22, 29, 20, 29);
        ctx.lineTo(12, 29);
        ctx.quadraticCurveTo(10, 29, 10, 27);
        ctx.lineTo(10, 24);
        ctx.quadraticCurveTo(7, 23, 7, 19);
        ctx.closePath();
      }, g as unknown as string);
      // orbites (creuses, avec reflet)
      circle(ctx, 12, 15, 3, C.black);
      circle(ctx, 20, 15, 3, C.black);
      circle(ctx, 11, 14, 1, 'rgba(255,255,255,0.35)');
      circle(ctx, 19, 14, 1, 'rgba(255,255,255,0.35)');
      // cavité nasale (cœur inversé)
      path(ctx, () => {
        ctx.moveTo(16, 17);
        ctx.lineTo(14, 21);
        ctx.quadraticCurveTo(16, 22.5, 18, 21);
        ctx.closePath();
      }, C.grayDk);
      // dents (rangée)
      rect(ctx, 12, 25, 8, 3, C.white);
      line(ctx, 14, 25, 14, 28, 0.8, C.grayDk);
      line(ctx, 16, 25, 16, 28, 0.8, C.grayDk);
      line(ctx, 18, 25, 18, 28, 0.8, C.grayDk);
      // fissure (détail)
      line(ctx, 22, 9, 23, 12, 0.8, C.grayDk);
    },
  },

  // ── Supplice (⚖️) : balance ────────────────────────────────────────────
  torture: {
    emoji: '⚖️', label: 'Supplice',
    draw(ctx) {
      // pied + colonne
      rect(ctx, 10, 26, 12, 2, C.ironDk);
      rect(ctx, 15, 8, 2, 18, C.iron);
      // flèche (axe)
      line(ctx, 6, 10, 26, 10, 2, C.steel);
      poly(ctx, [[6, 10], [3, 8], [3, 12]], C.steelHi);
      poly(ctx, [[26, 10], [29, 8], [29, 12]], C.steelHi);
      // plateaux
      line(ctx, 6, 10, 6, 18, 1.4, C.iron);
      line(ctx, 26, 10, 26, 18, 1.4, C.iron);
      path(ctx, () => { ctx.moveTo(2, 18); ctx.lineTo(10, 18); ctx.lineTo(8, 22); ctx.lineTo(4, 22); ctx.closePath(); }, C.steel);
      path(ctx, () => { ctx.moveTo(22, 18); ctx.lineTo(30, 18); ctx.lineTo(28, 22); ctx.lineTo(24, 22); ctx.closePath(); }, C.steel);
      // pivot
      circle(ctx, 16, 10, 2, C.gold);
    },
  },

  // ── Mutisme (🤐) : bouche fermée ──────────────────────────────────────
  mute: {
    emoji: '🤐', label: 'Mutisme',
    draw(ctx) {
      // visage
      circle(ctx, 16, 16, 11, C.skin);
      // yeux
      circle(ctx, 12, 13, 1.6, C.black);
      circle(ctx, 20, 13, 1.6, C.black);
      // bouche barrée d'une croix (ne s'ouvre pas)
      line(ctx, 11, 19, 21, 25, 2.4, C.blood);
      line(ctx, 21, 19, 11, 25, 2.4, C.blood);
    },
  },

  // ── Aveuglement (🙈) : lunettes de soleil « aviateur » ─────────────────
  blind: {
    emoji: '🙈', label: 'Aveuglement',
    draw(ctx) {
      // Lunettes de soleil « aviateur » (vue de face) : verres en goutte d'eau + double pont.
      // monture supérieure (double pont aviateur)
      rect(ctx, 5, 11, 22, 2, C.black);
      rect(ctx, 13, 12.5, 6, 1.4, C.black);
      // verre gauche (goutte d'eau)
      path(ctx, () => {
        ctx.moveTo(5, 13);
        ctx.lineTo(14, 13);
        ctx.quadraticCurveTo(14, 22, 9.5, 22);
        ctx.quadraticCurveTo(5, 22, 5, 13);
        ctx.closePath();
      }, C.black);
      // verre droit (goutte d'eau)
      path(ctx, () => {
        ctx.moveTo(18, 13);
        ctx.lineTo(27, 13);
        ctx.quadraticCurveTo(27, 22, 22.5, 22);
        ctx.quadraticCurveTo(18, 22, 18, 13);
        ctx.closePath();
      }, C.black);
      // teinte des verres
      path(ctx, () => {
        ctx.moveTo(6.5, 14.5);
        ctx.lineTo(12.5, 14.5);
        ctx.quadraticCurveTo(12.5, 20.5, 9.5, 20.5);
        ctx.quadraticCurveTo(6.5, 20.5, 6.5, 14.5);
        ctx.closePath();
      }, C.grayDk);
      path(ctx, () => {
        ctx.moveTo(19.5, 14.5);
        ctx.lineTo(25.5, 14.5);
        ctx.quadraticCurveTo(25.5, 20.5, 22.5, 20.5);
        ctx.quadraticCurveTo(19.5, 20.5, 19.5, 14.5);
        ctx.closePath();
      }, C.grayDk);
      // reflets
      rect(ctx, 7, 15, 3, 1.2, C.gray);
      rect(ctx, 20, 15, 3, 1.2, C.gray);
      // branches
      line(ctx, 5, 12, 2, 11, 1.6, C.black);
      line(ctx, 27, 12, 30, 11, 1.6, C.black);
    },
  },

  // ── Aveuglement — proposition 2 (🙈) : lunettes 3/4 (modèle Paint) ─────
  blindAlt: {
    emoji: '🙈', label: 'Aveuglement (alt)',
    draw(ctx) {
      // Lunettes de soleil vues de 3/4 (modèle Paint 32×32).
      pxl(ctx, [
        [19, 11, 11, '#000000'], [16, 12, 3, '#000000'], [19, 12, 5, '#212226'], [24, 12, 4, '#000000'],
        [28, 12, 1, '#212226'], [29, 12, 1, '#000000'], [15, 13, 1, '#000000'], [16, 13, 6, '#212226'],
        [22, 13, 3, '#000000'], [25, 13, 2, '#212226'], [27, 13, 1, '#33383e'], [28, 13, 1, '#5c616a'],
        [29, 13, 1, '#000000'], [15, 14, 1, '#212226'], [18, 14, 6, '#000000'], [24, 14, 2, '#212226'],
        [26, 14, 2, '#5c616a'], [28, 14, 1, '#33383e'], [29, 14, 1, '#000000'], [15, 15, 9, '#000000'],
        [24, 15, 2, '#212226'], [26, 15, 3, '#33383e'], [29, 15, 1, '#000000'], [8, 16, 10, '#000000'],
        [18, 16, 2, '#33383e'], [20, 16, 2, '#000000'], [23, 16, 2, '#000000'], [25, 16, 3, '#33383e'],
        [28, 16, 2, '#000000'], [5, 17, 3, '#000000'], [8, 17, 3, '#212226'], [11, 17, 3, '#000000'],
        [14, 17, 3, '#212226'], [17, 17, 3, '#33383e'], [20, 17, 2, '#000000'], [24, 17, 2, '#000000'],
        [26, 17, 1, '#33383e'], [27, 17, 2, '#000000'], [3, 18, 2, '#000000'], [5, 18, 6, '#212226'],
        [11, 18, 2, '#000000'], [13, 18, 3, '#212226'], [16, 18, 3, '#5c616a'], [19, 18, 1, '#33383e'],
        [20, 18, 2, '#000000'], [25, 18, 3, '#000000'], [2, 19, 1, '#000000'], [3, 19, 4, '#212226'],
        [11, 19, 2, '#000000'], [13, 19, 2, '#212226'], [15, 19, 1, '#5c616a'], [16, 19, 4, '#33383e'],
        [20, 19, 1, '#000000'], [2, 20, 1, '#212226'], [12, 20, 1, '#000000'], [13, 20, 1, '#212226'],
        [14, 20, 5, '#33383e'], [19, 20, 2, '#000000'], [13, 21, 1, '#000000'], [14, 21, 5, '#33383e'],
        [19, 21, 1, '#000000'], [13, 22, 2, '#000000'], [15, 22, 3, '#33383e'], [18, 22, 2, '#000000'],
        [15, 23, 3, '#000000']
      ]);
    },
  },

  // ── Provoque (😵‍💫) : point d'exclamation (le personnage qui provoque) ──
  provoke: {
    emoji: '😵‍💫', label: 'Provoque',
    draw(ctx) {
      // point d'exclamation (le personnage qui provoque / lance le défi)
      // tronc (légèrement biseauté)
      path(ctx, () => {
        ctx.moveTo(13, 4);
        ctx.lineTo(19, 4);
        ctx.lineTo(18, 19);
        ctx.lineTo(14, 19);
        ctx.closePath();
      }, C.red);
      // reflet
      line(ctx, 14.5, 5, 14.5, 18, 1, C.redHi);
      // point
      circle(ctx, 16, 24, 3.5, C.red);
      circle(ctx, 15, 23, 1, C.redHi);
      // éclats d'énergie (provocation)
      line(ctx, 6, 9, 9, 11, 1.6, C.orangeHi);
      line(ctx, 26, 9, 23, 11, 1.6, C.orangeHi);
      line(ctx, 5, 17, 8, 17, 1.6, C.orangeHi);
      line(ctx, 27, 17, 24, 17, 1.6, C.orangeHi);
    },
  },

  // ── Saignée (🩸) : goutte de sang ──────────────────────────────────────
  bleed: {
    emoji: '🩸', label: 'Saignée',
    draw(ctx) {
      // goutte
      const g = ctx.createRadialGradient(13, 14, 2, 16, 18, 12);
      g.addColorStop(0, C.redHi);
      g.addColorStop(0.6, C.red);
      g.addColorStop(1, C.blood);
      path(ctx, () => {
        ctx.moveTo(16, 4);
        ctx.quadraticCurveTo(26, 18, 22, 24);
        ctx.quadraticCurveTo(19, 28, 16, 28);
        ctx.quadraticCurveTo(13, 28, 10, 24);
        ctx.quadraticCurveTo(6, 18, 16, 4);
        ctx.closePath();
      }, g as unknown as string);
      // reflet
      circle(ctx, 13, 18, 1.8, 'rgba(255,255,255,0.5)');
    },
  },

  // ── Rage (😡) : visage furieux + signe de colère ───────────────────────
  rage: {
    emoji: '😡', label: 'Rage',
    draw(ctx) {
      // visage (colère)
      circle(ctx, 16, 16, 11, C.red);
      // sourcils très froncés
      line(ctx, 8, 11, 14, 13, 2.2, C.black);
      line(ctx, 24, 11, 18, 13, 2.2, C.black);
      // yeux (fâchés, avec blanc)
      circle(ctx, 12, 15, 2.2, C.black);
      circle(ctx, 20, 15, 2.2, C.black);
      circle(ctx, 11.3, 14.3, 0.8, C.white);
      circle(ctx, 19.3, 14.3, 0.8, C.white);
      // dents serrées (mâchoire crispée)
      rect(ctx, 10, 20, 12, 5, C.white);
      line(ctx, 13, 20, 13, 25, 0.8, C.grayDk);
      line(ctx, 16, 20, 16, 25, 0.8, C.grayDk);
      line(ctx, 19, 20, 19, 25, 0.8, C.grayDk);
      // signe de colère (étoile 4 branches, temple) — bien rentré dans le cadre
      poly(ctx, [[24, 4], [25, 6.9], [28, 8], [25, 9.1], [24, 12], [23, 9.1], [20, 8], [23, 6.9]], C.yellowHi);
    },
  },

  // ── Esuna (🧹) : orbe blanche (purification ivoire/dorée) ─────────────
  esuna: {
    emoji: '🧹', label: 'Esuna',
    draw(ctx) {
      // orbe blanche lumineuse
      const g = ctx.createRadialGradient(13, 13, 2, 16, 16, 12);
      g.addColorStop(0, C.white);
      g.addColorStop(0.6, C.goldHi);
      g.addColorStop(1, C.gold);
      circle(ctx, 16, 16, 11, g as unknown as string);
      // reflet ivoire
      circle(ctx, 12, 12, 3, 'rgba(255,255,255,0.85)');
      // éclats dorés (purification)
      const spark = (x: number, y: number, s: number) => {
        poly(ctx, [[x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]], C.goldHi);
      };
      spark(24, 8, 3);
      spark(8, 24, 2);
      spark(25, 23, 1.6);
    },
  },

  // ── Bunshin (👥) : clone / double ─────────────────────────────────────
  clone: {
    emoji: '👥', label: 'Bunshin',
    draw(ctx) {
      // silhouette arrière (clone, translucide)
      ctx.save();
      ctx.globalAlpha = 0.5;
      circle(ctx, 21, 12, 4, C.steelLo);
      path(ctx, () => { ctx.moveTo(15, 26); ctx.quadraticCurveTo(15, 18, 21, 18); ctx.quadraticCurveTo(27, 18, 27, 26); ctx.closePath(); }, C.steelLo);
      ctx.restore();
      // silhouette avant
      circle(ctx, 12, 12, 4, C.steel);
      path(ctx, () => { ctx.moveTo(6, 26); ctx.quadraticCurveTo(6, 18, 12, 18); ctx.quadraticCurveTo(18, 18, 18, 26); ctx.closePath(); }, C.steel);
    },
  },

  // ── Crit+ (🎯) : dé face 5 ─────────────────────────────────────────────
  crit: {
    emoji: '🎯', label: 'Crit +',
    draw(ctx) {
      die(ctx, 8, 8, 16, C.red, 5);
    },
  },

  // ── Crit++ (🎯🎯) : deux dés (4 devant, 5 derrière) ────────────────────
  critPlus: {
    emoji: '🎯🎯', label: 'Crit ++',
    draw(ctx) {
      die(ctx, 16, 6, 13, C.redHi, 5);
      die(ctx, 3, 10, 13, C.red, 4);
    },
  },

  // ── Immunité magie (🔮) : orbe + croix rouge barrée ────────────────────
  magicImmune: {
    emoji: '🔮', label: 'Immunité magie',
    draw(ctx) {
      // orbe magique (réutilise le motif spell)
      const g = ctx.createRadialGradient(13, 13, 2, 16, 16, 12);
      g.addColorStop(0, C.purpleHi);
      g.addColorStop(0.6, C.purple);
      g.addColorStop(1, C.purpleLo);
      circle(ctx, 16, 16, 11, g as unknown as string);
      circle(ctx, 12, 12, 3, 'rgba(255,255,255,0.55)');
      // croix rouge barrée (interdiction)
      line(ctx, 8, 8, 24, 24, 3.4, C.red);
      line(ctx, 24, 8, 8, 24, 3.4, C.red);
      // liseré blanc pour lisibilité
      line(ctx, 8, 8, 24, 24, 1.2, C.white);
      line(ctx, 24, 8, 8, 24, 1.2, C.white);
    },
  },

  // ── Exaltation (🌟) : étoile brillante ─────────────────────────────────
  exalt: {
    emoji: '🌟', label: 'Exaltation',
    draw(ctx) {
      // halo lumineux (éclat diffus) — rayon 13 → marge de 3px
      const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 13);
      g.addColorStop(0, 'rgba(255,230,120,0.5)');
      g.addColorStop(1, 'rgba(255,216,74,0)');
      circle(ctx, 16, 16, 13, g as unknown as string);
      // traits de lumière UNIQUEMENT dans les creux entre les branches de l'étoile
      for (let k = 0; k < 5; k++) {
        const a = (k * 72 - 54) * Math.PI / 180;
        line(ctx, 16 + Math.cos(a) * 5.5, 16 + Math.sin(a) * 5.5,
                 16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13, 1.4, C.yellowHi);
      }
      // étoile
      star5(ctx, 16, 16, 10, 4, C.yellow);
      star5(ctx, 16, 16, 6.5, 2.8, C.yellowHi);
      // reflet central
      circle(ctx, 16, 16, 2, C.white);
    },
  },
};
