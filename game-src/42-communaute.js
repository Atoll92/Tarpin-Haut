/* ------------------------------------------------------------------ the thin client of the scores server: « Circuits de la communauté »,
   « Jouer sur un autre appareil », the records of courses and circuits, and what the shell (src/serveur.ts) asks of the engine.
   Exposed as window.__tarpin.comm. Every call answers { ok: true, data } or { ok: false, reason, message } with reason
     'hors-ligne'  no server (GitHub Pages, the test harness, the network): the editor falls back to sharing a circuit by its link;
     'refus'       the server said no (status, code and its French message): show the message.
   The server's address: window.TARPIN_API_BASE (set by the shell from VITE_API_BASE), otherwise beside the page; none on *.github.io.
   The contract (server/circuits.ts, server/identity.ts, deploy/LISEZ-MOI.md § 16 and § 17):
     commPublish({ niveau?, nom, gates: [[x, y, z, yaw, label?], …], sol?, spawn?: [x, z], km?, bestSec?, replay?, sizes?: [r, …] (0.3 to 1.2),
                   iaSec?, remixDe?: id, remplace?: id of one's own circuit })  → { id, slug, statut: 'en-attente'|'visible', km, lien }
         (gates in game units and radians, as circ.gates of 32-circuit.js; a circ object { sol, gates } is taken as it is; niveau: the level open;
         lien: the absolute address that opens the game on it, ?niveau=…&parcours=<slug>, handled at the end of this file)
     commList({ niveau?, tri?: 'selection'|'recent'|'populaires'|'records', page? })  → { circuits: [...], suivant }
     commGet(id | slug)        → the circuit, its gates, sizes, iaSec, remixDe and its board; for its author also moderation: { statut, motif }
                                 (even once taken down); for anyone else a circuit taken down is a refus with statut
     commLike(id), commReport(id, motif: 'injurieux'|'vie-privee'|'lieu-sensible'|'autre', detail?), commDelete(id), commMine()
     commRace(circuit)         races a circuit got from commGet (its runs then go to the server's board of that circuit)
     Runs: a community circuit's finish (tarpin:circuit-fini of the editor, or tarpin:course-finish of 41-viral.js) is sent to POST /api/runs
     with courseId 'c:<id>' and the replay sample, once; an official course's (tarpin:course-finish) too.
     commTransfertCode()       → { code: 'K7Q-M2X-9P', expiresAt, url }     commVoirCode(code) → { pilotName }
     commLier(code)            → { pilotId, pilotName, merged, message }; this device then flies for that pilot
     commIdentites(), commRetirerIdentite(id), commExport(), commEffacer()
   Top-level names start with comm (one shared scope). */
const COMM_RAISONS = ['injurieux', 'vie-privee', 'lieu-sensible', 'autre'];
const comm = { known: new Map(), lastRun: null };          // known: a circuit's gates (circEnc) → its id on the server

function commBase() {
  const b = typeof window.TARPIN_API_BASE === 'string' ? window.TARPIN_API_BASE.replace(/\/+$/, '') : '';
  if (b) return b + '/api/';
  if (/\.github\.io$/i.test(location.hostname) || location.protocol === 'file:') return null;
  return new URL('api/', document.baseURI).href;
}
/* AbortSignal.timeout is missing before Safari 16 */
function commSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return { signal: AbortSignal.timeout(ms), done() {} };
  if (typeof AbortController === 'function') { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return { signal: c.signal, done: () => clearTimeout(t) }; }
  return { signal: undefined, done() {} };
}
const COMM_STATUS = {
  400: 'Requête incomplète', 403: 'Refusé', 404: 'Introuvable', 409: 'Impossible pour l’instant', 410: 'Ce circuit n’est plus en ligne',
  413: 'Trop gros', 422: 'Refusé par le serveur', 429: 'Trop de demandes : réessayez dans un moment',
};
async function commCall(method, path, body) {
  const base = commBase();
  if (!base) return { ok: false, reason: 'hors-ligne', message: 'Pas de serveur de scores ici : partagez le circuit par son lien' };
  const s = commSignal(10000);
  let res;
  try {
    res = await fetch(base + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, signal: s.signal });
  } catch {
    return { ok: false, reason: 'hors-ligne', message: 'Serveur injoignable : vérifiez la connexion' };
  } finally { s.done(); }
  let data = null;
  try { if ((res.headers.get('content-type') || '').includes('application/json')) data = await res.json(); } catch { data = null; }
  if (res.ok && data) return { ok: true, status: res.status, data };
  if (!data || res.status >= 500) return { ok: false, reason: 'hors-ligne', status: res.status, message: 'Pas de serveur de scores ici : partagez le circuit par son lien' };
  return { ok: false, reason: 'refus', status: res.status, code: data.code || '', message: data.error || COMM_STATUS[res.status] || 'Refusé par le serveur', data };
}
const commMe = () => ({ pilotId: viral.sync.pilotId, deviceKey: viral.sync.deviceKey });
const commEnc = (gates, sol) => circEnc({ sol: !!sol, gates: gates.map((g) => [g[0], g[1], g[2], g[3]]) });
function commRemember(c) { if (c && Array.isArray(c.gates) && c.gates.length) comm.known.set(commEnc(c.gates, c.sol), c.id); }
/** the server's id of the circuit being raced, as the course of its replay sample ('c:<id>'), or '' */
function commCourseId() {
  if (!(typeof circIsOn === 'function' && circIsOn()) || !circ.cur) return '';
  const id = comm.known.get(circEnc(circ.cur));
  return id ? 'c:' + id : '';
}

