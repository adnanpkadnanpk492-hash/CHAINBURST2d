// Centralized tuning constants for Detonaut: Chain Reaction Survivors.
// Edit values here to rebalance pacing, weapons, enemies, combos, or visual budgets.

export type ElementTag = 'FIRE' | 'FROST' | 'SHOCK' | 'EXPLOSIVE' | 'SPLIT';

export type WeaponId = 'pulse_blaster' | 'orbit_blades' | 'arc_caster' | 'nova_lance';
export type ModifierId = 'ignite' | 'frost' | 'static' | 'volatile' | 'splinter';
export type PassiveId = 'haste' | 'vitality' | 'magnet' | 'fortune';
export type ComboId =
  | 'napalm'
  | 'shatter'
  | 'storm'
  | 'plasma'
  | 'superconductor'
  | 'cluster'
  | 'thermal_shock';
export type EnemyKind = 'drifter' | 'swarmer' | 'brute' | 'spitter' | 'boss';
export type ShopUpgradeId =
  | 'max_hp'
  | 'move_speed'
  | 'starting_reroll'
  | 'extra_xp'
  | 'extra_choice'
  | 'fourth_weapon';

export interface ElementMeta {
  tag: ElementTag;
  label: string;
  color: string;
  glow: string;
  shape: 'triangle' | 'diamond' | 'bolt' | 'circle' | 'star';
  emoji: string;
}

export const PALETTE = {
  VOID: '#280f0f',
  SURFACE: '#3a1616',
  OXBLOOD: '#552222',
  COPPER: '#aa6b3f',
  GOLD: '#d8b773',
  CREAM: '#f4e6c3',
} as const;

export const ELEMENTS: Record<ElementTag, ElementMeta> = {
  FIRE: {
    tag: 'FIRE',
    label: 'Fire',
    color: '#aa6b3f',
    glow: 'rgba(170, 107, 63, 0.45)',
    shape: 'triangle',
    emoji: '🔥',
  },
  FROST: {
    tag: 'FROST',
    label: 'Frost',
    color: '#f4e6c3',
    glow: 'rgba(244, 230, 195, 0.45)',
    shape: 'diamond',
    emoji: '❄️',
  },
  SHOCK: {
    tag: 'SHOCK',
    label: 'Shock',
    color: '#d8b773',
    glow: 'rgba(216, 183, 115, 0.45)',
    shape: 'bolt',
    emoji: '⚡',
  },
  EXPLOSIVE: {
    tag: 'EXPLOSIVE',
    label: 'Explosive',
    color: '#aa6b3f',
    glow: 'rgba(170, 107, 63, 0.5)',
    shape: 'circle',
    emoji: '💥',
  },
  SPLIT: {
    tag: 'SPLIT',
    label: 'Split',
    color: '#f4e6c3',
    glow: 'rgba(244, 230, 195, 0.45)',
    shape: 'star',
    emoji: '✦',
  },
};

export const ENGINE_CONFIG = {
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.05,
  MAX_STEPS_PER_FRAME: 4,
  RUN_DURATION_SEC: 300, // 5:00 boss trigger
  GRID_SIZE: 64,
  SPATIAL_CELL_SIZE: 96,
  MAX_DPR: 2,
  TUTORIAL_DURATION_SEC: 10,
} as const;

export const BUDGETS = {
  MAX_ENEMIES: 250,
  MAX_PROJECTILES: 420,
  MAX_ENEMY_PROJECTILES: 140,
  MAX_PARTICLES: 520,
  MAX_GEMS: 320,
  MAX_DAMAGE_NUMBERS: 96,
  MAX_LIGHTNING_ARCS: 64,
  MAX_GROUND_PATCHES: 28,
  MAX_SHOCKWAVES: 32,
  MAX_EFFECTS_PER_FRAME: 48,
  MAX_CHAIN_DEPTH: 3,
  MAX_SHARDS_PER_FRAME: 24,
  MAX_SPITTER_ATTACK_TOKENS: 4,
} as const;

export const PLAYER_CONFIG = {
  BASE_MAX_HP: 100,
  BASE_SPEED: 180, // px/s
  RADIUS: 13,
  INVULN_DURATION: 0.5, // seconds
  BASE_MAGNET_RADIUS: 60,
  PICKUP_COLLECT_RADIUS: 18,
  MAX_WEAPONS_BASE: 3,
  MAX_MODIFIERS: 4,
  MAX_PASSIVES: 4,
  MAX_UPGRADE_LEVEL: 5,
  LOW_HP_THRESHOLD: 0.3,
} as const;

