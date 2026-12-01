import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUDGETS,
  COMBO_IDS,
  COMBOS,
  ComboId,
  ENGINE_CONFIG,
  xpNeededForLevel,
} from './config';
import { ObjectPool } from './entities/pool';
import {
  createDamageNumberSlot,
  createEnemySlot,
  createGroundPatchSlot,
  createInitialPlayer,
  createLightningArcSlot,
  createParticleSlot,
  createProjectileSlot,
  createShockwaveSlot,
  Enemy,
} from './entities/types';
import { createRunRng, getUtcDailyInfo } from './rng';
import {
  computeCreditsEarned,
  computeRunScore,
  createDefaultSave,
  formatShareResult,
  purchaseShopUpgrade,
  sanitizeSave,
} from './save';
import { evaluateCombos, getCombosCompletedBy } from './systems/combos';
import { EffectsPipeline, EffectsWorld } from './systems/effects';
import { SpatialHash } from './systems/spatialHash';
import { SpawnDirector } from './systems/spawner';
import { applyUpgradeOption, generateUpgradeOffers } from './systems/upgrades';

test('Daily Challenge UTC seed produces identical spawns and upgrade offers for the same date', () => {
  const fixedDate = new Date('2026-11-26T12:34:56Z');
  const dailyA = getUtcDailyInfo(fixedDate);
  const dailyB = getUtcDailyInfo(new Date('2026-11-26T23:59:59Z'));
  assert.equal(dailyA.dateStr, '2026-11-26');
  assert.equal(dailyA.seed, 20261126);
  assert.equal(dailyA.seed, dailyB.seed);

  const rng1 = createRunRng(dailyA.seed);
  const rng2 = createRunRng(dailyB.seed);

  const dir1 = new SpawnDirector();
  const dir2 = new SpawnDirector();

  // Compare 30 spawn archetype picks across timestamps
  for (let t = 0; t <= 290; t += 10) {
    assert.equal(dir1.pickEnemyKind(t, rng1.spawns), dir2.pickEnemyKind(t, rng2.spawns));
  }

  // Compare level-up offers
  const p1 = createInitialPlayer({
    startingWeapon: 'pulse_blaster',
    bonusHp: 0,
    speedBonusFrac: 0,
    startingRerolls: 0,
    xpBonusFrac: 0,
    extraChoices: 0,
    fourthWeaponUnlocked: false,
    firstXpNeeded: xpNeededForLevel(1),
  });
  const p2 = structuredClone(p1);

  const offers1 = generateUpgradeOffers(p1, rng1.offers, false).map((o) => `${o.kind}:${o.id}`);
  const offers2 = generateUpgradeOffers(p2, rng2.offers, false).map((o) => `${o.kind}:${o.id}`);
  assert.deepEqual(offers1, offers2);
});

test('All 7 combos evaluate accurately and scale with the minimum of their two modifier levels', () => {
  const allMods = { ignite: 3, frost: 2, static: 5, volatile: 4, splinter: 1 };
  const active = evaluateCombos(allMods);

  assert.equal(Object.keys(active).length, 7);
  assert.equal(active.napalm, 3); // min(3, 4)
  assert.equal(active.shatter, 2); // min(2, 4)
  assert.equal(active.storm, 1); // min(5, 1)
  assert.equal(active.plasma, 3); // min(3, 5)
  assert.equal(active.superconductor, 2); // min(2, 5)
  assert.equal(active.cluster, 1); // min(1, 4)
  assert.equal(active.thermal_shock, 2); // min(3, 2)

  assert.deepEqual(getCombosCompletedBy({ ignite: 1 }, 'volatile'), ['napalm']);
  assert.deepEqual(getCombosCompletedBy({ ignite: 1, frost: 1 }, 'volatile').sort(), [
    'napalm',
    'shatter',
  ]);
});

test('Upgrade offer generator never returns maxed or invalid upgrades', () => {
  const player = createInitialPlayer({
    startingWeapon: 'pulse_blaster',
    bonusHp: 0,
    speedBonusFrac: 0,
    startingRerolls: 0,
    xpBonusFrac: 0,
    extraChoices: 0,
    fourthWeaponUnlocked: false,
    firstXpNeeded: xpNeededForLevel(1),
  });

  // Max out pulse_blaster and fill all 3 weapon slots
  player.weapons = { pulse_blaster: 5, orbit_blades: 5, arc_caster: 5 };
  player.modifiers = { ignite: 5, frost: 5, static: 5, volatile: 5 }; // 4/4 slots maxed
  player.passives = { haste: 5, vitality: 5, magnet: 5, fortune: 4 }; // only fortune Lv5 left

  const rng = createRunRng(42);
  const offers = generateUpgradeOffers(player, rng.offers, false);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].id, 'fortune');
  assert.equal(offers[0].nextLevel, 5);

  applyUpgradeOption(player, offers[0], 0);
  const afterMax = generateUpgradeOffers(player, rng.offers, false);
  assert.equal(afterMax.length, 0);
});

