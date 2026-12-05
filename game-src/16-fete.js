/* ------------------------------------------------------------------ the Friche la Belle de Mai: a party on the roof terrace
   Where the summer evenings are held: a stage against the theatre building, on the east side of the roof, facing the terrace.
   A DJ, two walls of speakers, a crowd that moves on the beat, lamps and beams; the track loops and carries a kilometre,
   bass first: from afar only the thump comes through, the rest opens up on the way. */
const FETE = { x: 915, y: 1432, fx: -0.85, fy: -0.52, R: 250, bpm: 135, lead: 0.25, len: 128 * 60 / 135, url: 'levels/bb/friche.mp3' };   // metres in the level's frame (x east, y north); R in game units: one kilometre
const fete = { key: '', g: null, mats: null, pos: new V3(), uni: { uBeat: { value: 0 } }, buf: null, src: null, gain: null, lp: null, pan: null, loading: false, failed: false, t0: 0, lamps: [], beams: [], stacks: [], dj: null, said: -1e9, beat: 0 };
function buildFete() {
  const on = world.city && !world.monde && (world.cityId === 'bb' || world.cityId === 'global') && city.data && city.data.head.half >= 1650, key = on ? world.cityId : '';
  if (key === fete.key) return; if (key && dist.list && dist.cur !== 0) return; fete.key = key;                         // placed on the ground of the first district: wait until it is the active one
  if (fete.g) { disposeTree(fete.g); scene.remove(fete.g); fete.g = null; } feteStop(); fete.lamps.length = 0; fete.beams.length = 0; fete.stacks.length = 0; if (!key) return;
  const S = city.col.S, sx = FETE.x / S + city.off.x, sz = -FETE.y / S + city.off.z, y0 = citySurf(sx, sz), G_ = fete.g = new THREE.Group(), fl = Math.hypot(FETE.fx, FETE.fy), fx = FETE.fx / fl, fz = -FETE.fy / fl;
  fete.pos.set(sx, y0 + 0.4, sz); G_.position.set(sx, y0, sz); G_.rotation.y = Math.atan2(fx, fz); scene.add(G_);            // local +Z looks at the crowd
  const u = 1 / S, add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; G_.add(m); return m; };
  const black = flat(0x17181b, 0.7, 0.2), steel = flat(0x8c9399, 0.35, 0.8), deck = flat(0x2a2c31, 0.8);
  // stage: 8 m by 5 m, 80 cm high, under a truss
  add(new THREE.BoxGeometry(8 * u, 0.8 * u, 5 * u), deck, 0, 0.4 * u, 0);
  for (const sxn of [-1, 1]) for (const szn of [-1, 1]) add(new THREE.BoxGeometry(0.3 * u, 6.2 * u, 0.3 * u), steel, sxn * 4.2 * u, 3.1 * u, szn * 2.6 * u);
  for (const szn of [-1, 1]) add(new THREE.BoxGeometry(8.7 * u, 0.3 * u, 0.3 * u), steel, 0, 6.2 * u, szn * 2.6 * u); for (const sxn of [-1, 1]) add(new THREE.BoxGeometry(0.3 * u, 0.3 * u, 5.5 * u), steel, sxn * 4.2 * u, 6.2 * u, 0);
  const bc = newCanvas(1024, 512), bx = bc.getContext('2d'); bx.fillStyle = '#10131c'; bx.fillRect(0, 0, 1024, 512); bx.fillStyle = '#ffd23a'; bx.font = '900 150px system-ui, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText('LA FRICHE', 512, 200); bx.fillStyle = '#8fdcff'; bx.font = '700 64px system-ui, sans-serif'; bx.fillText('TOIT-TERRASSE · MARSEILLE', 512, 360);
  const banner = add(new THREE.PlaneGeometry(8 * u, 4 * u), new THREE.MeshStandardMaterial({ map: toTex(bc, true, false), emissive: 0xffffff, emissiveMap: toTex(bc, true, false), emissiveIntensity: 0.5, roughness: 0.9 }), 0, 3.4 * u, -2.5 * u, false);
  // the desk: two turntables and a mixer
  add(new THREE.BoxGeometry(3.2 * u, 1.0 * u, 0.9 * u), black, 0, 1.3 * u, 1.3 * u); for (const sxn of [-1, 1]) add(new THREE.CylinderGeometry(0.34 * u, 0.34 * u, 0.06 * u, 20), steel, sxn * 0.95 * u, 1.84 * u, 1.3 * u, false);
  add(new THREE.BoxGeometry(0.6 * u, 0.1 * u, 0.6 * u), flat(0x30343c, 0.5, 0.4), 0, 1.86 * u, 1.3 * u, false);
  // the DJ, behind it
  const dj = fete.dj = new THREE.Group(); dj.position.set(0, 0.8 * u, 0.55 * u); G_.add(dj); const skin = flat(0xc98d62, 0.75), tee = flat(0xf4f1ea, 0.6), jeans = flat(0x1c2b4a, 0.7);
  const part = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; dj.add(m); return m; };
  part(new THREE.BoxGeometry(0.5 * u, 0.85 * u, 0.28 * u), jeans, 0, 0.43 * u, 0); part(new THREE.BoxGeometry(0.56 * u, 0.66 * u, 0.3 * u), tee, 0, 1.18 * u, 0); part(new THREE.SphereGeometry(0.15 * u, 12, 10), skin, 0, 1.7 * u, 0);
  part(new THREE.TorusGeometry(0.16 * u, 0.03 * u, 6, 14, Math.PI), black, 0, 1.72 * u, 0).rotation.y = Math.PI / 2;      // headphones
  dj.arms = [-1, 1].map((sxn) => { const a = new THREE.Group(); a.position.set(sxn * 0.33 * u, 1.42 * u, 0.05 * u); dj.add(a); const m = new THREE.Mesh(new THREE.BoxGeometry(0.11 * u, 0.62 * u, 0.11 * u), skin); m.position.y = -0.28 * u; m.castShadow = true; a.add(m); return a; });
  // two walls of speakers
  const sc = newCanvas(256, 512), sx2 = sc.getContext('2d'); sx2.fillStyle = '#101113'; sx2.fillRect(0, 0, 256, 512); for (let r = 0; r < 4; r++) { const cy = 64 + r * 128; sx2.fillStyle = '#1d1f23'; sx2.fillRect(8, cy - 60, 240, 120); sx2.strokeStyle = '#3a3d44'; sx2.lineWidth = 3; sx2.strokeRect(8, cy - 60, 240, 120); for (const cx of [72, 184]) { const gr = sx2.createRadialGradient(cx, cy, 4, cx, cy, 50); gr.addColorStop(0, '#5a5e66'); gr.addColorStop(0.25, '#26282d'); gr.addColorStop(1, '#0c0d0f'); sx2.fillStyle = gr; sx2.beginPath(); sx2.arc(cx, cy, 50, 0, 6.2832); sx2.fill(); sx2.strokeStyle = '#4a4e56'; sx2.stroke(); } }
  const spk = new THREE.MeshStandardMaterial({ map: toTex(sc, true, false), roughness: 0.75, metalness: 0.1 });
  for (const sxn of [-1, 1]) { const st = add(new THREE.BoxGeometry(2.6 * u, 6.4 * u, 2.0 * u), [black, black, black, black, spk, black], sxn * 6.2 * u, 3.2 * u, 1.6 * u); fete.stacks.push(st); add(new THREE.BoxGeometry(3.0 * u, 1.4 * u, 2.2 * u), [black, black, black, black, spk, black], sxn * 6.2 * u, 0.7 * u, 3.8 * u); }
  // lamps on the truss and beams over the crowd
  const COLS = [0xff5fa8, 0x35b8ff, 0xffd23a, 0x7dff9b, 0xff7a3d, 0xb38bff];
  for (let i = 0; i < 8; i++) { const m = add(new THREE.SphereGeometry(0.22 * u, 10, 8), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: COLS[i % COLS.length], emissiveIntensity: 3 }), (-3.5 + i) * u, 5.95 * u, 2.6 * u, false); fete.lamps.push(m); }
  for (let i = 0; i < 4; i++) { const geo = new THREE.ConeGeometry(2.4 * u, 16 * u, 16, 1, true); geo.translate(0, -8 * u, 0); const piv = new THREE.Group(); piv.position.set((-3 + i * 2) * u, 6.0 * u, 2.6 * u); G_.add(piv); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COLS[(i * 2 + 1) % COLS.length], transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.userData.noAO = true; piv.add(m); fete.beams.push(piv); }
  // the crowd: a fan in front of the stage, denser near it, only where the roof is
  const P = []; let seed = 1305; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, ca = Math.cos(G_.rotation.y), sa = Math.sin(G_.rotation.y);
  for (let k = 0; k < 4000 && P.length < 460 * 3; k++) { const z = 3.4 * u + Math.pow(rnd(), 1.5) * 30 * u, x = (rnd() * 2 - 1) * (5 * u + z * 0.62), wx = sx + x * ca + z * sa, wz = sz - x * sa + z * ca;
    if (Math.abs(citySurf(wx, wz) - y0) > 0.12) continue; let ok = true; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - x) < 0.14 && Math.abs(P[i + 1] - z) < 0.14) { ok = false; break; } if (ok) P.push(x, z, citySurf(wx, wz) - y0); }
  const n = P.length / 3; if (n) {
    const body = new THREE.CapsuleGeometry(0.22 * u, 0.9 * u, 3, 8); body.translate(0, 0.72 * u, 0); const head = new THREE.SphereGeometry(0.15 * u, 8, 6); head.translate(0, 1.56 * u, 0); const arm = new THREE.BoxGeometry(0.1 * u, 0.7 * u, 0.1 * u); arm.translate(0, 1.75 * u, 0);
    const dance = (mat, amp) => { mat.onBeforeCompile = (sh) => { sh.uniforms.uBeat = fete.uni.uBeat; sh.vertexShader = 'uniform float uBeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  { float ph = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17), half_ = step(0.82, ph), b = uBeat * mix(1.0, 0.5, half_) + ph * 0.12; transformed.y += abs(sin(3.14159 * b)) * ${amp.toFixed(4)} * (0.6 + 0.8 * ph); transformed.x += sin(3.14159 * b + ph * 6.28) * 0.012 * transformed.y * 6.0; }`); }; mat.customProgramCacheKey = () => 'fete' + amp; return mat; };
    const mb = new THREE.InstancedMesh(body, dance(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 0.05), n), mh = new THREE.InstancedMesh(head, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.05), n), ma = new THREE.InstancedMesh(arm, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.085), n * 2);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1), c = new THREE.Color(), TEES = [0xf4f1ea, 0x2fa8e0, 0xffc629, 0xff5fa8, 0x1c2b4a, 0x7dff9b, 0xff7a3d, 0x15171a, 0xb38bff, 0xd9d4c8], SKIN = [0xc98d62, 0x8d5a3b, 0xe8c1a0, 0x6b4630, 0xd7a57e]; let na = 0;
    for (let i = 0; i < n; i++) { const x = P[i * 3], z = P[i * 3 + 1], h = 0.9 + rnd() * 0.2, yaw = Math.atan2(-x, -z) + (rnd() - 0.5) * 0.7; M.compose(_ta.set(x, P[i * 3 + 2], z), q.setFromEuler(e.set(0, yaw, 0)), one.set(h, h, h)); mb.setMatrixAt(i, M); mh.setMatrixAt(i, M); mb.setColorAt(i, c.set(TEES[(rnd() * TEES.length) | 0])); const sk = SKIN[(rnd() * SKIN.length) | 0]; mh.setColorAt(i, c.set(sk));
      if (rnd() < 0.42) for (const sd of [-1, 1]) { if (rnd() < 0.7) { M.compose(_ta.set(x + Math.cos(yaw) * sd * 0.24 * u * h, P[i * 3 + 2], z - Math.sin(yaw) * sd * 0.24 * u * h), q.setFromEuler(e.set(0, yaw, sd * -0.25)), one.set(h, h, h)); ma.setMatrixAt(na, M); ma.setColorAt(na, c.set(sk)); na++; } } }
    ma.count = na; for (const m of [mb, mh, ma]) { m.castShadow = true; m.frustumCulled = false; G_.add(m); } fete.n = n; fete.mats = [mb.material, mh.material, ma.material, deck];
  }
}
function feteStop(F = fete) { if (F.src) { try { F.src.stop(); } catch { /* not started */ } F.src.disconnect(); F.src = null; } }
/* Music that belongs to a place: a loop cut on the bar, fetched when its circle is entered. The level rises on the way in, and the sound
   opens up with it: from afar only the bass carries. M: url, R (reach, game units), lead and len (seconds), bpm; F keeps the state. */
