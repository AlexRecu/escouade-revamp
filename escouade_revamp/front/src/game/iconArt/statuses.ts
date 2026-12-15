/**
 * iconArt/statuses — États & éléments.
 */
import { C, rect, circle, line, poly, path, strokePath } from './core';
import type { IconDef } from './core';

export const statusIcons: Record<string, IconDef> = {
  // ═══ ÉTATS & ÉLÉMENTS ════════════════════════════════════════════════
  poison: {
    emoji: '☠️', label: 'Poison',
    draw(ctx) {
      // Flacon de poison : liquide vert vif + bulles + crâne sur l'étiquette.
      const g = ctx.createRadialGradient(13, 18, 2, 16, 20, 11);
      g.addColorStop(0, C.poison);
      g.addColorStop(1, C.greenLo);
      circle(ctx, 16, 20, 9, g as unknown as string);
      rect(ctx, 13, 6, 6, 8, C.greenLo);
      rect(ctx, 12, 4, 8, 3, C.wood);
      // bulles
      circle(ctx, 13, 17, 1.6, C.poison);
      circle(ctx, 20, 19, 1.2, C.poison);
      circle(ctx, 17, 24, 1, C.poison);
      // crâne (étiquette)
      circle(ctx, 16, 20, 3.2, C.white);
      circle(ctx, 14.8, 19.5, 0.9, C.black);
      circle(ctx, 17.2, 19.5, 0.9, C.black);
      rect(ctx, 15, 22, 2, 1.4, C.black);
    },
  },
  fire: {
    emoji: '🔥', label: 'Feu',
    draw(ctx) {
      // Flamme : formes en goutte superposées (orange → jaune).
      path(ctx, () => {
        ctx.moveTo(16, 4);
        ctx.bezierCurveTo(22, 12, 24, 16, 22, 22);
        ctx.bezierCurveTo(21, 27, 11, 27, 10, 22);
        ctx.bezierCurveTo(8, 16, 12, 12, 16, 4);
      }, C.orangeLo);
      path(ctx, () => {
        ctx.moveTo(16, 9);
        ctx.bezierCurveTo(20, 15, 21, 18, 20, 22);
        ctx.bezierCurveTo(19, 26, 13, 26, 12, 22);
        ctx.bezierCurveTo(11, 18, 13, 15, 16, 9);
      }, C.orange);
      path(ctx, () => {
        ctx.moveTo(16, 15);
        ctx.bezierCurveTo(18.5, 19, 19, 21, 18, 23);
        ctx.bezierCurveTo(17, 25.5, 15, 25.5, 14, 23);
        ctx.bezierCurveTo(13, 21, 14, 19, 16, 15);
      }, C.yellow);
      circle(ctx, 16, 22, 2, C.yellowHi);
    },
  },
  ice: {
    emoji: '❄️', label: 'Glace',
    draw(ctx) {
      // Flocon : 6 branches + cristaux.
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2 - Math.PI / 2;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        line(ctx, 16, 16, 16 + dx * 12, 16 + dy * 12, 2, C.iceLo);
        line(ctx, 16, 16, 16 + dx * 12, 16 + dy * 12, 1, C.ice);
        // embranchements
        const bx = 16 + dx * 8, by = 16 + dy * 8;
        line(ctx, bx, by, bx + Math.cos(ang + 0.6) * 3, by + Math.sin(ang + 0.6) * 3, 1.2, C.ice);
        line(ctx, bx, by, bx + Math.cos(ang - 0.6) * 3, by + Math.sin(ang - 0.6) * 3, 1.2, C.ice);
      }
      circle(ctx, 16, 16, 2.5, C.ice);
      circle(ctx, 15, 15, 1, C.white);
    },
  },
  lightning: {
    emoji: '⚡', label: 'Foudre',
    draw(ctx) {
      // Foudre : éclair en zigzag jaune avec liseré.
      poly(ctx, [[18, 3], [8, 18], [15, 18], [12, 29], [25, 13], [17, 13], [22, 3]], C.orangeLo);
      poly(ctx, [[18, 4], [9, 17.5], [15, 17.5], [13, 27], [23, 13.5], [17, 13.5], [21, 4]], C.yellow);
      poly(ctx, [[17, 6], [12, 15], [15.5, 15], [14, 22], [19, 15], [16, 15], [19, 6]], C.yellowHi);
    },
  },
  air: {
    emoji: '💨', label: 'Air',
    draw(ctx) {
      // Volutes de vent : 3 courbes avec pointes.
      const gust = (y: number, len: number) => {
        strokePath(ctx, () => {
          ctx.moveTo(5, y);
          ctx.lineTo(5 + len, y);
          ctx.arc(5 + len + 3, y - 3, 3, -Math.PI / 2, Math.PI / 2);
        }, 2.4, C.blueHi);
      };
      gust(11, 14);
      gust(17, 18);
      gust(23, 12);
    },
  },
  earth: {
    emoji: '🪨', label: 'Terre',
    draw(ctx) {
      // Rocher : polygone facetté avec ombrage.
      poly(ctx, [[6, 26], [10, 12], [18, 8], [26, 16], [25, 26]], C.ironDk);
      poly(ctx, [[10, 12], [18, 8], [20, 16], [12, 20]], C.iron);
      poly(ctx, [[18, 8], [26, 16], [20, 16]], C.steelLo);
      poly(ctx, [[12, 20], [20, 16], [25, 26], [6, 26]], C.grayDk);
      // fissure
      line(ctx, 14, 18, 18, 24, 1, C.black);
    },
  },
  holy: {
    emoji: '✨', label: 'Sacré',
    draw(ctx) {
      // Croix rayonnante : halo + croix dorée + éclats.
      circle(ctx, 16, 16, 12, 'rgba(255,216,74,0.18)');
      circle(ctx, 16, 16, 9, 'rgba(255,216,74,0.25)');
      // croix
      rect(ctx, 14, 6, 4, 20, C.gold);
      rect(ctx, 8, 12, 16, 4, C.gold);
      rect(ctx, 14, 6, 1.5, 20, C.goldHi);
      rect(ctx, 8, 12, 16, 1.5, C.goldHi);
      // éclats
      const spark = (x: number, y: number, s: number) =>
        poly(ctx, [[x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]], C.yellowHi);
      spark(24, 8, 3);
      spark(8, 24, 2.4);
    },
  },
  hp: {
    emoji: '❤️', label: 'PV',
    draw(ctx) {
      // Cœur rouge (plus large, plus plat) avec reflet.
      path(ctx, () => {
        ctx.moveTo(16, 25);
        ctx.bezierCurveTo(2, 16, 2, 6, 10, 6);
        ctx.bezierCurveTo(13, 6, 16, 9, 16, 12);
        ctx.bezierCurveTo(16, 9, 19, 6, 22, 6);
        ctx.bezierCurveTo(30, 6, 30, 16, 16, 25);
      }, C.red);
      path(ctx, () => {
        ctx.moveTo(16, 22);
        ctx.bezierCurveTo(5, 15, 5, 8, 11, 8);
        ctx.bezierCurveTo(13.5, 8, 16, 10, 16, 13);
        ctx.bezierCurveTo(16, 10, 18.5, 8, 21, 8);
        ctx.bezierCurveTo(27, 8, 27, 15, 16, 22);
      }, C.redHi);
      circle(ctx, 9, 11, 2.4, 'rgba(255,255,255,0.6)');
    },
  },
  mp: {
    emoji: '💧', label: 'PM',
    draw(ctx) {
      // Goutte d'eau bleue avec reflet.
      path(ctx, () => {
        ctx.moveTo(16, 4);
        ctx.bezierCurveTo(24, 15, 26, 20, 26, 22);
        ctx.arc(16, 22, 10, 0, Math.PI);
        ctx.bezierCurveTo(6, 20, 8, 15, 16, 4);
      }, C.blue);
      path(ctx, () => {
        ctx.moveTo(16, 8);
        ctx.bezierCurveTo(21, 16, 22, 20, 22, 22);
        ctx.arc(16, 22, 6, 0, Math.PI);
        ctx.bezierCurveTo(10, 20, 11, 16, 16, 8);
      }, C.blueHi);
      circle(ctx, 12, 20, 2, 'rgba(255,255,255,0.7)');
    },
  },
  // ── Outil ninja (parchemin / scroll) ───────────────────────────────────
  scroll: {
    emoji: '📜', label: 'Outil',
    draw(ctx) {
      // Parchemin déroulé : feuille crème + rouleaux bois + sceau rouge.
      const g = ctx.createLinearGradient(8, 0, 24, 0);
      g.addColorStop(0, '#e8d8a8');
      g.addColorStop(0.5, '#f4e8c0');
      g.addColorStop(1, '#e0cf98');
      rect(ctx, 9, 8, 14, 18, g as unknown as string);
      // rouleaux haut / bas
      circle(ctx, 9, 8, 2.5, C.wood);
      circle(ctx, 23, 8, 2.5, C.wood);
      circle(ctx, 9, 26, 2.5, C.wood);
      circle(ctx, 23, 26, 2.5, C.wood);
      // lignes de texte
      for (let y = 12; y <= 20; y += 3) line(ctx, 12, y, 20, y, 1, C.woodLo);
      // sceau
      circle(ctx, 19, 22, 2, C.red);
    },
  },
};
