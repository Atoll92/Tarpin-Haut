/* ------------------------------------------------------------------ « Feu de garrigue » : an experimental mission (4 December 2026)
   The owner: « des missions pompiers où on tire des grenades extincteur (cannon actuel) sur un feu qui se propage, avec calcul de l'aire
   consommée ». A wildfire in a nature district of the calanques (52-nature.js), fought from the drone with the cannon, which drops water
   capsules for the time of the exercise; the tank is refilled by skimming the sea. In the interface it is an « exercice », the weapon is
   « larguer une capsule d'eau », the large figure is what was saved (the commercial review, given the real fires round Marseille): no
   real fire's place or date, no real service, no house shown burning, nothing burnt left once the exercise is over.
   - The fire is a cellular automaton on a grid of FEUG.K ground cells a side (6 m): fuel from what is really there (the garrigue cushions of
     nature.bin, the pack's LiDAR trees as pines; bare rock, roads, sea and houses do not burn), spread from a burning cell to its eight
     neighbours with a probability that follows the scenario's wind (direction and strength fixed by the scenario), the slope (uphill
     faster) and the fuel, and embers that jump ahead in a strong wind. Only the burning cells are visited, FEUG.TICK seconds of fire a
     step, inside a time budget; everything random comes from a seeded generator, so a scenario plays the same every time.
   - A second copy of the same fire with nobody fighting it (the « shadow ») runs ahead in the background, a millisecond a frame: what it
     burns by the end of the scenario is what the pilot is measured against (« 12,4 ha sauvés sur 15,0 »).
   - Areas are REAL hectares: a cell is (cg × K × S)² square metres of the real ground (36 m²), whatever the 1:4 scale of the city.
   - Looks: flames as one instanced mesh of noise-cut cards on the burning cells round the camera, soft discs of light round them, a few
     large smoke puffs whose flight is computed in the shader (leaning with the wind), embers, the burnt ground as pieces of mesh laid on
     the ground mesh's own vertices with one small data texture (burnt, heat, wet), cushions and trees of burnt cells tinted black. No
     light is added (it would recompile every program), no pack texture is touched.
   Costs nothing unless an exercise is on: feugFrame returns at once, nothing is built, fetched or listened to before feugOpen.
   Top-level names start with feug / FEUG (« feu » and « FEU » alone are the bonfire of La Plaine, 16-fete.js). */
const FEUG = {
  K: 4, TICK: 0.25,                                        // fine ground cells a fire cell; seconds of fire a step
  R0: 0.02, C1: 2.4, C2: 2.4, SLOPE: 1.5,                  // spread: rate a second to a neighbour without wind on flat ground; wind (in the mistral: head ×11, flank ×1, back ×0.09); slope (30° uphill ×2.4)
  BURN: [13, 22], PINE: 16,                                // seconds a cell burns: base, more with fuel, more under pines
  SPOT: 0.0008, SPOT_V: 0.55, SPOT_D: [4, 16],             // embers: chance a second for a dense burning cell, from which wind, how far (cells)
  WET: 45, EXT_R: 15,                                      // a water capsule: seconds a wetted cell resists, radius in real metres
  TANK: 12, CD: 0.22, FILL: 2.4, SKIM: 9, KICK: 7,         // capsules a tank, seconds between two, seconds to fill, metres above the sea to scoop, forward speed given to a capsule
  LOSE: 3, NEAR: 8,                                        // houses the fire comes up against that end the exercise; cells within which a house is threatened
  CH: 64, FL_R: 190, SMOKE_P: 30, EMBERS: 220, GLOW: 90, COOL: 110,
  FLAMES: { ultra: 1500, high: 1100, medium: 600, low: 300 },      // flame cards drawn at most, by image quality (the perf review's caps)
  SMOKE: { ultra: 96, high: 64, medium: 48, low: 40 },             // smoke puffs: few and large (the fill of transparent pixels is what costs)
  PUFF_W: { ultra: 90, high: 70, medium: 50, low: 36 },            // a puff's width at most, in units (it grew to about 100 across), and its share of the screen's height at most:
  PUFF_SCR: { ultra: 1.4, high: 1.0, medium: 0.7, low: 0.45 },     // the perf review: transparent pixels with four noises each, on weak cards (« basse » also uses one noise instead of four)
  LOW: { embers: 90, glow: 40, sim: 0.5, shadow: 0.6 },    // in « basse »: embers and glows drawn, ms a frame for the fire and for the unfought copy
  SIM_MS: 0.8, SHADOW_MS: 1, TEX_S: 0.5,                   // ms a frame for the fire, for the unfought copy; seconds between two sends of the burnt-ground picture (only the rows and columns that changed)
  BUILD_MS: 6,                                             // ms a frame for the opening (grid, the fire's first minute, the picture) behind the fade from black
  NOTE: 'Exercice de fiction : aucun service réel n\'est représenté. En vrai : un drone près d\'un feu empêche les avions de larguer. Ne volez jamais près d\'un incendie. Feu ou fumée : 18 ou 112.',
  PARC: 'Dans le jeu seulement : en vrai, les drones sont interdits dans le cœur du Parc national des Calanques.',
  SCEN: [      // vent: where the wind blows to (x east, z south); force: its strength on the ambiances' scale (the mistral is 1), fixed here so that a scenario plays the same whatever the sky does
    { id: 'goudes', nom: 'Exercice mistral', lieu: 'au-dessus des Goudes', txt: 'Le mistral pousse le feu vers le village : coupe-lui la route.', ciel: 'mistral', vent: [0.25, 0.97], force: 1, feu: [[-574, 2162]], depart: [-599, 2189], dur: 420, avance: 45, seed: 13008 },
    { id: 'callelongue', nom: 'Exercice du soir', lieu: 'vallon de Callelongue', txt: 'Heure dorée, petit vent de terre : le feu descend vers les cabanons.', ciel: 'doree', vent: [-0.6, 0.8], force: 0.3, feu: [[-366, 2306]], depart: [-409, 2289], dur: 480, avance: 60, seed: 13009 },
    { id: 'nuit', nom: 'Exercice de nuit', lieu: 'pentes de Marseilleveyre', txt: 'Deux départs dans la nuit, presque sans vent : le feu monte les pentes.', ciel: 'nuit', vent: [0.2, -0.98], force: 0.2, feu: [[-340, 2385], [-300, 2440]], depart: [-385, 2428], dur: 480, avance: 60, seed: 13010 },
  ],
};
const feug = { on: false, busy: false, over: '', pend: false, sc: null, g: null, sim: null, shadow: null, col: null, off: null, set: null, did: '', prev: null, w0: null, acc: 0, tank: 0, cd: 0, shots: 0, hits: 0, fill: 0, fillT: 0, dryT: 0, hudT: 0, visT: 0, texT: 0, vegT: 0, liveT: 0, near: 1e9, uT: 0, msgT: 0, parcT: 0, front: 0, nFlames: 0,
  grp: null, mats: null, flames: null, glow: null, smoke: null, embers: null, ring: null, rings: null, tex: null, chunks: null, chunkIx: null, trees: null, treeSave: null, dirtyMesh: null, tileV: null, cool: null, wetL: null, dr: [1e9, 1e9, -1, -1], snd: null, onKey: null, build: null, keep: null, chunkCache: null, stats: { sim: 0, vis: 0, shadow: 0, n: 0 } };
const feugDX = [1, 1, 0, -1, -1, -1, 0, 1], feugDZ = [0, 1, 1, 1, 0, -1, -1, -1], feugV = new V3(), feugV2 = new V3(), feugC = new THREE.Color();
const feugHa = (cells, g) => cells * g.area / 10000;
const feugFr = (v, d = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const feugHash = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/* ---- the static grid: what each cell is, how high, how much fuel, which house is near. A generator: B.until (performance.now() ms) is
   the end of the current slice, it yields when that is past (feugBuild steps it behind the fade); B null runs it at once (feugGrid) */
const feugLate = (B) => B && performance.now() > B.until;
function feugGrid(col, D, set) { const it = feugGridGen(col, D, set, null); let r; while (!(r = it.next()).done); return r.value; }
function* feugGridGen(col, D, set, B) {
  const K = FEUG.K, n = col.n, m = Math.floor(n / K), N = m * m, S = col.S, Hd = D.head, cs = col.cg * K, x0 = -col.hg, gnd = col.gnd, ids = col.ids;
  const H = new Float32Array(N), fuel = new Uint8Array(N), kind = new Uint8Array(N), pine = new Uint8Array(N), cnt = new Uint8Array(N), hid = new Uint16Array(N), seaY = (0.6 - Hd.alt0) / S;      // kind: 0 rock, 1 garrigue, 2 pines, 3 road, 4 sea, 5 house
  const houseOf = new Map(); let nh = 0;
  for (let r = 0; r < m; r++) { if ((r & 3) === 3 && feugLate(B)) yield;
    for (let c = 0; c < m; c++) {
      let s = 0, b = 0; for (let v = 0; v < K; v++) { const o = (r * K + v) * n + c * K; for (let u = 0; u < K; u++) { s += gnd[o + u]; if (!b && ids[o + u]) b = ids[o + u]; } }
      const i = r * m + c; H[i] = s / (K * K);
      if (b) { let h = houseOf.get(b); if (!h) houseOf.set(b, h = ++nh); hid[i] = h; kind[i] = 5; } else if (H[i] < seaY) kind[i] = 4; } }
  const cell = (x, z) => { const c = Math.floor((x - x0) / cs), r = Math.floor((z - x0) / cs); return c < 1 || r < 1 || c >= m - 1 || r >= m - 1 ? -1 : r * m + c; };
  if (set) { const dv = set.dv; for (let i = 0; i < set.N; i++) { if ((i & 8191) === 8191 && feugLate(B)) yield; const j = cell(dv.getInt16(i * 8, true) / 10 / S, dv.getInt16(i * 8 + 2, true) / 10 / S); if (j >= 0 && cnt[j] < 255) { cnt[j]++; if (dv.getUint8(i * 8 + 7) === 1) pine[j] = 1; } } }
  const T = D.trees || []; for (let i = 0; i + 7 < T.length; i += 8) { const j = cell(T[i] / S, -T[i + 1] / S); if (j >= 0 && T[i + 3] >= 3) pine[j] = Math.min(3, pine[j] + 1); }      // the pack's LiDAR trees: pines here
  if (feugLate(B)) yield;
  for (const rd of Hd.roads || []) for (let k = 0; k + 1 < rd.pts.length; k++) {                                // roads: every cell whose centre is within 0.8 cell of the line
    const a = rd.pts[k], b = rd.pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), st = Math.max(1, Math.ceil(L / (cs * 0.5)));
    for (let t = 0; t <= st; t++) { const x = a[0] + (b[0] - a[0]) * t / st, z = a[1] + (b[1] - a[1]) * t / st, c0 = Math.floor((x - x0) / cs), r0 = Math.floor((z - x0) / cs);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= m || r >= m) continue; const i = r * m + c; if (kind[i] === 0 && Math.hypot(x0 + (c + 0.5) * cs - x, x0 + (r + 0.5) * cs - z) < 0.8 * cs) kind[i] = 3; } }
  }
  let burnable = 0, land = 0; if (feugLate(B)) yield;
  for (let r = 1; r < m - 1; r++) { if ((r & 7) === 7 && feugLate(B)) yield;
    for (let c = 1; c < m - 1; c++) { const i = r * m + c; if (kind[i] !== 4) land++; if (kind[i]) continue;
      let nb = 0; for (let d = 0; d < 8; d++) nb += Math.min(3, cnt[i + feugDX[d] + feugDZ[d] * m]);
      const f = clamp(0.3 * Math.min(3, cnt[i]) + 0.55 * nb / 8 + 0.4 * pine[i], 0, 1);
      if (f >= 0.13) { fuel[i] = Math.round(40 + 215 * f); kind[i] = pine[i] ? 2 : 1; burnable++; } } }
  // houses: the nearest one within FEUG.NEAR cells of each cell, and how far (rings grown from the houses' own cells)
  const near = new Uint16Array(N), nd = new Uint8Array(N).fill(255); let front = [];
  for (let i = 0; i < N; i++) if (hid[i]) { near[i] = hid[i]; nd[i] = 0; front.push(i); }
  for (let d = 1; d <= FEUG.NEAR && front.length; d++) { if (feugLate(B)) yield; const next = []; for (const i of front) { const c = i % m, r = (i / m) | 0; if (c < 1 || r < 1 || c >= m - 1 || r >= m - 1) continue;
    for (let q = 0; q < 8; q++) { const j = i + feugDX[q] + feugDZ[q] * m; if (nd[j] === 255) { nd[j] = d; near[j] = near[i]; next.push(j); } } } front = next; }
  return { m, N, S, cs, x0, H, fuel, kind, pine, near, nd, nh, seaY, area: (cs * S) * (cs * S), burnable, land, cell };
}
/* the nearest cell with a good deal of fuel round a point (local units), for an ignition */
function feugFind(g, x, z) {
  const c0 = Math.floor((x - g.x0) / g.cs), r0 = Math.floor((z - g.x0) / g.cs); let best = -1, bd = 1e9;
  for (let dr = -30; dr <= 30; dr++) for (let dc = -30; dc <= 30; dc++) { const c = c0 + dc, r = r0 + dr; if (c < 2 || r < 2 || c >= g.m - 2 || r >= g.m - 2) continue; const i = r * g.m + c; if (g.fuel[i] < 110) continue;
    let k = 0; for (let q = 0; q < 8; q++) if (g.fuel[i + feugDX[q] + feugDZ[q] * g.m]) k++; if (k < 6) continue;                 // in the middle of vegetation, not on a lone bush
    const d = dr * dr + dc * dc; if (d < bd) { bd = d; best = i; } }
  return best;
}

