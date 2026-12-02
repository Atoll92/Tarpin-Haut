/* ------------------------------------------------------------------ Palais Longchamp
   The water tower at the top of boulevard Longchamp, its two quarter-circle colonnades, and the water: the fountain under the arch,
   the cascade down to the middle basin, the falls into the great basin and its jets. Placed from the pack (OpenStreetMap outlines of
   the tower and of each basin, LiDAR levels); written in real metres in a frame whose +X runs from the fountain down to the great
   basin and whose +Z is to the left of someone walking up; y = 0 is the upper terrace. The two museums stay ordinary buildings. */
const longchamp = { g: null, pos: new V3(), wat: null, streak: null, snd: null, R: 45 };
function buildLongchamp(M, g, K) {
  const { std, mk, box, cyl, wall, faces, capsule, obb, S } = K, stone = '#e4d8bf', sm = std(0xe4d8bf), shade = std(0xb9ad94), marble = std(0xf3eee2, 0.55), rock = std(0x8f8a7c, 0.95), bronze = std(0x4d5a4c, 0.6, 0.4);
  const ys = M.ys || {}, rings = M.rings || {}, yMid = ys.mid ?? -11.3, yBig = ys.big ?? -18, H = M.top - M.base, kh = H / 26;
  // ---- the water tower: a triumphal arch 26 m high over a deep niche
  const hb = 20.5 * kh, x0 = -20.5, dep = 15, pierW = 3.6, half = 8, rA = half - pierW, spring = 11 * kh;
  const pier = wall(dep, hb, stone, [[2, 3, 2.2, 7, 'panel'], [6.4, 3, 2.2, 7, 'panel'], [10.8, 3, 2.2, 7, 'panel']], { ppm: 8 }), front = wall(pierW, hb, stone, [[0.7, 2.6, 2.2, 5.5, 'panel'], [0.7, 10, 2.2, 6, 'panel']], { ppm: 10 });
  for (const sz of [-1, 1]) box(g, dep, hb, pierW, x0 + dep / 2, 0, sz * (half - pierW / 2), faces(pier, front, sm, front));
  box(g, 3.5, hb, 2 * rA, x0 + 1.75, 0, 0, shade);                                                 // the back of the niche
  { const sh = new THREE.Shape(); sh.moveTo(-rA, spring); sh.absarc(0, spring, rA, Math.PI, 0, true); sh.lineTo(rA, hb); sh.lineTo(-rA, hb); sh.closePath();     // the vault: a barrel cut through the block
    const geo = new THREE.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: false, curveSegments: 14 }); geo.rotateY(Math.PI / 2); mk(g, geo, sm, x0, 0, 0); }
  box(g, dep + 0.8, 1.5 * kh, 2 * half + 1.2, x0 + dep / 2, hb, 0, sm);                                // cornice, attic, crown
  const attic = wall(2 * half - 3, 2.6 * kh, stone, [[1.2, 0.5, 2 * half - 5.4, 1.5 * kh, 'panel']], { ppm: 10 }); box(g, dep - 3, 2.6 * kh, 2 * half - 3, x0 + dep / 2, hb + 1.5 * kh, 0, faces(sm, attic, sm, attic));
  box(g, 5, 1.4 * kh, 7, x0 + dep / 2 + 2, hb + 4.1 * kh, 0, marble); for (const sz of [-1, 1]) mk(g, new THREE.SphereGeometry(1.1, 10, 8), marble, x0 + dep / 2 + 2, hb + 4.6 * kh, sz * 5.2);
  for (const sz of [-1, 1]) for (const dz of [0.55, 3.05]) { const z = sz * (rA + dz); box(g, 1.3, 2.4, 1.3, x0 + dep + 0.5, 0, z, sm); cyl(g, 0.5, 0.44, spring + 1.5 - 2.4, x0 + dep + 0.5, 2.4, z, marble, 14); box(g, 1.2, 0.7, 1.2, x0 + dep + 0.5, spring + 1.5, z, sm); }
  // the side pavilions that take the colonnades
  const pav = wall(10, 9.7, stone, [[1.5, 1, 2.6, 6, 'arch'], [5.9, 1, 2.6, 6, 'arch']], { ppm: 10 }), pavS = wall(6.8, 9.7, stone, [[2.1, 1, 2.6, 6, 'arch']], { ppm: 10 });
  for (const sz of [-1, 1]) { box(g, 10, 9.7, 6.8, -13, 0, sz * (half + 3.4), faces(pav, pavS, shade, pavS)); box(g, 10.6, 0.7, 7.4, -13, 9.7, sz * (half + 3.4), sm); }
  // the group in front of the niche: the Durance on her chariot behind four bulls, on rockwork
  { const rk = new THREE.DodecahedronGeometry(1, 0); for (const [x, y, z, sx, sy, sz] of [[-3.6, 0.4, 0, 3.4, 1.9, 4.6], [-1.2, -0.6, 2.6, 2.4, 1.5, 2.6], [-1.2, -0.6, -2.6, 2.4, 1.5, 2.6], [0.6, -1.2, 0, 2.6, 1.4, 4.2]]) { const m = mk(g, rk, rock, x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = x * 1.7; }
    for (const z of [-2.7, -0.9, 0.9, 2.7]) { const b = mk(g, new THREE.SphereGeometry(0.62, 10, 8), marble, -1.9, 2.5, z); b.scale.set(1.9, 1, 0.8); mk(g, new THREE.SphereGeometry(0.36, 8, 6), marble, -0.75, 2.75, z); }
    box(g, 2.2, 0.9, 3.2, -4.6, 2.2, 0, marble); cyl(g, 0.55, 0.36, 2.6, -4.6, 3.1, 0, marble, 10); mk(g, new THREE.SphereGeometry(0.34, 10, 8), marble, -4.6, 6.0, 0);
    for (const sz of [-1, 1]) { cyl(g, 0.34, 0.26, 1.9, -5.0, 3.1, sz * 1.25, marble, 8); mk(g, new THREE.SphereGeometry(0.26, 8, 6), marble, -5.0, 5.2, sz * 1.25); } }
  for (const sz of [-1, 1]) obb(M, x0 + dep / 2, sz * (half - pierW / 2), dep, pierW, -2, hb);
  obb(M, x0 + 1.75, 0, 3.5, 2 * rA, -2, hb); obb(M, x0 + dep / 2, 0, dep + 0.6, 2 * half + 0.8, spring + rA, hb + 1.5 * kh);
  obb(M, x0 + dep / 2, 0, dep - 3, 2 * half - 3, hb + 1.5 * kh, hb + 4.1 * kh); obb(M, x0 + dep / 2 + 2, 0, 5, 7, hb + 4.1 * kh, H);
  for (const sz of [-1, 1]) obb(M, -13, sz * (half + 3.4), 10, 6.8, -2, 10.4);
  // ---- the colonnades: a quarter of an ellipse on each side, two rows of Ionic columns under a flat roof with a balustrade
  const CX = 6, CZ = 14.5, aI = 12.6, aO = 18.0, bI = 14.2, bO = 20.2, nC = 11, colH = 7.5, M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), sc = new V3();
  const at = (th, k, sz) => [CX - (aI + (aO - aI) * k) * Math.cos(th), sz * (CZ + (bI + (bO - bI) * k) * Math.sin(th))];
  const cols = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.42, colH, 12), marble, nC * 4), bases = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sm, nC * 8), beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sm, nC * 2 * 4);
  let ic = 0, ib = 0, im = 0;
  for (const sz of [-1, 1]) for (let i = 0; i < nC; i++) {
    const th = (i + 0.5) / nC * Math.PI / 2, th0 = i / nC * Math.PI / 2, th1 = (i + 1) / nC * Math.PI / 2;
    for (const k of [0.13, 0.87]) { const [x, z] = at(th, k, sz); cols.setMatrixAt(ic++, M4.makeTranslation(x, colH / 2 + 0.5, z)); bases.setMatrixAt(ib++, M4.compose(v.set(x, 0.25, z), q.identity(), sc.set(1.0, 0.5, 1.0))); bases.setMatrixAt(ib++, M4.compose(v.set(x, colH + 0.7, z), q.identity(), sc.set(1.05, 0.4, 1.05))); capsule(M, x, z, x, z, -1, colH + 1, 0.5); }
    const a = at(th0, 0.5, sz), b = at(th1, 0.5, sz), len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.5, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), wid = (aO - aI + bO - bI) / 2 + 0.6; q.setFromEuler(e.set(0, yaw, 0));
    beams.setMatrixAt(im++, M4.compose(v.set((a[0] + b[0]) / 2, colH + 0.9 + 0.8, (a[1] + b[1]) / 2), q, sc.set(len, 1.6, wid)));                                    // entablature and roof
    for (const k of [0.02, 0.98]) { const p0 = at(th0, k, sz), p1 = at(th1, k, sz), l2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 0.15; q.setFromEuler(e.set(0, Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]), 0)); beams.setMatrixAt(im++, M4.compose(v.set((p0[0] + p1[0]) / 2, colH + 2.5 + 0.45, (p0[1] + p1[1]) / 2), q, sc.set(l2, 0.9, 0.35))); }
    beams.setMatrixAt(im++, M4.compose(v.set((a[0] + b[0]) / 2, 0.06, (a[1] + b[1]) / 2), q.setFromEuler(e.set(0, yaw, 0)), sc.set(len, 0.3, wid)));                    // the paved floor
    capsule(M, a[0], a[1], b[0], b[1], colH + 0.9, colH + 3.4, wid * 0.48);
  }
  for (const m of [cols, bases, beams]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
  // ---- water. One rippling surface for the basins, one streaked sheet for the falls, drops for the jets and the spray
  const nc = newCanvas(128), nx = nc.getContext('2d'), id = nx.createImageData(128, 128), hgt = new Float32Array(128 * 128);
  { let sd = 4242; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; for (let w = 0; w < 22; w++) { const kx = Math.round((rnd() * 2 - 1) * 7), ky = Math.round((rnd() * 2 - 1) * 7), ph = rnd() * 6.2832, amp = 1 / (1 + 0.35 * Math.hypot(kx, ky)); if (!kx && !ky) continue; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) hgt[y * 128 + x] += amp * Math.sin((x * kx + y * ky) / 128 * 6.2832 + ph); } }      // waves from every side, whole numbers of them so that the map tiles
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const dx = hgt[y * 128 + (x + 1) % 128] - hgt[y * 128 + (x + 127) % 128], dy = hgt[((y + 1) % 128) * 128 + x] - hgt[((y + 127) % 128) * 128 + x], i = (y * 128 + x) * 4; id.data[i] = 128 + clamp(dx * 90, -127, 127); id.data[i + 1] = 128 + clamp(dy * 90, -127, 127); id.data[i + 2] = 255; id.data[i + 3] = 255; }
  nx.putImageData(id, 0, 0); const ntex = longchamp.wat = toTex(nc, false, true); ntex.repeat.set(0.09, 0.09);
  const wm = new THREE.MeshStandardMaterial({ color: 0x2f6f76, roughness: 0.12, metalness: 0.15, normalMap: ntex, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.3, transparent: true, opacity: 0.93 });
  const pool = (ring, y, rim = true) => { if (!ring || ring.length < 3) return null; const sh = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); const m = mk(g, geo, wm, 0, y, 0); m.castShadow = false; m.userData.noAO = true;
    if (rim) { const n = ring.length, rimM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sm, n); for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; q.setFromEuler(e.set(0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 0)); rimM.setMatrixAt(i, M4.compose(v.set((a[0] + b[0]) / 2, y - 0.15, (a[1] + b[1]) / 2), q, sc.set(Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.3, 0.75, 0.6))); } rimM.castShadow = rimM.receiveShadow = true; rimM.frustumCulled = false; g.add(rimM); }
    return m; };
  pool(rings.up, (ys.up ?? 0) + 0.3); pool(rings.mid, yMid + 0.3); pool(rings.p3, (ys.p3 ?? yMid) + 0.3); pool(rings.p4, (ys.p4 ?? yMid) + 0.3); pool(rings.big, yBig + 0.3);
  const sc2 = newCanvas(64, 256), sx = sc2.getContext('2d'); sx.clearRect(0, 0, 64, 256); for (let i = 0; i < 150; i++) { const x = Math.random() * 64, y = Math.random() * 256, l = 30 + Math.random() * 110, a = 0.25 + Math.random() * 0.55, gr = sx.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, `rgba(240,250,252,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); sx.fillStyle = gr; for (const yy of [y, y - 256]) sx.fillRect(x, yy, 1 + Math.random() * 3, l); }
  const stex = longchamp.streak = toTex(sc2, true, true), fm = new THREE.MeshStandardMaterial({ map: stex, color: 0xeaf6f8, roughness: 0.3, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, emissive: 0x9fb6bb, emissiveIntensity: 0.12 });
  // a fall: a strip that follows a profile [x, y] and widens from w0 to w1 across Z; the texture runs down it
  const fall = (prof, w0, w1, z0 = 0) => { const n = prof.length, pos = [], uv = [], idx = []; let d = 0; for (let i = 0; i < n; i++) { if (i) d += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); const w = w0 + (w1 - w0) * i / (n - 1); pos.push(prof[i][0], prof[i][1], z0 - w / 2, prof[i][0], prof[i][1], z0 + w / 2); uv.push(0, -d / 5, w / 3, -d / 5); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); const m = mk(g, geo, fm, 0, 0, 0); m.castShadow = false; m.userData.noAO = true; m.renderOrder = 5; return m; };
  const yU = (ys.up ?? 0) + 0.3, xu = Math.max(...(rings.up || [[4.4, 0]]).map((p) => p[0])), xm = Math.min(...(rings.mid || [[11, 0]]).map((p) => p[0])), xM = Math.max(...(rings.mid || [[28, 0]]).map((p) => p[0])), xb = Math.min(...(rings.big || [[43, 0]]).map((p) => p[0]));
  const d1 = yU - yMid, run = Math.max(3, xm - xu);                                                    // the great cascade: three leaps over the rockwork
  fall([[xu - 0.6, yU + 0.05], [xu + 0.3, yU - 0.1], [xu + run * 0.16, yU - d1 * 0.34], [xu + run * 0.36, yU - d1 * 0.37], [xu + run * 0.5, yU - d1 * 0.68], [xu + run * 0.72, yU - d1 * 0.71], [xu + run * 0.86, yMid + 0.5], [xm + 1.2, yMid + 0.36]], 6.5, 11);
  for (const sz of [-1, 1]) { const r3 = sz < 0 ? rings.p3 : rings.p4; if (!r3) continue; const cz = r3.reduce((s, p) => s + p[1], 0) / r3.length, cx = r3.reduce((s, p) => s + p[0], 0) / r3.length, y3 = (sz < 0 ? ys.p3 : ys.p4) ?? yMid; fall([[cx - 5.5, yU - 0.4], [cx - 4.6, yU - 1], [cx - 3.6, y3 + 0.8], [cx - 2.2, y3 + 0.4]], 2.2, 3.2, cz); }   // side spouts into the two small pools
  const d2 = yMid - yBig, yF = yMid - d2 * 0.42;                                                       // the falls into the great basin: the water comes back out under the terrace
  fall([[xb - 3.4, yF + 0.1], [xb - 2.7, yF - 0.15], [xb - 1.9, yBig + 1.6], [xb - 0.9, yBig + 1.35], [xb - 0.3, yBig + 0.45], [xb + 1.4, yBig + 0.34]], 15, 17);
  box(g, 1.4, d2 * 0.5 + 1, 18, xb - 3.9, yF - d2 * 0.5 - 0.6, 0, sm); box(g, 2.0, 1.6, 18.4, xb - 1.4, yBig - 0.2, 0, sm);
  // drops: every one flies a parabola from its nozzle and starts again; all on the graphics card
  const P = [], V = [], A = [], add = (x, y, z, vx, vy, vz, life, size) => { P.push(x, y, z); V.push(vx, vy, vz); A.push(Math.random(), life, size); };
  const bc = rings.big ? [rings.big.reduce((s, p) => s + p[0], 0) / rings.big.length, rings.big.reduce((s, p) => s + p[1], 0) / rings.big.length] : [66, 0];
  for (let i = 0; i < 1500; i++) { const a = Math.random() * 6.2832, r = Math.random() * 1.3; add(bc[0] + Math.cos(a) * 0.3, yBig + 0.4, bc[1] + Math.sin(a) * 0.3, Math.cos(a) * r, 12.4 + Math.random() * 1.8, Math.sin(a) * r, 2.7, 1.2 + Math.random() * 1.4); }                    // the great jet
  for (let j = 0; j < 10; j++) { const a = j / 10 * 6.2832, x = bc[0] + Math.cos(a) * 9, z = bc[1] + Math.sin(a) * 9; for (let i = 0; i < 46; i++) add(x, yBig + 0.4, z, -Math.cos(a) * (2.3 + Math.random() * 0.3), 6.4 + Math.random() * 0.5, -Math.sin(a) * (2.3 + Math.random() * 0.3), 1.35, 0.7 + Math.random() * 0.5); }   // a ring of jets leaning in
  for (let i = 0; i < 260; i++) { const z = (Math.random() - 0.5) * 11; add(xm + 0.6 + Math.random(), yMid + 0.5, z, 0.6 + Math.random() * 1.6, 1.6 + Math.random() * 2.6, (Math.random() - 0.5) * 1.6, 0.9, 1.3 + Math.random() * 1.6); }      // spray at the foot of the cascade
  for (let i = 0; i < 220; i++) { const z = (Math.random() - 0.5) * 16; add(xb + 0.5 + Math.random(), yBig + 0.45, z, 0.5 + Math.random() * 1.4, 1.2 + Math.random() * 2.0, (Math.random() - 0.5) * 1.2, 0.8, 1.2 + Math.random() * 1.4); }
  for (const sz of [-1, 1]) for (let i = 0; i < 40; i++) add(-3.4, 2.1, sz * (0.9 + Math.random() * 1.8), 2.4 + Math.random() * 0.8, 1.2 + Math.random(), sz * 0.3, 0.75, 0.6 + Math.random() * 0.5);                                   // the bulls' spouts under the arch
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('aVel', new THREE.Float32BufferAttribute(V, 3)); pg.setAttribute('aSeed', new THREE.Float32BufferAttribute(A, 3));
  const drops = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: amb.uni.uTime, uNight: amb.uni.uNight },
    vertexShader: `attribute vec3 aVel, aSeed; uniform float uTime; varying float vA; void main() { float t = fract(uTime / aSeed.y + aSeed.x) * aSeed.y; vec3 p = position + aVel * t; p.y -= 4.9 * t * t; vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(aSeed.y * 0.75, aSeed.y, t)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = min(26.0, aSeed.z * 13.0 / max(0.6, -mv.z)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(d)) * vA * 0.75; gl_FragColor = vec4(vec3(0.93, 0.97, 1.0) * mix(1.0, 0.42, uNight), a); }` }));
  drops.frustumCulled = false; drops.renderOrder = 6; drops.userData.noAO = true; g.add(drops);
  longchamp.g = g; const c = K.world(M, 12, 0); longchamp.pos.set(c[0], (M.base - 6) / S, c[1]);
}
/* per frame: the water moves, and can be heard from the terraces */
function updateLongchamp(dt) {
  const L = longchamp; if (!L.g || !world.city || !L.g.parent) return;
  if (L.wat) { L.wat.offset.x += dt * 0.012; L.wat.offset.y += dt * 0.019; } if (L.streak) L.streak.offset.y += dt * 1.15;
  const A = audio.ctx, d = camera.position.distanceTo(L.pos), playing = game.state === 'play' || game.state === 'replay';
  if (A && audio.noiseBuf && !L.snd && d < L.R) { const src = A.createBufferSource(); src.buffer = audio.noiseBuf; src.loop = true; const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.35; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; const gn = A.createGain(); gn.gain.value = 0; src.connect(bp); bp.connect(lp); lp.connect(gn); gn.connect(audio.master); src.start(); L.snd = { src, gn }; }
  if (L.snd) { const k = clamp(1 - d / L.R, 0, 1); L.snd.gn.gain.setTargetAtTime(playing ? 0.16 * k * k : 0, A.currentTime, 0.15); }
}
/* is this spot (level metres, x east and z south) in the water of the palace: one of its basins, or the run of the cascade between them? */
function longchampWet(M, x, z, rad = 0) {
  const c = M.ax[0], s = M.ax[1], dx = x - M.x, dz = z - M.z, lx = dx * c + dz * s, lz = -dx * s + dz * c, R = M.rings || {};
  if (lx > -8 && lx < 46 && Math.abs(lz) < 9 + rad) return true;                                  // the fountain, the cascade, the middle basin and the falls, down the axis
  for (const k in R) { const r = R[k]; let inside = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > lz) !== (r[j][1] > lz) && lx < (r[j][0] - r[i][0]) * (lz - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside; if (inside) return true;
    for (const p of r) if (Math.hypot(p[0] - lx, p[1] - lz) < rad + 0.8) return true; }
  return false;
}
/* One of the two museums (Beaux-Arts on the left, Muséum on the right): a long bar parallel to the court, two end pavilions on the street
   side and the entrance pavilion on the court. +X runs down towards the boulevard; the street is some ten metres below the court. */
function buildLongchampWing(M, g, K) {
  const { std, mk, box, wall, faces, obb, prism } = K, stone = '#e4d8bf', sm = std(0xe4d8bf), zinc = std(0x8f989d, 0.45, 0.35), cs = -(M.side || 1);
  const L = Math.min(M.len, 64) - 1.2, sink = Math.max(2, M.base - M.low + 1.5), ye = M.eave - M.base, yr = M.top - M.base, yc = (M.court ?? M.base + 10) - M.base, hw = ye + sink, wB = 21, zB = -cs * 1.5;
  // a facade: from the eave down, an attic of small windows, the tall arched windows of the galleries, and the plain base that only the street side shows
  const facade = (w, bays, door) => { const o = [], bw = w / bays; for (let i = 0; i < bays; i++) { const x = i * bw + bw / 2; o.push([x - 1.25, hw - 12.6, 2.5, 6.6, 'arch'], [x - 0.9, hw - 4.6, 1.8, 2.3, 'panel'], [i * bw + 0.15, hw - 13.2, 0.55, 12.4, 'panel']); if (hw - 13.4 - sink > 5.5) o.push([x - 1.0, sink + 1.2, 2.0, Math.min(4.2, hw - 15.6 - sink), 'lancet']); }
    if (door) o.push([w / 2 - 1.7, Math.max(0.2, sink + yc - 0.2), 3.4, 6.2, 'door']);
    return wall(w, hw, stone, o, { ppm: 7, bands: hw > 18 ? 0 : 0 }); };
  const long_ = facade(L, 11), short_ = facade(wB, 3);
  box(g, L, hw, wB, 0, -sink, zB, faces(long_, short_, zinc, short_)); box(g, L + 1.0, 0.8, wB + 1.0, 0, ye, zB, sm); prism(g, wB - 0.6, Math.max(1.5, yr - ye - 1.2), L - 1.5, 0, ye + 0.8, zB, zinc, true);
  const pavL = facade(13, 2), pavS = facade(8.5, 1);
  for (const sx of [-1, 1]) { box(g, 13, hw + 0.3, 8.5, sx * (L / 2 - 6.5), -sink, -cs * 16, faces(pavS, pavL, zinc, pavL)); box(g, 13.8, 0.8, 9.3, sx * (L / 2 - 6.5), ye + 0.3, -cs * 16, sm); }
  const ent = facade(12, 1, true), entS = facade(10.5, 2); box(g, 12, hw + 2.2, 10.5, 0, -sink, cs * 14, faces(ent, entS, zinc, entS)); box(g, 12.8, 0.9, 11.3, 0, ye + 2.2, cs * 14, sm); prism(g, 10.5, 2.4, 12.4, 0, ye + 3.1, cs * 14, zinc, true);
  for (const sx of [-1, 1]) for (const dx of [2.6, 4.6]) { const m = mk(g, new THREE.CylinderGeometry(0.42, 0.48, ye - yc - 1.5, 12), std(0xf3eee2, 0.55), sx * dx, yc + (ye - yc - 1.5) / 2 + 0.6, cs * 19.6); m.castShadow = true; }
  box(g, 11, 0.6, 2.2, 0, yc, cs * 20, sm);
  obb(M, 0, zB, L, wB, -sink - 1, ye + 0.8); if (yr > ye + 1.2) obb(M, 0, zB, L - 2, wB * 0.55, ye + 0.8, yr);
  obb(M, 0, cs * 14, 12, 10.5, -sink - 1, ye + 3.2);
  for (const sx of [-1, 1]) obb(M, sx * (L / 2 - 6.5), -cs * 16, 13, 8.5, -sink - 1, ye + 1.1);
}
