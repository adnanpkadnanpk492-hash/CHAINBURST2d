import {
  BUDGETS,
  COMBOS,
  ComboId,
  ELEMENTS,
  JUICE_CONFIG,
  MODIFIERS,
} from '../config';
import { ObjectPool } from '../entities/pool';
import {
  DamageNumber,
  Enemy,
  GroundPatch,
  LightningArc,
  Particle,
  PlayerState,
  Projectile,
  Shockwave,
} from '../entities/types';
import { RngStream } from '../rng';
import { SpatialHash } from './spatialHash';

export interface HitEvent {
  target: Enemy;
  damage: number;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  knockback: number;
  chainDepth: number;
  fromWeapon: boolean;
  isShard?: boolean;
  isStormBolt?: boolean;
  isClusterShard?: boolean;
  color?: string;
}

export interface EffectsWorld {
  player: PlayerState;
  enemies: ObjectPool<Enemy>;
  projectiles: ObjectPool<Projectile>;
  particles: ObjectPool<Particle>;
  damageNumbers: ObjectPool<DamageNumber>;
  lightningArcs: ObjectPool<LightningArc>;
  groundPatches: ObjectPool<GroundPatch>;
  shockwaves: ObjectPool<Shockwave>;
  enemyHash: SpatialHash<Enemy>;
  cosmeticRng: RngStream;
  showDamageNumbers: boolean;
  reducedFlashing: boolean;
  onEnemyKilled: (enemy: Enemy) => void;
  onComboTriggered: (comboId: ComboId, x: number, y: number, chainDepth?: number) => void;
  onShake: (trauma: number) => void;
  onHitStop: (duration: number) => void;
  onPlaySfx: (
    kind: 'hit' | 'kill' | 'explosion' | 'chain' | 'shatter' | 'thermal' | 'combo',
    intensity?: number
  ) => void;
}

/**
 * Central Event Pipeline (onHit, onKill, onStatusTick) with strict per-frame caps,
 * chain depth limits, and particle budgets so 7-combo chain reactions run at 60 FPS.
 */
export class EffectsPipeline {
  private effectsThisFrame = 0;
  private shardsThisFrame = 0;
  private readonly queryBuf: Enemy[] = [];
  private readonly chainVisited = new Set<number>();

  public beginFrame(): void {
    this.effectsThisFrame = 0;
    this.shardsThisFrame = 0;
  }

  private consumeEffectBudget(): boolean {
    if (this.effectsThisFrame >= BUDGETS.MAX_EFFECTS_PER_FRAME) {
      return false;
    }
    this.effectsThisFrame++;
    return true;
  }

  public spawnParticles(
    world: EffectsWorld,
    x: number,
    y: number,
    count: number,
    color: string,
    shape: Particle['shape'],
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin = 0.22,
    lifeMax = 0.48
  ): void {
    const actualCount = world.reducedFlashing ? Math.max(1, Math.ceil(count * 0.55)) : count;
    const rng = world.cosmeticRng;
    for (let i = 0; i < actualCount; i++) {
      const p = world.particles.acquireOrRecycle();
      const angle = rng.next() * Math.PI * 2;
      const spd = speedMin + rng.next() * (speedMax - speedMin);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = sizeMin + rng.next() * (sizeMax - sizeMin);
      p.maxLife = lifeMin + rng.next() * (lifeMax - lifeMin);
      p.life = p.maxLife;
      p.color = color;
      p.shape = shape;
      p.rotation = rng.next() * Math.PI * 2;
      p.rotSpeed = (rng.next() - 0.5) * 10;
      p.drag = 0.91;
      p.additive = !world.reducedFlashing;
    }
  }