/* ---- circuits */
async function commPublish(c = {}) {
  const gates = (c.gates || []).map((g) => (g.length > 4 && g[4] ? [g[0], g[1], g[2], g[3], String(g[4])] : [g[0], g[1], g[2], g[3]]));
  const body = { ...commMe(), niveau: c.niveau || world.cityId, nom: c.nom || c.n || '', gates, sol: !!c.sol };
  for (const k of ['spawn', 'km', 'bestSec', 'replay', 'sizes', 'iaSec', 'remixDe', 'remplace']) if (c[k] !== undefined && c[k] !== null && c[k] !== '') body[k] = c[k];
  const r = await commCall('POST', 'circuits', body);
  if (r.ok) {
    comm.known.set(commEnc(gates, c.sol), r.data.id);
    if (r.data.lien) r.data.lien = new URL(r.data.lien, document.baseURI).href;
  }
  return r;
}
function commList({ niveau = '', tri = 'selection', page = 0 } = {}) {
  const q = new URLSearchParams({ niveau: niveau || world.cityId || 'global', tri, page: String(page | 0) });
  return commCall('GET', 'circuits?' + q);
}
async function commGet(id) {
  // POST …/voir with the device key: its author also gets moderation { statut, motif }, even once it is taken down
  const r = await commCall('POST', `circuits/${encodeURIComponent(String(id))}/voir`, commMe());
  if (r.ok) {
    if (r.data.lien) r.data.lien = new URL(r.data.lien, document.baseURI).href;
    if (r.data.gates && r.data.gates.length) commRemember(r.data);
    return r;
  }
  if (r.status === 410) return { ...r, statut: r.data.statut };
  return r;
}
const commLike = (id) => commCall('POST', `circuits/${encodeURIComponent(String(id))}/like`, commMe());
function commReport(id, motif = 'autre', detail = '') {
  return commCall('POST', `circuits/${encodeURIComponent(String(id))}/signaler`, { ...commMe(), raison: COMM_RAISONS.includes(motif) ? motif : 'autre', detail: String(detail || '').slice(0, 300) });
}
const commDelete = (id) => commCall('DELETE', 'circuits/' + encodeURIComponent(String(id)), commMe());
const commMine = () => commCall('POST', 'circuits/mes', commMe());
/** races a circuit as commGet gave it (its level must be the one open) */
function commRace(c) {
  if (!c || !Array.isArray(c.gates) || c.gates.length < CIRC.MIN) return false;
  if (c.niveau && c.niveau !== world.cityId) { toast('Ce circuit se court dans un autre niveau'); return false; }
  if (viral.daily.active) window.__tarpin.stopDailyChallenge();          // else its finish would go to the daily board, which refuses it
  commRemember(c);
  circRun({ ...(c.id ? { id: String(c.id) } : {}), sol: !!c.sol, gates: c.gates.map((g) => [g[0], g[1], g[2], g[3]]), ...(c.sizes ? { sizes: c.sizes.slice() } : {}), ...(c.iaSec ? { iaSec: c.iaSec } : {}) });
  return true;
}

