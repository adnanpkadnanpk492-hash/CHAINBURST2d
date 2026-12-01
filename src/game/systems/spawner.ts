import {
  BOSS_CONFIG,
  BUDGETS,
  ENEMIES,
  EnemyKind,
  JUICE_CONFIG,
  SPAWN_CONFIG,
} from '../config';
import { ObjectPool } from '../entities/pool';
import { Enemy, EnemyProjectile, PlayerState } from '../entities/types';
import { RngStream } from '../rng';

export interface EliteIndicator {
  x: number;
  y: number;
  timer: number;
}

export class SpawnDirector {
  private budget = 0;
  private nextEnemyId = 1;
  private nextEliteTime: number = SPAWN_CONFIG.ELITE_INTERVAL_SEC;
  public bossSpawned = false;
  public bossRef: Enemy | null = null;
  public eliteWarning: EliteIndicator | null = null;
  private activeAttackTokens = 0;

  public reset(): void {
    this.budget = 0;
    this.nextEnemyId = 1;
    this.nextEliteTime = SPAWN_CONFIG.ELITE_INTERVAL_SEC;
    this.bossSpawned = false;
    this.bossRef = null;
    this.eliteWarning = null;
    this.activeAttackTokens = 0;
  }

  public getSpawnRatePerSec(elapsedSec: number): number {
    const t = Math.max(0, Math.min(1, elapsedSec / SPAWN_CONFIG.PEAK_TIME_SEC));
    // Smooth eased ramp from ~1.15/s at 0:00 to ~8.0/s at 4:30
    const curved = Math.pow(t, 1.18);
    return SPAWN_CONFIG.RATE_START + (SPAWN_CONFIG.RATE_PEAK - SPAWN_CONFIG.RATE_START) * curved;
  }

  public update(params: {
    dt: number;
    elapsedSec: number;
    viewWidth: number;
    viewHeight: number;
    player: PlayerState;
    enemies: ObjectPool<Enemy>;
    spawnRng: RngStream;
    onBossSpawned: (boss: Enemy) => void;
    onEliteWave: () => void;
  }): void {
    const { dt, elapsedSec, viewWidth, viewHeight, player, enemies, spawnRng } = params;

    if (this.eliteWarning) {
      this.eliteWarning.timer -= dt;
      if (this.eliteWarning.timer <= 0) {
        this.eliteWarning = null;
      }
    }

    // Spawn Boss "The Core" at 5:00
    if (!this.bossSpawned && elapsedSec >= BOSS_CONFIG.SPAWN_TIME) {
      this.bossSpawned = true;
      const angle = spawnRng.next() * Math.PI * 2;
      const dist = Math.max(viewWidth, viewHeight) * 0.45 + 90;
      const bx = player.x + Math.cos(angle) * dist;
      const by = player.y + Math.sin(angle) * dist;
      const boss = this.spawnEnemy(enemies, 'boss', bx, by, elapsedSec, false, spawnRng);
      if (boss) {
        this.bossRef = boss;
        params.onBossSpawned(boss);
      }
    }

    // Occasional elite waves before boss
    if (!this.bossSpawned && elapsedSec >= this.nextEliteTime && elapsedSec < BOSS_CONFIG.SPAWN_TIME - 15) {
      this.nextEliteTime += SPAWN_CONFIG.ELITE_INTERVAL_SEC;
      const pos = this.pickOffscreenPoint(player.x, player.y, viewWidth, viewHeight, spawnRng);
      const eliteKind: EnemyKind = elapsedSec >= 150 ? (spawnRng.chance(0.5) ? 'brute' : 'spitter') : 'drifter';
      const elite = this.spawnEnemy(enemies, eliteKind, pos.x, pos.y, elapsedSec, true, spawnRng);
      if (elite) {
        this.eliteWarning = { x: pos.x, y: pos.y, timer: JUICE_CONFIG.ELITE_WARN_DURATION };
        // Small escort squad
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2;
          this.spawnEnemy(enemies, 'drifter', pos.x + Math.cos(ang) * 34, pos.y + Math.sin(ang) * 34, elapsedSec, false, spawnRng);
        }
        params.onEliteWave();
      }
    }

