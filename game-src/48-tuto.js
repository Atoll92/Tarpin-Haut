/* ------------------------------------------------------------------ the tutorial: a first minute over the Vieux-Port
   The owner (2 December 2026): « penses aussi à créer un tutoriel très cool ». Then the commercial review: short and by doing, never a
   manual. A player who has never flown on this device takes off into it at the first « Décoller » (one flow: it takes the place of the
   « Avant de décoller » card, whose controls are its first step); anyone can play it again from the home screen (« Tutoriel ») or from the
   card of the controls. Four gates over the Vieux-Port, each teaching one thing by doing it (take off and go forward, turn, climb over
   the roofs of the quai de Rive-Neuve, dive into the cours d'Estienne-d'Orves), then a landing on a circle: about a minute. On a phone,
   the small level of the rue d'Italie and five of its own gates instead, same steps, touch prompts. A voice from the control tower
   (Fanny) says one short line a step; the prompts follow what the player holds (keyboard, gamepad or radio, fingers). A will-o'-the-wisp
   flies ahead to the next goal. « Passer » is there the whole time, « Je sais voler » up front (pushed forward when a gamepad or a radio
   is plugged in). At the end a badge kept on the device, a golden trail behind the drone (cosmetic), a postcard, and three doors: free
   flight here, a course, the daily challenge; and, for those who want it, one more step in the acro mode (a flip).
   After the tutorial, the rest is taught where it is useful: a hint the first time a key would help (view, photo, back to the gate,
   turbo, mini-map, one's own gate), once per device.
   Also here: the card a phone gets before the whole of Marseille (« Charger quand même » / « Rester léger »), and the level a first
   visit opens. Measured, without any identifier, through `tuto:*` events on window (and GoatCounter once COMPTEUR is set). */
const TUTO_KEY = 'tarpin-tuto', TUTO_BADGE = 'tarpin-brevet', TUTO_TRAIL = 'tarpin-trainee', TUTO_HINTS = 'tarpin-astuces', TUTO_HEAVY = 'tarpin-telephone-lourd';
const tutoQ = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
const tutoLang = (tutoQ.get('lang') || '').slice(0, 2) === 'en' ? 'en' : 'fr';
/* A first visit: nothing on this device says it has flown before (read once, before the level, the links and the first flight write
   anything). Automated browsers (the tests) do not get the tutorial or the hints unasked: ?tuto=1, ?astuces=1. */
const tutoVeteran = (() => {
  try {
    if (store.get(TUTO_KEY) || store.get('tarpin-bienvenue') === '1' || store.get('drone-bureau-niveau')) return true;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (k.startsWith('drone-bureau-record')) return true; }
  } catch { /* no storage: a newcomer every time, the tutorial stays skippable */ }
  return false;
})();
const tutoAuto = (!navigator.webdriver || tutoQ.get('tuto') === '1') && !tutoVeteran;