function musicLoop(M, F, pos, d, playing, dt) {
  const A = audio.ctx;
  if (A && playing && d < M.R * 1.1 && !F.buf && !F.loading && !F.failed) { F.loading = true; fetch(M.url).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).then((b) => A.decodeAudioData(b)).then((buf) => { F.buf = buf; F.loading = false; }).catch(() => { F.failed = true; F.loading = false; }); }
  if (A && F.buf && !F.src && playing && d < M.R * 1.05) {
    if (!F.gain) { F.gain = A.createGain(); F.gain.gain.value = 0; F.lp = A.createBiquadFilter(); F.lp.type = 'lowpass'; F.lp.Q.value = 0.4; F.pan = A.createStereoPanner ? A.createStereoPanner() : null; F.lp.connect(F.pan || F.gain); if (F.pan) F.pan.connect(F.gain); F.gain.connect(audio.master); }
    const src = F.src = A.createBufferSource(); src.buffer = F.buf; src.loop = true; src.loopStart = M.lead; src.loopEnd = Math.min(F.buf.duration, M.lead + M.len); src.connect(F.lp); src.start(0, M.lead); F.t0 = A.currentTime;
  }
  if (F.src) {
    const g = clamp(1 - d / M.R, 0, 1), t = A.currentTime; F.gain.gain.setTargetAtTime(playing ? 0.95 * Math.pow(g, 1.7) : 0, t, 0.12); F.lp.frequency.setTargetAtTime(Math.min(20000, 220 * Math.pow(2, 6.6 * Math.pow(g, 0.8))), t, 0.1);
    if (F.pan) { _ta.subVectors(pos, camera.position).normalize(); _tb.set(1, 0, 0).applyQuaternion(camera.quaternion); F.pan.pan.setTargetAtTime(clamp(_ta.dot(_tb), -1, 1) * 0.75 * (1 - 0.5 * g), t, 0.1); }
    if (d > M.R * 1.3) feteStop(F);
    F.beat = ((t - F.t0) % M.len) * M.bpm / 60;
  } else F.beat = (F.beat || 0) + dt * M.bpm / 60;
}
/* A whole track that belongs to a place: streamed by the browser, never decoded in one piece (four and a half minutes would weigh 100 MB).
   Same ear as musicLoop: the level rises on the way in, from afar only the bass carries. M: url, R (reach, game units), vol; F.mus keeps the state.
   on: the place is playing (a match night, a concert); returns the position in the track (seconds), or -1 while nothing sounds. */
