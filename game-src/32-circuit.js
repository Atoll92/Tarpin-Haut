/* ------------------------------------------------------------------ a circuit of one's own, passed on by a link
   In free roam over a city, X (or the button « Porte ») drops a gate where the craft is, facing the way it goes. Two to twelve of them make
   a circuit: kept on the device, raced like the level's own course with its own record, and written whole into an address
   (?niveau=global&circuit=a-5600.152.3570.270_…&t=83.42) that opens the game on it, with the sender's time to beat. No server: the gates are
   the link. A gate is x.y.z.heading, in tenths of a game unit and whole degrees; the first letter says air (a) or ground (s, the scooter). */
const CIRC = { MIN: 2, MAX: 12, MAXPRO: 64, R_AIR: 0.5, R_SOL: 0.45, BACK: 5, LEVELS: ['marseille', 'bb', 'global'] };
/* Curated 24-gate Grand Tour de Marseille (11.1 km real scale, 100% inside District 0 & annexes):
   Quai de la Fraternité -> under L'Ombrière -> Vieux-Port -> Fort Saint-Jean & MUCEM -> Villa Méditerranée -> Cap du Pharo
   -> Saint-Victor -> Notre-Dame de la Garde -> Vauban dive -> Castellane -> Le Kiosque -> Cours Julien -> La Plaine
   -> Les Réformés -> Palais Longchamp -> Friche Belle de Mai -> Gare Saint-Charles -> through Porte d'Aix arch
   -> Le Panier -> Cathédrale de la Major -> final water sprint into Vieux-Port. */
const GRAND_TOUR = {
  id: 'grand-tour-marseille',
  title: 'Grand Tour de Marseille',
  shortTitle: 'Grand Tour',
  km: 11.1,
  spawn: [-81.5, 93.6],
  spawnDistrict: 0,
  spawnFallbackY: -3.2,
  aiBestSec: 365,
  medals: {
    quad: { or: 360, argent: 435, bronze: 540, fort: 334 },        // fort: the hidden Tarpin Fort (68-tarpin-fort.js), min(0.90 × the strong rival's 415.7 s, 0.93 × gold)
  },
  gates: [
    [-90.04, -2.65, 91.33, -1.831, "L'Ombrière"],
    [-158, 1.8, 84, -1.678, 'Bassin du Vieux-Port'],
    [-282, 3.4, 77, -1.627, 'Passe des Forts'],
    [-344, 3.2, 58, -1.868, 'Fort Saint-Jean & MUCEM'],
    [-338, 3.6, 32, 2.915, 'Villa Méditerranée'],          // raised from 2.8 on 2 December 2026: with the Villa of the newer map the hoop sat in its frame
    [-376, 4.5, 122, -0.4, 'Cap du Pharo'],
    [-255, 12, 225, 0.866, 'Abbaye Saint-Victor'],
    [-168, 23, 368, 0.547, 'Flanc Ouest Bonne Mère'],
    [-138, 32, 360, 1.831, 'Basilique Notre-Dame'],
    [-95, 25.5, 368, 1.387, 'Crête Est de la Garde'],
    [-4, 17, 342, 1.849, 'Plongeon sur Vauban'],
    [106, 7.5, 315, 1.811, 'Fontaine de Castellane'],
    [20.5, 2.8, 173.5, -2.598, 'Le Kiosque (Félix-Baret)'],
    [96.5, 11.8, 118, 2.202, 'Cours Julien'],
    [154, 12.6, 76, 2.202, 'Feu de La Plaine'],
    [129, 8, -32, -2.914, 'Flèches des Réformés'],
    [304, 13.2, -176, 2.259, 'Palais Longchamp'],
    [227, 16.5, -342, -2.707, 'Toit de La Friche'],
    [29, 12, -124, -0.737, 'Escalier Saint-Charles'],
    [-95, 5.6, -134.5, -1.655, 'Place Jules Guesde'],
    [-83.5, 3.75, -109.1, 0.427, "Arche de la Porte d'Aix"],
    [-232.8, 8, -17.4, -1.02, 'Le Panier (Refuge)'],
    [-314, 4.8, -22, -1.627, 'Cathédrale de la Major'],
    [-124, 0.9, 89, 1.042, 'Arrivée Vieux-Port'],
  ],
};
/* Curated 26-gate Corniche course (10.5 km gate to gate, 10.6 km on the AI's line, 8 districts), rebuilt on 3 December 2026
   after the owner said the old one spent « trop de temps au-dessus de la mer au lieu de longer la Corniche, survoler le Roucas ».
   Three designs were validated in the engine and judged; this one merges them and was validated again: every hoop clear, every leg
   flown straight in clear air (trees included), place names checked against OpenStreetMap, no leg over more than ~300 m of water.
   Stade Vélodrome launch -> white wave roof -> Avenue du Prado -> Statue de David -> climb over the villas and pines of the Roucas-Blanc
   to its crest (sea and Frioul ahead) -> dive onto the Plage du Prophète -> Corniche Kennedy at parapet height: Vallon de l'Oriol, the
   long bench at the marégraphe, Anse de la Fausse-Monnaie, Malmousque -> up to the church of Endoume -> dive down the Vallon des Auffes
   to its little port -> under the viaduct -> through the arch of the monument to the Armée d'Orient (one gate just outside each face, on
   its axis) -> Corniche Kennedy -> Plage des Catalans -> Jardins du Pharo -> into the Vieux-Port between the forts -> Rive-Neuve -> Hôtel
   de Ville -> over the Panier to La Major -> Les Docks -> past the Silo -> vertical climb atop Tour CMA CGM (147 m).
   AI at base settings, each leg planned with its district built: easy 10:45, medium 8:10, strong 6:18, no crash.
   The Ombrière (Foster, 2013) and the Silo gates were dropped: copyright of recent works in promotional shots, and rivals stuck there. */
