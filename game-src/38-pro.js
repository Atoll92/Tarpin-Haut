/* ------------------------------------------------------------------ flight settings: a real radio, an acro mode with rates and a PID loop, the quad's tune
   For pilots who fly with a radio (RadioMaster, TBS, DJI… plugged in by USB, seen by the browser as a joystick) and want the sticks to do
   what they do on a real quad. Free for everyone since 2 December 2026: the menu's button « Réglages de vol » opens the page, and the
   fourth way of flying, « Acro », is in the list of modes. Only the tools of the paid « Passe Pilote Pro » ask for `pro.on` (PRO_PASS below).
   - Radio: which axis of the joystick is which stick. Two presets follow the channel order of EdgeTX/OpenTX radios (AETR, TAER); any other
     radio is assigned by hand, stick after stick (the browser does not say what an axis is). The gas stick does not spring back on most
     radios: its travel is the whole throttle, bottom = motors idle. A sprung gas stick (DJI) is assigned the same way.
   - Acro: the sticks ask for a rate of rotation, the drone keeps the attitude it was left in (no self-levelling), the gas is the thrust.
   - Rates: Betaflight's own model (RC Rate, Rate, RC Expo: 1.15 / 0.70 / 0.00 gives 767 °/s at full stick) or its « Actual » one
     (degrees per second at the centre, at full stick, an expo between the two), per axis; sets of rates kept by name.
   - PID: one rate loop per axis. The sticks give the rate asked for; P, I and D turn the gap into a torque, the motors follow with a
     short lag and a limit. Low gains make her soft, a high P with little D makes her shake, and the wash of her own propellers in a
     descent is what the loop has to hold against.
   - Gas: start, end, middle and expo of the throttle curve, and the idle the motors keep in the air.
   Everything is kept in this browser. Nothing here is a pass to real flight. */
const PRO = { AXES: ['roll', 'pitch', 'yaw'], AXIS_FR: { roll: 'Roulis', pitch: 'Tangage', yaw: 'Lacet' }, AXIS_COL: { roll: '#ff4a3d', pitch: '#35d07f', yaw: '#4d8dff' },
  PROFILES: { defaut: ['Défaut (1.15 · 0.70 · 0.00)', [1.15, 0.7, 0], [1.15, 0.7, 0], [1.15, 0.7, 0]], freestyle: ['Freestyle', [1, 0.75, 0.2], [1, 0.75, 0.2], [1, 0.7, 0.15]], course: ['Course', [1.2, 0.6, 0.15], [1.2, 0.6, 0.15], [1.1, 0.55, 0.1]], cine: ['Cinématique', [0.8, 0.5, 0.3], [0.8, 0.5, 0.3], [0.6, 0.45, 0.3]] },
  RADIOS: { pad: ['Manette de jeu (standard)', null], aetr: ['Radio EdgeTX / OpenTX, ordre AETR (RadioMaster, TBS…)', { roll: [0, 1], pitch: [1, 1], thr: [2, 1], yaw: [3, 1] }], taer: ['Radio, ordre TAER', { thr: [0, 1], roll: [1, 1], pitch: [2, 1], yaw: [3, 1] }], custom: ['Assignée à la main', null] },
  STEPS: [['thr', 'Gaz : manche tout en bas, puis tout en haut'], ['yaw', 'Lacet : manche à fond à droite'], ['pitch', 'Tangage : manche à fond vers l\'avant'], ['roll', 'Roulis : manche à fond à droite']],
  PID: { KP: { roll: 0.9, pitch: 0.9, yaw: 0.35 }, KI: { roll: 0.12, pitch: 0.12, yaw: 0.06 }, KD: 0.02, LIM: { roll: 180, pitch: 180, yaw: 50 }, TAU: 0.02 } };
const proDefaults = () => ({ radio: 'pad', map: null, dev: '', model: 'bf', bf: { roll: [1.15, 0.7, 0], pitch: [1.15, 0.7, 0], yaw: [1.15, 0.7, 0] }, act: { roll: [70, 670, 0], pitch: [70, 670, 0], yaw: [70, 670, 0] },
  pid: { roll: [58, 50, 22], pitch: [44, 40, 20], yaw: [70, 45, 0] }, thr: [0, 100, 50, 0], idle: 0.04, angle: 55, tilt: 25, twr: 8.8, drag: 1, wash: 1,
  // the acro model of 45-acro.js (fm 2): the quad, feedforward, TPA, air mode, the pack, real scale, how hard a knock breaks her, turtle by itself, progressive prop bend (off by default)
  fm: 2, quad: '5', ff: { roll: 120, pitch: 125, yaw: 120 }, tpa: [65, 1350], air: 1, batt: 1, reel: 1, solid: 11, turtle: 1, dmg: 0,
  // the camera: field of view across a 16:9 picture, lens, a digital or an analogue picture, physical VTX link, ND motion blur, visible FPV prop tips (off by default), CMOS auto-exposure
  fov: 126, lens: 'fpv', look: 'hd', vtx: 'off', nd: 0, props: 0, autoExp: 1,
  // the radio: a sprung gas stick (DJI), the dead band round the centre, axes turned round, switches (46-radio.js)
  spring: 0, dead: 0.02, inv: { roll: 0, pitch: 0, yaw: 0, thr: 0 }, sw: { arm: null, turtle: null } });
const pro = { on: false, cfg: proDefaults(), thr: null, radio: false, wiz: null, tiltQ: new THREE.Quaternion(), ui: null, seen: '', profs: {},
  pid: { i: { roll: 0, pitch: 0, yaw: 0 }, m: { roll: 0, pitch: 0, yaw: 0 }, lp: { roll: 0, pitch: 0, yaw: 0 }, n: { roll: 0, pitch: 0, yaw: 0 } } };
/* a saved value is taken only where it has the shape of the default it replaces */
function proTake(def, v) {
  if (typeof def === 'number') return typeof v === 'number' && Number.isFinite(v) ? v : def;
  if (typeof def === 'string') return typeof v === 'string' ? v : def;
  if (Array.isArray(def)) return Array.isArray(v) && v.length === def.length ? def.map((x, i) => proTake(x, v[i])) : def;
  if (def && typeof def === 'object') { const o = {}; for (const k of Object.keys(def)) o[k] = proTake(def[k], v ? v[k] : undefined); return o; }
  return def;
}
/* ---- what is free and what needs the « Passe Pilote Pro » (decided 2 December 2026)
   Free for everyone: the acro mode, a USB radio and its assignment, calibration and switches, rates, PID, the throttle curve, the quads,
   the camera: the whole page of flight settings. The pass (`pro.on`: localStorage `drone-bureau-pro`, `?pro=1` / `?pro=0`) holds the tools
   only, one key each below; a feature asks `proHas(key)`. Later: strong AI rivals, cosmetics. */
const PRO_PASS = { export4k: 'Export 4K d\'un replay, image par image', longCircuits: 'Circuits de plus de 12 portes', circuitLibrary: 'Bibliothèque de circuits par niveau' };
const proHas = (feature) => !!PRO_PASS[feature] && pro.on;
const proSwOk = (w) => (w && typeof w === 'object' && (w.t === 'b' || w.t === 'a') && Number.isInteger(w.i) && w.i >= 0 && w.i < 64 && Number.isFinite(w.on) ? { t: w.t, i: w.i, on: w.on } : null);
const proMapOk = (m) => !!m && typeof m === 'object' && ['thr', 'yaw', 'pitch', 'roll'].every((k) => Array.isArray(m[k]) && m[k].length >= 2 && m[k].every((x) => typeof x === 'number' && Number.isFinite(x)));
(() => { try { const q = new URLSearchParams(location.search).get('pro'); if (q === '1' || q === '0') store.set('drone-bureau-pro', q); pro.on = store.get('drone-bureau-pro') === '1';
  const c = JSON.parse(store.get('drone-bureau-pro-reglages') || 'null'); if (c && typeof c === 'object') { pro.cfg = proTake(proDefaults(), c); pro.cfg.map = proMapOk(c.map) ? c.map : null;
    pro.cfg.sw = { arm: proSwOk(c.sw && c.sw.arm), turtle: proSwOk(c.sw && c.sw.turtle) };
    if (c.fm !== 2) { pro.cfg.twr = proDefaults().twr; pro.cfg.fm = 2; } }                       // settings of the first acro model: its thrust ratio meant another thing
  if (!['5', '3', '65'].includes(pro.cfg.quad)) pro.cfg.quad = '5'; if (!['rect', 'fpv', 'fish'].includes(pro.cfg.lens)) pro.cfg.lens = 'fpv'; if (!['hd', 'dvr'].includes(pro.cfg.look)) pro.cfg.look = 'hd'; if (!['off', 'o3', 'analog'].includes(pro.cfg.vtx)) pro.cfg.vtx = 'off'; pro.cfg.nd = [0, 1, 2].includes(pro.cfg.nd) ? pro.cfg.nd : 0;
  if (!PRO.RADIOS[pro.cfg.radio] || (pro.cfg.radio === 'custom' && !pro.cfg.map)) pro.cfg.radio = 'pad'; if (pro.cfg.model !== 'act') pro.cfg.model = 'bf';
  const p = JSON.parse(store.get('drone-bureau-pro-profils') || 'null'); if (p && typeof p === 'object') for (const k of Object.keys(p).slice(0, 24)) { const v = p[k]; if (v && (v.model === 'bf' || v.model === 'act') && Array.isArray(v.r) && v.r.length === 3 && v.r.every((a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x)))) pro.profs[k.slice(0, 28)] = v; } } catch { /* defaults */ } })();