/* ---- the words, in one table (an English version beside the French one) */
const TUTO_TXT = {
  fr: {
    who: 'Fanny · tour du Vieux-Port', whoSmall: 'Fanny · tour de contrôle', kicker: 'Tutoriel', step: 'Étape', of: 'sur',
    skip: 'Passer', know: 'Je sais voler', next: 'Étape suivante', padNote: 'Une manette branchée : vous savez peut-être déjà voler.',
    title: { decolle: 'Décoller', avance: 'Tout droit', virage: 'Tourner', toits: 'Au-dessus des toits', plongeon: 'Le plongeon', pose: 'Se poser', acro: 'Un flip en acro' },
    line: {
      decolle: 'Bonjour ! Ici Fanny, à la tour du Vieux-Port. On décolle, et on passe la première porte.',
      decolleSmall: 'Bonjour ! Ici Fanny, à la tour de contrôle. On décolle, et on passe la première porte.',
      avance: 'Parfait. Tout droit dans la rue : la porte suivante vous attend.',
      virage: 'Bien. La porte suivante est sur le côté : on tourne.',
      toits: 'Maintenant, plus haut que les toits. La Bonne Mère vous regarde.',
      toitsSmall: 'Maintenant, plus haut que les toits.',
      plongeon: 'Et là… on plonge, entre les façades !',
      pose: 'Dernière chose : posez-vous sur le cercle, tout en douceur.',
      acro: 'En acro, rien ne remet le drone à plat. Un flip, pour voir ?',
      crash: 'Peuchère ! Rien de cassé : on repart de la dernière porte.',
      far: 'Un peu à côté : visez le cercle orange.',
      stuck: 'Pas de souci : « Étape suivante » vous y emmène.',
    },
    goal: { gate: 'Passez la porte orange', air: 'Montez de quelques mètres', pad: 'Posez-vous dans le cercle', flip: 'Faites un tour complet, puis rattrapez-le' },
    rows: {
      clavier: {
        decolle: [['Z', 'monter (W en QWERTY)']], decolleAir: [['↑', 'avancer'], ['Relâchez', 'il freine et tient sa hauteur tout seul']],
        avance: [['↑', 'avancer'], ['← →', 'glisser de côté']], virage: [['Q / D', 'pivoter (A / D en QWERTY)'], ['↑', 'avancer vers la porte']],
        toits: [['Z + ↑', 'monter en avançant']], plongeon: [['S + ↑', 'descendre en fonçant']], pose: [['Relâchez ↑', 'il freine seul'], ['S', 'descendre doucement']],
        acro: [['Z', 'des gaz : montez haut'], ['↓ à fond', 'basculer en arrière'], ['Z', 'des gaz une fois à l\'endroit']],
      },
      manette: {
        decolle: [['Stick gauche ↑', 'monter']], decolleAir: [['Stick droit ↑', 'avancer'], ['Lâchez', 'il freine et tient sa hauteur']],
        avance: [['Stick droit ↑', 'avancer'], ['Stick droit ← →', 'glisser de côté']], virage: [['Stick gauche ← →', 'pivoter'], ['Stick droit ↑', 'avancer']],
        toits: [['Stick gauche ↑ + stick droit ↑', 'monter en avançant']], plongeon: [['Stick gauche ↓ + stick droit ↑', 'piquer en fonçant']], pose: [['Lâchez le stick droit', 'il freine seul'], ['Stick gauche ↓', 'descendre doucement']],
        acro: [['Stick gauche ↑', 'des gaz : montez haut'], ['Stick droit ↓ à fond', 'basculer en arrière'], ['Stick gauche ↑', 'des gaz une fois à l\'endroit']],
      },
      tactile: {
        decolle: [['Pouce gauche ↑', 'monter']], decolleAir: [['Pouce droit ↑', 'avancer'], ['Lâchez', 'il freine et tient sa hauteur']],
        avance: [['Pouce droit ↑', 'avancer'], ['Pouce droit ← →', 'glisser de côté']], virage: [['Pouce gauche ← →', 'pivoter'], ['Pouce droit ↑', 'avancer']],
        toits: [['Les deux pouces ↑', 'monter en avançant']], plongeon: [['Gauche ↓, droit ↑', 'piquer en fonçant']], pose: [['Lâchez le pouce droit', 'il freine seul'], ['Pouce gauche ↓', 'descendre doucement']],
        acro: [['Pouce gauche ↑', 'des gaz : montez haut'], ['Pouce droit ↓ à fond', 'basculer en arrière'], ['Pouce gauche ↑', 'des gaz à l\'endroit']],
      },
    },
    loadH: 'Premier exercice : décoller',
    fin: {
      kicker: 'Brevet de pilote', title: 'Tarpin bien !', titleKnow: 'Le port est à vous', line: 'Le brevet est à vous. Où on va ?', lineKnow: 'Vous connaissez la musique. Où on va ?',
      time: (t, c) => `Bouclé en ${t}${c ? ` · ${c} crash${c > 1 ? 's' : ''}` : ' · sans un crash'}`, badge: 'Brevet du Vieux-Port', badgeSmall: 'Brevet de la rue d\'Italie',
      trail: 'Traînée dorée de la Bonne Mère', trailOn: 'portée derrière le drone (vue suivie)', trailOff: 'rangée',
      libre: 'Voler ici', libreSub: 'Vol libre, où vous voulez', course: 'Une course', courseSub: 'La Corniche, le Grand Tour', defi: 'Défi du jour', defiSub: 'Contre l\'IA et le fantôme',
      acro: 'Essayer l\'acro', acroSub: 'Une étape de plus : un flip', card: 'Carte postale', acroDone: 'Flip réussi ! Le mode acro reste choisi : M pour en changer.',
    },
    heavy: { t: 'Tout Marseille sur téléphone', p: (mo) => `Chargement lourd (≈ ${mo} Mo, puis les quartiers voisins en vol) : il peut ralentir ce téléphone, ou le faire recharger la page.`, yes: 'Charger quand même', no: 'Rester léger', stay: 'On reste rue d\'Italie, le niveau léger.' },
    hints: {
      vue: ['C : la vue suivie, pour voir le drone de derrière', '« Vue » en haut : la vue suivie, pour voir le drone'],
      photo: ['O : une photo de la vue, signée du nom de la rue', '« Photo » en haut : la vue, signée du nom de la rue'],
      reset: ['R : revenir à la dernière porte, ou au départ en vol libre', ''],
      turbo: ['Maj : le turbo, tant que la jauge en a', 'Le bouton Turbo, à droite, tant que la jauge en a'],
      mini: ['I : la mini-carte, le nez de l\'engin en haut', ''],
      porte: ['X : posez une porte ici, et faites votre propre circuit', '« Porte » en haut : posez ici une porte de votre circuit'],
    },
  },
  en: {
    who: 'Fanny · Vieux-Port tower', whoSmall: 'Fanny · control tower', kicker: 'Tutorial', step: 'Step', of: 'of',
    skip: 'Skip', know: 'I can fly', next: 'Next step', padNote: 'A gamepad is plugged in: you may know how to fly already.',
    title: { decolle: 'Take off', avance: 'Straight on', virage: 'Turn', toits: 'Over the roofs', plongeon: 'The dive', pose: 'Land', acro: 'An acro flip' },
    line: {
      decolle: 'Hello! Fanny here, Vieux-Port tower. Take off and fly through the first gate.',
      decolleSmall: 'Hello! Fanny here, control tower. Take off and fly through the first gate.',
      avance: 'Perfect. Straight down the street: the next gate is waiting.',
      virage: 'Good. The next gate is off to the side: time to turn.',
      toits: 'Now, higher than the roofs. The Bonne Mère is watching you.',
      toitsSmall: 'Now, higher than the roofs.',
      plongeon: 'And now… dive, between the fronts!',
      pose: 'One last thing: land on the circle, gently.',
      acro: 'In acro, nothing levels the drone for you. Fancy a flip?',
      crash: 'Oops! Nothing broken: back to the last gate.',
      far: 'A little off: aim for the orange circle.',
      stuck: 'No worries: « Next step » takes you there.',
    },
    goal: { gate: 'Fly through the orange gate', air: 'Climb a few metres', pad: 'Land in the circle', flip: 'Do a full turn, then catch it' },
    rows: {
      clavier: {
        decolle: [['W', 'climb (Z on AZERTY)']], decolleAir: [['↑', 'go forward'], ['Let go', 'it brakes and holds its height']],
        avance: [['↑', 'go forward'], ['← →', 'slide sideways']], virage: [['A / D', 'turn (Q / D on AZERTY)'], ['↑', 'fly to the gate']],
        toits: [['W + ↑', 'climb as you go']], plongeon: [['S + ↑', 'dive as you go']], pose: [['Let go of ↑', 'it brakes by itself'], ['S', 'come down gently']],
        acro: [['W', 'throttle: climb high'], ['↓ fully', 'tip over backwards'], ['W', 'throttle once upright']],
      },
      manette: {
        decolle: [['Left stick ↑', 'climb']], decolleAir: [['Right stick ↑', 'go forward'], ['Let go', 'it brakes and holds its height']],
        avance: [['Right stick ↑', 'go forward'], ['Right stick ← →', 'slide sideways']], virage: [['Left stick ← →', 'turn'], ['Right stick ↑', 'go forward']],
        toits: [['Left ↑ + right ↑', 'climb as you go']], plongeon: [['Left ↓ + right ↑', 'dive as you go']], pose: [['Let go of the right stick', 'it brakes'], ['Left stick ↓', 'come down gently']],
        acro: [['Left stick ↑', 'throttle: climb high'], ['Right stick ↓ fully', 'tip over backwards'], ['Left stick ↑', 'throttle once upright']],
      },
      tactile: {
        decolle: [['Left thumb ↑', 'climb']], decolleAir: [['Right thumb ↑', 'go forward'], ['Let go', 'it brakes and holds its height']],
        avance: [['Right thumb ↑', 'go forward'], ['Right thumb ← →', 'slide sideways']], virage: [['Left thumb ← →', 'turn'], ['Right thumb ↑', 'go forward']],
        toits: [['Both thumbs ↑', 'climb as you go']], plongeon: [['Left ↓, right ↑', 'dive as you go']], pose: [['Let go of the right thumb', 'it brakes'], ['Left thumb ↓', 'come down gently']],
        acro: [['Left thumb ↑', 'throttle: climb high'], ['Right thumb ↓ fully', 'tip over backwards'], ['Left thumb ↑', 'throttle once upright']],
      },
    },
    loadH: 'First exercise: take off',
    fin: {
      kicker: 'Pilot\'s licence', title: 'Well flown!', titleKnow: 'The harbour is yours', line: 'The licence is yours. Where to?', lineKnow: 'You know the drill. Where to?',
      time: (t, c) => `Done in ${t}${c ? ` · ${c} crash${c > 1 ? 'es' : ''}` : ' · not one crash'}`, badge: 'Vieux-Port licence', badgeSmall: 'Rue d\'Italie licence',
      trail: 'Golden trail of the Bonne Mère', trailOn: 'worn behind the drone (chase view)', trailOff: 'put away',
      libre: 'Fly here', libreSub: 'Free flight, anywhere', course: 'A course', courseSub: 'The Corniche, the Grand Tour', defi: 'Daily challenge', defiSub: 'Against the AI and the ghost',
      acro: 'Try acro', acroSub: 'One more step: a flip', card: 'Postcard', acroDone: 'Flip done! Acro mode stays on: M to change it.',
    },
    heavy: { t: 'All of Marseille on a phone', p: (mo) => `A heavy load (≈ ${mo} MB, then the neighbouring districts in flight): it may slow this phone down, or make it reload the page.`, yes: 'Load it anyway', no: 'Stay light', stay: 'Staying on the rue d\'Italie, the light level.' },
    hints: {
      vue: ['C: chase view, to see the drone from behind', '« View » at the top: chase view, to see the drone'],
      photo: ['O: a photo of the view, signed with the street name', '« Photo » at the top: the view, signed with the street name'],
      reset: ['R: back to the last gate, or to the start in free flight', ''],
      turbo: ['Shift: turbo, while the gauge lasts', 'The Turbo button, on the right, while the gauge lasts'],
      mini: ['I: the mini-map, nose up', ''],
      porte: ['X: drop a gate here, and make your own course', '« Gate » at the top: drop a gate of your own course here'],
    },
  },
};
const TT = TUTO_TXT[tutoLang];

