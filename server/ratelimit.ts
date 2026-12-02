/* Token buckets kept in memory only (an address is never written to disk): `cap` requests at once, then one every `every` milliseconds. */
export class Buckets {
  private m = new Map<string, { t: number; tok: number }>();
  readonly cap: number;
  readonly every: number;
  private now: () => number;
  constructor(cap: number, every: number, now: () => number = Date.now) { this.cap = cap; this.every = every; this.now = now; }
  /** 0 when allowed, otherwise the milliseconds until the next token */
  take(key: string): number {
    const t = this.now();
    let b = this.m.get(key);
    if (!b) { b = { t, tok: this.cap }; this.m.set(key, b); }
    b.tok = Math.min(this.cap, b.tok + (t - b.t) / this.every);
    b.t = t;
    if (b.tok >= 1) { b.tok -= 1; return 0; }
    return Math.ceil((1 - b.tok) * this.every);
  }
  /** forget the buckets that have filled up again */
  sweep(): void {
    const t = this.now();
    for (const [k, b] of this.m) if (b.tok + (t - b.t) / this.every >= this.cap) this.m.delete(k);
  }
  get size(): number { return this.m.size; }
}

export interface Limits {
  ip: Buckets;          // every API call, per address
  syncPilot: Buckets;   // tallies, per pilot
  submitPilot: Buckets; // runs, per pilot
  submitIp: Buckets;    // runs, per address
  privacy: Buckets;     // export and deletion, per address
}

export function makeLimits(now?: () => number): Limits {
  return {
    ip: new Buckets(120, 500, now),             // 120 at once, then 2 a second
    syncPilot: new Buckets(6, 4000, now),       // the game sends one every 10 s
    submitPilot: new Buckets(6, 60_000, now),   // a race takes minutes
    submitIp: new Buckets(30, 20_000, now),     // a school or a family behind one address
    privacy: new Buckets(10, 360_000, now),     // 10 an hour
  };
}
