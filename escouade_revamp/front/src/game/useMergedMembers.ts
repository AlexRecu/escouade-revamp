// Fusion des données de membre (état de ville + exploration + combat) pour
// afficher les PV/MP/XP à jour dans la fiche perso et le ciblage des sorts.
//
// Même logique que `PartySidebar` : l'état de ville est la base, l'exploration
// (donjon) et le combat (plateau) surchargent les champs temps réel.

import { useMemo } from 'react';
import type { GameState, ExplorationState, CombatState } from '../types/game';

type Props = {
  state: GameState | null;
  exploration: ExplorationState | null;
  combat: CombatState | null;
  selectedMemberId: string | null;
};

export function useMergedMembers({ state, exploration, combat, selectedMemberId }: Props) {
  // Membre sélectionné (pour le panneau de détail) — résolu depuis l'état.
  // Pendant le donjon, l'état de ville n'est pas mis à jour : on fusionne les
  // données d'exploration (XP, PV, niveau…) sur le membre de base, comme le
  // fait `PartySidebar`. En combat, on fusionne aussi l'état du plateau
  // (PV/MP/isDead temps réel) pour que le token « vaincu » s'affiche.
  const selectedMember = useMemo(() => {
    if (!selectedMemberId) return null;
    const base = (state?.party.members ?? []).find((m) => m.id === selectedMemberId);
    if (!base) return null;
    const exp = exploration?.party.members.find((e) => e.id === base.id);
    const cu = combat?.units.find((u) => u.id === base.id);
    if (!exp && !cu) return base;
    return {
      ...base,
      // ⚠️ `xpToNext`/`xpNeeded` en **ternaires** (pas `??`) : au niveau max,
      // `exp.xpToNext`/`xpNeeded` sont `null` — un `??` retomberait sur la
      // valeur stale de `base` (ville) et la barre d'XP s'afficherait à tort
      // au niveau 30. `level`/`xp` gardent `??` (ils ne sont jamais `null`).
      level: exp?.level ?? base.level,
      xp: exp?.xp ?? base.xp,
      xpToNext: exp ? exp.xpToNext : base.xpToNext,
      xpNeeded: exp ? exp.xpNeeded : base.xpNeeded,
      hp: cu ? cu.currentHp : exp ? exp.hp : base.hp,
      maxHp: cu ? cu.maxHp : exp ? exp.maxHp : base.maxHp,
      mp: cu ? (cu.currentMp ?? base.mp) : exp ? exp.mp : base.mp,
      maxMp: cu ? (cu.maxMp ?? base.maxMp) : exp ? exp.maxMp : base.maxMp,
      isDead: cu ? cu.isDead : exp ? exp.isDead : base.isDead,
      // Détails de fiche à jour pendant le donjon (coffres, équipement, soins).
      avatar: exp?.avatar ?? base.avatar,
      equippableWeapons: exp?.equippableWeapons ?? base.equippableWeapons,
      canDualWield: exp?.canDualWield ?? base.canDualWield,
      stats: exp?.stats ?? base.stats,
      skills: exp?.skills ?? base.skills,
      spells: exp?.spells ?? base.spells,
      rightHand: exp?.rightHand ?? base.rightHand,
      leftHand: exp?.leftHand ?? base.leftHand,
      bag: exp?.bag ?? base.bag,
      monstronomicon: exp?.monstronomicon ?? base.monstronomicon,
      learnSlots: exp?.learnSlots ?? base.learnSlots,
      // Outils ninja (Ninja) : à jour pendant le donjon (création d'outil).
      nbTools: exp?.nbTools ?? base.nbTools,
      nbToolsCap: exp?.nbToolsCap ?? base.nbToolsCap,
    };
  }, [selectedMemberId, state, exploration, combat]);

  // Liste des membres avec PV/MP **à jour** (fusion exploration/combat sur
  // l'état de ville) — pour le ciblage des sorts de soin hors combat dans la
  // fiche perso. Même logique de fusion que `PartySidebar`.
  const mergedMembers = useMemo(() => {
    if (!state) return [];
    const base = state.party.members;
    const expMembers = exploration?.party.members ?? [];
    const combatUnits = combat?.units ?? [];
    return base.map((m) => {
      const exp = expMembers.find((e) => e.id === m.id);
      const cu = combatUnits.find((u) => u.id === m.id);
      return {
        ...m,
        hp: cu ? cu.currentHp : exp ? exp.hp : m.hp,
        maxHp: cu ? cu.maxHp : exp ? exp.maxHp : m.maxHp,
        mp: cu ? (cu.currentMp ?? m.mp) : exp ? exp.mp : m.mp,
        maxMp: cu ? (cu.maxMp ?? m.maxMp) : exp ? exp.maxMp : m.maxMp,
        isDead: cu ? cu.isDead : exp ? exp.isDead : m.isDead,
      };
    });
  }, [state, exploration, combat]);

  return { selectedMember, mergedMembers };
}
