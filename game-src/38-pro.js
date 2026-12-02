/* ------------------------------------------------------------------ « Pilote Pro »: a real radio, an acro mode with rates and a PID loop, the drone's tune
   For pilots who fly with a radio (RadioMaster, TBS, DJI… plugged in by USB, seen by the browser as a joystick) and want the sticks to do
   what they do on a real quad. Off by default: `?pro=1` in the address turns it on for this browser (`?pro=0` off again), then the menu
   has a button « Pilote Pro » that opens a page of flight settings, and a fourth way of flying, « Acro ».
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
  pid: { roll: [58, 50, 22], pitch: [44, 40, 20], yaw: [70, 45, 0] }, thr: [0, 100, 50, 0], idle: 0.04, angle: 55, tilt: 25, twr: 3.2, drag: 1, wash: 1 });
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
const proMapOk = (m) => !!m && typeof m === 'object' && ['thr', 'yaw', 'pitch', 'roll'].every((k) => Array.isArray(m[k]) && m[k].length >= 2 && m[k].every((x) => typeof x === 'number' && Number.isFinite(x)));
(() => { try { const q = new URLSearchParams(location.search).get('pro'); if (q === '1' || q === '0') store.set('drone-bureau-pro', q === '1' ? '1' : ''); pro.on = store.get('drone-bureau-pro') === '1';
  const c = JSON.parse(store.get('drone-bureau-pro-reglages') || 'null'); if (c && typeof c === 'object') { pro.cfg = proTake(proDefaults(), c); pro.cfg.map = proMapOk(c.map) ? c.map : null; }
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
function proPads() { try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter((g) => g && g.connected); } catch { return []; } }
function proPad() { const L = proPads().filter((g) => g.axes.length >= 4); return (pro.on && pro.cfg.dev && L.find((g) => g.id === pro.cfg.dev)) || L.find((g) => g.mapping !== 'standard' && pro.on && pro.cfg.radio !== 'pad') || L[0] || null; }
/* the four sticks read from a radio: null when the radio is a plain game pad, or not there */
function proRadio(gp) {
  if (!pro.on || pro.cfg.radio === 'pad') return null; const M = pro.cfg.radio === 'custom' ? pro.cfg.map : PRO.RADIOS[pro.cfg.radio][1]; if (!M) return null;
  const A = gp.axes, get = (k) => { const m = M[k]; if (!m || m[0] >= A.length) return null; const lo = m[2] ?? -1, hi = m[3] ?? 1, v = clamp((A[m[0]] - (lo + hi) / 2) / Math.max(0.05, (hi - lo) / 2), -1, 1) * m[1]; return v; };
  const t = get('thr'), y = get('yaw'), p = get('pitch'), r = get('roll'); if (t === null || y === null || p === null || r === null) return null;
  const c = (v) => (Math.abs(v) < 0.02 ? 0 : v); return { thr: (t + 1) / 2, yaw: c(y), pitch: c(p), roll: c(r) };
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
function proPidReset() { const S = pro.pid; for (const a of PRO.AXES) S.i[a] = S.m[a] = S.lp[a] = S.n[a] = 0; }
/* acro: body rates from the sticks through the rate loop, attitude kept as a quaternion, thrust straight from the gas */
function flyAcro(dt) {
  const d = drone, C = pro.cfg, air = d.grounded && d.thrust < G * 0.9 ? 0.15 : 1;
  _up.set(0, 1, 0).applyQuaternion(d.quat);
  if (d.landed) { d.quat.slerp(_q.setFromEuler(_e.set(0, d.yaw, 0)), 1 - Math.exp(-8 * dt)); d.pr = d.rr = 0; d.yawRate = damp(d.yawRate, -proRate(input.yaw, 'yaw') * DEG, 12, dt); proPidReset(); d.quat.multiply(_q.setFromEuler(_e.set(0, d.yawRate * dt, 0))).normalize(); }      // on the ground she sits level, ready to leave
  else { proPid(dt, { pitch: -proRate(input.pitch, 'pitch') * DEG * air, roll: -proRate(input.roll, 'roll') * DEG * air, yaw: -proRate(input.yaw, 'yaw') * DEG }); d.quat.multiply(_q.setFromEuler(_e.set(d.pr * dt, d.yawRate * dt, d.rr * dt))).normalize(); }
  _e.setFromQuaternion(d.quat, 'YXZ'); d.pitch = _e.x; d.yaw = _e.y; d.roll = _e.z; _up.set(0, 1, 0).applyQuaternion(d.quat);
  // a radio gives the whole travel of its gas stick, through the throttle curve; keys, pads and touch sticks spring back to the middle, which is made the hover
  const radio = pro.radio && pro.thr !== null, it = input.throttle, t = radio ? C.idle + (1 - C.idle) * proThr(pro.thr) : clamp(it >= 0 ? (1 + (C.twr - 1) * it) / C.twr : (1 + it) / C.twr, 0, 1);
  d.thrust = damp(d.thrust, d.landed && (radio ? pro.thr < 0.04 : it < 0.08) ? 0 : G * C.twr * t, 24, dt);
  const sp = d.vel.length(); d.vel.addScaledVector(_up, d.thrust * dt); d.vel.y -= G * dt; d.vel.addScaledVector(d.vel, -(0.3 + 0.1 * sp) * C.drag * dt);
}
const proRaw = () => settings.mode === 'manual' || settings.mode === 'acro';                      // the two ways of flying where nothing levels or aims for the pilot
const proAngle = () => (pro.on ? pro.cfg.angle * DEG : 0.86);                                     // how far the manual mode lets her lean

/* ---- a radio plugged in: said at once, so that a pilot knows the browser has seen it (it shows a device only once a stick has moved) */
const proShort = (id) => String(id || 'sans nom').replace(/\s*\((STANDARD GAMEPAD )?Vendor:.*$/i, '').slice(0, 38) || 'sans nom';
window.addEventListener('gamepadconnected', (e) => {
  const g = e.gamepad, radio = g.mapping !== 'standard' && g.axes.length >= 4; pro.seen = g.id;
  if (pro.on && radio && (pro.cfg.radio === 'pad' || (pro.cfg.radio === 'custom' && pro.cfg.dev && pro.cfg.dev !== g.id))) toast(`Radio vue : ${proShort(g.id)} · menu, « Pilote Pro », « Assigner les manches »`);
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
      else { const s = Math.sign(A[best] - W.base[best]) || 1, half = Math.abs(A[best] - W.base[best]); W.map[key] = [best, s, +(W.base[best] - half).toFixed(3), +(W.base[best] + half).toFixed(3)]; }
      W.i++; W.hold = 0; W.rest = 1.2;
      if (W.i >= PRO.STEPS.length) { clearInterval(W.timer); pro.cfg.map = W.map; pro.cfg.dev = W.dev; pro.cfg.radio = 'custom'; pro.wiz = null; proSave(); toast('Radio assignée : essayez les manches, les barres doivent suivre'); } }
    proUi();
  }, 50);
  proUi();
}