/* ---- one fire: the pilot's (live: its events feed the picture) or the shadow's */
function feugSim(g, seed, live) {
  return { g, live, st: new Uint8Array(g.N), end: new Uint16Array(g.N), wet: new Uint16Array(g.N), burn: new Int32Array(2048), nb: 0, tick: 0, burnt: 0, doused: 0, k: -1, n0: 0, s: (seed >>> 0) || 1, wf: new Float64Array(8), wx: 0, wz: 1, V: 0,
    hs: new Uint8Array(g.nh + 1), touched: 0, threat: 0, spots: 0, ev: live ? [] : null, evOut: live ? [] : null, hist: null, histT: null, done: false };          // st: 0 unburnt, 1 burning, 2 burnt out, 3 put out
}
function feugRnd(s) { let t = (s.s = (s.s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function feugIgnite(s, j) {
  const g = s.g, f = g.fuel[j] / 255; s.st[j] = 1;
  s.end[j] = Math.min(65535, s.tick + Math.max(4, Math.round((FEUG.BURN[0] + FEUG.BURN[1] * f + (g.pine[j] ? FEUG.PINE : 0)) * (0.8 + 0.4 * feugRnd(s)) / FEUG.TICK)));
  if (s.nb === s.burn.length) { const b = new Int32Array(s.nb * 2); b.set(s.burn); s.burn = b; }
  s.burn[s.nb++] = j; s.burnt++;
  const h = g.near[j]; if (h) { const lvl = g.nd[j] <= 1 ? 2 : 1; if (s.hs[h] < lvl) { if (!s.hs[h]) s.threat++; if (lvl === 2) s.touched++; s.hs[h] = lvl; } }
  if (s.ev) s.ev.push(j);
}
/* one step of FEUG.TICK seconds, in pieces: returns false when the time is up before the end (the next call goes on) */
function feugTick(s, wx, wz, V, until) {
  const g = s.g, m = g.m, st = s.st, fuel = g.fuel, H = g.H, B = s.burn;
  if (s.k < 0) { s.tick++; s.k = 0; s.n0 = s.nb; s.wx = wx; s.wz = wz; s.V = V;
    for (let d = 0; d < 8; d++) { const L = d & 1 ? Math.SQRT1_2 : 1, cos = (feugDX[d] * wx + feugDZ[d] * wz) * L; s.wf[d] = FEUG.R0 * FEUG.TICK * L * Math.exp(V * (FEUG.C1 + FEUG.C2 * (cos - 1))); } }
  const tick = s.tick, wf = s.wf, spot = s.V > FEUG.SPOT_V ? FEUG.SPOT * FEUG.TICK * (s.V - 0.35) : 0, ics = 1 / g.cs;
  for (; s.k < s.n0; s.k++) {
    if ((s.k & 31) === 31 && performance.now() > until) return false;
    const i = B[s.k]; if (st[i] !== 1) continue;
    if (tick >= s.end[i]) { st[i] = 2; if (s.evOut) s.evOut.push(i); continue; }
    const hi = H[i];
    for (let d = 0; d < 8; d++) { const j = i + feugDX[d] + feugDZ[d] * m; if (st[j] || !fuel[j] || s.wet[j] > tick) continue;
      const tan = clamp((H[j] - hi) * ics * (d & 1 ? Math.SQRT1_2 : 1), -1, 1), p = wf[d] * (0.3 + 0.7 * fuel[j] / 255) * Math.exp(FEUG.SLOPE * tan);
      if (feugRnd(s) < p) feugIgnite(s, j); }
    if (spot && fuel[i] > 150 && feugRnd(s) < spot) {                     // an ember carried downwind
      const dd = FEUG.SPOT_D[0] + feugRnd(s) * (FEUG.SPOT_D[1] - FEUG.SPOT_D[0]) * s.V, lat = (feugRnd(s) - 0.5) * 0.4 * dd, c = Math.round(i % m + s.wx * dd - s.wz * lat), r = Math.round(((i / m) | 0) + s.wz * dd + s.wx * lat);
      if (c > 1 && r > 1 && c < m - 2 && r < m - 2) { const j = r * m + c; if (!st[j] && fuel[j] > 90 && s.wet[j] <= tick && feugRnd(s) < 0.55) { feugIgnite(s, j); s.spots++; } } }
  }
  let w = 0; for (let k = 0; k < s.nb; k++) { const i = B[k]; if (st[i] === 1) B[w++] = i; } s.nb = w; s.k = -1;
  return true;
}
/* a grenade: burning cells within R (units, local axes) are put out, unburnt ones are wet for a while */
function feugDouse(s, x, z, R) {
  const g = s.g, m = g.m, cs = g.cs, c0 = Math.max(1, Math.floor((x - R - g.x0) / cs)), c1 = Math.min(m - 2, Math.floor((x + R - g.x0) / cs)), r0 = Math.max(1, Math.floor((z - R - g.x0) / cs)), r1 = Math.min(m - 2, Math.floor((z + R - g.x0) / cs));
  let out = 0, wet = 0; const until = Math.min(65535, s.tick + Math.round(FEUG.WET / FEUG.TICK));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const dx = g.x0 + (c + 0.5) * cs - x, dz = g.x0 + (r + 0.5) * cs - z; if (dx * dx + dz * dz > R * R) continue; const j = r * m + c;
    if (s.st[j] === 1) { s.st[j] = 3; s.doused++; out++; if (s.live) feugSeeOut(j, true, s.tick); }
    else if (!s.st[j] && g.fuel[j]) { s.wet[j] = until; wet++; if (s.live) feugSeeWet(j, until); } }
  return { out, wet };
}
function feugFront(s) { const g = s.g, m = g.m; let n = 0; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] !== 1) continue; for (let d = 0; d < 8; d++) { const j = i + feugDX[d] + feugDZ[d] * m; if (!s.st[j] && g.fuel[j]) { n++; break; } } } return n * g.cs * g.S; }      // metres of burning edge next to something left to burn