const CORNICHE_TOUR = {
  id: 'corniche-velodrome-cma',
  title: 'La Corniche · Vélodrome → CMA CGM',
  shortTitle: 'La Corniche',
  km: 10.5,
  spawn: [372.8, 767.2],
  spawnDistrict: 1,
  spawnFallbackY: -1.28,
  aiBestSec: 380,
  aiKeyV: 2,                                   // the 3 December 2026 route: AI times kept for the old one are not read
  medals: {
    quad: { or: 365, argent: 435, bronze: 535, fort: 334 },        // fort: min(0.90 × 372.2 s, 0.93 × gold)
  },
  gates: [
    [370.0, 16.5, 771.0, -0.635, 'Envol du Vélodrome'],
    [336.0, 19.0, 790.0, 1.772, 'Toit du Vélodrome'],
    [150.0, 2.0, 815.0, -1.130, 'Avenue du Prado'],
    [-44.0, 2.0, 995.0, -1.845, 'Statue de David'],
    [-110.0, 22.0, 760.0, -2.676, 'Montée du Roucas-Blanc'],
    [-195.0, 34.0, 650.0, -1.851, 'Crête du Roucas-Blanc'],
    [-312.0, 2.0, 693.0, -1.774, 'Plage du Prophète'],
    [-387.0, 2.5, 622.0, -2.300, "Vallon de l'Oriol"],
    [-470.0, 5.0, 552.0, -2.413, 'Le Banc de la Corniche'],
    [-500.0, 8.7, 507.0, -2.565, 'Anse de la Fausse-Monnaie'],
    [-545.0, 6.55, 436.0, -3.121, 'Corniche · Malmousque'],
    [-515.0, 14.0, 384.0, 3.002, "Église d'Endoume"],
    [-520.0, 2.8, 364.0, -2.152, 'Vallon des Auffes'],
    [-549.0, -1.8, 368.7, -2.119, 'Port du Vallon des Auffes'],
    [-563.2, -2.0, 360.9, -2.119, 'Sous le viaduc des Auffes'],
    [-569.3, 1.3, 344.8, 1.443, "Monument de l'Armée d'Orient"],
    [-560.3, 1.3, 345.9, 1.443, "Porte de l'Orient"],
    [-531.0, 4.5, 297.0, 2.539, 'Corniche Kennedy'],
    [-466.0, 1.0, 214.0, 2.642, 'Plage des Catalans'],
    [-436.0, 10.0, 128.0, 2.270, 'Jardins du Pharo'],
    [-315.0, 0.0, 108.0, 1.575, 'Passe du Vieux-Port'],
    [-245.0, 0.5, 119.0, 1.810, 'Quai de Rive-Neuve'],
    [-192.0, 3.0, 80.0, 2.938, 'Quai du Port · Hôtel de Ville'],
    [-288.0, 16.0, -84.0, -2.937, 'Cathédrale de la Major'],
    [-266.0, 13.5, -265.0, 3.107, 'Les Docks · La Joliette'],
    [-276.6, 36.2, -470.6, -3.090, 'Sommet Tour CMA CGM'],
  ],
};
/* Three sprints of about a minute (3 December 2026, after an outside review: « short tracks for the time trial »), each in one or two
   districts, designed and checked with tools/tests/k69.py (every hoop clear, every leg straight in clear air, trees included) and raced by
   the AI rivals with tools/tests/k65.py at every level without a crash. Medals from the strong rival's time (AI_STRONG_SEC of
   server/anticheat.ts): gold a little under it, silver × 1.17, bronze × 1.45; the hidden Tarpin Fort (68-tarpin-fort.js) min(T × 0.90, gold × 0.93). */
