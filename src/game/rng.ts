// Seeded PRNG (mulberry32) with separate streams for gameplay determinism vs cosmetic visuals.

export interface RngStream {
  next(): number; // [0, 1)
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  pick<T>(arr: readonly T[]): T;
  chance(prob: number): boolean;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRngStream(seed: number): RngStream {
  const fn = mulberry32(seed);
  return {
    next: fn,
    range(min: number, max: number): number {
      return min + fn() * (max - min);
    },
    int(min: number, maxInclusive: number): number {
      return Math.floor(min + fn() * (maxInclusive - min + 1));
    },
    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(fn() * arr.length)];
    },
    chance(prob: number): boolean {
      return fn() < prob;
    },
  };
}

export function createCosmeticRng(): RngStream {
  return {
    next: () => Math.random(),
    range: (min, max) => min + Math.random() * (max - min),
    int: (min, maxInclusive) => Math.floor(min + Math.random() * (maxInclusive - min + 1)),
    pick: <T>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)],
    chance: (prob) => Math.random() < prob,
  };
}

export interface RunRng {
  seed: number;
  spawns: RngStream;
  offers: RngStream;
  cosmetic: RngStream;
}

/**
 * Derive independent deterministic streams for spawns and upgrade offers
 * while leaving cosmetic randomness unseeded.
 */
export function createRunRng(seed: number): RunRng {
  const normalized = (seed >>> 0) || 1;
  return {
    seed: normalized,
    spawns: createRngStream(normalized ^ 0x9e3779b9),
    offers: createRngStream(Math.imul(normalized, 0x85ebca6b) ^ 0xc2b2ae35),
    cosmetic: createCosmeticRng(),
  };
}

/**
 * Returns today's UTC date formatted as YYYY-MM-DD and integer seed YYYYMMDD.
 */
export function getUtcDailyInfo(now: Date = new Date()): { dateStr: string; seed: number } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return {
    dateStr: `${y}-${mm}-${dd}`,
    seed: y * 10000 + m * 100 + d,
  };
}

export function generateRandomSeed(): number {
  return Math.floor(100000 + Math.random() * 899999);
}
