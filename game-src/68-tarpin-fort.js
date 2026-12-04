/* ------------------------------------------------------------------ the hidden fourth medal « Tarpin Fort » (4 December 2026, for the Steam release)
   Trackmania's author medal: beyond bronze, silver and gold, a time set on a very clean run. Each official course carries it as
   medals.quad.fort (32-circuit.js): the strong AI rival's base time on that course (k65, the time T the gold is drawn from) × 0.90,
   rounded down to the second. It stays hidden (no time on the medal bar, nothing in the shell) until gold is held on that course on this
   device: then the result screen gives it as the next medal, the bar shows it, and getState().courses carries it. Beating it is a medal
   of its own (medalFor gives 'fort'), kept on the device by course (`tarpin-fort`: { courseId: best time }), and the Steam achievement
   `tarpin-fort` (51-succes.js). */
const TFORT_KEY = 'tarpin-fort';
const tfortOf = (c) => (c && c.medals && c.medals.quad && c.medals.quad.fort) || 0;
function tfortKept() { try { const o = JSON.parse(store.get(TFORT_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
/* gold held on that course on this device (its record within the gold), or the medal itself already won */
function tfortRevealed(c) {
  if (!c || !tfortOf(c)) return false;
  if (tfortKept()[c.id]) return true;
  try { const r = JSON.parse(store.get(officialCourseBestKey(c.id, 'quad')) || 'null'); return !!r && r.time > 0 && r.time <= c.medals.quad.or; } catch { return false; }
}
/* the course raced now, when it is an official one in its own city (as activeMedals reads it) */
function tfortCourse() {
  if (world.isScan || circIsOn() || !world.city || world.cityId !== 'global' || isCar()) return null;
  return activeOfficialCourse();
}
/* from finishRun: a run within the medal is kept, and the achievement */
function tfortFinish() {
  const c = tfortCourse(), f = tfortOf(c); if (!c || !f || !(game.time <= f) || c.gates.length !== world.gates.length) return false;
  const kept = tfortKept(), was = kept[c.id];
  if (!was || game.time < was) { kept[c.id] = +game.time.toFixed(2); try { store.set(TFORT_KEY, JSON.stringify(kept)); } catch { /* full device */ } }
  if (!was) toast('Médaille Tarpin Fort · ' + (c.shortTitle || c.title), 4200);
  succ('tarpin-fort');
  window.dispatchEvent(new CustomEvent('tarpin:tarpin-fort', { detail: { id: c.id, time: game.time, fort: f, first: !was } }));
  return true;
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { tfortOf, tfortKept, tfortRevealed, tfortFinish, TFORT_KEY, officialCourseById, OFFICIAL_COURSES, viral }); });
