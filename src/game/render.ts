import {
  ELEMENTS,
  ENEMIES,
  EnemyKind,
  ENGINE_CONFIG,
  PLAYER_CONFIG,
  WEAPONS,
} from './config';
import { ObjectPool } from './entities/pool';
import {
  DamageNumber,
  Enemy,
  EnemyProjectile,
  GroundPatch,
  LightningArc,
  Particle,
  PlayerState,
  Projectile,
  Shockwave,
  XpGem,
} from './entities/types';
import { TouchJoystickVisual } from './input';
import { EliteIndicator } from './systems/spawner';

export interface RenderState {
  mode: 'ambient' | 'playing';
  time: number;
  width: number;
  height: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  comboFlashAlpha: number;
  comboFlashColor: string;
  reducedFlashing: boolean;
  player: PlayerState;
  enemies: ObjectPool<Enemy>;
  projectiles: ObjectPool<Projectile>;
  enemyProjectiles: ObjectPool<EnemyProjectile>;
  gems: ObjectPool<XpGem>;
  particles: ObjectPool<Particle>;
  damageNumbers: ObjectPool<DamageNumber>;
  lightningArcs: ObjectPool<LightningArc>;
  groundPatches: ObjectPool<GroundPatch>;
  shockwaves: ObjectPool<Shockwave>;
  eliteWarning: EliteIndicator | null;
  joystick: Readonly<TouchJoystickVisual>;
}

/**
 * Offscreen sprite cache + 60 FPS Canvas 2D neon geometric renderer.
 * Pre-renders entity sprites onto offscreen canvases so draw calls remain blazingly fast even with 250 enemies.
 */
export class GameRenderer {
  private sprites = new Map<string, HTMLCanvasElement>();
  private cachedW = 0;
  private cachedH = 0;
  private titleScrimGrad: CanvasGradient | null = null;
  private lowHpGrad: CanvasGradient | null = null;

  private spritesBuilt = false;

  private ensureSpriteCache(): void {
    if (this.spritesBuilt || typeof document === 'undefined') return;
    this.spritesBuilt = true;
    this.buildSpriteCache();
  }

  private ensureGradients(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.cachedW === w && this.cachedH === h && this.titleScrimGrad && this.lowHpGrad) return;
    this.cachedW = w;
    this.cachedH = h;

    const isPortrait = h > w;
    const scrim = isPortrait
      ? ctx.createLinearGradient(0, h * 0.22, 0, h * 0.65)
      : ctx.createLinearGradient(0, 0, w * 0.65, 0);
    if (isPortrait) {
      scrim.addColorStop(0, 'rgba(40, 15, 15, 0.14)');
      scrim.addColorStop(0.55, 'rgba(40, 15, 15, 0.84)');
      scrim.addColorStop(1, 'rgba(40, 15, 15, 0.94)');
    } else {
      scrim.addColorStop(0, 'rgba(40, 15, 15, 0.86)');
      scrim.addColorStop(0.7, 'rgba(40, 15, 15, 0.48)');
      scrim.addColorStop(1, 'rgba(40, 15, 15, 0)');
    }
    this.titleScrimGrad = scrim;

