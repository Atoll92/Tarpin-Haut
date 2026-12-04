/* ------------------------------------------------------------------ a wind that pushes: the mistral (and the storm) felt in the sticks
   When the sky of the flight is windy (mistral, storm), the drone is pushed downwind, in gusts. A wall, a block or a hill
   just upwind shelters: streets are calm, squares, quays, roofs and ridges are not, and it blows harder with height. In assisted mode
   the drone leans into it by itself and still drifts a little; in manual it is all the pilot's. The scooter is spared. A line of the
   display gives the wind, its direction against the view, and says when a gust is on or when one is in the lee. */
const VENT = { MIN: 0.5, A: 1.0, KMH: 55 };
const vent = { t: 0, gust: 1, lee: 1, leeT: 1, probe: 0, k: 0, hud: 0, shown: '' };
const ventOn = () => !!world.city && !!city.col && amb.on && AMBIANCES[amb.id].wind >= VENT.MIN;
const ventLoud = () => (ventOn() ? 0.6 + 0.45 * vent.gust : 1);                          // the sound of the wind follows the gusts
/* per physics step, for a craft in the air */
function ventPush(dt) {
  const d = drone; if (!ventOn() || isCar() || d.state !== 'fly' || d.landed) { vent.k = 0; return; }
  const P = AMBIANCES[amb.id], W = amb.uni.uWindDir.value, S = city.col.S, p = d.pos;
  if ((vent.probe -= dt) <= 0) { vent.probe = 0.15; vent.leeT = 1; for (const [m, k] of [[5, 0.12], [12, 0.3], [24, 0.55]]) if (pointBlocked(p.x - W.x * m / S, p.y, p.z - W.y * m / S)) { vent.leeT = k; break; } }
  vent.lee += (vent.leeT - vent.lee) * Math.min(1, dt * 3);
  const agl = (p.y - world.groundAt(p.x, p.z)) * S; vent.k = P.wind * vent.gust * vent.lee * clamp(0.65 + agl / 110, 0.65, 1.3);
  const a = VENT.A * vent.k * 1; d.vel.x += W.x * a * dt; d.vel.z += W.y * a * dt;
  // Calanques ridge lift: wind deflected upward along steep limestone walls (rewards low cliff-hugging lines)
  if (typeof natureOn === 'function' && city.data && natureOn(city.data.head) && agl > 1 && agl < 38) {
    const g0 = world.groundAt(p.x - W.x * 10 / S, p.z - W.y * 10 / S), g1 = world.groundAt(p.x + W.x * 10 / S, p.z + W.y * 10 / S);
    const slope = (g1 - g0) * S / 20;
    if (slope > 0.35) {
      const lift = clamp((slope - 0.35) * 1.4, 0, 1.2) * (1 - agl / 38) * P.wind * vent.gust;
      d.vel.y += lift * dt;
    }
  }
}
/* per frame: the gusts (a slow swell, a burst now and then), the trees that follow them, and the line of the display */
function ventFrame(dt) {
  const el = $('osd-wind'), on = ventOn() && hudLive();
  if (ventOn()) { vent.t += dt; const t = vent.t; vent.gust = 0.75 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1.3) + 0.6 * Math.max(0, Math.sin(t * 0.31 + 2.1)) ** 6; amb.uni.uWind.value = AMBIANCES[amb.id].wind * (0.55 + 0.45 * vent.gust); }
  if (el.hidden === on) el.hidden = !on; if (!on || (vent.hud -= dt) > 0) return; vent.hud = 0.2;
  const W = amb.uni.uWindDir.value, P = AMBIANCES[amb.id], air = !isCar() && !drone.landed, kmh = Math.round(VENT.KMH * P.wind * vent.gust * (air ? vent.lee : 1) / 5) * 5;
  camera.getWorldDirection(_fu); const fl = Math.hypot(_fu.x, _fu.z) || 1, fx = _fu.x / fl, fz = _fu.z / fl, ang = Math.atan2(W.x * -fz + W.y * fx, W.x * fx + W.y * fz);
  const word = isCar() ? '' : air && vent.lee < 0.45 ? ' · à l\'abri' : vent.gust > 1.2 ? ' · rafale' : '', txt = `${P.storm ? 'Vent d\'orage' : 'Mistral'} ${kmh} km/h${word}`;
  if (txt !== vent.shown) { vent.shown = txt; el.lastChild.textContent = ' ' + txt; el.classList.toggle('hot', word === ' · rafale'); }
  el.firstChild.style.transform = `rotate(${ang.toFixed(2)}rad)`;
}
