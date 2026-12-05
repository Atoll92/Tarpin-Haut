/* ------------------------------------------------------------------ instant restart, as in Trackmania (4 December 2026, for the Steam release)
   In a race (an official course, a sprint, a circuit of one's own or of the community, the daily challenge), R, the pad's Back / Share button
   (8) or the touch button « ↺ » put the craft back before gate 1 at once: no fade, no menu, no loading. Same sky, same rivals, the timer armed
   again for the first throttle (game.running waits for the take-off, 04-game.js). What is reset is what startGame resets (resetRun: gates,
   splits, chrono's reference and record ghost, the daily challenge's clock and ghost, the rivals; recStart: the recorder and the vehicles'
   records), plus the camera put behind the craft at once, so that the first frame of the new run already shows the start.
   Where it does not apply (free roam, the tutorial, a delivery, a mission, the fire exercise) R keeps its old meaning: back to the last gate,
   or to the start. In a race the old meaning moved to Backspace (and the pad's Square, as before).
   relance.last: { how, ms (handler), frame (key to the end of the first frame drawn after it), at } for tools/tests/k87.py. */
const relance = { n: 0, t0: 0, how: '', last: null, slow: false };
function relanceOk() {
  if (game.state !== 'play' && game.state !== 'finished') return false;
  if (arcOn()) return !arc.busy && !depart.busy && !levelBusy;              // « Livraison Tarpin Chaud » (71-arcade.js): R and « Rejouer » start the run again, its countdown included
  if (freeRoam() || !world.gates.length || depart.busy || levelBusy) return false;
  if (tuto.on || livOn() || sec.on || feug.on) return false;
  if (game.state === 'finished' && $('menu').hidden) return false;          // another screen took the end of the run (the editor's map after « Tester »)
  return true;
}
/* the start's district: built (the city or a built neighbour) or not; not built means a jump, behind the fade */
function relanceDistrict() {
  if (!dist.list || world.cityId !== 'global' || !world.city) return -1;
  const sp = world.spawn.pos, q = iaHere(sp.x, sp.z);
  return q && q !== IA_OUT && q.j >= 0 && !iaBuilt(q.j) ? q.j : -1;
}
function relanceRun(how = 'R', t0 = performance.now()) {
  if (!relanceOk()) return false;
  const far = relanceDistrict();
  if (far >= 0) {                                                            // the start's district was dropped (a long course): fetched and built behind the fade, then the same restart
    if (relance.slow) return true; relance.slow = true;
    districtGoto(far).then(() => { relance.slow = false; relanceRun(how, performance.now()); }, () => { relance.slow = false; });
    return true;
  }
  const h0 = performance.now();
  if (game.state !== 'play') {                                               // from the result screen: back in the air without the menu
    $('menu').hidden = true; $('osd').hidden = false; $('touch').hidden = !touchAxes.active; if (usesMouse()) lockMouse();
  }
  showCraft(); resetRun(); recStart(); game.state = 'play';
  osd.staticLvl = 0; osd.bannerT = 0; $('banner').classList.remove('on'); game.fovPunch = 0;
  const d = drone, view = viewOf();
  if (view !== 'fpv') camPos.set(d.pos.x + Math.sin(d.yaw) * 1.15, d.pos.y + 0.4, d.pos.z + Math.cos(d.yaw) * 1.15);      // the chase camera behind the craft at once, not sliding back from where the run ended
  else camPos.copy(d.pos);
  input.throttle = input.yaw = input.pitch = input.roll = 0;
  relanceUi(); circUi();
  relance.n++; relance.t0 = t0; relance.how = how;
  relance.last = { how, ms: +(performance.now() - h0).toFixed(2), frame: null, at: relance.n };
  window.dispatchEvent(new CustomEvent('tarpin:relance', { detail: { how, n: relance.n } }));
  return true;
}
/* from the frame loop, after the frame is drawn: how long from the key to the first frame of the new run */
function relanceDrawn() {
  if (!relance.t0) return;
  if (relance.last) relance.last.frame = +(performance.now() - relance.t0).toFixed(2);
  relance.t0 = 0;
}
/* the touch button, shown in a race only */
function relanceUi() {
  const b = $('tb-relance'); if (!b) return;
  const show = touchAxes.active && game.state === 'play' && relanceOk();
  if (b.hidden === show) b.hidden = !show;
}
$('tb-relance')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); relanceRun('touch', performance.now()); });
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { relance, relanceRun, relanceOk }); });