    const low = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.34,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.68
    );
    low.addColorStop(0, 'rgba(170, 107, 63, 0)');
    low.addColorStop(1, 'rgba(170, 107, 63, 0.95)');
    this.lowHpGrad = low;
  }

  private createOffscreen(size: number, draw: (ctx: CanvasRenderingContext2D, half: number) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.translate(size / 2, size / 2);
      draw(ctx, size / 2);
    }
    return c;
  }

  private buildSpriteCache(): void {
    // Player geometric core (crisp parchment chevron-diamond ship on oxblood fill)
    this.sprites.set(
      'player',
      this.createOffscreen(48, (ctx) => {
        ctx.fillStyle = 'rgba(216, 183, 115, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#552222';
        ctx.strokeStyle = '#f4e6c3';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-10, -11);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f4e6c3';
        ctx.beginPath();
        ctx.arc(1, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
      })
    );

    // Enemy sprites (normal + elite + flash)
    const enemyKinds: EnemyKind[] = ['drifter', 'swarmer', 'brute', 'spitter'];
    for (const kind of enemyKinds) {
      const def = ENEMIES[kind];
      for (const elite of [false, true]) {
        const key = `${kind}${elite ? '_elite' : ''}`;
        const r = def.radius * (elite ? 1.35 : 1);
        const canvasSize = Math.ceil((r + 12) * 2);
        this.sprites.set(
          key,
          this.createOffscreen(canvasSize, (ctx) => {
            if (elite) {
              ctx.strokeStyle = 'rgba(244, 230, 195, 0.78)';
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = '#3a1616';
            ctx.strokeStyle = elite ? '#f4e6c3' : def.color;
            ctx.lineWidth = elite ? 3 : 2.2;

            if (kind === 'drifter') {
              // Hexagon
              this.drawPoly(ctx, 6, r);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = def.accent;
              ctx.beginPath();
              ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
              ctx.fill();
            } else if (kind === 'swarmer') {
              // Sharp dart triangle
              ctx.beginPath();
              ctx.moveTo(r + 2, 0);
              ctx.lineTo(-r, -r * 0.85);
              ctx.lineTo(-r * 0.45, 0);
              ctx.lineTo(-r, r * 0.85);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else if (kind === 'brute') {
              // Heavy armored octagon with inner ring
              this.drawPoly(ctx, 8, r);
              ctx.fill();
              ctx.stroke();
              ctx.strokeStyle = def.accent;
              ctx.lineWidth = 2;
              this.drawPoly(ctx, 4, r * 0.56);
              ctx.stroke();
            } else if (kind === 'spitter') {
              // 4-point kite diamond
              ctx.beginPath();
              ctx.moveTo(0, -r * 1.12);
              ctx.lineTo(r * 0.9, 0);
              ctx.lineTo(0, r * 1.12);
              ctx.lineTo(-r * 0.9, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = def.accent;
              ctx.beginPath();
              ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
              ctx.fill();
            }
          })
        );
      }
    }

    // XP gem sprites (3 tiers)
    const gemConfigs: { key: string; r: number; fill: string; stroke: string }[] = [
      { key: 'gem_0', r: 5.5, fill: '#552222', stroke: '#d8b773' },
      { key: 'gem_1', r: 7.5, fill: '#aa6b3f', stroke: '#f4e6c3' },
      { key: 'gem_2', r: 10, fill: '#d8b773', stroke: '#f4e6c3' },
    ];
    for (const g of gemConfigs) {
      this.sprites.set(
        g.key,
        this.createOffscreen(28, (ctx) => {
          ctx.fillStyle = g.fill;
          ctx.strokeStyle = g.stroke;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -g.r);
          ctx.lineTo(g.r * 0.78, 0);
          ctx.lineTo(0, g.r);
          ctx.lineTo(-g.r * 0.78, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        })
      );
    }
  }

  private drawPoly(ctx: CanvasRenderingContext2D, sides: number, radius: number): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  public render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, height } = state;
    this.ensureGradients(ctx, width, height);

    // 1. Deep mahogany arena background
    ctx.fillStyle = '#280f0f';
    ctx.fillRect(0, 0, width, height);

    const camX = state.cameraX + state.shakeX;
    const camY = state.cameraY + state.shakeY;

    // 2. Infinite scrolling neon geometric grid
    this.drawGrid(ctx, width, height, camX, camY, state.time);

    if (state.mode === 'ambient') {
      this.drawAmbientShowcase(ctx, width, height, state.time);
      return;
    }

    this.ensureSpriteCache();

    ctx.save();
    ctx.translate(width * 0.5 - camX, height * 0.5 - camY);

    // 3. Burning Napalm ground patches
    this.drawGroundPatches(ctx, state.groundPatches, state.time);

    // 4. XP Gems
    this.drawGems(ctx, state.gems, camX, camY, width, height);

    // 5. Enemies + Boss + Telegraphs + Status Icons
    this.drawEnemies(ctx, state.enemies, state.time, camX, camY, width, height);

    // 6. Player + Orbit Blades + Magnet subtle ring
    this.drawPlayer(ctx, state.player, state.time);

    // 7. Projectiles & Enemy Projectiles
    this.drawProjectiles(ctx, state.projectiles);
    this.drawEnemyProjectiles(ctx, state.enemyProjectiles);

    // 8. Additive neon layer (shockwaves, lightning arcs, particles)
    ctx.save();
    if (!state.reducedFlashing) {
      ctx.globalCompositeOperation = 'lighter';
    }
    this.drawShockwaves(ctx, state.shockwaves);
    this.drawLightningArcs(ctx, state.lightningArcs);
    this.drawParticles(ctx, state.particles);
    ctx.restore();

    // 9. Floating damage numbers
    this.drawDamageNumbers(ctx, state.damageNumbers);

    ctx.restore();

    // 10. Screen-space feedback (Elite arrow, Combo flash, Low-HP vignette, Touch Joystick)
    if (state.eliteWarning) {
      this.drawEliteIndicator(ctx, state.eliteWarning, camX, camY, width, height, state.time);
    }

    if (state.comboFlashAlpha > 0.01 && !state.reducedFlashing) {
      ctx.save();
      ctx.globalAlpha = state.comboFlashAlpha * 0.28;
      ctx.strokeStyle = state.comboFlashColor;
      ctx.lineWidth = 24;
      ctx.strokeRect(0, 0, width, height);
      ctx.restore();
    }

    // Distinct crimson screen-edge pulse when HP <= 30%
    const hpRatio = state.player.hp / Math.max(1, state.player.maxHp);
    if (hpRatio > 0 && hpRatio <= PLAYER_CONFIG.LOW_HP_THRESHOLD && this.lowHpGrad) {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 7.5);
      const strength = (1 - hpRatio / PLAYER_CONFIG.LOW_HP_THRESHOLD) * (state.reducedFlashing ? 0.2 : 0.42);
      const alpha = strength * (0.55 + pulse * 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.lowHpGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Touch floating joystick visual
    if (state.joystick.active) {
      this.drawJoystick(ctx, state.joystick);
    }
  }

  private drawGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    camY: number,
    time: number
  ): void {
    const step = ENGINE_CONFIG.GRID_SIZE;
    const majorStep = step * 4;
    const offsetX = ((-camX % step) + step) % step;
    const offsetY = ((-camY % step) + step) % step;

    ctx.strokeStyle = 'rgba(85, 34, 34, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = offsetX; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = offsetY; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Major grid lines + subtle geometric intersection nodes
    const majX = ((-camX % majorStep) + majorStep) % majorStep;
    const majY = ((-camY % majorStep) + majorStep) % majorStep;
    ctx.strokeStyle = 'rgba(170, 107, 63, 0.24)';
    ctx.beginPath();
    for (let x = majX; x < w; x += majorStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = majY; y < h; y += majorStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    const pulse = 0.22 + 0.08 * Math.sin(time * 2.0);
    ctx.fillStyle = `rgba(216, 183, 115, ${pulse.toFixed(3)})`;
    for (let x = majX; x < w; x += majorStep) {
      for (let y = majY; y < h; y += majorStep) {
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
  }

  /**
   * Atmospheric live-arena title screen showcase: drifting geometric nodes + electric chain arcs
   * keeping calm dark negative space in the center-left for the title lockup.
   */
  private drawAmbientShowcase(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number
  ): void {
    const isPortrait = h > w;
    const cx = isPortrait ? w * 0.5 : w * 0.72;
    const cy = isPortrait ? h * 0.2 : h * 0.5;
    const ringScale = isPortrait ? 0.55 : 1.0;
    const nodes: { x: number; y: number; color: string; shape: number }[] = [];
    const colors = [
      ELEMENTS.FIRE.color,
      ELEMENTS.FROST.color,
      ELEMENTS.SHOCK.color,
      ELEMENTS.EXPLOSIVE.color,
      ELEMENTS.SPLIT.color,
    ];

    for (let i = 0; i < 10; i++) {
      const ang = time * (0.28 + (i % 3) * 0.09) + i * 0.628;
      const rad = Math.min(w, h) * (0.14 + (i % 4) * 0.075) * ringScale;
      const x = cx + Math.cos(ang) * rad * 1.15;
      const y = cy + Math.sin(ang * 1.15) * rad * 0.82;
      nodes.push({ x, y, color: colors[i % colors.length], shape: i % 5 });
    }

    ctx.save();
    // Subtle concentric arena rings on focal side
    ctx.strokeStyle = 'rgba(216, 183, 115, 0.14)';
    ctx.lineWidth = 1.5;
    for (let r = 80 * ringScale; r <= 240 * ringScale; r += 80 * ringScale) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + Math.sin(time * 1.5 + r) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Live chain links between adjacent ambient geometric nodes
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % nodes.length];
      ctx.strokeStyle = 'rgba(216, 183, 115, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) * 0.5 + Math.sin(time * 6 + i) * 14;
      const my = (a.y + b.y) * 0.5 + Math.cos(time * 5 + i) * 14;
      ctx.lineTo(mx, my);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Draw distinct color-blind element shapes orbiting in the showcase
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      ctx.fillStyle = n.color;
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 2;
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(time * 0.8 + i);
      if (n.shape === 0) {
        // Fire triangle
        this.drawPoly(ctx, 3, 9);
        ctx.stroke();
      } else if (n.shape === 1) {
        // Frost diamond
        this.drawPoly(ctx, 4, 9);
        ctx.stroke();
      } else if (n.shape === 2) {
        // Shock bolt
        ctx.beginPath();
        ctx.moveTo(-4, -9);
        ctx.lineTo(3, -1);
        ctx.lineTo(-2, 1);
        ctx.lineTo(5, 9);
        ctx.stroke();
      } else if (n.shape === 3) {
        // Explosive circle
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Split 4-point star
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const r = k % 2 === 0 ? 9 : 3.5;
          const a = (k / 8) * Math.PI * 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // Soft dark scrim over the left side so title lockup and buttons stay razor-legible
    if (this.titleScrimGrad) {
      ctx.fillStyle = this.titleScrimGrad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawGroundPatches(
    ctx: CanvasRenderingContext2D,
    patches: ObjectPool<GroundPatch>,
    time: number
  ): void {
    for (let i = 0; i < patches.activeCount; i++) {
      const p = patches.items[i];
      const alpha = Math.min(1, p.life / 0.8) * 0.38;
      const pulse = 0.94 + 0.06 * Math.sin(time * 9 + i);
      const r = p.radius * pulse;

      ctx.save();
      ctx.fillStyle = `rgba(170, 107, 63, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(216, 183, 115, ${(alpha * 1.4).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawGems(
    ctx: CanvasRenderingContext2D,
    gems: ObjectPool<XpGem>,
    camX: number,
    camY: number,
    w: number,
    h: number
  ): void {
    const halfW = w * 0.5 + 32;
    const halfH = h * 0.5 + 32;
    for (let i = 0; i < gems.activeCount; i++) {
      const g = gems.items[i];
      if (Math.abs(g.x - camX) > halfW || Math.abs(g.y - camY) > halfH) continue;
      const sprite = this.sprites.get(`gem_${g.tier}`);
      if (sprite) {
        const s = 0.92 + 0.12 * Math.sin(g.pulsePhase);
        const drawSize = sprite.width * s;
        ctx.drawImage(sprite, g.x - drawSize * 0.5, g.y - drawSize * 0.5, drawSize, drawSize);
      }
    }
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: ObjectPool<Enemy>,
    time: number,
    camX: number,
    camY: number,
    w: number,
    h: number
  ): void {
    const halfW = w * 0.5 + 90;
    const halfH = h * 0.5 + 90;

    for (let i = 0; i < enemies.activeCount; i++) {
      const e = enemies.items[i];
      if (Math.abs(e.x - camX) > halfW || Math.abs(e.y - camY) > halfH) continue;

      ctx.save();
      ctx.translate(e.x, e.y);

      if (!e.alive) {
        // Quick KO pop/dissolve animation
        const t = Math.max(0, e.dyingTimer / 0.24);
        ctx.globalAlpha = t;
        const scale = 1 + (1 - t) * 0.55;
        ctx.scale(scale, scale);
      }

      if (e.kind === 'boss') {
        this.drawBoss(ctx, e, time);
      } else {
        // Rotate swarmer toward velocity
        if (e.kind === 'swarmer') {
          ctx.rotate(Math.atan2(e.vy, e.vx));
        }

        // Telegraph ring before brute lunge or spitter shot
        if (e.alive && e.windupTimer > 0 && e.windupDuration > 0) {
          const prog = 1 - e.windupTimer / e.windupDuration;
          ctx.strokeStyle = e.kind === 'spitter' ? '#f4e6c3' : '#d8b773';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 14 * (1 - prog * 0.65), 0, Math.PI * 2);
          ctx.stroke();
        }

        const spriteKey = `${e.kind}${e.elite ? '_elite' : ''}`;
        const sprite = this.sprites.get(spriteKey);
        if (sprite) {
          ctx.drawImage(sprite, -sprite.width * 0.5, -sprite.height * 0.5);
        }

        // Hit flash crisp parchment overlay
        if (e.hitFlashTimer > 0) {
          ctx.fillStyle = 'rgba(244, 230, 195, 0.84)';
          ctx.beginPath();
          ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Color-blind readable elemental status indicators (shapes + colors)
        if (e.alive) {
          if (e.freezeTimer > 0) {
            ctx.strokeStyle = ELEMENTS.FROST.color;
            ctx.fillStyle = 'rgba(244, 230, 195, 0.24)';
            ctx.lineWidth = 2.2;
            this.drawPoly(ctx, 4, e.radius + 5);
            ctx.fill();
            ctx.stroke();
          } else if (e.chillTimer > 0) {
            ctx.strokeStyle = 'rgba(244, 230, 195, 0.72)';
            ctx.lineWidth = 1.6;
            this.drawPoly(ctx, 4, e.radius + 3);
            ctx.stroke();
          }

          if (e.burnTimer > 0) {
            // Copper flame triangle bobbing above burning foe
            const fy = -e.radius - 7 - Math.sin(time * 14 + e.id) * 2;
            ctx.fillStyle = ELEMENTS.FIRE.color;
            ctx.beginPath();
            ctx.moveTo(0, fy - 5);
            ctx.lineTo(4.5, fy + 3);
            ctx.lineTo(-4.5, fy + 3);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Elite / Brute compact HP bar when damaged
        if (e.alive && (e.elite || e.kind === 'brute') && e.hp < e.maxHp) {
          const bw = e.radius * 2.1;
          const by = e.radius + 7;
          ctx.fillStyle = 'rgba(40, 15, 15, 0.88)';
          ctx.fillRect(-bw * 0.5, by, bw, 4);
          ctx.fillStyle = e.elite ? '#f4e6c3' : '#d8b773';
          ctx.fillRect(-bw * 0.5, by, bw * Math.max(0, e.hp / e.maxHp), 4);
        }
      }

      ctx.restore();
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
    const r = boss.radius;
    const phaseColor = boss.bossPhase === 3 ? '#f4e6c3' : boss.bossPhase === 2 ? '#d8b773' : '#aa6b3f';

    // Crisp telegraphed radial bullet ring charge-up!
    if (boss.alive && boss.windupTimer > 0 && boss.windupDuration > 0) {
      const prog = 1 - boss.windupTimer / boss.windupDuration;
      const telegraphR = r + 18 + prog * 68;
      ctx.save();
      ctx.strokeStyle = phaseColor;
      ctx.globalAlpha = 0.35 + prog * 0.65;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, telegraphR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Aiming spokes previewing bullet ring directions
      const count = boss.bossPhase === 3 ? 20 : boss.bossPhase === 2 ? 16 : 12;
      ctx.globalAlpha = 0.22 + prog * 0.45;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < count; i++) {
        const a = boss.bossRingAngle + (i / count) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * (r + 52 * prog), Math.sin(a) * (r + 52 * prog));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Outer rotating reactor ring
    ctx.save();
    ctx.rotate(time * (0.7 + boss.bossPhase * 0.45));
    ctx.fillStyle = '#3a1616';
    ctx.strokeStyle = phaseColor;
    ctx.lineWidth = 4;
    this.drawPoly(ctx, 8, r);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Counter-rotating inner core
    ctx.save();
    ctx.rotate(-time * (1.2 + boss.bossPhase * 0.5));
    ctx.strokeStyle = '#f4e6c3';
    ctx.lineWidth = 2.6;
    this.drawPoly(ctx, 4, r * 0.62);
    ctx.stroke();
    ctx.restore();

    // Pulsing central eye
    const eyeR = r * (0.28 + 0.05 * Math.sin(time * 8));
    ctx.fillStyle = boss.hitFlashTimer > 0 ? '#f4e6c3' : phaseColor;
    ctx.beginPath();
    ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Status indicators on boss
    if (boss.burnTimer > 0) {
      ctx.strokeStyle = ELEMENTS.FIRE.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (boss.chillTimer > 0) {
      ctx.strokeStyle = ELEMENTS.FROST.color;
      ctx.lineWidth = 2.4;
      this.drawPoly(ctx, 4, r + 11);
      ctx.stroke();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerState, time: number): void {
    // Subtle magnet radius ring
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 183, 115, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.magnetRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Orbit Blades weapon
    const orbitLv = player.weapons.orbit_blades ?? 0;
    if (orbitLv > 0) {
      const def = WEAPONS.orbit_blades;
      const idx = orbitLv - 1;
      const count = def.count[idx];
      const radius = def.range + idx * 5;

      ctx.save();
      ctx.strokeStyle = 'rgba(216, 183, 115, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const a = player.orbitAngle + (i / count) * Math.PI * 2;
        const bx = player.x + Math.cos(a) * radius;
        const by = player.y + Math.sin(a) * radius;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a + Math.PI * 0.5);
        ctx.fillStyle = '#552222';
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Player body
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.facingAngle);
    ctx.scale(player.squashX, player.squashY);

    // Invulnerability blink
    if (player.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const sprite = this.sprites.get('player');
    if (sprite) {
      ctx.drawImage(sprite, -sprite.width * 0.5, -sprite.height * 0.5);
    }

    if (player.hitFlashTimer > 0) {
      ctx.fillStyle = 'rgba(244, 230, 195, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: ObjectPool<Projectile>): void {
    for (let i = 0; i < projectiles.activeCount; i++) {
      const p = projectiles.items[i];
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = p.color;

      if (p.sourceWeapon === 'nova_lance') {
        ctx.fillRect(-14, -2.8, 28, 5.6);
        ctx.fillStyle = '#f4e6c3';
        ctx.fillRect(-10, -1.2, 20, 2.4);
      } else if (p.isShard) {
        // Distinct 4-point star / bolt shape for Splinter / Storm / Cluster
        ctx.strokeStyle = '#f4e6c3';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(0, -4);
        ctx.lineTo(-7, 0);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4e6c3';
        ctx.beginPath();
        ctx.arc(2, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawEnemyProjectiles(
    ctx: CanvasRenderingContext2D,
    enemyProjectiles: ObjectPool<EnemyProjectile>
  ): void {
    for (let i = 0; i < enemyProjectiles.activeCount; i++) {
      const p = enemyProjectiles.items[i];
      ctx.save();
      ctx.fillStyle = '#552222';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f4e6c3';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, shockwaves: ObjectPool<Shockwave>): void {
    for (let i = 0; i < shockwaves.activeCount; i++) {
      const sw = shockwaves.items[i];
      const t = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const r = 10 + (sw.maxRadius - 10) * eased;
      const alpha = Math.max(0, 1 - t);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = sw.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawLightningArcs(ctx: CanvasRenderingContext2D, arcs: ObjectPool<LightningArc>): void {
    for (let i = 0; i < arcs.activeCount; i++) {
      const a = arcs.items[i];
      const alpha = Math.max(0, a.life / a.maxLife);
      const dx = a.x2 - a.x1;
      const dy = a.y2 - a.y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const segs = 4;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.width;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      for (let s = 1; s < segs; s++) {
        const f = s / segs;
        const jitter = Math.sin(a.seed * 13.7 + s * 7.3) * Math.min(18, dist * 0.14);
        ctx.lineTo(a.x1 + dx * f + nx * jitter, a.y1 + dy * f + ny * jitter);
      }
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();

      ctx.strokeStyle = '#f4e6c3';
      ctx.lineWidth = Math.max(1, a.width * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: ObjectPool<Particle>): void {
    for (let i = 0; i < particles.activeCount; i++) {
      const p = particles.items[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      const size = p.size * (0.45 + alpha * 0.55);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.85, size * 0.75);
        ctx.lineTo(-size * 0.85, size * 0.75);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -size * 1.1);
        ctx.lineTo(size * 0.7, 0);
        ctx.lineTo(0, size * 1.1);
        ctx.lineTo(-size * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.fillRect(-size * 1.4, -size * 0.35, size * 2.8, size * 0.7);
      } else if (p.shape === 'star') {
        ctx.fillRect(-size, -size * 0.3, size * 2, size * 0.6);
        ctx.fillRect(-size * 0.3, -size, size * 0.6, size * 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawDamageNumbers(ctx: CanvasRenderingContext2D, nums: ObjectPool<DamageNumber>): void {
    if (nums.activeCount === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < nums.activeCount; i++) {
      const dn = nums.items[i];
      const alpha = Math.min(1, (dn.life / dn.maxLife) * 1.5);
      ctx.globalAlpha = alpha;
      ctx.font = dn.isBig
        ? '700 16px ui-monospace, SFMono-Regular, Menlo, monospace'
        : '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.strokeStyle = 'rgba(40, 15, 15, 0.92)';
      ctx.lineWidth = 3;
      const text = String(dn.value);
      ctx.strokeText(text, dn.x, dn.y);
      ctx.fillStyle = dn.color;
      ctx.fillText(text, dn.x, dn.y);
    }
    ctx.restore();
  }

  private drawEliteIndicator(
    ctx: CanvasRenderingContext2D,
    warn: EliteIndicator,
    camX: number,
    camY: number,
    w: number,
    h: number,
    time: number
  ): void {
    const dx = warn.x - camX;
    const dy = warn.y - camY;
    const ang = Math.atan2(dy, dx);
    const pad = 42;
    const hw = w * 0.5 - pad;
    const hh = h * 0.5 - pad;
    const scale = Math.min(
      Math.abs(Math.cos(ang)) > 0.001 ? hw / Math.abs(Math.cos(ang)) : 9999,
      Math.abs(Math.sin(ang)) > 0.001 ? hh / Math.abs(Math.sin(ang)) : 9999
    );
    const sx = w * 0.5 + Math.cos(ang) * scale;
    const sy = h * 0.5 + Math.sin(ang) * scale;
    const pulse = 0.65 + 0.35 * Math.sin(time * 14);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#d8b773';
    ctx.strokeStyle = '#280f0f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawJoystick(ctx: CanvasRenderingContext2D, joy: Readonly<TouchJoystickVisual>): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 183, 115, 0.55)';
    ctx.fillStyle = 'rgba(85, 34, 34, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 230, 195, 0.78)';
    ctx.beginPath();
    ctx.arc(joy.currentX, joy.currentY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
