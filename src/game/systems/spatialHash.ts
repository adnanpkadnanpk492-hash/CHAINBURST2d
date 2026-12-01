// High-speed 2D spatial hash grid using numeric cell keys and reusable bucket arrays.

export interface SpatialItem {
  x: number;
  y: number;
  radius: number;
}

export class SpatialHash<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cells = new Map<number, T[]>();
  private readonly usedKeys: number[] = [];

  constructor(cellSize: number) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  private hashCell(cx: number, cy: number): number {
    // Supports coordinates up to +/- 32767 cells (~3.1M px) without string allocations
    return ((cx + 32768) & 0xffff) | (((cy + 32768) & 0xffff) << 16);
  }

  public clear(): void {
    for (let i = 0; i < this.usedKeys.length; i++) {
      const bucket = this.cells.get(this.usedKeys[i]);
      if (bucket) bucket.length = 0;
    }
    this.usedKeys.length = 0;
  }

  public insert(item: T): void {
    const cx = Math.floor(item.x * this.invCellSize);
    const cy = Math.floor(item.y * this.invCellSize);
    const key = this.hashCell(cx, cy);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    if (bucket.length === 0) {
      this.usedKeys.push(key);
    }
    bucket.push(item);
  }

  /**
   * Populates `out` with all items whose centers lie within `radius + item.radius` of (x, y).
   * Reuses `out` array to avoid per-frame GC churn.
   */
  public queryRadius(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const pad = radius + 48; // cover largest enemy (boss radius 46)
    const minCx = Math.floor((x - pad) * this.invCellSize);
    const maxCx = Math.floor((x + pad) * this.invCellSize);
    const minCy = Math.floor((y - pad) * this.invCellSize);
    const maxCy = Math.floor((y + pad) * this.invCellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = this.cells.get(this.hashCell(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          const dx = item.x - x;
          const dy = item.y - y;
          const maxR = radius + item.radius;
          if (dx * dx + dy * dy <= maxR * maxR) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public findNearest(
    x: number,
    y: number,
    maxRadius: number,
    predicate?: (item: T) => boolean
  ): T | null {
    const pad = maxRadius + 48;
    const minCx = Math.floor((x - pad) * this.invCellSize);
    const maxCx = Math.floor((x + pad) * this.invCellSize);
    const minCy = Math.floor((y - pad) * this.invCellSize);
    const maxCy = Math.floor((y + pad) * this.invCellSize);

    let best: T | null = null;
    let bestDistSq = maxRadius * maxRadius;

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = this.cells.get(this.hashCell(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (predicate && !predicate(item)) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = item;
          }
        }
      }
    }
    return best;
  }
}
