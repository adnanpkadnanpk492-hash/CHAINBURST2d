import { PLAYER_CONFIG, xpNeededForLevel } from '../config';
import { ObjectPool } from '../entities/pool';
import { PlayerState, XpGem } from '../entities/types';
import { RngStream } from '../rng';

export function spawnXpGem(
  gems: ObjectPool<XpGem>,
  x: number,
  y: number,
  value: number,
  cosmeticRng: RngStream
): void {
  if (value <= 0) return;
  const gem = gems.acquire();
  if (!gem) {
    // If pool is full, merge value into an existing unmagnetized gem so zero XP is lost!
    if (gems.activeCount > 0) {
      const target = gems.items[0];
      target.value += value;
      target.tier = target.value >= 45 ? 2 : target.value >= 20 ? 1 : 0;
    }
    return;
  }
  const ang = cosmeticRng.next() * Math.PI * 2;
  const dist = cosmeticRng.range(2, 12);
  gem.x = x + Math.cos(ang) * dist;
  gem.y = y + Math.sin(ang) * dist;
  gem.vx = Math.cos(ang) * 42;
  gem.vy = Math.sin(ang) * 42;
  gem.value = value;
  gem.tier = value >= 45 ? 2 : value >= 20 ? 1 : 0;
  gem.magnetized = false;
  gem.pulsePhase = cosmeticRng.next() * Math.PI * 2;
}

export function updatePickups(params: {
  dt: number;
  player: PlayerState;
  gems: ObjectPool<XpGem>;
  onPickupGem: (x: number, y: number, tier: 0 | 1 | 2) => void;
  onLevelUp: () => void;
}): void {
  const { dt, player, gems, onPickupGem, onLevelUp } = params;
  const magnetSq = player.magnetRadius * player.magnetRadius;
  const collectSq = PLAYER_CONFIG.PICKUP_COLLECT_RADIUS * PLAYER_CONFIG.PICKUP_COLLECT_RADIUS;

  for (let i = gems.activeCount - 1; i >= 0; i--) {
    const g = gems.items[i];
    g.pulsePhase += dt * 4.5;

    const dx = player.x - g.x;
    const dy = player.y - g.y;
    const distSq = dx * dx + dy * dy;

    if (!g.magnetized && distSq <= magnetSq) {
      g.magnetized = true;
    }

    if (g.magnetized) {
      const dist = Math.sqrt(distSq) || 1;
      const pullSpeed = 480 + Math.min(260, (1 - Math.min(1, dist / Math.max(1, player.magnetRadius))) * 260);
      g.vx = (dx / dist) * pullSpeed;
      g.vy = (dy / dist) * pullSpeed;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
    } else {
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= Math.pow(0.03, dt);
      g.vy *= Math.pow(0.03, dt);
    }

    if (distSq <= collectSq) {
      const gained = g.value * player.xpMultiplier;
      const gx = g.x;
      const gy = g.y;
      const tier = g.tier;
      gems.releaseAt(i);

      player.xp += gained;
      onPickupGem(gx, gy, tier);

      if (player.xp >= player.xpNeeded) {
        player.xp -= player.xpNeeded;
        player.level += 1;
        player.xpNeeded = xpNeededForLevel(player.level);
        onLevelUp();
        // Pause loop handles rest cleanly; stop processing extra level-ups in same frame
        break;
      }
    }
  }
}