function proSave() { store.set('drone-bureau-pro-reglages', JSON.stringify(pro.cfg)); pro.tiltQ.setFromAxisAngle(_rt.set(1, 0, 0), pro.cfg.tilt * DEG); }
pro.tiltQ.setFromAxisAngle(new V3(1, 0, 0), pro.cfg.tilt * DEG);
/* rates: x in -1..1 -> degrees per second. Betaflight's own formula (rcRate, superRate, expo), or its « Actual » one (centre, full, expo) */
function proBf(x, r) { const a = Math.abs(x); let c = x, rc = r[0]; if (r[2]) c = x * a * a * a * r[2] + x * (1 - r[2]); if (rc > 2) rc += 14.54 * (rc - 2); let w = 200 * rc * c; if (r[1]) w /= clamp(1 - a * r[1], 0.01, 1); return w; }
function proActual(x, r) { const a = Math.abs(x), e = a * (Math.pow(x, 5) * r[2] + x * (1 - r[2])); return x * r[0] + Math.max(0, r[1] - r[0]) * e; }
function proRate(x, axis) { const C = pro.cfg; return C.model === 'act' ? proActual(x, C.act[axis]) : proBf(x, C.bf[axis]); }
/* the throttle curve: the stick's travel 0..1 -> the share of the thrust asked for (start, end, middle and expo as in Betaflight) */
function proThr(t) { const [s, e, mid, ex] = pro.cfg.thr, m = clamp(mid / 100, 0.01, 0.99), x = ex / 100, d = t - m, y = d > 0 ? 1 - m : m, c = m + d * (1 - x + x * d * d / (y * y)); return clamp((s + (e - s) * c) / 100, 0, 1); }
/* the radio to read: the one the sticks were assigned on when it is plugged in, otherwise the first device with four axes */
function proPads() { let L = []; try { L = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter((g) => g && g.connected); } catch { /* blocked in a frame */ } return typeof radioExtra === 'function' ? L.concat(radioExtra()) : L; }
/* with several devices plugged in (a radio, a pad, a 3D mouse, a virtual device), the one that moved last is the one in the hands */
const proAct = new Map();
function proPad() { const L = proPads().filter((g) => g.axes.length >= 4); if (!L.length) return null;
  const now = performance.now(); for (const g of L) { const k = g.index + '|' + g.id, prev = proAct.get(k), a = Array.from(g.axes); if (!prev) proAct.set(k, { a, t: 0 }); else { if (a.some((v, i) => Math.abs(v - (prev.a[i] ?? v)) > 0.08)) { prev.t = now; prev.a = a; } } }
  const last = L.slice().sort((x, y) => (proAct.get(y.index + '|' + y.id)?.t || 0) - (proAct.get(x.index + '|' + x.id)?.t || 0))[0];
  return (pro.cfg.dev && L.find((g) => g.id === pro.cfg.dev)) || L.find((g) => g.mapping !== 'standard' && pro.cfg.radio !== 'pad' && proAct.get(g.index + '|' + g.id)?.t) || (proAct.get(last.index + '|' + last.id)?.t ? last : null) || L.find((g) => g.mapping !== 'standard' && pro.cfg.radio !== 'pad') || L[0]; }
/* the four sticks read from a radio: null when the radio is a plain game pad, or not there */
function proRadio(gp) {
  if (pro.cfg.radio === 'pad') return null; const M = pro.cfg.radio === 'custom' ? pro.cfg.map : PRO.RADIOS[pro.cfg.radio][1]; if (!M) return null;
  // each axis: [index, sign, low end, high end, centre]; the centre (where the stick rests) may sit off the middle of the travel
  const A = gp.axes, C = pro.cfg, get = (k) => { const m = M[k]; if (!m || m[0] >= A.length) return null; const lo = m[2] ?? -1, hi = m[3] ?? 1, mid = k !== 'thr' && Number.isFinite(m[4]) ? clamp(m[4], lo + 0.05, hi - 0.05) : (lo + hi) / 2, x = A[m[0]];
    const v = clamp(x >= mid ? (x - mid) / Math.max(0.05, hi - mid) : (x - mid) / Math.max(0.05, mid - lo), -1, 1) * m[1]; return C.inv[k] ? -v : v; };
  const t = get('thr'), y = get('yaw'), p = get('pitch'), r = get('roll'); if (t === null || y === null || p === null || r === null) return null;
  const db = clamp(C.dead, 0, 0.2), c = (v) => (Math.abs(v) <= db ? 0 : Math.sign(v) * (Math.abs(v) - db) / (1 - db)); return { thr: (t + 1) / 2, yaw: c(y), pitch: c(p), roll: c(r) };
}
/* the rate loop: for each axis the gap between the rate asked for and the rate she has becomes a torque (P), with what the gap has
   added up to (I, held back while the stick moves) and against her own angular acceleration (D); the motors follow with a lag and a limit.
   Stepped at 480 Hz or finer whatever the frame. */
function proPid(dt, sp) {
  const d = drone, S = pro.pid, C = pro.cfg.pid, P = PRO.PID, n = Math.max(1, Math.ceil(dt * 480 - 1e-6)), h = dt / n, kM = 1 - Math.exp(-h / P.TAU), kL = 1 - Math.exp(-h * 60), kN = 1 - Math.exp(-h * 75);
  const unit = world.city && city.col ? city.col.S : 1, sink = -(d.vel.x * _up.x + d.vel.y * _up.y + d.vel.z * _up.z) * unit, wash = pro.cfg.wash * clamp((sink - 2) / 6, 0, 1) * clamp(d.thrust / G, 0, 1.5);      // she sinks through the air her propellers have just stirred
  const w = { pitch: d.pr, roll: d.rr, yaw: d.yawRate };
  for (let s = 0; s < n; s++) for (const a of PRO.AXES) {
    const g = C[a], e = sp[a] - w[a]; S.lp[a] += (sp[a] - S.lp[a]) * kL;
    const relax = clamp(1 - Math.abs(sp[a] - S.lp[a]) / 0.7, 0, 1), lim = P.LIM[a];
    let u = P.KP[a] * g[0] * e + S.i[a] - P.KD * g[2] * S.m[a];
    if (Math.abs(u) < lim) S.i[a] = clamp(S.i[a] + P.KI[a] * g[1] * e * h * relax, -30, 30);
    u = clamp(u, -lim, lim); S.m[a] += (u - S.m[a]) * kM;
    if (wash > 0) S.n[a] += ((Math.random() * 2 - 1) * (a === 'yaw' ? 14 : 55) * wash - S.n[a]) * kN; else S.n[a] *= 1 - kN;
    w[a] += (S.m[a] + S.n[a]) * h;
  }
  d.pr = w.pitch; d.rr = w.roll; d.yawRate = w.yaw;
}
function proPidReset() { const S = pro.pid; for (const a of PRO.AXES) S.i[a] = S.m[a] = S.lp[a] = S.n[a] = 0; if (typeof acroReset === 'function') acroReset(); }
/* acro: the quad of 45-acro.js (motors, mixer, Betaflight's rate loop, the air, the pack) */
function flyAcro(dt) { acroFly(dt); }
const proRaw = () => settings.mode === 'manual' || settings.mode === 'acro';                      // the two ways of flying where nothing levels or aims for the pilot
const proAngle = () => pro.cfg.angle * DEG;                                     // how far the manual mode lets her lean

