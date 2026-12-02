/* ------------------------------------------------------------------ place du Refuge, in the Panier: a rap concert in the open air
   The square is a small amphitheatre: a flat paved floor, and on its east side wide steps that climb to the rue du Refuge. The stage
   stands on the west side, its back to the shared garden, and plays to the steps. Four MCs and a DJ, two walls of speakers, lamps and
   beams, a crowd on the floor and up the steps that moves on the beat. The track is streamed whole (musicStream) and carries 400 m.
   Marseille global only (Marseille BB is kept as it was). */
const CONCERT = { x: -941, y: 66.5, fx: 0.96, fy: -0.278, R: 100, vol: 0.9, bpm: 103.89, first: 0.418, url: 'levels/global/concert.mp3' };   // metres in the level's frame (x east, y north); f: the way the stage faces; R in game units (400 m)
const concert = { key: '', g: null, pos: new V3(), mus: null, uni: { uBeat: { value: 0 } }, beat: 0, lamps: [], beams: [], stacks: [], mcs: [], dj: null, mats: null, said: -1e9, n: 0 };
function buildConcert() {
  const on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '', C = concert;
  if (key === C.key) return; if (key && dist.list && dist.cur !== 0) return;                       // built from the ground of the first district: wait until it is the active one
  C.key = key; if (C.g) { disposeTree(C.g); scene.remove(C.g); C.g = null; } musicStreamQuiet(C); C.lamps.length = 0; C.beams.length = 0; C.stacks.length = 0; C.mcs.length = 0; C.dj = null; C.mats = null; if (!key) return;
  const S = city.col.S, sx = CONCERT.x / S + city.off.x, sz = -CONCERT.y / S + city.off.z, y0 = cityGround(sx, sz), G_ = C.g = new THREE.Group(), fl = Math.hypot(CONCERT.fx, CONCERT.fy), fx = CONCERT.fx / fl, fz = -CONCERT.fy / fl;
  C.pos.set(sx, y0 + 0.5, sz); G_.position.set(sx, y0, sz); G_.rotation.y = Math.atan2(fx, fz); scene.add(G_);            // local +Z looks at the crowd
  const u = 1 / S, add = (geo, mat, x, y, z, cast = true, to = G_) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; };
  const black = flat(0x17181b, 0.7, 0.2), steel = flat(0x8c9399, 0.35, 0.8), deck = flat(0x24262b, 0.8), SH = 0.9;
  // the stage: 9 m by 5 m, 90 cm high, a black skirt, under a truss
  add(new THREE.BoxGeometry(9 * u, 0.12 * u, 5 * u), deck, 0, (SH - 0.06) * u, 0); add(new THREE.BoxGeometry(8.9 * u, (SH - 0.12) * u, 4.9 * u), black, 0, (SH - 0.12) / 2 * u, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.BoxGeometry(0.3 * u, 6.4 * u, 0.3 * u), steel, a * 4.7 * u, 3.2 * u, b * 2.6 * u);
  for (const b of [-1, 1]) add(new THREE.BoxGeometry(9.7 * u, 0.3 * u, 0.3 * u), steel, 0, 6.4 * u, b * 2.6 * u); for (const a of [-1, 1]) add(new THREE.BoxGeometry(0.3 * u, 0.3 * u, 5.5 * u), steel, a * 4.7 * u, 6.4 * u, 0);
  const bc = newCanvas(1024, 400), bx = bc.getContext('2d'); bx.fillStyle = '#0e1016'; bx.fillRect(0, 0, 1024, 400);
  for (let i = 0; i < 26; i++) { bx.fillStyle = ['#ff5a1f', '#ffd23a', '#2fa8e0', '#f4f1ea'][i % 4]; bx.globalAlpha = 0.16; bx.beginPath(); bx.moveTo(((i * 137) % 1024), 400); bx.lineTo(((i * 137) % 1024) + 60, 400); bx.lineTo(((i * 211) % 1024) + 30, 0); bx.fill(); } bx.globalAlpha = 1;
  bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.lineJoin = 'round'; bx.font = '900 150px "Big Shoulders Display", Impact, system-ui, sans-serif'; bx.lineWidth = 16; bx.strokeStyle = '#0e1016'; bx.strokeText('LE PANIER', 512, 150); bx.fillStyle = '#ffd23a'; bx.fillText('LE PANIER', 512, 150);
  bx.font = '700 60px "Big Shoulders Display", Impact, system-ui, sans-serif'; bx.fillStyle = '#ff7a1a'; bx.fillText('RAP LIVE · PLACE DU REFUGE', 512, 300);
  const bt = toTex(bc, true, false); add(new THREE.PlaneGeometry(9 * u, 3.5 * u), new THREE.MeshStandardMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.45, roughness: 0.9 }), 0, (SH + 2.5) * u, -2.5 * u, false);
  add(new THREE.BoxGeometry(9 * u, 3.6 * u, 0.06 * u), black, 0, (SH + 2.5) * u, -2.56 * u);
  // people on stage are built from the same few parts; +Z is the way they face
  const SKIN = [0xc98d62, 0x8d5a3b, 0xe8c1a0, 0x6b4630, 0xd7a57e], up = new V3(0, 1, 0);
  const limb = (g, a, b, r, mat) => { const A = new V3(...a).multiplyScalar(u), B = new V3(...b).multiplyScalar(u), d = B.clone().sub(A), L = d.length(), m = new THREE.Mesh(new THREE.BoxGeometry(r * 2 * u, L, r * 2 * u), mat); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); m.castShadow = true; g.add(m); return m; };
  const person = (x, z, top, pants, skinHex, hat) => { const p = new THREE.Group(), sk = flat(skinHex, 0.75), tp = flat(top, 0.7), pt = flat(pants, 0.75); p.position.set(x * u, SH * u, z * u); G_.add(p);
    add(new THREE.BoxGeometry(0.5 * u, 0.86 * u, 0.3 * u), pt, 0, 0.43 * u, 0, true, p); add(new THREE.BoxGeometry(0.62 * u, 0.7 * u, 0.34 * u), tp, 0, 1.2 * u, 0, true, p); add(new THREE.SphereGeometry(0.15 * u, 12, 10), sk, 0, 1.72 * u, 0, true, p);
    if (hat === 'cap') { add(new THREE.CylinderGeometry(0.155 * u, 0.16 * u, 0.1 * u, 14), tp, 0, 1.83 * u, 0, false, p); add(new THREE.BoxGeometry(0.2 * u, 0.025 * u, 0.16 * u), tp, 0, 1.79 * u, 0.2 * u, false, p); }
    else if (hat === 'hood') add(new THREE.SphereGeometry(0.19 * u, 12, 8, 0, 6.2832, 0, 1.9), tp, 0, 1.7 * u, -0.03 * u, false, p).rotation.x = -0.35;
    else if (hat === 'bob') { add(new THREE.CylinderGeometry(0.15 * u, 0.17 * u, 0.1 * u, 14), tp, 0, 1.84 * u, 0, false, p); add(new THREE.CylinderGeometry(0.24 * u, 0.25 * u, 0.02 * u, 16), tp, 0, 1.79 * u, 0, false, p); }
    return { p, sk, tp }; };
  const freeArm = (P, side) => { const a = new THREE.Group(); a.position.set(side * 0.36 * u, 1.5 * u, 0.02 * u); P.p.add(a); limb(a, [0, 0, 0], [0, -0.3, 0.02], 0.06, P.tp); limb(a, [0, -0.3, 0.02], [0, -0.6, 0.06], 0.05, P.sk); return a; };
  // the DJ and his desk, at the back
  add(new THREE.BoxGeometry(2.8 * u, 1.0 * u, 0.9 * u), black, 0, (SH + 0.5) * u, -1.3 * u); for (const a of [-1, 1]) add(new THREE.CylinderGeometry(0.32 * u, 0.32 * u, 0.05 * u, 20), steel, a * 0.85 * u, (SH + 1.03) * u, -1.3 * u, false); add(new THREE.BoxGeometry(0.5 * u, 0.08 * u, 0.5 * u), flat(0x30343c, 0.5, 0.4), 0, (SH + 1.04) * u, -1.3 * u, false);
  { const P = person(0, -2.0, 0x15171a, 0x1c2b4a, SKIN[1], 'cap'); P.arms = [freeArm(P, -1), freeArm(P, 1)]; add(new THREE.TorusGeometry(0.16 * u, 0.03 * u, 6, 14, Math.PI), black, 0, 1.74 * u, 0, false, P.p).rotation.y = Math.PI / 2; C.dj = P; }
  // four MCs at the front, each with a microphone at the mouth and a free hand that talks
  [[-2.7, 0.8, 0xf4f1ea, 0x2b2f38, SKIN[0], 'cap'], [-0.9, 1.3, 0x1f5fa8, 0x15171a, SKIN[3], 'bob'], [0.9, 1.1, 0xc8322a, 0x2b2f38, SKIN[4], 'hood'], [2.7, 0.7, 0x15171a, 0x40454f, SKIN[2], 'cap']].forEach(([x, z, top, pants, sk, hat], i) => {
    const P = person(x, z, top, pants, sk, hat), s = i % 2 ? -1 : 1;
    limb(P.p, [s * 0.36, 1.5, 0.02], [s * 0.4, 1.24, 0.2], 0.06, P.tp); limb(P.p, [s * 0.4, 1.24, 0.2], [s * 0.14, 1.58, 0.3], 0.05, P.sk);                 // the arm that holds the microphone
    limb(P.p, [s * 0.14, 1.5, 0.3], [s * 0.1, 1.66, 0.22], 0.03, black); add(new THREE.SphereGeometry(0.055 * u, 8, 6), steel, s * 0.09 * u, 1.68 * u, 0.2 * u, false, P.p);
    P.arm = freeArm(P, -s); P.x0 = x; P.z0 = z; P.i = i; C.mcs.push(P); });
  // monitors at the lip of the stage, two walls of speakers and their subs on the ground
  for (const x of [-3, -1, 1, 3]) add(new THREE.BoxGeometry(0.7 * u, 0.36 * u, 0.5 * u), black, x * u, (SH + 0.18) * u, 2.2 * u).rotation.x = -0.5;
  const sc = newCanvas(256, 512), s2 = sc.getContext('2d'); s2.fillStyle = '#101113'; s2.fillRect(0, 0, 256, 512); for (let r = 0; r < 4; r++) { const cy = 64 + r * 128; s2.fillStyle = '#1d1f23'; s2.fillRect(8, cy - 60, 240, 120); s2.strokeStyle = '#3a3d44'; s2.lineWidth = 3; s2.strokeRect(8, cy - 60, 240, 120); for (const cx of [72, 184]) { const gr = s2.createRadialGradient(cx, cy, 4, cx, cy, 50); gr.addColorStop(0, '#5a5e66'); gr.addColorStop(0.25, '#26282d'); gr.addColorStop(1, '#0c0d0f'); s2.fillStyle = gr; s2.beginPath(); s2.arc(cx, cy, 50, 0, 6.2832); s2.fill(); s2.strokeStyle = '#4a4e56'; s2.stroke(); } }
  const spk = new THREE.MeshStandardMaterial({ map: toTex(sc, true, false), roughness: 0.75, metalness: 0.1 });
  for (const a of [-1, 1]) { C.stacks.push(add(new THREE.BoxGeometry(2.2 * u, 5.2 * u, 1.8 * u), [black, black, black, black, spk, black], a * 6.1 * u, 2.6 * u, 1.4 * u)); add(new THREE.BoxGeometry(2.6 * u, 1.3 * u, 2.0 * u), [black, black, black, black, spk, black], a * 6.1 * u, 0.65 * u, 3.5 * u); }
  // lamps on the truss, beams over the crowd
  const COLS = [0xff5a1f, 0xffd23a, 0x2fa8e0, 0xff5fa8, 0x7dff9b, 0xf4f1ea];
  for (let i = 0; i < 9; i++) C.lamps.push(add(new THREE.SphereGeometry(0.22 * u, 10, 8), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: COLS[i % COLS.length], emissiveIntensity: 3 }), (-4 + i) * u, 6.15 * u, 2.6 * u, false));
  for (let i = 0; i < 4; i++) { const geo = new THREE.ConeGeometry(2.2 * u, 15 * u, 16, 1, true); geo.translate(0, -7.5 * u, 0); const piv = new THREE.Group(); piv.position.set((-3.3 + i * 2.2) * u, 6.2 * u, 2.6 * u); G_.add(piv); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COLS[(i * 2) % COLS.length], transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.userData.noAO = true; piv.add(m); C.beams.push(piv); }
  // the crowd: a fan in front of the stage, denser near it, on the floor of the square and up its steps, wherever the ground is open
  const P = []; let seed = 2013; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, ca = Math.cos(G_.rotation.y), sa = Math.sin(G_.rotation.y), cap = LITE ? 220 : 360;
  for (let k = 0; k < 9000 && P.length < cap * 3; k++) { const z = 3.6 * u + Math.pow(rnd(), 1.35) * 33 * u, x = (rnd() * 2 - 1) * (6 * u + z * 0.6), wx = sx + x * ca + z * sa, wz = sz - x * sa + z * ca, g = cityGround(wx, wz);
    if (Math.abs(citySurf(wx, wz) - g) > 0.02 || g - y0 < -0.3 || g - y0 > 1.4 || pointBlocked(wx, g + 0.25, wz)) continue; let ok = true; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - x) < 0.15 && Math.abs(P[i + 1] - z) < 0.15) { ok = false; break; } if (ok) P.push(x, z, g - y0); }
  const n = C.n = P.length / 3; if (n) {
    const body = new THREE.CapsuleGeometry(0.22 * u, 0.9 * u, 3, 8); body.translate(0, 0.72 * u, 0); const head = new THREE.SphereGeometry(0.15 * u, 8, 6); head.translate(0, 1.56 * u, 0); const arm = new THREE.BoxGeometry(0.1 * u, 0.7 * u, 0.1 * u); arm.translate(0, 1.75 * u, 0);
    const dance = (mat, amp) => { mat.onBeforeCompile = (sh) => { sh.uniforms.uBeat = C.uni.uBeat; sh.vertexShader = 'uniform float uBeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  { float ph = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17), b = uBeat + ph * 0.1; transformed.y += abs(sin(3.14159 * b)) * ${amp.toFixed(4)} * (0.5 + 0.9 * ph); transformed.z += sin(3.14159 * b) * 0.008 * transformed.y * 6.0; }`); }; mat.customProgramCacheKey = () => 'concert' + amp; return mat; };      // a nod and a bounce on every beat
    const mb = new THREE.InstancedMesh(body, dance(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 0.04), n), mh = new THREE.InstancedMesh(head, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.045), n), ma = new THREE.InstancedMesh(arm, dance(new THREE.MeshStandardMaterial({ roughness: 0.75 }), 0.09), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1), c = new THREE.Color(), TEES = [0xf4f1ea, 0x15171a, 0x2b2f38, 0x1f5fa8, 0xc8322a, 0x40454f, 0xffc629, 0x1c2b4a, 0xd9d4c8, 0x2f6b3a]; let na = 0;
    for (let i = 0; i < n; i++) { const x = P[i * 3], z = P[i * 3 + 1], h = 0.9 + rnd() * 0.2, yaw = Math.atan2(-x, -z) + (rnd() - 0.5) * 0.5; M.compose(_ta.set(x, P[i * 3 + 2], z), q.setFromEuler(e.set(0, yaw, 0)), one.set(h, h, h)); mb.setMatrixAt(i, M); mh.setMatrixAt(i, M); mb.setColorAt(i, c.set(TEES[(rnd() * TEES.length) | 0])); const sk = SKIN[(rnd() * SKIN.length) | 0]; mh.setColorAt(i, c.set(sk));
      if (rnd() < 0.5) { const sd = rnd() < 0.5 ? -1 : 1; M.compose(_ta.set(x + Math.cos(yaw) * sd * 0.24 * u * h, P[i * 3 + 2], z - Math.sin(yaw) * sd * 0.24 * u * h), q.setFromEuler(e.set(0.25, yaw, sd * -0.15, 'YXZ')), one.set(h, h, h)); ma.setMatrixAt(na, M); ma.setColorAt(na, c.set(sk)); na++; } }      // one hand in the air, for half of them
    ma.count = na; for (const m of [mb, mh, ma]) { m.castShadow = true; m.frustumCulled = false; G_.add(m); } C.mats = [mb.material, mh.material, ma.material, deck];
  }
}
function updateConcert(dt) {
  buildConcert(); const C = concert; if (!C.key || !C.g) return;
  const d = camera.position.distanceTo(C.pos), near = d < 150, playing = game.state === 'play' || game.state === 'replay', u = 1 / city.col.S; C.g.visible = near;
  const t = musicStream(CONCERT, C, C.pos, d, true, playing); C.beat = t >= 0 ? (t - CONCERT.first) * CONCERT.bpm / 60 : C.beat + dt * CONCERT.bpm / 60; C.uni.uBeat.value = C.beat;
  if (!near) return;
  const b = C.beat, k = 1 - (((b % 1) + 1) % 1), kick = k * k, bar = Math.floor(b / 4), night = amb.uni.uNight.value;
  C.lamps.forEach((m, i) => { m.material.emissiveIntensity = ((i + bar) % 2 ? 1.2 : 2.2) + 6 * kick * ((i + Math.floor(b)) % 2); });
  C.beams.forEach((p, i) => { p.rotation.z = Math.sin(b * 0.31 + i * 1.7) * 0.6; p.rotation.x = 0.6 + Math.sin(b * 0.19 + i) * 0.3; p.children[0].material.opacity = (night > 0.5 ? 0.2 : 0.05) + 0.05 * kick; });
  C.stacks.forEach((m) => { const s = 1 + 0.03 * kick; m.scale.set(s, 1, s); });
  if (C.mats) { const wash = [0xff5a1f, 0xffd23a, 0x2fa8e0, 0xff5fa8][((bar >> 1) % 4 + 4) % 4]; for (const m of C.mats) { m.emissive.setHex(wash); m.emissiveIntensity = night * (0.1 + 0.2 * kick); } }
  const lead = ((Math.floor(bar / 4) % 4) + 4) % 4, bob = Math.abs(Math.sin(Math.PI * b));                                   // the verse changes hands every four bars: that MC steps to the lip of the stage
  for (const P of C.mcs) { const on = P.i === lead, tz = P.z0 + (on ? 0.8 : 0), tx = P.x0 + Math.sin(b * 0.21 + P.i * 2.1) * (on ? 0.9 : 0.35); P.p.position.x += (tx * u - P.p.position.x) * Math.min(1, dt * 2.5); P.p.position.z += (tz * u - P.p.position.z) * Math.min(1, dt * 2.5);
    P.p.position.y = (0.9 + bob * (on ? 0.07 : 0.04)) * u; P.p.rotation.y = Math.sin(b * 0.17 + P.i) * 0.45; P.p.rotation.x = bob * (on ? 0.09 : 0.04);
    P.arm.rotation.x = on ? -1.9 + Math.sin(Math.PI * b) * 0.55 : -0.5 + Math.sin(Math.PI * b * 0.5 + P.i) * 0.35; P.arm.rotation.z = (P.i % 2 ? 1 : -1) * (on ? 0.35 : 0.1); }
  if (C.dj) { const D = C.dj; D.p.position.y = (0.9 + bob * 0.03) * u; D.arms[0].rotation.x = -1.1 + Math.sin(b * Math.PI * 0.5) * 0.25; D.arms[1].rotation.x = (bar % 4 === 3 ? -2.6 : -1.1) + Math.sin(b * Math.PI) * 0.2; }
  if (playing && d < 45 && performance.now() - C.said > 120000) { C.said = performance.now(); showBanner('Place du Refuge', 'Concert au Panier : Fonky Family, « Art de rue »', 3.2); }
}