const SPRINT_BONNE_MERE = {
  id: 'sprint-bonne-mere',
  title: 'Sprint · Descente de la Bonne Mère',
  shortTitle: 'Descente de la Bonne Mère',
  sprint: true,
  km: 1.9,
  spawn: [-140, 372],
  spawnDistrict: 0,
  spawnFallbackY: 31.3,
  aiBestSec: 66,
  medals: { quad: { or: 64, argent: 77, bronze: 95, fort: 59 } },
  gates: [
    [-143.0, 31.5, 358.0, -2.930, 'Parvis de la Bonne Mère'],
    [-175.0, 23.0, 318.0, -2.467, "Montée de l'Oratoire"],
    [-255.0, 12.0, 225.0, -2.431, 'Abbaye Saint-Victor'],
    [-285.0, 3.0, 190.0, -2.433, 'Bassin de Carénage'],
    [-245.0, 2.5, 119.0, 2.629, 'Quai de Rive-Neuve'],
    [-192.0, 3.0, 80.0, 2.205, 'Quai du Port · Hôtel de Ville'],
    [-110.0, 1.0, 96.0, 1.378, 'Quai des Belges'],
  ],
};
const SPRINT_PANIER = {
  id: 'sprint-panier-major',
  title: 'Sprint · Slalom du Panier',
  shortTitle: 'Slalom du Panier',
  sprint: true,
  km: 1.5,
  spawn: [-160, 55],
  spawnDistrict: 0,
  spawnFallbackY: -3.4,
  aiBestSec: 64,
  medals: { quad: { or: 61, argent: 74, bronze: 92, fort: 56 } },
  gates: [
    [-200.0, 3.5, 56.0, -1.546, 'Quai du Port'],
    [-198.0, 1.5, 38.0, 0.110, 'Place Villeneuve-Bargemon'],
    [-218.0, 10.0, 22.0, -0.896, 'Montée des Accoules'],
    [-245.0, 12.0, 5.0, -1.009, 'Les toits du Panier'],
    [-232.8, 8.0, -17.4, 2.641, 'Place du Refuge'],
    [-314.0, 4.8, -22.0, -1.627, 'Cathédrale de la Major'],
    [-338.0, 3.6, 32.0, -0.418, 'Esplanade du J4'],
    [-344.0, 3.2, 58.0, -0.227, 'Fort Saint-Jean'],
    [-282.0, 3.4, 77.0, 1.273, 'Passe des Forts'],
  ],
};
const SPRINT_AUFFES = {
  id: 'sprint-auffes-pharo',
  title: 'Sprint · Vallon des Auffes → Pharo',
  shortTitle: 'Auffes → Pharo',
  sprint: true,
  km: 1.9,
  spawn: [-500, 355],
  spawnDistrict: 3,
  spawnFallbackY: 0.8,
  aiBestSec: 73,
  medals: { quad: { or: 71, argent: 85, bronze: 106, fort: 65 } },
  gates: [
    [-520.0, 2.8, 364.0, -2.152, 'Vallon des Auffes'],
    [-549.0, -1.8, 368.7, -2.119, 'Port du Vallon des Auffes'],
    [-563.2, -2.0, 360.9, -2.119, 'Sous le viaduc des Auffes'],
    [-569.3, 1.3, 344.8, 1.443, "Monument de l'Armée d'Orient"],
    [-560.3, 1.3, 345.9, 1.443, "Porte de l'Orient"],
    [-531.0, 4.5, 297.0, 2.539, 'Corniche Kennedy'],
    [-466.0, 1.0, 214.0, 2.642, 'Plage des Catalans'],
    [-436.0, 10.0, 128.0, 2.270, 'Jardins du Pharo'],
    [-315.0, 0.0, 108.0, 1.575, 'Passe du Vieux-Port'],
  ],
};
/* The calanques sprint (4 December 2026, for the Steam release), all in global-cal1: from the quay of the port of Les Goudes over the village
   and the col to the port of Callelongue, out of its calanque and west along the cliffs of the Croisette at 5 m over the sea (the sea is at
   y −3.6 there), to Maïre and through the Passe des Croisettes between the cape and the island. Checked with k69 (every hoop clear, every
   leg free at radius 0.2, lowest clearance 0.6 at the start, 1.1 to 2.2 elsewhere), raced by k65 without a crash or a respawn: strong
   73.8 / 77.3 / 81.5 s, medium 96.2 / 101.1 / 106.7, easy 127.4 / 134.0 / 141.4 (route 2.12 km). Jarre does not fit: Callelongue → Jarron
   is another 1.3 km, past 75 s. */