/* ---- the page of flight settings (the button « Pilote Pro » of the menu): one card per subject, numbers typed or stepped */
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
  // the rate loop
  const pid = el('div', { className: 'pro-grid g4' }, el('span'), ...head('P', 'I', 'D'));
  for (const a of PRO.AXES) pid.append(el('span', { textContent: PRO.AXIS_FR[a] }), ...[0, 1, 2].map((k) => num(`${PRO.AXIS_FR[a]} · ${'PID'[k]}`, 0, 250, 1, () => C().pid[a][k], (v) => { C().pid[a][k] = Math.round(v); })));
  // gas
  const TH = ['Début', 'Fin', 'Mid', 'Expo'], gas = el('div', { className: 'pro-grid g4' }, ...TH.flatMap((n, k) => [el('b', { textContent: n }), num('Gaz · ' + n, 0, 100, 1, () => C().thr[k], (v) => { C().thr[k] = Math.round(v); })]));
  U.gcurve = el('canvas', { width: 300, height: 130, className: 'pro-curve' });
  U.reset = btn('Paramètres par défaut', () => { const keep = { radio: C().radio, map: C().map, dev: C().dev }; pro.cfg = Object.assign(proDefaults(), keep); proSave(); rates(); proUi(); toast('Rates, PID, gaz et drone remis aux valeurs par défaut'); });
  U.close = btn('Fermer', proClose);
  B.append(
    card('Radio', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Type' }), U.radio), el('div', { className: 'circ-btns' }, U.assign), U.step, U.sticks, U.live),
    card('Drone (mode Acro)', '', slide('Caméra FPV, inclinaison', 0, 60, 1, () => C().tilt, (v) => { C().tilt = v; }, '°'), slide('Poussée pour le poids', 1.8, 8, 0.1, () => C().twr, (v) => { C().twr = v; }, ' ×'), slide('Traînée', 0.4, 1.6, 0.05, () => C().drag, (v) => { C().drag = v; }, ' ×'), slide('Turbulences en descente', 0, 2, 0.1, () => C().wash, (v) => { C().wash = v; }, ' ×')),
    card('Rates', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Modèle sélectionné' }), U.model), U.rates, U.curve),
    card('Profils de rates', '', U.prof, el('div', { className: 'circ-btns' }, U.papply), U.pname, el('div', { className: 'circ-btns' }, U.psave, U.pdel)),
    card('PID', '', pid, el('p', { className: 'pro-note', textContent: 'Une boucle de vitesse par axe. P bas : mou ; P haut avec peu de D : elle vibre. I tient contre les turbulences.' })),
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
  U.live.textContent = t;
}
function proOpen() { if (!pro.on) return; $('proset').hidden = false; proUi(); pro.ui.close.focus?.(); $('proset').scrollTop = 0; }
function proClose() { if (pro.wiz) proWizard(); $('proset').hidden = true; $('btn-pro').focus?.(); }
function proUi() {
  $('btn-pro').hidden = !pro.on; $('mode-acro').hidden = !pro.on; $('rp-4k').hidden = !pro.on; if (!pro.on || $('proset').hidden) return; if (!pro.ui) proBuild(); const U = pro.ui, W = pro.wiz;
  U.radio.value = pro.cfg.radio; U.model.value = pro.cfg.model; U.sync.forEach((f) => f()); U.rs.forEach((f) => f()); U.assign.textContent = W ? 'Annuler l\'assignation' : 'Assigner les manches…';
  U.step.hidden = !W; if (W) U.step.textContent = W.rest > 0 ? `${W.i} sur 4 · relâchez les manches…` : `${W.i + 1} sur 4 · ${PRO.STEPS[W.i][1]}, et tenez-le une demi-seconde`;
  proDraw();
}
$('btn-pro').addEventListener('click', proOpen);
$('proset').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); proClose(); } else e.stopPropagation(); });