  /**
   * Secondary high-velocity radial 'spark' explosion for high-tier combo chain reactions.
   * Aligns each elongated spark streak along its outward flight vector for crisp aftershock impact.
   */
  public spawnSecondarySparkExplosion(
    world: EffectsWorld,
    x: number,
    y: number,
    color: string,
    accent: string,
    tier: number
  ): void {
    const clampedTier = Math.max(1, Math.min(5, tier));
    const rawPrimary = Math.min(28, JUICE_CONFIG.SECONDARY_SPARK_BASE_COUNT + (clampedTier - 1) * 4);
    const primaryCount = world.reducedFlashing ? Math.max(4, Math.ceil(rawPrimary * 0.5)) : rawPrimary;
    const coreCount = Math.max(3, Math.ceil(primaryCount * 0.6));
    const rng = world.cosmeticRng;

    // Outer radial spark rays (evenly fanned with slight jitter so the burst always reads cleanly)
    const baseOffset = rng.next() * Math.PI * 2;
    for (let i = 0; i < primaryCount; i++) {
      const p = world.particles.acquireOrRecycle();
      const angle = baseOffset + (i / primaryCount) * Math.PI * 2 + (rng.next() - 0.5) * 0.24;
      const spd = 165 + rng.next() * (185 + clampedTier * 22);
      p.x = x + Math.cos(angle) * 6;
      p.y = y + Math.sin(angle) * 6;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = 3.0 + rng.next() * (2.6 + clampedTier * 0.3);
      p.maxLife = 0.24 + rng.next() * 0.22;
      p.life = p.maxLife;
      p.color = color;
      p.shape = 'spark';
      p.rotation = angle;
      p.rotSpeed = 0;
      p.drag = 0.89;
      p.additive = !world.reducedFlashing;
    }

    // Inner high-velocity accent streaks for hot core contrast
    for (let i = 0; i < coreCount; i++) {
      const p = world.particles.acquireOrRecycle();
      const angle = rng.next() * Math.PI * 2;
      const spd = 220 + rng.next() * (210 + clampedTier * 24);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = 2.2 + rng.next() * 2.2;
      p.maxLife = 0.18 + rng.next() * 0.18;
      p.life = p.maxLife;
      p.color = accent;
      p.shape = 'spark';
      p.rotation = angle;
      p.rotSpeed = 0;
      p.drag = 0.87;
      p.additive = !world.reducedFlashing;
    }

    // Crisp secondary ring shockwave framing the spark aftershock
    this.spawnShockwave(world, x, y, 64 + clampedTier * 16, accent, color, 0.24, 2.8);
  }

  public spawnShockwave(
    world: EffectsWorld,
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    accent: string,
    duration = 0.32,
    lineWidth = 4
  ): void {
    const sw = world.shockwaves.acquireOrRecycle();
    sw.x = x;
    sw.y = y;
    sw.radius = 10;
    sw.maxRadius = maxRadius;
    sw.maxLife = duration;
    sw.life = duration;
    sw.color = color;
    sw.accent = accent;
    sw.lineWidth = lineWidth;
  }

  public spawnArc(
    world: EffectsWorld,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width = 2.4
  ): void {
    const arc = world.lightningArcs.acquireOrRecycle();
    arc.x1 = x1;
    arc.y1 = y1;
    arc.x2 = x2;
    arc.y2 = y2;
    arc.maxLife = 0.16;
    arc.life = 0.16;
    arc.color = color;
    arc.width = width;
    arc.seed = Math.floor(world.cosmeticRng.next() * 10000);
  }

  public spawnDamageNumber(
    world: EffectsWorld,
    x: number,
    y: number,
    value: number,
    color: string,
    isBig = false
  ): void {
    if (!world.showDamageNumbers) return;
    const dn = world.damageNumbers.acquireOrRecycle();
    dn.x = x + (world.cosmeticRng.next() - 0.5) * 14;
    dn.y = y - 10;
    dn.vy = isBig ? -68 : -48;
    dn.value = Math.max(1, Math.round(value));
    dn.maxLife = isBig ? 0.72 : 0.52;
    dn.life = dn.maxLife;
    dn.color = color;
    dn.isBig = isBig;
  }

