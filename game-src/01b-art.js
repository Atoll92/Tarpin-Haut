/* ------------------------------------------------------------------ procedural PBR surfaces
   Every library material is painted at load time: colour, height (turned into a normal map)
   and roughness. A level names a material and a tint; for a scan the tint is measured on it. */
const ANISO = Math.min(DESKTOP ? 16 : 8, renderer.capabilities.getMaxAnisotropy());          // the desktop build: the most the card gives (grazing views of streets and roofs stay sharp)
function newCanvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO; return t;
}
function shade(hex, f, hueShift = 0, sat = 1) {
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
  c.setHSL((hsl.h + hueShift + 1) % 1, clamp(hsl.s * sat, 0, 1), clamp(hsl.l * f, 0, 1));
  return '#' + c.getHexString();
}
/* Smooth, seamlessly tiling value noise blended over the canvas. */
function softNoise(g, s, cell, alpha) {
  const n = Math.max(2, Math.round(s / cell)), c = newCanvas(n + 1), cg = c.getContext('2d'), img = cg.createImageData(n + 1, n + 1);
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const sx = x % n, sy = y % n, v = (Math.sin(sx * 127.1 + sy * 311.7 + cell * 0.77 + softNoise.seed) * 43758.5453) % 1, k = Math.abs(v) * 255, i = (y * (n + 1) + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = k; img.data[i + 3] = 255;
  }
  cg.putImageData(img, 0, 0);
  const st = s / n; g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(c, -st / 2, -st / 2, s + st, s + st); g.restore(); softNoise.seed += 13.37;
}
softNoise.seed = 1;
function speckle(g, s, n, alpha, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * alpha})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * size, 1 + Math.random() * size);
  }
}
function normalFromHeight(hc, strength) {
  const s = hc.width, src = hc.getContext('2d').getImageData(0, 0, s, s).data, out = newCanvas(s), og = out.getContext('2d'), img = og.createImageData(s, s);
  const H = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), i = (y * s + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  og.putImageData(img, 0, 0); return out;
}
const fillAll = (g, s, col) => { g.fillStyle = col; g.fillRect(0, 0, s, s); };
const grey = (v) => { const k = Math.round(clamp(v, 0, 1) * 255); return `rgb(${k},${k},${k})`; };
const SURFACES = {
  parquet: { size: 1024, metres: 2.4, bump: 2.2, paint(tint, a, h, r, s) {
    const rows = 20, ph = s / rows, pl = s / 2;
    fillAll(h, s, grey(0.6)); fillAll(r, s, grey(0.4));
    for (let row = 0; row < rows; row++) {
      const off = ((row * 7) % 10) / 10 * pl;
      for (let k = 0; k < 2; k++) {
        const tone = rand(0.8, 1.16), hue = rand(-0.012, 0.012), rough = rand(0.3, 0.5), lines = [];
        for (let i = 0; i < 9; i++) lines.push([rand(2, ph - 2), rand(-2.5, 2.5), rand(-2.5, 2.5), rand(0.04, 0.13)]);
        const knot = Math.random() < 0.12 ? [rand(0.2, 0.8) * pl, rand(0.3, 0.7) * ph] : null;
        for (const wrap of [0, -s, s]) {                       // planks that cross the edge are drawn on both sides: the texture tiles
          const x = off + k * pl + wrap, y = row * ph;
          if (x > s || x + pl < 0) continue;
          a.fillStyle = shade(tint, tone, hue); a.fillRect(x, y, pl, ph);
          for (const [ly, c1, c2, al] of lines) { a.strokeStyle = `rgba(52,28,10,${al})`; a.lineWidth = 1; a.beginPath(); a.moveTo(x, y + ly); a.bezierCurveTo(x + pl * 0.3, y + ly + c1, x + pl * 0.7, y + ly + c2, x + pl, y + ly); a.stroke(); }
          if (knot) { for (let q = 3; q > 0; q--) { a.strokeStyle = `rgba(45,22,8,${0.1 * q})`; a.beginPath(); a.ellipse(x + knot[0], y + knot[1], 5 * q, 2.4 * q, 0, 0, 7); a.stroke(); } }
          r.fillStyle = grey(rough); r.fillRect(x, y, pl, ph);
          h.fillStyle = grey(0.25); h.fillRect(x, y, 2, ph); a.fillStyle = 'rgba(25,12,4,.55)'; a.fillRect(x, y, 1.5, ph); r.fillStyle = grey(0.8); r.fillRect(x, y, 2, ph);
        }
      }
      h.fillStyle = grey(0.25); h.fillRect(0, row * ph, s, 2); a.fillStyle = 'rgba(25,12,4,.55)'; a.fillRect(0, row * ph, s, 1.5); r.fillStyle = grey(0.8); r.fillRect(0, row * ph, s, 2);
    }
    softNoise(a, s, 90, 0.07); softNoise(r, s, 60, 0.3); softNoise(r, s, 200, 0.22); softNoise(h, s, 6, 0.06);
  } },
  peinture: { size: 512, metres: 1.6, bump: 0.7, paint(tint, a, h, r, s) { fillAll(a, s, tint); softNoise(a, s, 140, 0.035); fillAll(h, s, grey(0.5)); softNoise(h, s, 5, 0.5); softNoise(h, s, 11, 0.3); fillAll(r, s, grey(0.86)); softNoise(r, s, 100, 0.08); } },
  dalles: { size: 512, metres: 1.2, bump: 1.6, paint(tint, a, h, r, s) {
    fillAll(a, s, tint); softNoise(a, s, 80, 0.04); fillAll(h, s, grey(0.45)); fillAll(r, s, grey(0.92));
    for (let i = 0; i < 2600; i++) { const x = Math.random() * s, y = Math.random() * s, q = rand(0.8, 2.2); a.fillStyle = 'rgba(60,55,45,.22)'; a.fillRect(x, y, q, q); h.fillStyle = grey(0.15); h.fillRect(x, y, q, q); }
    for (const p of [0, s / 2]) { for (const [c, col] of [[a, shade(tint, 0.93)], [h, grey(0.8)], [r, grey(0.5)]]) { c.fillStyle = col; c.fillRect(p - 5, 0, 10, s); c.fillRect(0, p - 5, s, 10); c.fillRect(s - 5, 0, 5, s); c.fillRect(0, s - 5, s, 5); } }
  } },
  tapis: { size: 512, metres: 0.8, bump: 1.4, paint(tint, a, h, r, s) {
    fillAll(a, s, tint); const st = s / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { a.fillStyle = shade(tint, (x + y) % 2 ? 1.16 : 0.9); a.beginPath(); a.moveTo(x * st + st / 2, y * st + 3); a.lineTo(x * st + st - 3, y * st + st / 2); a.lineTo(x * st + st / 2, y * st + st - 3); a.lineTo(x * st + 3, y * st + st / 2); a.fill(); }
    speckle(a, s, 30000, 0.14); fillAll(h, s, grey(0.5)); speckle(h, s, 40000, 0.5); fillAll(r, s, grey(1));
  } },
  moquette: { size: 512, metres: 1.0, bump: 1.4, paint(tint, a, h, r, s) { fillAll(a, s, tint); softNoise(a, s, 90, 0.06); speckle(a, s, 34000, 0.16); fillAll(h, s, grey(0.5)); speckle(h, s, 40000, 0.5); fillAll(r, s, grey(1)); } },
  beton: { size: 1024, metres: 3, bump: 1.0, paint(tint, a, h, r, s) {
    fillAll(a, s, tint); softNoise(a, s, 260, 0.14); softNoise(a, s, 70, 0.08); speckle(a, s, 16000, 0.08);
    fillAll(h, s, grey(0.5)); softNoise(h, s, 9, 0.35); speckle(h, s, 9000, 0.3); fillAll(r, s, grey(0.62)); softNoise(r, s, 120, 0.35);
  } },
  tissu: { size: 256, metres: 0.22, bump: 1.1, paint(tint, a, h, r, s) {
    fillAll(a, s, tint); fillAll(h, s, grey(0.5)); fillAll(r, s, grey(0.96));
    for (let i = 0; i < s; i += 4) { a.fillStyle = 'rgba(0,0,0,.04)'; a.fillRect(i, 0, 1, s); a.fillRect(0, i, s, 1); h.fillStyle = grey(0.2); h.fillRect(i, 0, 1, s); h.fillRect(0, i, s, 1); a.fillStyle = 'rgba(255,255,255,.05)'; a.fillRect(i + 2, 0, 1, s); }
    softNoise(a, s, 40, 0.07);
  } },
  bois: { size: 512, metres: 1.6, bump: 0.8, paint(tint, a, h, r, s) {
    fillAll(a, s, tint); fillAll(h, s, grey(0.5)); fillAll(r, s, grey(0.42));
    for (let i = 0; i < 260; i++) {
      const y = rand(0, s), c1 = rand(-7, 7), c2 = rand(-7, 7), al = rand(0.02, 0.1);
      for (const [c, col] of [[a, `rgba(70,40,14,${al})`], [h, `rgba(0,0,0,${al * 1.5})`]]) { c.strokeStyle = col; c.lineWidth = rand(0.6, 1.6); c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(s * 0.3, y + c1, s * 0.7, y + c2, s, y); c.stroke(); }
    }
    softNoise(a, s, 120, 0.06); softNoise(r, s, 80, 0.25);
  } },
};
const surfCache = new Map();
function surfaceMaps(name, tint) {
  const key = name + tint; if (surfCache.has(key)) return surfCache.get(key);
  const def = SURFACES[name] || SURFACES.peinture, s = def.size, a = newCanvas(s), h = newCanvas(s), r = newCanvas(s);
  def.paint(tint, a.getContext('2d'), h.getContext('2d'), r.getContext('2d'), s);
  const maps = { map: toTex(a, true), normalMap: toTex(normalFromHeight(h, def.bump), false), roughnessMap: toTex(r, false), metres: def.metres };
  surfCache.set(key, maps); return maps;
}
/* Material for a surface of w × d metres. Each mesh gets its own texture transforms. */
function surfaceMaterial(name, tint, w, d, extra = {}) {
  const m = surfaceMaps(name, tint), rep = (t) => { const c = t.clone(); c.repeat.set(w / m.metres, d / m.metres); c.needsUpdate = true; return c; };
  const Cls = extra.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return new Cls({ map: rep(m.map), normalMap: rep(m.normalMap), roughnessMap: rep(m.roughnessMap), roughness: 1, metalness: 0, ...extra });
}
const flat = (color, rough = 0.8, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const glow = (color, intensity) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
const MAT = {};
function initMaterials() {
  Object.assign(MAT, {
    steel: flat(0x1b1d20, 0.5, 0.7), alu: flat(0xc3c7cc, 0.3, 1), plasticDark: flat(0x17191c, 0.45, 0.05), plastic: flat(0xdedbd3, 0.5),
    white: flat(0xf1eee7, 0.6), ceramic: flat(0xf4f1ea, 0.2), leafA: flat(0x2f6b3a, 0.42, 0, { side: THREE.DoubleSide }), leafB: flat(0x4c8a4a, 0.42, 0, { side: THREE.DoubleSide }),
    terracotta: flat(0xb5654a, 0.85), soil: flat(0x2a211a, 1), card: flat(0xb98f5f, 0.9), tape: flat(0xd8c49a, 0.6), paper: flat(0xf3f1ea, 0.9), rubber: flat(0x101113, 0.95),
    red: flat(0xb3261e, 0.35, 0.1), brass: flat(0xcfa048, 0.3, 1), glass: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.03, metalness: 1, depthWrite: false }),
    bulb: glow(0xffc37a, 9), panel: glow(0xf2f5ff, 1.6), led: glow(0x58ff8c, 4),
    deskTop: surfaceMaterial('bois', '#d8bf9a', 1.6, 0.8), tableTop: surfaceMaterial('bois', '#6e4a30', 2, 1), shelfWood: surfaceMaterial('bois', '#e9e2d2', 1, 1.9), doorWood: surfaceMaterial('bois', '#a8794e', 0.9, 2),
    fabricNavy: surfaceMaterial('tissu', '#2c3e50', 0.5, 0.5, { sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8fa6c0) }),
    fabricGraphite: surfaceMaterial('tissu', '#3a3d42', 0.5, 0.5, { sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xa0a6ad) }),
    sofa: surfaceMaterial('tissu', '#9a5636', 1.8, 0.8, { sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xf0b890) }),
    pillowA: surfaceMaterial('tissu', '#e8dcc6', 0.4, 0.4, { sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff) }),
    pillowB: surfaceMaterial('tissu', '#2f5d62', 0.4, 0.4, { sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x9fd0d0) }),
    plush: surfaceMaterial('tissu', '#587a68', 0.6, 0.6, { sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xcfe6d8) }),
  });
  const k = newCanvas(256, 80), g = k.getContext('2d'); g.fillStyle = '#15171a'; g.fillRect(0, 0, 256, 80);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 15; x++) { g.fillStyle = '#2a2d32'; g.fillRect(6 + x * 16.4, 5 + y * 14.5, 13.4, 11.5); }
  MAT.keys = new THREE.MeshStandardMaterial({ map: toTex(k, true, false), roughness: 0.6 });
}

