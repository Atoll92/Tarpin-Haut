/* ------------------------------------------------------------------ the J4: MUCEM, Villa Méditerranée, the two footbridges of the Fort Saint-Jean
   Models in real metres, in the monument's frame (+X: its front), placed by buildMonuments from the pack (OpenStreetMap outline, LiDAR heights).
   The MUCEM is a dark glass box inside a concrete fishnet: the net wraps the two sunny sides (towards the fort and towards the channel) and the roof. */
/* What the photographs of Matthieu Colin (matthieucolin.com, used with his leave, credited in the menu) say of it, and the model follows:
   by day the net is anthracite concrete, grey in the sun (about 133, 136, 140 on his picture of the roof), cast in panels, each a tangle of
   small uneven cells with thin struts, dozens to a panel, some run together into long ones; by night it is lit blue from behind, with
   brighter points where the projectors stand along the ramps, while the glazed sides show the warm light of the rooms, floor by floor,
   and the five letters of the name stand high at the end of the entrance side. */
const mucem = { net: null, glass: null, glow: null };
function mucemNet() { if (!mucem.net) for (const _ of mucemNetGen()) { /* all at once */ } return mucem.net; }
function* mucemNetGen() {                                                   // the fishnet: a tile of 12 m, panels of 3 m by 6 m, cells of half a metre with struts of a hand's width; alpha carries the holes
  if (mucem.net) return;
  const N = LITE ? 512 : 1024, invN = 1 / N, G = 24, c = newCanvas(N), x = c.getContext('2d'), im = x.createImageData(N, N), px = im.data;
  const pxs = new Float64Array(G * G), pys = new Float64Array(G * G);
  let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let j = 0, idx = 0; j < G; j++) for (let i = 0; i < G; i++, idx++) { pxs[idx] = (i + 0.08 + rnd() * 0.84) / G; pys[idx] = (j + 0.08 + rnd() * 0.84) / G; }
  const joined = (a, b) => { const lo = a < b ? a : b, hi = a < b ? b : a; let h = (lo * 73856093) ^ (hi * 19349663); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) % 100 < 24; };      // one wall in four is left out: two cells run into one long one
  const rows = new Int32Array(5), cols = new Int32Array(5);
  for (let yy = 0; yy < N; yy++) {
    const v = yy * invN, cj = (v * G) | 0, fv = (v * 2) % 1, jointV = (fv < 1 - fv ? fv : 1 - fv) * 6 < 0.045;
    for (let q = 0; q < 5; q++) rows[q] = ((cj + q - 2 + G) % G) * G;
    const rowK = yy * N;
    for (let xx = 0; xx < N; xx++) {
      const u = xx * invN, fu = (u * 4) % 1, joint = jointV || (fu < 1 - fu ? fu : 1 - fu) * 3 < 0.045;       // the edge of a panel: a straight strut all round
      let strut = joint;
      if (!strut) {
        const ci = (u * G) | 0;
        for (let q = 0; q < 5; q++) cols[q] = (ci + q - 2 + G) % G;
        let d1 = 9, d2 = 9, i1 = -1, i2 = -1;
        for (let dj = 0; dj < 5; dj++) {
          const r = rows[dj];
          for (let di = 0; di < 5; di++) {
            const id = r + cols[di];
            let dx = pxs[id] - u; if (dx < 0) dx = -dx; if (dx > 0.5) dx = 1 - dx;
            let dy = pys[id] - v; if (dy < 0) dy = -dy; if (dy > 0.5) dy = 1 - dy;
            const sx = dx * 1.2, d = sx * sx + dy * dy;                                                        // cells a little taller than wide, as on the building
            if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = id; } else if (d < d2) { d2 = d; i2 = id; }
          }
        }
        const e = (Math.sqrt(d2) - Math.sqrt(d1)) * G;
        strut = e < 0.24 && !joined(i1, i2);
      }
      const k = (rowK + xx) * 4, g = 86 + ((xx * 7 + yy * 13) % 11);
      px[k] = g; px[k + 1] = g + 3; px[k + 2] = g + 8; px[k + 3] = strut ? 255 : 0;
    }
    if ((yy & 31) === 31) yield;
  }
  x.putImageData(im, 0, 0); const t = toTex(c, true, true); t.anisotropy = ANISO; mucem.net = t;
}
function mucemGlow() {                                                       // how the light falls on the net at night: a blue wash, brighter round each projector, in rows at the height of the ramps
  if (mucem.glow) return mucem.glow;
  const c = newCanvas(256, 96), x = c.getContext('2d'); x.fillStyle = '#4a4a4a'; x.fillRect(0, 0, 256, 96);
  let s = 4242; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (const row of [0.24, 0.52, 0.8]) for (let i = 0; i < 9; i++) { const px = (i + 0.2 + rnd() * 0.6) / 9 * 256, py = (row + (rnd() - 0.5) * 0.1) * 96, r = 12 + rnd() * 16, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,255,255,${0.5 + rnd() * 0.4})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
  const t = toTex(c, false, false); mucem.glow = t; return t;
}
function mucemGlass(wM, hM, floors, opt = {}) {                              // a curtain wall: dark panes, floor edges, thin mullions; pale branching columns behind it when asked
  const ppm = 10, c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'), W = c.width, H = c.height;
  x.fillStyle = opt.base || '#1b242c'; x.fillRect(0, 0, W, H);
  for (let i = 0; i * 1.6 < wM; i++) for (let f = 0; f < floors; f++) { const v = Math.random(); x.fillStyle = `rgba(${90 + v * 60 | 0},${120 + v * 60 | 0},${140 + v * 60 | 0},${0.05 + v * 0.13})`; x.fillRect(i * 1.6 * ppm, f * H / floors, 1.6 * ppm, H / floors); }
  if (opt.trees) { x.strokeStyle = 'rgba(150,154,152,0.5)'; x.lineCap = 'round';
    for (let u = 1.5; u < wM - 1; u += 2.6 + Math.random() * 1.6) { const lean = (Math.random() - 0.5) * 2.2, fork = hM * (0.35 + Math.random() * 0.3), X0 = u * ppm, X1 = (u + lean) * ppm;
      x.lineWidth = 0.34 * ppm; x.beginPath(); x.moveTo(X0, H); x.lineTo(X1, H - fork * ppm); x.stroke();
      x.lineWidth = 0.24 * ppm; for (const sgn of [-1, 1]) { x.beginPath(); x.moveTo(X1, H - fork * ppm); x.lineTo(X1 + sgn * (0.5 + Math.random() * 1.1) * ppm, 0); x.stroke(); } } }
  x.fillStyle = 'rgba(12,14,16,0.9)'; for (let f = 1; f < floors; f++) x.fillRect(0, f * H / floors - 0.18 * ppm, W, 0.36 * ppm);
  x.fillStyle = 'rgba(10,12,14,0.55)'; for (let u = 0; u < wM; u += 1.6) x.fillRect(u * ppm, 0, Math.max(1, 0.06 * ppm), H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(120,160,190,0.16)'); g.addColorStop(0.6, 'rgba(120,160,190,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);       // the sky caught high on the glass
  const name = (cx, a) => { if (!opt.sign) return; const fs = Math.min(2.1, hM / floors * 0.42) * ppm, left = opt.sign === 'left'; cx.save(); cx.globalAlpha = a; cx.fillStyle = '#f6f5f0'; cx.textBaseline = 'middle'; cx.textAlign = left ? 'left' : 'right'; cx.font = `600 ${fs}px Barlow, "Helvetica Neue", Arial, sans-serif`; try { cx.letterSpacing = `${fs * 0.42}px`; } catch { /* older browsers: plain spacing */ } cx.fillText('MUCEM', left ? 2.2 * ppm : W - 2.2 * ppm, H / floors * 0.36); cx.restore(); };
  name(x, 0.92);
  const t = toTex(c, true, false); t.anisotropy = ANISO; const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.16, metalness: 0.55, envMapIntensity: 1.25 });
  if (opt.rooms) {                                                           // the rooms behind the glass, for the night: lit or dark by stretches of a few bays, the ground floor the brightest
    const e = newCanvas(W, H), y = e.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
    for (let f = 0; f < floors; f++) for (let u = 0; u < wM;) { const span = 1.6 * (2 + Math.floor(Math.random() * 6)), lit = Math.random() < (f === floors - 1 ? 0.92 : 0.7), v = lit ? 0.35 + Math.random() * 0.65 : 0.03;
      const gr = y.createLinearGradient(0, f * H / floors, 0, (f + 1) * H / floors); gr.addColorStop(0, `rgba(255,236,205,${v * 0.75})`); gr.addColorStop(0.3, `rgba(255,232,196,${v})`); gr.addColorStop(1, `rgba(255,214,170,${v * 0.6})`); y.fillStyle = gr; y.fillRect(u * ppm, f * H / floors + 0.3 * ppm, span * ppm - 0.12 * ppm, H / floors - 0.5 * ppm); u += span; }
    y.fillStyle = 'rgba(0,0,0,0.6)'; for (let u = 0; u < wM; u += 1.6) y.fillRect(u * ppm, 0, Math.max(1, 0.08 * ppm), H);
    if (opt.sign) { y.fillStyle = 'rgba(0,0,0,0.8)'; y.fillRect(opt.sign === 'left' ? 0 : W - 17 * ppm, 0, 17 * ppm, H / floors * 0.72); } name(y, 1);      // the glass is dark behind the letters, as on his picture at dusk
    mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = toTex(e, true, false); mat.emissiveIntensity = 0; amb.night.push({ mat, key: 'emissiveIntensity', day: 0, night: 1.5 });
  }
  return mat;
}
function buildMucem(M, g, K) {
  const { std, mk, box } = K, H = M.top - M.base, s = M.side / 2, core = Math.min(26, s - 7), net = mucemNet();
  const conc = std(0x3d4248, 0.82), deckM = std(0x8a8c88, 0.9), dark = std(0x15181b, 0.9);
  const lattice = (wM, hM) => { const m = new THREE.MeshStandardMaterial({ map: net.clone(), color: 0xffffff, roughness: 0.88, alphaTest: 0.2, alphaToCoverage: true, side: THREE.DoubleSide, emissive: 0x0a5ed0, emissiveMap: mucemGlow(), emissiveIntensity: 0 }); m.map.repeat.set(wM / 12, hM / 12); m.map.needsUpdate = true; amb.night.push({ mat: m, key: 'emissiveIntensity', day: 0, night: 1.05 }); return m; };
  const pane = (wM, hM, mat, px, py, pz, ry, rx = 0) => { const m = mk(g, new THREE.PlaneGeometry(wM, hM), mat, px, py, pz); m.rotation.set(rx, ry, 0, 'YXZ'); return m; };
  // the glass box inside, its lit core at night
  const gl = mucemGlass(core * 2, H - 2.2, 3); gl.emissive = new THREE.Color(0x1c6fc4); gl.emissiveMap = gl.map; gl.emissiveIntensity = 0; amb.night.push({ mat: gl, key: 'emissiveIntensity', day: 0, night: 4 });
  box(g, core * 2, H - 2.2, core * 2, 0, 0, 0, [gl, gl, dark, dark, gl, gl]);
  // the two glazed sides: towards the Villa (-X, north) and towards the esplanade (-Z, east: the entrance), the branching columns seen through the glass
  const eastIsX = -M.ax[0] > M.ax[1], gwX = mucemGlass(s * 2, H - 1.5, 3, { trees: true, base: '#202a31', rooms: true, sign: eastIsX ? 'right' : '' }), gwZ = mucemGlass(s * 2, H - 1.5, 3, { trees: true, base: '#202a31', rooms: true, sign: eastIsX ? '' : 'left' });      // the name on the side turned to the east, at the end that meets the net
  pane(s * 2, H - 1.5, gwX, -s, (H - 1.5) / 2, 0, -Math.PI / 2); pane(s * 2, H - 1.5, gwZ, 0, (H - 1.5) / 2, -s, Math.PI);
  // the projectors behind the net, along the ramps: points of light that only show at night
  { const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.85, 1.7), transparent: true, opacity: 0, depthWrite: false }), lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), lampM, 54), m4 = new THREE.Matrix4(); let k = 0, sd2 = 911; const r2 = () => { sd2 = (sd2 * 1664525 + 1013904223) >>> 0; return sd2 / 4294967296; };
    for (const side of [0, 1]) for (const y of [1.2, H * 0.34 + 1.1, H * 0.67 + 1.1]) for (let i = 0; i < 9; i++) { const along = -s + 3 + (i + r2() * 0.7) * (2 * s - 6) / 9, off = s - 1.3; m4.makeTranslation(side ? along : off, y + r2() * 0.8, side ? off : along); lamps.setMatrixAt(k++, m4); }
    lamps.count = k; lamps.userData.noAO = true; g.add(lamps); amb.night.push({ mat: lampM, key: 'opacity', day: 0, night: 1 }); }
  // the fishnet on the two other sides, and the slanting columns of the ramps behind it
  pane(s * 2, H + 0.4, lattice(s * 2, H + 0.4), s, (H + 0.4) / 2 - 0.4, 0, Math.PI / 2); pane(s * 2, H + 0.4, lattice(s * 2, H + 0.4), 0, (H + 0.4) / 2 - 0.4, s, 0);
  const col = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.26, 1, 6), std(0x565b60, 0.8), 64), mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0, sd = 77; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  for (const side of [0, 1]) for (let i = 0; i < 32; i++) { const along = -s + 1.5 + (i + rnd() * 0.6) * (2 * s - 3) / 32, off = s - 1.6 - (i % 2) * 2.6, hh = H - 1.6;
    e.set((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3); q.setFromEuler(e); mat4.compose(new THREE.Vector3(side ? along : off, hh / 2, side ? off : along), q, new THREE.Vector3(1, hh * 1.03, 1)); col.setMatrixAt(n++, mat4); }
  col.count = n; col.castShadow = true; g.add(col);
  // floors of the ramps, seen through the net; the frame that holds it
  for (const y of [H * 0.34, H * 0.67]) { box(g, s - core - 0.6, 0.3, s * 2 - 1, core + (s - core) / 2, y, 0, conc); box(g, s * 2 - 1, 0.3, s - core - 0.6, 0, y, core + (s - core) / 2, conc); }
  for (const [px, pz] of [[s, s], [s, -s], [-s, s], [-s, -s]]) box(g, 0.7, H, 0.7, px * 0.995, 0, pz * 0.995, conc);
  for (const y of [0, H - 0.5]) { box(g, s * 2, 0.5, 0.6, 0, y, s - 0.3, conc); box(g, s * 2, 0.5, 0.6, 0, y, -s + 0.3, conc); box(g, 0.6, 0.5, s * 2, s - 0.3, y, 0, conc); box(g, 0.6, 0.5, s * 2, -s + 0.3, y, 0, conc); }
  // the roof: a terrace under the net, open to the sky over the sunken deck
  const [hx0, hx1, hz0, hz1] = M.hole || [-14, 8, 8, 22];
  box(g, s * 2 - 0.6, 0.4, s * 2 - 0.6, 0, H - 2.2, 0, deckM); box(g, hx1 - hx0, 0.3, hz1 - hz0, (hx0 + hx1) / 2, H - 1.75, (hz0 + hz1) / 2, std(0x6f6a62, 0.9));
  const roof = (x0, x1, z0, z1) => { if (x1 - x0 < 0.5 || z1 - z0 < 0.5) return; pane(x1 - x0, z1 - z0, lattice(x1 - x0, z1 - z0), (x0 + x1) / 2, H, (z0 + z1) / 2, 0, -Math.PI / 2); };
  roof(-s, s, -s, hz0); roof(-s, s, hz1, s); roof(-s, hx0, hz0, hz1); roof(hx1, s, hz0, hz1);
  for (const [bx, bz, bw, bd] of [[(hx0 + hx1) / 2, hz0, hx1 - hx0, 0.3], [(hx0 + hx1) / 2, hz1, hx1 - hx0, 0.3], [hx0, (hz0 + hz1) / 2, 0.3, hz1 - hz0], [hx1, (hz0 + hz1) / 2, 0.3, hz1 - hz0]]) box(g, bw, 2.2, bd, bx, H - 2.2, bz, conc);
}
function cosquerSign(wM, hM) {                                               // the glazed side of the upright part: greenish glass in tall panes, the name of the museum it houses in thin white letters
  const ppm = 12, c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'), W = c.width, H = c.height;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f7f7c'); g.addColorStop(0.55, '#3e5a5b'); g.addColorStop(1, '#24393d'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let u = 0; u < wM; u += 1.5) { const v = Math.random(); x.fillStyle = `rgba(${150 + v * 60 | 0},${185 + v * 40 | 0},${180 + v * 40 | 0},${0.04 + v * 0.1})`; x.fillRect(u * ppm, 0, 1.5 * ppm, H); }
  x.fillStyle = 'rgba(16,24,26,0.85)'; for (let u = 1.5; u < wM; u += 1.5) x.fillRect(u * ppm - 1, 0, 2, H); for (let v = 3.4; v < hM; v += 3.4) x.fillRect(0, H - v * ppm - 1.5, W, 3);
  const fs = Math.min(H * 0.34, W * 0.2); x.fillStyle = '#f4f3ee'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `300 ${fs}px Barlow, "Helvetica Neue", Arial, sans-serif`;
  x.save(); x.translate(W / 2, H * 0.36); x.scale(0.82, 1.5); x.fillText('cosquer', 0, 0); x.restore();
  x.font = `600 ${fs * 0.2}px Barlow, "Helvetica Neue", Arial, sans-serif`; try { x.letterSpacing = `${fs * 0.07}px`; } catch { /* older browsers: plain spacing */ } x.fillText('MÉDITERRANÉE', W / 2, H * 0.36 + fs * 0.42);
  const t = toTex(c, true, false); t.anisotropy = ANISO;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.16, metalness: 0.25, envMapIntensity: 1.1 });
}
function buildVillaMed(M, g, K) {                                            // the Villa Méditerranée: a white C, its top floor thrown 36 m out over a basin, towards the open sea (north-north-west); +X is that way
  const { std, mk, box, obb } = K, H = M.top - M.base, L = M.len, W = M.wid, back = Math.min(24, L * 0.4), th = 5.6;
  const white = std(0xf1f0ea, 0.55), gl = mucemGlass(L - 6, 1.9, 1, { base: '#18222b' }), tip = mucemGlass(W - 5, 3.4, 1, { base: '#1d2a34' }), hall = mucemGlass(W - 8, 6.5, 1, { base: '#1f2b33' });
  for (const [m, c, v] of [[gl, 0xf2f6ff, 1.25], [tip, 0xf2f6ff, 1.1], [hall, 0xffe2b8, 0.7]]) { m.emissive = new THREE.Color(c); m.emissiveIntensity = 0; amb.night.push({ mat: m, key: 'emissiveIntensity', day: 0, night: v }); }      // at dusk the flying floor glows a cold white from inside, the hall warmer (Matthieu Colin's picture)
  box(g, back, H, W, -L / 2 + back / 2, 0, 0, white);                                                                 // the upright part, landward
  box(g, L, th, W, 0, H - th, 0, white);                                                                              // the flying floor
  box(g, L - 6, 1.9, W + 0.16, 0, H - th + 1.9, 0, [white, white, white, white, gl, gl]); box(g, 0.2, 3.4, W - 5, L / 2 + 0.02, H - th + 1.1, 0, [tip, tip, white, white, white, white]);
  box(g, 8, 6.5, W - 8, -L / 2 + back + 4, 0, 0, [hall, hall, white, white, hall, hall]);                             // the glazed hall under the overhang
  box(g, back - 1.2, H - 1.4, 0.2, -L / 2 + back / 2, 0.5, -W / 2 - 0.06, [white, white, white, white, white, cosquerSign(back - 1.2, H - 1.4)]);      // the glass side that looks at the MUCEM, with the sign of the Cosquer cave museum
  const slot = std(0x1c2228, 0.3, 0.2); for (const [y, z0, z1] of [[H * 0.74, -W * 0.36, W * 0.02], [H * 0.56, -W * 0.3, W * 0.32], [H * 0.38, -W * 0.38, -W * 0.1], [H * 0.38, W * 0.04, W * 0.36], [H * 0.2, -W * 0.2, W * 0.18]]) box(g, 0.14, 0.85, z1 - z0, -L / 2 - 0.03, y, (z0 + z1) / 2, slot);      // the slot windows of the landward end
  const wat = new THREE.MeshStandardMaterial({ color: 0x1f6f7c, roughness: 0.07, metalness: 0.15, envMapIntensity: 1.3 }), basin = mk(g, new THREE.PlaneGeometry(L - back - 6, W + 6), wat, (back + 8) / 2 - 1, 0.35, 0); basin.rotation.x = -Math.PI / 2;
  box(g, L - back - 5, 0.5, W + 7, (back + 8) / 2 - 1, -0.25, 0, std(0xc9c6bd, 0.9));
  obb(M, -L / 2 + back / 2, 0, back, W, -1, H); obb(M, 0, 0, L, W, H - th, H); obb(M, -L / 2 + back + 4, 0, 8, W - 8, -1, 6.5);
}
function buildPasserelle(M, g, K) {                                          // a footbridge of dark fibre concrete: one thin span, a deck between two solid parapets
  const { std, mk, obb } = K, L = M.len, rise = M.y1 - M.y0, ang = Math.atan2(rise, L), LL = Math.hypot(L, rise), dark = std(0x2f3237, 0.7), span = new THREE.Group();
  span.position.set(0, M.y0, 0); span.rotation.z = ang; g.add(span);
  const part = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark); m.position.set(LL / 2, y, z); m.castShadow = m.receiveShadow = true; span.add(m); };
  part(LL, 0.3, M.wid, -0.15, 0); part(LL, 1.25, 0.12, 0.475, M.wid / 2); part(LL, 1.25, 0.12, 0.475, -M.wid / 2); part(LL, 0.55, 0.5, -0.5, 0);
  const n = Math.max(3, Math.ceil(L / 10));
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, ya = M.y0 + rise * a, yb = M.y0 + rise * b; obb(M, L * (a + b) * 0.5, 0, L / n, M.wid, Math.min(ya, yb) - 0.55, Math.max(ya, yb) + 1.1); }
}
function buildPharo(M, g, K) {                                               // Palais du Pharo: a Second Empire U open to its garden; +X is the court side. Only its east wing lies inside the level.
  const { std, mk, box, cyl, wall, faces, prism } = K, stone = '#e7dcc3', sm = std(0xe7dcc3), slate = std(0x59636c, 0.55, 0.2), zinc = std(0x8b949a, 0.5, 0.3), top = M.top - M.base;
  const hc = M.eave, hw = M.weave, zw = M.zw, ww = M.ww, xb = M.xb, xf = M.xf, xw = M.xw;                              // eaves of the centre and of the wings; where the wings start (z), their width; back, front of the centre, front of the wings (x)
  const facade = (w, h, bays, door) => { const o = [], bw = w / bays; for (let i = 0; i < bays; i++) { const c = i * bw + bw / 2; o.push([c - 0.8, 1.1, 1.6, 3.9, 'arch'], [c - 0.75, 7.2, 1.5, 3.5], [c - 0.95, 6.9, 1.9, 0.25, 'panel'], [c - 0.65, 12.7, 1.3, 2.3]); if (h > 19) o.push([c - 0.55, 16.9, 1.1, 1.7]); o.push([i * bw, 0, 0.3, h, 'panel']); }
    if (door) o.push([w / 2 - 1.3, 0.2, 2.6, 5.2, 'door']);
    return wall(w, h, stone, o, { ppm: 8 }); };
  const mansard = (len, wid, h, x, y, z, inset = 1.7) => { const geo = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, h, 4, 1); geo.rotateY(Math.PI / 4); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0, sx = top ? (len - 2 * inset) : len, sz = top ? (wid - 2 * inset) : wid; p.setXYZ(i, p.getX(i) * sx, p.getY(i), p.getZ(i) * sz); }
    const flat = geo.toNonIndexed(); flat.computeVertexNormals(); return mk(g, flat, [slate, zinc, zinc], x, y + h / 2, z); };
  const cw = 2 * zw, cd = xf - xb, cx = (xb + xf) / 2, cf = facade(cw, hc, 13), cs = facade(cd, hc, 5);
  box(g, cd, hc, cw, cx, 0, 0, faces(cs, cf, zinc, cf)); box(g, cd + 0.8, 0.5, cw, cx, hc, 0, sm); mansard(cd, cw + 2, M.ridge - hc - 0.5, cx, hc + 0.5, 0, 2.6);
  const av = facade(2 * 9.1, hc + 1.2, 5, true), avs = facade(5.8, hc + 1.2, 1); box(g, 5.8, hc + 1.2, 18.2, xf + 2.9, 0, 0, faces(avs, av, zinc, av)); box(g, 6.6, 0.5, 19, xf + 2.9, hc + 1.2, 0, sm); prism(g, 18.2, 2.6, 6.2, xf + 2.9, hc + 1.7, 0, sm, true);
  const nb = facade(27.6, hc, 7), nbs = facade(3.8, hc, 1); box(g, 3.8, hc, 27.6, xb - 1.9, 0, 0, faces(nbs, nb, zinc, nb)); box(g, 4.6, 0.5, 28.4, xb - 1.9, hc, 0, sm); mansard(3.8 + 4, 27.6, M.ridge - hc - 0.5, xb - 1.9 + 2, hc + 0.5, 0, 1.8);
  const wl = xw - (xb - 3.8), wx = (xw + xb - 3.8) / 2, wf = facade(wl, hw, 11), we = facade(ww + 1.2, hw, 3);
  for (const sz of [-1, 1]) { const z = sz * (zw + (ww + 1.2) / 2 - 0.1); box(g, wl, hw, ww + 1.2, wx, 0, z, faces(wf, we, zinc, we)); box(g, wl + 0.8, 0.55, ww + 2, wx, hw, z, sm); mansard(wl, ww + 1.2, top - hw - 0.6, wx, hw + 0.55, z, 1.9);
    for (const dx of [-wl / 2 + 5, 0, wl / 2 - 5]) box(g, 0.9, 2.6, 1.6, wx + dx, top - 1.2, z, sm); }
  for (const dz of [-zw + 8, -8, 8, zw - 8]) box(g, 1.6, 2.4, 0.9, cx, M.ridge - 0.6, dz, sm);
  box(g, xw - xf + 1, 0.35, cw, (xf + xw) / 2, -0.2, 0, std(0xcfc7b4, 0.95));                                           // the court
}
function buildTour(M, g, K) {                                                // a fort tower: bare stone, a few slits, a corbelled wall walk and its merlons. Square (Roi René) or round (Fanal)
  const { std, mk, box, cyl, wall, faces } = K, H = M.top - M.base, sm = std(0xe6d3b4, 0.9), stone = '#e6d3b4';
  if (M.round) { const r = M.r, wm = wall(2 * Math.PI * r, H, stone, [0.12, 0.37, 0.62, 0.87].map((u, i) => [u * 2 * Math.PI * r, H * (0.45 + 0.12 * (i % 2)), 0.5, 2.2, 'lancet']), { ppm: 8 });
    mk(g, new THREE.CylinderGeometry(r, r * 1.05, H, 28, 1, true), wm, 0, H / 2, 0); cyl(g, r + 0.55, r + 0.55, 1.1, 0, H - 2.0, 0, sm, 28); cyl(g, r - 0.4, r - 0.4, 0.3, 0, H - 1.1, 0, std(0xb9ad98, 0.95), 28);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, m = box(g, 1.3, 1.1, 0.55, Math.cos(a) * (r + 0.25), H - 0.9, Math.sin(a) * (r + 0.25), sm); m.rotation.y = -a + Math.PI / 2; }
    return; }
  const L = M.len, W = M.wid, wl = wall(L, H, stone, [[L * 0.5 - 0.3, H * 0.5, 0.6, 2.4, 'lancet'], [L * 0.28, H * 0.72, 0.5, 1.8, 'lancet']], { ppm: 8 }), ws = wall(W, H, stone, [[W * 0.5 - 0.3, H * 0.58, 0.6, 2.4, 'lancet']], { ppm: 8 });
  box(g, L, H, W, 0, 0, 0, faces(wl, ws, sm, ws)); box(g, L + 1.1, 1.2, W + 1.1, 0, H - 2.1, 0, sm); box(g, L - 0.8, 0.3, W - 0.8, 0, H - 0.9, 0, std(0xb9ad98, 0.95));
  for (const [len, fx, fz, alongX] of [[L, 0, W / 2 + 0.25, true], [L, 0, -W / 2 - 0.25, true], [W, L / 2 + 0.25, 0, false], [W, -L / 2 - 0.25, 0, false]]) { const n = Math.max(3, Math.round(len / 2.4));
    for (let i = 0; i < n; i++) { const t = -len / 2 + (i + 0.5) * len / n; box(g, alongX ? 1.3 : 0.55, 1.1, alongX ? 0.55 : 1.3, alongX ? t : fx, H - 0.9, alongX ? fz : t, sm); } }
}