export const JUICE_CONFIG = {
  HITSTOP_BIG_KILL: 0.048, // 48ms
  HITSTOP_BOSS_PHASE: 0.075,
  HITSTOP_PLAYER_HIT: 0.045,
  COMBO_FIRST_SLOWMO_DURATION: 0.42, // real seconds
  COMBO_FIRST_SLOWMO_SCALE: 0.28,
  COMBO_BANNER_DURATION: 2.8,
  ELITE_WARN_DURATION: 2.5,
  SHAKE_DECAY: 3.8,
  SHAKE_MAX_OFFSET: 14,
  PICKUP_PITCH_WINDOW: 0.55,
  PICKUP_PITCH_MAX_STREAK: 14,
  DEFEAT_BEAT_DURATION: 0.55,
  HIGH_TIER_COMBO_LEVEL: 2,
  HIGH_TIER_CHAIN_DEPTH: 2,
  SECONDARY_SPARK_DELAY_SEC: 0.085,
  SECONDARY_SPARK_COOLDOWN_SEC: 0.14,
  SECONDARY_SPARK_BASE_COUNT: 14,
  MAX_PENDING_SECONDARY_BURSTS: 8,
} as const;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  description: string;
  color: string;
  unlockByShop?: ShopUpgradeId;
  // Indexed by level (1..5)
  damage: [number, number, number, number, number];
  cooldown: [number, number, number, number, number]; // seconds
  // Extra weapon-specific params per level
  count: [number, number, number, number, number]; // projectiles, blades, chain targets, or pierce
  range: number;
  speed: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse_blaster: {
    id: 'pulse_blaster',
    name: 'Pulse Blaster',
    role: 'Auto-Aim Bolt',
    description: 'Fires crisp energy bolts at the nearest threat. Gains burst count and speed with level.',
    color: '#f4e6c3',
    damage: [18, 24, 30, 38, 48],
    cooldown: [0.56, 0.50, 0.44, 0.38, 0.32],
    count: [1, 1, 2, 2, 3],
    range: 460,
    speed: 540,
  },
  orbit_blades: {
    id: 'orbit_blades',
    name: 'Orbit Blades',
    role: 'Close Perimeter',
    description: 'Spinning plasma blades slice enemies on contact with rapid per-target hit intervals.',
    color: '#d8b773',
    damage: [16, 22, 28, 35, 44],
    cooldown: [0.34, 0.30, 0.27, 0.24, 0.21], // per-enemy hit cooldown
    count: [2, 3, 3, 4, 5],
    range: 76, // orbit radius
    speed: 3.1, // rad/sec
  },
  arc_caster: {
    id: 'arc_caster',
    name: 'Arc Caster',
    role: 'Chain Lightning',
    description: 'Releases high-voltage arcs that leap across nearby enemies automatically.',
    color: '#d8b773',
    damage: [17, 23, 29, 36, 45],
    cooldown: [0.95, 0.85, 0.76, 0.67, 0.58],
    count: [3, 4, 5, 6, 7], // jump targets
    range: 250,
    speed: 0,
  },
  nova_lance: {
    id: 'nova_lance',
    name: 'Nova Lance',
    role: 'Piercing Beam',
    description: 'Launches high-velocity piercing lances straight through enemy crowds.',
    color: '#f4e6c3',
    unlockByShop: 'fourth_weapon',
    damage: [24, 32, 42, 54, 68],
    cooldown: [0.92, 0.82, 0.72, 0.63, 0.54],
    count: [3, 4, 5, 6, 8], // pierce count
    range: 520,
    speed: 740,
  },
};

export const WEAPON_IDS: WeaponId[] = ['pulse_blaster', 'orbit_blades', 'arc_caster', 'nova_lance'];

export interface ModifierDef {
  id: ModifierId;
  name: string;
  tag: ElementTag;
  description: string;
  // Level 1..5 scaling values
  power: [number, number, number, number, number];
  secondary: [number, number, number, number, number];
}

