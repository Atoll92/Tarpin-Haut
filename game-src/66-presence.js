/* ------------------------------------------------------------------ Steam Rich Presence (desktop build only)
   What the pilot is doing, for his Steam friends: « En course : La Corniche », « Vol libre : Vieux-Port », « Mission : Feu de garrigue », « Livraison Tarpin Chaud (drone) : 84,20 € »…
   Every two seconds the state is read; when it changed, window.tarpinDesktop.presence({ token, vars, status }) hands it to the desktop app
   (desktop/main.cjs → steamworks.js localplayer.setRichPresence): `steam_display` = token, one key per variable, and `status`, the plain line.
   The tokens and their texts are in desktop/steam/rich_presence_{french,english}.vdf (to upload in Steamworks, Rich Presence localization).
   On the web, or a desktop build without the bridge, nothing runs. */
const PRES_LEVELS = { marseille: 'Rue d\'Italie', bb: 'Marseille BB', global: 'Marseille' };
const pres = { last: '', on: !!(window.tarpinDesktop && window.tarpinDesktop.presence) };
function presLieu() {
  if (world.isScan) return 'Un scan';
  if (!world.city) return 'Le bureau';
  if (world.cityId === 'global') {
    let best = null, bd = 260; for (const l of LIEUX) { const d = Math.hypot(drone.pos.x - l[2], drone.pos.z - l[3]); if (d < bd) { bd = d; best = l[1]; } }
    if (best) return best.split(' · ')[0];
    const d = dist.list && dist.list[dist.cur]; return d ? String(d.name || 'Marseille').split(' · ')[0] : 'Marseille';
  }
  return PRES_LEVELS[world.cityId] || 'Marseille';
}
function presCourse() {
  if (circIsOn()) return (circ.cur && circ.cur.nom) || 'circuit perso';
  if (world.cityId === 'global') { const c = activeOfficialCourse(); return c.shortTitle || c.title; }
  return PRES_LEVELS[world.cityId] || 'parcours';
}
/* -> [token, vars, status] */
function presNow() {
  const st = game.state;
  if (st === 'replay') return ['#Replay', {}, 'Revoit son vol'];
  if (st === 'menu' && !(typeof edit !== 'undefined' && edit.open)) return ['#Menu', {}, 'Au menu'];
  let r;
  if (typeof arc !== 'undefined' && arc.on) { const e = arc.calc ? arcEur(arc.calc.score) : '0,00 €'; r = ['#Arcade', { score: e, engin: arc.craft === 'car' ? 'trottinette' : 'drone' }, `Livraison Tarpin Chaud (${arc.craft === 'car' ? 'trottinette' : 'drone'}) : ${e}`]; }
  else if (typeof feug !== 'undefined' && feug.on) r = ['#Mission', { mission: 'Feu de garrigue' }, 'Mission : Feu de garrigue'];
  else if (typeof sec !== 'undefined' && sec.on) r = ['#Mission', { mission: 'Secours en calanques' }, 'Mission : Secours en calanques'];
  else if (typeof tuto !== 'undefined' && tuto.on) r = ['#Tuto', {}, 'Tutoriel : brevet de pilote'];
  else if (typeof edit !== 'undefined' && (edit.open || edit.on)) r = ['#Editeur', {}, 'Éditeur de parcours'];
  else if (typeof viral !== 'undefined' && viral.daily.active) { const c = presCourse(); r = ['#Defi', { course: c }, 'Défi du jour : ' + c]; }
  else if (livOn()) { const l = presLieu(); r = ['#Livraison', { lieu: l }, 'Livraisons : ' + l]; }
  else if (!freeRoam() && world.gates.length) { const c = presCourse(); r = ['#Course', { course: c }, 'En course : ' + c]; }
  else if (isCar()) { const l = presLieu(); r = ['#Trott', { lieu: l }, 'En trottinette : ' + l]; }
  else { const l = presLieu(); r = ['#Libre', { lieu: l }, 'Vol libre : ' + l]; }
  if (st === 'paused' || st === 'finished') r[2] += st === 'paused' ? ' (en pause)' : ' (arrivée)';
  return r;
}
function presTick() {
  if (!pres.on) return;
  let r; try { r = presNow(); } catch { return; }
  const k = JSON.stringify(r); if (k === pres.last) return; pres.last = k;
  try { const p = window.tarpinDesktop.presence({ token: r[0], vars: r[1], status: r[2] }); if (p && p.catch) p.catch(() => {}); } catch { /* no Steam */ }
}
if (pres.on) setInterval(presTick, 2000);
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { pres, presNow, presLieu }); });
