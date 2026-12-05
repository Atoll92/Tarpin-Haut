/* ------------------------------------------------------------------ the course editor, and publishing a course
   « Un outil permettant de créer son parcours et de le publier » (the owner, 2 December 2026). On top of the gates one drops in free roam
   (32-circuit.js), a screen of its own: the level's aerial map with the gates numbered and the line between them, where a gate is chosen,
   dragged, turned, raised, made larger, named (the name shows as it is passed, like the gates of the Grand Tour), deleted or doubled; the start
   placed; undo and redo. In flight the editor keeps its gates in view: X drops one after the gate chosen, H takes the nearest one and carries it
   (it follows the craft, facing its way) until H again, Suppr deletes it, Y opens the map. « Tester » races the course at once with its timer
   and comes back; « Vérifier avec l'IA » flies the AI rivals' autopilot (41-ia.js) over it, simulated, and says whether it can finish, in what
   time (the par time), and which gates it could not pass. « Publier » names it and sends it to the community (window.__tarpin.comm, a module of
   the server work stream: 42-communaute.js); without a server it gives the link, which carries the whole course as before.
   The draft is kept per level on the device; it is also the player's own circuit of 32-circuit.js (same gates), which keeps the menu's
   « Courir mon circuit » and « Partager le lien » working on it. Twelve gates, sixty-four with the Pilote Pro pass (circMax). */
const EDIT = { NEAR: 3.2, HOLD: 1.3, TURN: 15, RMIN: 0.3, RMAX: 1.2, RSTEP: 0.1, NOM: 40, LAB: 28, UNDO: 80, PICK: 18,
  LEGAL: 'Parcours virtuel : ne vole pas ici en vrai, le centre de Marseille est réglementé pour les drones.',
  NIV: { global: 'Marseille global', bb: 'Marseille BB', marseille: 'Rue d\'Italie' } };
const edit = { on: false, open: false, d: null, sel: -1, held: -1, undo: [], redo: [], test: null, ai: null, aiGen: null, mode: '', from: '',
  view: { x: 0, z: 0, k: 1 }, fit: 1, ptr: new Map(), drag: null, img: null, imgFor: '', imgFail: false, imgWait: [], dirty: true, group: new THREE.Group(),
  meshes: [], lastState: '', lastKind: '', pubLink: '', busy: false };
edit.group.visible = false; scene.add(edit.group);
const editComm = () => (window.__tarpin && window.__tarpin.comm) || null;
const editKey = () => 'tarpin-editeur-' + world.cityId;
const editS = () => (world.city && city.col ? city.col.S : 4);                         // metres in a game unit
const editR0 = (d) => (d && d.sol ? CIRC.R_SOL : CIRC.R_AIR);
const editQ = (v) => Math.round(v * 10) / 10, editQa = (a) => Math.round(a / DEG) * DEG;
function editQg(g) { g.x = editQ(g.x); g.y = editQ(g.y); g.z = editQ(g.z); g.yaw = editQa(Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw))); g.r = g.r ? Math.round(g.r * 100) / 100 : 0; g.label = (g.label || '').slice(0, EDIT.LAB); return g; }
const editCopy = (d) => JSON.parse(JSON.stringify(d));

/* ---- the draft: kept per level, and mirrored into the player's own circuit */
function editBlank() { return { niveau: world.cityId, nom: '', sol: isCar(), gates: [], spawn: null, remix: '', pubId: '', enc: '' }; }
function editCirc(d = edit.d) {                                                     // the draft as a circuit of 32-circuit.js (with name, labels, sizes and start)
  const c = { sol: !!d.sol, gates: d.gates.map((g) => [g.x, g.y, g.z, g.yaw, g.label || '', g.r || 0]), t: 0 };
  if (d.nom) c.nom = d.nom; if (d.spawn) c.spawn = d.spawn.slice(); if (d.pubId) c.id = d.pubId; return c;
}
function editLoad() {
  let d = null; try { d = JSON.parse(store.get(editKey()) || 'null'); } catch { /* none */ }
  if (!d || !Array.isArray(d.gates)) d = editBlank();
  d.gates = d.gates.filter((g) => g && [g.x, g.y, g.z, g.yaw].every(Number.isFinite)).map(editQg); d.niveau = world.cityId;
  const m = circ.mine, encM = m.gates.length ? circEnc(m) : '';                       // gates dropped with X outside the editor: they win, the labels stay where the gates did not move
  if (encM !== (d.gates.length ? circEnc(editCirc(d)) : '')) {
    const old = d.gates; d.sol = m.sol;
    d.gates = m.gates.map((g, i) => { const o = old.find((q) => Math.abs(q.x - g[0]) < 0.06 && Math.abs(q.z - g[2]) < 0.06) || (old[i] && Math.hypot(old[i].x - g[0], old[i].z - g[2]) < 0.06 ? old[i] : null);
      return editQg({ x: g[0], y: g[1], z: g[2], yaw: g[3], label: o ? o.label : '', r: o ? o.r : 0 }); });
  }
  edit.d = d; edit.sel = Math.min(edit.sel, d.gates.length - 1); edit.held = -1; edit.dirty = true; edit.ai = editAiKept();
}
function editSave() {
  const d = edit.d; if (!d) return; d.gates.forEach(editQg); d.enc = d.gates.length ? circEnc(editCirc(d)) : '';
  store.set(editKey(), JSON.stringify(d));
  if (circIsOn() && circ.cur === circ.mine) circOff();
  circ.mine = editCirc(d); delete circ.mine.t; delete circ.mine.id; circSave(); circDraft(); circUi();      // names, sizes and start go with it: « Courir mon circuit » and its link keep them
  edit.dirty = true; edit.ai = editAiKept(); editUi(); editMapDraw();
}
function editEnrich() {                                                            // after a level opens (circSync): the player's own circuit gets back what the draft adds to its gates
  try { const d = JSON.parse(store.get(editKey()) || 'null'), m = circ.mine; if (!d || !Array.isArray(d.gates) || !m.gates.length || d.gates.length !== m.gates.length) return;
    const c = editCirc(d); if (circEnc(c) !== circEnc(m)) return; m.gates = c.gates; if (c.nom) m.nom = c.nom; if (c.spawn) m.spawn = c.spawn; } catch { /* no draft */ }
}
function editSnap() { edit.undo.push(JSON.stringify(edit.d)); if (edit.undo.length > EDIT.UNDO) edit.undo.shift(); edit.redo.length = 0; }
function editUndo() { if (!edit.undo.length) { editInfo('Rien à annuler'); return; } edit.redo.push(JSON.stringify(edit.d)); edit.d = JSON.parse(edit.undo.pop()); edit.held = -1; edit.sel = Math.min(edit.sel, edit.d.gates.length - 1); editSave(); editInfo('Annulé'); }
function editRedo() { if (!edit.redo.length) { editInfo('Rien à rétablir'); return; } edit.undo.push(JSON.stringify(edit.d)); edit.d = JSON.parse(edit.redo.pop()); edit.held = -1; edit.sel = Math.min(edit.sel, edit.d.gates.length - 1); editSave(); editInfo('Rétabli'); }
function editInfo(t) { $('ed-info').textContent = t || ''; if (edit.on && !edit.open && t && game.state === 'play') toast(t); }

/* ---- where things stand: the ground where the active district knows it, the start, the length */
function editHere(x, z) { const R = dist.list ? districtRects(dist.list[dist.cur], dist.cur) : departRects(); return R.some((r) => x > r[0] + 1 && x < r[2] - 1 && z > r[1] + 1 && z < r[3] - 1); }
function editGround(x, z, fb) { return world.groundAt && editHere(x, z) ? world.groundAt(x, z) : fb; }
function editStartPt(d = edit.d) { if (d.spawn) return { x: d.spawn[0], z: d.spawn[1] }; const g = d.gates[0]; return g ? { x: g.x + Math.sin(g.yaw) * CIRC.BACK, z: g.z + Math.cos(g.yaw) * CIRC.BACK } : null; }
function editLen(d = edit.d) {                                                       // in game units, from the start through every gate
  const s = editStartPt(d); let L = 0, p = s ? [s.x, d.gates[0] ? d.gates[0].y : 0, s.z] : null;
  for (const g of d.gates) { if (p) L += Math.hypot(g.x - p[0], g.y - p[1], g.z - p[2]); p = [g.x, g.y, g.z]; }
  return L;
}
const editKm = (d = edit.d) => Math.round(editLen(d) * editS() / 100) / 10;
const editFmtKm = (km) => (km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1).replace('.', ',') + ' km');