  /**
   * Core damage application + onHit modifier & combo pipeline.
   */
  public onHit(world: EffectsWorld, ev: HitEvent): void {
    const target = ev.target;
    if (!target.alive) return;

    const dmg = Math.max(1, ev.damage);
    target.hp -= dmg;
    target.hitFlashTimer = 0.065;

    // Knockback (boss resists most knockback)
    const kbResist = target.kind === 'boss' ? 0.05 : target.kind === 'brute' ? 0.35 : target.elite ? 0.45 : 1.0;
    if (ev.knockback > 0) {
      target.kx += ev.dirX * ev.knockback * kbResist;
      target.ky += ev.dirY * ev.knockback * kbResist;
    }

    this.spawnDamageNumber(world, target.x, target.y, dmg, ev.color ?? '#f4e6c3', dmg >= 45);
    this.spawnParticles(world, ev.x, ev.y, 4, ev.color ?? '#d8b773', 'spark', 65, 175, 2.2, 4.2, 0.14, 0.28);

    const player = world.player;
    const mods = player.modifiers;
    const combos = player.activeCombos;

    // Apply modifiers on weapon hits (or special combo hits within depth budget)
    if (ev.fromWeapon && ev.chainDepth <= BUDGETS.MAX_CHAIN_DEPTH) {
      // IGNITE (FIRE)
      const igniteLv = mods.ignite ?? 0;
      if (igniteLv > 0) {
        const idx = igniteLv - 1;
        target.burnDps = Math.max(target.burnDps, MODIFIERS.ignite.power[idx]);
        target.burnTimer = Math.max(target.burnTimer, MODIFIERS.ignite.secondary[idx]);
      }

      // FROST (FROST)
      const frostLv = mods.frost ?? 0;
      if (frostLv > 0) {
        const idx = frostLv - 1;
        target.chillSlow = Math.max(target.chillSlow, MODIFIERS.frost.power[idx]);
        target.chillTimer = Math.max(target.chillTimer, 2.8);
        target.chillStacks += 1;
        const freezeThreshold = target.kind === 'boss' ? 999 : target.elite ? 5 : 3;
        if (target.chillStacks >= freezeThreshold && target.freezeTimer <= 0) {
          target.freezeTimer = MODIFIERS.frost.secondary[idx];
          target.chillStacks = 0;
          this.spawnParticles(world, target.x, target.y, 7, ELEMENTS.FROST.color, 'diamond', 40, 120, 3, 5.5);
        }
      }

      // COMBO 7: THERMAL SHOCK (Ignite + Frost) - burning & chilled target bursts in freezing shockwave
      const thermalLv = combos.thermal_shock ?? 0;
      if (
        thermalLv > 0 &&
        target.burnTimer > 0 &&
        (target.chillTimer > 0 || target.freezeTimer > 0) &&
        target.thermalShockCooldown <= 0 &&
        this.consumeEffectBudget()
      ) {
        target.thermalShockCooldown = 1.45;
        this.triggerThermalShock(world, target, thermalLv, ev.chainDepth + 1);
      }

      // STATIC (SHOCK) - arcs to nearby enemies
      const staticLv = mods.static ?? 0;
      if (staticLv > 0 && ev.chainDepth < BUDGETS.MAX_CHAIN_DEPTH && this.consumeEffectBudget()) {
        this.triggerStaticChain(world, target, staticLv, ev.chainDepth + 1, false);
      }

      // SPLINTER (SPLIT) - spawns outward shards
      const splinterLv = mods.splinter ?? 0;
      if (
        splinterLv > 0 &&
        !ev.isShard &&
        ev.chainDepth < BUDGETS.MAX_CHAIN_DEPTH &&
        this.shardsThisFrame < BUDGETS.MAX_SHARDS_PER_FRAME &&
        this.consumeEffectBudget()
      ) {
        this.spawnSplinterShards(world, target, splinterLv, ev.chainDepth + 1);
      }
    }

    // COMBO 3: STORM (Static + Splinter) - storm shards chain lightning on hit!
    if (ev.isStormBolt && ev.chainDepth < BUDGETS.MAX_CHAIN_DEPTH && this.consumeEffectBudget()) {
      const stormLv = combos.storm ?? 1;
      world.onComboTriggered('storm', target.x, target.y, ev.chainDepth);
      this.triggerStaticChain(world, target, stormLv, ev.chainDepth + 1, true);
    }

    // COMBO 6: CLUSTER (Splinter + Volatile) - cluster shards explode on impact!
    if (ev.isClusterShard && ev.chainDepth < BUDGETS.MAX_CHAIN_DEPTH && this.consumeEffectBudget()) {
      const clusterLv = combos.cluster ?? 1;
      world.onComboTriggered('cluster', target.x, target.y, ev.chainDepth);
      const blastDmg = 14 + clusterLv * 9;
      const blastRad = 52 + clusterLv * 6;
      this.triggerExplosion(world, target.x, target.y, blastDmg, blastRad, COMBOS.cluster.color, ev.chainDepth + 1, false);
    }

    // Check kill
    if (target.hp <= 0 && target.alive) {
      this.onKill(world, target, ev.chainDepth);
    } else if (ev.fromWeapon) {
      world.onPlaySfx('hit', 0.5);
    }
  }

