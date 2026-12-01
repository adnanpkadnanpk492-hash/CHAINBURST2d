import { SoundEngine } from './audio';
import {
  BOSS_CONFIG,
  BUDGETS,
  COMBOS,
  ComboId,
  ElementTag,
  ENGINE_CONFIG,
  JUICE_CONFIG,
  MODIFIERS,
  ModifierId,
  PassiveId,
  WeaponId,
  xpNeededForLevel,
} from './config';
import { ObjectPool } from './entities/pool';
import {
  ComboBannerEvent,
  createDamageNumberSlot,
  createEnemyProjectileSlot,
  createEnemySlot,
  createGroundPatchSlot,
  createInitialPlayer,
  createLightningArcSlot,
  createParticleSlot,
  createProjectileSlot,
  createShockwaveSlot,
  createXpGemSlot,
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
import { InputManager } from './input';
import { GameRenderer } from './render';
import { createRunRng, generateRandomSeed, getUtcDailyInfo, RunRng } from './rng';
import {
  computeCreditsEarned,
  computeRunScore,
  formatShareResult,
  GameSettings,
  loadSave,
  SaveData,
  writeSave,
} from './save';
import { updateWeaponsAndCombat } from './systems/combat';
import { syncPlayerCombos } from './systems/combos';
import { EffectsPipeline, EffectsWorld } from './systems/effects';
import { spawnXpGem, updatePickups } from './systems/pickups';
import { SpatialHash } from './systems/spatialHash';
import { SpawnDirector } from './systems/spawner';
import { applyUpgradeOption, generateUpgradeOffers, UpgradeOption } from './systems/upgrades';

export type GameMode = 'daily' | 'free';
export type EnginePhase = 'ambient' | 'playing' | 'level_up' | 'paused' | 'defeat_beat' | 'gameover';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  displayHp: number;
  xp: number;
  xpNeeded: number;
  level: number;
  elapsedSec: number;
  kills: number;
  weapons: Partial<Record<WeaponId, number>>;
  modifiers: Partial<Record<ModifierId, number>>;
  passives: Partial<Record<PassiveId, number>>;
  activeCombos: Partial<Record<ComboId, number>>;
  comboBanner: ComboBannerEvent | null;
  boss: {
    active: boolean;
    hp: number;
    maxHp: number;
    phase: number;
  } | null;
  eliteWarningActive: boolean;
  tutorialSecLeft: number;
  mode: GameMode;
  seed: number;
  dailyDate: string;
}

export interface RunSummary {
  victory: boolean;
  mode: GameMode;
  dailyDate: string;
  seed: number;
  elapsedSec: number;
  kills: number;
  level: number;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  creditsEarned: number;
  activeCombos: ComboId[];
  newCombosDiscovered: ComboId[];
  activeTags: ElementTag[];
  shareText: string;
  bossHpRemainingPct: number | null;
}

export interface DebugStats {
  fps: number;
  enemies: number;
  projectiles: number;
  enemyProjectiles: number;
  particles: number;
  gems: number;
  arcs: number;
  patches: number;
  elapsedSec: number;
  phase: EnginePhase;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelUpOffers: (offers: UpgradeOption[], rerollsLeft: number) => void;
  onPauseChanged: (paused: boolean) => void;
  onRunFinished: (summary: RunSummary, updatedSave: SaveData) => void;
  onSaveChanged: (updatedSave: SaveData) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private mounted = false;
  private needsRender = true;
  private lastFrameMs = 0;
  private accumulator = 0;

  private width = 1280;
  private height = 720;
  private dpr = 1;

  private renderer = new GameRenderer();
  private input: InputManager;
  public audio: SoundEngine;
  private spawner = new SpawnDirector();
  private effects = new EffectsPipeline();
  private enemyHash = new SpatialHash<Enemy>(ENGINE_CONFIG.SPATIAL_CELL_SIZE);

  // Pooled world objects
  private enemies = new ObjectPool<Enemy>(BUDGETS.MAX_ENEMIES + 12, createEnemySlot);
  private projectiles = new ObjectPool<Projectile>(BUDGETS.MAX_PROJECTILES, createProjectileSlot);
  private enemyProjectiles = new ObjectPool<EnemyProjectile>(BUDGETS.MAX_ENEMY_PROJECTILES, createEnemyProjectileSlot);
  private gems = new ObjectPool<XpGem>(BUDGETS.MAX_GEMS, createXpGemSlot);
  private particles = new ObjectPool<Particle>(BUDGETS.MAX_PARTICLES, createParticleSlot);
  private damageNumbers = new ObjectPool<DamageNumber>(BUDGETS.MAX_DAMAGE_NUMBERS, createDamageNumberSlot);
  private lightningArcs = new ObjectPool<LightningArc>(BUDGETS.MAX_LIGHTNING_ARCS, createLightningArcSlot);
  private groundPatches = new ObjectPool<GroundPatch>(BUDGETS.MAX_GROUND_PATCHES, createGroundPatchSlot);
  private shockwaves = new ObjectPool<Shockwave>(BUDGETS.MAX_SHOCKWAVES, createShockwaveSlot);