function musicStream(M, F, pos, d, on, playing) {
  const A = audio.ctx; let S = F.mus; if (!A) return -1;
  const want = on && playing && d < M.R * 1.05;
  if (!S) { if (!want) return -1;
    const el = new Audio(); el.loop = true; el.preload = 'auto'; if (ASSETS_BASE) el.crossOrigin = 'anonymous'; el.src = assetUrl(M.url);
    const lp = A.createBiquadFilter(), pan = A.createStereoPanner ? A.createStereoPanner() : null, gain = A.createGain(); lp.type = 'lowpass'; lp.Q.value = 0.4; gain.gain.value = 0;
    A.createMediaElementSource(el).connect(lp); lp.connect(pan || gain); if (pan) pan.connect(gain); gain.connect(audio.master || A.destination);
    S = F.mus = { el, lp, pan, gain, busy: false, failed: false, want: false }; el.addEventListener('error', () => { S.failed = true; });
    const again = () => { if (S.want && S.el.paused && !S.busy && !S.failed) S.el.play().catch(() => { /* still refused: the next gesture tries again */ }); };       // a browser that refuses to start sound outside a gesture: the next key or touch starts it
    window.addEventListener('pointerdown', again); window.addEventListener('keydown', again); }
  S.want = want; if (S.failed) return -1;
  if (want && S.el.paused && !S.busy) { S.busy = true; S.el.play().then(() => { S.busy = false; if (!S.want) S.el.pause(); }, () => { S.busy = false; }); }
  if (!S.el.paused && !S.busy && (!on || !playing || d > M.R * 1.3)) S.el.pause();
  const g = on ? clamp(1 - d / M.R, 0, 1) : 0, t = A.currentTime; S.gain.gain.setTargetAtTime(playing ? (M.vol || 0.9) * Math.pow(g, 1.5) : 0, t, 0.15); S.lp.frequency.setTargetAtTime(Math.min(20000, 220 * Math.pow(2, 6.6 * Math.pow(g, 0.8))), t, 0.1);
  if (S.pan) { _ta.subVectors(pos, camera.position).normalize(); _tb.set(1, 0, 0).applyQuaternion(camera.quaternion); S.pan.pan.setTargetAtTime(clamp(_ta.dot(_tb), -1, 1) * 0.6 * (1 - 0.6 * g), t, 0.1); }
  return S.el.paused ? -1 : S.el.currentTime;
}
function musicStreamQuiet(F) { const S = F.mus, A = audio.ctx; if (!S) return; S.want = false; if (!S.el.paused && !S.busy) S.el.pause(); if (A) S.gain.gain.setTargetAtTime(0, A.currentTime, 0.1); }
function updateFete(dt) {
  buildFete(); const F = fete; if (!F.key) return;
  const d = camera.position.distanceTo(F.pos), near = d < 150, playing = game.state === 'play' || game.state === 'replay'; F.g.visible = near;
  musicLoop(FETE, F, F.pos, d, playing, dt);
  F.uni.uBeat.value = F.beat;
  if (!near) return;
  const k = 1 - (F.beat % 1), kick = k * k, bar = Math.floor(F.beat / 4);                       // a flash on each beat that dies before the next
  F.lamps.forEach((m, i) => { m.material.emissiveIntensity = ((i + bar) % 2 ? 1.2 : 2.2) + 7 * kick * ((i + Math.floor(F.beat)) % 2); });
  F.beams.forEach((p, i) => { p.rotation.z = Math.sin(F.beat * 0.39 + i * 1.7) * 0.7; p.rotation.x = 0.55 + Math.sin(F.beat * 0.23 + i) * 0.35; p.children[0].material.opacity = (amb.id && AMBIANCES[amb.id] && AMBIANCES[amb.id].night ? 0.2 : 0.06) + 0.06 * kick; });
  F.stacks.forEach((m) => { const s = 1 + 0.035 * kick; m.scale.set(s, 1, s); });
  if (F.mats) { const night = amb.uni.uNight.value, wash = [0xff5fa8, 0x35b8ff, 0xffd23a, 0x7dff9b, 0xff7a3d, 0xb38bff][((bar >> 1) % 6 + 6) % 6]; for (const m of F.mats) { m.emissive.setHex(wash); m.emissiveIntensity = night * (0.1 + 0.22 * kick); } }      // after dark the stage lights wash over the crowd, a colour every two bars
  if (F.dj) { F.dj.position.y = 0.8 / city.col.S + Math.abs(Math.sin(Math.PI * F.beat)) * 0.012; F.dj.arms[0].rotation.x = -1.1 + Math.sin(F.beat * Math.PI * 0.5) * 0.25; F.dj.arms[1].rotation.x = (bar % 4 === 3 ? -2.7 : -1.1) + Math.sin(F.beat * Math.PI) * 0.2; }
  if (playing && d < 60 && performance.now() - F.said > 120000) { F.said = performance.now(); showBanner('La Friche', 'Sur le toit : Mad Rey, « Double Jeu »', 3.2); }
}

