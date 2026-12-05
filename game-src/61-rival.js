/* ------------------------------------------------------------------ « le fantôme du rival »: the ghost of the pilot just ahead of you on the course's online board
   (as in Trackmania or Neon White), beside the green « VOTRE RECORD » (50-chrono.js) and the daily's « FANTÔME #1 » (41-viral.js).
   - Before a run (chronoReset), the board of the run in hand ('daily', an official course's id, or 'c:<id>' of a community circuit:
     viralProofCourse) asks GET /api/ghost/next (server/fantomes.ts) with the pilot's id and the device's record time; the answer is kept
     three minutes a board (or until a run is sent). Never waits: the ghost appears when it has come. Silent without a server (GitHub Pages,
     the test harness, no network): commCall answers 'hors-ligne'.
   - It flies on race time like the record's ghost, coral, with « NAME · 01:23.45 » over it; faded within a few metres of the craft.
     Switch « Fantôme du rival : oui / non » in the menu's circuit block (#ch-rival, tarpin-fantome-rival).
   - Sending: a run that may be a new personal best carries `pbGhost` (the run sampled every quarter second, chronoEncodePb's format) to
     POST /api/runs (commSendRun, 42-communaute.js) and POST /api/daily/submit (apiExtras, 41-viral.js); the server keeps it only if it is
     the pilot's best on that board and the flight matches the run's own proof.
   Top-level names start with rivg (one shared scope). */
const RIVG = { TTL: 180000, SNAP_MS: 15 * 60000, COLOR: 0xff9a6b, CSS: '#ff9a6b' };
const rivg = { on: store.get('tarpin-fantome-rival') !== '0', cache: new Map(), mine: new Map(), key: '', frames: null, info: null, idx: 0, mesh: null, mats: null,
  cv: null, tex: null, label: '', snap: null, pending: new Set(), armed: false, told: new Set() };

/** the board of the run in hand, as GET /api/ghost/next names it, or '' */
function rivgCourse() {
  if (typeof viral !== 'undefined' && viral.daily.active) return viral.daily.mode === 'race' ? 'daily' : '';
  if (tuto.on || freeRoam() || !world.gates.length) return '';
  return typeof viralProofCourse === 'function' ? viralProofCourse() || '' : '';
}
function rivgReset() {
  rivg.frames = null; rivg.info = null; rivg.idx = 0; rivg.armed = false;
  rivg.key = rivgCourse();
  if (rivg.mesh) rivg.mesh.visible = false;
  if (!rivg.key || !rivg.on) return;
  const c = rivg.cache.get(rivg.key);
  if (c && performance.now() - c.at < RIVG.TTL) rivgUse(rivg.key, c.data);
  else rivgFetch(rivg.key);
}
async function rivgFetch(key) {
  if (rivg.pending.has(key) || typeof commCall !== 'function') return;
  rivg.pending.add(key);
  try {
    const q = new URLSearchParams({ course: key });
    if (viral.sync.pilotId) q.set('pilotId', viral.sync.pilotId);
    const b = game.best;
    if (key !== 'daily' && b && b.time > 0) q.set('time', String(b.time));      // the device's own record (it may be better than the server's)
    const r = await commCall('GET', 'ghost/next?' + q);
    if (!r.ok) return;                                                           // hors-ligne or refus: no ghost, nothing said
    rivg.cache.set(key, { at: performance.now(), data: r.data });
    if (r.data.myBest) rivg.mine.set(key, r.data.myBest); else rivg.mine.delete(key);
    if (rivg.key === key) rivgUse(key, r.data);
  } finally { rivg.pending.delete(key); }
}
function rivgUse(key, data) {
  const F = data && data.ghost ? chronoDecodePb(data.ghost) : null;
  if (!F || F.length < 2) { rivg.frames = null; rivg.info = null; return; }
  rivg.frames = F; rivg.idx = 0;
  rivg.info = { name: String(data.pilotName || 'Pilote').slice(0, 24), t: +data.timeSec || F[F.length - 1][0], rank: data.rank | 0, kind: data.kind || '' };
  rivgLabel();
  if (!rivg.told.has(key) && game.state === 'play') {
    rivg.told.add(key);
    toast(`Fantôme du rival : ${rivg.info.name} · ${fmt(rivg.info.t)}${rivg.info.rank ? ` (${rivg.info.rank}${rivg.info.rank === 1 ? 'er' : 'e'})` : ''}`);
  }
}
function rivgMesh() {
  if (rivg.mesh) return rivg.mesh;
  const g = new THREE.Group(), body = new THREE.MeshBasicMaterial({ color: RIVG.COLOR, transparent: true, opacity: 0.5, depthWrite: false }), ring = new THREE.MeshBasicMaterial({ color: 0xfff1e6, transparent: true, opacity: 0.7, depthWrite: false });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.14), body));
  const rg = new THREE.TorusGeometry(0.055, 0.008, 6, 16); rg.rotateX(Math.PI / 2);
  for (const [x, z] of [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]]) { const r = new THREE.Mesh(rg, ring); r.position.set(x, 0.015, z); g.add(r); }
  rivg.cv = newCanvas(512, 64); rivg.tex = toTex(rivg.cv, true, false);
  const labelMat = new THREE.SpriteMaterial({ map: rivg.tex, transparent: true, depthTest: false });
  const label = new THREE.Sprite(labelMat); label.scale.set(1.5, 0.19, 1); label.position.y = 0.48; g.add(label);      // above the record's own label (0.36)
  g.userData.noAO = true; g.visible = false; scene.add(g); rivg.mesh = g; rivg.mats = { body, ring, label: labelMat }; rivg.label = '';
  return g;
}
/** « NAME · 01:23.45 » on the label, drawn again only when the rival changes */
function rivgLabel() {
  if (!rivg.info) return;
  rivgMesh();
  const txt = `${rivg.info.name.toUpperCase()} · ${fmt(rivg.info.t)}`;
  if (txt === rivg.label) return;
  rivg.label = txt;
  const c = rivg.cv.getContext('2d');
  c.clearRect(0, 0, 512, 64);
  c.fillStyle = 'rgba(11,26,42,0.85)'; c.fillRect(4, 8, 504, 48); c.strokeStyle = RIVG.CSS; c.lineWidth = 3; c.strokeRect(4, 8, 504, 48);
  c.fillStyle = RIVG.CSS; c.textAlign = 'center'; c.textBaseline = 'middle';
  let size = 26; c.font = `700 ${size}px "Share Tech Mono", monospace`;
  while (size > 14 && c.measureText(txt).width > 480) { size -= 2; c.font = `700 ${size}px "Share Tech Mono", monospace`; }
  c.fillText(txt, 256, 33);
  rivg.tex.needsUpdate = true;
}
const _rvQ = new THREE.Quaternion(), _rvQ2 = new THREE.Quaternion();
function rivgFrame() {
  const racing = game.state === 'play' && !freeRoam() && world.gates.length > 0 && !tuto.on;
  if (racing && game.running && !rivg.armed) {                                 // the board may be known only now (a circuit's id, the daily's start)
    if (rivgCourse() !== rivg.key) rivgReset();
    rivg.armed = true;
  }
  const F = rivg.frames, show = racing && rivg.on && F && game.time <= F[F.length - 1][0] + 2;
  if (!show) { if (rivg.mesh) rivg.mesh.visible = false; return; }
  const mesh = rivgMesh(), t = game.time;
  let i = rivg.idx;
  if (i >= F.length - 1 || F[i][0] > t) i = 0;
  while (i < F.length - 2 && F[i + 1][0] < t) i++;
  rivg.idx = i;
  const a = F[i], b = F[i + 1], k = clamp((t - a[0]) / Math.max(0.01, b[0] - a[0]), 0, 1);
  mesh.position.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k));
  _rvQ.set(a[4], a[5], a[6], a[7]); _rvQ2.set(b[4], b[5], b[6], b[7]); mesh.quaternion.slerpQuaternions(_rvQ, _rvQ2, k);
  const scale = world.city && city.col ? city.col.S : 1, distM = mesh.position.distanceTo(drone.pos) * scale, vis = clamp((distM - 1.2) / 3.5, 0.08, 1);
  rivg.mats.body.opacity = 0.5 * vis; rivg.mats.ring.opacity = 0.7 * vis; rivg.mats.label.opacity = vis;
  mesh.visible = true;
}