/* ---- the operations, each undoable */
function editAdd(g, at) {
  const d = edit.d; if (d.gates.length >= circMax()) { editInfo(`${circMax()} portes : le parcours est complet${proHas('longCircuits') ? '' : ' (le Passe Pilote Pro en pose jusqu\'à 64)'}`); return -1; }
  editSnap(); const i = at === undefined || at < 0 || at > d.gates.length ? d.gates.length : at; d.gates.splice(i, 0, editQg(g)); edit.sel = i; editSave(); return i;
}
function editDel(i = edit.sel) { const d = edit.d; if (!d.gates[i]) return; editSnap(); d.gates.splice(i, 1); if (edit.held === i) edit.held = -1; edit.sel = Math.min(i, d.gates.length - 1); editSave(); editInfo(`Porte ${i + 1} supprimée`); }
function editMove(i, x, z) { const g = edit.d.gates[i]; if (!g) return; const g0 = editGround(g.x, g.z, NaN), g1 = editGround(x, z, NaN); if (Number.isFinite(g0) && Number.isFinite(g1)) g.y = g1 + Math.max(edit.d.sol ? CIRC.R_SOL : (g.r || CIRC.R_AIR) + 0.1, g.y - g0); g.x = x; g.z = z; }
function editTurn(i, deg) { const g = edit.d.gates[i]; if (!g) return; editSnap(); g.yaw += deg * DEG; editSave(); }
function editRaise(i, m) { const d = edit.d, g = d.gates[i]; if (!g) return; if (d.sol) { editInfo('Au sol, les portes restent posées sur la chaussée'); return; } const gr = editGround(g.x, g.z, -1e9), lo = gr + (g.r || CIRC.R_AIR) + 0.1; editSnap(); g.y = Math.max(lo, g.y + m / editS()); editSave(); }
function editSize(i, k) { const d = edit.d, g = d.gates[i]; if (!g) return; const r0 = editR0(d), r = clamp((g.r || r0) + k * EDIT.RSTEP, EDIT.RMIN, EDIT.RMAX); editSnap(); g.r = Math.abs(r - r0) < 0.01 ? 0 : r; if (d.sol) g.y = editGround(g.x, g.z, g.y - (g.r || r0)) + (g.r || r0); editSave(); }
function editRename(i, s) { const g = edit.d.gates[i]; if (!g) return; const v = (s || '').trim().slice(0, EDIT.LAB); if (v === (g.label || '')) return; editSnap(); g.label = v; editSave(); }
function editInsert(i = edit.sel) {                                                  // a gate half-way to the next one (or a little beyond the last)
  const d = edit.d, a = d.gates[i]; if (!a) return; const b = d.gates[i + 1];
  const g = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)), label: '', r: 0 } : { x: a.x - Math.sin(a.yaw) * 6, y: a.y, z: a.z - Math.cos(a.yaw) * 6, yaw: a.yaw, label: '', r: 0 };
  if (editAdd(g, i + 1) >= 0) editInfo(`Porte insérée en ${i + 2}`);
}
function editSetSpawn(x, z) { editSnap(); edit.d.spawn = [editQ(x), editQ(z)]; editSave(); editInfo('Départ placé'); }
function editClear() { if (!edit.d.gates.length && !edit.d.spawn) return; editSnap(); Object.assign(edit.d, { gates: [], spawn: null, pubId: '', remix: '' }); edit.sel = -1; edit.held = -1; editSave(); editInfo('Parcours effacé (Annuler le rend)'); }

/* ---- in flight: drop, take and carry, delete */
function editDropHere() {
  const dr = drone, d = edit.d; if (game.state !== 'play' || dr.state !== 'fly') return;
  const sol = isCar(); if (d.gates.length && d.sol !== sol) { editInfo(d.sol ? 'Ce parcours est au sol : posez ses portes en trottinette' : 'Ce parcours est en l\'air : posez ses portes en drone'); return; }
  const gr = world.groundAt(dr.pos.x, dr.pos.z), y = sol ? gr + CIRC.R_SOL : Math.max(dr.pos.y, gr + CIRC.R_AIR + 0.1);
  if (d.gates.some((g) => Math.hypot(g.x - dr.pos.x, g.y - y, g.z - dr.pos.z) < 1.2)) { editInfo('Trop près d\'une autre porte : avancez un peu'); return; }
  if (!d.gates.length) d.sol = sol;
  const at = edit.sel >= 0 && edit.sel < d.gates.length - 1 ? edit.sel + 1 : d.gates.length;
  const i = editAdd({ x: dr.pos.x, y, z: dr.pos.z, yaw: dr.yaw, label: '', r: 0 }, at); if (i < 0) return;
  sfx.gate(); editInfo(`Porte ${i + 1} posée${at < d.gates.length - 1 ? ' (insérée)' : ''} · ${d.gates.length}/${circMax()}`);
}
function editNearest() { const d = edit.d, p = drone.pos; let best = EDIT.NEAR, k = -1; d.gates.forEach((g, i) => { const l = Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z); if (l < best) { best = l; k = i; } }); return k; }
function editGrab() {
  if (edit.held >= 0) { edit.held = -1; editSave(); sfx.gate(); editInfo('Porte reposée'); return; }
  const k = editNearest(); if (k < 0) { editInfo('Approchez-vous d\'une porte pour la prendre (H)'); return; }
  editSnap(); edit.held = k; edit.sel = k; editInfo(`Porte ${k + 1} prise : volez jusqu'à sa nouvelle place, H pour la poser`);
}
function editCarry() {                                                               // the gate taken goes with the craft, a little ahead, facing its way
  const g = edit.d.gates[edit.held], dr = drone; if (!g) { edit.held = -1; return; }
  g.x = dr.pos.x - Math.sin(dr.yaw) * EDIT.HOLD; g.z = dr.pos.z - Math.cos(dr.yaw) * EDIT.HOLD; g.yaw = dr.yaw;
  const gr = world.groundAt(g.x, g.z); g.y = edit.d.sol ? gr + (g.r || CIRC.R_SOL) : Math.max(dr.pos.y, gr + (g.r || CIRC.R_AIR) + 0.1);
}

/* ---- in 3D: the hoops, their numbers and names, the line between them, the start */
function editSprite(text, col, big) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = big ? 44 : 30; g.font = `700 ${f}px Barlow, sans-serif`;
  const w = Math.min(1024, Math.ceil(g.measureText(text).width) + 28), h = f + 22; c.width = w; c.height = h;
  g.font = `700 ${f}px Barlow, sans-serif`; g.fillStyle = 'rgba(8,14,20,.78)'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 10) : g.rect(0, 0, w, h); g.fill();
  g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(text, 14, h / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 9; const k = big ? 0.011 : 0.009; s.scale.set(w * k, h * k, 1); s.userData.noAO = true; return s;
}
function editDraw3d() {
  edit.dirty = false; disposeTree(edit.group); edit.meshes = []; const d = edit.d; if (!d) return; const flags = edit.ai && edit.ai.flags ? edit.ai.flags : [];
  d.gates.forEach((g, i) => {
    const r = g.r || editR0(d), col = flags.includes(i) ? 0xff3a2a : i ? 0xdfe9ff : 0xff6410;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 48), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: col, emissiveIntensity: i ? 1.6 : 4, roughness: 0.4 }));
    m.position.set(g.x, g.y, g.z); m.rotation.y = g.yaw; m.userData.noAO = true; edit.group.add(m);
    const s = editSprite(`${i + 1}${g.label ? ' · ' + g.label : ''}`, flags.includes(i) ? '#ff7a6a' : i ? '#f3efe4' : '#ff9a4a', false); s.position.set(g.x, g.y + r + 0.32, g.z); edit.group.add(s);
    edit.meshes.push({ m, s, col, r });
  });
  const sp = editStartPt(d), pts = [];
  if (sp) {
    const gy = editGround(sp.x, sp.z, d.gates[0] ? d.gates[0].y - 1 : 0); pts.push(new V3(sp.x, gy + 0.4, sp.z));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0x86dba8, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(sp.x, gy + 0.05, sp.z); ring.userData.noAO = true; edit.group.add(ring);
    const s = editSprite('Départ', '#86dba8', false); s.position.set(sp.x, gy + 0.9, sp.z); edit.group.add(s);
  }
  for (const g of d.gates) pts.push(new V3(g.x, g.y, g.z));
  if (pts.length > 1) {
    const geo = new THREE.BufferGeometry().setFromPoints(pts), line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffb070, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.85, depthTest: false }));
    line.computeLineDistances(); line.renderOrder = 8; line.frustumCulled = false; line.userData.noAO = true; edit.group.add(line);
  }
}
function editFrame3d(now) {
  const show = edit.on && !!edit.d && (game.state === 'play' || game.state === 'paused') && freeRoam(); edit.group.visible = show; if (!show) return;
  if (circ.group.visible) circ.group.visible = false;                                // the plain hoops of 32-circuit.js would double these
  if (edit.held >= 0) { editCarry(); const e = edit.meshes[edit.held]; if (e) { const g = edit.d.gates[edit.held]; e.m.position.set(g.x, g.y, g.z); e.m.rotation.y = g.yaw; e.s.position.set(g.x, g.y + e.r + 0.32, g.z); } }
  else if (game.state === 'play') { const k = editNearest(); if (k >= 0) edit.sel = k; }
  const pulse = 2.4 + Math.sin(now * 0.008) * 1.4;
  edit.meshes.forEach((e, i) => { const sel = i === edit.sel, held = i === edit.held; e.m.material.emissive.setHex(held ? 0x27e1ff : sel ? 0xffd23a : e.col); e.m.material.emissiveIntensity = held || sel ? pulse : i ? 1.6 : 4; });
}

