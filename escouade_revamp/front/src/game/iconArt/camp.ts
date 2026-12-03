/**
 * iconArt/camp — Campement & extérieur.
 */
import { C, rect, circle, line, poly, path, strokePath, vgrad, lgrad } from './core';
import type { IconDef } from './core';

export const campIcons: Record<string, IconDef> = {
  // ═══ CAMP & EXTÉRIEUR ═════════════════════════════════════════════════
  fish: {
    emoji: '🐟', label: 'Poisson',
    draw(ctx) {
      // Poisson : corps + nageoire caudale + œil + écailles.
      const g = lgrad(ctx, 6, 0, 24, [[0, C.blueLo], [0.5, C.blue], [1, C.blueHi]]);
      path(ctx, () => {
        ctx.moveTo(6, 16);
        ctx.quadraticCurveTo(14, 8, 22, 16);
        ctx.quadraticCurveTo(14, 24, 6, 16);
      }, g as unknown as string);
      // queue
      poly(ctx, [[22, 16], [28, 11], [26, 16], [28, 21]], C.blueLo);
      // œil
      circle(ctx, 10, 15, 1.6, C.white);
      circle(ctx, 10, 15, 0.8, C.black);
      // nageoire
      poly(ctx, [[14, 15], [17, 12], [18, 16]], C.blueLo);
    },
  },
  fishing: {
    emoji: '🎣', label: 'Pêche',
    draw(ctx) {
      // Canne à pêche + fil + hameçon.
      strokePath(ctx, () => {
        ctx.moveTo(6, 28);
        ctx.quadraticCurveTo(14, 10, 24, 6);
      }, 2.4, C.wood);
      // moulinet
      circle(ctx, 9, 25, 2.5, C.woodDk);
      circle(ctx, 9, 25, 1, C.woodHi);
      // fil
      strokePath(ctx, () => {
        ctx.moveTo(24, 6);
        ctx.lineTo(24, 20);
      }, 1, C.white);
      // hameçon
      strokePath(ctx, () => {
        ctx.arc(24, 22, 3, -Math.PI / 2, Math.PI);
      }, 1.6, C.steel);
      poly(ctx, [[24, 25], [22.5, 23], [25.5, 23]], C.steel);
    },
  },
  campfire: {
    emoji: '🔥', label: 'Feu de camp',
    draw(ctx) {
      // Bûches croisées + flammes.
      // bûches
      line(ctx, 8, 26, 24, 22, 4, C.wood);
      line(ctx, 8, 26, 24, 22, 1.4, C.woodHi);
      line(ctx, 24, 26, 8, 22, 4, C.woodLo);
      // flammes
      path(ctx, () => {
        ctx.moveTo(16, 8);
        ctx.bezierCurveTo(21, 15, 22, 18, 20, 22);
        ctx.bezierCurveTo(18, 25, 14, 25, 12, 22);
        ctx.bezierCurveTo(10, 18, 12, 15, 16, 8);
      }, C.orange);
      path(ctx, () => {
        ctx.moveTo(16, 14);
        ctx.bezierCurveTo(18.5, 18, 19, 20, 18, 22);
        ctx.bezierCurveTo(17, 24, 15, 24, 14, 22);
        ctx.bezierCurveTo(13, 20, 14, 18, 16, 14);
      }, C.yellow);
      circle(ctx, 16, 21, 1.6, C.yellowHi);
    },
  },
  wood: {
    emoji: '🪵', label: 'Bois',
    draw(ctx) {
      // Fagot de 3 bûches en vue 3/4 profil (cylindres inclinés, face annelée).
      const log = (x: number, y: number, ang: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        // corps (cylindre)
        const g = vgrad(ctx, 0, -3.5, 3.5, [[0, C.woodHi], [0.5, C.wood], [1, C.woodLo]]);
        rect(ctx, -8, -3.5, 16, 7, g as unknown as string);
        // écorce
        line(ctx, -7, -1.5, 7, -1.5, 0.7, C.woodLo);
        line(ctx, -7, 1.5, 7, 1.5, 0.7, C.woodLo);
        // face avant (ellipse annelée)
        ctx.fillStyle = C.woodHi;
        ctx.beginPath();
        ctx.ellipse(8, 0, 2.6, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.wood;
        ctx.beginPath();
        ctx.ellipse(8, 0, 1.7, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.woodLo;
        ctx.beginPath();
        ctx.ellipse(8, 0, 0.8, 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      log(16, 22, -0.18);  // bas
      log(13, 15, 0.12);   // milieu
      log(19, 15, -0.12);  // haut
    },
  },
  campfireOut: {
    emoji: '🔥', label: 'Feu éteint',
    draw(ctx) {
      // Feu de camp éteint : bûches croisées + braises + fumée.
      // bûches
      line(ctx, 8, 26, 24, 22, 4, C.wood);
      line(ctx, 8, 26, 24, 22, 1.4, C.woodHi);
      line(ctx, 24, 26, 8, 22, 4, C.woodLo);
      // braises (rouge sombre)
      circle(ctx, 14, 23, 1.6, C.redLo);
      circle(ctx, 18, 24, 1.4, C.red);
      circle(ctx, 16, 22, 1.2, C.orangeLo);
      // fumée (volutes grises)
      strokePath(ctx, () => {
        ctx.moveTo(16, 20);
        ctx.quadraticCurveTo(13, 15, 16, 11);
        ctx.quadraticCurveTo(19, 8, 16, 4);
      }, 2, 'rgba(150,150,160,0.5)');
      strokePath(ctx, () => {
        ctx.moveTo(19, 19);
        ctx.quadraticCurveTo(21, 14, 19, 9);
      }, 1.4, 'rgba(150,150,160,0.35)');
    },
  },
};