/* ---- sending: the run just finished, sampled every quarter second (chrono.rec) with a last row at the finish */
function rivgTake(key, timeSec) {
  if (!key || !(chrono.rec && chrono.rec.length >= 4)) return null;
  const rows = chrono.rec.slice(), T = Number(timeSec) > 0 ? Number(timeSec) : game.time, last = rows[rows.length - 1];
  if (last[0] < T - 0.01) { const p = drone.pos, q = drone.quat; rows.push([+T.toFixed(2), +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), +q.w.toFixed(3)]); }
  return { key, t: T, rows, record: !!game.record, at: performance.now() };
}
/** what a run's POST carries: { pbGhost } when this run may be the pilot's best on that board, else {} */
function rivgExtra(key, timeSec) {
  let s = rivg.snap;
  const fresh = s && s.key === key && performance.now() - s.at < RIVG.SNAP_MS && (!(timeSec > 0) || Math.abs(s.t - timeSec) < 0.05);
  if (!fresh) { s = timeSec > 0 && Math.abs(game.time - timeSec) < 0.05 ? rivgTake(key, timeSec) : null; }
  if (!s) return {};
  rivg.snap = null; rivg.cache.delete(key);                                     // the board changes: asked again before the next run
  const mine = rivg.mine.get(key);
  const pb = s.record || !mine || key === 'daily' || !(mine.timeSec > 0) || s.t < mine.timeSec;
  return pb ? { pbGhost: chronoEncodePb(s.rows) } : {};
}
window.addEventListener('tarpin:daily-finish', (ev) => { const d = ev.detail || {}; if (d.mode === 'race' && d.won) rivg.snap = rivgTake('daily', d.timeSec); });

function rivgButton() { const b = $('ch-rival'); if (b) { b.setAttribute('aria-pressed', String(rivg.on)); b.textContent = `Fantôme du rival : ${rivg.on ? 'oui' : 'non'}`; } }
function rivgSet(on) {
  rivg.on = !!on; store.set('tarpin-fantome-rival', on ? '1' : '0'); rivgButton();
  if (!rivg.on && rivg.mesh) rivg.mesh.visible = false;
  if (rivg.on && !rivg.frames && game.state === 'play') rivgReset();
}
$('ch-rival')?.addEventListener('click', () => rivgSet(!rivg.on));
rivgButton();                                                                   // (game, of 04-game.js, does not exist yet here)

/* hooked on the time trial's own steps: a new run, and every frame */
{
  const rivgResetWas = chronoReset; chronoReset = function () { rivgResetWas(); rivgReset(); };
  const rivgFrameWas = chronoFrame; chronoFrame = function (dt) { rivgFrameWas(dt); rivgFrame(); };
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { rivg, RIVG, rivgReset, rivgFetch, rivgExtra, rivgTake, rivgCourse, rivgSet }); });