const SPRINT_CALANQUES = {
  id: 'sprint-goudes-callelongue',
  title: 'Sprint · Les Goudes → Callelongue → Maïre',
  shortTitle: 'Goudes → Maïre',
  sprint: true,
  km: 2.1,
  spawn: [-613, 2288],
  spawnDistrict: 13,
  spawnFallbackY: -3.5,
  aiBestSec: 74,
  medals: { quad: { or: 72, argent: 86, bronze: 107, fort: 66 } },
  gates: [
    [-556.0, 3.5, 2322.0, 1.039, 'Village des Goudes'],
    [-470.0, 11.0, 2372.0, 0.768, 'Col de Callelongue'],
    [-455.0, -1.8, 2400.0, 0.063, 'Port de Callelongue'],
    [-468.0, -2.4, 2434.0, -1.047, 'Calanque de Callelongue'],
    [-600.0, -2.4, 2413.0, -1.704, 'Falaises de la Croisette'],
    [-710.0, -2.4, 2401.0, -1.866, 'Île Maïre'],
    [-752.0, -2.3, 2379.0, -2.053, 'Passe des Croisettes'],
  ],
};
const OFFICIAL_COURSES = [GRAND_TOUR, CORNICHE_TOUR, SPRINT_BONNE_MERE, SPRINT_PANIER, SPRINT_AUFFES, SPRINT_CALANQUES];
const officialCourse = { cur: GRAND_TOUR.id };
function officialCourseById(id) {
  return OFFICIAL_COURSES.find((c) => c.id === id) || GRAND_TOUR;
}
function activeOfficialCourse() {
  return officialCourseById(officialCourse.cur);
}
function officialCourseBestKey(courseId, craft) {
  const c = officialCourseById(courseId);
  if (c.id === GRAND_TOUR.id) return `drone-bureau-record-ville-global-${craft}`;
  return `drone-bureau-record-ville-global-${c.id}-${craft}`;
}
const officialAiKey = (c) => 'tarpin-ia-best-' + c.id + (c.aiKeyV ? '-' + c.aiKeyV : '');
function officialAiBestSec(courseOrId) {
  const c = typeof courseOrId === 'string' ? officialCourseById(courseOrId) : (courseOrId || activeOfficialCourse());
  let best = c.aiBestSec || 365;
  try {
    const saved = parseFloat(store.get(officialAiKey(c)) || '0');
    if (Number.isFinite(saved) && saved >= Math.min(60, best * 0.6) && saved < best) best = saved;          // a sprint lasts about a minute
  } catch { /* ignore */ }
  return Math.round(best * 10) / 10;
}
function officialRecordAiTime(courseId, sec) {
  const c = officialCourseById(courseId);
  if (!Number.isFinite(sec) || sec < Math.min(60, c.aiBestSec * 0.6) || sec > c.aiBestSec * 1.5) return;
  const cur = officialAiBestSec(c);
  if (sec < cur) {
    try { store.set(officialAiKey(c), sec.toFixed(2)); } catch { /* ignore */ }
  }
}
function officialGateSplits(course, totalSec) {
  const sp = course.spawn;
  const pts = [[sp[0], course.spawnFallbackY || 0, sp[1]], ...course.gates.map((g) => [g[0], g[1], g[2]])];
  const cum = [];
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    sum += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    cum.push(sum);
  }
  const tot = Math.max(1e-3, sum);
  return cum.map((d) => (d / tot) * totalSec);
}
function cityCoursesFor(which, H, C, ox = 0, oz = 0, useGrandTour = true, courseOverride = null) {
  const gate = (g, r, lift) => ({ pos: [g[0] + ox, lift === undefined ? g[1] : C.groundAt(g[0], g[2]) + lift, g[2] + oz], yaw: g[3], r, name: g[4] || '' });
  const isGT = useGrandTour && which === 'global';
  const course = isGT ? (courseOverride || activeOfficialCourse()) : null;
  const air = isGT
    ? course.gates.map((g) => ({ pos: [g[0], g[1], g[2]], yaw: g[3], r: 0.5, name: g[4] || '' }))
    : H.air.map((g) => gate(g, 0.5));
  const ground = H.car.map((g) => gate(g, 0.45, 0.45));
  const mkSpawnAir = () => {
    if (!isGT) {
      const sp = H.spawn, pos = new V3(sp[0] + ox, C.groundAt(sp[0], sp[1]), sp[1] + oz);
      const yaw = air[0] ? Math.atan2(-(air[0].pos[0] - pos.x), -(air[0].pos[2] - pos.z)) : 0;
      return { pos, yaw };
    }
    const sp = course.spawn;
    const inThis = dist.list ? dist.cur === (course.spawnDistrict || 0) : true;
    const gx = sp[0] - (inThis ? ox : 0), gz = sp[1] - (inThis ? oz : 0);
    const gy = inThis && C ? C.groundAt(gx, gz) : (course.spawnFallbackY ?? -1.5);
    const pos = new V3(sp[0], gy, sp[1]);
    const yaw = air[0] ? Math.atan2(-(air[0].pos[0] - pos.x), -(air[0].pos[2] - pos.z)) : 0;
    return { pos, yaw };
  };
  const mkSpawnGround = () => {
    const sp = H.spawn, pos = new V3(sp[0] + ox, C.groundAt(sp[0], sp[1]), sp[1] + oz);
    const yaw = ground[0] ? Math.atan2(-(ground[0].pos[0] - pos.x), -(ground[0].pos[2] - pos.z)) : 0;
    return { pos, yaw };
  };
  return { courses: { air, ground }, spawns: { air: mkSpawnAir(), ground: mkSpawnGround() } };
}
async function selectOfficialCourse(courseId, quiet = false) {
  const c = officialCourseById(courseId);
  officialCourse.cur = c.id;
  if (!world.city || world.cityId !== 'global') return c;
  const targetDist = c.spawnDistrict || 0;
  if (dist.list && dist.cur !== targetDist) {
    const L = dist.list;
    const far = !L[targetDist].data;
    if (far) loadBegin(L[targetDist].name.split(' · ')[0]);
    try { await districtGoto(targetDist); } finally { if (far) loadEnd(); }
  }
  const H = city.data.head, C = city.col, o = city.off;
  const builtC = cityCoursesFor('global', H, C, o.x, o.z, true, c);
  world.courseSpawns = builtC.spawns;
  if (circIsOn()) circOff();
  world.courses = builtC.courses;
  const list = isCar() ? world.courses.ground : world.courses.air;
  const sp0 = isCar() ? world.courseSpawns.ground : world.courseSpawns.air;
  setGates(list);
  depart.home.copy(sp0.pos); depart.homeYaw = sp0.yaw; world.bed.copy(depart.home);
  depart.at = null; depart.label = '';
  world.spawn.pos.copy(sp0.pos); world.spawn.yaw = sp0.yaw;
  if (!quiet && game.state !== 'play') { recClear(); resetRun(); openMenu('menu'); }
  return c;
}
const circ = { mine: { sol: false, gates: [] }, recu: null, cur: null, course: null, keep: null, group: new THREE.Group() };
scene.add(circ.group); GAME_KEYS.add('KeyX'); GAME_KEYS.add('Backspace'); GAME_KEYS.add('KeyV');
const circMax = () => (proHas('longCircuits') ? CIRC.MAXPRO : CIRC.MAX);                            // Pilote Pro lays long circuits; anyone can race one that came by a link
const circOk = () => departOk() && CIRC.LEVELS.includes(world.cityId);
const circIsOn = () => !!circ.course && world.courses === circ.course;
const circEnc = (c) => (c.sol ? 's' : 'a') + c.gates.map((g) => [g[0] * 10, g[1] * 10, g[2] * 10, g[3] / DEG].map((v) => Math.round(v) || 0).join('.')).join('_');
function circDec(s, min = CIRC.MIN) {
  if (typeof s !== 'string' || s.length > 2400 || !/^[as][-\d._]+$/.test(s)) return null;
  const gates = s.slice(1).split('_').map((t) => t.split('.').map((v) => (v === '' ? NaN : Number(v))));
  if (gates.length < min || gates.length > CIRC.MAXPRO || gates.some((g) => g.length !== 4 || !g.every(Number.isInteger) || Math.abs(g[0]) > 1e5 || Math.abs(g[2]) > 1e5 || Math.abs(g[1]) > 2e4 || Math.abs(g[3]) > 720)) return null;
  return { sol: s[0] === 's', gates: gates.map((g) => [g[0] / 10, g[1] / 10, g[2] / 10, g[3] * DEG]) };
}
/* What a circuit may carry beside its gates (the editor, 49-editeur.js, and the community): its name, a label and a size for each gate, its start
   and its id on the server. Kept with a received circuit and written into its link (&nom, &pn, &pr, &dep, &c), all optional. */
