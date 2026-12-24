// Hook des effets visuels de combat : bouclier, dégâts/soin/statuts, action.
//
// Regroupe les 3 blocs d'animation qui comparent l'état de combat précédent au
// courant (ou le journal) pour déclencher un effet éphémère. Le composant
// `CombatView` ne fait plus que consommer `shieldFx`, `effects`, `actionFx`.

import { useEffect, useRef, useState } from 'react';
import type { CombatState } from '../../types/game';

/** Métadonnées de la dernière action (pour l'animation). */
export type ActionFx = {
  kind: string;
  name?: string;
  actorId: string;
  targetIds: string[];
  element?: string;
};

export function useCombatFx(combat: CombatState) {
  const { log, units } = combat;

  // ── Animation bouclier (protection) ─────────────────────────────────────
  // Quand le log contient « X protège Y » ou « X se protège », on affiche un
  // gros 🛡️ animé sur le protecteur pendant 1,2 s.
  const [shieldFx, setShieldFx] = useState<string | null>(null);
  const prevLogLenRef = useRef(0);
  useEffect(() => {
    const prevLen = prevLogLenRef.current;
    prevLogLenRef.current = log.length;
    if (log.length <= prevLen) return;
    // Vérifier les nouvelles entrées (depuis prevLen).
    for (let i = prevLen; i < log.length; i++) {
      const entry = log[i];
      // « X protège Y » ou « X se protège »
      const m = entry.match(/^(.+?) (?:se )?protège/);
      if (m) {
        const protectorName = m[1];
        const unit = units.find((u) => u.name === protectorName);
        if (unit) {
          setShieldFx(unit.id);
          const t = setTimeout(() => setShieldFx(null), 1200);
          return () => clearTimeout(t);
        }
      }
    }
  }, [log, units]);

  // ── Effets visuels ──────────────────────────────────────────────────────
  // On compare l'état de combat précédent au courant pour détecter : dégâts
  // (PV ↓), soin (PV ↑), mana (MP ↑) et statuts gagnés (bouclier, poison…).
  // Chaque effet est une clé `id:nom` ; la classe CSS correspondante anime le
  // token (flash rouge, étincelle verte, icône de bouclier…).
  const prevCombatRef = useRef<CombatState | null>(null);
  const [effects, setEffects] = useState<Record<string, string[]>>({});
  useEffect(() => {
    const prev = prevCombatRef.current;
    prevCombatRef.current = combat;
    if (!prev) return;
    const fx: Record<string, string[]> = {};
    const add = (id: string, e: string) => {
      (fx[id] ??= []).push(e);
    };
    for (const u of combat.units) {
      const p = prev.units.find((x) => x.id === u.id);
      if (!p) continue;
      if (u.currentHp < p.currentHp) add(u.id, 'fx-damage');
      else if (u.currentHp > p.currentHp) add(u.id, 'fx-heal');
      if ((u.currentMp ?? 0) > (p.currentMp ?? 0)) add(u.id, 'fx-mp');
      // Statuts gagnés (ex. Bouclier impénétrable, Poison…).
      for (const s of u.status ?? []) {
        if (!(p.status ?? []).some((ps) => ps.name === s.name)) {
          add(u.id, `fx-status-${s.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
        }
      }
    }
    if (Object.keys(fx).length > 0) {
      setEffects(fx);
      const t = setTimeout(() => setEffects({}), 900);
      return () => clearTimeout(t);
    }
  }, [combat]);

  // ── Effet d'action (potion / sort / compétence / attaque de zone) ────────
  // Le serveur envoie `lastAction` (avec un `seq` croissant) : on détecte le
  // changement et on anime la nature de l'action. Pour les attaques de zone
  // (plusieurs cibles affectées), on surligne **toutes** les cases impactées.
  const prevActionSeqRef = useRef<number>(-1);
  const [actionFx, setActionFx] = useState<ActionFx | null>(null);
  useEffect(() => {
    const la = combat.lastAction;
    if (!la || la.seq === prevActionSeqRef.current) return;
    prevActionSeqRef.current = la.seq;
    setActionFx({ kind: la.kind, name: la.name, actorId: la.actorId, targetIds: la.targetIds, element: la.element });
    // Les sorts de zone (Séisme, Colère de Gaïa) ont une animation plus longue
    // (fissures en 3 phases / vague de piliers) que les actions classiques.
    const isZone = la.name === 'Séisme' || la.name === 'Colère de Gaïa';
    const t = setTimeout(() => setActionFx(null), isZone ? 1900 : 900);
    return () => clearTimeout(t);
  }, [combat.lastAction]);

  return { shieldFx, effects, actionFx };
}
