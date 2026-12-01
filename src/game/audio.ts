import { JUICE_CONFIG } from './config';
import { GameSettings } from './save';

// 100% Procedural Web Audio API synthesizer + generative dark-electronic adaptive soundtrack.
// Zero external audio files. Resumes automatically on first user gesture.

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: GameSettings;
  private musicRunning = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private musicIntensity = 0; // 0..1 across 0:00..5:00+boss

  // Pitch-rising pickup streak
  private pickupStreak = 0;
  private lastPickupTime = 0;

  // Throttle rapid SFX so 250-enemy chain reactions sound punchy, never distorted
  private lastSfxTime: Record<string, number> = {};

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  public unlock(forceFromGesture = false): void {
    if (typeof window === 'undefined') return;
    const userActivation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
      .userActivation;
    if (!forceFromGesture && userActivation && !userActivation.hasBeenActive) {
      return;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        this.applyVolumes();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay still blocked until next gesture
      });
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.42, now, 0.03);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private canPlay(key: string, minGapSec: number): boolean {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return false;
    const now = this.ctx.currentTime;
    const prev = this.lastSfxTime[key] ?? 0;
    if (now - prev < minGapSec) return false;
    this.lastSfxTime[key] = now;
    return true;
  }

  public setMusicIntensity(intensity01: number): void {
    this.musicIntensity = Math.max(0, Math.min(1, intensity01));
  }

  public startMusic(): void {
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.musicStep = 0;
    const tickMs = 136; // ~110 BPM 16th notes
    this.musicTimerId = window.setInterval(() => {
      this.playMusicStep();
    }, tickMs);
  }

  public stopMusic(): void {
    this.musicRunning = false;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private playMusicStep(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.settings.muted) return;
    if (this.settings.musicVolume <= 0.01) return;

    const now = this.ctx.currentTime;
    const step = this.musicStep % 16;
    const bar = Math.floor(this.musicStep / 16) % 4;
    this.musicStep++;

    // D minor pentatonic / dark synthwave bass roots
    const barRoots = [73.42, 65.41, 58.27, 65.41]; // D2, C2, Bb1, C2
    const root = barRoots[bar];
    const intensity = this.musicIntensity;

    // 1. Driving bass pulse (always present, denser as intensity rises)
    const bassHit =
      step % 4 === 0 ||
      (intensity > 0.22 && step % 2 === 0) ||
      (intensity > 0.65 && (step === 7 || step === 15));
    if (bassHit) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const octaveBoost = step % 4 === 2 && intensity > 0.4 ? 2 : 1;
      osc.frequency.setValueAtTime(root * octaveBoost, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220 + intensity * 680, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.13);

      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    // 2. Kick drum on beats 0, 4, 8, 12 (stronger as timer rises)
    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 + intensity * 30, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
      g.gain.setValueAtTime(0.24 + intensity * 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    // 3. Crisp hi-hat / snare texture (kicks in after 0:45 / intensity > 0.18)
    if (intensity > 0.18 && this.noiseBuffer && (step % 2 === 1 || step === 4 || step === 12)) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const isSnare = (step === 4 || step === 12) && intensity > 0.42;
      filter.type = isSnare ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(isSnare ? 1400 : 6200, now);
      g.gain.setValueAtTime(isSnare ? 0.14 : 0.045 + intensity * 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isSnare ? 0.1 : 0.04));
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.11);
    }

    // 4. Melodic neon arpeggio (ramps in intensity > 0.32, full energy at boss!)
    if (intensity > 0.32 && (step % 2 === 0 || intensity > 0.72)) {
      const arpNotes = [293.66, 349.23, 440.0, 523.25, 587.33, 440.0, 349.23, 392.0];
      const noteFreq = arpNotes[(step + bar * 2) % arpNotes.length] * (intensity > 0.85 ? 2 : 1);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = intensity > 0.7 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(noteFreq, now);
      const vol = 0.04 + (intensity - 0.32) * 0.11;
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }

  public playShoot(weapon: 'pulse' | 'arc' | 'lance'): void {
    if (!this.canPlay(`shoot_${weapon}`, 0.055) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const pitchVar = 0.94 + Math.random() * 0.12;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (weapon === 'pulse') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(210 * pitchVar, now + 0.07);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else if (weapon === 'arc') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(340 * pitchVar, now + 0.09);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(840 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(140 * pitchVar, now + 0.13);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.135);
    }

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playHit(): void {
    if (!this.canPlay('hit', 0.04) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    const base = 190 + Math.random() * 65;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.04);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playKill(intensity = 0.5): void {
    if (!this.canPlay('kill', 0.045) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320 + intensity * 140, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.11);
    g.gain.setValueAtTime(0.12 + intensity * 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  public playExplosion(intensity = 0.7): void {
    if (!this.canPlay('explosion', 0.065) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Low boom
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    g.gain.setValueAtTime(0.24 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Crackle noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.2);
    }
  }

  public playChain(): void {
    if (!this.canPlay('chain', 0.055) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    const f = 1100 + Math.random() * 450;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.075);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playShatter(): void {
    if (!this.canPlay('shatter', 0.07) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const freqs = [1560, 2090, 2630];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + idx * 0.02 + 0.14);
      g.gain.setValueAtTime(0.11, now + idx * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.02 + 0.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.02);
      osc.stop(now + idx * 0.02 + 0.16);
    });
  }

  public playThermal(): void {
    if (!this.canPlay('thermal', 0.09) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.24);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playPickup(): void {
    if (!this.canPlay('pickup', 0.032) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPickupTime <= JUICE_CONFIG.PICKUP_PITCH_WINDOW) {
      this.pickupStreak = Math.min(JUICE_CONFIG.PICKUP_PITCH_MAX_STREAK, this.pickupStreak + 1);
    } else {
      this.pickupStreak = 0;
    }
    this.lastPickupTime = now;

    // Pentatonic pitch rise on consecutive fast pickups!
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33];
    const semi = semitones[this.pickupStreak] ?? 24;
    const freq = 440 * Math.pow(2, semi / 12);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.065);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playHurt(): void {
    if (!this.canPlay('hurt', 0.1) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playLevelUp(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  /**
   * Big celebratory combo chord arpeggio + sub punch for first combo discovery!
   */
  public playComboTrigger(isFirstMoment: boolean): void {
    if (!this.canPlay('combo', isFirstMoment ? 0.05 : 0.22) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Deep sub-bass drop
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isFirstMoment ? 130 : 100, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + (isFirstMoment ? 0.42 : 0.2));
    subG.gain.setValueAtTime(isFirstMoment ? 0.34 : 0.16, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + (isFirstMoment ? 0.45 : 0.22));
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.46);

    // Shimmering power chord arpeggio
    const notes = isFirstMoment ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [587.33, 880];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(isFirstMoment ? 0.17 : 0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isFirstMoment ? 0.42 : 0.18));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playBossSpawn(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [110, 103.83, 98.0, 73.42];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.14;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playBossTelegraph(): void {
    if (!this.canPlay('boss_tele', 0.25) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.55);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playSpitterFire(): void {
    if (!this.canPlay('spitter', 0.08) || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.1);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playVictory(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    fanfare.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  public playDefeat(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [329.63, 293.66, 246.94, 185.0];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}