/* ---- a radio plugged in: said at once, so that a pilot knows the browser has seen it (it shows a device only once a stick has moved) */
const proShort = (id) => String(id || 'sans nom').replace(/\s*\((STANDARD GAMEPAD )?Vendor:.*$/i, '').slice(0, 38) || 'sans nom';
window.addEventListener('gamepadconnected', (e) => {
  const g = e.gamepad, radio = g.mapping !== 'standard' && g.axes.length >= 4; pro.seen = g.id;
  if (radio && (pro.cfg.radio === 'pad' || (pro.cfg.radio === 'custom' && pro.cfg.dev && pro.cfg.dev !== g.id))) toast(`Radio vue : ${proShort(g.id)} · menu, « Réglages de vol », « Assigner les manches »`);
  else toast(`${radio ? 'Radio' : 'Manette'} vue : ${proShort(g.id)}`);
  proUi();
});
window.addEventListener('gamepaddisconnected', (e) => { toast(`Débranchée : ${proShort(e.gamepad.id)}`); proUi(); });

/* ---- assigning a radio by hand: one stick after the other, the axis that moves is the stick.
   The gas is found by its travel, from one end to the other and held at the top: that works whether the stick stays where it is put
   or springs back to the middle. The three others are found by their throw from the rest position. */
function proWizard() {
  if (pro.wiz) { clearInterval(pro.wiz.timer); pro.wiz = null; proUi(); return; }
  const gp = proPad(); if (!gp) { toast('Aucune radio vue : branchez-la en USB, allumée, et bougez un manche'); return; }
  const W = pro.wiz = { i: 0, map: {}, dev: gp.id, base: gp.axes.slice(), lo: gp.axes.slice(), hi: gp.axes.slice(), hold: 0, rest: 0, timer: 0, last: performance.now() };
  W.timer = setInterval(() => {
    const now = performance.now(), h = Math.min(0.5, (now - W.last) / 1000); W.last = now;                                    // real time: a busy page ticks late
    const g = proPads().find((x) => x.id === W.dev); if (!g) return; const A = g.axes, [key] = PRO.STEPS[W.i], used = new Set(Object.values(W.map).map((m) => m[0]));
    if (W.rest > 0) { W.rest -= h; if (W.rest <= 0) { W.base = A.slice(); W.lo = A.slice(); W.hi = A.slice(); } proUi(); return; }       // between two sticks: let go, then the rest position is read again
    let best = -1, span = 0; for (let a = 0; a < A.length; a++) { W.lo[a] = Math.min(W.lo[a], A[a]); W.hi[a] = Math.max(W.hi[a], A[a]); const s = key === 'thr' ? W.hi[a] - W.lo[a] : Math.abs(A[a] - W.base[a]); if (!used.has(a) && s > span) { span = s; best = a; } }
    const atEnd = best >= 0 && (W.hi[best] - A[best] < 0.12 || A[best] - W.lo[best] < 0.12), ok = key === 'thr' ? span > 1.2 && atEnd : span > 0.6; W.hold = best >= 0 && ok ? W.hold + h : 0;
    if (W.hold >= 0.5) {
      if (key === 'thr') W.map.thr = [best, W.hi[best] - A[best] < A[best] - W.lo[best] ? 1 : -1, +W.lo[best].toFixed(3), +W.hi[best].toFixed(3)];
      else { const s = Math.sign(A[best] - W.base[best]) || 1, half = Math.abs(A[best] - W.base[best]); W.map[key] = [best, s, +(W.base[best] - half).toFixed(3), +(W.base[best] + half).toFixed(3), +W.base[best].toFixed(3)]; }
      W.i++; W.hold = 0; W.rest = 1.2;
      if (W.i >= PRO.STEPS.length) { clearInterval(W.timer); pro.cfg.map = W.map; pro.cfg.dev = W.dev; pro.cfg.radio = 'custom'; pro.wiz = null; proSave(); toast('Radio assignée : essayez les manches, les barres doivent suivre'); } }
    proUi();
  }, 50);
  proUi();
}

/* ---- the page of flight settings (the button « Réglages de vol » of the menu): one card per subject, numbers typed or stepped */
function proBuild() {
  const B = $('pro-body'), U = pro.ui = { sync: [], max: {} }, C = () => pro.cfg, el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids); return e; };
  const sel = (id, opts) => { const s = el('select', { id }); for (const [v, t] of opts) s.append(el('option', { value: v, textContent: t })); return s; };
  const card = (title, cls, ...kids) => el('section', { className: 'pro-card ' + (cls || '') }, el('h3', { textContent: title }), ...kids);
  const num = (label, min, max, step, get, set, list) => { const i = el('input', { type: 'number', min, max, step, value: get(), ariaLabel: label, title: label }); i.addEventListener('input', () => { const v = +i.value; if (i.value === '' || !Number.isFinite(v)) return; set(clamp(v, min, max)); proSave(); proDraw(); });
    i.addEventListener('change', () => { i.value = get(); }); (list || U.sync).push(() => { if (document.activeElement !== i) i.value = get(); }); return i; };
  const slide = (label, min, max, step, get, set, unit) => { const out = el('output'), r = el('input', { type: 'range', min, max, step, value: get() }), show = () => { out.textContent = `${(+r.value).toLocaleString('fr-FR')}${unit || ''}`; }; r.addEventListener('input', () => { set(+r.value); show(); proSave(); proDraw(); }); show(); U.sync.push(() => { r.value = get(); show(); }); return el('label', { className: 'pro-row' }, el('span', { textContent: label }), r, out); };
  const head = (...names) => names.map((n) => el('b', { textContent: n }));
  // radio
  U.radio = sel('pro-radio', Object.entries(PRO.RADIOS).map(([k, v]) => [k, v[0]])); U.radio.addEventListener('change', () => { if (U.radio.value === 'custom' && !C().map) { proWizard(); U.radio.value = C().radio; return; } C().radio = U.radio.value; proSave(); proUi(); });
  U.assign = el('button', { type: 'button', textContent: 'Assigner les manches…' }); U.assign.addEventListener('click', proWizard);
  U.live = el('p', { className: 'pro-live' }); U.step = el('p', { className: 'pro-step', hidden: true }); U.sticks = el('canvas', { width: 250, height: 110, className: 'pro-sticks' });
  // rates: a table per axis, the top speed each line gives, the three curves
  U.model = sel('pro-model', [['bf', 'Betaflight'], ['act', 'Actual']]); U.model.addEventListener('change', () => { C().model = U.model.value; proSave(); rates(); proUi(); });
  U.rates = el('div', { className: 'pro-grid g5' }); U.curve = el('canvas', { width: 300, height: 170, className: 'pro-curve' });
  const rates = () => { const act = C().model === 'act', key = act ? 'act' : 'bf', lim = act ? [[10, 400, 5], [100, 1600, 10], [0, 1, 0.05]] : [[0.1, 2.55, 0.01], [0, 0.99, 0.01], [0, 1, 0.01]], names = act ? ['Centre', 'Max', 'Expo'] : ['RC Rate', 'Rate', 'RC Expo'];
    U.rates.textContent = ''; U.rs = []; U.rates.append(el('span'), ...head(...names, 'Vitesse max'));
    for (const a of PRO.AXES) { U.max[a] = el('output'); U.rates.append(el('span', { textContent: PRO.AXIS_FR[a], style: `border-left:3px solid ${PRO.AXIS_COL[a]};padding-left:6px` }), ...[0, 1, 2].map((k) => num(`${PRO.AXIS_FR[a]} · ${names[k]}`, lim[k][0], lim[k][1], lim[k][2], () => C()[key][a][k], (v) => { C()[key][a][k] = v; }, U.rs)), U.max[a]); } };
  rates(); U.rebuild = rates;
  // sets of rates kept by name
  U.prof = el('select', { id: 'pro-prof' }); U.pname = el('input', { type: 'text', maxLength: 28, placeholder: 'Nom du profil', ariaLabel: 'Nom du profil de rates' });
  const btn = (text, fn) => { const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', fn); return b; };
  U.profs = () => { const cur = U.prof.value; U.prof.textContent = ''; for (const [k, v] of Object.entries(PRO.PROFILES)) U.prof.append(el('option', { value: 'b:' + k, textContent: v[0] })); for (const k of Object.keys(pro.profs)) U.prof.append(el('option', { value: 'u:' + k, textContent: '★ ' + k })); if ([...U.prof.options].some((o) => o.value === cur)) U.prof.value = cur; U.pdel.disabled = !U.prof.value.startsWith('u:'); };
  const keepProfs = () => store.set('drone-bureau-pro-profils', JSON.stringify(pro.profs));
  U.papply = btn('Appliquer le profil', () => { const v = U.prof.value, id = v.slice(2); if (v.startsWith('b:')) { const p = PRO.PROFILES[id]; C().model = 'bf'; PRO.AXES.forEach((a, i) => { C().bf[a] = p[i + 1].slice(); }); } else { const p = pro.profs[id]; if (!p) return; C().model = p.model; PRO.AXES.forEach((a, i) => { C()[p.model][a] = p.r[i].slice(); }); } proSave(); rates(); proUi(); toast('Rates appliqués'); });
  U.psave = btn('Sauvegarder le profil', () => { const name = U.pname.value.trim().slice(0, 28); if (!name) { U.pname.focus(); toast('Donnez un nom au profil'); return; } if (!pro.profs[name] && Object.keys(pro.profs).length >= 24) { toast('24 profils au plus : supprimez-en un'); return; } const m = C().model; pro.profs[name] = { model: m, r: PRO.AXES.map((a) => C()[m][a].slice()) }; keepProfs(); U.profs(); U.prof.value = 'u:' + name; U.pdel.disabled = false; U.pname.value = ''; toast(`Profil « ${name} » gardé`); });
  U.pdel = btn('Supprimer le profil', () => { const v = U.prof.value; if (!v.startsWith('u:')) return; delete pro.profs[v.slice(2)]; keepProfs(); U.profs(); });
  U.prof.addEventListener('change', () => { U.pdel.disabled = !U.prof.value.startsWith('u:'); }); U.profs();
  // the rate loop: P, I, D and feedforward per axis, TPA
  const pid = el('div', { className: 'pro-grid g5' }, el('span'), ...head('P', 'I', 'D', 'F'));
  for (const a of PRO.AXES) pid.append(el('span', { textContent: PRO.AXIS_FR[a] }), ...[0, 1, 2].map((k) => num(`${PRO.AXIS_FR[a]} · ${'PID'[k]}`, 0, 250, 1, () => C().pid[a][k], (v) => { C().pid[a][k] = Math.round(v); })), num(`${PRO.AXIS_FR[a]} · F`, 0, 500, 1, () => C().ff[a], (v) => { C().ff[a] = Math.round(v); }));
  const tpa = el('div', { className: 'pro-grid g4' }, el('b', { textContent: 'TPA %' }), num('TPA, part du D retirée à plein gaz', 0, 100, 1, () => C().tpa[0], (v) => { C().tpa[0] = Math.round(v); }), el('b', { textContent: 'Seuil gaz' }), num('TPA, seuil des gaz', 1000, 2000, 10, () => C().tpa[1], (v) => { C().tpa[1] = Math.round(v); }));
  // small helpers of the new cards: a box to tick, a list to choose from
  const chk = (label, get, set, title) => { const i = el('input', { type: 'checkbox', checked: !!get() }); i.addEventListener('change', () => { set(i.checked ? 1 : 0); proSave(); proUi(); }); U.sync.push(() => { i.checked = !!get(); }); return el('label', { className: 'pro-chk', title: title || '' }, i, el('span', { textContent: label })); };
  const pick = (label, opts, get, set) => { const s = sel('', opts); s.value = get(); s.addEventListener('change', () => { set(s.value); proSave(); proUi(); }); U.sync.push(() => { s.value = get(); }); return el('label', { className: 'pro-row' }, el('span', { textContent: label }), s); };
  // the quad: which one, and what can be changed of it
  U.hover = el('p', { className: 'pro-note pro-live' });
  const quad = pick('Quad', Object.entries(ACRO.QUADS).map(([k, q]) => [k, q.name]), () => C().quad, (v) => { C().quad = v; C().twr = ACRO.QUADS[v].twr; acroNewPack(); toast(`${ACRO.QUADS[v].name} : poussée ${ACRO.QUADS[v].twr} × son poids`); });
  // the radio: its travels, its switches, a DJI radio over USB, what the computer says of a device
  const radioBtns = el('div', { className: 'circ-btns' }, U.assign, btn('Calibrer les courses…', () => radioCalibrate()), btn('Interrupteurs…', () => radioSwitches()), btn('DJI RC-N1 / RC231 (USB)…', () => radioDji()), btn('Diagnostic USB…', () => radioHid()));
  const inv = el('div', { className: 'pro-chks' }, el('span', { textContent: 'Inverser :' }), ...['thr', 'yaw', 'pitch', 'roll'].map((k) => chk({ thr: 'Gaz', yaw: 'Lacet', pitch: 'Tangage', roll: 'Roulis' }[k], () => C().inv[k], (v) => { C().inv[k] = v; })));
  U.sw = el('p', { className: 'pro-live' }); U.hid = el('p', { className: 'pro-live', hidden: true });
  // gas
  const TH = ['Début', 'Fin', 'Mid', 'Expo'], gas = el('div', { className: 'pro-grid g4' }, ...TH.flatMap((n, k) => [el('b', { textContent: n }), num('Gaz · ' + n, 0, 100, 1, () => C().thr[k], (v) => { C().thr[k] = Math.round(v); })]));
  U.gcurve = el('canvas', { width: 300, height: 130, className: 'pro-curve' });
  U.reset = btn('Paramètres par défaut', () => { const keep = { radio: C().radio, map: C().map, dev: C().dev, sw: C().sw, inv: C().inv, spring: C().spring, dead: C().dead }; pro.cfg = Object.assign(proDefaults(), keep); proSave(); rates(); proUi(); toast('Rates, PID, gaz et drone remis aux valeurs par défaut'); });
  U.close = btn('Fermer', proClose);
  B.append(
    card('Radio', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Type' }), U.radio), radioBtns, U.step, U.sticks, U.live, U.sw, U.hid,
      el('div', { className: 'pro-chks' }, chk('Gaz à ressort (revient au centre : DJI…)', () => C().spring, (v) => { C().spring = v; }, 'Le centre du manche de gaz tient le quad en l\'air, comme au clavier'), el('label', { className: 'pro-chk' }, el('span', { textContent: 'Zone morte' }), num('Zone morte des manches', 0, 0.2, 0.01, () => C().dead, (v) => { C().dead = v; }))), inv),
    card('Quad (mode Acro)', '', quad, U.hover, slide('Poussée pour le poids', 1.5, 14, 0.1, () => C().twr, (v) => { C().twr = v; }, ' ×'), slide('Traînée', 0.4, 1.6, 0.05, () => C().drag, (v) => { C().drag = v; }, ' ×'), slide('Turbulences en descente', 0, 2, 0.1, () => C().wash, (v) => { C().wash = v; }, ' ×'), slide('Résiste aux chocs jusqu\'à', 4, 30, 1, () => C().solid, (v) => { C().solid = v; }, ' m/s'),
      el('div', { className: 'pro-chks' }, chk('Échelle réelle', () => C().reel, (v) => { C().reel = v; }, 'La ville est à 1:4 : en acro, le quad y vole en mètres réels (gravité, poussée, traînée)'), chk('Air mode', () => C().air, (v) => { C().air = v; }, 'Toute l\'autorité des moteurs gardée à gaz coupés'), chk('Batterie (chute de tension)', () => C().batt, (v) => { C().batt = v; acroNewPack(); }), chk('Turtle sans interrupteur', () => C().turtle, (v) => { C().turtle = v; }, 'Sur le dos au sol : le manche de roulis ou de tangage la retourne'), chk('Dégâts d\'hélice progressifs', () => C().dmg, (v) => { C().dmg = v; if (!v && typeof realismeRepair === 'function') realismeRepair(); }, 'Un frottement appuyé tord une pale (vibrations et sifflement jusqu\'au retour ou au sol)'))),
    card('Caméra FPV', '', slide('Inclinaison', 0, 60, 1, () => C().tilt, (v) => { C().tilt = v; }, '°'), slide('Champ de vision (16:9)', 80, 160, 1, () => C().fov, (v) => { C().fov = v; }, '°'),
      pick('Objectif', [['rect', 'Rectiligne'], ['fpv', 'Grand-angle FPV'], ['fish', 'Fisheye']], () => C().lens, (v) => { C().lens = v; }),
      pick('Image', [['hd', 'Numérique HD'], ['dvr', 'Analogique (DVR)']], () => C().look, (v) => { C().look = v; }),
      pick('Liaison vidéo (VTX)', [['off', 'Parfaite (sans perte)'], ['o3', 'Numérique O3 (débit adaptatif)'], ['analog', 'Analogique 5,8 GHz (neige & obstacles)']], () => C().vtx, (v) => { C().vtx = v; }),
      pick('Flou cinéma (filtre ND)', [['0', 'Coupé'], ['1', 'ND16 · léger'], ['2', 'ND32 · cinéma']], () => String(C().nd || 0), (v) => { C().nd = +v; }),
      el('div', { className: 'pro-chks' },
        chk('Hélices dans le champ (FPV)', () => C().props, (v) => { C().props = v; }, 'Bouts d\'hélices avant et entretoises visibles dans les coins bas selon l\'inclinaison'),
        chk('Exposition automatique (CMOS)', () => C().autoExp, (v) => { C().autoExp = v; if (!v && typeof realisme !== 'undefined' && realisme.expActive) { realisme.expActive = false; if (world.city && amb.on) renderer.toneMappingExposure = AMBIANCES[amb.id].exposure; } }, 'Adapte l\'exposition en sortant de l\'ombre ou face au soleil'))),
    card('Rates', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Modèle sélectionné' }), U.model), U.rates, U.curve),
    card('Profils de rates', '', U.prof, el('div', { className: 'circ-btns' }, U.papply), U.pname, el('div', { className: 'circ-btns' }, U.psave, U.pdel)),
    card('PID', '', pid, tpa, el('p', { className: 'pro-note', textContent: 'La boucle de Betaflight, mêmes échelles. P bas : mou ; P haut avec peu de D : elle vibre. I tient contre le vent et les turbulences ; F donne d\'avance le couple que demande le manche. TPA retire du D à plein gaz.' })),
    card('Mode stabilisé (Manuel)', '', el('label', { className: 'pro-row' }, el('span', { textContent: 'Angle limite' }), num('Angle limite', 20, 80, 1, () => C().angle, (v) => { C().angle = Math.round(v); }), el('output', { textContent: '°' }))),
    card('Gaz', '', gas, U.gcurve, el('label', { className: 'pro-row' }, el('span', { textContent: 'Ralenti des moteurs en vol' }), num('Ralenti des moteurs', 0, 0.2, 0.01, () => C().idle, (v) => { C().idle = v; }), el('output'))),
  );
  $('pro-foot').append(U.close, U.reset);
  setInterval(proLive, 100);
}
/* the curves: the three rates over the whole stick, and the throttle */
function proDraw() {
  const U = pro.ui; if (!U || $('proset').hidden) return; const ink = 'rgba(243,239,228,.3)';
  { const c = U.curve, x = c.getContext('2d'), W = c.width, H = c.height, top = Math.max(200, ...PRO.AXES.map((a) => Math.abs(proRate(1, a)))); x.clearRect(0, 0, W, H);
    x.strokeStyle = ink; x.lineWidth = 1; x.beginPath(); x.moveTo(W / 2 + 0.5, 0); x.lineTo(W / 2 + 0.5, H); x.moveTo(0, H / 2 + 0.5); x.lineTo(W, H / 2 + 0.5); x.stroke(); x.font = '11px ui-monospace, monospace'; x.fillStyle = 'rgba(243,239,228,.75)'; x.textAlign = 'right'; x.fillText(`${Math.round(top)} deg/s`, W / 2 - 5, 12);
    PRO.AXES.forEach((a, k) => { x.strokeStyle = PRO.AXIS_COL[a]; x.lineWidth = 2; x.globalAlpha = 0.9; x.beginPath(); for (let i = 0; i <= 80; i++) { const s = i / 40 - 1, y = H / 2 - proRate(s, a) / top * (H / 2 - 6) + (k - 1) * 0.8; i ? x.lineTo(i / 80 * (W - 4) + 2, y) : x.moveTo(2, y); } x.stroke(); }); x.globalAlpha = 1;
    for (const a of PRO.AXES) if (U.max[a]) U.max[a].textContent = String(Math.round(Math.abs(proRate(1, a)))); }
  if (U.hover) { const Q = acroQuad(), C = pro.cfg; U.hover.textContent = `${Math.round(Q.m * 1000)} g · ${(C.twr * Q.m * G / 4 / G * 1000).toFixed(0)} g de poussée par moteur · vol stationnaire vers ${Math.round(acroHover() * 100)} % de gaz · ${Q.cells}S ${Q.mah} mAh`; }
  { const c = U.gcurve, x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); x.strokeStyle = ink; x.lineWidth = 1; x.strokeRect(0.5, 0.5, W - 1, H - 1); x.beginPath(); x.moveTo(W / 2 + 0.5, 0); x.lineTo(W / 2 + 0.5, H); x.moveTo(0, H / 2 + 0.5); x.lineTo(W, H / 2 + 0.5); x.stroke();
    x.strokeStyle = '#ff7a1a'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 60; i++) { const y = H - 3 - proThr(i / 60) * (H - 6); i ? x.lineTo(i / 60 * (W - 4) + 2, y) : x.moveTo(2, y); } x.stroke(); }
}
/* what the browser sees, shown while the page is open: every device, its raw axes, and the four sticks as the game reads them */
function proLive() {
  const U = pro.ui; if (!U || $('proset').hidden) return; const all = proPads(), gp = proPad(), c = U.sticks, x = c.getContext('2d'), R = gp ? proRadio(gp) : null;
  x.clearRect(0, 0, c.width, c.height);
  for (const [k, cx] of [[0, 60], [1, 190]]) { x.strokeStyle = 'rgba(243,239,228,.6)'; x.lineWidth = 1; x.strokeRect(cx - 45.5, 9.5, 91, 91); x.setLineDash([3, 3]); x.beginPath(); x.moveTo(cx, 10); x.lineTo(cx, 100); x.moveTo(cx - 45, 55); x.lineTo(cx + 45, 55); x.stroke(); x.setLineDash([]);
    if (R) { const sx = k ? R.roll : R.yaw, sy = k ? R.pitch : R.thr * 2 - 1; x.fillStyle = '#ff7a1a'; x.beginPath(); x.arc(cx + sx * 42, 55 - sy * 42, 5, 0, 6.2832); x.fill(); } }
  if (!all.length) { const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    U.live.textContent = 'Aucune radio ni manette vue. ' + (safari ? 'Safari ne montre pas les radios USB : ouvrez le jeu dans Chrome, Edge ou Firefox.' : 'Branchez-la en USB, allumée, puis bougez un manche à fond : le navigateur ne la montre qu\'après. Cette page doit rester au premier plan.'); return; }
  const line = (g) => `${proShort(g.id)} · ${g.axes.length} axes, ${g.buttons.length} boutons` + (g.axes.length < 4 ? ' (pas assez d\'axes pour une radio)' : '');
  let t = all.map(line).join('  |  ');
  if (gp) { t += ` · axes ${Array.from(gp.axes, (v, i) => `${i}:${v >= 0 ? '+' : ''}${v.toFixed(2)}`).join(' ')}`; t += R ? ` · gaz ${Math.round(R.thr * 100)} %` : pro.cfg.radio === 'pad' ? (gp.mapping !== 'standard' ? ' · pas encore assignée : « Assigner les manches »' : ' · lue comme une manette de jeu') : ' · pas assez d\'axes pour ce réglage'; }
  U.live.textContent = t; if (U.sw) U.sw.textContent = radioSwLine();
}
function proOpen() { $('proset').hidden = false; proUi(); pro.ui.close.focus?.(); $('proset').scrollTop = 0; }
function proClose() { if (pro.wiz) proWizard(); $('proset').hidden = true; $('btn-pro').focus?.(); }
function proUi() {
  $('btn-pro').hidden = false; $('mode-acro').hidden = false; $('rp-4k').hidden = !proHas('export4k'); if ($('proset').hidden) return; if (!pro.ui) proBuild(); const U = pro.ui, W = pro.wiz;
  U.radio.value = pro.cfg.radio; U.model.value = pro.cfg.model; U.sync.forEach((f) => f()); U.rs.forEach((f) => f()); U.assign.textContent = W ? 'Annuler l\'assignation' : 'Assigner les manches…';
  const RW = typeof radioWizText === 'function' ? radioWizText() : ''; U.step.hidden = !W && !RW; if (RW) U.step.textContent = RW; if (W) U.step.textContent = W.rest > 0 ? `${W.i} sur 4 · relâchez les manches…` : `${W.i + 1} sur 4 · ${PRO.STEPS[W.i][1]}, et tenez-le une demi-seconde`;
  proDraw();
}
$('btn-pro').addEventListener('click', proOpen);
$('proset').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); proClose(); } else e.stopPropagation(); });

