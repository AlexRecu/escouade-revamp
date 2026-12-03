/**
 * iconArt/combat — Actions de combat + consommables.
 */
import { C, rect, circle, ring, line, poly, path, strokePath, lgrad, pxl, vial } from './core';
import type { IconDef } from './core';

export const combatIcons: Record<string, IconDef> = {
  // ═══ ACTIONS DE COMBAT ═══════════════════════════════════════════════
  attack: {
    emoji: '⚔️', label: 'Attaque',
    draw(ctx) {
      // Attaque (modèle Paint 32×32) : deux épées croisées.
      pxl(ctx, [
        [4, 4, 3, C.black], [25, 4, 3, C.ironDk], [4, 5, 1, C.black], [5, 5, 1, C.steel], [6, 5, 1, C.iron],
        [7, 5, 1, C.black], [24, 5, 1, C.ironDk], [25, 5, 1, C.iron], [26, 5, 1, C.steel],
        [27, 5, 1, C.ironDk], [4, 6, 1, C.black], [5, 6, 1, C.iron], [6, 6, 1, C.steel], [7, 6, 1, C.iron],
        [8, 6, 1, C.black], [23, 6, 1, C.ironDk], [24, 6, 1, C.iron], [25, 6, 1, C.steel],
        [26, 6, 1, C.iron], [27, 6, 1, C.ironDk], [5, 7, 1, C.black], [6, 7, 1, C.iron], [7, 7, 2, C.steel],
        [9, 7, 1, C.black], [22, 7, 1, C.ironDk], [23, 7, 2, C.steel], [25, 7, 1, C.iron],
        [26, 7, 1, C.ironDk], [6, 8, 1, C.black], [7, 8, 1, C.steel], [8, 8, 1, C.steelHi],
        [9, 8, 1, C.steel], [10, 8, 2, C.black], [20, 8, 2, C.ironDk], [22, 8, 1, C.steel],
        [23, 8, 1, C.steelHi], [24, 8, 1, C.steel], [25, 8, 1, C.ironDk], [7, 9, 1, C.black],
        [8, 9, 1, C.steel], [9, 9, 1, C.steelHi], [10, 9, 1, C.ice], [11, 9, 1, C.iron], [12, 9, 1, C.black],
        [19, 9, 1, C.ironDk], [20, 9, 1, C.iron], [21, 9, 1, C.ice], [22, 9, 1, C.steelHi],
        [23, 9, 1, C.steel], [24, 9, 1, C.ironDk], [8, 10, 1, C.black], [9, 10, 1, C.ice],
        [10, 10, 1, C.steelHi], [11, 10, 1, C.steel], [12, 10, 1, C.ice], [13, 10, 1, C.black],
        [18, 10, 1, C.ironDk], [19, 10, 1, C.ice], [20, 10, 1, C.steel], [21, 10, 1, C.steelHi],
        [22, 10, 1, C.ice], [23, 10, 1, C.ironDk], [8, 11, 1, C.black], [9, 11, 1, C.iron],
        [10, 11, 1, C.steel], [11, 11, 1, C.steelHi], [12, 11, 1, C.steel], [13, 11, 1, C.iron],
        [14, 11, 1, C.black], [17, 11, 1, C.ironDk], [18, 11, 1, C.iron], [19, 11, 1, C.steel],
        [20, 11, 1, C.steelHi], [21, 11, 1, C.steel], [22, 11, 1, C.iron], [23, 11, 1, C.ironDk],
        [9, 12, 1, C.black], [10, 12, 1, C.ice], [11, 12, 2, C.steel], [13, 12, 2, C.iron],
        [15, 12, 1, C.black], [16, 12, 1, C.ironDk], [17, 12, 1, C.iron], [18, 12, 1, C.steel],
        [19, 12, 1, C.steelHi], [20, 12, 1, C.steel], [21, 12, 1, C.ice], [22, 12, 1, C.ironDk],
        [10, 13, 1, C.black], [11, 13, 2, C.iron], [13, 13, 1, C.steel], [14, 13, 1, C.iron],
        [15, 13, 1, C.ironDk], [16, 13, 1, C.iron], [17, 13, 1, C.steel], [18, 13, 1, C.steelHi],
        [19, 13, 1, C.steel], [20, 13, 1, C.iron], [21, 13, 1, C.ironDk], [9, 14, 1, C.gold],
        [11, 14, 1, C.black], [12, 14, 2, C.iron], [14, 14, 1, C.ironDk], [15, 14, 1, C.iron],
        [16, 14, 1, C.steel], [17, 14, 1, C.steelHi], [18, 14, 1, C.steel], [19, 14, 1, C.iron],
        [20, 14, 1, C.ironDk], [22, 14, 1, C.goldLo], [9, 15, 1, C.green], [10, 15, 1, C.gold],
        [12, 15, 1, C.black], [13, 15, 1, C.ironDk], [14, 15, 1, C.iron], [15, 15, 1, C.steel],
        [16, 15, 1, C.steelHi], [17, 15, 1, C.steel], [18, 15, 1, C.iron], [19, 15, 1, C.ironDk],
        [21, 15, 1, C.goldLo], [22, 15, 1, C.red], [10, 16, 3, C.gold], [14, 16, 1, C.skin],
        [15, 16, 1, C.steelHi], [16, 16, 1, C.steel], [17, 16, 1, C.iron], [18, 16, 1, C.ironDk],
        [19, 16, 2, C.goldLo], [21, 16, 1, C.gold], [11, 17, 1, C.gold], [12, 17, 1, C.goldLo],
        [13, 17, 1, C.gold], [14, 17, 1, C.greenHi], [15, 17, 1, C.skin], [16, 17, 1, C.iron],
        [17, 17, 1, C.ironDk], [19, 17, 1, C.wood], [20, 17, 1, C.goldLo], [11, 18, 1, C.goldLo],
        [13, 18, 1, C.goldLo], [14, 18, 1, C.gold], [16, 18, 1, C.ironDk], [18, 18, 1, C.woodLo],
        [20, 18, 1, C.wood], [12, 19, 1, C.woodLo], [14, 19, 1, C.goldLo], [15, 19, 1, C.gold],
        [17, 19, 1, C.wood], [19, 19, 1, C.woodLo], [10, 20, 1, C.wood], [11, 20, 1, C.woodLo],
        [13, 20, 1, C.goldLo], [14, 20, 2, C.gold], [17, 20, 1, C.goldLo], [18, 20, 1, C.wood],
        [20, 20, 2, C.woodLo], [9, 21, 2, C.wood], [11, 21, 1, C.woodLo], [15, 21, 2, C.gold],
        [20, 21, 1, C.woodLo], [21, 21, 1, C.wood], [22, 21, 1, C.woodLo], [8, 22, 2, C.wood],
        [10, 22, 1, C.woodLo], [14, 22, 1, C.goldLo], [16, 22, 1, C.green], [17, 22, 1, C.gold],
        [21, 22, 1, C.woodLo], [22, 22, 1, C.wood], [23, 22, 1, C.woodLo], [6, 23, 1, C.gold],
        [7, 23, 1, C.goldLo], [8, 23, 2, C.woodLo], [22, 23, 1, C.woodLo], [23, 23, 1, C.wood],
        [24, 23, 1, C.goldLo], [25, 23, 1, C.gold], [5, 24, 3, C.gold], [8, 24, 1, C.goldLo],
        [23, 24, 1, C.goldLo], [24, 24, 3, C.gold], [5, 25, 1, C.gold], [6, 25, 1, C.green],
        [7, 25, 2, C.gold], [23, 25, 2, C.gold], [25, 25, 1, C.red], [26, 25, 1, C.gold], [6, 26, 2, C.gold],
        [24, 26, 2, C.gold],
      ]);
    },
  },
  shield: {
    emoji: '🛡️', label: 'Bouclier',
    draw(ctx) {
      // Écu : forme arrondie en bas, liseré or, boss central.
      const body = () => {
        ctx.moveTo(16, 4);
        ctx.lineTo(27, 8);
        ctx.lineTo(27, 16);
        ctx.quadraticCurveTo(27, 24, 16, 29);
        ctx.quadraticCurveTo(5, 24, 5, 16);
        ctx.lineTo(5, 8);
        ctx.closePath();
      };
      path(ctx, body, C.gold);
      path(ctx, () => {
        ctx.moveTo(16, 6);
        ctx.lineTo(25, 9.5);
        ctx.lineTo(25, 16);
        ctx.quadraticCurveTo(25, 23, 16, 27);
        ctx.quadraticCurveTo(7, 23, 7, 16);
        ctx.lineTo(7, 9.5);
        ctx.closePath();
      }, C.steel);
      // reflet
      path(ctx, () => {
        ctx.moveTo(10, 10);
        ctx.lineTo(14, 8.5);
        ctx.lineTo(12, 20);
        ctx.lineTo(9, 16);
        ctx.closePath();
      }, C.steelHi);
      // boss
      circle(ctx, 16, 15, 4, C.gold);
      circle(ctx, 15, 14, 1.4, C.goldHi);
    },
  },
  potion: {
    emoji: '🧪', label: 'Antidote',
    draw(ctx) { vial(ctx, C.greenHi, C.green, C.greenLo); },
  },
  potionRed: {
    emoji: '🧪', label: 'Potion',
    draw(ctx) { vial(ctx, C.redHi, C.red, C.redLo); },
  },
  potionRedPlus: {
    emoji: '🧪', label: 'Potion +',
    draw(ctx) { vial(ctx, C.redHi, C.red, C.redLo, '+'); },
  },
  potionRedX: {
    emoji: '🧪', label: 'Potion X',
    draw(ctx) { vial(ctx, C.redHi, C.red, C.redLo, 'X'); },
  },
  ether: {
    emoji: '🧪', label: 'Éther',
    draw(ctx) { vial(ctx, C.blueHi, C.blue, C.blueLo); },
  },
  etherPlus: {
    emoji: '🧪', label: 'Éther +',
    draw(ctx) { vial(ctx, C.blueHi, C.blue, C.blueLo, '+'); },
  },
  etherX: {
    emoji: '🧪', label: 'Éther X',
    draw(ctx) { vial(ctx, C.blueHi, C.blue, C.blueLo, 'X'); },
  },
  elixir: {
    emoji: '🧪', label: 'Élixir',
    draw(ctx) { vial(ctx, C.yellowHi, C.orange, C.orangeLo); },
  },
  serum: {
    emoji: '🧪', label: 'Sérum',
    draw(ctx) { vial(ctx, C.purpleHi, C.purple, C.purpleLo); },
  },
  repousse: {
    emoji: '🧪', label: 'Repousse',
    draw(ctx) { vial(ctx, C.gray, C.grayDk, C.black); },
  },
  phoenixTail: {
    emoji: '🪶', label: 'Queue de phénix',
    draw(ctx) {
      // Plume de phénix : barbe en dégradé (vert → jaune → orange → rouge),
      // pointe effilochée, base duveteuse blanche avec calamus.
      // barbe (dégradé le long de la longueur)
      const g = ctx.createLinearGradient(10, 24, 26, 6);
      g.addColorStop(0, C.green);
      g.addColorStop(0.45, C.yellow);
      g.addColorStop(0.75, C.orange);
      g.addColorStop(1, C.red);
      path(ctx, () => {
        ctx.moveTo(9, 25);
        ctx.quadraticCurveTo(13, 13, 23, 5);
        ctx.lineTo(28, 9);
        ctx.quadraticCurveTo(21, 19, 13, 27);
        ctx.closePath();
      }, g as unknown as string);
      // pointe effilochée (brins)
      poly(ctx, [[23, 5], [27, 1], [26, 6]], C.red);
      poly(ctx, [[25, 6], [30, 3], [28, 9]], C.red);
      poly(ctx, [[27, 8], [31, 7], [28, 11]], C.orange);
      // calamus (tige blanche)
      line(ctx, 4, 28, 11, 22, 2, C.white);
      // base duveteuse
      circle(ctx, 8, 26, 3.5, C.white);
      circle(ctx, 11, 24, 2.5, C.white);
      circle(ctx, 6, 23, 2, C.white);
      // épingle
      line(ctx, 2, 27, 7, 26, 1.4, C.white);
    },
  },
  rope: {
    emoji: '🪢', label: 'Corde',
    draw(ctx) {
      // Corde enroulée au sol : spire épaisse (vue plongeante) + bout qui dépasse.
      const ellipse = (rx: number, ry: number, w: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(16, 16, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      };
      // spire (contour sombre + corps)
      ellipse(10, 7.5, 6.5, C.black);
      ellipse(10, 7.5, 4.5, C.wood);
      // torsion (traits diagonaux le long de la spire)
      for (let i = 0; i < 14; i++) {
        const t = (i / 14) * Math.PI * 2;
        const x = 16 + 10 * Math.cos(t);
        const y = 16 + 7.5 * Math.sin(t);
        line(ctx, x - 1.5, y - 1.2, x + 1.5, y + 1.2, 1, C.woodDk);
      }
      // bout qui dépasse (bas gauche)
      strokePath(ctx, () => {
        ctx.moveTo(9, 21);
        ctx.quadraticCurveTo(2, 23, 5, 28);
      }, 5.5, C.black);
      strokePath(ctx, () => {
        ctx.moveTo(9, 21);
        ctx.quadraticCurveTo(2, 23, 5, 28);
      }, 3.5, C.wood);
      // extrémité coupée
      line(ctx, 4, 27, 7, 29, 2, C.woodHi);
    },
  },
  spell: {
    emoji: '🔮', label: 'Sort',
    draw(ctx) {
      // Orbe magique : sphère violette lumineuse + éclats.
      const g = ctx.createRadialGradient(13, 13, 2, 16, 16, 12);
      g.addColorStop(0, C.purpleHi);
      g.addColorStop(0.6, C.purple);
      g.addColorStop(1, C.purpleLo);
      circle(ctx, 16, 16, 11, g as unknown as string);
      // reflet
      circle(ctx, 12, 12, 3, 'rgba(255,255,255,0.55)');
      // éclats (étoiles)
      const spark = (x: number, y: number, s: number) => {
        poly(ctx, [[x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]], C.white);
      };
      spark(24, 8, 3);
      spark(8, 24, 2);
      spark(25, 22, 1.6);
    },
  },
  skill: {
    emoji: '⚡', label: 'Compétence',
    draw(ctx) {
      // Compétence : étoile à 4 branches (pouvoir) + halo.
      circle(ctx, 16, 16, 12, 'rgba(154,90,217,0.2)');
      const star4 = (cx: number, cy: number, ro: number, ri: number, color: string) => {
        const pts: [number, number][] = [];
        for (let i = 0; i < 8; i++) {
          const r = i % 2 ? ri : ro;
          const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        poly(ctx, pts, color);
      };
      star4(16, 16, 12, 4, C.purple);
      star4(16, 16, 11, 3.6, C.purpleHi);
      star4(16, 16, 5, 2, C.white);
    },
  },
  
  combo: {
    emoji: '🌀', label: 'Combo',
    draw(ctx) {
      // Combo : 3 entaillements croisés (coups enchaînés du samouraï).
      const slash = (ang: number, len: number, w: number, color: string) => {
        ctx.save();
        ctx.translate(16, 16);
        ctx.rotate(ang);
        strokePath(ctx, () => {
          ctx.moveTo(-len / 2, 2);
          ctx.quadraticCurveTo(0, -4, len / 2, 2);
        }, w, color);
        ctx.restore();
      };
      slash(-0.6, 26, 3.4, C.steel);
      slash(0.6, 24, 3, C.steelHi);
      slash(1.57, 20, 2.6, C.white);
    },
  },
  move: {
    emoji: '🚶', label: 'Déplacer',
    draw(ctx) {
      // Pavé directionnel (D-pad) : croix + 4 flèches.
      // base
      ctx.fillStyle = C.grayDk;
      ctx.beginPath();
      ctx.roundRect(4, 4, 24, 24, 5);
      ctx.fill();
      // croix (relief)
      ctx.fillStyle = C.gray;
      ctx.beginPath();
      ctx.roundRect(12, 6, 8, 20, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(6, 12, 20, 8, 2);
      ctx.fill();
      // flèches
      poly(ctx, [[16, 8], [13.5, 12], [18.5, 12]], C.steelHi);
      poly(ctx, [[16, 24], [13.5, 20], [18.5, 20]], C.steelHi);
      poly(ctx, [[8, 16], [12, 13.5], [12, 18.5]], C.steelHi);
      poly(ctx, [[24, 16], [20, 13.5], [20, 18.5]], C.steelHi);
    },
  },
  flee: {
    emoji: '🏃', label: 'Fuir',
    draw(ctx) {
      // Bouton avance rapide : deux triangles pleins (double lecture) dans un cercle.
      // Style D-pad : flèches blanches sur fond gris.
      // cercle
      circle(ctx, 16, 16, 13, C.grayDk);
      ring(ctx, 16, 16, 12, 1.5, C.gray);
      // double triangle (centre à 17, se touchant)
      poly(ctx, [[9, 9], [9, 23], [17, 16]], C.white);
      poly(ctx, [[17, 9], [17, 23], [25, 16]], C.white);
    },
  },
  bag: {
    emoji: '🎒', label: 'Sac',
    draw(ctx) {
      // Sacoche : corps arrondi + rabat + boucle.
      const g = lgrad(ctx, 6, 0, 26, [[0, C.woodLo], [0.5, C.wood], [1, C.woodLo]]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(6, 10, 20, 16, 4);
      ctx.fill();
      // rabat
      ctx.fillStyle = C.woodHi;
      ctx.beginPath();
      ctx.roundRect(6, 10, 20, 7, 4);
      ctx.fill();
      // anse
      strokePath(ctx, () => ctx.arc(16, 10, 5, Math.PI, 0), 2.4, C.woodDk);
      // boucle
      rect(ctx, 14, 15, 4, 4, C.gold);
      circle(ctx, 16, 17, 1, C.goldDk);
    },
  },
};