function circExtra(c, r) {
  if (!c || !r) return c;
  if (typeof r.nom === 'string' && r.nom.trim()) c.nom = r.nom.trim().slice(0, 40);
  if (typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id)) c.id = r.id;
  if (typeof r.auteur === 'string') c.auteur = r.auteur.slice(0, 24);
  if (Array.isArray(r.dep) && r.dep.length === 2 && r.dep.every(Number.isFinite)) c.spawn = [+r.dep[0], +r.dep[1]];
  c.gates.forEach((g, i) => {
    const n = Array.isArray(r.pn) && typeof r.pn[i] === 'string' ? r.pn[i].trim().slice(0, 28) : '', rr = Array.isArray(r.pr) ? +r.pr[i] : 0;
    g[4] = n; g[5] = rr >= 0.2 && rr <= 1.5 ? rr : 0;
  });
  return c;
}
function circExtraOf(c) {                                                          // the same, to be kept or written into a link
  const e = {}; if (c.nom) e.nom = c.nom; if (c.id) e.id = c.id; if (c.auteur) e.auteur = c.auteur; if (c.spawn) e.dep = [+c.spawn[0].toFixed(1), +c.spawn[1].toFixed(1)];
  if (c.gates.some((g) => g[4])) e.pn = c.gates.map((g) => (g[4] || '').replace(/\|/g, '/'));
  if (c.gates.some((g) => g[5])) e.pr = c.gates.map((g) => +(g[5] || 0).toFixed(2));
  return e;
}
function circHash(c) { let h = 2166136261; for (const ch of circEnc(c)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }
const circRecKey = (c) => `drone-bureau-record-ville-${world.cityId}-circuit-${circHash(c)}`;       // one record per circuit, whoever drew it
function circBest(c) { try { const b = JSON.parse(store.get(circRecKey(c)) || 'null'); return b && b.time > 0 ? b.time : 0; } catch { return 0; } }
const circStoreKey = (k) => 'drone-bureau-circuit-' + k + world.cityId;
function circSave() { store.set(circStoreKey(''), circ.mine.gates.length ? circEnc(circ.mine) : ''); }

/* After a level opens: the player's own gates for this level, the circuit that came by a link, and that one raced at once when the link has just been opened. */
function circSync() {
  circ.cur = circ.course = circ.keep = null; circ.mine = { sol: false, gates: [] }; circ.recu = null;
  const open = store.get('drone-bureau-circuit-ouvrir'); if (open) store.set('drone-bureau-circuit-ouvrir', '');
  if (!circOk()) { circDraft(); circUi(); return; }
  const m = circDec(store.get(circStoreKey('')) || '', 1); if (m) circ.mine = m; if (typeof editEnrich === 'function') editEnrich();      // its names, sizes and start, kept by the editor (49-editeur.js)
  try { const r = JSON.parse(store.get(circStoreKey('recu-')) || 'null'), c = r && circDec(r.c); if (c) { c.t = r.t > 0 ? +r.t : 0; circ.recu = circExtra(c, r); } } catch { /* nothing kept */ }
  circDraft();
  if (circ.recu && open === world.cityId) { circRun(circ.recu, true); circShowChallenge(circ.recu); } else circUi();
}
/* Pre-flight challenge card when arriving via a friend's shared link (?circuit= or ?parcours=):
   shows the author, course name and time to beat, with a one-click « Relever le défi » launch button. */
function circShowChallenge(c) {
  const el = $('defi-ami'); if (!el || !c) return;
  const gates = Array.isArray(c.gates) ? c.gates.length : Number(c.portes) || 0;
  const sec = c.bestSec > 0 ? +c.bestSec : c.t > 0 ? +c.t : c.authorSec > 0 ? +c.authorSec : 0;
  const auteur = c.auteur || '';
  const nom = c.nom || (gates ? `Circuit · ${gates} portes` : 'Circuit partagé');
  const kind = c.sol ? 'Trottinette' : 'Drone';
  $('da-k').textContent = auteur ? `Défi de ${auteur}` : 'Défi partagé';
  $('da-t').textContent = nom;
  $('da-time').textContent = sec > 0 ? `Temps à battre : ${fmt(sec)}` : 'Premier temps à poser';
  $('da-sub').textContent = `${kind} · ${gates} portes · Marseille${c.bestPilot ? ` · record : ${c.bestPilot}` : ''}`;
  el.hidden = false;
  $('da-go').onclick = () => { el.hidden = true; if (game.state !== 'play') startGame(); };
  $('da-menu').onclick = () => { el.hidden = true; };
}
/* the gates being laid, as plain hoops in free roam: the first one orange, as the next gate of a course is */
function circDraft() {
  disposeTree(circ.group); const m = circ.mine, r = m.sol ? CIRC.R_SOL : CIRC.R_AIR;
  m.gates.forEach((g, i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 48), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: i ? 0xdfe9ff : 0xff6410, emissiveIntensity: i ? 1.6 : 5, roughness: 0.4 }));
    t.position.set(g[0], g[1], g[2]); t.rotation.y = g[3]; t.userData.noAO = true; circ.group.add(t);
  });
  circShow();
}
function circShow() { circ.group.visible = !!circOk() && freeRoam(); }
function circDrop() {
  if (game.state !== 'play' || !circOk() || secOn() || arcOn()) return;                // no gate of one's own during a mission (55-secours.js)
  if (!freeRoam()) { toast('Les portes de votre circuit se posent en mode Libre'); return; }
  const d = drone, sol = isCar(), m = circ.mine; if (d.state !== 'fly') return;
  if (m.gates.length && m.sol !== sol) { toast(m.sol ? 'Votre circuit est au sol : continuez en trottinette, ou effacez-le dans le menu' : 'Votre circuit est en l\'air : continuez en vol, ou effacez-le dans le menu'); return; }
  if (m.gates.length >= circMax()) { toast(`${circMax()} portes : le circuit est complet${proHas('longCircuits') ? '' : ' (le Passe Pilote Pro en pose davantage)'}`); return; }
  const gr = world.groundAt(d.pos.x, d.pos.z), y = sol ? gr + CIRC.R_SOL : Math.max(d.pos.y, gr + CIRC.R_AIR + 0.1), q = (v) => Math.round(v * 10) / 10, last = m.gates[m.gates.length - 1];
  if (last && Math.hypot(last[0] - d.pos.x, last[1] - y, last[2] - d.pos.z) < 1.5) { toast('Trop près de la porte précédente : avancez un peu'); return; }
  m.sol = sol; m.gates.push([q(d.pos.x), q(y), q(d.pos.z), Math.round(d.yaw / DEG) * DEG]); circSave(); circDraft(); sfx.gate();
  const n = m.gates.length; toast(n < CIRC.MIN ? 'Porte 1 posée : encore une et le circuit existe' : `Porte ${n} posée · le menu permet de courir le circuit ou d'envoyer son lien`);
}
function circUndo() {
  const m = circ.mine; if (!m.gates.length || !circOk()) return; if (circIsOn() && circ.cur === m) circLeave();
  m.gates.pop(); circSave(); circDraft(); circUi(); toast(m.gates.length ? `Porte retirée : il en reste ${m.gates.length}` : 'Circuit effacé');
}
function circClear() { const m = circ.mine; if (circIsOn() && circ.cur === m) circLeave(); m.gates.length = 0; circSave(); circDraft(); circUi(); }