/* ---- the state of a run */
const tuto = {
  on: false, pending: false, variant: '', kind: [], gates: [], pad: null, spawn: null, step: 0, phase: 'gates',      // phase: gates, pose, acro, fin
  prev: null, t0: 0, stepT: 0, crashes: 0, wasCrash: false, airborne: false, line: '', lineT: 0, lineShown: 0, sayT: 0, input: 'clavier', inputT: 0,
  flipLow: false, end: '', wisp: null, ring: null, beam: null, hint: { t: 0, gap: 0, fly: 0, still: 0, free: 0 },
};
const tutoEl = (id) => document.getElementById(id);
function tutoEvent(name, detail = {}) {
  try { window.dispatchEvent(new CustomEvent('tuto:' + name, { detail })); } catch { /* old browser */ }
  try { if (window.goatcounter && typeof window.goatcounter.count === 'function') window.goatcounter.count({ path: 'tuto/' + name + '/' + (detail.door || detail.step || detail.variant || ''), title: 'Tutoriel', event: true }); } catch { /* the counter is off or blocked */ }
}

/* ---- which level, where */
const tutoSmall = () => LITE && !TELEPHONE_GRAND;
/* the level a first visit opens when nothing was saved and no link asked: the whole city on a computer, the rue d'Italie on a phone */
function tutoDefaultLevel() { return navigator.webdriver && tutoQ.get('premier') !== '1' ? '' : tutoSmall() ? 'marseille' : 'global'; }
function tutoLevel() { return world.city && world.cityId === 'global' && !world.monde ? 'global' : tutoSmall() ? 'marseille' : 'global'; }
const TUTO_VP = { spawn: [-84, 76], yaw: Math.PI / 2 };                  // the quai des Belges, facing the harbour (axes of Marseille global)
/* Can the tutorial start where the craft stands? Same level, and the Vieux-Port (or the small level's start) near enough to place it
   there without loading a district in flight. */
