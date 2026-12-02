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
  km: 11.1,
  spawn: [-81.5, 93.6],
  medals: {
    quad: { or: 360, argent: 435, bronze: 540 },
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
function cityCoursesFor(which, H, C, ox = 0, oz = 0, useGrandTour = true) {
  const gate = (g, r, lift) => ({ pos: [g[0] + ox, lift === undefined ? g[1] : C.groundAt(g[0], g[2]) + lift, g[2] + oz], yaw: g[3], r, name: g[4] || '' });
  const isGT = useGrandTour && which === 'global';
  const air = (isGT ? GRAND_TOUR.gates : H.air).map((g) => gate(g, 0.5));
  const ground = H.car.map((g) => gate(g, 0.45, 0.45));
  const spAir = isGT ? GRAND_TOUR.spawn : H.spawn;
  const spGround = H.spawn;
  const mkSpawn = (sp, list) => {
    const pos = new V3(sp[0] + ox, C.groundAt(sp[0], sp[1]), sp[1] + oz);
    const yaw = list[0] ? Math.atan2(-(list[0].pos[0] - pos.x), -(list[0].pos[2] - pos.z)) : 0;
    return { pos, yaw };
  };
  return { courses: { air, ground }, spawns: { air: mkSpawn(spAir, air), ground: mkSpawn(spGround, ground) } };
}
const circ = { mine: { sol: false, gates: [] }, recu: null, cur: null, course: null, keep: null, group: new THREE.Group() };
scene.add(circ.group); GAME_KEYS.add('KeyX'); GAME_KEYS.add('Backspace'); GAME_KEYS.add('KeyV');
const circMax = () => (pro.on ? CIRC.MAXPRO : CIRC.MAX);                            // Pilote Pro lays long circuits; anyone can race one that came by a link
const circOk = () => departOk() && CIRC.LEVELS.includes(world.cityId);
const circIsOn = () => !!circ.course && world.courses === circ.course;
const circEnc = (c) => (c.sol ? 's' : 'a') + c.gates.map((g) => [g[0] * 10, g[1] * 10, g[2] * 10, g[3] / DEG].map((v) => Math.round(v) || 0).join('.')).join('_');
function circDec(s, min = CIRC.MIN) {
  if (typeof s !== 'string' || s.length > 2400 || !/^[as][-\d._]+$/.test(s)) return null;
  const gates = s.slice(1).split('_').map((t) => t.split('.').map((v) => (v === '' ? NaN : Number(v))));
  if (gates.length < min || gates.length > CIRC.MAXPRO || gates.some((g) => g.length !== 4 || !g.every(Number.isInteger) || Math.abs(g[0]) > 1e5 || Math.abs(g[2]) > 1e5 || Math.abs(g[1]) > 2e4 || Math.abs(g[3]) > 720)) return null;
  return { sol: s[0] === 's', gates: gates.map((g) => [g[0] / 10, g[1] / 10, g[2] / 10, g[3] * DEG]) };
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
  const m = circDec(store.get(circStoreKey('')) || '', 1); if (m) circ.mine = m;
  try { const r = JSON.parse(store.get(circStoreKey('recu-')) || 'null'), c = r && circDec(r.c); if (c) { c.t = r.t > 0 ? +r.t : 0; circ.recu = c; } } catch { /* nothing kept */ }
  circDraft();
  if (circ.recu && open === world.cityId) circRun(circ.recu, true); else circUi();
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
  if (game.state !== 'play' || !circOk()) return;
  if (!freeRoam()) { toast('Les portes de votre circuit se posent en mode Libre'); return; }
  const d = drone, sol = isCar(), m = circ.mine; if (d.state !== 'fly') return;
  if (m.gates.length && m.sol !== sol) { toast(m.sol ? 'Votre circuit est au sol : continuez en trottinette, ou effacez-le dans le menu' : 'Votre circuit est en l\'air : continuez en vol, ou effacez-le dans le menu'); return; }
  if (m.gates.length >= circMax()) { toast(`${circMax()} portes : le circuit est complet${pro.on ? '' : ' (Pilote Pro en pose davantage)'}`); return; }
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
  const r = c.sol ? CIRC.R_SOL : CIRC.R_AIR, list = c.gates.map((g) => ({ pos: [g[0], g[1], g[2]], yaw: g[3], r, out: true }));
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
function circStart() { if (!circIsOn()) return null; const g = circ.cur.gates[0]; return { x: g[0] + Math.sin(g[3]) * CIRC.BACK, z: g[2] + Math.cos(g[3]) * CIRC.BACK }; }
function circAim() { if (!circIsOn()) return; const g = circ.cur.gates[0], s = world.spawn.pos; if (Math.hypot(g[0] - s.x, g[2] - s.z) > 0.2) world.spawn.yaw = Math.atan2(-(g[0] - s.x), -(g[2] - s.z)); }

/* the address that opens the game on a circuit, with the time to beat: the player's own best on it when there is one */
function circUrl(c) {
  const u = new URL(location.href), t = circBest(c); u.search = ''; u.hash = '';
  return { url: u.toString() + '?niveau=' + world.cityId + '&circuit=' + circEnc(c) + (t ? '&t=' + t.toFixed(2) : ''), t };
}
async function circShare(c) {
  if (!circOk() || !c || c.gates.length < CIRC.MIN) return;
  const { url, t } = circUrl(c), g = c.gates[0], here = !dist.list || districtRects(dist.list[dist.cur], dist.cur).some((r) => g[0] > r[0] && g[0] < r[2] && g[2] > r[1] && g[2] < r[3]), where = here ? placeName(g[0], g[2]) : '';
  const text = `Un circuit de ${c.gates.length} portes ${c.sol ? 'en trottinette' : 'en drone'} à Marseille${where ? ' (' + where + ')' : ''}${t ? ' : ' + fmt(t) + ' à battre.' : '. À toi de poser le premier temps.'}`;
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
    $('circ-recu-txt').textContent = `Circuit reçu : ${r.gates.length} portes (${kind(r)})${r.t ? ' · temps à battre ' + fmt(r.t) : ''}${b ? ' · votre meilleur ' + fmt(b) : ''}`
      + (done ? (gap < 0 ? ` · battu de ${(-gap).toFixed(2)} s : renvoyez-lui le lien` : ` · à ${gap.toFixed(2)} s`) : b && r.t && b < r.t ? ' · battu' : '');
    $('circ-recu-run').setAttribute('aria-pressed', String(on && circ.cur === r)); show('circ-recu-share', b);
  }
  if (on && !$('result').hidden) {                                                   // the result panel speaks of the circuit, not of the level
    const fin = game.menuKind === 'finished', toBeat = circ.cur.t > 0 ? circ.cur.t : 0, gap = game.time - toBeat; $('res-medal').textContent = circ.cur === r ? 'Circuit reçu' : 'Votre circuit';
    if (!fin) $('res-detail').textContent = 'Votre meilleur temps sur ce circuit';
    else if (toBeat) $('res-detail').textContent = `Temps à battre ${fmt(toBeat)} : ${gap < 0 ? 'battu de ' + (-gap).toFixed(2) + ' s' : 'manqué de ' + gap.toFixed(2) + ' s'} · ${game.record ? 'votre nouveau record' : 'votre record ' + fmt(circBest(circ.cur))}`;
  }
  const best = n >= CIRC.MIN ? circBest(m) : 0;
  $('circ-txt').textContent = n ? `Votre circuit : ${n} porte${n > 1 ? 's' : ''} (${kind(m)})${best ? ' · votre temps ' + fmt(best) : ''}${n < CIRC.MIN ? ' · il en faut au moins deux' : n < circMax() ? ' · X en mode Libre pour en ajouter' : ''}`
    : 'Votre circuit : en mode Libre, la touche X (ou le bouton « Porte ») pose une porte là où vous êtes, dans votre rue ou ailleurs. De 2 à ' + circMax() + ' portes, puis un lien à envoyer : qui l\'ouvre court votre circuit.';
  show('circ-run', n >= CIRC.MIN); show('circ-share', n >= CIRC.MIN); show('circ-undo', n); show('circ-clear', n); show('circ-off', on);
  $('circ-run').setAttribute('aria-pressed', String(on && circ.cur === m));
  show('circ-lib', pro.on); if (pro.on) { const L = circLib(), s = $('circ-list'), was = s.value; s.textContent = ''; for (const c of L) { const o = document.createElement('option'); o.value = c.n; o.textContent = `${c.n} · ${(circDec(c.c, 1) || { gates: [] }).gates.length} portes`; s.append(o); } if (L.some((c) => c.n === was)) s.value = was; show('circ-list', L.length); show('circ-load', L.length); show('circ-del', L.length); show('circ-keep', n >= CIRC.MIN); show('circ-name', n >= CIRC.MIN); }
  iaUi();
}
/* Pilote Pro: as many circuits as one likes, kept by name for each level */
function circLib() { try { const L = JSON.parse(store.get(circStoreKey('s-')) || '[]'); return Array.isArray(L) ? L.filter((c) => c && typeof c.n === 'string' && circDec(c.c, 1)) : []; } catch { return []; } }
function circLibSave(L) { store.set(circStoreKey('s-'), JSON.stringify(L)); circUi(); }
function circKeep() { const m = circ.mine; if (!pro.on || m.gates.length < CIRC.MIN) return; const L = circLib(), name = ($('circ-name').value.trim() || `Circuit ${L.length + 1}`).slice(0, 40), i = L.findIndex((c) => c.n === name), e = { n: name, c: circEnc(m) }; if (i >= 0) L[i] = e; else L.push(e); $('circ-name').value = ''; circLibSave(L); $('circ-list').value = name; toast(`« ${name} » gardé`); }
function circLoad() { const c = circLib().find((q) => q.n === $('circ-list').value), m = c && circDec(c.c, 1); if (!m) return; if (circIsOn() && circ.cur === circ.mine) circLeave(); circ.mine = m; circSave(); circDraft(); circUi(); toast(`« ${c.n} » repris : ${m.gates.length} portes`); }
function circDel() { const n = $('circ-list').value; circLibSave(circLib().filter((c) => c.n !== n)); }
$('circ-name').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') circKeep(); });      // typing a name is not flying
$('circ-keep').addEventListener('click', circKeep); $('circ-load').addEventListener('click', circLoad); $('circ-del').addEventListener('click', circDel);
$('btn-gate').addEventListener('click', circDrop);
$('circ-run').addEventListener('click', () => circRun(circ.mine)); $('circ-share').addEventListener('click', () => circShare(circ.mine));
$('circ-undo').addEventListener('click', circUndo); $('circ-clear').addEventListener('click', circClear); $('circ-off').addEventListener('click', circLeave);
$('circ-recu-run').addEventListener('click', () => circRun(circ.recu)); $('circ-recu-share').addEventListener('click', () => circShare(circ.recu));
$('circ-recu-drop').addEventListener('click', () => { if (circIsOn() && circ.cur === circ.recu) circLeave(); circ.recu = null; store.set(circStoreKey('recu-'), ''); circUi(); });
