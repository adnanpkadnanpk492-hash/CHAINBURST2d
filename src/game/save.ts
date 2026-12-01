import {
  COMBOS,
  ComboId,
  ELEMENTS,
  ElementTag,
  SCORE_CONFIG,
  SHOP_UPGRADES,
  ShopUpgradeId,
} from './config';

export const SAVE_STORAGE_KEY = 'detonaut_save_v1';
const LEGACY_SAVE_STORAGE_KEY = 'chainburst_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

export interface GameSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  screenShake: boolean;
  reducedFlashing: boolean;
  damageNumbers: boolean;
}

export interface SaveData {
  version: number;
  credits: number;
  shopRanks: Record<ShopUpgradeId, number>;
  discoveredCombos: ComboId[];
  dailyBestScores: Record<string, number>; // YYYY-MM-DD -> score
  bestFreeScore: number;
  totalRuns: number;
  totalWins: number;
  tutorialSeen: boolean;
  settings: GameSettings;
}

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_SCHEMA_VERSION,
    credits: 0,
    shopRanks: {
      max_hp: 0,
      move_speed: 0,
      starting_reroll: 0,
      extra_xp: 0,
      extra_choice: 0,
      fourth_weapon: 0,
    },
    discoveredCombos: [],
    dailyBestScores: {},
    bestFreeScore: 0,
    totalRuns: 0,
    totalWins: 0,
    tutorialSeen: false,
    settings: {
      masterVolume: 0.75,
      sfxVolume: 0.85,
      musicVolume: 0.55,
      muted: false,
      screenShake: true,
      reducedFlashing: false,
      damageNumbers: true,
    },
  };
}