/* ---- a course or a circuit finished outside the daily challenge: its time to the server's board, once a run (both events may come) */
async function commSendRun(d) {
  if (!d.courseId || !(d.timeSec > 0)) return;
  const L = comm.lastRun, at = performance.now();          // the same run told twice: same course, about the same time, a moment apart
  if (L && L.courseId === d.courseId && Math.abs(L.timeSec - d.timeSec) < 1.5 && at - L.at < 5000) return;
  comm.lastRun = { courseId: d.courseId, timeSec: d.timeSec, at };
  if (!String(d.courseId).startsWith('c:') && d.craft !== 'quad') return;
  const r = await commCall('POST', 'runs', { ...commMe(), courseId: d.courseId, craft: d.craft, flight: d.flight || chrono.flight, timeSec: d.timeSec, maxKmh: d.maxKmh, proof: d.proof,
    ...(typeof rivgExtra === 'function' ? rivgExtra(d.courseId, d.timeSec) : {}) });      // the run's ghost when it may be a new best (61-rival.js)
  if (r.ok) { if (r.data.status === 'suspect') toast('Temps reçu : en attente de vérification'); else if (r.data.rank === 1) toast('Record du parcours !'); else if (r.data.rank > 1) toast(`Temps classé ${r.data.rank}e`); }
  else if (r.reason === 'refus') toast(r.status === 422 ? 'Temps refusé par le contrôle du serveur' : r.message);
  if (r.ok && r.data.pilotId && r.data.pilotId !== viral.sync.pilotId) commAdopt(r.data.pilotId);
}
window.addEventListener('tarpin:course-finish', (ev) => { commSendRun(ev.detail || {}); });
/* the editor's own event for a community circuit: { courseId: 'c:<id>', id, sec, splits, crashes, gates, record } */
window.addEventListener('tarpin:circuit-fini', (ev) => {
  const d = ev.detail || {};
  const id = d.id ?? (typeof d.courseId === 'string' ? d.courseId.replace(/^c:/, '') : '');
  if (!/^\d{1,12}$/.test(String(id)) || !(d.sec > 0)) return;
  const courseId = 'c:' + id;
  if (typeof circIsOn === 'function' && circIsOn() && circ.cur) comm.known.set(circEnc(circ.cur), Number(id));   // its later runs know their id
  // the replay sample of this run, whatever course the sampler had named (the editor may race it outside commRace)
  viralProofTick();
  const P = viral.proof;
  const proof = { v: 1, course: courseId, mode: settings.mode, pro: typeof pro !== 'undefined' && pro.on ? 1 : 0, gates: P.gates.slice(), frames: P.frames.slice() };
  P.done = proof;                                          // 41-viral.js then sends no tarpin:course-finish for this run
  commSendRun({ courseId, craft: settings.craft, timeSec: +Number(d.sec).toFixed(2), maxKmh: viral.maxKmh, proof });
});

/* ---- one pilot on several devices */
async function commTransfertCode() {
  const r = await commCall('POST', 'me/transfert', commMe());
  if (r.ok) r.data.url = new URL(r.data.path, document.baseURI).href;
  return r;
}
const commVoirCode = (code) => commCall('POST', 'me/transfert/voir', { code: String(code || '') });
async function commLier(code) {
  const r = await commCall('POST', 'me/lier', { ...commMe(), code: String(code || '') });
  if (r.ok) commAdopt(r.data.pilotId, r.data.pilotName);
  return r;
}
const commIdentites = () => commCall('POST', 'me/identites', commMe());
const commRetirerIdentite = (id) => commCall('DELETE', 'me/identites/' + encodeURIComponent(String(id)), commMe());
const commExport = () => commCall('POST', 'me/export', commMe());
async function commEffacer() {
  const r = await commCall('POST', 'me/delete', commMe());
  if (r.ok && r.data.deleted !== undefined) commResetPilot();
  return r;
}
/** this device now flies for another pilot (linked, or its pilot merged into another): the server said which */
function commAdopt(id, name) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return;
  viral.sync.pilotId = id; store.set('tarpin-pilot-id', id);
  if (typeof name === 'string' && name) { viral.sync.pilotName = name.slice(0, 24); store.set('tarpin-pilot-name', viral.sync.pilotName); }
}
/** after an erasure: a new pilot id and device key, as on a first visit */
function commResetPilot() {
  const b = new Uint8Array(18); crypto.getRandomValues(b);
  viral.sync.pilotId = 'p-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  viral.sync.deviceKey = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  viral.sync.pilotName = '';
  viral.sync.km = viral.sync.eur = viral.sync.sard = viral.sync.style = 0;
  store.set('tarpin-pilot-id', viral.sync.pilotId); store.set('tarpin-device-key', viral.sync.deviceKey); store.set('tarpin-pilot-name', '');
}
/** a sync the server refused (429, 403…): its tallies go back for the next one instead of being lost */
function commRestoreSync(d) {
  if (!d) return;
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  viral.sync.km += n(d.km); viral.sync.eur += n(d.eur); viral.sync.sard += n(d.sard); viral.sync.style += n(d.style);
}