export const MODIFIERS: Record<ModifierId, ModifierDef> = {
  ignite: {
    id: 'ignite',
    name: 'Ignite',
    tag: 'FIRE',
    description: 'All weapon hits ignite targets for burning damage over time.',
    power: [9, 14, 20, 27, 36], // burn DPS
    secondary: [3.0, 3.3, 3.6, 4.0, 4.5], // burn duration sec
  },
  frost: {
    id: 'frost',
    name: 'Frost',
    tag: 'FROST',
    description: 'All weapon hits chill and slow enemies. Stacked hits freeze them solid.',
    power: [0.28, 0.34, 0.40, 0.46, 0.52], // slow fraction
    secondary: [1.4, 1.7, 2.0, 2.3, 2.7], // freeze duration sec
  },
  static: {
    id: 'static',
    name: 'Static',
    tag: 'SHOCK',
    description: 'Weapon hits discharge lightning arcs to nearby enemies.',
    power: [10, 15, 21, 28, 36], // arc damage
    secondary: [1, 2, 2, 3, 4], // extra arc jumps
  },
  volatile: {
    id: 'volatile',
    name: 'Volatile',
    tag: 'EXPLOSIVE',
    description: 'Killed enemies detonate in an explosive blast that damages neighbors.',
    power: [24, 34, 46, 60, 78], // blast damage
    secondary: [72, 82, 92, 102, 114], // blast radius px
  },
  splinter: {
    id: 'splinter',
    name: 'Splinter',
    tag: 'SPLIT',
    description: 'Hits eject razor shards outward that pierce into nearby foes.',
    power: [9, 13, 18, 24, 31], // shard damage
    secondary: [2, 2, 3, 3, 4], // shard count
  },
};

export const MODIFIER_IDS: ModifierId[] = ['ignite', 'frost', 'static', 'volatile', 'splinter'];

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  color: string;
  perLevelBonus: number;
  unit: string;
}

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  haste: {
    id: 'haste',
    name: 'Haste',
    description: 'Boosts attack rate of all weapons by +12% per level.',
    color: '#d8b773',
    perLevelBonus: 0.12,
    unit: '% fire rate',
  },
  vitality: {
    id: 'vitality',
    name: 'Vitality',
    description: 'Increases max HP by +20 and immediately restores 25 HP.',
    color: '#f4e6c3',
    perLevelBonus: 20,
    unit: 'max HP',
  },
  magnet: {
    id: 'magnet',
    name: 'Magnet',
    description: 'Expands XP gem pickup radius by +35% per level.',
    color: '#aa6b3f',
    perLevelBonus: 0.35,
    unit: '% radius',
  },
  fortune: {
    id: 'fortune',
    name: 'Fortune',
    description: 'Increases all XP gained from gems by +18% per level.',
    color: '#d8b773',
    perLevelBonus: 0.18,
    unit: '% XP',
  },
};

export const PASSIVE_IDS: PassiveId[] = ['haste', 'vitality', 'magnet', 'fortune'];

export interface ComboDef {
  id: ComboId;
  name: string;
  pair: [ModifierId, ModifierId];
  tags: [ElementTag, ElementTag];
  shortDesc: string;
  description: string;
  color: string;
  accent: string;
}