    // Regular budget-based director (throttled during boss fight so boss stays center stage)
    const rateMult = this.bossSpawned ? 0.35 : 1.0;
    this.budget += this.getSpawnRatePerSec(elapsedSec) * rateMult * dt;

    let safety = 0;
    while (this.budget >= 1.0 && enemies.activeCount < BUDGETS.MAX_ENEMIES && safety < 10) {
      safety++;
      const kind = this.pickEnemyKind(elapsedSec, spawnRng);
      const def = ENEMIES[kind];

      if (kind === 'swarmer') {
        const packCost = def.cost * SPAWN_CONFIG.SWARMER_PACK_SIZE;
        if (this.budget < packCost * 0.7) break;
        this.budget -= packCost;
        const center = this.pickOffscreenPoint(player.x, player.y, viewWidth, viewHeight, spawnRng);
        for (let i = 0; i < SPAWN_CONFIG.SWARMER_PACK_SIZE; i++) {
          if (enemies.activeCount >= BUDGETS.MAX_ENEMIES) break;
          const a = spawnRng.next() * Math.PI * 2;
          const r = spawnRng.range(10, 38);
          this.spawnEnemy(enemies, 'swarmer', center.x + Math.cos(a) * r, center.y + Math.sin(a) * r, elapsedSec, false, spawnRng);
        }
      } else {
        if (this.budget < def.cost) break;
        this.budget -= def.cost;
        const pos = this.pickOffscreenPoint(player.x, player.y, viewWidth, viewHeight, spawnRng);
        this.spawnEnemy(enemies, kind, pos.x, pos.y, elapsedSec, false, spawnRng);
      }
    }
  }

  public spawnSwarmerRingAround(
    cx: number,
    cy: number,
    count: number,
    elapsedSec: number,
    enemies: ObjectPool<Enemy>,
    spawnRng: RngStream
  ): void {
    for (let i = 0; i < count; i++) {
      if (enemies.activeCount >= BUDGETS.MAX_ENEMIES) break;
      const angle = (i / count) * Math.PI * 2 + spawnRng.range(-0.2, 0.2);
      const dist = 78;
      this.spawnEnemy(
        enemies,
        'swarmer',
        cx + Math.cos(angle) * dist,
        cy + Math.sin(angle) * dist,
        elapsedSec,
        false,
        spawnRng
      );
    }
  }

  public pickEnemyKind(elapsedSec: number, spawnRng: RngStream): EnemyKind {
    // Weighted archetype mix that opens gently and deepens over the 5-minute run
    const weights: { kind: EnemyKind; w: number }[] = [{ kind: 'drifter', w: 5.0 }];
    if (elapsedSec >= ENEMIES.swarmer.unlockTime) {
      weights.push({ kind: 'swarmer', w: 2.6 + Math.min(2.0, (elapsedSec - 45) / 110) });
    }
    if (elapsedSec >= ENEMIES.brute.unlockTime) {
      weights.push({ kind: 'brute', w: 1.4 + Math.min(1.8, (elapsedSec - 90) / 120) });
    }
    if (elapsedSec >= ENEMIES.spitter.unlockTime) {
      weights.push({ kind: 'spitter', w: 1.5 + Math.min(1.6, (elapsedSec - 135) / 110) });
    }

    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i].w;
    let r = spawnRng.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i].w;
      if (r <= 0) return weights[i].kind;
    }
    return 'drifter';
  }

  private pickOffscreenPoint(
    px: number,
    py: number,
    viewW: number,
    viewH: number,
    rng: RngStream
  ): { x: number; y: number } {
    const halfW = Math.max(360, viewW * 0.5) + SPAWN_CONFIG.SPAWN_MARGIN_PX;
    const halfH = Math.max(260, viewH * 0.5) + SPAWN_CONFIG.SPAWN_MARGIN_PX;
    const side = rng.int(0, 3);
    if (side === 0) return { x: px + rng.range(-halfW, halfW), y: py - halfH };
    if (side === 1) return { x: px + rng.range(-halfW, halfW), y: py + halfH };
    if (side === 2) return { x: px - halfW, y: py + rng.range(-halfH, halfH) };
    return { x: px + halfW, y: py + rng.range(-halfH, halfH) };
  }

  public spawnEnemy(
    enemies: ObjectPool<Enemy>,
    kind: EnemyKind,
    x: number,
    y: number,
    elapsedSec: number,
    elite: boolean,
    rng: RngStream
  ): Enemy | null {
    const slot = enemies.acquire();
    if (!slot) return null;

    const def = ENEMIES[kind];
    const hpMult = kind === 'boss' ? 1 : 1 + (elapsedSec / 60) * SPAWN_CONFIG.HP_SCALE_PER_MIN;
    const finalHp = Math.round(def.baseHp * hpMult * (elite ? SPAWN_CONFIG.ELITE_HP_MULT : 1));

    slot.id = this.nextEnemyId++;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.vx = 0;
    slot.vy = 0;
    slot.kx = 0;
    slot.ky = 0;
    slot.radius = def.radius * (elite ? SPAWN_CONFIG.ELITE_RADIUS_MULT : 1);
    slot.hp = finalHp;
    slot.maxHp = finalHp;
    slot.speed = def.speed * (elite ? 1.08 : 1);
    slot.damage = Math.round(def.damage * (elite ? 1.35 : 1));
    slot.xpValue = def.xpValue * (elite ? SPAWN_CONFIG.ELITE_XP_MULT : 1);
    slot.elite = elite;
    slot.alive = true;

    slot.phaseOffset = rng.next() * Math.PI * 2;
    slot.attackCooldown = kind === 'boss' ? 2.0 : rng.range(0.8, 2.0);
    slot.windupTimer = 0;
    slot.windupDuration = 0;
    slot.hasAttackToken = false;
    slot.bossPhase = 1;
    slot.bossSwarmTimer = 5.0;
    slot.bossRingAngle = 0;

    slot.hitFlashTimer = 0;
    slot.orbitHitCooldown = 0;
    slot.dyingTimer = 0;

    slot.burnTimer = 0;
    slot.burnDps = 0;
    slot.burnTickAcc = 0;
    slot.plasmaTickAcc = 0;
    slot.chillTimer = 0;
    slot.chillSlow = 0;
    slot.chillStacks = 0;
    slot.freezeTimer = 0;
    slot.thermalShockCooldown = 0;

    return slot;
  }

  /**
   * Updates all enemy AI behaviors (4 distinct movement policies + 3-phase Boss).
   */
  public updateEnemyBehaviors(params: {
    dt: number;
    elapsedSec: number;
    player: PlayerState;
    enemies: ObjectPool<Enemy>;
    enemyProjectiles: ObjectPool<EnemyProjectile>;
    spawnRng: RngStream;
    onBossPhaseChange: (phase: number, boss: Enemy) => void;
    onBossTelegraph: () => void;
    onSpitterFire: () => void;
  }): void {
    const { dt, elapsedSec, player, enemies, enemyProjectiles, spawnRng } = params;

    // Count currently held spitter attack tokens
    let heldTokens = 0;
    for (let i = 0; i < enemies.activeCount; i++) {
      const e = enemies.items[i];
      if (e.alive && e.hasAttackToken) heldTokens++;
    }
    this.activeAttackTokens = heldTokens;

    for (let i = enemies.activeCount - 1; i >= 0; i--) {
      const e = enemies.items[i];

      // Dying dissolve animation
      if (!e.alive) {
        e.dyingTimer -= dt;
        e.x += e.kx * dt;
        e.y += e.ky * dt;
        e.kx *= 0.88;
        e.ky *= 0.88;
        if (e.dyingTimer <= 0) {
          if (e.hasAttackToken) {
            e.hasAttackToken = false;
            this.activeAttackTokens = Math.max(0, this.activeAttackTokens - 1);
          }
          enemies.releaseAt(i);
        }
        continue;
      }

      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.orbitHitCooldown > 0) e.orbitHitCooldown = Math.max(0, e.orbitHitCooldown - dt);

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      // Despawn very distant regular enemies (never despawn boss or elites) so cap stays near the player
      if (e.kind !== 'boss' && !e.elite && dist > SPAWN_CONFIG.DESPAWN_DIST_PX) {
        if (e.hasAttackToken) {
          e.hasAttackToken = false;
          this.activeAttackTokens = Math.max(0, this.activeAttackTokens - 1);
        }
        enemies.releaseAt(i);
        continue;
      }

      const nx = dx / dist;
      const ny = dy / dist;
      const frozen = e.freezeTimer > 0;
      const speedMult = frozen ? 0 : Math.max(0.32, 1 - e.chillSlow);

      if (e.kind === 'drifter') {
        // Policy 1: Steady seek with gentle sinusoidal weave
        const perpX = -ny;
        const perpY = nx;
        const weave = Math.sin(elapsedSec * 2.6 + e.phaseOffset) * 0.34;
        e.vx = (nx + perpX * weave) * e.speed * speedMult;
        e.vy = (ny + perpY * weave) * e.speed * speedMult;
      } else if (e.kind === 'swarmer') {
        // Policy 2: Fast surging dart bursts
        const surge = 0.78 + 0.42 * Math.max(0, Math.sin(elapsedSec * 5.2 + e.phaseOffset));
        e.vx = nx * e.speed * surge * speedMult;
        e.vy = ny * e.speed * surge * speedMult;
      } else if (e.kind === 'brute') {
        // Policy 3: Slow heavy advance with periodic telegraphed short lunge
        if (!frozen) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            e.vx = nx * e.speed * 0.25;
            e.vy = ny * e.speed * 0.25;
            if (e.windupTimer <= 0) {
              e.kx += nx * 240;
              e.ky += ny * 240;
              e.attackCooldown = 3.2;
            }
          } else {
            e.attackCooldown -= dt;
            e.vx = nx * e.speed * speedMult;
            e.vy = ny * e.speed * speedMult;
            if (e.attackCooldown <= 0 && dist < 210 && dist > 60) {
              e.windupDuration = 0.48;
              e.windupTimer = 0.48;
            }
          }
        } else {
          e.vx = 0;
          e.vy = 0;
        }
      } else if (e.kind === 'spitter') {
        // Policy 4: Standoff kiter with telegraphed shot & crowd attack token pool
        if (frozen) {
          e.vx = 0;
          e.vy = 0;
        } else if (e.windupTimer > 0) {
          e.vx *= 0.85;
          e.vy *= 0.85;
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            const p = enemyProjectiles.acquire();
            if (p) {
              p.x = e.x + nx * (e.radius + 4);
              p.y = e.y + ny * (e.radius + 4);
              p.vx = nx * SPAWN_CONFIG.SPITTER_PROJ_SPEED;
              p.vy = ny * SPAWN_CONFIG.SPITTER_PROJ_SPEED;
              p.radius = 6;
              p.damage = SPAWN_CONFIG.SPITTER_PROJ_DAMAGE;
              p.life = 3.4;
              p.color = '#d8b773';
              p.isBoss = false;
              params.onSpitterFire();
            }
            if (e.hasAttackToken) {
              e.hasAttackToken = false;
              this.activeAttackTokens = Math.max(0, this.activeAttackTokens - 1);
            }
            e.attackCooldown = SPAWN_CONFIG.SPITTER_COOLDOWN_SEC;
          }
        } else {
          // Maintain standoff ring around player
          if (dist < SPAWN_CONFIG.SPITTER_PREFERRED_MIN) {
            e.vx = -nx * e.speed * 0.9 * speedMult;
            e.vy = -ny * e.speed * 0.9 * speedMult;
          } else if (dist > SPAWN_CONFIG.SPITTER_PREFERRED_MAX) {
            e.vx = nx * e.speed * speedMult;
            e.vy = ny * e.speed * speedMult;
          } else {
            // Orbit strafe
            const strafeDir = e.phaseOffset > Math.PI ? 1 : -1;
            e.vx = -ny * strafeDir * e.speed * 0.65 * speedMult;
            e.vy = nx * strafeDir * e.speed * 0.65 * speedMult;
          }

          e.attackCooldown -= dt;
          if (
            e.attackCooldown <= 0 &&
            dist < 380 &&
            this.activeAttackTokens < BUDGETS.MAX_SPITTER_ATTACK_TOKENS
          ) {
            e.hasAttackToken = true;
            this.activeAttackTokens++;
            e.windupDuration = SPAWN_CONFIG.SPITTER_WINDUP_SEC;
            e.windupTimer = SPAWN_CONFIG.SPITTER_WINDUP_SEC;
          }
        }
      } else if (e.kind === 'boss') {
        // Boss "The Core": 3 phases, telegraphed radial bullet rings + swarmer waves
        const hpRatio = e.hp / e.maxHp;
        const targetPhase =
          hpRatio <= BOSS_CONFIG.PHASE3_THRESHOLD ? 3 : hpRatio <= BOSS_CONFIG.PHASE2_THRESHOLD ? 2 : 1;
        if (targetPhase > e.bossPhase) {
          e.bossPhase = targetPhase;
          params.onBossPhaseChange(targetPhase, e);
        }

        const phaseSpeedMult = e.bossPhase === 3 ? 1.32 : e.bossPhase === 2 ? 1.15 : 1.0;
        const desiredDist = 175;
        if (dist > desiredDist) {
          e.vx = nx * e.speed * phaseSpeedMult * speedMult;
          e.vy = ny * e.speed * phaseSpeedMult * speedMult;
        } else {
          e.vx = -ny * e.speed * 0.65 * phaseSpeedMult * speedMult;
          e.vy = nx * e.speed * 0.65 * phaseSpeedMult * speedMult;
        }

        // Radial bullet ring attack with crisp telegraph
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          e.vx *= 0.35;
          e.vy *= 0.35;
          if (e.windupTimer <= 0) {
            const bulletCount =
              e.bossPhase === 3
                ? BOSS_CONFIG.RING_BULLETS_P3
                : e.bossPhase === 2
                  ? BOSS_CONFIG.RING_BULLETS_P2
                  : BOSS_CONFIG.RING_BULLETS_P1;
            const ringSpeed = BOSS_CONFIG.RING_BULLET_SPEED * (e.bossPhase === 3 ? 1.18 : 1.0);
            const offset = e.bossRingAngle;
            e.bossRingAngle += Math.PI / bulletCount;

            for (let b = 0; b < bulletCount; b++) {
              const p = enemyProjectiles.acquire();
              if (!p) break;
              const ang = offset + (b / bulletCount) * Math.PI * 2;
              p.x = e.x + Math.cos(ang) * (e.radius * 0.85);
              p.y = e.y + Math.sin(ang) * (e.radius * 0.85);
              p.vx = Math.cos(ang) * ringSpeed;
              p.vy = Math.sin(ang) * ringSpeed;
              p.radius = 7;
              p.damage = BOSS_CONFIG.RING_BULLET_DAMAGE;
              p.life = 4.5;
              p.color = e.bossPhase === 3 ? '#f4e6c3' : '#aa6b3f';
              p.isBoss = true;
            }
            params.onSpitterFire();

            e.attackCooldown =
              e.bossPhase === 3
                ? BOSS_CONFIG.RING_COOLDOWN_P3
                : e.bossPhase === 2
                  ? BOSS_CONFIG.RING_COOLDOWN_P2
                  : BOSS_CONFIG.RING_COOLDOWN_P1;
          }
        } else {
          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0) {
            e.windupDuration = BOSS_CONFIG.RING_TELEGRAPH_SEC;
            e.windupTimer = BOSS_CONFIG.RING_TELEGRAPH_SEC;
            params.onBossTelegraph();
          }
        }

        // Boss swarmer spawn timer
        e.bossSwarmTimer -= dt;
        if (e.bossSwarmTimer <= 0) {
          const swarmCount =
            e.bossPhase === 3
              ? BOSS_CONFIG.SWARM_COUNT_P3
              : e.bossPhase === 2
                ? BOSS_CONFIG.SWARM_COUNT_P2
                : BOSS_CONFIG.SWARM_COUNT_P1;
          this.spawnSwarmerRingAround(e.x, e.y, swarmCount, elapsedSec, enemies, spawnRng);
          e.bossSwarmTimer =
            e.bossPhase === 3
              ? BOSS_CONFIG.SWARM_COOLDOWN_P3
              : e.bossPhase === 2
                ? BOSS_CONFIG.SWARM_COOLDOWN_P2
                : BOSS_CONFIG.SWARM_COOLDOWN_P1;
        }
      }

      // Apply movement + knockback decay
      e.x += (e.vx + e.kx) * dt;
      e.y += (e.vy + e.ky) * dt;
      e.kx *= Math.pow(0.06, dt);
      e.ky *= Math.pow(0.06, dt);
    }
  }
}
