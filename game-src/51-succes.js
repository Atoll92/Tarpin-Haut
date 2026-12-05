/* ------------------------------------------------------------------ achievements (« succès ») for the Steam edition
   The ids are the API names of desktop/steam/achievements.json (French and English names and descriptions), which the owner must also
   create in Steamworks (App Admin → Stats & Achievements) before they can unlock. succ(id) asks the desktop app (window.tarpinDesktop,
   desktop/preload.cjs → steamworks.js) to unlock one; on the web it does nothing but remember it on the device (`tarpin-succes`) and tell
   the page (CustomEvent 'tarpin:succes', for the tests). Each id is sent once per page; the desktop app is asked again on its next start,
   which is harmless (Steam keeps an unlocked achievement). */
const SUCC_IDS = ['brevet', 'premier-parcours', 'premier-sprint', 'corniche-ia-fort', 'grand-tour-ia-fort', 'sprints-ia-fort', 'medaille-or', 'record-battu',
  'chrono-vert', 'defi-du-jour', 'rivaux-battus', 'parcours-publie', 'circuit-perso', 'acro-backflip', 'mistral-reel', 'sous-le-viaduc', 'porte-kiosque',
  'porte-orient', 'sommet-cma', 'livraison', 'tarpin-fort', 'spots-10', 'spots-tous', 'arcade-150', 'arcade-serie-10'];
const SUCC_NAMES = {
  brevet: 'Brevet du Vieux-Port', 'premier-parcours': 'Tarpin loin', 'premier-sprint': 'Une minute chrono',
  'corniche-ia-fort': 'Roi de la Corniche', 'grand-tour-ia-fort': 'Plus fort que la machine', 'sprints-ia-fort': 'Sprinteur',
  'medaille-or': 'Médaille d\'or', 'record-battu': 'Encore mieux', 'chrono-vert': 'Tout au vert', 'defi-du-jour': 'Défi relevé',
  'rivaux-battus': 'Devant tout le monde', 'parcours-publie': 'Bâtisseur', 'circuit-perso': 'Fait maison', 'acro-backflip': 'Salto arrière',
  'mistral-reel': 'Contre le mistral', 'sous-le-viaduc': 'Sous les arches', 'porte-kiosque': 'Le Kiosque',
  'porte-orient': 'Porte de l\'Orient', 'sommet-cma': 'Tout là-haut', livraison: 'Livré !', 'tarpin-fort': 'Tarpin Fort', 'spots-10': 'Chasseur de spots', 'spots-tous': 'Légende de Marseille',
  'arcade-150': 'Tarpin chaud', 'arcade-serie-10': 'Dix à la suite',
};
const succ_ = { sent: new Set(), kept: (() => { try { return new Set(JSON.parse(store.get('tarpin-succes') || '[]')); } catch { return new Set(); } })(),
  flip: 0, flipT: 0, mistralT: 0 };
function succ(id) {
  if (!SUCC_IDS.includes(id) || succ_.sent.has(id)) return; succ_.sent.add(id);
  const fresh = !succ_.kept.has(id);
  if (fresh) {
    succ_.kept.add(id); store.set('tarpin-succes', JSON.stringify([...succ_.kept]));
    if (typeof toast === 'function') toast('Succès · ' + (SUCC_NAMES[id] || id));
    if (typeof audio !== 'undefined' && audio.ctx && typeof blip === 'function') { blip(660, 0.09, 'triangle', 0.1, 880, 0, 0.4); blip(990, 0.14, 'triangle', 0.11, 1320, 0.08, 0.45); }
  }
  try { window.tarpinDesktop?.achievement?.(id)?.catch?.(() => {}); } catch { /* not the desktop app, or no Steam */ }
  window.dispatchEvent(new CustomEvent('tarpin:succes', { detail: { id, fresh, name: SUCC_NAMES[id] || id } }));
}
/* a gate just passed (from chronoGate): the named gates that have their own achievement */
function succGate(g) {
  const n = g && g.name; if (!n) return;
  if (n.startsWith('Le Kiosque')) succ('porte-kiosque'); else if (n === "Porte de l'Orient") succ('porte-orient'); else if (n === 'Sommet Tour CMA CGM') succ('sommet-cma');
}
/* a course finished (finishRun, or the daily race won) */
function succFinish(daily) {
  if (daily) succ('defi-du-jour');
  if (game.record && game.lastDelta !== null && game.lastDelta < 0) succ('record-battu');
  if (chrono.kind === 'record' && chrono.green >= world.gates.length && world.gates.length >= 5) succ('chrono-vert');
  if (typeof iaOn === 'function' && iaOn() && ia.n >= 3 && ia.lvl === 'fort' && iaPlace1()[0] === 1) succ('rivaux-battus');
  if (circIsOn()) { if (circ.cur === circ.mine) succ('circuit-perso'); return; }
  if (!world.city || world.cityId !== 'global' || isCar() || world.isScan) return;
  const c = activeOfficialCourse(); if (c.gates.length !== world.gates.length) return;
  succ(c.sprint ? 'premier-sprint' : 'premier-parcours');
  if (medalFor(game.time) === 'or' || medalFor(game.time) === 'fort') succ('medaille-or');
  const beat = (k) => { try { const r = JSON.parse(store.get(officialCourseBestKey(k.id, 'quad')) || 'null'); return !!r && r.time > 0 && r.time < officialAiBestSec(k); } catch { return false; } };
  if (c.id === CORNICHE_TOUR.id && game.time < officialAiBestSec(c)) succ('corniche-ia-fort');
  if (c.id === GRAND_TOUR.id && game.time < officialAiBestSec(c)) succ('grand-tour-ia-fort');
  if (c.sprint && OFFICIAL_COURSES.filter((k) => k.sprint).every(beat)) succ('sprints-ia-fort');
}
const _sU = new V3(), _sF = new V3();
function succFrame(dt) {                                                   // from viralFrame: what is seen in flight
  if (game.state !== 'play' || isCar()) { succ_.flip = 0; return; }
  const d = drone; if (d.state !== 'fly') { succ_.flip = 0; succ_.mistralT = 0; return; }
  if (settings.mode === 'acro') {                                          // a backflip: upright, nose up past the vertical, upside down, upright again, within 2.5 s
    _sU.set(0, 1, 0).applyQuaternion(d.quat); _sF.set(0, 0, -1).applyQuaternion(d.quat);
    const s = succ_.flip; succ_.flipT += dt;
    if (s === 0) { if (_sU.y > 0.6) { succ_.flip = 1; succ_.flipT = 0; } }
    else if (succ_.flipT > 2.5) succ_.flip = 0;
    else if (s === 1) { if (_sF.y > 0.7 && _sU.y < 0.3) succ_.flip = 2; else if (_sF.y < -0.7) succ_.flip = 0; else if (_sU.y > 0.6) succ_.flipT = 0; }
    else if (s === 2) { if (_sU.y < -0.5) succ_.flip = 3; }
    else if (s === 3 && _sU.y > 0.6) { succ('acro-backflip'); succ_.flip = 0; }
  }
  if (world.city && world.cityId === 'global') {
    if (typeof archUnder === 'function' && archUnder(d.pos.x, d.pos.y, d.pos.z) !== null) succ('sous-le-viaduc');
    if (settings.ambChoice === 'reel' && amb.id === 'mistral' && (succ_.mistralT += dt) > 30) succ('mistral-reel');
  }
}