function clamp01(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function sanitizeSave(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const shopRanks = { ...def.shopRanks };
  if (obj.shopRanks && typeof obj.shopRanks === 'object') {
    const rawRanks = obj.shopRanks as Record<string, unknown>;
    (Object.keys(SHOP_UPGRADES) as ShopUpgradeId[]).forEach((id) => {
      const val = rawRanks[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        shopRanks[id] = Math.max(0, Math.min(SHOP_UPGRADES[id].maxRank, Math.floor(val)));
      }
    });
  }

  const discoveredCombos: ComboId[] = [];
  if (Array.isArray(obj.discoveredCombos)) {
    for (const item of obj.discoveredCombos) {
      if (typeof item === 'string' && item in COMBOS && !discoveredCombos.includes(item as ComboId)) {
        discoveredCombos.push(item as ComboId);
      }
    }
  }

  const dailyBestScores: Record<string, number> = {};
  if (obj.dailyBestScores && typeof obj.dailyBestScores === 'object') {
    for (const [k, v] of Object.entries(obj.dailyBestScores as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        dailyBestScores[k] = Math.floor(v);
      }
    }
  }

  const rawSettings = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Record<string, unknown>;

  return {
    version: SAVE_SCHEMA_VERSION,
    credits: typeof obj.credits === 'number' && Number.isFinite(obj.credits) ? Math.max(0, Math.floor(obj.credits)) : 0,
    shopRanks,
    discoveredCombos,
    dailyBestScores,
    bestFreeScore:
      typeof obj.bestFreeScore === 'number' && Number.isFinite(obj.bestFreeScore)
        ? Math.max(0, Math.floor(obj.bestFreeScore))
        : 0,
    totalRuns: typeof obj.totalRuns === 'number' && Number.isFinite(obj.totalRuns) ? Math.max(0, Math.floor(obj.totalRuns)) : 0,
    totalWins: typeof obj.totalWins === 'number' && Number.isFinite(obj.totalWins) ? Math.max(0, Math.floor(obj.totalWins)) : 0,
    tutorialSeen: Boolean(obj.tutorialSeen),
    settings: {
      masterVolume: clamp01(rawSettings.masterVolume, def.settings.masterVolume),
      sfxVolume: clamp01(rawSettings.sfxVolume, def.settings.sfxVolume),
      musicVolume: clamp01(rawSettings.musicVolume, def.settings.musicVolume),
      muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : def.settings.muted,
      screenShake: typeof rawSettings.screenShake === 'boolean' ? rawSettings.screenShake : def.settings.screenShake,
      reducedFlashing:
        typeof rawSettings.reducedFlashing === 'boolean' ? rawSettings.reducedFlashing : def.settings.reducedFlashing,
      damageNumbers:
        typeof rawSettings.damageNumbers === 'boolean' ? rawSettings.damageNumbers : def.settings.damageNumbers,
    },
  };
}

export function loadSave(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultSave();
    const text =
      window.localStorage.getItem(SAVE_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SAVE_STORAGE_KEY);
    if (!text) return createDefaultSave();
    return sanitizeSave(JSON.parse(text));
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(save: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Storage full or disabled (private mode / sandbox iframe) - fail silently.
  }
}

export function resetSaveStorage(): SaveData {
  const fresh = createDefaultSave();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_SAVE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return fresh;
}

export function computeRunScore(params: {
  elapsedSec: number;
  kills: number;
  combosTriggered: number;
  victory: boolean;
}): number {
  const timePts = Math.floor(params.elapsedSec * SCORE_CONFIG.POINTS_PER_SECOND);
  const killPts = params.kills * SCORE_CONFIG.POINTS_PER_KILL;
  const comboPts = params.combosTriggered * SCORE_CONFIG.POINTS_PER_COMBO;
  const winPts = params.victory ? SCORE_CONFIG.VICTORY_BONUS : 0;
  return timePts + killPts + comboPts + winPts;
}

export function computeCreditsEarned(params: {
  elapsedSec: number;
  kills: number;
  newCombosCount: number;
  victory: boolean;
}): number {
  const base =
    Math.floor(params.elapsedSec / 10) * SCORE_CONFIG.CREDITS_PER_10_SEC +
    Math.floor(params.kills / 10) * SCORE_CONFIG.CREDITS_PER_10_KILLS +
    params.newCombosCount * SCORE_CONFIG.CREDITS_PER_NEW_COMBO +
    (params.victory ? SCORE_CONFIG.CREDITS_VICTORY_BONUS : 0);
  return Math.max(10, base);
}

export function formatShareResult(params: {
  mode: 'daily' | 'free';
  dailyDate: string;
  seed: number;
  score: number;
  activeCombos: ComboId[];
  activeTags: ElementTag[];
  victory: boolean;
}): string {
  const header =
    params.mode === 'daily'
      ? `Detonaut Daily ${params.dailyDate}`
      : `Detonaut Free #${params.seed}`;
  const scoreStr = params.score.toLocaleString('en-US');
  const comboStr = `Combos ${params.activeCombos.length}/7`;
  const tagOrder: ElementTag[] = ['FIRE', 'SHOCK', 'FROST', 'EXPLOSIVE', 'SPLIT'];
  const icons = tagOrder
    .filter((t) => params.activeTags.includes(t))
    .map((t) => ELEMENTS[t].emoji)
    .join('');
  const suffix = params.victory ? ' 🏆' : '';
  return `${header} | Score ${scoreStr} | ${comboStr}${icons ? ` | ${icons}` : ''}${suffix}`;
}

export function purchaseShopUpgrade(save: SaveData, id: ShopUpgradeId): SaveData | null {
  const def = SHOP_UPGRADES[id];
  const currentRank = save.shopRanks[id] ?? 0;
  if (currentRank >= def.maxRank) return null;
  const cost = def.costs[currentRank];
  if (save.credits < cost) return null;
  const next: SaveData = {
    ...save,
    credits: save.credits - cost,
    shopRanks: {
      ...save.shopRanks,
      [id]: currentRank + 1,
    },
  };
  writeSave(next);
  return next;
}
