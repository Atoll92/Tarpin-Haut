/* ------------------------------------------------------------------ a wind that pushes: the mistral (and the storm) felt in the sticks
   When the sky of the flight is windy (mistral, storm), the drone is pushed downwind, in gusts. A wall, a block or a hill
   just upwind shelters: streets are calm, squares, quays, roofs and ridges are not, and it blows harder with height. In assisted mode
   the drone leans into it by itself and still drifts a little; in manual it is all the pilot's. The scooter is spared. A line of the
   display gives the wind, its direction against the view, and says when a gust is on or when one is in the lee. */
const VENT = { MIN: 0.5, A: 1.0, KMH: 55 };
const vent = { t: 0, gust: 1, lee: 1, leeT: 1, leeTurb: 0, leeTurbT: 0, venturi: 1, venturiT: 1, eddyT: 0, eddyX: 0, eddyY: 0, eddyZ: 0, probe: 0, k: 0, hud: 0, shown: '' };
const ventOn = () => !!world.city && !!city.col && amb.on && AMBIANCES[amb.id].wind >= VENT.MIN;
const ventLoud = () => (ventOn() ? 0.6 + 0.45 * vent.gust : 1);                          // the sound of the wind follows the gusts
/* per physics step, for a craft in the air */
function ventPush(dt) {
  const d = drone; if (!ventOn() || isCar() || d.state !== 'fly' || d.landed) { vent.k = 0; vent.leeTurb = 0; vent.venturi = 1; return; }
  const P = AMBIANCES[amb.id], W = amb.uni.uWindDir.value, S = city.col.S, p = d.pos;
  if ((vent.probe -= dt) <= 0) {
    vent.probe = 0.15; vent.leeT = 1; vent.leeTurbT = 0; vent.venturiT = 1;
    let hitM = 0;
    for (const [m, k] of [[5, 0.12], [12, 0.3], [24, 0.55]]) {
      if (pointBlocked(p.x - W.x * m / S, p.y, p.z - W.y * m / S)) { vent.leeT = k; hitM = m; break; }
    }
    if (hitM > 0) {
      // Lee-side detached rotor zone: strongest 10-24 m behind tall structures/ridges
      vent.leeTurbT = hitM >= 12 ? 0.85 : 0.42;
    } else {
      // Urban canyon Venturi corridor: wind accelerates when channelled between two close walls
      const lx = -W.y * 9 / S, lz = W.x * 9 / S;
      if (pointBlocked(p.x + lx, p.y, p.z + lz) && pointBlocked(p.x - lx, p.y, p.z - lz)) vent.venturiT = 1.38;
    }
  }
  vent.lee += (vent.leeT - vent.lee) * Math.min(1, dt * 3);
  vent.leeTurb += (vent.leeTurbT - vent.leeTurb) * Math.min(1, dt * 2.5);
  vent.venturi += (vent.venturiT - vent.venturi) * Math.min(1, dt * 3);
  const agl = (p.y - world.groundAt(p.x, p.z)) * S;
  vent.k = P.wind * vent.gust * vent.lee * vent.venturi * clamp(0.65 + agl / 110, 0.65, 1.3);
  const a = VENT.A * vent.k * 1; d.vel.x += W.x * a * dt; d.vel.z += W.y * a * dt;
  // Detached lee-side rotor turbulence: gentle vertical & angular eddies behind buildings and cliffs
  if (vent.leeTurb > 0.05) {
    if ((vent.eddyT -= dt) <= 0) {
      vent.eddyT = 0.08 + Math.random() * 0.14;
      vent.eddyX = (Math.random() - 0.5) * 2;
      vent.eddyY = (Math.random() - 0.55) * 2;       // slight downward bias (lee sink)
      vent.eddyZ = (Math.random() - 0.5) * 2;
    }
    const tb = vent.leeTurb * P.wind * vent.gust;
    d.vel.y += vent.eddyY * 0.42 * tb * dt;
    if (settings.mode === 'acro' || settings.mode === 'manual') {
      d.rr += vent.eddyX * 0.75 * tb * dt;
      d.pr += vent.eddyZ * 0.65 * tb * dt;
    }
  }
  // Calanques ridge lift (upwind face) & lee downdraft (downwind face) along steep limestone walls
  if (typeof natureOn === 'function' && city.data && natureOn(city.data.head) && agl > 1 && agl < 38) {
    const g0 = world.groundAt(p.x - W.x * 10 / S, p.z - W.y * 10 / S), g1 = world.groundAt(p.x + W.x * 10 / S, p.z + W.y * 10 / S);
    const slope = (g1 - g0) * S / 20;
    if (slope > 0.35) {
      const lift = clamp((slope - 0.35) * 1.4, 0, 1.2) * (1 - agl / 38) * P.wind * vent.gust;
      d.vel.y += lift * dt;
    } else if (slope < -0.35) {
      const sink = clamp((-slope - 0.35) * 1.1, 0, 0.95) * (1 - agl / 38) * P.wind * vent.gust;
      d.vel.y -= sink * dt;
    }
  }
}
/* per frame: the gusts (a slow swell, a burst now and then), the trees that follow them, and the line of the display */
function ventFrame(dt) {
  const el = $('osd-wind'), on = ventOn() && hudLive();
  if (ventOn()) { vent.t += dt; const t = vent.t; vent.gust = 0.75 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1.3) + 0.6 * Math.max(0, Math.sin(t * 0.31 + 2.1)) ** 6; amb.uni.uWind.value = AMBIANCES[amb.id].wind * (0.55 + 0.45 * vent.gust); }
  if (el.hidden === on) el.hidden = !on; if (!on || (vent.hud -= dt) > 0) return; vent.hud = 0.2;
  const W = amb.uni.uWindDir.value, P = AMBIANCES[amb.id], air = !isCar() && !drone.landed, kmh = Math.round(VENT.KMH * P.wind * vent.gust * (air ? vent.lee * vent.venturi : 1) / 5) * 5;
  camera.getWorldDirection(_fu); const fl = Math.hypot(_fu.x, _fu.z) || 1, fx = _fu.x / fl, fz = _fu.z / fl, ang = Math.atan2(W.x * -fz + W.y * fx, W.x * fx + W.y * fz);
  const word = isCar() ? '' : air && vent.venturi > 1.15 ? ' · venturi' : air && vent.leeTurb > 0.55 && vent.lee > 0.2 ? ' · remous' : air && vent.lee < 0.45 ? ' · à l\'abri' : vent.gust > 1.2 ? ' · rafale' : '', txt = `${P.storm ? 'Vent d\'orage' : 'Mistral'} ${kmh} km/h${word}`;
  if (txt !== vent.shown) { vent.shown = txt; el.lastChild.textContent = ' ' + txt; el.classList.toggle('hot', word === ' · rafale' || word === ' · venturi'); }
  el.firstChild.style.transform = `rotate(${ang.toFixed(2)}rad)`;
}
