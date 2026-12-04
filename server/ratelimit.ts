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
  /** like take(), without spending: 0 when a token is there */
  peek(key: string): number {
    const b = this.m.get(key);
    if (!b) return 0;
    const tok = Math.min(this.cap, b.tok + (this.now() - b.t) / this.every);
    return tok >= 1 ? 0 : Math.ceil((1 - tok) * this.every);
  }
  /** forget the buckets that have filled up again */
  sweep(): void {
    const t = this.now();
    for (const [k, b] of this.m) if (b.tok + (t - b.t) / this.every >= this.cap) this.m.delete(k);
  }
  get size(): number { return this.m.size; }
}

export interface Limits {
  ip: Buckets;          // every API call, per address (an IPv6 address counts for its whole /64)
  syncPilot: Buckets;   // tallies, per pilot (taken only once the device key is checked)
  submitPilot: Buckets; // runs, per pilot (idem)
  submitIp: Buckets;    // runs, per address
  privacy: Buckets;     // export and deletion, per address
  newPilot: Buckets;    // new pilots, for the whole server
  circuitIp: Buckets;   // circuits published, per address
  circuitAll: Buckets;  // circuits published, for the whole server
  circuitAct: Buckets;  // likes, reports, deletions, per pilot
  codeMake: Buckets;    // transfer codes made, per pilot and per address
  codeFail: Buckets;    // wrong transfer codes, per address: after 5, an hour's wait for each new try
  codeFailAll: Buckets; // wrong transfer codes, for the whole server
  ghostIp: Buckets;     // rivals' ghosts asked (GET /api/ghost/next), per address
}

export function makeLimits(now?: () => number, opt: { newPilotsPerHour?: number; circuitsPerHour?: number } = {}): Limits {
  const nph = Math.max(1, opt.newPilotsPerHour ?? 600), cph = Math.max(1, opt.circuitsPerHour ?? 60);
  return {
    ip: new Buckets(120, 500, now),             // 120 at once, then 2 a second
    syncPilot: new Buckets(6, 4000, now),       // the game sends one every 10 s
    submitPilot: new Buckets(6, 60_000, now),   // a race takes minutes
    submitIp: new Buckets(30, 20_000, now),     // a school or a family behind one address
    privacy: new Buckets(10, 360_000, now),     // 10 an hour
    newPilot: new Buckets(Math.min(nph, 200), 3_600_000 / nph, now),
    circuitIp: new Buckets(10, 360_000, now),   // 10 at once, then 10 an hour
    circuitAll: new Buckets(Math.min(cph, 30), 3_600_000 / cph, now),
    circuitAct: new Buckets(20, 6000, now),     // 20 at once, then 10 a minute
    codeMake: new Buckets(5, 720_000, now),     // 5 at once, then 5 an hour
    codeFail: new Buckets(5, 3_600_000, now),   // 5 wrong codes, then one an hour: guessing 8 characters out of 31 is pointless
    codeFailAll: new Buckets(200, 18_000, now), // 200 wrong codes, then 200 an hour, all addresses together
    ghostIp: new Buckets(20, 3000, now),        // 20 at once, then one every 3 s (the game asks once a course, then after each new best)
  };
}

/** expands an IPv6 address into its eight groups (null when it is not one); an IPv4-mapped address gives its IPv4 form as `v4` */
function v6groups(ip: string): { g: string[]; v4?: string } | null {
  if (!ip.includes(':')) return null;
  let s = ip.split('%')[0].toLowerCase();
  const m4 = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (m4) {
    if (/^(0*:)*:?(ffff:)$/.test(m4[1]) || m4[1] === '::ffff:') return { g: [], v4: m4[2] };
    const p = m4[2].split('.').map(Number);
    s = m4[1] + ((p[0] << 8) | p[1]).toString(16) + ':' + ((p[2] << 8) | p[3]).toString(16);
  }
  const [a, b] = s.split('::');
  const head = a ? a.split(':') : [], tail = b !== undefined && b ? b.split(':') : [];
  const fill = b !== undefined ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : [];
  const g = [...head, ...fill, ...tail].map((x) => x.replace(/^0+(?=.)/, ''));
  return g.length === 8 ? { g } : null;
}

/** the key an address is counted under: an IPv4 address itself, an IPv6 address its /64 (one subscriber gets a whole /64) */
export function ipKey(ip: string | undefined): string {
  if (!ip) return '?';
  const v = v6groups(ip);
  if (!v) return ip;
  if (v.v4) return v.v4;
  return v.g.slice(0, 4).join(':') + '::/64';
}

/** a coarser key, for reports: an IPv4 address's /24, an IPv6 address's /64 */
export function ipPrefix(ip: string | undefined): string {
  const k = ipKey(ip);
  const m = k.match(/^(\d+\.\d+\.\d+)\.\d+$/);
  return m ? m[1] + '.0/24' : k;
}