/* ---- a replay written to a film, frame after frame (the button « Export 4K » of the replay)
   Not a recording of the screen: the renderer is set to the size of the film (3840 × 2160, or the largest the browser's encoder takes),
   the replay is stepped a thirtieth of a second at a time however long each frame takes to draw, and every frame goes through WebCodecs
   into an MP4 (vendor/mp4-muxer, MIT). Written straight to a file the pilot chooses where the browser allows it, otherwise kept in
   memory and downloaded. No sound. A second press stops it and keeps what is done. */
async function proExport(opt = {}) {
  if (pro.exp) { pro.exp.stop = true; return null; }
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
  const X = pro.exp = { stop: false, now: 0, n: 0 }, pr = renderer.getPixelRatio(), max = Math.min(opt.sec || 90, rp.dur), btn = $('rp-4k'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); if (fx.composer) { fx.composer.setPixelRatio(1); fx.composer.setSize(W, H); }
  seekReplay(0, false); rp.paused = false; rp.speed = 1; X.now = last = performance.now();
  try {
    for (let i = 0; i < max * fps * 4 && !X.stop && !err && game.state === 'replay'; i++) {
      X.now += 1000 / fps; frame(X.now);
      const vf = new VideoFrame(renderer.domElement, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); X.n = i + 1;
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
