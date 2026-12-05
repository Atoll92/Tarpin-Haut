/* ------------------------------------------------------------------ the time trial: a big split at each gate, the ghost of one's own best run, the way it was flown
   At each gate a large « −0,84 s » (green, ahead) or « +1,12 s » (red, behind) under the banner, against the record of that course on this
   device (its splits, kept with the record by 04-game.js), else against an AI's time spread over the course by distance: the official
   course's AI best (officialGateSplits), a community circuit's par time (iaSec), or the time to beat a circuit's link came with.
   The record's ghost: every run of a course is sampled every quarter second; when it becomes the record the samples are kept beside it
   (`<record key>-fantome`) and the next runs fly with a green ghost « VOTRE RECORD » on race time (switch in the menu, `tarpin-fantome-record`).
   It flies alongside the day's #1 ghost of the daily challenge (41-viral.js), which stays blue and gold.
   The way a run was flown (chrono.flight): 'assist' | 'mouse' | 'manual' | 'acro' | 'trott', the most assisted mode used during the run;
   sent with the run to the scores server (apiExtras, commSendRun) and shown as a badge on the boards. */
const CHRONO = { DT: 0.25, MAX: 2600, SHOW: 1.8, RANK: { assist: 0, mouse: 1, manual: 2, acro: 3 } };
const chrono = { ref: null, kind: '', green: 0, streak: 0, pb: null, pbIdx: 0, pbOn: store.get('tarpin-fantome-record') !== '0', rec: [], recT: 0, key: '', mesh: null, mats: null, t: 0, flight: 'assist', last: null, bestSec: null, prevGateT: 0 };
const chronoFmt = (d) => `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2).replace('.', ',')} s`;
const chronoMode = () => (isCar() ? 'trott' : CHRONO.RANK[settings.mode] === undefined ? 'assist' : settings.mode);
/* the gates' times when a whole course of `total` seconds is flown at an even pace: by distance from the start through every gate */
function chronoSpread(total) {
  const G = world.gates; if (!G.length || !(total > 0)) return null;
  let p = world.spawn.pos, sum = 0; const cum = [];
  for (const g of G) { sum += p.distanceTo(g.pos); cum.push(sum); p = g.pos; }
  return cum.map((d) => (d / Math.max(1e-3, sum)) * total);
}
/* the reference of a run: the record's splits, else an AI's or a link's time */
function chronoRef() {
  const n = world.gates.length; if (!n || freeRoam()) return [null, ''];
  const b = game.best; if (b && Array.isArray(b.splits) && b.splits.length === n) return [b.splits, 'record'];
  if (circIsOn()) {
    const c = circ.cur; if (c && c.iaSec > 0) return [chronoSpread(c.iaSec), 'ia'];
    if (c && c.t > 0) return [chronoSpread(c.t), 'lien'];
    return [null, ''];
  }
  if (world.city && world.cityId === 'global' && !isCar() && !world.isScan) {
    const c = activeOfficialCourse(); if (c.gates.length === n) return [officialGateSplits(c, officialAiBestSec(c)), 'ia'];
  }
  return [null, ''];
}
const chronoPbKey = () => bestKey() + '-fantome';
const chronoSecKey = () => bestKey() + '-secteurs';
/* compact v2 ghost format: flat quantized ints [t_cs, x_cm, y_cm, z_cm, qx_m, qy_m, qz_m, qw_m] (~55% smaller in localStorage), backwards-compatible with v1 arrays */
function chronoDecodePb(raw) {
  if (!raw) return null;
  if (raw.v === 2 && Array.isArray(raw.d) && raw.d.length >= 16 && raw.d.length % 8 === 0) {
    const out = [], d = raw.d;
    for (let i = 0; i < d.length; i += 8) out.push([d[i] / 100, d[i + 1] / 100, d[i + 2] / 100, d[i + 3] / 100, d[i + 4] / 1000, d[i + 5] / 1000, d[i + 6] / 1000, d[i + 7] / 1000]);
    return out;
  }
  if (Array.isArray(raw) && raw.length > 1 && raw.every((r) => Array.isArray(r) && r.length === 8)) return raw;
  return null;
}
function chronoEncodePb(frames) {
  const d = new Array(frames.length * 8);
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i], o = i * 8;
    d[o] = Math.round(f[0] * 100); d[o + 1] = Math.round(f[1] * 100); d[o + 2] = Math.round(f[2] * 100); d[o + 3] = Math.round(f[3] * 100);
    d[o + 4] = Math.round(f[4] * 1000); d[o + 5] = Math.round(f[5] * 1000); d[o + 6] = Math.round(f[6] * 1000); d[o + 7] = Math.round(f[7] * 1000);
  }
  return { v: 2, d };
}
function chronoReset() {                                                   // from resetRun: a new run
  [chrono.ref, chrono.kind] = chronoRef(); chrono.rec = []; chrono.recT = 0; chrono.flight = chronoMode(); chrono.last = null; chrono.green = 0; chrono.streak = 0; chrono.pbIdx = 0; chrono.prevGateT = 0;
  chrono.key = chronoPbKey(); chrono.pb = null; chrono.bestSec = null;
  if (!freeRoam() && world.gates.length) {
    try { chrono.pb = chronoDecodePb(JSON.parse(store.get(chrono.key) || 'null')); } catch { /* none */ }
    try { const s = JSON.parse(store.get(chronoSecKey()) || 'null'); if (Array.isArray(s) && s.length === world.gates.length) chrono.bestSec = s; } catch { /* none */ }
  }
  chronoHide();
}
/* a gate just passed (game.next already counts it): the big delta. quiet: no tone (the daily challenge sounds its own, against the AI) */
function chronoGate(quiet) {
  succGate(world.gates[game.next - 1]);                                  // the named gates with an achievement (51-succes.js)
  const i = game.next - 1, secT = game.time - chrono.prevGateT; chrono.prevGateT = game.time;
  let bestSec = false;
  if (!freeRoam() && world.gates.length && secT > 0.05) {
    if (!chrono.bestSec || chrono.bestSec.length !== world.gates.length) chrono.bestSec = new Array(world.gates.length).fill(0);
    const prevBest = chrono.bestSec[i];
    if (prevBest > 0 && secT < prevBest - 0.005) { bestSec = true; chrono.bestSec[i] = +secT.toFixed(3); try { store.set(chronoSecKey(), JSON.stringify(chrono.bestSec)); } catch { /* ignore */ } }
    else if (!prevBest) { chrono.bestSec[i] = +secT.toFixed(3); try { store.set(chronoSecKey(), JSON.stringify(chrono.bestSec)); } catch { /* ignore */ } }
  }
  const ref = chrono.ref; if (!ref || typeof ref[i] !== 'number') return null;
  const d = game.time - ref[i]; chrono.last = d;
  if (d <= 0) { if (chrono.kind === 'record') chrono.green++; chrono.streak++; } else chrono.streak = 0;
  const sub = bestSec ? 'meilleur secteur' : chrono.kind === 'record' ? 'record' : chrono.kind === 'lien' ? 'temps à battre' : 'IA';
  chronoShow(d, sub, bestSec);
  if (rec.on && game.state === 'play') rec.events.push([rec.t, '@delta', [d, sub, bestSec]]);       // seen again in « Vue pilote » (06-replay.js)
  if (!quiet && audio.ctx) {
    if (bestSec) { blip(880, 0.1, 'triangle', 0.13, 1320, 0, 0.45); blip(1320, 0.12, 'sine', 0.08, 1760, 0.06, 0.4); }
    else if (d <= 0) { const k = Math.min(6, chrono.streak - 1), semi = Math.pow(2, k / 12); blip(740 * semi, 0.12, 'triangle', 0.12, 1080 * semi, 0, 0.45); }
    else blip(320, 0.14, 'triangle', 0.1, 240, 0, 0.45);
  }
  return d;
}
function chronoShow(d, sub, bestSec) {
  const el = $('chrono-delta'); if (!el) return;
  el.firstChild.textContent = chronoFmt(d);
  el.lastChild.textContent = sub === 'meilleur secteur' ? 'meilleur secteur !' : sub === 'record' ? 'sur votre record' : sub === 'IA' ? 'sur l’IA' : sub ? 'sur le ' + sub : '';
  el.className = 'on ' + (bestSec ? 'best-sec' : d <= 0 ? 'good' : 'bad'); chrono.t = CHRONO.SHOW;
}
function chronoHide() { const el = $('chrono-delta'); if (el) el.className = ''; chrono.t = 0; }
/* the record's ghost, green: the daily's own is blue and gold */
function chronoMesh() {
  if (chrono.mesh) return chrono.mesh;
  const g = new THREE.Group(), body = new THREE.MeshBasicMaterial({ color: 0x86dba8, transparent: true, opacity: 0.5, depthWrite: false }), ring = new THREE.MeshBasicMaterial({ color: 0xf3efe4, transparent: true, opacity: 0.7, depthWrite: false });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.14), body));
  const rg = new THREE.TorusGeometry(0.055, 0.008, 6, 16); rg.rotateX(Math.PI / 2);
  for (const [x, z] of [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]]) { const r = new THREE.Mesh(rg, ring); r.position.set(x, 0.015, z); g.add(r); }
  const cv = newCanvas(256, 64), c = cv.getContext('2d');
  c.fillStyle = 'rgba(11,26,42,0.85)'; c.fillRect(4, 8, 248, 48); c.strokeStyle = '#86dba8'; c.lineWidth = 3; c.strokeRect(4, 8, 248, 48);
  c.fillStyle = '#86dba8'; c.font = '700 24px "Share Tech Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('VOTRE RECORD', 128, 33);
  const labelMat = new THREE.SpriteMaterial({ map: toTex(cv, true, false), transparent: true, depthTest: false });
  const label = new THREE.Sprite(labelMat); label.scale.set(0.95, 0.24, 1); label.position.y = 0.36; g.add(label);
  g.userData.noAO = true; g.visible = false; scene.add(g); chrono.mesh = g; chrono.mats = { body, ring, label: labelMat }; return g;
}
const _chQ = new THREE.Quaternion(), _chQ2 = new THREE.Quaternion();
function chronoFrame(dt) {                                                 // from viralFrame, every frame
  if (chrono.t > 0 && (chrono.t -= dt) <= 0) chronoHide();
  const racing = game.state === 'play' && !freeRoam() && world.gates.length > 0 && !tuto.on;
  if (racing && game.running) {
    const m = chronoMode(); if (m !== chrono.flight && (m === 'trott' || chrono.flight === 'trott' || CHRONO.RANK[m] < CHRONO.RANK[chrono.flight])) chrono.flight = m;      // the most assisted mode of the run
    if (game.time >= chrono.recT && chrono.rec.length < CHRONO.MAX) {          // on race time (as the server's proof samples), whatever the frame rate
      chrono.recT = game.time + CHRONO.DT; const p = drone.pos, q = drone.quat;
      chrono.rec.push([+game.time.toFixed(2), +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)]);
    }
  }
  const F = chrono.pb, show = racing && chrono.pbOn && F && game.time <= F[F.length - 1][0] + 2;
  if (!show) { if (chrono.mesh) chrono.mesh.visible = false; return; }
  const mesh = chronoMesh(), t = game.time;
  let i = chrono.pbIdx;
  if (i >= F.length - 1 || F[i][0] > t) i = 0;
  while (i < F.length - 2 && F[i + 1][0] < t) i++;
  chrono.pbIdx = i;
  const a = F[i], b = F[i + 1], k = clamp((t - a[0]) / Math.max(0.01, b[0] - a[0]), 0, 1);
  mesh.position.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k));
  _chQ.set(a[4], a[5], a[6], a[7]); _chQ2.set(b[4], b[5], b[6], b[7]); mesh.quaternion.slerpQuaternions(_chQ, _chQ2, k);
  // Proximity fade so the PB ghost never obscures your apex sightline within 4 m
  if (chrono.mats) {
    const scale = world.city && city.col ? city.col.S : 1, distM = mesh.position.distanceTo(drone.pos) * scale;
    const vis = clamp((distM - 1.2) / 3.5, 0.08, 1);
    chrono.mats.body.opacity = 0.5 * vis; chrono.mats.ring.opacity = 0.7 * vis; chrono.mats.label.opacity = vis;
  }
  mesh.visible = true;
}
/* a run just became the record: its ghost is kept beside it (after the record itself, under the same key) */
function chronoSavePb() {
  if (chrono.rec.length < 4) return;
  const p = drone.pos, q = drone.quat; chrono.rec.push([+game.time.toFixed(2), +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)]);
  try { store.set(chronoPbKey(), JSON.stringify(chronoEncodePb(chrono.rec))); } catch { /* the device is full: the record stands without its ghost */ }
}
function chronoSetPb(on) {
  chrono.pbOn = !!on; store.set('tarpin-fantome-record', on ? '1' : '0');
  const b = $('ch-fantome'); if (b) { b.setAttribute('aria-pressed', String(chrono.pbOn)); b.textContent = `Fantôme de mon record : ${chrono.pbOn ? 'oui' : 'non'}`; }
}
$('ch-fantome')?.addEventListener('click', () => chronoSetPb(!chrono.pbOn));
chronoSetPb(chrono.pbOn);