/* ------------------------------------------------------------------ the bonfire of La Plaine
   In the middle of place Jean-Jaurès: a pyre the height of a house under fifteen metres of flame. A shell fired into it sets off
   the fireworks: rockets leave the fire straight up and burst over the square, a finale closes the show. */
const FEU = { x: 649, y: -264, R: 3.4, H: 15 }, FEU_M = { url: 'levels/bb/plaine.mp3', R: 125, lead: 0.25, len: 96 * 60 / 180, bpm: 180 };   // its own track, heard 500 m around                                    // metres in the level's frame; R: radius of the pyre, H: height of the flames
const feu = { key: '', g: null, buf: null, src: null, gain: null, lp: null, pan: null, loading: false, failed: false, t0: 0, beat: 0, said: -1e9, pos: new V3(), uni: { uTime: amb.uni.uTime, uPower: { value: 1 } }, glow: null, show: 0, next: 0, finale: false, pts: null, n: 7000, head: 0, P: null, V: null, C: null, B: null, L: null, live: 0, rockets: [], crack: 0, cool: 0 };
function feuOn() { return world.city && !world.monde && (world.cityId === 'bb' || world.cityId === 'global') && city.data && city.data.head.half >= 1650; }
function buildFeu() {
  const key = feuOn() ? world.cityId : ''; if (key === feu.key) return; if (key && dist.list && dist.cur !== 0) return; feu.key = key;
  if (feu.g) { disposeTree(feu.g); scene.remove(feu.g); feu.g = null; } feteStop(feu); if (feu.pts) feu.pts.visible = false; feu.show = 0; feu.rockets.length = 0; feu.rings = null; feu.cmats = null; if (!key) return;
  const S = city.col.S, u = 1 / S, x = FEU.x / S + city.off.x, z = -FEU.y / S + city.off.z, y = world.groundAt(x, z), G_ = feu.g = new THREE.Group(); G_.position.set(x, y, z); feu.pos.set(x, y, z); scene.add(G_);
  // the pyre: logs leaning on each other, pallets at the foot
  const wood = [flat(0x3a2a1c, 0.95), flat(0x4a3524, 0.95), flat(0x2a1e15, 0.95)], n = 54, logs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16 * u, 0.24 * u, 1, 7), wood[0], n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(), c = new THREE.Color(); let seed = 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832 * 3 + rnd(), ring = i % 3, r0 = (FEU.R - ring * 0.7) * u * (0.85 + rnd() * 0.3), len = (7.5 - ring * 1.4 + rnd() * 1.5) * u, lean = Math.atan2(r0 * 0.92, len); _ta.set(Math.cos(a) * r0 * 0.5, len * 0.5 * Math.cos(lean), Math.sin(a) * r0 * 0.5); q.setFromEuler(e.set(0, -a, lean, 'YXZ')); M.compose(_ta, q, sc.set(1 + rnd() * 0.5, len, 1 + rnd() * 0.5)); logs.setMatrixAt(i, M); logs.setColorAt(i, c.setHex([0x6a4a30, 0x4a3524, 0x35261a][i % 3]).multiplyScalar(0.7 + rnd() * 0.5)); }
  logs.material = new THREE.MeshStandardMaterial({ roughness: 0.95 }); logs.castShadow = true; G_.add(logs);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832 + 0.3, m = new THREE.Mesh(new THREE.BoxGeometry(1.2 * u, 0.15 * u, 1.0 * u), wood[i % 3]); m.position.set(Math.cos(a) * (FEU.R + 0.5) * u, (0.1 + (i % 3) * 0.16) * u, Math.sin(a) * (FEU.R + 0.5) * u); m.rotation.set(rnd() * 0.3, a, rnd() * 0.3); m.castShadow = true; G_.add(m); }
  // the crowd (Marseille global): two rings that turn round the fire, one each way, arms in the air, and a loose crowd behind them that jumps on the beat
  if (world.cityId === 'global') { feu.uni.uBeat = feu.uni.uBeat || { value: 0 }; feu.rings = []; feu.cmats = [];
    const body = new THREE.CapsuleGeometry(0.22 * u, 0.9 * u, 3, 8); body.translate(0, 0.72 * u, 0); const head = new THREE.SphereGeometry(0.15 * u, 8, 6); head.translate(0, 1.56 * u, 0); const arm = new THREE.BoxGeometry(0.1 * u, 0.7 * u, 0.1 * u); arm.translate(0, 1.75 * u, 0);
    const dance = (mat, amp) => { mat.onBeforeCompile = (sh) => { sh.uniforms.uBeat = feu.uni.uBeat; sh.vertexShader = 'uniform float uBeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  { float ph = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17), b = uBeat * mix(0.5, 1.0, step(0.75, ph)) + ph * 0.3; transformed.y += abs(sin(3.14159 * b)) * ${amp.toFixed(4)} * (0.5 + 0.9 * ph); transformed.x += sin(3.14159 * b + ph * 6.28) * 0.012 * transformed.y * 6.0; }`); }; mat.customProgramCacheKey = () => 'feu' + amp; feu.cmats.push(mat); return mat; };      // most jump on every other beat (180 a minute is fast), a quarter on every one
    const TEES = [0x15171a, 0xf4f1ea, 0x2b2f38, 0xc8322a, 0x1f5fa8, 0xffc629, 0x2f6b3a, 0xb38bff, 0xff5fa8, 0x40454f], SKIN = [0xc98d62, 0x8d5a3b, 0xe8c1a0, 0x6b4630, 0xd7a57e], one = new V3(1, 1, 1);
    const people = (pts, parent, armsUp) => { const n = pts.length; if (!n) return; const mb = new THREE.InstancedMesh(body, dance(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 0.06), n), mh = new THREE.InstancedMesh(head, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.065), n), ma = new THREE.InstancedMesh(arm, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.1), n * 2); let na = 0;
      pts.forEach(([px, pz, py, yaw], i) => { const h = 0.9 + rnd() * 0.2; M.compose(_ta.set(px, py, pz), q.setFromEuler(e.set(0, yaw, 0)), one.set(h, h, h)); mb.setMatrixAt(i, M); mh.setMatrixAt(i, M); mb.setColorAt(i, c.set(TEES[(rnd() * TEES.length) | 0])); const sk = SKIN[(rnd() * SKIN.length) | 0]; mh.setColorAt(i, c.set(sk));
        for (const sd of [-1, 1]) if (rnd() < armsUp) { M.compose(_ta.set(px + Math.cos(yaw) * sd * 0.24 * u * h, py, pz - Math.sin(yaw) * sd * 0.24 * u * h), q.setFromEuler(e.set(0.15, yaw, sd * -0.3, 'YXZ')), one.set(h, h, h)); ma.setMatrixAt(na, M); ma.setColorAt(na, c.set(sk)); na++; } });
      ma.count = na; for (const m of [mb, mh, ma]) { m.castShadow = true; m.frustumCulled = false; parent.add(m); } };
    for (const [r, n, dir] of [[8.6, 30, 1], [11.4, 40, -1]]) { const g = new THREE.Group(), pts = []; G_.add(g); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, px = Math.cos(a) * r * u, pz = Math.sin(a) * r * u; pts.push([px, pz, 0, Math.atan2(-px, -pz)]); } people(pts, g, 0.85); feu.rings.push({ g, dir }); }
    const pts = [], cap = LITE ? 150 : 280; for (let k = 0; k < 6000 && pts.length < cap; k++) { const a = rnd() * 6.2832, r = (14.5 + Math.pow(rnd(), 1.6) * 22) * u, px = Math.cos(a) * r, pz = Math.sin(a) * r, g = world.groundAt(x + px, z + pz);
      if (Math.abs(g - y) > 0.3 || Math.abs(citySurf(x + px, z + pz) - g) > 0.02 || pointBlocked(x + px, g + 0.25, z + pz) || pts.some((p) => Math.abs(p[0] - px) < 0.16 && Math.abs(p[1] - pz) < 0.16)) continue; pts.push([px, pz, g - y, Math.atan2(-px, -pz) + (rnd() - 0.5) * 0.6]); }
    people(pts, G_, 0.45); feu.crowd = pts.length; }
  const core = new THREE.Mesh(new THREE.ConeGeometry(FEU.R * 0.8 * u, 5 * u, 12), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); core.position.y = 2.5 * u; G_.add(core);                         // embers at the heart
  // flames: three shells of noise, drawn over one another
  const fmat = (seedv, alpha) => new THREE.ShaderMaterial({ transparent: true, depthWrite: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,    // it writes depth where there is flame, so the haze takes it at its own distance
    uniforms: { uTime: feu.uni.uTime, uPower: feu.uni.uPower, uSeed: { value: seedv }, uAlpha: { value: alpha } },
    vertexShader: `uniform float uTime, uSeed, uPower; varying vec2 vUv; varying float vH;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vUv = uv; vH = uv.y; vec3 p = position; float w = 0.25 + vH * vH; float a = atan(p.z, p.x); p.x += (noise(vec2(a * 2.0 + uSeed, vH * 3.0 - uTime * 2.2)) - 0.5) * w * 1.3; p.z += (noise(vec2(a * 2.0 + uSeed + 9.0, vH * 3.0 - uTime * 2.0)) - 0.5) * w * 1.3; p.y *= 1.0 + 0.12 * sin(uTime * 7.0 + uSeed) + 0.35 * (uPower - 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uTime, uSeed, uAlpha, uPower; varying vec2 vUv; varying float vH;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 p = vec2(vUv.x * 7.0 + uSeed, vUv.y * 2.6 - uTime * 2.4); float n = noise(p) * 0.55 + noise(p * 2.3 + 4.0) * 0.3 + noise(p * 5.1 + 9.0) * 0.15; float th = 0.3 + vH * 0.52; float body = smoothstep(th - 0.1, th + 0.12, n) * smoothstep(0.0, 0.14, vH);        // tongues of flame, torn more and more towards the top; the foot stays open on the logs
        vec3 col = mix(vec3(0.9, 0.1, 0.01), vec3(1.0, 0.42, 0.05), smoothstep(0.95, 0.2, vH)); col = mix(col, vec3(1.0, 0.8, 0.35), smoothstep(0.4, 0.0, vH) * n * uAlpha); float al = body * (1.0 - smoothstep(0.7, 1.0, vH)) * uAlpha; if (al < 0.03) discard; gl_FragColor = vec4(col * al * (2.1 + 0.7 * (uPower - 1.0)), al); }` });
  for (const [r, h, s_, al] of [[FEU.R * 1.35, FEU.H, 1.0, 0.7], [FEU.R * 1.0, FEU.H * 0.84, 5.3, 0.85], [FEU.R * 0.6, FEU.H * 0.62, 11.7, 1.0]]) { const geo = new THREE.CylinderGeometry(r * 0.22 * u, r * u, h * u, 22, 16, true); geo.translate(0, h * u / 2, 0); const m = new THREE.Mesh(geo, fmat(s_, al)); m.position.y = 0.6 * u; m.userData.noAO = true; m.renderOrder = 6; m.frustumCulled = false; G_.add(m); }
  // sparks carried up by the heat: all on the graphics card
  const ns = 260, sp = new Float32Array(ns * 3), sd = new Float32Array(ns); for (let i = 0; i < ns; i++) { sd[i] = rnd(); sp[i * 3] = (rnd() - 0.5) * FEU.R * u; sp[i * 3 + 2] = (rnd() - 0.5) * FEU.R * u; } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: feu.uni.uTime, uPower: feu.uni.uPower, uH: { value: FEU.H * 1.7 * u } },
    vertexShader: `attribute float aSeed; uniform float uTime, uH, uPower; varying float vK; void main() { float t = fract(uTime * (0.16 + aSeed * 0.14) + aSeed * 7.0); vK = 1.0 - t; vec3 p = position; p.y = t * uH * (0.6 + 0.4 * aSeed) * uPower; float a = uTime * (1.0 + aSeed) + aSeed * 40.0; p.x += sin(a) * t * 0.5 + sin(a * 2.7) * 0.08; p.z += cos(a * 1.3) * t * 0.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (2.0 + 5.0 * aSeed) * vK * 60.0 / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vK; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d)) * vK; gl_FragColor = vec4(vec3(1.0, 0.55 + 0.3 * vK, 0.15) * a * 1.8, a); }` })); sparks.frustumCulled = false; sparks.renderOrder = 6; sparks.userData.noAO = true; G_.add(sparks);
  // the light it throws on the square
  const gc = newCanvas(128), gx = gc.getContext('2d'), gr = gx.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,170,70,0.9)'); gr.addColorStop(0.35, 'rgba(255,120,40,0.35)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 128, 128);
  const glow = feu.glow = new THREE.Mesh(new THREE.PlaneGeometry(44 * u, 44 * u), new THREE.MeshBasicMaterial({ map: toTex(gc, true, false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, fog: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; glow.userData.noAO = true; glow.renderOrder = 4; G_.add(glow);
}
function feuStar(x, y, z, vx, vy, vz, life, r, g, b, kind = 0) { const F = feu, i = F.head; F.head = (F.head + 1) % F.n; F.P[i * 3] = x; F.P[i * 3 + 1] = y; F.P[i * 3 + 2] = z; F.V[i * 3] = vx; F.V[i * 3 + 1] = vy; F.V[i * 3 + 2] = vz; F.B[i * 3] = r; F.B[i * 3 + 1] = g; F.B[i * 3 + 2] = b; F.L[i * 3] = life; F.L[i * 3 + 1] = life; F.L[i * 3 + 2] = kind; }
function feuBurst(p, big) {
  const PAL = [[1, 0.25, 0.3], [0.3, 0.75, 1], [1, 0.82, 0.25], [0.45, 1, 0.55], [1, 0.45, 0.85], [1, 1, 1], [1, 0.55, 0.15], [0.7, 0.5, 1]], a = PAL[(Math.random() * PAL.length) | 0], b = PAL[(Math.random() * PAL.length) | 0], kind = (Math.random() * 4) | 0, n = big ? 360 : 210 + ((Math.random() * 80) | 0), sp = (big ? 15 : 8.5 + Math.random() * 4.5);
  for (let i = 0; i < n; i++) { let ux = rand(-1, 1), uy = rand(-1, 1), uz = rand(-1, 1); const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; let v = sp * (kind === 1 ? 1 : 0.55 + 0.45 * Math.random()); if (kind === 2) { uy *= 0.12; const l2 = Math.hypot(ux, uy, uz); ux /= l2; uy /= l2; uz /= l2; } const col = kind === 3 && i % 2 ? b : a;      // a ball, a shell, a ring, two colours
    feuStar(p.x, p.y, p.z, ux * v, uy * v + (kind === 0 ? 0.8 : 0), uz * v, (big ? 2.6 : 1.5 + Math.random() * 0.9) * (kind === 0 ? 1.25 : 1), col[0], col[1], col[2], kind === 0 ? 1 : 0); }
  for (let i = 0; i < 26; i++) feuStar(p.x, p.y, p.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.35, 1, 1, 0.9);
  const d = camera.position.distanceTo(p), near_ = clamp(1 - d / 220, 0, 1); if (near_ > 0) { thud(0.5 * near_ + 0.08, 0.5, 380, 'lowpass'); thud(0.22 * near_, 0.9, 5200, 'highpass'); } amb.flash = Math.max(amb.flash || 0, 0.3); if (d < 60) drone.shake = Math.max(drone.shake, 0.15);
}
function feuBlocks(p) {                                                              // is this point inside the pyre or its flames? (a cone: wide at the logs, thin at the top)
  const F = feu; if (!F.key || !world.city) return false; const S = city.col.S, k = (p.y - F.pos.y) * S / FEU.H; if (k < 0 || k > 0.9) return false;
  return Math.hypot(p.x - F.pos.x, p.z - F.pos.z) < (FEU.R * (1.15 - 0.8 * k) + 0.4) / S;
}
function feuHit(p) {                                                                 // called for every shell that goes off
  const F = feu; if (!F.key || F.show > 0 || F.cool > 0) return; const dx = p.x - F.pos.x, dz = p.z - F.pos.z, S = city.col.S; if (Math.hypot(dx, dz) > (FEU.R + 2.2) / S || p.y > F.pos.y + FEU.H / S || p.y < F.pos.y - 1) return;
  F.show = 11; F.next = 0.2; F.finale = false; showBanner('Ça pète sur la Plaine !', 'Feu d\'artifice', 3.2, 'good'); if (settings.combat) { cannon.score += 500; updateCombatHud(); }
}
function updateFeu(dt) {
  buildFeu(); const F = feu; if (!F.key) return;
  const d = camera.position.distanceTo(F.pos), S = city.col.S, playing = game.state === 'play' || game.state === 'replay'; F.g.visible = d < 260; F.cool = Math.max(0, F.cool - dt);
  musicLoop(FEU_M, F, F.pos, d, playing, dt); const kick = F.src ? Math.pow(1 - (F.beat % 1), 2) : 0;                // the flames take the beat of the track
  F.uni.uPower.value = damp(F.uni.uPower.value, (F.show > 0 ? 1.6 : 1) + 0.22 * kick, 12, dt);
  if (F.rings) { F.uni.uBeat.value = F.beat; for (const R of F.rings) R.g.rotation.y += R.dir * dt * 0.3; const fl = (0.16 + 0.07 * Math.sin(performance.now() * 0.021) + 0.14 * kick) * (0.35 + 0.65 * amb.uni.uNight.value) * F.uni.uPower.value; for (const m of F.cmats) { m.emissive.setHex(0xff5a14); m.emissiveIntensity = fl; } }      // the rings turn, the fire lights everyone
  if (playing && d < 50 && performance.now() - F.said > 120000) { F.said = performance.now(); showBanner('La Plaine', 'Autour du feu : Casual Gabberz, Paul Seul — « Amoureuse » (Von Bikräv remix)', 3.6); } if (F.glow) F.glow.material.opacity = (0.4 + 0.12 * Math.sin(performance.now() * 0.021) + 0.08 * Math.sin(performance.now() * 0.057)) * (amb.uni.uNight.value > 0.5 ? 1.6 : 0.8) * F.uni.uPower.value;
  if (playing && d < 28 && (F.crack -= dt) <= 0) { F.crack = 0.06 + Math.random() * 0.22; const k = 1 - d / 28; thud(0.05 * k + 0.02 * k * Math.random(), 0.05 + Math.random() * 0.08, 900 + Math.random() * 2600, 'bandpass'); if (Math.random() < 0.3) thud(0.07 * k, 0.5, 240, 'lowpass'); }   // crackle, and the roar underneath
  if (F.show <= 0 && !F.live) { if (F.pts) F.pts.visible = false; return; }
  if (!F.pts) { F.P = new Float32Array(F.n * 3); F.V = new Float32Array(F.n * 3); F.C = new Float32Array(F.n * 3); F.B = new Float32Array(F.n * 3); F.L = new Float32Array(F.n * 3); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(F.P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(F.C, 3));
    const c = newCanvas(32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    F.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.6, map: toTex(c, true, false), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false })); F.pts.frustumCulled = false; F.pts.renderOrder = 7; F.pts.userData.noAO = true; scene.add(F.pts); }
  F.pts.visible = true;
  if (F.show > 0) {                                                                // rockets leave the fire, straight up
    F.show -= dt; F.next -= dt; const launch = (big) => { const a = Math.random() * 6.2832, tilt = Math.random() * (big ? 0.16 : 0.09), v = big ? 27 + Math.random() * 5 : 19 + Math.random() * 7; F.rockets.push({ p: new V3(F.pos.x + rand(-0.4, 0.4), F.pos.y + 1.2, F.pos.z + rand(-0.4, 0.4)), v: new V3(Math.cos(a) * tilt * v, v, Math.sin(a) * tilt * v), t: (big ? 1.7 : 1.15) + Math.random() * 0.45, big }); if (d < 200) blip(520 + Math.random() * 300, 0.7, 'sine', 0.035 * clamp(1 - d / 200, 0, 1), 1500); };
    if (F.next <= 0 && F.show > 2.2) { launch(false); if (Math.random() < 0.35) launch(false); F.next = 0.28 + Math.random() * 0.5; }
    if (!F.finale && F.show <= 2.2) { F.finale = true; for (let i = 0; i < 9; i++) launch(true); }
    if (F.show <= 0) F.cool = 4;
  }
  for (let i = F.rockets.length - 1; i >= 0; i--) { const r = F.rockets[i]; r.v.y -= 5.5 * dt; r.p.addScaledVector(r.v, dt); r.t -= dt; feuStar(r.p.x, r.p.y, r.p.z, rand(-0.3, 0.3), rand(-1.5, -0.3), rand(-0.3, 0.3), 0.45, 1, 0.8, 0.45); if (r.t <= 0) { feuBurst(r.p, r.big); F.rockets.splice(i, 1); } }
  let live = 0; const P = F.P, V = F.V, C = F.C, B = F.B, L = F.L, drag = Math.exp(-1.5 * dt);
  for (let i = 0; i < F.n; i++) { const l = L[i * 3]; if (l <= 0) { if (C[i * 3] || C[i * 3 + 1] || C[i * 3 + 2]) C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; continue; } live++; const nl = l - dt; L[i * 3] = nl; const k = Math.max(0, nl / L[i * 3 + 1]), tw = L[i * 3 + 2] ? 0.55 + 0.45 * Math.sin(nl * 40 + i) : 1, f = Math.min(1, k * 2.2) * tw;       // the willow kind glitters as it falls
    V[i * 3] *= drag; V[i * 3 + 1] = V[i * 3 + 1] * drag - 1.7 * dt; V[i * 3 + 2] *= drag; P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt; C[i * 3] = B[i * 3] * f; C[i * 3 + 1] = B[i * 3 + 1] * f; C[i * 3 + 2] = B[i * 3 + 2] * f; }
  F.live = live; F.pts.geometry.attributes.position.needsUpdate = true; F.pts.geometry.attributes.color.needsUpdate = true;
}