/* ---- the map screen */
function editBox() { return departBox(); }
function editImg() {
  const id = world.cityId, m = MAPS[id]; if (!m) return Promise.resolve(null);
  if (edit.imgFor === id && (edit.img || edit.imgFail)) return Promise.resolve(edit.img);
  return new Promise((res) => {
    edit.imgWait.push(res); if (edit.imgFor === id) return; edit.imgFor = id; edit.img = null; edit.imgFail = false;
    const im = new Image(); if (ASSETS_BASE) im.crossOrigin = 'anonymous'; const done = (ok) => { if (edit.imgFor !== id) return; edit.img = ok ? im : null; edit.imgFail = !ok; const w = edit.imgWait.splice(0); for (const f of w) f(edit.img); editMapDraw(); };
    im.onload = () => done(true); im.onerror = () => done(false); im.src = assetUrl(m.src);
  });
}
function editFitView(pad = 0.18) {
  const cv = $('ed-canvas'), d = edit.d, B = editBox(), w = Math.max(200, cv.clientWidth - editSideW()), h = Math.max(140, cv.clientHeight - editSideH()), V = edit.view;
  edit.fit = Math.min(cv.clientWidth / (B[2] - B[0]), h / (B[3] - B[1])) * 0.96;
  const P = d.gates.map((g) => [g.x, g.z]); const s = editStartPt(d); if (s) P.push([s.x, s.z]);
  if (!P.length && world.city && (game.state === 'play' || game.state === 'paused')) P.push([drone.pos.x, drone.pos.z]);
  if (!P.length) P.push([world.spawn.pos.x, world.spawn.pos.z]);
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const m = P.length > 1 ? 90 : 420, sx = Math.max(m, (x1 - x0) * (1 + pad * 2)), sz = Math.max(m, (z1 - z0) * (1 + pad * 2));      // an empty course shows its quarter, not one roof
  V.k = clamp(Math.min(w / sx, h / sz), edit.fit * 0.85, 40); V.x = (x0 + x1) / 2 + editSideW() / 2 / V.k; V.z = (z0 + z1) / 2 + editSideH() / 2 / V.k;
}
function editSideW() { const cv = $('ed-canvas'); return cv.clientWidth > 760 ? 360 : 0; }
function editSideH() { const cv = $('ed-canvas'); return cv.clientWidth > 760 ? 0 : document.querySelector('.ed-side').offsetHeight; }      // on a phone the panel covers the bottom of the map
function editClampView() { const V = edit.view, B = editBox(); V.k = clamp(V.k, edit.fit * 0.85, 40); V.x = clamp(V.x, B[0], B[2]); V.z = clamp(V.z, B[1], B[3]); }
function editMapOpen() {
  if (!edit.d) editLoad();
  if (game.state === 'play') { edit.from = 'vol'; openMenu('pause'); } else if (!edit.open) edit.from = game.state === 'paused' ? 'pause' : 'menu';
  edit.open = true; edit.mode = ''; $('editeur').hidden = false; $('ed-pubbox').hidden = true; editFitView(); editImg(); editUi(); editMapDraw();
}
function editMapClose(quiet) {
  if (!edit.open) return; edit.open = false; edit.ptr.clear(); edit.drag = null; $('editeur').hidden = true; $('ed-pubbox').hidden = true;
  if (!quiet && edit.from === 'vol' && edit.on && game.state === 'paused') resumeGame();
  else if (!quiet) { circUi(); }
}
function editToScreen() { const cv = $('ed-canvas'), V = edit.view, w = cv.clientWidth, h = cv.clientHeight; return { X: (x) => (x - V.x) * V.k + w / 2, Z: (z) => (z - V.z) * V.k + h / 2, x: (px) => V.x + (px - w / 2) / V.k, z: (py) => V.z + (py - h / 2) / V.k }; }
function editMapDraw() {
  if (!edit.open || !edit.d) return; const cv = $('ed-canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'), V = edit.view, B = editBox(), T = editToScreen(), X = T.X, Z = T.Z, R = departRects(), d = edit.d, flags = edit.ai && edit.ai.flags ? edit.ai.flags : [];
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e12'; g.fillRect(0, 0, w, h);
  if (edit.img) { g.imageSmoothingQuality = 'high'; g.drawImage(edit.img, X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); }
  else { g.fillStyle = '#16242f'; g.fillRect(X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); g.fillStyle = '#9fb2bf'; g.font = '14px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(edit.imgFail ? 'Photo de la carte indisponible' : 'Chargement de la carte…', (w - editSideW()) / 2, 40); }
  g.beginPath(); g.rect(0, 0, w, h); for (const r of R) g.rect(X(r[0]), Z(r[1]), (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k); g.fillStyle = 'rgba(8,14,20,.6)'; g.fill('evenodd');
  const sp = editStartPt(d), pts = []; if (sp) pts.push([X(sp.x), Z(sp.z)]); for (const q of d.gates) pts.push([X(q.x), Z(q.z)]);
  if (pts.length > 1) {                                                              // the line of the course: dark under, orange over, dashed from the start to gate 1
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(8,14,20,.8)'; g.lineWidth = 6; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    g.strokeStyle = '#ff9a4a'; g.lineWidth = 2.5; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
  }
  if (sp) { const px = X(sp.x), pz = Z(sp.z); g.fillStyle = '#86dba8'; g.strokeStyle = '#0b0e12'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, pz - 11); g.lineTo(px + 10, pz + 7); g.lineTo(px - 10, pz + 7); g.closePath(); g.fill(); g.stroke();
    g.font = '700 12px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 3; g.strokeText(d.spawn ? 'DÉPART' : 'DÉPART (auto)', px, pz + 10); g.fillText(d.spawn ? 'DÉPART' : 'DÉPART (auto)', px, pz + 10); }
  d.gates.forEach((q, i) => {
    const px = X(q.x), pz = Z(q.z), fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), half = Math.max(9, (q.r || editR0(d)) * V.k), sel = i === edit.sel, bad = flags.includes(i);
    g.lineCap = 'round'; g.strokeStyle = '#0b0e12'; g.lineWidth = 7; g.beginPath(); g.moveTo(px - fz * half, pz + fx * half); g.lineTo(px + fz * half, pz - fx * half); g.stroke();
    g.strokeStyle = bad ? '#ff3a2a' : sel ? '#ffd23a' : i ? '#f3efe4' : '#ff7a1a'; g.lineWidth = 4; g.beginPath(); g.moveTo(px - fz * half, pz + fx * half); g.lineTo(px + fz * half, pz - fx * half); g.stroke();
    const ax = px + fx * (half + 8), az = pz + fz * (half + 8); g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(ax + fx * 7, az + fz * 7); g.lineTo(ax - fz * 5, az + fx * 5); g.lineTo(ax + fz * 5, az - fx * 5); g.closePath(); g.fill();   // the way it is passed
    const rr = sel ? 12 : 10; g.fillStyle = bad ? '#ff3a2a' : sel ? '#ffd23a' : i ? '#142736' : '#ff7a1a'; g.strokeStyle = sel ? '#0b0e12' : '#f3efe4'; g.lineWidth = 2; g.beginPath(); g.arc(px - fx * (rr + 6), pz - fz * (rr + 6), rr, 0, 6.2832); g.fill(); g.stroke();
    g.fillStyle = sel || (!i && !bad) ? '#0b0e12' : '#f3efe4'; g.font = `700 ${sel ? 13 : 12}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), px - fx * (rr + 6), pz - fz * (rr + 6) + 0.5);
    if (q.label && V.k > 1.4) { g.font = '600 12px Barlow, sans-serif'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(8,14,20,.85)'; g.strokeText(q.label, px + 12, pz + 14); g.fillStyle = '#f3efe4'; g.fillText(q.label, px + 12, pz + 14); }
  });
  if ((game.state === 'paused' || game.state === 'play') && world.city) { const px = X(drone.pos.x), pz = Z(drone.pos.z); g.fillStyle = '#27e1ff'; g.strokeStyle = '#0b0e12'; g.lineWidth = 2; g.beginPath(); g.arc(px, pz, 5, 0, 6.2832); g.fill(); g.stroke(); }
  $('ed-canvas').style.cursor = edit.mode ? 'crosshair' : edit.drag && edit.drag.moved ? 'grabbing' : 'default';
}
function editPick(px, py) {                                                          // the gate (or the start) under a point of the map
  const T = editToScreen(), d = edit.d; let best = EDIT.PICK, k = -1;
  d.gates.forEach((q, i) => { const fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), rr = i === edit.sel ? 12 : 10; for (const [cx, cz] of [[T.X(q.x), T.Z(q.z)], [T.X(q.x) - fx * (rr + 6), T.Z(q.z) - fz * (rr + 6)]]) { const l = Math.hypot(cx - px, cz - py); if (l < best) { best = l; k = i; } } });
  if (k >= 0) return k; const s = editStartPt(d); if (s && Math.hypot(T.X(s.x) - px, T.Z(s.z) - py) < EDIT.PICK) return 'depart'; return -1;
}
function editZoom(f, cx, cy) { const cv = $('ed-canvas'), V = edit.view, w = cv.clientWidth, h = cv.clientHeight, ax = cx === undefined ? (w - editSideW()) / 2 : cx, ay = cy === undefined ? (h - editSideH()) / 2 : cy, wx = V.x + (ax - w / 2) / V.k, wz = V.z + (ay - h / 2) / V.k; V.k *= f; editClampView(); V.x = wx - (ax - w / 2) / V.k; V.z = wz - (ay - h / 2) / V.k; editClampView(); editMapDraw(); }
function editMapTap(px, py) {
  const T = editToScreen(), x = T.x(px), z = T.z(py), d = edit.d;
  if (edit.mode === 'depart') { if (!departIn(x, z)) { editInfo('Hors de la zone jouable'); return; } edit.mode = ''; editSetSpawn(x, z); return; }
  if (edit.mode === 'ajout') {
    if (!departIn(x, z)) { editInfo('Hors de la zone jouable : touchez la partie claire de la carte'); return; }
    const prev = d.gates[edit.sel >= 0 ? edit.sel : d.gates.length - 1], gy = editGround(x, z, NaN), r0 = editR0(d);
    const y = d.sol ? (Number.isFinite(gy) ? gy : prev ? prev.y - r0 : 0) + r0 : Number.isFinite(gy) ? gy + Math.max(r0 + 0.1, 6 / editS()) : prev ? prev.y : 2;
    const yaw = prev ? Math.atan2(-(x - prev.x), -(z - prev.z)) : 0, at = edit.sel >= 0 && edit.sel < d.gates.length - 1 ? edit.sel + 1 : d.gates.length;
    const i = editAdd({ x, y, z, yaw, label: '', r: 0 }, at); if (i >= 0) editInfo(`Porte ${i + 1} ajoutée${Number.isFinite(gy) ? '' : ' (quartier non chargé : hauteur reprise de la porte précédente)'}`); return;
  }
  const k = editPick(px, py); edit.sel = typeof k === 'number' ? k : -1; editUi(); editMapDraw();
}
{
  const cv = $('ed-canvas'), P = edit.ptr, at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, spread = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture?.(e.pointerId); const p = at(e); P.set(e.pointerId, [p[0], p[1], p[0], p[1]]);
    if (P.size === 1) { const k = edit.mode ? -1 : editPick(p[0], p[1]); edit.drag = { k, moved: false, snap: false }; if (typeof k === 'number' && k >= 0) { edit.sel = k; editUi(); editMapDraw(); } }
    else { if (edit.drag) edit.drag.moved = true; edit.pinch = spread(); }
  });
  cv.addEventListener('pointermove', (e) => {
    const q = P.get(e.pointerId); if (!q) return; const p = at(e), dx = p[0] - q[0], dy = p[1] - q[1]; q[0] = p[0]; q[1] = p[1]; const D = edit.drag;
    if (P.size === 1 && D) {
      if (!D.moved && Math.hypot(p[0] - q[2], p[1] - q[3]) < 6) return; D.moved = true;
      if (D.k === 'depart' || (typeof D.k === 'number' && D.k >= 0)) {               // a gate or the start dragged along the map
        if (!D.snap) { editSnap(); D.snap = true; } const T = editToScreen(), x = T.x(p[0]), z = T.z(p[1]);
        if (D.k === 'depart') edit.d.spawn = [editQ(x), editQ(z)]; else editMove(D.k, x, z);
        edit.dirty = true; editMapDraw(); return;
      }
      edit.view.x -= dx / edit.view.k; edit.view.z -= dy / edit.view.k; editClampView(); editMapDraw();
    } else if (P.size === 2) { const s = spread(), [a, b] = [...P.values()]; if (edit.pinch > 0 && s > 0) editZoom(s / edit.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); edit.pinch = s; }
  });
  const up = (e) => {
    const q = P.get(e.pointerId); if (!q) return; P.delete(e.pointerId); const D = edit.drag; if (P.size) return; edit.drag = null;
    if (e.type === 'pointercancel' || !D) return;
    if (D.snap) { if (D.k === 'depart') { if (!departIn(edit.d.spawn[0], edit.d.spawn[1])) { editUndo(); editInfo('Hors de la zone jouable : départ remis'); return; } editSave(); editInfo('Départ déplacé'); } else { editSave(); editInfo(`Porte ${D.k + 1} déplacée`); } return; }
    if (!D.moved) editMapTap(q[0], q[1]);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); editZoom(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  window.addEventListener('resize', () => { if (edit.open) { editClampView(); editMapDraw(); } });
}

/* ---- the side panel */
function editUi() {
  if (!edit.d) return; const d = edit.d, n = d.gates.length, g = d.gates[edit.sel], S = editS(), show = (id, v) => { $(id).hidden = !v; };
  $('ed-niv').textContent = EDIT.NIV[world.cityId] || world.cityId;
  if (document.activeElement !== $('ed-nom')) $('ed-nom').value = d.nom || '';
  $('ed-sum').textContent = n ? `${n} porte${n > 1 ? 's' : ''} sur ${circMax()} · ${editFmtKm(editKm())} · ${d.sol ? 'en trottinette' : 'en drone'}${d.remix ? ' · remix' : ''}${d.pubId ? ' · publié' : ''}`
    : 'Aucune porte. « Voler et poser » : en vol, X pose une porte là où vous êtes ; ou « Ajouter sur la carte » puis touchez la carte.';
  show('ed-sel', !!g);
  if (g) {
    $('ed-sel-n').textContent = `${edit.sel + 1} / ${n}`; if (document.activeElement !== $('ed-lab')) $('ed-lab').value = g.label || '';
    const gr = editGround(g.x, g.z, NaN), r = g.r || editR0(d);
    $('ed-sel-info').textContent = `${Number.isFinite(gr) ? 'à ' + Math.round((g.y - gr) * S) + ' m du sol' : 'quartier non chargé'} · ${Math.round(2 * r * S * 10) / 10} m de large · cap ${Math.round(((-g.yaw / DEG) % 360 + 540) % 360)}°`;
    $('ed-sm').disabled = r <= EDIT.RMIN + 0.001; $('ed-bg').disabled = r >= EDIT.RMAX - 0.001; $('ed-up').disabled = $('ed-dn').disabled = !!d.sol;
  }
  $('ed-add').setAttribute('aria-pressed', String(edit.mode === 'ajout')); $('ed-dep').setAttribute('aria-pressed', String(edit.mode === 'depart'));
  $('ed-undo').disabled = !edit.undo.length; $('ed-redo').disabled = !edit.redo.length;
  $('ed-test').disabled = n < CIRC.MIN; $('ed-ia').disabled = n < CIRC.MIN || !!edit.aiGen; $('ed-publish').disabled = n < CIRC.MIN;
  const best = n >= CIRC.MIN ? circBest(editCirc(d)) : 0;
  $('ed-test').textContent = best ? `Tester (record ${fmt(best)})` : 'Tester';
  const A = edit.ai; show('ed-ai', !!A || !!edit.aiGen); if (A || edit.aiGen) { $('ed-ai').textContent = edit.aiGen ? edit.aiTxt || 'L\'IA essaie le parcours…' : A.txt; $('ed-ai').className = A && !edit.aiGen ? 'ed-ai-' + A.status : ''; }
  $('ed-fly').textContent = edit.from === 'vol' && edit.on ? 'Reprendre le vol' : n ? 'Voler et poser des portes' : 'Voler et poser la première porte';
}
function editBar() {                                                                 // in flight: what the editor does with the keys, and its buttons for fingers
  const B = $('ed-bar'), on = edit.on && game.state === 'play' && !edit.open && freeRoam(); B.hidden = !on;
  const back = $('ed-back'); back.hidden = !((edit.on || edit.test) && game.state === 'paused' && !edit.open);
  if (!on) return; const d = edit.d, n = d.gates.length, k = edit.held >= 0 ? edit.held : edit.sel, near = edit.held < 0 && editNearest() >= 0;
  const t = edit.held >= 0 ? `Porte ${edit.held + 1} en main · H la pose` : near ? `Porte ${k + 1}${d.gates[k] && d.gates[k].label ? ' · ' + d.gates[k].label : ''} · H la prend · Suppr l'efface` : `${n}/${circMax()} portes · X en pose une ici`;
  if ($('ed-bar-t').textContent !== t) $('ed-bar-t').textContent = t;
  $('ed-b-grab').textContent = edit.held >= 0 ? 'Poser' : 'Prendre'; $('ed-b-grab').disabled = edit.held < 0 && !near; $('ed-b-del').disabled = !near && edit.held < 0;
  $('ed-b-test').disabled = n < CIRC.MIN;
}

/* ---- leaving for the air, testing, coming back */
async function editWaitDepart() { for (let i = 0; i < 600 && depart.busy; i++) await new Promise((r) => setTimeout(r, 50)); }
async function editFly() {
  if (!edit.d || !circOk()) return; const resume = edit.from === 'vol' && game.state === 'paused';
  editMapClose(true); edit.held = -1;
  if (circIsOn()) circOff(); if (!freeRoam()) setPlay('libre', true); edit.on = true; edit.dirty = true;
  if (resume || game.state === 'paused') { resumeGame(); return; }
  const d = edit.d, g = d.gates[edit.sel] || d.gates[d.gates.length - 1], pt = g ? { x: g.x + Math.sin(g.yaw) * 3, z: g.z + Math.cos(g.yaw) * 3 } : d.spawn ? { x: d.spawn[0], z: d.spawn[1] } : null;
  if (pt && departIn(pt.x, pt.z)) await departApply(pt); await editWaitDepart();
  startGame(); showBanner('Éditeur', 'X pose une porte · H prend la plus proche · Y : la carte', 2.6);
}
async function editTest() {
  const d = edit.d; if (!d || d.gates.length < CIRC.MIN) { editInfo('Il faut au moins deux portes pour tester'); return; }
  if (game.state === 'play') openMenu('pause'); editMapClose(true); edit.held = -1; await editWaitDepart();
  const c = editCirc(d); c.test = true; edit.test = { c }; edit.on = false; circRun(c);
  await editWaitDepart(); if (!circIsOn() || circ.cur !== c) { edit.test = null; editMapOpen(); editInfo('Le test n\'a pas pu partir'); return; }
  startGame(); showBanner(`Test · ${d.nom || 'votre parcours'}`, `${d.gates.length} portes · le chrono part au décollage · Échap : retour à l'éditeur`, 2.8);
}
function editTestBack(msg) {                                                         // the end of a test, or the editor asked from its pause
  edit.test = null; if (circIsOn()) circOff(); if (!freeRoam()) setPlay('libre', true); edit.on = true; edit.from = 'menu';
  recClear(); resetRun(); openMenu('menu'); departSync();
  editMapOpen(); if (msg) editInfo(msg);
}
function editBackFromPause() { if (edit.test) editTestBack('Test interrompu'); else editMapOpen(); }

/* ---- the AI check: the rivals' autopilot over the course, simulated, nothing drawn */
function editAiKey(d = edit.d) { return d && d.gates.length >= CIRC.MIN ? circHash(editCirc(d)) + (d.spawn ? '-' + d.spawn.join('_') : '') + '-' + d.gates.map((g) => g.r || 0).join('_') : ''; }
function editAiKept() { const k = editAiKey(); if (!k) return null; try { const a = JSON.parse(store.get('tarpin-editeur-ia-' + world.cityId + '-' + k) || 'null'); return a && a.txt ? a : null; } catch { return null; } }
function editIaRoute(d) {                                                            // iaBuildRoute (41-ia.js) for a course that is not the one being played
  const s = editStartPt(d), sy = editGround(s.x, s.z, d.gates[0].y - 1), pts = [new V3(s.x, sy + 0.6, s.z)], gateK = [];
  const gates = d.gates.map((g) => ({ pos: new V3(g.x, g.y, g.z), n: new V3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), r: g.r || CIRC.R_AIR }));
  for (const g of gates) {
    const prev = pts[pts.length - 1], t = g.n.clone(); if (t.dot(_iaV.copy(g.pos).sub(prev)) < 0) t.negate();
    const c = iaSpot(g, t), pre = c.clone().addScaledVector(t, -0.7), post = c.clone().addScaledVector(t, 0.7), useP = iaFree(pre, c, 0.15) && prev.distanceTo(c) > 1.2;
    pts.push(...iaLeg(prev, useP ? pre : c)); if (useP) pts.push(c); gateK.push(pts.length - 1); if (iaFree(c, post, 0.15)) pts.push(post);
  }
  for (let i = pts.length - 1; i > 0; i--) if (pts[i].distanceTo(pts[i - 1]) < 0.05) { pts.splice(i, 1); for (let k = 0; k < gateK.length; k++) if (gateK[k] >= i) gateK[k]--; }
  const n = pts.length, sArr = new Float32Array(n), dir = [], len = new Float32Array(n), th = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) { const v = pts[i + 1].clone().sub(pts[i]); len[i] = v.length(); dir.push(v.multiplyScalar(1 / Math.max(1e-6, len[i]))); sArr[i + 1] = sArr[i] + len[i]; }
  dir.push(dir[n - 2] ? dir[n - 2].clone() : new V3(0, 0, -1)); for (let i = 1; i < n - 1; i++) th[i] = Math.acos(clamp(dir[i - 1].dot(dir[i]), -1, 1));
  return { pts, s: sArr, dir, len, th, n, gateK, gates, gt: gateK.map((k) => (k > 0 ? dir[k - 1] : dir[k]).clone()), total: sArr[n - 1] };
}
function* editAiGen(d) {
  const N = d.gates.length, far = d.gates.map((g, i) => (editHere(g.x, g.z) ? -1 : i)).filter((i) => i >= 0); let R; yield;
  try { R = editIaRoute(d); } catch (e) { console.error(e); return { status: 'ko', txt: 'L\'IA n\'a pas pu tracer de route sur ce parcours.', flags: [] }; }
  const runs = [], lvls = ['fort', 'moyen']; let tries = 0;
  for (const lv of lvls) {
    const L = IA.LVL[lv], sets = lv === 'fort' ? [IA.DEF, [0.7, 0.18, 1.1, 5, 3, 0.85], [0.5, 0.14, 1.3, 4, 3.6, 0.75], [0.9, 0.2, 0.9, 7, 3.2, 0.95]] : [IA.DEF, [0.6, 0.15, 1.3, 4, 3.4, 0.7]];
    for (const p of sets) {
      const { b, limit } = iaLap(R, p, L), fails = new Array(N).fill(0); let cr = 0, n = 0; tries++;
      while (b.state !== 'done' && b.t < limit) { iaStep(b, R, STEP); if (b.crashes > cr) { cr = b.crashes; fails[Math.min(N - 1, b.next)]++; if (fails[Math.min(N - 1, b.next)] > 5) break; } if (++n % 400 === 0) { edit.aiTxt = `L'IA essaie le parcours (niveau ${L.fr}) : essai ${tries}, porte ${Math.min(N, b.next + 1)}/${N}…`; yield; } }
      runs.push({ lv, done: b.state === 'done', t: b.time, next: b.next, crashes: b.crashes, fails });
    }
    if (runs.some((r) => r.done && r.lv === lv)) break;
  }
  const ok = runs.filter((r) => r.done).sort((a, b) => a.t - b.t + 6 * (a.crashes - b.crashes)), best = ok[0], cleanest = ok.slice().sort((a, b) => a.crashes - b.crashes || a.t - b.t)[0];
  const note = far.length ? ` Porte${far.length > 1 ? 's' : ''} ${far.map((i) => i + 1).join(', ')} hors du quartier chargé : vérifiée${far.length > 1 ? 's' : ''} sans leurs obstacles.` : '';
  if (best) {
    const flags = cleanest.fails.map((f, i) => (f >= 2 ? i : -1)).filter((i) => i >= 0), lv = IA.LVL[best.lv].fr;
    return { status: flags.length ? 'mi' : 'ok', time: +best.t.toFixed(2), lvl: best.lv, flags,
      txt: `IA (niveau ${lv}) : parcours bouclé en ${fmt(best.t)}${best.crashes ? ` avec ${best.crashes} crash${best.crashes > 1 ? 's' : ''}` : ' sans un crash'} · temps de référence ${fmt(best.t)}.${flags.length ? ` Porte${flags.length > 1 ? 's' : ''} ${flags.map((i) => i + 1).join(', ')} difficile${flags.length > 1 ? 's' : ''} (en rouge) : l'IA s'y est plantée plusieurs fois.` : ''}${note}` };
  }
  const worst = runs.reduce((a, r) => (r.next > a.next ? r : a), runs[0]), stuck = Math.min(N - 1, worst.next), flags = [stuck, ...worst.fails.map((f, i) => (f >= 3 && i !== stuck ? i : -1)).filter((i) => i >= 0)];
  return { status: 'ko', flags, time: 0, txt: `L'IA n'a pas pu boucler ce parcours : elle bloque à la porte ${stuck + 1} (en rouge). Une porte dans un mur, trop serrée ou passée à l'envers ? Déplacez-la, tournez-la ou agrandissez-la.${note}` };
}
function editAiStart() {
  const d = edit.d; if (!d || d.gates.length < CIRC.MIN || edit.aiGen) return;
  if (d.sol) { edit.ai = { status: 'ko', flags: [], txt: 'Les rivaux IA sont des drones : pas de vérification pour un parcours au sol.' }; editUi(); return; }
  edit.aiKey = editAiKey(); edit.aiTxt = 'L\'IA prépare sa route…'; edit.aiGen = editAiGen(editCopy(d)); edit.ai = null; editUi();
}
function editAiTick() {
  if (!edit.aiGen) return; const t0 = performance.now(), budget = game.state === 'play' ? 3 : 14;
  try {
    while (performance.now() - t0 < budget) {
      const r = edit.aiGen.next(); if (!r.done) continue;
      edit.aiGen = null; const A = r.value; A.at = Date.now();
      if (edit.aiKey === editAiKey()) { edit.ai = A; store.set('tarpin-editeur-ia-' + world.cityId + '-' + edit.aiKey, JSON.stringify(A)); }
      edit.dirty = true; editUi(); editMapDraw(); if (!edit.open && edit.on) toast(A.status === 'ko' ? 'L\'IA n\'a pas pu boucler le parcours : voir la carte (Y)' : 'L\'IA a bouclé le parcours en ' + fmt(A.time)); break;
    }
  } catch (e) { console.error(e); edit.aiGen = null; edit.ai = { status: 'ko', flags: [], txt: 'La vérification par l\'IA a échoué (' + e.message + ').' }; }
  if (edit.aiGen && edit.open && $('ed-ai').textContent !== edit.aiTxt) $('ed-ai').textContent = edit.aiTxt;
}

/* ---- publishing: to the community when a server answers, as a link always */
const editMiens = () => { try { const L = JSON.parse(store.get('tarpin-commu-miens') || '[]'); return Array.isArray(L) ? L : []; } catch { return []; } };
function editPubOpen() {
  const d = edit.d; if (!d || d.gates.length < CIRC.MIN) return; const B = $('ed-pubbox'); B.hidden = false; $('ed-pub-res').hidden = true; $('ed-pub-form').hidden = false;
  $('ed-pub-nom').value = d.nom || ''; $('ed-pub-pilote').value = (window.__tarpin && window.__tarpin.getState ? window.__tarpin.getState().pilotName : '') || '';
  $('ed-pub-niv').textContent = `${EDIT.NIV[world.cityId] || world.cityId} · ${d.gates.length} portes · ${editFmtKm(editKm())}`;
  const best = circBest(editCirc(d)); $('ed-pub-best').textContent = best ? `Votre temps à battre : ${fmt(best)}` : 'Bouclez-le une fois avec « Tester » : votre temps sera celui à battre.';
  $('ed-pub-go').disabled = !best; $('ed-pub-msg').textContent = ''; editPubWhat(); $('ed-pub-nom').focus?.();
}
function editPubWhat() { const p = $('ed-pub-pilote').value.trim(); $('ed-pub-what').textContent = `Seront publics : le nom du parcours, votre nom de pilote${p ? ' (« ' + p + ' »)' : ''}, les portes (place, sens, noms) et votre meilleur temps. Rien d'autre ne part de cet appareil.`; }
async function editShare(url, text, file) {
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
    try { const data = { title: MARQUE, text, url }; if (file && navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file]; await navigator.share(data); return 'partage'; } catch (e) { if (e && e.name === 'AbortError') return 'annule'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copie'; } catch { return 'rien'; }
}
async function editPublish(linkOnly) {
  const d = edit.d; if (!d || edit.busy) return; const nom = $('ed-pub-nom').value.trim().slice(0, EDIT.NOM), pilote = $('ed-pub-pilote').value.trim().slice(0, 24), msg = (t) => { $('ed-pub-msg').textContent = t; };
  if (!nom) { msg('Donnez un nom au parcours (40 signes au plus).'); $('ed-pub-nom').focus?.(); return; }
  if (!linkOnly && !pilote) { msg('Un nom de pilote, même un pseudo : il est affiché avec le parcours.'); $('ed-pub-pilote').focus?.(); return; }
  if (nom !== d.nom) { editSnap(); d.nom = nom; editSave(); }
  if (pilote && window.__tarpin && window.__tarpin.setPilotName) window.__tarpin.setPilotName(pilote);
  const c = editCirc(d), best = circBest(c), comm = editComm(); let res = null, statut = '';
  if (!linkOnly && best && comm && typeof comm.commPublish === 'function') {
    edit.busy = true; msg('Publication…'); $('ed-pub-go').disabled = true;
    const st = editStartPt(d), sizes = d.gates.some((g) => g.r) ? d.gates.map((g) => g.r || 0) : undefined;
    const payload = { niveau: world.cityId, nom, gates: d.gates.map((g) => [g.x, g.y, g.z, +g.yaw.toFixed(4), g.label || '']), spawn: [editQ(st.x), editQ(st.z)], km: editKm(), bestSec: +best.toFixed(2) };
    if (sizes) payload.sizes = sizes; if (d.sol) payload.sol = true; if (edit.ai && edit.ai.time && edit.ai.status !== 'ko') payload.iaSec = edit.ai.time; if (d.remix) payload.remixDe = d.remix; if (d.pubId) payload.remplace = d.pubId;
    try { res = await comm.commPublish(payload); } catch (e) { res = { ok: false, reason: 'hors-ligne', message: e && e.message }; }
    edit.busy = false; $('ed-pub-go').disabled = false;
    if (res && res.ok && res.data && res.data.id != null) {
      d.pubId = String(res.data.id); statut = res.data.statut || res.data.status || ''; editSave(); c.id = d.pubId; succ('parcours-publie');
      const L = editMiens().filter((m) => m.id !== d.pubId); L.unshift({ id: d.pubId, slug: res.data.slug || '', nom, niveau: world.cityId, gates: d.gates.length, km: editKm(), created: new Date().toISOString(), statut }); store.set('tarpin-commu-miens', JSON.stringify(L.slice(0, 100)));
      window.dispatchEvent(new CustomEvent('tarpin:circuit-publie', { detail: { id: d.pubId, niveau: world.cityId } }));
    } else if (res && res.reason === 'refus') { msg('Publication refusée' + (res.message ? ' : ' + res.message : '.') + ' Le lien, lui, marche toujours.'); }
  }
  c.nom = nom; c.auteur = pilote; const { url } = circUrl(c); edit.pubLink = url;
  $('ed-pub-form').hidden = true; $('ed-pub-res').hidden = false; $('ed-pub-url').value = url;
  const online = res && res.ok, wait = online && /attente|pending/i.test(statut);
  $('ed-pub-rt').textContent = online ? (wait ? 'Ton parcours est en ligne par son lien ; il apparaîtra dans la liste après validation.' : 'Publié : il est dans « Circuits de la communauté », et son lien l\'ouvre directement.')
    : res && res.reason === 'refus' ? $('ed-pub-msg').textContent : linkOnly ? 'Le lien du parcours : qui l\'ouvre le court, avec votre temps à battre.' : 'Pas de serveur des parcours ici : votre parcours voyage par son lien, qui contient toutes ses portes. Envoyez-le à qui vous voulez.';
  editPreview(c, { auteur: pilote, best }).then((blob) => { if (!blob) return; const u = URL.createObjectURL(blob), im = $('ed-pub-img'); if (im.dataset.u) URL.revokeObjectURL(im.dataset.u); im.dataset.u = u; im.src = u; im.hidden = false; edit.pubBlob = blob; });
  editUi(); toast(online ? (wait ? 'Parcours envoyé : en attente de validation' : 'Parcours publié') : 'Lien du parcours prêt');
}
async function editPubShare() {
  const d = edit.d, url = edit.pubLink; if (!url) return; const best = circBest(editCirc(d));
  const text = `« ${d.nom} », un parcours de ${d.gates.length} portes à Marseille sur ${MARQUE}${best ? ' : ' + fmt(best) + ' à battre' : ''}.`;
  const file = edit.pubBlob ? new File([edit.pubBlob], 'tarpin-haut-parcours.png', { type: 'image/png' }) : null, r = await editShare(url, text, file);
  $('ed-pub-msg2').textContent = r === 'copie' ? 'Lien copié' : r === 'rien' ? 'Copiez le lien ci-dessus' : '';
}
/* the picture that goes with a shared course: the map under its line, its name, its author and its time to beat (1200 × 630) */
async function editPreview(c, o = {}) {
  try {
    const img = await editImg(), W = 1200, H = 630, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), B = editBox();
    const P = c.gates.map((q) => [q[0], q[2]]); const st = c.spawn ? { x: c.spawn[0], z: c.spawn[1] } : c.gates[0] ? { x: c.gates[0][0] + Math.sin(c.gates[0][3]) * CIRC.BACK, z: c.gates[0][2] + Math.cos(c.gates[0][3]) * CIRC.BACK } : null; if (st) P.unshift([st.x, st.z]);
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), mapH = H - 150, cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const k = Math.min(W / Math.max(50, (Math.max(...xs) - Math.min(...xs)) * 1.5), mapH / Math.max(50, (Math.max(...zs) - Math.min(...zs)) * 1.5), 30), X = (x) => (x - cx) * k + W / 2, Z = (z) => (z - cz) * k + mapH / 2;
    g.fillStyle = '#0b0e12'; g.fillRect(0, 0, W, H);
    if (img) { g.imageSmoothingQuality = 'high'; g.drawImage(img, X(B[0]), Z(B[1]), (B[2] - B[0]) * k, (B[3] - B[1]) * k); }
    g.fillStyle = 'rgba(8,14,20,.25)'; g.fillRect(0, 0, W, mapH);
    g.lineJoin = 'round'; g.lineCap = 'round'; for (const [col, lw] of [['rgba(8,14,20,.85)', 12], ['#ff9a4a', 5]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])))); g.stroke(); }
    c.gates.forEach((q, i) => { const px = X(q[0]), pz = Z(q[2]); g.fillStyle = i ? '#142736' : '#ff7a1a'; g.strokeStyle = '#f3efe4'; g.lineWidth = 3; g.beginPath(); g.arc(px, pz, 17, 0, 6.2832); g.fill(); g.stroke(); g.fillStyle = i ? '#f3efe4' : '#0b0e12'; g.font = '700 19px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), px, pz + 1); });
    if (st) { g.fillStyle = '#86dba8'; g.strokeStyle = '#0b0e12'; g.lineWidth = 3; const px = X(st.x), pz = Z(st.z); g.beginPath(); g.moveTo(px, pz - 16); g.lineTo(px + 14, pz + 10); g.lineTo(px - 14, pz + 10); g.closePath(); g.fill(); g.stroke(); }
    g.fillStyle = '#0c1822'; g.fillRect(0, mapH, W, 150); g.fillStyle = '#ff7a1a'; g.fillRect(0, mapH, W, 5);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f3efe4'; g.font = '800 54px "Big Shoulders Display", "Arial Narrow", sans-serif'; g.fillText((c.nom || 'Un parcours à Marseille').toUpperCase().slice(0, 40), 36, mapH + 66);
    const km = (() => { const d = { gates: c.gates.map((q) => ({ x: q[0], y: q[1], z: q[2], yaw: q[3] })), spawn: c.spawn }; return editKm(d); })();
    g.fillStyle = '#9fb2bf'; g.font = '500 26px Barlow, sans-serif'; g.fillText(`${o.auteur ? 'par ' + o.auteur + ' · ' : ''}${c.gates.length} portes · ${editFmtKm(km)}${o.best ? ' · record ' + fmt(o.best) : ''}`, 36, mapH + 112);
    g.textAlign = 'right'; g.fillStyle = '#ff7a1a'; g.font = '800 34px "Big Shoulders Display", "Arial Narrow", sans-serif'; g.fillText('TARPIN HAUT', W - 36, mapH + 66); g.fillStyle = '#9fb2bf'; g.font = '500 20px Barlow, sans-serif'; g.fillText(SITE, W - 36, mapH + 108);
    return await new Promise((r) => cv.toBlob(r, 'image/png'));
  } catch (e) { console.error(e); return null; }
}

