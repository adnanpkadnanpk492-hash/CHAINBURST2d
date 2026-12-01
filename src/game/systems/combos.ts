import { COMBO_IDS, COMBOS, ComboId, ModifierId } from '../config';
import { PlayerState } from '../entities/types';

export interface ComboActivation {
  id: ComboId;
  level: number;
  isNewThisRun: boolean;
}

/**
 * Recomputes all active combos from the player's current modifier levels.
 * Strength scales with the lower of the two modifier levels.
 */
export function evaluateCombos(
  modifiers: Partial<Record<ModifierId, number>>
): Partial<Record<ComboId, number>> {
  const active: Partial<Record<ComboId, number>> = {};
  for (let i = 0; i < COMBO_IDS.length; i++) {
    const id = COMBO_IDS[i];
    const [mA, mB] = COMBOS[id].pair;
    const lvA = modifiers[mA] ?? 0;
    const lvB = modifiers[mB] ?? 0;
    if (lvA > 0 && lvB > 0) {
      active[id] = Math.min(lvA, lvB);
    }
  }
  return active;
}

/**
 * Syncs `player.activeCombos` and returns any combos newly activated on this upgrade.
 */
export function syncPlayerCombos(player: PlayerState): ComboActivation[] {
  const prev = player.activeCombos;
  const next = evaluateCombos(player.modifiers);
  const newlyActivated: ComboActivation[] = [];

  for (let i = 0; i < COMBO_IDS.length; i++) {
    const id = COMBO_IDS[i];
    const lv = next[id] ?? 0;
    if (lv > 0 && !(prev[id] && prev[id]! > 0)) {
      newlyActivated.push({ id, level: lv, isNewThisRun: true });
    }
  }

  player.activeCombos = next;
  return newlyActivated;
}

/**
 * Returns the list of combos that acquiring `modifierId` would immediately unlock.
 */
export function getCombosCompletedBy(
  modifiers: Partial<Record<ModifierId, number>>,
  modifierId: ModifierId
): ComboId[] {
  if ((modifiers[modifierId] ?? 0) > 0) return [];
  const completed: ComboId[] = [];
  for (let i = 0; i < COMBO_IDS.length; i++) {
    const id = COMBO_IDS[i];
    const [mA, mB] = COMBOS[id].pair;
    if (mA === modifierId && (modifiers[mB] ?? 0) > 0) {
      completed.push(id);
    } else if (mB === modifierId && (modifiers[mA] ?? 0) > 0) {
      completed.push(id);
    }
  }
  return completed;
}
