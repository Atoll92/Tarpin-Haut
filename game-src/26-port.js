/* ------------------------------------------------------------------ a cruise ship at the quay of the J4
   The long north-west quay of the esplanade, behind the Villa Méditerranée, is where the liners that call at the old port side tie up:
   seen from the fort they close the view above the roofs of the J4. One ship, 228 m by 29 m, bow to the open sea, moored alongside.
   Invented ship (no real company): white hull, navy boot-top and funnel, five decks of balconies, orange lifeboats. Sizes in real metres
   times u = 1 / S. Marseille global only, built from the ground of the first district (the quay edge is found on it). */
const PAQUEBOT = { a: [-1545, 55], b: [-1300, -105], at: 150, L: 228, B: 29, name: 'MASSALIA' };      // the quay from its landward corner b to its seaward end a (metres, x east, z south); at: the middle of the ship, from b
const port = { key: '', g: null, lit: [], boxes: [], pos: new V3() };
function buildPort() {
  const on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '', C = port;
  if (key === C.key) return; if (key && dist.list && dist.cur !== 0) return;
  C.key = key; if (C.g) { disposeTree(C.g); scene.remove(C.g); C.g = null; } C.lit.length = 0;
  dropColliders(C.boxes);
  if (!key) return;
  const S = city.col.S, u = 1 / S, o = city.off, K = PAQUEBOT, L = K.L, B = K.B, hb = B / 2, sea = (0.4 - city.data.head.alt0) / S + o.y;
  const ql = Math.hypot(K.a[0] - K.b[0], K.a[1] - K.b[1]), dx = (K.a[0] - K.b[0]) / ql, dz = (K.a[1] - K.b[1]) / ql, nx = -dz, nz = dx;                       // d: along the quay towards the sea end; n: off the quay, over the water
  const gy = (x, z) => cityGround(x / S + o.x, z / S + o.z);
  let edge = -1e9, quay = 0, nq = 0;                                                                                                                          // how far the quay wall stands off the line drawn on the map, and its height
  for (let t = K.at - L * 0.42; t <= K.at + L * 0.42; t += L * 0.12) { const px = K.b[0] + dx * t, pz = K.b[1] + dz * t;
    for (let s = -40; s <= 60; s += 1) if (gy(px + nx * s, pz + nz * s) <= sea + 0.1 * u) { edge = Math.max(edge, s); quay += (gy(px + nx * (s - 6), pz + nz * (s - 6)) - sea) * S; nq++; break; } }
  if (!nq) { edge = 14; quay = 2.2; nq = 1; } quay = clamp(quay / nq, 1, 4);
  const off = edge + 1.6 + hb, cx = K.b[0] + dx * K.at + nx * off, cz = K.b[1] + dz * K.at + nz * off, G_ = C.g = new THREE.Group();
  G_.position.set(cx / S + o.x, sea, cz / S + o.z); G_.rotation.y = Math.atan2(-dz, dx); scene.add(G_); C.pos.copy(G_.position);                                // local +X: the bow; local +Z: the sea side; the quay is at -Z
  // ---- materials
  const white = flat(0xf3f2ee, 0.55), navy = flat(0x1b2a49, 0.5, 0.1), teak = flat(0xb08a5e, 0.85), orange = flat(0xe8731a, 0.6), dark = flat(0x1a2027, 0.25, 0.4), grey = flat(0x8d949b, 0.5, 0.5);
  const bays = 8, rows = 4, tile = (lit) => { const c = newCanvas(512, 256), x = c.getContext('2d'), bw = 512 / bays, bh = 256 / rows; x.fillStyle = lit ? '#000' : '#f1f0eb'; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < rows; r++) for (let b = 0; b < bays; b++) { const X = b * bw, Y = r * bh, v = ((b * 7 + r * 13 + b * r * 3) % 10) / 10;
      if (lit) { if (v < 0.45) { x.fillStyle = v < 0.2 ? '#ffd9a0' : '#ffe9c4'; x.fillRect(X + bw * 0.1, Y + bh * 0.1, bw * 0.8, bh * 0.5); x.fillStyle = 'rgba(255,217,160,0.35)'; x.fillRect(X + bw * 0.06, Y + bh * 0.6, bw * 0.88, bh * 0.32); } continue; }
      x.fillStyle = '#27323c'; x.fillRect(X + bw * 0.1, Y + bh * 0.1, bw * 0.8, bh * 0.52);                                                                     // the glass door, in the shade of the deck above
      x.fillStyle = 'rgba(150,186,204,0.92)'; x.fillRect(X + bw * 0.04, Y + bh * 0.6, bw * 0.92, bh * 0.32); x.fillStyle = '#fbfaf6'; x.fillRect(X, Y + bh * 0.57, bw, bh * 0.045);      // the glass balustrade and its rail
      x.fillStyle = '#d5d4ce'; x.fillRect(X, Y + bh * 0.93, bw, bh * 0.07); x.fillStyle = '#fbfaf6'; x.fillRect(X, Y, 3, bh * 0.6); }
    const t = toTex(c, !lit ? true : true, true); t.anisotropy = ANISO; return t; };
  const balc = new THREE.MeshStandardMaterial({ map: tile(false), emissiveMap: tile(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.45, metalness: 0.1 });
  const band = (lit) => { const c = newCanvas(256, 64), x = c.getContext('2d'); x.fillStyle = lit ? '#000' : '#f1f0eb'; x.fillRect(0, 0, 256, 64); x.fillStyle = lit ? '#ffe2b0' : '#1d2730'; x.fillRect(0, 14, 256, 34);
    x.fillStyle = lit ? '#000' : '#f1f0eb'; for (let i = 0; i < 8; i++) x.fillRect(i * 32, 14, lit ? (i % 3 ? 3 : 20) : 3, 34); const t = toTex(c, true, true); t.anisotropy = ANISO; return t; };
  const win = new THREE.MeshStandardMaterial({ map: band(false), emissiveMap: band(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3, metalness: 0.3 });
  const ports = (() => { const c = newCanvas(256, 64), x = c.getContext('2d'); x.fillStyle = '#f1f0eb'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#1d2730'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32 + i * 64, 32, 11, 0, 7); x.fill(); } const t = toTex(c, true, true); t.anisotropy = ANISO; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); })();
  C.lit.push(balc, win);
  const P = { white: [], navy: [], teak: [], orange: [], dark: [], grey: [], balc: [], win: [], ports: [] }, MAT = { white, navy, teak, orange, dark, grey, balc, win, ports };
  const box = (k, w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w * u, h * u, d * u); g.translate(x * u, (y + h / 2) * u, z * u); P[k].push(g); };
  const strip = (k, w, h, x, y, z, ry, ru, rv) => { const g = new THREE.PlaneGeometry(w * u, h * u), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv); g.rotateY(ry); g.translate(x * u, (y + h / 2) * u, z * u); P[k].push(g); };
  const sides = (k, x0, x1, y, h, z, per) => { const w = x1 - x0; for (const s of [-1, 1]) strip(k, w, h, (x0 + x1) / 2, y, s * (z + 0.04), s > 0 ? 0 : Math.PI, w / per[0], h / per[1]); };
  // ---- the hull: a plan outline pushed up; the bow leans out as it rises
  const half = (x) => x > 55 ? hb * Math.pow(Math.max(0, 1 - (x - 55) / 59), 0.62) : x < -96 ? hb * (0.86 + 0.14 * Math.pow(Math.max(0, (x + 114) / 18), 0.6)) : hb, out = [];
  for (let x = -114; x <= 114; x += 3) out.push([x, half(x)]);
  const sh = new THREE.Shape(); out.forEach(([x, w], i) => (i ? sh.lineTo(x * u, w * u) : sh.moveTo(x * u, w * u))); for (let i = out.length - 1; i >= 0; i--) sh.lineTo(out[i][0] * u, -out[i][1] * u);
  const hull = (y0, y1, mat, rake) => { const g = new THREE.ExtrudeGeometry(sh, { depth: (y1 - y0) * u, bevelEnabled: false, steps: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y0 * u, 0); const p = g.attributes.position;       // the shape's y became -z: mirrored, which a symmetric hull does not mind
    if (rake) for (let i = 0; i < p.count; i++) { const x = p.getX(i) / u, k = (p.getY(i) / u - y0) / (y1 - y0); if (x > 60) p.setX(i, (x + (x - 60) / 54 * rake * k) * u); else if (x < -100) p.setX(i, (x - (-100 - x) / 14 * 2.5 * k) * u); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; G_.add(m); };
  hull(-2.5, 1.5, navy, 0); hull(1.5, 14.5, white, 7); box('grey', 190, 0.25, B - 0.6, -6, 14.5, 0);
  sides('ports', -92, 52, 3.6, 2.4, hb, [12, 2.4]); sides('ports', -92, 52, 7.2, 2.4, hb, [12, 2.4]); sides('win', -88, 50, 10.6, 3, hb, [6, 3]);
  // ---- five decks of cabins, stepped back at both ends, then two decks of saloons and the bridge
  for (let i = 0; i < 5; i++) { const x0 = -98 + i * 4.5, x1 = 86 - i * 3.2, y = 14.5 + i * 3; box('white', x1 - x0, 3, B - 1.2, (x0 + x1) / 2, y, 0); sides('balc', x0 + 2, x1 - 6, y, 3, hb - 0.6, [24, 12]); box('teak', 4.5, 0.12, B - 2.4, x0 - 2.2, y, 0); }
  box('white', 148, 5.6, B - 4, -6, 29.5, 0); sides('win', -78, 66, 29.9, 2.4, hb - 2, [6, 2.4]); sides('win', -74, 60, 32.4, 2.2, hb - 2, [6, 2.2]);
  box('white', 13, 5.5, B + 5, 77.5, 26.6, 0); strip('win', B + 4.6, 2.3, 84.06, 28.7, 0, Math.PI / 2, (B + 4.6) / 6, 1); sides('win', 71.5, 83.5, 28.7, 2.3, hb + 2.5, [6, 2.3]);
  box('teak', 150, 0.15, B - 4.4, -6, 35.1, 0); box('dark', 30, 0.3, 11, -8, 35.15, 0);
  { const g = new THREE.PlaneGeometry(26 * u, 8 * u); g.rotateX(-Math.PI / 2); g.translate(-8 * u, 35.5 * u, 0); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2c9fc0, roughness: 0.08, metalness: 0.1, emissive: 0x1a6f8a, emissiveIntensity: 0.25 })); G_.add(m); }
  for (const s of [-1, 1]) box('dark', 120, 1.3, 0.08, -8, 35.2, s * (hb - 2.3));                                                                                // the glass windbreak of the sun deck
  // ---- funnel, masts, domes
  { const g = new THREE.CylinderGeometry(4.2 * u, 6.2 * u, 13 * u, 10); g.scale(1.9, 1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - (p.getY(i) / u + 6.5) * 0.28 * u); g.translate(-52 * u, 41.9 * u, 0); P.navy.push(g);
    const b = new THREE.CylinderGeometry(4.75 * u, 5.25 * u, 1.6 * u, 10); b.scale(1.9, 1, 1); b.translate(-54.6 * u, 44.6 * u, 0); P.white.push(b);
    const t = new THREE.CylinderGeometry(3.9 * u, 4.1 * u, 0.6 * u, 10); t.scale(1.9, 1, 1); t.translate(-55.5 * u, 48.6 * u, 0); P.dark.push(t); }
  { const g = new THREE.CylinderGeometry(0.35 * u, 0.9 * u, 13 * u, 8); g.translate(64 * u, 41.6 * u, 0); P.white.push(g); box('white', 0.5, 0.5, 14, 64, 43.5, 0); box('white', 3.2, 0.5, 0.8, 64, 46, 0);
    for (const [x, z, r] of [[52, 0, 2.3], [20, 7, 1.7], [20, -7, 1.7], [-30, 0, 2]]) { const s = new THREE.SphereGeometry(r * u, 14, 10); s.translate(x * u, (35.2 + r * 1.25) * u, z * u); P.white.push(s); const c = new THREE.CylinderGeometry(r * 0.5 * u, r * 0.6 * u, r * 0.6 * u, 8); c.translate(x * u, (35.2 + r * 0.3) * u, z * u); P.white.push(c); } }
  // ---- lifeboats, hung over the side under the cabin decks
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -70 + i * 22; { const g = new THREE.CapsuleGeometry(1.5 * u, 6.5 * u, 4, 10); g.rotateZ(Math.PI / 2); g.translate(x * u, 12.4 * u, s * (hb + 1.2) * u); P.orange.push(g); }
    box('white', 7.2, 0.8, 2.4, x, 13.4, s * (hb + 1.2)); for (const e of [-3.6, 3.6]) box('grey', 0.3, 3.6, 2.2, x + e, 11.8, s * (hb + 0.6)); }
  // ---- alongside: bollards on the quay, mooring lines, a gangway down to the quay
  const qz = -(hb + 1.6), line = (a, b, r = 0.09) => { const A = new V3(...a).multiplyScalar(u), Bv = new V3(...b).multiplyScalar(u), d = Bv.clone().sub(A), g = new THREE.CylinderGeometry(r * u, r * u, d.length(), 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize())); g.translate(...A.addScaledVector(d, 0.5).toArray()); P.grey.push(g); };
  for (const [hx, bx] of [[104, 122], [100, 84], [96, 70], [-100, -118], [-98, -84], [-94, -70]]) { const hz = -half(hx) * (hx > 60 ? 0.75 : 0.98); line([hx, 11.5, hz], [bx, quay + 0.5, qz - 2.5]); { const g = new THREE.CylinderGeometry(0.32 * u, 0.4 * u, 0.7 * u, 8); g.translate(bx * u, (quay + 0.35) * u, (qz - 2.5) * u); P.dark.push(g); } }
  { const a = [-34, 6.4, -hb - 1.1], b = [-20, quay + 0.4, -hb - 3.2], A = new V3(...a), Bv = new V3(...b), d = Bv.clone().sub(A), g = new THREE.BoxGeometry(d.length() * u, 0.25 * u, 1.3 * u); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(1, 0, 0), d.clone().normalize())); g.translate(...A.addScaledVector(d, 0.5).multiplyScalar(u).toArray()); P.grey.push(g); box('dark', 2.6, 2.3, 0.1, -35.5, 5.4, -hb - 0.02); }
  for (const k in P) if (P[k].length) { const m = new THREE.Mesh(mergeGeometries(P[k], false), MAT[k]); m.castShadow = k !== 'balc' && k !== 'win' && k !== 'ports'; m.receiveShadow = true; G_.add(m); for (const g of P[k]) g.dispose(); }
  // ---- her name: on both bows and across the stern, with her home port
  const label = (txt, sub) => { const c = newCanvas(1024, 256), x = c.getContext('2d'); x.clearRect(0, 0, 1024, 256); x.fillStyle = '#1b2a49'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${sub ? 150 : 190}px "Big Shoulders Display", "Arial Narrow", sans-serif`; x.fillText(txt, 512, sub ? 92 : 128, 980); if (sub) { x.font = '600 70px Barlow, Arial, sans-serif'; x.fillText(sub, 512, 205); } const t = toTex(c, true, false); t.anisotropy = ANISO; return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }); };
  const nm = label(K.name), st = label(K.name, 'MARSEILLE'), plate = (mat, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w * u, h * u), mat); m.position.set(x * u, y * u, z * u); m.rotation.y = ry; G_.add(m); };
  { const x = 70, w0 = half(x - 9), w1 = half(x + 9), a = Math.atan2(w0 - w1, 18), y = 11.3, lean = (x - 60) / 54 * 7 * ((y - 1.5) / 13); for (const s of [-1, 1]) plate(nm, 18, 4.5, x + lean, y, s * (half(x) + 0.12), s > 0 ? a : Math.PI - a); }
  plate(st, 13, 3.2, -116.4, 9.5, 0, -Math.PI / 2);
  // ---- what stops a drone: the hull and the decks, in slices across the ship (boxes squared to the world's axes)
  const cs = Math.cos(G_.rotation.y), sn = Math.sin(G_.rotation.y), wpt = (x, z) => [G_.position.x + (x * cs + z * sn) * u, G_.position.z + (-x * sn + z * cs) * u];
  const solid = (x0, x1, w, y0, y1) => { const n = Math.ceil((x1 - x0) / 9); for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, xs = [], zs = []; for (const [x, z] of [[a, -w], [a, w], [b, -w], [b, w]]) { const p = wpt(x, z); xs.push(p[0]); zs.push(p[1]); }
    const pad = (Math.max(...xs) - Math.min(...xs) - Math.max(b - a, 2 * w) * u) * 0.3, c = { min: [Math.min(...xs) + pad, sea + y0 * u, Math.min(...zs) + pad], max: [Math.max(...xs) - pad, sea + y1 * u, Math.max(...zs) - pad], dogIgnore: true }; world.colliders.push(c); C.boxes.push(c); } };
  for (let x = -114; x < 114; x += 12) solid(x, x + 12, Math.max(1.5, half(x + 6)), -2, 14.5);
  solid(-96, 84, hb - 0.6, 14.5, 23.5); solid(-88, 78, hb - 0.6, 23.5, 29.5); solid(-80, 68, hb - 2, 29.5, 35.3); solid(-60, -44, 4, 35.3, 48.5); solid(71, 84, hb + 2.5, 26.6, 32.1);
}
function updatePort() {
  buildPort(); const C = port; if (!C.g) return; keepColliders(C.boxes);
  const n = amb.uni.uNight.value; for (const m of C.lit) m.emissiveIntensity = n * 0.9;
}