/* ---- opening the editor, from the menu, the pause, a link or the community screen */
function editFromComm(cc, remix) {                                                   // a circuit of the community (commGet / commList) as a draft or a raced circuit
  const gs = Array.isArray(cc.gates) ? cc.gates : [], sizes = Array.isArray(cc.sizes) ? cc.sizes : [];
  const gates = gs.filter((g) => Array.isArray(g) && g.length >= 4 && g.slice(0, 4).every((v) => Number.isFinite(+v))).map((g, i) => editQg({ x: +g[0], y: +g[1], z: +g[2], yaw: +g[3], label: typeof g[4] === 'string' ? g[4] : '', r: +sizes[i] || 0 }));
  const spawn = Array.isArray(cc.spawn) && cc.spawn.length === 2 && cc.spawn.every((v) => Number.isFinite(+v)) ? [+cc.spawn[0], +cc.spawn[1]] : null;
  return { niveau: cc.niveau || world.cityId, nom: remix ? ('Remix · ' + (cc.nom || '')).slice(0, EDIT.NOM) : (cc.nom || '').slice(0, EDIT.NOM), sol: !!cc.sol, gates, spawn, remix: remix ? String(cc.id || '') : '', pubId: remix ? '' : String(cc.id || ''), enc: '' };
}
async function editEnsureLevel(niv) {
  if (!CIRC.LEVELS.includes(niv)) niv = 'global';
  if (game.state === 'play') openMenu('pause');
  if (!world.city || world.monde || world.cityId !== niv) await setLevel(niv);
  return circOk() && world.cityId === niv;
}
async function editOpen(o = {}) {
  if (edit.test) edit.test = null;
  const niv = o.niveau || (o.circuit && o.circuit.niveau) || (world.city && !world.monde && CIRC.LEVELS.includes(world.cityId) ? world.cityId : LITE ? 'marseille' : 'global');
  if (!(await editEnsureLevel(niv))) { toast('L\'éditeur s\'ouvre sur un niveau de Marseille : celui-ci n\'a pas pu être chargé'); return false; }
  editLoad();
  if (o.circuit) {
    const nd = editFromComm(o.circuit, !!o.remix);
    if (nd.gates.length > circMax() && !o.remix) nd.gates.length = circMax();
    editSnap(); edit.d = nd; edit.sel = nd.gates.length ? 0 : -1; editSave();
    if (nd.gates.length > circMax()) editInfo(`Ce parcours a ${nd.gates.length} portes : au-delà de ${circMax()}, il se court mais ne se publie pas sans le Passe Pilote Pro`);
  }
  editMapOpen(); if (o.circuit) { editFitView(); editMapDraw(); editInfo(o.remix ? 'Copie du parcours : changez-le, puis publiez-le sous votre nom' : ''); }
  return true;
}
/* race a circuit of the community, as a circuit received by link (its record kept by circuit, the rivals free to join) */
async function editVoler(cc, o = {}) {
  let full = cc; const comm = editComm();
  if ((!Array.isArray(cc.gates) || !cc.gates.length) && comm && typeof comm.commGet === 'function' && cc.id != null) { try { const r = await comm.commGet(cc.id); full = r && r.ok ? r.data : r && r.gates ? r : cc; } catch { /* keep what we have */ } }
  const d = editFromComm(full, false); if (d.gates.length < CIRC.MIN) { toast('Ce parcours n\'a pas pu être ouvert'); return false; }
  const niv = CIRC.LEVELS.includes(full.niveau) ? full.niveau : 'global', c = editCirc(d); c.t = full.best && full.best.sec > 0 ? +full.best.sec : 0; if (full.auteur) c.auteur = String(full.auteur).slice(0, 24);
  store.set('drone-bureau-circuit-recu-' + niv, JSON.stringify({ c: circEnc(c), t: c.t, ...circExtraOf(c) }));
  if (typeof o.rivals === 'number' && typeof ia !== 'undefined') { ia.n = clamp(Math.round(o.rivals), 0, 3); store.set('drone-bureau-ia-n', String(ia.n)); }
  edit.on = false; edit.test = null; editMapClose(true); if (game.state === 'play') openMenu('pause');
  if (world.city && !world.monde && world.cityId === niv) { if (circIsOn()) circOff(); circSync(); if (circ.recu) circRun(circ.recu, true); await departSync(); }
  else { store.set('drone-bureau-circuit-ouvrir', niv); if (!(await editEnsureLevel(niv))) return false; }
  await editWaitDepart(); if (!circIsOn()) { toast('Ce parcours n\'a pas pu être ouvert'); return false; }
  if (game.state !== 'play') { recClear(); resetRun(); }
  if (o.startNow !== false) startGame();
  return true;
}