/* Race a circuit: its gates take the place of the level's own course until free roam, another level or « Course du niveau » gives it back. */
function circRun(c, boot) {
  if (!circOk() || !c || c.gates.length < CIRC.MIN || game.state === 'play' || depart.busy) return;
  if (settings.delivery) setDelivery(false);                                             // on delivery the course is closed
  if (!circIsOn()) circ.keep = world.courses;
  const r = c.sol ? CIRC.R_SOL : CIRC.R_AIR, list = c.gates.map((g) => ({ pos: [g[0], g[1], g[2]], yaw: g[3], r: g[5] || r, name: g[4] || '', out: true }));      // a gate's own size and label, when the editor gave it one
  circ.cur = c; circ.course = world.courses = { air: list, ground: list };
  setPlay('course', true);
  if (c.sol !== isCar()) setCraft(c.sol ? 'car' : 'quad'); else setGates(list);
  if (boot) { circUi(); return; }
  recClear(); resetRun(); openMenu('menu'); departSync();
}
function circOff() {
  if (!circIsOn()) return; world.courses = circ.keep; circ.cur = circ.course = circ.keep = null;
  setGates(isCar() ? world.courses.ground : world.courses.air);
}
function circLeave() { if (!circIsOn()) return; circOff(); if (game.state !== 'play') { recClear(); resetRun(); openMenu('menu'); departSync(); } }
/* the start of a circuit: a few metres before its first gate, on the side its author came from; the craft then faces the gate */
function circStart() { if (!circIsOn()) return null; if (circ.cur.spawn) return { x: circ.cur.spawn[0], z: circ.cur.spawn[1] }; const g = circ.cur.gates[0]; return { x: g[0] + Math.sin(g[3]) * CIRC.BACK, z: g[2] + Math.cos(g[3]) * CIRC.BACK }; }
function circAim() { if (!circIsOn()) return; const g = circ.cur.gates[0], s = world.spawn.pos; if (Math.hypot(g[0] - s.x, g[2] - s.z) > 0.2) world.spawn.yaw = Math.atan2(-(g[0] - s.x), -(g[2] - s.z)); }