export const COMBOS: Record<ComboId, ComboDef> = {
  napalm: {
    id: 'napalm',
    name: 'NAPALM',
    pair: ['ignite', 'volatile'],
    tags: ['FIRE', 'EXPLOSIVE'],
    shortDesc: 'Explosions leave burning ground pools.',
    description: 'Volatile explosions coat the arena in blazing napalm pools that scorch and ignite enemies.',
    color: '#aa6b3f',
    accent: '#d8b773',
  },
  shatter: {
    id: 'shatter',
    name: 'SHATTER',
    pair: ['frost', 'volatile'],
    tags: ['FROST', 'EXPLOSIVE'],
    shortDesc: 'Frozen enemies explode for 2x damage.',
    description: 'Shattering a frozen enemy doubles explosion damage and blasts cryo-shrapnel outward.',
    color: '#f4e6c3',
    accent: '#aa6b3f',
  },
  storm: {
    id: 'storm',
    name: 'STORM',
    pair: ['static', 'splinter'],
    tags: ['SHOCK', 'SPLIT'],
    shortDesc: 'Splinter shards become chaining lightning bolts.',
    description: 'Every splinter shard crackles with voltage and chains lightning to nearby targets on impact.',
    color: '#d8b773',
    accent: '#f4e6c3',
  },
  plasma: {
    id: 'plasma',
    name: 'PLASMA',
    pair: ['ignite', 'static'],
    tags: ['FIRE', 'SHOCK'],
    shortDesc: 'Burning enemies spark chains to other burning foes.',
    description: 'Superheated burning targets continuously arc unstable plasma bolts to other burning enemies.',
    color: '#d8b773',
    accent: '#aa6b3f',
  },
  superconductor: {
    id: 'superconductor',
    name: 'SUPERCONDUCTOR',
    pair: ['frost', 'static'],
    tags: ['FROST', 'SHOCK'],
    shortDesc: 'Frozen enemies conduct chains much farther.',
    description: 'Zero-resistance frozen targets amplify lightning range by 85% and add bonus chain hops.',
    color: '#f4e6c3',
    accent: '#d8b773',
  },
  cluster: {
    id: 'cluster',
    name: 'CLUSTER',
    pair: ['splinter', 'volatile'],
    tags: ['SPLIT', 'EXPLOSIVE'],
    shortDesc: 'Splinter shards explode on impact.',
    description: 'Splinter shards carry volatile charges that detonate in cascading mini-blasts on contact.',
    color: '#aa6b3f',
    accent: '#f4e6c3',
  },
  thermal_shock: {
    id: 'thermal_shock',
    name: 'THERMAL SHOCK',
    pair: ['ignite', 'frost'],
    tags: ['FIRE', 'FROST'],
    shortDesc: 'Burning + chilled foes burst in a freezing shockwave.',
    description: 'Extreme temperature shear triggers a concussive cryo-fire shockwave that damages and freezes neighbors.',
    color: '#f4e6c3',
    accent: '#aa6b3f',
  },
};

export const COMBO_IDS: ComboId[] = [
  'napalm',
  'shatter',
  'storm',
  'plasma',
  'superconductor',
  'cluster',
  'thermal_shock',
];

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  baseHp: number;
  speed: number;
  radius: number;
  damage: number;
  xpValue: number;
  cost: number;
  unlockTime: number; // seconds
  color: string;
  accent: string;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  drifter: {
    kind: 'drifter',
    name: 'Drifter',
    baseHp: 26,
    speed: 66,
    radius: 13,
    damage: 10,
    xpValue: 10,
    cost: 1.0,
    unlockTime: 0,
    color: '#aa6b3f',
    accent: '#d8b773',
  },
  swarmer: {
    kind: 'swarmer',
    name: 'Swarmer',
    baseHp: 14,
    speed: 126,
    radius: 8,
    damage: 7,
    xpValue: 7,
    cost: 0.55,
    unlockTime: 45, // 0:45
    color: '#d8b773',
    accent: '#f4e6c3',
  },
  brute: {
    kind: 'brute',
    name: 'Brute',
    baseHp: 125,
    speed: 48,
    radius: 21,
    damage: 20,
    xpValue: 32,
    cost: 3.4,
    unlockTime: 90, // 1:30
    color: '#aa6b3f',
    accent: '#f4e6c3',
  },
  spitter: {
    kind: 'spitter',
    name: 'Spitter',
    baseHp: 46,
    speed: 78,
    radius: 14,
    damage: 12,
    xpValue: 22,
    cost: 2.3,
    unlockTime: 135, // 2:15
    color: '#d8b773',
    accent: '#f4e6c3',
  },
  boss: {
    kind: 'boss',
    name: 'THE CORE',
    baseHp: 2850,
    speed: 58,
    radius: 46,
    damage: 22,
    xpValue: 0,
    cost: 0,
    unlockTime: 300, // 5:00
    color: '#aa6b3f',
    accent: '#f4e6c3',
  },
};

export const SPAWN_CONFIG = {
  // Smooth ramp from ~1.15 enemies/s at 0:00 to ~8.0/s at 4:30
  RATE_START: 1.15,
  RATE_PEAK: 8.0,
  PEAK_TIME_SEC: 270, // 4:30
  HP_SCALE_PER_MIN: 0.24, // +24% HP per minute
  ELITE_INTERVAL_SEC: 65, // elite wave at ~1:05, 2:10, 3:15, 4:20
  ELITE_HP_MULT: 3.6,
  ELITE_XP_MULT: 5,
  ELITE_RADIUS_MULT: 1.35,
  SWARMER_PACK_SIZE: 5,
  SPAWN_MARGIN_PX: 70,
  DESPAWN_DIST_PX: 1150,
  SPITTER_PREFERRED_MIN: 210,
  SPITTER_PREFERRED_MAX: 290,
  SPITTER_WINDUP_SEC: 0.55,
  SPITTER_COOLDOWN_SEC: 2.8,
  SPITTER_PROJ_SPEED: 195,
  SPITTER_PROJ_DAMAGE: 13,
} as const;