/* ---- every frame (its own loop: nothing to add to the game's) */
const editFinis = () => { try { const L = JSON.parse(store.get('tarpin-commu-finis') || '[]'); return Array.isArray(L) ? L : []; } catch { return []; } };
function editCourseId() { return circIsOn() && circ.cur && circ.cur.id ? 'c:' + circ.cur.id : null; }
function editLoop(now) {
  requestAnimationFrame(editLoop);
  try {
    const st = game.state, kind = game.menuKind;
    if (edit.on && (!circOk() || (!freeRoam() && !edit.test))) { edit.on = false; edit.held = -1; }
    if (edit.d && edit.d.niveau !== world.cityId && world.city) { edit.d = null; edit.on = false; if (edit.open) editMapClose(true); }
    if (st === 'finished' && edit.lastState !== 'finished' && kind === 'finished' && circIsOn()) {          // a course of one's own or of the community just finished
      const cid = editCourseId(); if (cid) { const L = editFinis(); if (!L.includes(circ.cur.id)) { L.push(circ.cur.id); store.set('tarpin-commu-finis', JSON.stringify(L.slice(-500))); }
        window.dispatchEvent(new CustomEvent('tarpin:circuit-fini', { detail: { courseId: cid, id: circ.cur.id, sec: +game.time.toFixed(2), splits: game.splits.map((v) => +v.toFixed(2)), crashes: game.crashes, gates: world.gates.length, record: !!game.record } })); }
      if (edit.test && circ.cur === edit.test.c) { const t = game.time, rec = game.record, cr = game.crashes; setTimeout(() => editTestBack(`Test bouclé en ${fmt(t)}${rec ? ' · votre record' : ' · record ' + fmt(circBest(editCirc()))}${cr ? ` · ${cr} crash${cr > 1 ? 's' : ''}` : ''}. Vous pouvez le publier.`), 900); }
    }
    if (edit.test && !circIsOn() && st !== 'play') edit.test = null;
    edit.lastState = st; edit.lastKind = kind;
    if (edit.d && edit.dirty) editDraw3d(); if (edit.d) editFrame3d(now);
    else edit.group.visible = false;
    editBar(); editAiTick();
  } catch (e) { console.error(e); }
}
requestAnimationFrame(editLoop);