/* the address that opens the game on a circuit, with the time to beat: the player's own best on it when there is one */
function circUrl(c) {
  const u = new URL(SHARE_BASE), t = circBest(c); u.search = ''; u.hash = '';
  const e = circExtraOf(c), q = new URLSearchParams(); if (e.nom) q.set('nom', e.nom); if (e.pn) q.set('pn', e.pn.join('|')); if (e.pr) q.set('pr', e.pr.join('_')); if (e.dep) q.set('dep', e.dep.join(',')); if (e.id) q.set('c', e.id); if (e.auteur) q.set('par', e.auteur);
  const more = q.toString();
  return { url: u.toString() + '?niveau=' + world.cityId + '&circuit=' + circEnc(c) + (t ? '&t=' + t.toFixed(2) : '') + (more ? '&' + more.replace(/%2C/g, ',') : ''), t };
}
async function circShare(c) {
  if (!circOk() || !c || c.gates.length < CIRC.MIN) return;
  const { url, t } = circUrl(c), g = c.gates[0], here = !dist.list || districtRects(dist.list[dist.cur], dist.cur).some((r) => g[0] > r[0] && g[0] < r[2] && g[2] > r[1] && g[2] < r[3]), where = here ? placeName(g[0], g[2]) : '';
  const text = c.nom ? `« ${c.nom} », un parcours de ${c.gates.length} portes ${c.sol ? 'en trottinette' : 'en drone'} à Marseille${t ? ' : ' + fmt(t) + ' à battre.' : '. À toi de poser le premier temps.'}` : `Un circuit de ${c.gates.length} portes ${c.sol ? 'en trottinette' : 'en drone'} à Marseille${where ? ' (' + where + ')' : ''}${t ? ' : ' + fmt(t) + ' à battre.' : '. À toi de poser le premier temps.'}`;
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(t ? `Lien du circuit copié, avec votre temps à battre (${fmt(t)})` : 'Lien du circuit copié : qui l\'ouvre court votre circuit'); }
  catch { scanStatus('Lien du circuit : ' + url); }
}

