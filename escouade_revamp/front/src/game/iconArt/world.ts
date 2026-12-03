/**
 * iconArt/world — Monde & ville + Divers.
 */
import { C, rect, circle, ring, line, poly, path, strokePath, vgrad, lgrad } from './core';
import type { IconDef } from './core';

export const worldIcons: Record<string, IconDef> = {
  // ═══ MONDE & VILLE ═══════════════════════════════════════════════════
  hub: {
    emoji: '🏰', label: 'Hub',
    draw(ctx) {
      // Château : mur + 2 tours + drapeau.
      // mur
      rect(ctx, 8, 14, 16, 14, C.iron);
      rect(ctx, 8, 14, 16, 2, C.steelLo);
      // tours
      rect(ctx, 5, 10, 5, 18, C.steelLo);
      rect(ctx, 22, 10, 5, 18, C.steelLo);
      // créneaux
      for (let x = 5; x < 27; x += 3) rect(ctx, x, 8, 2, 3, C.steelLo);
      // porte
      path(ctx, () => {
        ctx.moveTo(13, 28);
        ctx.lineTo(13, 20);
        ctx.arc(16, 20, 3, Math.PI, 0);
        ctx.lineTo(19, 28);
      }, C.woodDk);
      // drapeau
      line(ctx, 16, 4, 16, 10, 1.4, C.steel);
      poly(ctx, [[16, 4], [22, 6], [16, 8]], C.red);
    },
  },
  dungeon: {
    emoji: '⚔️', label: 'Donjon',
    draw(ctx) {
      // Entrée de donjon : arche sombre + pointes + lueur.
      // mur
      rect(ctx, 4, 8, 24, 22, C.grayDk);
      rect(ctx, 4, 8, 24, 2, C.gray);
      // arche (ouverture sombre)
      path(ctx, () => {
        ctx.moveTo(10, 30);
        ctx.lineTo(10, 16);
        ctx.arc(16, 16, 6, Math.PI, 0);
        ctx.lineTo(22, 30);
      }, C.black);
      // lueur intérieure
      path(ctx, () => {
        ctx.moveTo(12, 30);
        ctx.lineTo(12, 17);
        ctx.arc(16, 17, 4, Math.PI, 0);
        ctx.lineTo(20, 30);
      }, 'rgba(154,90,217,0.5)');
      // pointes
      for (const x of [6, 11, 16, 21, 26]) poly(ctx, [[x - 1.5, 8], [x + 1.5, 8], [x, 4]], C.gray);
    },
  },
  shop: {
    emoji: '🏪', label: 'Marchand',
    draw(ctx) {
      // Boutique : toit en pente + façade + auvent rayé + vitrine + pièce.
      // toit (pente, au-dessus de la façade)
      poly(ctx, [[4, 12], [16, 5], [28, 12]], C.red);
      poly(ctx, [[4, 12], [16, 5], [16, 12]], C.redHi);
      // façade
      rect(ctx, 6, 12, 20, 16, C.wood);
      rect(ctx, 6, 12, 20, 16, 'rgba(0,0,0,0.1)');
      // auvent rayé (sous le toit, au-dessus de la vitrine)
      for (let i = 0; i < 5; i++) {
        rect(ctx, 6 + i * 4, 13, 4, 4, i % 2 ? C.white : C.red);
      }
      // vitrine
      rect(ctx, 9, 18, 7, 7, C.ice);
      rect(ctx, 9, 18, 7, 7, 'rgba(255,255,255,0.3)');
      // porte
      rect(ctx, 18, 18, 5, 10, C.woodDk);
      // pièce (or) dans la vitrine
      circle(ctx, 12.5, 21.5, 2.2, C.gold);
      rect(ctx, 11.6, 20.6, 1.8, 1.8, C.goldDk);
    },
  },
  inn: {
    emoji: '🛏️', label: 'Auberge',
    draw(ctx) {
      // Lit : tête de lit + matelas + oreiller + lune (dormir).
      // lune
      circle(ctx, 24, 8, 4, C.yellow);
      circle(ctx, 26, 7, 3.4, C.wood);
      // tête de lit
      rect(ctx, 5, 10, 3, 16, C.wood);
      // matelas
      rect(ctx, 7, 20, 20, 6, C.white);
      rect(ctx, 7, 20, 20, 2, C.blueHi);
      // oreiller
      rect(ctx, 8, 17, 7, 4, C.white);
      // pieds
      rect(ctx, 8, 26, 2, 3, C.wood);
      rect(ctx, 24, 26, 2, 3, C.wood);
    },
  },
  church: {
    emoji: '⛪', label: 'Sanctuaire',
    draw(ctx) {
      // Église : nef + clocher + croix.
      // nef
      rect(ctx, 8, 16, 16, 12, C.iron);
      // toit nef
      poly(ctx, [[7, 16], [16, 10], [25, 16]], C.red);
      // clocher
      rect(ctx, 13, 8, 6, 8, C.steelLo);
      poly(ctx, [[12, 8], [16, 3], [20, 8]], C.red);
      // croix
      rect(ctx, 15.2, 0, 1.6, 4, C.gold);
      rect(ctx, 14, 1, 4, 1.4, C.gold);
      // porte
      path(ctx, () => {
        ctx.moveTo(13, 28);
        ctx.lineTo(13, 22);
        ctx.arc(16, 22, 3, Math.PI, 0);
        ctx.lineTo(19, 28);
      }, C.woodDk);
      // vitrail
      circle(ctx, 16, 14, 1.6, C.purple);
    },
  },
  quest: {
    emoji: '📜', label: 'Quêtes',
    draw(ctx) {
      // Déroulé de parchemin : feuille + rouleaux + sceau.
      // feuille
      const g = lgrad(ctx, 8, 0, 24, [[0, '#e8d8a8'], [0.5, '#f4e8c0'], [1, '#e0cf98']]);
      rect(ctx, 9, 8, 14, 18, g as unknown as string);
      // rouleaux haut/bas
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
  caravan: {
    emoji: '🐫', label: 'Caravane',
    draw(ctx) {
      // Caravane : chariot à bâche rayée + marchandise + roues (vue de profil).
      // caisse
      rect(ctx, 6, 16, 20, 8, C.wood);
      rect(ctx, 6, 16, 20, 2, C.woodHi);
      // bâche rayée (dôme)
      for (let i = 0; i < 5; i++) {
        const x = 6 + i * 4;
        ctx.fillStyle = i % 2 ? C.white : C.red;
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.quadraticCurveTo(x + 2, 8, x + 4, 16);
        ctx.closePath();
        ctx.fill();
      }
      // liseré de la bâche
      strokePath(ctx, () => {
        ctx.moveTo(6, 16);
        ctx.quadraticCurveTo(16, 7, 26, 16);
      }, 1.2, C.woodDk);
      // marchandise (caisse en avant)
      rect(ctx, 2, 20, 5, 5, C.woodLo);
      rect(ctx, 2, 20, 5, 1.4, C.woodHi);
      // roues
      const wheel = (x: number) => {
        circle(ctx, x, 25, 4, C.woodDk);
        ring(ctx, x, 25, 2.6, 1, C.wood);
        line(ctx, x - 3, 25, x + 3, 25, 1, C.wood);
        line(ctx, x, 22, x, 28, 1, C.wood);
      };
      wheel(11);
      wheel(21);
    },
  },

  // ═══ DIVERS ══════════════════════════════════════════════════════════
  gold: {
    emoji: '💰', label: 'Or',
    draw(ctx) {
      // Pile de pièces d'or.
      const coin = (x: number, y: number) => {
        circle(ctx, x, y, 5, C.gold);
        circle(ctx, x, y, 5, 'rgba(0,0,0,0)');
        ring(ctx, x, y, 3.4, 1, C.goldLo);
        circle(ctx, x - 1.5, y - 1.5, 1.2, C.goldHi);
      };
      coin(11, 22);
      coin(21, 22);
      coin(16, 18);
      coin(16, 12);
    },
  },
  victory: {
    emoji: '🏆', label: 'Victoire',
    draw(ctx) {
      // Coupe de trophée : bol + anses + pied.
      const g = lgrad(ctx, 8, 0, 24, [[0, C.goldLo], [0.5, C.goldHi], [1, C.goldLo]]);
      // bol
      path(ctx, () => {
        ctx.moveTo(8, 6);
        ctx.lineTo(24, 6);
        ctx.quadraticCurveTo(24, 16, 16, 16);
        ctx.quadraticCurveTo(8, 16, 8, 6);
      }, g as unknown as string);
      // anses
      strokePath(ctx, () => ctx.arc(7, 10, 3, -Math.PI / 2, Math.PI / 2), 2, C.gold);
      strokePath(ctx, () => ctx.arc(25, 10, 3, Math.PI / 2, -Math.PI / 2), 2, C.gold);
      // tige + pied
      rect(ctx, 14, 16, 4, 6, C.gold);
      rect(ctx, 10, 22, 12, 3, C.gold);
      rect(ctx, 9, 25, 14, 3, C.goldLo);
      // reflet
      rect(ctx, 10, 7, 2, 6, C.goldHi);
    },
  },
  defeat: {
    emoji: '💀', label: 'Défaite',
    draw(ctx) {
      // Tombe fraîchement creusée : terre + pierre tombale + croix.
      // tertre de terre
      path(ctx, () => {
        ctx.moveTo(3, 28);
        ctx.quadraticCurveTo(16, 18, 29, 28);
        ctx.closePath();
      }, C.woodLo);
      path(ctx, () => {
        ctx.moveTo(3, 28);
        ctx.quadraticCurveTo(16, 20, 29, 28);
        ctx.closePath();
      }, C.wood);
      // terre retournée (mottes)
      circle(ctx, 8, 27, 1.4, C.woodDk);
      circle(ctx, 24, 27, 1.4, C.woodDk);
      circle(ctx, 12, 28, 1, C.woodDk);
      // pierre tombale
      const g = vgrad(ctx, 16, 8, 26, [[0, C.steel], [1, C.ironDk]]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(11, 26);
      ctx.lineTo(11, 13);
      ctx.arc(16, 13, 5, Math.PI, 0);
      ctx.lineTo(21, 26);
      ctx.closePath();
      ctx.fill();
      // croix gravée
      rect(ctx, 15.2, 11, 1.6, 8, C.grayDk);
      rect(ctx, 13, 13, 6, 1.6, C.grayDk);
    },
  },
  hero: {
    emoji: '🧙', label: 'Héros',
    draw(ctx) {
      // Buste de héros : armure + épaulettes + cape + casque à plume + emblème.
      // cape (derrière)
      path(ctx, () => {
        ctx.moveTo(6, 29);
        ctx.quadraticCurveTo(4, 20, 8, 18);
        ctx.lineTo(10, 22);
        ctx.lineTo(10, 29);
      }, C.redLo);
      path(ctx, () => {
        ctx.moveTo(26, 29);
        ctx.quadraticCurveTo(28, 20, 24, 18);
        ctx.lineTo(22, 22);
        ctx.lineTo(22, 29);
      }, C.redLo);
      // torse (armure)
      path(ctx, () => {
        ctx.moveTo(9, 29);
        ctx.quadraticCurveTo(9, 21, 16, 21);
        ctx.quadraticCurveTo(23, 21, 23, 29);
        ctx.closePath();
      }, C.steel);
      // plastron (liseré or)
      path(ctx, () => {
        ctx.moveTo(12, 29);
        ctx.quadraticCurveTo(12, 24, 16, 24);
        ctx.quadraticCurveTo(20, 24, 20, 29);
        ctx.closePath();
      }, C.steelLo);
      // emblème (étoile or)
      const star = (cx: number, cy: number, ro: number, ri: number) => {
        const pts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? ri : ro;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        poly(ctx, pts, C.gold);
      };
      star(16, 26, 3.5, 1.5);
      // épaulettes
      circle(ctx, 9, 22, 3.5, C.gold);
      circle(ctx, 23, 22, 3.5, C.gold);
      circle(ctx, 9, 22, 1.6, C.goldHi);
      circle(ctx, 23, 22, 1.6, C.goldHi);
      // casque intégral de chevalier (couvre tout le visage)
      const hg = vgrad(ctx, 16, 6, 20, [[0, C.steelHi], [0.5, C.steel], [1, C.steelLo]]);
      path(ctx, () => {
        ctx.moveTo(10, 20);
        ctx.lineTo(10, 12);
        ctx.arc(16, 12, 6, Math.PI, 0);
        ctx.lineTo(22, 20);
        ctx.quadraticCurveTo(16, 22, 10, 20);
        ctx.closePath();
      }, hg as unknown as string);
      // fente (lance) + aérations
      rect(ctx, 12, 13, 8, 1.6, C.steelDk);
      rect(ctx, 15.2, 15, 1.6, 4, C.steelDk);
      // crête (panache) : belle plume rouge
      path(ctx, () => {
        ctx.moveTo(16, 6);
        ctx.quadraticCurveTo(11, 1, 14, 0);
        ctx.quadraticCurveTo(18, 1, 19, 3);
        ctx.quadraticCurveTo(17, 5, 16, 6);
      }, C.red);
      path(ctx, () => {
        ctx.moveTo(16, 6);
        ctx.quadraticCurveTo(13, 2, 15, 1);
        ctx.quadraticCurveTo(17, 2, 17, 4);
        ctx.quadraticCurveTo(16.5, 5, 16, 6);
      }, C.redHi);
    },
  },
  key: {
    emoji: '🔑', label: 'Clé',
    draw(ctx) {
      // Clé : boucle + tige + dents.
      ring(ctx, 11, 11, 5, 3, C.gold);
      line(ctx, 14, 14, 25, 25, 3, C.gold);
      line(ctx, 14, 14, 25, 25, 1, C.goldHi);
      // dents
      line(ctx, 22, 22, 25, 19, 2.4, C.gold);
      line(ctx, 24, 24, 27, 21, 2.4, C.gold);
    },
  },
  book: {
    emoji: '📖', label: 'Livre',
    draw(ctx) {
      // Livre ouvert : 2 pages + dos + lignes.
      // page gauche
      path(ctx, () => {
        ctx.moveTo(16, 8);
        ctx.quadraticCurveTo(8, 6, 5, 9);
        ctx.lineTo(5, 24);
        ctx.quadraticCurveTo(8, 21, 16, 23);
      }, C.white);
      // page droite
      path(ctx, () => {
        ctx.moveTo(16, 8);
        ctx.quadraticCurveTo(24, 6, 27, 9);
        ctx.lineTo(27, 24);
        ctx.quadraticCurveTo(24, 21, 16, 23);
      }, C.white);
      // dos
      line(ctx, 16, 8, 16, 23, 1.4, C.gray);
      // lignes
      for (let y = 12; y <= 20; y += 3) {
        line(ctx, 8, y, 14, y + 0.5, 0.8, C.gray);
        line(ctx, 18, y + 0.5, 24, y, 0.8, C.gray);
      }
      // tranche
      rect(ctx, 5, 24, 22, 2, C.red);
    },
  },
  xp: {
    emoji: '⭐', label: 'Expérience',
    draw(ctx) {
      // Étoile à 5 branches + éclat.
      const star = (cx: number, cy: number, ro: number, ri: number, color: string) => {
        const pts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? ri : ro;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        poly(ctx, pts, color);
      };
      star(16, 17, 12, 5, C.orangeLo);
      star(16, 17, 11, 4.6, C.yellow);
      star(16, 17, 6, 2.6, C.yellowHi);
    },
  },
};