  /**
   * Handles enemy death, Volatile explosions, Napalm ground pools, and Shatter 2x cryo explosions.
   */
  public onKill(world: EffectsWorld, enemy: Enemy, chainDepth: number): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    enemy.dyingTimer = 0.24;

    const player = world.player;
    const volatileLv = player.modifiers.volatile ?? 0;
    const shatterLv = player.activeCombos.shatter ?? 0;
    const napalmLv = player.activeCombos.napalm ?? 0;

    const isBigKill = enemy.elite || enemy.kind === 'brute' || enemy.kind === 'boss';

    // Core death burst
    this.spawnParticles(
      world,
      enemy.x,
      enemy.y,
      isBigKill ? 20 : 10,
      enemy.kind === 'boss' ? '#f4e6c3' : '#aa6b3f',
      enemy.elite ? 'star' : 'dot',
      70,
      isBigKill ? 270 : 190,
      2.5,
      isBigKill ? 6.5 : 4.5,
      0.24,
      0.55
    );

    if (isBigKill) {
      world.onHitStop(enemy.kind === 'boss' ? 0.08 : 0.048);
      world.onShake(enemy.kind === 'boss' ? 0.85 : 0.32);
    } else {
      world.onShake(0.08);
    }

    // VOLATILE (EXPLOSIVE) + SHATTER + NAPALM
    if (volatileLv > 0 && chainDepth < BUDGETS.MAX_CHAIN_DEPTH && this.consumeEffectBudget()) {
      const idx = volatileLv - 1;
      let blastDmg = MODIFIERS.volatile.power[idx];
      let blastRad = MODIFIERS.volatile.secondary[idx];
      let blastColor = ELEMENTS.EXPLOSIVE.color;

      // COMBO 2: SHATTER (Frost + Volatile) - frozen enemies explode for double damage!
      const wasFrozen = enemy.freezeTimer > 0;
      if (shatterLv > 0 && wasFrozen) {
        blastDmg *= 2.0 + (shatterLv - 1) * 0.15;
        blastRad *= 1.25;
        blastColor = COMBOS.shatter.color;
        world.onComboTriggered('shatter', enemy.x, enemy.y, chainDepth);
        world.onPlaySfx('shatter', 0.9);
        world.onShake(0.34);
        this.spawnParticles(world, enemy.x, enemy.y, 16, ELEMENTS.FROST.color, 'diamond', 110, 290, 3.5, 7, 0.28, 0.55);
      }

      this.triggerExplosion(world, enemy.x, enemy.y, blastDmg, blastRad, blastColor, chainDepth + 1, napalmLv > 0);
    }