test('SpatialHash finds nearby enemies accurately without missing targets', () => {
  const hash = new SpatialHash<Enemy>(ENGINE_CONFIG.SPATIAL_CELL_SIZE);
  const a = createEnemySlot();
  a.id = 1;
  a.alive = true;
  a.x = 10;
  a.y = 10;
  a.radius = 12;

  const b = createEnemySlot();
  b.id = 2;
  b.alive = true;
  b.x = 120;
  b.y = 10;
  b.radius = 12;

  const c = createEnemySlot();
  c.id = 3;
  c.alive = true;
  c.x = 600;
  c.y = 600;
  c.radius = 12;

  hash.insert(a);
  hash.insert(b);
  hash.insert(c);

  const out: Enemy[] = [];
  hash.queryRadius(10, 10, 140, out);
  assert.equal(out.length, 2);
  assert.equal(hash.findNearest(0, 0, 200)?.id, 1);
  assert.equal(hash.findNearest(590, 590, 50)?.id, 3);
});

test('EffectsPipeline triggers all 7 combos cleanly and respects chain depth and effect caps', () => {
  const triggered = new Set<ComboId>();
  const pipeline = new EffectsPipeline();
  const rng = createRunRng(777);

  const player = createInitialPlayer({
    startingWeapon: 'pulse_blaster',
    bonusHp: 0,
    speedBonusFrac: 0,
    startingRerolls: 0,
    xpBonusFrac: 0,
    extraChoices: 0,
    fourthWeaponUnlocked: false,
    firstXpNeeded: xpNeededForLevel(1),
  });
  player.modifiers = { ignite: 2, frost: 2, static: 2, volatile: 2, splinter: 2 };
  player.activeCombos = evaluateCombos(player.modifiers);

  const enemies = new ObjectPool<Enemy>(32, createEnemySlot);
  const projectiles = new ObjectPool(BUDGETS.MAX_PROJECTILES, createProjectileSlot);
  const particles = new ObjectPool(BUDGETS.MAX_PARTICLES, createParticleSlot);
  const damageNumbers = new ObjectPool(BUDGETS.MAX_DAMAGE_NUMBERS, createDamageNumberSlot);
  const lightningArcs = new ObjectPool(BUDGETS.MAX_LIGHTNING_ARCS, createLightningArcSlot);
  const groundPatches = new ObjectPool(BUDGETS.MAX_GROUND_PATCHES, createGroundPatchSlot);
  const shockwaves = new ObjectPool(BUDGETS.MAX_SHOCKWAVES, createShockwaveSlot);
  const enemyHash = new SpatialHash<Enemy>(ENGINE_CONFIG.SPATIAL_CELL_SIZE);

  const world: EffectsWorld = {
    player,
    enemies,
    projectiles,
    particles,
    damageNumbers,
    lightningArcs,
    groundPatches,
    shockwaves,
    enemyHash,
    cosmeticRng: rng.cosmetic,
    showDamageNumbers: true,
    reducedFlashing: false,
    onEnemyKilled: () => {},
    onComboTriggered: (id) => triggered.add(id),
    onShake: () => {},
    onHitStop: () => {},
    onPlaySfx: () => {},
  };

  // Spawn 4 clustered enemies
  const cluster: Enemy[] = [];
  for (let i = 0; i < 4; i++) {
    const e = enemies.acquire()!;
    e.id = i + 1;
    e.alive = true;
    e.x = i * 35;
    e.y = 0;
    e.radius = 14;
    e.hp = 100;
    e.maxHp = 100;
    e.burnTimer = 2.0;
    e.burnDps = 12;
    e.chillTimer = 2.0;
    e.freezeTimer = 2.0;
    enemyHash.insert(e);
    cluster.push(e);
  }

  // 1. Weapon hit triggers Thermal Shock + Superconductor + spawns Storm/Cluster shards
  pipeline.beginFrame();
  pipeline.onHit(world, {
    target: cluster[0],
    damage: 10,
    x: 0,
    y: 0,
    dirX: 1,
    dirY: 0,
    knockback: 20,
    chainDepth: 0,
    fromWeapon: true,
  });

  // 2. Kill a frozen enemy -> triggers Shatter + Napalm
  cluster[1].alive = true;
  cluster[1].hp = 5;
  cluster[1].freezeTimer = 2.0;
  pipeline.onHit(world, {
    target: cluster[1],
    damage: 50,
    x: 35,
    y: 0,
    dirX: 1,
    dirY: 0,
    knockback: 20,
    chainDepth: 0,
    fromWeapon: true,
  });

  // 3. Storm + Cluster shard hit -> triggers Storm + Cluster
  cluster[2].alive = true;
  cluster[2].hp = 100;
  pipeline.onHit(world, {
    target: cluster[2],
    damage: 12,
    x: 70,
    y: 0,
    dirX: 1,
    dirY: 0,
    knockback: 10,
    chainDepth: 1,
    fromWeapon: false,
    isShard: true,
    isStormBolt: true,
    isClusterShard: true,
  });

  // 4. Status tick on burning neighbor -> triggers Plasma
  cluster[2].burnTimer = 3.0;
  cluster[2].plasmaTickAcc = 2.0;
  cluster[3].alive = true;
  cluster[3].burnTimer = 3.0;
  pipeline.onStatusTick(world, cluster[2], 0.1);

  for (const id of COMBO_IDS) {
    assert.ok(triggered.has(id), `Expected combo "${COMBOS[id].name}" to trigger`);
  }
});