/* ------------------------------------------------------------------ painted images: screens, posters, sky */
function screenMat(kind) {
  const c = newCanvas(512, 288), g = c.getContext('2d');
  if (kind === 0) {                                             // code editor
    g.fillStyle = '#10151c'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#18212b'; g.fillRect(0, 0, 90, 288); g.fillRect(0, 0, 512, 18);
    const cols = ['#7fb4e8', '#e8a55f', '#9bd18b', '#d7dde4', '#c792ea'];
    for (let y = 30; y < 276; y += 11) { let x = 104 + ((Math.random() * 4) | 0) * 14; for (let k = 0; k < 2 + Math.random() * 4; k++) { const w = rand(18, 70); g.fillStyle = pickOf(cols); g.fillRect(x, y, w, 5); x += w + 7; } }
    for (let y = 30; y < 276; y += 14) { g.fillStyle = '#31404f'; g.fillRect(12, y, rand(30, 66), 5); }
  } else if (kind === 1) {                                      // dashboard
    g.fillStyle = '#f2f4f6'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#1e2a36'; g.fillRect(0, 0, 512, 26);
    for (let i = 0; i < 3; i++) { g.fillStyle = '#fff'; g.fillRect(14 + i * 166, 38, 152, 66); g.fillStyle = ['#ff7a1a', '#2f7fb8', '#3d9a6a'][i]; g.fillRect(24 + i * 166, 50, 60, 22); g.fillStyle = '#c9d0d6'; g.fillRect(24 + i * 166, 82, 110, 6); }
    g.fillStyle = '#fff'; g.fillRect(14, 116, 484, 158); g.strokeStyle = '#2f7fb8'; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= 20; x++) g.lineTo(28 + x * 22.6, 240 - 40 * Math.sin(x * 0.5) - x * 3 - Math.random() * 14); g.stroke();
    for (let x = 0; x < 20; x++) { g.fillStyle = 'rgba(255,122,26,.75)'; const hh = rand(10, 60); g.fillRect(30 + x * 22.6, 264 - hh, 12, hh); }
  } else if (kind === 2) {                                      // spreadsheet
    g.fillStyle = '#fbfbf9'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#1f7244'; g.fillRect(0, 0, 512, 22); g.fillStyle = '#e6ebe7'; g.fillRect(0, 22, 512, 16); g.fillRect(0, 22, 34, 266);
    g.strokeStyle = '#d2d6d2'; g.lineWidth = 1; for (let x = 34; x < 512; x += 60) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x, 288); g.stroke(); } for (let y = 38; y < 288; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let y = 42; y < 280; y += 14) for (let x = 40; x < 500; x += 60) if (Math.random() < 0.7) { g.fillStyle = Math.random() < 0.12 ? '#c7422f' : '#39424a'; g.fillRect(x, y, rand(14, 44), 5); }
  } else {                                                      // locked: clock on a dark gradient
    const gr = g.createLinearGradient(0, 0, 512, 288); gr.addColorStop(0, '#14263a'); gr.addColorStop(1, '#5c2f1e'); g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    const d = new Date(); g.fillStyle = '#f3efe4'; g.font = '300 96px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 256, 170); g.font = '22px system-ui, sans-serif'; g.fillText('Session verrouillée', 256, 212);
  }
  const t = toTex(c, true, false);
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.18 });
}
function posterMat(v) {
  const c = newCanvas(512, 736), g = c.getContext('2d');
  if (v === 0) {
    g.fillStyle = '#efe7d6'; g.fillRect(0, 0, 512, 736); g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(256, 300, 150, 0, 7); g.fill();
    g.fillStyle = '#efe7d6'; g.beginPath(); g.arc(256, 300, 96, 0, 7); g.fill(); g.fillStyle = '#16222c'; g.font = '900 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
    g.fillText('PORTE 7', 256, 580); g.font = '500 26px Arial, sans-serif'; g.fillText('circuit intérieur · saison 1', 256, 630);
  } else {
    g.fillStyle = '#16222c'; g.fillRect(0, 0, 512, 736); g.fillStyle = '#f3efe4'; g.font = '900 92px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'left';
    ['NE', 'RÉVEILLEZ', 'PAS', 'LE CHIEN'].forEach((t, i) => { g.fillStyle = i === 3 ? '#ff7a1a' : '#f3efe4'; g.fillText(t, 42, 190 + i * 104); });
    g.fillStyle = '#9fb2bf'; g.font = '500 24px Arial, sans-serif'; g.fillText('Règle n°1 du bureau', 44, 640);
  }
  return new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.55 });
}
/* Golden-hour skyline seen through the windows. Painted once; values are boosted so it reads as daylight. */
function skyTexture(sunX, sunPx) {
  const W = 2048, H = 640, c = newCanvas(W, H), g = c.getContext('2d'), hz = H * 0.73;
  const gr = g.createLinearGradient(0, 0, 0, H);
  for (const [t, col] of [[0, '#2b5aa6'], [0.22, '#6b98cf'], [0.48, '#bcc9d8'], [0.63, '#f2c793'], [0.73, '#ffb16c'], [0.745, '#c9906e'], [1, '#6a5850']]) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const sx = sunX * W, sy = hz - sunPx, sg = g.createRadialGradient(sx, sy, 0, sx, sy, 460);
  sg.addColorStop(0, 'rgba(255,250,232,1)'); sg.addColorStop(0.035, 'rgba(255,240,200,1)'); sg.addColorStop(0.1, 'rgba(255,220,160,.7)'); sg.addColorStop(0.45, 'rgba(255,190,125,.22)'); sg.addColorStop(1, 'rgba(255,180,110,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 22; i++) { const y = rand(hz - 300, hz - 70), a = rand(0.12, 0.42); g.fillStyle = `rgba(255,${(215 + Math.random() * 30) | 0},${(190 + Math.random() * 40) | 0},${a})`; g.beginPath(); g.ellipse(rand(0, W), y, rand(70, 260), rand(3, 11), 0, 0, 7); g.fill(); }
  for (const [n, tone, hMin, hMax, haze, lit] of [[110, '#c5a595', 5, 22, 0.55, 0.15], [80, '#9b8279', 10, 44, 0.34, 0.3], [46, '#6e5c5c', 16, 92, 0.12, 0.5]]) {
    let x = -20;
    for (let i = 0; i < n; i++) {
      const w = rand(14, 52), hh = rand(hMin, hMax) * (Math.random() < 0.12 ? 1.5 : 1), bg = g.createLinearGradient(x, 0, x + w, 0);
      bg.addColorStop(0, shade(tone, 0.86)); bg.addColorStop(0.7, tone); bg.addColorStop(1, shade(tone, 1.25, 0.01)); g.fillStyle = bg; g.fillRect(x, hz - hh, w, hh + 4);
      if (Math.random() < 0.3) g.fillRect(x + w * 0.3, hz - hh - rand(3, 9), w * 0.25, 10);                 // roof plant
      g.fillStyle = `rgba(255,222,160,${lit})`; for (let yy = hz - hh + 4; yy < hz - 3; yy += 6) for (let xx = x + 3; xx < x + w - 4; xx += 5) if (Math.random() < 0.22) g.fillRect(xx, yy, 2.4, 3);
      x += w + rand(-4, 12);
    }
    g.fillStyle = `rgba(255,198,142,${haze})`; g.fillRect(0, hz - hMax * 1.5, W, hMax * 1.5 + 4);
  }
  return toTex(c, true, false);
}

/* ------------------------------------------------------------------ prop builder
   Visuals live in a group that may be turned freely; colliders stay axis-aligned boxes placed by quarter turns. */
function prop(px, pz, q = 0, jitter = 0) {
  const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = (q & 3) * Math.PI / 2 + jitter; world.group.add(g);
  const c = [1, 0, -1, 0][q & 3], s = [0, 1, 0, -1][q & 3];
  const add = (geo, mat, x = 0, y = 0, z = 0, o = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; (o.parent || g).add(m); return m;
  };
  const b = {
    g, add,
    box: (w, h, d, x, y, z, mat, o) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o),
    rbox: (w, h, d, x, y, z, mat, r = 0.02, o) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), mat, x, y, z, o),
    cyl: (rt, rb, h, x, y, z, mat, seg = 20, o) => add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o),
    ball: (r, x, y, z, mat, o) => add(new THREE.SphereGeometry(r, 16, 12), mat, x, y, z, o),
    sub: (x, y, z, o = {}) => { const n = new THREE.Group(); n.position.set(x, y, z); n.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); g.add(n); return n; },
    solid: (w, h, d, lx, ly, lz, dogIgnore) => {
      const x = px + lx * c + lz * s, z = pz - lx * s + lz * c, W = q & 1 ? d : w, D = q & 1 ? w : d;
      addCollider(x - W / 2, ly - h / 2, z - D / 2, x + W / 2, ly + h / 2, z + D / 2, dogIgnore);
    },
  };
  return b;
}
const NS = { cast: false };
const PROPS = {
  desk(b, v = 0) {
    b.rbox(1.6, 0.03, 0.8, 0, 0.745, 0, MAT.deskTop, 0.008); b.solid(1.6, 0.04, 0.8, 0, 0.745, 0);
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.34, 0.34]) { b.box(0.04, 0.72, 0.04, sx, 0.37, sz, MAT.steel); b.solid(0.05, 0.72, 0.05, sx, 0.36, sz); }
      b.box(0.04, 0.03, 0.72, sx, 0.715, 0, MAT.steel, NS); b.box(0.05, 0.02, 0.76, sx, 0.012, 0, MAT.steel);
    }
    b.box(1.36, 0.12, 0.015, 0, 0.64, -0.36, MAT.steel);
    b.rbox(0.24, 0.012, 0.17, 0, 0.767, -0.2, MAT.plasticDark, 0.005, NS); b.box(0.035, 0.26, 0.02, 0, 0.89, -0.25, MAT.plasticDark);
    b.rbox(0.62, 0.36, 0.022, 0, 1.08, -0.225, MAT.plasticDark, 0.008); b.add(new THREE.PlaneGeometry(0.596, 0.336), screenMat(v), 0, 1.08, -0.2135, NS);
    b.solid(0.62, 0.36, 0.04, 0, 1.08, -0.225);
    b.rbox(0.43, 0.016, 0.13, -0.03, 0.769, 0.13, MAT.keys, 0.005, NS);
    b.ball(0.03, 0.3, 0.772, 0.14, MAT.plasticDark, NS).scale.set(0.9, 0.5, 1.5);
    if (v % 2 === 0) {                                          // mug
      const col = flat(pickOf([0xf1eee7, 0xff7a1a, 0x2c3e50]), 0.25);
      b.cyl(0.04, 0.036, 0.095, 0.55, 0.808, 0.12, col, 20); b.cyl(0.034, 0.034, 0.004, 0.55, 0.85, 0.12, flat(0x2a170c, 0.3), 20, NS);
      b.add(new THREE.TorusGeometry(0.027, 0.007, 8, 16), col, 0.595, 0.808, 0.12);
    } else { b.rbox(0.21, 0.014, 0.29, 0.52, 0.768, 0.1, flat(0x1d2a36, 0.7), 0.004, { ry: 0.25 }); b.cyl(0.005, 0.005, 0.14, 0.62, 0.778, 0.12, MAT.red, 8, { rx: Math.PI / 2, ry: 0.4 }); }
    if (v === 1) {                                              // laptop
      const n = b.sub(-0.5, 0.76, 0.06, { ry: 0.3 });
      b.rbox(0.32, 0.014, 0.22, 0, 0.007, 0, MAT.alu, 0.005, { parent: n }); const lid = new THREE.Group(); lid.position.set(0, 0.014, -0.11); lid.rotation.x = -0.32; n.add(lid);
      b.rbox(0.32, 0.21, 0.008, 0, 0.105, 0, MAT.alu, 0.004, { parent: lid }); b.add(new THREE.PlaneGeometry(0.3, 0.19), screenMat(3), 0, 0.105, 0.0045, { parent: lid, cast: false });
    } else if (v === 2) {                                       // small plant
      b.cyl(0.055, 0.045, 0.09, -0.6, 0.805, -0.2, MAT.ceramic, 16);
      for (let i = 0; i < 7; i++) { const l = b.ball(1, -0.6 + rand(-0.03, 0.03), 0.9 + rand(0, 0.07), -0.2 + rand(-0.03, 0.03), i % 2 ? MAT.leafA : MAT.leafB); l.scale.set(0.035, 0.004, 0.07); l.rotation.set(rand(-0.9, 0.9), rand(0, 6), rand(-0.9, 0.9)); }
    } else { for (let i = 0; i < 4; i++) b.box(0.21, 0.004, 0.297, -0.5 + rand(-0.01, 0.01), 0.763 + i * 0.004, 0.05, MAT.paper, { ry: rand(-0.1, 0.1), cast: false }); }
  },
  chair(b, v = 0) {
    const fab = v > 0.2 ? MAT.fabricGraphite : MAT.fabricNavy;
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; b.box(0.3, 0.022, 0.04, Math.cos(a) * 0.15, 0.065, Math.sin(a) * 0.15, MAT.plasticDark, { ry: -a }); b.ball(0.028, Math.cos(a) * 0.29, 0.028, Math.sin(a) * 0.29, MAT.rubber); }
    b.cyl(0.022, 0.03, 0.34, 0, 0.25, 0, MAT.alu); b.rbox(0.3, 0.03, 0.3, 0, 0.415, 0, MAT.plasticDark, 0.01);
    b.rbox(0.48, 0.085, 0.46, 0, 0.47, 0, fab, 0.035);
    b.rbox(0.44, 0.5, 0.06, 0, 0.84, 0.24, fab, 0.028, { rx: 0.12 }); b.box(0.07, 0.34, 0.025, 0, 0.6, 0.255, MAT.plasticDark, { rx: 0.12 });
    for (const sx of [-0.26, 0.26]) { b.box(0.03, 0.19, 0.03, sx, 0.6, 0.03, MAT.plasticDark); b.rbox(0.06, 0.03, 0.26, sx, 0.705, 0.02, MAT.plasticDark, 0.012); }
    b.solid(0.48, 0.12, 0.46, 0, 0.47, 0); b.solid(0.44, 0.52, 0.1, 0, 0.84, 0.23); b.solid(0.07, 0.42, 0.07, 0, 0.22, 0);
  },
  table(b) {
    b.rbox(2.0, 0.035, 1.0, 0, 0.7425, 0, MAT.tableTop, 0.012); b.solid(2.0, 0.045, 1.0, 0, 0.74, 0);
    for (const sx of [-0.78, 0.78]) { b.box(0.06, 0.72, 0.62, sx, 0.365, 0, MAT.steel); b.solid(0.06, 0.72, 0.62, sx, 0.36, 0); }
    b.box(1.5, 0.06, 0.04, 0, 0.69, 0, MAT.steel, NS);
    b.cyl(0.085, 0.1, 0.03, 0, 0.775, 0, MAT.plasticDark, 24); b.ball(0.006, 0.05, 0.792, 0.02, MAT.led, NS);
    b.rbox(0.21, 0.014, 0.29, -0.55, 0.767, 0.2, flat(0x8a2f24, 0.7), 0.004, { ry: -0.2 }); b.rbox(0.21, 0.014, 0.29, 0.5, 0.767, -0.22, flat(0x1d2a36, 0.7), 0.004, { ry: 0.5 });
  },
  shelf(b) {
    const w = MAT.shelfWood; b.box(1.0, 1.9, 0.016, 0, 0.95, -0.162, w, NS);
    for (const sx of [-0.49, 0.49]) b.box(0.02, 1.9, 0.34, sx, 0.95, 0, w);
    const cols = [0x9c3d2e, 0x2f5d7c, 0xd9b44a, 0x3d6b4f, 0xe7e2d6, 0x51414f, 0xc96f3b, 0x1f2a33, 0xb9c4c9], items = [];
    for (let i = 0; i < 6; i++) {
      const y = 0.02 + i * 0.372; b.box(0.96, 0.02, 0.32, 0, y, 0, w, NS); if (i === 5) break;
      let x = -0.45; const stop = rand(0.05, 0.42);
      while (x < stop) { const bw = rand(0.022, 0.06), bh = rand(0.19, 0.31), lean = Math.random() < 0.08 ? rand(-0.18, 0.18) : 0; items.push([x + bw / 2, y + 0.011 + bh / 2, rand(-0.02, 0.03), bw, bh, rand(0.17, 0.24), lean, pickOf(cols)]); x += bw + 0.003; }
      if (stop < 0.25) { const bw = 0.2; b.rbox(bw, 0.16, 0.24, stop + 0.05 + bw / 2, y + 0.09, 0, MAT.card, 0.006, NS); }
    }
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), items.length), mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), col = new THREE.Color();
    items.forEach(([x, y, z, bw, bh, bd, lean, cc], i) => { mtx.compose(new V3(x, y, z), qq.setFromEuler(new THREE.Euler(0, 0, lean)), new V3(bw, bh, bd)); inst.setMatrixAt(i, mtx); inst.setColorAt(i, col.set(cc)); });
    inst.receiveShadow = true; b.g.add(inst); b.solid(1.0, 1.9, 0.34, 0, 0.95, 0);
  },
  sofa(b) {
    for (const sx of [-0.8, 0.8]) for (const sz of [-0.32, 0.32]) b.cyl(0.02, 0.014, 0.1, sx, 0.05, sz, MAT.doorWood, 10);
    b.rbox(1.84, 0.2, 0.84, 0, 0.2, 0, MAT.sofa, 0.04);
    for (const sx of [-0.415, 0.415]) { b.rbox(0.81, 0.17, 0.66, sx, 0.37, -0.06, MAT.sofa, 0.06); b.rbox(0.81, 0.44, 0.18, sx, 0.64, 0.29, MAT.sofa, 0.07, { rx: 0.14 }); }
    for (const sx of [-0.9, 0.9]) b.rbox(0.17, 0.44, 0.84, sx, 0.38, 0, MAT.sofa, 0.07);
    b.rbox(0.38, 0.38, 0.11, -0.52, 0.6, 0.12, MAT.pillowA, 0.05, { rx: 0.35, rz: 0.2 }); b.rbox(0.36, 0.36, 0.11, 0.56, 0.6, 0.13, MAT.pillowB, 0.05, { rx: 0.4, rz: -0.25 });
    b.solid(1.84, 0.46, 0.84, 0, 0.23, 0); b.solid(1.84, 0.42, 0.24, 0, 0.64, 0.3); for (const sx of [-0.9, 0.9]) b.solid(0.17, 0.6, 0.84, sx, 0.3, 0);
  },
  bed(b) {
    const t = b.add(new THREE.TorusGeometry(0.36, 0.115, 14, 36), MAT.plush, 0, 0.075, 0, { rx: Math.PI / 2 }); t.scale.set(1, 0.82, 0.62);
    b.cyl(0.33, 0.33, 0.05, 0, 0.035, 0, MAT.pillowA, 28).scale.z = 0.82;
    const bone = b.sub(0.62, 0.02, 0.22, { ry: 0.7 }); b.cyl(0.011, 0.011, 0.1, 0, 0, 0, MAT.ceramic, 8, { parent: bone, rz: Math.PI / 2 });
    for (const sx of [-0.055, 0.055]) for (const sz of [-0.012, 0.012]) b.ball(0.018, sx, 0, sz, MAT.ceramic, { parent: bone });
    b.ball(0.033, -0.55, 0.033, 0.3, flat(0xc7dc4a, 0.9));
    b.cyl(0.095, 0.075, 0.05, 0.68, 0.025, -0.3, MAT.alu, 24); b.cyl(0.085, 0.085, 0.004, 0.68, 0.046, -0.3, flat(0x6f8fa6, 0.05, 0.3), 24, NS);
  },
  plant(b) {
    b.cyl(0.2, 0.15, 0.38, 0, 0.19, 0, MAT.terracotta, 24); b.add(new THREE.TorusGeometry(0.2, 0.014, 8, 28), MAT.terracotta, 0, 0.38, 0, { rx: Math.PI / 2 }); b.cyl(0.185, 0.185, 0.01, 0, 0.37, 0, MAT.soil, 20, NS);
    b.cyl(0.014, 0.022, 0.95, 0, 0.84, 0, flat(0x5a4632, 0.9), 8);
    for (let i = 0; i < 18; i++) {
      const stem = b.sub(0, rand(0.62, 1.34), 0, { ry: i * 2.4 + rand(-0.3, 0.3) }), tilt = rand(-0.55, 0.35), len = rand(0.16, 0.3);
      const arm = new THREE.Group(); arm.rotation.x = tilt; stem.add(arm);
      b.cyl(0.005, 0.007, len, 0, 0, len / 2, MAT.leafA, 6, { parent: arm, rx: Math.PI / 2, cast: false });
      const leaf = b.ball(1, 0, 0, len + 0.1, i % 3 ? MAT.leafA : MAT.leafB, { parent: arm }); leaf.scale.set(rand(0.07, 0.1), 0.005, rand(0.12, 0.17)); leaf.rotation.z = rand(-0.4, 0.4);
    }
    b.solid(0.4, 0.4, 0.4, 0, 0.2, 0); b.solid(0.8, 1.05, 0.8, 0, 1.0, 0);
  },
  printer(b) {
    b.rbox(0.6, 0.74, 0.6, 0, 0.37, 0, MAT.plastic, 0.025); for (const y of [0.12, 0.3, 0.48]) { b.box(0.52, 0.012, 0.01, 0, y + 0.07, 0.301, MAT.plasticDark, NS); b.box(0.1, 0.02, 0.012, 0, y, 0.302, MAT.plasticDark, NS); }
    b.rbox(0.62, 0.15, 0.62, 0, 0.83, 0, MAT.plasticDark, 0.02); b.rbox(0.58, 0.03, 0.5, 0, 0.92, -0.04, MAT.plastic, 0.01);
    b.rbox(0.2, 0.012, 0.11, 0.17, 0.925, 0.25, MAT.plasticDark, 0.004, { rx: 0.5 }); b.add(new THREE.PlaneGeometry(0.15, 0.08), glow(0x8fc1ea, 1.4), 0.17, 0.933, 0.253, { rx: -1.07, cast: false });
    b.box(0.3, 0.004, 0.21, -0.1, 0.752, 0.33, MAT.paper, NS); b.solid(0.62, 0.95, 0.62, 0, 0.475, 0);
  },
  boxes(b) {
    const bx = (w, h, d, x, y, z, ry) => { b.rbox(w, h, d, x, y, z, MAT.card, 0.005, { ry }); b.box(w * 0.14, 0.002, d + 0.002, x, y + h / 2, z, MAT.tape, { ry, cast: false }); };
    bx(0.5, 0.36, 0.4, 0, 0.18, 0, 0.08); bx(0.42, 0.3, 0.36, 0.03, 0.51, 0.02, -0.2); bx(0.36, 0.3, 0.34, 0.52, 0.15, 0.1, 0.4);
    b.solid(0.5, 0.36, 0.4, 0, 0.18, 0); b.solid(0.42, 0.3, 0.36, 0.03, 0.51, 0.02); b.solid(0.38, 0.3, 0.36, 0.52, 0.15, 0.1);
  },
  bin(b) {
    b.add(new THREE.CylinderGeometry(0.13, 0.1, 0.3, 20, 1, true), flat(0x23262a, 0.5, 0.6, { side: THREE.DoubleSide }), 0, 0.15, 0); b.cyl(0.1, 0.1, 0.006, 0, 0.004, 0, MAT.steel, 16);
    for (let i = 0; i < 4; i++) b.add(new THREE.IcosahedronGeometry(rand(0.03, 0.045), 0), MAT.paper, rand(-0.05, 0.05), 0.2 + i * 0.02, rand(-0.05, 0.05), NS);
    b.solid(0.26, 0.3, 0.26, 0, 0.15, 0);
  },
  lamp(b) {
    b.cyl(0.004, 0.004, 0.58, 0, 2.51, 0, MAT.rubber, 6, NS); b.cyl(0.03, 0.035, 0.06, 0, 2.2, 0, MAT.brass, 14);
    b.add(new THREE.CylinderGeometry(0.06, 0.25, 0.2, 36, 1, true), flat(0x15171a, 0.5, 0.4), 0, 2.07, 0);
    b.add(new THREE.CylinderGeometry(0.058, 0.248, 0.198, 36, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffb060, emissiveIntensity: 0.9, side: THREE.BackSide }), 0, 2.07, 0, NS);
    b.ball(0.035, 0, 2.1, 0, MAT.bulb, NS);
    b.solid(0.48, 0.22, 0.48, 0, 2.07, 0); b.solid(0.03, 0.62, 0.03, 0, 2.49, 0);
  },
  pad(b) {
    b.rbox(0.92, 0.012, 0.92, 0, 0.006, 0, MAT.rubber, 0.005, NS);
    const c = newCanvas(512), g = c.getContext('2d'); g.fillStyle = '#15181c'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#ff7a1a'; g.lineWidth = 22; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.stroke();
    g.fillStyle = '#f3efe4'; g.font = '900 250px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 256, 270);
    g.fillStyle = '#ff7a1a'; for (let i = 0; i < 4; i++) { g.save(); g.translate(256, 256); g.rotate(i * Math.PI / 2 + Math.PI / 4); g.fillRect(232, -6, 40, 12); g.restore(); }
    b.add(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.85 }), 0, 0.0125, 0, { rx: -Math.PI / 2, cast: false });
  },
  board(b) {
    b.box(1.86, 1.16, 0.018, 0, 1.45, 0.009, MAT.alu);
    const c = newCanvas(1024, 640), g = c.getContext('2d'); g.fillStyle = '#f8f8f4'; g.fillRect(0, 0, 1024, 640); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = '#27506b'; g.lineWidth = 5; g.strokeRect(120, 150, 720, 400);
    g.strokeStyle = '#d0562b'; g.lineWidth = 6; g.beginPath(); g.moveTo(200, 480); g.bezierCurveTo(300, 470, 330, 300, 400, 260); g.bezierCurveTo(520, 190, 600, 200, 700, 420); g.bezierCurveTo(740, 500, 560, 520, 300, 500); g.stroke();
    [[330, 400], [420, 250], [560, 215], [690, 400], [640, 492], [470, 512], [300, 500]].forEach(([x, y], i) => { g.beginPath(); g.ellipse(x, y, 14, 24, 0.4, 0, 7); g.stroke(); g.fillStyle = '#27506b'; g.font = '26px Arial'; g.fillText(String(i + 1), x + 18, y - 18); });
    g.fillStyle = '#27506b'; g.font = '40px Arial'; g.fillText('Parcours v1 — record à battre', 120, 100); g.fillStyle = '#2c8a55'; g.font = '30px Arial'; g.fillText('zone du chien !', 180, 610); g.strokeStyle = '#2c8a55'; g.beginPath(); g.ellipse(290, 560, 130, 26, 0, 0, 7); g.stroke();
    b.add(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.16 }), 0, 1.45, 0.0185, NS);
    b.box(1.5, 0.02, 0.07, 0, 0.88, 0.04, MAT.alu); for (const [x, col] of [[-0.3, 0x27506b], [-0.2, 0xd0562b], [-0.1, 0x2c8a55]]) b.cyl(0.009, 0.009, 0.12, x, 0.9, 0.045, flat(col, 0.4), 8, { rz: Math.PI / 2, cast: false });
  },
  poster(b, v = 0) { b.box(0.52, 0.74, 0.016, 0, 1.6, 0.008, MAT.plasticDark); b.add(new THREE.PlaneGeometry(0.47, 0.69), posterMat(v), 0, 1.6, 0.0165, NS); },
  clock(b) {
    b.cyl(0.17, 0.17, 0.03, 0, 2.05, 0.015, MAT.plasticDark, 36, { rx: Math.PI / 2 });
    const c = newCanvas(256), g = c.getContext('2d'), d = new Date(); g.fillStyle = '#f6f4ee'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill(); g.translate(128, 128); g.strokeStyle = '#16222c'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.lineWidth = i % 3 ? 3 : 7; g.beginPath(); g.moveTo(0, -104); g.lineTo(0, -118); g.stroke(); g.restore(); }
    const hand = (a, len, w, col) => { g.save(); g.rotate(a); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -len); g.stroke(); g.restore(); };
    hand((d.getHours() % 12 + d.getMinutes() / 60) * Math.PI / 6, 62, 9, '#16222c'); hand(d.getMinutes() * Math.PI / 30, 94, 6, '#16222c'); hand(d.getSeconds() * Math.PI / 30, 100, 2, '#ff7a1a');
    b.add(new THREE.CircleGeometry(0.155, 40), new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.4 }), 0, 2.05, 0.031, NS);
  },
  door(b) {
    b.box(1.06, 2.12, 0.05, 0, 1.06, 0.01, MAT.white, NS); b.rbox(0.92, 2.04, 0.045, 0, 1.03, 0.03, MAT.doorWood, 0.004, NS);
    b.cyl(0.011, 0.011, 0.06, -0.36, 1.02, 0.08, MAT.alu, 10, { rx: Math.PI / 2 }); b.rbox(0.13, 0.02, 0.02, -0.31, 1.02, 0.11, MAT.alu, 0.008);
    const c = newCanvas(256, 96), g = c.getContext('2d'); g.fillStyle = '#0f8a4a'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#fff'; g.font = '900 54px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SORTIE', 128, 52);
    const t = toTex(c, true, false); b.box(0.34, 0.13, 0.03, 0, 2.3, 0.02, MAT.plasticDark, NS);
    b.add(new THREE.PlaneGeometry(0.32, 0.11), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 2.4 }), 0, 2.3, 0.036, NS);
    b.rbox(0.08, 0.12, 0.012, -0.72, 1.12, 0.006, MAT.white, 0.004, NS);
  },
  extinguisher(b) {
    b.cyl(0.058, 0.058, 0.4, 0, 0.72, 0.075, MAT.red, 20); b.ball(0.058, 0, 0.92, 0.075, MAT.red); b.cyl(0.018, 0.022, 0.06, 0, 0.99, 0.075, MAT.plasticDark, 10); b.rbox(0.09, 0.02, 0.03, 0.03, 1.03, 0.075, MAT.plasticDark, 0.008);
    b.box(0.2, 0.2, 0.004, 0, 1.4, 0.003, MAT.red, NS); b.solid(0.14, 0.5, 0.15, 0, 0.8, 0.075);
  },
};
