/* ------------------------------------------------------------------ the Vélodrome: the bowl, its white wave of a roof, and a match on at night
   Model in metres, +X along the pitch. The roof is a ring between the opening over the pitch and the outer rim: high over the two
   long stands, low over the ends (heights read on the LiDAR). By day the stands are empty; when night falls the lights are on,
   the stands are full, twenty-two players run after a ball and the crowd can be heard from the avenue. */
const velo = { g: null, state: { night: 0 }, players: null, P: [], ball: null, t: 0, snd: null, R: 190, tmp: null, M: null, hk: null, mus: null };
/* The stadium's sound system on match nights: one whole track (musicStream, 16-fete.js), heard 500 m around. */
const VELO_M = { url: 'levels/global-sud/velodrome.mp3', R: 125, vol: 0.8 };            // R: reach in game units (500 m)
function veloQuiet() { const A = audio.ctx; musicStreamQuiet(velo); if (velo.snd && A) velo.snd.gn.gain.setTargetAtTime(0, A.currentTime, 0.2); }
function veloTex(w, h, draw, rep) { const c = newCanvas(w, h), x = c.getContext('2d'); draw(x, w, h); const t = toTex(c, true, !!rep); t.anisotropy = ANISO; return t; }
function buildVelodrome(M, g, K) {
  const { std, mk, capsule } = K, ai = M.ain, bi = M.bin, ao = M.aout, bo = M.bout, N = 96, TAU = Math.PI * 2;
  const hin = (s) => M.hin0 + (M.hin1 - M.hin0) * s * s, hout = (s) => M.hout0 + (M.hout1 - M.hout0) * Math.abs(s) ** 3;
  /* a ring of quads: rows[k](theta) -> [radial factor a, radial factor b, y, v]; u runs round the stadium */
  const ring = (rows, mat, urep = 1, flip = false) => { const pos = [], uv = [], idx = [], R = rows.length;
    for (let i = 0; i <= N; i++) { const th = i / N * TAU, c = Math.cos(th), s = Math.sin(th); for (let k = 0; k < R; k++) { const [a, b, y, v] = rows[k](s, c); pos.push(a * c, y, b * s); uv.push(i / N * urep, v); } }
    for (let i = 0; i < N; i++) for (let k = 0; k + 1 < R; k++) { const p = i * R + k, q = p + R; if (flip) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return mk(g, geo, mat, 0, 0, 0); };
  // the roof: a white membrane on radial trusses, bulging between its two rims; its skin comes down the outside
  const memb = veloTex(1024, 256, (x, w, h) => { x.fillStyle = '#f3f4f2'; x.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? 'rgba(120,128,134,0.34)' : 'rgba(150,156,160,0.2)'; x.fillRect(i * w / 64, 0, 2, h); }
    x.strokeStyle = 'rgba(96,106,114,0.3)'; x.lineWidth = 1.6; x.beginPath(); for (let i = -8; i < 72; i++) { const u = i * w / 64; x.moveTo(u, 0); x.lineTo(u + w / 64 * 4, h); x.moveTo(u + w / 64 * 4, 0); x.lineTo(u, h); } for (let j = 1; j < 4; j++) { x.moveTo(0, j * h / 4); x.lineTo(w, j * h / 4); } x.stroke();      // the frame under the membrane: crossed diagonals and rings, as his picture from the pitch shows it
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(90,100,110,0.22)'); gr.addColorStop(0.12, 'rgba(255,255,255,0)'); gr.addColorStop(0.9, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(110,118,124,0.25)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }, true);
  const white = new THREE.MeshStandardMaterial({ map: memb, roughness: 0.62, side: THREE.DoubleSide, emissive: 0xf2f5ff, emissiveMap: memb, emissiveIntensity: 0 }), T = 8, rows = []; amb.night.push({ mat: white, key: 'emissiveIntensity', day: 0, night: 0.5 });      // the membrane lets the light of a match night through: the whole roof glows, as on his night picture
  for (let k = 0; k <= T; k++) { const t = k / T; rows.push((s) => [ai + (ao - ai) * t, bi + (bo - bi) * t, hin(s) + (hout(s) - hin(s)) * t + 4.2 * Math.sin(Math.PI * t), t * 0.8]); }
  rows.push((s) => [ao + 4.5, bo + 4.5, (hout(s) + 17) / 2 + 2, 0.9], () => [ao + 3, bo + 3, 17, 1]); ring(rows, white, 4);
  // under the skin: the concrete ring and its gates
  const gates = veloTex(256, 128, (x, w, h) => { x.fillStyle = '#8b8f92'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2d30'; x.fillRect(w * 0.18, h * 0.3, w * 0.64, h * 0.7); x.fillStyle = '#6f7477'; x.fillRect(0, 0, w, h * 0.12); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, h * 0.12, w, 3); }, true);
  ring([() => [ao + 1.5, bo + 1.5, 0, 1], () => [ao + 1.5, bo + 1.5, 17.5, 0]], new THREE.MeshStandardMaterial({ map: gates, roughness: 0.9 }), 56);
  // the stands: seats by day, the crowd over them at night
  const seats = veloTex(512, 512, (x, w, h) => { x.fillStyle = '#9aa7b4'; x.fillRect(0, 0, w, h); for (let r = 0; r < 64; r++) for (let c = 0; c < 128; c++) { const blk = ((c >> 4) + (r >> 3)) % 3, v = Math.random(); x.fillStyle = blk === 0 ? (v < 0.8 ? '#eef2f5' : '#8cc0ec') : blk === 1 ? (v < 0.8 ? '#6fb0e6' : '#eef2f5') : (v < 0.7 ? '#3f86cc' : '#8cc0ec'); x.fillRect(c * 4, r * 8 + 2, 3, 5); }
    for (let r = 0; r < 64; r++) { x.fillStyle = 'rgba(30,36,44,0.55)'; x.fillRect(0, r * 8, w, 2); } x.fillStyle = 'rgba(60,66,72,0.9)'; for (let c = 0; c < 8; c++) x.fillRect(c * 64, 0, 5, h); }, true);
  const crowd = veloTex(512, 512, (x, w, h) => { x.fillStyle = '#20242a'; x.fillRect(0, 0, w, h); const cols = ['#f2f4f6', '#f2f4f6', '#6fb3ea', '#6fb3ea', '#2f6fb5', '#e9d8c6', '#c99a7a', '#1b1e22', '#d7dde4', '#ffffff'];
    for (let r = 0; r < 64; r++) for (let c = 0; c < 170; c++) { if (Math.random() < 0.06) continue; x.fillStyle = cols[(Math.random() * cols.length) | 0]; x.fillRect(c * 3 + (r % 2), r * 8 + 1, 2, 6); } }, true);
  const tier = (m, lift) => ring([() => [M.pitch[0] / 2 + 8.5, M.pitch[1] / 2 + 7.5, 1.3 + lift, 0], (s) => [ai + (ao - ai) * 0.38, bi + (bo - bi) * 0.38, (hin(s) - 9) * 0.5 + lift, 14], (s) => [ai + (ao - ai) * 0.42, bi + (bo - bi) * 0.42, (hin(s) - 9) * 0.5 + 3 + lift, 14.2], (s) => [ai + (ao - ai) * 0.86, bi + (bo - bi) * 0.86, hin(s) - 9 + lift, 30]], m, 40, true);
  const seatM = new THREE.MeshStandardMaterial({ map: seats, roughness: 0.85, side: THREE.DoubleSide }); tier(seatM, 0);
  const crowdM = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9, transparent: true, opacity: 0, emissive: 0xffffff, emissiveMap: crowd, emissiveIntensity: 0, side: THREE.DoubleSide }); tier(crowdM, 0.25).renderOrder = 2;
  amb.night.push({ mat: crowdM, key: 'opacity', day: 0, night: 1 }, { mat: crowdM, key: 'emissiveIntensity', day: 0, night: 0.55 }, { mat: velo.state, key: 'night', day: 0, night: 1 });
  // the pitch, its apron, the boards round it, the lights under the inner rim, the two screens
  const [pl, pw] = M.pitch, grass = veloTex(1024, 672, (x, w, h) => { for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? '#3f8f3a' : '#4a9c42'; x.fillRect(i * w / 18, 0, w / 18 + 1, h); } x.strokeStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = 3; const k = w / (pl + 6), ox = 3 * k, oy = (h - pw * k) / 2, L = pl * k, Wd = pw * k;
    x.strokeRect(ox, oy, L, Wd); x.beginPath(); x.moveTo(ox + L / 2, oy); x.lineTo(ox + L / 2, oy + Wd); x.stroke(); x.beginPath(); x.arc(ox + L / 2, oy + Wd / 2, 9.15 * k, 0, TAU); x.stroke();
    for (const sx of [0, 1]) { const X = ox + sx * L, d = sx ? -1 : 1; x.strokeRect(Math.min(X, X + d * 16.5 * k), oy + Wd / 2 - 20.16 * k, 16.5 * k, 40.32 * k); x.strokeRect(Math.min(X, X + d * 5.5 * k), oy + Wd / 2 - 9.16 * k, 5.5 * k, 18.32 * k); x.beginPath(); x.arc(X + d * 11 * k, oy + Wd / 2, 9.15 * k, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93); x.stroke(); } });
  const pitchM = new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95, emissive: 0xffffff, emissiveMap: grass, emissiveIntensity: 0 }); amb.night.push({ mat: pitchM, key: 'emissiveIntensity', day: 0, night: 0.7 });
  const pm = mk(g, new THREE.PlaneGeometry(pl + 6, (pl + 6) * 672 / 1024), pitchM, 0, 0.12, 0); pm.rotation.x = -Math.PI / 2;
  const apron = mk(g, new THREE.CircleGeometry(1, 48), std(0x3c5a3a, 0.95), 0, 0.06, 0); apron.rotation.x = -Math.PI / 2; apron.scale.set(pl / 2 + 9, pw / 2 + 8, 1);
  const boards = veloTex(1024, 16, (x, w, h) => { const cs = ['#0a6fd0', '#f4f4f4', '#0a2a5e', '#e8b21c', '#d21f2f', '#f4f4f4', '#1aa06a']; for (let i = 0; i < 48; i++) { x.fillStyle = cs[i % cs.length]; x.fillRect(i * w / 48, 0, w / 48 - 2, h); } }, true);
  const boardM = new THREE.MeshStandardMaterial({ map: boards, emissive: 0xffffff, emissiveMap: boards, emissiveIntensity: 0.15, roughness: 0.5, side: THREE.DoubleSide }); amb.night.push({ mat: boardM, key: 'emissiveIntensity', day: 0.15, night: 1.5 });
  ring([() => [pl / 2 + 5.5, pw / 2 + 4.5, 0.1, 1], () => [pl / 2 + 5.5, pw / 2 + 4.5, 1.1, 0]], boardM, 4);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, emissive: 0xf4f8ff, emissiveIntensity: 0, roughness: 0.4, side: THREE.DoubleSide }); amb.night.push({ mat: lampM, key: 'emissiveIntensity', day: 0, night: 7 });
  ring([(s) => [ai + 1.2, bi + 1.2, hin(s) - 1.4, 0], (s) => [ai + 4.5, bi + 4.5, hin(s) - 0.9, 1]], lampM, 1);
  const screen = veloTex(512, 208, (x, w, h) => { x.fillStyle = '#05080c'; x.fillRect(0, 0, w, h); x.fillStyle = '#9fd0ff'; x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.fillText('MARSEILLE', w / 2, 62); x.fillStyle = '#ffffff'; x.font = 'bold 96px sans-serif'; x.fillText('2 – 1', w / 2, 150); x.fillStyle = '#ffd24a'; x.font = 'bold 34px sans-serif'; x.fillText("78'", w / 2, 194); });
  const screenM = new THREE.MeshStandardMaterial({ map: screen, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 0.5, roughness: 0.4 }); amb.night.push({ mat: screenM, key: 'emissiveIntensity', day: 0.5, night: 2.2 });
  for (const sx of [-1, 1]) { const m = mk(g, new THREE.PlaneGeometry(24, 9.75), screenM, sx * (ai + 6), M.hin0 - 9, 0); m.rotation.y = -sx * Math.PI / 2; }
  // the players: eleven a side, a referee, the ball
  const body = new THREE.BoxGeometry(0.55, 1.8, 0.4); body.translate(0, 0.9, 0); const pl2 = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.25 }), 23), col = new THREE.Color();
  const form = [[-0.47, 0], [-0.33, -0.3], [-0.35, -0.1], [-0.35, 0.1], [-0.33, 0.3], [-0.18, -0.2], [-0.2, 0], [-0.18, 0.2], [-0.05, -0.28], [-0.03, 0], [-0.05, 0.28]]; velo.P = [];
  for (let tm = 0; tm < 2; tm++) form.forEach(([fx, fz], i) => { const sgn = tm ? -1 : 1; velo.P.push({ hx: sgn * fx * pl, hz: sgn * fz * pw, x: sgn * fx * pl, z: sgn * fz * pw, keep: i === 0, k: 0.25 + Math.random() * 0.3 }); pl2.setColorAt(velo.P.length - 1, col.set(i === 0 ? (tm ? 0xe8d21c : 0x22aa55) : tm ? 0x14213d : 0xf4f6f8)); });
  velo.P.push({ hx: 0, hz: 6, x: 0, z: 6, ref: true, k: 0.6 }); pl2.setColorAt(22, col.set(0x111111)); pl2.instanceColor.needsUpdate = true; pl2.frustumCulled = false; g.add(pl2); velo.players = pl2;
  velo.ball = mk(g, new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 }), 0, 0.3, 0); velo.g = g; velo.M = M; velo.t = 0;
  // no match on: street hockey on the wide pavement at the foot of the great stairs (boulevard Michelet side): four a side on skates, two small goals, an orange ball
  velo.hk = null;
  if (M.hockey) { const [hx, hz, hy] = M.hockey, H = new THREE.Group(); H.position.set(hx, hy, hz); g.add(H); const L = 26, Wd = 12, red = std(0xc8322a, 0.6), net = std(0xe9e9e4, 0.9);
    for (const sx of [-1, 1]) { const gx = sx * (L / 2 - 0.6); for (const [w, h, d, x, y, z] of [[0.07, 1.2, 0.07, gx, 0.6, -0.92], [0.07, 1.2, 0.07, gx, 0.6, 0.92], [0.07, 0.07, 1.9, gx, 1.2, 0], [0.5, 0.05, 1.9, gx + sx * 0.28, 0.03, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), red); m.position.set(x, y, z); m.castShadow = true; H.add(m); }
      const nt = new THREE.Mesh(new THREE.PlaneGeometry(1.84, 1.25), net); nt.position.set(gx + sx * 0.5, 0.56, 0); nt.rotation.set(0, Math.PI / 2, sx * 0.42, 'YXZ'); nt.material.side = THREE.DoubleSide; H.add(nt); }
    const bodyG = new THREE.BoxGeometry(0.48, 1.55, 0.34); bodyG.translate(0, 0.9, 0); const headG = new THREE.SphereGeometry(0.17, 8, 6); headG.translate(0, 1.85, 0); const stickG = new THREE.BoxGeometry(0.05, 0.05, 1.35); stickG.rotateX(0.62); stickG.translate(0.3, 0.55, 0.62);
    const mkI = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, 8); m.frustumCulled = false; m.castShadow = true; H.add(m); return m; };
    const bodies = mkI(bodyG, new THREE.MeshStandardMaterial({ roughness: 0.8 })), heads = mkI(headG, new THREE.MeshStandardMaterial({ roughness: 0.5 })), sticks = mkI(stickG, std(0x2a2623, 0.7)), c3 = new THREE.Color(), P = [];
    for (let tm = 0; tm < 2; tm++) for (let i = 0; i < 4; i++) { const sgn = tm ? -1 : 1, hx0 = sgn * (i === 0 ? -L / 2 + 1.6 : -L * 0.12 * i + 1), hz0 = i === 0 ? 0 : (i - 2) * 3.4; P.push({ hx: hx0, hz: hz0, x: hx0, z: hz0, vx: 0, vz: 0, yaw: 0, keep: i === 0, k: 0.45 + 0.18 * i });
      bodies.setColorAt(P.length - 1, c3.set(tm ? 0x1d2430 : 0xf2b21a)); heads.setColorAt(P.length - 1, c3.set(i === 0 ? 0xd8d8d8 : tm ? 0xc23a2e : 0x2f6fb5)); }
    bodies.instanceColor.needsUpdate = heads.instanceColor.needsUpdate = true;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff5a10, emissiveIntensity: 0.35 })); H.add(ball);
    velo.hk = { H, L, Wd, P, bodies, heads, sticks, ball, bx: 0, bz: 0, bvx: 6, bvz: 2, next: 0, m4: new THREE.Matrix4() }; }
  // solid: the stands and what is over them, as a ring of upright slabs; the bowl itself is open from above
  for (let i = 0; i < 28; i++) { const t0 = i / 28 * TAU, t1 = (i + 1) / 28 * TAU, s = Math.sin((t0 + t1) / 2), am = (ai + ao) * 0.5 + 1.5, bm = (bi + bo) * 0.5 + 1.5;
    capsule(M, am * Math.cos(t0), bm * Math.sin(t0), am * Math.cos(t1), bm * Math.sin(t1), -1, Math.max(hin(s), hout(s)) + 3.2, Math.min(ao - ai, bo - bi) * 0.46);
    capsule(M, (pl / 2 + 16) * Math.cos(t0), (pw / 2 + 13) * Math.sin(t0), (pl / 2 + 16) * Math.cos(t1), (pw / 2 + 13) * Math.sin(t1), -1, 8.5, 6.5); }
}
function updateVelodrome(dt) {
  const V = velo; if (!V.g || !V.g.parent || !world.city) { veloQuiet(); return; } const on = V.state.night > 0.5, M = V.M; V.players.visible = V.ball.visible = on;
  V.tmp = V.tmp || new THREE.Vector3(); V.g.getWorldPosition(V.tmp); const d = camera.position.distanceTo(V.tmp), A = audio.ctx, playing = game.state === 'play' || game.state === 'replay';
  if (on && d < 110) { V.t += dt; const [pl, pw] = M.pitch, t = V.t, bx = Math.sin(t * 0.21) * pl * 0.42 + Math.sin(t * 0.83) * 5, bz = Math.sin(t * 0.34 + 1.3) * pw * 0.4 + Math.cos(t * 0.71) * 3, m4 = new THREE.Matrix4();
    V.ball.position.set(bx, 0.3 + Math.abs(Math.sin(t * 1.7)) * 0.9, bz);
    V.P.forEach((p, i) => { const tx = p.keep ? p.hx : p.hx + (bx - p.hx) * p.k, tz = p.keep ? clamp(bz, -3.6, 3.6) : p.hz + (bz - p.hz) * p.k, dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz) || 1, sp = Math.min(l, 6.5 * dt); p.x += dx / l * sp; p.z += dz / l * sp; m4.makeRotationY(Math.atan2(dx, dz)); m4.setPosition(p.x, 0.12, p.z); V.players.setMatrixAt(i, m4); });
    V.players.instanceMatrix.needsUpdate = true; }
  const K = V.hk; if (K) { K.H.visible = !on;
    if (!on && d < 330) { const hl = K.L / 2 - 1, hw = K.Wd / 2 - 0.6; K.next -= dt;
      if (K.next <= 0) { K.next = 0.7 + Math.random() * 1.3; const tx = (Math.random() * 2 - 1) * hl, tz = (Math.random() * 2 - 1) * hw, l = Math.hypot(tx - K.bx, tz - K.bz) || 1, sp = 7 + Math.random() * 6; K.bvx = (tx - K.bx) / l * sp; K.bvz = (tz - K.bz) / l * sp; }      // a pass, or a shot
      K.bx += K.bvx * dt; K.bz += K.bvz * dt; if (Math.abs(K.bx) > hl) { K.bx = Math.sign(K.bx) * hl; K.bvx *= -0.7; } if (Math.abs(K.bz) > hw) { K.bz = Math.sign(K.bz) * hw; K.bvz *= -0.7; } const dmp = Math.exp(-0.5 * dt); K.bvx *= dmp; K.bvz *= dmp; K.ball.position.set(K.bx, 0.11, K.bz);
      K.P.forEach((p, i) => { const tx = p.keep ? p.hx : p.hx + (K.bx - p.hx) * p.k, tz = p.keep ? clamp(K.bz, -0.8, 0.8) : p.hz + (K.bz - p.hz) * p.k, dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz) || 1, want = Math.min(7.5, l * 2.2), a = 1 - Math.exp(-2.4 * dt);
        p.vx += (dx / l * want - p.vx) * a; p.vz += (dz / l * want - p.vz) * a; p.x += p.vx * dt; p.z += p.vz * dt; if (Math.hypot(p.vx, p.vz) > 0.4) p.yaw = Math.atan2(p.vx, p.vz);                    // skates: they glide into their turns
        K.m4.makeRotationY(p.yaw); K.m4.setPosition(p.x, 0.07, p.z); K.bodies.setMatrixAt(i, K.m4); K.heads.setMatrixAt(i, K.m4); K.sticks.setMatrixAt(i, K.m4); });
      K.bodies.instanceMatrix.needsUpdate = K.heads.instanceMatrix.needsUpdate = K.sticks.instanceMatrix.needsUpdate = true; } }
  if (A && audio.noiseBuf && !V.snd && on && d < V.R) { const src = A.createBufferSource(); src.buffer = audio.noiseBuf; src.loop = true; const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; const gn = A.createGain(); gn.gain.value = 0; src.connect(bp); bp.connect(lp); lp.connect(gn); gn.connect(audio.master || A.destination); src.start(); V.snd = { src, gn, bp }; }
  if (V.snd) { const k = on ? clamp(1 - d / V.R, 0, 1) : 0, swell = 0.75 + 0.25 * Math.sin(performance.now() * 0.0007) + 0.2 * Math.max(0, Math.sin(performance.now() * 0.00023)) ** 6; V.snd.gn.gain.setTargetAtTime(playing ? 0.22 * k * k * swell : 0, A.currentTime, 0.2); V.snd.bp.frequency.setTargetAtTime(480 + 160 * swell, A.currentTime, 0.4); }
  musicStream(VELO_M, V, V.tmp, d, on, playing);
}