/* the block of the menu, and the button « Porte » of the flight */
function circUi() {
  const ok = !!circOk(); $('circ').hidden = !ok; $('btn-gate').hidden = !(ok && freeRoam()); circShow(); if (!ok) return;
  const on = circIsOn(), m = circ.mine, r = circ.recu, n = m.gates.length, kind = (c) => (c.sol ? 'trottinette' : 'drone'), show = (id, v) => { $(id).hidden = !v; };
  show('circ-recu', r);
  if (r) {
    const b = circBest(r), done = game.menuKind === 'finished' && on && circ.cur === r && r.t > 0, gap = done ? game.time - r.t : 0;
    $('circ-recu-txt').textContent = `${r.nom ? '« ' + r.nom + ' »' + (r.auteur ? ' de ' + r.auteur : '') + ' : ' : 'Circuit reçu : '}${r.gates.length} portes (${kind(r)})${r.t ? ' · temps à battre ' + fmt(r.t) : ''}${b ? ' · votre meilleur ' + fmt(b) : ''}`
      + (done ? (gap < 0 ? ` · battu de ${(-gap).toFixed(2)} s : renvoyez-lui le lien` : ` · à ${gap.toFixed(2)} s`) : b && r.t && b < r.t ? ' · battu' : '');
    $('circ-recu-run').setAttribute('aria-pressed', String(on && circ.cur === r)); show('circ-recu-share', b);
  }
  if (on && !$('result').hidden) {                                                   // the result panel speaks of the circuit, not of the level
    const fin = game.menuKind === 'finished', toBeat = circ.cur.t > 0 ? circ.cur.t : 0, gap = game.time - toBeat; $('res-medal').textContent = circ.cur.nom || (circ.cur === r ? 'Circuit reçu' : 'Votre circuit');
    if (!fin) $('res-detail').textContent = 'Votre meilleur temps sur ce circuit';
    else if (toBeat) $('res-detail').textContent = `Temps à battre ${fmt(toBeat)} : ${gap < 0 ? 'battu de ' + (-gap).toFixed(2) + ' s' : 'manqué de ' + gap.toFixed(2) + ' s'} · ${game.record ? 'votre nouveau record' : 'votre record ' + fmt(circBest(circ.cur))}`;
  }
  const best = n >= CIRC.MIN ? circBest(m) : 0;
  $('circ-txt').textContent = n ? `Votre circuit : ${n} porte${n > 1 ? 's' : ''} (${kind(m)})${best ? ' · votre temps ' + fmt(best) : ''}${n < CIRC.MIN ? ' · il en faut au moins deux' : n < circMax() ? ' · X en mode Libre pour en ajouter' : ''}`
    : 'Votre circuit : en mode Libre, la touche X (ou le bouton « Porte ») pose une porte là où vous êtes, dans votre rue ou ailleurs. De 2 à ' + circMax() + ' portes, puis un lien à envoyer : qui l\'ouvre court votre circuit.';
  show('circ-run', n >= CIRC.MIN); show('circ-share', n >= CIRC.MIN); show('circ-undo', n); show('circ-clear', n); show('circ-off', on);
  $('circ-run').setAttribute('aria-pressed', String(on && circ.cur === m));
  show('circ-lib', proHas('circuitLibrary')); if (proHas('circuitLibrary')) { const L = circLib(), s = $('circ-list'), was = s.value; s.textContent = ''; for (const c of L) { const o = document.createElement('option'); o.value = c.n; o.textContent = `${c.n} · ${(circDec(c.c, 1) || { gates: [] }).gates.length} portes`; s.append(o); } if (L.some((c) => c.n === was)) s.value = was; show('circ-list', L.length); show('circ-load', L.length); show('circ-del', L.length); show('circ-keep', n >= CIRC.MIN); show('circ-name', n >= CIRC.MIN); }
  iaUi();
}
/* Pilote Pro: as many circuits as one likes, kept by name for each level */
function circLib() { try { const L = JSON.parse(store.get(circStoreKey('s-')) || '[]'); return Array.isArray(L) ? L.filter((c) => c && typeof c.n === 'string' && circDec(c.c, 1)) : []; } catch { return []; } }
function circLibSave(L) { store.set(circStoreKey('s-'), JSON.stringify(L)); circUi(); }
function circKeep() { const m = circ.mine; if (!proHas('circuitLibrary') || m.gates.length < CIRC.MIN) return; const L = circLib(), name = ($('circ-name').value.trim() || `Circuit ${L.length + 1}`).slice(0, 40), i = L.findIndex((c) => c.n === name), e = { n: name, c: circEnc(m) }; if (i >= 0) L[i] = e; else L.push(e); $('circ-name').value = ''; circLibSave(L); $('circ-list').value = name; toast(`« ${name} » gardé`); }
function circLoad() { const c = circLib().find((q) => q.n === $('circ-list').value), m = c && circDec(c.c, 1); if (!m) return; if (circIsOn() && circ.cur === circ.mine) circLeave(); circ.mine = m; circSave(); circDraft(); circUi(); toast(`« ${c.n} » repris : ${m.gates.length} portes`); }
function circDel() { const n = $('circ-list').value; circLibSave(circLib().filter((c) => c.n !== n)); }
$('circ-name').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') circKeep(); });      // typing a name is not flying
$('circ-keep').addEventListener('click', circKeep); $('circ-load').addEventListener('click', circLoad); $('circ-del').addEventListener('click', circDel);
$('btn-gate').addEventListener('click', circDrop);
$('circ-run').addEventListener('click', () => circRun(circ.mine)); $('circ-share').addEventListener('click', () => circShare(circ.mine));
$('circ-undo').addEventListener('click', circUndo); $('circ-clear').addEventListener('click', circClear); $('circ-off').addEventListener('click', circLeave);
$('circ-recu-run').addEventListener('click', () => circRun(circ.recu)); $('circ-recu-share').addEventListener('click', () => circShare(circ.recu));
$('circ-recu-drop').addEventListener('click', () => { if (circIsOn() && circ.cur === circ.recu) circLeave(); circ.recu = null; store.set(circStoreKey('recu-'), ''); circUi(); });