    world.onPlaySfx('kill', isBigKill ? 0.9 : 0.5);
    world.onEnemyKilled(enemy);
  }

  /**
   * Ticks burn DoT, chill/freeze timers, Thermal Shock readiness, and Plasma burning arcs.
   */
  public onStatusTick(world: EffectsWorld, enemy: Enemy, dt: number): void {
    if (!enemy.alive) return;

    if (enemy.thermalShockCooldown > 0) {
      enemy.thermalShockCooldown = Math.max(0, enemy.thermalShockCooldown - dt);
    }

    // Freeze / Chill decay
    if (enemy.freezeTimer > 0) {
      enemy.freezeTimer = Math.max(0, enemy.freezeTimer - dt);
    }
    if (enemy.chillTimer > 0) {
      enemy.chillTimer = Math.max(0, enemy.chillTimer - dt);
      if (enemy.chillTimer <= 0) {
        enemy.chillSlow = 0;
        enemy.chillStacks = 0;
      }
    }

    // Burn DoT ticks every 0.35s
    if (enemy.burnTimer > 0) {
      enemy.burnTimer = Math.max(0, enemy.burnTimer - dt);
      enemy.burnTickAcc += dt;

      if (enemy.burnTickAcc >= 0.35) {
        enemy.burnTickAcc -= 0.35;
        const tickDmg = enemy.burnDps * 0.35;
        enemy.hp -= tickDmg;
        enemy.hitFlashTimer = Math.max(enemy.hitFlashTimer, 0.035);
        this.spawnDamageNumber(world, enemy.x, enemy.y - 6, tickDmg, ELEMENTS.FIRE.color, false);
        this.spawnParticles(world, enemy.x, enemy.y, 2, ELEMENTS.FIRE.color, 'triangle', 25, 75, 2.5, 4.5, 0.16, 0.3);

        if (enemy.hp <= 0 && enemy.alive) {
          this.onKill(world, enemy, 1);
          return;
        }
      }

      // COMBO 4: PLASMA (Ignite + Static) - burning enemies spark arcs to other burning enemies
      const plasmaLv = world.player.activeCombos.plasma ?? 0;
      if (plasmaLv > 0) {
        enemy.plasmaTickAcc += dt;
        const interval = Math.max(0.5, 1.05 - plasmaLv * 0.1);
        if (enemy.plasmaTickAcc >= interval) {
          enemy.plasmaTickAcc = 0;
          if (this.consumeEffectBudget()) {
            this.triggerPlasmaArc(world, enemy, plasmaLv);
          }
        }
      }

      // COMBO 7: THERMAL SHOCK check during status tick as well
      const thermalLv = world.player.activeCombos.thermal_shock ?? 0;
      if (
        thermalLv > 0 &&
        (enemy.chillTimer > 0 || enemy.freezeTimer > 0) &&
        enemy.thermalShockCooldown <= 0 &&
        this.consumeEffectBudget()
      ) {
        enemy.thermalShockCooldown = 1.45;
        this.triggerThermalShock(world, enemy, thermalLv, 1);
      }
    }
  }

  /**
   * Updates Napalm burning ground patches.
   */
  public updateGroundPatches(world: EffectsWorld, dt: number): void {
    const patches = world.groundPatches;
    const napalmLv = world.player.activeCombos.napalm ?? 1;
    const igniteLv = world.player.modifiers.ignite ?? 1;
    const burnDps = MODIFIERS.ignite.power[Math.max(0, igniteLv - 1)];

    for (let i = patches.activeCount - 1; i >= 0; i--) {
      const p = patches.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        patches.releaseAt(i);
        continue;
      }

      p.tickAcc += dt;
      if (p.tickAcc >= 0.32) {
        p.tickAcc -= 0.32;
        const hits = world.enemyHash.queryRadius(p.x, p.y, p.radius, this.queryBuf);
        const dmg = (p.dps + napalmLv * 4) * 0.32;
        for (let j = 0; j < hits.length; j++) {
          const e = hits[j];
          if (!e.alive) continue;
          e.burnTimer = Math.max(e.burnTimer, 2.2);
          e.burnDps = Math.max(e.burnDps, burnDps);
          e.hp -= dmg;
          e.hitFlashTimer = Math.max(e.hitFlashTimer, 0.03);
          if (e.hp <= 0 && e.alive) {
            this.onKill(world, e, 2);
          }
        }
        // Subtle ember particle
        if (world.cosmeticRng.next() < 0.6) {
          const ang = world.cosmeticRng.next() * Math.PI * 2;
          const r = world.cosmeticRng.next() * p.radius * 0.85;
          this.spawnParticles(
            world,
            p.x + Math.cos(ang) * r,
            p.y + Math.sin(ang) * r,
            1,
            COMBOS.napalm.color,
            'triangle',
            15,
            55,
            2.5,
            4.5,
            0.2,
            0.4
          );
        }
      }
    }
  }

  private triggerExplosion(
    world: EffectsWorld,
    x: number,
    y: number,
    damage: number,
    radius: number,
    color: string,
    chainDepth: number,
    spawnNapalm: boolean
  ): void {
    this.spawnShockwave(world, x, y, radius, color, '#f4e6c3', 0.28, 4.5);
    this.spawnParticles(world, x, y, 14, color, 'dot', 85, 240, 3, 6, 0.22, 0.45);
    world.onPlaySfx('explosion', 0.7);
    world.onShake(0.22);

    // COMBO 1: NAPALM (Ignite + Volatile) - leave burning ground patch
    if (spawnNapalm) {
      const napalmLv = world.player.activeCombos.napalm ?? 1;
      world.onComboTriggered('napalm', x, y, chainDepth);
      const patch = world.groundPatches.acquireOrRecycle();
      patch.x = x;
      patch.y = y;
      patch.radius = Math.min(82, radius * 0.72 + napalmLv * 4);
      patch.maxLife = 3.2 + napalmLv * 0.55;
      patch.life = patch.maxLife;
      patch.dps = 16 + napalmLv * 9;
      patch.tickAcc = 0.25;
      patch.color = COMBOS.napalm.color;
    }

    const targets = world.enemyHash.queryRadius(x, y, radius, this.queryBuf);
    // Copy targets locally since recursive onHit may reuse queryBuf
    const localTargets = targets.slice();
    for (let i = 0; i < localTargets.length; i++) {
      const e = localTargets[i];
      if (!e.alive) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      this.onHit(world, {
        target: e,
        damage,
        x: e.x,
        y: e.y,
        dirX: dx / dist,
        dirY: dy / dist,
        knockback: 145,
        chainDepth,
        fromWeapon: false,
        color,
      });
    }
  }

  private triggerStaticChain(
    world: EffectsWorld,
    origin: Enemy,
    level: number,
    chainDepth: number,
    isStorm: boolean
  ): void {
    const idx = Math.max(0, Math.min(4, level - 1));
    const superLv = world.player.activeCombos.superconductor ?? 0;

    let jumps = MODIFIERS.static.secondary[idx] + (isStorm ? 1 : 0);
    let baseRange = 148 + level * 14;
    const baseDmg = MODIFIERS.static.power[idx] * (isStorm ? 1.15 : 1.0);

    this.chainVisited.clear();
    this.chainVisited.add(origin.id);

    let current = origin;
    let remaining = jumps;

    while (remaining > 0) {
      // COMBO 5: SUPERCONDUCTOR (Frost + Static) - frozen enemies extend range & hops!
      let hopRange = baseRange;
      let arcColor = isStorm ? COMBOS.storm.color : ELEMENTS.SHOCK.color;
      if (superLv > 0 && current.freezeTimer > 0) {
        hopRange *= 1.85 + (superLv - 1) * 0.12;
        arcColor = COMBOS.superconductor.color;
        if (remaining === jumps) {
          remaining += Math.min(2, 1 + Math.floor(superLv / 2));
        }
        world.onComboTriggered('superconductor', current.x, current.y, chainDepth);
      }

      const nextTarget = world.enemyHash.findNearest(
        current.x,
        current.y,
        hopRange,
        (e) => e.alive && !this.chainVisited.has(e.id)
      );

      if (!nextTarget) break;

      this.chainVisited.add(nextTarget.id);
      this.spawnArc(world, current.x, current.y, nextTarget.x, nextTarget.y, arcColor, superLv > 0 && current.freezeTimer > 0 ? 3.4 : 2.3);
      this.spawnParticles(world, nextTarget.x, nextTarget.y, 4, arcColor, 'spark', 50, 140, 2, 4, 0.14, 0.26);

      const dx = nextTarget.x - current.x;
      const dy = nextTarget.y - current.y;
      const d = Math.hypot(dx, dy) || 1;

      this.onHit(world, {
        target: nextTarget,
        damage: baseDmg,
        x: nextTarget.x,
        y: nextTarget.y,
        dirX: dx / d,
        dirY: dy / d,
        knockback: 45,
        chainDepth,
        fromWeapon: false,
        color: arcColor,
      });

      current = nextTarget;
      remaining--;
    }

    if (this.chainVisited.size > 1) {
      world.onPlaySfx('chain', 0.65);
    }
  }

  private triggerPlasmaArc(world: EffectsWorld, source: Enemy, plasmaLv: number): void {
    const range = 175 + plasmaLv * 22;
    const target = world.enemyHash.findNearest(
      source.x,
      source.y,
      range,
      (e) => e.alive && e.id !== source.id && e.burnTimer > 0
    );
    if (!target) return;

    world.onComboTriggered('plasma', (source.x + target.x) * 0.5, (source.y + target.y) * 0.5, 2);
    this.spawnArc(world, source.x, source.y, target.x, target.y, COMBOS.plasma.color, 3.2);
    this.spawnParticles(world, target.x, target.y, 6, COMBOS.plasma.accent, 'triangle', 60, 160, 2.5, 5, 0.16, 0.3);
    world.onPlaySfx('chain', 0.55);

    const dmg = 16 + plasmaLv * 11;
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const d = Math.hypot(dx, dy) || 1;
    this.onHit(world, {
      target,
      damage: dmg,
      x: target.x,
      y: target.y,
      dirX: dx / d,
      dirY: dy / d,
      knockback: 40,
      chainDepth: 2,
      fromWeapon: false,
      color: COMBOS.plasma.color,
    });
  }

  private triggerThermalShock(
    world: EffectsWorld,
    center: Enemy,
    thermalLv: number,
    chainDepth: number
  ): void {
    const radius = 92 + thermalLv * 14;
    const dmg = 22 + thermalLv * 14;
    world.onComboTriggered('thermal_shock', center.x, center.y, chainDepth);
    this.spawnShockwave(world, center.x, center.y, radius, ELEMENTS.FROST.color, ELEMENTS.FIRE.color, 0.36, 5.5);
    this.spawnParticles(world, center.x, center.y, 12, ELEMENTS.FROST.color, 'diamond', 90, 240, 3, 6, 0.22, 0.48);
    this.spawnParticles(world, center.x, center.y, 8, ELEMENTS.FIRE.color, 'triangle', 80, 200, 3, 5.5, 0.22, 0.45);
    world.onPlaySfx('thermal', 0.85);
    world.onShake(0.28);

    const targets = world.enemyHash.queryRadius(center.x, center.y, radius, this.queryBuf).slice();
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      if (!e.alive) continue;
      e.chillTimer = Math.max(e.chillTimer, 2.8);
      e.chillSlow = Math.max(e.chillSlow, 0.42);
      if (e.kind !== 'boss') {
        e.freezeTimer = Math.max(e.freezeTimer, 1.1 + thermalLv * 0.2);
      }
      const dx = e.x - center.x;
      const dy = e.y - center.y;
      const d = Math.hypot(dx, dy) || 1;
      this.onHit(world, {
        target: e,
        damage: dmg,
        x: e.x,
        y: e.y,
        dirX: dx / d,
        dirY: dy / d,
        knockback: 185,
        chainDepth,
        fromWeapon: false,
        color: COMBOS.thermal_shock.color,
      });
    }
  }

  private spawnSplinterShards(
    world: EffectsWorld,
    origin: Enemy,
    splinterLv: number,
    chainDepth: number
  ): void {
    const idx = Math.max(0, Math.min(4, splinterLv - 1));
    const count = MODIFIERS.splinter.secondary[idx];
    const dmg = MODIFIERS.splinter.power[idx];
    const hasStorm = (world.player.activeCombos.storm ?? 0) > 0;
    const hasCluster = (world.player.activeCombos.cluster ?? 0) > 0;

    const baseAngle = world.cosmeticRng.next() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      if (this.shardsThisFrame >= BUDGETS.MAX_SHARDS_PER_FRAME) break;
      const proj = world.projectiles.acquire();
      if (!proj) break;
      this.shardsThisFrame++;

      const angle = baseAngle + (i / count) * Math.PI * 2 + (world.cosmeticRng.next() - 0.5) * 0.35;
      const speed = hasStorm ? 460 : 370;
      proj.x = origin.x + Math.cos(angle) * (origin.radius + 4);
      proj.y = origin.y + Math.sin(angle) * (origin.radius + 4);
      proj.vx = Math.cos(angle) * speed;
      proj.vy = Math.sin(angle) * speed;
      proj.radius = hasStorm ? 5.5 : 4.5;
      proj.damage = dmg;
      proj.maxLife = 0.55;
      proj.life = 0.55;
      proj.pierce = 0;
      proj.color = hasStorm ? COMBOS.storm.color : hasCluster ? COMBOS.cluster.color : ELEMENTS.SPLIT.color;
      proj.tag = hasStorm ? 'SHOCK' : hasCluster ? 'EXPLOSIVE' : 'SPLIT';
      proj.isShard = true;
      proj.isStormBolt = hasStorm;
      proj.isClusterShard = hasCluster;
      proj.chainDepth = chainDepth;
      proj.sourceWeapon = 'shard';
      proj.hitEnemyIds.length = 0;
      proj.hitEnemyIds.push(origin.id);
    }
  }
}