export const BOSS_CONFIG = {
  SPAWN_TIME: 300,
  RING_TELEGRAPH_SEC: 0.72,
  RING_COOLDOWN_P1: 3.1,
  RING_COOLDOWN_P2: 2.5,
  RING_COOLDOWN_P3: 2.0,
  RING_BULLETS_P1: 12,
  RING_BULLETS_P2: 16,
  RING_BULLETS_P3: 20,
  RING_BULLET_SPEED: 185,
  RING_BULLET_DAMAGE: 15,
  SWARM_COOLDOWN_P1: 7.5,
  SWARM_COOLDOWN_P2: 6.0,
  SWARM_COOLDOWN_P3: 4.8,
  SWARM_COUNT_P1: 4,
  SWARM_COUNT_P2: 6,
  SWARM_COUNT_P3: 8,
  PHASE2_THRESHOLD: 0.66,
  PHASE3_THRESHOLD: 0.33,
} as const;

// Balance-tuned XP curve: Level 2 in ~8-10s (3 kills), ~13-15 level-ups over 5 min
export function xpNeededForLevel(level: number): number {
  return Math.round(30 + (level - 1) * 26 + Math.pow(level - 1, 1.45) * 9);
}

export interface ShopUpgradeDef {
  id: ShopUpgradeId;
  name: string;
  description: string;
  maxRank: number;
  costs: number[];
  bonusLabel: (rank: number) => string;
}

export const SHOP_UPGRADES: Record<ShopUpgradeId, ShopUpgradeDef> = {
  max_hp: {
    id: 'max_hp',
    name: 'Reinforced Hull',
    description: 'Start every run with +15 Max HP per rank.',
    maxRank: 4,
    costs: [80, 160, 280, 440],
    bonusLabel: (r) => `+${r * 15} Max HP`,
  },
  move_speed: {
    id: 'move_speed',
    name: 'Thruster Tuning',
    description: 'Increase base movement speed by +6% per rank.',
    maxRank: 4,
    costs: [90, 180, 300, 460],
    bonusLabel: (r) => `+${r * 6}% Speed`,
  },
  starting_reroll: {
    id: 'starting_reroll',
    name: 'Tactical Reroll',
    description: 'Gain +1 upgrade reroll per run for each rank.',
    maxRank: 3,
    costs: [110, 240, 420],
    bonusLabel: (r) => `${r} Reroll${r === 1 ? '' : 's'} / run`,
  },
  extra_xp: {
    id: 'extra_xp',
    name: 'Data Siphon',
    description: 'Gain +10% bonus XP from all gems per rank.',
    maxRank: 4,
    costs: [100, 210, 350, 520],
    bonusLabel: (r) => `+${r * 10}% XP`,
  },
  extra_choice: {
    id: 'extra_choice',
    name: 'Expanded Matrix',
    description: 'See 4 upgrade options instead of 3 on every level-up.',
    maxRank: 1,
    costs: [320],
    bonusLabel: (r) => (r > 0 ? '4 Upgrade Choices' : '3 Upgrade Choices'),
  },
  fourth_weapon: {
    id: 'fourth_weapon',
    name: '4th Weapon Slot',
    description: 'Unlocks the Nova Lance starting weapon and raises max weapons per run to 4.',
    maxRank: 1,
    costs: [380],
    bonusLabel: (r) => (r > 0 ? '4 Weapons + Nova Lance' : '3 Weapons'),
  },
};

export const SHOP_UPGRADE_IDS: ShopUpgradeId[] = [
  'max_hp',
  'move_speed',
  'starting_reroll',
  'extra_xp',
  'extra_choice',
  'fourth_weapon',
];

export const SCORE_CONFIG = {
  POINTS_PER_SECOND: 20,
  POINTS_PER_KILL: 15,
  POINTS_PER_COMBO: 500,
  VICTORY_BONUS: 3000,
  CREDITS_PER_10_SEC: 4,
  CREDITS_PER_10_KILLS: 3,
  CREDITS_PER_NEW_COMBO: 45,
  CREDITS_VICTORY_BONUS: 120,
} as const;
