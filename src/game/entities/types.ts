import {
  ComboId,
  ElementTag,
  EnemyKind,
  ModifierId,
  PassiveId,
  PLAYER_CONFIG,
  WeaponId,
} from '../config';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  displayHp: number; // delayed trailing ghost HP for HUD
  speed: number;
  invulnTimer: number;
  hitFlashTimer: number;
  magnetRadius: number;
  xpMultiplier: number;
  hasteMultiplier: number;
  level: number;
  xp: number;
  xpNeeded: number;
  rerollsLeft: number;
  maxWeapons: number;
  extraChoices: number;
  weapons: Partial<Record<WeaponId, number>>; // 1..5
  modifiers: Partial<Record<ModifierId, number>>; // 1..5
  passives: Partial<Record<PassiveId, number>>; // 1..5
  activeCombos: Partial<Record<ComboId, number>>; // min(levelA, levelB)
  weaponCooldowns: Record<WeaponId, number>;
  orbitAngle: number;
  walkPhase: number;
  squashX: number;
  squashY: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number; // knockback velocity
  ky: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  elite: boolean;
  alive: boolean;

  // Behavior & telegraphs
  phaseOffset: number;
  attackCooldown: number;
  windupTimer: number;
  windupDuration: number;
  hasAttackToken: boolean;
  bossPhase: number; // 1, 2, 3
  bossSwarmTimer: number;
  bossRingAngle: number;

  // Visual juice
  hitFlashTimer: number;
  orbitHitCooldown: number;
  dyingTimer: number; // > 0 when playing quick dissolve/pop animation

  // Elemental statuses
  burnTimer: number;
  burnDps: number;
  burnTickAcc: number;
  plasmaTickAcc: number;
  chillTimer: number;
  chillSlow: number; // 0..0.6
  chillStacks: number;
  freezeTimer: number;
  thermalShockCooldown: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  pierce: number;
  color: string;
  tag: ElementTag | null;
  isShard: boolean;
  isStormBolt: boolean;
  isClusterShard: boolean;
  chainDepth: number;
  sourceWeapon: WeaponId | 'shard';
  hitEnemyIds: number[];
}

export interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  isBoss: boolean;
}

export interface XpGem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  tier: 0 | 1 | 2; // small, medium, large/elite
  magnetized: boolean;
  pulsePhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'dot' | 'triangle' | 'diamond' | 'star' | 'ring' | 'spark';
  rotation: number;
  rotSpeed: number;
  drag: number;
  additive: boolean;
}

export interface DamageNumber {
  x: number;
  y: number;
  vy: number;
  value: number;
  life: number;
  maxLife: number;
  color: string;
  isBig: boolean;
}

export interface LightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
  seed: number;
}

export interface GroundPatch {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  dps: number;
  tickAcc: number;
  color: string;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  accent: string;
  lineWidth: number;
}

export interface ComboBannerEvent {
  id: ComboId;
  name: string;
  shortDesc: string;
  color: string;
  accent: string;
  isFirstDiscovery: boolean;
  timer: number;
}

export function createEnemySlot(): Enemy {
  return {
    id: 0,
    kind: 'drifter',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    radius: 12,
    hp: 20,
    maxHp: 20,
    speed: 60,
    damage: 10,
    xpValue: 10,
    elite: false,
    alive: false,
    phaseOffset: 0,
    attackCooldown: 0,
    windupTimer: 0,
    windupDuration: 0,
    hasAttackToken: false,
    bossPhase: 1,
    bossSwarmTimer: 0,
    bossRingAngle: 0,
    hitFlashTimer: 0,
    orbitHitCooldown: 0,
    dyingTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    burnTickAcc: 0,
    plasmaTickAcc: 0,
    chillTimer: 0,
    chillSlow: 0,
    chillStacks: 0,
    freezeTimer: 0,
    thermalShockCooldown: 0,
  };
}

export function createProjectileSlot(): Projectile {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 5,
    damage: 10,
    life: 0,
    maxLife: 1,
    pierce: 0,
    color: '#f4e6c3',
    tag: null,
    isShard: false,
    isStormBolt: false,
    isClusterShard: false,
    chainDepth: 0,
    sourceWeapon: 'pulse_blaster',
    hitEnemyIds: [],
  };
}

export function createEnemyProjectileSlot(): EnemyProjectile {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 6,
    damage: 12,
    life: 0,
    color: '#aa6b3f',
    isBoss: false,
  };
}

export function createXpGemSlot(): XpGem {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    value: 10,
    tier: 0,
    magnetized: false,
    pulsePhase: 0,
  };
}

export function createParticleSlot(): Particle {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    life: 0,
    maxLife: 0.4,
    color: '#f4e6c3',
    shape: 'dot',
    rotation: 0,
    rotSpeed: 0,
    drag: 0.94,
    additive: true,
  };
}

export function createDamageNumberSlot(): DamageNumber {
  return {
    x: 0,
    y: 0,
    vy: -40,
    value: 0,
    life: 0,
    maxLife: 0.6,
    color: '#f4e6c3',
    isBig: false,
  };
}

export function createLightningArcSlot(): LightningArc {
  return {
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    life: 0,
    maxLife: 0.16,
    color: '#d8b773',
    width: 2,
    seed: 1,
  };
}

export function createGroundPatchSlot(): GroundPatch {
  return {
    x: 0,
    y: 0,
    radius: 48,
    life: 0,
    maxLife: 4,
    dps: 15,
    tickAcc: 0,
    color: '#aa6b3f',
  };
}

export function createShockwaveSlot(): Shockwave {
  return {
    x: 0,
    y: 0,
    radius: 8,
    maxRadius: 100,
    life: 0,
    maxLife: 0.35,
    color: '#d8b773',
    accent: '#f4e6c3',
    lineWidth: 4,
  };
}

export function createInitialPlayer(params: {
  startingWeapon: WeaponId;
  bonusHp: number;
  speedBonusFrac: number;
  startingRerolls: number;
  xpBonusFrac: number;
  extraChoices: number;
  fourthWeaponUnlocked: boolean;
  firstXpNeeded: number;
}): PlayerState {
  const maxHp = PLAYER_CONFIG.BASE_MAX_HP + params.bonusHp;
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingAngle: 0,
    radius: PLAYER_CONFIG.RADIUS,
    hp: maxHp,
    maxHp,
    displayHp: maxHp,
    speed: PLAYER_CONFIG.BASE_SPEED * (1 + params.speedBonusFrac),
    invulnTimer: 0.8,
    hitFlashTimer: 0,
    magnetRadius: PLAYER_CONFIG.BASE_MAGNET_RADIUS,
    xpMultiplier: 1 + params.xpBonusFrac,
    hasteMultiplier: 1,
    level: 1,
    xp: 0,
    xpNeeded: params.firstXpNeeded,
    rerollsLeft: params.startingRerolls,
    maxWeapons: PLAYER_CONFIG.MAX_WEAPONS_BASE + (params.fourthWeaponUnlocked ? 1 : 0),
    extraChoices: params.extraChoices,
    weapons: { [params.startingWeapon]: 1 },
    modifiers: {},
    passives: {},
    activeCombos: {},
    weaponCooldowns: {
      pulse_blaster: 0.2,
      orbit_blades: 0,
      arc_caster: 0.3,
      nova_lance: 0.3,
    },
    orbitAngle: 0,
    walkPhase: 0,
    squashX: 1,
    squashY: 1,
  };
}