/* ---- a replay written to a film, frame after frame (the button « Export 4K » of the replay)
   Not a recording of the screen: the renderer is set to the size of the film (3840 × 2160, or the largest the browser's encoder takes),
   the replay is stepped a thirtieth of a second at a time however long each frame takes to draw, and every frame goes through WebCodecs
   into an MP4 (vendor/mp4-muxer, MIT). Written straight to a file the pilot chooses where the browser allows it, otherwise kept in
   memory and downloaded. No sound. A second press stops it and keeps what is done. */
function proDrawPilotHud(g, W, H, uu = 0) {      // uu: the unit (a 1080p line), given by an upright clip (70-clip.js), else H / 1080
  const u = uu || H / 1080, d = drone, car = isCar(), acro = typeof fosd !== 'undefined' && fosd.on && fosd.cv;
  const txt = (s, x, y, sz, align = 'left', col = '#f3efe4', font = 'osd') => {
    if (!s) return;
    g.font = font === 'display'
      ? `800 ${sz.toFixed(1)}px "Big Shoulders Display", "Arial Narrow", sans-serif`
      : `400 ${sz.toFixed(1)}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.lineWidth = Math.max(2, sz * 0.17); g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineJoin = 'round';
    g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
  };
  const rrect = (x, y, w, h, r) => {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r);
    else g.rect(x, y, w, h);
  };
  const drawPointer = (pos, label, near, col) => {
    _t.copy(pos).applyMatrix4(camera.matrixWorldInverse);
    const tanH = Math.tan(camera.fov * DEG / 2), front = _t.z < -0.02;
    const sx = front ? _t.x / (-_t.z * tanH * camera.aspect) : 0, sy = front ? _t.y / (-_t.z * tanH) : 0;
    const vis = front && Math.abs(sx) < 0.9 && Math.abs(sy) < 0.84;
    if (vis && _t.length() < near) return;
    let ax, ay, rot;
    if (vis) {
      ax = W / 2 + sx * W / 2; ay = H / 2 - sy * H / 2; rot = Math.PI;
    } else {
      const a = front ? Math.atan2(_t.x, _t.y) : Math.atan2(_t.x, -Math.max(_t.z, 0.35 * Math.abs(_t.x), 1e-3));
      const R = Math.min(W, H) * 0.34;
      ax = W / 2 + Math.sin(a) * R; ay = H / 2 - Math.cos(a) * R; rot = a;
    }
    const tw = (vis ? 11 : 15) * u, th = (vis ? 22 : 32) * u;
    g.save(); g.translate(ax, ay);
    if (vis) g.translate(0, -28 * u);
    g.rotate(rot);
    g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.78)'; g.lineWidth = 2.4 * u;
    g.beginPath(); g.moveTo(0, -th * 0.55); g.lineTo(tw, th * 0.45); g.lineTo(-tw, th * 0.45); g.closePath(); g.fill(); g.stroke();
    g.restore();
    txt(label.toUpperCase(), ax, vis ? ay - 62 * u : ay + 30 * u, 17 * u, 'center', col);
  };

  // 1. Analog FPV crash static & combat screenflash (screen blend, exact live match)
  if (osd.staticLvl > 0.02) {
    const stCv = $('static');
    if (stCv && stCv.width > 0) {
      g.save(); g.globalAlpha = clamp(osd.staticLvl, 0, 1); g.globalCompositeOperation = 'screen';
      g.imageSmoothingEnabled = false; g.drawImage(stCv, 0, 0, W, H); g.restore();
    }
  }
  if (typeof cannon !== 'undefined' && cannon.flashA > 0.01) {
    g.save(); g.globalAlpha = clamp(cannon.flashA, 0, 1); g.globalCompositeOperation = 'screen';
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    gr.addColorStop(0, '#fff6e0'); gr.addColorStop(0.7, '#ffb050'); gr.addColorStop(1, 'rgba(255,176,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  }

  // 2. Acro FPV goggles screen OR Standard top-left race OSD + horizon + sticks
  const total = world.gates.length, lvOn = livOn(), pad = 24 * u;
  if (acro) {
    g.drawImage(fosd.cv, 0, 0, W, H);
  } else {
    // Top-left: race clock, gates (with orange number) & progress pips
    const clk = lvOn ? mmss(liv.clock) : total ? fmt(game.time) : '';
    if (clk) txt(clk, pad, pad + 24 * u, 48 * u, 'left', '#f3efe4');
    const gy = pad + (clk ? 68 : 22) * u;
    if (lvOn) {
      txt(`SERVICE · ${liv.n} LIVRÉ${liv.n > 1 ? 'S' : ''}`, pad, gy, 21 * u, 'left', '#f3efe4');
    } else if (total) {
      const pre = 'PORTE ', num = String(Math.min(game.next + 1, total)), suf = `/${total}`;
      g.font = `400 ${(21 * u).toFixed(1)}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`;
      const wPre = g.measureText(pre).width, wNum = g.measureText(num).width;
      txt(pre, pad, gy, 21 * u, 'left', '#f3efe4');
      txt(num, pad + wPre, gy, 21 * u, 'left', '#ff7a1a');
      txt(suf, pad + wPre + wNum, gy, 21 * u, 'left', '#f3efe4');
    } else {
      txt(car ? 'BALADE LIBRE' : 'VOL LIBRE', pad, gy, 21 * u, 'left', '#f3efe4');
    }
    if (total && !lvOn) {
      const pw = Math.min(22 * u, Math.max(8 * u, (420 * u) / Math.max(1, total) - 5 * u)), ph = 7 * u, gap = 5 * u, py = pad + 90 * u;
      for (let i = 0; i < total; i++) {
        const px = pad + i * (pw + gap);
        g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(px - u, py - u, pw + 2 * u, ph + 2 * u);
        g.fillStyle = i < game.next ? '#35d07f' : i === game.next ? '#ff7a1a' : 'rgba(243,239,228,.32)';
        g.fillRect(px, py, pw, ph);
      }
    }
    // Center FPV artificial horizon & dot
    if (rp.onboard && !car && d.state !== 'held') {
      camera.matrixWorld.extractBasis(_cr, _cu, _cf);
      const roll = Math.atan2(_cr.y, _cu.y), off = Math.asin(clamp(-_cf.y, -1, 1)) * H / (camera.fov * DEG);
      if (Math.abs(off) < H * 0.45) {
        g.save(); g.translate(W / 2, H / 2); g.rotate(roll); g.translate(0, off);
        g.lineWidth = 3.5 * u; g.strokeStyle = 'rgba(0,0,0,.7)';
        g.beginPath(); g.moveTo(-125 * u, 0); g.lineTo(-30 * u, 0); g.moveTo(30 * u, 0); g.lineTo(125 * u, 0); g.stroke();
        g.lineWidth = 1.8 * u; g.strokeStyle = 'rgba(243,239,228,.88)'; g.stroke();
        g.restore();
      }
      g.lineWidth = 3 * u; g.strokeStyle = '#000'; g.beginPath(); g.arc(W / 2, H / 2, 4.5 * u, 0, 6.2832); g.stroke();
      g.lineWidth = 1.6 * u; g.strokeStyle = '#f3efe4'; g.beginPath(); g.arc(W / 2, H / 2, 4.5 * u, 0, 6.2832); g.stroke();
    }
    // Bottom-center: Mode Manuel live joysticks (quad) OR Scooter turbo/kmh bar (car)
    if (settings.craft === 'quad' && d.state !== 'held') {
      const box = 114 * u, gap = 92 * u, by = H - 48 * u - box, cx = W / 2, R = box * 0.41;
      const drawStick = (bx, sx, sy, label) => {
        rrect(bx, by, box, box, 7 * u); g.fillStyle = 'rgba(8,16,24,.44)'; g.fill();
        g.lineWidth = 2 * u; g.strokeStyle = 'rgba(255,255,255,.86)'; g.stroke();
        g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(255,255,255,.35)';
        g.beginPath(); g.moveTo(bx + box / 2, by + 2 * u); g.lineTo(bx + box / 2, by + box - 2 * u);
        g.moveTo(bx + 2 * u, by + box / 2); g.lineTo(bx + box - 2 * u, by + box / 2); g.stroke();
        const dx = bx + box / 2 + clamp(sx, -1, 1) * R, dy = by + box / 2 - clamp(sy, -1, 1) * R;
        g.beginPath(); g.arc(dx, dy, 10 * u, 0, 6.2832); g.fillStyle = 'rgba(255,122,26,.28)'; g.fill();
        g.beginPath(); g.arc(dx, dy, 8.2 * u, 0, 6.2832); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill();
        g.beginPath(); g.arc(dx, dy, 6.6 * u, 0, 6.2832); g.fillStyle = '#ff7a1a'; g.fill();
        txt(label, bx + box / 2, by + box + 16 * u, 13.5 * u, 'center', 'rgba(243,239,228,.9)');
      };
      drawStick(cx - gap / 2 - box, rp.sticks.yaw, rp.sticks.thr, 'GAZ · LACET');
      drawStick(cx + gap / 2, rp.sticks.roll, rp.sticks.pitch, 'TANGAGE · ROULIS');
      const thrMax = settings.mode === 'acro' ? G * pro.cfg.twr : G * 2.2;
      txt(`${Math.round(clamp(d.thrust / thrMax, 0, 1) * 100)} %`, cx, by + box / 2, 18 * u, 'center', '#f3efe4');
    } else if (car && d.state !== 'held') {
      const kmh = Math.round(Math.abs(d.vF || 0) * (world.city && city.col ? city.col.S : 1) * 3.6);
      const by = H - 72 * u, bw = 260 * u, bh = 13 * u, bx = W / 2 - bw / 2;
      txt(`${kmh}`, bx - 64 * u, by, 34 * u, 'right', kmh >= 80 ? '#ffd23a' : '#f3efe4');
      txt('KM/H', bx - 56 * u, by + 4 * u, 14 * u, 'left', '#f3efe4');
      g.save(); g.translate(bx, by - bh / 2); g.transform(1, 0, -0.28, 1, 0, 0);
      rrect(0, 0, bw, bh, 6 * u); g.fillStyle = 'rgba(8,20,32,.6)'; g.fill();
      const fill = clamp(d.gauge || 0, 0, 1);
      if (fill > 0.01) {
        const gr = g.createLinearGradient(0, 0, bw, 0);
        gr.addColorStop(0, '#2fa8e0'); gr.addColorStop(0.6, '#8fdcff'); gr.addColorStop(1, '#ffd23a');
        rrect(0, 0, bw * fill, bh, 6 * u); g.fillStyle = gr; g.fill();
      }
      rrect(0, 0, bw, bh, 6 * u); g.lineWidth = 2 * u; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
      g.restore();
    }
  }

  // 3. Top-center: Grand Tour / Named-Gate Checkpoint Strip ("CAP SUR ...") matching App.tsx
  const gt = world.gates[game.next];
  if (!lvOn && settings.play === 'course' && gt && gt.name) {
    const cap = 'CAP SUR', name = gt.name.toUpperCase(), prog = `${Math.min(game.next + 1, total)}/${total}`;
    g.font = `800 ${(22 * u).toFixed(1)}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
    const wName = g.measureText(name).width;
    g.font = `400 ${(14 * u).toFixed(1)}px "Share Tech Mono", ui-monospace, monospace`;
    const wCap = g.measureText(cap).width, wProg = g.measureText(prog).width;
    const sw = wCap + wName + wProg + 84 * u, sh = 42 * u, sx = W / 2 - sw / 2, sy = acro ? 84 * u : 16 * u;
    rrect(sx, sy, sw, sh, 6 * u); g.fillStyle = 'rgba(9,17,24,.90)'; g.fill();
    g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(134,219,168,.65)'; g.stroke();
    let x = sx + 18 * u; const cy = sy + sh / 2;
    g.fillStyle = '#86dba8'; g.beginPath(); g.moveTo(x, cy - 8 * u); g.lineTo(x + 12 * u, cy - 3 * u); g.lineTo(x, cy + 2 * u); g.closePath(); g.fill();
    g.fillRect(x - 1.5 * u, cy - 8 * u, 2 * u, 17 * u); x += 20 * u;
    txt(cap, x, cy, 14 * u, 'left', '#9fb2bf'); x += wCap + 12 * u;
    txt(name, x, cy + u, 22 * u, 'left', '#ffd23a', 'display'); x += wName + 14 * u;
    g.fillStyle = '#2b4558'; g.fillRect(x, cy - 10 * u, 1.5 * u, 20 * u); x += 12 * u;
    txt(prog, x, cy, 16 * u, 'left', '#86dba8');
  }

  // 4. Top-center: Freestyle Style score & trick popup
  if (rp.style && rp.style.pts > 0) {
    const sy = acro ? Math.max(H * 0.17, 130 * u) + 38 * u : (gt && gt.name && settings.play === 'course' ? 74 * u : 24 * u);
    const ptsStr = String(rp.style.pts), cmbStr = rp.style.combo > 1 ? ` ×${rp.style.combo}` : '';
    txt(`STYLE  ${ptsStr}${cmbStr}`, W / 2, sy, 20 * u, 'center', '#ffd23a');
    if (rp.style.popT > 0 && rp.style.what) {
      g.save(); g.globalAlpha = clamp(rp.style.popT / 0.5, 0, 1);
      txt(rp.style.what.toUpperCase(), W / 2, sy + 24 * u, 15 * u, 'center', '#8fdcff');
      g.restore();
    }
  }

  // 5. Next-gate & Dog pointers (exact match to live pointAt())
  const unit = world.city && city.col ? city.col.S : 1;
  if (gt && !lvOn) {
    const dist = gt.pos.distanceTo(d.pos) * unit;
    drawPointer(gt.pos, dist < 100 ? `${dist.toFixed(1)} m` : `${dist.toFixed(0)} m`, world.city ? 12 : 2.5, '#ff7a1a');
  }
  if ((!world.city || world.monde) && (dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump')) {
    drawPointer(_cr.set(dog.pos.x, dog.pos.y + 0.4, dog.pos.z), 'chien', 0, '#ff5a4a');
  }

  // 6. Circular Mini-map (exact position & shadow)
  if (settings.mini && typeof mini !== 'undefined' && mini.cv && mini.cv.width > 0 && d.state !== 'held') {
    const md = clamp(Math.min(W, H) * 0.21, 160 * u, 236 * u), mx = 20 * u, my = (acro ? 86 : 134) * u;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 16 * u; g.shadowOffsetY = 3 * u;
    g.beginPath(); g.arc(mx + md / 2, my + md / 2, md / 2, 0, 6.2832); g.fillStyle = '#0b141c'; g.fill();
    g.restore();
    g.save(); g.beginPath(); g.arc(mx + md / 2, my + md / 2, md / 2, 0, 6.2832); g.clip();
    g.drawImage(mini.cv, mx, my, md, md); g.restore();
  }

  // 7. Landing camera HUD frame & readouts (WebGL PIP already rendered onto canvas!)
  if (typeof atterr !== 'undefined' && atterr.on && atterr.box[2] > 0) {
    const kx = W / Math.max(1, window.innerWidth), ky = H / Math.max(1, window.innerHeight);
    const ax = atterr.box[0] * kx, ay = atterr.box[1] * ky, aw = atterr.box[2] * kx, ah = atterr.box[2] * ky;
    rrect(ax, ay, aw, ah, 7 * u); g.lineWidth = 2.4 * u; g.strokeStyle = 'rgba(243,239,228,.88)'; g.stroke();
    txt('ATTERRISSAGE', ax + 10 * u, ay + 16 * u, 14 * u, 'left', '#ff7a1a');
    const cx = ax + aw / 2, cy = ay + ah / 2, cr = 18 * u;
    g.lineWidth = 1.8 * u; g.strokeStyle = 'rgba(255,255,255,.9)';
    g.beginPath(); g.arc(cx, cy, cr, 0, 6.2832);
    g.moveTo(cx, cy - cr - 10 * u); g.lineTo(cx, cy + cr + 10 * u);
    g.moveTo(cx - cr - 10 * u, cy); g.lineTo(cx + cr + 10 * u, cy); g.stroke();
    const ahTxt = `${atterr.h < 10 ? atterr.h.toFixed(1).replace('.', ',') : Math.round(atterr.h)} m`;
    const vy = d.vel.y * unit, avTxt = d.landed ? 'posé' : `${vy < -0.05 ? '↓' : vy > 0.05 ? '↑' : '·'} ${Math.abs(vy).toFixed(1).replace('.', ',')} m/s`;
    txt(ahTxt.toUpperCase(), ax + 10 * u, ay + ah - 16 * u, 20 * u, 'left', '#fff');
    txt(avTxt.toUpperCase(), ax + aw - 10 * u, ay + ah - 15 * u, 14 * u, 'right', '#fff');
  }

  // 8. Bottom-left stack: Wind, Street, Combat, Dog, Rival Ranking
  let ly = H - pad - 10 * u;
  const rowH = 27 * u;
  if (typeof vent !== 'undefined' && ventOn() && vent.shown) {
    txt(vent.shown.toUpperCase(), pad, ly, 19 * u, 'left', vent.gust > 1.2 ? '#ff7a1a' : '#f3efe4'); ly -= rowH;
  }
  if (settings.streetNames && world.city && typeof streetView !== 'undefined' && streetView.text) {
    txt(streetView.text.toUpperCase(), pad, ly, 19 * u, 'left', '#f3efe4'); ly -= rowH;
  }
  if (settings.combat && typeof cannon !== 'undefined' && cannon.wave > 0) {
    const alive = targets.list.filter((t) => t.alive).length;
    txt(`COMBAT · VAGUE ${cannon.wave} · ${alive} CIBLE${alive > 1 ? 'S' : ''} · ${cannon.score.toLocaleString('fr-FR')} PTS`, pad, ly, 18 * u, 'left', '#ffcf5a'); ly -= rowH;
  }
  if (!world.city || world.monde) {
    const dd = Math.hypot(d.pos.x - dog.pos.x, d.pos.z - dog.pos.z);
    const hot = dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump';
    const dTxt = settings.dogAsleep ? 'CHIEN · DORT POUR DE BON' : `CHIEN · ${(DOG_LABEL[dog.state] || '').toUpperCase()} · ${dd.toFixed(1)} M`;
    txt(dTxt, pad, ly, 19 * u, 'left', hot ? '#ff5a4a' : '#ffc629'); ly -= rowH;
  }
  if (typeof ia !== 'undefined' && ia.group.visible && ia.rec.bots > 0) {
    const [k, n] = iaPlace1(), label = `POSITION ${k}/${n}`;
    txt(label, pad, ly, 21 * u, 'left', '#ff7a1a');
    g.font = `400 ${(21 * u).toFixed(1)}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`;
    let dx = pad + g.measureText(label).width + 16 * u;
    for (let bi = 0; bi < Math.min(ia.rec.bots, ia.bots.length); bi++) {
      const b = ia.bots[bi], sym = b.state === 'done' ? '✓' : b.state === 'crash' ? '✕' : '●';
      txt(sym, dx, ly, 20 * u, 'center', IA.CSS[b.i] || '#27e1ff'); dx += 20 * u;
    }
  }

  // 9. Bottom-right stack: Speed, Altitude, Mode
  let ry = H - pad - 10 * u;
  const spd = car ? `${Math.round(Math.abs(d.vF || 0) * unit * 3.6)} KM/H` : `VIT ${d.vel.length().toFixed(1)} M/S`;
  const alt = car ? (d.drift ? 'DÉRAPAGE' : d.turbo ? 'TURBO' : '') : (world.city && city.col ? `ALT ${Math.max(0, (d.pos.y - craftR() - groundUnder(d.pos)) * unit).toFixed(0)} M` : `ALT ${Math.max(0, d.pos.y - craftR()).toFixed(1)} M`);
  const mod = (car ? 'TROTTINETTE' : (MODE_LABEL[settings.mode] || settings.mode)).toUpperCase();
  txt(spd, W - pad, ry, 20 * u, 'right', '#f3efe4'); ry -= rowH;
  if (alt) { txt(alt, W - pad, ry, 20 * u, 'right', '#f3efe4'); ry -= rowH; }
  txt(mod, W - pad, ry, 20 * u, 'right', '#f3efe4');

  // 10. Center-top Big Shoulders Display banner (gate split, finish, tricks, crash)
  if (osd.bannerT > 0 && osd.banner && osd.banner.text) {
    const B = osd.banner, by = H * 0.22;
    const subCol = B.tone === 'good' ? '#35d07f' : B.tone === 'bad' ? '#ff5a4a' : '#f3efe4';
    txt(B.text.toUpperCase(), W / 2, by, 62 * u, 'center', '#f3efe4', 'display');
    if (B.sub) txt(B.sub.toUpperCase(), W / 2, by + 44 * u, 21 * u, 'center', subCol);
  }
}
async function proExport(opt = {}) {
  if (pro.exp) { pro.exp.stop = true; return null; }
  if (!proHas('export4k')) return null;
  if (game.state !== 'replay') return null;
  if (!window.VideoEncoder || !window.VideoFrame) { toast('Ce navigateur ne sait pas encoder un film image par image : il faut Chrome ou Edge sur ordinateur'); return null; }
  const fps = opt.fps || 30, sizes = opt.w ? [[opt.w, opt.h]] : [[3840, 2160], [2560, 1440], [1920, 1080]]; let cfg = null;
  for (const [w, h] of sizes) { for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.42E01F', 'vp09.00.51.08', 'vp09.00.40.08']) { const c = { codec, width: w, height: h, bitrate: opt.bitrate || Math.round(w * h * fps * 0.14), framerate: fps }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break; } } catch { /* next */ } } if (cfg) break; }
  if (!cfg) { toast('Aucun encodeur vidéo utilisable dans ce navigateur'); return null; }
  const W = cfg.width, H = cfg.height, name = `tarpin-haut-replay-${W}x${H}.mp4`; let handle = null;
  if (window.showSaveFilePicker && !opt.memory) { try { handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Film MP4', accept: { 'video/mp4': ['.mp4'] } }] }); } catch (e) { if (e && e.name === 'AbortError') return null; handle = null; } }
  let MX; try { MX = await import(new URL('vendor/mp4-muxer/mp4-muxer.mjs', document.baseURI).href); } catch (e) { console.error(e); toast('Le module d\'écriture du film n\'a pas pu être chargé'); return null; }
  if (game.state !== 'replay' || pro.exp) return null;
  const stream = handle ? await handle.createWritable() : null, target = stream ? new MX.FileSystemWritableFileStreamTarget(stream) : new MX.ArrayBufferTarget();
  const muxer = new MX.Muxer({ target, video: { codec: cfg.codec.startsWith('avc') ? 'avc' : 'vp9', width: W, height: H, frameRate: fps }, fastStart: stream ? false : 'in-memory' });
  let err = null; const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { err = e; } }); enc.configure(cfg);
  const X = pro.exp = { stop: false, now: 0, n: 0 }, pr = renderer.getPixelRatio(), max = Math.min(opt.sec || 600, rp.dur), btn = $('rp-4k'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const withHud = !!rp.pilot;
  const comp = withHud ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : null;
  const compG = comp ? comp.getContext('2d') : null;
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); if (fx.composer) { fx.composer.setPixelRatio(1); fx.composer.setSize(W, H); }
  seekReplay(0, false); rp.paused = false; rp.speed = 1; X.now = last = performance.now();
  try {
    for (let i = 0; i < max * fps * 4 && !X.stop && !err && game.state === 'replay'; i++) {
      X.now += 1000 / fps; frame(X.now);
      let src = renderer.domElement;
      if (compG) { compG.drawImage(renderer.domElement, 0, 0, W, H); proDrawPilotHud(compG, W, H); src = comp; }
      const vf = new VideoFrame(src, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); X.n = i + 1;
      if (i % 3 === 0) btn.textContent = `Export ${Math.min(99, Math.round(rp.t / max * 100))} % · arrêter`;
      while (enc.encodeQueueSize > 3) await wait(4); await wait(0);
      if (rp.t >= max - 1.5 / fps) break;
    }
  } finally { renderer.setPixelRatio(pr); resize(); last = performance.now(); pro.exp = null; btn.textContent = 'Export 4K'; }
  try { await enc.flush(); enc.close(); muxer.finalize(); if (err) throw err;
    if (stream) { await stream.close(); toast(`Film écrit : ${X.n} images en ${W} × ${H}`); return { frames: X.n, w: W, h: H, codec: cfg.codec, file: true }; }
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    if (!opt.keep) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast(`Film prêt : ${X.n} images en ${W} × ${H}, ${(blob.size / 1e6).toFixed(1)} Mo`); }
    return { frames: X.n, w: W, h: H, codec: cfg.codec, bytes: blob.size, blob: opt.keep ? blob : null, head: new TextDecoder().decode(new Uint8Array(await blob.slice(4, 12).arrayBuffer())) };
  } catch (e) { console.error(e); try { if (stream) await stream.abort(); } catch { /* gone */ } toast(`L'export a échoué (${e.message || e})`); return null; }
}
$('rp-4k').addEventListener('click', () => { proExport(); });