  private callbacks: EngineCallbacks;
  private save: SaveData;

  public phase: EnginePhase = 'ambient';
  private ambientTime = 0;
  private ambientRenderAcc = 0;
  private prefersReducedMotion = false;
  private elapsedSec = 0;
  private kills = 0;
  private mode: GameMode = 'free';
  private dailyDate = '';
  private seed = 123456;
  private startingWeapon: WeaponId = 'pulse_blaster';
  private rng: RunRng = createRunRng(123456);
  private player: PlayerState;

  // Camera & Juice state
  private cameraX = 0;
  private cameraY = 0;
  private shakeTrauma = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstopTimer = 0;
  private slowmoTimer = 0;
  private defeatBeatTimer = 0;
  private comboFlashAlpha = 0;
  private comboFlashColor = '#d8b773';
  private comboBanner: ComboBannerEvent | null = null;
  private tutorialSecLeft = 0;

  // Combo discovery tracking for current run
  private triggeredCombosThisRun = new Set<ComboId>();
  private newlyDiscoveredCodexCombos = new Set<ComboId>();

  // Delayed secondary 'spark' bursts for high-tier combo chain reactions
  private pendingSecondaryBursts: {
    x: number;
    y: number;
    color: string;
    accent: string;
    tier: number;
    delay: number;
  }[] = [];
  private secondarySparkCooldown = 0;

  // Pending level-up offers
  private currentOffers: UpgradeOption[] = [];

  // HUD throttle & FPS counter
  private hudEmitAcc = 0;
  private fpsFrames = 0;
  private fpsTimeAcc = 0;
  private currentFps = 60;

  private effectsWorld: EffectsWorld;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.save = loadSave();
    this.audio = new SoundEngine(this.save.settings);
    this.input = new InputManager({
      onPauseToggle: () => this.handlePauseShortcut(),
      onMuteToggle: () => this.toggleMute(),
      onUserGesture: () => this.audio.unlock(true),
    });

    this.player = createInitialPlayer({
      startingWeapon: 'pulse_blaster',
      bonusHp: 0,
      speedBonusFrac: 0,
      startingRerolls: 0,
      xpBonusFrac: 0,
      extraChoices: 0,
      fourthWeaponUnlocked: false,
      firstXpNeeded: xpNeededForLevel(1),
    });