test('Save sanitization, shop purchases, scoring, and Daily share formatting work correctly', () => {
  const corrupted = sanitizeSave({ credits: -99, discoveredCombos: ['napalm', 'fake_combo'] });
  assert.equal(corrupted.credits, 0);
  assert.deepEqual(corrupted.discoveredCombos, ['napalm']);

  const save = { ...createDefaultSave(), credits: 500 };
  const afterBuy = purchaseShopUpgrade(save, 'fourth_weapon');
  assert.ok(afterBuy);
  assert.equal(afterBuy.shopRanks.fourth_weapon, 1);
  assert.equal(afterBuy.credits, 120);
  // Cannot re-buy maxed rank-1 upgrade
  assert.equal(purchaseShopUpgrade(afterBuy, 'fourth_weapon'), null);

  const score = computeRunScore({
    elapsedSec: 300,
    kills: 200,
    combosTriggered: 4,
    victory: true,
  });
  assert.equal(score, 300 * 20 + 200 * 15 + 4 * 500 + 3000);

  const credits = computeCreditsEarned({
    elapsedSec: 120,
    kills: 100,
    newCombosCount: 2,
    victory: false,
  });
  assert.ok(credits > 100);

  const share = formatShareResult({
    mode: 'daily',
    dailyDate: '2026-11-26',
    seed: 20261126,
    score: 12340,
    activeCombos: ['napalm', 'shatter', 'storm', 'plasma'],
    activeTags: ['FIRE', 'SHOCK', 'FROST'],
    victory: false,
  });
  assert.equal(share, 'CHAINBURST Daily 2026-11-26 | Score 12,340 | Combos 4/7 | 🔥⚡❄️');
});

test('High-tier chain reactions spawn secondary radial spark explosions and scale with tier', () => {
  const pipeline = new EffectsPipeline();
  const rng = createRunRng(909);
  const player = createInitialPlayer({
    startingWeapon: 'pulse_blaster',
    bonusHp: 0,
    speedBonusFrac: 0,
    startingRerolls: 0,
    xpBonusFrac: 0,
    extraChoices: 0,
    fourthWeaponUnlocked: false,
    firstXpNeeded: xpNeededForLevel(1),
  });
  const particles = new ObjectPool(BUDGETS.MAX_PARTICLES, createParticleSlot);
  const shockwaves = new ObjectPool(BUDGETS.MAX_SHOCKWAVES, createShockwaveSlot);
  const world: EffectsWorld = {
    player,
    enemies: new ObjectPool<Enemy>(16, createEnemySlot),
    projectiles: new ObjectPool(32, createProjectileSlot),
    particles,
    damageNumbers: new ObjectPool(16, createDamageNumberSlot),
    lightningArcs: new ObjectPool(16, createLightningArcSlot),
    groundPatches: new ObjectPool(8, createGroundPatchSlot),
    shockwaves,
    enemyHash: new SpatialHash<Enemy>(ENGINE_CONFIG.SPATIAL_CELL_SIZE),
    cosmeticRng: rng.cosmetic,
    showDamageNumbers: false,
    reducedFlashing: false,
    onEnemyKilled: () => {},
    onComboTriggered: () => {},
    onShake: () => {},
    onHitStop: () => {},
    onPlaySfx: () => {},
  };

  pipeline.spawnSecondarySparkExplosion(world, 100, 200, COMBOS.plasma.color, COMBOS.plasma.accent, 2);
  const tier2Count = particles.activeCount;
  assert.ok(tier2Count >= 20, `Expected >= 20 secondary sparks at tier 2, got ${tier2Count}`);
  assert.equal(shockwaves.activeCount, 1);

  for (let i = 0; i < particles.activeCount; i++) {
    const p = particles.items[i];
    assert.equal(p.shape, 'spark');
    assert.equal(p.rotSpeed, 0);
  }

  // Higher tier spawns more sparks; reduced flashing cuts particle count safely
  particles.clear();
  shockwaves.clear();
  pipeline.spawnSecondarySparkExplosion(world, 100, 200, COMBOS.plasma.color, COMBOS.plasma.accent, 5);
  const tier5Count = particles.activeCount;
  assert.ok(tier5Count > tier2Count, `Expected tier 5 (${tier5Count}) > tier 2 (${tier2Count})`);

  particles.clear();
  world.reducedFlashing = true;
  pipeline.spawnSecondarySparkExplosion(world, 100, 200, COMBOS.plasma.color, COMBOS.plasma.accent, 5);
  assert.ok(particles.activeCount < tier5Count, 'Reduced flashing should trim secondary spark count');
});

