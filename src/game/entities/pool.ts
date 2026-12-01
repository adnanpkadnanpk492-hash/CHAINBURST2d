// Fixed-capacity, swap-remove object pool for zero-GC 60 FPS gameplay.

export class ObjectPool<T> {
  public readonly items: T[];
  public activeCount = 0;
  public readonly capacity: number;

  constructor(capacity: number, factory: () => T) {
    this.capacity = capacity;
    this.items = new Array<T>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = factory();
    }
  }

  public acquire(): T | null {
    if (this.activeCount >= this.capacity) {
      return null;
    }
    const item = this.items[this.activeCount];
    this.activeCount++;
    return item;
  }

  /**
   * Acquires a slot; if full, recycles the oldest item (index 0) by swapping to the end.
   * Useful for cosmetic particles and damage numbers so new effects always appear.
   */
  public acquireOrRecycle(): T {
    if (this.activeCount < this.capacity) {
      const item = this.items[this.activeCount];
      this.activeCount++;
      return item;
    }
    const oldest = this.items[0];
    this.items[0] = this.items[this.activeCount - 1];
    this.items[this.activeCount - 1] = oldest;
    return oldest;
  }

  public releaseAt(index: number): void {
    const lastIdx = this.activeCount - 1;
    if (index < 0 || index > lastIdx) return;
    if (index !== lastIdx) {
      const temp = this.items[index];
      this.items[index] = this.items[lastIdx];
      this.items[lastIdx] = temp;
    }
    this.activeCount--;
  }

  public clear(): void {
    this.activeCount = 0;
  }
}