    this.effectsWorld = this.createEffectsWorld();
  }

  private createEffectsWorld(): EffectsWorld {
    return {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      particles: this.particles,
      damageNumbers: this.damageNumbers,
      lightningArcs: this.lightningArcs,
      groundPatches: this.groundPatches,
      shockwaves: this.shockwaves,
      enemyHash: this.enemyHash,
      cosmeticRng: this.rng.cosmetic,
      showDamageNumbers: this.save.settings.damageNumbers,
      reducedFlashing: this.save.settings.reducedFlashing,
      onEnemyKilled: (enemy) => this.handleEnemyKilled(enemy),
      onComboTriggered: (comboId, x, y, chainDepth = 0) =>
        this.handleComboTriggered(comboId, x, y, chainDepth),
      onShake: (trauma) => this.addShake(trauma),
      onHitStop: (dur) => this.triggerHitStop(dur),
      onPlaySfx: (kind, intensity) => {
        if (kind === 'hit') this.audio.playHit();
        else if (kind === 'kill') this.audio.playKill(intensity);
        else if (kind === 'explosion') this.audio.playExplosion(intensity);
        else if (kind === 'chain') this.audio.playChain();
        else if (kind === 'shatter') this.audio.playShatter();
        else if (kind === 'thermal') this.audio.playThermal();
        else if (kind === 'combo') this.audio.playComboTrigger(false);
      },
    };
  }

  public mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.mounted = true;
    this.input.attach(canvas);
    this.updateCanvasSize();

    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    if (canvas.parentElement) {
      this.resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this.updateCanvasSize);
    window.addEventListener('orientationchange', this.updateCanvasSize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.lastFrameMs = performance.now();
    this.renderFrame();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public unmount(): void {
    this.mounted = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopMusic();
    this.input.detach();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.updateCanvasSize);
    window.removeEventListener('orientationchange', this.updateCanvasSize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas = null;
    this.ctx = null;
  }

  private updateCanvasSize = (): void => {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const nextW = Math.max(320, w);
    const nextH = Math.max(240, h);
    const nextDpr = Math.min(ENGINE_CONFIG.MAX_DPR, window.devicePixelRatio || 1);
    const pxW = Math.round(nextW * nextDpr);
    const pxH = Math.round(nextH * nextDpr);

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;

    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
      this.needsRender = true;
    }
  };

  private handleVisibilityChange = (): void => {
    this.input.clear();
    if (document.hidden && this.phase === 'playing') {
      this.pauseGame();
    }
    if (!document.hidden) {
      this.lastFrameMs = performance.now();
      this.needsRender = true;
    }
  };

  public syncSave(nextSave: SaveData): void {
    this.save = nextSave;
    this.audio.updateSettings(nextSave.settings);
    this.effectsWorld.showDamageNumbers = nextSave.settings.damageNumbers;
    this.effectsWorld.reducedFlashing = nextSave.settings.reducedFlashing;
  }

  public updateSettings(partial: Partial<GameSettings>): SaveData {
    const next: SaveData = {
      ...this.save,
      settings: {
        ...this.save.settings,
        ...partial,
      },
    };
    this.save = next;
    writeSave(next);
    this.audio.updateSettings(next.settings);
    this.effectsWorld.showDamageNumbers = next.settings.damageNumbers;
    this.effectsWorld.reducedFlashing = next.settings.reducedFlashing;
    this.callbacks.onSaveChanged(next);
    return next;
  }

  public toggleMute(): void {
    this.updateSettings({ muted: !this.save.settings.muted });
  }

  public startRun(params: {
    mode: GameMode;
    weapon: WeaponId;
    seed?: number;
    fromGesture?: boolean;
  }): void {
    if (params.fromGesture !== false) {
      this.audio.unlock(false);
    }
    this.mode = params.mode;
    this.startingWeapon = params.weapon;
    const daily = getUtcDailyInfo();
    this.dailyDate = daily.dateStr;
    this.seed = params.mode === 'daily' ? daily.seed : params.seed ?? generateRandomSeed();
    this.rng = createRunRng(this.seed);

    // Clear all object pools in place (< 0.2ms instant retry!)
    this.enemies.clear();
    this.projectiles.clear();
    this.enemyProjectiles.clear();
    this.gems.clear();
    this.particles.clear();
    this.damageNumbers.clear();
    this.lightningArcs.clear();
    this.groundPatches.clear();
    this.shockwaves.clear();
    this.enemyHash.clear();
    this.spawner.reset();
    this.input.clear();

    const ranks = this.save.shopRanks;
    this.player = createInitialPlayer({
      startingWeapon: params.weapon,
      bonusHp: (ranks.max_hp ?? 0) * 15,
      speedBonusFrac: (ranks.move_speed ?? 0) * 0.06,
      startingRerolls: ranks.starting_reroll ?? 0,
      xpBonusFrac: (ranks.extra_xp ?? 0) * 0.1,
      extraChoices: ranks.extra_choice ?? 0,
      fourthWeaponUnlocked: (ranks.fourth_weapon ?? 0) > 0,
      firstXpNeeded: xpNeededForLevel(1),
    });

    this.effectsWorld = this.createEffectsWorld();

    this.elapsedSec = 0;
    this.kills = 0;
    this.cameraX = 0;
    this.cameraY = 0;
    this.shakeTrauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.defeatBeatTimer = 0;
    this.comboFlashAlpha = 0;
    this.comboBanner = null;
    this.triggeredCombosThisRun.clear();
    this.newlyDiscoveredCodexCombos.clear();
    this.pendingSecondaryBursts.length = 0;
    this.secondarySparkCooldown = 0;
    this.currentOffers = [];
    this.accumulator = 0;

    // Show 10s tutorial hint on first run (and mark tutorialSeen once run starts)
    this.tutorialSecLeft = this.save.tutorialSeen ? 0 : ENGINE_CONFIG.TUTORIAL_DURATION_SEC;
    if (!this.save.tutorialSeen) {
      this.save = { ...this.save, tutorialSeen: true };
      writeSave(this.save);
      this.callbacks.onSaveChanged(this.save);
    }

    this.phase = 'playing';
    this.audio.setMusicIntensity(0.05);
    this.audio.startMusic();
    this.emitHud();
  }

  public retryRun(): void {
    const nextSeed = this.mode === 'daily' ? this.seed : generateRandomSeed();
    this.startRun({
      mode: this.mode,
      weapon: this.startingWeapon,
      seed: nextSeed,
    });
  }

  public returnToTitle(): void {
    this.phase = 'ambient';
    this.audio.stopMusic();
    this.input.clear();
    this.comboBanner = null;
    this.pendingSecondaryBursts.length = 0;
    this.secondarySparkCooldown = 0;
    this.currentOffers = [];
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.needsRender = true;
    this.input.clear();
    this.audio.stopMusic();
    this.callbacks.onPauseChanged(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.needsRender = true;
    this.lastFrameMs = performance.now();
    this.accumulator = 0;
    this.audio.unlock(true);
    this.audio.startMusic();
    this.callbacks.onPauseChanged(false);
  }

  private handlePauseShortcut(): void {
    if (this.phase === 'playing') {
      this.pauseGame();
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  public selectUpgrade(index: number): void {
    if (this.phase !== 'level_up') return;
    const option = this.currentOffers[index];
    if (!option) return;

    const shopExtraXp = (this.save.shopRanks.extra_xp ?? 0) * 0.1;
    const newlyActivated = applyUpgradeOption(this.player, option, shopExtraXp);
    this.currentOffers = [];
    this.phase = 'playing';
    this.lastFrameMs = performance.now();
    this.accumulator = 0;

    // Celebrate newly unlocked combos immediately with shockwave + banner + slow-mo!
    if (newlyActivated.length > 0) {
      for (const act of newlyActivated) {
        this.celebrateCombo(act.id, this.player.x, this.player.y, true);
      }
    }

    this.emitHud();
  }

  public rerollOffers(): void {
    if (this.phase !== 'level_up' || this.player.rerollsLeft <= 0) return;
    this.player.rerollsLeft -= 1;
    const fourthUnlocked = (this.save.shopRanks.fourth_weapon ?? 0) > 0;
    this.currentOffers = generateUpgradeOffers(this.player, this.rng.offers, fourthUnlocked);
    this.callbacks.onLevelUpOffers(this.currentOffers, this.player.rerollsLeft);
  }

  // --- Debug utilities (only exposed in UI when ?debug=1) ---
  public debugJumpTo430(): void {
    if (this.phase !== 'playing') return;
    this.elapsedSec = 270; // 4:30 - 30s before Boss "The Core"
    // Give the player a realistic minute-4:30 build if they are still level 1
    if (this.player.level < 8) {
      this.player.level = 10;
      this.player.xpNeeded = xpNeededForLevel(10);
      this.player.weapons.pulse_blaster = Math.max(3, this.player.weapons.pulse_blaster ?? 0);
      this.player.weapons.arc_caster = Math.max(2, this.player.weapons.arc_caster ?? 0);
      this.player.modifiers.ignite = Math.max(2, this.player.modifiers.ignite ?? 0);
      this.player.modifiers.volatile = Math.max(2, this.player.modifiers.volatile ?? 0);
      this.player.modifiers.static = Math.max(2, this.player.modifiers.static ?? 0);
      const newly = syncPlayerCombos(this.player);
      for (const act of newly) {
        this.celebrateCombo(act.id, this.player.x, this.player.y, true);
      }
    }
    this.emitHud();
  }

  public debugTriggerLevelUp(): void {
    if (this.phase !== 'playing') return;
    this.player.level += 1;
    this.player.xp = 0;
    this.player.xpNeeded = xpNeededForLevel(this.player.level);
    this.openLevelUpModal();
  }

  public debugSpawnBossNow(): void {
    if (this.phase !== 'playing') return;
    this.elapsedSec = BOSS_CONFIG.SPAWN_TIME;
    this.emitHud();
  }

  public getDebugStats(): DebugStats {
    return {
      fps: this.currentFps,
      enemies: this.enemies.activeCount,
      projectiles: this.projectiles.activeCount,
      enemyProjectiles: this.enemyProjectiles.activeCount,
      particles: this.particles.activeCount,
      gems: this.gems.activeCount,
      arcs: this.lightningArcs.activeCount,
      patches: this.groundPatches.activeCount,
      elapsedSec: this.elapsedSec,
      phase: this.phase,
    };
  }

  // --- Main Loop ---
  private loop = (nowMs: number): void => {
    if (!this.mounted) return;

    const rawDt = Math.max(0, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    const clampedDt = Math.min(rawDt, ENGINE_CONFIG.MAX_FRAME_DT);

    // FPS tracking
    this.fpsFrames++;
    this.fpsTimeAcc += rawDt;
    if (this.fpsTimeAcc >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTimeAcc);
      this.fpsFrames = 0;
      this.fpsTimeAcc = 0;
    }

    if (this.phase === 'ambient') {
      if (!document.hidden && !this.prefersReducedMotion) {
        this.ambientTime += clampedDt;
        this.cameraX += 26 * clampedDt;
        this.cameraY += 14 * clampedDt;
        this.ambientRenderAcc += rawDt;
        if (this.ambientRenderAcc >= 1 / 30 || this.needsRender) {
          this.ambientRenderAcc = 0;
          this.needsRender = false;
          this.renderFrame();
        }
      } else if (this.needsRender) {
        this.needsRender = false;
        this.renderFrame();
      }
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.phase === 'playing' || this.phase === 'defeat_beat') {
      // Visual-only timers run in real dt even during hitstop
      this.updateVisualTimers(clampedDt);

      if (this.phase === 'defeat_beat') {
        this.defeatBeatTimer -= clampedDt;
        this.updateCosmeticPools(clampedDt * 0.4);
        if (this.defeatBeatTimer <= 0) {
          this.finishRun(false);
        }
        this.renderFrame();
        this.rafId = requestAnimationFrame(this.loop);
        return;
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      } else {
        const timeScale = this.slowmoTimer > 0 ? JUICE_CONFIG.COMBO_FIRST_SLOWMO_SCALE : 1.0;
        this.accumulator += clampedDt * timeScale;
        let steps = 0;
        while (this.accumulator >= ENGINE_CONFIG.FIXED_DT && steps < ENGINE_CONFIG.MAX_STEPS_PER_FRAME) {
          this.stepSimulation(ENGINE_CONFIG.FIXED_DT);
          this.accumulator -= ENGINE_CONFIG.FIXED_DT;
          steps++;
          if (this.phase !== 'playing') break;
        }
      }

      // Throttled HUD updates (~12 Hz, zero React spam)
      this.hudEmitAcc += clampedDt;
      if (this.hudEmitAcc >= 0.08) {
        this.hudEmitAcc = 0;
        this.emitHud();
      }
      this.renderFrame();
    } else if (this.needsRender) {
      this.needsRender = false;
      this.renderFrame();
    }

    if (this.mounted) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private updateVisualTimers(realDt: number): void {
    if (this.slowmoTimer > 0) {
      this.slowmoTimer = Math.max(0, this.slowmoTimer - realDt);
    }

    if (this.comboFlashAlpha > 0) {
      this.comboFlashAlpha = Math.max(0, this.comboFlashAlpha - realDt * 2.2);
    }

    if (this.comboBanner) {
      this.comboBanner.timer -= realDt;
      if (this.comboBanner.timer <= 0) {
        this.comboBanner = null;
        this.emitHud();
      }
    }

    if (this.tutorialSecLeft > 0) {
      this.tutorialSecLeft = Math.max(0, this.tutorialSecLeft - realDt);
    }

    // Screen shake decay (trauma * trauma)
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - JUICE_CONFIG.SHAKE_DECAY * realDt);
      if (this.save.settings.screenShake) {
        const mag = this.shakeTrauma * this.shakeTrauma * JUICE_CONFIG.SHAKE_MAX_OFFSET;
        this.shakeX = (this.rng.cosmetic.next() * 2 - 1) * mag;
        this.shakeY = (this.rng.cosmetic.next() * 2 - 1) * mag;
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Smooth ghost HP trailing bar
    if (this.player.displayHp > this.player.hp) {
      this.player.displayHp = Math.max(this.player.hp, this.player.displayHp - 52 * realDt);
    } else {
      this.player.displayHp = this.player.hp;
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.effects.beginFrame();

    // Ramp adaptive music intensity across the 5-minute run
    const musicLevel = this.spawner.bossSpawned
      ? 1.0
      : Math.min(0.92, this.elapsedSec / ENGINE_CONFIG.RUN_DURATION_SEC);
    this.audio.setMusicIntensity(musicLevel);

    // 1. Poll input & move player
    this.input.poll();
    const p = this.player;
    p.vx = this.input.moveX * p.speed;
    p.vy = this.input.moveY * p.speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (Math.hypot(p.vx, p.vy) > 5) {
      const targetAngle = Math.atan2(p.vy, p.vx);
      let diff = targetAngle - p.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facingAngle += diff * Math.min(1, dt * 16);
      p.walkPhase += Math.hypot(p.vx, p.vy) * dt * 0.04;
    }

    // Damped squash-and-stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);

    // Smooth camera follow
    this.cameraX += (p.x - this.cameraX) * Math.min(1, dt * 10);
    this.cameraY += (p.y - this.cameraY) * Math.min(1, dt * 10);

    // 2. Spawn director & enemy AI
    this.spawner.update({
      dt,
      elapsedSec: this.elapsedSec,
      viewWidth: this.width,
      viewHeight: this.height,
      player: p,
      enemies: this.enemies,
      spawnRng: this.rng.spawns,
      onBossSpawned: (boss) => {
        this.audio.playBossSpawn();
        this.addShake(0.65);
        this.effects.spawnShockwave(this.effectsWorld, boss.x, boss.y, 180, '#aa6b3f', '#f4e6c3', 0.55, 6);
        this.emitHud();
      },
      onEliteWave: () => {
        this.audio.playBossTelegraph();
        this.emitHud();
      },
    });

    this.spawner.updateEnemyBehaviors({
      dt,
      elapsedSec: this.elapsedSec,
      player: p,
      enemies: this.enemies,
      enemyProjectiles: this.enemyProjectiles,
      spawnRng: this.rng.spawns,
      onBossPhaseChange: (_phase, boss) => {
        this.triggerHitStop(JUICE_CONFIG.HITSTOP_BOSS_PHASE);
        this.addShake(0.6);
        this.audio.playBossSpawn();
        this.effects.spawnShockwave(this.effectsWorld, boss.x, boss.y, 210, '#d8b773', '#f4e6c3', 0.45, 7);
        this.emitHud();
      },
      onBossTelegraph: () => {
        this.audio.playBossTelegraph();
      },
      onSpitterFire: () => {
        this.audio.playSpitterFire();
      },
    });

    // 3. Weapons, projectiles, collisions, and contact damage
    updateWeaponsAndCombat({
      dt,
      player: p,
      enemies: this.enemies,
      projectiles: this.projectiles,
      enemyProjectiles: this.enemyProjectiles,
      enemyHash: this.enemyHash,
      effects: this.effects,
      effectsWorld: this.effectsWorld,
      onShootSfx: (w) => this.audio.playShoot(w),
      onPlayerHurt: () => {
        this.audio.playHurt();
        this.emitHud();
        if (p.hp <= 0) {
          this.phase = 'defeat_beat';
          this.defeatBeatTimer = JUICE_CONFIG.DEFEAT_BEAT_DURATION;
          this.audio.stopMusic();
          this.audio.playDefeat();
          this.effects.spawnShockwave(this.effectsWorld, p.x, p.y, 140, '#aa6b3f', '#f4e6c3', 0.45, 6);
        }
      },
    });

    if (this.phase !== 'playing') return;

    // 4. Status ticks (burn, frost, plasma arcs, thermal shock) & Napalm patches
    for (let i = 0; i < this.enemies.activeCount; i++) {
      const e = this.enemies.items[i];
      if (e.alive) {
        this.effects.onStatusTick(this.effectsWorld, e, dt);
      }
    }
    this.effects.updateGroundPatches(this.effectsWorld, dt);

    // 5. XP pickups & level-up check
    updatePickups({
      dt,
      player: p,
      gems: this.gems,
      onPickupGem: (gx, gy, tier) => {
        this.audio.playPickup();
        this.effects.spawnParticles(
          this.effectsWorld,
          gx,
          gy,
          tier === 2 ? 6 : 3,
          tier === 2 ? '#f4e6c3' : '#d8b773',
          'diamond',
          40,
          105,
          2,
          3.8,
          0.14,
          0.26
        );
      },
      onLevelUp: () => {
        this.openLevelUpModal();
      },
    });

    // 6. High-tier combo secondary spark bursts & cosmetic pool updates
    this.updatePendingSecondaryBursts(dt);
    this.updateCosmeticPools(dt);
  }

  private updateCosmeticPools(dt: number): void {
    // Particles
    for (let i = this.particles.activeCount - 1; i >= 0; i--) {
      const p = this.particles.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.releaseAt(i);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.rotation += p.rotSpeed * dt;
    }

    // Damage numbers
    for (let i = this.damageNumbers.activeCount - 1; i >= 0; i--) {
      const dn = this.damageNumbers.items[i];
      dn.life -= dt;
      if (dn.life <= 0) {
        this.damageNumbers.releaseAt(i);
        continue;
      }
      dn.y += dn.vy * dt;
      dn.vy *= Math.pow(0.92, dt * 60);
    }

    // Lightning arcs
    for (let i = this.lightningArcs.activeCount - 1; i >= 0; i--) {
      const a = this.lightningArcs.items[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.lightningArcs.releaseAt(i);
      }
    }

    // Shockwaves
    for (let i = this.shockwaves.activeCount - 1; i >= 0; i--) {
      const sw = this.shockwaves.items[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.releaseAt(i);
      }
    }
  }

  private openLevelUpModal(): void {
    const fourthUnlocked = (this.save.shopRanks.fourth_weapon ?? 0) > 0;
    const offers = generateUpgradeOffers(this.player, this.rng.offers, fourthUnlocked);
    if (offers.length === 0) {
      // Edge case: everything maxed out -> grant a heal & continue smoothly
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
      return;
    }
    this.currentOffers = offers;
    this.phase = 'level_up';
    this.needsRender = true;
    this.input.clear();
    this.audio.playLevelUp();
    this.emitHud();
    this.callbacks.onLevelUpOffers(offers, this.player.rerollsLeft);
  }

  private handleEnemyKilled(enemy: Enemy): void {
    this.kills += 1;
    if (enemy.xpValue > 0) {
      spawnXpGem(this.gems, enemy.x, enemy.y, enemy.xpValue, this.rng.cosmetic);
    }

    // Boss defeated -> Victory!
    if (enemy.kind === 'boss') {
      this.spawner.bossRef = null;
      this.effects.spawnShockwave(this.effectsWorld, enemy.x, enemy.y, 290, '#d8b773', '#f4e6c3', 0.65, 8);
      this.effects.spawnParticles(this.effectsWorld, enemy.x, enemy.y, 48, '#f4e6c3', 'star', 90, 360, 4, 9, 0.4, 0.9);
      this.audio.stopMusic();
      this.audio.playVictory();
      this.finishRun(true);
    }
  }

  private handleComboTriggered(comboId: ComboId, x: number, y: number, chainDepth = 0): void {
    const isFirstTrigger = !this.triggeredCombosThisRun.has(comboId);
    if (isFirstTrigger) {
      this.celebrateCombo(comboId, x, y, false);
      return;
    }

    const comboLv = this.player.activeCombos[comboId] ?? 1;
    const isHighTier =
      comboLv >= JUICE_CONFIG.HIGH_TIER_COMBO_LEVEL ||
      chainDepth >= JUICE_CONFIG.HIGH_TIER_CHAIN_DEPTH;

    if (isHighTier) {
      const tier = Math.max(comboLv, chainDepth);
      this.scheduleSecondarySparkExplosion(comboId, x, y, tier, false);
    }
  }

  private scheduleSecondarySparkExplosion(
    comboId: ComboId,
    x: number,
    y: number,
    tier: number,
    bypassCooldown = false
  ): void {
    if (!bypassCooldown && this.secondarySparkCooldown > 0) return;
    if (this.pendingSecondaryBursts.length >= JUICE_CONFIG.MAX_PENDING_SECONDARY_BURSTS) return;

    const def = COMBOS[comboId];
    this.pendingSecondaryBursts.push({
      x,
      y,
      color: def.color,
      accent: def.accent,
      tier,
      delay: JUICE_CONFIG.SECONDARY_SPARK_DELAY_SEC,
    });
    if (!bypassCooldown) {
      this.secondarySparkCooldown = JUICE_CONFIG.SECONDARY_SPARK_COOLDOWN_SEC;
    }
  }

  private updatePendingSecondaryBursts(dt: number): void {
    if (this.secondarySparkCooldown > 0) {
      this.secondarySparkCooldown = Math.max(0, this.secondarySparkCooldown - dt);
    }
    for (let i = this.pendingSecondaryBursts.length - 1; i >= 0; i--) {
      const burst = this.pendingSecondaryBursts[i];
      burst.delay -= dt;
      if (burst.delay <= 0) {
        this.effects.spawnSecondarySparkExplosion(
          this.effectsWorld,
          burst.x,
          burst.y,
          burst.color,
          burst.accent,
          burst.tier
        );
        this.addShake(0.12);
        this.pendingSecondaryBursts.splice(i, 1);
      }
    }
  }

  /**
   * Unforgettable first combo trigger moment: brief slow-mo beat, huge shockwave,
   * edge flash, harmonic chord arpeggio, COMBO: NAME banner, and Codex unlock!
   */
  private celebrateCombo(comboId: ComboId, x: number, y: number, fromUpgrade: boolean): void {
    const firstInRun = !this.triggeredCombosThisRun.has(comboId);
    this.triggeredCombosThisRun.add(comboId);

    const def = COMBOS[comboId];
    let isCodexFirst = false;

    if (!this.save.discoveredCombos.includes(comboId)) {
      isCodexFirst = true;
      this.newlyDiscoveredCodexCombos.add(comboId);
      this.save = {
        ...this.save,
        discoveredCombos: [...this.save.discoveredCombos, comboId],
      };
      writeSave(this.save);
      this.callbacks.onSaveChanged(this.save);
    }

    if (firstInRun || fromUpgrade) {
      this.slowmoTimer = JUICE_CONFIG.COMBO_FIRST_SLOWMO_DURATION;
      this.comboFlashAlpha = 1.0;
      this.comboFlashColor = def.color;
      this.addShake(0.62);
      this.audio.playComboTrigger(true);
      this.effects.spawnShockwave(this.effectsWorld, x, y, 240, def.color, def.accent, 0.54, 7.5);
      this.effects.spawnShockwave(this.effectsWorld, this.player.x, this.player.y, 165, def.accent, def.color, 0.42, 4.5);
      this.effects.spawnParticles(this.effectsWorld, x, y, 30, def.color, 'star', 110, 340, 3.5, 8.5, 0.34, 0.72);
      this.effects.spawnParticles(this.effectsWorld, x, y, 20, def.accent, 'spark', 130, 380, 3, 7, 0.28, 0.6);
      this.scheduleSecondarySparkExplosion(
        comboId,
        x,
        y,
        Math.max(JUICE_CONFIG.HIGH_TIER_COMBO_LEVEL, this.player.activeCombos[comboId] ?? 2),
        true
      );

      this.comboBanner = {
        id: comboId,
        name: def.name,
        shortDesc: def.shortDesc,
        color: def.color,
        accent: def.accent,
        isFirstDiscovery: isCodexFirst,
        timer: JUICE_CONFIG.COMBO_BANNER_DURATION,
      };
      this.emitHud();
    }
  }

  private addShake(trauma: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  private triggerHitStop(duration: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  private finishRun(victory: boolean): void {
    this.phase = 'gameover';
    this.needsRender = true;
    this.input.clear();
    this.audio.stopMusic();

    const activeCombos = Object.keys(this.player.activeCombos) as ComboId[];
    const newCombos = Array.from(this.newlyDiscoveredCodexCombos);
    const activeTags: ElementTag[] = (Object.keys(this.player.modifiers) as ModifierId[]).map(
      (id) => MODIFIERS[id].tag
    );

    const score = computeRunScore({
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      combosTriggered: activeCombos.length,
      victory,
    });

    const creditsEarned = computeCreditsEarned({
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      newCombosCount: newCombos.length,
      victory,
    });

    const prevBest =
      this.mode === 'daily'
        ? (this.save.dailyBestScores[this.dailyDate] ?? 0)
        : this.save.bestFreeScore;
    const isNewBest = score > prevBest;
    const bestScore = Math.max(prevBest, score);

    const nextDailyScores = { ...this.save.dailyBestScores };
    if (this.mode === 'daily') {
      nextDailyScores[this.dailyDate] = bestScore;
    }

    const updatedSave: SaveData = {
      ...this.save,
      credits: this.save.credits + creditsEarned,
      dailyBestScores: nextDailyScores,
      bestFreeScore: this.mode === 'free' ? bestScore : this.save.bestFreeScore,
      totalRuns: this.save.totalRuns + 1,
      totalWins: this.save.totalWins + (victory ? 1 : 0),
    };
    this.save = updatedSave;
    writeSave(updatedSave);

    const boss = this.spawner.bossRef;
    const bossHpRemainingPct =
      !victory && boss && boss.alive ? Math.max(1, Math.round((boss.hp / boss.maxHp) * 100)) : null;

    const summary: RunSummary = {
      victory,
      mode: this.mode,
      dailyDate: this.dailyDate,
      seed: this.seed,
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      level: this.player.level,
      score,
      bestScore,
      isNewBest,
      creditsEarned,
      activeCombos,
      newCombosDiscovered: newCombos,
      activeTags,
      shareText: formatShareResult({
        mode: this.mode,
        dailyDate: this.dailyDate,
        seed: this.seed,
        score,
        activeCombos,
        activeTags,
        victory,
      }),
      bossHpRemainingPct,
    };

    this.emitHud();
    this.callbacks.onRunFinished(summary, updatedSave);
  }

  private emitHud(): void {
    const boss = this.spawner.bossRef;
    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      displayHp: Math.ceil(this.player.displayHp),
      xp: this.player.xp,
      xpNeeded: this.player.xpNeeded,
      level: this.player.level,
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      weapons: { ...this.player.weapons },
      modifiers: { ...this.player.modifiers },
      passives: { ...this.player.passives },
      activeCombos: { ...this.player.activeCombos },
      comboBanner: this.comboBanner ? { ...this.comboBanner } : null,
      boss:
        boss && boss.alive
          ? {
              active: true,
              hp: Math.max(0, Math.ceil(boss.hp)),
              maxHp: boss.maxHp,
              phase: boss.bossPhase,
            }
          : null,
      eliteWarningActive: Boolean(this.spawner.eliteWarning),
      tutorialSecLeft: this.tutorialSecLeft,
      mode: this.mode,
      seed: this.seed,
      dailyDate: this.dailyDate,
    });
  }

  private renderFrame(): void {
    if (!this.ctx) return;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.renderer.render(this.ctx, {
      mode: this.phase === 'ambient' ? 'ambient' : 'playing',
      time: this.phase === 'ambient' ? this.ambientTime : this.elapsedSec,
      width: this.width,
      height: this.height,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      comboFlashAlpha: this.comboFlashAlpha,
      comboFlashColor: this.comboFlashColor,
      reducedFlashing: this.save.settings.reducedFlashing,
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      enemyProjectiles: this.enemyProjectiles,
      gems: this.gems,
      particles: this.particles,
      damageNumbers: this.damageNumbers,
      lightningArcs: this.lightningArcs,
      groundPatches: this.groundPatches,
      shockwaves: this.shockwaves,
      eliteWarning: this.spawner.eliteWarning,
      joystick: this.input.getJoystickVisual(),
    });
  }
}