function tutoHere() {
  if (!world.city || world.monde || world.isScan || cine.on || !departOk()) return false;
  const lvl = tutoLevel(); if (world.cityId !== lvl) return false;
  if (lvl === 'marseille') return true;
  if (dist.list && dist.cur !== 0) return false;
  const s = world.spawn.pos; return Math.hypot(s.x - TUTO_VP.spawn[0], s.z - TUTO_VP.spawn[1]) < 160;
}
/* the gates and the landing circle of a level, built from what is there: heights from the ground and the roofs of the pack */
function tutoBuild() {
  const lvl = world.cityId, g = (x, z) => world.groundAt(x, z), top = (x, z, r) => { let m = -1e9; for (let dx = -r; dx <= r; dx += 0.5) for (let dz = -r; dz <= r; dz += 0.5) m = Math.max(m, citySurf(x + dx, z + dz)); return m; };
  const freeAt = (x, z) => { const y = g(x, z); return !pointBlocked(x, y + 0.4, z) && !pointBlocked(x, y + 1.2, z); };
  const padNear = (x, z) => { if (freeAt(x, z)) return { x, z }; for (let r = 0.75; r < 8; r += 0.75) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (freeAt(px, pz)) return { x: px, z: pz }; } const s = departSpot(x, z); return s ? { x: s.x, z: s.z } : { x, z }; };
  const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);                // a gate faces along the way from the one before
  let pts, kind, r, spawn, pad, yaw0, own = null;
  if (lvl === 'global') {
    const s = departSpot(TUTO_VP.spawn[0], TUTO_VP.spawn[1]) || { x: TUTO_VP.spawn[0], z: TUTO_VP.spawn[1] };
    spawn = { x: s.x, z: s.z }; yaw0 = TUTO_VP.yaw; r = 0.9;
    pts = [
      [-100, g(-100, 77) + 2.0, 77],                                         // over the water, straight ahead of the quay: take off, go forward
      [-114, g(-114, 98) + 2.4, 98],                                         // off to the left, still over the harbour: turn
      [-114, top(-114, 126, 4) + 2.2, 126],                                  // over the roofs of the quai de Rive-Neuve: climb (the Bonne Mère ahead)
      [-101, g(-101, 145.5) + 1.3, 145.5],                                   // down into the cours d'Estienne-d'Orves, between the fronts: the dive
    ];
    kind = ['decolle', 'virage', 'toits', 'plongeon'];
    pad = padNear(-90, 141);
  } else {
    const air = (world.courses && world.courses.air) || [], sp = world.courseSpawns ? world.courseSpawns.air : { pos: world.spawn.pos, yaw: world.spawn.yaw };
    spawn = { x: sp.pos.x, z: sp.pos.z }; yaw0 = sp.yaw; r = 0.62;
    pts = air.slice(0, 5).map((a) => [a.pos[0], a.pos[1], a.pos[2]]);
    own = air.slice(0, 5).map((a) => (typeof a.yaw === 'number' ? a.yaw : null));   // the course's own facing: its gates turn corners of the street, where the way from the last gate would face a wall
    kind = ['decolle', 'avance', 'virage', 'toits', 'plongeon'].slice(0, pts.length);
    const after = air[5] ? air[5].pos : pts[pts.length - 1]; pad = padNear(after[0], after[2]);
  }
  const prev = [spawn.x, 0, spawn.z];
  const gates = pts.map((p, i) => ({ pos: p, yaw: own && own[i] !== null ? own[i] : yawTo(i ? pts[i - 1] : prev, p), r, out: true, name: TT.title[kind[i]] }));
  return { gates, kind, spawn, yaw0, pad: new V3(pad.x, g(pad.x, pad.z), pad.z), variant: lvl === 'global' ? 'vieux-port' : 'rue-italie' };
}

/* ---- the input in hand: keyboard, gamepad or radio, fingers (a radio gets the gamepad's words: sticks are sticks) */
function tutoInput() {
  if (touchAxes.active || touchAxes.lx || touchAxes.ry) return 'tactile';
  const g = bienvGuess(); return g === 'manette' ? 'manette' : g === 'tactile' ? 'tactile' : 'clavier';
}
const tutoPad = () => { try { return [...(navigator.getGamepads?.() || [])].some((g) => g && g.connected); } catch { return false; } };

/* ---- the will-o'-the-wisp that flies ahead to the next goal, the landing circle and its beam */
function tutoProps() {
  if (tuto.wisp) return;
  const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const grp = new THREE.Group(); grp.userData.noAO = true; grp.renderOrder = 8;
  const orbs = []; for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(i ? 0.055 - i * 0.006 : 0.08, 10, 8), glow(i ? 0xffc27a : 0xfff1cf, i ? 0.7 - i * 0.08 : 0.95)); m.userData.noAO = true; m.renderOrder = 8; grp.add(m); orbs.push(m); }
  grp.visible = false; scene.add(grp); tuto.wisp = { grp, orbs, t: 0 };
  const ring = new THREE.Group(), r1 = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.6, 48), glow(0xff7a1a, 0.85)), r2 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), glow(0xffd23a, 0.75));
  for (const m of [r1, r2]) { m.rotation.x = -Math.PI / 2; m.userData.noAO = true; m.renderOrder = 7; ring.add(m); }
  ring.visible = false; ring.userData.noAO = true; scene.add(ring); tuto.ring = ring;
  const bg = new THREE.CylinderGeometry(0.25, 1.2, 14, 16, 1, true); bg.translate(0, 7, 0);
  const beam = new THREE.Mesh(bg, glow(0xff7a1a, 0.16)); beam.material.side = THREE.DoubleSide; beam.userData.noAO = true; beam.visible = false; scene.add(beam); tuto.beam = beam;
}
function tutoTarget() {
  if (tuto.phase === 'gates') { const g = world.gates[game.next]; return g ? g.pos : null; }
  if (tuto.phase === 'pose') return tuto.pad;
  return null;
}
const _tA = new V3(), _tB = new V3(), _tC = new V3();
function tutoPropsFrame(dt, now) {
  if (!tuto.wisp) return;
  const W = tuto.wisp, tgt = tutoTarget(), show = tuto.on && game.state === 'play' && !!tgt && drone.state === 'fly';
  W.grp.visible = show;
  if (show) {
    const d = drone.pos, far = d.distanceTo(tgt); if (far < 4.5) W.grp.visible = false;              // close by, the gate's own ring guides
    W.t = (W.t + dt / clamp(far / 9, 0.9, 2.2)) % 1;
    _tA.copy(tgt).sub(d).normalize(); const a0 = _tB.copy(d).addScaledVector(_tA, 2.2), mid = _tC.copy(a0).lerp(tgt, 0.5); mid.y += Math.min(3, far * 0.12);
    W.orbs.forEach((m, i) => { const t = clamp(W.t - i * 0.035, 0, 1), u = 1 - t; m.position.set(u * u * a0.x + 2 * u * t * mid.x + t * t * tgt.x, u * u * a0.y + 2 * u * t * mid.y + t * t * tgt.y, u * u * a0.z + 2 * u * t * mid.z + t * t * tgt.z); m.visible = W.t - i * 0.035 > 0; m.scale.setScalar(1 + 0.25 * Math.sin(now * 0.012 + i)); });
  }
  const pad = tuto.on && tuto.phase === 'pose' && game.state !== 'menu';
  tuto.ring.visible = tuto.beam.visible = pad;
  if (pad) {
    const p = tuto.pad, k = 1 + 0.08 * Math.sin(now * 0.006); tuto.ring.position.set(p.x, p.y + 0.04, p.z); tuto.ring.children[0].scale.setScalar(k); tuto.ring.children[1].scale.setScalar(2 - k);
    tuto.beam.position.set(p.x, p.y, p.z); tuto.beam.material.opacity = 0.12 + 0.06 * Math.sin(now * 0.004);
  }
}

