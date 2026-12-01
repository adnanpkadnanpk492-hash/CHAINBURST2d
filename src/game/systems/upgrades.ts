import {
  COMBOS,
  ComboId,
  ElementTag,
  MODIFIER_IDS,
  MODIFIERS,
  ModifierId,
  PASSIVE_IDS,
  PASSIVES,
  PassiveId,
  PLAYER_CONFIG,
  WEAPON_IDS,
  WEAPONS,
  WeaponId,
} from '../config';
import { PlayerState } from '../entities/types';
import { RngStream } from '../rng';
import { ComboActivation, getCombosCompletedBy, syncPlayerCombos } from './combos';

export type UpgradeKind = 'weapon' | 'modifier' | 'passive';

export interface UpgradeOption {
  kind: UpgradeKind;
  id: WeaponId | ModifierId | PassiveId;
  name: string;
  description: string;
  currentLevel: number;
  nextLevel: number;
  color: string;
  tag?: ElementTag;
  completesCombos: ComboId[];
}

interface WeightedCandidate {
  option: UpgradeOption;
  weight: number;
}

/**
 * Generates N unique valid upgrade choices using the deterministic offer RNG stream.
 * Never offers maxed upgrades or slots beyond max capacity.
 * Subtly weights modifiers that complete combos so players reach exciting builds around minute 2-3.
 */
export function generateUpgradeOffers(
  player: PlayerState,
  offerRng: RngStream,
  fourthWeaponUnlocked: boolean
): UpgradeOption[] {
  const count = 3 + player.extraChoices;
  const ownedWeapons = Object.keys(player.weapons) as WeaponId[];
  const ownedModifiers = Object.keys(player.modifiers) as ModifierId[];
  const ownedPassives = Object.keys(player.passives) as PassiveId[];

  const candidates: WeightedCandidate[] = [];

  // 1. Weapons
  for (let i = 0; i < WEAPON_IDS.length; i++) {
    const id = WEAPON_IDS[i];
    const def = WEAPONS[id];
    if (def.unlockByShop === 'fourth_weapon' && !fourthWeaponUnlocked) continue;

    const lv = player.weapons[id] ?? 0;
    if (lv >= PLAYER_CONFIG.MAX_UPGRADE_LEVEL) continue;
    if (lv === 0 && ownedWeapons.length >= player.maxWeapons) continue;

    const weight = lv > 0 ? 1.15 : 0.95;
    candidates.push({
      weight,
      option: {
        kind: 'weapon',
        id,
        name: def.name,
        description: lv === 0 ? def.description : `Upgrade ${def.name} to Lv ${lv + 1}: higher damage & faster fire.`,
        currentLevel: lv,
        nextLevel: lv + 1,
        color: def.color,
        completesCombos: [],
      },
    });
  }

  // 2. Modifiers (with subtle combo-completion weighting)
  for (let i = 0; i < MODIFIER_IDS.length; i++) {
    const id = MODIFIER_IDS[i];
    const def = MODIFIERS[id];
    const lv = player.modifiers[id] ?? 0;
    if (lv >= PLAYER_CONFIG.MAX_UPGRADE_LEVEL) continue;
    if (lv === 0 && ownedModifiers.length >= PLAYER_CONFIG.MAX_MODIFIERS) continue;

    const completes = getCombosCompletedBy(player.modifiers, id);
    let weight = lv === 0 ? 1.3 : 1.05;
    // Early game nudge toward modifiers so combos are reachable by minute 2-3
    if (ownedModifiers.length === 0) {
      weight *= 1.5;
    } else if (completes.length > 0) {
      // Subtle weighting toward completing a combo
      weight *= 1.55 + Math.min(0.45, (completes.length - 1) * 0.22);
    }

    candidates.push({
      weight,
      option: {
        kind: 'modifier',
        id,
        name: def.name,
        description:
          lv === 0
            ? def.description
            : `Boost ${def.name} to Lv ${lv + 1}: stronger ${def.tag.toLowerCase()} effects & combos.`,
        currentLevel: lv,
        nextLevel: lv + 1,
        color: '#f4e6c3',
        tag: def.tag,
        completesCombos: completes,
      },
    });
  }

  // 3. Passives
  for (let i = 0; i < PASSIVE_IDS.length; i++) {
    const id = PASSIVE_IDS[i];
    const def = PASSIVES[id];
    const lv = player.passives[id] ?? 0;
    if (lv >= PLAYER_CONFIG.MAX_UPGRADE_LEVEL) continue;
    if (lv === 0 && ownedPassives.length >= PLAYER_CONFIG.MAX_PASSIVES) continue;

    // Slight boost to Vitality when player HP is below 55%
    const lowHpBoost = id === 'vitality' && player.hp / player.maxHp < 0.55 ? 1.35 : 1.0;

    candidates.push({
      weight: 0.9 * lowHpBoost,
      option: {
        kind: 'passive',
        id,
        name: def.name,
        description: def.description,
        currentLevel: lv,
        nextLevel: lv + 1,
        color: def.color,
        completesCombos: [],
      },
    });
  }

  // Weighted sampling without replacement
  const selected: UpgradeOption[] = [];
  const pool = candidates.slice();

  while (selected.length < count && pool.length > 0) {
    let totalWeight = 0;
    for (let i = 0; i < pool.length; i++) {
      totalWeight += pool[i].weight;
    }
    let roll = offerRng.next() * totalWeight;
    let pickIndex = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        pickIndex = i;
        break;
      }
    }
    selected.push(pool[pickIndex].option);
    pool.splice(pickIndex, 1);
  }

  return selected;
}

