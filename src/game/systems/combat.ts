import {
  COMBOS,
  ELEMENTS,
  JUICE_CONFIG,
  PLAYER_CONFIG,
  WEAPONS,
} from '../config';
import { ObjectPool } from '../entities/pool';
import {
  Enemy,
  EnemyProjectile,
  PlayerState,
  Projectile,
} from '../entities/types';
import { EffectsPipeline, EffectsWorld } from './effects';
import { SpatialHash } from './spatialHash';

export interface CombatContext {
  dt: number;
  player: PlayerState;
  enemies: ObjectPool<Enemy>;
  projectiles: ObjectPool<Projectile>;
  enemyProjectiles: ObjectPool<EnemyProjectile>;
  enemyHash: SpatialHash<Enemy>;
  effects: EffectsPipeline;
  effectsWorld: EffectsWorld;
  onShootSfx: (weapon: 'pulse' | 'arc' | 'lance') => void;
  onPlayerHurt: (damage: number) => void;
}

const queryBuffer: Enemy[] = [];
const arcVisited = new Set<number>();

export function updateWeaponsAndCombat(ctx: CombatContext): void {
  const { dt, player, enemies, projectiles, enemyProjectiles, enemyHash, effects, effectsWorld } = ctx;

  // 1. Rebuild enemy spatial hash (alive enemies only)
  enemyHash.clear();
  for (let i = 0; i < enemies.activeCount; i++) {
    const e = enemies.items[i];
    if (e.alive) {
      enemyHash.insert(e);
    }
  }

  // 2. Gentle enemy separation so crowds look crisp and readable instead of stacking into 1 pixel
  for (let i = 0; i < enemies.activeCount; i++) {
    const a = enemies.items[i];
    if (!a.alive || a.kind === 'boss') continue;
    const neighbors = enemyHash.queryRadius(a.x, a.y, a.radius * 1.1, queryBuffer);
    let pushX = 0;
    let pushY = 0;
    let count = 0;
    for (let j = 0; j < neighbors.length; j++) {
      const b = neighbors[j];
      if (b.id === a.id || !b.alive) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dSq = dx * dx + dy * dy;
      const minD = a.radius + b.radius;
      if (dSq > 0.01 && dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const overlap = (minD - d) / minD;
        pushX += (dx / d) * overlap;
        pushY += (dy / d) * overlap;
        count++;
        if (count >= 4) break;
      }
    }
    if (count > 0) {
      a.x += pushX * 75 * dt;
      a.y += pushY * 75 * dt;
    }
  }

  // 3. Fire Pulse Blaster (auto-aim nearest enemy)
  const pulseLv = player.weapons.pulse_blaster ?? 0;
  if (pulseLv > 0) {
    player.weaponCooldowns.pulse_blaster -= dt * player.hasteMultiplier;
    if (player.weaponCooldowns.pulse_blaster <= 0) {
      const def = WEAPONS.pulse_blaster;
      const idx = pulseLv - 1;
      const target = enemyHash.findNearest(player.x, player.y, def.range, (e) => e.alive);
      if (target) {
        player.weaponCooldowns.pulse_blaster = def.cooldown[idx];
        const baseAng = Math.atan2(target.y - player.y, target.x - player.x);
        const burstCount = def.count[idx];
        const spread = burstCount > 1 ? 0.14 : 0;

        for (let b = 0; b < burstCount; b++) {
          const proj = projectiles.acquire();
          if (!proj) break;
          const offset = burstCount === 1 ? 0 : (b - (burstCount - 1) * 0.5) * spread;
          const ang = baseAng + offset;
          proj.x = player.x + Math.cos(ang) * (player.radius + 4);
          proj.y = player.y + Math.sin(ang) * (player.radius + 4);
          proj.vx = Math.cos(ang) * def.speed;
          proj.vy = Math.sin(ang) * def.speed;
          proj.radius = 5.5;
          proj.damage = def.damage[idx];
          proj.maxLife = def.range / def.speed + 0.12;
          proj.life = proj.maxLife;
          proj.pierce = 0;
          proj.color = def.color;
          proj.tag = null;
          proj.isShard = false;
          proj.isStormBolt = false;
          proj.isClusterShard = false;
          proj.chainDepth = 0;
          proj.sourceWeapon = 'pulse_blaster';
          proj.hitEnemyIds.length = 0;
        }
        ctx.onShootSfx('pulse');
      } else {
        player.weaponCooldowns.pulse_blaster = 0.08;
      }
    }
  }

  // 4. Update Orbit Blades (contact damage with per-enemy hit cooldown)
  const orbitLv = player.weapons.orbit_blades ?? 0;
  if (orbitLv > 0) {
    const def = WEAPONS.orbit_blades;
    const idx = orbitLv - 1;
    const angularSpeed = def.speed * (0.85 + player.hasteMultiplier * 0.15) * (1 + idx * 0.08);
    player.orbitAngle = (player.orbitAngle + angularSpeed * dt) % (Math.PI * 2);

    const bladeCount = def.count[idx];
    const orbitRadius = def.range + idx * 5;
    const bladeHitRadius = 15;
    const dmg = def.damage[idx];
    const enemyCd = def.cooldown[idx];

    for (let b = 0; b < bladeCount; b++) {
      const ang = player.orbitAngle + (b / bladeCount) * Math.PI * 2;
      const bx = player.x + Math.cos(ang) * orbitRadius;
      const by = player.y + Math.sin(ang) * orbitRadius;
      const hits = enemyHash.queryRadius(bx, by, bladeHitRadius, queryBuffer).slice();

      for (let h = 0; h < hits.length; h++) {
        const e = hits[h];
        if (!e.alive || e.orbitHitCooldown > 0) continue;
        e.orbitHitCooldown = enemyCd;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d = Math.hypot(dx, dy) || 1;
        effects.onHit(effectsWorld, {
          target: e,
          damage: dmg,
          x: bx,
          y: by,
          dirX: dx / d,
          dirY: dy / d,
          knockback: 110,
          chainDepth: 0,
          fromWeapon: true,
          color: def.color,
        });
      }
    }
  }

  // 5. Fire Arc Caster (chain lightning jumping between nearby enemies)
  const arcLv = player.weapons.arc_caster ?? 0;
  if (arcLv > 0) {
    player.weaponCooldowns.arc_caster -= dt * player.hasteMultiplier;
    if (player.weaponCooldowns.arc_caster <= 0) {
      const def = WEAPONS.arc_caster;
      const idx = arcLv - 1;
      const firstTarget = enemyHash.findNearest(player.x, player.y, def.range, (e) => e.alive);
      if (firstTarget) {
        player.weaponCooldowns.arc_caster = def.cooldown[idx];
        arcVisited.clear();
        const superLv = player.activeCombos.superconductor ?? 0;
        let maxJumps = def.count[idx];
        let prevX = player.x;
        let prevY = player.y;
        let current: Enemy | null = firstTarget;
        let step = 0;

        while (current && step < maxJumps) {
          arcVisited.add(current.id);
          const isSuper = superLv > 0 && current.freezeTimer > 0;
          const arcColor = isSuper ? COMBOS.superconductor.color : def.color;
          effects.spawnArc(effectsWorld, prevX, prevY, current.x, current.y, arcColor, isSuper ? 3.5 : 2.8);

          if (isSuper) {
            effectsWorld.onComboTriggered('superconductor', current.x, current.y);
            if (step === 0) maxJumps += Math.min(3, 1 + Math.floor(superLv / 2));
          }

          const dx = current.x - prevX;
          const dy = current.y - prevY;
          const d = Math.hypot(dx, dy) || 1;
          const dmg = def.damage[idx] * Math.pow(0.92, step);

          const targetNow = current;
          effects.onHit(effectsWorld, {
            target: targetNow,
            damage: dmg,
            x: targetNow.x,
            y: targetNow.y,
            dirX: dx / d,
            dirY: dy / d,
            knockback: 55,
            chainDepth: 0,
            fromWeapon: true,
            color: arcColor,
          });

          prevX = targetNow.x;
          prevY = targetNow.y;
          const jumpRange = (165 + idx * 14) * (isSuper ? 1.85 : 1.0);
          current = enemyHash.findNearest(
            prevX,
            prevY,
            jumpRange,
            (e) => e.alive && !arcVisited.has(e.id)
          );
          step++;
        }
        ctx.onShootSfx('arc');
      } else {
        player.weaponCooldowns.arc_caster = 0.1;
      }
    }
  }

  // 6. Fire Nova Lance (unlockable 4th piercing weapon)
  const lanceLv = player.weapons.nova_lance ?? 0;
  if (lanceLv > 0) {
    player.weaponCooldowns.nova_lance -= dt * player.hasteMultiplier;
    if (player.weaponCooldowns.nova_lance <= 0) {
      const def = WEAPONS.nova_lance;
      const idx = lanceLv - 1;
      const target = enemyHash.findNearest(player.x, player.y, def.range, (e) => e.alive);
      if (target) {
        player.weaponCooldowns.nova_lance = def.cooldown[idx];
        const ang = Math.atan2(target.y - player.y, target.x - player.x);
        const proj = projectiles.acquire();
        if (proj) {
          proj.x = player.x + Math.cos(ang) * (player.radius + 6);
          proj.y = player.y + Math.sin(ang) * (player.radius + 6);
          proj.vx = Math.cos(ang) * def.speed;
          proj.vy = Math.sin(ang) * def.speed;
          proj.radius = 7;
          proj.damage = def.damage[idx];
          proj.maxLife = def.range / def.speed + 0.1;
          proj.life = proj.maxLife;
          proj.pierce = def.count[idx];
          proj.color = def.color;
          proj.tag = null;
          proj.isShard = false;
          proj.isStormBolt = false;
          proj.isClusterShard = false;
          proj.chainDepth = 0;
          proj.sourceWeapon = 'nova_lance';
          proj.hitEnemyIds.length = 0;
        }
        ctx.onShootSfx('lance');
      } else {
        player.weaponCooldowns.nova_lance = 0.1;
      }
    }
  }

  // 7. Update player projectiles & check collisions
  for (let i = projectiles.activeCount - 1; i >= 0; i--) {
    const p = projectiles.items[i];
    p.life -= dt;
    if (p.life <= 0) {
      projectiles.releaseAt(i);
      continue;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const hits = enemyHash.queryRadius(p.x, p.y, p.radius, queryBuffer).slice();
    let consumed = false;

    for (let h = 0; h < hits.length; h++) {
      const e = hits[h];
      if (!e.alive) continue;
      if (p.hitEnemyIds.includes(e.id)) continue;

      p.hitEnemyIds.push(e.id);
      const speed = Math.hypot(p.vx, p.vy) || 1;
      effects.onHit(effectsWorld, {
        target: e,
        damage: p.damage,
        x: p.x,
        y: p.y,
        dirX: p.vx / speed,
        dirY: p.vy / speed,
        knockback: p.isShard ? 50 : 95,
        chainDepth: p.chainDepth,
        fromWeapon: !p.isShard,
        isShard: p.isShard,
        isStormBolt: p.isStormBolt,
        isClusterShard: p.isClusterShard,
        color: p.tag ? ELEMENTS[p.tag].color : p.color,
      });

      if (p.pierce > 0) {
        p.pierce--;
      } else {
        consumed = true;
        break;
      }
    }

    if (consumed) {
      projectiles.releaseAt(i);
    }
  }

  // 8. Update enemy projectiles & check hit against player
  for (let i = enemyProjectiles.activeCount - 1; i >= 0; i--) {
    const ep = enemyProjectiles.items[i];
    ep.life -= dt;
    if (ep.life <= 0) {
      enemyProjectiles.releaseAt(i);
      continue;
    }
    ep.x += ep.vx * dt;
    ep.y += ep.vy * dt;

    const dx = player.x - ep.x;
    const dy = player.y - ep.y;
    const hitR = player.radius * 0.85 + ep.radius;
    if (dx * dx + dy * dy <= hitR * hitR) {
      enemyProjectiles.releaseAt(i);
      damagePlayer(player, ep.damage, effects, effectsWorld, ctx.onPlayerHurt);
    }
  }

  // 9. Check enemy body contact against player
  if (player.invulnTimer <= 0) {
    const touching = enemyHash.queryRadius(player.x, player.y, player.radius * 0.82, queryBuffer);
    for (let i = 0; i < touching.length; i++) {
      const e = touching[i];
      if (!e.alive) continue;
      damagePlayer(player, e.damage, effects, effectsWorld, ctx.onPlayerHurt);
      break;
    }
  }
}

function damagePlayer(
  player: PlayerState,
  amount: number,
  effects: EffectsPipeline,
  effectsWorld: EffectsWorld,
  onPlayerHurt: (damage: number) => void
): void {
  if (player.invulnTimer > 0 || player.hp <= 0) return;
  player.hp = Math.max(0, player.hp - amount);
  player.invulnTimer = PLAYER_CONFIG.INVULN_DURATION;
  player.hitFlashTimer = 0.16;
  player.squashX = 1.28;
  player.squashY = 0.74;
  effects.spawnParticles(effectsWorld, player.x, player.y, 14, '#aa6b3f', 'spark', 90, 220, 3, 5.5, 0.2, 0.4);
  effectsWorld.onShake(0.45);
  effectsWorld.onHitStop(JUICE_CONFIG.HITSTOP_PLAYER_HIT);
  onPlayerHurt(amount);
}