/* ---- the box: who speaks, the step, its goal, the controls for the hands in use */
function tutoRows(kind) {
  const R = TT.rows[tuto.input] || TT.rows.clavier;
  if (kind === 'decolle') return tuto.airborne ? R.decolleAir : R.decolle;
  return R[kind] || [];
}
function tutoFill() {
  const kind = tuto.phase === 'gates' ? tuto.kind[game.next] || 'pose' : tuto.phase === 'acro' ? 'acro' : 'pose', n = tuto.phase === 'gates' ? game.next : tuto.kind.length;
  const total = tuto.kind.length + 1;
  tutoEl('tuto-step').textContent = tuto.phase === 'acro' ? TT.title.acro : `${TT.step} ${Math.min(n + 1, total)} ${TT.of} ${total} · ${TT.title[kind]}`;
  tutoEl('tuto-goal').textContent = tuto.phase === 'acro' ? TT.goal.flip : tuto.phase === 'pose' ? TT.goal.pad : kind === 'decolle' && !tuto.airborne ? TT.goal.air : TT.goal.gate;
  const k = tutoEl('tuto-keys'); k.textContent = '';
  for (const [a, b] of tutoRows(kind)) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; k.append(dt, dd); }
  const prog = tutoEl('tuto-prog'); if (prog.childElementCount !== total) { prog.textContent = ''; for (let i = 0; i < total; i++) prog.append(document.createElement('i')); }
  [...prog.children].forEach((c, i) => { c.className = tuto.phase === 'acro' || i < n ? 'done' : i === n ? 'now' : ''; });
  const early = tuto.phase === 'gates' && game.next < 2, pad = tutoPad();
  tutoEl('tuto-know').hidden = !early; tutoEl('tuto-know').classList.toggle('primary', pad); tutoEl('tuto-padnote').hidden = !(early && pad);
}
function tutoSay(text, hold = 0) {
  tuto.line = text; tuto.lineShown = 0; tuto.lineT = 0; tuto.sayT = hold; tutoEl('tuto-line').textContent = '';
}
function tutoLineFor(kind) { const small = tuto.variant === 'rue-italie'; return (small && TT.line[kind + 'Small']) || TT.line[kind] || ''; }

