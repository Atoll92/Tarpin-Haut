/* ------------------------------------------------------------------ the drone's freestyle: flying close pays, gates or not
   Over a city the quad scores the way the scooter does (same tally and chain, trottScore): skimming the ground, the water or the roofs,
   brushing a wall, threading a narrow street, a long dive pulled out of, a flip, the Ombrière from underneath. Distances are real metres
   (game units × the scale of the level). A crash breaks the chain. The city collides as a height field, so « under » exists only where
   the model is open: the Ombrière today, the arch of the Vallon des Auffes when the pipeline carves it. */
const FREE = { V: 9, SKIM: 2, WALL: 1.5, GAP: 6, DIVE_V: 7, DIVE_H: 25 };
const free = { t: 0, skim: 0, wall: 0, wallOut: 9, gap: 0, gapOut: 9, dive: false, diveTop: 0, inv: false, under: 0, arch: 0 };
const _fu = new V3();
const freeOn = () => !!world.city && !!city.col && settings.craft === 'quad' && game.state === 'play';
function freeNear(slug, r) { if (world.cityId !== 'global') return false; const l = LIEUX.find((q) => q[0] === slug); return !!l && Math.hypot(drone.pos.x - l[2], drone.pos.z - l[3]) < r; }
function updateFreestyle(dt) {
  if (!freeOn()) return; const d = drone, F = free;
  if (d.state !== 'fly' || d.landed) { if (d.state !== 'fly') trott.combo = 0; F.skim = F.wall = F.gap = 0; F.wallOut = F.gapOut = 9; F.dive = false; F.inv = false; return; }
  _fu.set(0, 1, 0).applyQuaternion(d.quat); if (_fu.y < -0.3) F.inv = true; else if (F.inv && _fu.y > 0.8) { F.inv = false; trottScore(120, 'Figure à l\'envers'); }
  F.t += dt; if (F.t < 0.1) return; const h = F.t; F.t = 0;
  const S = city.col.S, p = d.pos, vh = Math.hypot(d.vel.x, d.vel.z), v = d.vel.length() * S, vy = d.vel.y * S, g = world.groundAt(p.x, p.z), surf = world.surfAt(p.x, p.z), agl = (p.y - surf) * S;
  const roof = (surf - g) * S > 2.5, wet = g <= (0.4 - city.data.head.alt0) / S + city.off.y + 0.01, port = world.cityId === 'global' && p.x > -330 && p.x < -70 && Math.abs(p.z - 68) < 60;
  // low and fast: over the ground, the water, the roofs
  if (v > FREE.V && agl > 0.05 && agl < FREE.SKIM) { F.skim += h; if (F.skim >= 1) { F.skim -= 1; trottScore(roof ? 30 : 20, roof ? 'Au ras des toits' : wet ? (port ? 'Rase-mottes sur le port' : 'Rase-mottes sur l\'eau') : 'Rase-mottes'); } } else F.skim = 0;
  // walls: one close by, or one on each side
  let tight = false, close = false;
  if (vh * S > FREE.V) {
    const nx = -d.vel.z / vh, nz = d.vel.x / vh, probe = (s) => { for (let k = 1; k <= 6; k++) { const r = k * 0.75 / S; if (pointBlocked(p.x + nx * s * r, p.y, p.z + nz * s * r)) return k * 0.75; } return 99; }, L = probe(1), R = probe(-1);
    tight = L + R <= FREE.GAP; close = !tight && Math.min(L, R) <= FREE.WALL;
  }
  if (tight) { if (F.gapOut > 0.5) { trottScore(60, 'Passage étroit'); F.gap = 0; } else if ((F.gap += h) >= 1) { F.gap -= 1; trottScore(30, 'Passage étroit', false); } F.gapOut = 0; } else F.gapOut += h;
  if (close) { if (F.wallOut > 1) { trottScore(25, 'Au ras du mur'); F.wall = 0; } else if ((F.wall += h) >= 1) { F.wall -= 1; trottScore(15, 'Au ras du mur', false); } F.wallOut = 0; } else F.wallOut += h;
  // the Ombrière of the Vieux-Port, from underneath
  const M = city.mirror, below = M && v > 3 && p.y < M.y + city.off.y && Math.hypot(p.x - M.x - city.off.x, p.z - M.z - city.off.z) < 3;
  if (below) { if (F.under <= 0) trottScore(150, 'Sous l\'Ombrière'); F.under = 4; } else F.under = Math.max(0, F.under - h);
  // the viaduct of the Vallon des Auffes, through an arch
  if (v > 3 && archUnder(p.x, p.y, p.z) !== null) { if (!(F.arch > 0)) trottScore(200, 'Sous l\'arche du Vallon des Auffes'); F.arch = 3; } else F.arch = Math.max(0, (F.arch || 0) - h);
  // a dive, pulled out of
  if (vy < -FREE.DIVE_V) { if (!F.dive) { F.dive = true; F.diveTop = p.y; } }
  else if (F.dive && vy > -2) { const drop = (F.diveTop - p.y) * S, low = agl < 8; F.dive = false; if (drop >= FREE.DIVE_H) trottScore(Math.round(drop) * 2 + (low ? 60 : 0), `${freeNear('velodrome', 45) ? 'Plongeon Vélodrome' : 'Plongeon'} de ${Math.round(drop)} m${low ? ' · redressé au ras' : ''}`); }
}