/* ---- the picture */
const FEUG_NOISE = 'float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y); } float fb(vec2 p){ return fn(p) * 0.55 + fn(p * 2.13 + 7.1) * 0.3 + fn(p * 4.31 - 3.7) * 0.15; }';
function feugMats() {
  if (feug.mats) return feug.mats;
  const U = { uTime: { value: 0 }, uWind: { value: new V3(0, 0, 1) }, uV: { value: 0 }, uNight: amb.uni.uNight };
  // flames: cards that face the camera round the vertical (and lie back towards it when seen from above), cut out by a noise that climbs; half additive, so a line of them adds up to a glowing wall
  const flame = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uWind: U.uWind, uV: U.uV, uNight: U.uNight, uGain: { value: 1.0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 iPos; attribute vec2 iDat; uniform float uTime, uV; uniform vec3 uWind; varying vec2 vUv; varying vec2 vK;
      void main(){ vec3 c = (modelMatrix * vec4(iPos, 1.0)).xyz, tc = cameraPosition - c; float d = length(tc); vec3 vd = tc / max(d, 1e-4), rt = normalize(vec3(vd.z, 0.0, -vd.x) + vec3(1e-5, 0.0, 0.0));
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), up = normalize(mix(vec3(0.0, 1.0, 0.0), cu, 0.85 * smoothstep(0.55, 0.95, abs(vd.y))));
        float h = min(iDat.x * (1.0 + 0.7 * smoothstep(50.0, 220.0, d)), d * 0.5), y = position.y, sway = sin(uTime * 2.7 + iDat.y * 40.0) * 0.06;      // a little taller far away (or the front is a hairline), never more than half the distance on screen
        vec3 p = c + rt * position.x * h * 1.2 + up * y * h; p.xz += (uWind.xz * (0.1 + 0.34 * uV) + sway) * h * y * y;
        vUv = vec2(position.x + 0.5, y); vK = vec2(iDat.y, smoothstep(0.3, 1.3, d / max(h, 1e-3))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,      // vK.y: a flame the camera flies through fades instead of filling the screen
    fragmentShader: `uniform float uTime, uGain, uNight; varying vec2 vUv; varying vec2 vK; ${FEUG_NOISE}
      void main(){ float s = vK.x, t = uTime * (1.25 + fract(s * 7.0) * 0.5); vec2 p = vec2(vUv.x - 0.5, vUv.y);
        float n1 = fb(vec2(p.x * 3.0 + s * 31.0, p.y * 2.2 - t * 1.7)), n2 = fn(vec2(p.x * 8.0 - s * 17.0, p.y * 5.0 - t * 3.3)), n3 = fn(vec2(p.x * 5.5 + s * 9.0 + (n1 - 0.5) * 1.2, t * 0.9 + s * 3.0));
        float x = p.x + (n1 - 0.5) * 0.5 * p.y + (n2 - 0.5) * 0.12, w = 0.43 * pow(1.0 - p.y * 0.9, 0.6) + 0.03, body = 1.0 - abs(x) / w, top = 0.35 + 0.65 * n3;      // top: how high the tongue at this x licks
        float f = body * 1.2 - p.y * (0.2 + 1.1 * n1) - smoothstep(top * 0.45, top, p.y) * 1.3 + (n2 - 0.5) * 0.7 * p.y, a = smoothstep(0.0, 0.5, f) * smoothstep(0.0, 0.05, p.y) * vK.y; if (a < 0.012) discard;
        vec3 col = mix(vec3(0.62, 0.05, 0.01), vec3(1.0, 0.3, 0.02), smoothstep(0.05, 0.5, f)); col = mix(col, vec3(1.0, 0.62, 0.12), smoothstep(0.45, 0.95, f)); col = mix(col, vec3(1.0, 0.88, 0.5), smoothstep(0.95, 1.4, f) * (1.0 - p.y));
        col *= 0.72 + 0.56 * n2;      // darker and brighter licks inside the flame
        gl_FragColor = vec4(col * uGain * (1.0 + 1.2 * uNight) * a, a * 0.78); }` });
  // the light of the fire in the air round it: soft additive discs, faint by day, a halo at night
  const glow = new THREE.ShaderMaterial({ uniforms: { uNight: U.uNight, uTime: U.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 iG; uniform float uTime; varying vec2 vUv; varying float vF; void main(){ vec4 mv = viewMatrix * modelMatrix * vec4(iG.xyz, 1.0); float fl = 0.85 + 0.15 * sin(uTime * 7.0 + iG.x * 3.1 + iG.z * 1.7); mv.xy += position.xy * iG.w * fl; vUv = position.xy * 2.0; vF = fl * smoothstep(0.4, 1.6, -mv.z / max(iG.w, 1e-3)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform float uNight; varying vec2 vUv; varying float vF; void main(){ float a = pow(max(0.0, 1.0 - length(vUv)), 2.2) * vF; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.4, 0.09) * (0.07 + 0.5 * uNight), a); }' });
  // smoke: a few large puffs whose whole flight is in the vertex shader (age from the time, rise, lean with the wind, growth), eaten by a noise, dark and brown near the fire, pale higher up, lit from underneath at night
  // its size is capped per image quality (FEUG.PUFF_W in units, FEUG.PUFF_SCR as a share of the screen's height), and in « basse » it is cut by one noise, not four (uLite)
  const smoke = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uWind: U.uWind, uV: U.uV, uNight: U.uNight, uP: { value: FEUG.SMOKE_P }, uMaxW: { value: FEUG.PUFF_W.high }, uScr: { value: FEUG.PUFF_SCR.high }, uLite: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 iO; attribute vec4 iD; uniform float uTime, uP, uV, uMaxW, uScr; uniform vec3 uWind; varying vec2 vUv; varying vec4 vK;
      void main(){ float a = fract(uTime / uP + iD.x), age = a * uP, sd = iD.y; vec3 c = (modelMatrix * vec4(iO, 1.0)).xyz;
        c.y += (26.0 * (1.0 - exp(-age / 11.0)) * (1.0 - 0.55 * uV) + age * 0.4) * (0.75 + 0.5 * sd);
        c.xz += uWind.xz * (0.5 + uV * 3.0) * age * (0.8 + 0.4 * fract(sd * 5.3)) + vec2(sin(sd * 50.0 + age * 0.21), cos(sd * 31.0 + age * 0.17)) * age * 0.09;
        float sw = min((3.5 + age * 1.15) * (0.75 + 0.5 * fract(sd * 9.1)) * iD.w, uMaxW), rot = sd * 6.283 + age * 0.06 * (fract(sd * 3.7) - 0.5), cr = cos(rot), sr = sin(rot);
        vec4 mv = viewMatrix * vec4(c, 1.0); float size = min(sw, uScr * 2.0 * max(-mv.z, 0.0) / projectionMatrix[1][1]);      // never taller than uScr of the screen
        vec2 q = vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr); mv.xy += q * size;
        vUv = position.xy + 0.5; vK = vec4(a, sd, smoothstep(0.0, 0.04, a) * pow(1.0 - a, 1.2) * iD.z * (0.18 + 0.82 * smoothstep(0.3, 1.1, -mv.z / sw)), q.y + 0.5); gl_Position = projectionMatrix * mv; }`,      // a puff the camera is in thins out: a haze, not a wall
    fragmentShader: `uniform float uTime, uNight, uLite; varying vec2 vUv; varying vec4 vK; ${FEUG_NOISE}
      void main(){ float r = length(vUv - 0.5) * 2.0, n, n2; vec2 p = vUv * 2.6 + vK.y * 40.0 + vec2(0.0, -uTime * 0.04);
        if (uLite > 0.5) { n = fn(p); n2 = 0.5; } else { n = fb(p); n2 = fn(vUv * 6.5 - vK.y * 13.0 + uTime * 0.03); }
        float dens = smoothstep(1.0, 0.2, r + (n - 0.5) * (0.9 + 0.7 * vK.x) + (n2 - 0.5) * 0.3), al = vK.z * dens * (0.96 - 0.2 * uNight); if (al < 0.004) discard;
        float young = 1.0 - smoothstep(0.05, 0.6, vK.x); vec3 col = mix(vec3(0.4, 0.385, 0.37), vec3(0.075, 0.06, 0.05), young) * (0.55 + 0.55 * vK.w + (n - 0.5) * 0.6) * (1.0 - 0.88 * uNight);
        col += vec3(1.0, 0.34, 0.06) * (1.0 - smoothstep(0.0, 0.13, vK.x)) * (1.0 - vK.w) * (0.25 + 1.3 * uNight) * dens;
        gl_FragColor = vec4(col, al); }` });
  const ember = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uWind: U.uWind, uV: U.uV, uNight: U.uNight, uPx: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 iD; uniform float uTime, uV, uPx; uniform vec3 uWind; varying float vA;
      void main(){ float a = fract(uTime / 3.6 + iD.x), age = a * 3.6; vec3 c = (modelMatrix * vec4(position, 1.0)).xyz; c.y += (0.5 + iD.y * 2.4) * age; c.xz += uWind.xz * (0.4 + uV * 3.0) * age * (0.5 + iD.y) + vec2(sin(iD.y * 70.0 + age * 3.0), cos(iD.y * 43.0 + age * 2.3)) * 0.35 * a;
        vec4 mv = viewMatrix * vec4(c, 1.0); vA = (1.0 - a) * smoothstep(0.0, 0.08, a) * step(0.001, iD.x + iD.y); gl_PointSize = clamp(uPx * (0.05 + 0.07 * iD.y) / max(0.3, -mv.z), 1.0, 9.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.5, 0.12) * 2.6 * (0.4 + uNight), vA * (1.0 - r)); }` });
  // the burnt ground: laid on the ground mesh's own vertices; char and ash, embers that glow under the flames and for a while after, a darker wet tint where water fell
  const ground = new THREE.ShaderMaterial({ uniforms: { uMap: { value: null }, uTime: U.uTime, uNight: U.uNight, uOrg: { value: new THREE.Vector3(0, 0, 1) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'uniform vec3 uOrg; varying vec2 vUv; varying vec2 vW; void main(){ vUv = (position.xz - uOrg.xy) * uOrg.z; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uNight; varying vec2 vUv; varying vec2 vW; ${FEUG_NOISE}
      void main(){ vec4 t = texture2D(uMap, vUv); float n = fn(vW * 1.1) * 0.6 + fn(vW * 3.7) * 0.4, b = smoothstep(0.28, 0.6, t.r + (n - 0.5) * 0.5), wet = t.b * (1.0 - b) * 0.42, al = max(b * 0.94, wet); if (al < 0.01) discard;
        vec3 col = mix(vec3(0.02, 0.018, 0.016), vec3(0.085, 0.08, 0.075), fn(vW * 0.45 + 9.0) * n); col = mix(col, vec3(0.17, 0.165, 0.16), smoothstep(0.72, 0.95, fn(vW * 2.3 + 3.0)) * 0.55); col = mix(vec3(0.05, 0.075, 0.11), col, b / max(b + wet, 0.001));
        vec2 r = vec2(vW.x * 0.8 + vW.y * 0.6, vW.y * 0.8 - vW.x * 0.6); float e = fb(r * 1.7 + vec2(uTime * 0.11, -uTime * 0.07)) * fb(r * 3.1 - vec2(uTime * 0.09, uTime * 0.05)) * 1.6; col += vec3(1.0, 0.3, 0.04) * t.g * t.g * b * (0.08 + e * e * 5.0) * (0.4 + 0.9 * uNight);
        gl_FragColor = vec4(col, al); }` });
  const shell = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x2f7fd0, emissiveIntensity: 0.9, roughness: 0.25 });      // a water capsule
  const ring = new THREE.MeshBasicMaterial({ color: 0x9fe1ff, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const hit = []; for (let k = 0; k < 5; k++) hit.push(new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, depthTest: false }));
  return (feug.mats = { U, flame, glow, smoke, ember, ground, shell, ring, hit });
}
/* the exercise's objects, not yet in the scene (feugBuild adds the group once its programs are compiled). A generator (the walk over the city's
   instanced trees yields). What an exercise left in F.keep (« Recommencer », another scenario at once, in the same district) is taken again:
   the grid's geometries, the burnt-ground picture, the pieces of ground already made, the trees by cell; the materials stay in feug.mats */
function* feugSceneGen(B, K) {
  const F = feug, M = feugMats(), g = F.g, grp = new THREE.Group(); grp.name = 'feu-de-garrigue'; grp.position.copy(F.off); grp.updateMatrixWorld(true);
  const quad = (y0) => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, y0, 0, 0.5, y0, 0, 0.5, y0 + 1, 0, -0.5, y0 + 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); return q; };
  const dyn = (arr, n) => { const a = new THREE.InstancedBufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const P = K && K.parts, R = FEUG.EXT_R / g.S;
  const fg = P ? P.fg : quad(0); if (!P) { fg.setAttribute('iPos', dyn(new Float32Array(FEUG.FLAMES.ultra * 3), 3)); fg.setAttribute('iDat', dyn(new Float32Array(FEUG.FLAMES.ultra * 2), 2)); } fg.instanceCount = 0;
  F.flames = new THREE.Mesh(fg, M.flame); F.flames.renderOrder = 8;
  const gg = P ? P.gg : quad(-0.5); if (!P) gg.setAttribute('iG', dyn(new Float32Array(FEUG.GLOW * 4), 4)); gg.instanceCount = 0;
  F.glow = new THREE.Mesh(gg, M.glow); F.glow.renderOrder = 7;
  const sg = P ? P.sg : quad(-0.5); if (!P) { sg.setAttribute('iO', dyn(new Float32Array(FEUG.SMOKE.ultra * 3), 3)); sg.setAttribute('iD', dyn(new Float32Array(FEUG.SMOKE.ultra * 4), 4)); } sg.instanceCount = 0;
  F.smoke = new THREE.Mesh(sg, M.smoke); F.smoke.renderOrder = 9; F.smokeCyc = new Int32Array(FEUG.SMOKE.ultra).fill(-1); F.smokeN = 0;
  let eg = P && P.eg; if (!eg) { eg = new THREE.BufferGeometry(); const ep = new THREE.BufferAttribute(new Float32Array(FEUG.EMBERS * 3), 3), ed = new Float32Array(FEUG.EMBERS * 2); ep.setUsage(THREE.DynamicDrawUsage); eg.setAttribute('position', ep); eg.setAttribute('iD', new THREE.BufferAttribute(ed, 2)); } eg.setDrawRange(0, FEUG.EMBERS);
  F.embers = new THREE.Points(eg, M.ember); F.embers.renderOrder = 10; F.emberCyc = new Int32Array(FEUG.EMBERS).fill(-1); F.emberN = 0;
  const rg = P ? P.rg : new THREE.RingGeometry(R * 0.955, R, 56); F.ring = new THREE.Mesh(rg, M.ring); F.ring.rotation.x = -Math.PI / 2; F.ring.renderOrder = 20; F.ring.visible = false;
  F.rings = M.hit.map((mat) => { const o = new THREE.Mesh(rg, mat); o.rotation.x = -Math.PI / 2; o.renderOrder = 3; o.visible = false; o.userData.t = 9; o.userData.noAO = true; grp.add(o); return o; });      // a ring that spreads where a capsule fell
  F.dummy = new THREE.Mesh(shellGeo, M.shell); F.dummy.scale.setScalar(1e-4); F.dummy.frustumCulled = false; grp.add(F.dummy);      // so that the capsule's program is compiled with the rest, not at the first drop
  for (const o of [F.flames, F.glow, F.smoke, F.embers, F.ring]) { o.frustumCulled = false; o.userData.noAO = true; o.matrixAutoUpdate = o === F.ring; grp.add(o); } grp.updateMatrixWorld(true);
  if (K && K.tex && K.tex.image.width === g.m) { F.tex = K.tex; F.tex.image.data.fill(0); K.tex = null; } else F.tex = new THREE.DataTexture(new Uint8Array(g.N * 4), g.m, g.m, THREE.RGBAFormat);
  F.tex.magFilter = F.tex.minFilter = THREE.LinearFilter; F.tex.generateMipmaps = false; F.tex.needsUpdate = true; F.dr = [1e9, 1e9, -1, -1]; M.ground.uniforms.uMap.value = F.tex; M.ground.uniforms.uOrg.value.set(g.x0, g.x0, 1 / (g.m * g.cs));
  F.chunks = new Map(); F.chunkCache = (K && K.chunkGeo) || new Map(); F.cool = []; F.wetL = []; F.tileV = new Map(); F.dirtyMesh = new Set(); F.treeSave = [];
  if (P && P.chunkIx) F.chunkIx = P.chunkIx;
  else { const Q = FEUG.CH * 2, nv = Q + 1, I = new Uint16Array(Q * Q * 6); let w = 0;      // one index for every chunk: the ground mesh's own diagonal (07-city.js)
    for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) { const a = v * nv + u; I[w++] = a; I[w++] = a + nv; I[w++] = a + 1; I[w++] = a + 1; I[w++] = a + nv; I[w++] = a + nv + 1; } F.chunkIx = new THREE.BufferAttribute(I, 1); }
  F.grp = grp;      // from here on feugStop frees all of it
  // the pack's trees (and whatever else is instanced with a colour) by fire cell, to blacken them when their cell burns
  if (K && K.trees) { F.trees = K.trees; return; }
  const trees = new Map(); F.trees = trees;
  for (const t of city.tiers || []) { const o = t.o; if (!o || !o.isInstancedMesh || !o.instanceColor) continue; const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) { if ((i & 2047) === 2047 && feugLate(B)) yield; if (!a[i * 16] && !a[i * 16 + 5]) continue; const j = g.cell(a[i * 16 + 12], a[i * 16 + 14]); if (j < 0 || !g.fuel[j]) continue; let L = trees.get(j); if (!L) trees.set(j, L = []); L.push(o, i); } }
}
/* a piece of burnt ground: FEUG.CH fire cells a side, its vertices those of the ground mesh itself (one every two cells of the ground grid, at the mean of the four
   cells round it, 07-city.js), so that it lies exactly on it: a mesh of its own steps cut through the ground's facets */
function feugChunk(kc, kr) {
  const F = feug, g = F.g, col = F.col, n = col.n, gnd = col.gnd, M = n >> 1, Q = FEUG.CH * 2, k = kr * 64 + kc; if (kc < 0 || kr < 0 || F.chunks.has(k)) return;
  let geo = F.chunkCache.get(k);      // made by an exercise before in this district: the same ground
  if (geo) F.chunkCache.delete(k);
  else { const nv = Q + 1, P = new Float32Array(nv * nv * 3), st = col.cg * 2, lift = 0.25 / g.S; let p = 0;
    for (let v = 0; v < nv; v++) { const gr = clamp(kr * Q - 1 + v, 0, M - 1), z = -col.hg + (gr + 0.5) * st, o = gr * 2 * n;
      for (let u = 0; u < nv; u++) { const gc = clamp(kc * Q - 1 + u, 0, M - 1), i = o + gc * 2; P[p++] = -col.hg + (gc + 0.5) * st; P[p++] = (gnd[i] + gnd[i + 1] + gnd[i + n] + gnd[i + n + 1]) * 0.25 + lift; P[p++] = z; } }
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(F.chunkIx); geo.computeBoundingSphere(); }
  const mesh = new THREE.Mesh(geo, F.mats.ground); mesh.renderOrder = 2; mesh.matrixAutoUpdate = false; mesh.userData.noAO = true; F.grp.add(mesh); mesh.updateMatrixWorld(true); F.chunks.set(k, mesh);
}
function feugChunksFor(j) { const m = feug.g.m, c = j % m, r = (j / m) | 0, a = (c - 1) >> 6, b = (c + 2) >> 6, d = (r - 1) >> 6, e = (r + 2) >> 6; feugChunk(a, d); if (b !== a) feugChunk(b, d); if (e !== d) { feugChunk(a, e); if (b !== a) feugChunk(b, e); } }      // a cell's quads, and the half cell its edge fades over
/* a cell takes fire: black ground, glowing; its trees and its cushions go dark */
function feugSeeFire(j) {
  const F = feug, g = F.g, d = F.tex.image.data; d[j * 4] = 255; d[j * 4 + 1] = 255; d[j * 4 + 2] = 0; d[j * 4 + 3] = 255; feugDirty(j); feugChunksFor(j);
  const L = F.trees.get(j); if (L) for (let k = 0; k < L.length; k += 2) { const o = L[k], i = L[k + 1], a = o.instanceColor.array; F.treeSave.push(o, i, a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); const v = 0.035 + 0.03 * feugHash(i); a[i * 3] = v * 1.25; a[i * 3 + 1] = v; a[i * 3 + 2] = v * 0.8; F.dirtyMesh.add(o); }
  const set = F.set; if (set) { const c = j % g.m, r = (j / g.m) | 0, x = g.x0 + (c + 0.5) * g.cs, z = g.x0 + (r + 0.5) * g.cs, t = clamp(Math.floor((z + set.hg) / set.T), 0, set.nt - 1) * set.nt + clamp(Math.floor((x + set.hg) / set.T), 0, set.nt - 1); F.tileV.set(t, (F.tileV.get(t) || 0) + 1); }
}
function feugSeeOut(j, doused, tick) { const F = feug, d = F.tex.image.data; d[j * 4] = 255; d[j * 4 + 1] = doused ? 0 : 170; if (doused) d[j * 4 + 2] = 255; else F.cool.push(j, tick); feugDirty(j); }
function feugSeeWet(j, until) { const F = feug, d = F.tex.image.data; d[j * 4 + 2] = 230; d[j * 4 + 3] = 255; F.wetL.push(j, until); feugDirty(j); feugChunksFor(j); }
/* the rectangle of cells of the burnt-ground picture changed since it was last sent (F.dr: c0, r0, c1, r1) */
function feugDirty(j) { const R = feug.dr, m = feug.g.m, c = j % m, r = (j / m) | 0; if (c < R[0]) R[0] = c; if (r < R[1]) R[1] = r; if (c > R[2]) R[2] = c; if (r > R[3]) R[3] = r; }
/* the cushions of one tile of 52-nature.js, coloured again: black where their cell has burnt (the same order as natureTile) */
function feugTile(set, t, grp, plain) {
  const F = feug, g = F.g, M = natureMats(), { dv, S, start, order } = set, lite = LITE ? 2 : 1; let bush = null, crown = null, ib = 0, ip = 0;
  for (const ch of grp.children) { if (ch.geometry === M.bush) bush = ch; else if (ch.geometry === M.crown) crown = ch; }
  for (let k = start[t]; k < start[t + 1]; k++) { const i = order[k], kind = dv.getUint8(i * 8 + 7), sh = dv.getUint8(i * 8 + 6) / 255; let mesh, idx;
    if (kind === 1) { mesh = crown; idx = ip++; feugC.setRGB(0.26 + sh * 0.12, 0.33 + sh * 0.12, 0.22 + sh * 0.08); } else { if (lite > 1 && (i & 1)) continue; mesh = bush; idx = ib++; feugC.setRGB(0.07 + sh * 0.08, 0.09 + sh * 0.08, 0.06 + sh * 0.05); }
    if (!mesh) continue;
    if (!plain && g) { const j = g.cell(dv.getInt16(i * 8, true) / 10 / S, dv.getInt16(i * 8 + 2, true) / 10 / S); if (j >= 0 && F.sim.st[j]) { const v = 0.012 + 0.012 * feugHash(i); feugC.setRGB(v * 1.2, v, v * 0.85); } }
    mesh.setColorAt(idx, feugC); }
  for (const o of [bush, crown]) if (o && o.instanceColor) o.instanceColor.needsUpdate = true;
}
function feugVeg(plain) {
  const F = feug, set = F.set; if (!set || !set.live) return; let done = 0;
  for (const [t, grp] of set.live) { const v = plain ? 0 : F.tileV.get(t) || 0; if ((grp.userData.feugV || 0) === v) continue; feugTile(set, t, grp, plain); grp.userData.feugV = v; if (!plain && ++done >= 2) break; }      // a tile made again by natureFrame comes green with no mark: it is taken here too
}
/* which flames are drawn: the burning cells round the camera, thinned when there are too many; the nearest one's distance is kept for the sound; a glow every few cells, whatever the distance */
function feugFlames() {
  const F = feug, s = F.sim, g = s.g, m = g.m, geo = F.flames.geometry, P = geo.attributes.iPos.array, D = geo.attributes.iDat.array, max = FEUG.FLAMES[fx.quality] || FEUG.FLAMES.high, cx = camera.position.x - F.off.x, cz = camera.position.z - F.off.z, R2 = FEUG.FL_R * FEUG.FL_R;
  const keep = s.nb > max * 0.8 ? max * 0.8 / s.nb : 1, big = Math.min(1.9, 1 / Math.sqrt(keep)), GA = F.glow.geometry.attributes.iG, Gl = GA.array, GN = fx.quality === 'low' ? FEUG.LOW.glow : FEUG.GLOW, gs = Math.max(1, Math.ceil(s.nb / GN)); let n = 0, ng = 0, near = 1e9;
  for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] !== 1) continue; const c = i % m, r = (i / m) | 0, x = g.x0 + (c + 0.5) * g.cs, z = g.x0 + (r + 0.5) * g.cs, d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz); if (d2 < near) near = d2;
    const fl = (3 + 6 * g.fuel[i] / 255 + (g.pine[i] ? 7 : 0)) / g.S;
    if (k % gs === 0 && ng < GN) { Gl[ng * 4] = x; Gl[ng * 4 + 1] = g.H[i] + fl * 0.5; Gl[ng * 4 + 2] = z; Gl[ng * 4 + 3] = (5 + fl * 2.2) * Math.min(2.2, Math.sqrt(gs)); ng++; }
    if (d2 > R2 || n >= max) continue;
    const h1 = feugHash(i), h2 = feugHash(i + 7919), closeBy = d2 < 2500; if (!closeBy && h1 > keep) continue;
    const left = (s.end[i] - s.tick) * FEUG.TICK, hgt = fl * (0.7 + 0.6 * h2) * clamp(left / 5, 0.4, 1) * (closeBy ? 1 : big);
    P[n * 3] = x + (h1 - 0.5) * g.cs * 0.8; P[n * 3 + 1] = g.H[i] - 0.06; P[n * 3 + 2] = z + (h2 - 0.5) * g.cs * 0.8; D[n * 2] = hgt; D[n * 2 + 1] = h1; n++;
    if (closeBy && n < max) { P[n * 3] = x - (h2 - 0.5) * g.cs * 0.9; P[n * 3 + 1] = g.H[i] - 0.06; P[n * 3 + 2] = z + (h1 - 0.5) * g.cs * 0.9; D[n * 2] = hgt * 0.72; D[n * 2 + 1] = h2; n++; } }
  geo.instanceCount = n; geo.attributes.iPos.needsUpdate = true; geo.attributes.iDat.needsUpdate = true; F.glow.geometry.instanceCount = ng; GA.needsUpdate = true; F.near = Math.sqrt(near); F.nFlames = n;
}
/* smoke puffs and embers start again from a burning cell each time their cycle turns (their flight is in the shader) */
function feugPuffs() {
  const F = feug, s = F.sim, g = s.g, m = g.m, t = F.mats.U.uTime.value;
  { const q = FEUG.PUFF_W[fx.quality] ? fx.quality : 'high', u = F.mats.smoke.uniforms; u.uMaxW.value = FEUG.PUFF_W[q]; u.uScr.value = FEUG.PUFF_SCR[q]; u.uLite.value = q === 'low' ? 1 : 0; }      // the puffs' caps for this image quality
  { const geo = F.smoke.geometry, O = geo.attributes.iO.array, D = geo.attributes.iD.array, N = FEUG.SMOKE[fx.quality] || FEUG.SMOKE.high, act = clamp(s.nb / 120, 0.15, 1) * N, str = clamp(0.5 + s.nb / 240, 0.5, 1), wide = clamp(0.85 + s.nb / 500, 0.85, 2.1); let ch = false;
    if (N !== F.smokeN) { F.smokeN = N; geo.instanceCount = N; F.smokeCyc.fill(-1); for (let q = 0; q < N; q++) { D[q * 4] = (q + Math.random()) / N; D[q * 4 + 1] = Math.random(); D[q * 4 + 2] = 0; D[q * 4 + 3] = 1; } }      // the quality changed (or the first time): the puffs' phases are dealt again
    for (let q = 0; q < N; q++) { const cyc = Math.floor(t / FEUG.SMOKE_P + D[q * 4]); if (cyc === F.smokeCyc[q]) continue; F.smokeCyc[q] = cyc; ch = true;
      if (!s.nb || q > act) { D[q * 4 + 2] = 0; continue; } const i = s.burn[(Math.random() * s.nb) | 0]; O[q * 3] = g.x0 + (i % m + 0.5) * g.cs; O[q * 3 + 1] = g.H[i] + 0.6; O[q * 3 + 2] = g.x0 + (((i / m) | 0) + 0.5) * g.cs; D[q * 4 + 2] = str; D[q * 4 + 3] = wide; }
    if (ch) { geo.attributes.iO.needsUpdate = true; geo.attributes.iD.needsUpdate = true; } }
  { const geo = F.embers.geometry, O = geo.attributes.position.array, D = geo.attributes.iD.array, N = fx.quality === 'low' ? FEUG.LOW.embers : FEUG.EMBERS; let ch = false;
    if (N !== F.emberN) { F.emberN = N; F.emberCyc.fill(-1); geo.setDrawRange(0, N); }      // the quality changed (or the first time): every ember dealt again
    for (let q = 0; q < N; q++) { const ph = (q + 0.5) / N, cyc = Math.floor(t / 3.6 + ph); if (cyc === F.emberCyc[q]) continue; F.emberCyc[q] = cyc; ch = true;
      if (!s.nb) { D[q * 2] = 0; D[q * 2 + 1] = 0; continue; } const i = s.burn[(Math.random() * s.nb) | 0]; O[q * 3] = g.x0 + (i % m + Math.random()) * g.cs; O[q * 3 + 1] = g.H[i] + 0.3; O[q * 3 + 2] = g.x0 + (((i / m) | 0) + Math.random()) * g.cs; D[q * 2] = ph; D[q * 2 + 1] = 0.05 + 0.95 * Math.random(); }
    if (ch) { geo.attributes.position.needsUpdate = true; geo.attributes.iD.needsUpdate = true; } }
}
function feugTexture() {
  const F = feug, s = F.sim, d = F.tex.image.data, C = F.cool, W = F.wetL; let w = 0;
  for (let k = 0; k < C.length; k += 2) { const j = C[k], age = s.tick - C[k + 1]; feugDirty(j); if (age >= FEUG.COOL) { d[j * 4 + 1] = 0; continue; } d[j * 4 + 1] = Math.round(170 * (1 - age / FEUG.COOL)); C[w++] = j; C[w++] = C[k + 1]; } C.length = w; w = 0;
  for (let k = 0; k < W.length; k += 2) { const j = W[k]; if (s.tick >= W[k + 1] && s.wet[j] <= s.tick) { if (!s.st[j]) { d[j * 4 + 2] = 0; feugDirty(j); } continue; } W[w++] = j; W[w++] = W[k + 1]; } W.length = w;
  feugTexSend();
}
/* only the rectangle that changed goes to the card: a texSubImage2D from the picture's own array (UNPACK_ROW_LENGTH), plain GL as texBands
   does (20-districts.js), so none of three's getParameter round-trips. The whole picture (534² × 4, 1.1 MB) went every half second. Until the
   card has the picture (or while a whole send is pending), three sends it whole at its next use, with these pixels in it */
function feugTexSend() {
  const F = feug, t = F.tex, R = F.dr; if (R[2] < R[0]) return;
  const c0 = R[0], r0 = R[1], w = R[2] - c0 + 1, h = R[3] - r0 + 1; R[0] = R[1] = 1e9; R[2] = R[3] = -1;
  const p = renderer.properties.get(t), wt = p.__webglTexture;
  if (!wt || p.__version !== t.version) { if (!t.version) t.needsUpdate = true; return; }
  const gl = renderer.getContext(), m = t.image.width;
  renderer.state.bindTexture(gl.TEXTURE_2D, wt);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, m); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  try { gl.texSubImage2D(gl.TEXTURE_2D, 0, c0, r0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t.image.data, (r0 * m + c0) * 4); }
  finally { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); renderer.state.unbindTexture(); }
  F.texBytes = (F.texBytes || 0) + w * h * 4;
}
/* the fire heard: one crackle loop (a short buffer of sparse clicks) and one low roar, made the first time the fire is near, their levels moved a few times a second */
function feugSound(k) {
  const a = audio, F = feug; if (!a.ctx || !a.noiseBuf) return; let S = F.snd;
  if (!S) { if (k <= 0) return; const ctx = a.ctx, sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.floor(sr * 2.6), sr), d = buf.getChannelData(0);
    for (let i = 0; i < d.length;) { i += Math.floor(sr * (0.004 + Math.random() * Math.random() * 0.1)); const n = Math.floor(sr * (0.002 + Math.random() * 0.012)), amp = 0.2 + Math.random() * 0.8; for (let q = 0; q < n && i + q < d.length; q++) d[i + q] = (Math.random() * 2 - 1) * amp * (1 - q / n) * (1 - q / n); i += n; }
    const mk = (b, type, f) => { const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain(); src.buffer = b; src.loop = true; fl.type = type; fl.frequency.value = f; gn.gain.value = 0; src.connect(fl); fl.connect(gn); gn.connect(a.master); src.start(); return { src, fl, gn }; };
    S = F.snd = { c: mk(buf, 'highpass', 900), r: mk(a.noiseBuf, 'lowpass', 240) }; }
  const t = a.ctx.currentTime; S.c.gn.gain.setTargetAtTime(0.2 * k, t, 0.15); S.r.gn.gain.setTargetAtTime(0.12 * k, t, 0.3);
}
function feugSoundOff() { const S = feug.snd; if (!S) return; feug.snd = null; for (const q of [S.c, S.r]) { try { q.src.stop(); } catch { /* not started */ } q.src.disconnect(); q.fl.disconnect(); q.gn.disconnect(); } }

/* ---- the water capsules: fire() (09-cannon.js) hands over while an exercise is on */
function feugLaunch(out) { camera.getWorldDirection(out); out.y = 0; if (out.lengthSq() < 1e-6) out.set(0, 0, -1); out.normalize().multiplyScalar(FEUG.KICK); out.y = (cannon.tilt - 0.12) * 14 - 1.2; return out.add(drone.vel); }
function feugFire() {
  const F = feug; if (F.over || F.cd > 0 || !F.sim || game.state !== 'play') return;
  if (F.tank < 1) { if (performance.now() - F.dryT > 1600) { F.dryT = performance.now(); feugMsg('Réservoir vide : rase la mer pour écoper', 2.6); blip(170, 0.1, 'square', 0.05); } return; }
  F.tank -= 1; F.cd = FEUG.CD; F.shots++;
  const p = muzzle(_cMuz).clone(), m = new THREE.Mesh(shellGeo, F.mats.shell); m.scale.setScalar(3.4); m.position.copy(p); m.userData.noAO = true; cgroup.add(m);
  cannon.shells.push({ m, p, prev: p.clone(), v: feugLaunch(new V3()), life: 8, target: null, eau: 1 });
  thud(0.14, 0.1, 800, 'bandpass'); blip(260, 0.12, 'sine', 0.06, -130);
}
/* a capsule in flight leaves a thread of mist (called for each of its steps by updateCannon) */
const FEUG_MIST = { speed: 0.25, life: 0.6, size: [0.2, 0.8], c0: [0.82, 0.93, 1.0], c1: [0.92, 0.96, 1.0], drag: 3, alpha: 0.5, jitter: 0.04 };
function feugTrail(p) { burst(fxSmoke, p, 1, FEUG_MIST); }
/* a capsule bursts at `at` (world): a column of steam, drops, a ring that spreads on the ground, and the cells under it */
const FEUG_STEAM = { speed: 3.6, life: 2.3, size: [0.8, 3.8], c0: [0.95, 0.97, 1.0], c1: [0.82, 0.85, 0.9], drag: 2.2, up: 2.2, alpha: 0.8, jitter: 1.3 }, FEUG_DROPS = { speed: 6, life: 0.55, size: [0.08, 0.02], c0: [0.6, 0.85, 1.5], c1: [0.3, 0.5, 1.0], drag: 1.4, grav: G * 0.6, up: 3 };
function feugSplash(at) {
  const F = feug;
  burst(fxSmoke, at, 40, FEUG_STEAM); burst(fxSpark, at, 44, FEUG_DROPS);
  if (!F.on || !F.sim || F.over) return null;
  const o = F.rings[(F.ringK = ((F.ringK || 0) + 1) % F.rings.length)]; o.position.set(at.x - F.off.x, Math.max(world.groundAt(at.x, at.z), F.g.seaY + F.off.y) - F.off.y + 0.3 / F.g.S, at.z - F.off.z); o.userData.t = 0; o.visible = true;
  const r = feugDouse(F.sim, at.x - F.off.x, at.z - F.off.z, FEUG.EXT_R / F.g.S); F.hits += r.out; F.last = r;
  const k = clamp(5 / (1 + at.distanceTo(drone.pos) * 0.25), 0.15, 1); thud(0.3 * k, 0.5, 2600, 'highpass'); if (r.out) thud(0.22 * k, 0.9, 5200, 'bandpass');
  return r;
}
function feugRings(dt) { for (const o of feug.rings) { if (!o.visible) continue; const k = (o.userData.t += dt) / 0.75; if (k >= 1) { o.visible = false; continue; } const e = 1 - (1 - k) * (1 - k); o.scale.setScalar(0.2 + 0.85 * e); o.material.opacity = 0.85 * (1 - k); } }
/* where a capsule dropped now would fall: a ring on the ground */
function feugAim() {
  const F = feug, ring = F.ring, show = game.state === 'play' && !F.over && !drone.landed; ring.visible = show; if (!show) return;
  const p = feugV.copy(drone.pos), v = feugLaunch(feugV2), h = 0.06; let gy = 0;
  for (let k = 0; k < 130; k++) { v.y -= G * h; p.addScaledVector(v, h); gy = world.groundAt(p.x, p.z); if (p.y <= gy) break; }
  ring.position.set(p.x - F.off.x, Math.max(gy, F.g.seaY + F.off.y) - F.off.y + 0.25, p.z - F.off.z); F.mats.ring.color.setHex(F.tank >= 1 ? 0x9fe1ff : 0xff5a4a); F.mats.ring.opacity = F.tank >= 1 ? 0.85 : 0.45;
}
/* the tank: filled by skimming the sea, moving */
const FEUG_SPRAY = { speed: 2.2, life: 0.7, size: [0.25, 1.0], c0: [0.9, 0.95, 1], drag: 2.5, up: 1.6, alpha: 0.5, jitter: 0.3 };
function feugTank(dt) {
  const F = feug, d = drone, g = F.g; F.cd = Math.max(0, F.cd - dt); if (F.tank >= FEUG.TANK) { F.fill = 0; return; }
  const j = g.cell(d.pos.x - F.off.x, d.pos.z - F.off.z), sea = j >= 0 ? g.kind[j] === 4 : world.groundAt(d.pos.x, d.pos.z) < g.seaY + F.off.y, agl = (d.pos.y - F.off.y - g.seaY) * g.S;
  if (!sea || agl > FEUG.SKIM || d.landed) { F.fill = 0; return; }
  if (Math.hypot(d.vel.x, d.vel.z) < 1.2) { F.fill = 0; feugMsg('Avance au ras de l\'eau pour écoper', 1.2); return; }
  const was = F.tank; F.tank = Math.min(FEUG.TANK, F.tank + FEUG.TANK / FEUG.FILL * dt); F.fill = 1;
  if ((F.fillT -= dt) <= 0) { F.fillT = 0.07; feugV.set(d.pos.x, g.seaY + F.off.y + 0.1, d.pos.z); burst(fxSmoke, feugV, 5, FEUG_SPRAY); thud(0.07, 0.16, 1800 + Math.random() * 1500, 'bandpass'); }
  if (was < FEUG.TANK && F.tank >= FEUG.TANK) { feugMsg('Réservoir plein', 1.6); blip(660, 0.1, 'sine', 0.07); blip(990, 0.14, 'sine', 0.07, 0, 0.09); }
}

/* ---- the screen */
function feugMsg(t, dur = 2.5) { const el = $('fg-msg'); if (!el) return; el.textContent = t; el.hidden = false; feug.msgT = dur; }
function feugTime(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function feugDur(s) { s = Math.max(0, Math.round(s)); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); }
function feugSaved() { const F = feug, sh = F.shadow, t = F.sim.tick; if (!sh || !sh.hist || (!sh.done && sh.tick < t)) return null; return Math.max(0, sh.hist[Math.min(t, sh.hist.length - 1)] - F.sim.burnt); }      // cells the fire would have burnt by now with nobody fighting it, less what it did burn
function feugHud() {
  const F = feug, s = F.sim, g = F.g; F.front = feugFront(s);
  const sv = feugSaved(); $('fg-sauv').textContent = sv === null ? '… ha sauvés' : feugFr(feugHa(sv, g), 1) + ' ha sauvés';      // what is saved is the large figure, what burnt the small one
  $('fg-ha').textContent = feugFr(feugHa(s.burnt, g), 2) + ' ha parcourus';
  $('fg-front').textContent = 'front ' + Math.round(F.front) + ' m';
  const el = $('fg-mais'); el.textContent = g.nh ? `maisons menacées : ${s.threat} · feu au contact : ${s.touched}/${FEUG.LOSE}` : ''; el.classList.toggle('hot', s.touched > 0);
  $('fg-t').textContent = feugTime((F.maxT - s.tick) * FEUG.TICK);
  const jg = $('fg-jauge'); jg.style.width = (F.tank / FEUG.TANK * 100).toFixed(0) + '%'; jg.parentNode.classList.toggle('vide', F.tank < 1); jg.parentNode.classList.toggle('plein', F.fill > 0);
  $('fg-tank-t').textContent = F.fill ? 'écopage…' : F.tank < 1 ? 'vide · rase la mer' : Math.floor(F.tank) + ' capsule' + (F.tank >= 2 ? 's' : '') + ' d\'eau';
}
/* the area as a small map: what the fire went over (black), what it would have gone over without the pilot (orange), on the fuel, the rock, the sea and the houses */
function feugCarte(cv, full) {
  const F = feug, g = F.g, s = F.sim, sh = F.shadow, m = g.m; let c0 = m, c1 = 0, r0 = m, r1 = 0;
  if (full) { c0 = r0 = 0; c1 = r1 = m - 1; } else { for (let i = 0; i < g.N; i++) if (s.st[i] || (sh && sh.st[i])) { const c = i % m, r = (i / m) | 0; if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
    const side = Math.max(c1 - c0, r1 - r0, 30) + 24, mc = (c0 + c1) >> 1, mr = (r0 + r1) >> 1; c0 = clamp(mc - (side >> 1), 0, m - 1); r0 = clamp(mr - (side >> 1), 0, m - 1); c1 = Math.min(m - 1, c0 + side); r1 = Math.min(m - 1, r0 + side); }
  const w = c1 - c0 + 1, h = r1 - r0 + 1, tmp = newCanvas(w, h), x = tmp.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * m + c, o = ((r - r0) * w + c - c0) * 4, k = g.kind[i], f = g.fuel[i] / 255; let R, G2, B;
    if (k === 4) { R = 38; G2 = 80; B = 108; } else if (k === 5) { R = 250; G2 = 244; B = 230; } else if (k === 3) { R = 128; G2 = 122; B = 112; } else if (!g.fuel[i]) { R = 186; G2 = 180; B = 168; } else { R = 150 - 80 * f; G2 = 158 - 45 * f; B = 110 - 60 * f; if (g.pine[i]) { R -= 20; G2 -= 8; B -= 14; } }
    if (s.st[i] === 1) { R = 255; G2 = 120; B = 20; } else if (s.st[i]) { R = 22; G2 = 19; B = 17; } else if (sh && sh.st[i]) { R = R * 0.3 + 232 * 0.7; G2 = G2 * 0.3 + 128 * 0.7; B = B * 0.3 + 52 * 0.7; }
    else if (s.wet[i] > s.tick) { R *= 0.6; G2 *= 0.75; B = B * 0.6 + 90; }
    d[o] = R; d[o + 1] = G2; d[o + 2] = B; d[o + 3] = 255; }
  x.putImageData(im, 0, 0); const X = cv.getContext('2d'); X.imageSmoothingEnabled = w > cv.width; X.drawImage(tmp, 0, 0, cv.width, cv.height);
  return { c0, r0, w, h, metres: w * g.cs * g.S };
}
function feugRecord(id) { try { return JSON.parse(store.get('tarpin-feu-' + id) || 'null'); } catch { return null; } }
function feugRecTxt(r) { return `Record : ${feugFr(r.saved || 0, 1)} ha sauvés ${'★'.repeat(r.stars || 0)}`; }
function feugCount(what, detail) {      // measured without any identifier, once COMPTEUR is set (25-lien.js)
  try { if (window.goatcounter && typeof window.goatcounter.count === 'function') window.goatcounter.count({ path: 'mission/feu/' + what + (detail ? '/' + detail : ''), title: 'Feu de garrigue', event: true }); } catch { /* the counter is off or blocked */ }
}
/* the end: out (won), the fire at the houses (the exercise stops there), or the scenario's time is up. The fire stops at once; the card comes when the unfought copy has
   run to its own end, a few milliseconds a frame (finishing it in one go was a task of up to 130 ms) */
function feugEnd(how) { const F = feug; if (F.over) return; F.over = how; F.pend = true; F.ring.visible = false; feugSound(0); }
function feugCard() {
  const F = feug, how = F.over, s = F.sim, sh = F.shadow, g = F.g, sc = F.sc; F.pend = false;
  const ha = feugHa(s.burnt, g), ref = sh.hist ? sh.hist[sh.hist.length - 1] : s.burnt, haRef = feugHa(ref, g), saved = Math.max(0, haRef - ha), frac = haRef > 0 ? saved / haRef : 0, housesRef = sh.histT ? sh.histT[sh.histT.length - 1] : 0;
  const stars = how === 'village' ? 0 : frac >= 0.9 ? 3 : frac >= 0.7 ? 2 : frac >= 0.4 ? 1 : 0, sec = (s.tick - (s.t0 || 0)) * FEUG.TICK, pl = (n) => (n > 1 ? 's' : '');
  const res = { id: sc.id, how, ha: +ha.toFixed(3), haRef: +haRef.toFixed(3), saved: +saved.toFixed(3), stars, sec, shots: F.shots, hits: F.hits, touched: s.touched, threat: s.threat, housesRef, housesSaved: Math.max(0, housesRef - s.touched), front: Math.round(F.front), cells: s.burnt, seed: F.seed, shadowDone: sh.done };
  F.result = res; const old = feugRecord(sc.id); let rec = false;
  if (how !== 'village' && (!old || stars > old.stars || (stars === old.stars && ha < old.ha))) { rec = true; store.set('tarpin-feu-' + sc.id, JSON.stringify({ ha: res.ha, saved: res.saved, stars, sec, date: new Date().toISOString().slice(0, 10) })); }
  $('fgf-titre').textContent = how === 'eteint' ? `Feu fixé en ${feugDur(sec)}` : how === 'village' ? 'Le feu arrive aux maisons' : 'Fin de l\'exercice : le feu court encore';
  $('fgf-scen').textContent = `${sc.nom} · ${sc.lieu}`;
  $('fgf-gros').textContent = `${feugFr(saved, 1)} ha sauvés sur ${feugFr(haRef, 1)}`;
  $('fgf-etoiles').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('fgf-detail').textContent = `${how === 'village' ? 'Les renforts prennent le relais. ' : ''}${feugFr(ha, 1)} ha parcourus par le feu. Sans intervention, il en aurait parcouru ${feugFr(haRef, 1)} en ${feugTime(sc.dur)}${g.nh ? ` et serait arrivé au contact de ${housesRef} maison${pl(housesRef)} (${s.touched} ici)` : ''}. ${F.shots} largage${pl(F.shots)}, ${F.hits} foyer${pl(F.hits)} éteint${pl(F.hits)}, ${feugDur(sec)} de vol.`;
  $('fgf-rec').textContent = rec ? 'Nouveau record sur cet appareil' : old ? feugRecTxt(old) : '';
  $('fgf-note').textContent = FEUG.NOTE;
  try { feugCarte($('fgf-carte')); } catch (e) { console.warn('feu: carte', e); }
  if (how === 'eteint') { try { fanfare(); } catch { /* no sound */ } } else blip(140, 0.5, 'sawtooth', 0.08, -60);
  window.dispatchEvent(new CustomEvent('tarpin:mission-fin', { detail: { mission: 'feu', ...res } })); feugCount('finish', how);
  if (game.state === 'play') openMenu('pause'); $('feug-fin').hidden = false; $('feug-hud').hidden = true; feugQuitUi();
}
function feugQuitUi() { const b = $('feug-quit'); if (b) b.hidden = !(feug.on && game.state === 'paused' && $('feug-fin').hidden); }

/* ---- running */
function feugShadowStep(until) {
  const F = feug, sh = F.shadow, w = F.w0; if (!sh || sh.done) return;
  while (!sh.done && performance.now() < until) { if (!feugTick(sh, w.x, w.z, w.V, until)) break; sh.hist[sh.tick] = sh.burnt; sh.histT[sh.tick] = sh.touched;
    if (sh.tick >= sh.hist.length - 1 || !sh.nb) { for (let k = sh.tick + 1; k < sh.hist.length; k++) { sh.hist[k] = sh.burnt; sh.histT[k] = sh.touched; } sh.done = true; } }
}
/* now and then: is the exercise still possible? Its district let go (the pilot is kilometres away), or the scooter taken from the pause: it ends. The wind stays the scenario's. */
function feugAlive() {
  const F = feug, L = dist.list, d = L && L.find((q) => q.id === F.did);
  if (!d || !(L[dist.cur] === d || d.state)) { feugStop(); toast('Exercice interrompu : trop loin du feu.'); return false; }
  if (isCar()) { feugStop(); toast('L\'exercice se fait en drone : il est interrompu.'); return false; }
  const W = amb.uni.uWindDir.value; if (W.x !== F.w0.x || W.y !== F.w0.z) W.set(F.w0.x, F.w0.z);
  return true;
}
/* each frame, from frame() (04-game.js): nothing unless an exercise is on */
function feugFrame(dt) {
  const F = feug; if (!F.on) return;
  if (game.state === 'menu' || !world.city || world.cityId !== 'global') { feugStop(); return; }
  if (F.build) { feugBuildStep(); return; }
  if (!F.sim) return;
  if ((F.liveT -= dt) <= 0) { F.liveT = 0.5; if (!feugAlive()) return; }
  const s = F.sim, U = F.mats.U, w = F.w0, play = game.state === 'play' && !F.over, t0 = performance.now();      // the wind is the scenario's own (F.w0), for the pilot's fire as for the unfought copy: another sky asked in flight changes nothing to either
  if (play) {
    const sp = F.speed || 1, lim = t0 + (fx.quality === 'low' ? FEUG.LOW.sim : FEUG.SIM_MS) * sp; F.acc = Math.min(F.acc + dt * sp, FEUG.TICK * 2.5 * sp);          // F.speed: the tests' fast forward
    while (F.acc >= FEUG.TICK || s.k >= 0) { if (!feugTick(s, w.x, w.z, w.V, lim)) break; F.acc -= FEUG.TICK;
      if (s.touched >= FEUG.LOSE) { feugEnd('village'); break; } if (!s.nb) { feugEnd('eteint'); break; } if (s.tick >= F.maxT) { feugEnd('temps'); break; } if (performance.now() > lim) break; }
    for (const j of s.ev) feugSeeFire(j); s.ev.length = 0; for (const j of s.evOut) feugSeeOut(j, false, s.tick); s.evOut.length = 0;
    feugTank(dt);
    if (s.touched > F.saidT) { F.saidT = s.touched; showBanner('Le feu arrive à une maison', `${s.touched}/${FEUG.LOSE} : protège le village`, 2.6); blip(220, 0.3, 'square', 0.06); }
  }
  const t1 = performance.now(); feugShadowStep(t1 + (F.pend ? 4 : fx.quality === 'low' ? FEUG.LOW.shadow : FEUG.SHADOW_MS) * (F.speed || 1)); const t2 = performance.now();
  if (F.pend && F.shadow.done) feugCard();
  U.uTime.value = (F.uT += dt); U.uWind.value.set(w.x, 0, w.z); U.uV.value = w.V; F.mats.ember.uniforms.uPx.value = window.innerHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * DEG / 2));
  if ((F.visT -= dt) <= 0) { F.visT = 0.16; feugFlames(); feugPuffs(); for (const o of F.dirtyMesh) if (o.instanceColor) o.instanceColor.needsUpdate = true; F.dirtyMesh.clear();
    feugSound(play && F.near < 60 ? Math.pow(1 - F.near / 60, 1.5) * clamp(s.nb / 60, 0.25, 1) : 0); }
  if ((F.texT -= dt) <= 0) { F.texT = FEUG.TEX_S; feugTexture(); }
  if ((F.vegT -= dt) <= 0) { F.vegT = 0.25; feugVeg(false); }
  feugAim(); feugRings(dt);
  if ((F.hudT -= dt) <= 0) { F.hudT = 0.2; if (!F.over) { $('feug-hud').hidden = !(game.state === 'play'); feugHud(); } feugQuitUi(); if (F.parcT > 0 && (F.parcT -= 0.2) <= 0) $('fg-parc').hidden = true; }
  if (F.msgT > 0 && (F.msgT -= dt) <= 0) $('fg-msg').hidden = true;
  const t3 = performance.now(), St = F.stats; St.sim += t1 - t0; St.shadow += t2 - t1; St.vis += t3 - t2; St.n++; if (t3 - t0 > (St.worst || 0)) St.worst = t3 - t0;
}
/* keys that would spoil an exercise, taken before the game sees them (the listener exists only while one is on): another sky (L), a gate dropped (X), the editor (Y), a delivery service (K) */
function feugKey(e) { if (!feug.on || game.state !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'KeyL' || e.code === 'KeyX' || e.code === 'KeyY' || e.code === 'KeyK') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && e.code === 'KeyL') toast('Le ciel de l\'exercice est fixé.'); } }
/* open a scenario: Marseille global at its start, its sky and wind, the cannon dropping water */
async function feugOpen(id, opt = {}) {
  const F = feug, sc = FEUG.SCEN.find((q) => q.id === id) || FEUG.SCEN[0];
  if (LITE) { toast('Les exercices sont pour l\'ordinateur, pour l\'instant.'); return false; }
  if (F.busy) return false; F.busy = true;
  try {
    if (F.on) feugStop(true); $('feug-choix').hidden = true; $('feug-fin').hidden = true;
    if (game.state === 'replay') stopReplay();
    if (game.state === 'play' || game.state === 'paused' || game.state === 'finished') goHome();
    if (typeof tuto !== 'undefined' && tuto.on) return false;
    if (world.cityId !== 'global' || !world.city || world.monde) await setLevel('global');
    if (world.cityId !== 'global' || !world.city) { toast('L\'exercice a besoin de « Marseille global ».'); return false; }
    const prev = { amb: amb.id, wind: amb.uni.uWindDir.value.clone(), combat: settings.combat, craft: settings.craft, play: settings.play, delivery: settings.delivery };
    if (circIsOn()) circOff(); if (settings.delivery) setDelivery(false); if (isCar()) setCraft('quad'); setPlay('libre', true);
    await departApply({ x: sc.depart[0], z: sc.depart[1] });
    const Hd = city.data && city.data.head, set = Hd && nature.sets.find((q) => q.d === Hd.id);
    if (!Hd || !natureOn(Hd) || !city.col || LITE) { toast('L\'exercice n\'a pas pu s\'ouvrir ici.'); return false; }
    F.prev = prev; F.on = true; F.over = ''; F.pend = false; F.sim = null; settings.combat = true; document.body.classList.add('feug-on');
    amb.uni.uWindDir.value.set(sc.vent[0], sc.vent[1]).normalize(); if (settings.weather) amb.once = sc.ciel;
    world.spawn.yaw = Math.atan2(-(sc.feu[0][0] - world.spawn.pos.x), -(sc.feu[0][1] - world.spawn.pos.z));          // facing the fire
    startGame(); if (game.state !== 'play') { feugStop(true); return false; }
    if (amb.id !== sc.ciel || !amb.on) setAmbiance(sc.ciel);
    fx.fade = 0;                                                             // the grid, the fire's first minute and the shaders are made under a fade from black (feugBuildStep holds it)
    feugBegin(sc, set, opt.graine);
    return true;
  } catch (e) { console.error(e); if (F.on) feugStop(true); return false; } finally { F.busy = false; if (!F.on) { feugKeepFree(); feugMatsFree(); } }      // kept for an exercise that did not open: freed
}
/* The opening (the grid, the fire's first minute twice, the picture, the programs) was one task of the frame after « Décoller ». It is now a
   generator stepped FEUG.BUILD_MS a frame by feugFrame (feugBuildStep) while the fade from black waits for it; F.sim is set at its very end, so
   until then nothing of the exercise runs (no fire, no capsule, no screen). The pause lets it go on; « Quitter », « Recommencer », « Accueil »,
   another level or another exercise end it (feugStop drops it, frees what it had made). F.stats.build: { ms of work, slices, worst slice, wall ms } */
const FEUG_WAIT = { wait: true };      // yielded while the programs compile in the background: nothing more this frame
function feugBegin(sc, set, seed) {
  const F = feug; F.sc = sc; F.col = city.col; F.off = new V3(city.off.x, city.off.y, city.off.z); F.did = city.data.head.id; F.set = set || null; F.asked = (seed >>> 0) || 0; F.seed = F.asked || sc.seed;
  F.g = null; F.sim = null; F.shadow = null; F.w0 = { x: amb.uni.uWindDir.value.x, z: amb.uni.uWindDir.value.y, V: sc.force };
  if (!F.onKey) { F.onKey = feugKey; window.addEventListener('keydown', F.onKey, true); }      // from the start: L or X behind the fade would spoil it too
  const B = { until: 0 }; F.build = { gen: feugBuildGen(sc, city.data, B), B, t0: performance.now(), ms: 0, slices: 0, worst: 0 };
  fx.fade = -0.1;
}
function feugBuildStep() {
  const F = feug, b = F.build, t0 = performance.now(); fx.fade = -0.1;      // held black (the lens pass multiplies by it; renderFrame adds at most 0.09 a frame)
  b.B.until = t0 + FEUG.BUILD_MS; let r;
  try { do { r = b.gen.next(); } while (!r.done && r.value !== FEUG_WAIT && performance.now() < b.B.until); }
  catch (e) { console.error(e); F.build = null; feugStop(true); feugKeepFree(); feugMatsFree(); toast('L\'exercice n\'a pas pu s\'ouvrir ici.'); return; }
  const ms = performance.now() - t0; b.ms += ms; b.slices++; if (ms > b.worst) b.worst = ms;
  if (r.done && F.build === b) { F.build = null; F.stats.build = { ms: +b.ms.toFixed(1), slices: b.slices, worst: +b.worst.toFixed(1), wall: Math.round(performance.now() - b.t0) }; }
  feugQuitUi();
}
function* feugBuildGen(sc, D, B) {
  const F = feug, keep = F.keep, K = keep && keep.col === F.col && keep.set === F.set ? keep : null; F.keep = null; if (keep && !K) feugKeepFree(keep);
  const g = K ? K.g : yield* feugGridGen(F.col, D, F.set, B); F.g = g;
  const sim = feugSim(g, F.seed, true), shadow = feugSim(g, F.seed, false), w0 = F.w0; F.maxT = Math.round((sc.dur + (sc.avance || 0)) / FEUG.TICK);
  shadow.hist = new Uint32Array(F.maxT + 1); shadow.histT = new Uint16Array(F.maxT + 1);
  yield* feugSceneGen(B, K && K.parts ? K : null); if (K && K.tex) K.tex.dispose(); if (K && !K.parts && K.chunkGeo) feugKeepFree({ chunkGeo: K.chunkGeo });
  for (const pt of sc.feu) { const i = feugFind(g, pt[0] - F.off.x, pt[1] - F.off.z); if (i < 0) continue; for (const s of [sim, shadow]) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const j = i + dc + dr * g.m; if (!s.st[j] && g.fuel[j]) feugIgnite(s, j); } }
  const n = Math.round((sc.avance || 0) / FEUG.TICK);      // the fire has been burning for a while when the pilot is called: the same steps as before, in slices (feugTick goes on where it stopped)
  for (const s of [sim, shadow]) { for (let k = 0; k < n; k++) { while (!feugTick(s, w0.x, w0.z, w0.V, B.until)) yield; if (feugLate(B)) yield; } s.t0 = s.tick; }
  for (let k = 0; k <= shadow.tick; k++) { shadow.hist[k] = shadow.burnt; shadow.histT[k] = shadow.touched; }
  Object.assign(F, { acc: 0, tank: FEUG.TANK, cd: 0, shots: 0, hits: 0, fill: 0, uT: 0, visT: 0, texT: 0, vegT: 0, hudT: 0, liveT: 0.5, saidT: 0, near: 1e9, parcT: 12, result: null, texBytes: 0, stats: { sim: 0, vis: 0, shadow: 0, n: 0, worst: 0, build: null } });
  for (let q = 0; q < sim.ev.length; q++) { feugSeeFire(sim.ev[q]); if (feugLate(B)) yield; } sim.ev.length = 0;      // each may make a piece of ground (feugChunk)
  for (const j of sim.evOut) feugSeeOut(j, false, sim.tick); sim.evOut.length = 0;
  if (!IS_SOFTWARE_GL) {      // every program of the exercise now, in the background (KHR_parallel_shader_compile through compileAsync), for the frame's own target (fxCompile): none is compiled in flight
    yield; const hid = [F.ring, ...F.rings].filter((o) => !o.visible); let done = false;
    for (const o of hid) o.visible = true;
    try { const pr = fxCompile(F.grp, scene, true); if (pr && pr.then) pr.then(() => { done = true; }, () => { done = true; }); else done = true; } catch { done = true; /* compiled at first sight then */ }
    finally { for (const o of hid) o.visible = false; }
    const tc = performance.now(); while (!done && performance.now() - tc < 4000) yield FEUG_WAIT;
  }
  yield;
  F.sim = sim; F.shadow = shadow;
  feugFlames(); feugPuffs(); feugTexture(); try { renderer.initTexture(F.tex); } catch { /* sent at its first use */ }
  scene.add(F.grp);
  $('feug-hud').hidden = false; $('fg-nom').textContent = sc.nom; $('fg-parc').textContent = FEUG.PARC; $('fg-parc').hidden = false; feugHud(); feugMsg('F ou clic : larguer une capsule d\'eau · le cercle montre où elle tombe · rase la mer pour écoper', 8);
  showBanner('Feu de garrigue · exercice', sc.txt, 3.6);
  window.dispatchEvent(new CustomEvent('tarpin:mission', { detail: { mission: 'feu', id: sc.id, seed: F.seed } })); feugCount('start', sc.id);
}
/* what an exercise left for the next one in the same district (feugStop(true)), freed: the given record, or feug.keep */
function feugKeepFree(k) {
  const F = feug; if (!k) { k = F.keep; F.keep = null; }
  if (k) { if (k.chunkGeo) for (const geo of k.chunkGeo.values()) geo.dispose(); if (k.tex) k.tex.dispose(); const P = k.parts; if (P) for (const q of ['fg', 'gg', 'sg', 'eg', 'rg']) if (P[q]) P[q].dispose(); }
}
function feugMatsFree() { const F = feug; if (!F.mats) return; for (const k of ['flame', 'glow', 'smoke', 'ember', 'ground', 'shell', 'ring']) F.mats[k].dispose(); for (const m of F.mats.hit) m.dispose(); F.mats = null; }
/* the exercise left: the sky, the wind, the cannon's rule and the vegetation's colours are given back, everything built is freed. again: another
   one follows at once: the materials (their programs), and in the same district the grid, the geometries, the picture and the pieces of ground
   are kept for it (F.keep) */
function feugStop(again) {
  const F = feug; if (!F.on) return; F.on = false; document.body.classList.remove('feug-on');
  const quit = !!F.sim && !F.over, built = !F.build; F.build = null;      // an opening under way is dropped here
  for (const id of ['feug-hud', 'feug-fin', 'feug-quit']) { const el = $(id); if (el) el.hidden = true; }
  if (F.onKey) { window.removeEventListener('keydown', F.onKey, true); F.onKey = null; } feugSoundOff();
  for (let i = cannon.shells.length - 1; i >= 0; i--) if (cannon.shells[i].eau) { cgroup.remove(cannon.shells[i].m); cannon.shells.splice(i, 1); }
  if (F.treeSave) { const T = F.treeSave, seen = new Set(); for (let k = T.length - 5; k >= 0; k -= 5) { const o = T[k]; if (!o.instanceColor) continue; const a = o.instanceColor.array, i = T[k + 1]; a[i * 3] = T[k + 2]; a[i * 3 + 1] = T[k + 3]; a[i * 3 + 2] = T[k + 4]; seen.add(o); } for (const o of seen) o.instanceColor.needsUpdate = true; }
  if (F.set && F.g) { try { feugVeg(true); } catch (e) { console.warn('feu: veg', e); } }
  if (F.grp) scene.remove(F.grp);
  if (again && F.g) {      // kept for the next one (feugBuildGen takes it if it is in the same district, frees it otherwise)
    feugKeepFree(); const K = F.keep = { col: F.col, set: F.set, g: F.g };
    if (F.grp) { const cg = F.chunkCache || new Map(); for (const [k, m] of F.chunks) cg.set(k, m.geometry); Object.assign(K, { tex: F.tex, chunkGeo: cg, trees: built ? F.trees : null, parts: { fg: F.flames.geometry, gg: F.glow.geometry, sg: F.smoke.geometry, eg: F.embers.geometry, rg: F.ring.geometry, chunkIx: F.chunkIx } }); }
  } else if (!again || F.grp) {      // (again with nothing made yet: a keep not yet taken stays for the next one)
    feugKeepFree();
    if (F.grp) { for (const m of F.chunks.values()) m.geometry.dispose(); if (F.chunkCache) for (const geo of F.chunkCache.values()) geo.dispose(); for (const o of [F.flames, F.glow, F.smoke, F.embers, F.ring]) o.geometry.dispose(); F.tex.dispose(); }
  }
  if (!again) feugMatsFree();
  const P = F.prev; if (P) { settings.combat = P.combat; amb.uni.uWindDir.value.copy(P.wind); if (world.city) { if (settings.weather) { if (amb.id !== P.amb) setAmbiance(P.amb); else applyAmbiance(false); } else setAmbiance('base'); }
    if (P.delivery && game.state !== 'play') setDelivery(true); if (P.play !== settings.play && game.state !== 'play') setPlay(P.play, true); if (P.craft !== settings.craft && game.state !== 'play') setCraft(P.craft); }
  Object.assign(F, { over: '', pend: false, sc: null, g: null, sim: null, shadow: null, col: null, set: null, prev: null, w0: null, grp: null, flames: null, glow: null, smoke: null, embers: null, ring: null, rings: null, dummy: null, tex: null, chunks: null, chunkCache: null, chunkIx: null, trees: null, treeSave: null, dirtyMesh: null, tileV: null, cool: null, wetL: null, smokeCyc: null, emberCyc: null, last: null });
  if (game.state === 'paused' || game.state === 'play') resetTargets();
  window.dispatchEvent(new CustomEvent('tarpin:mission-quit', { detail: { mission: 'feu' } })); if (quit && !again) feugCount('abandon');
}

/* ---- the menu: « Missions (expérimental) », the choice of a scenario, the result's buttons */
function feugChoix() {
  const box = $('fgc-liste'); box.textContent = '';
  for (const sc of FEUG.SCEN) { const b = document.createElement('button'), r = feugRecord(sc.id); b.type = 'button'; b.className = 'fgc-b'; b.dataset.id = sc.id;
    const t = document.createElement('b'), d = document.createElement('span'), e = document.createElement('em'); t.textContent = `${sc.nom} · ${sc.lieu}`; d.textContent = `${sc.txt} ${AMBIANCES[sc.ciel].name}, ${feugTime(sc.dur)}.`; e.textContent = r ? feugRecTxt(r) : 'Pas encore joué';
    b.append(t, d, e); b.addEventListener('click', () => feugOpen(sc.id)); box.append(b); }
  $('fgc-note').textContent = FEUG.NOTE + ' ' + FEUG.PARC; $('feug-choix').hidden = false;
}
{
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  const box = $('missions'); if (box && !LITE) box.hidden = false; if ($('mission-feu')) $('mission-feu').hidden = LITE;      // one « Missions » block with the rescue (55-secours.js): the fire is refused on a phone
  on('mission-feu', feugChoix); on('fgc-fermer', () => { $('feug-choix').hidden = true; });
  on('fgf-rejouer', () => { const id = feug.sc && feug.sc.id; if (id) feugOpen(id, { graine: feug.asked }); });
  on('fgf-autre', () => { feugStop(); goHome(); feugChoix(); });
  on('fgf-libre', () => { feugStop(); if (game.state === 'paused') resumeGame(); });
  on('fgf-accueil', () => { feugStop(); goHome(); });
  on('feug-quit', () => { feugStop(); toast('Exercice quitté : ciel, vent et canon rendus'); });
  // « Recommencer » in the pause starts the same fire again (this listener comes before the game's own, 04-game.js is the last module)
  const again = $('btn-restart'); if (again) again.addEventListener('click', (e) => { if (!feug.on || !feug.sc) return; e.stopImmediatePropagation(); feugOpen(feug.sc.id, { graine: feug.asked }); });
  if (!window.__tarpin) window.__tarpin = {};
  window.__tarpin.missions = window.__tarpin.missions || {};
  window.__tarpin.missions.feu = (id, opt) => (id ? feugOpen(id, opt) : (feugChoix(), Promise.resolve(true)));
  window.__tarpin.missions.feuScenarios = () => FEUG.SCEN.map((s) => ({ id: s.id, nom: s.nom, lieu: s.lieu, txt: s.txt, ciel: s.ciel, dur: s.dur, record: feugRecord(s.id) }));
  // ?mission=feu[&scenario=goudes|callelongue|nuit][&graine=N]: Marseille global opens at the scenario's start, then the exercise
  let q = null; try { q = new URLSearchParams(location.search); } catch { /* no address */ }
  if (q && q.get('mission') === 'feu' && !LITE) {
    const sc = FEUG.SCEN.find((s) => s.id === q.get('scenario')) || FEUG.SCEN[0], graine = parseInt(q.get('graine') || '', 10) || 0;
    store.set('drone-bureau-niveau', 'global'); store.set('drone-bureau-niveau-essai', ''); store.set('drone-bureau-depart-global', JSON.stringify({ x: sc.depart[0], z: sc.depart[1] }));
    try { for (const k of ['mission', 'scenario', 'graine']) q.delete(k); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch { /* the address stays */ }
    let tries = 0; const iv = setInterval(() => { if (++tries > 600) { clearInterval(iv); return; }
      if (!world.city || world.cityId !== 'global' || !city.col || depart.busy || game.state !== 'menu' || $('loading').hidden === false) return;
      clearInterval(iv); feugOpen(sc.id, { graine }); }, 500);
  }
  queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { feug, FEUG, feugOpen, feugStop, feugGrid, feugSim, feugTick, feugIgnite, feugDouse, feugSplash, feugFire, feugFrame, feugCarte, feugEnd, feugCard, feugFront, feugFind, feugHa, feugShadowStep, feugLaunch, crashDrone, goHome }); });
}