/* ---- start, steps, end */
/* The way in from a button (home screen, the card of the controls, the end of a run): the right level, the Vieux-Port, then a flight. */
async function tutoStart(from = 'menu') {
  if (tuto.on) return;
  if (game.state === 'play' || game.state === 'paused' || game.state === 'finished') { if (tutoHere() && game.state === 'play') { tutoBegin(from); return; } goHome(); }
  if (game.state === 'replay') stopReplay();
  tuto.pending = from;
  try {
    const lvl = tutoLevel();
    if (world.cityId !== lvl || !world.city || world.monde) await setLevel(lvl);
    if (world.cityId !== lvl) { tuto.pending = false; return; }
    if (isCar()) setCraft('quad');
    if (lvl === 'global' && (!dist.list || dist.cur !== 0 || !tutoHere())) await departApply({ x: TUTO_VP.spawn[0], z: TUTO_VP.spawn[1] });
    if (settings.weather && !AMB_ORDER.includes(settings.ambChoice)) amb.once = 'doree';     // a calm golden sky for a random one: no mistral in the first minute
    startGame();                                                       // → bienvFlight → tutoFirstFlight, which sees tuto.pending
  } finally { if (!tuto.on) tuto.pending = false; }
}
/* From bienvFlight (47-accueil.js), at every first take-off: true when the tutorial takes the place of the card. */
function tutoFirstFlight() {
  if (tuto.pending) { const from = tuto.pending; tuto.pending = false; if (tutoHere()) { tutoBegin(from); return true; } return false; }
  if (!tutoAuto || store.get(TUTO_KEY) || isCar() || !tutoHere() || game.state !== 'play') return false;
  tutoBegin('premier'); return true;
}
function tutoBegin(from) {
  tutoProps();
  const B = tutoBuild(); if (!B.gates.length) return;
  if (circIsOn()) circOff();
  if (settings.delivery) setDelivery(false);
  if (typeof viral !== 'undefined') { viral.daily.active = false; viral.daily.stress = 0; if (viral.daily.ghostMesh) viral.daily.ghostMesh.visible = false; }
  tuto.prev = { play: settings.play, mode: settings.mode, ia: ia.n, spawn: world.spawn.pos.clone(), yaw: world.spawn.yaw };
  ia.n = 0;                                                            // no rivals on the tutorial's gates (not saved: given back at the end)
  tuto.input = tutoInput();
  if (settings.weather && !AMB_ORDER.includes(settings.ambChoice) && amb.id !== 'doree' && amb.id !== 'jour') setAmbiance('doree');      // a random sky turns golden for the first minute: no fog, no night, no mistral (a chosen sky is kept)
  if (settings.mode !== 'assist' && !pro.radio) setMode('assist');     // a radio keeps its mode; everyone else learns on the assisted drone
  Object.assign(tuto, { on: true, variant: B.variant, kind: B.kind, gates: B.gates, pad: B.pad, spawn: B.spawn, phase: 'gates', t0: performance.now(), stepT: 0, crashes: 0, wasCrash: false, airborne: false, flipLow: false, end: '' });
  setPlay('course', true); setGates(B.gates);
  world.spawn.pos.set(B.spawn.x, world.groundAt(B.spawn.x, B.spawn.z), B.spawn.z); world.spawn.yaw = B.yaw0;
  resetRun(); game.running = false;
  store.set('tarpin-bienvenue', '1'); bienvHide(false);                // one flow: the card of the controls is this first step
  tutoEl('tuto').hidden = false; tutoEl('tuto-box').hidden = false; tutoEl('tuto-fin').hidden = true; document.body.classList.add('tuto-on');
  tutoEl('tuto-who').textContent = B.variant === 'vieux-port' ? TT.who : TT.whoSmall;
  tutoFill(); tutoSay(tutoLineFor('decolle'));
  showBanner(TT.kicker, B.variant === 'vieux-port' ? 'Vieux-Port · 1 min' : 'Rue d\'Italie · 1 min', 2.2);
  tutoEvent('start', { variant: B.variant, input: tuto.input, from });
}
/* a gate passed (checkGate, 04-game.js): the next step, or the landing after the last */
function tutoGate() {
  const kind = tuto.kind[game.next - 1];
  tutoEvent('step', { step: kind, n: game.next, t: +((performance.now() - tuto.t0) / 1000).toFixed(1) });
  tuto.stepT = 0; const nx = tuto.kind[game.next];
  showBanner(`${game.next}/${world.gates.length} · ${TT.title[kind]}`, '→ ' + TT.title[nx || 'pose'], 1.4, 'good');
  if (game.next >= world.gates.length) { tuto.phase = 'pose'; tutoSay(tutoLineFor('pose')); }
  else tutoSay(tutoLineFor(tuto.kind[game.next]));
  tutoFill();
}
/* « Étape suivante »: the craft is put through the gate it could not find (or over the circle) */
function tutoNextStep() {
  if (!tuto.on) return;
  tutoEvent('skip', { step: tuto.phase === 'gates' ? tuto.kind[game.next] : tuto.phase, whole: false });
  if (tuto.phase === 'gates') {
    const g = world.gates[game.next], nx = world.gates[game.next + 1], to = nx ? nx.pos : tuto.pad;
    placeDrone(g.pos, Math.atan2(-(to.x - g.pos.x), -(to.z - g.pos.z)), false); game.prev.copy(drone.pos);
    g.flash = 1; triggerGateBurst(g); game.splits.push(game.time); game.next++; paintGates(game.next); updatePips(); sfx.gate(); tutoGate();
  } else if (tuto.phase === 'pose') { placeDrone(_tA.set(tuto.pad.x, tuto.pad.y, tuto.pad.z), drone.yaw, true); game.prev.copy(drone.pos); tutoLanded(); }
  else if (tuto.phase === 'acro') tutoFin(tuto.end || 'ok');
}
function tutoLanded() {
  const t = (performance.now() - tuto.t0) / 1000;
  succ('brevet'); store.set(TUTO_KEY, 'fait'); store.set(TUTO_BADGE, JSON.stringify({ date: new Date().toISOString().slice(0, 10), t: +t.toFixed(1), crashes: tuto.crashes, where: tuto.variant }));
  if (!store.get(TUTO_TRAIL)) store.set(TUTO_TRAIL, 'or');            // the reward: a golden trail, worn at once (it can be put away)
  tutoEvent('finish', { t: +t.toFixed(1), crashes: tuto.crashes, variant: tuto.variant });
  sfx.finish(); fanfare(); osd.bannerT = Math.min(osd.bannerT, 0.01);      // the card says it: no banner behind it
  tutoFin('ok', t);
}
/* the end card: the badge (or not, for « Je sais voler »), and the doors */
function tutoFin(how, t = 0) {
  tuto.phase = 'fin'; tuto.end = how; tutoProps();
  const know = how === 'savoir', F = TT.fin, b = (() => { try { return JSON.parse(store.get(TUTO_BADGE) || 'null'); } catch { return null; } })();
  tutoEl('tuto-box').hidden = true; tutoEl('tuto-fin').hidden = false;
  tutoEl('tf-kicker').textContent = know ? TT.kicker : F.kicker;
  tutoEl('tf-t').textContent = know ? F.titleKnow : F.title;
  tutoEl('tf-line').textContent = know ? F.lineKnow : how === 'acro' ? F.acroDone : F.line;
  const badge = tutoEl('tf-badge'); badge.hidden = !b;
  if (b) { tutoEl('tf-badge-n').textContent = b.where === 'rue-italie' ? F.badgeSmall : F.badge; tutoEl('tf-badge-t').textContent = t ? F.time(tutoClock(t), tuto.crashes) : F.time(tutoClock(b.t), b.crashes); }
  tutoTrailUi();
  tutoEl('tf-acro').hidden = how === 'acro' || isCar();
  tutoEl('tf-defi').hidden = !document.getElementById('root'); tutoEl('tf-course').hidden = !world.city;      // the daily challenge lives in the page's shell (play.html)
  tutoEl('tf-card').hidden = !world.city;
  tutoEl('tf-libre').focus?.({ preventScroll: true });
}
const tutoClock = (t) => { const m = Math.floor(t / 60), s = Math.round(t - m * 60); return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`; };
function tutoTrailUi() {
  const on = store.get(TUTO_TRAIL) === 'or', ok = !!store.get(TUTO_BADGE), b = tutoEl('tf-trail');
  b.hidden = !ok; b.setAttribute('aria-pressed', String(on)); b.querySelector('span').textContent = on ? TT.fin.trailOn : TT.fin.trailOff;
}
/* give the level back what the tutorial took: its gates, the way of playing, the rivals, the mode */
function tutoRestore() {
  if (!tuto.prev) return; const P = tuto.prev; tuto.prev = null;
  if (world.courses) setGates(isCar() ? world.courses.ground : world.courses.air); else setGates([]);
  ia.n = P.ia; setPlay(P.play, true); iaUi();
  if (P.mode !== settings.mode && tuto.end !== 'acro') setMode(P.mode);
  if (P.play === 'course' && world.courseSpawns) { const sp = world.courseSpawns.air; world.spawn.pos.copy(sp.pos); world.spawn.yaw = sp.yaw; }
  else { world.spawn.pos.copy(P.spawn); world.spawn.yaw = P.yaw; }
}
function tutoClose() {
  tuto.on = false; tuto.phase = 'gates'; tutoEl('tuto').hidden = true; document.body.classList.remove('tuto-on');
  if (tuto.wisp) { tuto.wisp.grp.visible = false; tuto.ring.visible = tuto.beam.visible = false; }
  tutoEl('tuto-arrow').hidden = true;
}
/* a door of the end card, or « Passer »: where the player goes next */
function tutoExit(door) {
  if (!tuto.on) return;
  tutoEvent('exit', { door, step: tuto.phase === 'gates' ? tuto.kind[game.next] : tuto.phase });
  if (!store.get(TUTO_KEY)) store.set(TUTO_KEY, door === 'passer' ? 'passe' : 'vu');
  tutoRestore(); tutoClose();
  if (door === 'libre' || door === 'passer') { if (game.state === 'play') { game.running = false; game.next = 0; paintGates(0); updatePips(); } return; }
  goHome();
  if (door === 'course' || door === 'defi') {
    if (document.getElementById('root')) window.dispatchEvent(new CustomEvent('tarpin:ouvrir', { detail: door === 'defi' ? 'daily' : 'grand-tour' }));
    else if (door === 'course') setPlay('course');
  }
}
/* the optional step for acro pilots: high over the harbour, in acro, one flip */
function tutoAcro() {
  tutoEvent('step', { step: 'acro-offert' });
  if (settings.mode !== 'acro') setMode('acro');
  setGates([]); tuto.phase = 'acro'; tuto.stepT = 0; tuto.flipLow = false; tuto.end = '';
  const g = world.groundAt(drone.pos.x, drone.pos.z); placeDrone(_tA.set(drone.pos.x, g + 9, drone.pos.z), drone.yaw, false); game.prev.copy(drone.pos);
  tutoEl('tuto-fin').hidden = true; tutoEl('tuto-box').hidden = false; tutoFill(); tutoSay(TT.line.acro);
}
/* the player left the run some other way (home screen, another level, a launcher): the tutorial ends there */
function tutoAbort() {
  tutoEvent('skip', { step: tuto.phase === 'gates' ? tuto.kind[game.next] : tuto.phase, whole: true, how: 'quitte' });
  tutoRestore(); tutoClose();
}

/* ---- each frame (from the HUD stage of frame(), 04-game.js) */
function tutoTick(dt) {
  const now = performance.now(); tutoPropsFrame(dt, now);
  if (!tuto.on) { tutoHints(dt); return; }
  if (game.state === 'menu' || game.state === 'finished' || game.state === 'replay' || !world.city) { tutoAbort(); return; }
  const live = game.state === 'play'; tutoEl('tuto').classList.toggle('tuto-paused', !live);
  if (!live || tuto.phase === 'fin') { tutoEl('tuto-arrow').hidden = true; return; }
  // the line types itself out
  if (tuto.lineShown < tuto.line.length) { tuto.lineT += dt; const n = Math.min(tuto.line.length, Math.ceil(tuto.lineT * 70)); if (n !== tuto.lineShown) { tuto.lineShown = n; tutoEl('tuto-line').textContent = tuto.line.slice(0, n); } }
  if (tuto.sayT > 0 && (tuto.sayT -= dt) <= 0) tutoSay(tutoLineFor(tuto.phase === 'gates' ? tuto.kind[game.next] : tuto.phase === 'acro' ? 'acro' : 'pose'));
  // the hands in use can change under way (a finger on the screen, a gamepad picked up)
  if ((tuto.inputT -= dt) <= 0) { tuto.inputT = 0.5; const i = tutoInput(); if (i !== tuto.input) { tuto.input = i; tutoFill(); } }
  const d = drone, S = city.col.S, alt = (d.pos.y - craftR() - groundUnder(d.pos)) * S;
  if (!tuto.airborne && d.state === 'fly' && alt > 1.5) { tuto.airborne = true; tutoFill(); }
  // a crash: a word, and back to the last gate (the game's own respawn)
  const crash = d.state === 'crash'; if (crash && !tuto.wasCrash) { tuto.crashes++; tutoSay(TT.line.crash, 2.8); } tuto.wasCrash = crash;
  tuto.stepT += dt; const nb = tutoEl('tuto-next'); if (nb.hidden !== tuto.stepT < 24) { nb.hidden = tuto.stepT < 24; if (!nb.hidden && tuto.sayT <= 0) tutoSay(TT.line.stuck, 4); }
  if (tuto.phase === 'pose') {
    const p = tuto.pad, h = Math.hypot(d.pos.x - p.x, d.pos.z - p.z);
    pointAt(tutoEl('tuto-arrow'), _tA.set(p.x, p.y + 0.6, p.z), `${(h * S).toFixed(0)} m`, 3);
    if (d.state === 'fly' && d.landed && d.vel.length() < 1) { if (h < 2.1) tutoLanded(); else if (tuto.sayT <= 0 && h < 30) tutoSay(TT.line.far, 3); }
  } else tutoEl('tuto-arrow').hidden = true;
  if (tuto.phase === 'acro') {
    const up = _tB.set(0, 1, 0).applyQuaternion(d.quat).y;
    if (d.state !== 'fly') tuto.flipLow = false; else if (up < -0.5) tuto.flipLow = true; else if (tuto.flipLow && up > 0.8) { tuto.flipLow = false; tutoEvent('step', { step: 'acro', t: +tuto.stepT.toFixed(1) }); sfx.finish(); showBanner('Flip !', '', 1.6, 'good'); tutoFin('acro'); }
  }
}

/* ---- the hints after the tutorial: the first time a key would help, once per device */
const tutoHintsOn = !navigator.webdriver || tutoQ.get('astuces') === '1';
function tutoHintSeen() { try { return JSON.parse(store.get(TUTO_HINTS) || '[]'); } catch { return []; } }
function tutoHint(id) {
  const seen = tutoHintSeen(); if (seen.includes(id)) return false;
  const [k, t] = TT.hints[id] || [], touch = touchAxes.active, text = touch ? t : k; if (!text) return false;
  seen.push(id); store.set(TUTO_HINTS, JSON.stringify(seen)); toast(text); tuto.hint.gap = 45; tutoEvent('astuce', { step: id });
  return true;
}
function tutoHints(dt) {
  const H = tuto.hint; if (!tutoHintsOn || game.state !== 'play' || cine.on || bienv.open) return;
  if ((H.gap -= dt) > 0) return;
  const d = drone, fly = d.state === 'fly' && !d.landed;
  if (d.state === 'crash' && !H.crashed) { H.crashed = true; if (!isCar() && tutoHint('reset')) return; }
  if (d.state !== 'crash') H.crashed = false;
  if (isCar()) { if (d.vel.length() > 1 && tutoHint('turbo')) return; return; }
  if (fly) H.fly += dt;
  if (H.fly > 40 && viewOf() === 'fpv' && tutoHint('vue')) return;
  if (world.city) {
    const S = city.col.S, alt = (d.pos.y - craftR() - groundUnder(d.pos)) * S;
    H.still = fly && alt > 35 && d.vel.length() < 1.2 ? H.still + dt : 0; if (H.still > 2 && tutoHint('photo')) return;
    if (H.fly > 90 && !settings.mini && tutoHint('mini')) return;
    if (freeRoam() && circOk() && H.fly > 70 && tutoHint('porte')) return;
  }
}

/* ---- the colour of the trail behind the drone (41-viral.js): the golden one once earned and worn */
function tutoTrailHex() { return store.get(TUTO_TRAIL) === 'or' ? 0xffd98a : 0x52c7ff; }

/* ---- the loading screen teaches the first step while the city comes (25-lien.js, loadBegin) */
function tutoLoading() {
  if (!tuto.pending && !(tutoAuto && !store.get(TUTO_KEY))) return;
  const i = tutoInput(), R = (TT.rows[i] || TT.rows.clavier), k = tutoEl('ld-keys'); k.textContent = '';
  for (const [a, b] of [...R.decolle, ...R.decolleAir]) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; k.append(dt, dd); }
  tutoEl('ld-h').textContent = TT.loadH; tutoEl('ld-keys').hidden = tutoEl('ld-h').hidden = false;
}

/* ---- a phone before the whole of Marseille: warn, do not block, and remember a « yes » */
function tutoLourdOk(level, why) {
  if (!tutoSmall() || (level !== 'global' && level !== 'bb') || (world.city && world.cityId === level) || store.get(TUTO_HEAVY) === 'oui') return Promise.resolve(true);
  return new Promise((resolve) => {
    const L = tutoEl('tuto-lourd'); tutoEl('tl-t').textContent = why ? `${TT.heavy.t} · ${why}` : TT.heavy.t; tutoEl('tl-p').textContent = TT.heavy.p(level === 'bb' ? 40 : 50);
    tutoEl('tl-yes').textContent = TT.heavy.yes; tutoEl('tl-no').textContent = TT.heavy.no; L.hidden = false;
    const done = (ok) => { L.hidden = true; tutoEl('tl-yes').onclick = tutoEl('tl-no').onclick = null; if (ok) store.set(TUTO_HEAVY, 'oui'); else toast(TT.heavy.stay); tutoEvent('lourd', { step: ok ? 'oui' : 'non' }); resolve(ok); };
    tutoEl('tl-yes').onclick = () => done(true); tutoEl('tl-no').onclick = () => done(false);
  });
}

/* ---- wiring */
tutoEl('tuto-skip').textContent = TT.skip; tutoEl('tuto-know').textContent = TT.know; tutoEl('tuto-next').textContent = TT.next; tutoEl('tuto-padnote').textContent = TT.padNote;
tutoEl('tuto-kicker').textContent = TT.kicker;
for (const [id, a, b] of [['tf-libre', 'libre', 'libreSub'], ['tf-course', 'course', 'courseSub'], ['tf-defi', 'defi', 'defiSub'], ['tf-acro', 'acro', 'acroSub']]) { const e = tutoEl(id); e.querySelector('b').textContent = TT.fin[a]; e.querySelector('span').textContent = TT.fin[b]; }
tutoEl('tf-card').textContent = TT.fin.card; tutoEl('tf-trail').querySelector('b').textContent = TT.fin.trail;
tutoEl('tuto').addEventListener('click', (e) => e.target.closest?.('button')?.blur?.());          // keep Space and the arrows for the drone
tutoEl('tuto-skip').addEventListener('click', () => tutoExit('passer'));
tutoEl('tuto-know').addEventListener('click', () => { tutoEvent('skip', { step: tuto.kind[game.next], whole: true, how: 'sait-voler' }); tutoFin('savoir'); });
tutoEl('tuto-next').addEventListener('click', tutoNextStep);
tutoEl('tf-libre').addEventListener('click', () => tutoExit('libre'));
tutoEl('tf-course').addEventListener('click', () => tutoExit('course'));
tutoEl('tf-defi').addEventListener('click', () => tutoExit('defi'));
tutoEl('tf-acro').addEventListener('click', tutoAcro);
tutoEl('tf-card').addEventListener('click', () => exportMarseillePostcard({ title: (tuto.variant === 'vieux-port' ? TT.fin.badge : TT.fin.badgeSmall).toUpperCase(), scoreText: tutoEl('tf-badge-t').textContent.toUpperCase() }));
tutoEl('tf-trail').addEventListener('click', () => { store.set(TUTO_TRAIL, store.get(TUTO_TRAIL) === 'or' ? 'non' : 'or'); tutoTrailUi(); });
tutoEl('bv-tuto').addEventListener('click', (e) => { e.currentTarget.blur?.(); bienvHide(true); tutoStart('carte'); });
tutoEl('bv-tuto').textContent = tutoLang === 'en' ? 'Tutorial · 1 min' : 'Tutoriel · 1 min';
window.addEventListener('keydown', (e) => {
  if (!tuto.on || tuto.phase !== 'fin' || game.state !== 'play') return;
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); tutoExit('libre'); }
}, true);
if (window.__tarpin) window.__tarpin.startTutorial = () => tutoStart('accueil');
if (navigator.webdriver) window.__tuto = { tuto, tutoStart, tutoNextStep, tutoExit, tutoBuild, tutoHint, tutoLourdOk, tutoDefaultLevel, tutoVeteran, tutoAuto };