/* ---- keys: in flight while editing, and on the map screen. Typing a name is not flying. */
window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (edit.open) {
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!$('ed-pubbox').hidden) $('ed-pubbox').hidden = true; else if (edit.mode) { edit.mode = ''; editUi(); editMapDraw(); } else editMapClose(); return; }
    if (typing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.code === 'KeyZ') { e.preventDefault(); e.stopImmediatePropagation(); if (e.shiftKey) editRedo(); else editUndo(); return; }
    if (mod && e.code === 'KeyY') { e.preventDefault(); e.stopImmediatePropagation(); editRedo(); return; }
    if ((e.code === 'Delete' || e.code === 'Backspace') && edit.sel >= 0) { e.preventDefault(); e.stopImmediatePropagation(); editDel(); return; }
    if (e.code === 'KeyY' && !mod && edit.from === 'vol') { e.preventDefault(); e.stopImmediatePropagation(); editMapClose(); return; }
    e.stopImmediatePropagation(); return;                                             // the map screen keeps its keys from the craft
  }
  if (typing || !edit.on || game.state !== 'play' || !freeRoam() || e.repeat || e.altKey) return;
  const mod = e.metaKey || e.ctrlKey, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.code === 'KeyX' && !mod) { stop(); editDropHere(); }
  else if (e.code === 'KeyH' && !mod) { stop(); editGrab(); }
  else if (e.code === 'Delete' || e.code === 'Backspace') { stop(); const k = edit.held >= 0 ? edit.held : editNearest(); if (k >= 0) { edit.held = -1; editDel(k); } else editInfo('Approchez-vous d\'une porte pour l\'effacer'); }
  else if (mod && e.code === 'KeyZ') { stop(); edit.held = -1; if (e.shiftKey) editRedo(); else editUndo(); }
  else if (e.code === 'KeyY' && !mod) { stop(); editMapOpen(); }
}, true);
for (const id of ['ed-nom', 'ed-lab', 'ed-pub-nom', 'ed-pub-pilote', 'ed-pub-url']) $(id).addEventListener('keydown', (e) => { if (e.code !== 'Escape') e.stopPropagation(); });