export function applyUpgradeOption(
  player: PlayerState,
  option: UpgradeOption,
  shopExtraXpFrac: number
): ComboActivation[] {
  if (option.kind === 'weapon') {
    const id = option.id as WeaponId;
    const prev = player.weapons[id] ?? 0;
    player.weapons[id] = Math.min(PLAYER_CONFIG.MAX_UPGRADE_LEVEL, prev + 1);
    if (prev === 0) {
      player.weaponCooldowns[id] = 0.08;
    }
  } else if (option.kind === 'modifier') {
    const id = option.id as ModifierId;
    const prev = player.modifiers[id] ?? 0;
    player.modifiers[id] = Math.min(PLAYER_CONFIG.MAX_UPGRADE_LEVEL, prev + 1);
  } else if (option.kind === 'passive') {
    const id = option.id as PassiveId;
    const prev = player.passives[id] ?? 0;
    const next = Math.min(PLAYER_CONFIG.MAX_UPGRADE_LEVEL, prev + 1);
    player.passives[id] = next;

    if (id === 'vitality') {
      player.maxHp += PASSIVES.vitality.perLevelBonus;
      player.hp = Math.min(player.maxHp, player.hp + 25);
      player.displayHp = Math.max(player.displayHp, player.hp);
    }
  }

  // Recompute derived stats
  const hasteLv = player.passives.haste ?? 0;
  player.hasteMultiplier = 1 + hasteLv * PASSIVES.haste.perLevelBonus;

  const magnetLv = player.passives.magnet ?? 0;
  player.magnetRadius = PLAYER_CONFIG.BASE_MAGNET_RADIUS * (1 + magnetLv * PASSIVES.magnet.perLevelBonus);

  const fortuneLv = player.passives.fortune ?? 0;
  player.xpMultiplier = 1 + shopExtraXpFrac + fortuneLv * PASSIVES.fortune.perLevelBonus;

  return syncPlayerCombos(player);
}

export function getComboHintText(comboIds: ComboId[]): string {
  if (comboIds.length === 0) return '';
  return comboIds.map((id) => COMBOS[id].name).join(' + ');
}