/* ---- ?niveau=…&parcours=<slug>: the link of a published circuit opens the game on it, once its level is there */
{
  const commSlug = new URLSearchParams(location.search).get('parcours');
  if (commSlug && /^[a-z0-9]{6,16}$/.test(commSlug) && commBase()) {
    let tries = 0, switching = false;
    const tick = async () => {
      if (++tries > 360) return;
      if (!world.city || !circOk() || game.state === 'play' || levelBusy || (typeof depart !== 'undefined' && depart.busy) || (typeof dist !== 'undefined' && dist.pending)) { setTimeout(tick, 500); return; }
      const r = await commGet(commSlug);
      if (!r.ok) { toast(r.message || 'Circuit introuvable'); return; }
      if (r.data.niveau && r.data.niveau !== world.cityId) {
        if (!switching && ['marseille', 'bb', 'global'].includes(r.data.niveau)) {
          switching = true;
          if (typeof tutoLourdOk === 'function' && !(await tutoLourdOk(r.data.niveau, r.data.nom || 'ce circuit'))) return;
          if (r.data.gates && r.data.gates.length && MAPS[r.data.niveau]) {
            const g0 = r.data.gates[0];
            store.set('drone-bureau-depart-' + r.data.niveau, JSON.stringify({ x: +g0[0].toFixed(2), z: +g0[2].toFixed(2) }));
          }
          await setLevel(r.data.niveau);
          setTimeout(tick, 400);
        } else if (tries < 360) setTimeout(tick, 500);
        return;
      }
      if (commRace(r.data)) { toast(`Circuit « ${r.data.nom} » de ${r.data.auteur}`); if (typeof circShowChallenge === 'function') circShowChallenge(r.data); }
    };
    setTimeout(tick, 1000);
  }
}

/* the editor and the « Circuits de la communauté » screen (49-editeur.js, src/Communaute.tsx) call commPublish, commList, commGet…
   and read a list as an array of cards { gates (a count, or the gates), best: {sec, nom}, created }: these adapt the answers */
function commCard(c) {
  if (!c || typeof c !== 'object') return c;
  const best = c.bestSec !== null && c.bestSec !== undefined ? { sec: +c.bestSec, nom: c.bestPilot || '' } : c.best || null;
  return { ...c, gates: Array.isArray(c.gates) ? c.gates : c.portes ?? c.gates, best, created: c.createdAt || c.created };
}
async function commListCards(o) { const r = await commList(o); return r.ok ? { ...r, data: (r.data.circuits || []).map(commCard), suivant: !!r.data.suivant } : r; }
async function commGetCard(id) { const r = await commGet(id); return r.ok ? { ...r, data: commCard(r.data) } : r; }

window.__tarpin.comm = {
  commPublish, commList: commListCards, commGet: commGetCard, commLike, commReport, commDelete, commMine,
  online: () => !!commBase(),
  publish: commPublish, list: commList, get: commGet, like: commLike, report: commReport, delete: commDelete, mine: commMine, race: commRace,
  courseId: commCourseId, raisons: COMM_RAISONS.slice(),
  transfertCode: commTransfertCode, voirCode: commVoirCode, lier: commLier, identites: commIdentites, retirerIdentite: commRetirerIdentite,
  exporter: commExport, effacer: commEffacer, adopt: commAdopt, restoreSync: commRestoreSync,
};