/* ---- the wiring */
$('ed-nom').addEventListener('change', (e) => { const v = e.target.value.trim().slice(0, EDIT.NOM); if (v !== (edit.d.nom || '')) { editSnap(); edit.d.nom = v; editSave(); } });
$('ed-lab').addEventListener('change', (e) => editRename(edit.sel, e.target.value));
$('ed-lab').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { editRename(edit.sel, e.target.value); e.target.blur(); } });
$('ed-nom').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') e.target.blur(); });
$('ed-in').addEventListener('click', () => editZoom(1.5)); $('ed-out').addEventListener('click', () => editZoom(1 / 1.5)); $('ed-fit').addEventListener('click', () => { editFitView(); editMapDraw(); });
$('ed-add').addEventListener('click', () => { edit.mode = edit.mode === 'ajout' ? '' : 'ajout'; editUi(); editMapDraw(); editInfo(edit.mode ? 'Touchez la carte pour ajouter une porte après la porte choisie' : ''); });
$('ed-dep').addEventListener('click', () => { edit.mode = edit.mode === 'depart' ? '' : 'depart'; editUi(); editMapDraw(); editInfo(edit.mode ? 'Touchez la carte là où le parcours commence' : ''); });
$('ed-undo').addEventListener('click', editUndo); $('ed-redo').addEventListener('click', editRedo);
$('ed-l').addEventListener('click', () => editTurn(edit.sel, -EDIT.TURN)); $('ed-r').addEventListener('click', () => editTurn(edit.sel, EDIT.TURN));
$('ed-up').addEventListener('click', () => editRaise(edit.sel, 2)); $('ed-dn').addEventListener('click', () => editRaise(edit.sel, -2));
$('ed-sm').addEventListener('click', () => editSize(edit.sel, -1)); $('ed-bg').addEventListener('click', () => editSize(edit.sel, 1));
$('ed-ins').addEventListener('click', () => editInsert()); $('ed-del').addEventListener('click', () => editDel());
$('ed-fly').addEventListener('click', editFly); $('ed-test').addEventListener('click', editTest); $('ed-ia').addEventListener('click', editAiStart);
$('ed-publish').addEventListener('click', editPubOpen); $('ed-clear').addEventListener('click', editClear); $('ed-close').addEventListener('click', () => editMapClose());
$('ed-pub-pilote').addEventListener('input', editPubWhat);
$('ed-pub-go').addEventListener('click', () => editPublish(false)); $('ed-pub-link').addEventListener('click', () => editPublish(true)); $('ed-pub-cancel').addEventListener('click', () => { $('ed-pubbox').hidden = true; });
$('ed-pub-share').addEventListener('click', editPubShare); $('ed-pub-close').addEventListener('click', () => { $('ed-pubbox').hidden = true; });
$('ed-pub-dl').addEventListener('click', () => { if (!edit.pubBlob) return; const a = document.createElement('a'), u = URL.createObjectURL(edit.pubBlob); a.href = u; a.download = 'tarpin-haut-parcours.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); });
$('ed-b-drop').addEventListener('click', (e) => { e.currentTarget.blur(); editDropHere(); }); $('ed-b-grab').addEventListener('click', (e) => { e.currentTarget.blur(); editGrab(); });
$('ed-b-del').addEventListener('click', (e) => { e.currentTarget.blur(); const k = edit.held >= 0 ? edit.held : editNearest(); if (k >= 0) { edit.held = -1; editDel(k); } });
$('ed-b-map').addEventListener('click', (e) => { e.currentTarget.blur(); editMapOpen(); }); $('ed-b-test').addEventListener('click', (e) => { e.currentTarget.blur(); editTest(); });
$('ed-back').addEventListener('click', editBackFromPause);
$('circ-edit').addEventListener('click', () => editOpen());
$('btn-gate').addEventListener('click', (e) => { if (edit.on && game.state === 'play') { e.stopImmediatePropagation(); editDropHere(); } }, true);      // the « Porte » button of the flight drops into the editor's course

/* ---- for the home screen (src/Communaute.tsx): open the editor, race or remix a community circuit, its link and its picture */
if (window.__tarpin) {
  const T = window.__tarpin, gs = T.getState;
  T.getState = function () { const s = gs.call(this); s.courseId = editCourseId(); s.circuitNom = circIsOn() && circ.cur ? circ.cur.nom || '' : ''; s.editeur = edit.on || edit.open; return s; };
  T.editeur = {
    ouvrir: (o) => editOpen(o || {}),
    voler: (cc, o) => editVoler(cc, o || {}),
    remixer: (cc) => editOpen({ circuit: cc, remix: true }),
    lien(cc) { const d = editFromComm(cc, false), c = editCirc(d); c.t = cc.best && cc.best.sec > 0 ? +cc.best.sec : 0; if (cc.auteur) c.auteur = cc.auteur; const u = new URL(SHARE_BASE); u.search = ''; u.hash = ''; const e = circExtraOf(c), q = new URLSearchParams({ niveau: cc.niveau || 'global', circuit: circEnc(c) }); if (c.t) q.set('t', c.t.toFixed(2)); for (const [k, v] of Object.entries({ nom: e.nom, pn: e.pn && e.pn.join('|'), pr: e.pr && e.pr.join('_'), dep: e.dep && e.dep.join(','), c: e.id, par: e.auteur })) if (v) q.set(k, v); return u.toString() + '?' + q.toString().replace(/%2C/g, ','); },
    async apercu(cc) { if (!world.city || (cc.niveau && cc.niveau !== world.cityId)) return null; const d = editFromComm(cc, false), c = editCirc(d); const b = await editPreview(c, { auteur: cc.auteur, best: cc.best && cc.best.sec }); return b ? URL.createObjectURL(b) : null; },
    finis: editFinis,
    miens: editMiens,
    oublier(id) { store.set('tarpin-commu-miens', JSON.stringify(editMiens().filter((m) => m.id !== String(id)))); },
    max: () => circMax(),
    LEGAL: EDIT.LEGAL,
  };
}
if (navigator.webdriver) window.__ed = { edit, editToScreen, editOpen, editVoler, editLoad, editSave, editCirc, editAiStart, editPreview, editNearest, editKm, editStartPt };      // the tests (tools/tests/k58.py) reach the editor's state
