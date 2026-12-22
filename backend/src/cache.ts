/** Tiny in-memory TTL cache that also de-duplicates concurrent loads of the same key. */
export class TtlCache {
  private entries = new Map<string, { expires: number; value: Promise<unknown> }>();

  constructor(private ttlMs: number, private now: () => number = Date.now) {}

  get<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && hit.expires > this.now()) return hit.value as Promise<T>;

    const value = load().catch(err => {
      this.entries.delete(key); // never cache failures
      throw err;
    });
    this.entries.set(key, { expires: this.now() + this.ttlMs, value });
    return value;
  }

  clear(): void {
    this.entries.clear();
  }
}
