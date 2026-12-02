/* === 01-core.js === */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SPARK_URL = 'https://cdn.jsdelivr.net/npm/@sparkjsdev/spark@2.4.0/dist/spark.module.min.js';
const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];
/* Light build of the city levels, for phones and small machines: the full Marseille BB holds more than two gigabytes of textures and
   meshes, which no mobile browser tab survives. Light: the ground photo at a quarter of its size, the wall photos at half theirs
   (sharper ones only round the drone), flat roofs, a coarser ground mesh. ?lite=1 or ?lite=0 in the address forces it either way. */
const LITE = (() => { try { const q = new URLSearchParams(location.search).get('lite'); if (q === '1') return true; if (q === '0') return false; } catch { /* no address */ }
  const ua = navigator.userAgent || ''; return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)) || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4); })();
const LITE_SMALL = LITE && navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;                 // the smallest: half as much again
const G = 9.81, DEG = Math.PI / 180;

/* ------------------------------------------------------------------ renderer and scene */
const canvas = $('view');
if (!document.createElement('canvas').getContext('webgl2')) {            // say so plainly instead of leaving a dead menu
  document.getElementById('nogl').hidden = false; document.getElementById('menu').hidden = true;
  throw new Error('WebGL 2 indisponible');
}
const IS_SOFTWARE_GL = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch { return false; }
})();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_SOFTWARE_GL, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = !IS_SOFTWARE_GL;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e12);
const camera = new THREE.PerspectiveCamera(75, 1, 0.015, 120);
const pmrem = new THREE.PMREMGenerator(renderer);
const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = studioEnv; scene.environmentIntensity = 0.35;

/* ------------------------------------------------------------------ level format
   A level is plain data. V1: written by hand, `scan` points at a prepared splat file.
   V2: the same record is produced from a player's video, or picked from the library. */
const LEVEL_BUREAU = {
  id: 'bureau-test', name: 'Bureau test',
  size: [12, 2.8, 8],
  scan: null,              // e.g. { splat: 'bureau.spz', collision: 'bureau.collision.glb' }
  sun: { elevation: 16, azimuth: 10 },
  surfaces: {              // hybrid surfaces: library material + tint
    floor: { material: 'parquet', tint: '#b9895a' },
    walls: { material: 'peinture', tint: '#e9e3d6' },
    ceiling: { material: 'dalles', tint: '#eeece6' },
    rug: { material: 'tapis', tint: '#33505c', rect: [2.5, 0.3, 5.5, 2.9] },
  },
  props: [
    ['desk', -3.2, -1.4, 2, 0], ['desk', -3.2, -0.6, 0, 1], ['chair', -3.2, -2.15, 2, 0.25], ['chair', -3.0, 0.2, 0, -0.35],
    ['desk', 0.6, -1.4, 2, 2], ['desk', 0.6, -0.6, 0, 3], ['chair', 0.8, -2.2, 2, -0.2], ['chair', 0.25, 0.15, 0, 0.3],
    ['table', 4.0, 1.6, 0], ['chair', 3.3, 0.72, 2, 0.1], ['chair', 4.7, 0.72, 2, -0.15], ['chair', 3.3, 2.48, 0, -0.1], ['chair', 4.7, 2.48, 0, 0.4],
    ['shelf', -5.82, 0.9, 1], ['shelf', -5.82, -0.3, 1], ['sofa', -1.6, 3.42, 0], ['bed', 0.35, 3.25, 0],
    ['plant', 5.35, -3.35, 0], ['plant', -5.35, 3.35, 0], ['printer', 5.55, -1.3, 3], ['boxes', -5.3, -3.3, 0], ['bin', 1.75, -0.4, 0],
    ['lamp', -3.2, -1.0, 0], ['lamp', 0.6, -1.0, 0], ['lamp', 4.0, 1.6, 0], ['pad', -4.6, 2.4, 0], ['board', 5.96, 1.6, 3],
    ['poster', -5.96, 2.7, 1, 0], ['poster', 1.2, 3.96, 2, 1], ['clock', -3.4, 3.96, 2], ['door', 3.4, 3.97, 2], ['extinguisher', 5.82, -0.2, 3],
  ],
  spawn: { pos: [-4.6, 0, 2.4], yaw: -90 * DEG },
  dogBed: [0.35, 3.25],
  gates: [
    { pos: [-2.4, 1.2, 2.4], yaw: 90 * DEG, r: 0.45 },
    { pos: [-1.3, 1.05, -0.2], yaw: 0, r: 0.45 },
    { pos: [0.6, 1.75, -3.0], yaw: 90 * DEG, r: 0.45 },
    { pos: [3.2, 0.45, -2.6], yaw: 90 * DEG, r: 0.38 },
    { pos: [4.0, 1.35, 1.6], yaw: 0, r: 0.42 },
    { pos: [1.4, 2.25, 3.0], yaw: 90 * DEG, r: 0.42 },
    { pos: [-3.2, 0.7, 2.9], yaw: 90 * DEG, r: 0.42 },
  ],
  gatesCar: [              // floor course for the car: arches to drive through, under the desks and the meeting table
    { pos: [-2.6, 0.4, 2.4], yaw: 90 * DEG, r: 0.4 }, { pos: [-1.3, 0.4, 0.5], yaw: 0, r: 0.4 }, { pos: [0.6, 0.4, -3.0], yaw: 90 * DEG, r: 0.4 },
    { pos: [3.2, 0.4, -2.6], yaw: 90 * DEG, r: 0.4 }, { pos: [4.0, 0.36, 1.6], yaw: 0, r: 0.36 }, { pos: [1.5, 0.4, 2.3], yaw: 90 * DEG, r: 0.4 }, { pos: [-3.3, 0.4, 1.3], yaw: 90 * DEG, r: 0.4 },
  ],
  medals: { quad: { or: 18, argent: 26, bronze: 40 }, car: { or: 17, argent: 24, bronze: 38 } },
};

/* ------------------------------------------------------------------ world state */
const NO_GATES = Object.freeze([]), freeRoam = () => settings.play !== 'course';
const world = {
  name: '', isScan: false, city: false, cityId: '', monde: false, groundAt: null, surfAt: null,
  group: new THREE.Group(),       // visuals of the hand-built room
  colliders: [],                  // {min:[x,y,z], max:[x,y,z], dogIgnore}
  vox: null,                      // occupancy grid built from a scan
  bounds: { min: new V3(), max: new V3() },
  nav: null,
  gateList: [], gateGroup: new THREE.Group(),       // the course of the level; world.gates is what the game plays with: nothing in free roam
  get gates() { return freeRoam() ? NO_GATES : this.gateList; },
  spawn: { pos: new V3(), yaw: 0 }, bed: new V3(),
};
scene.add(world.group, world.gateGroup);
function addCollider(x0, y0, z0, x1, y1, z1, dogIgnore = false) {
  world.colliders.push({ min: [x0, y0, z0], max: [x1, y1, z1], dogIgnore });
}
function disposeTree(root) {
  root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  root.clear();
}
function clearWorld() {
  disposeTree(world.group); disposeTree(world.gateGroup);
  world.colliders.length = 0; world.gateList.length = 0; world.vox = null; world.nav = null;
}

/* === 01b-art.js === */
/* ------------------------------------------------------------------ procedural PBR surfaces
   Every library material is painted at load time: colour, height (turned into a normal map)
   and roughness. A level names a material and a tint; for a scan the tint is measured on it. */
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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

/* === 01c-physics.js === */
/* ------------------------------------------------------------------ collision: sphere against boxes and voxels */
const _n = new V3();
function sphereBox(p, r, x0, y0, z0, x1, y1, z1, onHit) {
  const qx = clamp(p.x, x0, x1), qy = clamp(p.y, y0, y1), qz = clamp(p.z, z0, z1);
  let dx = p.x - qx, dy = p.y - qy, dz = p.z - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2); _n.set(dx / d, dy / d, dz / d); p.addScaledVector(_n, r - d);
  } else {                                     // centre inside the box: leave by the nearest face
    const pen = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z];
    let k = 0; for (let i = 1; i < 6; i++) if (pen[i] < pen[k]) k = i;
    _n.set(k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, k === 4 ? -1 : k === 5 ? 1 : 0);
    p.addScaledVector(_n, pen[k] + r);
  }
  onHit(_n);
}
function collideSphere(p, r, onHit) {
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) { const a = cs[i].min, b = cs[i].max; sphereBox(p, r, a[0], a[1], a[2], b[0], b[1], b[2], onHit); }
  const v = world.vox;
  if (v) {
    // the car rides below the lowest layer of scan obstacles: test it against the layer just above, as if lowered to the floor
    const s = v.cs, lift = isCar() ? (v.jMin || 0) * s + 0.02 : 0, y0 = p.y; p.y += lift;
    const i0 = Math.max(0, Math.floor((p.x - r - v.ox) / s)), i1 = Math.min(v.nx - 1, Math.floor((p.x + r - v.ox) / s));
    const j0 = Math.max(0, Math.floor((p.y - r - v.oy) / s)), j1 = Math.min(v.ny - 1, Math.floor((p.y + r - v.oy) / s));
    const k0 = Math.max(0, Math.floor((p.z - r - v.oz) / s)), k1 = Math.min(v.nz - 1, Math.floor((p.z + r - v.oz) / s));
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (v.solid[(j * v.nz + k) * v.nx + i]) sphereBox(p, r, v.ox + i * s, v.oy + j * s, v.oz + k * s, v.ox + (i + 1) * s, v.oy + (j + 1) * s, v.oz + (k + 1) * s, onHit);
    }
    if (lift) p.y = y0;
  }
  if (world.city) cityCollide(p, r, onHit);
}
function pointBlocked(x, y, z) {
  if (world.city && cityBlocked(x, y, z)) return true;
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) { const a = cs[i].min, b = cs[i].max; if (x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2]) return true; }
  return voxAt(x, y, z);
}
function voxAt(x, y, z) {
  const v = world.vox; if (!v) return false;
  const i = Math.floor((x - v.ox) / v.cs), j = Math.floor((y - v.oy) / v.cs), k = Math.floor((z - v.oz) / v.cs);
  if (i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz) return false;
  return v.solid[(j * v.nz + k) * v.nx + i] === 1;
}

/* ------------------------------------------------------------------ floor navigation grid for the dog */
const NAV_CS = 0.2, DOG_H = 0.55, DOG_PAD = 0.2;
function buildNav() {
  const b = world.bounds, nx = Math.ceil((b.max.x - b.min.x) / NAV_CS), nz = Math.ceil((b.max.z - b.min.z) / NAV_CS);
  const blocked = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = b.min.x + (i + 0.5) * NAV_CS, z = b.min.z + (k + 0.5) * NAV_CS;
    let hit = false;
    for (const c of world.colliders) {
      if (c.dogIgnore || c.min[1] > DOG_H || c.max[1] < 0.06) continue;
      if (x > c.min[0] - DOG_PAD && x < c.max[0] + DOG_PAD && z > c.min[2] - DOG_PAD && z < c.max[2] + DOG_PAD) { hit = true; break; }
    }
    if (!hit && world.vox) {                       // scan: an obstacle is something at least three voxel layers tall between ankle and hip height
      const v = world.vox, c = v.cs, pad = 0.14;
      const a0 = Math.max(0, Math.floor((x - pad - v.ox) / c)), a1 = Math.min(v.nx - 1, Math.floor((x + pad - v.ox) / c));
      const c0 = Math.max(0, Math.floor((z - pad - v.oz) / c)), c1 = Math.min(v.nz - 1, Math.floor((z + pad - v.oz) / c));
      const j0 = Math.max(v.jMin || 0, Math.floor(0.14 / c)), j1 = Math.min(v.ny - 1, Math.floor(0.95 / c)); let layers = 0;
      for (let j = j0; j <= j1 && layers < 3; j++) { let any = false; for (let cc = c0; cc <= c1 && !any; cc++) for (let a = a0; a <= a1; a++) if (v.solid[(j * v.nz + cc) * v.nx + a]) { any = true; break; } if (any) layers++; }
      hit = layers >= 3;
    }
    blocked[k * nx + i] = hit ? 1 : 0;
  }
  world.nav = { nx, nz, blocked, g: new Float32Array(nx * nz), from: new Int32Array(nx * nz), closed: new Uint8Array(nx * nz) };
}
const navI = (x) => clamp(Math.floor((x - world.bounds.min.x) / NAV_CS), 0, world.nav.nx - 1);
const navK = (z) => clamp(Math.floor((z - world.bounds.min.z) / NAV_CS), 0, world.nav.nz - 1);
const navX = (i) => world.bounds.min.x + (i + 0.5) * NAV_CS;
const navZ = (k) => world.bounds.min.z + (k + 0.5) * NAV_CS;
function navFree(x, z) {
  const b = world.bounds;
  if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) return false;
  return !world.nav.blocked[navK(z) * world.nav.nx + navI(x)];
}
function nearestFree(i, k) {
  const { nx, nz, blocked } = world.nav;
  if (!blocked[k * nx + i]) return [i, k];
  for (let r = 1; r < 40; r++) {
    let best = null, bd = 1e9;
    for (let dk = -r; dk <= r; dk++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dk)) !== r) continue;
      const a = i + di, c = k + dk;
      if (a < 0 || c < 0 || a >= nx || c >= nz || blocked[c * nx + a]) continue;
      const d = di * di + dk * dk; if (d < bd) { bd = d; best = [a, c]; }
    }
    if (best) return best;
  }
  return [i, k];
}
function lineFree(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.1));
  for (let s = 0; s <= n; s++) if (!navFree(lerp(x0, x1, s / n), lerp(z0, z1, s / n))) return false;
  return true;
}
/* A* on the grid, eight neighbours, no cutting through blocked corners. Returns world points. */
function findPath(x0, z0, x1, z1) {
  const nav = world.nav, { nx, nz, blocked, g, from, closed } = nav;
  const [si, sk] = nearestFree(navI(x0), navK(z0)), [ti, tk] = nearestFree(navI(x1), navK(z1));
  const start = sk * nx + si, goal = tk * nx + ti;
  g.fill(Infinity); closed.fill(0); from.fill(-1);
  const heap = [], hf = [];
  const push = (id, f) => { let i = heap.length; heap.push(id); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = id; hf[i] = f; };
  const pop = () => {
    const top = heap[0], id = heap.pop(), f = hf.pop(), n = heap.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = id; hf[i] = f; }
    return top;
  };
  const h = (i, k) => { const dx = Math.abs(i - ti), dz = Math.abs(k - tk); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  g[start] = 0; push(start, h(si, sk));
  let found = false;
  while (heap.length) {
    const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const ci = cur % nx, ck = (cur / nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue;
      const a = ci + di, c = ck + dk; if (a < 0 || c < 0 || a >= nx || c >= nz) continue;
      const id = c * nx + a; if (blocked[id] || closed[id]) continue;
      if (di && dk && (blocked[ck * nx + a] || blocked[c * nx + ci])) continue;
      const ng = g[cur] + (di && dk ? 1.414 : 1);
      if (ng < g[id]) { g[id] = ng; from[id] = cur; push(id, ng + h(a, c)); }
    }
  }
  if (!found) return null;
  const pts = [];
  for (let id = goal; id !== -1; id = from[id]) pts.push([navX(id % nx), navZ((id / nx) | 0)]);
  pts.reverse();
  return pts;
}

/* === 01d-room.js === */
/* ------------------------------------------------------------------ lighting rig
   Golden hour: a low warm sun through the windows, cool sky light, warm bounce off the floor. */
const lights = {
  sun: new THREE.DirectionalLight(0xffc68c, 16), hemi: new THREE.HemisphereLight(0x9db8ea, 0x6a5a4c, 0.3),
  windows: [], bounce: [], gate: new THREE.PointLight(0xff6a10, 0, 4.5, 2), sunDir: new V3(-0.167, -0.276, 0.947),
};
{
  const s = lights.sun; s.castShadow = true; s.shadow.mapSize.set(4096, 4096); s.shadow.bias = -0.00025; s.shadow.normalBias = 0.02;
  const c = s.shadow.camera; c.left = -8.5; c.right = 8.5; c.top = 5.5; c.bottom = -5.5; c.near = 2; c.far = 60;
  scene.add(s, s.target, lights.hemi, lights.gate);
  for (let i = 0; i < 4; i++) { const p = new THREE.PointLight(0xa9c8ff, 0, 16, 2); lights.windows.push(p); scene.add(p); }
  for (let i = 0; i < 2; i++) { const p = new THREE.PointLight(0xffab66, 0, 9, 2); lights.bounce.push(p); scene.add(p); }
}
function aimSun(elevation, azimuth) {
  const e = elevation * DEG, a = azimuth * DEG;
  lights.sunDir.set(-Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e));     // direction the light travels
  lights.sun.target.position.set(0, 0.6, 0); lights.sun.position.copy(lights.sun.target.position).addScaledVector(lights.sunDir, -28);
}

/* ------------------------------------------------------------------ atmosphere: light shafts and dust */
const air = { group: new THREE.Group(), dust: null, windows: [] };
scene.add(air.group);
function buildAtmosphere(wins, wz, hz) {
  disposeTree(air.group); air.windows = wins;
  const d = lights.sunDir, pos = [], col = [];
  for (const w of wins) {                                        // one prism per window, from the glass down to the floor along the sun
    const top = [[w.x0, w.y1, wz], [w.x1, w.y1, wz]], bot = [[w.x1, w.y0, wz], [w.x0, w.y0, wz]], ring = [...top, ...bot];
    const far = ring.map(([x, y, z]) => { const t = Math.min(y / -d.y, (hz - z) / d.z); return [x + d.x * t, y + d.y * t, z + d.z * t]; });
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4; for (const p of [ring[i], ring[j], far[j], ring[i], far[j], far[i]]) pos.push(...p);
      for (const k of [1, 1, 0.25, 1, 0.25, 0.25]) col.push(k, k, k);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const shafts = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.74, 0.45).multiplyScalar(0.03), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  shafts.userData.noAO = true; shafts.renderOrder = 5; air.group.add(shafts);
  // dust motes: only the ones inside a shaft catch the light
  const N = 700, p = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { p[i * 3] = rand(-5.8, 5.8); p[i * 3 + 1] = rand(0.1, 2.6); p[i * 3 + 2] = rand(-3.9, 3.9); seed[i] = Math.random() * 100; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const wu = []; for (let i = 0; i < 4; i++) { const w = wins[i] || { x0: 0, x1: 0, y0: 0, y1: 0 }; wu.push(new THREE.Vector4(w.x0, w.x1, w.y0, w.y1)); }
  air.dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSun: { value: d.clone() }, uWz: { value: wz }, uWin: { value: wu }, uScale: { value: 1 } },
    vertexShader: `uniform float uTime, uWz, uScale; uniform vec3 uSun; uniform vec4 uWin[4]; attribute float seed; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime*0.11+seed)*0.35, sin(uTime*0.07+seed*1.7)*0.18, cos(uTime*0.09+seed*0.6)*0.35);
        float t = (p.z - uWz) / uSun.z; vec3 q = p - uSun * t; float lit = 0.0;
        for (int i = 0; i < 4; i++) { vec4 w = uWin[i]; lit = max(lit, step(w.x, q.x) * step(q.x, w.y) * step(w.z, q.y) * step(q.y, w.w)); }
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float tw = 0.6 + 0.4 * sin(uTime * 1.7 + seed * 9.0);
        vA = lit * tw * smoothstep(0.08, 0.5, -mv.z); gl_PointSize = uScale * (1.6 + fract(seed) * 2.2) / max(0.3, -mv.z); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.0, 0.82, 0.58) * 1.6 * a, a); }`,
  }));
  air.dust.frustumCulled = false; air.group.add(air.dust);
}

/* ------------------------------------------------------------------ the hand-built office */
function buildRoom(L) {
  clearWorld();
  if (!MAT.steel) initMaterials();
  world.name = L.name; world.isScan = false; world.city = false;
  const [sx, sy, sz] = L.size, hx = sx / 2, hz = sz / 2, S = L.surfaces, grp = world.group;
  world.bounds.min.set(-hx, 0, -hz); world.bounds.max.set(hx, sy, hz);
  aimSun(L.sun.elevation, L.sun.azimuth);
  const put = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; grp.add(m); return m; };
  const box = (w, h, d, x, y, z, mat, cast = true) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, cast);

  const floor = put(new THREE.PlaneGeometry(sx, sz), surfaceMaterial(S.floor.material, S.floor.tint, sx, sz, { envMapIntensity: 1.25 }), 0, 0, 0, false); floor.rotation.x = -Math.PI / 2;
  if (S.rug) {
    const [x0, z0, x1, z1] = S.rug.rect, w = x1 - x0, d = z1 - z0;
    box(w, 0.012, d, (x0 + x1) / 2, 0.006, (z0 + z1) / 2, surfaceMaterial(S.rug.material, S.rug.tint, w, d), false);
    box(w + 0.06, 0.008, d + 0.06, (x0 + x1) / 2, 0.004, (z0 + z1) / 2, flat(shade(S.rug.tint, 0.6), 1), false);
  }
  // ceiling slab: blocks the sun, carries the grid texture and the light panels
  const ceil = box(sx + 0.4, 0.2, sz + 0.4, 0, sy + 0.1, 0, surfaceMaterial(S.ceiling.material, S.ceiling.tint, sx, sz));
  for (const px of [-3.6, 0, 3.6]) for (const pz of [-1.8, 1.8]) box(1.19, 0.012, 0.59, px, sy - 0.005, pz, MAT.panel, false);
  const T = 0.2, wall = (w) => surfaceMaterial(S.walls.material, S.walls.tint, w, sy);
  box(sx + 2 * T, sy, T, 0, sy / 2, hz + T / 2, wall(sx)); box(T, sy, sz, -hx - T / 2, sy / 2, 0, wall(sz)); box(T, sy, sz, hx + T / 2, sy / 2, 0, wall(sz));
  // window wall: four openings, frames, sills, glass, radiators, blinds
  const wz = -hz - T / 2, sill = 0.9, top = 2.4, ww = 1.8, cx = [-4.2, -1.4, 1.4, 4.2], wins = [];
  box(sx + 2 * T, sill, T, 0, sill / 2, wz, wall(sx)); box(sx + 2 * T, sy - top, T, 0, (sy + top) / 2, wz, wall(sx));
  let x = -hx - T;
  cx.forEach((c, i) => {
    box(c - ww / 2 - x, top - sill, T, (x + c - ww / 2) / 2, (sill + top) / 2, wz, wall(1.2)); x = c + ww / 2;
    wins.push({ x0: c - ww / 2, x1: c + ww / 2, y0: sill, y1: top });
    const fy = (sill + top) / 2, fh = top - sill;
    for (const fx of [-ww / 2 + 0.02, 0, ww / 2 - 0.02]) box(0.04, fh, 0.06, c + fx, fy, wz + 0.02, MAT.steel, false);
    box(ww, 0.04, 0.06, c, sill + 0.02, wz + 0.02, MAT.steel, false); box(ww, 0.04, 0.06, c, top - 0.02, wz + 0.02, MAT.steel, false);
    box(ww + 0.1, 0.035, 0.26, c, sill - 0.012, -hz + 0.05, MAT.white, false);
    put(new THREE.PlaneGeometry(ww, fh), MAT.glass, c, fy, wz, false).userData.noAO = true;
    put(new RoundedBoxGeometry(1.3, 0.52, 0.07, 2, 0.02), MAT.white, c, 0.42, -hz + 0.07, false); addCollider(c - 0.65, 0.14, -hz, c + 0.65, 0.7, -hz + 0.11);
    if (i === 0 || i === 2) {                                    // half-lowered slatted blinds: they stripe the sunlight
      const n = 13, slats = new THREE.InstancedMesh(new THREE.BoxGeometry(ww - 0.08, 0.003, 0.045), MAT.white, n), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0, 0));
      for (let k = 0; k < n; k++) { m4.compose(new V3(c, top - 0.07 - k * 0.052, -hz - 0.03), q4, new V3(1, 1, 1)); slats.setMatrixAt(k, m4); }
      slats.castShadow = true; slats.receiveShadow = true; grp.add(slats); box(ww - 0.04, 0.04, 0.06, c, top - 0.03, -hz - 0.03, MAT.white, false);
    }
  });
  box(hx + T - x, top - sill, T, (x + hx + T) / 2, (sill + top) / 2, wz, wall(1.2));
  // skyline backdrop 44 m beyond the glass: far enough that it barely slides as the drone moves
  const SKY_D = 44, sunX = 0.5 + SKY_D * Math.tan(L.sun.azimuth * DEG) / 180, sunUp = SKY_D * Math.tan(L.sun.elevation * DEG);
  const sky = put(new THREE.PlaneGeometry(180, 34), new THREE.MeshBasicMaterial({ map: skyTexture(sunX, sunUp * 640 / 34), color: new THREE.Color(2.1, 2.1, 2.1), fog: false }), 0, 9, -hz - SKY_D, false);
  sky.userData.noAO = true;
  // the city far below the windows, so looking down from a high flight never shows a void
  put(new THREE.PlaneGeometry(180, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6a5850).multiplyScalar(2.1), fog: false }), 0, -38, -hz - SKY_D, false).userData.noAO = true;
  scene.background.set(0x8a7468);
  for (const [w, d, bx, bz] of [[sx, 0.012, 0, hz - 0.006], [0.012, sz, -hx + 0.006, 0], [0.012, sz, hx - 0.006, 0]]) box(w, 0.09, d, bx, 0.045, bz, MAT.white, false);
  // room shell colliders
  addCollider(-hx - 2, -2, -hz - 2, hx + 2, 0, hz + 2, true); addCollider(-hx - 2, sy, -hz - 2, hx + 2, sy + 2, hz + 2, true);
  addCollider(-hx - 2, 0, hz, hx + 2, sy, hz + 2); addCollider(-hx - 2, 0, -hz - 2, hx + 2, sy, -hz);
  addCollider(-hx - 2, 0, -hz, -hx, sy, hz); addCollider(hx, 0, -hz, hx + 2, sy, hz);

  for (const [type, px, pz, q = 0, e = 0] of L.props) PROPS[type](prop(px, pz, q, type === 'chair' ? e : 0), e);
  world.spawn.pos.fromArray(L.spawn.pos); world.spawn.yaw = L.spawn.yaw; world.bed.set(L.dogBed[0], 0, L.dogBed[1]);
  grp.visible = true;
  // lights
  lights.sun.intensity = 10; lights.hemi.intensity = 0.4;
  lights.windows.forEach((p, i) => { p.position.set(cx[i], 1.75, -hz - 0.35); p.intensity = 9; });
  lights.bounce[0].position.set(-2.6, 0.35, 1.2); lights.bounce[1].position.set(1.6, 0.35, 1.6); lights.bounce.forEach((p) => { p.intensity = 1.3; }); lightsOn();
  buildAtmosphere(wins, -hz, hz);
  world.courses = { air: L.gates, ground: L.gatesCar }; setGates(isCar() ? L.gatesCar : L.gates); buildNav(); captureRoomEnv();
}
/* Reflections and ambient light come from the room itself: render it once into a cube map. */
function captureRoomEnv() {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.05, 60, rt);
  cam.position.set(0.4, 1.35, 0.6);
  const hide = [world.gateGroup, air.group, drone.group, dog.root], was = hide.map((o) => o.visible);
  hide.forEach((o) => { o.visible = false; });
  scene.environment = studioEnv; scene.environmentIntensity = 0.3; cam.update(renderer, scene);
  const first = pmrem.fromCubemap(rt.texture); scene.environment = first.texture; scene.environmentIntensity = 1; cam.update(renderer, scene);   // second pass adds one more bounce
  const env = pmrem.fromCubemap(rt.texture); scene.environment = env.texture; scene.environmentIntensity = 1.0;
  first.dispose(); rt.dispose(); if (world.env) world.env.dispose(); world.env = env;
  hide.forEach((o, i) => { o.visible = was[i]; });
}

/* A light that is out is taken off the scene's count: every lit surface pays for every point light there is, even a dark one.
   The room's six (windows, bounce) only shine in the room; the gate's glow only on a course; the three muzzle flashes only with combat on.
   Over the city in free roam that leaves one point light (the craft's own) instead of eleven. Called when any of those change. */
function lightsOn() {
  for (const p of [...lights.windows, ...lights.bounce]) p.visible = p.intensity > 0;
  lights.gate.visible = !freeRoam(); for (const b of blasts) b.l.visible = !!settings.combat;
}
/* ------------------------------------------------------------------ gates: LED hoops hung from the ceiling or set on a stand */
const GATE_LED = { next: [0xff6410, 7.5], later: [0xdfe9ff, 1.3], done: [0x44ff96, 1.2] };
const gateFx = { beacon: null, holo: null, line: null, burst: null, burstT: 0, burstR: 1 };
function ensureGateFx() {
  if (gateFx.beacon) return;
  // 1. Vertical additive sky-beacon pillar on the active outdoor gate (1 draw call)
  const bGeo = new THREE.CylinderGeometry(0.18, 1.0, 26, 16, 1, true);
  bGeo.translate(0, 13, 0);
  const bPos = bGeo.attributes.position, bCol = new Float32Array(bPos.count * 3);
  for (let i = 0; i < bPos.count; i++) {
    const h = clamp(bPos.getY(i) / 26, 0, 1), a = Math.pow(1 - h, 1.9);
    bCol[i * 3] = 1.0 * a; bCol[i * 3 + 1] = (0.48 + 0.32 * h) * a; bCol[i * 3 + 2] = 0.12 * a;
  }
  bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  gateFx.beacon = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true,
  }));
  gateFx.beacon.userData.noAO = true; gateFx.beacon.renderOrder = 5; gateFx.beacon.visible = false;
  scene.add(gateFx.beacon);

  // 2. Pulsing holographic inner guide ring on the active gate (1 draw call)
  gateFx.holo = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.032, 6, 36),
    new THREE.MeshBasicMaterial({ color: 0xffa640, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  gateFx.holo.userData.noAO = true; gateFx.holo.renderOrder = 6; gateFx.holo.visible = false;
  scene.add(gateFx.holo);

  // 3. 3D Racing line ribbon connecting active gate -> upcoming gate (1 draw call, zero per-frame GC)
  const LN = 28;
  const lPos = new Float32Array(LN * 3), lCol = new Float32Array(LN * 3);
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
  gateFx.line = new THREE.Line(lGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  gateFx.line.frustumCulled = false; gateFx.line.userData.noAO = true; gateFx.line.renderOrder = 5; gateFx.line.visible = false;
  scene.add(gateFx.line);

  // 4. Expanding neon shockwave ring on gate pass (1 draw call, zero GC)
  gateFx.burst = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.055, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0x44ff96, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  gateFx.burst.userData.noAO = true; gateFx.burst.renderOrder = 7; gateFx.burst.visible = false;
  scene.add(gateFx.burst);
}
function triggerGateBurst(g) {
  ensureGateFx();
  gateFx.burst.position.copy(g.pos);
  gateFx.burst.rotation.set(0, g.yaw, 0);
  gateFx.burstR = g.r;
  gateFx.burstT = 0.45;
  gateFx.burst.scale.setScalar(g.r);
  gateFx.burst.material.opacity = 0.95;
  gateFx.burst.visible = true;
}
function syncGateGuides(next) {
  ensureGateFx();
  const show = !freeRoam() && !livOn() && world.gates.length > 0;
  const cur = show ? world.gates[next] : null;
  const nxt = show ? world.gates[next + 1] : null;
  if (cur && world.city) {
    gateFx.beacon.position.set(cur.pos.x, cur.pos.y + cur.r * 0.55, cur.pos.z);
    gateFx.beacon.scale.set(cur.r * 0.7, 1, cur.r * 0.7);
    gateFx.beacon.visible = true;
  } else {
    gateFx.beacon.visible = false;
  }
  if (cur) {
    gateFx.holo.position.copy(cur.pos);
    gateFx.holo.rotation.set(0, cur.yaw, 0);
    gateFx.holo.scale.setScalar(cur.r * 0.86);
    gateFx.holo.visible = true;
  } else {
    gateFx.holo.visible = false;
  }
  if (cur && nxt && world.city) {
    const pos = gateFx.line.geometry.attributes.position.array;
    const col = gateFx.line.geometry.attributes.color.array;
    const LN = pos.length / 3;
    const ax = cur.pos.x, ay = cur.pos.y, az = cur.pos.z;
    const bx = nxt.pos.x, by = nxt.pos.y, bz = nxt.pos.z;
    const d = Math.hypot(bx - ax, by - ay, bz - az);
    const tang = Math.min(d * 0.34, 24);
    // Tangent along gate normal pointing toward next gate
    const dot0 = cur.n.x * (bx - ax) + cur.n.z * (bz - az);
    const s0 = dot0 >= 0 ? 1 : -1;
    const c1x = ax + cur.n.x * s0 * tang, c1y = lerp(ay, by, 0.32) + Math.min(3.5, d * 0.04), c1z = az + cur.n.z * s0 * tang;
    const dot1 = nxt.n.x * (bx - ax) + nxt.n.z * (bz - az);
    const s1 = dot1 >= 0 ? 1 : -1;
    const c2x = bx - nxt.n.x * s1 * tang, c2y = lerp(ay, by, 0.72) + Math.min(2.5, d * 0.03), c2z = bz - nxt.n.z * s1 * tang;
    for (let i = 0; i < LN; i++) {
      const t = i / (LN - 1), u = 1 - t;
      const u3 = u * u * u, u2t = 3 * u * u * t, ut2 = 3 * u * t * t, t3 = t * t * t;
      pos[i * 3] = u3 * ax + u2t * c1x + ut2 * c2x + t3 * bx;
      pos[i * 3 + 1] = u3 * ay + u2t * c1y + ut2 * c2y + t3 * by;
      pos[i * 3 + 2] = u3 * az + u2t * c1z + ut2 * c2z + t3 * bz;
      const fade = Math.sin(t * Math.PI) * (1 - t * 0.35);
      col[i * 3] = lerp(1.0, 0.28, t) * fade;
      col[i * 3 + 1] = lerp(0.46, 0.86, t) * fade;
      col[i * 3 + 2] = lerp(0.10, 1.0, t) * fade;
    }
    gateFx.line.geometry.attributes.position.needsUpdate = true;
    gateFx.line.geometry.attributes.color.needsUpdate = true;
    gateFx.line.visible = true;
  } else {
    gateFx.line.visible = false;
  }
}
function setGates(list) {
  disposeTree(world.gateGroup); world.gateList.length = 0;
  const H = world.bounds.max.y, body = flat(0x17191c, 0.5, 0.3), wire = flat(0x202326, 0.6, 0.5);
  for (const g of list) {
    const grp = new THREE.Group(); grp.position.fromArray(g.pos); grp.rotation.y = g.yaw; world.gateGroup.add(grp);
    const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; grp.add(m); return m; };
    const out = g.out ?? world.city, fat = out ? 2.4 : 1;                                   // outdoors the hoops are seen from far away
    add(new THREE.TorusGeometry(g.r, 0.02 * fat, 10, 48), body, 0, 0, 0, !out);
    const led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.4 });
    add(new THREE.TorusGeometry(g.r - 0.016 * fat, 0.0095 * fat * 1.35, 8, 48), led, 0, 0, 0, false);
    const gy = world.groundAt ? world.groundAt(g.pos[0], g.pos[2]) : 0, up = g.pos[1] - gy;
    if (out && up >= 1.0) {
      // outdoors a high gate simply hovers: four small rotor pods on the rim
      for (const a of [0.79, 2.36, 3.93, 5.5]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 10), body, Math.cos(a) * (g.r + 0.03), Math.sin(a) * (g.r + 0.03), 0, false).rotation.x = Math.PI / 2;
    } else if (up >= 1.0) {
      for (const sx of [-1, 1]) { const ax = sx * g.r * 0.5, ay = g.r * 0.866, len = Math.max(0.05, (g.ceil ?? H) - g.pos[1] - ay); add(new THREE.CylinderGeometry(0.0022, 0.0022, len, 5), wire, ax, ay + len / 2, 0, false); }
    } else {
      const len = Math.max(0.02, up - g.r); add(new THREE.CylinderGeometry(0.012, 0.012, len, 8), body, 0, -g.r - len / 2, 0, !out);
      add(new THREE.CylinderGeometry(0.17, 0.19, 0.016, 20), body, 0, -up + 0.008, 0, !out);
    }
    world.gateList.push({ pos: new V3().fromArray(g.pos), n: new V3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), r: g.r, yaw: g.yaw, name: g.name || '', led, flash: 0, base: 0.5 });
  }
  syncGateGuides(0);
}
function paintGates(next) {
  world.gates.forEach((g, i) => { const [c, k] = GATE_LED[i < next ? 'done' : i === next ? 'next' : 'later']; g.led.emissive.set(c); g.base = k; });
  const n = world.gates[next];
  if (n) { lights.gate.position.copy(n.pos); lights.gate.intensity = 2.4; } else lights.gate.intensity = 0;
  syncGateGuides(next);
}
function animateGates(dt, now) {
  const pulse = 0.82 + 0.18 * Math.sin(now * 0.006);
  const gatesActive = !freeRoam() && !livOn() && world.gates.length > 0;
  for (const g of world.gates) { g.flash = Math.max(0, g.flash - dt * 2.5); g.led.emissiveIntensity = g.base * (g.base > 3 ? pulse : 1) + g.flash * 9; }
  if (gateFx.beacon && !gatesActive && gateFx.beacon.visible) { gateFx.beacon.visible = false; gateFx.holo.visible = false; gateFx.line.visible = false; }
  if (gateFx.holo && gateFx.holo.visible) {
    const active = world.gates[game.next];
    if (active) {
      const wave = 0.83 + 0.07 * Math.sin(now * 0.0055);
      gateFx.holo.scale.setScalar(active.r * wave);
      gateFx.holo.material.opacity = 0.35 + 0.32 * pulse;
    } else {
      gateFx.holo.visible = false;
    }
  }
  if (gateFx.beacon && gateFx.beacon.visible) {
    gateFx.beacon.material.opacity = (0.28 + 0.14 * Math.sin(now * 0.004)) * (game.state === 'play' ? 1 : 0.65);
  }
  if (gateFx.burstT > 0 && gateFx.burst) {
    gateFx.burstT = Math.max(0, gateFx.burstT - dt);
    const p = 1 - gateFx.burstT / 0.45;
    gateFx.burst.scale.setScalar(gateFx.burstR * (1 + p * 1.45));
    gateFx.burst.material.opacity = (1 - p) * (1 - p) * 0.92;
    if (gateFx.burstT <= 0) gateFx.burst.visible = false;
  }
  if (air.dust) air.dust.material.uniforms.uTime.value = now * 0.001;
}

/* === 02-drone.js === */
/* ------------------------------------------------------------------ settings and persistence */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage may be unavailable */ } },
};
const savedCraft = store.get('drone-bureau-engin');
const settings = {
  craft: savedCraft === 'car' ? 'car' : 'quad', mode: 'assist',                    // the plane was taken out on 2 December 2026: a craft saved as 'plane' comes back as the drone
  cam: 'fpv', camCar: 'chase', delivery: store.get('drone-bureau-livraison-on') === 'oui', play: store.get('drone-bureau-jeu') === 'course' ? 'course' : 'libre', muted: false, volume: (() => { const v = parseFloat(store.get('drone-bureau-volume')); return v >= 0 && v <= 1 ? v : 0.8; })(), dogAsleep: store.get('drone-bureau-chien') === 'dort', combat: store.get('drone-bureau-combat') === 'oui', streetNames: store.get('drone-bureau-rues') !== 'non',
};
const isCar = () => settings.craft === 'car';
const viewOf = () => (isCar() ? settings.camCar : settings.cam);

/* ------------------------------------------------------------------ input: mouse aim, keyboard, gamepad, touch sticks
   Mouse aim, as in arcade flight games: the mouse moves an aim direction and the craft follows it.
   With pointer lock the mouse is relative; if the browser refuses the lock, the cursor's offset
   from the centre of the screen steers instead. */
const keys = new Set();
const input = { throttle: 0, yaw: 0, pitch: 0, roll: 0, brake: 0, boost: 0, lean: 0 };
const aim = { yaw: 0, pitch: 0 };                       // world angles of the aim direction
const mouse = { dx: 0, dy: 0, locked: false, wasLocked: false, nx: 0, ny: 0, seen: false };
const touchAxes = { lx: 0, ly: 0, rx: 0, ry: 0, active: false };
const touchBtn = { hop: false, boost: false, fire: false };      // the buttons beside the sticks: what Space, Shift and F do on a keyboard
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'KeyC', 'KeyM', 'KeyR', 'KeyN', 'Escape', 'KeyP', 'ShiftRight', 'KeyB', 'KeyL']);
window.addEventListener('keydown', (e) => {
  if (game.state === 'replay') { if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); replayKey(e.code); } return; }
  if (!GAME_KEYS.has(e.code) || e.metaKey || e.altKey || e.ctrlKey) return;
  if (game.state === 'play' || e.code === 'Escape') e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyC') toggleCam();
  else if (e.code === 'KeyM' && settings.craft === 'quad') nextMode();
  else if (e.code === 'KeyN') toggleSound();
  else if (e.code === 'KeyO') photoAsk();
  else if (e.code === 'KeyJ') clipToggle();
  else if (e.code === 'KeyB' && isCar() && game.state === 'play') sfx.bell();
  else if (e.code === 'KeyL' && world.city && game.state === 'play') nextAmbiance(true);
  else if (e.code === 'KeyK' && game.state === 'play' && livOn()) { livReset(); toast('Nouveau service : cinq minutes'); }
  else if (e.code === 'KeyX') circDrop();
  else if (e.code === 'KeyV' && game.state === 'play') livAgain();
  else if (e.code === 'Backspace' && game.state === 'play' && freeRoam()) circUndo();
  else if (e.code === 'KeyR' && game.state === 'play') respawnDrone(true);
  else if (e.code === 'Escape' || e.code === 'KeyP') { if (game.state === 'play') openMenu('pause'); else if (game.state === 'paused') resumeGame(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; }
  else { mouse.nx = (e.clientX / window.innerWidth) * 2 - 1; mouse.ny = (e.clientY / window.innerHeight) * 2 - 1; mouse.seen = true; }
});
document.addEventListener('pointerlockchange', () => {
  mouse.locked = document.pointerLockElement === canvas; mouse.dx = mouse.dy = 0;
  if (!mouse.locked && mouse.wasLocked && game.state === 'play') openMenu('pause');      // Esc releases the mouse: treat it as pause
  mouse.wasLocked = mouse.locked;
});
function lockMouse() {
  if (touchAxes.active) return;
  try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch { /* refused: the cursor-offset fallback takes over */ }
}
function unlockMouse() { mouse.wasLocked = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* nothing to release */ } }

function bindStick(el, ax, ay) {
  const knob = el.querySelector('i'); let id = null;
  const set = (e) => {
    const r = el.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    touchAxes[ax] = x; touchAxes[ay] = -y; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; touchAxes[ax] = touchAxes[ay] = 0; knob.style.transform = ''; };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* not capturable */ } set(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
bindStick($('stick-l'), 'lx', 'ly'); bindStick($('stick-r'), 'rx', 'ry');
function bindTouchBtn(el, key) {
  let id = null;
  const end = (e) => { if (e.pointerId !== id) return; id = null; touchBtn[key] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* not capturable */ } touchBtn[key] = true; el.classList.add('on'); try { navigator.vibrate?.(8); } catch { /* no haptics */ } e.preventDefault(); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindTouchBtn($('tb-hop'), 'hop'); bindTouchBtn($('tb-boost'), 'boost'); bindTouchBtn($('tb-fire'), 'fire');
/* A finger still down when the menu or the replay hides the controls never sends its release there: let go of everything. */
function touchRelease() {
  touchAxes.lx = touchAxes.ly = touchAxes.rx = touchAxes.ry = 0; touchBtn.hop = touchBtn.boost = touchBtn.fire = false;
  for (const el of $('touch').children) { el.classList.remove('on'); const k = el.querySelector('i'); if (k) k.style.transform = ''; }
}
/* Which buttons the craft has: jump and turbo on the scooter, the throw when there is a bag on board or a cannon. */
function touchSync() {
  if (!touchAxes.active || $('touch').hidden) return;
  const car = isCar(), bag = livOn() && liv.state === 'drop' && !liv.shot, fire = bag || settings.combat, T = $('touch'), set = (el, show) => { if (el.hidden === show) el.hidden = !show; };
  set($('tb-hop'), car); set($('tb-boost'), car); set($('tb-fire'), fire); if (!fire) touchBtn.fire = false;
  if (T.classList.contains('air') === car) T.classList.toggle('air', !car);
  const f = $('tb-fire'), word = bag ? 'Lancer' : 'Tirer'; if (fire && f.textContent !== word) { f.textContent = word; f.setAttribute('aria-label', word); }
  if (car) { const b = $('tb-boost'), empty = !(drone.gauge > 0.01); if (b.classList.contains('empty') !== empty) b.classList.toggle('empty', empty); }
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !touchAxes.active) { touchAxes.active = true; if (game.state === 'play') $('touch').hidden = false; labelSticks(); }
}, true);

const dz = (v) => (Math.abs(v) < 0.1 ? 0 : (v - Math.sign(v) * 0.1) / 0.9);
const expo = (v) => v * (0.45 + 0.55 * v * v);                                              // gentle around the centre, full at the edge
const MOUSE_SENS = 0.0023;
let padPrev = [];
function readInput(dt) {
  const k = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  const car = isCar(), byMouse = !car && settings.mode === 'mouse', aimed = byMouse;
  // analogue sources
  let lx = 0, ly = 0, rx = 0, ry = 0, analog = false, gas = 0, brk = 0; let padHop = false, padBoost = false;
  pro.radio = false;
  try {
    const pad0 = proPad();                                                              // the radio the sticks were assigned on, otherwise the first device with four axes
    for (const gp of pad0 ? [pad0] : []) {
      const PR = !car ? proRadio(gp) : null;                                 // a radio with its sticks assigned: the four axes as they are, the gas over its whole travel
      if (PR) { lx = PR.yaw; ly = PR.thr * 2 - 1; rx = PR.roll; ry = PR.pitch; analog = true; pro.thr = PR.thr; pro.radio = true; padPrev = gp.buttons.map((x) => x.pressed); break; }
      // Mode 2, as in Liftoff and other FPV sims: left stick throttle and yaw, right stick pitch and roll.
      // Browsers without the standard layout (Firefox with a DualSense) put the right stick on axes 2 and 5, the triggers on 3 and 4.
      const raw = gp.mapping !== 'standard' && gp.axes.length >= 6, A = gp.axes, a = [A[0], A[1], A[2], raw ? A[5] : A[3]].map(dz);
      if (a[0] || a[1] || a[2] || a[3]) { lx = a[0]; ly = -a[1]; rx = a[2]; ry = -a[3]; analog = true; }
      const btn = (i) => gp.buttons[i] || { pressed: false, value: 0 };
      gas = raw ? Math.max(btn(7).value, (A[4] + 1) / 2 || 0) : btn(7).value; brk = raw ? Math.max(btn(6).value, (A[3] + 1) / 2 || 0) : btn(6).value;
      if (gas < 0.05) gas = 0; if (brk < 0.05) brk = 0; if (gas || brk) analog = true; padHop = btn(0).pressed || btn(1).pressed; padBoost = btn(4).pressed;
      const b = gp.buttons.map((x) => x.pressed), hit = (i) => b[i] && !padPrev[i];
      // Cross confirms, Circle goes back, Square resets to the last gate, Triangle changes the view, Options pauses
      if (game.state === 'play') {
        if (hit(2)) respawnDrone(true);
        if (hit(3)) toggleCam();
        if (hit(9)) openMenu('pause');
      } else if (game.state === 'paused') { if (hit(9) || hit(1) || hit(0)) resumeGame(); }
      else if (hit(0) && !$('menu').hidden && document.activeElement?.tagName !== 'SELECT') $('btn-play').click();
      padPrev = b; break;
    }
  } catch { /* gamepads can be blocked inside an embedded frame */ }
  if (touchAxes.lx || touchAxes.ly || touchAxes.rx || touchAxes.ry) { lx = touchAxes.lx; ly = touchAxes.ly; rx = touchAxes.rx; ry = touchAxes.ry; analog = true; }
  // look / aim deltas: mouse, cursor-offset fallback, arrow keys
  let lookX = mouse.dx * MOUSE_SENS, lookY = mouse.dy * MOUSE_SENS; mouse.dx = mouse.dy = 0;
  if (aimed) {
    if (!mouse.locked && mouse.seen && !touchAxes.active) { const f = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); lookX += expo(f(mouse.nx)) * 2.8 * dt; lookY += expo(f(mouse.ny)) * 1.7 * dt; }
    lookX += k('ArrowRight', 'ArrowLeft') * 2.0 * dt; lookY -= k('ArrowUp', 'ArrowDown') * 1.4 * dt;
  }
  const ramp = (cur, tgt, r = 7) => cur + clamp(tgt - cur, -r * dt, r * dt);                 // keys are on/off: ease them like a stick
  if (car) {                                                        // arrows or the left-hand keys: gas, brake and reverse, steering
    let t = clamp(k('ArrowUp', 'ArrowDown') + k('KeyW', 'KeyS'), -1, 1), st = clamp(k('ArrowRight', 'ArrowLeft') + k('KeyD', 'KeyA'), -1, 1);
    const trig = gas || brk;                                      // R2 gas, L2 brake then reverse, left stick steers (as in most racing games)
    if (analog) { if (trig) t = gas - brk; else if (ly) t = ly; if (lx || rx) st = lx || rx; }
    input.throttle = analog && (trig || ly) ? t : ramp(input.throttle, t, 9); input.roll = analog && (lx || rx) ? st : ramp(input.roll, st, 8); input.brake = keys.has('Space') || padHop || touchBtn.hop ? 1 : 0; input.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || padBoost || touchBtn.boost ? 1 : 0;
    input.lean = analog && Math.abs(ry) > 0.12 ? clamp(-ry * 1.15, -1, 1) : ramp(input.lean, k('KeyQ', 'KeyE'), 14);       // the rider's weight: back to lift the front wheel, forward for the rear one
  } else if (byMouse) {
    drone.yaw -= lookX; aim.pitch = clamp(aim.pitch - lookY, -1.0, 1.0);
    if (analog) { input.throttle = expo(ly); input.yaw = expo(lx); input.pitch = expo(ry); input.roll = expo(rx); }
    else {
      input.pitch = ramp(input.pitch, k('KeyW', 'KeyS')); input.roll = ramp(input.roll, k('KeyD', 'KeyA')); input.yaw = ramp(input.yaw, k('KeyE', 'KeyQ'));
      input.throttle = ramp(input.throttle, k('Space', 'ShiftLeft'));
    }
  } else if (analog) { const sh = pro.radio || settings.mode === 'acro' ? (v) => v : expo; aim.pitch = 0; input.throttle = sh(ly); input.yaw = sh(lx); input.pitch = sh(ry); input.roll = sh(rx); }      // a radio, or the acro mode with its own rates: the sticks as they are
  else {                                                          // keyboard layout of the first version: left hand gas and turn, arrows to move
    aim.pitch = 0;
    input.throttle = ramp(input.throttle, clamp(k('KeyW', 'KeyS') + k('Space', 'ShiftLeft'), -1, 1)); input.yaw = ramp(input.yaw, k('KeyD', 'KeyA'));
    input.pitch = ramp(input.pitch, k('ArrowUp', 'ArrowDown')); input.roll = ramp(input.roll, k('ArrowRight', 'ArrowLeft'));
  }
}
function labelSticks() {
  const [l, r] = isCar() ? ['Accélérer · freiner', 'Tourner'] : ['Gaz · rotation', 'Avancer · glisser'];
  $('stick-l').querySelector('span').textContent = l; $('stick-r').querySelector('span').textContent = r;
}

/* ------------------------------------------------------------------ sound: everything is synthesised
   Dry sounds go to the master bus and to a small-room reverb, so barks and impacts sit in the office. */
const audio = { ctx: null, master: null, motor: null, wet: null };
function initAudio() {
  if (audio.ctx) { audio.ctx.resume?.(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC(), sr = ctx.sampleRate;
    const master = ctx.createGain(); master.gain.value = settings.muted ? 0 : settings.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
    // reverb: decaying noise as the impulse of a furnished room
    const ir = ctx.createBuffer(2, sr * 0.7, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * (i < sr * 0.004 ? 0 : 1); }
    const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(master);
    const nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const loop = () => { const n = ctx.createBufferSource(); n.buffer = nb; n.loop = true; n.start(); return n; };
    // motors: four detuned saws, a higher whine, and prop wash
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1400; filt.Q.value = 0.8;
    const gain = ctx.createGain(); gain.gain.value = 0; filt.connect(gain); gain.connect(master); gain.connect(wet);
    const oscs = [0, 9, -7, 14].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det * 5; o.connect(filt); o.start(); return o; });
    const whine = ctx.createOscillator(); whine.type = 'triangle'; const wg = ctx.createGain(); wg.gain.value = 0; whine.connect(wg); wg.connect(gain); whine.start();
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.5; const ng = ctx.createGain(); ng.gain.value = 0; loop().connect(nf); nf.connect(ng); ng.connect(master);
    // room tone: ventilation rumble and a faint mains hum
    const tf = ctx.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 220; const tg = ctx.createGain(); tg.gain.value = 0.05; loop().connect(tf); tf.connect(tg); tg.connect(master);
    const hum = ctx.createOscillator(); hum.frequency.value = 100; const hg = ctx.createGain(); hg.gain.value = 0.004; hum.connect(hg); hg.connect(master); hum.start();
    Object.assign(audio, { ctx, master, wet, motor: { oscs, gain, filt, ng, whine, wg }, noiseBuf: nb });
  } catch { /* no audio available */ }
}
function setMotorSound(power, loud, high = false, rate = 1) {        // high: the scooter's motor, a higher note than the drone's
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime, f = (high ? 150 + power * 250 : 92 + power * 165) * rate, strain = Math.abs(drone.pr) + Math.abs(drone.rr);
  a.motor.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * (i > 1 ? 2 : 1) * (1 + (i % 2 ? 1 : -1) * Math.min(0.06, strain * 0.01)), t, 0.035));
  a.motor.whine.frequency.setTargetAtTime(f * 5.9, t, 0.035); a.motor.wg.gain.setTargetAtTime(0.25 * power, t, 0.05);
  a.motor.filt.frequency.setTargetAtTime(650 + power * 1700, t, 0.05);
  a.motor.gain.gain.setTargetAtTime(loud * (0.016 + power * 0.03), t, 0.05); a.motor.ng.gain.setTargetAtTime(loud * power * 0.04, t, 0.05);
}
function out(node, wetAmt = 0.6) { node.connect(audio.master); if (wetAmt) { const g = audio.ctx.createGain(); g.gain.value = wetAmt; node.connect(g); g.connect(audio.wet); } }
function blip(freq, dur, type = 'sine', vol = 0.2, slide = 0, when = 0, wetAmt = 0.5) {
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime + when, o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(g, wetAmt); o.start(t); o.stop(t + dur + 0.05);
}
function thud(vol = 0.3, dur = 0.16, freq = 500, type = 'lowpass') {
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime, s = a.ctx.createBufferSource(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
  s.buffer = a.noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); out(g, 0.7); s.start(t, Math.random() * 0.5, dur + 0.05);
}
const near = (d) => clamp(2.2 / (1 + d), 0.2, 1);
const sfx = {
  gate() { blip(660, 0.12, 'triangle', 0.2); blip(990, 0.2, 'triangle', 0.18, 0, 0.085); blip(1320, 0.3, 'sine', 0.08, 0, 0.17); },
  finish() { [523, 659, 784, 1047, 1319].forEach((f, i) => blip(f, 0.32, 'triangle', 0.2, 0, i * 0.1)); },
  bump(v) { thud(clamp(v * 0.12, 0.08, 0.4), 0.13, 800); blip(140, 0.08, 'sine', clamp(v * 0.05, 0.03, 0.15), -60); },
  hop() { blip(240, 0.09, 'triangle', 0.07, 160); },
  tier(n) { blip(520 + n * 190, 0.12, 'square', 0.05, 220); blip(780 + n * 280, 0.16, 'triangle', 0.08, 0, 0.05); },
  turbo(n) { thud(0.22 + 0.06 * n, 0.5, 1500, 'bandpass'); blip(180, 0.45, 'sawtooth', 0.07, 420 + 160 * n); blip(660 + 110 * n, 0.2, 'triangle', 0.09, 300, 0.04); },
  skid(v) { thud(0.05 + 0.04 * v, 0.1, 3200 + 900 * v, 'highpass'); },
  near() { thud(0.12, 0.16, 2200, 'bandpass'); blip(1180, 0.09, 'triangle', 0.06, 500); },
  sardine(n) { blip(740 * Math.pow(1.0595, Math.min(12, n - 1)), 0.09, 'triangle', 0.09, 60); },
  trick() { thud(0.12, 0.22, 2400, 'bandpass'); blip(420, 0.2, 'sine', 0.06, 520); },
  pad() { blip(330, 0.3, 'sawtooth', 0.06, 900); blip(990, 0.25, 'triangle', 0.1, 600, 0.03); thud(0.2, 0.3, 1800, 'bandpass'); },
  ramp() { thud(0.25, 0.14, 500); blip(200, 0.25, 'triangle', 0.08, 500); },
  oops() { blip(300, 0.3, 'sawtooth', 0.08, -180); thud(0.25, 0.2, 700); },
  bell() { blip(2090, 0.5, 'sine', 0.16, 0); blip(2640, 0.6, 'sine', 0.1, 0, 0.012); blip(2090, 0.5, 'sine', 0.14, 0, 0.19); blip(2640, 0.6, 'sine', 0.09, 0, 0.2); },
  crash() { thud(0.55, 0.45, 1800); thud(0.3, 0.2, 4200, 'highpass'); blip(180, 0.4, 'sawtooth', 0.12, -120); },
  bark() {
    const v = near(Math.hypot(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z));
    for (const w of [0, 0.2]) { blip(470, 0.1, 'sawtooth', 0.26 * v, -250, w, 0.9); blip(235, 0.13, 'square', 0.1 * v, -100, w, 0.9); blip(900, 0.05, 'sawtooth', 0.07 * v, -400, w, 0.9); }
    thud(0.1 * v, 0.09, 1400);
  },
  paw(d) { thud(0.05 * near(d), 0.035, 2400, 'highpass'); },
  caught() { blip(300, 0.3, 'sawtooth', 0.2, -160); thud(0.3, 0.2, 900); },
  ui() { blip(520, 0.05, 'triangle', 0.08, 0, 0, 0); },
  launch() { thud(0.3, 0.25, 2600, 'bandpass'); blip(220, 0.25, 'sawtooth', 0.1, 380); },
};
function setVolume(v) {                                              // the slider of the menu: everything the game plays goes through it
  settings.volume = clamp(v, 0, 1); store.set('drone-bureau-volume', String(settings.volume)); if (v > 0 && settings.muted) { settings.muted = false; $('btn-snd').textContent = 'Son'; }
  if (audio.master) audio.master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, audio.ctx.currentTime, 0.03); $('vol-out').textContent = Math.round(settings.volume * 100) + ' %';
}
function toggleSound() {
  settings.muted = !settings.muted;
  if (audio.master) audio.master.gain.value = settings.muted ? 0 : settings.volume;
  $('btn-snd').textContent = settings.muted ? 'Son coupé' : 'Son';
}

/* ------------------------------------------------------------------ the craft: a cinewhoop drone or an electric scooter
   One object carries whichever craft is flown, so gates, dog, camera and HUD treat both alike. */
const DRONE_R = 0.13, CAR_R = 0.05;
const craftR = () => (isCar() ? CAR_R : DRONE_R);
const drone = {
  pos: new V3(), vel: new V3(), quat: new THREE.Quaternion(), yaw: 0, pitch: 0, roll: 0, pr: 0, rr: 0, yawRate: 0, omega: new V3(),
  thrust: 0, throttle: 0, state: 'fly', landed: true, grounded: false, airT: 0, spin: new V3(), t: 0, shake: 0, autoLift: 0, launchCd: 0, stall: false, bank: 0,
  steer: 0, slip: 0, camYaw: 0,
  group: new THREE.Group(), quadG: new THREE.Group(), carG: new THREE.Group(), props: [], surf: {}, wheels: [],
};
function buildQuad() {
  const g = drone.quadG; drone.group.add(g);
  const carbon = flat(0x14161a, 0.38, 0.45), duct = flat(0x202328, 0.5, 0.1), accent = flat(0xff7a1a, 0.42, 0.1), metal = flat(0xa3a8ae, 0.28, 1), dark = flat(0x0c0d0f, 0.3, 0.2);
  const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; g.add(m); return m; };
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
  add(rb(0.066, 0.004, 0.15, 0.0018), carbon, 0, -0.004, 0); add(rb(0.048, 0.003, 0.108, 0.0014), carbon, 0, 0.022, 0.004);
  for (const sx of [-0.019, 0.019]) for (const sz of [-0.044, 0.05]) add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.026, 8), accent, sx, 0.009, sz, false);
  add(new THREE.BoxGeometry(0.032, 0.012, 0.032), flat(0x1c3a2a, 0.6), 0, 0.006, 0.008, false);                    // flight controller stack
  add(rb(0.036, 0.025, 0.08, 0.004), flat(0x25282d, 0.5), 0, 0.0365, 0.014); add(new THREE.BoxGeometry(0.0365, 0.014, 0.03), accent, 0, 0.036, 0.03, false);
  add(new THREE.BoxGeometry(0.04, 0.028, 0.014), dark, 0, 0.036, 0.0, false);                                        // battery strap
  add(rb(0.032, 0.026, 0.022, 0.004), dark, 0, 0.036, -0.058); const lens = add(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16), metal, 0.006, 0.038, -0.071); lens.rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.0075, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0x070a12, roughness: 0.02, clearcoat: 1 }), 0.006, 0.038, -0.073, false);
  const pod = add(rb(0.018, 0.018, 0.016, 0.003), dark, 0, 0.008, -0.078); pod.rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    const an = new THREE.Group(); an.position.set(sx * 0.018, 0.024, 0.05); an.rotation.set(0.5, 0, -sx * 0.45); g.add(an);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.07, 5), dark); st.position.y = 0.035; an.add(st);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 6), accent); tip.position.y = 0.07; an.add(tip);
  }
  drone.discMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf0, transparent: true, opacity: 0.0, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false });
  drone.bladeMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.45, transparent: true, opacity: 1 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = sx * 0.074, z = sz * 0.074;
    const arm = add(new THREE.BoxGeometry(0.013, 0.005, 0.105), carbon, x / 2, -0.004, z / 2); arm.rotation.y = Math.atan2(x, z);
    add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.013, 16), metal, x, 0.005, z); add(new THREE.CylinderGeometry(0.006, 0.0115, 0.004, 16), accent, x, 0.0135, z, false);
    const shell = add(new THREE.CylinderGeometry(0.0525, 0.0495, 0.03, 36, 1, true), duct, x, 0.012, z); shell.material.side = THREE.DoubleSide;
    for (const [yy, rr] of [[0.027, 0.0525], [-0.003, 0.0495]]) add(new THREE.TorusGeometry(rr, 0.0032, 8, 36), duct, x, yy, z).rotation.x = Math.PI / 2;
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5, st = add(new THREE.BoxGeometry(0.04, 0.003, 0.004), duct, x + Math.cos(a) * 0.031, -0.001, z + Math.sin(a) * 0.031, false); st.rotation.y = -a; }
    const disc = add(new THREE.CircleGeometry(0.046, 24), drone.discMat, x, 0.021, z, false); disc.rotation.x = -Math.PI / 2;
    const hub = new THREE.Group(); hub.position.set(x, 0.019, z); g.add(hub);
    for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.0014, 0.011), drone.bladeMat); bl.position.set(Math.cos(k * 2.094) * 0.023, 0, Math.sin(k * 2.094) * 0.023); bl.rotation.set(0.25, -k * 2.094, 0); hub.add(bl); }
    drone.props.push({ blade: hub, dir: sx * sz });
  }
  const led = (c, x, z, w) => add(new THREE.BoxGeometry(w, 0.003, 0.004), new THREE.MeshStandardMaterial({ color: 0, emissive: c, emissiveIntensity: 6 }), x, 0.0, z, false);
  led(0xff2a1a, 0, 0.076, 0.04); led(0xffffff, 0, -0.07, 0.018);
  drone.glow = new THREE.PointLight(0xff7a1a, 0.3, 1.3, 2); drone.glow.position.set(0, -0.03, 0); g.add(drone.glow);
}
/* The ground craft: an electric scooter and its rider (it replaced the RC buggy). */
function buildCar() {
  // The ground craft is an electric scooter with its rider, in the colours of Marseille: sky blue and white, a touch of pastis yellow.
  const root = drone.carG; drone.group.add(root); const g = new THREE.Group(); g.position.y = -CAR_R; root.add(g); const B = drone.carBody = new THREE.Group(); g.add(B);
  const sky = flat(0x2fa8e0, 0.45, 0.1), white = flat(0xf4f1ea, 0.5), yellow = flat(0xffc629, 0.5), navy = flat(0x1c2b4a, 0.7), skin = flat(0xc98d62, 0.75), dark = flat(0x15171a, 0.5, 0.3), tyre = flat(0x0d0e10, 0.95), metal = flat(0xb9c0c6, 0.3, 0.8);
  const add = (parent, geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; parent.add(m); return m; };
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r), WR = 0.027;
  // deck, grip tape with a yellow line, rear mudguard and its light
  const DK = drone.deckG = new THREE.Group(); DK.position.set(0, 0, -0.1); B.add(DK);                 // the deck swings about the stem in a tailwhip
  add(DK, rb(0.046, 0.012, 0.2, 0.005), sky, 0, 0.034, 0.112); add(DK, rb(0.04, 0.002, 0.15, 0.0008), dark, 0, 0.0408, 0.112, false); add(DK, new THREE.BoxGeometry(0.006, 0.0006, 0.15), yellow, 0, 0.0421, 0.112, false);
  const fender = add(DK, new THREE.CylinderGeometry(WR + 0.006, WR + 0.006, 0.02, 14, 1, true, 0, Math.PI * 0.62), sky, 0, WR, 0.208); fender.rotation.z = Math.PI / 2; fender.rotation.y = Math.PI / 2; fender.material.side = THREE.DoubleSide;
  drone.tail = add(DK, new THREE.BoxGeometry(0.014, 0.005, 0.003), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xff2010, emissiveIntensity: 2.5 }), 0, 0.058, 0.234, false);
  const wheel = (parent, z) => { const spin = new THREE.Group(); spin.position.set(0, WR, z); parent.add(spin); add(spin, new THREE.CylinderGeometry(WR, WR, 0.014, 20), tyre, 0, 0, 0).rotation.z = Math.PI / 2; add(spin, new THREE.CylinderGeometry(WR * 0.55, WR * 0.55, 0.0145, 6), white, 0, 0, 0, false).rotation.z = Math.PI / 2; return spin; };
  // the front end turns as one: wheel, fork, stem, bars
  const fork = drone.fork = new THREE.Group(); fork.position.set(0, 0, -0.1); B.add(fork);
  drone.wheels.length = 0; drone.wheels.push({ spin: wheel(fork, -0.012), front: true }, { spin: wheel(DK, 0.208), front: false });
  const stem = add(fork, new THREE.CylinderGeometry(0.006, 0.007, 0.235, 8), white, 0, 0.158, 0.012); stem.rotation.x = 0.1;
  for (const sx of [-1, 1]) add(fork, new THREE.BoxGeometry(0.003, 0.05, 0.008), white, sx * 0.01, 0.045, -0.006, false);
  const bar = add(fork, new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 8), dark, 0, 0.275, 0.024); bar.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) { const gr = add(fork, new THREE.CylinderGeometry(0.0065, 0.0065, 0.03, 8), sky, sx * 0.052, 0.275, 0.024, false); gr.rotation.z = Math.PI / 2; }
  add(fork, rb(0.022, 0.012, 0.008, 0.002), dark, 0, 0.268, 0.016, false); add(fork, new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xfff4d8, emissiveIntensity: 6 }), 0, 0.2, -0.002, false);
  // turbo flame behind the rear wheel
  const flame = drone.flame = add(B, new THREE.ConeGeometry(0.016, 0.11, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0.03, 0.19, false); flame.rotation.x = Math.PI / 2; flame.visible = false;
  // the rider: jersey white and sky, navy shorts, cap worn backwards, sunglasses; limbs are posed every frame
  const R = new THREE.Group(); B.add(R); const limb = (mat, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 1, 8), mat); m.castShadow = true; R.add(m); return m; }, joint = (mat, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat); R.add(m); return m; };
  const torso = new THREE.Group(); R.add(torso);
  add(torso, rb(0.078, 0.118, 0.042, 0.016), white, 0, 0.062, 0); add(torso, rb(0.08, 0.026, 0.044, 0.01), sky, 0, 0.078, 0, false); add(torso, rb(0.072, 0.05, 0.046, 0.014), navy, 0, -0.008, 0);
  add(torso, new THREE.BoxGeometry(0.02, 0.02, 0.002), yellow, 0, 0.082, -0.0225, false);
  const head = new THREE.Group(); head.position.set(0, 0.158, -0.004); torso.add(head);
  add(head, new THREE.CylinderGeometry(0.011, 0.012, 0.02, 8), skin, 0, -0.03, 0, false); add(head, new THREE.SphereGeometry(0.029, 14, 10), skin, 0, 0, 0);
  add(head, new THREE.SphereGeometry(0.0305, 14, 8, 0, 6.2832, 0, 1.45), sky, 0, 0.003, 0.001, false); add(head, rb(0.036, 0.004, 0.03, 0.0015), sky, 0, 0.008, 0.036, false);
  add(head, rb(0.05, 0.011, 0.006, 0.002), dark, 0, 0.001, -0.027, false);
  drone.rig = { R, torso, head, thigh: [limb(navy, 0.016), limb(navy, 0.016)], shin: [limb(skin, 0.011), limb(skin, 0.011)], knee: [joint(skin, 0.012), joint(skin, 0.012)], shoe: [0, 1].map(() => add(R, rb(0.022, 0.014, 0.046, 0.005), white, 0, 0, 0)),
    upper: [limb(sky, 0.011), limb(sky, 0.011)], fore: [limb(skin, 0.0085), limb(skin, 0.0085)], hand: [joint(skin, 0.0095), joint(skin, 0.0095)], crouch: 0, kick: 0, kickW: 0, yaw: 0, hop: 0, tuck: 0 };
}
function buildDrone() {
  buildQuad(); buildCar();
  drone.group.traverse((o) => { if (o.isMesh && o.material.transparent) o.userData.noAO = true; });
  scene.add(drone.group); showCraft();
}
function showCraft() { drone.quadG.visible = settings.craft === 'quad'; drone.carG.visible = isCar(); }
const _up = new V3(), _fwd = new V3(), _rt = new V3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _v = new V3(), _t = new V3(), _vb = new V3(), _ab = new V3(), _f = new V3();
const aimDir = (out) => out.set(-Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch));

function placeDrone(pos, yaw, onGround) {
  const d = drone, R = craftR();
  d.pos.copy(pos); if (onGround) d.pos.y = pos.y + R;
  d.vel.set(0, 0, 0); d.yaw = yaw; d.pitch = d.roll = d.pr = d.rr = d.yawRate = 0; d.omega.set(0, 0, 0); d.quat.setFromEuler(_e.set(0, yaw, 0));
  d.thrust = onGround ? 0 : G; d.state = 'fly'; d.landed = !!onGround; d.grounded = !!onGround; d.airT = onGround ? 0 : 1; d.t = 0; d.autoLift = 0; d.launchCd = 0; d.stall = false;
  aim.yaw = yaw; aim.pitch = 0; mouse.dx = mouse.dy = 0; d.steer = 0; d.slip = 0; d.camYaw = yaw; d.drift = 0; d.driftT = 0; d.tier = 0; d.miniT = 0; d.wheelie = 0; d.wh = 0; d.whV = 0; d.whT = 0; d.whPts = 0; d.whZone = false; d.leanWas = 0; d.hopV = 0; d.turbo = false; d.vF = 0; d.trick = null; d.tricks = 0; d.kickV = 0; d.stumble = 0; d.holdSpent = false; d.miniK = 1; d.driftBy = ''; d.driftPts = 0; d.driftMax = 0; d.driftAge = 0; d.slipDeg = 0; d.near = 0; d.jump = 0; d.launch = 0; d.brakeK = 0; d.braking = 0; d.revT = 0; d.trickPts = 0; d.gy0 = undefined; d.gr0 = 0; d.over = null; d.lastDrift = null;
  input.throttle = input.yaw = input.pitch = input.roll = 0; proPidReset();
}
function crashDrone() {
  if (drone.state !== 'fly') return;
  drone.state = 'crash'; drone.t = 0; drone.thrust = 0; game.crashes++; livKnock(true);
  drone.spin.set(rand(-12, 12), rand(-6, 6), rand(-12, 12));
  sfx.crash(); flashStatic(0.9); showBanner('Crash', 'Signal perdu', 1.4);
}
function respawnDrone(asked) {                // asked: the pilot's own key (back to the start in free roam); otherwise after a crash
  if (livOn() && liv.hasSafe) { placeDrone(isCar() ? _v.set(liv.safe.x, world.groundAt(liv.safe.x, liv.safe.z), liv.safe.z) : liv.safe, liv.safeYaw, isCar()); game.prev.copy(drone.pos); return; }     // on a delivery: back where the craft last was whole, not at the start
  if (!asked && !world.gates.length && game.hasSafe) { placeDrone(isCar() ? _v.set(game.safe.x, world.groundAt(game.safe.x, game.safe.z), game.safe.z) : game.safe, game.safeYaw, isCar()); game.prev.copy(drone.pos); return; }     // free roam: a crash puts the craft back where it last was whole, not kilometres away at the start
  const cp = game.next > 0 && world.gates[game.next - 1], nx = world.gates[game.next];
  if (cp) placeDrone(isCar() ? _v.set(cp.pos.x, 0, cp.pos.z) : cp.pos, nx ? Math.atan2(-(nx.pos.x - cp.pos.x), -(nx.pos.z - cp.pos.z)) : drone.yaw, isCar());
  else placeDrone(world.spawn.pos, world.spawn.yaw, true);
  game.prev.copy(drone.pos);
}

/* Quadcopter. Assisted: the sticks command a velocity, the drone tilts to reach it and brakes by itself,
   and it climbs or dives along the line of sight. Manual: the sticks command tilt and thrust directly. */
function flyQuad(dt) {
  if (settings.mode === 'acro') { flyAcro(dt); return; }
  const d = drone, manual = settings.mode === 'manual', air = d.grounded && d.thrust < G * 0.9 ? 0.15 : 1;
  const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), vf = d.vel.x * fx + d.vel.z * fz, vr = d.vel.x * -fz + d.vel.z * fx;
  let tp, tr, vyT = 0;
  if (manual) { const lim = proAngle(); tp = -input.pitch * lim * air; tr = -input.roll * lim * air; }
  else {
    const VMAX = 5.6, cp = Math.cos(aim.pitch), fwdIn = Math.max(0, input.pitch);
    // tilt = what it takes to hold the wanted speed against drag, plus a correction on the speed error
    const tiltFor = (tv, v) => clamp(Math.atan((0.3 * tv + 0.1 * tv * Math.abs(tv)) / G) + (tv - v) * 0.21, -0.72, 0.72);
    tp = -tiltFor(input.pitch * VMAX * (input.pitch > 0 ? cp : 0.7), vf) * air; tr = -tiltFor(input.roll * VMAX * 0.8, vr) * air;
    vyT = input.throttle * 3.0 + fwdIn * VMAX * Math.sin(aim.pitch);
    if (d.landed && Math.abs(input.pitch) + Math.abs(input.roll) > 0.3) d.autoLift = 0.45;            // pushing a direction on the ground lifts off
    if (d.autoLift > 0) { d.autoLift -= dt; vyT = Math.max(vyT, 1.6); }
  }
  const K = manual ? 170 : 210, C = manual ? 23 : 27;
  d.pr += ((tp - d.pitch) * K - d.pr * C) * dt; d.pitch += d.pr * dt;
  d.rr += ((tr - d.roll) * K - d.rr * C) * dt; d.roll += d.rr * dt;
  d.yawRate = damp(d.yawRate, -input.yaw * (manual ? 4.4 : 3.0), 12, dt); d.yaw += d.yawRate * dt;
  _e.set(d.pitch, d.yaw, d.roll); d.quat.setFromEuler(_e); _up.set(0, 1, 0).applyQuaternion(d.quat);
  let target;
  if (manual) target = d.landed && input.throttle < 0.08 ? 0 : G * (input.throttle >= 0 ? 1 + 1.35 * input.throttle : 1 + input.throttle);   // stick fully down: motors idle, as on a real radio
  else if (d.landed && vyT < 0.25) target = 0;
  else target = clamp((G + clamp((vyT - d.vel.y) * 7, -8, 11)) / Math.max(0.5, _up.y), 0, 27);
  d.thrust = damp(d.thrust, target, 20, dt);
  const sp = d.vel.length();
  d.vel.addScaledVector(_up, d.thrust * dt); d.vel.y -= G * dt;
  d.vel.addScaledVector(d.vel, -(0.3 + 0.1 * sp) * dt);
}

/* The scooter: arcade handling, built to cruise. In the streets it tops out at 90 km/h, more on a boost; indoors it is a toy at walking pace.
   It pulls hard from rest and needs a long straight for the last kilometres an hour; at speed the tyres set how tight it turns, so a corner
   is braked for, or drifted.
   Brakes: Down slows hard, nose diving; held at a standstill it reverses. Braked with the bars turned hard at speed, the rear locks and steps out.
   Drift: Space held with the bars turned (or the brake, as above). The nose points inside the travel by an angle the rider holds: bars into
   the turn for more angle, a tighter line and a faster charge, against it to hold it wide; too much and it spins. Sparks go blue, yellow,
   then pink; letting go fires a mini-turbo the way the nose points.
   Jump: Space; held, it goes higher, over a parked car and more. In the air Space again is a trick (tailwhip, 360 with a direction held,
   backflip with Down held): landed it pays in turbo, cut short it costs speed.
   Drifts, gates, jumps, tricks, cars cleared or brushed, boost pads and ramps fill the turbo gauge (Shift). */
const CAR = { VMAX: 6.25, VREV: 0.9, ACC: 5.0, BRAKE: 5.0, GRIP: 13, YAW: 2.9, RMIN: 0.32, ALAT: 7.6, TURBO: 1.22, MINI: [1, 1.08, 1.14, 1.2], TIERS: [0.6, 1.5, 2.8], MINI_T: [0, 0.9, 1.4, 2.1],
  HOP: 2.9, HOP_HOLD: 0.24, HOP_DRIFT: 1.2, SLIDE: 9.5, SCRUB: 4.2, WSPIN: 3.4 };
const carK = () => (world.city ? 1 : 0.56);                                             // a unit is 4 m in the streets, 1 m in a room
function trottBoost(t, k, kick = 0) { const d = drone; d.miniK = d.miniT > 0 ? Math.max(d.miniK || 1, k) : k; d.miniT = Math.max(d.miniT || 0, t); d.kickV = (d.kickV || 0) + kick * 1.5 * carK(); d.wheelie = Math.max(d.wheelie || 0, 0.22 + kick * 0.3); }
function trottRelease(reward) {
  const d = drone, tier = d.tier || 0, pts = Math.round(d.driftPts || 0), deg = Math.round(d.driftMax || 0), dir = d.drift; d.drift = 0; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.near = 0; d.holdSpent = !reward;
  if (!reward) return;
  const chained = d.lastDrift && d.lastDrift.dir === -dir && d.t - d.lastDrift.t < 1.2;                 // straight from one slide into the other
  if (tier) { trottBoost(CAR.MINI_T[tier], CAR.MINI[tier], 0.3 + 0.22 * tier); d.gauge = Math.min(1, (d.gauge || 0) + 0.1 * tier); sfx.turbo(tier); trottSay(tier); }
  if (tier || pts > 25) { trottScore(60 * tier + pts + (chained ? 150 : 0), (chained ? 'Enchaîné · ' : '') + `Dérapage ${deg}°`); d.lastDrift = { dir, t: d.t }; }
}
function trottSpin() {                                                                  // too much angle: it comes round, and the charge is lost
  const d = drone; d.drift = 0; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.holdSpent = true; d.stumble = 1; d.shake = Math.max(d.shake, 0.5); trott.combo = 0; sfx.oops();
  if (game.state === 'play') showBanner('Tête-à-queue !', 'Trop d\'angle', 900, 'bad');
}
function driveCar(dt) {
  const d = drone, K = carK(), fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), rx = -fz, rz = fx, T = input.throttle, st = input.roll, hold = input.brake > 0.5, press = hold && !d.holdWas;
  let vF = d.vel.x * fx + d.vel.z * fz, vR = d.vel.x * rx + d.vel.z * rz; const v0 = vF;
  if (d.kickV) { vF = Math.max(vF, 0) + d.kickV; d.kickV = 0; } if (d.stumble) { vF *= 0.45; vR *= 0.3; d.stumble = 0; }
  const sp = Math.abs(vF), ground = d.grounded || d.airT < 0.07;                          // a moment of grace over a bump: it still drives, and still jumps
  trottPadHits(dt); trottTraffic(dt); trottSardineHits(dt);
  d.miniT = Math.max(0, (d.miniT || 0) - dt); d.gauge = d.gauge || 0; d.wheelie = Math.max(0, (d.wheelie || 0) - dt * 0.9); if (!hold) d.holdSpent = false; d.launch = Math.max(0, (d.launch || 0) - dt);
  const turbo = input.boost > 0.5 && d.gauge > 0.01 && vF > -0.1, mini = d.miniT > 0, vmax = CAR.VMAX * K * (turbo ? CAR.TURBO : mini ? d.miniK || 1.08 : 1);
  if (turbo) { d.gauge = Math.max(0, d.gauge - dt / 3.4); if (!d.turbo) { sfx.turbo(2); d.wheelie = Math.max(d.wheelie, 0.3); d.shake = Math.max(d.shake, 0.35); } } d.turbo = turbo;
  if (d.drift) {
    if (hold && d.driftBy !== 'hold') d.driftBy = 'hold';
    const keep = d.driftBy === 'hold' ? hold : T < -0.3 || st * d.drift > 0.3;             // a brake slide lasts while the brake or the bars hold it
    if (!keep || Math.hypot(vF, vR) < 0.7 * K) { const ok = Math.hypot(vF, vR) >= 0.7 * K, paid = ok && d.tier > 0; trottRelease(ok); if (paid) { vF = Math.hypot(vF, vR) * 0.98; vR = 0; } }   // it leaves the way the nose points
  }
  // engine and brakes
  const gas = Math.max(T, turbo || mini ? 1 : 0), u = clamp(vF / vmax, 0, 1); let drive = 0, brakeA = 0;
  if (gas > 0.02) drive = vF < -0.05 ? CAR.BRAKE * gas : CAR.ACC * (turbo ? 2.1 : mini ? 1.7 : 1) * (0.06 + 0.94 * Math.pow(1 - u, 1.5)) * gas;   // pulls hard from rest, the last km/h take a long straight
  if (T < -0.02 && gas <= 0.02) {
    if (vF > 0.08) { d.brakeK = Math.min(1, (d.brakeK || 0) + dt * 7); brakeA = CAR.BRAKE * -T * (0.35 + 0.65 * d.brakeK); d.revT = 0; }
    else { d.revT = (d.revT || 0) + dt; d.brakeK = 0; if (d.revT > 0.22) drive = -CAR.ACC * 0.6 * Math.max(0, 1 + vF / CAR.VREV) * -T; else if (vF > 0) vF = 0; }
  } else { d.brakeK = 0; d.revT = 0; }
  d.braking = ground && brakeA > 0 ? d.brakeK : 0;
  trottWheelie(dt, vF, K, drive > 0 && vF > -0.1 ? Math.min(1.6, drive / CAR.ACC) : 0, brakeA / CAR.BRAKE, ground && !d.drift);
  if (ground) {
    const turning = Math.abs(st) > 0.25 && vF > 1.1 * K;
    if (press && !d.launch) { d.hopV = (turning ? CAR.HOP_DRIFT : CAR.HOP) * (K < 1 ? 0.8 : 1); d.jump = turning ? 0 : CAR.HOP_HOLD; d.launch = 0.2; sfx.hop(); }   // a jump; with the bars turned, a small hop into a drift
    if (!d.drift && !d.wh && turning && ((hold && !d.holdSpent) || (brakeA > 0 && T < -0.6 && Math.abs(st) > 0.6 && vF > 2.6 * K))) {
      d.drift = Math.sign(st); d.driftBy = hold ? 'hold' : 'brake'; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.driftAge = 0; d.near = 0; if (d.driftBy === 'brake') sfx.skid(0.8);
    }
    const coast = gas <= 0.02 && T >= -0.02 ? 0.3 + 0.09 * sp : 0;
    d.steer = damp(d.steer, st * 0.5, 14, dt);
    if (d.drift) {
      const dir = d.drift, k = st * dir, s = Math.hypot(vF, vR), a = Math.atan2(-dir * vR, vF);        // a: how far the nose points inside the travel
      const q = clamp(0.55 + 0.5 * k + (turbo ? 0.08 : 0) - (gas < 0.1 ? 0.06 : 0), 0.12, 1.06);       // the angle it settles at, as its sine: 33° hands off; bars fully in it never settles, and comes round in the end
      const w = Math.min(CAR.WSPIN, CAR.SLIDE / Math.max(s, 1.2 * K) * q) + 1.8 * Math.exp(-d.driftAge / 0.12);   // with a flick as it breaks away
      d.yawRate = damp(d.yawRate, -dir * w, 9, dt);
      const a2 = a - CAR.SLIDE * clamp(Math.sin(a), -0.3, 1) / Math.max(s, 1.2 * K) * dt;               // the tyres pull the travel round towards the nose, harder the more sideways it is
      let sN = s + (drive * Math.cos(a) - brakeA * 0.4 - CAR.SCRUB * K * Math.sin(a) ** 2 * (1 - 0.5 * gas) - coast) * dt; if (sN > vmax) sN -= (sN - vmax) * 1.6 * dt; sN = Math.max(0, sN);
      vF = sN * Math.cos(a2); vR = -dir * sN * Math.sin(a2);
      d.driftAge += dt; d.driftMax = Math.max(d.driftMax, a * 57.3); d.slipDeg = a * 57.3;
      d.driftT += dt * (0.3 + clamp(a / 0.9, 0, 1)) * clamp(s / (4 * K), 0.6, 1.3); d.gauge = Math.min(1, d.gauge + dt * 0.06);
      d.driftPts += dt * clamp(a, 0, 1.3) * 57.3 * (s / K) * 0.5 * (d.near > 0 ? 2 : 1);                // angle times speed, doubled along a wall
      const tier = d.driftT > CAR.TIERS[2] ? 3 : d.driftT > CAR.TIERS[1] ? 2 : d.driftT > CAR.TIERS[0] ? 1 : 0; if (tier > d.tier) { d.tier = tier; sfx.tier(tier); d.shake = Math.max(d.shake, 0.12 * tier); }
      if (a > 1.75) trottSpin(); else if (a < -0.35 && d.driftAge > 0.3) trottRelease(false);
    } else {
      vF += drive * dt; if (brakeA) vF = Math.max(0, vF - brakeA * dt); if (coast) vF -= Math.sign(vF) * Math.min(Math.abs(vF), coast * dt);
      if (vF > vmax) vF -= (vF - vmax) * 1.6 * dt;                                         // speed above the limit bleeds off after a boost
      const quick = Math.min(CAR.YAW, sp / CAR.RMIN, CAR.ALAT * K / Math.max(sp, 0.01)) * (d.wh > WH.MIN ? 0.42 : d.wh < -WH.MIN ? 0.6 : 1);     // on the spot at walking pace; at speed, what the tyres hold; on one wheel, what the body can lean
      d.yawRate = damp(d.yawRate, -st * quick * (vF < 0 ? -1 : 1), sp > 3 * K ? 10 : 13, dt);
      vR += clamp(-vR * 16, -CAR.GRIP, CAR.GRIP) * dt; d.slipDeg = 0;
    }
    d.slip = d.drift ? 0.6 : Math.abs(vR);
  } else {
    d.yawRate = damp(d.yawRate, -st * 1.7, 5, dt);                                       // a little say in the air
    if (press && !d.trick && d.airT > 0.08) { const flip = T < -0.4, spin = !flip && Math.abs(st) > 0.4; d.trick = { flip, spin, dir: spin ? Math.sign(st) : 1, t: 0, dur: flip ? 0.52 : spin ? 0.42 : 0.3 }; sfx.trick(); }
  }
  if (d.jump > 0) { if (hold && !d.grounded) { d.vel.y += G * 0.93 * dt; d.jump -= dt; } else if (!hold) d.jump = 0; }   // Space held: it keeps rising
  if (d.trick) { d.trick.t += dt; if (d.trick.t >= d.trick.dur) { d.tricks = (d.tricks || 0) + 1; d.trickPts = (d.trickPts || 0) + (d.trick.flip ? 400 : 250); d.trickName = d.trick.flip ? 'Backflip' : d.trick.spin ? '360' : 'Tailwhip'; d.trick = null; sfx.tier(2); } }
  d.holdWas = hold;
  d.vel.x = fx * vF + rx * vR; d.vel.z = fz * vF + rz * vR; d.vel.y -= G * dt; if (d.hopV) { d.vel.y = Math.max(d.vel.y, d.hopV); d.hopV = 0; d.launch = Math.max(d.launch, 0.2); }
  d.yaw += d.yawRate * dt; d.vF = vF;
  if (d.wh) d.pitch = d.wh; else
  d.pitch = damp(d.pitch, clamp((vF - v0) / dt * 0.016, -0.2, 0.12) + d.wheelie + (d.grounded ? 0 : clamp(d.vel.y * 0.1, -0.22, 0.25)), 9, dt);   // nose up on a boost and on the way up, down under the brakes and on the way back
  d.roll = damp(d.roll, clamp(d.yawRate * vF * 0.05, -0.55, 0.55) - (d.drift || 0) * 0.1, 8, dt);   // lean into the turn
  d.quat.setFromEuler(_e.set(0, d.yaw, 0)); d.thrust = Math.abs(vF);
  if (world.city && d.grounded) d.quat.premultiply(_q.setFromUnitVectors(_up.set(0, 1, 0), citySlope(d.pos.x, d.pos.z, _t)));   // it sits on the slope of the street
}


function updateDrone(dt) {
  const d = drone, car = isCar(); d.t += dt;
  if (d.state === 'held') return;
  if (d.state === 'fly') { if (car) driveCar(dt); else flyQuad(dt); ventPush(dt); }
  else {                                          // crashed: free fall, tumbling
    d.vel.y -= G * dt; d.vel.multiplyScalar(1 - 0.4 * dt);
    _q.setFromEuler(_e.set(d.spin.x * dt, d.spin.y * dt, d.spin.z * dt)); d.quat.multiply(_q);
    d.spin.multiplyScalar(1 - 1.2 * dt);
    if (d.t > 1.7) { respawnDrone(); return; }
  }
  const onHit = (n) => {
    const vn = d.vel.dot(n), floorish = n.y > 0.7;
    if (floorish) d.grounded = true;
    if (vn >= 0) return;
    const impact = -vn;
    if (d.state === 'crash') { d.vel.addScaledVector(n, -1.35 * vn); d.spin.multiplyScalar(0.6); if (impact > 1.5) sfx.bump(impact); return; }
    if (car) {                                                                       // a car bumps and carries on
      d.vel.addScaledVector(n, -(floorish ? 1 : 1.2) * vn);
      if (!floorish) {
        const hs = Math.hypot(d.vel.x, d.vel.z); if (hs > 0.5) { const dy = Math.atan2(Math.sin(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw), Math.cos(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw)); if (Math.abs(dy) < 1.15) { d.yaw += dy * 0.6; d.yawRate *= 0.5; } }
        if (impact > 0.9) { sfx.bump(impact + 0.5); d.shake = Math.min(0.7, impact / 3); if (d.drift) trottRelease(false); }
        if (impact > 3.2 * carK()) trottOuch(impact);                                   // a wall met head on at speed
      }
      if (floorish && d.airT > 0.34) { trottLand(d.airT, impact); d.airT = 0; }
      return;
    }
    d.vel.addScaledVector(n, -(1 + (floorish && impact < 2.2 ? 0 : 0.3)) * vn);
    _t.copy(d.vel).addScaledVector(n, -d.vel.dot(n)); d.vel.addScaledVector(_t, -0.12);
    if (impact > 5.0) { crashDrone(); return; }
    if (impact > 1.1) { sfx.bump(impact); d.shake = Math.min(1, impact / 5); d.pr += rand(-1, 1) * impact * 1.4; d.rr += rand(-1, 1) * impact * 1.4; }
  };
  // at 90 km/h the scooter covers more than its own size in a step: the move is cut so that no wall is stepped through
  const nSub = car ? clamp(Math.ceil(Math.hypot(d.vel.x, d.vel.z) * dt / 0.025), 1, 6) : 1, wasDown = d.grounded;
  d.grounded = false;
  for (let i = 0; i < nSub; i++) { d.pos.addScaledVector(d.vel, dt / nSub); collideSphere(d.pos, craftR(), onHit); }
  if (car && d.state === 'fly' && world.groundAt) {                                  // it follows the ground over a gentle crest, and takes off from a sharp one
    const gy = groundUnder(d.pos), rate = (gy - (d.gy0 ?? gy)) / dt;
    if (!d.grounded && wasDown && !d.launch && d.pos.y - CAR_R - gy < 0.08 && (d.gr0 || 0) - rate < 2.5 * G * dt + 0.02) { d.pos.y = gy + CAR_R; d.vel.y = Math.min(d.vel.y, rate); d.grounded = true; }
    d.gy0 = gy; d.gr0 = d.grounded ? rate : 0;
  }
  d.airT = d.grounded ? 0 : d.airT + dt;
  if (d.state === 'fly') {
    if (car) d.landed = d.vel.length() < 0.08;
    else if (d.grounded && d.thrust < G * 0.9) { d.vel.x *= 1 - Math.min(1, 9 * dt); d.vel.z *= 1 - Math.min(1, 9 * dt); d.landed = true; }
    else if (d.airT > 0.1) d.landed = false;
  }
  d.shake = Math.max(0, d.shake - dt * 3);
}
function syncDroneMesh(dt) {
  const d = drone; d.group.position.copy(d.pos); d.group.quaternion.copy(d.quat);
  if (isCar()) {
    syncTrott(dt); return;
  }
  const rpm = d.state === 'fly' ? (d.landed && d.thrust < 1 ? 14 : 34 + d.thrust * 5) : d.state === 'held' ? 0 : 6;
  d.rpm = damp(d.rpm || 0, rpm, 6, dt);
  for (const p of d.props) p.blade.rotation.y += p.dir * d.rpm * dt;
  d.discMat.opacity = clamp((d.rpm - 12) / 60, 0, 0.26); d.bladeMat.opacity = d.rpm > 26 ? 0.3 : 1; d.bladeMat.depthWrite = d.rpm <= 26;      // a blurred blade must not hide the haze behind it
}

/* === 03-dog.js === */
/* ------------------------------------------------------------------ the dog: a shiba, built from soft shapes */
const DOG_REACH = 1.55;                 // highest drone altitude the dog will jump for, in metres
const DOG_Y0 = 0.375;                   // body height above the floor when standing
const dog = {
  pos: new V3(), vel: new V3(), heading: 0, speed: 0, state: 'rest', t: 0, restFor: 12, chaseT: 0, repath: 0, barkT: 0, jumpCd: 0, held: false,
  path: null, pi: 0, phase: 0, blink: 2, tiltSide: 1, stepSnd: 0, root: new THREE.Group(), tilt: new THREE.Group(), parts: {},
  pose: { y: 0, pitch: 0, head: 0, headYaw: 0, headRoll: 0, ear: 0, jaw: 0, legs: [0, 0, 0, 0, 0, 0, 0, 0] },
};
function buildDog() {
  const fur = (c, sheen) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheen) });
  // black coat; the lighter parts are charcoal so the shapes still read, and the sheen gives the fur a cool rim
  const coat = fur(0x0b0b0d, 0x4a5873), cream = fur(0x1d1e22, 0x5d6b86), black = flat(0x030304, 0.25), pink = flat(0xb85a6c, 0.5);
  coat.sheen = cream.sheen = 0.12; coat.roughness = cream.roughness = 0.62;                // a glossy black coat, not a dusty one
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x2f9bff, emissive: 0x1b6fe0, emissiveIntensity: 0.55, roughness: 0.05, clearcoat: 1 }), pupil = flat(0x020203, 0.1), collarM = flat(0x1d5c78, 0.6), brass = flat(0xd0a24a, 0.3, 1);
  const P = dog.parts, tilt = dog.tilt; dog.root.add(tilt); tilt.position.y = DOG_Y0;
  const add = (parent, geo, mat, x, y, z, sc) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sc) m.scale.set(sc[0], sc[1], sc[2]); m.castShadow = true; parent.add(m); return m; };
  const sph = (parent, r, mat, x, y, z, sc) => add(parent, new THREE.SphereGeometry(r, 20, 14), mat, x, y, z, sc);
  const grp = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  // body
  P.torso = add(tilt, new THREE.CapsuleGeometry(0.115, 0.26, 8, 18), coat, 0, 0, 0); P.torso.rotation.x = Math.PI / 2;
  sph(tilt, 0.13, coat, 0, -0.005, 0.15, [1, 1.05, 1]); sph(tilt, 0.122, coat, 0, 0.005, -0.16);
  sph(tilt, 0.1, cream, 0, -0.045, 0.2, [0.85, 0.82, 0.8]); sph(tilt, 0.09, cream, 0, -0.068, 0, [0.82, 0.5, 2.3]);
  // neck and head
  const neck = grp(tilt, 0, 0.075, 0.22); P.neck = neck;
  add(neck, new THREE.CapsuleGeometry(0.07, 0.08, 6, 14), coat, 0, 0.05, 0.03).rotation.x = 0.6; sph(neck, 0.06, cream, 0, 0.02, 0.075);
  add(neck, new THREE.TorusGeometry(0.079, 0.012, 8, 24), collarM, 0, 0.04, 0.025).rotation.x = Math.PI / 2 + 0.6; sph(neck, 0.012, brass, 0, -0.005, 0.1);
  const head = grp(neck, 0, 0.135, 0.085); P.head = head;
  sph(head, 0.098, coat, 0, 0, 0, [1.04, 0.94, 1]);
  for (const s of [-1, 1]) {
    sph(head, 0.058, cream, s * 0.05, -0.032, 0.04, [1, 0.9, 1]); sph(head, 0.01, cream, s * 0.036, 0.052, 0.08, [1.2, 0.7, 0.5]);
    sph(head, 0.0135, eyeM, s * 0.04, 0.022, 0.083); sph(head, 0.006, pupil, s * 0.04, 0.0215, 0.0915); sph(head, 0.003, flat(0xffffff, 0.2, 0, { emissive: 0xffffff, emissiveIntensity: 0.8 }), s * 0.04 + 0.004, 0.027, 0.0955);
    const lid = sph(head, 0.0166, coat, s * 0.04, 0.022, 0.085); lid.visible = false; (P.lids = P.lids || []).push(lid);
    const ear = grp(head, s * 0.058, 0.08, -0.005); ear.rotation.z = -s * 0.24; (P.ears = P.ears || []).push(ear);
    add(ear, new THREE.ConeGeometry(0.04, 0.09, 14), coat, 0, 0.04, 0, [1, 1, 0.6]); add(ear, new THREE.ConeGeometry(0.026, 0.062, 12), pink, 0, 0.032, 0.012, [1, 1, 0.4]);
  }
  add(head, new THREE.CapsuleGeometry(0.035, 0.032, 6, 14), cream, 0, -0.03, 0.098).rotation.x = Math.PI / 2;
  sph(head, 0.017, black, 0, -0.016, 0.143, [1.2, 0.9, 1]);
  P.jaw = grp(head, 0, -0.048, 0.06); sph(P.jaw, 0.028, cream, 0, -0.008, 0.045, [1, 0.55, 1.5]);
  P.tongue = add(P.jaw, new RoundedBoxGeometry(0.026, 0.006, 0.05, 2, 0.003), pink, 0, 0.004, 0.07);
  // legs: shoulder / knee joints
  P.legs = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const hip = grp(tilt, sx * (sz > 0 ? 0.07 : 0.075), -0.03, sz > 0 ? 0.14 : -0.15);
    sph(hip, sz > 0 ? 0.048 : 0.058, coat, 0, -0.01, 0, [1, 1.2, 1.1]);
    add(hip, new THREE.CapsuleGeometry(0.036, 0.09, 6, 12), coat, 0, -0.085, 0);
    const knee = grp(hip, 0, -0.165, 0);
    add(knee, new THREE.CapsuleGeometry(0.026, 0.1, 6, 12), cream, 0, -0.075, 0); sph(knee, 0.034, cream, 0, -0.158, 0.012, [1.05, 0.62, 1.35]);
    P.legs.push({ hip, knee });
  }
  // curled tail
  P.tail = grp(tilt, 0, 0.085, -0.2); const curl = grp(P.tail, 0, 0.06, 0.012);
  add(curl, new THREE.TorusGeometry(0.06, 0.032, 12, 22, Math.PI * 1.45), coat, 0, 0, 0).rotation.y = -Math.PI / 2;
  sph(curl, 0.033, cream, 0, 0, 0.06); sph(curl, 0.034, coat, 0, -0.059, -0.009);
  P.blob = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false }));
  P.blob.rotation.x = -Math.PI / 2; P.blob.position.y = 0.012; P.blob.visible = false; scene.add(P.blob);
  scene.add(dog.root);
}
function placeDog() {
  dog.pos.copy(world.bed); dog.vel.set(0, 0, 0); dog.heading = Math.PI * 0.7; dog.speed = 0; dog.path = null;
  dog.state = 'rest'; dog.t = 0; dog.restFor = rand(9, 14); dog.jumpCd = 0;
}
function dogSet(s) { dog.state = s; dog.t = 0; if (s === 'alert') dog.tiltSide = Math.random() < 0.5 ? -1 : 1; }
const _m = new V3();
function dogMouth(out) {                                  // where the mouth is while leaping
  return out.set(dog.pos.x + Math.sin(dog.heading) * 0.34, dog.pos.y + 0.66, dog.pos.z + Math.cos(dog.heading) * 0.34);
}
function turnTo(angle, rate, dt) {
  let d = angle - dog.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
  dog.heading += clamp(d, -rate * dt, rate * dt);
}
function followPath(speed, dt) {
  const p = dog.path; if (!p || !p.length) { dog.speed = damp(dog.speed, 0, 10, dt); return true; }
  while (dog.pi < p.length - 1 && lineFree(dog.pos.x, dog.pos.z, p[dog.pi + 1][0], p[dog.pi + 1][1])) dog.pi++;   // cut corners when the way is clear
  const [tx, tz] = p[dog.pi], dx = tx - dog.pos.x, dz2 = tz - dog.pos.z, dist = Math.hypot(dx, dz2);
  if (dist < 0.14) { if (dog.pi >= p.length - 1) { dog.speed = damp(dog.speed, 0, 10, dt); return true; } dog.pi++; return false; }
  const want = Math.atan2(dx, dz2); turnTo(want, 9, dt);
  let off = want - dog.heading; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  dog.speed = damp(dog.speed, speed * clamp(1.15 - off, 0.25, 1), 6, dt);
  const step = Math.min(dist, dog.speed * dt), nx = dog.pos.x + Math.sin(dog.heading) * step, nz = dog.pos.z + Math.cos(dog.heading) * step;
  if (navFree(nx, nz)) { dog.pos.x = nx; dog.pos.z = nz; }
  else { dog.pos.x += (dx / dist) * step; dog.pos.z += (dz2 / dist) * step; }
  return false;
}
function pathTo(x, z) { dog.path = findPath(dog.pos.x, dog.pos.z, x, z); dog.pi = 0; }

function updateDog(dt) {
  const d = drone; dog.t += dt; dog.jumpCd -= dt; dog.barkT -= dt;
  const dx = d.pos.x - dog.pos.x, dzz = d.pos.z - dog.pos.z, hd = Math.hypot(dx, dzz);
  const flying = d.state === 'fly' && game.state === 'play';
  const airborne = flying && !d.landed;
  const face = () => turnTo(Math.atan2(dx, dzz), 7, dt);
  if (settings.dogAsleep && (dog.state === 'alert' || dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'land')) { dogSet('return'); pathTo(world.bed.x, world.bed.z); }
  switch (dog.state) {
    case 'rest':
      dog.speed = 0;
      if (settings.dogAsleep) break;                                   // option: nothing wakes it
      if (airborne) dog.restFor -= dt;
      if (airborne && (dog.restFor <= 0 || (hd < (isCar() ? 1.2 : 2.3) && d.pos.y < 1.3))) { dogSet('alert'); sfx.bark(); }
      break;
    case 'alert':
      face();
      if (!flying) dogSet('return'); else if (dog.t > 1.1) { dogSet('chase'); dog.chaseT = 0; dog.repath = 0; }
      break;
    case 'chase': {
      dog.chaseT += dt; dog.repath -= dt;
      if (!flying || dog.chaseT > 15) { dogSet('return'); pathTo(world.bed.x, world.bed.z); break; }
      if (dog.repath <= 0) { pathTo(d.pos.x + d.vel.x * 0.3, d.pos.z + d.vel.z * 0.3); dog.repath = 0.3; }
      const low = d.pos.y < DOG_REACH;
      if (isCar()) {                                                // a car is caught on the ground: no leap, a grab
        if (hd < 0.36 && d.pos.y < 0.5) { d.state = 'held'; d.vel.set(0, 0, 0); game.caught++; dog.held = true; dogSet('hold'); sfx.caught(); showBanner('Attrapé !', 'Le chien a la voiture', 1.8); break; }
        followPath(2.7, dt); break;
      }
      if (hd < 1.2 && low && dog.jumpCd <= 0) { dogSet('crouch'); break; }
      if (hd < 0.7) { dog.speed = damp(dog.speed, 0, 10, dt); face(); if (!low && dog.barkT <= 0) { sfx.bark(); dog.barkT = rand(1.4, 2.4); } }
      else followPath(3.6, dt);
      break;
    }
    case 'crouch':
      dog.speed = damp(dog.speed, 0, 14, dt); face();
      if (dog.t > 0.24) {
        const tf = 0.34, lead = tf * rand(0.45, 0.95);           // the dog misjudges a fast drone: speed is the way out
        _m.set(d.pos.x + d.vel.x * lead, d.pos.y + d.vel.y * lead, d.pos.z + d.vel.z * lead);
        let hx = _m.x - dog.pos.x, hz = _m.z - dog.pos.z; const hl = Math.hypot(hx, hz) || 1;
        dog.heading = Math.atan2(hx, hz);
        const reach = Math.max(0, hl - 0.34); hx = (hx / hl) * reach / tf; hz = (hz / hl) * reach / tf;
        const hs = Math.hypot(hx, hz); if (hs > 4.2) { hx *= 4.2 / hs; hz *= 4.2 / hs; }
        const vy = clamp((_m.y - 0.66 + 0.5 * G * tf * tf) / tf, 2.4, 4.6), air = (2 * vy) / G;
        let k = 1;                                           // shorten the leap until it lands on free floor
        while (k > 0.05 && !lineFree(dog.pos.x, dog.pos.z, dog.pos.x + hx * air * k, dog.pos.z + hz * air * k)) k -= 0.2;
        if (k < 0.05) k = 0;
        dog.vel.set(hx * k, vy, hz * k); dogSet('jump'); sfx.bark();
      }
      break;
    case 'jump':
      dog.vel.y -= G * dt; dog.pos.addScaledVector(dog.vel, dt);
      if (flying && dogMouth(_m).distanceTo(d.pos) < 0.29) {
        d.state = 'held'; d.vel.set(0, 0, 0); game.caught++; dogSet('fall'); dog.held = true;
        sfx.caught(); showBanner('Attrapé !', 'Le chien a le drone', 1.8);
      }
      if (dog.pos.y <= 0 && dog.vel.y < 0) { dog.pos.y = 0; dog.vel.set(0, 0, 0); dog.jumpCd = 1.1; dogSet('land'); thud(0.15, 0.12, 300); }
      break;
    case 'fall':                                             // coming down with the drone in its mouth
      dog.vel.y -= G * dt; dog.pos.addScaledVector(dog.vel, dt);
      if (dog.pos.y <= 0) { dog.pos.y = 0; dog.vel.set(0, 0, 0); dogSet('hold'); thud(0.15, 0.12, 300); }
      break;
    case 'land':
      if (dog.t > 0.45) { dogSet(flying ? 'chase' : 'return'); dog.repath = 0; pathTo(world.bed.x, world.bed.z); }
      break;
    case 'hold':
      if (dog.t > 1.7) { dog.held = false; respawnDrone(); dogSet('return'); pathTo(world.bed.x, world.bed.z); }
      break;
    case 'return':
      if (followPath(1.5, dt) || dog.t > 25) { dogSet('rest'); dog.restFor = rand(10, 17); dog.path = null; }
      break;
  }
  if (dog.held) { dogMouth(d.pos); if (dog.state === 'hold') d.pos.y -= 0.14; d.quat.setFromEuler(_e.set(0.5, dog.heading, 0.3 * Math.sin(dog.t * 14))); }
}

/* Target pose per state: [front hip, front knee, hind hip, hind knee], body drop, pitch, head pitch, ears back, jaw open, tail wag */
const DOG_POSE = {
  rest:   { legs: [-1.35, 0.1, -0.9, 2.3], y: -0.235, pitch: 0, head: 0.75, ear: 0.3, jaw: 0, wag: 0 },
  alert:  { legs: [0, 0, 0, 0], y: 0, pitch: 0, head: -0.45, ear: -0.05, jaw: 0, wag: 9 },
  chase:  { legs: [0, 0, 0, 0], y: 0, pitch: 0.05, head: -0.3, ear: 0.35, jaw: 0.35, wag: 11 },
  crouch: { legs: [-0.45, 0.9, -0.5, 1.1], y: -0.115, pitch: 0.2, head: -0.75, ear: 0.2, jaw: 0, wag: 15 },
  jump:   { legs: [-1.1, 0.3, 0.9, 0.2], y: 0, pitch: -0.95, head: 0.45, ear: 0.55, jaw: 0.6, wag: 4 },
  fall:   { legs: [-0.6, 0.6, 0.5, 0.5], y: 0, pitch: -0.5, head: 0.2, ear: 0.4, jaw: 0.25, wag: 8 },
  land:   { legs: [-0.2, 0.5, -0.3, 0.7], y: -0.075, pitch: 0.12, head: -0.1, ear: 0.3, jaw: 0.2, wag: 6 },
  hold:   { legs: [0.5, 0, -1.2, 2.1], y: -0.07, pitch: -0.5, head: 0.2, ear: 0, jaw: 0.25, wag: 17 },
  return: { legs: [0, 0, 0, 0], y: 0, pitch: 0, head: 0.1, ear: 0.1, jaw: 0.3, wag: 5 },
};
function animateDog(dt) {
  const P = dog.parts, s = dog.state, pose = dog.pose, T = DOG_POSE[s] || DOG_POSE.alert, now = performance.now() * 0.001;
  dog.phase += dog.speed * dt * 7.2;
  const run = clamp(dog.speed * 0.32, 0, 1), k = s === 'jump' || s === 'crouch' ? 24 : 9;
  for (let i = 0; i < 4; i++) {
    const front = i < 2, ph = dog.phase + (i === 0 || i === 3 ? 0 : Math.PI);
    const hip = T.legs[front ? 0 : 2] + Math.sin(ph) * 0.6 * run, knee = T.legs[front ? 1 : 3] + Math.max(0, -Math.cos(ph)) * 1.0 * run;
    pose.legs[i * 2] = damp(pose.legs[i * 2], hip, run > 0.05 ? 34 : k, dt); pose.legs[i * 2 + 1] = damp(pose.legs[i * 2 + 1], knee, run > 0.05 ? 34 : k, dt);
    P.legs[i].hip.rotation.x = pose.legs[i * 2]; P.legs[i].knee.rotation.x = pose.legs[i * 2 + 1];
  }
  pose.y = damp(pose.y, T.y + Math.abs(Math.sin(dog.phase)) * 0.028 * run, k, dt); pose.pitch = damp(pose.pitch, T.pitch, k, dt);
  pose.head = damp(pose.head, T.head, 8, dt); pose.ear = damp(pose.ear, T.ear, 10, dt); pose.jaw = damp(pose.jaw, T.jaw, 12, dt);
  dog.root.position.copy(dog.pos); dog.root.rotation.y = dog.heading;
  dog.tilt.position.y = DOG_Y0 + pose.y; dog.tilt.rotation.x = pose.pitch;
  // breathing: slow when asleep, quick panting when excited
  const br = s === 'rest' ? Math.sin(now * 1.5) * 0.03 : pose.jaw > 0.1 ? Math.sin(now * 17) * 0.012 : Math.sin(now * 3) * 0.01;
  P.torso.scale.set(1 + br, 1, 1 + br);
  // the head follows the drone, with a puzzled tilt when the dog first notices it
  let hy = 0;
  if (s !== 'rest' && s !== 'return') { hy = Math.atan2(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z) - dog.heading; hy = clamp(Math.atan2(Math.sin(hy), Math.cos(hy)), -1.1, 1.1); }
  pose.headYaw = damp(pose.headYaw, hy, 8, dt); pose.headRoll = damp(pose.headRoll, s === 'alert' && dog.t > 0.25 ? 0.38 * dog.tiltSide : 0, 7, dt);
  P.neck.rotation.set(pose.head * 0.6, pose.headYaw * 0.5, 0); P.head.rotation.set(pose.head * 0.4, pose.headYaw * 0.5, pose.headRoll);
  P.jaw.rotation.x = pose.jaw * (0.8 + 0.2 * Math.sin(now * 17)); P.tongue.visible = pose.jaw > 0.12; P.tongue.position.y = 0.004 - pose.jaw * 0.02;
  for (let i = 0; i < 2; i++) P.ears[i].rotation.x = -pose.ear + (s === 'rest' ? Math.max(0, Math.sin(now * 0.9 + i * 2) - 0.96) * 6 : 0);
  dog.blink -= dt; if (dog.blink < -0.12) dog.blink = rand(2, 5);
  const shut = s === 'rest' || dog.blink < 0; for (const l of P.lids) l.visible = shut;
  P.tail.rotation.z = T.wag ? Math.sin(now * T.wag) * 0.32 : 0;
  P.blob.position.set(dog.pos.x, 0.012, dog.pos.z);
  // paw taps while running
  if (run > 0.3 && game.state === 'play') { dog.stepSnd -= dt * dog.speed; if (dog.stepSnd <= 0) { dog.stepSnd = 0.42; sfx.paw(Math.hypot(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z)); } }
}
const DOG_LABEL = {
  rest: 'dort', alert: 'vous a repéré', chase: 'vous poursuit', crouch: 'va sauter', jump: 'saute', fall: 'a le drone', land: 'se relève',
  hold: 'a le drone', return: 'retourne se coucher',
};

/* === 05-fx.js === */
/* ------------------------------------------------------------------ post-processing: the "camera" of the game
   Ambient occlusion and bloom in linear light, then tone mapping, then a lens pass:
   barrel distortion, chromatic aberration, speed blur, vignette, grade and sensor grain. */
const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, uK: { value: 0 }, uCA: { value: 0.001 }, uVig: { value: 0.3 }, uGrain: { value: 0.03 }, uTime: { value: 0 },
    uBlur: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 }, uLetter: { value: 0 }, uDanger: { value: 0 }, uFade: { value: 0 },
    uHi: { value: new THREE.Vector3(1.04, 1.0, 0.95) }, uLo: { value: new THREE.Vector3(-0.012, 0.002, 0.026) }, uSat: { value: 1 }, uCon: { value: 0.14 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `precision highp float;
    uniform sampler2D tDiffuse; uniform float uK, uCA, uVig, uGrain, uTime, uBlur, uSpeed, uAspect, uLetter, uDanger, uFade, uSat, uCon; uniform vec3 uHi, uLo; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 lens(vec2 uv, float k){ vec2 c = uv - 0.5; c.x *= uAspect; float r2 = dot(c, c), rm = 0.25 * uAspect * uAspect + 0.25; c *= (1.0 + k * r2) / (1.0 + k * rm); c.x /= uAspect; return c + 0.5; }
    void main(){
      vec2 c = vUv - 0.5; vec2 ca = c * vec2(uAspect, 1.0); float r2 = dot(ca, ca) / (0.25 * uAspect * uAspect + 0.25);
      vec3 col = vec3(0.0);
      if (uBlur < 0.001 && uCA < 0.0005) {
        col = texture2D(tDiffuse, lens(vUv, uK)).rgb;
      } else {
        // Fast 3-tap radial speed blur + 1-pass chromatic fringe (5 texture fetches instead of 15)
        vec2 o = c * uCA * (0.45 + r2 * 3.8);
        vec2 uv0 = lens(vUv, uK);
        vec2 uv1 = lens(0.5 + c * (1.0 - uBlur * 0.5 * r2), uK);
        vec2 uv2 = lens(0.5 + c * (1.0 - uBlur * r2), uK);
        vec3 base = vec3(
          texture2D(tDiffuse, lens(vUv + o, uK)).r,
          texture2D(tDiffuse, uv0).g,
          texture2D(tDiffuse, lens(vUv - o, uK)).b
        );
        if (uBlur >= 0.001) {
          col = base * 0.52 + texture2D(tDiffuse, uv1).rgb * 0.30 + texture2D(tDiffuse, uv2).rgb * 0.18;
        } else {
          col = base;
        }
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * uHi, smoothstep(0.45, 1.0, l));                                // the grade of the hour: highlights,
      col += uLo * (1.0 - smoothstep(0.0, 0.55, l));                                      // shadows,
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSat);                 // saturation
      col = mix(col, col * col * (3.0 - 2.0 * col), uCon);                                // and a little contrast
      // Kinetic peripheral speed streaks at high velocity (zero extra texture fetches)
      if (uSpeed > 0.02) {
        float ang = atan(ca.y, ca.x);
        float s1 = pow(max(0.0, sin(ang * 26.0 + floor(uTime * 18.0) * 1.7)), 14.0);
        float s2 = pow(max(0.0, sin(ang * 41.0 - floor(uTime * 24.0) * 2.3)), 18.0);
        float edge = smoothstep(0.42, 1.08, r2);
        col += vec3(1.0, 0.94, 0.86) * (s1 * 0.65 + s2 * 0.45) * edge * uSpeed * 0.14;
      }
      col *= 1.0 - uVig * smoothstep(0.22, 1.2, r2);
      col = mix(col, col * vec3(1.2, 0.55, 0.45) + vec3(0.1, 0.0, 0.0), uDanger * smoothstep(0.25, 1.0, r2));
      col += (hash(vUv * vec2(1733.0, 977.0) + fract(uTime) * vec2(37.0, 91.0)) - 0.5) * uGrain * (1.0 - 0.55 * l);
      col *= step(abs(c.y), 0.5 - uLetter) * uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
const fx = { composer: null, render: null, gtao: null, bloom: null, out: null, lens: null, quality: 'high', auto: true, drs: 1, acc: 0, frames: 0, k: 0, blur: 0, speed: 0, letter: 0.09, danger: 0, fade: 0 };
const QUALITY = { high: { dpr: 1.5, samples: 2, ao: true, shadow: 2048, post: true }, medium: { dpr: 1.2, samples: 0, ao: false, shadow: 1024, post: true }, low: { dpr: 1, samples: 0, ao: false, shadow: 1024, post: false } };
const QUALITY_LABEL = { high: 'haute', medium: 'moyenne', low: 'basse' };
const _fxSz = new THREE.Vector2();
function initFx() {
  fx.render = new RenderPass(scene, camera);
  if (!IS_SOFTWARE_GL) {
    fx.gtao = new GTAOPass(scene, camera, 256, 256, undefined, { radius: 0.32, distanceExponent: 1.4, thickness: 1.3, scale: 1.15, samples: 12, screenSpaceRadius: false }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    fx.gtao.blendIntensity = 0.95;
    const hidden = [];                                               // light shafts, glass and the like must not cast occlusion
    fx.gtao._overrideVisibility = function () { this.scene.traverse((o) => { if (o.visible && (o.isPoints || o.isLine || o.userData.noAO || (o.material && o.material.transparent))) { o.visible = false; hidden.push(o); } }); };
    fx.gtao._restoreVisibility = function () { for (const o of hidden) o.visible = true; hidden.length = 0; };
  }
  fx.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.65, 1.35);
  fx.out = new OutputPass(); fx.lens = new ShaderPass(LensShader);
  amb.pass = new AtmoPass(AtmoShader); amb.pass.enabled = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('Contexte graphique interrompu — reprise en cours…'); }, false);
  canvas.addEventListener('webglcontextrestored', () => { setQuality(fx.quality, !fx.auto); toast('Rendu 3D restauré'); }, false);
}
function applyDrsRatio() {
  const Q = QUALITY[fx.quality];
  const baseDpr = IS_SOFTWARE_GL ? 1 : Math.min(window.devicePixelRatio || 1, Q.dpr);
  const effDpr = IS_SOFTWARE_GL ? 1 : Math.max(0.75, baseDpr * fx.drs);
  renderer.setPixelRatio(effDpr);
  if (fx.composer) fx.composer.setPixelRatio(effDpr);
  if (fx.bloom) {
    const bw = Math.max(128, Math.round(window.innerWidth * effDpr * 0.5));
    const bh = Math.max(128, Math.round(window.innerHeight * effDpr * 0.5));
    fx.bloom.resolution.set(bw, bh);
  }
}
function setQuality(q, manual) {
  const Q = QUALITY[q]; fx.quality = q; fx.drs = 1; if (manual !== undefined) fx.auto = !manual;
  renderer.setPixelRatio(IS_SOFTWARE_GL ? 1 : Math.min(window.devicePixelRatio || 1, Q.dpr));
  const sh = lights.sun.shadow;
  const targetSh = IS_SOFTWARE_GL ? 1024 : (q === 'high' && !world.city ? 4096 : Q.shadow);
  if (sh.mapSize.x !== targetSh) { sh.mapSize.set(targetSh, targetSh); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  if (fx.composer) { fx.composer.dispose(); fx.composer = null; }
  if (Q.post && !IS_SOFTWARE_GL) {
    const sz = renderer.getDrawingBufferSize(_fxSz);
    fx.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.max(2, sz.x), Math.max(2, sz.y), { type: THREE.HalfFloatType, samples: Q.samples, ...(settings.weather ? { depthTexture: new THREE.DepthTexture(Math.max(2, sz.x), Math.max(2, sz.y)) } : {}) }));
    const passes = [fx.render, amb.pass];
    if (fx.gtao && Q.ao && !world.city && !world.isScan) passes.push(fx.gtao);
    passes.push(fx.bloom, fx.out, fx.lens);
    for (const p of passes) fx.composer.addPass(p);
  }
  syncFx(); resize(); fx.acc = 0; fx.frames = 0; if (amb.on && world.city) applyAmbiance(false);
  const el = $('btn-quality'); if (el) el.textContent = `Qualité : ${fx.auto ? 'auto (' + QUALITY_LABEL[q] + ')' : QUALITY_LABEL[q]}`;
}
function syncFx() { if (fx.gtao) fx.gtao.enabled = !IS_SOFTWARE_GL && QUALITY[fx.quality].ao && !world.isScan && !world.city;
  fx.bloom.strength = world.isScan && !world.city ? 0.16 : world.city ? AMBIANCES[amb.id].bloom * (world.isScan ? 0.7 : 1) : 0.26; }
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  if (fx.composer) { fx.composer.setPixelRatio(renderer.getPixelRatio()); fx.composer.setSize(w, h); }
  if (fx.bloom) {
    const pr = renderer.getPixelRatio();
    fx.bloom.resolution.set(Math.max(128, Math.round(w * pr * 0.5)), Math.max(128, Math.round(h * pr * 0.5)));
  }
  if (fx.lens) fx.lens.uniforms.uAspect.value = camera.aspect;
  if (air.dust) air.dust.material.uniforms.uScale.value = h * renderer.getPixelRatio() / 620;
}
window.addEventListener('resize', resize);
function cycleQuality() {
  fx.trial = null; fx.hold = false; fx.drs = 1; const order = ['auto', 'high', 'medium', 'low'], cur = fx.auto ? 'auto' : fx.quality, nx = order[(order.indexOf(cur) + 1) % order.length];
  store.set('drone-bureau-qualite', nx);
  if (nx === 'auto') setQuality(LITE ? 'low' : window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high', false); else setQuality(nx, true);
}
/* Smooth Dynamic Resolution Scaling during flight: keeps frame rate silky without mid-race pipeline rebuild stalls. */
function watchFrameRate(rawDt) {
  if (!fx.auto || IS_SOFTWARE_GL || rawDt > 0.25 || document.visibilityState !== 'visible' || game.state !== 'play') return;
  fx.acc += rawDt; fx.frames++;
  if (fx.frames < 90 && fx.acc < 2.5) return;
  const avg = fx.acc / fx.frames; fx.acc = 0; fx.frames = 0;
  // Step DRS down smoothly when below ~46 fps (zero composer rebuild stutter!)
  if (avg > 1 / 46 && fx.drs > 0.72) {
    fx.drs = Math.max(0.72, +(fx.drs - 0.14).toFixed(2));
    applyDrsRatio();
    return;
  }
  // Gently recover resolution when headroom is plentiful (>56 fps)
  if (avg < 1 / 56 && fx.drs < 1) {
    fx.drs = Math.min(1, +(fx.drs + 0.08).toFixed(2));
    applyDrsRatio();
    return;
  }
  // Only drop quality tier if DRS is already at minimum and sustained FPS is below 28 (and never thrash back mid-race)
  if (!fx.hold && fx.quality !== 'low' && fx.drs <= 0.73 && avg > 1 / 28) {
    fx.hold = true;
    setQuality(fx.quality === 'high' ? 'medium' : 'low', false);
    toast('Résolution adaptée pour garder un vol fluide');
  }
}
function renderFrame(dt, now) {
  const u = fx.lens.uniforms, playing = game.state === 'play', fpv = playing && viewOf() === 'fpv' && drone.state !== 'held', sp = drone.vel.length(), pursuit = playing && isCar() && !fpv;
  const fastRatio = (fpv || pursuit) && drone.state === 'fly' ? clamp(isCar() ? (sp - 2.2 * carK()) / (3.8 * carK()) + (drone.turbo ? 0.45 : 0) : (sp - 2.5) / 5.5, 0, 1.2) : 0;
  fx.k = damp(fx.k, fpv || (game.state === 'replay' && rp.onboard) ? 0.24 : pursuit ? 0.11 : playing ? 0.06 : 0.03, 6, dt);
  fx.blur = damp(fx.blur, fastRatio * (isCar() ? 0.045 : 0.068), 5, dt);
  fx.speed = damp(fx.speed, fastRatio, 6, dt);
  fx.letter = damp(fx.letter, game.state === 'play' ? 0 : 0.085, 4, dt);
  fx.danger = damp(fx.danger, game.state === 'play' && (dog.state === 'crouch' || dog.state === 'jump') ? 1 : game.state === 'play' && dog.state === 'chase' ? 0.3 + 0.2 * Math.sin(now * 0.008) : 0, 8, dt);
  fx.fade = Math.min(1, fx.fade + dt * 0.9);
  u.uK.value = fx.k; u.uBlur.value = reduceMotion ? 0 : fx.blur; u.uSpeed.value = reduceMotion ? 0 : fx.speed;
  u.uCA.value = reduceMotion ? 0.0005 : 0.0009 + fx.speed * 0.0022;
  u.uLetter.value = fx.letter; u.uDanger.value = fx.danger; u.uFade.value = fx.fade; u.uTime.value = now * 0.001;
  u.uGrain.value = fpv ? 0.034 : 0.024; u.uVig.value = (fpv ? 0.34 : 0.24) + fx.speed * 0.12;
  if (fx.composer) fx.composer.render(dt); else renderer.render(scene, camera);
}

/* === 06-replay.js === */
/* ------------------------------------------------------------------ flight recorder
   Thirty times a second the craft, the dog, the course progress, the race clock and the pilot's own camera are written to a buffer
   (the camera so that « Vue pilote » can show the flight again exactly as it was seen).
   Sounds are logged as events so the replay can play them back at the right moment. */
const REC_HZ = 30, RS = 26, DOG_STATES = ['rest', 'alert', 'chase', 'crouch', 'jump', 'fall', 'land', 'hold', 'return'], CRAFT_STATES = ['fly', 'crash', 'held'];
const rec = { data: new Float32Array(RS * REC_HZ * 90), n: 0, t: 0, acc: 0, on: false, events: [], craft: '', world: '' };
function recPush() {
  if ((rec.n + 1) * RS > rec.data.length) {
    if (rec.n > REC_HZ * 600) { rec.on = false; return; }                           // ten minutes is plenty
    const nd = new Float32Array(rec.data.length * 2); nd.set(rec.data); rec.data = nd;
  }
  const o = rec.n * RS, a = rec.data, d = drone;
  a[o] = d.pos.x; a[o + 1] = d.pos.y; a[o + 2] = d.pos.z; a[o + 3] = d.quat.x; a[o + 4] = d.quat.y; a[o + 5] = d.quat.z; a[o + 6] = d.quat.w;
  a[o + 7] = isCar() ? clamp(d.thrust / 8, 0, 1) : clamp(d.thrust / (G * 2.2), 0, 1); a[o + 8] = CRAFT_STATES.indexOf(d.state) + (d.landed ? 4 : 0); a[o + 9] = game.next;
  a[o + 10] = dog.pos.x; a[o + 11] = dog.pos.y; a[o + 12] = dog.pos.z; a[o + 13] = dog.heading; a[o + 14] = DOG_STATES.indexOf(dog.state); a[o + 15] = dog.speed;
  const c = camera.position, q = camera.quaternion; a[o + 16] = c.x; a[o + 17] = c.y; a[o + 18] = c.z; a[o + 19] = q.x; a[o + 20] = q.y; a[o + 21] = q.z; a[o + 22] = q.w;
  a[o + 23] = camera.fov; a[o + 24] = game.time; a[o + 25] = viewOf() === 'fpv' && d.state !== 'held' ? 1 : 0;
  rec.n++;
}
function recStart() { rec.n = 0; rec.t = 0; rec.acc = 0; rec.on = true; rec.events.length = 0; rec.craft = settings.craft; rec.world = world.name; recPush(); }
function recTick(h) { if (!rec.on) return; rec.t += h; rec.acc += h; if (rec.acc >= 1 / REC_HZ) { rec.acc -= 1 / REC_HZ; recPush(); } }
function recClear() { rec.n = 0; rec.on = false; }
const hasReplay = () => rec.n > REC_HZ * 1.5 && rec.craft === settings.craft && rec.world === world.name;
for (const k of Object.keys(sfx)) {
  if (k === 'ui') continue;
  const f = sfx[k]; sfx[k] = (a) => { if (rec.on && game.state === 'play') rec.events.push([rec.t, k, a]); f(a); };
}

/* ------------------------------------------------------------------ replay: playback and an automatic director
   The director knows the whole flight in advance, so it can put a camera where the craft is about to pass:
   tripod fly-bys, a crane, a camera waiting behind the next gate, tracking shots, an orbit, the dog's side of the story. */
const rp = {
  pilot: false, film: null, view: 'auto',          // cam: 'auto' (the director cuts between shots), 'pilot' (the pilot's own camera) or one kind of shot kept
  t: 0, dur: 0, speed: 1, slow: 1, paused: false, from: 'finished', live: null, passes: [], evI: 0, shot: null, cuts: 0, lastKind: '', lost: 0, onboard: false,
  cam: new V3(), look: new V3(), dir: new V3(1, 0, 0), fov: 50, lastNext: -1, lastDog: -1, dogT: 0, crashT: -9, wasCrash: false,
};
const SHOT_NAME = { start: 'Ouverture', flyby: 'Trépied', crane: 'Grue', gate: 'Porte', chase: 'Poursuite', lead: 'Face', side: 'Travelling', orbit: 'Orbite', corner: 'Plongée', dog: 'Chien', onboard: 'Embarquée', impact: 'Ralenti' };
const SPEEDS = [1, 0.5, 0.25];
const small = () => isCar();
const rigScale = () => (isCar() ? 0.5 : 1);   // cameras sit closer to the small craft
const _ra = new V3(), _rb = new V3(), _rc = new V3(), _rd = new V3(), _rq = new THREE.Quaternion(), _rq2 = new THREE.Quaternion();
function recPos(t, out) {
  const f = clamp(t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), k = f - i, a = rec.data, o = i * RS, p = o + RS;
  return out.set(lerp(a[o], a[p], k), lerp(a[o + 1], a[p + 1], k), lerp(a[o + 2], a[p + 2], k));
}
function recVel(t, out) { recPos(t + 0.05, out); recPos(t - 0.05, _rd); return out.sub(_rd).multiplyScalar(10); }
function snapLive() {
  const d = drone, g = dog, pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
  return {
    d: pick(d, ['yaw', 'pitch', 'roll', 'pr', 'rr', 'yawRate', 'thrust', 'throttle', 'state', 'landed', 'grounded', 'airT', 't', 'autoLift', 'launchCd', 'stall', 'bank']),
    dv: [d.pos.clone(), d.vel.clone(), d.quat.clone(), d.omega.clone(), d.spin.clone()],
    g: pick(g, ['heading', 'speed', 'state', 't', 'restFor', 'chaseT', 'repath', 'barkT', 'jumpCd', 'held']), gv: [g.pos.clone(), g.vel.clone()],
    game: pick(game, ['next', 'time', 'running', 'caught', 'crashes', 'record']), splits: game.splits.slice(), prev: game.prev.clone(), aim: { ...aim },
  };
}
function restoreLive(s) {
  const d = drone, g = dog; Object.assign(d, s.d); d.pos.copy(s.dv[0]); d.vel.copy(s.dv[1]); d.quat.copy(s.dv[2]); d.omega.copy(s.dv[3]); d.spin.copy(s.dv[4]);
  Object.assign(g, s.g); g.pos.copy(s.gv[0]); g.vel.copy(s.gv[1]); g.path = null;
  Object.assign(game, s.game); game.splits = s.splits; game.prev.copy(s.prev); Object.assign(aim, s.aim); paintGates(game.next); updatePips();
}
function startReplay() {
  if (!hasReplay()) return;
  if (rec.on) recPush();
  rp.live = snapLive(); rp.from = game.menuKind || 'menu'; rp.dur = (rec.n - 1) / REC_HZ; rp.speed = 1; rp.paused = false; rp.cuts = 0; rp.passes = [];
  for (let i = 1; i < rec.n; i++) { const a = rec.data[i * RS + 9], b = rec.data[(i - 1) * RS + 9]; if (a === b + 1) rp.passes.push({ t: i / REC_HZ, idx: b }); }
  seekReplay(0, true);
  game.state = 'replay'; unlockMouse(); $('menu').hidden = true; $('osd').hidden = true; $('touch').hidden = true; touchRelease(); $('replay').hidden = false; initAudio();
  $('rp-play').textContent = 'Pause'; $('rp-speed').textContent = 'Vitesse 1×'; rpPilotUi();
}
function stopReplay() { if (rp.film) { rpFilmStop(); return; } livReplayEnd(); rp.onboard = false; rp.pilot = false; rp.view = 'auto'; rpPilotUi(); $('replay').hidden = true; restoreLive(rp.live); openMenu(rp.from); }
function seekReplay(t, fade) {
  rp.t = clamp(t, 0, rp.dur); rp.shot = null; rp.slow = 1; rp.lastNext = -1; rp.lastDog = -1; rp.crashT = -9; rp.wasCrash = false; if (fade) fx.fade = 0;
  rp.evI = rec.events.findIndex((e) => e[0] >= rp.t); if (rp.evI < 0) rp.evI = rec.events.length;
}
function updateReplay(dt) {
  const playing = !rp.paused;
  if (playing) {
    // slow motion on the moments worth a second look
    const s = rp.shot; let slow = 1;
    if (s && s.kind === 'gate' && Math.abs(rp.t - s.passT) < 0.2) slow = 0.4;
    if (dog.state === 'jump' || dog.state === 'fall') slow = 0.3;
    if (rp.t - rp.crashT < 0.5) slow = 0.35;
    if (rp.view !== 'auto') slow = 1;                                                   // the pilot's view and a camera chosen keep the flight's own time
    rp.slow = damp(rp.slow, slow, 9, dt); rp.t += dt * rp.speed * rp.slow;
    if (rp.t >= rp.dur) { if (rp.film) { rp.t = rp.dur; rpFilmStop(); } else seekReplay(0, true); }
    while (rp.evI < rec.events.length && rec.events[rp.evI][0] <= rp.t) { const e = rec.events[rp.evI++]; if (e[0] > rp.t - 0.3) { if (e[1] === '@banner') { if (rp.pilot) showBanner(...e[2]); } else sfx[e[1]](e[2]); } }
  }
  // ---- put the world in its recorded state
  const f = clamp(rp.t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), a = rec.data, o = i * RS, p = o + RS, d = drone;
  let k = f - i; if (Math.hypot(a[p] - a[o], a[p + 1] - a[o + 1], a[p + 2] - a[o + 2]) > 0.6) k = k < 0.5 ? 0 : 1;      // respawn: jump, do not slide
  d.pos.set(lerp(a[o], a[p], k), lerp(a[o + 1], a[p + 1], k), lerp(a[o + 2], a[p + 2], k));
  d.quat.copy(_rq.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6])).slerp(_rq2.set(a[p + 3], a[p + 4], a[p + 5], a[p + 6]), k);
  const code = a[k < 0.5 ? o + 8 : p + 8], pw = lerp(a[o + 7], a[p + 7], k); d.state = CRAFT_STATES[code & 3]; d.landed = code >= 4;
  if (isCar()) { d.thrust = pw * 8; d.yaw = Math.atan2(2 * (d.quat.x * d.quat.z + d.quat.w * d.quat.y), 1 - 2 * (d.quat.x * d.quat.x + d.quat.y * d.quat.y)); } else d.thrust = pw * G * 2.2;
  recVel(rp.t, d.vel);
  if (d.state === 'crash' && !rp.wasCrash) rp.crashT = rp.t; rp.wasCrash = d.state === 'crash';
  const next = a[o + 9];
  if (next !== rp.lastNext) { if (playing && next === rp.lastNext + 1 && world.gates[next - 1]) world.gates[next - 1].flash = 1; game.next = next; paintGates(next); rp.lastNext = next; }
  dog.pos.set(lerp(a[o + 10], a[p + 10], k), lerp(a[o + 11], a[p + 11], k), lerp(a[o + 12], a[p + 12], k));
  let dh = a[p + 13] - a[o + 13]; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); dog.heading = a[o + 13] + dh * k; dog.speed = playing ? lerp(a[o + 15], a[p + 15], k) * rp.slow * rp.speed : 0;
  const ds = a[o + 14]; if (ds !== rp.lastDog) { dog.state = DOG_STATES[ds] || 'rest'; rp.dogT = 0; rp.lastDog = ds; } else rp.dogT += dt * rp.slow; dog.t = rp.dogT;
  if (rp.pilot) { game.time = lerp(a[o + 24], a[p + 24], k); rp.onboard = a[k < 0.5 ? o + 25 : p + 25] > 0.5; } else directReplay(dt);
  $('rp-fill').style.width = `${(rp.t / rp.dur * 100).toFixed(2)}%`;
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; $('rp-time').textContent = `${mm(rp.t)} / ${mm(rp.dur)}`;
}

/* ---- director */
function clearView(a, b) {
  const n = Math.min(500, Math.max(2, Math.ceil(a.distanceTo(b) / 0.08)));
  for (let s = 1; s < n; s++) { const f = s / n; if (pointBlocked(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f))) return false; }
  return true;
}
function camOk(p) {
  const b = world.bounds;
  return p.x > b.min.x + 0.15 && p.x < b.max.x - 0.15 && p.z > b.min.z + 0.15 && p.z < b.max.z - 0.15 && p.y > b.min.y + 0.08 && p.y < b.max.y - 0.12 && !pointBlocked(p.x, p.y, p.z) && !pointBlocked(p.x, p.y - 0.06, p.z);
}
function makeShot(kind, pass) {
  const t = rp.t, P = recPos(t, new V3()), Vv = recVel(t, new V3()), F = world.groundAt ? world.groundAt(P.x, P.z) : 0, H = world.city ? Math.min(world.bounds.max.y, P.y + 5) : world.bounds.max.y, cs = rigScale();
  const dir = Vv.clone().setY(0); if (dir.lengthSq() < 0.1) dir.set(0, 0, -1).applyQuaternion(drone.quat).setY(0); if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0); dir.normalize();
  const perp = new V3(-dir.z, 0, dir.x), s = { kind, t0: t, dur: 3, pos: new V3(), fov: 46, k: 7, side: Math.random() < 0.5 ? -1 : 1 };
  const sides = Math.random() < 0.5 ? [1, -1] : [-1, 1];
  if (kind === 'start') {
    for (const sd of sides) { s.pos.copy(P).addScaledVector(dir, 0.6 * cs).addScaledVector(perp, 0.42 * sd * cs); s.pos.y = Math.max(F + 0.09, P.y + 0.02); if (camOk(s.pos) && clearView(s.pos, P)) { s.fov = 38; s.dur = 2.4; s.k = 10; return s; } }
    return null;
  }
  if (kind === 'flyby' || kind === 'crane') {
    for (let tries = 0; tries < 3; tries++) {
      const ta = Math.min(rp.dur, t + rand(0.8, 1.5)), A = recPos(ta, new V3()), dA = recVel(ta, new V3()).setY(0); if (dA.lengthSq() < 0.05) dA.copy(dir); dA.normalize();
      const pr = new V3(-dA.z, 0, dA.x);
      for (const sd of sides) for (const dist of [1.0, 0.7, 1.4]) for (const h of kind === 'crane' ? [F + 0.14] : isCar() ? [F + 0.12, F + 0.26, F + 0.5] : [F + 0.22, A.y + 0.28, F + 0.95]) {
        s.pos.copy(A).addScaledVector(pr, sd * dist * cs); s.pos.y = clamp(h, F + 0.12, H - 0.25);
        if (!camOk(s.pos) || !clearView(s.pos, A) || !clearView(s.pos, P)) continue;
        if (kind === 'crane') { s.y0 = s.pos.y; s.y1 = clamp(A.y + 0.75 * cs, F + (small() ? 0.3 : 0.9), H - 0.3); _ra.copy(s.pos).setY(s.y1); if (!camOk(_ra) || !clearView(_ra, A)) continue; }
        s.fov = dist > 1.2 ? 34 : 42; s.dur = ta - t + rand(1.3, 2.0); return s;
      }
    }
    return null;
  }
  if (kind === 'gate') {
    if (!pass) return null;
    const g = world.gates[pass.idx], vd = recVel(pass.t, new V3()); if (!g || vd.lengthSq() < 0.2) return null; vd.normalize();
    const pr = new V3(-vd.z, 0, vd.x);
    for (const dist of [1.15, 0.8, 0.55]) for (const sd of sides) {
      s.pos.copy(g.pos).addScaledVector(vd, dist * (small() ? 0.6 : 1)).addScaledVector(pr, 0.2 * sd * cs); s.pos.y = isCar() ? F + 0.12 : clamp(g.pos.y - 0.06 + vd.y * dist, F + 0.12, H - 0.25);
      if (camOk(s.pos) && clearView(s.pos, g.pos)) { s.fov = 44; s.dur = pass.t - t + 0.5; s.passT = pass.t; s.k = 9; return s; }
    }
    return null;
  }
  if (kind === 'corner') {
    const b = world.bounds, corners = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = new V3(sx > 0 ? b.max.x - 0.35 : b.min.x + 0.35, H - 0.35, sz > 0 ? b.max.z - 0.35 : b.min.z + 0.35); if (camOk(c) && clearView(c, P) && c.distanceTo(P) > 2) corners.push(c); }
    if (!corners.length) return null; s.pos.copy(pickOf(corners)); s.zoom = 0.85 * cs; s.fov = 30; s.dur = rand(3.2, 4.4); s.k = 4; return s;
  }
  if (kind === 'impact') {
    for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), r = rand(0.9, 1.5) * cs; s.pos.set(P.x + Math.cos(a) * r, clamp(P.y + rand(-0.2, 0.5) * cs, F + 0.12, H - 0.25), P.z + Math.sin(a) * r); if (camOk(s.pos) && clearView(s.pos, P)) { s.fov = 40; s.dur = 1.6; s.k = 6; return s; } }
    return null;
  }
  if (kind === 'dog') { s.dur = 5; s.fov = 48; s.ang = rand(0, 6.28); }
  else if (kind === 'chase') { s.dur = rand(3.6, 5); s.fov = 54; s.k = 6; }
  else if (kind === 'lead') { s.dur = rand(3, 4.2); s.fov = 48; }
  else if (kind === 'side') { s.dur = rand(3.2, 4.6); s.fov = 44; }
  else if (kind === 'orbit') { s.dur = rand(3.6, 5); s.fov = 46; s.ang = Math.atan2(-dir.z, -dir.x) + rand(-0.6, 0.6); s.rad = rand(0.8, 1.1) * cs; s.w = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.0); }
  else if (kind === 'onboard') { if (drone.state !== 'fly' || (drone.landed && !isCar())) return null; s.dur = rand(2.2, 3.2); s.fov = 96; }
  rigTarget(s, P, s.pos); if (!camOk(s.pos)) { for (const f of [0.7, 0.45, 0.25]) { _ra.copy(P).lerp(s.pos, f); if (camOk(_ra)) { s.pos.copy(_ra); break; } } }
  return s;
}
/* Where a moving camera rig wants to be right now. */
function rigTarget(s, P, out) {
  const dir = rp.dir, px = -dir.z, pz = dir.x, c = rigScale();
  if (s.kind === 'chase') out.set(P.x - dir.x * 1.3 * c, P.y + 0.38 * c, P.z - dir.z * 1.3 * c);
  else if (s.kind === 'lead') out.set(P.x + (dir.x * 1.25 + px * 0.3 * s.side) * c, P.y + 0.1 * c, P.z + (dir.z * 1.25 + pz * 0.3 * s.side) * c);
  else if (s.kind === 'side') out.set(P.x + (px * 1.05 * s.side + dir.x * 0.25) * c, P.y + 0.04 * c, P.z + (pz * 1.05 * s.side + dir.z * 0.25) * c);
  else if (s.kind === 'orbit') out.set(P.x + Math.cos(s.ang) * s.rad, P.y + 0.28 * c, P.z + Math.sin(s.ang) * s.rad);
  else if (s.kind === 'dog') {
    const D = dog.pos;
    if (dog.state === 'hold') out.set(D.x + Math.cos(s.ang) * 0.95, D.y + 0.36, D.z + Math.sin(s.ang) * 0.95);
    else { let tx = P.x - D.x, tz = P.z - D.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; out.set(D.x - tx * 0.9 - tz * 0.5 * s.side, 0.32, D.z - tz * 0.9 + tx * 0.5 * s.side); }
  } else out.copy(P);
  return out;
}
function pickShot() {
  const t = rp.t, last = rp.lastKind, hunting = dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump' || dog.state === 'fall' || dog.state === 'hold', order = [];
  if (t < 0.8) order.push('start');
  if (drone.state === 'crash') order.push('impact');
  if (hunting && last !== 'dog') order.push('dog');
  const pass = rp.passes.find((p) => p.t > t + 0.7 && p.t < t + 2.8);
  if (pass && last !== 'gate' && Math.random() < 0.6) order.push('gate');
  if (rp.view !== 'auto' && rp.view !== 'pilot') order.length = 0;                     // one kind of shot chosen: that one, the chase if it cannot be placed
  const pool = [['flyby', 2.6], ['crane', 1.1], ['side', 1.3], ['corner', 1], ['orbit', 1], ['chase', 1.2], ['lead', 1], ['onboard', 0.55]].filter((e) => e[0] !== last && !(world.city && e[0] === 'corner'));      // a city has no room corner to shoot from: the search for one cost long rays for nothing
  if (rp.view !== 'auto' && rp.view !== 'pilot') { order.push(rp.view); pool.length = 0; }
  while (pool.length) { let r = Math.random() * pool.reduce((a, e) => a + e[1], 0), i = 0; while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++; order.push(pool.splice(i, 1)[0][0]); }
  order.push('chase');
  if (drone.vel.lengthSq() > 0.2) rp.dir.copy(drone.vel).setY(0).normalize();
  for (const k of order) {
    const s = makeShot(k, pass); if (!s) continue;
    if (rp.view !== 'auto' && RP_HOLD.has(k)) s.dur = Infinity;                       // a moving camera chosen stays on the craft the whole flight
    rp.shot = s; rp.lastKind = k; rp.cam.copy(s.pos); rp.look.copy(drone.pos); rp.fov = s.fov; rp.lost = 0;
    $('rp-cam').textContent = `Cam ${(rp.cuts++ % 8) + 1} · ${SHOT_NAME[k]}`; return;
  }
}
function directReplay(dt) {
  const s = rp.shot, t = rp.t, P = drone.pos, hunting = dog.state === 'jump' || dog.state === 'fall' || dog.state === 'hold';
  let cut = !s || t - s.t0 > s.dur || t < s.t0;
  if (s && !cut) {
    if (s.kind !== 'onboard') { rp.lost = clearView(rp.cam, P) ? 0 : rp.lost + dt; if (rp.lost > 0.45 || (s.kind !== 'corner' && rp.cam.distanceTo(P) > 7 * rigScale())) cut = true; }
    if (rp.view === 'auto' && drone.state === 'crash' && s.kind !== 'impact' && t - rp.crashT < 0.1) cut = true;
    if (rp.view === 'auto' && hunting && s.kind !== 'dog' && t - s.t0 > 0.5) cut = true;
    if (s.kind === 'onboard' && drone.state !== 'fly' && rp.view === 'auto') cut = true;
    if (isCar() && s.kind === 'corner' && t - s.t0 > 2.5) cut = true;
  }
  if (cut) pickShot();
}
function replayCamera(dt) {
  if (rp.pilot) {                                                                      // the pilot's own camera, as it was during the flight
    const f = clamp(rp.t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), a = rec.data, o = i * RS, p = o + RS;
    let k = f - i; if (Math.hypot(a[p + 16] - a[o + 16], a[p + 17] - a[o + 17], a[p + 18] - a[o + 18]) > 0.6) k = k < 0.5 ? 0 : 1;
    camera.position.set(lerp(a[o + 16], a[p + 16], k), lerp(a[o + 17], a[p + 17], k), lerp(a[o + 18], a[p + 18], k));
    camera.quaternion.copy(_rq.set(a[o + 19], a[o + 20], a[o + 21], a[o + 22])).slerp(_rq2.set(a[p + 19], a[p + 20], a[p + 21], a[p + 22]), k);
    setFov(lerp(a[o + 23], a[p + 23], k)); camPos.copy(camera.position); return;
  }
  if (livReplayCam()) return;                                                          // a long throw seen again: the camera by the customer's door
  const s = rp.shot; if (!s) return; const P = drone.pos, V = drone.vel, now = performance.now() * 0.001, tl = rp.t - s.t0;
  rp.onboard = s.kind === 'onboard';
  if (rp.onboard) {
    setFov(small() ? 88 : 96); camera.position.copy(P).addScaledVector(_up.set(0, 1, 0).applyQuaternion(drone.quat), 0.03);
    camera.quaternion.slerp(small() ? drone.quat : _rq.copy(drone.quat).multiply(_tilt), 1 - Math.exp(-20 * dt)); return;
  }
  if (V.lengthSq() > 0.25) rp.dir.lerp(_rb.copy(V).setY(0).normalize(), 1 - Math.exp(-3 * dt)).normalize();
  const moving = s.kind === 'chase' || s.kind === 'lead' || s.kind === 'side' || s.kind === 'orbit' || s.kind === 'dog';
  if (moving) {
    if (s.kind === 'orbit' || s.kind === 'dog') s.ang += (s.w || 0.5) * dt;
    rigTarget(s, P, _rc);
    if (!camOk(_rc)) { for (const f of [0.75, 0.5, 0.3]) { _ra.copy(s.kind === 'dog' ? dog.pos : P).lerp(_rc, f); _ra.y = Math.max(_ra.y, 0.2); if (camOk(_ra)) { _rc.copy(_ra); break; } } }
    const kk = s.kind === 'chase' ? 3.5 : 5; rp.cam.x = damp(rp.cam.x, _rc.x, kk, dt); rp.cam.y = damp(rp.cam.y, _rc.y, kk, dt); rp.cam.z = damp(rp.cam.z, _rc.z, kk, dt);
  } else if (s.kind === 'start') rp.cam.addScaledVector(_rb.copy(P).sub(rp.cam).setY(0).normalize(), 0.06 * dt);          // slow push-in
  else if (s.kind === 'crane') { const u = clamp(tl / s.dur, 0, 1); rp.cam.y = lerp(s.y0, s.y1, u * u * (3 - 2 * u)); }
  // look: lead the craft a little so it has room in front of it
  if (s.kind === 'dog') { _ra.set(dog.pos.x, dog.pos.y + 0.4, dog.pos.z); if (dog.state !== 'hold') _ra.lerp(P, 0.5); } else _ra.copy(P).addScaledVector(V, s.kind === 'start' ? 0 : 0.12 * rigScale());
  rp.look.x = damp(rp.look.x, _ra.x, s.k, dt); rp.look.y = damp(rp.look.y, _ra.y, s.k, dt); rp.look.z = damp(rp.look.z, _ra.z, s.k, dt);
  if (s.zoom) rp.fov = damp(rp.fov, clamp(2 * Math.atan(s.zoom / Math.max(0.5, rp.cam.distanceTo(P))) / DEG, 14, 52), 3, dt);
  else if (s.kind === 'flyby' || s.kind === 'start') rp.fov = Math.max(s.fov - 6, rp.fov - 1.4 * dt);                      // slow zoom-in
  camera.position.copy(rp.cam); camera.lookAt(rp.look); setFov(rp.fov);
  const hh = rp.fov / 50; camera.rotateZ((Math.sin(now * 1.1) * 0.004 + Math.sin(now * 2.7) * 0.0025) * hh); camera.rotateX(Math.sin(now * 1.7) * 0.002 * hh);   // a hand on the camera
}
function replayKey(code) {
  if (code === 'Escape') stopReplay();
  else if (code === 'Space' || code === 'KeyP') toggleReplayPause();
  else if (code === 'ArrowLeft') seekReplay(rp.t - 3);
  else if (code === 'ArrowRight') seekReplay(rp.t + 3);
  else if (code === 'KeyV') cycleReplaySpeed();
  else if (code === 'KeyC' && !rp.film) { const i = RP_CAMS.findIndex((c) => c[0] === rp.view); rpSetCam(RP_CAMS[(i + 1) % RP_CAMS.length][0]); }
}
function toggleReplayPause() { rp.paused = !rp.paused; $('rp-play').textContent = rp.paused ? 'Lecture' : 'Pause'; }
function cycleReplaySpeed() { rp.speed = SPEEDS[(SPEEDS.indexOf(rp.speed) + 1) % SPEEDS.length]; $('rp-speed').textContent = `Vitesse ${String(rp.speed).replace('.', ',')}×`; }
$('rp-play').addEventListener('click', toggleReplayPause);
$('rp-speed').addEventListener('click', cycleReplaySpeed);
$('rp-exit').addEventListener('click', stopReplay);

/* ---- The camera of the replay, chosen in its bar (key C goes round them): « Montage auto » (the director, as before), « Vue pilote » (the flight seen
   again through the pilot's own camera, with the screen he had: time, gates, pointer, mini-map, acro screen, banners), or one kind of shot kept
   for the whole flight (chase, face, tracking, orbit, onboard; tripod and crane are placed again as the craft goes). « Filmer »: the view chosen recorded with its sound by the browser's own capture of the tab (getDisplayMedia: Chrome and Edge on a computer ask
   which tab to share, this one is offered first; the sound comes with « partager l'audio de l'onglet »). The replay plays once from the start at
   its own speed; the replay's bar, the buttons of the screen and the pointer are hidden while it films; Échap stops and keeps what is done. */
const hudLive = () => game.state === 'play' || (game.state === 'replay' && rp.pilot);
const RP_CAMS = [['auto', 'Montage auto'], ['pilot', 'Vue pilote'], ['chase', 'Poursuite'], ['lead', 'Face'], ['side', 'Travelling'], ['orbit', 'Orbite'], ['onboard', 'Embarquée'], ['flyby', 'Trépied'], ['crane', 'Grue']];
const RP_HOLD = new Set(['chase', 'lead', 'side', 'orbit', 'onboard']);
function rpPilotUi() {
  const on = game.state === 'replay' && rp.pilot, sel = $('rp-camsel'); if (sel.value !== rp.view) sel.value = rp.view;
  $('osd').hidden = !(on || game.state === 'play'); $('osd').classList.toggle('rp-pilot', on); if (on) { $('rp-cam').textContent = 'Vue pilote'; osd.t = 0; }
  $('rp-film').hidden = !(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
}
function rpSetCam(v) {
  if (game.state !== 'replay' || !RP_CAMS.some((c) => c[0] === v)) return; rp.view = v; rp.pilot = v === 'pilot'; rp.shot = null; rp.onboard = false;
  if (!rp.pilot) { const L = rp.live; game.time = L ? L.game.time : game.time; seekReplay(rp.t); }
  rpPilotUi();
}
const rpSetPilot = (on) => rpSetCam(on ? 'pilot' : 'auto');
async function rpFilm() {
  if (rp.film) { rpFilmStop(); return; }
  if (game.state !== 'replay' || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaRecorder) { toast('Ce navigateur ne sait pas filmer l\'onglet : il faut Chrome ou Edge sur ordinateur'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60, displaySurface: 'browser' }, audio: { suppressLocalAudioPlayback: false }, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude' }); }
  catch (e) { if (e && e.name !== 'NotAllowedError') toast(`Pas de film : ${e.message || e}`); return; }
  if (game.state !== 'replay') { stream.getTracks().forEach((t) => t.stop()); return; }
  const vt = stream.getVideoTracks()[0], surf = vt && vt.getSettings ? vt.getSettings().displaySurface : '';
  const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], type = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const px = (vt && vt.getSettings && vt.getSettings().width || 1920) * (vt && vt.getSettings && vt.getSettings().height || 1080);
  const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(clamp(px * 6, 8e6, 40e6)), audioBitsPerSecond: 192000 }), chunks = [];
  rp.film = { mr, stream, chunks, type: mr.mimeType || type, sound: stream.getAudioTracks().length > 0, surf };
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = () => rpFilmSave(rp.filmDone);
  vt.addEventListener('ended', () => { if (rp.film) rpFilmStop(); });                  // « Arrêter le partage » in the browser's own bar
  initAudio(); if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  seekReplay(0, false); rp.shot = null; $('banner').classList.remove('on'); osd.bannerT = 0; rp.paused = false; rp.speed = 1; $('rp-play').textContent = 'Pause'; $('rp-speed').textContent = 'Vitesse 1×';
  document.body.classList.add('rp-filming'); $('rp-film').textContent = 'Arrêter';
  mr.start(1000);
  if (!rp.film.sound) toast('Film sans le son : cochez « Partager l\'audio de l\'onglet » la prochaine fois');
  else if (surf && surf !== 'browser') toast('Vous filmez tout l\'écran : choisissez plutôt cet onglet la prochaine fois');
}
function rpFilmStop() {
  const F = rp.film; if (!F) return; rp.film = null; rp.filmDone = F;
  document.body.classList.remove('rp-filming'); $('rp-film').textContent = 'Filmer'; rp.paused = true; $('rp-play').textContent = 'Lecture';
  try { if (F.mr.state !== 'inactive') F.mr.stop(); else rpFilmSave(F); } catch { rpFilmSave(F); }
}
function rpFilmSave(F) {
  if (!F || F.saved) return; F.saved = true; F.stream.getTracks().forEach((t) => t.stop());
  if (!F.chunks.length) { toast('Rien n\'a été filmé'); return; }
  const ext = /mp4/.test(F.type) ? 'mp4' : 'webm', blob = new Blob(F.chunks, { type: F.type.split(';')[0] || 'video/webm' }), d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `tarpin-haut-vol-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`Film enregistré (${ext.toUpperCase()}, ${(blob.size / 1e6).toFixed(1)} Mo${F.sound ? ', avec le son' : ', sans le son'})`);
}
{ const sel = $('rp-camsel'); for (const [v, t] of RP_CAMS) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); } sel.addEventListener('change', () => { rpSetCam(sel.value); sel.blur(); }); }
$('rp-film').addEventListener('click', rpFilm);
$('rp-line').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); seekReplay((e.clientX - r.left) / r.width * rp.dur); });

/* === 07-city.js === */
/* ------------------------------------------------------------------ outdoor level built from open map data
   The block around the office, from IGN open data: LiDAR HD surface and ground models at 50 cm, the 20 cm aerial
   photo and BD TOPO building footprints. The world is drawn at 1:4, so a 13 cm plane behaves like a 50 cm one in
   real streets. Ground and roofs carry the photo; walls are extruded from the footprints and dressed with facades
   from the library, because nothing seen from the sky tells what a facade looks like. */
const city = { data: null, built: false, key: '', off: new V3(), group: new THREE.Group(), col: null, sky: null, env: null, toSun: new V3(), tex: {} };
city.group.visible = false; scene.add(city.group);
const CITY_PALETTE = [0xe9dcc3, 0xdfc79d, 0xe5cbb8, 0xdcd6c8, 0xecdcab, 0xe7e3da, 0xdbb093, 0xd9c9b0, 0xe8d3bd, 0xcfd3d0];

async function loadCityData(which = 'marseille', activate = true) {
  city.packs = city.packs || {};
  if (city.packs[which]) return activate ? (city.data = city.packs[which]) : city.packs[which];
  let gz;
  const el = which === 'marseille' ? document.getElementById('data-marseille') : null;
  if (el) {                                                                // a single-file build carries the home level inside the page
    const b64 = el.textContent.trim(), bin = atob(b64); gz = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
  } else {                                                                 // the larger ones are fetched from beside it (split into <=12 MB parts when needed)
    const dir = which === 'marseille' ? 'data' : `levels/${which}`;
    const url = which === 'marseille' ? 'data/marseille.pack' : `${dir}/city.pack`;
    const readStream = async (r, onChunk) => {
      if (r.body && r.body.getReader) {
        const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; onChunk(value); }
      } else {
        onChunk(new Uint8Array(await r.arrayBuffer()));
      }
    };
    let loadedSplit = false;
    if (which === 'global' || which === 'bb') {
      const mr = await fetch(`${dir}/city.pack.parts.json`, { cache: 'no-cache' });           // always asked again: it names the version of the parts
      if (mr.ok) {
        const manifest = await mr.json();
        const total = manifest.total || 0;
        gz = new Uint8Array(total);
        let got = 0;
        await Promise.all(manifest.parts.map(async (p) => {
          const pr = await fetch(`${dir}/${p.file}?v=${manifest.v || manifest.total}`);       // a new map is a new address: no part of an older one comes from a cache
          if (!pr.ok) throw new Error(`${dir}/${p.file} : ${pr.status}`);
          let cursor = p.offset;
          await readStream(pr, (chunk) => {
            gz.set(chunk, cursor);
            cursor += chunk.length;
            got += chunk.length;
            loadBytes(which, got, total);
          });
        }));
        loadedSplit = true;
      }
    }
    if (!loadedSplit) {
      const r = await fetch(url); if (!r.ok) throw new Error(`${url} : ${r.status}`);
      const parts = [], total = +r.headers.get('content-length') || 0; let got = 0;
      await readStream(r, (chunk) => { parts.push(chunk); got += chunk.length; loadBytes(which, got, total); });
      gz = new Uint8Array(got); let o = 0; for (const p of parts) { gz.set(p, o); o += p.length; }
    }
    if (loadUi.on) { loadSay('Construction des rues et des immeubles…'); await new Promise((ok) => setTimeout(ok, 50)); }
  }
  const raw = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(raw.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  const part = {}; for (const [k, off, len] of head.index) part[k] = raw.slice(4 + hl + off, 4 + hl + off + len);
  const big = which !== 'marseille' && LITE, free = (t) => { if (big) t.onUpdate = () => { try { t.image.close?.(); } catch { /* already gone */ } t.onUpdate = null; }; return t; };       // light build: the picture leaves main memory once the card has it
  const fit = (max) => (big ? { resizeWidth: max, resizeHeight: max, resizeQuality: 'medium' } : {});
  const image = async (bytes, max = 0) => { const t = new THREE.Texture(await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), max ? fit(max) : {})); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; return free(t); };
  head.id = which;
  const DD = city.packs[which] = {
    head, dsm: new Uint16Array(part.dsm.buffer), dtm: new Uint16Array(part.dtm.buffer), ids: new Uint16Array(part.ids.buffer), coords: new Int16Array(part.coords.buffer), flags: part.flags,
    trees: new Float32Array(part.trees.buffer), ctx: new Uint16Array(part.ctx.buffer), ortho: await image(big && part.ortho_m ? part.ortho_m : part.ortho, big ? (LITE_SMALL ? 2048 : 4096) : 0), ctxOrtho: await image(part.ctxortho),
    photo: part.photo ? new Float32Array(part.photo.buffer) : null, photoTex: [], road: null, paint: null, boats: part.boats ? new Float32Array(part.boats.buffer) : null, addr: part.addr ? new Int16Array(part.addr.buffer) : null,
  };
  if (part.roadmask) {                                                     // carriageways (R), road paint and kerbs (G), paved public space (B), from OpenStreetMap
    const t = new THREE.Texture(await createImageBitmap(new Blob([big && part.road_m ? part.road_m : part.roadmask], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...fit(2048) }));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; DD.road = free(t);
  }
  if (part.paintmask) {                                                    // large levels: the paint alone, twice as fine, one byte a texel
    const t = new THREE.Texture(await createImageBitmap(new Blob([big && part.paint_m ? part.paint_m : part.paintmask], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...fit(2048) }));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.format = THREE.RedFormat; t.anisotropy = ANISO; t.needsUpdate = true; DD.paint = free(t);
  }
  await loadFacadePhotos(DD); await voituresLoad(); if (activate) city.data = DD;
  return DD;
}

/* The aerial photo is 20 cm a pixel: fine from the roofs, mud from a drone at street level. Where OpenStreetMap says carriageway, paving or
   paint, the ground takes a tiled surface instead (sharp at any distance), shaded by the photo so that its large patches and shadows remain. */
function groundTextures() {
  if (city.tex.asphalt) return;
  const mk = (draw) => { const c = newCanvas(512, 512), g = c.getContext('2d'); draw(g); const t = toTex(c, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; };
  let sd = 11; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  city.tex.asphalt = mk((g) => {
    g.fillStyle = '#4b4b4e'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26000; i++) { const v = 40 + rn() * 90 | 0, r = 0.5 + rn() * 1.5; g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + rn() * 0.5})`; g.fillRect(rn() * 512, rn() * 512, r, r); }
    for (let i = 0; i < 9; i++) { const x = rn() * 512, y = rn() * 512, r = 40 + rn() * 90, gr = g.createRadialGradient(x, y, 0, x, y, r), d = rn() < 0.5; gr.addColorStop(0, d ? 'rgba(20,20,22,0.22)' : 'rgba(150,150,150,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
    g.strokeStyle = 'rgba(18,18,20,0.5)'; g.lineWidth = 1.2; for (let i = 0; i < 5; i++) { let x = rn() * 512, y = rn() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += rn() * 30 - 12; y += rn() * 30 - 15; g.lineTo(x, y); } g.stroke(); }
  });
  city.tex.paving = mk((g) => {                                           // 40 cm slabs, staggered rows
    g.fillStyle = '#77736c'; g.fillRect(0, 0, 512, 512); const n = 6, w = 512 / n;
    for (let r = 0; r < n; r++) for (let c = -1; c < n; c++) { const v = 150 + rn() * 34 | 0, x = (c + (r % 2) * 0.5) * w; g.fillStyle = `rgb(${v + 6},${v + 2},${v - 6})`; g.fillRect(x + 1.5, r * w + 1.5, w - 3, w - 3); }
    for (let i = 0; i < 9000; i++) { const v = 90 + rn() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v - 6},0.22)`; g.fillRect(rn() * 512, rn() * 512, 1.3, 1.3); }
  });
}
/* Roofs: the photo gives the colour, rows of canal tiles (running down the slope) give the grain, only where the photo is tile red. */
function roofTiles(mat, span) {
  if (!city.tex.tiles) { const c = newCanvas(256, 256), g = c.getContext('2d'); let sd = 23; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let x = 0; x < 256; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, '#6e6e6e'); gr.addColorStop(0.5, '#f4f4f4'); gr.addColorStop(1, '#6e6e6e'); g.fillStyle = gr; g.fillRect(x, 0, 32, 256);
      for (let y = (x / 32 % 2) * 16; y < 256; y += 42) { g.fillStyle = 'rgba(40,40,40,0.5)'; g.fillRect(x + 3, y, 26, 2); g.fillStyle = `rgba(255,255,255,${0.1 + rn() * 0.25})`; g.fillRect(x + 4, y + 2, 24, 40); } }
    const t = toTex(c, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; city.tex.tiles = t; }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTiles = { value: city.tex.tiles }; sh.uniforms.uSpan = { value: span }; sh.uniforms.uWet = amb.uni.uWet; sh.uniforms.uTime = amb.uni.uTime; sh.uniforms.uNight = amb.uni.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTiles; uniform float uSpan; varying vec3 vWN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { /* the roofs keep the aerial photo as it is; where it is tile red, rows of canal tiles running down the slope add a light grain
           that stays sharp when the drone skims them */
        vec3 c = diffuseColor.rgb; float warm = smoothstep(0.0, 0.07, c.r - max(c.g, c.b)); vec2 m = vMapUv * uSpan / 1.6;
        float row = abs(vWN.x) > abs(vWN.z) ? texture2D(uTiles, m.yx).g : texture2D(uTiles, m).g;
        diffuseColor.rgb = mix(c, c * (0.72 + 0.42 * row), warm * 0.8); }`);
  };
  mat.customProgramCacheKey = () => 'roof-tiles';
}
/* The open sea: a disc at sea level under the far relief, out to the horizon. It has the colour of the open water in the aerial
   photograph and the matt finish of the ground that carries that photograph, so that the sea of a district goes on past its edge in
   the same blue (it was a pale grey-blue of its own: the edge of each district stood out as a dark square on a milky sea). The disc
   also lies under the land that the far relief does not reach: there it keeps that pale blue, a plain in the haze (`land`, seaLand).
   Near its rim it takes the colour the sky has just under the horizon (the sky's own uniforms: `sky`): the rim is never seen as a
   line, from any height. col: the water's colour, sRGB 0..255; R: the disc's radius. */
function seaMaterial(col, R, sky, land) {
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace), roughness: 0.34, metalness: 0.08 }), U = sky.uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSeaR: { value: R }, uSeaLand: { value: land }, uSeaPlain: { value: new THREE.Color(0x56708a) }, uSun: U.uSun, uSunCol: U.uSunCol, uHorizon: U.uHorizon, uZenith: U.uZenith, uDisc: U.uDisc, uTime: amb.uni.uTime, uWind: amb.uni.uWind });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaW; varying vec2 vSeaL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaW = (modelMatrix * vec4(position, 1.0)).xyz; vSeaL = position.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSeaLand; uniform float uSeaR, uDisc, uTime, uWind; uniform vec3 uSeaPlain, uSun, uSunCol, uHorizon, uZenith; varying vec3 vSeaW; varying vec2 vSeaL; float gSeaLand = 0.0;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      gSeaLand = texture2D(uSeaLand, vSeaL / (2.0 * uSeaR) + 0.5).r;
      vec3 deepMed = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.96, 1.12), 0.45);
      diffuseColor.rgb = mix(deepMed, uSeaPlain, gSeaLand);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.22 + 0.14 * uWind, 0.72, gSeaLand);')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { vec3 viewVec = vSeaW - cameraPosition; float vDist = length(viewVec); vec3 d = viewVec / max(vDist, 1e-4);
        float seaMask = 1.0 - gSeaLand;
        if (seaMask > 0.01) {
          float wScale = 0.24 + 0.12 * uWind;
          vec2 wp = vSeaW.xz * 0.42;
          float t1 = uTime * (1.1 + 0.6 * uWind);
          float wx = sin(wp.x * 1.7 + t1) * 0.45 + sin(wp.y * 2.9 - t1 * 1.3 + wp.x * 0.9) * 0.35 + sin(wp.x * 5.7 - wp.y * 4.3 + t1 * 2.1) * 0.20;
          float wz = cos(wp.y * 1.9 + t1 * 0.9) * 0.45 + cos(wp.x * 3.1 + t1 * 1.2 - wp.y * 0.8) * 0.35 + cos(wp.y * 5.3 + wp.x * 4.1 - t1 * 1.9) * 0.20;
          float dampFar = 1.0 / (1.0 + vDist * 0.0018);
          vec3 N = normalize(vec3(wx * 0.055 * wScale * dampFar, 1.0, wz * 0.055 * wScale * dampFar));
          vec3 V = -d;
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float fres = 0.04 + 0.96 * pow(1.0 - ndv, 4.2);
          vec3 skyRef = mix(uZenith * 0.95, uHorizon * 1.08, pow(1.0 - ndv, 1.6));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRef, fres * 0.52 * seaMask);
          vec3 H = normalize(uSun + V);
          float ndh = max(dot(N, H), 0.0);
          float glint = pow(ndh, 240.0) * 2.4 + pow(ndh, 36.0) * 0.32;
          gl_FragColor.rgb += uSunCol * glint * uDisc * seaMask * (0.45 + 0.55 * dampFar);
        }
        float s = max(dot(d, uSun), 0.0);
        vec3 c = uHorizon + uSunCol * (pow(s, 5.0) * 0.22 + pow(s, 900.0) * 30.0 + pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.16) * uDisc;
        c = mix(c, uHorizon * 0.92, smoothstep(0.0, -0.06, d.y)) * 1.15;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, c, smoothstep(0.58, 0.96, length(vSeaL) / uSeaR)); }`);
  };
  mat.customProgramCacheKey = () => 'open-sea3'; mat.addEventListener('dispose', () => land.dispose());
  return mat;
}
/* Where the disc of the sea lies under land: a small picture of the disc, north at the top, white for land. Inside the square of the
   far relief (the part of it that is drawn: `box`, from farSea) it is all sea (the relief itself is the land there, and its sea cells are under the disc). Beyond it, SEA_COAST: the
   mainland around Marseille as one outline, in hectometres of the frame of « Marseille global » (x east, z south), traced from the sea
   cells of the eleven districts' far reliefs put together (150 m fine) and, past them, from a coast drawn by hand: the Côte Bleue to
   the west, the calanques as far as Cassis to the east; the islands are left out. SEA_FRAME: where the centre of a level lies in that
   frame, metres (a district adds its own offset); a level that has no entry is taken to stand in the middle of the land. */
const SEA_COAST = [-600,-600,-600,-30,-149,-33,-100,-42,-76,-64,-58,-67,-47,-58,-39,-57,-38,-53,-43,-49,-39,-49,-36,-44,-31,-44,-31,-41,-34,-41,-16,-14,-14,-7,-15,3,-19,4,-19,10,-26,19,-20,20,-7,34,-6,40,-1,43,-1,47,-4,48,-3,59,-11,59,-13,69,-22,76,-24,91,-31,94,-16,99,-1,99,12,95,24,94,33,99,33,96,57,94,63,106,67,96,101,103,133,90,184,114,600,114,600,-600];
const SEA_FRAME = { global: [0, 0], bb: [0, 0], marseille: [300, 870] };
function seaLand(Hd, id, R, box) {
  const N = 256, c = newCanvas(N, N), g = c.getContext('2d'), S = Hd.S, F = SEA_FRAME[Hd.district ? Hd.district.of : id], k = N / (2 * R), hh = Hd.ctx.half / S, cc = Hd.ctx.cs / S;
  g.fillStyle = F ? '#000' : '#fff'; g.fillRect(0, 0, N, N);
  if (F) { const cx = F[0] + (Hd.district ? Hd.district.off[0] : 0), cz = F[1] - (Hd.district ? Hd.district.off[1] : 0); g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < SEA_COAST.length; i += 2) g.lineTo(((SEA_COAST[i] * 100 - cx) / S + R) * k, ((SEA_COAST[i + 1] * 100 - cz) / S + R) * k); g.closePath(); g.fill(); }
  const x0 = (R - hh + box[0] * cc) * k + 2, z0 = (R - hh + box[1] * cc) * k + 2, x1 = (R - hh + box[2] * cc) * k - 2, z1 = (R - hh + box[3] * cc) * k - 2; g.fillStyle = '#000'; g.fillRect(x0, z0, x1 - x0, z1 - z0);      // the part of the relief that is drawn, two texels short of its edge: the smoothing of the picture must not let a line of sea show along it
  const t = toTex(c, false, false); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t;
}
/* Which cells of the far relief are open water, and the colour of that water in the photograph. The surface model has nothing over
   open water in most packs (those cells sit under the sea already), but here and there it carries flat triangles a few metres up,
   strung between boats and breakwaters, and in the first packs the sea is a sheet at its own level: dressed in the photograph's dark
   water, they floated on the sea as flat dark shapes. Sea: a cell without data, or at sea level and blue in the photograph, and from
   those any cell that touches one, lies under FAR_SEA_TOP metres and is blue too (a quay in the shade is low and blue, but it does not
   hang over the water). The far relief sinks those cells under the sea (FAR_SEA_DOWN).
   box: the cells that have a photograph, [c0, r0, c1, r1]. In four packs the photograph stops short of one side of the square and a
   band of one flat dark blue fills the rest, over hills and over stripes of made-up heights: it stood on the horizon as a dark slab.
   The far relief leaves those cells out, and the disc of the sea shows there, as sea or as land (seaLand). */
const FAR_SEA_TOP = 8, FAR_SEA_DOWN = -3, FAR_SEA_COL = [23, 42, 56];
function farSea(D, C) {
  const m = C.n, sea = new Uint8Array(m * m), el = (i) => C.zmin + D.ctx[i] / 10, todo = []; let px = null;
  try { const c = newCanvas(m, m), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(D.ctxOrtho.image, 0, 0, m, m); px = g.getImageData(0, 0, m, m).data; } catch { /* a light build lets the picture go once the card has it: then only the cells without data count, and the colour is the usual one */ }
  const blue = (i) => { if (!px) return false; const r = px[i * 4], gr = px[i * 4 + 1], b = px[i * 4 + 2]; return b > r + 10 && gr > r && r + gr + b < 300; };
  for (let i = 0; i < m * m; i++) { const e = el(i); if (e <= -0.5 || (e <= 0.25 && blue(i))) { sea[i] = 1; todo.push(i); } }
  while (todo.length) { const i = todo.pop(), c = i % m; for (const j of [c > 0 ? i - 1 : -1, c < m - 1 ? i + 1 : -1, i - m, i + m]) if (j >= 0 && j < m * m && !sea[j] && el(j) <= FAR_SEA_TOP && blue(j)) { sea[j] = 1; todo.push(j); } }
  const col = [0, 0, 0], box = [0, 0, m, m]; let n = 0;
  if (px) { const flat = (i0, step) => { for (let k = 1; k < m; k++) for (let ch = 0; ch < 3; ch++) if (Math.abs(px[(i0 + k * step) * 4 + ch] - px[i0 * 4 + ch]) > 4) return false; return true; };       // a whole row or column of one colour, at an edge
    while (box[1] < m / 2 && flat(box[1] * m, 1)) box[1]++; while (box[3] > m / 2 && flat((box[3] - 1) * m, 1)) box[3]--; while (box[0] < m / 2 && flat(box[0], m)) box[0]++; while (box[2] > m / 2 && flat(box[2] - 1, m)) box[2]--;
    for (let k = 0; k < 4; k++) if (box[k] !== [0, 0, m, m][k]) box[k] += k < 2 ? 1 : -1;                  // and one more: the photograph's last line is smeared into the flat colour
    for (let r = box[1]; r < box[3]; r++) for (let c = box[0]; c < box[2]; c++) { const i = r * m + c; if (sea[i] && blue(i)) { col[0] += px[i * 4]; col[1] += px[i * 4 + 1]; col[2] += px[i * 4 + 2]; n++; } }
    // what is left standing in the water with nothing but water in its photograph is no land: a ship that was there for the surface
    // model and gone for the photograph, or heights made up along the edge of the data (60 to 140 m of them north of the Catalans)
    const seen = new Uint8Array(m * m);
    for (let i0 = 0; i0 < m * m; i0++) { if (sea[i0] || seen[i0]) continue; const part = [i0]; let wet = true; seen[i0] = 1;
      for (let k = 0; k < part.length; k++) { const i = part[k], c = i % m; if (wet && !blue(i)) wet = false; for (const j of [c > 0 ? i - 1 : -1, c < m - 1 ? i + 1 : -1, i - m, i + m]) if (j >= 0 && j < m * m && !sea[j] && !seen[j]) { seen[j] = 1; part.push(j); } }
      if (wet) for (const i of part) sea[i] = 1; } }
  return { sea, col: n > 200 ? col.map((v) => v / n) : FAR_SEA_COL, box };
}
function groundLayers(mat, mask, span, paint) {
  groundTextures();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoad = { value: mask }; sh.uniforms.uPaint = { value: paint || mask }; sh.uniforms.uAsphalt = { value: city.tex.asphalt }; sh.uniforms.uPaving = { value: city.tex.paving }; sh.uniforms.uSpan = { value: span }; sh.uniforms.uWet = amb.uni.uWet; sh.uniforms.uTime = amb.uni.uTime; sh.uniforms.uNight = amb.uni.uNight;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRoad, uPaint, uAsphalt, uPaving; uniform float uSpan, uWet, uTime, uNight; float gWater = 0.0, gPuddle = 0.0, gPool = 0.0;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 lay = texture2D(uRoad, vMapUv).rgb; vec2 m = vMapUv * uSpan; float water = 0.0; ${paint ? 'water = lay.g; lay.g = texture2D(uPaint, vMapUv).r;' : ''}
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), shade = clamp(0.74 + lum * 1.2, 0.74, 1.15);
        vec3 big = texture2D(uAsphalt, m / 23.0 + 0.37).rgb;
        vec3 asp = texture2D(uAsphalt, m / 3.3).rgb * (0.95 + 1.5 * big.g) * shade;
        vec3 pav = texture2D(uPaving, m / 2.4).rgb * (0.66 + 0.6 * big.r) * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, pav, lay.b);
        diffuseColor.rgb = mix(diffuseColor.rgb, asp, lay.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.82, 0.78) * min(shade, 1.0), lay.g * (0.6 + 1.6 * big.b));
        gWater = water * (1.0 - smoothstep(0.34, 0.55, lum));                                    // the harbour: dark, glossy water; boats and pontoons (bright in the photo) stay
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.10, 0.125) * (0.75 + 0.9 * big.r), gWater);
        gPuddle = uWet * (0.45 + 0.55 * smoothstep(0.35, 0.6, big.g + 0.25 * big.r)) * max(lay.r, lay.b * 0.8);          // rain: streets darken and shine, more where the water gathers
        gPool = (0.25 + smoothstep(0.38, 0.7, texture2D(uAsphalt, m / 37.0 + 0.11).g)) * max(lay.r, lay.b) * (1.0 - gWater);                 // where the street lamps reach
        diffuseColor.rgb *= 1.0 - 0.38 * uWet * (1.0 - gWater); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.6, 0.28) * gPool * uNight * 0.75;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.1, gPuddle), 0.07, gWater);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (gWater > 0.01) { vec2 w = vMapUv * uSpan; vec2 rp = vec2(sin(w.x * 2.3 + uTime * 1.7) + sin(w.y * 3.1 - uTime * 1.3 + w.x) + sin(w.x * 7.1 - uTime * 2.6), sin(w.y * 2.7 + uTime * 1.9) + sin(w.x * 3.7 + uTime * 1.1 - w.y) + sin(w.y * 6.3 + uTime * 2.2)) * 0.022;
        normal = normalize(normal + (viewMatrix * vec4(rp.x, 0.0, rp.y, 0.0)).xyz * gWater); }`);
  };
  mat.customProgramCacheKey = () => 'ground-layers3' + (paint ? '-p' : '');
}

/* Real facades: street-level photos (Panoramax, open licence) projected on the walls the cameras saw, in a few atlas pages kept
   beside the page. A page that does not load (file opened from disk, offline) leaves its walls to the facade library. */
async function loadFacadePhotos(D) {
  const P = D.head.photo; if (!P || !D.photo) return;
  let next = 0; const one = async () => { for (;;) { const i = next++; if (i >= P.pages.length) return; const file = P.pages[i];      // eight at a time: sixty requests at once starve everything else the level is fetching
    try {
      const r = await fetch(P.dir + file); if (!r.ok) throw new Error(r.status);
      const lite = LITE && P.lod, t = new THREE.Texture(await createImageBitmap(await r.blob(), lite ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'medium' } : {})); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; if (lite) t.onUpdate = () => { try { t.image.close?.(); } catch { /* gone */ } t.onUpdate = null; }; D.photoTex[i] = t;
    } catch (e) { console.warn('façades photo', file, e.message); }
  } };
  await Promise.all(Array.from({ length: 8 }, one));
  D.photoHi = new Map(); D.photoBusy = false;
}
/* Large levels keep a small copy of every atlas page and fetch the full one for the districts round the drone (three at most). */
let _lodT = 0;
const _lodDist = [], _lodWant = new Set();
function updateFacadeLod(dt) {
  _lodT -= dt; if (_lodT > 0 || !world.city || !city.data || !city.photoMesh) return; _lodT = 0.75;
  // Avoid mid-race GPU texture upload & mipmap hitches while racing or flying at high speed
  const S = city.col.S;
  if (game.state === 'play' && (!freeRoam() || drone.vel.length() * S > 18)) return;
  const D = city.data, P = D.head.photo; if (!P || !P.lod || !D.photoHi) return;
  const x = (drone.pos.x - city.off.x) * S, z = (drone.pos.z - city.off.z) * S;
  _lodDist.length = 0;
  for (let i = 0; i < P.pos.length; i++) { const p = P.pos[i]; _lodDist.push([Math.hypot(p[0] - x, p[1] - z) - p[2], i]); }
  _lodDist.sort((a, b) => a[0] - b[0]);
  _lodWant.clear();
  for (let k = 0; k < 3 && k < _lodDist.length; k++) if (_lodDist[k][0] < 240) _lodWant.add(_lodDist[k][1]);
  for (const [i, t] of D.photoHi) if (!_lodWant.has(i) && (P.pos[i] ? Math.hypot(P.pos[i][0] - x, P.pos[i][1] - z) - P.pos[i][2] : 1e9) > 300) {     // far again: back to the small copy
    const m = city.photoMesh[i]; if (m && D.photoTex[i]) { m.material.map = m.material.emissiveMap = D.photoTex[i]; } t.dispose(); if (t.image && t.image.close) t.image.close(); D.photoHi.delete(i); }
  if (D.photoBusy) return;
  for (let k = 0; k < _lodDist.length; k++) {
    const i = _lodDist[k][1];
    if (_lodWant.has(i) && !D.photoHi.has(i) && city.photoMesh[i]) {
      D.photoBusy = true; const key = city.key;
      fetch(P.dir + (LITE ? P.pages[i] : P.hi[i])).then((r) => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then((b) => createImageBitmap(b)).then((bmp) => {
        if (city.key !== key || city.data !== D) { bmp.close(); return; }
        const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; D.photoHi.set(i, t);
        const m = city.photoMesh[i]; if (m) m.material.map = m.material.emissiveMap = t;
      }).catch((e) => console.warn('façades', P.hi[i], e.message)).finally(() => { D.photoBusy = false; });
      break;
    }
  }
}

/* ---- facade library: one texture four bays wide per storey type, painted like the indoor surfaces */
function normalFromHeightRect(hc, strength) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, out = newCanvas(w, h), og = out.getContext('2d'), img = og.createImageData(w, h);
  const H = (x, y) => src[(clamp(y, 0, h - 1) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  og.putImageData(img, 0, 0); return out;
}
function facadePainter(W, H, mW, mH) {
  const a = newCanvas(W, H), h = newCanvas(W, H), o = newCanvas(W, H), A = a.getContext('2d'), Hc = h.getContext('2d'), O = o.getContext('2d'), sx = W / mW, sy = H / mH;
  // rect in metres from the bottom-left corner: colour, relief (0 deep, 1 proud), roughness
  const R = (x, y, w, hh, col, relief, rough) => {
    const px = x * sx, py = H - (y + hh) * sy, pw = w * sx, ph = hh * sy;
    if (col) { A.fillStyle = col; A.fillRect(px, py, pw, ph); }
    if (relief !== undefined) { Hc.fillStyle = grey(relief); Hc.fillRect(px, py, pw, ph); }
    if (rough !== undefined) { O.fillStyle = `rgb(0,${Math.round(rough * 255)},0)`; O.fillRect(px, py, pw, ph); }
  };
  const grad = (x, y, w, hh, c0, c1) => { const px = x * sx, py = H - (y + hh) * sy, g = A.createLinearGradient(0, py, 0, py + hh * sy); g.addColorStop(0, c0); g.addColorStop(1, c1); A.fillStyle = g; A.fillRect(px, py, w * sx, hh * sy); };
  const done = (bump) => ({
    map: toTex(a, true), normalMap: toTex(normalFromHeightRect(h, bump), false), orm: toTex(o, false),
  });
  return { A, Hc, O, R, grad, done, sx, sy, W, H };
}
function paintWindow(P, x, y, w, hh, opt) {
  const { R, grad, A, sx, sy, H } = P, f = 0.09;
  R(x - f, y - f * 0.6, w + 2 * f, hh + f * 1.9, '#f7f4ed', 0.74, 0.8);                    // stone surround, taller lintel
  R(x - f - 0.03, y - f * 0.6 - 0.05, w + 2 * f + 0.06, 0.07, '#eeeae0', 0.86, 0.8);        // sill
  if (opt.closed) {
    for (let k = 0; k < 2; k++) paintShutter(P, x + k * w / 2, y, w / 2, hh, opt.shutter);
  } else {
    grad(x, y, w, hh, '#34424f', '#161c23'); R(x, y, w, hh, null, 0.2, 0.06);
    if (opt.curtain) { A.fillStyle = 'rgba(232,226,214,0.55)'; A.fillRect(x * sx, H - (y + hh * 0.62) * sy, w * sx, hh * 0.62 * sy); }
    A.save(); A.globalAlpha = 0.1; A.fillStyle = '#cfe2f2'; A.beginPath(); const px = x * sx, py = H - (y + hh) * sy, pw = w * sx, ph = hh * sy;
    A.moveTo(px + pw * 0.1, py); A.lineTo(px + pw * 0.55, py); A.lineTo(px + pw * 0.2, py + ph); A.lineTo(px, py + ph); A.lineTo(px, py + ph * 0.3); A.fill(); A.restore();
    const m = 0.045; for (const [mx, my, mw, mh] of [[x, y, w, m], [x, y + hh - m, w, m], [x, y, m, hh], [x + w - m, y, m, hh], [x + w / 2 - m / 2, y, m, hh], [x, y + hh * 0.36, w, m * 0.7], [x, y + hh * 0.7, w, m * 0.7]]) R(mx, my, mw, mh, '#f1eee8', 0.42, 0.5);
    if (opt.shutter) { paintShutter(P, x - f - 0.5, y, 0.49, hh, opt.shutter); paintShutter(P, x + w + f + 0.01, y, 0.49, hh, opt.shutter); }
  }
  if (opt.rail) {                                                                            // wrought-iron balcony rail on a thin slab
    R(x - 0.3, y - 0.14, w + 0.6, 0.09, '#e9e5da', 0.95, 0.8);
    for (let bx = x - 0.26; bx < x + w + 0.27; bx += 0.105) R(bx, y - 0.05, 0.022, 0.95, '#1b1d20', 0.98, 0.4);
    R(x - 0.28, y + 0.88, w + 0.56, 0.035, '#1b1d20', 1, 0.4); R(x - 0.28, y + 0.06, w + 0.56, 0.025, '#1b1d20', 1, 0.4);
  }
}
function paintShutter(P, x, y, w, hh, col) {
  const { R } = P; R(x, y, w, hh, col, 0.84, 0.6);
  for (let ly = y + 0.06; ly < y + hh - 0.06; ly += 0.05) { R(x + 0.04, ly, w - 0.08, 0.018, shade(col, 0.62), 0.7); R(x + 0.04, ly + 0.018, w - 0.08, 0.012, shade(col, 1.14), 0.9); }
  R(x, y + hh * 0.5 - 0.03, w, 0.06, shade(col, 0.92), 0.88);
}
function wallBase(P, mW, mH, col) {
  const { A, Hc, O, W, H } = P; A.fillStyle = col; A.fillRect(0, 0, W, H); Hc.fillStyle = grey(0.6); Hc.fillRect(0, 0, W, H); O.fillStyle = 'rgb(0,235,0)'; O.fillRect(0, 0, W, H);
  A.save(); A.scale(W / H, 1); softNoise(A, H, 90, 0.05); softNoise(A, H, 24, 0.035); A.restore(); speckle(A, W, 2600, 0.035, 2);
  Hc.save(); Hc.scale(W / H, 1); softNoise(Hc, H, 12, 0.06); Hc.restore();
}
function buildFacadeLibrary() {
  if (city.tex.upper) return;
  const BAY = 2.7, FL = 3.3, GF = 4.0, SH = ['#8794a3', '#8c9c86', '#7b6150', '#c9c6ba'];
  softNoise.seed = 77;
  { // upper storeys: four bays, one floor
    const P = facadePainter(2048, 512, BAY * 4, FL); wallBase(P, BAY * 4, FL, '#f1ece2');
    P.R(0, 0, BAY * 4, 0.1, '#f8f5ee', 0.8, 0.8); P.R(0, 0.1, BAY * 4, 0.025, '#b9b2a4', 0.5);                       // string course at floor level
    for (let i = 0; i < 4; i++) {
      const xc = (i + 0.5) * BAY, w = 1.05, rail = i === 3 || i === 0, y = rail ? 0.2 : 0.62, hh = rail ? 2.5 : 2.08;
      const g = P.A.createLinearGradient(0, P.H - y * P.sy, 0, P.H); g.addColorStop(0, 'rgba(70,60,48,0.16)'); g.addColorStop(1, 'rgba(70,60,48,0)');    // rain streaks under the sill
      P.A.fillStyle = g; P.A.fillRect((xc - w / 2 - 0.05) * P.sx, P.H - y * P.sy, (w + 0.1) * P.sx, y * P.sy);
      paintWindow(P, xc - w / 2, y, w, hh, { shutter: SH[i], closed: i === 1, curtain: i === 2, rail });
    }
    city.tex.upper = P.done(2.6);
  }
  { // street level: door, two shops, a roller shutter
    const P = facadePainter(2048, 512, BAY * 4, GF); wallBase(P, BAY * 4, GF, '#e9e2d4');
    for (let y = 0.5; y < 3.6; y += 0.42) { P.R(0, y, BAY * 4, 0.02, '#aaa294', 0.3); P.R(0, y + 0.02, BAY * 4, 0.012, '#f6f2ea', 0.7); }   // rusticated joints
    P.R(0, 0, BAY * 4, 0.5, '#a39d92', 0.72, 0.75); P.R(0, 3.72, BAY * 4, 0.28, '#f6f3ec', 0.9, 0.8); P.R(0, 3.68, BAY * 4, 0.04, '#aaa294', 0.45);
    // door with a glazed transom
    { const x = BAY * 0.5 - 0.7, w = 1.4; P.R(x - 0.14, 0, w + 0.28, 3.2, '#f4f0e8', 0.78, 0.8); P.R(x, 0, w, 2.45, '#3a4d43', 0.5, 0.45);
      for (const dx of [0.06, w / 2 + 0.03]) { P.R(x + dx, 0.12, w / 2 - 0.09, 0.9, '#32433a', 0.42); P.R(x + dx, 1.12, w / 2 - 0.09, 1.2, '#32433a', 0.42); }
      P.R(x + w / 2 - 0.012, 0, 0.024, 2.45, '#25322b', 0.36); P.R(x + w / 2 + 0.06, 1.05, 0.03, 0.14, '#c9a646', 0.7, 0.3);
      P.grad(x, 2.5, w, 0.6, '#33414d', '#1a2028'); P.R(x, 2.5, w, 0.6, null, 0.25, 0.06); for (let bx = x + 0.14; bx < x + w; bx += 0.14) P.R(bx, 2.5, 0.016, 0.6, '#1b1d20', 0.5, 0.4); }
    // shops
    for (const [i, sign, frame] of [[1, '#9c3b2b', '#22262a'], [2, '#2d5a66', '#3b3530']]) {
      const x = BAY * i + 0.2, w = BAY - 0.4; P.R(x, 0.02, w, 3.5, frame, 0.5, 0.4);
      P.grad(x + 0.07, 0.4, w - 0.14, 2.35, '#4a4238', '#16181b'); P.R(x + 0.07, 0.4, w - 0.14, 2.35, null, 0.22, 0.05);
      for (let k = 0; k < 7; k++) { P.A.fillStyle = `rgba(${150 + Math.random() * 90},${120 + Math.random() * 80},${80 + Math.random() * 70},${0.1 + Math.random() * 0.16})`; P.A.fillRect((x + 0.15 + Math.random() * (w - 0.6)) * P.sx, P.H - (0.5 + Math.random() * 1.2) * P.sy, (0.2 + Math.random() * 0.4) * P.sx, (0.25 + Math.random() * 0.5) * P.sy); }
      P.A.save(); P.A.globalAlpha = 0.09; P.A.fillStyle = '#d6e6f4'; P.A.fillRect((x + 0.3) * P.sx, P.H - 2.75 * P.sy, 0.5 * P.sx, 2.35 * P.sy); P.A.restore();
      P.R(x + w * (i === 1 ? 0.62 : 0.36), 0.4, 0.05, 2.35, frame, 0.5, 0.4); P.R(x, 2.85, w, 0.62, sign, 0.6, 0.55);
      for (let k = 0, tx = x + 0.3; k < 7 && tx < x + w - 0.4; k++) { const tw = 0.1 + Math.random() * 0.2; P.R(tx, 3.04, tw, 0.24, 'rgba(255,248,232,0.92)', 0.66); tx += tw + 0.06; }
    }
    // roller shutter
    { const x = BAY * 3 + 0.3, w = BAY - 0.6; P.R(x - 0.1, 0, w + 0.2, 3.1, '#f1ede4', 0.76, 0.8); P.R(x, 0.02, w, 2.9, '#8d9196', 0.5, 0.35);
      for (let y = 0.05; y < 2.9; y += 0.085) { P.R(x, y, w, 0.03, '#6f7378', 0.38); P.R(x, y + 0.03, w, 0.02, '#a6aaae', 0.58); }
      P.A.save(); P.A.lineWidth = 3; P.A.lineCap = 'round'; for (const c of ['rgba(30,60,140,0.5)', 'rgba(20,20,20,0.45)', 'rgba(170,40,60,0.4)']) { P.A.strokeStyle = c; P.A.beginPath(); let px = (x + 0.2 + Math.random() * 0.8) * P.sx, py = P.H - (0.7 + Math.random() * 1.2) * P.sy; P.A.moveTo(px, py); for (let k = 0; k < 5; k++) { px += rand(8, 34); py += rand(-30, 30); P.A.quadraticCurveTo(px - rand(0, 26), py + rand(-26, 26), px, py); } P.A.stroke(); } P.A.restore(); }
    city.tex.street = P.done(2.6);
  }
  { // blind walls and bands
    const P = facadePainter(512, 512, 4, 4); wallBase(P, 4, 4, '#ece6d9');
    for (let k = 0; k < 22; k++) { const x = Math.random() * 512, g = P.A.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(80,70,58,0.12)'); g.addColorStop(1, 'rgba(80,70,58,0)'); P.A.fillStyle = g; P.A.fillRect(x, 0, rand(3, 14), rand(120, 512)); }
    city.tex.blind = P.done(1.6);
  }
  { // dressed stone, for forts and towers: courses 45 cm high, joints broken from one course to the next, a few darker and paler blocks
    const P = facadePainter(512, 512, 4, 4); wallBase(P, 4, 4, '#e9dcc4');
    for (let r = 0; r < 9; r++) { const y = r * 4 / 9, off = (r % 2) * 0.42 + Math.random() * 0.1; P.R(0, y, 4, 0.03, 'rgba(96,80,62,0.55)', 0.25, 0.95);
      for (let x = off; x < 4 + off; x += 0.7 + Math.random() * 0.35) { const xx = x % 4; P.R(xx, y, 0.028, 4 / 9, 'rgba(96,80,62,0.5)', 0.25, 0.95); if (Math.random() < 0.45) { const v = Math.random(); P.R(xx + 0.03, y + 0.03, Math.min(0.66, 4 - xx - 0.03), 4 / 9 - 0.03, v < 0.5 ? `rgba(120,96,70,${0.05 + v * 0.14})` : `rgba(255,246,226,${(v - 0.5) * 0.2})`); } } }
    city.tex.stone = P.done(1.4);
  }
  const mat = (t, extra = {}) => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 0, vertexColors: true, ...extra });
  city.mat = { upper: mat(city.tex.upper), street: mat(city.tex.street), blind: mat(city.tex.blind), stone: mat(city.tex.stone) };
  ambWindows(city.mat.upper, [4, 1], 0.1); ambWindows(city.mat.street, [4, 1], 0.6); ambWindows(city.mat.blind, null, 0.1);                 // at night a share of the windows is lit, bay by bay
}

/* ---- geometry */
/* The pack is drawn at 1:4. The world level puts the scanned office (1:1) in the street, so the city is built again at 1:1:
   positions stored in pack units are scaled, sizes given in metres are divided by the new S as everywhere else. */
function cityHead(head, S) {
  if (S === head.S) return head;
  const f = head.S / S, p2 = (q) => [q[0] * f, q[1] * f], g4 = (g) => [g[0] * f, g[1] * f, g[2] * f, g[3]];
  return { ...head, S, spawn: p2(head.spawn), air: head.air.map(g4), car: head.car.map(g4), roads: (head.roads || []).map((r) => ({ ...r, pts: r.pts.map(p2) })),
    kiosque: head.kiosque && { ...head.kiosque, x: head.kiosque.x * f, z: head.kiosque.z * f } };
}
function disposeCity() {
  city.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== city.sky?.material && !Object.values(city.mat || {}).includes(o.material)) [].concat(o.material).forEach((m) => m.dispose()); });
  city.group.clear(); city.built = false; city.kiosque = null; city.col = null; city.key = '';
}
/* Wall pieces inside a cut (a convex prism: polygon in plan, height range) are left out, visuals and collisions alike.
   Works on (t along the wall, height) rectangles, so the facade textures keep their coordinates around a hole. */
function cutRects(ax, az, bx, bz, y0, y1, cuts) {
  let rects = [[0, 1, y0, y1]];
  for (const c of cuts || []) {
    const out = [];
    for (const r of rects) {
      let t0 = 0, t1 = 1; const ex = bx - ax, ez = bz - az, P = c.poly;      // clip the segment against each edge of the convex polygon (counter-clockwise or not: sign from the centre)
      for (let i = 0; i < P.length && t0 < t1; i++) {
        const [px, pz] = P[i], [qx, qz] = P[(i + 1) % P.length], nx = qz - pz, nz = px - qx, sgn = Math.sign((c.cx - px) * nx + (c.cz - pz) * nz) || 1;
        const f0 = sgn * ((ax - px) * nx + (az - pz) * nz), de = sgn * (ex * nx + ez * nz);
        if (Math.abs(de) < 1e-9) { if (f0 < 0) t1 = -1; continue; }
        const t = -f0 / de; if (de > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      }
      const a = Math.max(r[0], t0), b = Math.min(r[1], t1), lo = Math.max(r[2], c.y0), hi = Math.min(r[3], c.y1);
      if (a >= b || lo >= hi) { out.push(r); continue; }
      if (a > r[0]) out.push([r[0], a, r[2], r[3]]); if (b < r[1]) out.push([b, r[1], r[2], r[3]]);
      if (lo > r[2]) out.push([a, b, r[2], lo]); if (hi < r[3]) out.push([a, b, hi, r[3]]);
    }
    rects = out;
  }
  return rects;
}
/* One mesh for a whole city is never culled: every roof is drawn twice a frame (picture and shadow) wherever the drone looks.
   Cut by district, the camera and the sun's shadow box only pay for what they see. */
function addTiled(G, geo, mat, cast, recv, T, hg, add = true) {
  const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null, nTri = (idx ? idx.length : pos.length / 3) / 3, tid = new Uint16Array(nTri), cnt = new Uint32Array(T * T), w = 2 * hg / T;
  const vx = (t, j) => idx ? idx[t * 3 + j] : t * 3 + j;
  for (let t = 0; t < nTri; t++) { const a = vx(t, 0) * 3, b = vx(t, 1) * 3, c = vx(t, 2) * 3, tx = clamp(Math.floor(((pos[a] + pos[b] + pos[c]) / 3 + hg) / w), 0, T - 1), tz = clamp(Math.floor(((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 + hg) / w), 0, T - 1); tid[t] = tz * T + tx; cnt[tid[t]]++; }
  const start = new Uint32Array(T * T + 1); for (let i = 0; i < T * T; i++) start[i + 1] = start[i] + cnt[i]; const fill = start.slice(0, T * T), order = new Uint32Array(nTri); for (let t = 0; t < nTri; t++) order[fill[tid[t]]++] = t;
  const names = Object.keys(geo.attributes), nv = pos.length / 3, remap = new Int32Array(nv), stamp = new Uint16Array(nv), out = new Array(T * T).fill(null);
  for (let i = 0; i < T * T; i++) { if (!cnt[i]) continue;
    const vl = [], ni = new Uint32Array(cnt[i] * 3); let k = 0;
    for (let q = start[i]; q < start[i + 1]; q++) for (let j = 0; j < 3; j++) { const v = vx(order[q], j); if (stamp[v] !== i + 1) { stamp[v] = i + 1; remap[v] = vl.length; vl.push(v); } ni[k++] = remap[v]; }
    const g = new THREE.BufferGeometry();
    for (const nm of names) { const A = geo.attributes[nm], n = A.itemSize, src = A.array, arr = new Float32Array(vl.length * n); for (let a = 0; a < vl.length; a++) for (let c = 0; c < n; c++) arr[a * n + c] = src[vl[a] * n + c]; g.setAttribute(nm, new THREE.BufferAttribute(arr, n)); }
    g.setIndex(new THREE.BufferAttribute(vl.length > 65535 ? ni : new Uint16Array(ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = recv; if (add) G.add(m); out[i] = m;
  }
  geo.dispose(); return out;
}
/* Districts far from the drone are drawn from a light copy (flat roof caps, coarse ground): the fine one comes back within `dist`. */
function addLod(G, fine, coarse, T, hg, dist) {
  const w = 2 * hg / T;
  for (let i = 0; i < T * T; i++) { const a = fine[i], b = coarse[i]; if (!a && !b) continue;
    if (!a || !b) { G.add(a || b); continue; }
    const lod = new THREE.LOD(), cx = -hg + (i % T + 0.5) * w, cz = -hg + (Math.floor(i / T) + 0.5) * w, cy = a.geometry.boundingSphere.center.y;
    lod.position.set(cx, cy, cz); a.position.set(-cx, -cy, -cz); b.position.set(-cx, -cy, -cz); lod.addLevel(a, 0); lod.addLevel(b, dist + w * 0.71, 0.08); G.add(lod); }
}
function buildCity(D, opt = {}) {
  amb.night.length = 0;
  const Hd = cityHead(D.head, opt.S || D.head.S), S = Hd.S, n = Hd.n, cg = Hd.cs / S, hg = Hd.half / S, G = city.group, z0 = Hd.zmin - Hd.alt0, cuts = opt.cuts || null;
  if (city.built) disposeCity();
  buildFacadeLibrary(); const CU = Hd.cu || 100, CM = Hd.cs / 0.5, TILES = Math.max(3, Math.round(2 * Hd.half / 180)), BT = Math.max(3, Math.round(2 * Hd.half / 420)), LODD = 300 / S;      // TILES: 180 m tiles for trees and street furniture; BT: 420 m tiles for ground, walls and roofs (a draw call costs the processor more than a few thousand triangles cost the graphics card)      // footprint units to the metre; cell size against the 50 cm the roof rules were written for
  const kq = Hd.kiosque ? Hd.kiosque.i : -1, ids = D.ids.slice(), LM = Hd.landmarks || {}, om = LM.ombriere ? LM.ombriere.i : -1, ghost = new Set([...(LM.ndg ? LM.ndg.hide : []), ...(LM.hide || [])]), gone = new Set([kq, om, ...(LM.open || [])]); gone.delete(-1); let mute = false;
  for (let i = 0; i < n * n; i++) if (ids[i] && gone.has(ids[i] - 1)) ids[i] = 0;   // the kiosk is replaced, see below
  const gnd = new Float32Array(n * n), roof = new Float32Array(n * n).fill(-1e9);
  for (let i = 0; i < n * n; i++) gnd[i] = (z0 + D.dtm[i] / 100) / S;
  if (opt.flatten) { const F = opt.flatten, xs = F.poly.map((p) => p[0]), zs = F.poly.map((p) => p[1]);   // under the scanned office the ground steps down out of sight
    const c0 = Math.max(0, Math.floor((Math.min(...xs) + hg) / cg) - 1), c1 = Math.min(n - 1, Math.ceil((Math.max(...xs) + hg) / cg) + 1), r0 = Math.max(0, Math.floor((Math.min(...zs) + hg) / cg) - 1), r1 = Math.min(n - 1, Math.ceil((Math.max(...zs) + hg) / cg) + 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inPoly(F.poly, -hg + (c + 0.5) * cg, -hg + (r + 0.5) * cg)) gnd[r * n + c] = Math.min(gnd[r * n + c], F.y); }
  const X = (c) => -hg + (c + 0.5) * cg, uvOf = (x) => (x + hg) / (2 * hg);
  const groundAt = (x, z) => {
    const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c;
    return (gnd[i] * (1 - a) + gnd[i + 1] * a) * (1 - b) + (gnd[i + n] * (1 - a) + gnd[i + n + 1] * a) * b;
  };
  const AR = archPrepare(Hd, gnd, n, cg, hg, S, z0, groundAt);                      // a viaduct to open: its fill leaves the grid here, before anything is built on it
  // ---- buildings: rings in game axes, bounding boxes on the grid
  const Bs = []; let ci = 0, fi = 0;
  for (const [eave, base, floors, usage, lens] of Hd.buildings) {
    const rings = lens.map((len) => { const r = []; for (let k = 0; k < len; k++, ci += 2) r.push([D.coords[ci] / CU / S, -D.coords[ci + 1] / CU / S, D.flags[fi++]]); return r; });
    Bs.push({ eave: eave / S, base: base / S, floors, usage, rings, r0: n, r1: -1, c0: n, c1: -1 });
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const id = ids[r * n + c]; if (!id) continue; const b = Bs[id - 1]; if (r < b.r0) b.r0 = r; if (r > b.r1) b.r1 = r; if (c < b.c0) b.c0 = c; if (c > b.c1) b.c1 = c; }
  // roof heights: the surface model inside each footprint, never far below the eave (unmapped courtyards become terraces)
  for (let i = 0; i < n * n; i++) if (ids[i]) { const b = Bs[ids[i] - 1]; roof[i] = clamp((z0 + D.dsm[i] / 100) / S, b.eave - 1.5 / S, b.eave + 5 / S); }
  { // distance to the edge of the footprint, in cells: a roof may only rise so fast from its eave (the photo would smear down a cliff otherwise)
    const dist = new Uint8Array(n * n).fill(255); let front = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; if (r === 0 || c === 0 || r === n - 1 || c === n - 1 || ids[i - 1] !== id || ids[i + 1] !== id || ids[i - n] !== id || ids[i + n] !== id) { dist[i] = 1; front.push(i); } }
    for (let d = 2; d <= 6 && front.length; d++) { const next = []; for (const i of front) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && ids[j] === ids[i] && dist[j] === 255) { dist[j] = d; next.push(j); } front = next; }
    for (let i = 0; i < n * n; i++) if (ids[i] && dist[i] <= 6) { const e = Bs[ids[i] - 1].eave; roof[i] = clamp(roof[i], e - dist[i] * 0.5 * CM / S, e + (dist[i] - 0.5) * 0.45 * CM / S); }
    const med = roof.slice(), w9 = new Float32Array(9);                                             // chimneys and aerials come out as needles at 50 cm: a median takes them off
    for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; let k = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const j = i + dr * n + dc; w9[k++] = ids[j] === id ? med[j] : med[i]; } w9.sort(); roof[i] = w9[4]; }
  }
  { const tmp = roof.slice();                                                                     // light smoothing inside a roof: LiDAR noise would shade as bumps
    for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; let s = tmp[i] * 4, w = 4; for (const j of [i - 1, i + 1, i - n, i + n]) if (ids[j] === id) { s += tmp[j]; w++; } roof[i] = s / w; } }
  { /* Clean roofs. The LiDAR at this grain gives lumps where Marseille has plain tiled slopes, so each roof is redrawn the way the town builds
       them: it rises from the outer edge of the block at the pitch the LiDAR measures for that building, up to the ridge height it measures,
       and stays flat where the building is flat. Rows of houses share one long ridge; the photo and the tile grain do the rest. */
    const dd = new Float32Array(n * n), BIG = 1e6; for (let i = 0; i < n * n; i++) dd[i] = ids[i] ? BIG : 0;
    for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) { const i = r * n + c; if (!dd[i]) continue; dd[i] = Math.min(dd[i], dd[i - 1] + 1, dd[i - n] + 1, dd[i - n - 1] + 1.414, dd[i - n + 1] + 1.414); }
    for (let r = n - 2; r > 0; r--) for (let c = n - 2; c > 0; c--) { const i = r * n + c; if (!dd[i]) continue; dd[i] = Math.min(dd[i], dd[i + 1] + 1, dd[i + n] + 1, dd[i + n + 1] + 1.414, dd[i + n - 1] + 1.414); }
    const rise = Bs.map(() => []), pitch = Bs.map(() => []);
    for (let i = 0; i < n * n; i++) { const id = ids[i]; if (!id || dd[i] >= BIG) continue; const b = Bs[id - 1], v = (z0 + D.dsm[i] / 100) / S - b.eave; rise[id - 1].push(v); if (dd[i] >= 2 && v > 0.25 / S) pitch[id - 1].push(v / ((dd[i] - 0.5) * cg)); }
    const pct = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
    Bs.forEach((b, bi) => { const big = b.usage === 2, h = clamp(pct(rise[bi], big ? 0.8 : 0.7), 0, (big ? 9 : 3.6) / S), t = pitch[bi].length > 6 ? clamp(pct(pitch[bi], 0.5), 0.18, big ? 0.9 : 0.42) : 0.33; /* canal tiles do not hold on more than a gentle slope: what the LiDAR shows above that is a set-back storey, not a roof */ b.ridge = h < 0.7 / S ? 0 : h; b.pitch = t; b.flat = h < 0.7 / S ? clamp(pct(rise[bi], 0.5), 0, 1 / S) : 0; });
    for (let i = 0; i < n * n; i++) { const id = ids[i]; if (!id) continue; const b = Bs[id - 1]; roof[i] = b.eave + (b.ridge ? Math.min(Math.max(0, dd[i] - 0.6) * cg * b.pitch, b.ridge) : b.flat); }
  }

  // ---- ground: the terrain model at 1 m carrying the photo
  { const gs = LITE && n >= 1600 ? 4 : 2, m = Math.floor(n / gs), pos = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2), idx = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;      // light build of a large level: a 6 m mesh instead of 3 m
    // a district of a larger level keeps its ground inside its rectangles of real data (its neighbours cover the rest): rows next to an edge are moved onto it
    const trim = Hd.district ? [Hd.box, ...(Hd.boxes || [])].filter(Boolean) : null, step = cg * gs, snap = (v, es) => { for (const e of es) if (Math.abs(v - e) <= step * 0.5001) return e; return v; };
    const ex = trim ? trim.flatMap((b) => [b[0], b[2]]) : [], ez = trim ? trim.flatMap((b) => [b[1], b[3]]) : [], inData = (x, z) => !trim || trim.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) { const x = c === 0 ? -hg : c === m - 1 ? hg : snap(-hg + (c + 0.5) * cg * gs, ex), z = r === 0 ? -hg : r === m - 1 ? hg : snap(-hg + (r + 0.5) * cg * gs, ez), i = r * m + c; pos[i * 3] = x;      // the last rows reach the edge of the frame: a neighbouring district starts there
      pos[i * 3 + 1] = AR ? archMeshY(AR, x, z, groundAt(x, z)) : groundAt(x, z); pos[i * 3 + 2] = z; uv[i * 2] = uvOf(x); uv[i * 2 + 1] = uvOf(z); }
    for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const a = r * m + c; if (trim && !inData((pos[a * 3] + pos[(a + 1) * 3]) / 2, (pos[a * 3 + 2] + pos[(a + m) * 3 + 2]) / 2)) continue; idx[k++] = a; idx[k++] = a + m; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + m; idx[k++] = a + m + 1; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(trim ? idx.slice(0, k) : idx, 1)); geo.computeVertexNormals();
    const tar = surfaceMaterial('beton', 0x8f8f8f, 2 * hg * S, 2 * hg * S);                // fine grain under the photo, which is only 5 cm per texel at this scale
    const mat = new THREE.MeshStandardMaterial({ map: D.ortho, normalMap: tar.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.93, metalness: 0 });
    if (D.road) groundLayers(mat, D.road, 2 * Hd.half, D.paint);
    if (AR) archDeck(AR, G, mat, uvOf, D);
    const cs4 = gs === 4 ? 2 : 4, ci = []; for (let r = 0; r + cs4 < m; r += cs4) for (let c = 0; c + cs4 < m; c += cs4) { const a = r * m + c; ci.push(a, a + cs4 * m, a + cs4, a + cs4, a + cs4 * m, a + cs4 * m + cs4); }
    const far = new THREE.BufferGeometry(); for (const nm of ['position', 'uv', 'normal']) far.setAttribute(nm, geo.attributes[nm]); far.setIndex(trim ? geo.index : new THREE.BufferAttribute(new Uint32Array(ci), 1));
    const coarse = addTiled(G, far, mat, false, true, BT, hg, false); addLod(G, addTiled(G, geo, mat, false, true, BT, hg, false), coarse, BT, hg, LODD); }

  // ---- walls
  const W = { upper: { p: [], n: [], u: [], c: [] }, street: { p: [], n: [], u: [], c: [] }, blind: { p: [], n: [], u: [], c: [] }, stone: { p: [], n: [], u: [], c: [] } }, segs = [], col = new THREE.Color();
  const quad = (o, ax, az, bx, bz, y0, y1, nx, nz, u0, u1, v0, v1, k) => {
    if (mute) return;                                                      // a landmark with its own model: the walls still stop the drone, they are not drawn
    if (cuts) { const rs = cutRects(ax, az, bx, bz, y0, y1, cuts); if (rs.length !== 1 || rs[0][0] > 0 || rs[0][1] < 1 || rs[0][2] > y0 || rs[0][3] < y1) {
      for (const [ta, tb, ya, yb] of rs) { const fy = (y) => v0 + (v1 - v0) * (y - y0) / (y1 - y0 || 1); quadRaw(o, ax + (bx - ax) * ta, az + (bz - az) * ta, ax + (bx - ax) * tb, az + (bz - az) * tb, ya, yb, nx, nz, u0 + (u1 - u0) * ta, u0 + (u1 - u0) * tb, fy(ya), fy(yb), k); }
      return; } }
    quadRaw(o, ax, az, bx, bz, y0, y1, nx, nz, u0, u1, v0, v1, k);
  };
  const quadRaw = (o, ax, az, bx, bz, y0, y1, nx, nz, u0, u1, v0, v1, k) => {
    o.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    for (let i = 0; i < 6; i++) { o.n.push(nx, 0, nz); o.c.push(col.r * k, col.g * k, col.b * k); }
    o.u.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // photographed chunks, by edge: [t0, t1, bottom, page, u0, u1, vBottom, vTop]
  const photo = new Map(), PH = D.head.photo, Wp = D.photoTex.map(() => ({ p: [], n: [], u: [], c: [], u2: [] }));
  if (D.photo && PH) for (let i = 0; i < D.photo.length; i += 12) {
    const q = D.photo.subarray(i, i + 12), pg = q[7]; if (!D.photoTex[pg]) continue;
    const key = q[0] * 65536 + q[1] * 4096 + q[2], sz = PH.size, list = photo.get(key) || [];
    list.push([q[3], q[4], q[5] / S, pg, (q[8] + 0.5) / sz, (q[8] + q[10] - 0.5) / sz, (q[9] + q[11] - 0.5) / sz, (q[9] + 0.5) / sz]); photo.set(key, list);
  }
  let nPhoto = 0; city.photoMesh = []; if (D.photoHi) { for (const t of D.photoHi.values()) t.dispose(); D.photoHi.clear(); }
  Bs.forEach((b, bi) => {
    if (gone.has(bi)) return; mute = ghost.has(bi);
    col.set(CITY_PALETTE[(bi * 7 + (bi >> 3)) % CITY_PALETTE.length]); const tone = 0.9 + rnd() * 0.16; col.multiplyScalar(tone);
    const fort = b.usage === 3; if (fort) col.set(0xf0dcbc).multiplyScalar(0.94 + (tone - 0.9) * 0.6);          // forts, towers: bare stone, no windows
    b.rings.forEach((ring, ri) => { for (let i = 0; i < ring.length; i++) {
      const [ax, az, fl] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
      if (L < 1e-4 || (fl & 2)) continue;
      const nx = -ez / L, nz = ex / L, ga = groundAt(ax, az), gb = groundAt(bx, bz), gm = Math.max(ga, gb), y0 = Math.min(ga, gb) - 0.3, top = b.eave;
      if (top - y0 < 0.05) continue;
      if (cuts) for (const [ta, tb, ya, yb] of cutRects(ax, az, bx, bz, y0, top, cuts)) segs.push([ax + ex * ta, az + ez * ta, ax + ex * tb, az + ez * tb, ya, yb]);
      else segs.push([ax, az, bx, bz, y0, top]);
      const Lm = L * S, Hm = (top - gm) * S;
      if (fort) { quad(W.stone, ax, az, bx, bz, y0, top, nx, nz, 0, Lm / 4, y0 * S / 4, top * S / 4, 1); continue; }
      if ((fl & 1) || Lm < 1.7 || Hm < 2.6) { quad(W.blind, ax, az, bx, bz, y0, top, nx, nz, 0, Lm / 4, y0 * S / 4, top * S / 4, 0.96); continue; }
      const street = !!(fl & 4) && Hm > 6.5, corn = 0.45, gf = street ? Math.min(4.0, Hm * 0.45) : 0, est = Math.max(1, Math.round((Hm - gf - corn) / 3.25));
      const nf = b.floors && Math.abs(b.floors - (street ? 1 : 0) - est) <= 1 ? Math.max(1, b.floors - (street ? 1 : 0)) : est, u0 = Math.floor(rnd() * 4) / 4;
      // a stretch of the edge dressed from the library (the whole edge, or what the cameras did not see)
      const dress = (ta, tb) => {
        const x0 = ax + ex * ta, z0 = az + ez * ta, x1 = ax + ex * tb, z1 = az + ez * tb, Ls = Lm * (tb - ta), nb = Math.max(1, Math.round(Ls / 2.7));
        if (gm - y0 > 0.001) quad(W.blind, x0, z0, x1, z1, y0, gm, nx, nz, 0, Ls / 4, 0, (gm - y0) * S / 4, 0.8);
        if (street) quad(W.street, x0, z0, x1, z1, gm, gm + gf / S, nx, nz, u0, u0 + nb / 4, 0, 1, 1);
        quad(W.upper, x0, z0, x1, z1, gm + gf / S, top - corn / S, nx, nz, u0, u0 + nb / 4, 0, nf, 1);
        quad(W.blind, x0, z0, x1, z1, top - corn / S, top, nx, nz, 0, Ls / 4, 0.02, 0.02 + corn / 4, 1.06);              // cornice band
      };
      const shots = photo.get(bi * 65536 + ri * 4096 + i);
      if (!shots) { dress(0, 1); continue; }
      shots.sort((p, q) => p[0] - q[0]); let t = 0;
      for (const [ta, tb, yb, pg, ua, ub, vb, vt] of shots) {
        if (ta > t + 1e-4) dress(t, ta);
        const x0 = ax + ex * ta, z0 = az + ez * ta, x1 = ax + ex * tb, z1 = az + ez * tb;
        if (yb - y0 > 0.001) quad(W.blind, x0, z0, x1, z1, y0, yb, nx, nz, 0, Lm * (tb - ta) / 4, 0, (yb - y0) * S / 4, 0.8);
        const o = Wp[pg], n0 = o.p.length / 3, ybb = Math.max(yb, y0);
        quad(o, x0, z0, x1, z1, ybb, top, nx, nz, ua, ub, vb, vt, 1); t = tb; nPhoto++;
        for (let k = n0 * 3; k < o.p.length; k += 3) {                                // second UV set in metres, for the plaster grain: from the position along the edge and the height
          const tt = Math.abs(ex) > Math.abs(ez) ? (o.p[k] - ax) / ex : (o.p[k + 2] - az) / ez; o.u2.push(tt * Lm / 2.2, o.p[k + 1] * S / 2.2);
        }
      }
      if (t < 1 - 1e-4) dress(t, 1);
    } });
  });
  Wp.forEach((o, pg) => {
    if (!o.p.length) return; const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    geo.setAttribute('uv1', new THREE.Float32BufferAttribute(o.u2, 2));
    // the photo carries its own light and shade: part of it glows so that the shaded side of a street does not go black, and the
    // plaster grain of the library (second UV set, in metres) gives the sun something to catch when the drone is close
    const grain = city.tex.blind.normalMap.clone(); grain.userData = { own: true }; grain.channel = 1;                    // its own copy: let go with the district grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: D.photoTex[pg], roughness: 0.92, metalness: 0, color: 0xd8d8d8, emissive: 0xffffff, emissiveMap: D.photoTex[pg], emissiveIntensity: 0.22, normalMap: grain, normalScale: new THREE.Vector2(0.55, 0.55) });
    ambWindows(m, null, 0.16); addTiled(G, geo, m, true, true, BT, hg); city.photoMesh[pg] = { material: m };
  });
  city.photoQuads = nPhoto;
  // ramparts (head.walls: the line of each wall, its foot and its top): a battered stone wall on a sloping base, a parapet, a walk behind it.
  // The ground grid alone turns such a wall into a ramp of smeared photo; the wall stands in front of that ramp and hides it.
  if (Hd.walls) { mute = false; col.set(0xf4dcc0);
    const strip = (A, B, U, flip) => { const P = flip ? [B[0], A[0], A[1], B[1]] : [A[0], B[0], B[1], A[1]], T = flip ? [U[1], U[0], U[3], U[2]] : U;
      const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(N[0], N[1], N[2]) || 1, k = 0.9 + 0.1 * Math.abs(N[1] / l);
      for (const i of [0, 1, 2, 0, 2, 3]) { W.stone.p.push(P[i][0], P[i][1], P[i][2]); W.stone.n.push(N[0] / l, N[1] / l, N[2] / l); W.stone.c.push(col.r * k, col.g * k, col.b * k); W.stone.u.push(T[i][0], T[i][1]); } };
    for (const [closed, ...V0] of Hd.walls) {
      let V = V0.map(([x, z, b, t]) => ({ x: x / S, z: z / S, b: b / S, t: t / S })); if (AR && !closed) V = archWallCut(AR, V); const n = V.length, ns = closed ? n : n - 1; if (n < 2) continue;
      const sn = (i) => { const a = V[i], b = V[(i + 1) % n], ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez) || 1; return [-ez / L, ex / L, L]; };
      let vote = 0; for (let i = 0; i < ns; i++) { const a = V[i], b = V[(i + 1) % n], [nx, nz, L] = sn(i), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; vote += (groundAt(mx - nx * 4 / S, mz - nz * 4 / S) - groundAt(mx + nx * 4 / S, mz + nz * 4 / S)) * L; }
      if (vote < 0) V.reverse();                                            // from here on the low side is to the left of the line: the wall faces it
      const N = []; for (let i = 0; i < ns; i++) N.push(sn(i));
      let u = 0; const VV = V.map((v, i) => { const a = N[closed ? (i - 1 + ns) % ns : Math.max(0, i - 1)], b = N[closed ? i % ns : Math.min(ns - 1, i)]; let nx = a[0] + b[0], nz = a[1] + b[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        const m = 1 / Math.max(0.5, nx * b[0] + nz * b[1]), H = Math.max(0.5 / S, v.t - v.b), at = (d, y) => [v.x + nx * m * d / S, y, v.z + nz * m * d / S];
        const o = { walkIn: at(-4.2, v.t + 0.04 / S), walkOut: at(-0.5, v.t + 0.04 / S), parIn: at(-0.5, v.t + 1.0 / S), parOut: at(0.3, v.t + 1.0 / S), mid: at(0.3 + 0.08 * H * S, v.b + 0.35 * H), foot: at(3.3, v.b - 0.5 / S), t: v.t, b: v.b, H }; return o; });
      for (let i = 0; i < ns; i++) { const a = VV[i], b = VV[(i + 1) % n], L = N[i][2] * S, u0 = u / 4, u1 = (u + L) / 4; u += L; const hv = (p) => p[1] * S / 4; if (AR && AR.wallGone && AR.wallGone(V[i], V[(i + 1) % n])) continue;
        strip([a.foot, a.mid], [b.foot, b.mid], [[u0, hv(a.foot)], [u1, hv(b.foot)], [u1, hv(b.mid)], [u0, hv(a.mid)]]);
        strip([a.mid, a.parOut], [b.mid, b.parOut], [[u0, hv(a.mid)], [u1, hv(b.mid)], [u1, hv(b.parOut)], [u0, hv(a.parOut)]]);
        strip([a.parOut, a.parIn], [b.parOut, b.parIn], [[u0, 0], [u1, 0], [u1, 0.2], [u0, 0.2]]);
        strip([a.walkOut, a.parIn], [b.walkOut, b.parIn], [[u0, 0], [u1, 0], [u1, 0.25], [u0, 0.25]], true);
        strip([a.walkOut, a.walkIn], [b.walkOut, b.walkIn], [[u0, 0], [u1, 0], [u1, 0.92], [u0, 0.92]]);
      }
    }
    if (AR) archMasonry(AR, W.stone, col);
  }
  for (const k of ['upper', 'street', 'blind', 'stone']) {
    const o = W[k], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    addTiled(G, geo, city.mat[k], true, true, BT, hg);
  }

  // ---- roofs: grid cells of the surface model, their rim pulled onto the footprint so it meets the wall top
  { const P = [], U = [], I = [], near = (b, x, z, out) => {
      let bd = 1e9; for (const ring of b.rings) for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length], ex = c[0] - a[0], ez = c[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), qx = a[0] + ex * t, qz = a[1] + ez * t, d = (x - qx) ** 2 + (z - qz) ** 2; if (d < bd) { bd = d; out[0] = qx; out[1] = qz; } }
    }, q = [0, 0];
    const flat = LITE && n >= 1600;                                                 // light build: no modelled roofs, the caps below everywhere
    if (!flat) Bs.forEach((b, bi) => {
      if (b.r1 < 0 || ghost.has(bi)) return; const id = bi + 1, r0 = Math.max(0, b.r0 - 1), r1 = Math.min(n - 1, b.r1 + 1), c0 = Math.max(0, b.c0 - 1), c1 = Math.min(n - 1, b.c1 + 1), w = c1 - c0 + 1, map = new Int32Array(w * (r1 - r0 + 1)).fill(-1), inside = new Uint8Array(map.length);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const li = (r - r0) * w + (c - c0), gi = r * n + c;
        if (ids[gi] === id) { inside[li] = 1; map[li] = P.length / 3; const x = X(c), z = X(r); P.push(x, roof[gi], z); U.push(uvOf(x), uvOf(z)); continue; }
        let rim = false; for (let dr = -1; dr <= 1 && !rim; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n && ids[rr * n + cc] === id) { rim = true; break; } }
        if (!rim) continue;
        near(b, X(c), X(r), q); map[li] = P.length / 3; P.push(q[0], b.eave, q[1]); U.push(uvOf(q[0]), uvOf(q[1]));
      }
      for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
        const li = (r - r0) * w + (c - c0), a = map[li], bb = map[li + 1], cc = map[li + w], d = map[li + w + 1];
        if (a < 0 || bb < 0 || cc < 0 || d < 0 || !(inside[li] || inside[li + 1] || inside[li + w] || inside[li + w + 1])) continue;
        I.push(a, cc, bb, bb, cc, d);
      }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); geo.computeVertexNormals();
    const roofMat = new THREE.MeshStandardMaterial({ map: D.ortho, roughness: 0.88, metalness: 0 }); roofTiles(roofMat, 2 * Hd.half);
    // far districts: one flat cap per building at its eaves
    const P2 = [], U2 = [], I2 = [];
    Bs.forEach((b, bi) => { if (b.r1 < 0 || ghost.has(bi)) return; const con = b.rings[0].map((v) => new THREE.Vector2(v[0], v[1])), holes = b.rings.slice(1).map((r) => r.map((v) => new THREE.Vector2(v[0], v[1]))), base = P2.length / 3;
      let tri; try { tri = THREE.ShapeUtils.triangulateShape(con, holes); } catch (e) { return; }
      for (const v of [con, ...holes].flat()) { P2.push(v.x, b.eave + (b.ridge || 0) * 0.45 + 0.15 / S, v.y); U2.push(uvOf(v.x), uvOf(v.y)); } for (const t of tri) I2.push(base + t[0], base + t[2], base + t[1]); });
    const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); cap.setIndex(new THREE.BufferAttribute(new Uint32Array(I2), 1)); cap.computeVertexNormals();
    { const nrm = cap.attributes.normal; let up = 0; for (let i = 0; i < nrm.count; i += 97) up += nrm.getY(i); if (up < 0) { const ix = cap.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } cap.computeVertexNormals(); } }
    if (flat) addTiled(G, cap, roofMat, true, true, BT, hg, false); else addLod(G, addTiled(G, geo, roofMat, true, true, BT, hg, false), addTiled(G, cap, roofMat, true, true, BT, hg, false), BT, hg, LODD);
    city.stats = { roofVerts: P.length / 3, roofTris: I.length / 3, wallQuads: (W.upper.p.length + W.street.p.length + W.blind.p.length) / 18, buildings: Bs.length };
  }

  // ---- trees: where the LiDAR saw canopy, sized and tinted from the data
  const T = D.trees, nt = T.length / 8, spheres = [];
  // What a tile of trees or street furniture shows depends on how far it is: city.tiers lists each tiled object with the band of distances (metres)
  // in which it is drawn. A tree 600 m away is a 20-triangle crown, not 250 triangles of leaves, core and limbs; a parked car a kilometre off is not drawn at all.
  city.tiers = []; const tw2 = 2 * hg / TILES, tileAt = (x, z) => clamp(Math.floor((z + hg) / tw2), 0, TILES - 1) * TILES + clamp(Math.floor((x + hg) / tw2), 0, TILES - 1);
  const tier = (o, k, min, max) => { city.tiers.push({ o, x: -hg + (k % TILES + 0.5) * tw2, z: -hg + (((k / TILES) | 0) + 0.5) * tw2, r: tw2 * 0.71, min, max }); return o; };
  const byTile = (items) => { const m = new Map(); items.forEach((it, i) => { const k = tileAt(it[0], it[1]), L = m.get(k); if (L) L.push(i); else m.set(k, [i]); }); return m; };
  { // a crown is a dark core with leafy cards all round it: light comes through, the outline is ragged, and it costs a few dozen quads a tree
    if (!city.tex.leaves) { const c = newCanvas(256, 256), g = c.getContext('2d'); let sd = 5; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let i = 0; i < 520; i++) { const a = rn() * 6.283, r = Math.sqrt(rn()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, l = 4.5 + rn() * 5, v = rn();
        g.save(); g.translate(x, y); g.rotate(rn() * 6.283); g.fillStyle = `rgb(${165 + v * 75 | 0},${190 + v * 65 | 0},${125 + v * 55 | 0})`; g.beginPath(); g.ellipse(0, 0, l, l * 0.55, 0, 0, 6.283); g.fill();
        g.restore(); }
      city.tex.leaves = toTex(c, true); }
    const coreGeo = new THREE.IcosahedronGeometry(0.74, 1), cardGeo = new THREE.BufferGeometry(), P = [], N = [], U = [], C = [], NC = 44; let sd = 3; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const ax = new V3(), bx = new V3(), cen = new V3(), nn = new V3();
    for (let k = 0; k < NC; k++) {
      cen.set(rn() * 2 - 1, rn() * 2 - 1, rn() * 2 - 1).normalize().multiplyScalar(0.5 + rn() * 0.5); cen.y = cen.y * 0.9 + 0.05; const sz = 0.5 + rn() * 0.3;
      ax.set(rn() * 2 - 1, rn() * 2 - 1, rn() * 2 - 1).normalize(); bx.set(rn() * 2 - 1, rn() * 2 - 1, rn() * 2 - 1).cross(ax).normalize(); const sh = 0.5 + 0.5 * clamp(cen.y * 0.6 + 0.55, 0, 1);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = cen.clone().addScaledVector(ax, (u - 0.5) * 2 * sz).addScaledVector(bx, (v - 0.5) * 2 * sz); P.push(p.x, p.y, p.z); nn.copy(p).normalize(); N.push(nn.x, nn.y * 0.8 + 0.2, nn.z); U.push(u, v); C.push(sh, sh, sh); }
    }
    cardGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cardGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); cardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); cardGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const leafMat = new THREE.MeshStandardMaterial({ map: city.tex.leaves, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, metalness: 0 });
    ambSway(leafMat, 1); const coreMat = new THREE.MeshStandardMaterial({ roughness: 1 }); ambSway(coreMat, 0.55); const trunkGeo = new THREE.CylinderGeometry(0.45, 1, 1, 7), trunkMat = flat(0x5a5048, 0.95);
    // one set of instanced meshes per district, so that trees out of sight (and out of the shadow box) cost nothing
    const tileOf = new Uint16Array(nt), slot = new Uint32Array(nt), tcount = new Uint32Array(TILES * TILES), tw = 2 * hg / TILES;
    for (let i = 0; i < nt; i++) { const tx = clamp(Math.floor((T[i * 8] / S + hg) / tw), 0, TILES - 1), tz = clamp(Math.floor((-T[i * 8 + 1] / S + hg) / tw), 0, TILES - 1); tileOf[i] = tz * TILES + tx; slot[i] = tcount[tileOf[i]]++; }
    const farGeo = new THREE.IcosahedronGeometry(0.92, 0), farMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: false });
    const sets = Array.from(tcount, (c) => c ? { crowns: new THREE.InstancedMesh(cardGeo, leafMat, c), cores: new THREE.InstancedMesh(coreGeo, coreMat, c), trunks: new THREE.InstancedMesh(trunkGeo, trunkMat, c * 3) } : null);
    // the far crowns go by the large tiles (a draw call each): few objects for the thousands of trees one sees from the air
    const bw = 2 * hg / BT, bOf = (i) => clamp(Math.floor((-T[i * 8 + 1] / S + hg) / bw), 0, BT - 1) * BT + clamp(Math.floor((T[i * 8] / S + hg) / bw), 0, BT - 1), bcount = new Uint32Array(BT * BT), bslot = new Uint32Array(nt);
    for (let i = 0; i < nt; i++) bslot[i] = bcount[bOf(i)]++; const fars = Array.from(bcount, (c) => c ? new THREE.InstancedMesh(farGeo, farMat, c) : null);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new V3(), pp = new V3(), c3 = new THREE.Color(), up = new V3(0, 1, 0), dir = new V3();
    const wl = LM.water !== undefined ? (LM.water + 0.8) / S : -1e9, none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < nt; i++) {
      const x = T[i * 8] / S, z = -T[i * 8 + 1] / S, gy = groundAt(x, z), h = Math.max(3, T[i * 8 + 3]) / S, rad = T[i * 8 + 4] / S, ry = Math.max(h * 0.36, rad * 0.8), cy = gy + h - ry * 0.95;
      const { crowns, cores, trunks } = sets[tileOf[i]], si = slot[i], far = fars[bOf(i)], fi = bslot[i];
    const LC = Hd.landmarks && Hd.landmarks.models && Hd.landmarks.models.find((m) => m.type === 'longchamp');
      let wet = 0; if (wl > -1e8) for (let a = 0; a < 8; a++) if (groundAt(x + Math.cos(a * 0.7854) * 7.5, z + Math.sin(a * 0.7854) * 7.5) < wl) wet++;
      if (Hd.kiosque && Math.hypot(x - Hd.kiosque.x, z - Hd.kiosque.z) < 5.2 / S + rad * 0.7) wet = 9;
      if (Hd.name === 'Marseille BB' && Hd.half >= 1650 && Math.hypot(x - FEU.x / S, z + FEU.y / S) < (FEU.R + 6) / S + rad) wet = 9;
      if (LC && longchampWet(LC, x * S, z * S, rad * S)) wet = 9;                                                    // nor in the basins and the cascade of the Palais Longchamp      // nor next to the bonfire of La Plaine      // nor does a plane tree grow through the Kiosque
      if (wet >= 5) { crowns.setMatrixAt(si, none); cores.setMatrixAt(si, none); far.setMatrixAt(fi, none); for (let b = 0; b < 3; b++) trunks.setMatrixAt(si * 3 + b, none); continue; }      // what the laser took for a tree out in the harbour is a mast
      qq.setFromEuler(_e.set(0, rnd() * 6.28, 0)); const k = 1.12 + rnd() * 0.12; crowns.setMatrixAt(si, m4.compose(pp.set(x, cy, z), qq, sc.set(rad * k, ry * k, rad * k))); far.setMatrixAt(fi, m4); cores.setMatrixAt(si, m4.compose(pp.set(x, cy, z), qq, sc.set(rad, ry, rad)));
      c3.setRGB(T[i * 8 + 5], T[i * 8 + 6], T[i * 8 + 7], THREE.SRGBColorSpace).lerp(_treeGreen, 0.45).multiplyScalar(1.55 + rnd() * 0.3); crowns.setColorAt(si, c3); far.setColorAt(fi, c3.multiplyScalar(0.62)); cores.setColorAt(si, c3.multiplyScalar(0.3 / 0.62));
      const th = Math.max(0.05, cy - gy), tr = (0.16 + 0.03 * T[i * 8 + 4]) / S; trunks.setMatrixAt(si * 3, m4.compose(pp.set(x, gy + th / 2, z), qq, sc.set(tr, th, tr)));
      for (let b = 0; b < 2; b++) {                                          // two limbs forking into the crown
        const a = rnd() * 6.28, len = ry * 1.1; dir.set(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize(); qq.setFromUnitVectors(up, dir);
        trunks.setMatrixAt(si * 3 + 1 + b, m4.compose(pp.set(x, cy - ry * 0.75, z).addScaledVector(dir, len / 2), qq, sc.set(tr * 0.55, len, tr * 0.55)));
      }
      spheres.push([x, cy, z, Math.min(rad, ry) * 0.9]); segs.push([x, z, x, z, gy, cy, 0.3 / S]);
    }
    sets.forEach((st, k) => { if (!st) return; const { crowns, cores, trunks } = st; crowns.castShadow = cores.castShadow = trunks.castShadow = true; crowns.receiveShadow = cores.receiveShadow = true; for (const m of [crowns, cores, trunks]) { m.computeBoundingSphere(); m.computeBoundingBox(); } G.add(crowns, cores, trunks);
      tier(trunks, k, 0, 240); tier(crowns, k, 0, 480); tier(cores, k, 0, 480); });
    fars.forEach((far, k) => { if (!far) return; far.receiveShadow = true; far.computeBoundingSphere(); far.computeBoundingBox(); G.add(far);      // drawn from 200 m of its tile on: nearer trees keep it inside their leaves, like a second core, so nothing shows when a small tile changes hands
      city.tiers.push({ o: far, x: -hg + (k % BT + 0.5) * bw, z: -hg + (((k / BT) | 0) + 0.5) * bw, r: bw * 0.71, min: 200, max: 1e9 }); }); }

  // ---- street furniture from the road network: lamp posts and parked cars, kept clear of buildings, trees and the courses
  { const roads = Hd.roads || [], lamps = [], cars = [], cell = (x, z) => { const c = Math.floor((x + hg) / cg), r = Math.floor((z + hg) / cg); return c < 1 || r < 1 || c >= n - 1 || r >= n - 1 ? -1 : r * n + c; };
    const tsz = 8 / S, tcell = (x, z) => Math.floor((z + hg) / tsz + 8) * 4096 + Math.floor((x + hg) / tsz + 8), tgrid = new Map();                 // trees by 8 m cell: crowns are at most 5.5 m wide, so the neighbouring cells are enough
    for (let t = 0; t < nt; t++) { const k = tcell(T[t * 8] / S, -T[t * 8 + 1] / S), L = tgrid.get(k); if (L) L.push(t); else tgrid.set(k, [t]); }
    const clearAt = (x, z, rad) => { const k = Math.ceil(rad / cg); const i0 = cell(x, z); if (i0 < 0) return false; for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) { const i = i0 + dr * n + dc; if (i < 0 || i >= n * n || ids[i] || roof[i] > -1e8 && ids[i]) return false; } const tc = tcell(x, z); for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const L = tgrid.get(tc + dr * 4096 + dc); if (L) for (const t of L) if (Math.hypot(T[t * 8] / S - x, -T[t * 8 + 1] / S - z) < T[t * 8 + 4] / S + rad) return false; } return true; };
    const avoid = [...Hd.car.map((g) => [g[0], g[2]]), ...Hd.air.map((g) => [g[0], g[2]]), Hd.spawn], farFromCourse = (x, z, d) => avoid.every(([ax, az]) => Math.hypot(ax - x, az - z) > d);
    const pgrid = (sz) => { const m = new Map(), key = (x, z) => Math.floor(z / sz + 2048) * 4096 + Math.floor(x / sz + 2048); return { add(x, z) { const k = key(x, z), L = m.get(k); if (L) L.push(x, z); else m.set(k, [x, z]); },
      near(x, z, d) { const k = key(x, z); for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const L = m.get(k + dr * 4096 + dc); if (L) for (let i = 0; i < L.length; i += 2) if (Math.hypot(L[i] - x, L[i + 1] - z) < d) return true; } return false; } }; };      // points by cell, the cell at least as wide as the distances asked
    const endGrid = pgrid(9 / S), carGrid = pgrid(4.8 / S), lampGrid = pgrid(45 / S); for (const r of roads) { endGrid.add(r.pts[0][0], r.pts[0][1]); endGrid.add(r.pts[r.pts.length - 1][0], r.pts[r.pts.length - 1][1]); }
    const nearJunction = (x, z, d) => endGrid.near(x, z, d);
    roads.forEach((r, ri) => {
      const w = r.w / S; let acc = rnd() * 6, accCar = rnd() * 1.5;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1e-3) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
        for (let t = 0; t < L; t += 0.25) {
          const x = ax + ux * t, z = az + uz * t; acc -= 0.25; accCar -= 0.25;
          if (acc <= 0 && r.w >= 9 && !/^Marseille global/.test(Hd.name || '')) {      // the districts of Marseille global get the city's real lamps instead (29-lampes.js)                                              // lamp posts only along the avenues, far apart: in the old streets the lights hang on the walls
            acc = 70 / S; const side = (lamps.length % 2 ? 1 : -1), lx = x + nx * side * (w / 2 + 0.45 / S), lz = z + nz * side * (w / 2 + 0.45 / S);
            if (clearAt(lx, lz, 0.5 / S) && !lampGrid.near(lx, lz, 45 / S)) { lamps.push([lx, lz, -side * nx, -side * nz]); lampGrid.add(lx, lz); }
          }
          if (accCar <= 0 && r.w >= 5.5) {                                         // parked cars along both kerbs of the wider streets
            accCar = 5.6 / S;
            for (const side of [-1, 1]) {
              if (rnd() > (/^Marseille global/.test(Hd.name || '') ? 0.083 : 0.55)) continue; /* Marseille global keeps about one parked car in seven: the others now drive (31-trafic.js) */ const off = w / 2 - 1.05 / S, cx = x + nx * side * off, cz = z + nz * side * off;
              if (clearAt(cx, cz, 1.2 / S) && !nearJunction(cx, cz, 9 / S) && farFromCourse(cx, cz, 8.8 / S) && !carGrid.near(cx, cz, 4.8 / S)) { cars.push([cx, cz, Math.atan2(ux, uz), CAR_COLORS[(rnd() * CAR_COLORS.length) | 0]]); carGrid.add(cx, cz); }
            }
          }
        }
      }
    });
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new V3(), pp = new V3(), c3 = new THREE.Color();
    // lamp posts: dark green pole, arm and lantern, as on Marseille streets
    const poleMat = flat(0x1f2a24, 0.55, 0.6), lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc878, emissiveIntensity: 0.6, roughness: 0.3 }); amb.night.push({ mat: lanternMat, key: 'emissiveIntensity', day: 0.6, night: 9 });
    const H = 6.2 / S, poleGeo = new THREE.CylinderGeometry(0.05 / S, 0.09 / S, H, 8), armGeo = new THREE.BoxGeometry(0.06 / S, 0.06 / S, 1.1 / S), lanGeo = new THREE.CylinderGeometry(0.12 / S, 0.22 / S, 0.35 / S, 8);
    for (const [k, L] of byTile(lamps)) { const pole = new THREE.InstancedMesh(poleGeo, poleMat, L.length), arm = new THREE.InstancedMesh(armGeo, poleMat, L.length), lan = new THREE.InstancedMesh(lanGeo, lanternMat, L.length);
      L.forEach((li, i) => { const [x, z, dx, dz] = lamps[li], gy = groundAt(x, z), yaw = Math.atan2(dx, dz); qq.setFromEuler(_e.set(0, yaw, 0));
        pole.setMatrixAt(i, m4.compose(pp.set(x, gy + H / 2, z), qq, sc.set(1, 1, 1))); arm.setMatrixAt(i, m4.compose(pp.set(x + dx * 0.5 / S, gy + H - 0.1 / S, z + dz * 0.5 / S), qq, sc.set(1, 1, 1)));
        lan.setMatrixAt(i, m4.compose(pp.set(x + dx * 1.0 / S, gy + H - 0.3 / S, z + dz * 1.0 / S), qq, sc.set(1, 1, 1))); });
      pole.castShadow = arm.castShadow = true; for (const m of [pole, arm, lan]) { m.computeBoundingSphere(); G.add(m); } tier(pole, k, 0, 420); tier(arm, k, 0, 260); tier(lan, k, 0, 700); }
    lamps.forEach(([x, z]) => { const gy = groundAt(x, z); segs.push([x, z, x, z, gy, gy + H, 0.09 / S]); });
    // parked cars: body, glasshouse and wheels
    const bodyGeo = new RoundedBoxGeometry(1.75 / S, 0.75 / S, 4.1 / S, 2, 0.18 / S), bodyMat = new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.15 }), cabinGeo = new RoundedBoxGeometry(1.55 / S, 0.6 / S, 2.2 / S, 2, 0.2 / S), cabinMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2028, roughness: 0.08, metalness: 0.2, clearcoat: 1 }), wheelGeo = new THREE.CylinderGeometry(0.32 / S, 0.32 / S, 0.22 / S, 14), wheelMat = flat(0x141414, 0.8, 0);
    const VK = voitKit(1 / S, false);                                               // the real cars, when their files have come: near the camera the model, far from it the box
    const wq = new THREE.Quaternion();
    for (const [k, L] of byTile(cars)) { const body = new THREE.InstancedMesh(bodyGeo, bodyMat, L.length), cabin = new THREE.InstancedMesh(cabinGeo, cabinMat, L.length), wheel = new THREE.InstancedMesh(wheelGeo, wheelMat, L.length * 4);
      L.forEach((ci, i) => { const [x, z, yaw, col] = cars[ci], gy = groundAt(x, z); qq.setFromEuler(_e.set(0, yaw, 0)); c3.set(col);
        body.setMatrixAt(i, m4.compose(pp.set(x, gy + 0.62 / S, z), qq, sc.set(1, 1, 1))); body.setColorAt(i, c3);
        const bx = Math.sin(yaw), bz = Math.cos(yaw); cabin.setMatrixAt(i, m4.compose(pp.set(x - bx * 0.2 / S, gy + 1.22 / S, z - bz * 0.2 / S), qq, sc.set(1, 1, 1)));
        let w = 0; wq.setFromEuler(_e.set(0, yaw, Math.PI / 2)); for (const fr of [-1.35, 1.35]) for (const sdd of [-0.8, 0.8]) { wheel.setMatrixAt(i * 4 + w++, m4.compose(pp.set(x + bx * fr / S + bz * sdd / S, gy + 0.32 / S, z + bz * fr / S - bx * sdd / S), wq, sc.set(1, 1, 1))); } });
      body.castShadow = cabin.castShadow = body.receiveShadow = true; for (const m of [body, cabin, wheel]) { m.computeBoundingSphere(); G.add(m); }
      if (!VK) { tier(body, k, 0, 650); tier(cabin, k, 0, 420); tier(wheel, k, 0, 170); continue; }
      tier(body, k, voit.near, 650); tier(cabin, k, voit.near, 420); tier(wheel, k, 9e8, 9e9);
      VK.geos.forEach((geo, mi) => { const mine = L.filter((ci) => (ci * 7 + ((ci / 4) | 0)) % VK.geos.length === mi); if (!mine.length) return; const im = new THREE.InstancedMesh(geo, VK.mat, mine.length);
        mine.forEach((ci, i) => { const [x, z, yaw, col] = cars[ci]; im.setMatrixAt(i, m4.compose(pp.set(x, groundAt(x, z), z), qq.setFromEuler(_e.set(0, yaw + (ci % 2 ? Math.PI : 0), 0)), sc.set(1, 1, 1))); im.setColorAt(i, c3.setRGB(voitPaint(col), 0, 0)); });
        im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); G.add(im); tier(im, k, 0, voit.near); }); }
    cars.forEach(([x, z, yaw]) => { const gy = groundAt(x, z), bx = Math.sin(yaw), bz = Math.cos(yaw); segs.push([x - bx * 1.8 / S, z - bz * 1.8 / S, x + bx * 1.8 / S, z + bz * 1.8 / S, gy, gy + 1.5 / S, 0.82 / S]); });
    city.cars = cars.map(([x, z, yaw]) => [x, z, yaw, groundAt(x, z), -9]); city.carGrid = new Map(); city.cars.forEach((c, i) => { const k = Math.floor(c[1] / 1.2) * 8192 + Math.floor(c[0] / 1.2), L = city.carGrid.get(k); if (L) L.push(i); else city.carGrid.set(k, [i]); });   // for the scooter: cars to clear, cars to brush
    city.furniture = { lamps: lamps.length, cars: cars.length }; }

  if (Hd.kiosque) buildKiosque(Hd.kiosque, groundAt, segs, S);
  { const LMk = Hd.landmarks || {}, cs = [];                                 // gulls over the harbour and round the Bonne Mere; elsewhere, over the start
    if (LMk.ombriere) { const r = LMk.ombriere.ring, cx = r.reduce((q, v) => q + v[0], 0) / r.length / S, cz = r.reduce((q, v) => q + v[1], 0) / r.length / S; cs.push([cx - 260 / S, 38 / S, cz + 20 / S, 250 / S, 26]); }
    if (LMk.ndg) cs.push([LMk.ndg.x / S, (LMk.ndg.top - 8) / S, LMk.ndg.z / S, 90 / S, 9]);
    if (!cs.length) cs.push([Hd.spawn[0], 45 / S, Hd.spawn[1], 120 / S, 8]);
    amb.gulls = null; buildGulls(G, cs, S); }
  mute = false; buildLandmarks(D, G, groundAt, segs, spheres, S); buildMonuments(D, G, groundAt, segs, spheres, S); colinExtras(D, G, S, Bs, segs); buildStreetIndex(D, Hd);

  // ---- the city beyond: 2 km of surface model at 8 m, in the haze
  farTower(D, G, S);
  const wet = farSea(D, Hd.ctx);
  { const C = Hd.ctx, m = C.n, cc = C.cs / S, hh = C.half / S, zc = C.zmin - Hd.alt0, pos = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2), idx = [];
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) { const i = r * m + c, x = -hh + (c + 0.5) * cc, z = -hh + (r + 0.5) * cc; pos[i * 3] = x; pos[i * 3 + 1] = (wet.sea[i] ? Math.min(zc + D.ctx[i] / 10, FAR_SEA_DOWN - Hd.alt0) : zc + D.ctx[i] / 10) / S; pos[i * 3 + 2] = z; uv[i * 2] = (x + hh) / (2 * hh); uv[i * 2 + 1] = (z + hh) / (2 * hh); }
    for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const a = r * m + c, x0 = pos[a * 3], z0b = pos[a * 3 + 2]; if (Math.max(Math.abs(x0), Math.abs(x0 + cc), Math.abs(z0b), Math.abs(z0b + cc)) <= hg || c < wet.box[0] || r < wet.box[1] || c + 1 >= wet.box[2] || r + 1 >= wet.box[3]) continue; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const far = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: D.ctxOrtho, roughness: 1, metalness: 0 })); far.position.y = -0.12; G.add(far);
    city.far = { mesh: far, m, cc, hg, box: wet.box }; }

  // ---- sky
  { const a = Hd.sun.az * DEG, e = Hd.sun.el * DEG; city.toSun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    city.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), ambSkyMaterial()); amb.sky = city.sky.material;
    city.sky.userData.noAO = true; city.sky.frustumCulled = false; city.sky.renderOrder = -10; G.add(city.sky);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(3900, 96), seaMaterial(wet.col, 3900, city.sky.material, seaLand(Hd, D.head.id, 3900, wet.box))); sea.rotation.x = -Math.PI / 2; sea.position.y = (-0.5 - Hd.alt0) / S; G.add(sea); city.sea = sea; }      // the open sea, built after the sky whose colours its rim takes

  // ---- collision data
  const CELL = 4 / S, gw = Math.ceil(2 * hg / CELL);
  const items = segs.map((s) => ({ t: 0, ax: s[0], az: s[1], bx: s[2], bz: s[3], y0: s[4], y1: s[5], r: s[6] || 0 }));
  for (const s of spheres) if (s[3] > 0) items.push({ t: 1, x: s[0], y: s[1], z: s[2], r: s[3] });
  // the items of each 4 m cell, as one list of indices and where each cell starts in it (two passes: count, then fill)
  const bOff = new Uint32Array(gw * gw + 1), span = (it, fn) => {
    const pad = 0.25 + (it.r || 0), x0 = it.t ? it.x - pad : Math.min(it.ax, it.bx) - pad, x1 = it.t ? it.x + pad : Math.max(it.ax, it.bx) + pad, z0b = it.t ? it.z - pad : Math.min(it.az, it.bz) - pad, z1 = it.t ? it.z + pad : Math.max(it.az, it.bz) + pad;
    for (let k = clamp(Math.floor((z0b + hg) / CELL), 0, gw - 1); k <= clamp(Math.floor((z1 + hg) / CELL), 0, gw - 1); k++) for (let j = clamp(Math.floor((x0 + hg) / CELL), 0, gw - 1); j <= clamp(Math.floor((x1 + hg) / CELL), 0, gw - 1); j++) fn(k * gw + j);
  };
  items.forEach((it) => span(it, (c) => { bOff[c + 1]++; })); for (let c = 0; c < gw * gw; c++) bOff[c + 1] += bOff[c];
  const bIdx = new Uint32Array(bOff[gw * gw]), bFill = bOff.slice(0, gw * gw); items.forEach((it, i) => span(it, (c) => { bIdx[bFill[c]++] = i; }));
  let gmin = 1e9; for (let i = 0; i < n * n; i++) if (gnd[i] < gmin) gmin = gnd[i];
  city.col = { n, cg, hg, gnd, roof, ids, groundAt, CELL, gw, bOff, bIdx, items, stamp: new Uint32Array(items.length), tick: 0, gmin, S, ceil: null, flr: null, arche: AR };
  city.built = true; city.key = opt.key || Hd.id + ':S' + S; landmarkCollision(D, city.col, S);
  // the working lists of this function would live as long as the ground function kept in city.col (same scope): several hundred megabytes of plain arrays. Emptied here.
  for (const k in W) for (const a in W[k]) W[k][a].length = 0; segs.length = 0; spheres.length = 0;
}
const _treeGreen = new THREE.Color(0x3d5a2c);
const CAR_COLORS = [0xe9e9e6, 0xd8d9db, 0x1c1d20, 0x5a5e64, 0x9aa0a6, 0x7a1d1d, 0x1f3b66, 0xb9b2a2, 0x2e4a3a, 0xc4c7cc];

/* ---- collision: terrain, wall rectangles, roofs, tree crowns */
function cityCell(x, z) { const C = city.col, c = Math.floor((x + C.hg) / C.cg), r = Math.floor((z + C.hg) / C.cg); return c < 0 || r < 0 || c >= C.n || r >= C.n ? -1 : r * C.n + c; }
/* World coordinates in, world coordinates out: the city may sit at an offset (world level), its grids stay in its own frame. */
function citySurf(x, z) { const C = city.col, o = city.off; x -= o.x; z -= o.z; const i = cityCell(x, z), g = C.groundAt(x, z), f = C.flr && i >= 0 ? C.flr[i] : NaN;
  return (f === f ? Math.max(g, f) : i >= 0 && C.ids[i] ? Math.max(g, C.roof[i]) : g) + o.y; }
function cityGround(x, z) {                                              // inside the scanned office (world level) the ground is its floor
  const C = city.col, lx = x - city.off.x, lz = z - city.off.z, g = C.groundAt(lx, lz);
  if (C.flr) { const i = cityCell(lx, lz), f = i >= 0 ? C.flr[i] : NaN; if (f === f) return Math.max(g, f) + city.off.y; }
  return g + city.off.y; }
function citySlope(x, z, out) { const C = city.col, e = C.cg; x -= city.off.x; z -= city.off.z; return out.set(C.groundAt(x - e, z) - C.groundAt(x + e, z), 2 * e, C.groundAt(x, z - e) - C.groundAt(x, z + e)).normalize(); }
const _cn = new V3();
function cityCollide(p, r, onHit) {
  const C = city.col, mark = ++C.tick, o = city.off; p.sub(o);
  const j0 = clamp(Math.floor((p.x - r + C.hg) / C.CELL), 0, C.gw - 1), j1 = clamp(Math.floor((p.x + r + C.hg) / C.CELL), 0, C.gw - 1), k0 = clamp(Math.floor((p.z - r + C.hg) / C.CELL), 0, C.gw - 1), k1 = clamp(Math.floor((p.z + r + C.hg) / C.CELL), 0, C.gw - 1);
  for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let q = C.bOff[k * C.gw + j], qe = C.bOff[k * C.gw + j + 1]; q < qe; q++) { const ii = C.bIdx[q];
    if (C.stamp[ii] === mark) continue; C.stamp[ii] = mark; const it = C.items[ii];
    let qx, qy, qz, rr = r + it.r;
    if (it.t) { qx = it.x; qy = it.y; qz = it.z; }
    else { const ex = it.bx - it.ax, ez = it.bz - it.az, l2 = ex * ex + ez * ez, t = l2 > 1e-9 ? clamp(((p.x - it.ax) * ex + (p.z - it.az) * ez) / l2, 0, 1) : 0; qx = it.ax + ex * t; qz = it.az + ez * t; qy = clamp(p.y, it.y0, it.y1); }
    const dx = p.x - qx, dy = p.y - qy, dz = p.z - qz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= rr * rr || d2 < 1e-12) continue;
    const d = Math.sqrt(d2); _cn.set(dx / d, dy / d, dz / d); p.addScaledVector(_cn, rr - d); onHit(_cn);
  }
  if (C.arche && archCollide(C.arche, p, r, onHit)) { p.add(o); return; }                  // the viaduct: its own vault, piers, floor and parapets
  const i = cityCell(p.x, p.z);
  if (i >= 0 && C.ids[i]) { const ry = C.roof[i]; if (p.y - r < ry && p.y > ry - 0.4) { p.y = ry + r; onHit(_cn.set(0, 1, 0)); } }
  else if (i >= 0 && C.ceil) {                                            // over the scanned office: its roof and its floor, both hard from above only
    const ry = C.ceil[i]; if (ry === ry && p.y - r < ry && p.y > ry - 0.05) { p.y = ry + r; onHit(_cn.set(0, 1, 0)); }
    const fy = C.flr[i]; if (fy === fy && p.y - r < fy && p.y > fy - 0.3) { p.y = fy + r; onHit(_cn.set(0, 1, 0)); } }
  const gy = C.groundAt(p.x, p.z);
  if (p.y - r < gy) { p.y = gy + r; p.add(o); onHit(citySlope(p.x, p.z, _cn)); return; }
  p.add(o);
}
function cityBlocked(x, y, z) { const A = city.col.arche; if (A) { const b = archBlocked(A, x - city.off.x, y - city.off.y, z - city.off.z); if (b !== null) return b; } return y < citySurf(x, z) + 0.03; }

/* ---- entering and leaving */
const OFFICE_SHADOW = { left: -8.5, right: 8.5, top: 5.5, bottom: -5.5, near: 2, far: 60, bias: -0.00025, normalBias: 0.02 };
function setShadowBox(o) { const s = lights.sun.shadow, c = s.camera; c.left = o.left; c.right = o.right; c.top = o.top; c.bottom = o.bottom; c.near = o.near; c.far = o.far; c.updateProjectionMatrix(); s.bias = o.bias; s.normalBias = o.normalBias; }
function citySun(x, y, z) {                                         // the shadow map follows the craft, in steps so its edges do not crawl
  const q = 0.5, t = lights.sun.target.position; t.set(Math.round(x / q) * q, Math.round(y / q) * q, Math.round(z / q) * q); lights.sun.position.copy(t).addScaledVector(city.toSun, 70);
}
function captureCityEnv(at) {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.1, 6000, rt);
  if (at) cam.position.copy(at); else { cam.position.copy(world.spawn.pos); cam.position.y += 3; }
  const hide = [world.gateGroup, drone.group, dog.root, ...(scan.mesh ? [scan.mesh] : [])], was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
  scene.environment = null; cam.update(renderer, scene);
  const env = pmrem.fromCubemap(rt.texture); rt.dispose(); if (city.env) city.env.dispose(); city.env = env;
  scene.environment = env.texture; scene.environmentIntensity = 0.55; hide.forEach((o, i) => { o.visible = was[i]; });
}
/* `first`: the district of the level to open on when it is not the first one (the start asked for lies there): only its pack is fetched,
   the first district follows like any neighbour, when the craft comes near it or the level's own start or course is wanted */
function cityTop(D) { let zmax = 0; for (let i = 0; i < D.dsm.length; i += 7) if (D.dsm[i] > zmax) zmax = D.dsm[i]; return Math.max(25, (D.head.zmin - D.head.alt0 + zmax / 100) / D.head.S + 8); }
async function enterCity(which = 'marseille', first = 0) {
  districtsLeave(); const d1 = first > 0 && DISTRICTS[which] && DISTRICTS[which][first] ? DISTRICTS[which][first] : null, D = await loadCityData(d1 ? d1.id : which);
  if (world.isScan) leaveScan();
  clearWorld(); recClear(); world.group.visible = false; world.isScan = false; world.city = true; world.name = D.head.name;
  if (city.key !== D.head.id + ':S' + D.head.S) buildCity(D);
  city.off.set(d1 ? d1.off[0] : 0, 0, d1 ? d1.off[1] : 0); city.group.position.copy(city.off); world.cityId = which;
  const C = city.col, lim = C.hg - 1.5, top = cityTop(D);                     // a hill with a basilica on it needs a higher ceiling
  const bx = D.head.box, x0 = bx ? Math.max(-lim, bx[0] + 1.5) : -lim, z0 = bx ? Math.max(-lim, bx[1] + 1.5) : -lim, x1 = bx ? Math.min(lim, bx[2] - 1.5) : lim, z1 = bx ? Math.min(lim, bx[3] - 1.5) : lim;   // the playable rectangle: where the square holds real data
  const ann = D.head.boxes || (D.head.box2 ? [D.head.box2] : []), east = ann.filter((b) => b[0] >= bx[2] - 1), west = ann.filter((b) => b[2] <= bx[0] + 1);   // annexes of real data against the east edge (Palais Longchamp) or the west one (MUCEM): walls close the corners left out
  const X1 = east.length ? Math.min(lim, Math.max(...east.map((b) => b[2])) - 1.5) : x1, X0 = west.length ? Math.max(-lim, Math.min(...west.map((b) => b[0])) + 1.5) : x0;
  world.bounds.min.set(X0, C.gmin - 0.5, z0); world.bounds.max.set(X1, top, z1);
  addCollider(X0 - 4, -50, z0 - 4, X1 + 4, top + 50, z0, true); addCollider(X0 - 4, -50, z1, X1 + 4, top + 50, z1 + 4, true);
  addCollider(X0 - 4, -50, z0, X0, top + 50, z1, true); addCollider(X1, -50, z0, X1 + 4, top + 50, z1, true); addCollider(X0 - 4, top, z0 - 4, X1 + 4, top + 4, z1 + 4, true);
  for (const [side, xa, xb] of [[east, x1 + 1.5, X1], [west, X0, x0 - 1.5]]) {                 // beside an annex, the strip along the main rectangle is closed wherever no annex opens it
    if (!side.length) continue; let z = z0;
    for (const b of side.slice().sort((p, q) => p[1] - q[1])) { if (b[1] + 1.5 > z) addCollider(xa, -50, z, xb, top + 50, b[1] + 1.5, true); z = Math.max(z, b[3] - 1.5); }
    if (z < z1) addCollider(xa, -50, z, xb, top + 50, z1, true);
  }
  world.groundAt = cityGround; world.surfAt = citySurf;
  city.group.visible = true; air.group.visible = false; dog.root.visible = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; camera.far = 12000; camera.updateProjectionMatrix();
  lights.windows.forEach((p) => { p.intensity = 0; }); lights.bounce.forEach((p) => { p.intensity = 0; }); lightsOn();
  setShadowBox({ left: -15, right: 15, top: 15, bottom: -15, near: 20, far: 130, bias: -0.0005, normalBias: 0.035 });
  const builtC = cityCoursesFor(which, D.head, C, city.off.x, city.off.z, !d1);
  world.courses = builtC.courses; world.courseSpawns = builtC.spawns;
  const list = isCar() ? world.courses.ground : world.courses.air, sp0 = isCar() ? builtC.spawns.ground : builtC.spawns.air;
  world.spawn.pos.copy(sp0.pos); world.spawn.yaw = sp0.yaw; world.bed.copy(world.spawn.pos);
  setGates(list);
  amb.envAt = null; amb.id = rollAmbiance(); amb.played = false; applyAmbiance();                                       // the hour and the weather: sun, sky, haze, reflections
  districtsEnter(which, d1 ? first : 0); departHome();
  // Pre-compile WebGL shader programs before takeoff so the first seconds of flight have zero shader stutter
  if (!IS_SOFTWARE_GL) { try { renderer.compile(scene, camera); } catch { /* ignore */ } }
}
/* which tiles of trees, cars and lamp posts are drawn, from where the camera is: checked five times a second, for the city and for every neighbour on show */
const tierClock = { t: 0 };
function updateTiers(dt) {
  if (!world.city || !city.col || (tierClock.t -= dt) > 0) return; tierClock.t = 0.2;
  const S = city.col.S, cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;
  const pass = (T, off) => { if (!T) return; for (const q of T) { const hgt = Math.max(0, cy - off.y) * S, d = Math.hypot(Math.max(0, Math.hypot(q.x + off.x - cx, q.z + off.z - cz) - q.r) * S, hgt * 0.5), was = q.o.visible, m = was ? 30 : 0; q.o.visible = d >= q.min - m && d < q.max + m; } };      // 30 m of slack either way: no flicker on a boundary
  pass(city.tiers, city.off); if (dist.list) for (const d of dist.list) if (d.state) pass(d.state.tiers, d.state.off);
}
function leaveCity() {
  if (!world.city) return;
  departLeave(); districtsLeave();
  if (world.monde) mondeSkinClear();
  world.city = false; world.monde = false; world.groundAt = null; world.surfAt = null; city.group.visible = false; dog.root.visible = true; air.group.visible = true;
  scene.fog = null; camera.far = 120; camera.updateProjectionMatrix(); ambianceOff();
  lights.sun.color.set(0xffc68c); lights.hemi.color.set(0x9db8ea); lights.hemi.groundColor.set(0x6a5a4c); setShadowBox(OFFICE_SHADOW);
}

/* ---- Le Kiosque, place Félix-Baret: in real life a tiny kiosk that sells chips. Here it is what it deserves to be. */
function friesTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f7f2e8' : '#d9221c'; g.fillRect(i * 64, 0, 64, 512); }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 1024, 24); g.fillRect(0, 488, 1024, 24);
  for (const x of [256, 768]) {
    g.save(); g.translate(x, 250); g.fillStyle = '#ffd23a'; g.beginPath(); g.ellipse(0, 0, 190, 120, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 10; g.strokeStyle = '#1a1a1a'; g.stroke();
    g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.font = '900 64px "Big Shoulders Display", Impact, sans-serif'; g.fillText('LE KIOSQUE', 0, -8); g.font = '700 38px Barlow, sans-serif'; g.fillText('frites · place Baret', 0, 52); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t;
}
function buildKiosque(K, groundAt, segs, S) {
  const g = new THREE.Group(), x = K.x, z = K.z, gy = groundAt(x, z), u = 1.9 / S;         // u = one real metre, times 1.9: it is a giant
  // the carton: a flared cup, red and white, with the name on both sides
  const cupH = 4.2 * u, cup = new THREE.Mesh(new THREE.CylinderGeometry(1.9 * u, 1.15 * u, cupH, 40, 1, true), new THREE.MeshStandardMaterial({ map: friesTexture(), roughness: 0.55, side: THREE.DoubleSide }));
  cup.position.y = cupH / 2; cup.castShadow = cup.receiveShadow = true; g.add(cup);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9 * u, 0.07 * u, 8, 48), flat(0xf7f2e8, 0.5, 0)); rim.rotation.x = Math.PI / 2; rim.position.y = cupH; g.add(rim);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15 * u, 1.15 * u, 0.1 * u, 32), flat(0xb81c17, 0.6, 0)); base.position.y = 0.05 * u; g.add(base);
  // the chips: 70 golden sticks, packed in the cup and fanning out, a few singed ones
  const n = 110, fries = new THREE.InstancedMesh(new RoundedBoxGeometry(0.36 * u, 1, 0.36 * u, 1, 0.05 * u), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, emissive: 0x3a2200, emissiveIntensity: 0.25 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399) % 6.283, r = Math.sqrt((i + 0.5) / n) * 1.55 * u, len = (3 + Math.random() * 3.2) * u, tilt = 0.08 + (r / (1.55 * u)) * 0.32 + Math.random() * 0.08;
    e.set(Math.cos(a) * tilt, Math.random() * 3, -Math.sin(a) * tilt, 'YXZ'); q.setFromEuler(e);
    m4.compose(new V3(Math.sin(a) * r, cupH - 1.4 * u + len / 2, Math.cos(a) * r), q, new V3(1, len, 1)); fries.setMatrixAt(i, m4);
    c.setHSL(0.11 + Math.random() * 0.02, 0.85, Math.random() < 0.12 ? 0.42 : 0.6 + Math.random() * 0.08); fries.setColorAt(i, c);
  }
  fries.castShadow = true; g.add(fries);
  // a dollop of ketchup sliding off the top, and a little flag
  const ket = new THREE.Mesh(new THREE.SphereGeometry(0.75 * u, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xb3120c, roughness: 0.12, clearcoat: 1 })); ket.scale.set(1.2, 0.55, 1); ket.position.set(0.4 * u, cupH + 2.2 * u, 0.2 * u); g.add(ket);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * u, 0.03 * u, 2.4 * u, 6), flat(0xdedede, 0.4, 0.6)); pole.position.set(-0.5 * u, cupH + 3.6 * u, -0.3 * u); g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1 * u, 0.7 * u), new THREE.MeshStandardMaterial({ color: 0xffd23a, side: THREE.DoubleSide, roughness: 0.6 })); flag.position.set(0.05 * u, cupH + 4.4 * u, -0.3 * u); g.add(flag);
  g.position.set(x, gy, z); city.group.add(g);
  segs.push([x, z, x, z, gy, gy + cupH + 3 * u, 1.75 * u]);
  city.kiosque = { g, x, z, y: gy, top: gy + cupH + 3 * u, R: 5.2 / S, fries, flag, n, eaten: 0, regrow: 0, seen: false, spin: 0 };
}
function animateKiosque(dt) {
  const k = city.kiosque; if (!k || !world.city) return;
  k.spin += dt; k.g.rotation.y = k.spin * 0.25;                                             // a rotating sign, as any self-respecting landmark
  k.flag.rotation.y = Math.sin(k.spin * 3) * 0.35;
  if (k.regrow > 0) { k.regrow -= dt; if (k.regrow <= 0) { k.fries.visible = true; if (game.state === 'play') toast('Le Kiosque a refait des frites'); } }
  if (!k.seen && game.state === 'play' && Math.hypot(drone.pos.x - city.off.x - k.x, drone.pos.z - city.off.z - k.z) < 7 * k.R / 1.3) { k.seen = true; showBanner('Le Kiosque', 'Place Félix-Baret · frites depuis toujours', 2.2); }
}

/* === 08-place.js === */
/* ------------------------------------------------------------------ placing a second scan by hand
   Automatic matching of two phone scans is unreliable in a place made of white walls. Here the player lays the new
   scan over the current level on a plan view; the result is shown in 3D at once, collisions included, and written
   out as a small text block (one matrix per added scan) from which the merged file can be built. */
const place = { on: false, piece: null, yaw: 0, tx: 0, tz: 0, zoom: 60, cx: 0, cz: 0, drag: null, base: null, pieces: [] };
async function readSplats(file) {
  if (!scan.SPARK) { scan.SPARK = await import(SPARK_URL); scan.spark = new scan.SPARK.SparkRenderer({ renderer }); scene.add(scan.spark); }
  const mesh = new scan.SPARK.SplatMesh({ fileBytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name }); await mesh.initialized;
  let total = 0; mesh.forEachSplat(() => { total++; }); if (!total) throw new Error('aucun point lisible dans ce fichier');
  const stride = Math.max(1, Math.ceil(total / 1.5e6)), cap = Math.ceil(total / stride), pts = new Float32Array(cap * 3), cols = new Uint8Array(cap * 3), ext = new Float32Array(cap * 6), alp = new Uint8Array(cap); let n = 0;
  mesh.forEachSplat((i, c, sc, q, opacity, color) => {
    if (i % stride || opacity < 0.2 || n >= cap || Math.max(sc.x, sc.y, sc.z) > 0.6) return;
    pts[n * 3] = c.x; pts[n * 3 + 1] = c.y; pts[n * 3 + 2] = c.z; alp[n] = clamp(opacity, 0, 1) * 255;
    cols[n * 3] = clamp(color.r, 0, 1) * 255; cols[n * 3 + 1] = clamp(color.g, 0, 1) * 255; cols[n * 3 + 2] = clamp(color.b, 0, 1) * 255;
    const x = q.x, y = q.y, z = q.z, w = q.w, col = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
    const sg = [sc.x, sc.y, sc.z], lo = sg[0] <= sg[1] && sg[0] <= sg[2] ? 0 : sg[1] <= sg[2] ? 1 : 2, a1 = (lo + 1) % 3, a2 = (lo + 2) % 3, o = n * 6;
    for (let k = 0; k < 3; k++) { ext[o + k] = col[a1][k] * sg[a1]; ext[o + 3 + k] = col[a2][k] * sg[a2]; }
    n++;
  });
  if (n < 500) throw new Error('trop peu de points opaques dans ce scan');
  return { mesh, name: file.name, pts, cols, ext, alp, n };
}
/* Points between knee and head height, seen from above: walls and furniture, without floor or ceiling. */
function planPoints(pts, cols, n, toGame, floor, max) {
  const step = Math.max(1, Math.ceil(n / max)), xs = [], zs = [], cs = [], v = new V3();
  for (let i = 0; i < n; i += step) {
    v.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); if (toGame) v.applyMatrix4(toGame); else v.y -= floor;
    if (v.y < 0.35 || v.y > 1.9) continue;
    xs.push(v.x); zs.push(v.z); cs.push(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]);
  }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), c: Uint8Array.from(cs) };
}
function floorOf(pts, alp, n) {                                   // lowest strong horizontal layer, as for a level
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { const y = pts[i * 3 + 1]; if (Math.abs(y) < 30) { if (y < lo) lo = y; if (y > hi) hi = y; } }
  const bin = 0.04, nb = Math.max(3, Math.ceil((hi - lo) / bin) + 1), h = new Float32Array(nb); for (let i = 0; i < n; i++) { const y = pts[i * 3 + 1]; if (Math.abs(y) < 30) h[Math.floor((y - lo) / bin)] += alp[i]; }
  const s = new Float32Array(nb); let peak = 0; for (let i = 1; i < nb - 1; i++) { s[i] = 0.25 * h[i - 1] + 0.5 * h[i] + 0.25 * h[i + 1]; if (s[i] > peak) peak = s[i]; }
  for (let i = 1; i < nb - 1; i++) if (s[i] >= 0.22 * peak && s[i] >= s[i - 1] && s[i] >= s[i + 1]) return lo + (i + 0.5) * bin;
  return lo;
}
async function startPlacement(file) {
  if (!world.isScan || !scan.mesh) { scanStatus("Chargez d'abord le niveau de base (un scan), puis ajoutez-en un autre."); return; }
  try {
    scanStatus(`Lecture de ${file.name}…`); const p = await readSplats(file); p.floor = floorOf(p.pts, p.alp, p.n); p.plan = planPoints(p.pts, p.cols, p.n, null, p.floor, 70000);
    scan.mesh.updateMatrixWorld(true); place.base = planPoints(scan.pts, scan.cols, scan.n, scan.mesh.matrixWorld, 0, 110000);
    let mx = 0, mz = 0; for (let i = 0; i < p.plan.x.length; i++) { mx += p.plan.x[i]; mz += p.plan.z[i]; } mx /= Math.max(1, p.plan.x.length); mz /= Math.max(1, p.plan.z.length);
    Object.assign(place, { on: true, piece: p, yaw: 0, tx: world.bounds.max.x + 2 - mx, tz: -mz, cx: world.bounds.max.x * 0.5 + 1, cz: 0, zoom: Math.min(window.innerWidth / (world.bounds.max.x * 2 + 14), window.innerHeight / 16), drag: null });
    $('place').hidden = false; $('menu').hidden = true; scanStatus(''); drawPlacement();
  } catch (err) { console.error(err); scanStatus(`Ce scan n'a pas pu être ajouté (${err && err.message ? err.message : err}).`); }
}
function drawPlacement() {
  if (!place.on) return;
  const cv = $('place-map'), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e12'; g.fillRect(0, 0, W, H);
  const Z = place.zoom, ox = W / 2 - place.cx * Z, oz = H / 2 - place.cz * Z, sz = Math.max(2, Z * 0.05);
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath();                                   // one-metre grid
  for (let m = Math.floor(-ox / Z); m <= (W - ox) / Z; m++) { g.moveTo(ox + m * Z, 0); g.lineTo(ox + m * Z, H); } for (let m = Math.floor(-oz / Z); m <= (H - oz) / Z; m++) { g.moveTo(0, oz + m * Z); g.lineTo(W, oz + m * Z); } g.stroke();
  const b = place.base; for (let i = 0; i < b.x.length; i++) { g.fillStyle = `rgb(${b.c[i * 3] * 0.7 + 40 | 0},${b.c[i * 3 + 1] * 0.7 + 50 | 0},${b.c[i * 3 + 2] * 0.7 + 66 | 0})`; g.fillRect(ox + b.x[i] * Z, oz + b.z[i] * Z, sz, sz); }
  const p = place.piece.plan, c = Math.cos(place.yaw), s = Math.sin(place.yaw);
  for (let i = 0; i < p.x.length; i++) { g.fillStyle = `rgb(${p.c[i * 3] * 0.5 + 127 | 0},${p.c[i * 3 + 1] * 0.5 + 61 | 0},${p.c[i * 3 + 2] * 0.5 + 13 | 0})`; g.fillRect(ox + (c * p.x[i] + s * p.z[i] + place.tx) * Z, oz + (-s * p.x[i] + c * p.z[i] + place.tz) * Z, sz, sz); }
  $('place-info').textContent = `${place.piece.name} · rotation ${((place.yaw / DEG) % 360).toFixed(1)}° · décalage ${place.tx.toFixed(2)} m, ${place.tz.toFixed(2)} m · 1 carreau = 1 m`;
}
function endPlacement() { place.on = false; place.piece = null; $('place').hidden = true; openMenu('menu'); }
function clearPieces() { for (const p of place.pieces) { scene.remove(p.mesh); p.mesh.dispose?.(); } place.pieces.length = 0; const o = $('place-out'); if (o) { o.hidden = true; o.value = ''; } }
function syncPieces() {                                             // added scans follow the base scan when the level is re-aligned
  if (!scan.mesh || !place.pieces.length) return; scan.mesh.updateMatrixWorld(true);
  for (const p of place.pieces) { p.mesh.matrixAutoUpdate = false; p.mesh.matrix.multiplyMatrices(scan.mesh.matrixWorld, p.L); p.mesh.matrixWorldNeedsUpdate = true; }
}
function applyPlacement() {
  const p = place.piece; if (!p) return; scan.mesh.updateMatrixWorld(true);
  const T = new THREE.Matrix4().makeRotationY(place.yaw).setPosition(place.tx, -p.floor, place.tz), L = new THREE.Matrix4().copy(scan.mesh.matrixWorld).invert().multiply(T), R = new THREE.Matrix3().setFromMatrix4(L);
  const n0 = scan.n, n = n0 + p.n, pts = new Float32Array(n * 3), cols = new Uint8Array(n * 3), ext = new Float32Array(n * 6), alp = new Uint8Array(n), v = new V3();
  pts.set(scan.pts.subarray(0, n0 * 3)); cols.set(scan.cols.subarray(0, n0 * 3)); ext.set(scan.ext.subarray(0, n0 * 6)); alp.set(scan.alp.subarray(0, n0)); cols.set(p.cols.subarray(0, p.n * 3), n0 * 3); alp.set(p.alp.subarray(0, p.n), n0);
  for (let i = 0; i < p.n; i++) {
    v.set(p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]).applyMatrix4(L); pts.set([v.x, v.y, v.z], (n0 + i) * 3);
    for (const o of [0, 3]) { v.set(p.ext[i * 6 + o], p.ext[i * 6 + o + 1], p.ext[i * 6 + o + 2]).applyMatrix3(R); ext.set([v.x, v.y, v.z], (n0 + i) * 6 + o); }
  }
  Object.assign(scan, { pts, cols, ext, alp, n }); scene.add(p.mesh); place.pieces.push({ mesh: p.mesh, name: p.name, L, yawDeg: +(place.yaw / DEG).toFixed(2), tx: +place.tx.toFixed(3), tz: +place.tz.toFixed(3) });
  place.on = false; place.piece = null; $('place').hidden = true;
  rebuildScan(); resetRun(); openMenu('menu');
  const out = $('place-out'); out.hidden = false; out.value = JSON.stringify({ base: scan.name, pieces: place.pieces.map((q) => ({ name: q.name, yawDeg: q.yawDeg, tx: q.tx, tz: q.tz, matrix: q.L.elements.map((e) => +e.toFixed(5)) })) });
  scanStatus(`${place.pieces.length} scan${place.pieces.length > 1 ? 's' : ''} ajouté${place.pieces.length > 1 ? 's' : ''} au niveau, ${world.gateList.length} portes placées. Le placement est écrit dans le cadre ci-dessous.`);
}
{ // interaction
  const cv = $('place-map');
  cv.addEventListener('pointerdown', (e) => { if (!place.on) return; cv.setPointerCapture(e.pointerId); place.drag = { x: e.clientX, y: e.clientY, view: e.button !== 0 || e.shiftKey }; });
  cv.addEventListener('pointermove', (e) => { const d = place.drag; if (!place.on || !d) return; const dx = (e.clientX - d.x) / place.zoom, dz = (e.clientY - d.y) / place.zoom; d.x = e.clientX; d.y = e.clientY; if (d.view) { place.cx -= dx; place.cz -= dz; } else { place.tx += dx; place.tz += dz; } drawPlacement(); });
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { place.drag = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { if (!place.on) return; e.preventDefault(); place.zoom = clamp(place.zoom * Math.exp(-e.deltaY * 0.0015), 8, 600); drawPlacement(); }, { passive: false });
  const turn = (deg) => {                                           // turn the piece about the middle of the view, so what is on screen stays on screen
    const a = deg * DEG, c = Math.cos(a), s = Math.sin(a), rx = place.tx - place.cx, rz = place.tz - place.cz; place.tx = place.cx + c * rx + s * rz; place.tz = place.cz - s * rx + c * rz; place.yaw += a; drawPlacement();
  };
  window.addEventListener('keydown', (e) => {
    if (!place.on) return; const fine = e.shiftKey, k = e.code; let used = true;
    if (k === 'KeyA' || k === 'KeyQ') turn(fine ? 0.2 : 1); else if (k === 'KeyD' || k === 'KeyE') turn(fine ? -0.2 : -1);
    else if (k === 'ArrowLeft') place.tx -= fine ? 0.1 : 0.02; else if (k === 'ArrowRight') place.tx += fine ? 0.1 : 0.02; else if (k === 'ArrowUp') place.tz -= fine ? 0.1 : 0.02; else if (k === 'ArrowDown') place.tz += fine ? 0.1 : 0.02;
    else if (k === 'Enter') applyPlacement(); else if (k === 'Escape') endPlacement(); else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); drawPlacement(); }
  }, true);
  $('pl-l90').addEventListener('click', () => turn(90)); $('pl-r90').addEventListener('click', () => turn(-90));
  $('pl-ok').addEventListener('click', applyPlacement); $('pl-cancel').addEventListener('click', endPlacement);
  $('add-file').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) startPlacement(f); e.target.value = ''; });
  $('place-out').addEventListener('focus', (e) => e.target.select());
  window.addEventListener('resize', drawPlacement);
}

/* === 09-cannon.js === */
/* ------------------------------------------------------------------ combat mode (optional): explosive cannon, Marseille comic antagonists & mega cartoon blasts
   STRICTLY active ONLY when settings.combat is true. Zero targets, zero updates, zero HUD when disabled.
   Aim follows the camera; D-pad up/down (T / G) tilts the cannon. A target near the crosshair is locked:
   shells lead and home onto it. Every kill triggers a comically huge multi-stage blast: flash core, double
   Mach shockwave rings, towering mushroom fireball & smoke plume, themed Marseille confetti/debris fountain,
   cartoon slide-whistle + sub-bass boom synth, brief slow-mo hitstop, FOV punch, and local punchlines. */
const cannon = { shells: [], cd: 0, mouseDown: false, shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, tilt: 0.12, lock: null, timeScale: 1, slowT: 0, flashA: 0 };
const SHELL_SPEED = 26, FIRE_CD = 0.19, SHELL_R = 0.016, BLAST_R = 0.78, TGT_R = 0.12;
GAME_KEYS.add('KeyF'); GAME_KEYS.add('KeyT'); GAME_KEYS.add('KeyG');
const cgroup = new THREE.Group(); scene.add(cgroup);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _cAim = new V3(), _cMuz = new V3(), _cFwd = new V3(), _cUp = new V3(0, 1, 0), _cTmp = new V3();

const cityK = () => (world.city ? 2.7 : 1);
const lockRange = () => (world.city ? 75 : 22);

/* ---- particles: soft round sprites with their own size and alpha (fire and sparks add light, smoke covers) */
function makeEmitter(max, additive) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), alpha = new Float32Array(max), size = new Float32Array(max);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute float alpha; attribute float size; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.05, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; float s = 1.0 - r; gl_FragColor = vec4(vC, vA * s * s); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.userData.noAO = true; pts.renderOrder = additive ? 6 : 5; scene.add(pts);
  const e = { max, pos, col, alpha, size, geo, mat, pts, next: 0, vel: new Float32Array(max * 3), life: new Float32Array(max), maxLife: new Float32Array(max), drag: new Float32Array(max), grav: new Float32Array(max), c0: new Float32Array(max * 3), c1: new Float32Array(max * 3), s0: new Float32Array(max), s1: new Float32Array(max), a0: new Float32Array(max), active: false };
  for (let i = 0; i < max; i++) pos[i * 3 + 1] = -9999;
  return e;
}
const fxSpark = makeEmitter(1800, true), fxFire = makeEmitter(1100, true), fxSmoke = makeEmitter(1000, false);

function burst(e, p, n, o, dir) {
  e.active = true;
  for (let k = 0; k < n; k++) {
    const i = e.next, s = o.speed * rand(0.3, 1); e.next = (e.next + 1) % e.max;
    let x = rand(-1, 1), y = rand(-1, 1), z = rand(-1, 1); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (dir) { const sp = o.spread ?? 0.5; x = dir.x + x * sp; y = dir.y + y * sp; z = dir.z + z * sp; const m = Math.hypot(x, y, z) || 1; x /= m; y /= m; z /= m; }
    const j = i * 3, r = o.jitter ?? 0;
    e.pos[j] = p.x + rand(-r, r); e.pos[j + 1] = p.y + rand(-r, r); e.pos[j + 2] = p.z + rand(-r, r);
    e.vel[j] = x * s; e.vel[j + 1] = y * s + (o.up || 0); e.vel[j + 2] = z * s;
    e.life[i] = e.maxLife[i] = o.life * rand(0.55, 1.25); e.drag[i] = o.drag ?? 2; e.grav[i] = o.grav ?? 0;
    e.c0.set(o.c0, j); e.c1.set(o.c1 || o.c0, j); e.s0[i] = o.size[0] * rand(0.7, 1.3); e.s1[i] = o.size[1] * rand(0.7, 1.3); e.a0[i] = o.alpha ?? 1;
  }
}
function stepEmitter(e, dt) {
  if (!e.active) return;
  let alive = 0;
  for (let i = 0; i < e.max; i++) {
    const j = i * 3;
    if (e.life[i] <= 0) { if (e.alpha[i] > 0 || e.pos[j + 1] > -9000) { e.alpha[i] = 0; e.pos[j + 1] = -9999; } continue; }
    alive++;
    e.life[i] -= dt; const t = 1 - Math.max(0, e.life[i]) / e.maxLife[i], dg = 1 / (1 + e.drag[i] * dt);
    e.vel[j] *= dg; e.vel[j + 1] = e.vel[j + 1] * dg - e.grav[i] * dt; e.vel[j + 2] *= dg;
    e.pos[j] += e.vel[j] * dt; e.pos[j + 1] += e.vel[j + 1] * dt; e.pos[j + 2] += e.vel[j + 2] * dt;
    for (let c = 0; c < 3; c++) e.col[j + c] = e.c0[j + c] + (e.c1[j + c] - e.c0[j + c]) * t;
    e.size[i] = e.s0[i] + (e.s1[i] - e.s0[i]) * Math.sqrt(t); e.alpha[i] = e.a0[i] * (t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
  }
  e.active = alive > 0;
  for (const k of ['position', 'color', 'alpha', 'size']) e.geo.attributes[k].needsUpdate = true;
}

/* ---- shared geometries & materials (zero per-shot/per-explosion GC) */
const shellGeo = new THREE.SphereGeometry(SHELL_R, 10, 8);
const shellMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff8a30, emissiveIntensity: 3.4 });
const scorchMat = new THREE.MeshBasicMaterial({ color: 0x0c0b0a, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), scorchGeo = new THREE.CircleGeometry(1, 24), scorches = [];
function scorch(p, n, size) {
  const m = scorches.length < 70 ? new THREE.Mesh(scorchGeo, scorchMat) : scorches.shift(); if (!m.parent) { m.userData.noAO = true; m.renderOrder = 2; cgroup.add(m); }
  m.position.copy(p).addScaledVector(n, 0.003); m.lookAt(_a.copy(m.position).add(n)); m.rotateZ(rand(0, 6.28)); m.scale.setScalar(size * rand(0.85, 1.2)); m.visible = true; scorches.push(m);
}
const waves = [], waveGeo = new THREE.SphereGeometry(1, 20, 12), ringGeo = new THREE.TorusGeometry(1, 0.07, 8, 36);
function shockwave(p, r, col = 0xffd9a0, ring = false, dur = 0.42, tiltX = Math.PI / 2, tiltZ = 0) {
  const m = new THREE.Mesh(ring ? ringGeo : waveGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: ring ? 0.85 : 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: ring ? THREE.DoubleSide : THREE.BackSide }));
  m.position.copy(p); if (ring) { m.rotation.x = tiltX; m.rotation.z = tiltZ; }
  m.userData.noAO = true; m.renderOrder = 7; cgroup.add(m); waves.push({ m, t: 0, r, dur, op: ring ? 0.85 : 0.34, ring });
}
const blasts = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa850, 0, 12, 2); l.userData.noAO = true; scene.add(l); return { l, t: 0, peak: 0 }; }); let blastNext = 0;
function boomLight(p, peak, range) { const s = blasts[blastNext]; blastNext = (blastNext + 1) % blasts.length; s.l.position.copy(p); s.l.distance = range; s.t = 0; s.peak = peak; s.l.intensity = peak; }

/* ---- debris & themed Marseille comic confetti (castShadow = false for silky zero-stutter performance!) */
const chunks = [], chunkGeo = new THREE.BoxGeometry(1, 1, 1), confettiGeo = new THREE.PlaneGeometry(1, 0.6);
const chunkMats = [
  flat(0x2a2a2c, 0.7, 0.3),
  flat(0x4a4038, 0.85, 0),
  flat(0xf4f7fa, 0.35, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xff6b2a, roughness: 0.35, emissive: 0x601808 }),
];
const CONFETTI_MATS = {
  gabian: [flat(0xffffff, 0.5, 0), flat(0xdbe3ec, 0.5, 0), flat(0xf6c952, 0.6, 0), flat(0x20242b, 0.3, 0.4)],
  sardine: [flat(0x9be7ff, 0.2, 0.7), flat(0xe8f4ff, 0.15, 0.85), flat(0x2fa8e0, 0.3, 0.5), flat(0xffd23a, 0.3, 0.5)],
  tmax: [flat(0x1b1d22, 0.4, 0.5), flat(0xff7a1a, 0.3, 0.3), flat(0xffd23a, 0.25, 0.7), flat(0xd8dde2, 0.2, 0.85)],
  psg: [flat(0x35d4ff, 0.3, 0.1), flat(0xffffff, 0.3, 0.1), flat(0x35d4ff, 0.25, 0.2), flat(0xffd23a, 0.3, 0.4)],
  radar: [flat(0xf8f6ef, 0.7, 0), flat(0xfffdf5, 0.7, 0), flat(0xff3b30, 0.3, 0.2), flat(0x35b8ff, 0.3, 0.2)],
};
for (const list of Object.values(CONFETTI_MATS)) for (const m of list) m.side = THREE.DoubleSide;

function spawnChunks(p, v, n, mats, big = 1, flatConfetti = false) {
  const sc = cityK() * big;
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(flatConfetti ? confettiGeo : chunkGeo, pickOf(mats));
    if (flatConfetti) m.scale.set(rand(0.05, 0.11) * sc, rand(0.035, 0.085) * sc, 1);
    else m.scale.set(rand(0.015, 0.048) * sc, rand(0.008, 0.028) * sc, rand(0.015, 0.048) * sc);
    m.position.copy(p); m.castShadow = false; m.userData.noAO = true; cgroup.add(m);
    const spd = rand(flatConfetti ? 2.4 : 1.6, flatConfetti ? 7.2 : 5.2) * (world.city ? 1.55 : 1);
    chunks.push({
      m,
      v: new V3(rand(-1, 1), rand(0.4, 2.0), rand(-1, 1)).multiplyScalar(spd).add(v),
      w: new V3(rand(-24, 24), rand(-24, 24), rand(-24, 24)),
      life: rand(3.5, 6.5),
      burn: !flatConfetti && Math.random() < 0.45 ? rand(0.5, 1.3) : 0,
      flutter: flatConfetti,
    });
  }
  while (chunks.length > 180) cgroup.remove(chunks.shift().m);
}

/* ---- comical + punchy Web Audio synth */
const csnd = {
  fire() { thud(0.45, 0.11, 2400, 'bandpass'); blip(150, 0.11, 'square', 0.11, -95, 0, 0.6); blip(64, 0.2, 'sine', 0.32, -26, 0, 0.5); },
  boom(dist, power) {
    const k = clamp(5 / (0.8 + dist * (world.city ? 0.3 : 1)), 0.22, 1.15) * power;
    thud(0.95 * k, 1.25, 480); thud(0.55 * k, 0.4, 2400, 'bandpass');
    blip(44, 1.05, 'sine', 0.62 * k, -22, 0, 0.92); blip(95, 0.45, 'sawtooth', 0.15 * k, -65, 0, 0.9);
    thud(0.24 * k, 1.8, 260, 'lowpass');
    for (let i = 0; i < 6; i++) blip(rand(1200, 3400), 0.055, 'triangle', 0.036 * k, -700, 0.04 + i * rand(0.035, 0.1), 0.85);
  },
  comicKill(combo) {
    // Cartoon falling slide-whistle + big comical pop + Marseille brass victory chord!
    blip(940, 0.22, 'sine', 0.11, -720, 0, 0.4);
    blip(190, 0.14, 'triangle', 0.24, 320, 0.16, 0.5);
    const root = 392 * Math.pow(1.06, Math.min(combo, 6));
    [root, root * 1.25, root * 1.5, root * 2].forEach((f, i) => blip(f, 0.22, 'triangle', 0.085, 0, 0.2 + i * 0.055, 0.6));
  },
  lock() { blip(1320, 0.05, 'square', 0.045, 0, 0, 0); blip(1760, 0.07, 'square', 0.045, 0, 0.055, 0); },
  wave() { [392, 523, 659, 784].forEach((f, i) => blip(f, 0.22, 'sawtooth', 0.085, 0, i * 0.09, 0.6)); },
};

/* ---- comically impressive explosion! */
function explode(p, n, power = 1, surface = true, theme = null) {
  feuHit(p);
  const ck = cityK(), s = power * (world.city ? 1.85 : 1.15);
  // 1. Blinding white-gold comic flash core
  burst(fxFire, p, Math.round(24 * power), { speed: 0.65 * s, life: 0.34, size: [0.22 * s, 0.58 * s], c0: [2.6, 2.25, 1.5], c1: [1.4, 0.55, 0.08], drag: 2.8 });
  // 2. Massive fireball bloom + rising mushroom stem
  burst(fxFire, p, Math.round(70 * power), { speed: 2.9 * s, life: 0.68, size: [0.11 * s, 0.42 * s], c0: [1.9, 1.25, 0.45], c1: [0.95, 0.16, 0.03], drag: 4.2, up: 1.4 * s, jitter: 0.06 * ck }, n);
  // 3. Towering cartoon mushroom smoke cap
  burst(fxSmoke, p, Math.round(46 * power), { speed: 1.4 * s, life: 3.6, size: [0.18 * s, 0.95 * s], c0: [0.14, 0.12, 0.11], c1: [0.34, 0.32, 0.30], drag: 1.8, up: 1.15 * s, alpha: 0.76, jitter: 0.08 * ck }, n);
  // 4. Fireworks spark shower
  burst(fxSpark, p, Math.round(95 * power), { speed: 8.5 * s, life: 0.95, size: [0.022 * ck, 0.008 * ck], c0: [2.1, 1.45, 0.55], c1: [1.0, 0.25, 0.04], drag: 1.1, grav: G * 0.55, spread: 1.1 }, n);
  // Extra celebratory colored spark burst when a comic antagonist pops!
  if (theme) {
    const colA = theme === 'psg' ? [0.25, 1.55, 2.4] : theme === 'sardine' ? [0.4, 1.9, 2.2] : theme === 'radar' ? [2.2, 0.3, 0.35] : [2.2, 1.8, 0.4];
    const colB = theme === 'psg' ? [2.0, 2.0, 2.1] : theme === 'radar' ? [0.3, 1.2, 2.4] : [1.8, 0.65, 0.15];
    burst(fxSpark, p, Math.round(70 * power), { speed: 10 * s, life: 1.25, size: [0.03 * ck, 0.01 * ck], c0: colA, c1: colB, drag: 0.85, grav: G * 0.42, up: 2.2 * s });
  }
  // 5. Double Mach shockwaves (expanding luminous sphere + twin tilted rings)
  shockwave(p, 1.45 * s, 0xffe4a8, false, 0.38);
  shockwave(p, 2.25 * s, 0xff9438, true, 0.48, Math.PI / 2, rand(0, 6.28));
  if (power >= 1.15) shockwave(p, 2.85 * s, theme === 'psg' ? 0x35d4ff : 0xfff0b8, true, 0.58, Math.PI / 2 + rand(-0.45, 0.45), rand(0, 6.28));
  boomLight(p, 20 * power, 9 * s);
  if (n && surface) scorch(p, n, 0.12 * s);
  spawnChunks(p, _a.set(0, 0, 0), Math.round(7 * power), chunkMats.slice(0, 2), 1.15, false);
  if (theme && CONFETTI_MATS[theme]) spawnChunks(p, _a.set(0, 0.8, 0), Math.round(22 * power), CONFETTI_MATS[theme], 1.25, true);

  const dist = p.distanceTo(drone.pos);
  const kDist = world.city ? dist * 0.4 : dist;
  drone.shake = Math.max(drone.shake, clamp(1.7 * power / (0.6 + kDist), 0.18, 1.45));
  cannon.flashA = Math.max(cannon.flashA, clamp(0.36 * power / (0.6 + kDist), 0, 0.28));
  if (dist < 1.8 * s && dist > 0.05) drone.vel.addScaledVector(_b.copy(drone.pos).sub(p).normalize(), 2.2 * power / (0.4 + kDist));
  const blastRad = BLAST_R * (world.city ? 2.6 : 1) * power;
  for (const t of targets.list) if (t.alive && t.pos.distanceTo(p) < blastRad) killTarget(t, _b.copy(t.pos).sub(p).normalize().multiplyScalar(3.5 * ck), t.pos.distanceTo(p) < TGT_R * ck * 1.9 ? 'direct' : 'splash');
  for (const c of chunks) { const d = c.m.position.distanceTo(p); if (d < 1.8 * s) { c.still = false; c.v.addScaledVector(_b.copy(c.m.position).sub(p).normalize(), 4.5 * power / (0.3 + d)); } }
  csnd.boom(dist, Math.min(1.4, power));
  const k = world.city && city.kiosque;                                 // shooting the Kiosque: a rain of chips, once in a while
  const kx = k ? k.x + city.off.x : 0, kz = k ? k.z + city.off.z : 0, ktop = k ? k.top + city.off.y : 0;
  if (k && k.fries.visible && Math.hypot(p.x - kx, p.z - kz) < k.R && p.y < ktop + 0.5 * k.R / 1.3) {
    k.fries.visible = false; k.regrow = 12;
    const fm = new THREE.MeshStandardMaterial({ color: 0xf2c04a, roughness: 0.6, emissive: 0x3a2200, emissiveIntensity: 0.2 });
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(chunkGeo, fm); m.scale.set(0.08, 0.08, rand(0.7, 1.4)); m.position.set(kx + rand(-0.3, 0.3), ktop - 0.4, kz + rand(-0.3, 0.3)); m.castShadow = false; cgroup.add(m);
      chunks.push({ m, v: new V3(rand(-1, 1), rand(1.5, 3), rand(-1, 1)).multiplyScalar(rand(1.5, 3.2)), w: new V3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), life: rand(8, 12), burn: 0 });
    }
    while (chunks.length > 200) cgroup.remove(chunks.shift().m);
    cannon.score += 1000; showBanner('FRITES !', '+1000 · le Kiosque est servi', 2); updateCombatHud(); [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.18, 'square', 0.08, 0, i * 0.08, 0.5));
  }
}

/* ---- aiming (zero per-tick allocations) */
function cannonAim(out) {
  camera.getWorldDirection(out);
  const right = _d.set(0, 1, 0).cross(out).normalize().negate(); out.applyAxisAngle(right, cannon.tilt - 0.12).normalize();
  return out;
}
function muzzle(out) { return out.copy(drone.pos).add(_c.set(0, isCar() ? 0.04 : -0.02, 0)); }
function lineFreeCam(a, b) {
  const dist = a.distanceTo(b), step = world.city ? 0.55 : 0.16;
  const n = Math.min(36, Math.max(4, Math.ceil(dist / step)));
  for (let k = 1; k < n; k++) { const t = k / n; if (pointBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false; }
  return true;
}
function findLock() {
  const dir = cannonAim(_cAim), from = drone.pos, maxD = lockRange();
  let best = null, bestA = world.city ? 0.30 : 0.26;
  for (const t of targets.list) {
    if (!t.alive) continue; const v = _b.copy(t.pos).sub(from), d = v.length(); if (d > maxD || d < 0.25) continue;
    const ang = Math.acos(clamp(v.dot(dir) / d, -1, 1)); if (ang < bestA && lineFreeCam(from, t.pos)) { bestA = ang; best = t; }
  }
  if (best && best !== cannon.lock) csnd.lock();
  cannon.lock = best;
}
function fire() {
  const p = muzzle(_cMuz).clone(), dir = cannonAim(_cAim).clone(), t = cannon.lock;
  const spd = SHELL_SPEED * (world.city ? 1.45 : 1);
  if (t) {                                                       // lead the target and allow for the drop
    let tt = p.distanceTo(t.pos) / spd; for (let k = 0; k < 3; k++) { _b.copy(t.pos).addScaledVector(t.vel, tt); tt = p.distanceTo(_b) / spd; }
    _b.y += 0.5 * G * tt * tt; dir.copy(_b).sub(p).normalize();
  }
  const m = new THREE.Mesh(shellGeo, shellMat);
  m.scale.setScalar(world.city ? 2.1 : 1);
  m.position.copy(p); m.userData.noAO = true; cgroup.add(m);
  cannon.shells.push({ m, p, prev: p.clone(), v: dir.clone().multiplyScalar(spd).add(_c.copy(drone.vel).multiplyScalar(0.5)), life: 3.4, target: t });
  drone.vel.addScaledVector(dir, isCar() ? -0.15 : -0.38); drone.shake = Math.max(drone.shake, 0.32);
  const mp = _c.copy(p).addScaledVector(dir, 0.06);
  burst(fxFire, mp, 14, { speed: 3, life: 0.09, size: [0.05, 0.13], c0: [2, 1.5, 0.7], c1: [1, 0.4, 0.05], drag: 10, spread: 0.25 }, dir);
  burst(fxSmoke, mp, 5, { speed: 0.6, life: 0.85, size: [0.03, 0.12], c0: [0.3, 0.29, 0.27], drag: 3, alpha: 0.48, spread: 0.6 }, dir);
  boomLight(mp, 3, 2.5); cannon.shots++; csnd.fire();
}
function fireWanted() {
  let want = keys.has('KeyF') || cannon.mouseDown || touchBtn.fire, tilt = (keys.has('KeyT') ? 1 : 0) - (keys.has('KeyG') ? 1 : 0);
  try {
    for (const gp of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!gp || !gp.connected) continue; const b = gp.buttons;
      const trig = b[isCar() ? 5 : 7]; if (trig && (trig.pressed || trig.value > 0.3)) want = true;
      if (b[12]?.pressed) tilt += 1; if (b[13]?.pressed) tilt -= 1; break;
    }
  } catch { /* blocked */ }
  return { want, tilt };
}
canvas.addEventListener('mousedown', (e) => { if (e.button === 0 && (settings.combat || livOn()) && game.state === 'play') cannon.mouseDown = true; });
window.addEventListener('mouseup', (e) => { if (e.button === 0) cannon.mouseDown = false; });

/* ---- 5 hilarious Marseille local-culture comic roaming antagonists (procedural composite 3D models) */
const targets = { list: [], group: new THREE.Group() }; scene.add(targets.group);

const MARSEILLE_FOES = [
  {
    id: 'gabian',
    name: 'Gabian Voleur de Panini',
    short: 'GABIAN PANINI',
    pts: 150,
    quips: ['GABIAN DÉPLUMÉ !', 'RENDS LE PANINI !', 'PLUMES SUR LE VIEUX-PORT !', 'OH FAN DE CHICHOURLE !'],
  },
  {
    id: 'sardine',
    name: 'La Sardine du Vieux-Port',
    short: 'SARDINE GÉANTE',
    pts: 180,
    quips: ['LA SARDINE A SAUTÉ !', 'VIEUX-PORT DÉBOUCHÉ !', 'EN ESCABÈCHE !', 'TARPIN GRILLÉE !'],
  },
  {
    id: 'tmax',
    name: 'T-Max Volant Akrapovič',
    short: 'T-MAX AKRA',
    pts: 200,
    quips: ['T-MAX EN FOURRIÈRE !', 'POT AKRA PULVÉRISÉ !', 'FINI LES RUPTEURS !', 'ÇA SENT LA GOMME !'],
  },
  {
    id: 'psg',
    name: 'Ballon Égaré de Paris',
    short: 'BALLON DE PARIS',
    pts: 250,
    quips: ['RETOUR À PARIS !', 'ICI C\'EST MARSEILLE !', 'DROIT AU BUT !', 'ALLEZ L\'OM !'],
  },
  {
    id: 'radar',
    name: 'Radar Automatique Volant',
    short: 'RADAR À PV',
    pts: 220,
    quips: ['RADAR FLASHÉ !', 'ZÉRO POINT RETIRÉ !', 'PV ANNULÉ !', 'TROP RAPIDE POUR TOI !'],
  },
];

let _foeRes = null;
function foeResources() {
  if (_foeRes) return _foeRes;
  const G_ = {
    sphere: new THREE.SphereGeometry(1, 16, 12),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
    cone: new THREE.ConeGeometry(1, 1, 10),
    torus: new THREE.TorusGeometry(1, 0.22, 8, 20),
  };
  const M_ = {
    white: flat(0xf6f8fb, 0.38, 0.08),
    grey: flat(0x8896a6, 0.45, 0.2),
    dark: flat(0x16191f, 0.42, 0.35),
    beak: flat(0xffb822, 0.4, 0.1),
    panini: flat(0xd99642, 0.72, 0),
    cheese: flat(0xffe066, 0.5, 0),
    silver: flat(0xb8d4e8, 0.18, 0.78),
    azure: flat(0x1890d8, 0.25, 0.55),
    chrome: flat(0xe4ebf2, 0.12, 0.9),
    navy: flat(0x0d2149, 0.35, 0.15),
    red: new THREE.MeshStandardMaterial({ color: 0xe63228, roughness: 0.3, emissive: 0x550804 }),
    gold: flat(0xffc93c, 0.25, 0.72),
    metal: flat(0x5d6772, 0.42, 0.5),
    lens: new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.1, metalness: 0.9 }),
    glowRed: new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2a18, emissiveIntensity: 2.8, roughness: 0.2 }),
    glowBlue: new THREE.MeshStandardMaterial({ color: 0x2ec5ff, emissive: 0x1fb6ff, emissiveIntensity: 2.8, roughness: 0.2 }),
    glowAmber: new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0xffa61a, emissiveIntensity: 2.6, roughness: 0.2 }),
  };
  return (_foeRes = { G: G_, M: M_ });
}

function buildTarget(foeDef) {
  const { G: G_, M: M_ } = foeResources();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = !world.city; m.userData.noAO = true;
    parent.add(m); return m;
  };
  const rotors = [], wings = [];
  let tail = null, beaconL = null, beaconR = null, exhaustPos = null;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3b18, emissiveIntensity: 2.4, roughness: 0.2 });

  if (foeDef.id === 'gabian') {
    // Smug Marseille seagull with sunglasses and a toasted panini in its beak!
    add(G_.sphere, M_.white, 0, 0, 0, 0.055, 0.042, 0.088); // plump body
    add(G_.sphere, M_.white, 0, 0.036, -0.068, 0.032, 0.03, 0.034); // head
    const beak = add(G_.cone, M_.beak, 0, 0.032, -0.105, 0.011, 0.042, 0.011); beak.rotation.x = -Math.PI / 2;
    // Toasted panini clamped in beak!
    add(G_.box, M_.panini, 0, 0.025, -0.112, 0.072, 0.018, 0.024);
    add(G_.box, M_.cheese, 0, 0.025, -0.112, 0.074, 0.007, 0.026);
    // Cool black sunglasses
    add(G_.box, M_.dark, -0.016, 0.043, -0.095, 0.02, 0.012, 0.008);
    add(G_.box, M_.dark, 0.016, 0.043, -0.095, 0.02, 0.012, 0.008);
    add(G_.box, M_.dark, 0, 0.044, -0.096, 0.012, 0.004, 0.006);
    // Glowing mischievous visor strip
    add(G_.box, eyeMat, 0, 0.043, -0.099, 0.042, 0.003, 0.002);
    // Articulated flapping wings
    for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sd * 0.042, 0.012, -0.005); g.add(piv);
      add(G_.box, M_.grey, sd * 0.055, 0, 0, 0.11, 0.01, 0.052, piv);
      add(G_.box, M_.dark, sd * 0.125, -0.004, 0.01, 0.045, 0.008, 0.038, piv);
      wings.push({ piv, sd });
    }
    add(G_.box, M_.white, 0, 0.005, 0.092, 0.042, 0.008, 0.038); // tail feathers
  } else if (foeDef.id === 'sardine') {
    // Legendary giant silver-blue Sardine of the Vieux-Port
    add(G_.sphere, M_.silver, 0, 0, 0, 0.042, 0.052, 0.135);
    add(G_.sphere, M_.azure, 0, 0.024, 0, 0.034, 0.026, 0.122);
    // Dorsal fin
    add(G_.box, M_.azure, 0, 0.056, 0.005, 0.008, 0.032, 0.06);
    // Googly cartoon eyes + glowing crown
    for (const sd of [-1, 1]) {
      add(G_.sphere, M_.white, sd * 0.028, 0.012, -0.092, 0.016, 0.016, 0.016);
      add(G_.sphere, M_.dark, sd * 0.036, 0.012, -0.10, 0.008, 0.008, 0.008);
    }
    add(G_.torus, eyeMat, 0, 0.052, -0.075, 0.018, 0.018, 0.018).rotation.x = Math.PI / 2;
    // Wiggling forked tail fin
    tail = new THREE.Group(); tail.position.set(0, 0, 0.122); g.add(tail);
    const tTop = add(G_.box, M_.azure, 0, 0.024, 0.032, 0.008, 0.044, 0.046, tail); tTop.rotation.x = 0.45;
    const tBot = add(G_.box, M_.silver, 0, -0.024, 0.032, 0.008, 0.044, 0.046, tail); tBot.rotation.x = -0.45;
  } else if (foeDef.id === 'tmax') {
    // Flying Matte-Black T-Max Scooter with giant chrome Akrapovic exhaust!
    add(G_.box, M_.dark, 0, 0.005, 0, 0.054, 0.044, 0.15); // chassis
    add(G_.box, M_.dark, 0, 0.046, -0.052, 0.05, 0.056, 0.036); // front fairing
    add(G_.box, M_.chrome, 0, 0.074, -0.046, 0.115, 0.009, 0.012); // handlebars
    add(G_.box, M_.gold, 0, 0.028, 0.03, 0.044, 0.016, 0.068); // sporty gold seat trim
    // Twin wheels
    for (const wz of [-0.068, 0.068]) {
      const w = add(G_.torus, M_.dark, 0, -0.034, wz, 0.028, 0.028, 0.028); w.rotation.y = Math.PI / 2;
      const rim = add(G_.cyl, M_.gold, 0, -0.034, wz, 0.016, 0.016, 0.016); rim.rotation.z = Math.PI / 2;
    }
    // Bright amber headlight & glowing red taillight
    add(G_.box, M_.glowAmber, 0, 0.042, -0.074, 0.034, 0.016, 0.008);
    add(G_.box, eyeMat, 0, 0.026, 0.078, 0.036, 0.014, 0.008);
    // Comically huge chrome Akrapovic exhaust pipe
    const pipe = add(G_.cyl, M_.chrome, 0.044, -0.004, 0.062, 0.017, 0.115, 0.017);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    exhaustPos = new V3(0.044, 0.012, 0.12);
  } else if (foeDef.id === 'psg') {
    // Rogue navy/red Paris football orb with spinning brass propeller beanie!
    add(G_.sphere, M_.navy, 0, 0, 0, 0.078, 0.078, 0.078);
    // Classic red & white center stripe
    add(G_.torus, M_.red, 0, 0, 0, 0.076, 0.076, 0.076).rotation.y = Math.PI / 2;
    add(G_.torus, M_.white, 0.016, 0, 0, 0.073, 0.073, 0.073).rotation.y = Math.PI / 2;
    add(G_.torus, M_.white, -0.016, 0, 0, 0.073, 0.073, 0.073).rotation.y = Math.PI / 2;
    // Cheeky glowing eyes
    add(G_.sphere, eyeMat, -0.028, 0.012, -0.072, 0.012, 0.012, 0.01);
    add(G_.sphere, eyeMat, 0.028, 0.012, -0.072, 0.012, 0.012, 0.01);
    // Propeller beanie on top!
    add(G_.cyl, M_.gold, 0, 0.088, 0, 0.008, 0.028, 0.008);
    const prop = new THREE.Group(); prop.position.set(0, 0.104, 0); g.add(prop);
    add(G_.box, M_.gold, 0, 0, 0, 0.14, 0.008, 0.022, prop);
    add(G_.box, M_.red, 0, 0, 0, 0.022, 0.008, 0.14, prop);
    rotors.push(prop);
  } else {
    // Overzealous Flying Speed-Camera Radar Drone ("Radar à PV")
    add(G_.box, M_.metal, 0, 0, 0, 0.076, 0.112, 0.064);
    add(G_.box, M_.dark, 0, 0.022, -0.034, 0.054, 0.044, 0.012);
    // Big glowing camera lens
    const lens = add(G_.cyl, M_.lens, 0, 0.022, -0.042, 0.021, 0.012, 0.021); lens.rotation.x = Math.PI / 2;
    add(G_.torus, eyeMat, 0, 0.022, -0.045, 0.022, 0.022, 0.018);
    // Amber flash lamp below lens
    add(G_.box, M_.glowAmber, 0, -0.024, -0.036, 0.044, 0.018, 0.008);
    // Flashing red & blue police beacon bar on top
    beaconL = add(G_.box, M_.glowRed, -0.024, 0.068, 0, 0.03, 0.02, 0.024);
    beaconR = add(G_.box, M_.glowBlue, 0.024, 0.068, 0, 0.03, 0.02, 0.024);
    // Little hover rotor on top
    const prop = new THREE.Group(); prop.position.set(0, 0.092, 0); g.add(prop);
    add(G_.box, M_.dark, 0, 0, 0, 0.16, 0.006, 0.018, prop);
    rotors.push(prop);
  }

  return { g, foe: foeDef, rotors, wings, tail, beaconL, beaconR, exhaustPos, eyeMat };
}

function freeAir(x, y, z, r) {
  if (pointBlocked(x, y, z)) return false;
  for (const [dx, dy, dz] of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) if (pointBlocked(x + dx, y + dy, z + dz)) return false;
  const b = world.bounds; return x > b.min.x + r && x < b.max.x - r && z > b.min.z + r && z < b.max.z - r && y < b.max.y - r && y > (world.groundAt ? world.groundAt(x, z) : 0) + (world.city ? 1.1 : 0.45);
}
function randomSpot(near, minD, maxD) {
  const b = world.bounds, gy = (x, z) => (world.groundAt ? world.groundAt(x, z) : 0);
  const pad = world.city ? 0.55 : 0.22;
  for (let t = 0; t < 90; t++) {
    let x, z;
    if (near) { const a = rand(0, 6.28), d = rand(minD, maxD); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    else { x = rand(b.min.x, b.max.x); z = rand(b.min.z, b.max.z); }
    const g = gy(x, z), y = g + rand(world.city ? 1.8 : 0.6, Math.min(world.city ? 11.5 : 2.0, b.max.y - g - 0.5));
    if (freeAir(x, y, z, pad)) {
      _cTmp.set(x, y, z);
      if (!near || lineFreeCam(near, _cTmp)) return _cTmp.clone();
    }
  }
  return null;
}

function clearCombat() {
  for (const t of targets.list) targets.group.remove(t.g); targets.list.length = 0;
  for (const s of cannon.shells) cgroup.remove(s.m); cannon.shells.length = 0;
  for (const c of chunks) cgroup.remove(c.m); chunks.length = 0;
  for (const w of waves) { cgroup.remove(w.m); w.m.material.dispose(); } waves.length = 0;
  for (const s of scorches) s.visible = false;
  for (const e of [fxSpark, fxFire, fxSmoke]) { e.life.fill(0); e.active = true; stepEmitter(e, 0.016); }
  Object.assign(cannon, { shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, lock: null, timeScale: 1, slowT: 0 });
}

function spawnWave() {
  if (!settings.combat) return;
  cannon.wave++;
  const n = Math.min(10, (world.city ? 5 : 3) + cannon.wave), around = drone.pos.clone();
  for (let tries = 0, made = 0; tries < 90 && made < n; tries++) {
    const p = randomSpot(around, world.city ? 6 : 1.6, world.city ? 28 : 6.5) || randomSpot(null);
    if (!p || p.distanceTo(drone.pos) < (world.city ? 4 : 1.4)) continue;
    const foeDef = MARSEILLE_FOES[(made + cannon.wave - 1) % MARSEILLE_FOES.length];
    const t = buildTarget(foeDef);
    t.g.position.copy(p); targets.group.add(t.g); made++;
    targets.list.push(Object.assign(t, {
      pos: p, vel: new V3(), goal: p.clone(), retarget: 0, dodge: 0, dodgeDir: 1,
      alive: true, bob: rand(0, 6.28), yaw: rand(0, 6.28),
      speed: (world.city ? 2.1 : 1.0) + 0.18 * cannon.wave, spawnT: 0.55,
    }));
    burst(fxSpark, p, 18, { speed: 1.8 * cityK(), life: 0.45, size: [0.02 * cityK(), 0.005], c0: [0.4, 1.5, 2.3], c1: [0.1, 0.4, 0.9], drag: 3 });
  }
  if (cannon.wave > 1) {
    showBanner(`Vague ${cannon.wave} · Alerte Marseille !`, `${targets.list.filter((t) => t.alive).length} zigotos en vadrouille`, 2.0);
    csnd.wave();
  }
  updateCombatHud();
}

function resetTargets() { clearCombat(); if (settings.combat) spawnWave(); updateCombatHud(); }

function killTarget(t, push, how) {
  if (!t.alive) return;
  t.alive = false; t.fall = true; t.spinX = rand(-14, 14); t.spinZ = rand(-14, 14);
  t.vel.add(push); t.vel.y += world.city ? 3.2 : 1.4;
  t.eyeMat.emissiveIntensity = 0;
  // Immediate comical sky-burst + themed confetti + brief slow-mo + FOV punch!
  explode(t.pos, _cUp, 1.35, false, t.foe.id);
  cannon.killed++; cannon.combo = cannon.comboT > 0 ? cannon.combo + 1 : 1; cannon.comboT = 4.2;
  const basePts = t.foe.pts || 150;
  const pts = basePts * cannon.combo * (how === 'direct' ? 2 : 1);
  cannon.score += pts;
  cannon.slowT = 0.42;
  game.fovPunch = Math.max(game.fovPunch || 0, 8.5);
  csnd.comicKill(cannon.combo);
  hitMarker(how === 'direct' ? 'EN PLEIN MILLE !' : t.foe.short, pts);
  const quip = pickOf(t.foe.quips);
  const sub = cannon.combo >= 2
    ? `COMBO ×${cannon.combo} · ${t.foe.name} · +${pts} PTS`
    : `${t.foe.name} · +${pts} PTS`;
  showBanner(quip, sub, 1.8, 'good');
  const left = targets.list.filter((x) => x.alive).length;
  if (!left) {
    cannon.waveT = 2.8;
    setTimeout(() => {
      if (settings.combat && game.state === 'play') showBanner(`Vague ${cannon.wave} nettoyée !`, `${cannon.score.toLocaleString('fr-FR')} pts · prochains zigotos en approche`, 1.8, 'good');
    }, 550);
  }
  updateCombatHud();
}

function updateTargets(h) {
  const P = drone.pos, fwd = cannonAim(_cFwd), ck = cityK(), hitR = TGT_R * ck;
  for (const t of targets.list) {
    if (!t.alive) {                                                     // spiraling down in flames, then a SECOND giant ground blast!
      if (!t.fall) continue;
      t.vel.y -= G * h; t.vel.multiplyScalar(1 - 0.45 * h); t.pos.addScaledVector(t.vel, h);
      let landed = null; collideSphere(t.pos, 0.08 * ck, (n) => { landed = landed || n.clone(); });
      t.g.rotation.x += t.spinX * h; t.g.rotation.z += t.spinZ * h; t.g.position.copy(t.pos);
      if (Math.random() < 0.85) burst(fxFire, t.pos, 1, { speed: 0.35 * ck, life: 0.35, size: [0.06 * ck, 0.16 * ck], c0: [1.7, 0.95, 0.3], c1: [0.7, 0.12, 0.02], drag: 2 });
      if (Math.random() < 0.65) burst(fxSmoke, t.pos, 1, { speed: 0.25 * ck, life: 2.2, size: [0.08 * ck, 0.45 * ck], c0: [0.14, 0.13, 0.12], c1: [0.35, 0.34, 0.33], drag: 1.5, up: 0.45 * ck, alpha: 0.72 });
      if (landed || t.pos.y < world.bounds.min.y) {
        t.fall = false;
        explode(t.pos.clone(), landed || _cUp, 1.55, true, t.foe.id);
        t.g.visible = false;
      }
      continue;
    }
    const toMe = _a.copy(P).sub(t.pos), dist = toMe.length();
    // In huge Marseille, relocate far-away antagonists smoothly into the player's current neighborhood so the sky always stays lively
    if (world.city && dist > 62) {
      const ahead = _cTmp.copy(P).addScaledVector(fwd, 18);
      const p = randomSpot(ahead, 6, 22) || randomSpot(P, 8, 24);
      if (p) { t.pos.copy(p); t.goal.copy(p); t.spawnT = 0.5; }
    }
    t.spawnT = Math.max(0, t.spawnT - h);
    t.g.scale.setScalar(ck * (1 - t.spawnT / 0.55 * 0.88));
    t.retarget -= h;
    if (t.retarget <= 0 || t.pos.distanceTo(t.goal) < 0.35 * ck) {
      const nearRad = world.city ? 28 : 9;
      const g = randomSpot(dist < nearRad ? P : t.pos, world.city ? 5 : 1.2, world.city ? 24 : 3.8) || randomSpot(t.pos, 2, 6);
      if (g) t.goal.copy(g); t.retarget = rand(1.8, 3.8);
    }
    const aimed = dist < (world.city ? 38 : 12) && -toMe.dot(fwd) / Math.max(dist, 0.01) > 0.96;
    if (aimed && t.dodge <= -0.4 && Math.random() < 1.35 * h) { t.dodge = rand(0.45, 0.85); t.dodgeDir = Math.random() < 0.5 ? -1 : 1; }
    t.dodge -= h;
    const want = _b.copy(t.goal).sub(t.pos); const wl = want.length();
    want.multiplyScalar(wl > 0.01 ? Math.min(1.25 * t.speed, wl * 1.45) / wl : 0);
    want.x += Math.sin(t.bob * 1.3) * 0.35 * ck; want.z += Math.cos(t.bob * 1.1) * 0.35 * ck;
    if (t.dodge > 0) { _c.set(-toMe.z, 0, toMe.x).normalize().multiplyScalar(2.1 * ck * t.dodgeDir); want.add(_c); want.y += 0.35 * ck * t.dodgeDir; }
    if (dist < 1.3 * ck) want.addScaledVector(toMe, -1.6 * ck / Math.max(dist, 0.2));
    t.vel.lerp(want, clamp(3.4 * h, 0, 1)); t.bob += h * 2.6;
    const next = _c.copy(t.pos).addScaledVector(t.vel, 0.25);
    if (!freeAir(next.x, next.y, next.z, 0.16 * ck)) { t.vel.multiplyScalar(-0.3); t.retarget = 0; }
    t.pos.addScaledVector(t.vel, h); collideSphere(t.pos, hitR, () => { t.retarget = 0; });
    t.g.position.set(t.pos.x, t.pos.y + Math.sin(t.bob) * 0.04 * ck, t.pos.z);
    // Face flight direction (or cheeky look at player when close)
    const lookX = t.vel.lengthSq() > 0.15 ? t.vel.x : -toMe.x;
    const lookZ = t.vel.lengthSq() > 0.15 ? t.vel.z : -toMe.z;
    const look = Math.atan2(-lookX, -lookZ);
    t.yaw += Math.atan2(Math.sin(look - t.yaw), Math.cos(look - t.yaw)) * clamp(3.5 * h, 0, 1);
    t.g.rotation.set(0, t.yaw, 0);
    t.g.rotateX(clamp(-t.vel.length() * 0.12, -0.32, 0.15));

    // Animate character-specific comedy details!
    for (const r of t.rotors) r.rotation.y += h * 28;
    if (t.wings.length) {
      const flap = Math.sin(t.bob * 3.8) * 0.62;
      for (const w of t.wings) w.piv.rotation.z = w.sd * flap;
    }
    if (t.tail) t.tail.rotation.y = Math.sin(t.bob * 5.2) * 0.42;
    if (t.beaconL && t.beaconR) {
      const alt = Math.sin(t.bob * 6.5) > 0;
      t.beaconL.visible = alt; t.beaconR.visible = !alt;
    }
    if (t.exhaustPos && Math.random() < 12 * h) {
      _cTmp.copy(t.exhaustPos).multiplyScalar(ck).applyEuler(t.g.rotation).add(t.g.position);
      burst(fxSpark, _cTmp, 1, { speed: 0.9 * ck, life: 0.2, size: [0.024 * ck, 0.006 * ck], c0: [2.0, 1.1, 0.3], c1: [0.8, 0.2, 0.0], drag: 3 });
    }
    t.eyeMat.emissiveIntensity = 2.2 + 0.9 * Math.sin(t.bob * 4) + (cannon.lock === t ? 3.2 : 0);
  }
}

/* ---- HUD: crosshair where shells will go, lock box with target name, hit marker, screen flash */
const hud = { cross: $('reticle'), lock: $('lockbox'), mark: $('hitmark'), flash: $('screenflash'), info: $('osd-targets'), markT: 0 };
function hitMarker(text, pts) { hud.markT = 0.72; hud.mark.textContent = `+${pts}${text ? ' · ' + text : ''}`; }
function updateCombatHud() {
  hud.info.hidden = !settings.combat || !cannon.wave;
  const alive = targets.list.filter((t) => t.alive).length;
  hud.info.textContent = `Combat · Vague ${cannon.wave} · ${alive} cible${alive > 1 ? 's' : ''} · ${cannon.score.toLocaleString('fr-FR')} pts${cannon.combo > 1 && cannon.comboT > 0 ? ' · ×' + cannon.combo : ''}`;
}
const _sp = { x: 0, y: 0 };
function project(p, out) { _a.copy(p).project(camera); out.x = (_a.x * 0.5 + 0.5) * window.innerWidth; out.y = (-_a.y * 0.5 + 0.5) * window.innerHeight; return _a.z < 1; }
function drawCombatHud(dt) {
  const on = settings.combat && game.state === 'play';
  hud.cross.hidden = !on;
  if (on) {
    const p = muzzle(_cMuz).addScaledVector(cannonAim(_cAim), 6);
    if (project(p, _sp)) hud.cross.style.transform = `translate(${_sp.x}px,${_sp.y}px)`;
    hud.cross.classList.toggle('locked', !!cannon.lock);
  }
  const t = cannon.lock;
  if (on && t && t.alive && project(t.pos, _sp)) {
    hud.lock.hidden = false;
    const s = clamp((world.city ? 150 : 60) / Math.max(0.3, camera.position.distanceTo(t.pos)), 30, 96);
    hud.lock.style.transform = `translate(${_sp.x}px,${_sp.y}px)`;
    hud.lock.style.width = hud.lock.style.height = `${s}px`;
    if (hud.lock.dataset.lbl !== t.foe.short) { hud.lock.dataset.lbl = t.foe.short; }
  } else {
    hud.lock.hidden = true;
  }
  hud.markT -= dt; hud.mark.style.opacity = String(clamp(hud.markT * 2.6, 0, 1));
  if (hud.markT > 0) hud.mark.style.transform = `translate(${window.innerWidth / 2}px,${window.innerHeight / 2 - 64 - (0.72 - hud.markT) * 65}px)`;
  cannon.flashA = Math.max(0, cannon.flashA - dt * 2.4); hud.flash.style.opacity = String(cannon.flashA);
}

/* ---- per tick (STRICTLY gated on settings.combat!) */
function updateCannon(h) {
  if (!settings.combat) return;
  if (game.state === 'play') {
    cannon.cd -= h; const inp = fireWanted();
    cannon.tilt = clamp(cannon.tilt + inp.tilt * 0.9 * h, -0.35, 0.7);
    findLock();
    if (inp.want && cannon.cd <= 0 && drone.state === 'fly' && !liv.fireHeld && !(livOn() && (liv.state === 'drop' || liv.shot))) { fire(); cannon.cd = FIRE_CD; }
    cannon.comboT -= h; if (cannon.comboT <= 0 && cannon.combo) { cannon.combo = 0; updateCombatHud(); }
    if (cannon.waveT > 0) { cannon.waveT -= h; if (cannon.waveT <= 0) spawnWave(); }
  } else cannon.mouseDown = false;

  const ck = cityK(), hitRad = (TGT_R + 0.08) * ck;
  for (let i = cannon.shells.length - 1; i >= 0; i--) {
    const s = cannon.shells[i]; s.life -= h;
    if (s.target && s.target.alive) {                                   // homing: steer aggressively onto locked target
      const want = _a.copy(s.target.pos).sub(s.p).normalize(), cur = _b.copy(s.v).normalize(), ang = Math.acos(clamp(cur.dot(want), -1, 1)), turn = Math.min(1, (5.2 * h) / Math.max(ang, 1e-4));
      if (ang < 1.35) s.v.copy(cur.lerp(want, turn).normalize().multiplyScalar(s.v.length()));
    }
    s.v.y -= G * h; s.prev.copy(s.p); s.p.addScaledVector(s.v, h); s.m.position.copy(s.p);
    burst(fxSpark, s.p, 2, { speed: 0.2 * ck, life: 0.18, size: [0.022 * ck, 0.005 * ck], c0: [1.9, 1.2, 0.4], c1: [0.7, 0.15, 0], drag: 4 });
    let hitN = null, at = null;
    for (const t of targets.list) {
      if (!t.alive) continue;
      const seg = _a.copy(s.p).sub(s.prev), l2 = seg.lengthSq(), u = l2 > 1e-9 ? clamp(_b.copy(t.pos).sub(s.prev).dot(seg) / l2, 0, 1) : 0;
      if (_c.copy(s.prev).addScaledVector(seg, u).distanceTo(t.pos) < hitRad) { at = _c.clone(); break; }
    }
    if (!at) { const q = _cTmp.copy(s.p); collideSphere(q, SHELL_R, (n) => { hitN = hitN || n.clone(); }); if (hitN) at = q.clone(); }
    if (!at && feuBlocks(s.p)) at = s.p.clone();
    if (!at && s.life <= 0) at = s.p.clone();
    if (at) { cgroup.remove(s.m); cannon.shells.splice(i, 1); explode(at, hitN, 1.15, !!hitN); }
  }
  for (const c of chunks) {
    c.life -= h; if (c.life <= 0) { c.m.visible = false; continue; } if (c.still) continue;
    c.v.y -= (c.flutter ? G * 0.26 : G) * h;
    c.v.multiplyScalar(1 - (c.flutter ? 1.8 : 0.4) * h);
    if (c.flutter) { c.v.x += Math.sin(c.life * 9 + c.w.x) * 0.25 * h; c.v.z += Math.cos(c.life * 8 + c.w.z) * 0.25 * h; }
    c.m.position.addScaledVector(c.v, h);
    collideSphere(c.m.position, 0.015, (n) => { const vn = c.v.dot(n); if (vn < 0) { c.v.addScaledVector(n, -1.4 * vn).multiplyScalar(0.5); c.w.multiplyScalar(0.55); if (c.v.length() < 0.12 && n.y > 0.6) c.still = true; } });
    c.m.rotation.x += c.w.x * h; c.m.rotation.y += c.w.y * h; c.m.rotation.z += c.w.z * h;
    if (c.burn > 0) { c.burn -= h; if (Math.random() < 0.45) burst(fxFire, c.m.position, 1, { speed: 0.1, life: 0.24, size: [0.025 * ck, 0.055 * ck], c0: [1.5, 0.75, 0.2], c1: [0.5, 0.1, 0], drag: 2, up: 0.22 * ck }); }
  }
  updateTargets(h);
  if (game.state === 'play') updateCombatHud();
}

/* ---- per frame (real time): particles, lights, shockwaves, slow motion, HUD */
function updateCannonFx(dt) {
  const sim = dt * cannon.timeScale;
  const uScale = window.innerHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * DEG / 2));
  for (const e of [fxSpark, fxFire, fxSmoke]) {
    if (!e.active) continue;
    e.mat.uniforms.uScale.value = uScale;
    stepEmitter(e, sim);
  }
  for (const s of blasts) { if (s.l.intensity > 0.01) { s.t += sim; s.l.intensity = s.peak * Math.exp(-s.t * 8.5); if (s.l.intensity < 0.01) s.l.intensity = 0; } }
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i]; w.t += sim; const k = w.t / w.dur;
    const sc = w.r * (0.14 + 0.86 * Math.sqrt(Math.min(1, k)));
    w.m.scale.setScalar(sc);
    if (w.ring) w.m.scale.z = sc * 0.4;
    w.m.material.opacity = w.op * Math.max(0, 1 - k * k);
    if (k >= 1) { cgroup.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
  }
  cannon.slowT -= dt; cannon.timeScale = cannon.slowT > 0 ? 0.34 : Math.min(1, cannon.timeScale + dt * 3.2);
  drawCombatHud(dt);
}

/* === 10-monde.js === */
/* ------------------------------------------------------------------ world level: Le Carton inside Marseille
   The scanned office is set in the 1:1 city on the 2nd floor of its building (BD TOPO), the barred corridor window
   on the courtyard side as the way out. The scan is cropped to the office (what the phone saw through the
   glass would hang in the street), the window opening is emptied of its bars, and the city leaves out every wall
   piece that would stand inside the office or across the opening. Constants are in the scan file's own frame
   (metres, Y up) and in the city frame at 1:1 (game axes: x east, z south, origin at 18 rue d'Italie). */
const MONDE = {
  file: 'le-carton.spz', name: 'Le Carton → Marseille',
  win: [0.19, 0.70, 1.25], n: [0, 0, 1], wall: 0.4,                     // the window (bars, glass) and its outward normal, square to the scanned walls; outer face 40 cm further
  hole: { x0: -0.45, x1: 0.65, y0: 0.10, y1: 1.88, z0: 1.02 },          // the opening, measured on the scan: 1.1 m wide, sill 1 m above the floor
  outline: [[-2.9, 1.45], [8.75, 1.45], [8.75, -10.4], [2.55, -10.4], [2.55, -4.25], [-2.9, -4.25]],   // the office in plan: corridor and kitchen, open space
  parts: [[-2.55, 1.1, 8.4, -3.9], [2.9, -3.8, 8.4, -10.05]],          // the same as two convex blocks, a little inside the walls: city walls in there are left out
  skin: [0.651, 0.592, 0.526],                                         // colour of the scanned walls, for the opaque shell behind them
  yRange: [-1.6, 2.7],
  bldg: 1008, storey: 2,                                               // the office is on the 2nd floor (deuxième étage) of its building
  facade: { a: [-15.82, -6.96], b: [-7.22, 8.34], t: 0.5 },             // courtyard side of building 1008 (the window opens on the court); office centred along it
  street: { a: [6.68, 10.74], b: [-5.72, -11.26] },                     // rue d'Italie front of the same building: storey heights, and the course
};
function mondeYaw() {                                                    // turn the scan so the window faces out of the facade
  const [ax, az] = MONDE.facade.a, [bx, bz] = MONDE.facade.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  return Math.atan2(-dz, dx) - Math.atan2(MONDE.n[0], MONDE.n[2]);      // outward normal of a→b is (-dz, dx): the street side
}
function offsetPoly(P, g) {                                              // outline moved outwards by g (inwards if negative), mitred corners
  let A = 0; for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]; A += x0 * z1 - x1 * z0; }
  const sg = A > 0 ? 1 : -1, N = P.map((p, i) => { const q = P[(i + 1) % P.length], ex = q[0] - p[0], ez = q[1] - p[1], L = Math.hypot(ex, ez) || 1; return [sg * ez / L, -sg * ex / L]; });
  return P.map((p, i) => { const a = N[(i + P.length - 1) % P.length], b = N[i], d = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] + g * (a[0] + b[0]) / d, p[1] + g * (a[1] + b[1]) / d]; });
}
function mondeOfficePoly(grow) {                                         // the office outline in world x, z, grown (or shrunk) by `grow` metres
  const m = scan.mesh; m.updateMatrixWorld(true);
  return offsetPoly(MONDE.outline, grow).map(([x, z]) => { const v = new V3(x, 0, z).applyMatrix4(m.matrixWorld); return [v.x, v.z]; });
}
function inPoly(P, x, z) {
  let inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; }
  return inside;
}
/* SPZ (v2/v3) filtered row by row: positions are decoded only to test them, every stored byte is copied as it is. */
async function spzCrop(gz, keep) {
  const raw = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), dv = new DataView(raw.buffer);
  if (dv.getUint32(0, true) !== 0x5053474e) throw new Error('fichier SPZ illisible');
  const ver = dv.getUint32(4, true), n = dv.getUint32(8, true), sh = raw[12], frac = raw[13]; if (ver < 2) throw new Error('SPZ trop ancien');
  const rb = ver >= 3 ? 4 : 3, shd = [0, 3, 8, 15][sh] * 3, widths = [9, 1, 3, 3, rb, shd], starts = []; let o = 16;
  for (const w of widths) { starts.push(o); o += w * n; }
  const k = 1 / (1 << frac), i24 = (p) => { const v = raw[p] | (raw[p + 1] << 8) | (raw[p + 2] << 16); return (v & 0x800000 ? v - 0x1000000 : v) * k; };
  const idx = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { const p = 16 + i * 9; if (keep(i24(p), i24(p + 3), i24(p + 6))) idx[m++] = i; }
  const out = new Uint8Array(16 + m * widths.reduce((a, b) => a + b, 0)); out.set(raw.subarray(0, 16)); new DataView(out.buffer).setUint32(8, m, true);
  let q = 16; widths.forEach((w, b) => { if (!w) return; const s0 = starts[b]; for (let j = 0; j < m; j++) { const s = s0 + idx[j] * w; out.set(raw.subarray(s, s + w), q); q += w; } });
  const z = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  return { bytes: z, kept: m, total: n };
}
function mondeKeep() {
  const P = offsetPoly(MONDE.outline, 0.12), h = MONDE.hole, [y0, y1] = MONDE.yRange;
  return (x, y, z) => y > y0 && y < y1 && inPoly(P, x, z) && !(x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1 && z > h.z0);
}
function packGround(D, S, x, z) {                                        // the terrain of the pack, before any city is built at that scale
  const Hd = D.head, n = Hd.n, cg = Hd.cs / S, hg = Hd.half / S, z0 = Hd.zmin - Hd.alt0, g = (i) => (z0 + D.dtm[i] / 100) / S;
  const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c;
  return (g(i) * (1 - a) + g(i + 1) * a) * (1 - b) + (g(i + n) * (1 - a) + g(i + n + 1) * a) * b;
}

async function enterMonde() {
  districtsLeave(); const D = await loadCityData('marseille');
  scanStatus('Téléchargement du Carton…');
  const r = await fetch('levels/' + MONDE.file); if (!r.ok) throw new Error(`levels/${MONDE.file} : ${r.status}`);
  scanStatus('Découpe du bureau…');
  const cut = await spzCrop(new Uint8Array(await r.arrayBuffer()), mondeKeep());
  city.data = D;
  await loadScanFile(new File([cut.bytes], 'le-carton-monde.spz'), false, true);
  if (!world.monde) throw new Error(document.getElementById('scan-status').textContent || 'chargement interrompu');
  scanStatus('');
}

/* Called at the end of rebuildScan: the office is in place in the world, the city is put around it. */
function attachMonde() {
  const D = city.data, M = MONDE, mesh = scan.mesh; if (!D || !mesh) return; mesh.updateMatrixWorld(true);
  const W = (x, y, z) => new V3(x, y, z).applyMatrix4(mesh.matrixWorld);
  const [ax, az] = M.facade.a, [bx, bz] = M.facade.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  const yaw = mondeYaw(), ex = Math.cos(yaw), ez = -Math.sin(yaw), ox = M.outline.reduce((s, p) => Math.min(s, p[0]), 1e9), oX = M.outline.reduce((s, p) => Math.max(s, p[0]), -1e9);
  const along = M.win[0] - (ox + oX) / 2;                                // window offset from the office centre, along the wall
  const Flx = ax + (bx - ax) * M.facade.t + ex * along, Flz = az + (bz - az) * M.facade.t + ez * along;
  const wn = M.n, w = M.win, Fw = W(w[0] + wn[0] * M.wall, w[1], w[2] + wn[2] * M.wall);
  // floor height: the storeys the city paints on the street front (ground floor band, then equal upper floors), counted up to the office's
  const [sax, saz] = M.street.a, [sbx, sbz] = M.street.b, Bh = D.head.buildings[M.bldg], gm = Math.max(packGround(D, 1, sax, saz), packGround(D, 1, sbx, sbz)), Hm = Bh[0] - gm;
  const gf = Math.min(4.0, Hm * 0.45), est = Math.max(1, Math.round((Hm - gf - 0.45) / 3.25)), nf = Bh[2] && Math.abs(Bh[2] - 1 - est) <= 1 ? Math.max(1, Bh[2] - 1) : est;
  const floorL = gm + gf + (Hm - gf - 0.45) / nf * (M.storey - 1) + 0.12;   // floor slab a hand above the painted storey line
  const off = new V3(Fw.x - Flx, -floorL, Fw.z - Flz), lift = floorL - packGround(D, 1, Flx, Flz);
  city.mondeLift = lift;
  if (city.key !== 'monde') {
    const loc = (P) => P.map(([x, z]) => [x - off.x, z - off.z]), withC = (c) => ({ ...c, cx: c.poly.reduce((s, p) => s + p[0], 0) / c.poly.length, cz: c.poly.reduce((s, p) => s + p[1], 0) / c.poly.length });
    const h = M.hole, hole = loc([[h.x0 - 0.04, h.z0], [h.x1 + 0.04, h.z0], [h.x1 + 0.04, h.z0 + 1.6], [h.x0 - 0.04, h.z0 + 1.6]].map(([x, z]) => { const v = W(x, 0, z); return [v.x, v.z]; }));
    const yl = (y) => W(0, y, 0).y - off.y;
    const block = ([xa, za, xb, zb]) => loc([[xa, za], [xb, za], [xb, zb], [xa, zb]].map(([x, z]) => { const v = W(x, 0, z); return [v.x, v.z]; }));
    const cuts = [...M.parts.map((b) => withC({ poly: block(b), y0: -0.4 - off.y, y1: scan.H + 0.25 - off.y })), withC({ poly: hole, y0: yl(h.y0) - 0.04, y1: yl(h.y1) + 0.04 })];
    city.mondeHole = { ...cuts[cuts.length - 1] };
    buildCity(D, { S: 1, cuts, key: 'monde' });
    const C = city.col, P = loc(mondeOfficePoly(0.1)); C.ceil = new Float32Array(C.n * C.n).fill(NaN); C.flr = new Float32Array(C.n * C.n).fill(NaN);
    for (let r = 0; r < C.n; r++) for (let c = 0; c < C.n; c++) {                 // roofs above the office are walked on, never felt from below
      const i = r * C.n + c, x = -C.hg + (c + 0.5) * C.cg, z = -C.hg + (r + 0.5) * C.cg;
      if (inPoly(P, x, z)) { if (C.ids[i]) C.ceil[i] = C.roof[i]; C.ids[i] = 0; C.flr[i] = -off.y - 0.02; }   // and the office floor holds the craft up
    }
  }
  const C = city.col;
  mondeSkin(off);
  city.off.copy(off); city.group.position.copy(off); city.group.visible = true;
  world.city = true; world.monde = true; world.groundAt = cityGround; world.surfAt = citySurf; world.name = M.name;
  const lim = C.hg - 1.5, top = 70, x0 = off.x - lim, x1 = off.x + lim, z0 = off.z - lim, z1 = off.z + lim;
  world.bounds.min.set(x0, C.gmin + off.y - 0.5, z0); world.bounds.max.set(x1, top, z1);
  addCollider(x0 - 4, -60, z0 - 4, x1 + 4, top + 50, z0, true); addCollider(x0 - 4, -60, z1, x1 + 4, top + 50, z1 + 4, true);
  addCollider(x0 - 4, -60, z0, x0, top + 50, z1, true); addCollider(x1, -60, z0, x1 + 4, top + 50, z1, true); addCollider(x0 - 4, top, z0 - 4, x1 + 4, top + 4, z1 + 4, true);
  // light: the city's sun and sky; the office keeps its photographed light
  camera.far = 12000; camera.updateProjectionMatrix();
  setShadowBox({ left: -15, right: 15, top: 15, bottom: -15, near: 20, far: 130, bias: -0.0005, normalBias: 0.035 });

  // the course: a lap of the office, out of the window, along the street, over the roofs and back in
  const nW = new V3(wn[0], 0, wn[2]).transformDirection(mesh.matrixWorld).setY(0).normalize();
  const winC = W((M.hole.x0 + M.hole.x1) / 2, (M.hole.y0 + M.hole.y1) / 2, w[2]), yawOut = Math.atan2(nW.x, nW.z);
  const free = (p, r) => { for (let k = 0; k < 14; k++) { const a = k * 0.9, e = (k % 3 - 1) * 0.6; if (pointBlocked(p.x + Math.cos(a) * Math.cos(e) * r, p.y + Math.sin(e) * r, p.z + Math.sin(a) * Math.cos(e) * r)) return false; } return !pointBlocked(p.x, p.y, p.z); };
  const lifted = (p, r) => { for (let k = 0; k < 24 && !free(p, r); k++) p.y += 0.5; return p; };
  // the course outside: into the court, up and over the roof, down to rue d'Italie, along it, back over the roof and in again
  const SL = Math.hypot(sbx - sax, sbz - saz), sd = new V3((sbx - sax) / SL, 0, (sbz - saz) / SL), sn = new V3(-sd.z, 0, sd.x);   // street direction, normal towards the road
  const SA = new V3(sax + off.x, 0, saz + off.z), u = Fw.clone().sub(SA).dot(sd), SF = SA.clone().addScaledVector(sd, u);   // point of the front facing the window
  const roofTop = Bh[0] + off.y, pt = (p, h, ground) => { p.y = (ground ? cityGround(p.x, p.z) : 0) + h; return lifted(p, 1.2); };
  const OUT = [
    pt(Fw.clone().addScaledVector(nW, 2.6), 1.8),
    pt(Fw.clone().addScaledVector(nW, 2.6).addScaledVector(sd, 4), roofTop + 3),
    pt(SF.clone().addScaledVector(sn, 4).addScaledVector(sd, -6), 4, true),
    pt(SF.clone().addScaledVector(sn, 4).addScaledVector(sd, 14), 3, true),
    pt(SF.clone().addScaledVector(sn, -4).addScaledVector(sd, 10), roofTop + 4),
  ];
  const indoor = (world.courses.air || []).map((g) => ({ ...g, ceil: scan.H, out: false }));
  const list = [...indoor.slice(0, 2), { pos: winC.clone().addScaledVector(nW, -0.3).toArray(), yaw: yawOut, r: 0.4, ceil: scan.H, out: false }];
  let prev = winC; for (const p of OUT) { list.push({ pos: p.toArray(), yaw: Math.atan2(p.x - prev.x, p.z - prev.z), r: 1.2, out: true }); prev = p; }
  list.push({ pos: winC.clone().addScaledVector(nW, 2.2).toArray(), yaw: yawOut + Math.PI, r: 0.45, out: true });
  if (indoor[2]) list.push(indoor[2]); else if (indoor[0]) list.push(indoor[0]);
  world.courses.air = list; setGates(isCar() ? world.courses.ground : world.courses.air);
  if (list[0]) world.spawn.yaw = Math.atan2(-(list[0].pos[0] - world.spawn.pos.x), -(list[0].pos[2] - world.spawn.pos.z));
  city.mondeView = { win: winC, n: nW };
  amb.envAt = SF.clone().addScaledVector(sn, 4).setY(cityGround(SF.x + sn.x * 4, SF.z + sn.z * 4) + 2.5); amb.id = rollAmbiance(); amb.played = false; applyAmbiance(); citySun(Fw.x, 2, Fw.z);
}

/* An opaque shell just behind the scanned walls and ceiling: a phone scan is a haze, and with a street behind it the walls
   would show the houses across the road. Plain plaster in the colour of the scan, unlit like the scan, open at the window. */
function mondeSkin(off) {
  mondeSkinClear();
  const P = mondeOfficePoly(0.1), H = scan.ceilY + 0.12, h = city.mondeHole, hole = { ...h, poly: h.poly.map(([x, z]) => [x + off.x, z + off.z]), cx: h.cx + off.x, cz: h.cz + off.z, y0: h.y0 + off.y, y1: h.y1 + off.y };
  const pos = [], quad = (ax, az, bx, bz, y0, y1) => pos.push(ax, y0, az, bx, y1, bz, bx, y0, bz, ax, y0, az, ax, y1, az, bx, y1, bz);
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], ex = bx - ax, ez = bz - az;
    for (const [ta, tb, ya, yb] of cutRects(ax, az, bx, bz, -0.1, H, [hole])) quad(ax + ex * ta, az + ez * ta, ax + ex * tb, az + ez * tb, ya, yb);
  }
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...MONDE.skin, THREE.SRGBColorSpace), side: THREE.DoubleSide, fog: false });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const walls = new THREE.Mesh(geo, mat), ceil = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))), mat);
  ceil.rotation.x = -Math.PI / 2; ceil.position.y = H;
  const flr = ceil.clone(); flr.position.y = -0.06;
  city.mondeSkin = new THREE.Group(); city.mondeSkin.add(walls, ceil, flr); city.mondeSkin.traverse((o) => { o.userData.noAO = true; }); scene.add(city.mondeSkin);
}
function mondeSkinClear() { if (city.mondeSkin) { scene.remove(city.mondeSkin); disposeTree(city.mondeSkin); city.mondeSkin = null; } }

/* === 11-landmarks.js === */
/* ------------------------------------------------------------------ landmarks of the large Marseille level
   What a footprint pushed up to its eaves cannot say: the boats of the Vieux-Port (one per berth the aerial photo shows taken,
   along the pontoons of OpenStreetMap), the mirror canopy of the quai des Belges, and Notre-Dame de la Garde on its hill.
   Sizes are real metres divided by the level's scale S; positions come from the pack. */
function buildLandmarks(D, G, groundAt, segs, spheres, S) {
  const L = D.head.landmarks; if (!L) return;
  const std = (color, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), p = new V3(), eu = new THREE.Euler(), c3 = new THREE.Color();
  // ---- boats
  if (D.boats && D.boats.length) {
    const B = D.boats, nb = B.length / 7, sh = new THREE.Shape();
    sh.moveTo(-0.5, -0.13); sh.lineTo(-0.5, 0.13); sh.quadraticCurveTo(-0.05, 0.19, 0.2, 0.13); sh.quadraticCurveTo(0.42, 0.07, 0.5, 0); sh.quadraticCurveTo(0.42, -0.07, 0.2, -0.13); sh.quadraticCurveTo(-0.05, -0.19, -0.5, -0.13);
    const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 5 }); hullGeo.rotateX(-Math.PI / 2);
    const deckGeo = new THREE.ShapeGeometry(sh, 5); deckGeo.rotateX(-Math.PI / 2); deckGeo.scale(0.9, 1, 0.86); deckGeo.translate(0, 0.114, 0);
    const hulls = new THREE.InstancedMesh(hullGeo, std(0xffffff, 0.35), nb), decks = new THREE.InstancedMesh(deckGeo, std(0xb9a27c, 0.9), nb), cabins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xf4f4f0, 0.4), nb);
    const ns = Array.from({ length: nb }, (_, i) => B[i * 7 + 4]).filter(Boolean).length, masts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 1, 6), std(0xd9dcdf, 0.3, 0.6), ns), booms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), std(0xffffff, 0.8), ns), glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0x1c2a33, 0.15, 0.4), nb - ns);
    const HULLS = [0xffffff, 0xf7f4ec, 0xffffff, 0x1d2f4f, 0xfafafa, 0xe9e2d0, 0x9b1c1c, 0xffffff], COVERS = [0x1f3f77, 0xf2f2ee, 0x7a1f1f, 0x1f3f77, 0x2f5d3a]; let si = 0, mi = 0;
    for (let i = 0; i < nb; i++) {
      const x = B[i * 7] / S, z = -B[i * 7 + 1] / S, a = B[i * 7 + 2], len = B[i * 7 + 3] / S, sail = B[i * 7 + 4] > 0, mast = B[i * 7 + 5] / S, r = B[i * 7 + 6], y = groundAt(x, z) - 0.02 * len;
      q.setFromEuler(eu.set(0, a, (r - 0.5) * 0.05)); const fwd = new V3(Math.cos(a), 0, -Math.sin(a));
      hulls.setMatrixAt(i, m4.compose(p.set(x, y, z), q, sc.set(len, len, len * (sail ? 1 : 1.15)))); hulls.setColorAt(i, c3.set(HULLS[(r * 97 | 0) % HULLS.length])); decks.setMatrixAt(i, m4.compose(p.set(x, y, z), q, sc.set(len, len, len * (sail ? 1 : 1.15))));
      if (sail) {
        cabins.setMatrixAt(i, m4.compose(p.set(x, y + 0.145 * len, z).addScaledVector(fwd, -0.02 * len), q, sc.set(0.34 * len, 0.06 * len, 0.17 * len)));
        const mp = new V3(x, y + 0.11 * len, z).addScaledVector(fwd, 0.08 * len); masts.setMatrixAt(si, m4.compose(p.copy(mp).setY(mp.y + mast / 2), q, sc.set(0.014 * len, mast, 0.014 * len)));
        const bq = new THREE.Quaternion().setFromEuler(eu.set(0, a, Math.PI / 2)); booms.setMatrixAt(si, m4.compose(p.copy(mp).setY(mp.y + 0.13 * len).addScaledVector(fwd, -0.19 * len), bq, sc.set(0.035 * len, 0.36 * len, 0.035 * len))); booms.setColorAt(si, c3.set(COVERS[(r * 53 | 0) % COVERS.length])); si++;
        segs.push([mp.x, mp.z, mp.x, mp.z, y, mp.y + mast, 0.2 / S]);
      } else {
        cabins.setMatrixAt(i, m4.compose(p.set(x, y + 0.2 * len, z).addScaledVector(fwd, 0.02 * len), q, sc.set(0.36 * len, 0.17 * len, 0.25 * len)));
        glass.setMatrixAt(mi++, m4.compose(p.set(x, y + 0.235 * len, z).addScaledVector(fwd, 0.05 * len), q, sc.set(0.32 * len, 0.07 * len, 0.255 * len)));
      }
      spheres.push([x, y + 0.1 * len, z, 0.2 * len]);
    }
    for (const m of [hulls, decks, cabins, masts, booms, glass]) { m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; G.add(m); }
  }
  // ---- the Ombrière: a mirror on eight slender posts, open underneath
  city.mirror = null;
  if (L.ombriere) {
    const O = L.ombriere, top = O.top / S, pts = O.ring.map(([x, z]) => new THREE.Vector2(x / S, -z / S)), slab = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.3 / S, bevelEnabled: false });
    slab.rotateX(-Math.PI / 2); const cx = O.ring.reduce((s, v) => s + v[0], 0) / O.ring.length / S, cz = O.ring.reduce((s, v) => s + v[1], 0) / O.ring.length / S, gy = groundAt(cx, cz), ty = Math.max(top, gy + 5.5 / S);
    const mesh = new THREE.Mesh(slab, new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: 1, roughness: 0.05, envMapIntensity: 1.3 })); mesh.position.y = ty - 0.3 / S; mesh.castShadow = true; G.add(mesh);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13 / S, 0.13 / S, 1, 8), std(0xcfd6da, 0.2, 0.9), 8); let k = 0;
    for (let i = 0; i < O.ring.length && k < 8; i++) { const a = O.ring[i], b = O.ring[(i + 1) % O.ring.length]; for (const t of [0.12, 0.62]) { const x = ((a[0] + (b[0] - a[0]) * t) / S - cx) * 0.86 + cx, z = ((a[1] + (b[1] - a[1]) * t) / S - cz) * 0.86 + cz, g = groundAt(x, z); posts.setMatrixAt(k++, m4.compose(p.set(x, (g + ty) / 2, z), q.identity(), sc.set(1, ty - g, 1))); segs.push([x, z, x, z, g, ty, 0.2 / S]); } }
    posts.count = k; posts.castShadow = true; G.add(posts); L.ombriere.y = ty;
    // the underside is a real mirror, as on the quay: the scene is drawn once more from below the plane, only when the canopy is near and seen from under
    const mirror = new Reflector(new THREE.ShapeGeometry(new THREE.Shape(O.ring.map(([x, z]) => new THREE.Vector2(x / S, z / S)))), { textureWidth: 1024, textureHeight: 1024, color: 0xc4ccd2, multisample: 0, clipBias: 0.003 });
    mirror.rotation.x = Math.PI / 2; mirror.position.y = ty - 0.3 / S - 0.004; mirror.userData.noAO = true; G.add(mirror); city.mirror = { mesh: mirror, x: cx, z: cz, y: mirror.position.y };
  }
  // ---- Notre-Dame de la Garde: striped tower, gilded statue, nave, dome and apse, on the terrace the LiDAR gives
  if (L.ndg) {
    const N = L.ndg, g = new THREE.Group(), k = (N.top - N.base) / 64.7 / S, base = N.base / S;
    const stripes = (h) => { const c = newCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = '#ece5d2'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#8a9a8c'; x.fillRect(0, 0, 64, 20); x.fillStyle = 'rgba(90,80,60,0.12)'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 20, 1, 44); const t = toTex(c, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, Math.max(1, Math.round(h / 1.6))); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); };
    const box = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * k, h * k, d * k), mat); m.position.set(x * k, (y + h / 2) * k, z * k); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const stone = std(0xe9e1cd, 0.85), dark = std(0x39403c, 0.6), lead = std(0x8d948f, 0.6, 0.2), gold = new THREE.MeshStandardMaterial({ color: 0xe0b23c, metalness: 1, roughness: 0.28, emissive: 0x3a2a05 }); amb.night.push({ mat: gold, key: 'emissiveIntensity', day: 1, night: 14 });
    box(9.5, 32, 9.5, 0, 0, 0, stripes(32)); box(10.3, 1.2, 10.3, 0, 32, 0, stone); box(7.6, 9, 7.6, 0, 33.2, 0, stripes(9)); for (const [dx, dz] of [[3.85, 0], [-3.85, 0], [0, 3.85], [0, -3.85]]) box(dx ? 0.3 : 3.2, 6, dx ? 3.2 : 0.3, dx, 34.5, dz, dark);      // tower, belfry, its openings
    box(8.4, 1, 8.4, 0, 42.2, 0, stone); const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * k, 2.9 * k, 10.5 * k, 12), stone); ped.position.y = (43.2 + 5.25) * k; ped.castShadow = true; g.add(ped);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * k, 1.9 * k, 8.4 * k, 12), gold); body.position.y = (53.7 + 4.2) * k; const head = new THREE.Mesh(new THREE.SphereGeometry(0.85 * k, 12, 8), gold); head.position.y = (53.7 + 9.2) * k;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7 * k, 1.3 * k, 8), gold); crown.position.y = (53.7 + 10.5) * k; const child = new THREE.Mesh(new THREE.SphereGeometry(0.6 * k, 10, 8), gold); child.position.set(0.9 * k, (53.7 + 7.2) * k, 0.5 * k); for (const m of [body, head, crown, child]) { m.castShadow = true; g.add(m); }
    box(31, 14, 15, 21, 0, 0, stripes(14)); box(31, 7.5, 23, 21, 0, 0, stripes(8));                                                    // nave and its aisles
    const gable = new THREE.Shape([new THREE.Vector2(-7.9, 0), new THREE.Vector2(7.9, 0), new THREE.Vector2(0, 5)]), roof = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 31.5 * k / k, bevelEnabled: false }), lead);
    roof.scale.setScalar(k); roof.rotation.y = Math.PI / 2; roof.position.set(5.2 * k, 14 * k, 0); roof.castShadow = true; g.add(roof);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.2 * k, 5.2 * k, 7 * k, 8), stripes(7)); drum.position.set(31 * k, 17.5 * k, 0); const dome = new THREE.Mesh(new THREE.SphereGeometry(5.3 * k, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lead); dome.position.set(31 * k, 21 * k, 0);
    const lant = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * k, 0.8 * k, 2.6 * k, 8), stone); lant.position.set(31 * k, 27.3 * k, 0); const apse = new THREE.Mesh(new THREE.CylinderGeometry(6.2 * k, 6.2 * k, 12 * k, 14, 1, false, 0, Math.PI), stripes(12)); apse.position.set(36.5 * k, 6 * k, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(6.2 * k, 14, 6, 0, Math.PI, 0, Math.PI / 2), lead); cap.position.set(36.5 * k, 12 * k, 0); for (const m of [drum, dome, lant, apse, cap]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(N.x / S, base, N.z / S); g.rotation.y = Math.atan2(-N.ax[1], N.ax[0]); G.add(g);
  }
}
/* The canopy holds what lands on it and lets through what flies under. */
function landmarkCollision(D, C, S) {
  const O = D.head.landmarks && D.head.landmarks.ombriere; if (!O || O.y === undefined) return;
  const P = O.ring.map(([x, z]) => [x / S, z / S]), xs = P.map((v) => v[0]), zs = P.map((v) => v[1]); C.ceil = C.ceil || new Float32Array(C.n * C.n).fill(NaN); C.flr = C.flr || new Float32Array(C.n * C.n).fill(NaN);
  for (let r = Math.max(0, Math.floor((Math.min(...zs) + C.hg) / C.cg)); r <= Math.min(C.n - 1, Math.ceil((Math.max(...zs) + C.hg) / C.cg)); r++) for (let c = Math.max(0, Math.floor((Math.min(...xs) + C.hg) / C.cg)); c <= Math.min(C.n - 1, Math.ceil((Math.max(...xs) + C.hg) / C.cg)); c++)
    if (inPoly(P, -C.hg + (c + 0.5) * C.cg, -C.hg + (r + 0.5) * C.cg)) C.ceil[r * C.n + c] = O.y;
}

/* === 12-streets.js === */
// Street name and house number under the craft: road centre lines carry the street (BD TOPO), the numbers come from the Base Adresse Nationale.
const streetView = { ix: null, cur: -1, text: '', t: 0 };
const REP_LABEL = ['', ' bis', ' ter', ' quater', 'A', 'C', 'D', 'E'];

function buildStreetIndex(D, H) {
  const S = H.S; streetView.ix = null; streetView.cur = -1; streetView.text = '';
  if (!H.streets || !H.streets.length) return;
  const half = H.half / S, cs = 24 / S, nc = Math.ceil(2 * half / cs), cellOf = (x, z) => { const c = Math.floor((x + half) / cs), r = Math.floor((z + half) / cs); return c < 0 || r < 0 || c >= nc || r >= nc ? -1 : r * nc + c; };
  const segs = [], roadCell = new Map(), addrCell = new Map(), put = (m, k, v) => { const a = m.get(k); if (a) { if (a[a.length - 1] !== v) a.push(v); } else m.set(k, [v]); };
  for (const r of H.roads || []) {
    if (!(r.s >= 0)) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const ax = r.pts[i][0], az = r.pts[i][1], bx = r.pts[i + 1][0], bz = r.pts[i + 1][1], L = Math.hypot(bx - ax, bz - az), id = segs.length / 5; segs.push(ax, az, bx, bz, r.s);
      for (let t = 0, n = Math.max(1, Math.ceil(L / (cs * 0.5))); t <= n; t++) { const k = cellOf(ax + (bx - ax) * t / n, az + (bz - az) * t / n); if (k >= 0) put(roadCell, k, id); }
    }
  }
  const A = D.addr || new Int16Array(0), na = A.length / 4;
  for (let i = 0; i < na; i++) { const k = cellOf(A[i * 4] / 2 / S, A[i * 4 + 1] / 2 / S); if (k >= 0) put(addrCell, k, i); }
  streetView.ix = { S, cs, nc, half, cellOf, segs: new Float32Array(segs), roadCell, addrCell, A, names: H.streets };
}

// The street the point is on (nearest named centre line within 30 m, the current one favoured so the label does not flicker at crossings) and the nearest number on it.
function streetAt(x, z) {
  const X = streetView.ix; if (!X) return '';
  const S = X.S, c0 = Math.floor((x + X.half) / X.cs), r0 = Math.floor((z + X.half) / X.cs); let best = 30 / S, street = -1;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= X.nc || r >= X.nc) continue; const list = X.roadCell.get(r * X.nc + c); if (!list) continue;
    for (const id of list) {
      const ax = X.segs[id * 5], az = X.segs[id * 5 + 1], bx = X.segs[id * 5 + 2], bz = X.segs[id * 5 + 3], s = X.segs[id * 5 + 4], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)); let d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (s === streetView.cur) d -= 5 / S;
      if (d < best) { best = d; street = s; }
    }
  }
  let num = -1, nd = (street >= 0 ? 45 : 28) / S, ns = street;
  for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
    const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= X.nc || r >= X.nc) continue; const list = X.addrCell.get(r * X.nc + c); if (!list) continue;
    for (const i of list) { const s = X.A[i * 4 + 3] & 4095; if (street >= 0 && s !== street) continue; const d = Math.hypot(X.A[i * 4] / 2 / S - x, X.A[i * 4 + 1] / 2 / S - z); if (d < nd) { nd = d; num = i; ns = s; } }
  }
  streetView.cur = ns; if (ns < 0) return '';
  return num >= 0 ? `${X.A[num * 4 + 2]}${REP_LABEL[(X.A[num * 4 + 3] >> 12) & 7]} ${X.names[ns]}` : X.names[ns];
}

function updateStreetOsd(dt) {
  const el = $('osd-street'); if (!el) return;
  const on = settings.streetNames && world.city && !!streetView.ix; if (el.hidden === on) el.hidden = !on; if (!on) return;
  if ((streetView.t -= dt) > 0) return; streetView.t = 0.25;
  const inside = world.monde && drone.pos.y < city.off.y - 1;                   // still in the office: nothing to say
  const txt = inside ? '' : streetAt(drone.pos.x - city.off.x, drone.pos.z - city.off.z);
  if (txt !== streetView.text) { streetView.text = txt; el.textContent = txt; el.style.visibility = txt ? 'visible' : 'hidden'; }
}

function setStreetNames(on) {
  settings.streetNames = on; store.set('drone-bureau-rues', on ? 'oui' : 'non');
  const b = $('btn-street'); if (b) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Adresse : rue et numéro affichés' : 'Adresse : masquée'; }
}

/* === 13-monuments.js === */
/* ------------------------------------------------------------------ monuments of the large Marseille level
   Hand-built models for what an extruded footprint cannot say: the twin spires of the Réformés, the Porte d'Aix one can fly through,
   the Cantini fountain of place Castellane, the striped domes of the Major, the steps of Saint-Charles, the Monument des Mobiles.
   Each is placed, turned and sized from the pack (OpenStreetMap outline, LiDAR heights); the models are written in real metres
   in a frame whose +X is the monument's front, then scaled by 1/S. */
/* A hand-built monument is a hundred small parts; drawn one by one they cost the processor far more than they are worth.
   The parts that never move and share a material are welded into one mesh (same look, same shadows): a monument is then a handful of draw calls.
   Left alone: instanced meshes, transparent or multi-material parts, anything with children or marked userData.keep. */
const STATIC_MONUMENTS = new Set(['reformes', 'aix', 'mobiles', 'major', 'escalier', 'tour', 'pharo', 'mucem', 'villamed', 'passerelle', 'david', 'lcwing']);
function compactGroup(g) {
  g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), B = new Map(), m4 = new THREE.Matrix4();
  g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || o.userData.keep || o.material.transparent || !o.visible || !o.geometry.attributes.position) return;
    const k = [o.material.uuid, +o.castShadow, +o.receiveShadow, +!!o.userData.noAO, o.renderOrder, Object.keys(o.geometry.attributes).sort().join()].join('|'), L = B.get(k); if (L) L.push(o); else B.set(k, [o]); });
  for (const L of B.values()) { if (L.length < 2) continue;
    const geos = L.map((o) => { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); return q; }), merged = mergeGeometries(geos, false); if (!merged) continue;
    const o0 = L[0], m = new THREE.Mesh(merged, o0.material); m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.renderOrder = o0.renderOrder; if (o0.userData.noAO) m.userData.noAO = true;
    for (const o of L) o.parent.remove(o); for (const q of geos) q.dispose(); g.add(m); }
}
function buildMonuments(D, G, groundAt, segs, spheres, S) {
  const LM = D.head.landmarks, list = LM && LM.models; if (!list) return;
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const mk = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (g, w, h, d, x, y, z, mat) => mk(g, new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);                       // y: the bottom
  const cyl = (g, rb, rt, h, x, y, z, mat, seg = 16) => mk(g, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z);
  const prism = (g, w, h, len, x, y, z, mat, alongX = true) => {                                                               // a gable roof: ridge along X (or Z)
    const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
    if (alongX) geo.rotateY(Math.PI / 2); return mk(g, geo, mat, x, y, z); };
  const place = (g, M, sink = 0) => { if (STATIC_MONUMENTS.has(M.type)) compactGroup(g); g.scale.setScalar(1 / S); g.position.set(M.x / S, M.base / S - sink / S, M.z / S); g.rotation.y = Math.atan2(-M.ax[1], M.ax[0]); G.add(g); };
  const world = (M, lx, lz) => { const c = M.ax[0], s = M.ax[1]; return [(M.x + lx * c - lz * s) / S, (M.z + lx * s + lz * c) / S]; };          // model metres -> level axes (the frame turned so that +X is ax)
  const capsule = (M, x0, z0, x1, z1, y0, y1, r) => { const a = world(M, x0, z0), b = world(M, x1, z1); segs.push([a[0], a[1], b[0], b[1], (M.base + y0) / S, (M.base + y1) / S, r / S]); };
  // stone with courses, and openings drawn on it: [x, y, w, h, kind] in metres from the bottom left; kind: 'lancet', 'door', 'rose', 'arch', 'louvre', 'panel'
  const wall = (wM, hM, base, open = [], opt = {}) => {
    const ppm = opt.ppm || 12, c = newCanvas(Math.max(8, Math.round(wM * ppm)), Math.max(8, Math.round(hM * ppm))), x = c.getContext('2d'), W = c.width, H = c.height, Y = (m) => H - m * ppm;
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    if (opt.bands) for (let y = 0; y < hM; y += opt.bands * 2) { x.fillStyle = opt.band || '#8f9c90'; x.fillRect(0, Y(y + opt.bands), W, opt.bands * ppm); }
    x.strokeStyle = 'rgba(70,60,45,0.13)'; x.lineWidth = 1; for (let y = 0.6; y < hM; y += 0.6) { x.beginPath(); x.moveTo(0, Y(y)); x.lineTo(W, Y(y)); x.stroke(); }
    for (let i = 0; i < W * H / 260; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,235' : '60,50,40'},${0.03 + Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 5, 1 + Math.random() * 3); }
    const g = x.createLinearGradient(0, H, 0, H - 3 * ppm); g.addColorStop(0, 'rgba(40,35,30,0.28)'); g.addColorStop(1, 'rgba(40,35,30,0)'); x.fillStyle = g; x.fillRect(0, H - 3 * ppm, W, 3 * ppm);       // grime at the foot
    for (const [ox, oy, ow, oh, kind] of open) {
      const l = ox * ppm, r = (ox + ow) * ppm, b = Y(oy), t = Y(oy + oh), cx = (l + r) / 2;
      x.fillStyle = kind === 'door' ? '#3a2a1e' : kind === 'panel' ? 'rgba(90,75,55,0.22)' : '#252b33'; x.strokeStyle = 'rgba(250,244,228,0.75)'; x.lineWidth = Math.max(1.5, ppm * 0.16);
      x.beginPath();
      if (kind === 'rose') { x.arc(cx, (b + t) / 2, (r - l) / 2, 0, 6.2832); }
      else if (kind === 'arch') { const rr = (r - l) / 2; x.moveTo(l, b); x.lineTo(l, t + rr); x.arc(cx, t + rr, rr, Math.PI, 0); x.lineTo(r, b); }
      else if (kind === 'lancet' || kind === 'door' || kind === 'louvre') { const sp = t + (r - l) * 0.9; x.moveTo(l, b); x.lineTo(l, sp); x.quadraticCurveTo(l, t + (r - l) * 0.25, cx, t); x.quadraticCurveTo(r, t + (r - l) * 0.25, r, sp); x.lineTo(r, b); }
      else x.rect(l, t, r - l, b - t);
      x.closePath(); x.fill(); if (kind !== 'panel') x.stroke();
      if (kind === 'rose') { x.strokeStyle = 'rgba(250,244,228,0.7)'; x.lineWidth = Math.max(1, ppm * 0.09); const cy = (b + t) / 2, rr = (r - l) / 2; for (let a = 0; a < 12; a++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a * 0.5236) * rr, cy + Math.sin(a * 0.5236) * rr); x.stroke(); } x.beginPath(); x.arc(cx, cy, rr * 0.45, 0, 6.2832); x.stroke(); x.fillStyle = '#5b6f8a'; x.beginPath(); x.arc(cx, cy, rr * 0.18, 0, 6.2832); x.fill(); }
      if (kind === 'louvre') { x.strokeStyle = 'rgba(210,205,190,0.55)'; x.lineWidth = Math.max(1, ppm * 0.08); for (let yy = b - 0.5 * ppm; yy > t + (r - l) * 0.6; yy -= 0.5 * ppm) { x.beginPath(); x.moveTo(l + 1, yy); x.lineTo(r - 1, yy); x.stroke(); } }
      if (kind === 'lancet') { x.strokeStyle = 'rgba(250,244,228,0.5)'; x.lineWidth = Math.max(1, ppm * 0.07); x.beginPath(); x.moveTo(cx, b); x.lineTo(cx, t + (r - l) * 0.5); x.stroke(); }
    }
    return new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.9 });
  };
  const faces = (side, front, top, back) => [front || side, back || side, top || side, top || side, side, side];                 // BoxGeometry order: +x, -x, +y, -y, +z, -z
  const water = () => new THREE.MeshStandardMaterial({ color: 0x2f7f8a, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.2 });

  for (const M of list) {
    const g = new THREE.Group(), H = M.top - M.base; if (!M.ax) M.ax = [1, 0];
    if (M.type === 'lcwing') { buildLongchampWing(M, g, { std, mk, box, cyl, wall, faces, capsule, world, prism, S }); place(g, M); continue; }
    if (M.type === 'velodrome') { buildVelodrome(M, g, { std, mk, box, cyl, capsule, S }); place(g, M); continue; }
    if (M.type === 'david') { buildDavid(M, g, { std, mk, box, cyl, capsule, S }); place(g, M); continue; }
    if (M.type === 'tour') { buildTour(M, g, { std, mk, box, cyl, wall, faces, S }); place(g, M); continue; }
    if (M.type === 'pharo') { buildPharo(M, g, { std, mk, box, cyl, wall, faces, prism, capsule, S }); place(g, M); continue; }
    if (M.type === 'mucem') { buildMucem(M, g, { std, mk, box, cyl, capsule, S }); place(g, M); continue; }
    if (M.type === 'villamed') { if (!M.turned) { M.ax = [-M.ax[0], -M.ax[1]]; M.turned = true; }      // the footprint was measured with the overhang landward: it points out to sea
      buildVillaMed(M, g, { std, mk, box, cyl, capsule, S }); place(g, M); continue; }
    if (M.type === 'passerelle') { buildPasserelle(M, g, { std, mk, box, cyl, capsule, S }); place(g, M); continue; }
    if (M.type === 'longchamp') { buildLongchamp(M, g, { std, mk, box, cyl, wall, faces, capsule, world, S }); place(g, M); continue; }
    if (M.type === 'reformes') {
      // Saint-Vincent-de-Paul: neo-Gothic, two stone spires over the top of the Canebière
      const L = M.len, k = H / 69, stone = '#d6ccb8', sm = std(0xd6ccb8), slate = std(0x59626b, 0.6, 0.15), fx = L / 2, tw = 8.6, tz = 10.2, th = 37 * k, bh = 9.5 * k;
      const lanc = (w, h, rows) => { const o = []; for (const [y0, hh] of rows) for (const dx of [-1.6, 1.6]) o.push([w / 2 + dx - 0.85, y0, 1.7, hh, 'lancet']); return o; };
      const towerSide = wall(tw, th, stone, [[tw / 2 - 1.5, 0.3, 3, 6.5, 'door'], ...lanc(tw, th, [[12 * k, 8 * k], [24 * k, 9 * k]])]), belfry = wall(7.4, bh, stone, [[1.2, 1, 2, bh - 2.2, 'louvre'], [4.2, 1, 2, bh - 2.2, 'louvre']]);
      for (const sz of [-1, 1]) {
        box(g, tw, th, tw, fx - tw / 2, -2, sz * tz, faces(towerSide, towerSide, sm)); box(g, tw + 0.8, 0.9, tw + 0.8, fx - tw / 2, th - 2, sz * tz, sm);
        box(g, 7.4, bh, 7.4, fx - tw / 2, th - 1.1, sz * tz, faces(belfry, belfry, sm));
        const sp0 = th - 1.1 + bh, sp = cyl(g, 3.95, 0.12, Math.max(6, H - sp0), fx - tw / 2, sp0, sz * tz, sm, 8); sp.rotation.y = Math.PI / 8;
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) cyl(g, 0.75, 0.05, 6.5 * k, fx - tw / 2 + dx * 3.3, sp0, sz * tz + dz * 3.3, sm, 6);
        cyl(g, 0.16, 0.16, 2.2, fx - tw / 2, H - 0.4, sz * tz, std(0x2c2c2c, 0.5, 0.6), 6);
        capsule(M, fx - tw / 2, sz * tz, fx - tw / 2, sz * tz, 0, sp0 + 4, tw * 0.62); capsule(M, fx - tw / 2, sz * tz, fx - tw / 2, sz * tz, sp0, H, 2.1);
      }
      const cw = 2 * tz - tw, ch = 30 * k, front = wall(cw, ch, stone, [[cw / 2 - 2.6, 0.3, 5.2, 10.5 * k, 'door'], [cw / 2 - 3.4, 15.5 * k, 6.8, 6.8, 'rose'], ...[-4, -2.4, -0.8, 0.8, 2.4, 4].map((dx) => [cw / 2 + dx - 0.5, 12 * k, 1, 2.6 * k, 'lancet'])]);
      box(g, 3, ch, cw, fx - 2.6, -2, 0, faces(sm, front, sm)); prism(g, cw, 6.5 * k, 3, fx - 2.6, ch - 2, 0, sm);
      const nl = L - tw - 9, nx = fx - tw - nl / 2, nh = 25 * k, bay = 6.2, nb = Math.max(3, Math.floor(nl / bay));
      const clere = wall(nl, nh, stone, Array.from({ length: nb }, (_, i) => [(i + 0.5) * nl / nb - 1.1, 14 * k, 2.2, 8.5 * k, 'lancet'])), aisle = wall(nl, 12 * k, stone, Array.from({ length: nb }, (_, i) => [(i + 0.5) * nl / nb - 1, 3, 2, 6.5 * k, 'lancet']));
      box(g, nl, nh, 12.4, nx, -2, 0, [sm, sm, sm, sm, clere, clere]); prism(g, 13.2, 7.5 * k, nl + 0.6, nx, nh - 2, 0, slate);
      box(g, nl, 12 * k, 27, nx, -2, 0, [sm, sm, slate, sm, aisle, aisle]);
      for (let i = 0; i <= nb; i++) for (const sz of [-1, 1]) {                                                                   // buttresses, their pinnacles, the flying arches up to the nave
        const bxp = nx - nl / 2 + i * nl / nb; box(g, 1.1, 15.5 * k, 2.6, bxp, -2, sz * 14.3, sm); cyl(g, 0.6, 0.05, 4 * k, bxp, 15.5 * k - 2, sz * 14.6, sm, 4);
        const fb = box(g, 0.8, 0.8, 9.2, bxp, 0, 0, sm); fb.position.set(bxp, 17.5 * k, sz * 10.2); fb.rotation.x = sz * 0.5;
      }
      const tx = nx - nl / 2 + 11, trans = wall(9, nh, stone, [[2.6, 9 * k, 3.8, 12 * k, 'lancet']]); box(g, 9, nh, 31, tx, -2, 0, [sm, sm, sm, sm, trans, trans]); prism(g, 9.6, 6 * k, 31.4, tx, nh - 2, 0, slate, false);
      const ax0 = nx - nl / 2, apse = wall(19.5, nh, stone, [1.6, 5.5, 9.4, 13.3, 17.2].map((u) => [u - 0.2, 12 * k, 1.9, 9 * k, 'lancet'])); apse.map.repeat.set(1, 1);
      const ap = mk(g, new THREE.CylinderGeometry(6.2, 6.2, nh, 12, 1, true, Math.PI, Math.PI), apse, ax0, nh / 2 - 2, 0); ap.material.side = THREE.DoubleSide;
      mk(g, new THREE.ConeGeometry(6.6, 7 * k, 12, 1, true, Math.PI, Math.PI), slate, ax0, nh - 2 + 3.5 * k, 0).material.side = THREE.DoubleSide;
      const amb = mk(g, new THREE.CylinderGeometry(13.5, 13.5, 12 * k, 14, 1, false, Math.PI, Math.PI), sm, ax0, 6 * k - 2, 0); amb.material = [sm, slate, sm];
      place(g, M);
    } else if (M.type === 'aix') {
      // Porte d'Aix: a single arch between two piers, columns on both faces, an attic on top; the passage is open
      const Wa = Math.min(M.len, 18.2), Dp = 8.6, body = H * 0.8, ow = 6.4, oy = body * 0.5, stone = '#d9cdb2', sm = std(0xd9cdb2);
      const sh = new THREE.Shape(); sh.moveTo(-Wa / 2, -1.5); sh.lineTo(-ow / 2, -1.5); sh.lineTo(-ow / 2, oy); sh.absarc(0, oy, ow / 2, Math.PI, 0, true); sh.lineTo(ow / 2, -1.5); sh.lineTo(Wa / 2, -1.5); sh.lineTo(Wa / 2, body); sh.lineTo(-Wa / 2, body); sh.closePath();
      const pw = (Wa - ow) / 2, face = wall(Wa, body + 1.5, stone, [[0.9, 3.2, pw - 1.8, 5.2, 'panel'], [Wa - pw + 0.9, 3.2, pw - 1.8, 5.2, 'panel'], [0.9, 10, pw - 1.8, 3, 'panel'], [Wa - pw + 0.9, 10, pw - 1.8, 3, 'panel']]);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: Dp, bevelEnabled: false, curveSegments: 14 }); geo.translate(0, 0, -Dp / 2);
      const uv = geo.attributes.uv, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + Wa / 2) / Wa, (pos.getY(i) + 1.5) / (body + 1.5));
      mk(g, geo, [face, sm], 0, 0, 0);
      box(g, Wa + 1.6, 0.9, Dp + 1.6, 0, body - 0.2, 0, sm); const attic = wall(Wa - 1.4, H - body - 0.7, stone, [[Wa / 2 - 0.7 - 4.2, 0.6, 8.4, H - body - 2, 'panel']]); box(g, Wa - 1.4, H - body - 0.7, Dp - 1, 0, body + 0.7, 0, [sm, sm, sm, sm, attic, attic]); box(g, Wa - 0.4, 0.6, Dp, 0, H - 0.6, 0, sm);
      for (const sz of [-1, 1]) for (const cx of [-pw / 2 - ow / 2 - 1.5, -pw / 2 - ow / 2 + 1.5, pw / 2 + ow / 2 - 1.5, pw / 2 + ow / 2 + 1.5]) {
        const z = sz * (Dp / 2 + 0.75); box(g, 1.3, 2.6, 1.3, cx, -1.5, z, sm); cyl(g, 0.46, 0.4, body * 0.56, cx, 1.1, z, sm, 12); box(g, 1.2, 0.5, 1.2, cx, 1.1 + body * 0.56, z, sm); box(g, 0.8, 2.3, 0.6, cx, body + 0.7, sz * (Dp / 2 + 0.2), std(0xcfc3a8));
      }
      for (const sx of [-1, 1]) for (const dz of [-Dp / 4, Dp / 4]) for (const dx of [-pw / 4, pw / 4]) capsule(M, sx * (ow / 2 + pw / 2) + dx, dz - 1, sx * (ow / 2 + pw / 2) + dx, dz + 1, -2, H, pw / 4 + 0.15);
      for (let i = -2; i <= 2; i++) capsule(M, -Wa / 2 + 1, i * 1.8, Wa / 2 - 1, i * 1.8, oy + ow / 2 + 0.9, H, 1.0);
      place(g, { ...M, ax: M.ax });
    } else if (M.type === 'cantini') {
      // Fontaine Cantini: a white marble column carrying a statue, over a pedestal with four groups, in a round basin
      const k = H / 25, marble = std(0xf0ede4, 0.55), wm = water();
      cyl(g, 9.6, 9.6, 1.3, 0, -0.6, 0, std(0xd8d2c4), 32); mk(g, new THREE.CircleGeometry(9.1, 32).rotateX(-Math.PI / 2), wm, 0, 0.55, 0);
      cyl(g, 4.6, 4.3, 2.6 * k, 0, 0, 0, marble, 8); cyl(g, 3.3, 3.0, 3.6 * k, 0, 2.6 * k, 0, marble, 8); cyl(g, 2.2, 1.6, 1.4 * k, 0, 6.2 * k, 0, marble, 8);
      for (let a = 0; a < 4; a++) { const cx = Math.cos(a * Math.PI / 2 + 0.785) * 3.9, cz = Math.sin(a * Math.PI / 2 + 0.785) * 3.9; cyl(g, 1.2, 0.7, 2.6 * k, cx, 2.4 * k, cz, marble, 7); mk(g, new THREE.SphereGeometry(0.75, 8, 6), marble, cx, 5.5 * k, cz); mk(g, new THREE.SphereGeometry(1.5, 10, 6, 0, 6.2832, 0, 1.5708), marble, cx * 1.55, 0.6, cz * 1.55); }
      cyl(g, 1.0, 0.85, 10.4 * k, 0, 7.6 * k, 0, marble, 14); box(g, 2.5, 0.9 * k, 2.5, 0, 18 * k, 0, marble); cyl(g, 1.0, 0.45, 4.3 * k, 0, 18.9 * k, 0, marble, 10); mk(g, new THREE.SphereGeometry(0.55, 10, 8), marble, 0, 23.6 * k, 0);
      const arm = box(g, 0.3, 2.2 * k, 0.3, 0.55, 21.4 * k, 0, marble); arm.rotation.z = -0.5;
      capsule(M, 0, 0, 0, 0, -1, 6.2 * k, 4.6); capsule(M, 0, 0, 0, 0, 6 * k, H, 1.3); const [bx0, bz0] = world(M, 0, 0); for (let a = 0; a < 24; a++) { const cx = M.x + Math.cos(a * 0.2618) * 9.3, cz = M.z + Math.sin(a * 0.2618) * 9.3; segs.push([cx / S, cz / S, cx / S, cz / S, (M.base - 1) / S, (M.base + 0.2) / S, 1.1 / S]); }
      g.scale.setScalar(1 / S); g.position.set(bx0, M.base / S, bz0); G.add(g);
    } else if (M.type === 'mobiles') {
      // Monument des Mobiles: a stone pedestal, the armed figure of France on top, bronze soldiers at its foot
      const k = H / 14, sm = std(0xd2c8b4), bronze = std(0x3f4f47, 0.5, 0.6);
      box(g, 7, 1.2, 7, 0, -0.6, 0, sm); box(g, 4.4, 6.2 * k, 4.4, 0, 0.6, 0, wall(4.4, 6.2 * k, '#d2c8b4', [[0.7, 1.2, 3, 3.6 * k, 'panel']])); box(g, 5, 0.6, 5, 0, 0.6 + 6.2 * k, 0, sm);
      cyl(g, 0.9, 0.5, 4.6 * k, 0, 1.2 + 6.2 * k, 0, bronze, 8); mk(g, new THREE.SphereGeometry(0.5, 8, 6), bronze, 0, 1.2 + 11.2 * k, 0); const fl = box(g, 0.14, 3.4 * k, 0.14, 0.7, 1.2 + 9 * k, 0, bronze); fl.rotation.z = -0.25;
      for (const [dx, dz] of [[2.9, 0], [-2.9, 0], [0, 2.9], [0, -2.9]]) { cyl(g, 0.55, 0.4, 2.4, dx, 0.6, dz, bronze, 6); mk(g, new THREE.SphereGeometry(0.36, 6, 5), bronze, dx, 3.3, dz); }
      capsule(M, 0, 0, 0, 0, -1, H, 3.2); place(g, M);
    } else if (M.type === 'major') {
      // Cathédrale de la Major: bands of white and green stone, two towers on the front, a tall dome over the crossing and smaller ones around.
      // After a photograph by Matthieu Colin (the cathedral seen from the MUCEM): the bands are narrow (some 65 cm each) and the dark ones much darker than
      // the light; the domes are bare stone, a shade greyer than the walls, with paler ribs, the great one pierced by two rows of small round openings and
      // crowned by an open lantern and a cross; under each dome the drum ends in a gable on every face, a rose in the gables of the great one; the lead is on the roofs only.
      const L = Math.min(M.len, 142), k = H / 64, stone = '#e9e1cf', band = { bands: 0.65, band: '#747a6b', ppm: 8 }, lead = std(0x8b948f, 0.55, 0.25), sm = std(0xe9e1cf), fx = L / 2;
      const domeM = std(0xb4b3aa, 0.84), ribM = std(0xdbd5c5, 0.8), holeM = std(0x1d2024, 0.7), gold = std(0x8f7a45, 0.45, 0.6);
      const gable = (w, h, x, y, z, ang, mat) => { const geo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: 0.5, bevelEnabled: false }); geo.translate(0, 0, -0.25); const m = mk(g, geo, mat, x, y, z); m.rotation.y = ang; return m; };
      const disc = (r, x, y, z, nx, ny, nz, mat) => { const m = mk(g, new THREE.CircleGeometry(r, 12), mat, x, y, z); m.castShadow = false; m.lookAt(x + nx, y + ny, z + nz); return m; };
      const striped = (w, h, open = []) => wall(w, h, stone, open, band), dome = (r, x, y, z, drumH = 0, seg = 8, great = false) => {
        if (drumH) { const dm = striped(2 * Math.PI * r, drumH, Array.from({ length: seg }, (_, i) => [(i + 0.5) * 2 * Math.PI * r / seg - 0.7, drumH * 0.2, 1.4, drumH * 0.6, 'arch'])); cyl(g, r, r, drumH, x, y, z, dm, 24);
          const gw = 2 * Math.PI * r / seg * 0.82, gh = great ? r * 0.42 : r * 0.34; for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * 6.2832, cx2 = Math.sin(a), cz2 = Math.cos(a); gable(gw, gh, x + cx2 * r * 0.99, y + drumH - 0.05, z + cz2 * r * 0.99, a, sm);
            if (great) { disc(gh * 0.24, x + cx2 * (r + 0.3), y + drumH + gh * 0.32, z + cz2 * (r + 0.3), cx2, 0, cz2, holeM); disc(1.15, x + cx2 * (r + 0.04), y + drumH * 0.84, z + cz2 * (r + 0.04), cx2, 0, cz2, holeM); } } }
        const y0 = y + drumH; mk(g, new THREE.SphereGeometry(r * 0.98, 24, 12, 0, 6.2832, 0, 1.5708), domeM, x, y0, z);
        for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, rb = mk(g, new THREE.TorusGeometry(r * 0.985, r * (great ? 0.022 : 0.03), 5, 10, Math.PI / 2), ribM, x, y0, z); rb.rotation.y = a; }      // a rib from the foot of the dome to its top, between two faces of the drum
        if (great) for (const [lat, rr] of [[0.5, 0.3], [0.95, 0.24]]) for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * 6.2832, nx = Math.sin(a) * Math.cos(lat), ny = Math.sin(lat), nz = Math.cos(a) * Math.cos(lat); disc(rr, x + nx * r, y0 + ny * r, z + nz * r, nx, ny, nz, holeM); }
        if (great) { const ly = y0 + r * 0.96, lr = r * 0.17, lh = r * 0.36; cyl(g, lr * 1.25, lr * 1.25, 0.35, x, ly, z, sm, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; cyl(g, lr * 0.13, lr * 0.13, lh, x + Math.sin(a) * lr, ly + 0.35, z + Math.cos(a) * lr, sm, 6); } cyl(g, lr * 0.55, lr * 0.55, lh, x, ly + 0.35, z, holeM, 8);
          cyl(g, lr * 1.25, lr * 1.25, 0.3, x, ly + 0.35 + lh, z, sm, 8); mk(g, new THREE.SphereGeometry(lr * 1.1, 10, 6, 0, 6.2832, 0, 1.5708), domeM, x, ly + 0.65 + lh, z); const cy = ly + 0.65 + lh + lr * 1.1; cyl(g, 0.09, 0.09, 2.6, x, cy, z, gold, 6); mk(g, new THREE.SphereGeometry(0.3, 8, 6), gold, x, cy + 0.5, z); box(g, 0.16, 1.5, 0.16, x, cy + 2.5, z, gold); box(g, 0.16, 0.16, 1.0, x, cy + 3.4, z, gold); }
        else { cyl(g, r * 0.16, r * 0.14, r * 0.35, x, y0 + r * 0.95, z, sm, 8); mk(g, new THREE.SphereGeometry(r * 0.17, 8, 6), domeM, x, y0 + r * 1.38, z); } };
      // front: a great porch arch between two domed towers
      const pf = striped(20, 30 * k, [[4.5, 0.4, 11, 21 * k, 'arch']]); box(g, 12, 30 * k, 20, fx - 6, -2, 0, faces(striped(12, 30 * k), pf, sm)); prism(g, 20, 5 * k, 12, fx - 6, 30 * k - 2, 0, lead, true);
      for (const sz of [-1, 1]) { const ts = striped(9, 44 * k, [[3.4, 3, 2.2, 6, 'arch'], [3.4, 20 * k, 2.2, 7 * k, 'arch'], [2.4, 33 * k, 4.2, 7 * k, 'louvre']]); box(g, 9, 44 * k, 9, fx - 5, -2, sz * 14.5, faces(ts, ts, sm)); box(g, 9.8, 0.8, 9.8, fx - 5, 44 * k - 2, sz * 14.5, sm); dome(4.1, fx - 5, 44 * k - 1.2, sz * 14.5, 3.5 * k, 8); for (const [px, pz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { cyl(g, 0.55, 0.55, 3.4 * k, fx - 5 + px * 4.3, 44 * k - 1.2, sz * 14.5 + pz * 4.3, sm, 6); mk(g, new THREE.ConeGeometry(0.75, 2.4 * k, 6), domeM, fx - 5 + px * 4.3, 44 * k - 1.2 + 3.4 * k + 1.2 * k, sz * 14.5 + pz * 4.3); } capsule(M, fx - 5, sz * 14.5, fx - 5, sz * 14.5, 0, 52 * k, 5.6); }
      // nave and aisles
      const nl = L * 0.42, nx = fx - 12 - nl / 2, nave = striped(nl, 30 * k, Array.from({ length: 6 }, (_, i) => [(i + 0.5) * nl / 6 - 1.6, 19 * k, 3.2, 7.5 * k, 'arch'])), ais = striped(nl, 17 * k, Array.from({ length: 6 }, (_, i) => [(i + 0.5) * nl / 6 - 1.4, 5, 2.8, 8 * k, 'arch']));
      box(g, nl, 30 * k, 17, nx, -2, 0, [sm, sm, sm, sm, nave, nave]); prism(g, 17.8, 5.5 * k, nl, nx, 30 * k - 2, 0, lead); box(g, nl, 17 * k, 40, nx, -2, 0, [sm, sm, lead, sm, ais, ais]);
      // transept, crossing dome, the domes of the arms
      const tx = nx - nl / 2 - 11, tr = striped(22, 32 * k, [[6.5, 6, 9, 20 * k, 'arch']]), trs = striped(50, 32 * k); box(g, 22, 32 * k, 50, tx, -2, 0, [trs, trs, sm, sm, tr, tr]);
      dome(9.5, tx, 32 * k - 2, 0, 17 * k, 8, true); for (const sz of [-1, 1]) dome(5.6, tx, 32 * k - 2, sz * 17.5, 4 * k, 8);
      capsule(M, tx, 0, tx, 0, 30 * k, H, 9.5);
      // choir, its dome, the apse and its chapels
      const cl = L * 0.2, cx = tx - 11 - cl / 2, ch = striped(cl, 28 * k, [[cl / 2 - 6, 17 * k, 3, 7 * k, 'arch'], [cl / 2 + 3, 17 * k, 3, 7 * k, 'arch']]); box(g, cl, 28 * k, 18, cx, -2, 0, [sm, sm, sm, sm, ch, ch]); box(g, cl, 15 * k, 40, cx, -2, 0, [sm, sm, lead, sm, striped(cl, 15 * k), striped(cl, 15 * k)]); dome(6.2, cx, 28 * k - 2, 0, 5 * k, 8);
      const ax0 = cx - cl / 2, apm = striped(63, 26 * k); mk(g, new THREE.CylinderGeometry(9, 9, 26 * k, 16, 1, false, Math.PI, Math.PI), apm, ax0, 13 * k - 2, 0); mk(g, new THREE.SphereGeometry(9, 16, 8, Math.PI * 1.5, Math.PI, 0, 1.5708), domeM, ax0, 26 * k - 2, 0);
      mk(g, new THREE.CylinderGeometry(20, 20, 13 * k, 20, 1, false, Math.PI, Math.PI), [striped(63, 13 * k), lead, sm], ax0, 6.5 * k - 2, 0);
      for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) dome(4.2, ax0 - Math.cos(a) * 17, 13 * k - 2, Math.sin(a) * 17, 2 * k, 8);
      place(g, M);
    } else if (M.type === 'escalier') {
      // the great staircase of Saint-Charles: treads laid across the outline, each strip at the height the terrain has there
      const ring = M.ring.map(([x, z]) => [x / S, z / S]), ux = M.ax[0], uz = M.ax[1], vx = -uz, vz = ux, tread = 0.62 / S, strip = 3.2 / S, cx = M.x / S, cz = M.z / S, half = M.len / 2 / S, wide = M.wid / 2 / S, M4 = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-uz, ux)), p = new V3(), sc = new V3();
      for (let t = -half; t < half; t += tread) for (let w = -wide; w < wide; w += strip) {
        const x = cx + ux * (t + tread / 2) + vx * (w + strip / 2), z = cz + uz * (t + tread / 2) + vz * (w + strip / 2); if (!inPoly(ring, x, z)) continue;
        const up = groundAt(x - ux * tread / 2, z - uz * tread / 2), dn = groundAt(x + ux * tread / 2, z + uz * tread / 2), rise = up - dn; if (rise < 0.12 * tread || rise > 1.4 * tread) continue;           // landings and walls stay as the ground has them
        M4.push(m4.compose(p.set(x, up - 0.3 / S, z), q, sc.set(tread * 1.02, 0.66 / S, strip * 1.01)).clone());
      }
      if (M4.length) { const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xddd6c6, 0.9), M4.length); M4.forEach((m, i) => steps.setMatrixAt(i, m)); steps.castShadow = steps.receiveShadow = true; steps.computeBoundingSphere(); G.add(steps); }
      continue;
    }
  }
}

/* ------------------------------------------------------------------ the CMA CGM tower, seen from the level
   Arenc lies north of the first district of Marseille global, outside what can be flown: the far relief (one height every 20 m) gave the
   tower as a rough spike. Here it stands as itself, 147 m, where the relief has it, and the spike is levelled under it.
   After three photographs by Matthieu Colin: two glass bodies side by side, one a little lower, a dark seam between them, their long sides
   spreading at the foot like a skirt, thin uprights that follow the curve; grey-blue glass by day, floors lit a cold white at night. */
const FAR_TOWERS = { global: [{ x: -1100, z: -1878, h: 147, yaw: 0.3 }] };
function farTower(D, G, S) {
  const list = FAR_TOWERS[D.head.id], C = D.head.ctx; if (!list || !C) return;
  for (const T of list) {
    const m = C.n, col = Math.floor((T.x + C.half) / C.cs), row = Math.floor((T.z + C.half) / C.cs), ring = []; if (col < 4 || row < 4 || col > m - 5 || row > m - 5) continue;
    for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) if (Math.max(Math.abs(r), Math.abs(c)) === 4) ring.push(D.ctx[(row + r) * m + col + c]);
    ring.sort((a, b) => a - b); const base = ring[ring.length >> 1];                                                          // the ground round the tower: the middle height of the cells 80 m away
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) { const i = (row + r) * m + col + c; if (D.ctx[i] > base + 250) D.ctx[i] = base; }          // whatever stands more than 25 m over it there is the spike
    const y0 = (C.zmin - D.head.alt0 + base / 10) / S, g = towerModel(T.h);
    g.scale.setScalar(1 / S); g.position.set(T.x / S, y0, T.z / S); g.rotation.y = T.yaw; G.add(g); farTower.g = g; if (farTower.real) g.visible = false;      // the district of Arenc is on show: the real tower stands there
  }
}
/* the two glass bodies of the tower, in metres, standing on y = 0, their long sides along Z */
function towerModel(h, low) {
  const T = { h, low }, g = new THREE.Group(), fl = 37, ppm = 3;
    const skin = (wM) => { const c = newCanvas(Math.round(wM * ppm), Math.round(T.h * ppm)), x = c.getContext('2d'), W = c.width, H = c.height, e = newCanvas(W, H), y = e.getContext('2d'); x.fillStyle = '#5b7482'; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(150,190,215,0.5)'); gr.addColorStop(0.5, 'rgba(110,140,160,0.12)'); gr.addColorStop(1, 'rgba(40,52,62,0.35)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      for (let f = 0; f < fl; f++) { const fy = f * H / fl; x.fillStyle = 'rgba(22,30,38,0.55)'; x.fillRect(0, fy, W, Math.max(1, H / fl * 0.22)); for (let u = 0; u < W;) { const span = (6 + Math.random() * 22) * ppm, lit = Math.random() < 0.62; if (lit) { y.fillStyle = `rgba(214,232,255,${0.35 + Math.random() * 0.6})`; y.fillRect(u, fy + H / fl * 0.3, span - ppm, H / fl * 0.6); } u += span; } }
      x.fillStyle = 'rgba(20,28,36,0.5)'; for (let u = 0; u < wM; u += 1.5) x.fillRect(u * ppm, 0, 1, H);
      const mat = new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.2, metalness: 0.6, envMapIntensity: 1.2, emissive: 0xffffff, emissiveMap: toTex(e, true, false), emissiveIntensity: 0 }); amb.night.push({ mat, key: 'emissiveIntensity', day: 0, night: 1.1 }); return mat; };
    // a body: a rounded box whose long sides spread towards the foot
    const body = (hw, hd, h, cx) => { const N = 28, M = 20, pos = [], uv = [], idx = [], per = 4 * (hw + hd);
      for (let j = 0; j <= M; j++) { const v = j / M, yy = v * h, flare = 1 + 0.75 * Math.exp(-yy / 24);
        for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, ca = Math.cos(a), sa = Math.sin(a), px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.35) * hw, pz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.35) * hd * flare; pos.push(cx + px, yy, pz); uv.push(i / N, v); } }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, skin(per))); const cap = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.9, 1.2, hd * 1.9), new THREE.MeshStandardMaterial({ color: 0x2b333a, roughness: 0.7 })); cap.position.set(cx, h, 0); g.add(cap); };
    body(9.5, 15, T.h, -8.5); body(8, 14, T.h * (T.low || 0.9), 9.5);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(3.2, T.h * 0.93, 22), new THREE.MeshStandardMaterial({ color: 0x1b2127, roughness: 0.6, metalness: 0.3 })); seam.position.set(0.6, T.h * 0.465, 0); g.add(seam);
  return g;
}

/* === 14-trott.js === */
/* ------------------------------------------------------------------ the scooter: rider animation, sparks and turbo trail, gauge
   The ground craft is an electric scooter ridden the Marseille way. Handling lives in driveCar (02-drone.js); here is what shows it:
   the rider leaning, crouching and kicking off, sparks under the rear wheel that change colour as a drift charges
   (blue, pastis yellow, pink), the sky-blue flame of the turbo, and the gauge at the bottom of the screen. */
const trott = { pts: null, n: 320, head: 0, pos: null, col: null, vel: null, life: null, base: null, emit: 0, wind: 0, skid: 0, say: 0, tierShown: -1, gaugeShown: -1,
  pads: [], padG: null, padKey: '', probe: 0, smoke: 0, kmh: -1, style: 0, combo: 0, comboT: 0, runT: 0, styleShown: '' };
const TROT_TIER = [0xd9d4c8, 0x35b8ff, 0xffd23a, 0xff5fa8], TROT_WORDS = [[], ['Zou !', 'Allez !', 'Vé !'], ['Tarpin bien !', 'Oh fan !', 'Ça glisse !'], ['Fada !', 'Dégun fait mieux !', 'Mamma mia !']];
const _ta = new V3(), _tb = new V3(), _tc = new V3(), _tq = new THREE.Quaternion(), _ty = new V3(0, 1, 0);

function trottSay(tier) { if (game.state !== 'play') return; const w = TROT_WORDS[tier]; if (w && w.length && performance.now() - trott.say > 1500) { trott.say = performance.now(); showBanner(w[(Math.random() * w.length) | 0], tier === 3 ? 'Turbo rose' : tier === 2 ? 'Turbo pastis' : 'Mini-turbo', 900); } }
function trottLand(air, impact) {
  const d = drone;
  const cars = d.over ? d.over.size : 0; d.over = null; let fell = false;
  if (d.trick && d.trick.t >= d.trick.dur * 0.72) { d.tricks = (d.tricks || 0) + 1; d.trickPts = (d.trickPts || 0) + (d.trick.flip ? 400 : 250); d.trickName = d.trick.flip ? 'Backflip' : d.trick.spin ? '360' : 'Tailwhip'; d.trick = null; }   // all but done: it counts
  if (d.trick) { d.trick = null; d.tricks = 0; d.trickPts = 0; d.stumble = 1; fell = true; d.shake = Math.max(d.shake, 0.5); sfx.oops(); trott.combo = 0; if (game.state === 'play') showBanner('Aïe !', 'Figure pas finie', 800, 'bad'); }
  else if (d.tricks) { const n = d.tricks, pts = d.trickPts || 250 * n; d.tricks = 0; d.trickPts = 0; trottBoost(0.7 + 0.25 * n, 1.15, 0.35); d.gauge = Math.min(1, (d.gauge || 0) + 0.14 * n); sfx.turbo(Math.min(3, n)); trottScore(pts, n > 1 ? `${n} figures` : d.trickName); if (game.state === 'play') showBanner(n > 1 ? 'Combo !' : d.trickName + ' !', n > 1 ? `${n} figures en l'air` : 'Posé propre', 900, 'good'); }
  else if (air > 0.8) { trottBoost(0.4 + Math.min(0.6, air * 0.5), 1.1, 0.15); d.gauge = Math.min(1, (d.gauge || 0) + 0.06 + Math.min(0.12, air * 0.1)); sfx.turbo(1); trottScore(Math.round(air * 120), 'Saut'); if (air > 1.2) trottSay(2); }
  if (cars && !fell) { d.gauge = Math.min(1, (d.gauge || 0) + 0.15 * cars); trottBoost(0.8, 1.12, 0.25); trottScore(300 * cars, cars > 1 ? `${cars} voitures sautées` : 'Voiture sautée'); if (game.state === 'play') showBanner(cars > 1 ? `${cars} d'un coup !` : 'Par-dessus !', cars > 1 ? 'Voitures sautées' : 'Voiture sautée', 900, 'good'); }
  for (let i = 0; i < 10; i++) trottEmit(d.pos.x + rand(-0.04, 0.04), d.pos.y - CAR_R + 0.01, d.pos.z + rand(-0.04, 0.04), rand(-0.5, 0.5), rand(0.1, 0.5), rand(-0.5, 0.5), 0.35, 0xcfc8b8);
}
/* Style: every drift, jump, trick, pad and gate scores; chained within a few seconds, each one counts for more. */
/* Wheelies. The scooter balances on one wheel like a broom on a hand: wherever it is, it wants to go further that way. Rear wheel
   (the classic): lean back as the motor pulls, then keep it up with the throttle, bring it down with the brake or by leaning forward;
   past the balance point it goes over backwards unless caught. Front wheel: lean forward under the brakes, hold it with the brake and
   the body, the throttle sets the tail down; too far and it is over the bars. Points per second, more at speed, more than double in
   the narrow band round the balance point, and growing with the time held; all lost in a fall. */
const WH = { BAL: 0.86, FBAL: 0.72, G: 4.4, THR: 5.6, LEAN: 3.4, BRK: 4.6, DAMP: 2.0, POP: 1.45, FPOP: 1.0, OUT: 1.36, FOUT: 1.2, MIN: 0.14, ZONE: 0.17 };      // angles in radians (balance at 49° and 41°, the fall at 78° and 69°); G sets how fast it runs away: a simulated player 0.2 s late holds it, 0.3 s late does not
function trottWheelie(dt, vF, K, dk, bk, ok) {
  const d = drone, lean = input.lean || 0, popB = lean > 0.6 && !(d.leanWas > 0.6), popF = lean < -0.6 && !(d.leanWas < -0.6); d.leanWas = lean; let wh = d.wh || 0, wv = d.whV || 0;
  if (!ok) { if (wh) trottWheelieEnd(d.grounded ? 'drop' : 'air'); return; }                                   // it left the ground, or the rear broke away
  if (wh === 0) {                                                                                               // both wheels down: it takes a pull, or a push, to start
    if (popB && vF > 0.6 * K) { wh = 0.04; wv = WH.POP; d.whKind = 'rear'; }
    else if (popF && vF > 1.8 * K) { wh = -0.04; wv = -WH.FPOP; d.whKind = 'front'; }
    else return;
    d.whT = 0; d.whPts = 0; d.whSec = 0; d.whZoneT = 0; sfx.hop();
  }
  if (wh > 0) {
    wv += (-WH.G * Math.sin(WH.BAL - wh) + WH.THR * dk + WH.LEAN * lean - WH.BRK * 1.3 * bk - WH.DAMP * wv) * dt; wh += wv * dt;
    if (wh <= 0) { trottWheelieEnd('down'); return; } if (wh > WH.OUT) { trottWheelieEnd('back'); return; }
  } else {
    let f = -wh, fv = -wv; const grip = clamp(vF / (2.2 * K), 0, 1);                                            // the brake only lifts the tail while there is speed to stop
    fv += (-WH.G * Math.sin(WH.FBAL - f) + WH.BRK * 0.8 * bk * grip - WH.LEAN * 0.75 * lean - WH.THR * 0.8 * dk - (vF < 0.4 * K ? 6 : 0) - WH.DAMP * fv) * dt; f += fv * dt;
    if (f <= 0) { trottWheelieEnd('down'); return; } if (f > WH.FOUT) { trottWheelieEnd('front'); return; }
    wh = -f; wv = -fv;
  }
  d.wh = wh; d.whV = wv;
  const a = Math.abs(wh), front = wh < 0, bal = front ? WH.FBAL : WH.BAL, sp = Math.abs(vF);
  if (a > WH.MIN && sp > 0.8 * K) {
    const zone = Math.abs(a - bal) < WH.ZONE; d.whZone = zone; d.whT += dt; if (zone) d.whZoneT += dt;
    d.whPts += dt * (front ? 85 : 55) * (0.5 + sp / (CAR.VMAX * K)) * (zone ? 2.2 : 1) * (1 + Math.min(d.whT, 6) * 0.2); d.gauge = Math.min(1, (d.gauge || 0) + dt * (zone ? 0.07 : 0.03));
    if (d.whT >= d.whSec + 1) { d.whSec++; blip(500 + 85 * Math.min(d.whSec, 9), 0.07, 'triangle', zone ? 0.13 : 0.08); }              // a tick for each second held, climbing
  } else d.whZone = false;
  if (a > (front ? WH.FOUT : WH.OUT) - 0.17 && sp > 0.5 * K && Math.random() < 0.6) {                                                  // the deck scrapes: the last warning
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), k = front ? 0.1 : -0.1; burst(fxSpark, _v.set(d.pos.x + fx * k, d.pos.y - CAR_R + 0.01, d.pos.z + fz * k), 2, { speed: 1.2, life: 0.3, size: [0.02, 0.005], c0: [2, 1.4, 0.5], c1: [1, 0.3, 0.05], drag: 3, up: 0.5 }); d.shake = Math.max(d.shake, 0.08);
  }
}
function trottWheelieEnd(how) {
  const d = drone, front = d.whKind === 'front', t = d.whT || 0, pts = Math.round(d.whPts || 0), zt = d.whZoneT || 0; d.wh = 0; d.whV = 0; d.whT = 0; d.whPts = 0; d.whZone = false;
  if (how === 'back' || how === 'front') {                                                                      // over backwards, or over the bars
    d.stumble = 1; trott.combo = 0; d.shake = Math.max(d.shake, 0.65); sfx.oops(); livKnock(true);
    if (game.state === 'play') showBanner(how === 'back' ? 'Sur le dos !' : 'Soleil !', pts > 40 ? `${pts} points perdus` : front ? 'trop de frein' : 'trop de gaz', 1.4, 'bad'); return;
  }
  if (t < 0.6 || pts <= 0) return;
  const total = Math.round(pts * (how === 'air' ? 1.25 : 1)); trottScore(total, `${front ? 'Roue avant' : 'Wheelie'} ${t.toFixed(1)} s${zt > t * 0.5 ? ' · en équilibre' : ''}${how === 'air' ? ' · sorti en saut' : ''}`);
  sfx.tier(t > 4 ? 3 : t > 2 ? 2 : 1); d.shake = Math.max(d.shake, 0.12); thud(0.14, 0.09, 500);
}
function trottScore(pts, what, chain = true) {                                         // chain false: it keeps the chain alive without lengthening it
  const T = trott, now = performance.now(); T.combo = now - T.comboT < 3500 ? (chain ? Math.min(9, T.combo + 1) : Math.max(1, T.combo)) : 1; T.comboT = now; T.style += pts * T.combo;
  const el = $('style'); if (el) { $('style-pts').textContent = String(T.style); $('style-what').textContent = `${what} +${pts * T.combo}`; $('style-combo').textContent = T.combo > 1 ? `×${T.combo}` : ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
function trottOuch(impact) {                                                           // head on into something solid
  livKnock(impact > 3);
  const d = drone; if (d.t - (d.ouchT ?? -9) < 0.8 && d.t >= (d.ouchT ?? 0)) return; d.ouchT = d.t; d.stumble = 1; trott.combo = 0; d.shake = Math.max(d.shake, 0.6); sfx.oops();
  if (game.state === 'play') showBanner('Aïe !', 'Ça, ça ne bouge pas', 800, 'bad');
}
/* Parked cars are part of the game: cleared in a jump they pay on landing, brushed at speed they pay a little, and keep the chain going.
   A slide that runs along a wall counts double. */
function trottTraffic(dt) {
  const d = drone; d.near = Math.max(0, (d.near || 0) - dt); if (d.state !== 'fly') return;
  if (d.drift && d.grounded && ((trott.probe = (trott.probe + 1) % 4) === 0)) {
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), ox = fz * d.drift, oz = -fx * d.drift, k = world.city ? 1 : 0.6, y = d.pos.y + 0.06;      // the side the tail swings to
    if (pointBlocked(d.pos.x + ox * 0.3 * k, y, d.pos.z + oz * 0.3 * k) || pointBlocked(d.pos.x + (ox * 0.3 + fx * 0.2) * k, y, d.pos.z + (oz * 0.3 + fz * 0.2) * k)) { if (!d.near) trottScore(30, 'Au ras du mur'); d.near = 0.3; }
  }
  const C = world.city && !world.monde ? city.cars : null; if (!C) return;
  const x = d.pos.x - city.off.x, z = d.pos.z - city.off.z, y = d.pos.y - CAR_R - city.off.y, ci = Math.floor(x / 1.2), cj = Math.floor(z / 1.2), sp = Math.hypot(d.vel.x, d.vel.z);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const L = city.carGrid.get((cj + dj) * 8192 + ci + di); if (!L) continue;
    for (const id of L) {
      const c = C[id], bx = Math.sin(c[2]), bz = Math.cos(c[2]), ux = x - c[0], uz = z - c[1], al = ux * bx + uz * bz, t = clamp(al, -0.45, 0.45), dist = Math.hypot(ux - bx * t, uz - bz * t);
      if (!d.grounded && dist < 0.27 && y > c[3] + 0.36) (d.over || (d.over = new Set())).add(id);                                    // above its roof
      else if (d.grounded && sp > 3.4 && Math.abs(al) < 0.3 && dist < 0.39 && y < c[3] + 0.3 && Math.abs(d.vel.x * bx + d.vel.z * bz) > 0.85 * sp && (d.t - c[4] > 4 || d.t < c[4])) {
        c[4] = d.t; d.gauge = Math.min(1, (d.gauge || 0) + 0.03); sfx.near(); trottScore(40, 'Frôlé');                                    // abeam, a hand's width away
      }
    }
  }
}
/* Sardines: schools of them along the wider streets, to pick up on the way. Each gives a little turbo and keeps the chain going,
   a whole school pays more; every third school is strung over a jump. They come back after a while. */
const sard = { mesh: null, key: '', n: 0, pos: null, mats: null, grid: new Map(), gone: [], clock: 0, chain: 0, chainT: -9, school: -1, inSchool: 0 };
function trottSardines() {
  const key = isCar() && world.city && !world.monde && city.data && city.data.head.roads ? `${world.cityId}:${city.data.head.roads.length}` : '';
  if (key === sard.key) return; sard.key = key;
  if (sard.mesh) { scene.remove(sard.mesh); sard.mesh.geometry.dispose(); sard.mesh.material.dispose(); sard.mesh = null; } sard.grid.clear(); sard.gone.length = 0; sard.n = 0; if (!key) return;
  let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, o = city.off, P = [], S = city.col.S;
  for (const r of city.data.head.roads) {
    if (r.w < 4.5 || P.length > 1500 * 4) continue; const pts = r.pts; let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L < 14) continue;
    const at = (s) => { for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s <= l || i === pts.length - 1) { const t = l > 0 ? s / l : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, Math.atan2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])]; } s -= l; } return null; };
    for (let s0 = 5 + rnd() * 12, k = 0; s0 + 6 < L - 4; s0 += 26 + rnd() * 14, k++) {
      const arc = (P.length / 24 | 0) % 3 === 2, school = []; let ok = true;
      for (let j = 0; j < 6 && ok; j++) { const q = at(s0 + j * 0.95), x = q[0] + o.x, z = q[1] + o.z, gy = world.groundAt(x, z), h = arc ? 0.2 + 0.52 * Math.sin((j + 0.5) / 6 * Math.PI) : 0.17; if (pointBlocked(x, gy + 0.1, z) || pointBlocked(x, gy + h, z) || pointBlocked(x, gy + h + 0.12, z)) ok = false; if (ok && city.carGrid) { const cx = Math.floor(q[0] / 1.2), cz = Math.floor(q[1] / 1.2); for (let dj = -1; dj <= 1 && ok; dj++) for (let di = -1; di <= 1 && ok; di++) for (const id of city.carGrid.get((cz + dj) * 8192 + cx + di) || []) if (Math.hypot(city.cars[id][0] - q[0], city.cars[id][1] - q[1]) < 0.75) ok = false; } school.push(x, gy + h, z, q[2]); }
      if (ok) P.push(...school);
    }
  }
  const n = sard.n = P.length / 4; if (!n) return; sard.pos = new Float32Array(P);
  const geo = new THREE.LatheGeometry([[0, 0], [0.011, 0.012], [0.019, 0.036], [0.019, 0.062], [0.011, 0.092], [0.004, 0.106], [0.019, 0.13]].map(([a, b]) => new THREE.Vector2(a, b)), 10); geo.translate(0, -0.06, 0); geo.rotateX(Math.PI / 2); geo.scale(0.8, 1.7, 1.7);                 // a fat sardine, to be seen from a scooter at speed
  const mat = new THREE.MeshStandardMaterial({ color: 0xcfeaff, emissive: 0x2fa8e0, emissiveIntensity: 1.3, metalness: 0.75, roughness: 0.22, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = amb.uni.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float ph = uTime * 2.6 + instanceMatrix[3].x * 3.0 + instanceMatrix[3].z * 2.0, a = ph; transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz; transformed.y += 0.012 * sin(ph * 0.7); }'); };
  mat.customProgramCacheKey = () => 'sardine';
  const m = sard.mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1); sard.mats = new Float32Array(n * 16);
  for (let i = 0; i < n; i++) { M.compose(_ta.set(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]), q.setFromEuler(e.set(0, P[i * 4 + 3], 0)), one); m.setMatrixAt(i, M); M.toArray(sard.mats, i * 16); const k = Math.floor(P[i * 4 + 2] / 1.2) * 8192 + Math.floor(P[i * 4] / 1.2), L = sard.grid.get(k); if (L) L.push(i); else sard.grid.set(k, [i]); }
  m.frustumCulled = false; m.userData.noAO = true; scene.add(m);
}
function trottSardineHits(dt) {
  const d = drone, Sd = sard; if (!Sd.mesh || d.state !== 'fly') return; Sd.clock += dt;
  while (Sd.gone.length && Sd.clock - Sd.gone[0][1] > 40) { const i = Sd.gone.shift()[0]; Sd.mesh.instanceMatrix.array.set(Sd.mats.subarray(i * 16, i * 16 + 16), i * 16); Sd.pos[i * 4 + 3] = Math.abs(Sd.pos[i * 4 + 3]) - 100; Sd.mesh.instanceMatrix.needsUpdate = true; }
  const ci = Math.floor(d.pos.x / 1.2), cj = Math.floor(d.pos.z / 1.2), P = Sd.pos;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const L = Sd.grid.get((cj + dj) * 8192 + ci + di); if (!L) continue;
    for (const i of L) {
      if (P[i * 4 + 3] > 50 || Math.hypot(P[i * 4] - d.pos.x, P[i * 4 + 2] - d.pos.z) > 0.24 || Math.abs(P[i * 4 + 1] - d.pos.y - 0.1) > 0.3) continue;
      P[i * 4 + 3] += 100; Sd.gone.push([i, Sd.clock]); Sd.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); Sd.mesh.instanceMatrix.needsUpdate = true;       // a yaw past 50 marks it as taken
      Sd.chain = Sd.clock - Sd.chainT < 1.5 ? Sd.chain + 1 : 1; Sd.chainT = Sd.clock; const school = (i / 6) | 0; Sd.inSchool = school === Sd.school ? Sd.inSchool + 1 : 1; Sd.school = school;
      d.gauge = Math.min(1, (d.gauge || 0) + 0.025); sfx.sardine(Sd.chain); quartierAdd('sard', 1);
      if (Sd.inSchool === 6) { d.gauge = Math.min(1, d.gauge + 0.1); trottScore(150, 'Banc de sardines'); } else trottScore(10, 'Sardine', false);
    }
  }
}
function trottGate() { const d = drone; d.gauge = Math.min(1, (d.gauge || 0) + 0.18); trottScore(100, 'Porte'); }

/* Boost pads and ramps along the scooter's course: one on each leg long and clear enough, pads and ramps in turn.
   A ramp is a wedge to look at and a launch when ridden up; the faster, the higher. */
function trottPads() {
  const T = trott, key = isCar() && world.gates.length ? `${world.name}:${world.gates.length}:${world.gates[0].pos.x.toFixed(2)}:${world.gates[0].pos.z.toFixed(2)}` : '';
  if (key === T.padKey) return; T.padKey = key;
  if (T.padG) { disposeTree(T.padG); scene.remove(T.padG); T.padG = null; } T.pads.length = 0; if (!key) return;
  const G_ = T.padG = new THREE.Group(); scene.add(G_); const city = !!world.city, k = city ? 1 : 0.55, minLeg = city ? 7 : 2.6, gy = (x, z) => (world.groundAt ? world.groundAt(x, z) : 0);
  const chev = (bg, fg) => { const c = newCanvas(64, 128), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 64, 128); x.strokeStyle = fg; x.lineWidth = 9; x.lineJoin = 'miter'; for (let y = 118; y > -20; y -= 30) { x.beginPath(); x.moveTo(8, y); x.lineTo(32, y - 24); x.lineTo(56, y); x.stroke(); } return toTex(c, true, false); };
  const padMat = new THREE.MeshStandardMaterial({ map: chev('#12324a', '#ffd23a'), emissive: 0xffd23a, emissiveMap: chev('#06202e', '#ffd23a'), emissiveIntensity: 0.9, roughness: 0.5 }), wood = new THREE.MeshStandardMaterial({ map: chev('#d9b98a', '#2fa8e0'), roughness: 0.8 }), side = flat(0x2fa8e0, 0.6);
  const pts = [world.spawn.pos, ...world.gates.map((g) => g.pos)]; let n = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < minLeg) continue;
    const ux = dx / L, uz = dz / L, ramp = n % 2 === 1, t = ramp ? 0.5 : 0.45, x = a.x + dx * t, z = a.z + dz * t, y = gy(x, z); let clear = true;
    for (let s = -2.2 * k; s <= 4.2 * k && clear; s += 0.35 * k) { const px = x + ux * s, pz = z + uz * s, py = gy(px, pz); if (Math.abs(py - y) > 0.5 * k + Math.abs(s) * 0.25 || pointBlocked(px, py + 0.12, pz) || pointBlocked(px, py + 0.35, pz) || pointBlocked(px - uz * 0.45 * k, py + 0.15, pz + ux * 0.45 * k) || pointBlocked(px + uz * 0.45 * k, py + 0.15, pz - ux * 0.45 * k)) clear = false; }
    if (!clear) continue; n++;
    const yaw = Math.atan2(-ux, -uz), slope = Math.atan2(gy(x + ux * 0.5 * k, z + uz * 0.5 * k) - gy(x - ux * 0.5 * k, z - uz * 0.5 * k), k), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(slope, yaw, 0, 'YXZ'); G_.add(g);
    if (ramp) {
      const w = 0.95 * k, len = 1.05 * k, h = 0.3 * k, sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(len, h)]), geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.translate(-len / 2, 0, -w / 2); geo.rotateY(Math.PI / 2);   // rises towards -Z, the way of travel
      const m = new THREE.Mesh(geo, side); m.castShadow = m.receiveShadow = true; g.add(m);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, Math.hypot(len, h)), wood); top.rotation.x = -Math.PI / 2 + Math.atan2(h, len); top.position.set(0, h / 2 + 0.004, 0); top.receiveShadow = true; g.add(top);
      T.pads.push({ ramp: true, x, z, y, ux, uz, hw: w / 2, hl: len / 2, cd: 0 });
    } else {
      const w = 0.8 * k, len = 1.3 * k, m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), padMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.receiveShadow = true; g.add(m);
      T.pads.push({ ramp: false, x, z, y, ux, uz, hw: w / 2 + 0.08 * k, hl: len / 2, cd: 0 });
    }
  }
}
function trottPadHits(dt) {
  const d = drone; if (d.state !== 'fly') return;
  for (const P of trott.pads) {
    P.cd -= dt; if (P.cd > 0) continue; const dx = d.pos.x - P.x, dz = d.pos.z - P.z, a = dx * P.ux + dz * P.uz, b = -dx * P.uz + dz * P.ux;
    if (Math.abs(a) > P.hl || Math.abs(b) > P.hw || d.pos.y - CAR_R - P.y > 0.25) continue;
    const along = d.vel.x * P.ux + d.vel.z * P.uz;
    if (P.ramp) { if (along < 1.0 || !d.grounded) continue; P.cd = 1.2; d.hopV = Math.min(5.6, 1.5 + 0.55 * Math.abs(d.vF || along)); sfx.ramp(); d.gauge = Math.min(1, (d.gauge || 0) + 0.05); }
    else { P.cd = 1.0; trottBoost(1.1, 1.2, along > 0 ? 0.6 : 0.2); d.gauge = Math.min(1, (d.gauge || 0) + 0.08); sfx.pad(); d.shake = Math.max(d.shake, 0.3); trottScore(50, 'Boost'); }
  }
}

function trottEmit(x, y, z, vx, vy, vz, life, color) {
  const T = trott; if (!T.pts) return; const i = T.head; T.head = (T.head + 1) % T.n;
  T.pos[i * 3] = x; T.pos[i * 3 + 1] = y; T.pos[i * 3 + 2] = z; T.vel[i * 3] = vx; T.vel[i * 3 + 1] = vy; T.vel[i * 3 + 2] = vz; T.life[i * 2] = life; T.life[i * 2 + 1] = life;
  T.base[i * 3] = ((color >> 16) & 255) / 255; T.base[i * 3 + 1] = ((color >> 8) & 255) / 255; T.base[i * 3 + 2] = (color & 255) / 255;
}
function trottFx(dt) {
  const T = trott, d = drone;
  if (!T.pts) {
    T.pos = new Float32Array(T.n * 3); T.col = new Float32Array(T.n * 3); T.vel = new Float32Array(T.n * 3); T.base = new Float32Array(T.n * 3); T.life = new Float32Array(T.n * 2);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(T.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(T.col, 3));
    const c = newCanvas(32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    T.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.035, map: toTex(c, true, false), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); T.pts.frustumCulled = false; T.pts.renderOrder = 5; scene.add(T.pts);
  }
  const on = isCar() && (game.state === 'play' || game.state === 'replay'); T.pts.visible = on;
  trottPads(); trottSardines(); if (sard.mesh) sard.mesh.visible = on;
  const sty = $('style'), showSty = (isCar() || freeOn()) && game.state === 'play'; if (sty.hidden === showSty) sty.hidden = !showSty;
  if (game.state === 'play') { if (game.time < T.runT - 0.5) { T.style = 0; T.combo = 0; $('style-pts').textContent = '0'; $('style-what').textContent = ''; $('style-combo').textContent = ''; } T.runT = game.time; }
  const hud = $('turbo'); if (hud.hidden !== !(isCar() && game.state === 'play')) hud.hidden = !(isCar() && game.state === 'play');
  if (!on) return;
  // emission: sparks from the rear wheel in a drift, the trail of a boost
  if (game.state === 'play' && d.state === 'fly') {
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), rx = -fz, rz = fx, bx = d.pos.x - fx * 0.11, by = d.pos.y - CAR_R + 0.012, bz = d.pos.z - fz * 0.11;
    if (d.drift && d.grounded) {
      T.emit += dt * (20 + 26 * d.tier + 0.5 * Math.abs(d.slipDeg || 0)); const col = TROT_TIER[d.tier];
      while (T.emit >= 1) { T.emit--; const out = -d.drift * rand(0.3, 1.1), back = rand(0.2, 0.9); trottEmit(bx, by, bz, rx * out - fx * back + d.vel.x * 0.25, rand(0.25, 0.9 + 0.2 * d.tier), rz * out - fz * back + d.vel.z * 0.25, rand(0.18, 0.4), col); }
      if ((T.skid -= dt) <= 0) { T.skid = 0.085; sfx.skid(d.tier / 3); }
    }
    const sp = Math.abs(d.vF || 0);
    if (d.grounded && sp > 1.2 && (d.braking > 0.6 || d.drift)) {                        // tyre smoke: a locked wheel, a slide
      T.smoke += dt * (d.drift ? 10 + 0.5 * Math.abs(d.slipDeg || 0) : 34);
      while (T.smoke >= 1) { T.smoke--; trottEmit(bx + rand(-0.02, 0.02), by + 0.01, bz + rand(-0.02, 0.02), d.vel.x * 0.2 + rand(-0.15, 0.15), rand(0.15, 0.5), d.vel.z * 0.2 + rand(-0.15, 0.15), rand(0.35, 0.7), 0x595650); }
      if (!d.drift && (T.skid -= dt) <= 0) { T.skid = 0.11; sfx.skid(0.15); }
    }
    if (sp > 2.5) {                                                                    // air rushing past: motes ahead that the scooter runs through
      T.wind += dt * (sp - 2.2) * 26;
      while (T.wind >= 1) { T.wind--; const ahead = rand(1.2, 3.6), sidew = rand(-1.1, 1.1); trottEmit(d.pos.x + fx * ahead + rx * sidew, d.pos.y + rand(0, 0.8), d.pos.z + fz * ahead + rz * sidew, 0, 0.5, 0, rand(0.35, 0.6), 0x5d7684); }
    }
    if (d.turbo || d.miniT > 0) {
      T.emit += dt * 70;
      while (T.emit >= 1) { T.emit--; trottEmit(bx + rand(-0.012, 0.012), by + 0.02 + rand(0, 0.02), bz + rand(-0.012, 0.012), -fx * rand(0.2, 0.8) + d.vel.x * 0.15, rand(-0.05, 0.25), -fz * rand(0.2, 0.8) + d.vel.z * 0.15, rand(0.2, 0.42), d.turbo ? (Math.random() < 0.5 ? 0x6fd0ff : 0xffffff) : TROT_TIER[1 + ((Math.random() * 3) | 0)]); }
    }
  }
  for (let i = 0; i < T.n; i++) {
    const l = T.life[i * 2]; if (l <= 0) { if (T.col[i * 3] || T.col[i * 3 + 1] || T.col[i * 3 + 2]) T.col[i * 3] = T.col[i * 3 + 1] = T.col[i * 3 + 2] = 0; continue; }
    const nl = l - dt, k = Math.max(0, nl / T.life[i * 2 + 1]); T.life[i * 2] = nl; T.vel[i * 3 + 1] -= 2.6 * dt;
    T.pos[i * 3] += T.vel[i * 3] * dt; T.pos[i * 3 + 1] += T.vel[i * 3 + 1] * dt; T.pos[i * 3 + 2] += T.vel[i * 3 + 2] * dt;
    T.col[i * 3] = T.base[i * 3] * k; T.col[i * 3 + 1] = T.base[i * 3 + 1] * k; T.col[i * 3 + 2] = T.base[i * 3 + 2] * k;
  }
  T.pts.geometry.attributes.position.needsUpdate = true; T.pts.geometry.attributes.color.needsUpdate = true;
  // gauge and drift lights
  if (game.state === 'play') {
    const gq = Math.round((d.gauge || 0) * 100); if (gq !== T.gaugeShown) { T.gaugeShown = gq; $('turbo-fill').style.width = gq + '%'; hud.classList.toggle('full', gq >= 99); }
    const ang = d.drift ? Math.max(0, Math.round((d.slipDeg || 0) / 2) * 2) : 0, tier = d.drift ? d.tier + 1 : 0, key = tier + (d.turbo ? 10 : 0) + (d.miniT > 0 ? 20 : 0) + ang * 100 + (d.near > 0 ? 50 : 0);
    if (key !== T.tierShown) { T.tierShown = key; hud.dataset.tier = String(tier); hud.classList.toggle('on', !!d.turbo || d.miniT > 0); $('turbo-tag').textContent = tier ? `${ang}°${d.near > 0 ? ' mur' : ''}` : d.turbo ? 'Turbo !' : d.miniT > 0 ? 'Zou !' : 'Turbo'; }
    { const el = $('wh'), on = !!d.wh && d.state === 'fly'; if (el.hidden === on) el.hidden = !on;                                   // the balance: a needle between the ground and the fall, the band to hold it in
      if (on) { const front = d.wh < 0, lim = front ? WH.FOUT : WH.OUT, bal = front ? WH.FBAL : WH.BAL, a = Math.abs(d.wh), key2 = (front ? 1 : 0) + (d.whZone ? 2 : 0);
        $('wh-needle').style.left = `${(clamp(a / lim, 0, 1) * 100).toFixed(1)}%`; $('wh-pts').textContent = String(Math.round(d.whPts || 0));
        if (key2 !== T.whKey) { T.whKey = key2; el.dataset.zone = d.whZone ? '1' : '0'; $('wh-name').textContent = front ? 'Roue avant' : 'Wheelie'; const z = $('wh-zone'); z.style.left = `${((bal - WH.ZONE) / lim * 100).toFixed(1)}%`; z.style.width = `${(2 * WH.ZONE / lim * 100).toFixed(1)}%`; } } }
    const kmh = Math.round(Math.abs(d.vF || 0) * (world.city ? city.col.S : 1) * 3.6); if (kmh !== T.kmh) { T.kmh = kmh; $('kmh').textContent = String(kmh); hud.classList.toggle('fast', kmh >= 80); }
    if (d.state === 'fly' && d.grounded && Math.abs(d.vF || 0) > 0.8 * CAR.VMAX * carK() && T.combo > 0) T.comboT = performance.now();      // flat out, the chain does not run out
  }
}

/* Two bones from a to b with the joint pushed towards the pole: thigh and shin, upper arm and forearm. */
function trottLimb(m1, m2, jt, a, b, len, pole) {
  _tc.subVectors(b, a); const dist = Math.min(_tc.length(), len * 1.999), h = Math.sqrt(Math.max(0, len * len - dist * dist / 4));
  _ta.copy(a).add(b).multiplyScalar(0.5).addScaledVector(pole, h);                    // the joint
  const put = (m, p, q) => { _tc.subVectors(q, p); const L = _tc.length() || 1e-6; m.position.copy(p).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_ty, _tc.multiplyScalar(1 / L)); m.scale.set(1, L, 1); };
  put(m1, a, _ta); put(m2, _ta, b); if (jt) jt.position.copy(_ta);
}
const _hip = new V3(), _sh = new V3(), _ft = new V3(), _hd = new V3(), _pole = new V3();
function syncTrott(dt) {
  const d = drone, G_ = d.rig, replay = game.state === 'replay', vF = replay ? d.thrust : d.vF || 0, sp = Math.abs(vF), playing = game.state === 'play' && d.state === 'fly';
  if (replay) { d.pitch = damp(d.pitch, 0, 6, dt); d.roll = damp(d.roll, 0, 6, dt); d.steer = damp(d.steer, 0, 6, dt); }                // a replay stores where the scooter was, not how it leaned
  for (const w of d.wheels) w.spin.rotation.x -= vF / 0.027 * dt;
  d.fork.rotation.y = -d.steer * 0.9;
  // the whole machine leans, rears up on a boost and points into the slide
  G_.yaw = damp(G_.yaw, playing && d.drift ? -d.drift * (0.42 + 0.12 * input.roll * d.drift) : 0, 9, dt);
  const tr = playing ? d.trick : null, tp = tr ? clamp(tr.t / tr.dur, 0, 1) : 0, ease = tp * tp * (3 - 2 * tp);
  d.deckG.rotation.y = tr && !tr.spin && !tr.flip ? ease * Math.PI * 2 : 0;               // tailwhip: the deck goes round the stem
  G_.tuck = damp(G_.tuck, tr && !tr.spin ? 1 : !d.grounded && playing ? 0.35 : 0, 14, dt);
  const brk = playing ? d.braking || 0 : 0; G_.brk = damp(G_.brk || 0, brk, 10, dt); if (d.tail) d.tail.material.emissiveIntensity = brk > 0.05 ? 12 : 2.5;
  const flip = tr && tr.flip ? ease * Math.PI * 2 : 0;
  d.carBody.rotation.set(d.pitch + flip, G_.yaw + (tr && tr.spin ? -tr.dir * ease * Math.PI * 2 : 0), d.roll, 'YXZ'); d.carBody.position.y = Math.abs(Math.sin(d.pitch)) * 0.108 + (flip ? Math.sin(ease * Math.PI) * 0.16 : 0);   // a wheelie turns about the rear wheel, a hard stop about the front one
  const boost = playing && (d.turbo || d.miniT > 0);
  d.flame.visible = boost; if (boost) { const s = (d.turbo ? 1.25 : 0.9) * (0.8 + Math.random() * 0.4); d.flame.scale.set(s, s * (0.8 + Math.random() * 0.5), s); d.flame.material.color.setHex(d.turbo ? 0x8fdcff : TROT_TIER[1 + ((d.t * 14 | 0) % 3)]); }
  // rider
  G_.R.visible = !(game.state === 'play' && viewOf() === 'fpv' && d.state !== 'held');
  G_.crouch = damp(G_.crouch, boost ? 1 : d.drift ? 0.75 : !d.grounded ? 0.55 : clamp(sp / CAR.VMAX, 0, 1) * 0.35, 7, dt);
  const pushing = playing && d.grounded && input.throttle > 0.2 && vF > -0.1 && vF < 1.0 && !d.drift; G_.kickW = damp(G_.kickW, pushing ? 1 : 0, 8, dt); if (G_.kickW > 0.02) G_.kick += dt * (7 + sp * 3);
  const c = G_.crouch, lean = 0.2 + 0.5 * c - 0.3 * G_.brk;                               // under the brakes the rider sits back
  _hip.set(0, 0.214 - 0.05 * c + 0.03 * G_.tuck - 0.02 * G_.brk, 0.03 + 0.03 * c + 0.035 * G_.brk); G_.torso.position.copy(_hip); G_.torso.rotation.set(-lean, 0, 0);
  G_.head.rotation.set(lean * 0.75, clamp(-d.steer * 0.9 - G_.yaw * 0.6, -0.8, 0.8), 0);
  for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1;
    // legs: one foot ahead of the other on the deck; the back one pushes off the ground at low speed
    _ta.set(sx * 0.02, _hip.y - 0.012, _hip.z); _ft.set(sx * (0.011 + 0.02 * G_.tuck), 0.052 + 0.075 * G_.tuck, i ? 0.072 - 0.03 * G_.tuck : -0.036);
    if (i && G_.kickW > 0.02) { const ph = G_.kick, kx = 0.05, kz = 0.06 + 0.11 * Math.sin(ph), ky = 0.012 + 0.04 * Math.max(0, Math.cos(ph)); _ft.x += (kx - _ft.x) * G_.kickW; _ft.y += (ky - _ft.y) * G_.kickW; _ft.z += (kz - _ft.z) * G_.kickW; }
    _hd.copy(_ta); trottLimb(G_.thigh[i], G_.shin[i], G_.knee[i], _hd, _ft, 0.1, _pole.set(sx * 0.25, 0.1, -1).normalize());
    G_.shoe[i].position.set(_ft.x, _ft.y - 0.008, _ft.z - 0.008); G_.shoe[i].rotation.y = i ? 0.5 : -0.2;
    // arms: shoulders follow the torso, hands stay on the grips as the bars turn
    _sh.set(sx * 0.044, 0.112, 0).applyEuler(G_.torso.rotation).add(_hip);
    const a = d.fork.rotation.y; _hd.set(sx * 0.052 * Math.cos(a) + 0.024 * Math.sin(a), 0.278, -0.1 + 0.024 * Math.cos(a) - sx * 0.052 * Math.sin(a));
    trottLimb(G_.upper[i], G_.fore[i], null, _sh, _hd, 0.074, _pole.set(sx * 0.7, -0.6, 0.35).normalize()); G_.hand[i].position.copy(_hd);
  }
}

/* === 15-ambiance.js === */
/* ------------------------------------------------------------------ ambiance: the hour and the weather of the city levels
   One preset sets everything that makes a mood: where the sun (or the moon) stands and what colour it has, the sky and its clouds,
   the haze and the shafts of light it catches, rain, wet streets and lightning, the mistral in the trees, the lit windows of the night,
   the grade of the picture and the sounds of the place. Marseille first: the default is the golden hour, the sun low over the harbour mouth.
   Heights and distances below are metres; they are divided by the level's scale when applied. */
const AMBIANCES = {
  base: { name: 'Sans météo', plain: true, sun: null, sunCol: 0xfff1dc, sunInt: 4.6, hemi: [0xdfe6f2, 0x9a8f82, 0.8], zenith: [0.11, 0.30, 0.74], horizon: [0.60, 0.74, 0.93], fog: { col: [0.5, 0.62, 0.8], vis: 9000, low: 0, fall: 120 }, scatter: 0, rays: 0,
    cloud: [0, [1, 1, 1], [0.6, 0.7, 0.8], 0], stars: 0, exposure: 1.2, bloom: 0.14, env: 0.55, grade: { hi: [1.04, 1.0, 0.95], lo: [-0.012, 0.002, 0.026], sat: 1, con: 0.14 }, wet: 0, rain: 0, wind: 0.2, night: 0, glow: 0.22, sound: {} },
  aube: { name: 'Aube', sun: [96, 7], sunCol: 0xffb48a, sunInt: 2.6, hemi: [0xbfc8e6, 0x8f7f80, 0.75], zenith: [0.20, 0.36, 0.70], horizon: [0.98, 0.72, 0.62], fog: { col: [0.86, 0.72, 0.70], vis: 4200, low: 0.8, fall: 22 }, scatter: 1.3, rays: 0.5,
    cloud: [0.38, [1.0, 0.80, 0.72], [0.50, 0.46, 0.60], 0.006], stars: 0.0, exposure: 1.18, bloom: 0.2, env: 0.5, grade: { hi: [1.05, 0.98, 0.94], lo: [0.0, 0.004, 0.03], sat: 0.96, con: 0.12 }, wet: 0.25, rain: 0, wind: 0.15, night: 0.12, glow: 0.2, sound: { wind: 0.02, gulls: 1 } },
  jour: { name: 'Plein jour', sun: null, sunCol: 0xfff3df, sunInt: 4.8, hemi: [0xdce7f8, 0xa29382, 0.84], zenith: [0.09, 0.28, 0.76], horizon: [0.62, 0.77, 0.96], fog: { col: [0.56, 0.70, 0.88], vis: 9800, low: 0.22, fall: 120 }, scatter: 0.42, rays: 0.16,
    cloud: [0.22, [1.0, 1.0, 1.0], [0.60, 0.68, 0.82], 0.004], stars: 0, exposure: 1.22, bloom: 0.16, env: 0.58, grade: { hi: [1.05, 1.01, 0.95], lo: [-0.012, 0.003, 0.028], sat: 1.08, con: 0.16 }, wet: 0, rain: 0, wind: 0.22, night: 0, glow: 0.22, sound: { cicadas: 0.5, gulls: 1 } },
  mistral: { name: 'Mistral', sun: [222, 44], sunCol: 0xfff6e6, sunInt: 5.3, hemi: [0xcfe2ff, 0x9c9082, 0.84], zenith: [0.04, 0.20, 0.74], horizon: [0.50, 0.72, 0.98], fog: { col: [0.50, 0.69, 0.94], vis: 32000, low: 0.04, fall: 200 }, scatter: 0.24, rays: 0.08,
    cloud: [0.06, [1.0, 1.0, 1.0], [0.68, 0.75, 0.88], 0.03], stars: 0, exposure: 1.25, bloom: 0.14, env: 0.62, grade: { hi: [1.03, 1.01, 0.98], lo: [-0.018, 0.002, 0.042], sat: 1.16, con: 0.20 }, wet: 0, rain: 0, wind: 1.0, night: 0, glow: 0.22, dust: 1, sound: { wind: 0.5, gulls: 0.6 } },
  doree: { name: 'Heure dorée', sun: [263, 10.5], sunCol: 0xffac64, sunInt: 4.85, hemi: [0xe8d4d6, 0xb68b6a, 0.88], zenith: [0.11, 0.24, 0.64], horizon: [1.0, 0.61, 0.34], fog: { col: [0.94, 0.63, 0.42], vis: 8200, low: 0.28, fall: 42 }, scatter: 1.65, rays: 0.92,
    cloud: [0.30, [1.0, 0.74, 0.48], [0.44, 0.34, 0.52], 0.005], stars: 0, exposure: 1.24, bloom: 0.26, env: 0.46, grade: { hi: [1.08, 0.99, 0.90], lo: [-0.010, 0.001, 0.048], sat: 1.12, con: 0.18 }, wet: 0, rain: 0, wind: 0.3, night: 0.1, glow: 0.22, sound: { cicadas: 0.3, gulls: 1 } },
  orage: { name: 'Orage', sun: [205, 48], sunCol: 0xb9c4d6, sunInt: 0.75, hemi: [0xaab6c8, 0x6f7078, 1.02], zenith: [0.20, 0.24, 0.31], horizon: [0.44, 0.49, 0.56], fog: { col: [0.42, 0.46, 0.53], vis: 1600, low: 0.5, fall: 60 }, scatter: 0.12, rays: 0,
    cloud: [1.0, [0.54, 0.57, 0.62], [0.15, 0.17, 0.23], 0.022], stars: 0, exposure: 1.08, bloom: 0.22, env: 0.52, grade: { hi: [0.97, 1.0, 1.05], lo: [0.0, 0.006, 0.024], sat: 0.84, con: 0.19 }, wet: 1, rain: 1, wind: 0.75, night: 0.35, glow: 0.3, storm: 1, sound: { rain: 0.5, wind: 0.25 } },
  nuit: { name: 'Nuit', sun: [148, 38], sunCol: 0x9db4ff, sunInt: 0.98, hemi: [0x4a5c9a, 0x7a5236, 0.95], zenith: [0.006, 0.014, 0.045], horizon: [0.055, 0.072, 0.155], fog: { col: [0.05, 0.065, 0.13], vis: 6400, low: 0.4, fall: 50 }, scatter: 0.28, rays: 0,
    cloud: [0.2, [0.14, 0.16, 0.28], [0.02, 0.025, 0.065], 0.004], stars: 1, exposure: 1.24, bloom: 0.52, env: 0.62, grade: { hi: [1.02, 0.99, 1.03], lo: [-0.004, 0.005, 0.034], sat: 1.04, con: 0.16 }, wet: 0.15, rain: 0, wind: 0.2, night: 1, glow: 0.06, sound: { crickets: 0.5 } },
};
const AMB_ORDER = ['doree', 'jour', 'mistral', 'aube', 'orage', 'nuit'], AMB_ODDS = { doree: 3, jour: 2, mistral: 2, aube: 1.5, orage: 1.5, nuit: 1.5 };
const amb = { id: 'doree', uni: { uTime: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uWind: { value: 0.3 }, uWindDir: { value: new THREE.Vector2(0.55, 0.83) }, uFlash: { value: 0 } },
  sky: null, pass: null, rain: null, dust: null, gulls: null, flock: null, flash: 0, nextFlash: 8, thunder: 0, audio: null, gullT: 4, on: false, night: [] };
settings.ambChoice = (() => { const v = store.get('drone-bureau-ambiance'); return v === 'off' || AMB_ORDER.includes(v) ? v : v === 'alea' ? 'alea' : store.get('drone-bureau-meteo') === 'non' ? 'off' : 'alea'; })();      // 'alea': another sky at each flight; an ambiance by name; 'off': no weather at all, the lighter rendering
settings.weather = settings.ambChoice !== 'off'; if (!settings.weather) amb.id = 'base';

/* ---- sky: gradient, sun and its glow, clouds that drift, stars and a moon */
function ambSkyMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uZenith: { value: new V3() }, uHorizon: { value: new V3() }, uCloudCol: { value: new V3() }, uCloudShade: { value: new V3() }, uCloud: { value: 0 }, uCloudSpeed: { value: 0.004 },
      uStars: { value: 0 }, uDisc: { value: 1 }, uTime: amb.uni.uTime, uFlash: amb.uni.uFlash },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uSunCol, uZenith, uHorizon, uCloudCol, uCloudShade; uniform float uCloud, uCloudSpeed, uStars, uDisc, uTime, uFlash;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return s * 1.04; }
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
        // Physically-inspired Rayleigh gradient + warm Mie horizon band toward the sun
        vec3 c = mix(uHorizon, uZenith, pow(h, 0.46));
        float horizonBelt = exp(-h * 7.5);
        c += uSunCol * (pow(s, 4.0) * 0.28 + pow(s, 14.0) * 0.22) * horizonBelt * uDisc;
        if (uStars > 0.0) {
          vec3 q = d * 260.0, cell = floor(q); float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453), tw = 0.7 + 0.3 * sin(uTime * 3.0 + r * 40.0);
          c += vec3(0.9, 0.95, 1.0) * smoothstep(0.32, 0.0, length(fract(q) - 0.5)) * step(0.982, r) * tw * uStars * smoothstep(0.02, 0.3, d.y) * 1.45;
          c += vec3(0.95, 0.97, 1.0) * (smoothstep(0.99955, 0.9997, s) * 2.4 + pow(s, 240.0) * 0.34) * uStars;
        }
        c += uSunCol * (pow(s, 950.0) * 32.0 + pow(s, 44.0) * 0.55 + pow(s, 6.0) * 0.18) * uDisc;
        if (uCloud > 0.01 && d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.13) * 1.5 + uTime * uCloudSpeed * vec2(0.9, 0.35);
          float n = fbm(p) * 0.72 + vn(p * 5.3 + 3.1) * 0.19 + vn(p * 11.0 + 7.0) * 0.09, t = mix(0.74, 0.2, uCloud);
          float dens = smoothstep(t, t + 0.2, n) * smoothstep(0.0, 0.11, d.y), thick = smoothstep(t + 0.06, t + 0.42, n);
          float silver = pow(s, 10.0) * (1.0 - thick * 0.78) * 0.85 * uDisc;
          vec3 cc = mix(uCloudCol, uCloudShade, thick) + uSunCol * silver + vec3(0.9, 0.93, 1.0) * uFlash * (0.5 + n);
          c = mix(c, cc, dens);
        }
        c = mix(c, uHorizon * 0.92, smoothstep(0.0, -0.06, d.y));
        gl_FragColor = vec4(c * 1.15, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

/* ---- atmosphere pass: haze that thickens near the ground and glows towards the sun, and the shafts of light the skyline cuts in it.
   It reads the depth of the frame just drawn, so it comes first, in linear light, before bloom. */
const AtmoShader = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uCam: { value: new V3() }, uSunDir: { value: new V3(0, 1, 0) },
    uFogCol: { value: new V3(0.5, 0.6, 0.8) }, uSunCol: { value: new V3(1, 0.9, 0.8) }, uDensity: { value: 0.001 }, uFall: { value: 0.1 }, uBase: { value: 0 }, uLow: { value: 0.3 }, uScatter: { value: 0.5 }, uRays: { value: 0 },
    uSunUv: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }, uAspect: { value: 1 }, uTime: amb.uni.uTime, uSkyDist: { value: 4300 }, uSkyZ: { value: 0.99999 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `precision highp float;
    uniform sampler2D tDiffuse, tDepth; uniform mat4 uProjInv, uViewInv; uniform vec3 uCam, uSunDir, uFogCol, uSunCol; uniform float uDensity, uFall, uBase, uLow, uScatter, uRays, uSunVis, uAspect, uTime, uSkyDist, uSkyZ; uniform vec2 uSunUv; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 worldAt(vec2 uv, float z){ vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); v /= v.w; return (uViewInv * v).xyz; }
    float open(vec2 uv){ return step(uSkyZ, texture2D(tDepth, clamp(uv, 0.0, 1.0)).x); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv); float z = texture2D(tDepth, vUv).x; vec3 ray = worldAt(vUv, z) - uCam; float dist = length(ray); vec3 dir = ray / max(dist, 1e-4);
      float sky = step(uSkyDist, dist), s = max(dot(dir, uSunDir), 0.0);
      // a thin haze everywhere and a thicker layer that hugs the ground: both integrated along the ray
      float dy = ray.y, k = uFall, a = exp(-max(uCam.y - uBase, -4.0 / k) * k), t = k * dy, layer = abs(t) > 1e-3 ? (1.0 - exp(-t)) / t : 1.0;
      float od = uDensity * dist * (1.0 + uLow * 14.0 * a * layer), fog = (1.0 - exp(-od)) * (1.0 - sky);
      vec3 fc = uFogCol + uSunCol * (pow(s, 7.0) * uScatter * 0.5 + pow(s, 2.0) * uScatter * 0.08);
      vec3 col = mix(c.rgb, fc, clamp(fog, 0.0, 1.0));
      if (uRays > 0.001 && uSunVis > 0.001) {                                                    // march towards the sun on screen: lit where the sky shows, dark behind roofs
        vec2 d = uSunUv - vUv; float L = length(d * vec2(uAspect, 1.0)); const int N = 8; vec2 st = d / float(N) * min(1.0, 0.55 / max(L, 1e-3));
        float acc = 0.0, j = hash(vUv * vec2(917.0, 613.0) + fract(uTime)); vec2 p = vUv + st * j;
        for (int i = 0; i < N; i++) { acc += open(p) * (1.0 - float(i) / float(N)); p += st; }
        acc /= float(N) * 0.5;
        col += uSunCol * acc * exp(-L * 2.4) * uRays * uSunVis * 0.55 * (0.35 + 0.65 * (1.0 - sky));
      }
      gl_FragColor = vec4(col, c.a);
    }`,
};
class AtmoPass extends ShaderPass {
  render(renderer, writeBuffer, readBuffer, dt, mask) { this.uniforms.tDepth.value = readBuffer.depthTexture; super.render(renderer, writeBuffer, readBuffer, dt, mask); }
}

/* ---- rain and wind-blown dust: a box of streaks (or motes) that follows the camera and wraps round it, moved on the graphics card */
function ambWeather() {
  if (amb.rain) return;
  const mk = (n, lines) => {
    const base = new Float32Array(n * (lines ? 6 : 3)), end = new Float32Array(n * (lines ? 2 : 1));
    for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); if (lines) { base.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; } else { base.set([x, y, z], i * 3); end[i] = Math.random(); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(base, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); geo.boundingSphere = new THREE.Sphere(new V3(), 1e6); return geo;
  };
  const common = `uniform vec3 uBox, uVel, uCamP; uniform float uTime, uAmount; attribute float aEnd; varying float vA;
    vec3 wrap(vec3 b){ vec3 p = b * uBox + uVel * uTime; return mod(p - uCamP + uBox * 0.5, uBox) - uBox * 0.5 + uCamP; }`;
  amb.rain = new THREE.LineSegments(mk(4200, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
    uniforms: { uBox: { value: new V3(14, 9, 14) }, uVel: { value: new V3(1, -9, 0.5) }, uCamP: { value: new V3() }, uTime: amb.uni.uTime, uAmount: { value: 0 }, uLen: { value: 0.3 }, uCol: { value: new V3(0.72, 0.8, 0.9) } },
    vertexShader: common + `uniform float uLen; void main(){ vec3 p = wrap(position) - normalize(uVel) * uLen * aEnd; vA = 1.0 - aEnd * 0.7; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'uniform float uAmount; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, 0.26 * uAmount * vA); }' }));
  amb.dust = new THREE.Points(mk(420, false), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
    uniforms: { uBox: { value: new V3(16, 5, 16) }, uVel: { value: new V3(6, 0.2, 3) }, uCamP: { value: new V3() }, uTime: amb.uni.uTime, uAmount: { value: 0 }, uSize: { value: 12 } },
    vertexShader: common + `uniform float uSize; varying float vK; void main(){ vec3 p = wrap(position); p.y += sin(uTime * 2.3 + aEnd * 40.0) * 0.12; vK = aEnd; vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = uSize * (0.5 + aEnd) / max(0.3, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform float uAmount; varying float vK; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(q * vec2(1.0, 2.2))); gl_FragColor = vec4(mix(vec3(0.78, 0.72, 0.58), vec3(0.42, 0.50, 0.26), step(0.6, vK)), a * 0.55 * uAmount); }' }));
  for (const o of [amb.rain, amb.dust]) { o.frustumCulled = false; o.renderOrder = 6; o.userData.noAO = true; o.visible = false; scene.add(o); }
}

/* ---- gulls: a body and two wings of two panels each, flown and flapped in the vertex shader (one draw call for a whole flight of them).
   Two kinds: those that wheel over a place (the harbour, the hill of the Bonne Mère), and a loose flight that is always somewhere round the
   craft, wherever it goes: their circles are anchored to the ground and wrap round the eye, between 20 and 75 m above the ground below it. */
function gullMesh(cen, par, S, wrap) {
  const n = par.length / 3, geo = new THREE.InstancedBufferGeometry(), k = 1.5 / S * 0.5;
  // x: along the span (1 = wing tip), z: nose to tail. Inner panel, outer panel swept back, on each side; the body is a sliver between them
  const W = [[0, -0.2], [0.5, -0.06], [0, 0.16], [0.5, -0.06], [0.5, 0.1], [0, 0.16], [0.5, -0.06], [1, 0.08], [0.5, 0.1]], tri = [];
  for (const sd of [1, -1]) for (const [x, z] of W) tri.push(x * sd * k, 0, z * k);
  tri.push(0, 0, -0.34 * k, 0.05 * k, 0, 0.1 * k, -0.05 * k, 0, 0.1 * k, 0.05 * k, 0, 0.1 * k, 0, 0, 0.36 * k, -0.05 * k, 0, 0.1 * k);
  tri.push(0, 0.01 * k, -0.36 * k, 0, 0.075 * k, -0.1 * k, 0, -0.085 * k, -0.05 * k, 0, 0.075 * k, -0.1 * k, 0, 0, 0.38 * k, 0, -0.085 * k, -0.05 * k);      // and its profile, upright: seen from the side a flat bird would be a line
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
  geo.setAttribute('aCen', new THREE.InstancedBufferAttribute(cen, 4)); geo.setAttribute('aPar', new THREE.InstancedBufferAttribute(par, 3)); geo.instanceCount = n; geo.boundingSphere = new THREE.Sphere(new V3(), 1e6);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uTime: amb.uni.uTime, uLight: { value: new THREE.Color(1, 1, 1) }, uEye: { value: new V3() }, uWrap: { value: wrap || 0 }, uK: { value: k } },
    vertexShader: `attribute vec4 aCen; attribute vec3 aPar; uniform float uTime, uWrap, uK; uniform vec3 uEye; varying float vTip, vUnder;
      void main(){ float a = aPar.x + uTime * aPar.y / max(aCen.w, 0.5) * 2.2, ca = cos(a), sa = sin(a), dirS = sign(aPar.y);
        vec3 o = aCen.xyz; if (uWrap > 0.0) { o.xz = uEye.xz + mod(aCen.xz - uEye.xz + uWrap, 2.0 * uWrap) - uWrap; o.y += uEye.y; }
        vec3 c = o + vec3(ca, 0.0, sa) * aCen.w; c.y += sin(uTime * 0.31 * aPar.z + aPar.x) * aCen.w * 0.12;
        float nearK = smoothstep(0.5, 1.5, distance(c, cameraPosition));                                   // none in the lens: a gull about to cross the eye folds away
        vec3 fwd = vec3(-sa, 0.0, ca) * dirS * nearK, side = vec3(ca, 0.0, sa) * nearK; float span = abs(position.x) / uK, glide = step(-0.2, sin(uTime * 0.23 * aPar.z + aPar.x * 3.0));
        float flap = sin(uTime * 6.0 * aPar.z + aPar.x * 5.0) * mix(0.55, 0.07, glide), bank = 0.42 * sign(position.x) * span;      // they bank into their circle: the outer wing is the high one
        float lift = (span * flap + (span < 0.6 ? span * 0.56 : 0.28 - (span - 0.5) * 0.34 + (span - 0.5) * flap * 0.9) + bank) * uK;        // the wing rises to the wrist, then droops: an M seen from the front
        vec3 p = c + side * position.x * aPar.z + fwd * (-position.z) * aPar.z + vec3(0.0, (lift + position.y) * aPar.z * nearK, 0.0); vTip = span; vUnder = step(cameraPosition.y, c.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 uLight; varying float vTip, vUnder;
      void main(){ vec3 back = mix(vec3(0.97), vec3(0.60, 0.64, 0.70), smoothstep(0.07, 0.22, vTip)), under = mix(vec3(0.52, 0.53, 0.56), vec3(0.36, 0.38, 0.42), smoothstep(0.1, 0.7, vTip));      // seen from above: white body, grey mantle; from below, against the sky: a grey shape
        gl_FragColor = vec4(mix(mix(back, under, vUnder), vec3(0.1, 0.1, 0.12), smoothstep(0.84, 0.97, vTip)) * uLight, 1.0); }` }));                                              // black wing tips either way
  m.frustumCulled = false; m.userData.noAO = true; return m;
}
function buildGulls(G, centres, S) {
  const n = centres.reduce((s, c) => s + c[4], 0); if (!n) return;
  const cen = new Float32Array(n * 4), par = new Float32Array(n * 3); let i = 0;
  for (const [x, y, z, r, cnt] of centres) for (let j = 0; j < cnt; j++, i++) { cen.set([x + rand(-r, r) * 0.5, y + rand(-0.3, 1) * r * 0.4, z + rand(-r, r) * 0.5, r * rand(0.25, 1)], i * 4); par.set([rand(0, 6.28), rand(0.25, 0.6) * (Math.random() < 0.5 ? 1 : -1), rand(0.7, 1.3)], i * 3); }
  amb.gulls = gullMesh(cen, par, S); G.add(amb.gulls);
}
const _gullC = new THREE.Color();
const FLOCK = { n: 45, wrap: 100, low: 12, high: 70 };            // metres: the square they wrap in round the eye (half side), their heights above the ground under it
function updateFlock(dt, P) {
  const on = !!world.city && !world.monde && !!city.col && !P.stars && !P.storm; if (!on) { if (amb.flock) amb.flock.visible = false; return; }
  const S = city.col.S;
  if (!amb.flock || amb.flock.userData.S !== S) { if (amb.flock) { amb.flock.geometry.dispose(); amb.flock.material.dispose(); scene.remove(amb.flock); }
    const n = FLOCK.n, cen = new Float32Array(n * 4), par = new Float32Array(n * 3), w = FLOCK.wrap / S;
    for (let i = 0; i < n; i++) { cen.set([rand(-w, w), rand(FLOCK.low, FLOCK.high) / S, rand(-w, w), rand(9, 30) / S], i * 4); par.set([rand(0, 6.28), rand(0.3, 0.6) * (Math.random() < 0.5 ? 1 : -1), rand(1.2, 1.6)], i * 3); }      // a little larger than life: at the scale of the city a real gull is a speck
    amb.flock = gullMesh(cen, par, S, w); amb.flock.userData.S = S; amb.flock.userData.base = null; scene.add(amb.flock); }
  const F = amb.flock, e = F.material.uniforms.uEye.value, g = world.groundAt ? world.groundAt(camera.position.x, camera.position.z) : 0; F.visible = true;
  F.userData.base = F.userData.base === null ? g : damp(F.userData.base, g, 0.6, dt); e.set(camera.position.x, F.userData.base, camera.position.z);      // their floor follows the relief under the eye, slowly
  F.material.uniforms.uLight.value.setRGB(1, 1, 1).lerp(_gullC.set(P.sunCol), 0.4).multiplyScalar(lerp(1, 0.55, P.night || 0));
}

/* ---- materials that answer to the hour: windows lit at night, trees moved by the wind, wet and rippling ground */
function ambWindows(mat, cells, wash = 0.12) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = amb.uni.uNight; sh.uniforms.uWash = { value: wash }; sh.uniforms.uCells = { value: cells ? new THREE.Vector2(cells[0], cells[1]) : new THREE.Vector2(0, 0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNW; uniform float uNight, uWash; uniform vec2 uCells;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= 1.0 - 0.85 * uNight; totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.32) * uWash * uNight;      // street lamps and shop fronts
      if (uNight > 0.01) {
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); vec2 cell = uCells.x > 0.0 ? floor(vMapUv * uCells) + floor(vNW.xz * 0.21) * 7.0 : floor(vec2((vNW.x + vNW.z) * 1.9, vNW.y * 1.25));
        vec2 room = uCells.x > 0.0 ? cell : floor(vec2((vNW.x + vNW.z) * 0.62, vNW.y * 0.345));      // on a photographed wall the light is switched by half-metre cells, its colour is chosen by room (1.6 m by a floor): one window, one colour
        float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), r2 = fract(r * 7.3), q = fract(sin(dot(room, vec2(39.3468, 11.135))) * 24634.6345), q2 = fract(q * 61.7), glass = 1.0 - smoothstep(0.022, 0.05, lum);
        // the owner, 2 December 2026: « les fenêtres sont souvent trop brillantes, baisse un peu, et varie les teintes ». A lit window was 1.2 to 3.4 strong, which the screen shows as
        // plain white, and nine in ten were the same orange; 0.34 to 0.96 was then too dull for him (« trouve un entre-deux, tu peux varier teinte et intensité »): now 0.42 to 2.2, most of them low (the square of a random number: half are under 0.86, one in six over 1.6), so that the colour of most survives and a few shine: from the amber of an old bulb to warm white, one in eight the cold white of
        // a LED, one in twenty-five the dim blue of a television; 44 % of the cells lit for 50 %.
        vec3 tint = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.86, 0.64), q); float tv = step(0.96, q2); tint = mix(tint, vec3(0.78, 0.89, 1.0), step(0.835, q2)); tint = mix(tint, vec3(0.42, 0.60, 1.0), tv);
        float pane = 1.0; if (uCells.x <= 0.0) { vec2 f = fract(vec2((vNW.x + vNW.z) * 1.9, vNW.y * 1.25)); pane = smoothstep(0.0, 0.1, f.x) * smoothstep(1.0, 0.9, f.x) * smoothstep(0.0, 0.08, f.y) * smoothstep(1.0, 0.92, f.y) * (0.62 + 0.38 * f.y); }      // a dark stretch of a photograph lit as one flat slab: glazing bars between the cells, and each pane brighter towards its top
        totalEmissiveRadiance += tint * glass * pane * step(1.0 - 0.44 * uNight, r) * (0.42 + 1.75 * r2 * r2) * (1.0 - 0.4 * tv) * min(1.0, uNight * 1.6);
      }`);
  };
  mat.customProgramCacheKey = () => 'amb-windows5' + (cells ? cells.join('x') : '') + wash;
}
function ambSway(mat, amount) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = amb.uni.uTime; sh.uniforms.uWind = amb.uni.uWind; sh.uniforms.uWindDir = amb.uni.uWindDir;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; uniform vec2 uWindDir;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, lift = clamp(position.y + 0.6, 0.0, 1.6);
          float sw = sin(uTime * (1.3 + uWind) + ph) * 0.6 + sin(uTime * (2.9 + uWind * 2.0) + ph * 1.7 + position.y * 5.0 + position.x * 3.0) * 0.4;
          transformed.xz += uWindDir * (sw * 0.035 + 0.05 * uWind) * (0.3 + uWind) * lift * ${amount.toFixed(2)}; }
      #endif`);
  };
  mat.customProgramCacheKey = () => 'amb-sway' + amount;
}

/* ---- sounds of the place: cicadas, wind, rain, crickets; gulls and thunder now and then */
function ambAudio() {
  const a = audio; if (!a.ctx || amb.audio) return amb.audio;
  const ctx = a.ctx, loop = () => { const n = ctx.createBufferSource(); n.buffer = a.noiseBuf; n.loop = true; n.start(); return n; }, gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const band = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }, lfo = (f, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  const out = { cicadas: gain(), wind: gain(), rain: gain(), crickets: gain() }; for (const g of Object.values(out)) g.connect(a.master);
  { const f = band('bandpass', 5200, 9), am = gain(0.5), l = lfo(15, 'square'), lg = gain(0.5), slow = lfo(0.11), sg = gain(0.25); loop().connect(f); f.connect(am); l.connect(lg); lg.connect(am.gain); slow.connect(sg); sg.connect(am.gain); am.connect(out.cicadas); }
  { const f = band('lowpass', 420), am = gain(0.6), l = lfo(0.13), lg = gain(0.35), f2 = band('bandpass', 900, 0.7), g2 = gain(0.25); loop().connect(f); f.connect(am); l.connect(lg); lg.connect(am.gain); am.connect(out.wind); loop().connect(f2); f2.connect(g2); g2.connect(am); }
  { const f = band('highpass', 1800), f2 = band('lowpass', 9000), low = band('lowpass', 300), lg = gain(0.5); loop().connect(f); f.connect(f2); f2.connect(out.rain); loop().connect(low); low.connect(lg); lg.connect(out.rain); }
  { const o = lfo(4300), am = gain(0), l = lfo(32, 'square'), lg = gain(0.5), gate = lfo(1.4, 'square'), gg = gain(0.5); o.connect(am); l.connect(lg); lg.connect(am.gain); gate.connect(gg); gg.connect(am.gain); am.connect(out.crickets); }
  return (amb.audio = out);
}

/* ---- applying a preset */
function ambSun(P) { const D = city.data, s = P.sun || (D ? [D.head.sun.az, D.head.sun.el] : [210, 51]), a = s[0] * DEG, e = s[1] * DEG; return new V3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
function applyAmbiance(recapture = true) {
  const P = AMBIANCES[amb.id], S = city.col ? city.col.S : 4, k = S / 4, U = amb.uni; amb.on = true; ambWeather();
  city.toSun.copy(ambSun(P)); lights.sunDir.copy(city.toSun).multiplyScalar(-1);
  lights.sun.color.set(P.sunCol); lights.sun.intensity = P.sunInt; lights.sun.castShadow = true; lights.hemi.color.set(P.hemi[0]); lights.hemi.groundColor.set(P.hemi[1]); lights.hemi.intensity = P.hemi[2]; amb.hemi = P.hemi[2];
  renderer.toneMappingExposure = P.exposure; U.uWet.value = P.wet; U.uNight.value = P.night; U.uWind.value = P.wind;
  const fogC = new THREE.Color().setRGB(P.fog.col[0], P.fog.col[1], P.fog.col[2]), dens = 3 / P.fog.vis * S;              // visibility: where three quarters and more of the light is haze
  const hazePass = !!fx.composer && !P.plain; amb.usePass = hazePass;
  scene.background.copy(fogC); scene.fog = hazePass ? null : new THREE.FogExp2(fogC, P.plain ? 0.0032 * 320 / Math.max(320, city.data ? city.data.head.half : 320) * (S / 4) : dens * (1 + P.fog.low * 2));
  if (amb.sky) { const u = amb.sky.uniforms; u.uSun.value.copy(city.toSun); u.uSunCol.value.set(P.sunCol); u.uZenith.value.fromArray(P.zenith); u.uHorizon.value.fromArray(P.horizon); u.uCloud.value = P.cloud[0]; u.uCloudCol.value.fromArray(P.cloud[1]); u.uCloudShade.value.fromArray(P.cloud[2]); u.uCloudSpeed.value = P.cloud[3] * 4; u.uStars.value = P.stars; u.uDisc.value = P.storm ? 0.05 : P.stars ? 0.0 : 1; }
  if (amb.pass) { const u = amb.pass.uniforms; u.uSunDir.value.copy(city.toSun); u.uFogCol.value.fromArray(P.fog.col); { const sc = new THREE.Color(P.sunCol); u.uSunCol.value.set(sc.r, sc.g, sc.b).multiplyScalar(P.stars ? 0.25 : 1); } u.uDensity.value = dens; u.uFall.value = S / P.fog.fall; u.uLow.value = P.fog.low; u.uScatter.value = P.scatter; u.uRays.value = P.rays;
    u.uBase.value = (city.col ? city.col.gmin : 0) + city.off.y; u.uSkyDist.value = 4300; }
  if (amb.rain) { const w = new V3(U.uWindDir.value.x, 0, U.uWindDir.value.y); amb.rain.material.uniforms.uAmount.value = P.rain; amb.rain.material.uniforms.uVel.value.set(w.x * 2.2 * P.wind, -7.5, w.z * 2.2 * P.wind).multiplyScalar(1 / k); amb.rain.material.uniforms.uBox.value.set(14, 9, 14).multiplyScalar(1 / k); amb.rain.material.uniforms.uLen.value = 0.2 / k;
    amb.dust.material.uniforms.uAmount.value = P.dust || 0; amb.dust.material.uniforms.uVel.value.set(w.x * 7, 0.15, w.z * 7).multiplyScalar(1 / k); amb.dust.material.uniforms.uBox.value.set(16, 5, 16).multiplyScalar(1 / k); amb.dust.material.uniforms.uSize.value = 26 / k; }
  if (amb.gulls) { amb.gulls.visible = !P.stars && !P.storm; amb.gulls.material.uniforms.uLight.value.copy(new THREE.Color(P.sunCol)).lerp(new THREE.Color(0xffffff), 0.6).multiplyScalar(P.storm ? 0.6 : 1); }
  for (const n of amb.night) n.mat[n.key] = lerp(n.day, n.night, P.night);
  districtAmb(P);
  for (const m of city.photoMesh || []) if (m) m.material.emissiveIntensity = P.glow;
  if (fx.lens) { const u = fx.lens.uniforms; u.uHi.value.fromArray(P.grade.hi); u.uLo.value.fromArray(P.grade.lo); u.uSat.value = P.grade.sat; u.uCon.value = P.grade.con; }
  syncFx(); ambLabel();
  if (recapture && city.built) { const c = game.state === 'play' || game.state === 'paused' ? drone.pos : world.spawn.pos; citySun(c.x, c.y, c.z); captureCityEnv(amb.envAt || (game.state === 'play' || game.state === 'paused' ? c.clone().setY(c.y + 1.5) : undefined)); scene.environmentIntensity = P.env; }
}
function ambianceOff() {
  amb.on = false; renderer.toneMappingExposure = 1.2; for (const o of [amb.rain, amb.dust]) if (o) o.visible = false;
  if (fx.lens) { const u = fx.lens.uniforms; u.uHi.value.set(1.04, 1.0, 0.95); u.uLo.value.set(-0.012, 0.002, 0.026); u.uSat.value = 1; u.uCon.value = 0.14; }
  if (amb.audio && audio.ctx) for (const g of Object.values(amb.audio)) g.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.2);
  syncFx();
}
function ambLabel() { const sel = $('amb-select'); if (!sel) return;
  if (!sel.options.length) { const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); }; opt('alea', 'Aléatoire'); for (const id of AMB_ORDER) opt(id, AMBIANCES[id].name); opt('off', 'Désactivée · rendu plus léger'); }
  sel.options[0].textContent = settings.ambChoice === 'alea' && world.city ? `Aléatoire · ${AMBIANCES[amb.id].name} cette fois` : 'Aléatoire · change à chaque vol'; sel.value = settings.ambChoice; }
function setAmbiance(id, announce) {
  if (!AMBIANCES[id]) return; amb.id = id; amb.played = false;
  if (world.city) { applyAmbiance(); if (announce && game.state === 'play') toast(`Ambiance : ${AMBIANCES[id].name}`); } else ambLabel();
}
function nextAmbiance(announce) { if (!settings.weather) { if (announce) toast('Ambiances désactivées (menu)'); return; } setAmbiance(AMB_ORDER[(AMB_ORDER.indexOf(amb.id) + 1) % AMB_ORDER.length], announce); }
/* With the weather option on, the hour and the weather are drawn at random: on entering a level, and again for each new flight. */
function rollAmbiance() {
  if (!settings.weather) return 'base'; if (amb.once) { const k = amb.once; amb.once = null; return k; }                    // the sky asked by a link, for the first flight only
  if (AMB_ORDER.includes(settings.ambChoice)) return settings.ambChoice;
  let tot = 0; for (const k of AMB_ORDER) if (k !== amb.id) tot += AMB_ODDS[k]; let r = Math.random() * tot;
  for (const k of AMB_ORDER) if (k !== amb.id && (r -= AMB_ODDS[k]) <= 0) return k; return 'doree';
}
function setAmbChoice(v) {
  const was = settings.weather; settings.ambChoice = v === 'off' || AMB_ORDER.includes(v) ? v : 'alea'; settings.weather = settings.ambChoice !== 'off'; store.set('drone-bureau-ambiance', settings.ambChoice); store.set('drone-bureau-meteo', settings.weather ? 'oui' : 'non');
  amb.id = rollAmbiance(); amb.played = false; if (was !== settings.weather) setQuality(fx.quality); if (world.city) applyAmbiance(); else ambLabel();      // with or without weather the frame is not kept the same way (the haze needs its depth)
}

/* ---- every frame: time, the pass's camera, weather that follows the eye, lightning, sounds */
const _as = new V3();
function updateAmbiance(dt, now) {
  const U = amb.uni; U.uTime.value = now * 0.001 % 3600; const P = AMBIANCES[amb.id], active = amb.on && world.city; updateFlock(dt, P);
  if (amb.pass) {
    amb.pass.enabled = !!active && !!amb.usePass && !!fx.composer && !!fx.composer.readBuffer.depthTexture && !(world.monde && camera.position.y < city.off.y - 0.5);      // inside the scanned office the picture is a photograph: no haze over it
    if (amb.pass.enabled) { const u = amb.pass.uniforms; u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uViewInv.value.copy(camera.matrixWorld); u.uCam.value.copy(camera.position); u.uAspect.value = camera.aspect;
      _as.copy(camera.position).addScaledVector(city.toSun, 1000).project(camera); const front = _as.z < 1 ? 1 : 0; u.uSunUv.value.set(_as.x * 0.5 + 0.5, _as.y * 0.5 + 0.5);
      u.uSkyZ.value = (camera.far + camera.near - 2 * camera.near * camera.far / 4300) / (camera.far - camera.near) * 0.5 + 0.5;          // the depth value beyond which a pixel is sky
      u.uSunVis.value = damp(u.uSunVis.value, front * clamp(1.6 - Math.max(Math.abs(_as.x), Math.abs(_as.y)) * 0.8, 0, 1), 6, dt); }
  }
  if (amb.rain) { const inside = world.monde && game.state === 'play' && drone.pos.y < city.off.y - 1; amb.rain.visible = !!active && P.rain > 0 && !inside; amb.dust.visible = !!active && !!P.dust && !inside; amb.rain.material.uniforms.uCamP.value.copy(camera.position); amb.dust.material.uniforms.uCamP.value.copy(camera.position); }
  // lightning: the sky and the streets flare, the thunder follows
  if (active && P.storm) {
    amb.nextFlash -= dt; if (amb.nextFlash <= 0) { amb.nextFlash = rand(5, 14); amb.flash = 1; amb.thunder = rand(0.3, 1.8); }
    if (amb.thunder > 0) { amb.thunder -= dt; if (amb.thunder <= 0 && audio.ctx && (game.state === 'play' || game.state === 'replay')) { thud(0.5, 2.6, 110); thud(0.3, 1.2, 420); } }
  }
  amb.flash = Math.max(0, amb.flash - dt * (amb.flash > 0.6 ? 9 : 2.2)); const fl = amb.flash > 0 ? amb.flash * (0.6 + 0.4 * Math.sin(now * 0.09)) : 0; U.uFlash.value = fl;
  if (active) lights.hemi.intensity = (amb.hemi || 0.8) + fl * 2.6;
  // sounds
  const A = audio.ctx ? ambAudio() : null;
  if (A) { const on = active && (game.state === 'play' || game.state === 'replay') && !settings.muted ? 1 : 0, t = audio.ctx.currentTime, s = P.sound || {}, inside = world.monde && drone.pos.y < city.off.y - 1 ? 0.25 : 1;
    A.cicadas.gain.setTargetAtTime(on * (s.cicadas || 0) * 0.035 * inside, t, 0.4); A.wind.gain.setTargetAtTime(on * (s.wind || 0) * 0.5 * inside * ventLoud(), t, 0.4); A.rain.gain.setTargetAtTime(on * (s.rain || 0) * 0.16 * inside, t, 0.4); A.crickets.gain.setTargetAtTime(on * (s.crickets || 0) * 0.012 * inside, t, 0.4);
    if (on && s.gulls && (amb.gulls || (amb.flock && amb.flock.visible)) && (amb.gullT -= dt) <= 0) { amb.gullT = rand(5, 13) / s.gulls; const f = rand(1500, 2100), n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) blip(f * (1 - i * 0.05), 0.28, 'sawtooth', 0.016, -f * 0.42, i * 0.3, 0.9); } }
}

/* === 16-fete.js === */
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
    const el = new Audio(); el.loop = true; el.preload = 'auto'; el.src = M.url;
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

/* === 17-longchamp.js === */
/* ------------------------------------------------------------------ Palais Longchamp
   The water tower at the top of boulevard Longchamp, its two quarter-circle colonnades, and the water: the fountain under the arch,
   the cascade down to the middle basin, the falls into the great basin and its jets. Placed from the pack (OpenStreetMap outlines of
   the tower and of each basin, LiDAR levels); written in real metres in a frame whose +X runs from the fountain down to the great
   basin and whose +Z is to the left of someone walking up; y = 0 is the upper terrace. The two museums stay ordinary buildings. */
const longchamp = { g: null, pos: new V3(), wat: null, streak: null, snd: null, R: 45 };
function buildLongchamp(M, g, K) {
  const { std, mk, box, cyl, wall, faces, capsule, S } = K, stone = '#e4d8bf', sm = std(0xe4d8bf), shade = std(0xb9ad94), marble = std(0xf3eee2, 0.55), rock = std(0x8f8a7c, 0.95), bronze = std(0x4d5a4c, 0.6, 0.4);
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
  capsule(M, x0 + 7, 0, x0 + dep - 7, 0, -2, hb + 2.5 * kh, half + 0.4); capsule(M, x0 + 4, 0, x0 + dep - 2, 0, hb, H, 6.5);
  for (const sz of [-1, 1]) capsule(M, -13, sz * (half + 2), -13, sz * (half + 5), -2, 10.4, 5.2);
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
    capsule(M, a[0], a[1], b[0], b[1], colH + 0.6, colH + 3.4, wid / 2);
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
  const { std, mk, box, wall, faces, capsule, prism } = K, stone = '#e4d8bf', sm = std(0xe4d8bf), zinc = std(0x8f989d, 0.45, 0.35), cs = -(M.side || 1);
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
  capsule(M, -L / 2 + wB / 2, zB, L / 2 - wB / 2, zB, -sink - 1, yr, wB / 2 + 0.3); capsule(M, 0, cs * 12, 0, cs * 15, -sink - 1, ye + 4, 6.2);
  for (const sx of [-1, 1]) capsule(M, sx * (L / 2 - 6.5), -cs * 14, sx * (L / 2 - 6.5), -cs * 17, -sink - 1, ye + 1.5, 5.6);
}

/* === 18-livraison.js === */
/* ------------------------------------------------------------------ Livraison (experimental)
   A five-minute shift as a courier, by drone or by scooter: an order names a real restaurant of the level (OpenStreetMap) and a real
   address (Base Adresse Nationale). Each has a zone on the roadway in front of it: stop in the first to take the bag, in the second
   to hand it over. The clock of the order starts at the pick-up; the fare is a base, the distance, and a tip that melts with the
   delay and with every knock the bag takes. Deliveries in a row on time raise the fares. The best shift of each craft is kept. */
const LIV = { SHIFT: 300, RZ: 3.4, HOLD: 0.55, THROW: 10.5, GRAV: 5.2, KINDS: ['Restaurant', 'Snack', 'Café', 'Bar', 'Pub', 'Glacier', 'Boulangerie', 'Pâtisserie'], PICK: 0xff7a1a, DROP: 0x35d07f };
GAME_KEYS.add('KeyK');
const liv = { ready: false, key: '', restos: [], segs: null, state: 'off', order: null, clock: LIV.SHIFT, started: false, last: false, over: false, earned: 0, n: 0, streak: 0, hold: 0, t: 0, dmg: 0, dmgCd: 0,
  safe: new V3(), safeYaw: 0, safeT: 0, hasSafe: false, zone: null, zoneAt: new V3(), pkg: null, best: 0, sig: '', shot: null, fly: null, arc: null, arcOn: false, fireWas: false, pop: 0, longest: 0, a: new V3(), b: new V3() };
const eur = (v) => v.toFixed(2).replace('.', ',') + ' €', mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const livOn = () => settings.delivery && world.city && !world.monde && liv.ready;
const livRecKey = () => `${world.cityId || 'ville'}:${settings.craft}`;
function livRecords() { try { return JSON.parse(store.get('drone-bureau-livraison') || '{}') || {}; } catch { return {}; } }

/* what the level offers: its restaurants (pack) and its roadways, as segments [ax, az, bx, bz, width in metres] */
function livPrepare() {
  const key = world.city && !world.monde && city.data ? city.key : ''; if (key === liv.key) return; liv.key = key; liv.ready = false; liv.restos = []; liv.segs = null; if (!key || !streetView.ix) return;
  const H = city.data.head, S = city.col.S, seg = [];
  for (const r of H.roads || []) for (let i = 0; i < r.pts.length - 1; i++) seg.push(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], r.w || 5);
  liv.segs = new Float32Array(seg); liv.restos = (H.restos || []).map(([x, z, kind, name]) => ({ x: x / S, z: z / S, kind, name, zone: undefined }));
  liv.ready = seg.length > 0 && streetView.ix.A.length > 0;
}
function livInPlay(x, z) {
  const H = city.data.head, m = 12 / city.col.S, inb = (b) => b && x > b[0] + m && x < b[2] - m && z > b[1] + m && z < b[3] - m, wb = world.bounds;
  return H.box ? inb(H.box) || (H.boxes || [H.box2]).some(inb) : x > wb.min.x + m && x < wb.max.x - m && z > wb.min.z + m && z < wb.max.z - m;
}
/* the spot on the roadway in front of a door: on the nearest street, on the door's side of it */
function livStreet(x, z) {
  const S = city.col.S, G = liv.segs; let best = 60 / S, px = 0, pz = 0, w = 5;
  for (let i = 0; i < G.length; i += 5) {
    const ax = G[i], az = G[i + 1], ex = G[i + 2] - ax, ez = G[i + 3] - az, L2 = ex * ex + ez * ez || 1e-9, t = clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; px = qx; pz = qz; w = G[i + 4]; }
  }
  if (best >= 60 / S) return null;
  const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1, off = Math.max(0, Math.min(d - 2.5 / S, (w / 2 - 1.3) / S));
  for (const k of [1, 0.5, 0]) { const zx = px + dx / d * off * k, zz = pz + dz / d * off * k, gy = world.groundAt(zx, zz); if (livInPlay(zx, zz) && !pointBlocked(zx, gy + 0.3, zz) && !pointBlocked(zx, gy + 0.9, zz)) return { x: zx, z: zz, y: gy }; }
  return null;
}
function livAddress(i) { const X = streetView.ix, A = X.A, s = A[i * 4 + 3] & 4095; return `${A[i * 4 + 2]}${REP_LABEL[(A[i * 4 + 3] >> 12) & 7]} ${X.names[s]}`; }

/* ---- the zone: a ring on the ground, a column of light seen from afar, a sign with the name */
function livZone(z, kind, text) {
  if (liv.zone) { disposeTree(liv.zone); scene.remove(liv.zone); liv.zone = null; } if (!z) return;
  const S = city.col.S, u = 1 / S, col = kind === 'pick' ? LIV.PICK : LIV.DROP;
  const g = liv.zone = new THREE.Group(); g.position.set(z.x, z.y, z.z); liv.zoneAt.set(z.x, z.y + 1.5 * u, z.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry((LIV.RZ - 0.45) * u, LIV.RZ * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); ring.position.y = 0.06 * u;
  const disc = new THREE.Mesh(new THREE.CircleGeometry((LIV.RZ - 0.45) * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, fog: false })); disc.position.y = 0.05 * u;
  const fill = new THREE.Mesh(new THREE.CircleGeometry((LIV.RZ - 0.45) * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false })); fill.position.y = 0.07 * u; fill.scale.setScalar(0.001);
  const beamG = new THREE.CylinderGeometry(LIV.RZ * 0.22 * u, LIV.RZ * 0.62 * u, 46 * u, 24, 1, true); beamG.translate(0, 23 * u, 0);
  const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const c = newCanvas(640, 160), x = c.getContext('2d'); x.fillStyle = 'rgba(12,24,34,0.88)'; x.beginPath(); x.roundRect(4, 4, 632, 152, 28); x.fill(); x.lineWidth = 8; x.strokeStyle = '#' + col.toString(16).padStart(6, '0'); x.stroke();
  x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.font = '700 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kind === 'pick' ? 'RETRAIT' : 'LIVRAISON', 320, 46);
  x.fillStyle = '#f3efe4'; let fs = 62; x.font = `800 ${fs}px system-ui, sans-serif`; while (x.measureText(text).width > 590 && fs > 26) { fs -= 4; x.font = `800 ${fs}px system-ui, sans-serif`; } x.fillText(text, 320, 106);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(c, true, false), transparent: true, depthTest: false, fog: false })); sign.scale.set(11 * u, 2.75 * u, 1); sign.position.y = 9.5 * u; sign.renderOrder = 20;
  for (const m of [ring, disc, fill, beam, sign]) { m.userData.noAO = true; m.renderOrder = m.renderOrder || 8; g.add(m); } g.userData = { ring, fill, beam, sign }; scene.add(g);
}
function livPackage(on) {
  if (!liv.pkg) { const g = liv.pkg = new THREE.Group(), bag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.046, 0.04), new THREE.MeshStandardMaterial({ color: 0xc9a26b, roughness: 0.9 })), band = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.012, 0.042), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, emissive: 0x7a3000, emissiveIntensity: 0.6 })); band.position.y = 0.006; bag.castShadow = true; g.add(bag, band); drone.group.add(g); }
  liv.pkg.visible = !!on; if (isCar()) liv.pkg.position.set(0, 0.012, 0.075); else liv.pkg.position.set(0, -0.036, 0);
}

/* ---- what is in the bag, and what is said on the doorstep: Marseille on the menu and in the mouth
   A dish that fits the kind of kitchen the order comes from, a word of the street for a long throw, and the customer's own on delivery
   (quick, on time, late, or the bag in pieces). */
const LIV_PLATS = {
  Restaurant: ['une bouillabaisse', 'des pieds paquets', 'un aïoli complet', 'une daube provençale', 'des supions en persillade', 'des alouettes sans tête', 'une soupe au pistou', 'une pizza moitié-moitié'],
  Snack: ['un cornet de panisses', 'une pizza moitié-moitié', 'un chichi frégi', 'un pan-bagnat', 'une barquette de panisses, sel et poivre'],
  'Café': ['deux cafés serrés', 'un café serré et son verre d\'eau', 'une noisette et un croissant'],
  Bar: ['un pastis et sa carafe', 'une mauresque', 'une tomate', 'un perroquet'], Pub: ['un pastis et sa carafe', 'une mauresque', 'une tomate', 'un perroquet'],
  Glacier: ['deux boules, calisson et lavande', 'un cornet pistache qui fond déjà', 'une glace à la fleur d\'oranger'],
  Boulangerie: ['des navettes à la fleur d\'oranger', 'une pompe à l\'huile', 'une fougasse aux olives', 'six navettes et une baguette'],
  'Pâtisserie': ['un colombier', 'des navettes de Saint-Victor', 'un gibassié', 'une tarte tropézienne'], Cuisine: ['le plat du jour', 'une pizza moitié-moitié', 'un cornet de panisses', 'des navettes à la fleur d\'oranger', 'deux cafés serrés'] };
const LIV_MOTS = {
  loin: ['T\'es un fada !', 'Oh fan de chichourle !', 'Tarpin loin !', 'Dégun lance comme ça !', 'Mamma mia, ce bras !'], panier: ['Panier !', 'Vé, le lancer !', 'Bien joué, collègue !'], court: ['Largué !', 'Zou, c\'est livré !'],
  vite: ['« Déjà ? T\'es un chef ! »', '« Encore chaud, merci minot ! »', '« Tarpin rapide ! »'], bien: ['« Merci, collègue ! »', '« Adieu, et merci ! »', '« Impeccable. »'],
  tard: ['« C\'est froid, peuchère… »', '« Il était temps ! »', '« Tu es passé par Aubagne ? »'], casse: ['« C\'est quoi, cette bouillie ? »', '« Oh, tu l\'as fait tomber ou quoi ? »'] };
const livPick = (list) => list[(Math.random() * list.length) | 0], livCap = (s) => s[0].toUpperCase() + s.slice(1);
/* ---- orders */
function livNewOrder(quiet) {
  const car = isCar(), S = city.col.S, p = drone.pos, X = streetView.ix, A = X.A, na = A.length / 4, R = liv.restos;
  const [p0, p1] = car ? [70, 380] : [90, 520], [d0, d1] = car ? [220, 620] : [300, 950]; let from = null;
  for (const wide of [1, 1.8, 4]) {                                                              // a kitchen at the right distance; wider if the neighbourhood has none
    const pool = R.filter((r) => { const d = Math.hypot(r.x - p.x, r.z - p.z) * S; return d > p0 / wide && d < p1 * wide && r.zone !== false && r !== liv.lastFrom; });
    for (let k = 0; k < 14 && pool.length && !from; k++) { const r = pool.splice((Math.random() * pool.length) | 0, 1)[0]; if (r.zone === undefined) r.zone = livStreet(r.x, r.z) || false; if (r.zone) from = { name: r.name, kind: LIV.KINDS[r.kind] || 'Restaurant', zone: r.zone, r }; }
    if (from) break;
  }
  for (let k = 0; k < 200 && !from; k++) { const i = (Math.random() * na) | 0, x = A[i * 4] / 2 / S, z = A[i * 4 + 1] / 2 / S, d = Math.hypot(x - p.x, z - p.z) * S; if (d < p0 || d > p1 * 2.5) continue; const zn = livStreet(x, z); if (zn) from = { name: livAddress(i), kind: 'Cuisine', zone: zn }; }   // a level without restaurants: an address plays the kitchen
  let to = null;
  for (let k = 0; k < 400 && from && !to; k++) { const i = (Math.random() * na) | 0, x = A[i * 4] / 2 / S, z = A[i * 4 + 1] / 2 / S, d = Math.hypot(x - from.zone.x, z - from.zone.z) * S; if (d < d0 || d > d1 * (k > 250 ? 2 : 1)) continue; const zn = livStreet(x, z); if (zn) to = { label: livAddress(i), zone: zn }; }
  if (!from || !to) { liv.order = null; liv.state = 'none'; livZone(null); return; }
  const dist = Math.hypot(to.zone.x - from.zone.x, to.zone.z - from.zone.z) * S, route = dist * (car ? 1.35 : 1.08), par = route / (car ? 7.8 : 12.5) + 8, km = route / 1000;
  from.plat = livPick(LIV_PLATS[from.kind] || LIV_PLATS.Cuisine); liv.lastFrom = from.r || null; liv.order = { from, to, dist, route, par, base: 2.5 + 1.3 * km, tipMax: 2 + 2 * km }; liv.state = 'pick'; liv.hold = 0; liv.t = 0; liv.dmg = 0; livPackage(false); livZone(from.zone, 'pick', from.name);
  const what = `${from.plat}, à livrer : ${to.label} · ${Math.round(route / 10) * 10} m · jusqu'à ${eur((liv.order.base + liv.order.tipMax + 1.5) * livMult())}`;
  if (quiet) toast(`Commande : ${from.name} — ${what}`); else { showBanner(`${from.kind} · ${from.name}`, what, 3.2); blip(880, 0.09, 'triangle', 0.16); blip(1175, 0.12, 'triangle', 0.16, 0, 0.1); }
}
const livMult = () => 1 + 0.05 * Math.min(5, liv.streak);
function livFare(o, t, dmg) { const late = t / o.par, tip = o.tipMax * clamp((1.6 - late) / 0.6, 0, 1) * Math.max(0, 1 - 0.34 * dmg), express = late <= 0.75 && !dmg ? 1.5 : 0; return { tip, express, total: (o.base + tip + express) * livMult(), late }; }
function livReset() {
  livPrepare(); Object.assign(liv, { state: 'off', order: null, clock: LIV.SHIFT, started: false, last: false, over: false, earned: 0, n: 0, streak: 0, hold: 0, t: 0, dmg: 0, hasSafe: false, lastFrom: null, sig: '', shot: null, again: null, track: null, againOn: false, fireWas: true, longest: 0, slowT: 0 }); if (liv.fly) liv.fly.visible = false; if (liv.ghost) { disposeTree(liv.ghost); scene.remove(liv.ghost); liv.ghost = null; }
  livZone(null); if (liv.pkg) liv.pkg.visible = false; world.gateGroup.visible = !livOn() && !freeRoam(); liv.best = livRecords()[livRecKey()] || 0;
  if (livOn()) livNewOrder();
}
function livEnd() {
  liv.over = true; liv.state = 'over'; liv.order = null; livZone(null); livPackage(false); const rec = livRecords(), k = livRecKey(), best = rec[k] || 0, isRec = liv.earned > best + 0.005;
  if (isRec) { rec[k] = Math.round(liv.earned * 100) / 100; store.set('drone-bureau-livraison', JSON.stringify(rec)); liv.best = rec[k]; }
  showBanner(`Fin du service · ${eur(liv.earned)}`, `${liv.n} livraison${liv.n > 1 ? 's' : ''} · ${liv.n ? eur(liv.earned / liv.n) : eur(0)} par course${isRec ? ' · record !' : best ? ` · record ${eur(best)}` : ''} — K : nouveau service`, 9, isRec ? 'good' : '');
  [523, 659, 784, 1047, 1319].forEach((f, i) => blip(f, 0.16, 'triangle', 0.14, 0, i * 0.09));
}
/* a knock on the way: the bag suffers and the tip with it */
function livKnock(hard) { if (!livOn() || liv.state !== 'drop' || liv.dmgCd > 0) return; liv.dmg = Math.min(3, liv.dmg + (hard ? 2 : 1)); liv.dmgCd = 1.2; toast(liv.dmg >= 3 ? 'Colis en miettes : plus de pourboire' : 'Colis secoué : le pourboire fond'); }

/* ---- per physics step */
function updateDelivery(h) {
  if (liv.fireHeld && !fireWanted().want) liv.fireHeld = false;
  if (!settings.delivery) return; livPrepare(); if (!livOn()) { if (liv.zone) livZone(null); return; }
  const d = drone, S = city.col.S, car = isCar(), sp = d.vel.length() * S; liv.dmgCd = Math.max(0, liv.dmgCd - h);
  if (liv.state === 'off' && !liv.over) livNewOrder();
  if (d.state === 'fly' && (liv.safeT -= h) <= 0 && (car ? d.grounded : true) && !pointBlocked(d.pos.x, d.pos.y, d.pos.z)) { liv.safeT = 1.5; liv.safe.copy(d.pos); liv.safeYaw = d.yaw; liv.hasSafe = true; }
  if (!liv.started && (sp > 1.5 || (!car && !d.landed))) liv.started = true;
  if (liv.started && !liv.over) { liv.clock -= h; if (liv.clock <= 0) { liv.clock = 0; if (liv.state === 'drop') { if (!liv.last) { liv.last = true; toast('Dernière course : livrez ce colis'); } } else { livEnd(); return; } } }
  const o = liv.order; if (!o || liv.over) return;
  { const want = fireWanted().want; if (want && !liv.fireWas) livThrow(); liv.fireWas = want; }
  if (liv.shot) { liv.t += h; livFlight(h); return; }
  if (liv.state === 'drop') { liv.t += h; if (liv.t > o.par * 2.5) { liv.streak = 0; showBanner('Commande annulée', 'le client est parti', 2.2, 'bad'); blip(300, 0.3, 'sawtooth', 0.12, -120); livPackage(false); if (liv.last) { livEnd(); return; } livNewOrder(true); return; } }
  const z = liv.state === 'pick' ? o.from.zone : o.to.zone, dh = Math.hypot(d.pos.x - z.x, d.pos.z - z.z) * S, alt = (d.pos.y - z.y) * S, inside = d.state === 'fly' && dh < LIV.RZ && alt < 5.5 && alt > -2, slow = sp < (car ? 5 : 4.2);
  liv.hold = inside && slow ? liv.hold + h : Math.max(0, liv.hold - h * 2); liv.near = inside && !slow;
  if (liv.zone) { const U = liv.zone.userData, k = clamp(liv.hold / LIV.HOLD, 0, 1); U.fill.scale.setScalar(Math.max(0.001, k)); }
  if (liv.hold < LIV.HOLD) return;
  liv.hold = 0;
  if (liv.state === 'pick') { liv.state = 'drop'; liv.t = 0; liv.dmg = 0; livPackage(true); livZone(o.to.zone, 'drop', o.to.label); showBanner(`${livCap(o.from.plat)} à bord`, `${o.to.label} · ${mmss(o.par)} pour le pourboire entier`, 2.4, 'good'); blip(660, 0.08, 'square', 0.12); blip(990, 0.12, 'square', 0.12, 0, 0.09); return; }
  livDeliver(0);
}
/* the bag is handed over (thrown from `far` metres if it came through the air): the fare falls, and the next order with it */
function livDeliver(far) {
  const o = liv.order, f = livFare(o, liv.t, liv.dmg), bonus = far ? clamp(far * 0.035, 0.5, 4.5) * livMult() : 0, total = f.total + bonus, z = o.to.zone, S = city.col.S;
  liv.earned += total; liv.n++; quartierAdd('eur', total); liv.streak = f.late <= 1.6 && liv.dmg < 3 ? liv.streak + 1 : 0; livPackage(false);
  if (far) {                                                                       // through the column: the full show
    if (liv.zone) { if (liv.ghost) { disposeTree(liv.ghost); scene.remove(liv.ghost); } liv.ghost = liv.zone; liv.zone = null; liv.ghostT = 1; liv.ghost.userData.sign.visible = false; liv.ghost.userData.fill.scale.setScalar(1); }      // the column stays a moment and flares
    const c = new V3(z.x, z.y + 0.5, z.z), isRec = far > liv.longest + 0.5; liv.longest = Math.max(liv.longest, far);
    const seen = far >= 50 && liv.track && liv.track.length >= 12; if (seen) liv.again = { pts: liv.track, to: { x: z.x, y: z.y, z: z.z }, until: performance.now() + 12000, cam: null }; liv.track = null;
    showBanner(far >= 50 ? livPick(LIV_MOTS.loin) : far >= 30 ? livPick(LIV_MOTS.panier) : livPick(LIV_MOTS.court), `+ ${eur(total)} · lancer de ${Math.round(far)} m${isRec && liv.n > 1 ? ' (record du service)' : ''} · bonus ${eur(bonus)}${f.express ? ' · express' : ''}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''}${seen ? ' · V : revoir' : ''}`, 3, 'good');
    burst(fxSpark, c, 90, { speed: 4.2, life: 1.1, size: [0.05, 0.012], c0: [2.2, 1.7, 0.5], c1: [0.4, 1.4, 0.6], drag: 1.6, up: 2.2 }); for (const hgt of [5, 9, 13]) burst(fxSpark, new V3(z.x, z.y + hgt / S, z.z), 50, { speed: 3.4, life: 1.5, size: [0.07, 0.015], c0: [0.7, 2.4, 1.1], c1: [1.8, 1.5, 0.3], drag: 1.1, up: 2.0 });
    burst(fxSpark, new V3(z.x, z.y + 2.5, z.z), 60, { speed: 2.6, life: 1.4, size: [0.04, 0.01], c0: [0.6, 2.2, 1.0], c1: [1.6, 1.4, 0.3], drag: 1.2, up: 3.2 });
    boomLight(c, 7, 3.5); thud(0.35, 0.3, 160, 'lowpass'); [784, 988, 1175, 1568, 1976, 2349].forEach((fr, i) => blip(fr, 0.13, 'triangle', 0.15, 0, i * 0.055)); blip(3136, 0.5, 'sine', 0.09, 0, 0.36); blip(1568, 0.6, 'sine', 0.08, 0, 0.36); drone.shake = Math.max(drone.shake, 0.12);
  } else {
    showBanner(`+ ${eur(total)}`, `${mmss(liv.t)}${f.express ? ' · express' : f.late > 1.6 ? ' · en retard' : ''} · pourboire ${eur(f.tip + f.express)}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''} · ${livPick(LIV_MOTS[liv.dmg >= 2 ? 'casse' : f.late <= 0.75 ? 'vite' : f.late <= 1.6 ? 'bien' : 'tard'])}`, 3, f.late > 1.6 ? 'bad' : 'good');
    [1319, 1760, 2093].forEach((fr, i) => blip(fr, 0.11, 'triangle', 0.15, 0, i * 0.07)); blip(2637, 0.3, 'sine', 0.1, 0, 0.22);
  }
  if (liv.last || liv.clock <= 0) { livEnd(); return; } livNewOrder(true);
}
/* F or the left button with a bag on board: it leaves along the line of sight, like a shell but slower. Through the column of the
   address, anywhere along its height: delivered, with a bonus that grows with the distance of the throw. Anywhere else: lost. */
function livThrow() {
  const o = liv.order; if (!o || liv.state !== 'drop' || liv.shot || drone.state !== 'fly' || !liv.pkg || !liv.pkg.visible) return;
  const dir = cannonAim(new V3()), p = muzzle(new V3()).addScaledVector(dir, 0.06);
  if (!liv.fly) {                                                                  // the bag in flight: three times its size, with a glow that carries at a distance
    liv.fly = new THREE.Group(); const bag = liv.pkg.clone(); bag.position.set(0, 0, 0); bag.visible = true; bag.scale.setScalar(3); liv.fly.add(bag); liv.flyBag = bag;
    const c = newCanvas(64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.35, 'rgba(255,140,40,0.55)'); gr.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(c, true, false), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(0.5, 0.5, 1); glow.userData.noAO = true; liv.fly.add(glow); scene.add(liv.fly);
  }
  liv.fireHeld = true; liv.fly.visible = true; liv.fly.position.copy(p); liv.shot = { p, v: dir.clone().multiplyScalar(LIV.THROW).addScaledVector(drone.vel, 0.6), t: 0, from: p.clone(), trail: 0 }; livPackage(false); liv.track = []; livTrack(p);
  drone.vel.addScaledVector(dir, isCar() ? -0.12 : -0.38); drone.shake = Math.max(drone.shake, 0.3);                                   // the kick of the launch
  burst(fxSpark, p, 18, { speed: 3.2, life: 0.22, size: [0.05, 0.012], c0: [2.2, 1.5, 0.6], c1: [1, 0.35, 0.05], drag: 7, spread: 0.35 }, dir); burst(fxSmoke, p, 7, { speed: 0.8, life: 0.7, size: [0.04, 0.14], c0: [0.85, 0.82, 0.78], drag: 3, alpha: 0.45, spread: 0.6 }, dir); boomLight(p, 2.4, 2.2);
  thud(0.4, 0.13, 240, 'lowpass'); blip(190, 0.09, 'square', 0.1, -90); blip(1500, 1.1, 'sine', 0.05, -1000); thud(0.14, 0.3, 2400, 'highpass');       // thump, pop, and the whistle of the bag going away
}
function livLost() {
  if (liv.shot) { const q = liv.shot.p; burst(fxSmoke, q, 16, { speed: 1.1, life: 0.9, size: [0.06, 0.2], c0: [0.8, 0.72, 0.6], drag: 2.5, alpha: 0.5, up: 0.5 }); burst(fxSpark, q, 12, { speed: 1.6, life: 0.35, size: [0.035, 0.01], c0: [1.6, 1.1, 0.6], c1: [0.6, 0.3, 0.1], drag: 4, up: 0.8 }); thud(0.3 * clamp(1.6 / (0.6 + camera.position.distanceTo(q) * 0.25), 0.2, 1), 0.2, 300, 'lowpass'); }
  liv.shot = null; if (liv.fly) liv.fly.visible = false; liv.streak = 0; showBanner('Raté !', 'colis perdu, commande annulée', 2.2, 'bad'); blip(300, 0.3, 'sawtooth', 0.12, -120);
  if (liv.last || liv.clock <= 0) { livEnd(); return; } livNewOrder(true);
}
/* ---- a long throw, seen again. The path of the bag is kept with the clock of the flight recorder; after a throw of 50 m or more, V (or
   the button « Revoir ») pauses the service and plays the last seconds again, the camera standing by the customer's door to watch the bag
   come in. Échap comes back to the pause menu, and « Reprendre » to the service where it was. */
function livTrack(p) { const T = liv.track; if (T && rec.on && (!T.length || rec.t - T[T.length - 4] >= 0.03)) T.push(rec.t, p.x, p.y, p.z); }
function livAgain() {
  const A = liv.again; if (!A || game.state !== 'play' || !hasReplay()) return;
  openMenu('pause'); startReplay(); if (game.state !== 'replay') return; liv.againOn = true; A.cam = null; seekReplay(Math.max(0, A.pts[0] - 3.5), true);
}
/* per frame of that replay: the bag back on its path; true while the camera by the door has the shot */
function livReplayCam() {
  const A = liv.again; if (!A || !liv.againOn || !liv.fly) return false; const P = A.pts, n = P.length / 4, t = rp.t, t1 = P[(n - 1) * 4], z = A.to, S = city.col.S;
  if (t < P[0] || t > t1) liv.fly.visible = false;
  else { let i = 0; while (i < n - 2 && P[(i + 1) * 4] < t) i++; const a = i * 4, b = a + 4, k = clamp((t - P[a]) / Math.max(1e-3, P[b] - P[a]), 0, 1); liv.fly.visible = true; liv.fly.position.set(lerp(P[a + 1], P[b + 1], k), lerp(P[a + 2], P[b + 2], k), lerp(P[a + 3], P[b + 3], k)); liv.flyBag.rotation.x = t * 11; liv.flyBag.rotation.z = t * 7; }
  if (t < P[0] - 1.2 || t > t1 + 1.6) return false;
  if (!A.cam) { const fx = z.x - P[1], fz = z.z - P[3], L = Math.hypot(fx, fz) || 1, ux = fx / L, uz = fz / L; A.cam = new V3();                 // a little past the column and off to one side; straight above it when walls are in the way
    const m = (n >> 1) * 4, sees = (i) => { for (let k = 1; k < 16; k++) { const f = k / 16; if (pointBlocked(lerp(A.cam.x, P[i + 1], f), lerp(A.cam.y, P[i + 2], f), lerp(A.cam.z, P[i + 3], f))) return false; } return true; };      // from where the bag is seen at mid-flight and as it comes in
    for (const [back, side, up] of [[5, 6, 4], [5, -6, 4], [-4, 7, 6], [6, 8, 14], [6, -8, 14], [-6, 0, 24], [0, 0, 40]]) { A.cam.set(z.x + (ux * back - uz * side) / S, z.y + up / S, z.z + (uz * back + ux * side) / S); if (!pointBlocked(A.cam.x, A.cam.y, A.cam.z) && sees(m) && sees((n - 2) * 4)) break; } }
  rp.onboard = false; setFov(58); camera.position.copy(A.cam); camera.lookAt(liv.fly.visible ? liv.fly.position : t < P[0] ? drone.pos : liv.a.set(z.x, z.y + 1.5 / S, z.z)); return true;
}
$('btn-again').addEventListener('click', livAgain);
function livReplayEnd() { if (!liv.againOn) return; liv.againOn = false; if (liv.fly && !liv.shot) liv.fly.visible = false; }
function livFlight(h) {
  const s = liv.shot, z = liv.order.to.zone, S = city.col.S; s.v.y -= LIV.GRAV * h; s.p.addScaledVector(s.v, h); s.t += h; liv.fly.position.copy(s.p); liv.flyBag.rotation.x += 11 * h; liv.flyBag.rotation.z += 7 * h; livTrack(s.p);
  if ((s.trail -= h) <= 0) { s.trail = 0.012; burst(fxSpark, s.p, 2, { speed: 0.25, life: 0.55, size: [0.045, 0.006], c0: [2.0, 1.25, 0.4], c1: [0.9, 0.2, 0.02], drag: 3, jitter: 0.02 }); }     // a ribbon of sparks behind it
  const dh = Math.hypot(s.p.x - z.x, s.p.z - z.z) * S, up = (s.p.y - z.y) * S;
  if (dh < LIV.RZ && up > -1.5 && up < 46) { const far = Math.hypot(s.from.x - z.x, s.from.z - z.z) * S; liv.shot = null; liv.fly.visible = false; liv.slowT = 0.32; livDeliver(Math.max(1, far)); return; }
  if (s.t > 9 || s.p.y < groundUnder(s.p) + 0.01 || pointBlocked(s.p.x, s.p.y, s.p.z)) livLost();
}
/* the aiming aid, while a bag is on board: nine dots for the first instants of the flight; green when
   the whole throw would cross the column (the full path is worked out, only its start is drawn) */
function livArc() {
  const show = livOn() && game.state === 'play' && liv.state === 'drop' && !liv.shot && !liv.over && drone.state === 'fly' && liv.order, N = 9;
  if (!liv.dots) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const c = newCanvas(32), x = c.getContext('2d'), dummy = 0; x.fillStyle = 'rgba(0,0,0,0.6)'; x.beginPath(); x.arc(16, 16, 15, 0, 6.2832); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 10, 0, 6.2832); x.fill();       // a bright dot with a dark rim: read on the sky as on a wall
    liv.dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, map: toTex(c, true, false), vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false })); liv.dots.frustumCulled = false; liv.dots.renderOrder = 19; liv.dots.userData.noAO = true; scene.add(liv.dots); }
  liv.dots.visible = !!show; liv.arcOn = false; if (!show) return;
  const P = liv.dots.geometry.attributes.position, C = liv.dots.geometry.attributes.color, z = liv.order.to.zone, S = city.col.S, p = muzzle(liv.a), v = cannonAim(liv.b), dt = 0.085; p.addScaledVector(v, 0.06); v.multiplyScalar(LIV.THROW).addScaledVector(drone.vel, 0.6); let n = 0, hit = false;
  for (let k = 0; k < 64; k++) {                                                   // steps 2 to 12 are drawn; the rest only says whether the column is reached
    v.y -= LIV.GRAV * dt; p.addScaledVector(v, dt);
    if (k >= 1 && n < N) { P.setXYZ(n, p.x, p.y, p.z); n++; }
    const dh = Math.hypot(p.x - z.x, p.z - z.z) * S, up = (p.y - z.y) * S; if (dh < LIV.RZ && up > -1.5 && up < 46) { hit = true; break; }
    if (p.y < groundUnder(p) || pointBlocked(p.x, p.y, p.z)) break;
  }
  const r = hit ? 0.2 : 1, g2 = hit ? 1 : 0.48, b2 = hit ? 0.45 : 0.1; for (let i = 0; i < n; i++) C.setXYZ(i, r, g2, b2);
  P.needsUpdate = C.needsUpdate = true; liv.dots.geometry.setDrawRange(0, n); liv.arcOn = hit;
}
/* ---- per frame: the zone breathes, the board is kept up to date */
function updateDeliveryHud(dt) {
  if (liv.ghost) { liv.ghostT -= dt * 0.8; const k = Math.max(0, liv.ghostT), U = liv.ghost.userData, e = 1 - k; U.beam.material.opacity = 0.75 * k; U.beam.scale.set(1 + 1.8 * e, 1 + 0.4 * e, 1 + 1.8 * e); U.ring.scale.set(1 + 3 * e, 1, 1 + 3 * e); U.ring.material.opacity = k; U.fill.material.opacity = 0.7 * k; if (k <= 0) { disposeTree(liv.ghost); scene.remove(liv.ghost); liv.ghost = null; } }
  if (liv.slowT > 0) liv.slowT -= dt;
  livArc(); const el = $('liv'), on = livOn() && game.state === 'play'; if (el.hidden === on) el.hidden = !on;
  { const b = $('btn-again'), show = on && !!liv.again && performance.now() < liv.again.until; if (b.hidden === show) b.hidden = !show; }
  if (!on) return;
  if (liv.zone) { const U = liv.zone.userData, t = performance.now() * 0.001, k = 1 + 0.06 * Math.sin(t * 4); U.ring.scale.set(k, 1, k); U.beam.material.opacity = 0.13 + 0.05 * Math.sin(t * 2.3); const dc = camera.position.distanceTo(liv.zone.position), s = clamp(dc / 14, 1, 7) / city.col.S; U.sign.scale.set(11 * s, 2.75 * s, 1); U.sign.position.y = (7 + 2.5 * clamp(dc / 14, 1, 7)) / city.col.S; }
  const o = liv.order, S = city.col.S; let step = '', name = '', sub = '', fill = 0, tone = '';
  if (liv.over) { step = 'Service terminé'; name = eur(liv.earned); sub = 'K : nouveau service'; }
  else if (!o) { step = 'Aucune commande'; sub = 'pas de restaurant à portée'; }
  else if (liv.state === 'pick') { step = `Retrait · ${o.from.kind}`; name = o.from.name; sub = `puis ${o.to.label} · ${Math.round(Math.hypot(drone.pos.x - o.from.zone.x, drone.pos.z - o.from.zone.z) * S)} m${liv.near ? ' · ralentissez dans la zone' : ''}`; }
  else { const f = livFare(o, liv.t, liv.dmg); step = `${liv.last ? 'Dernière course' : 'Livraison'} · ${o.from.plat}`; name = o.to.label; sub = `${mmss(liv.t)} / ${mmss(o.par)} · ${eur(f.total)}${liv.dmg ? ' · colis secoué' : ''}${liv.near ? ' · ralentissez dans la zone' : liv.shot ? ' · colis en vol' : liv.arcOn ? ' · F : lancez !' : ''}`; fill = clamp(liv.t / (o.par * 1.6), 0, 1); tone = f.late <= 0.75 ? 'fast' : f.late <= 1 ? '' : f.late <= 1.6 ? 'slow' : 'late'; }
  const sig = `${step}|${name}|${sub}|${liv.n}|${liv.earned.toFixed(2)}|${Math.round(fill * 100)}|${tone}`; if (sig === liv.sig) return; liv.sig = sig;
  $('liv-money').textContent = eur(liv.earned); $('liv-n').textContent = `${liv.n} livraison${liv.n > 1 ? 's' : ''}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''}`; $('liv-rec').textContent = liv.best ? `record ${eur(liv.best)}` : '';
  $('liv-step').textContent = step; $('liv-name').textContent = name; $('liv-sub').textContent = sub; $('liv-fill').style.width = `${(fill * 100).toFixed(0)}%`; el.dataset.tone = tone; el.dataset.state = liv.state;
}

/* === 19-mucem.js === */
/* ------------------------------------------------------------------ the J4: MUCEM, Villa Méditerranée, the two footbridges of the Fort Saint-Jean
   Models in real metres, in the monument's frame (+X: its front), placed by buildMonuments from the pack (OpenStreetMap outline, LiDAR heights).
   The MUCEM is a dark glass box inside a concrete fishnet: the net wraps the two sunny sides (towards the fort and towards the channel) and the roof. */
/* What the photographs of Matthieu Colin (matthieucolin.com, used with his leave, credited in the menu) say of it, and the model follows:
   by day the net is anthracite concrete, grey in the sun (about 133, 136, 140 on his picture of the roof), cast in panels, each a tangle of
   small uneven cells with thin struts, dozens to a panel, some run together into long ones; by night it is lit blue from behind, with
   brighter points where the projectors stand along the ramps, while the glazed sides show the warm light of the rooms, floor by floor,
   and the five letters of the name stand high at the end of the entrance side. */
const mucem = { net: null, glass: null, glow: null };
function mucemNet() {                                                       // the fishnet: a tile of 12 m, panels of 3 m by 6 m, cells of half a metre with struts of a hand's width; alpha carries the holes
  if (mucem.net) return mucem.net;
  const N = 1024, G = 24, c = newCanvas(N), x = c.getContext('2d'), im = x.createImageData(N, N), px = im.data, pts = [];
  let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([(i + 0.08 + rnd() * 0.84) / G, (j + 0.08 + rnd() * 0.84) / G]);
  const joined = (a, b) => { const lo = Math.min(a, b), hi = Math.max(a, b); let h = (lo * 73856093) ^ (hi * 19349663); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) % 100 < 24; };      // one wall in four is left out: two cells run into one long one
  for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
    const u = xx / N, v = yy / N, ci = Math.floor(u * G), cj = Math.floor(v * G); let d1 = 9, d2 = 9, i1 = -1, i2 = -1;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const id = ((cj + dj + G) % G) * G + ((ci + di + G) % G), p = pts[id]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy;
      const d = Math.hypot(dx * 1.2, dy); if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = id; } else if (d < d2) { d2 = d; i2 = id; }                    // cells a little taller than wide, as on the building
    }
    const e = (d2 - d1) * G, fu = (u * 4) % 1, fv = (v * 2) % 1, joint = Math.min(fu, 1 - fu) * 3 < 0.045 || Math.min(fv, 1 - fv) * 6 < 0.045;       // the edge of a panel: a straight strut all round
    const k = (yy * N + xx) * 4, strut = joint || (e < 0.24 && !joined(i1, i2)), g = 86 + ((xx * 7 + yy * 13) % 11);
    px[k] = g; px[k + 1] = g + 3; px[k + 2] = g + 8; px[k + 3] = strut ? 255 : 0;
  }
  x.putImageData(im, 0, 0); const t = toTex(c, true, true); t.anisotropy = ANISO; mucem.net = t; return t;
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
  const { std, mk, box, capsule } = K, H = M.top - M.base, L = M.len, W = M.wid, back = Math.min(24, L * 0.4), th = 5.6;
  const white = std(0xf1f0ea, 0.55), gl = mucemGlass(L - 6, 1.9, 1, { base: '#18222b' }), tip = mucemGlass(W - 5, 3.4, 1, { base: '#1d2a34' }), hall = mucemGlass(W - 8, 6.5, 1, { base: '#1f2b33' });
  box(g, back, H, W, -L / 2 + back / 2, 0, 0, white);                                                                 // the upright part, landward
  box(g, L, th, W, 0, H - th, 0, white);                                                                              // the flying floor
  box(g, L - 6, 1.9, W + 0.16, 0, H - th + 1.9, 0, [white, white, white, white, gl, gl]); box(g, 0.2, 3.4, W - 5, L / 2 + 0.02, H - th + 1.1, 0, [tip, tip, white, white, white, white]);
  box(g, 8, 6.5, W - 8, -L / 2 + back + 4, 0, 0, [hall, hall, white, white, hall, hall]);                             // the glazed hall under the overhang
  box(g, back - 1.2, H - 1.4, 0.2, -L / 2 + back / 2, 0.5, -W / 2 - 0.06, [white, white, white, white, white, cosquerSign(back - 1.2, H - 1.4)]);      // the glass side that looks at the MUCEM, with the sign of the Cosquer cave museum
  const slot = std(0x1c2228, 0.3, 0.2); for (const [y, z0, z1] of [[H * 0.74, -W * 0.36, W * 0.02], [H * 0.56, -W * 0.3, W * 0.32], [H * 0.38, -W * 0.38, -W * 0.1], [H * 0.38, W * 0.04, W * 0.36], [H * 0.2, -W * 0.2, W * 0.18]]) box(g, 0.14, 0.85, z1 - z0, -L / 2 - 0.03, y, (z0 + z1) / 2, slot);      // the slot windows of the landward end
  const wat = new THREE.MeshStandardMaterial({ color: 0x1f6f7c, roughness: 0.07, metalness: 0.15, envMapIntensity: 1.3 }), basin = mk(g, new THREE.PlaneGeometry(L - back - 6, W + 6), wat, (back + 8) / 2 - 1, 0.35, 0); basin.rotation.x = -Math.PI / 2;
  box(g, L - back - 5, 0.5, W + 7, (back + 8) / 2 - 1, -0.25, 0, std(0xc9c6bd, 0.9));
  for (const z of [-W / 2 + 6.8, -W / 6 + 2.2, W / 6 - 2.2, W / 2 - 6.8]) capsule(M, -L / 2 + 6.8, z, -L / 2 + back - 6.8, z, -1, H + 0.3, 7);
  for (const z of [-W / 2 + 8, -W / 6, W / 6, W / 2 - 8]) capsule(M, -L / 2 + 8, z, L / 2 - 8, z, H - th - 0.2, H + 0.3, 8.2);
  capsule(M, -L / 2 + back + 4, -W / 2 + 8, -L / 2 + back + 4, W / 2 - 8, -1, 6.6, 4.3);
}
function buildPasserelle(M, g, K) {                                          // a footbridge of dark fibre concrete: one thin span, a deck between two solid parapets
  const { std, mk, capsule } = K, L = M.len, rise = M.y1 - M.y0, ang = Math.atan2(rise, L), LL = Math.hypot(L, rise), dark = std(0x2f3237, 0.7), span = new THREE.Group();
  span.position.set(0, M.y0, 0); span.rotation.z = ang; g.add(span);
  const part = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark); m.position.set(LL / 2, y, z); m.castShadow = m.receiveShadow = true; span.add(m); };
  part(LL, 0.3, M.wid, -0.15, 0); part(LL, 1.25, 0.12, 0.475, M.wid / 2); part(LL, 1.25, 0.12, 0.475, -M.wid / 2); part(LL, 0.55, 0.5, -0.5, 0);
  const n = Math.max(2, Math.ceil(L / 14));
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, ya = M.y0 + rise * a, yb = M.y0 + rise * b; capsule(M, L * a, 0, L * b, 0, Math.min(ya, yb) - 0.9, Math.max(ya, yb) + 1.3, M.wid / 2 + 0.25); }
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

/* === 20-districts.js === */
/* ------------------------------------------------------------------ districts: one continuous map made of several packs
   A large level is cut into districts, each a pack in its own square frame; their rectangles of real data touch without overlapping.
   One district is the active city (ground, collisions, streets, traffic: everything the game asks `city` for). When the craft comes near
   a border, the neighbour is fetched, then built in one go and kept as a picture only (its group in the scene, moved by its offset);
   crossing the border swaps the two roles at once: nothing is built at that moment, nothing moves. The world's axes are those of the
   first district; the others are placed with `city.off`, as the scanned office places Marseille under its window. */
// off: where the district's own origin stands in the axes of the first one (game units); box: its rectangle there, known before its pack is fetched.
// South district: frame centre 1000 m east and 2526 m south of the first one, half 876 m.
const DISTRICTS = { global: [{ id: 'global', off: [0, 0], box: [-300, -412.5, 300, 412.5], boxes: [[300, -262.5, 412.5, -112.5], [-412.5, -37.5, -300, 200]], name: 'Centre' },      // the first one's rectangles too: the level can open on another district, before this pack is fetched
  { id: 'global-sud', off: [250, 631.5], box: [62.5, 412.5, 437.5, 850], name: 'Prado · Vélodrome' },
  { id: 'global-c1', off: [-531.25, 125], box: [-650, -37.5, -412.5, 287.5], name: 'Catalans · Pharo' }, { id: 'global-c2', off: [-531.25, 450], box: [-650, 287.5, -412.5, 612.5], name: 'Corniche · Vallon des Auffes' },
  { id: 'global-s1', off: [-175, 631.25], box: [-412.5, 412.5, 62.5, 850], name: 'Endoume · Roucas-Blanc · Prophète' }, { id: 'global-s2', off: [-200, 962.5], box: [-412.5, 850, 12.5, 1075], name: 'Plages du Prado · David' }, { id: 'global-s3', off: [225, 962.5], box: [12.5, 850, 437.5, 1075], name: 'Prado 2 · Borély · Cité radieuse' },
  { id: 'global-n1', off: [-175, -575], box: [-412.5, -737.5, 62.5, -412.5], name: 'Arenc · Joliette · tour CMA CGM' }, { id: 'global-c3', off: [-356.25, 306.25], box: [-412.5, 200, -300, 412.5], name: 'Saint-Lambert · Saint-Victor' },
  { id: 'global-s4', off: [-175, 1200], box: [-412.5, 1075, 62.5, 1325], name: 'Bonneveine · Vieille-Chapelle' }, { id: 'global-s5', off: [-175, 1487.5], box: [-412.5, 1325, 62.5, 1650], name: 'Pointe Rouge' }] };
const dist = { list: null, cur: 0, t: 0, near: 600, far: 1700, pending: false };             // far: beyond it a neighbour that is not the first district is let go (built again on the way back)                        // near: metres from a border at which the neighbour is fetched and built
const CITY_KEYS = ['data', 'built', 'key', 'group', 'col', 'sky', 'photoMesh', 'photoQuads', 'stats', 'cars', 'carGrid', 'furniture', 'kiosque', 'mirror', 'far', 'sea', 'tiers'];
function cityState() { const s = { toSun: city.toSun.clone(), off: city.off.clone(), night: amb.night.slice(), gulls: amb.gulls, skyMat: amb.sky, street: streetView.ix }; for (const k of CITY_KEYS) s[k] = city[k]; return s; }
function citySet(s) { for (const k of CITY_KEYS) city[k] = s[k]; city.toSun.copy(s.toSun); city.off.copy(s.off); amb.night.length = 0; amb.night.push(...s.night); amb.gulls = s.gulls; amb.sky = s.skyMat; streetView.ix = s.street; streetView.cur = -1; }
function districtGhost(s, on) { for (const o of [s.sky, s.far && s.far.mesh, s.sea]) if (o) o.visible = !on; }          // a neighbour shows neither its own sky, nor its sea, nor its far relief
function districtRects(d, i) {
  const D = i === dist.cur ? city.data : d.state ? d.state.data : d.data, o = d.off; if (!D) return d.box ? [d.box, ...(d.boxes || [])] : [];
  const H = D.head, g = H.half / H.S; return [H.box || [-g, -g, g, g], ...(H.boxes || (H.box2 ? [H.box2] : []))].filter(Boolean).map((b) => [b[0] + o[0], b[1] + o[1], b[2] + o[0], b[3] + o[1]]);
}
/* the play area: the rectangles of every district that is built; walls close whatever lies between them inside their bounding box */
function districtWalls() {
  const L = dist.list, R = []; L.forEach((d, i) => { if (i === dist.cur || d.state) R.push(...districtRects(d, i)); });
  const m = 1.5, top = world.bounds.max.y, uniq = (a) => [...new Set(a)].sort((p, q) => p - q), xs = uniq(R.flatMap((r) => [r[0], r[2]])), zs = uniq(R.flatMap((r) => [r[1], r[3]]));
  const X0 = xs[0], X1 = xs[xs.length - 1], Z0 = zs[0], Z1 = zs[zs.length - 1], free = (x, z) => R.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  world.colliders.length = 0; world.bounds.min.x = X0 + m; world.bounds.max.x = X1 - m; world.bounds.min.z = Z0 + m; world.bounds.max.z = Z1 - m;
  addCollider(X0 - 4, -50, Z0 - 4, X1 + 4, top + 50, Z0 + m, true); addCollider(X0 - 4, -50, Z1 - m, X1 + 4, top + 50, Z1 + 4, true);
  addCollider(X0 - 4, -50, Z0, X0 + m, top + 50, Z1, true); addCollider(X1 - m, -50, Z0, X1 + 4, top + 50, Z1, true); addCollider(X0 - 4, top, Z0 - 4, X1 + 4, top + 4, Z1 + 4, true);
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) if (!free((xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2)) addCollider(xs[i] - m, -50, zs[k] - m, xs[i + 1] + m, top + 50, zs[k + 1] + m, true);
}
/* the far relief of the active district is left out over its own square and over the square of every neighbour on show */
function districtFar() {
  const F = city.far; if (!F) return; const { mesh, m, cc, hg } = F, pos = mesh.geometry.attributes.position.array, idx = [], o = city.off, B = F.box || [0, 0, m, m];
  // what a district draws itself: its whole square for a level's first district (its margins carry the context photo), its rectangles of real data for the others
  const drawn = (H, ox, oz) => { const g = H.half / H.S; return (H.district ? [H.box, ...(H.boxes || [])].filter(Boolean) : [[-g, -g, g, g]]).map((b) => [b[0] + ox, b[1] + oz, b[2] + ox, b[3] + oz]); };
  const holes = dist.list ? dist.list.flatMap((d, i) => i !== dist.cur && d.state ? drawn(d.state.data.head, d.off[0] - o.x, d.off[1] - o.z) : []) : [], own = city.data.head.district ? drawn(city.data.head, 0, 0) : null;
  for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) {
    const a = r * m + c, x0 = pos[a * 3], z0 = pos[a * 3 + 2], xm = x0 + cc / 2, zm = z0 + cc / 2, inR = (h) => xm > h[0] && xm < h[2] && zm > h[1] && zm < h[3];
    if ((own ? own.some(inR) : Math.max(Math.abs(x0), Math.abs(x0 + cc), Math.abs(z0), Math.abs(z0 + cc)) <= hg) || holes.some(inR) || c < B[0] || r < B[1] || c + 1 >= B[2] || r + 1 >= B[3]) continue;      // nor where it has no photograph (farSea)
    idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
  }
  mesh.geometry.setIndex(idx); mesh.geometry.computeVertexNormals();        // cells that were left out when the relief was built have no normals yet: unlit, they would poison the bloom
}
function districtAmb(P) { if (dist.list) for (const d of dist.list) if (d.state) for (const n of d.state.night) n.mat[n.key] = lerp(n.day, n.night, P.night); }
function districtsEnter(which, first = 0) {
  dist.list = DISTRICTS[which] ? DISTRICTS[which].map((d) => ({ ...d, data: null, state: null, loading: false, failed: false, told: false })) : null; dist.cur = 0; dist.t = 0; dist.pending = false;
  if (dist.list && dist.list.length < 2) dist.list = null;                  // a level of one district is a plain level
  if (dist.list) { dist.cur = first > 0 && dist.list[first] ? first : 0; dist.pending = dist.cur !== 0; dist.list[dist.cur].data = city.data; districtWalls(); if (dist.cur) districtFar(); }
}
/* Which district a level should open on: the one that holds the start that will be asked for (the saved start of free roam, or the
   circuit that came by a link), when it is not the first one and its rectangle is known before any pack is fetched. 0: the first, as ever. */
function districtFirst(id) {
  const L = DISTRICTS[id]; if (!L || L.length < 2) return 0; let p = null;
  try { if (store.get('drone-bureau-circuit-ouvrir') === id) { const r = JSON.parse(store.get('drone-bureau-circuit-recu-' + id) || 'null'), c = r && circDec(r.c); if (c) { const g = c.gates[0]; p = { x: g[0] + Math.sin(g[3]) * CIRC.BACK, z: g[2] + Math.cos(g[3]) * CIRC.BACK }; } }
    else if (freeRoam()) p = JSON.parse(store.get('drone-bureau-depart-' + id) || 'null'); } catch { p = null; }
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return 0;
  return Math.max(0, L.findIndex((d, i) => i > 0 && d.box && p.x > d.box[0] + 3 && p.x < d.box[2] - 3 && p.z > d.box[1] + 3 && p.z < d.box[3] - 3));
}
/* A level opened on another district than its first does not know its own start nor its course: both are in the first district's pack,
   and are taken from it the day that one is built. */
function districtAdopt(d) {
  if (!dist.pending || !d.state) return; dist.pending = false; const H = d.state.data.head, C = d.state.col, o = d.off;
  const builtC = cityCoursesFor(world.cityId, H, C, o[0], o[1], true), courses = builtC.courses, list = isCar() ? courses.ground : courses.air, sp0 = isCar() ? builtC.spawns.ground : builtC.spawns.air;
  world.courseSpawns = builtC.spawns;
  if (circIsOn()) circ.keep = courses; else { world.courses = courses; setGates(list); }
  depart.home.copy(sp0.pos); depart.homeYaw = sp0.yaw; world.bed.copy(depart.home);
}
function districtsLeave() {
  const L = dist.list; if (!L) return;
  if (dist.cur !== 0 && L[0].state) districtSwap(0, true);                 // the level is left from its first district, the one a later visit starts in
  for (const d of L) districtDrop(d);
  dist.list = null;
}
function districtDrop(d) {
  if (!d.state) return; const g = d.state.group, shared = new Set([...Object.values(city.mat || {}), d.state.skyMat]);
  g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((mt) => { if (!shared.has(mt)) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (mt[k] && mt[k].userData && mt[k].userData.own) mt[k].dispose(); mt.dispose(); } }); });
  scene.remove(g); d.state = null; d.told = false;
}
/* the neighbour is built as if it were the city, then set aside: the city of the moment is put back as it was */
function districtBuild(i) {
  const d = dist.list[i], keep = cityState(), t0 = performance.now();
  city.group = new THREE.Group(); city.built = false; for (const k of ['col', 'kiosque', 'mirror', 'cars', 'carGrid', 'photoMesh', 'far', 'sea', 'sky']) city[k] = null; city.data = d.data; city.off.set(d.off[0], 0, d.off[1]);
  try { buildCity(d.data); } catch (e) { console.error(e); d.failed = true; citySet(keep); return; }
  city.group.position.copy(city.off); scene.add(city.group); applyAmbiance(false);
  d.state = cityState(); districtGhost(d.state, true); world.bounds.max.y = Math.max(world.bounds.max.y, cityTop(d.data)); world.bounds.min.y = Math.min(world.bounds.min.y, d.state.col.gmin - 0.5);      // a neighbour with a higher hill raises the ceiling
  citySet(keep); applyAmbiance(false); districtWalls(); districtFar(); if (i === 0) districtAdopt(d);
  if (!IS_SOFTWARE_GL && d.state && d.state.group) { try { renderer.compile(d.state.group, camera); } catch { /* ignore */ } }
  dist.built = { id: d.id, ms: Math.round(performance.now() - t0) };
}
function districtSwap(j, quiet) {
  const L = dist.list, A = L[dist.cur], B = L[j]; A.state = cityState(); A.data = A.state.data; districtGhost(A.state, true);
  citySet(B.state); districtGhost(B.state, false); B.data = B.state.data; B.state = null; dist.cur = j; applyAmbiance(false); districtFar();
  if (!quiet) toast(B.name);
}
/* straight to a district, wherever the craft is (a start picked on the map): fetched and built if need be, then made the active one */
async function districtGoto(j) {
  const L = dist.list; if (!L || j === dist.cur || !L[j]) return; const d = L[j];
  if (!d.state) {
    while (d.loading) await new Promise((r) => setTimeout(r, 120));
    if (!d.data) { d.loading = true; d.failed = false; try { d.data = await loadCityData(d.id, false); } finally { d.loading = false; } }
    if (dist.list !== L) return;                                           // the level was left meanwhile
    if (!d.state && j !== dist.cur) { d.failed = false; d.told = true; districtBuild(j); }
    if (!d.state) { if (j === dist.cur) return; throw new Error('quartier ' + d.name + ' indisponible'); }
  }
  if (j !== dist.cur) districtSwap(j, true);
}
function raceContainedInCurrentDistrict() {
  const L = dist.list;
  if (!L || game.state !== 'play' || freeRoam() || !world.gates.length) return false;
  const rects = districtRects(L[dist.cur], dist.cur);
  if (!rects.length) return false;
  for (let i = 0; i < world.gates.length; i++) {
    const gp = world.gates[i].pos;
    let ok = false;
    for (let r = 0; r < rects.length; r++) {
      const b = rects[r];
      if (gp.x > b[0] && gp.x < b[2] && gp.z > b[1] && gp.z < b[3]) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
function districtUpdate(dt) {
  const L = dist.list; if (!L || !world.city || world.monde || !city.col) return;
  const p = drone.pos, S = city.col.S, inside = (i, pad) => (i === dist.cur || L[i].state) && districtRects(L[i], i).some((r) => p.x > r[0] + pad && p.x < r[2] - pad && p.z > r[1] + pad && p.z < r[3] - pad);
  if (!inside(dist.cur, -0.25)) { const j = L.findIndex((d, i) => i !== dist.cur && inside(i, 0)); if (j >= 0) districtSwap(j); }
  if ((dist.t -= dt) > 0) return; dist.t = 0.35;
  // Never freeze mid-race by downloading/building neighbouring districts when the entire course lies inside the active district
  if (raceContainedInCurrentDistrict()) return;
  let builtOne = false;
  for (let i = 0; i < L.length; i++) {
    const d = L[i];
    if (i === dist.cur || d.failed) continue;
    const rects = districtRects(d, i);
    let gap = 1e9;
    for (let r = 0; r < rects.length; r++) {
      const b = rects[r];
      const gd = Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.z, 0, p.z - b[3])) * S;
      if (gd < gap) gap = gd;
    }
    if (d.state) { if (i !== 0 && gap > dist.far) { districtDrop(d); districtWalls(); districtFar(); } continue; }
    if (gap > dist.near) continue;
    if (!d.data) { if (!d.loading) { d.loading = true; loadCityData(d.id, false).then((D) => { d.data = D; d.loading = false; }).catch((e) => { console.error(e); d.failed = true; d.loading = false; }); } continue; }
    if (!d.told) { d.told = true; toast('Quartier ' + d.name + '…'); dist.t = 0.08; break; }
    if (!builtOne) { districtBuild(i); builtOne = true; dist.t = 0.5; break; }
  }
}

/* === 21-velodrome.js === */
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
  for (let i = 0; i < 28; i++) { const t0 = i / 28 * TAU, t1 = (i + 1) / 28 * TAU, s = Math.sin((t0 + t1) / 2), am = (ai + ao) / 2 + 6, bm = (bi + bo) / 2 + 6;
    capsule(M, am * Math.cos(t0), bm * Math.sin(t0), am * Math.cos(t1), bm * Math.sin(t1), -1, Math.max(hin(s), hout(s)) + 5, (Math.min(ao - ai, bo - bi)) / 2 - 2);
    capsule(M, (pl / 2 + 16) * Math.cos(t0), (pw / 2 + 13) * Math.sin(t0), (pl / 2 + 16) * Math.cos(t1), (pw / 2 + 13) * Math.sin(t1), -1, 9, 8); }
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

/* === 22-sud.js === */
/* ------------------------------------------------------------------ southern districts of Marseille global: the David of the Prado beaches
   A white marble copy of Michelangelo's David stands on a tall pedestal in the middle of the roundabout where the avenue du Prado
   meets the sea. Written in real metres, +X is the way he faces; M.ped = height of the pedestal, M.fig = height of the figure. */
function buildDavid(M, g, K) {
  const { std, box, capsule } = K, ped = M.ped, h = M.fig, marble = std(0xf2efe8, 0.5), stone = std(0xe4dfd3, 0.85), up = new THREE.Vector3(0, 1, 0);
  box(g, 5.6, 0.45, 5.6, 0, 0, 0, stone); box(g, 4.2, 0.45, 4.2, 0, 0.45, 0, stone); box(g, 2.9, 0.5, 2.9, 0, 0.9, 0, stone);
  box(g, 2.3, ped - 2.0, 2.3, 0, 1.4, 0, marble); box(g, 2.8, 0.3, 2.8, 0, ped - 0.6, 0, stone); box(g, 2.0, 0.3, 2.0, 0, ped - 0.3, 0, marble);
  const F = new THREE.Group(); F.position.y = ped; F.scale.setScalar(h); g.add(F);
  const limb = (a, b, r, sx = 1, sz = 1) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, L, 4, 10), marble);
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); m.scale.set(sx, 1, sz); m.castShadow = true; F.add(m); return m; };
  const ball = (p, r, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), marble); m.position.set(...p); m.scale.set(sx, sy, sz); m.castShadow = true; F.add(m); return m; };
  // he stands on the right leg (+Z is his right), the left one eased forward; the head turned to his left
  ball([0, 0.012, 0], 0.13, 1, 0.1, 1);                                                                                      // the rock he stands on
  limb([0.0, 0.05, 0.055], [0.005, 0.27, 0.06], 0.036); limb([0.005, 0.27, 0.06], [0.0, 0.5, 0.05], 0.05);                 // right leg: shin, thigh
  limb([0.05, 0.05, -0.085], [0.03, 0.27, -0.065], 0.035); limb([0.03, 0.27, -0.065], [0.0, 0.5, -0.045], 0.048);           // left leg
  limb([0.02, 0.022, 0.055], [0.07, 0.022, 0.06], 0.022); limb([0.07, 0.022, -0.09], [0.12, 0.022, -0.1], 0.022);             // feet
  limb([-0.07, 0.03, 0.09], [-0.06, 0.2, 0.085], 0.03);                                                                      // the stump behind the right leg
  ball([0, 0.515, 0], 0.085, 0.8, 0.75, 1.15);                                                                               // hips
  limb([0, 0.55, 0], [0.0, 0.74, -0.005], 0.07, 0.72, 1.25); ball([0.005, 0.76, -0.005], 0.1, 0.72, 0.62, 1.42);             // trunk, chest and shoulders
  limb([0, 0.8, -0.005], [0.005, 0.85, -0.012], 0.03); ball([0.01, 0.905, -0.02], 0.058, 1.05, 1.15, 0.92); ball([0.0, 0.93, -0.015], 0.062, 1, 0.8, 1);   // neck, head, hair
  limb([0, 0.775, 0.135], [-0.01, 0.62, 0.15], 0.03); limb([-0.01, 0.62, 0.15], [0.03, 0.47, 0.14], 0.026); ball([0.04, 0.44, 0.135], 0.032);                // right arm, down along the thigh
  limb([0, 0.775, -0.135], [0.02, 0.64, -0.17], 0.03); limb([0.02, 0.64, -0.17], [0.045, 0.78, -0.11], 0.026); ball([0.05, 0.8, -0.1], 0.03);                // left arm, the hand at the shoulder (the sling)
  capsule(M, -0.3, 0, 0.3, 0, 0, ped + h, 1.9);
}

/* === 23-depart.js === */
/* ------------------------------------------------------------------ the start: in free roam the player says where the flight begins
   A full-screen map of the level (its aerial photo, levels/maps/<level>.webp) on which a tap picks the place. The start is set on the
   nearest street (or the nearest free, dry ground), in whichever district it falls: that district is fetched and made the active one
   before take-off. The choice is kept per level. A course always starts at the level's own start. */
const MAPS = { global: { src: 'levels/maps/global.webp', box: [-650, -737.5, 437.5, 1650] }, bb: { src: 'levels/maps/bb.webp' }, marseille: { src: 'levels/maps/marseille.webp' } };
const depart = { at: null, want: null, label: '', busy: false, token: 0, home: new V3(), homeYaw: 0, img: null, imgFor: '', imgFail: false, pick: null, view: { x: 0, z: 0, k: 1 }, ptr: new Map(), moved: false, pinch: 0, open: false };
const departKey = () => 'drone-bureau-depart-' + world.cityId;
function departSaved() { try { const p = JSON.parse(store.get(departKey()) || 'null'); return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null; } catch { return null; } }
const departOk = () => world.city && !world.monde && !!MAPS[world.cityId] && !!city.data;
/* the rectangles one can play in (level axes, game units): every district of the level, built or not */
function departRects() {
  if (dist.list) return dist.list.flatMap((d, i) => districtRects(d, i));
  const H = city.data.head, g = H.half / H.S; return [H.box || [-g, -g, g, g], ...(H.boxes || (H.box2 ? [H.box2] : []))];
}
function departBox() { const m = MAPS[world.cityId]; if (m && m.box) return m.box; const H = (dist.list ? dist.list[0].data || city.data : city.data).head, g = H.half / H.S; return [-g, -g, g, g]; }
const departIn = (x, z, pad = 3) => departRects().some((r) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad);
function departHome() { depart.home.copy(world.spawn.pos); depart.homeYaw = world.spawn.yaw; depart.at = null; depart.want = null; depart.label = ''; depart.token++; depart.busy = false; }
function departLeave() { depart.token++; depart.busy = false; depart.at = null; depart.want = null; if (depart.open) departClose(); }
/* Where to put the craft down near (x, z), in the active district: on the nearest street within 80 m, facing along it; failing that the nearest
   ground that is dry and free of walls within 240 m. Null when there is none (open sea). */
function departSpot(x, z) {
  const H = city.data.head, S = H.S, o = city.off, sea = (0.4 - H.alt0) / S + o.y, R = departRects();
  const free = (px, pz) => { if (!R.some((r) => px > r[0] + 2 && px < r[2] - 2 && pz > r[1] + 2 && pz < r[3] - 2)) return false; const g = world.groundAt(px, pz); return g > sea && !pointBlocked(px, g + 0.4, pz) && !pointBlocked(px, g + 1.2, pz); };
  let best = (80 / S) ** 2, hit = null; const lx = x - o.x, lz = z - o.z;
  for (const r of H.roads || []) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
    const t = clamp(((lx - a[0]) * dx + (lz - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d2 = (px - lx) ** 2 + (pz - lz) ** 2;
    if (d2 < best && free(px + o.x, pz + o.z)) { best = d2; hit = { x: px + o.x, z: pz + o.z, yaw: Math.atan2(-dx, -dz) }; }
  }
  if (hit) return hit;
  for (let r = 0; r <= 240 / S; r += 0.75) { const n = r ? Math.ceil(r * 6) : 1; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz)) return { x: px, z: pz, yaw: 0 }; } }
  return null;
}
/* Make pt (level axes) the start of the flight, or the level's own start when pt is null. The craft is set down there and the menu shows the place. */
async function departApply(pt) {
  if (!departOk()) return false;
  const id = world.cityId, tk = ++depart.token, live = () => tk === depart.token && world.city && world.cityId === id; let L = dist.list, missed = false; depart.busy = true; depart.want = pt; departUi();
  try {
    let j = 0; if (pt && L) { j = L.findIndex((d, i) => districtRects(d, i).some((r) => pt.x > r[0] + 3 && pt.x < r[2] - 3 && pt.z > r[1] + 3 && pt.z < r[3] - 3)); if (j < 0) { pt = null; j = 0; missed = true; } }
    if (pt && !L && !departIn(pt.x, pt.z)) { pt = null; missed = true; }
    if (L && j !== dist.cur) { scanStatus('Chargement du quartier ' + L[j].name + '…'); const far = !L[j].data; if (far) loadBegin(L[j].name.split(' · ')[0]); try { await districtGoto(j); } finally { if (far) loadEnd(); } if (!live()) return false; }
    const s = pt && departSpot(pt.x, pt.z);
    if (pt && !s) { missed = true; if (L && dist.cur !== 0) { await districtGoto(0); if (!live()) return false; } }
    if (s) { world.spawn.pos.set(s.x, world.groundAt(s.x, s.z), s.z); world.spawn.yaw = s.yaw; depart.at = { x: s.x, z: s.z }; const o = city.off, st = streetAt(s.x - o.x, s.z - o.z); depart.label = [st, L ? L[dist.cur].name : ''].filter(Boolean).join(' · '); }
    else { world.spawn.pos.copy(depart.home); world.spawn.yaw = depart.homeYaw; depart.at = null; depart.label = ''; }
    scanStatus(missed ? "Pas de sol ferme près du point choisi : départ au point d'origine." : ''); if (missed && freeRoam()) store.set(departKey(), ''); circAim();
    if (game.state !== 'play' && game.state !== 'replay') { resetRun(); game.orbit = 0; }
    return !missed;
  } catch (e) { console.error(e); if (live()) scanStatus(`Le départ choisi n'a pas pu être chargé (${e.message}).`); return false; }
  finally { if (tk === depart.token) { depart.busy = false; departUi(); } }
}
/* after a level opens, or the way of playing changes: the saved start in free roam, the level's own on a course */
function departSync() {
  if (!departOk()) { departUi(); return; }
  const want = freeRoam() ? departSaved() : circStart();
  if (!want && !depart.at && (!dist.list || dist.cur === 0)) { departUi(); return; }
  return departApply(want);
}
function departUi() {
  const b = $('btn-start'), ok = departOk() && freeRoam() && game.menuKind !== 'pause'; b.hidden = !ok;
  $('start-label').textContent = depart.busy ? 'Départ : chargement du quartier…' : depart.at ? 'Départ : ' + (depart.label || 'point choisi') : "Départ : point d'origine";
  $('btn-play').disabled = depart.busy; $('btn-share').hidden = !departOk() || depart.busy;
}

/* ---- the map */
function departFit() { const cv = $('sm-canvas'), B = departBox(), w = cv.clientWidth, h = Math.max(120, cv.clientHeight - 120); depart.fit = Math.min(w / (B[2] - B[0]), h / (B[3] - B[1])) * 0.96; return depart.fit; }
function departClampView() { const V = depart.view, B = departBox(); V.k = clamp(V.k, depart.fit * 0.85, Math.max(depart.fit * 2, 6)); V.x = clamp(V.x, B[0], B[2]); V.z = clamp(V.z, B[1], B[3]); }
function departOpen() {
  if (!departOk() || depart.busy) return; const id = world.cityId, m = MAPS[id]; depart.open = true; $('startmap').hidden = false;
  const B = departBox(), V = depart.view; departFit(); V.k = depart.fit; V.x = (B[0] + B[2]) / 2; V.z = (B[1] + B[3]) / 2 + 60 / V.k;
  depart.pick = depart.at ? { ...depart.at } : null; departInfo(); ruesLoad();
  if (depart.imgFor !== id) { depart.img = null; depart.imgFor = id; depart.imgFail = false; const im = new Image(); im.onload = () => { if (depart.imgFor === id) { depart.img = im; departDraw(); } }; im.onerror = () => { if (depart.imgFor === id) { depart.imgFail = true; departDraw(); } }; im.src = m.src; }
  departDraw(); $('sm-ok').focus?.();
}
function departClose() { depart.open = false; depart.ptr.clear(); $('startmap').hidden = true; $('btn-start').focus?.(); }
function departInfo(note) {
  const p = depart.pick, L = dist.list; let t = note || '';
  if (!t && p) { const d = L && L.find((q, i) => districtRects(q, i).some((r) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3])); t = (d ? d.name + ' · ' : '') + 'point choisi : « Partir d\'ici » pour valider'; }
  $('sm-info').textContent = t || "Départ actuel : point d'origine (anneau blanc)"; $('sm-ok').disabled = !p;
}
function departDraw() {
  if (!depart.open) return; const cv = $('sm-canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'), V = depart.view, B = departBox(), X = (x) => (x - V.x) * V.k + w / 2, Z = (z) => (z - V.z) * V.k + h / 2, R = departRects();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e12'; g.fillRect(0, 0, w, h);
  if (depart.img) { g.imageSmoothingQuality = 'high'; g.drawImage(depart.img, X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); }
  else { g.fillStyle = '#16242f'; g.fillRect(X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); g.fillStyle = '#9fb2bf'; g.font = '14px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(depart.imgFail ? 'Photo de la carte indisponible : les zones jouables restent cliquables' : 'Chargement de la carte…', w / 2, 40); }
  g.beginPath(); g.rect(0, 0, w, h); for (const r of R) g.rect(X(r[0]), Z(r[1]), (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k); g.fillStyle = 'rgba(8,14,20,.66)'; g.fill('evenodd');       // what cannot be played is dimmed
  if (dist.list) {                                                                                                                           // the districts: a thin frame and their names
    g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 13px Barlow, sans-serif';
    dist.list.forEach((d, i) => { const rs = districtRects(d, i); for (const r of rs) g.strokeRect(X(r[0]) + 0.5, Z(r[1]) + 0.5, (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k);
      const r = rs[0], cw = (r[2] - r[0]) * V.k, words = d.name.split(' · '), fits = words.every((s) => g.measureText(s).width < cw - 8); if (!fits) return;
      words.forEach((s, k) => { const y = Z((r[1] + r[3]) / 2) + (k - (words.length - 1) / 2) * 16; g.lineWidth = 3; g.strokeStyle = 'rgba(8,14,20,.75)'; g.strokeText(s, X((r[0] + r[2]) / 2), y); g.fillStyle = '#f3efe4'; g.fillText(s, X((r[0] + r[2]) / 2), y); }); g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; });
  } else { g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; for (const r of R) g.strokeRect(X(r[0]) + 0.5, Z(r[1]) + 0.5, (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k); }
  const hx = X(depart.home.x), hz = Z(depart.home.z); g.lineWidth = 2.5; g.strokeStyle = '#0b0e12'; g.beginPath(); g.arc(hx, hz, 8, 0, 6.2832); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(hx, hz, 7, 0, 6.2832); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, hz, 2, 0, 6.2832); g.fill();
  const p = depart.pick; if (p) { const px = X(p.x), pz = Z(p.z); g.fillStyle = '#ff7a1a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, pz); g.bezierCurveTo(px - 14, pz - 16, px - 10, pz - 32, px, pz - 32); g.bezierCurveTo(px + 10, pz - 32, px + 14, pz - 16, px, pz); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, pz - 21, 4, 0, 6.2832); g.fill(); }
}
function departZoom(f, cx, cy) { const cv = $('sm-canvas'), V = depart.view, w = cv.clientWidth, h = cv.clientHeight, ax = cx === undefined ? w / 2 : cx, ay = cy === undefined ? h / 2 : cy, wx = V.x + (ax - w / 2) / V.k, wz = V.z + (ay - h / 2) / V.k; V.k *= f; departClampView(); V.x = wx - (ax - w / 2) / V.k; V.z = wz - (ay - h / 2) / V.k; departClampView(); departDraw(); }
{
  const cv = $('sm-canvas'), P = depart.ptr, at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, spread = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); const p = at(e); P.set(e.pointerId, [p[0], p[1], p[0], p[1]]); if (P.size === 1) depart.moved = false; else { depart.moved = true; depart.pinch = spread(); } });
  cv.addEventListener('pointermove', (e) => { const q = P.get(e.pointerId); if (!q) return; const p = at(e), dx = p[0] - q[0], dy = p[1] - q[1]; q[0] = p[0]; q[1] = p[1];
    if (P.size === 1) { if (!depart.moved && Math.hypot(p[0] - q[2], p[1] - q[3]) < 7) return; depart.moved = true; depart.view.x -= dx / depart.view.k; depart.view.z -= dy / depart.view.k; departClampView(); departDraw(); }
    else if (P.size === 2) { const s = spread(), [a, b] = [...P.values()]; if (depart.pinch > 0 && s > 0) departZoom(s / depart.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); depart.pinch = s; } });
  const up = (e) => { const q = P.get(e.pointerId); if (!q) return; P.delete(e.pointerId); if (e.type === 'pointercancel' || depart.moved || P.size) return;
    const V = depart.view, x = V.x + (q[0] - cv.clientWidth / 2) / V.k, z = V.z + (q[1] - cv.clientHeight / 2) / V.k;
    if (departIn(x, z)) { depart.pick = { x, z }; departInfo(); } else departInfo('Hors de la zone jouable : choisissez un point dans la partie claire de la carte');
    departDraw(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); departZoom(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  $('sm-in').addEventListener('click', () => departZoom(1.5)); $('sm-out').addEventListener('click', () => departZoom(1 / 1.5));
  $('sm-cancel').addEventListener('click', departClose);
  $('sm-home').addEventListener('click', () => { store.set(departKey(), ''); departClose(); departApply(null); });
  $('sm-ok').addEventListener('click', () => { const p = depart.pick; if (!p) return; store.set(departKey(), JSON.stringify({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })); departClose(); departApply(p); });
  $('startmap').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); departClose(); } });
  $('btn-start').addEventListener('click', departOpen);
  window.addEventListener('resize', () => { if (depart.open) { departFit(); departClampView(); departDraw(); } });
}

/* === 24-concert.js === */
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

/* === 25-lien.js === */
/* ------------------------------------------------------------------ links to a place, street search, photos, the loading screen
   What makes a flight worth passing on: an address that opens the game in a given street (?niveau=global&d=x,z, or ?lieu=vieux-port),
   a search of the street names on the start map, and a photo of the view signed with the name of the street. */
const MARQUE = 'Tarpin Haut';                                         // the name of the game: « tarpin », Marseille for « very »
const SITE = 'atoll92.github.io/drone-au-bureau';                    // printed on the photos
const LIEUX = [                                                      // slug, name, x, z (level axes of « Marseille global », game units)
  ['vieux-port', 'Vieux-Port', -83, 75.8], ['mucem', 'MUCEM · fort Saint-Jean', -331.6, 45.8], ['arenc', 'Arenc · tour CMA CGM', -262, -462], ['pointe-rouge', 'Pointe Rouge', -175, 1490], ['bonne-mere', 'Notre-Dame de la Garde', -140.6, 389], ['velodrome', 'Stade Vélodrome', 337.5, 747.1],
  ['vallon-des-auffes', 'Vallon des Auffes', -560, 357], ['plages-du-prado', 'Plages du Prado · David', -59.3, 1052], ['cite-radieuse', 'Cité radieuse', 373.8, 1004.6], ['longchamp', 'Palais Longchamp', 299.2, -180.4],
  ['panier', 'Le Panier', -230.9, -49], ['la-plaine', 'La Plaine', 151.1, 91], ['cours-julien', 'Cours Julien', 97.2, 123.2], ['saint-charles', 'Gare Saint-Charles', 28.9, -122.2], ['canebiere', 'La Canebière', 6.8, 23.1],
  ['pharo', 'Palais du Pharo', -386, 129.4], ['borely', 'Parc Borély', 98.3, 1035.2], ['catalans', 'Plage des Catalans', -462.6, 215.1], ['castellane', 'Place Castellane', 111.4, 325.8], ['major', 'La Major', -283.2, -32.1],
  ['friche', 'Friche la Belle de Mai', 227.3, -342.2], ['opera', 'Opéra', -46.9, 127.6], ['prefecture', 'Préfecture', 11, 228.7], ['reformes', 'Les Réformés', 138.9, -42.1], ['prophete', 'Plage du Prophète', -312.3, 691.6], ['refuge', 'Place du Refuge', -232.8, -17.4]];
MAPS.global.rues = 'levels/maps/global-rues.json';
const TELEPHONE_GRAND = false;                                      // true once the whole city has been seen to hold on real phones: links then open it there too
const lien = { note: '', rues: null, ruesFor: '', ruesFail: false };
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* The address of the page says where to start: applied once, before the level played last is opened, then taken out of the address
   so that a reload does not bring the player back there. A phone gets the small level: the whole city is too heavy to promise. */
function lienBoot() {
  let q; try { q = new URLSearchParams(location.search); } catch { return; }
  const lieu = LIEUX.find((l) => l[0] === (q.get('lieu') || '').toLowerCase()), d = (q.get('d') || '').split(',').map(Number), ciel = q.get('ciel'); let cc = circDec(q.get('circuit') || '');
  let niv = lieu ? 'global' : q.get('niveau') || (cc ? 'global' : null), pt = lieu ? { x: lieu[2], z: lieu[3] } : d.length === 2 && d.every(Number.isFinite) ? { x: d[0], z: d[1] } : null;
  if (!['bureau', 'marseille', 'bb', 'global'].includes(niv)) niv = null;
  const strip = () => { try { for (const k of ['lieu', 'niveau', 'd', 'ciel', 'grand', 'nouveau', 'circuit', 't']) q.delete(k); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch { /* the address stays as it is */ } };
  if (!niv && !ciel) {
    return;
  }
  if (q.get('nouveau') === '1' && store.get('drone-bureau-niveau')) { strip(); return; }      // « for a first visit only »: a player who already has a level keeps it
  if (niv) {
    if (LITE && !TELEPHONE_GRAND && (niv === 'bb' || niv === 'global') && q.get('grand') !== '1') { lien.note = cc ? "Ce circuit se court dans tout Marseille, trop lourd pour un téléphone : ouvrez son lien sur un ordinateur." : "Sur téléphone, on commence par le quartier de la rue d'Italie. Toute la ville est dans « Niveau » : elle est lourde, mieux vaut un ordinateur."; cc = null; niv = 'marseille'; pt = null; }
    if (cc && CIRC.LEVELS.includes(niv)) {                              // a circuit sent by someone: kept for this level, and raced as soon as it opens
      const t = parseFloat(q.get('t')); store.set('drone-bureau-circuit-recu-' + niv, JSON.stringify({ c: circEnc(cc), t: t > 0 && t < 36000 ? +t.toFixed(2) : 0 })); store.set('drone-bureau-circuit-ouvrir', niv); pt = null;
    }
    store.set('drone-bureau-niveau', niv); store.set('drone-bureau-niveau-essai', '');
    if (pt && MAPS[niv]) { store.set('drone-bureau-depart-' + niv, JSON.stringify({ x: +pt.x.toFixed(2), z: +pt.z.toFixed(2) })); setPlay('libre', true); }
  }
  if (ciel && AMB_ORDER.includes(ciel)) amb.once = ciel;
  strip();
}
/* the address that opens the game where the craft is (in flight or paused), or at the chosen start (in the menu) */
function lienHere() {
  const fly = game.state === 'paused' || game.state === 'play', x = fly ? drone.pos.x : depart.at ? depart.at.x : depart.home.x, z = fly ? drone.pos.z : depart.at ? depart.at.z : depart.home.z;
  const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('niveau', world.cityId); u.searchParams.set('d', x.toFixed(1) + ',' + z.toFixed(1));
  if (settings.weather && AMB_ORDER.includes(amb.id)) u.searchParams.set('ciel', amb.id);
  return { url: u.toString().replace('%2C', ','), where: placeName(x, z) };
}
function placeName(x, z) { if (!world.city) return ''; const o = city.off, st = streetAt(x - o.x, z - o.z), L = dist.list; return [st, L ? L[dist.cur].name.split(' · ')[0] : ''].filter(Boolean).join(', '); }
async function lienShare() {
  if (!departOk()) return; const { url, where } = lienHere(), text = where ? `Viens voler tarpin haut : ${where}, Marseille.` : 'Viens voler tarpin haut au-dessus de Marseille.';
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Lien copié : il ouvre le jeu ici' + (where ? ' (' + where + ')' : '')); }
  catch { scanStatus('Lien de ce lieu : ' + url); }
}

/* ---- street search on the start map: the names of every district of the level, one point each, plus the well-known places */
function ruesLoad() {
  const id = world.cityId, m = MAPS[id]; $('sm-find').hidden = !(m && m.rues); $('sm-q').value = ''; $('sm-res').textContent = '';
  if (!m || !m.rues || lien.ruesFor === id) return; lien.ruesFor = id; lien.rues = null; lien.ruesFail = false;
  fetch(m.rues).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => { if (lien.ruesFor !== id) return; lien.rues = j.n.map((n, i) => ({ n, k: plain(n), x: j.p[2 * i], z: j.p[2 * i + 1] })); if (depart.open && $('sm-q').value) ruesFind(); })
    .catch((e) => { console.error(e); if (lien.ruesFor === id) { lien.ruesFail = true; lien.ruesFor = ''; } });
}
function ruesFind() {
  const box = $('sm-res'), q = plain($('sm-q').value), add = (r) => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), t = document.createElement('small'), L = dist.list;
    const d = L && L.find((qd, i) => districtRects(qd, i).some((c) => r.x > c[0] && r.x < c[2] && r.z > c[1] && r.z < c[3]));
    b.type = 'button'; n.textContent = r.n; t.textContent = r.tag || (d ? d.name.split(' · ')[0] : ''); b.append(n, t); li.append(b); box.append(li);
    b.addEventListener('click', () => ruesPick(r));
  };
  box.textContent = '';
  if (!q) { if (world.cityId === 'global' && document.activeElement === $('sm-q')) for (const l of LIEUX.slice(0, 8)) add({ n: l[1], x: l[2], z: l[3], tag: 'lieu' }); return; }      // nothing typed yet: the places everyone asks for
  const words = q.split(' '), hit = (k) => { let s = 0; for (const w of words) { const i = (' ' + k).indexOf(' ' + w); if (i < 0) { if (!k.includes(w)) return -1; s += 3; } else s += i ? 1 : 0; } return s + k.length * 0.001; };
  const out = []; if (world.cityId === 'global') for (const l of LIEUX) { const s = hit(plain(l[1] + ' ' + l[0])); if (s >= 0) out.push({ s: s - 1, n: l[1], x: l[2], z: l[3], tag: 'lieu' }); }
  const known = new Set(out.map((r) => plain(r.n))); for (const r of lien.rues || []) { const s = hit(r.k); if (s >= 0 && !known.has(r.k)) out.push({ s, n: r.n, x: r.x, z: r.z, tag: '' }); }
  out.sort((a, b) => a.s - b.s);
  if (!out.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = lien.rues ? 'Aucune rue de ce nom dans la zone modélisée. Touchez la carte pour choisir un point.' : lien.ruesFail ? 'La liste des rues est indisponible : touchez la carte.' : 'Chargement des rues…'; box.append(li); return; }
  for (const r of out.slice(0, 8)) add(r);
}
function ruesPick(r) {
  const V = depart.view; depart.pick = { x: r.x, z: r.z }; V.k = Math.max(V.k, Math.max(depart.fit * 2, 6) * 0.6); V.x = r.x; V.z = r.z + 50 / V.k; departClampView();
  $('sm-q').value = r.n; $('sm-res').textContent = ''; departInfo(r.n + ' : « Partir d\'ici » pour valider'); $('sm-ok').disabled = false; departDraw(); $('sm-ok').focus?.();
}
$('sm-q').addEventListener('input', ruesFind); $('sm-q').addEventListener('focus', ruesFind);
$('sm-q').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); $('sm-res').querySelector('button')?.click(); } else if (e.code === 'Escape') { if ($('sm-q').value) { $('sm-q').value = ''; ruesFind(); } else departClose(); } });
$('btn-share').addEventListener('click', lienShare);

/* ---- photo: the view as it was drawn (no instruments), signed with the street like a Marseille street plate */
const photo = { want: false, busy: false };
function photoAsk() { if (photo.busy || (game.state !== 'play' && game.state !== 'replay')) return; photo.want = true; }
function photoTake() {                                               // called straight after the frame is drawn: the picture is still in the canvas
  photo.want = false; photo.busy = true;
  try {
    const W = canvas.width, H = canvas.height, k = Math.min(1, 2560 / W), w = Math.round(W * k), h = Math.round(H * k), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), u = h / 1080, P = game.state === 'replay' ? camera.position : drone.pos, where = placeName(P.x, P.z), st = where.split(', ')[0].replace(/^\d+\s*(bis|ter|[a-c])?\s+/i, '');                // the plate bears the street, not the house number
    g.drawImage(canvas, 0, 0, w, h);
    const sh = g.createLinearGradient(0, h - 190 * u, 0, h); sh.addColorStop(0, 'rgba(8,14,20,0)'); sh.addColorStop(1, 'rgba(8,14,20,.62)'); g.fillStyle = sh; g.fillRect(0, h - 190 * u, w, 190 * u);
    const name = (world.city ? st || where || 'Marseille' : world.name || MARQUE).toUpperCase(), pad = 34 * u, ph = 78 * u; g.font = `800 ${46 * u}px "Big Shoulders Display","Arial Narrow",sans-serif`; g.textBaseline = 'middle';
    const pw = Math.min(w - 2 * pad, g.measureText(name).width + 56 * u), x0 = pad, y0 = h - pad - ph - 30 * u, rr = (x, y, a, b, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + a, y, x + a, y + b, r); g.arcTo(x + a, y + b, x, y + b, r); g.arcTo(x, y + b, x, y, r); g.arcTo(x, y, x + a, y, r); g.closePath(); };
    rr(x0, y0, pw, ph, 7 * u); g.fillStyle = '#17408b'; g.fill(); rr(x0 + 6 * u, y0 + 6 * u, pw - 12 * u, ph - 12 * u, 3 * u); g.lineWidth = 2.2 * u; g.strokeStyle = '#f3efe4'; g.stroke();
    g.fillStyle = '#f3efe4'; g.fillText(name, x0 + 28 * u, y0 + ph / 2 + 2 * u, pw - 56 * u);
    g.font = `${19 * u}px "Share Tech Mono",ui-monospace,Menlo,monospace`; g.fillStyle = 'rgba(243,239,228,.92)';
    g.fillText(MARQUE + ' · ' + (world.city ? 'Marseille à vol de drone · ' : '') + SITE, x0 + 2 * u, h - pad - 4 * u, w - 2 * pad);
    const slug = plain(st || where || world.name || 'vol').replace(/ /g, '-').slice(0, 40) || 'vol', file = `marseille-${slug}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.jpg`;
    cv.toBlob(async (b) => {
      try {
        if (!b) throw new Error('image vide');
        const f = new File([b], file, { type: 'image/jpeg' });
        if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: MARQUE }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('Photo enregistrée' + (st ? ' : ' + st : ''));
      } catch (e) { console.error(e); toast("La photo n'a pas pu être enregistrée"); } finally { photo.busy = false; }
    }, 'image/jpeg', 0.92);
  } catch (e) { console.error(e); photo.busy = false; toast("La photo n'a pas pu être enregistrée"); }
}
$('btn-photo').addEventListener('click', photoAsk);

/* ---- clip: twelve seconds of the flight as an upright video (9:16, the shape of phone feeds), signed like the photos. The middle of the
   view is copied to a small canvas after each frame and that canvas is recorded: nothing leaves the device, the file is saved at the end. */
const clip = { on: false, cv: null, g: null, rec: null, parts: [], t: 0, len: 12, name: '', nt: 0 };
function clipToggle() {
  if (clip.on) { clipStop(); return; } if (game.state !== 'play' && game.state !== 'replay') return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('Ce navigateur ne sait pas enregistrer de vidéo'); return; }
  const cv = clip.cv = document.createElement('canvas'); cv.width = 720; cv.height = 1280; clip.g = cv.getContext('2d');
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  try { clip.rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined); } catch (e) { console.error(e); toast("L'enregistrement n'a pas pu démarrer"); return; }
  clip.parts = []; clip.rec.ondataavailable = (e) => { if (e.data && e.data.size) clip.parts.push(e.data); };
  clip.rec.onstop = () => { const b = new Blob(clip.parts, { type: clip.rec.mimeType || 'video/webm' }); if (!b.size) { toast("Le clip est vide : l'enregistrement a échoué"); return; }
    const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = `tarpin-haut-${plain(clip.name || 'vol').replace(/ /g, '-').slice(0, 40) || 'vol'}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.${/mp4/.test(b.type) ? 'mp4' : 'webm'}`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000); toast('Clip enregistré'); };
  clip.rec.start(); clip.on = true; clip.t = 0; clip.nt = 0; $('btn-clip').classList.add('rec'); toast(`Enregistrement : ${clip.len} s (J pour arrêter avant)`);
}
function clipFrame(dt) {                                             // straight after the frame is drawn
  const g = clip.g, W = 720, H = 1280, cw = canvas.width, ch = canvas.height, wide = cw / ch > 9 / 16, sw = wide ? ch * 9 / 16 : cw, sh = wide ? ch : cw * 16 / 9;
  g.drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, W, H);
  if ((clip.nt -= dt) <= 0) { clip.nt = 0.5; const P = game.state === 'replay' ? camera.position : drone.pos; clip.name = world.city ? (placeName(P.x, P.z).split(', ')[0].replace(/^\d+\s*(bis|ter|[a-c])?\s+/i, '') || 'Marseille') : (world.name || MARQUE); }
  const sh2 = g.createLinearGradient(0, H - 260, 0, H); sh2.addColorStop(0, 'rgba(8,14,20,0)'); sh2.addColorStop(1, 'rgba(8,14,20,.7)'); g.fillStyle = sh2; g.fillRect(0, H - 260, W, 260);
  const name = clip.name.toUpperCase(); g.font = '800 44px "Big Shoulders Display","Arial Narrow",sans-serif'; g.textBaseline = 'middle'; const pw = Math.min(W - 60, g.measureText(name).width + 52), x0 = 30, y0 = H - 168;
  g.fillStyle = '#17408b'; g.beginPath(); g.roundRect ? g.roundRect(x0, y0, pw, 74, 7) : g.rect(x0, y0, pw, 74); g.fill(); g.strokeStyle = '#f3efe4'; g.lineWidth = 2.2; g.strokeRect(x0 + 6, y0 + 6, pw - 12, 62); g.fillStyle = '#f3efe4'; g.fillText(name, x0 + 26, y0 + 39, pw - 52);
  g.font = '22px "Share Tech Mono",ui-monospace,Menlo,monospace'; g.fillStyle = 'rgba(243,239,228,.94)'; g.fillText(MARQUE + ' · ' + SITE, x0 + 2, H - 52, W - 60);
  if ((clip.t += dt) >= clip.len) clipStop();
}
function clipStop() { if (!clip.on) return; clip.on = false; $('btn-clip').classList.remove('rec'); try { clip.rec.stop(); } catch (e) { console.error(e); } }
$('btn-clip').addEventListener('click', clipToggle);

/* ---- the way back to the page that presents the game, where the support link lives (only where that page exists: not in a copy of the game alone) */
if (/github\.io$/.test(location.hostname) || location.hostname === 'game.test') $('lnk-soutien').hidden = false;
/* ---- visits: a count without cookies, off until COMPTEUR holds the address of a GoatCounter site (https://<name>.goatcounter.com/count) */
const COMPTEUR = '';
if (/^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/.test(COMPTEUR)) { const s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = COMPTEUR; document.head.append(s); }

/* ---- a level being fetched: a real bar (the big levels weigh tens of megabytes) and the controls to read meanwhile */
const loadUi = { on: 0, which: '' };
const mo = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',');
function loadBegin(title) {
  loadUi.on++; loadUi.which = ''; $('ld-title').textContent = title; $('ld-fill').style.width = '0'; $('ld-bar').classList.add('busy'); $('ld-sub').textContent = 'Connexion…';
  const k = $('ld-keys'); k.textContent = ''; for (const n of $('keys').children) { if (k.children.length >= 12) break; k.append(n.cloneNode(true)); } $('loading').hidden = false;
}
function loadBytes(which, got, total) {
  if (!loadUi.on || (loadUi.which && loadUi.which !== which)) return; loadUi.which = which; const known = total > 0 && got <= total;
  $('ld-bar').classList.toggle('busy', !known); if (known) $('ld-fill').style.width = (got / total * 100).toFixed(1) + '%';
  $('ld-sub').textContent = known ? `${mo(got)} / ${mo(total)} Mo` : `${mo(got)} Mo reçus`;
}
function loadSay(text) { if (!loadUi.on) return; loadUi.which = ''; $('ld-bar').classList.add('busy'); $('ld-sub').textContent = text; }
function loadEnd() { loadUi.on = Math.max(0, loadUi.on - 1); if (!loadUi.on) $('loading').hidden = true; }

/* === 26-port.js === */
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

/* === 27-tram.js === */
/* ------------------------------------------------------------------ the tramways of Marseille
   Tracks, lines and stops as OpenStreetMap has them (levels/global/tram.json, built by tools/pipeline/tram/mktram.py): T1 Noailles – Les Caillols,
   T2 Arenc Le Silo – La Blancarde, T3 Gèze – La Gaye (with the 2026 extensions). Each direction of each line is one path along its own track.
   What is drawn: the rails and their bed, the contact wire and its poles, a platform and a shelter at every stop, and the trams themselves:
   (headways from the RTM timetable of winter 2026-27: T1 7 min 30, T2 and T3 5 min 30)
   seven-module sets, 42.5 m long, that follow the track module by module, slow down in the curves, stop at every station and ring when they leave.
   They run the whole lines, so they come and go at the edges of the map as the real ones would. Marseille global only.
   Units: the data is in metres in the axes of the first district; the scene is in metres / S. Heights come from the ground of whichever
   district is built under each stretch, so a stretch appears with its district and goes with it. */
const TRAM = { url: 'levels/global/tram.json', vmax: 11.5, acc: 0.95, brk: 1.15, dwell: 20, lay: 50, headway: { T1: 450, T2: 330, T3: 330 }, mods: [6.9, 5.4, 5.4, 5.4, 5.4, 5.4, 6.9], gap: 0.33, wid: 2.4, step: 2 };
const tram = { key: '', data: null, loading: false, failed: false, root: null, parts: [], seen: [], t: 0, lines: [], mid: null, cab: null, panto: null, mats: [], boxes: [], labels: new Map(), shared: null, n: 0 };
const _trm = new THREE.Matrix4(), _trq = new THREE.Quaternion(), _tre = new THREE.Euler(), _trp = new V3(), _trs = new V3(1, 1, 1), _tr0 = new THREE.Matrix4().makeScale(0, 0, 0);

function tramDistrict(x, z) {                                                // the built district under a point of the level, or -1
  const L = dist.list; if (!L) return city.col ? 0 : -1;
  for (let i = 0; i < L.length; i++) { if (i !== dist.cur && !L[i].state) continue; for (const r of districtRects(L[i], i)) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return i; }
  return -1;
}
function tramCol(i) { const L = dist.list; if (!L) return i === 0 && city.col ? [city.col, city.off] : null; return i === dist.cur ? (city.col ? [city.col, city.off] : null) : L[i] && L[i].state && L[i].state.col ? [L[i].state.col, L[i].state.off] : null; }
function tramResample(flat, S, step) {                                       // a polyline in metres -> points every `step` metres, in scene units, with their distance along it in metres
  const X = [], Z = [], D = []; let acc = 0, next = 0;
  for (let i = 0; i + 3 < flat.length; i += 2) { const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue;
    while (next <= acc + l) { const t = (next - acc) / l; X.push((ax + (bx - ax) * t) / S); Z.push((az + (bz - az) * t) / S); D.push(next); next += step; } acc += l; }
  const n = flat.length; if (!D.length || acc - D[D.length - 1] > 0.05) { X.push(flat[n - 2] / S); Z.push(flat[n - 1] / S); D.push(acc); }
  return { X: Float32Array.from(X), Z: Float32Array.from(Z), D: Float32Array.from(D), len: acc, n: X.length };
}
function tramHeights(P, i, on, skip) {                                       // fill (or forget) the heights of the points of a path that lie in district i; true when something changed
  const c = on ? tramCol(i) : null; let hit = false;
  for (let k = 0; k < P.n; k++) {
    if (P.own[k] === i) { P.Y[k] = NaN; P.own[k] = -1; hit = true; }
    if (!c || P.own[k] >= 0 || (skip && skip[k]) || tramDistrict(P.X[k], P.Z[k]) !== i) continue;
    P.Y[k] = c[0].groundAt(P.X[k] - c[1].x, P.Z[k] - c[1].z) + c[1].y; P.own[k] = i; hit = true;
  }
  return hit;
}
function tramSmooth(P) {                                                     // the track bed is graded: a running mean of the ground over 16 m, never under it by more than a hand
  const out = P.Ys || (P.Ys = new Float32Array(P.n)), w = 4;
  for (let k = 0; k < P.n; k++) { if (P.Y[k] !== P.Y[k]) { out[k] = NaN; continue; } let s = 0, c = 0; for (let j = Math.max(0, k - w); j <= Math.min(P.n - 1, k + w); j++) if (P.Y[j] === P.Y[j]) { s += P.Y[j]; c++; } out[k] = Math.max(s / c, P.Y[k] - 0.03); }
}

async function tramStart() {
  const T = tram; if (T.data || T.loading || T.failed) return; T.loading = true;
  try { const r = await fetch(TRAM.url); if (!r.ok) throw new Error(TRAM.url + ' : ' + r.status); T.data = await r.json(); } catch (e) { console.error(e); T.failed = true; } T.loading = false;
}
function tramTextures() {
  // one sheet per kind of module: left half the side (windows, doors), top right the roof, bottom right the end
  const sheet = (cab, lit) => { const c = newCanvas(1024, 512), x = c.getContext('2d'), W = 512, H = 512, wood = cab ? 0.56 : 1;
    x.fillStyle = lit ? '#000' : '#f2f1ed'; x.fillRect(0, 0, 1024, 512);
    if (!lit) { x.fillStyle = '#c88a50'; x.fillRect(0, 0, W * wood, H * 0.16); x.fillStyle = '#a66f3c'; for (let v = 0.012; v < 0.16; v += 0.026) x.fillRect(0, H * v, W * wood, 3);                  // the slatted wood that runs along the roof
      x.fillStyle = '#2b2f35'; x.fillRect(0, H * 0.91, W, H * 0.09); if (cab) { x.fillStyle = '#e9e8e3'; x.fillRect(W * wood, 0, W * (1 - wood), H * 0.16); } }
    x.fillStyle = lit ? '#ffdfae' : '#11161b'; x.fillRect(0, H * 0.16, W * (cab ? 0.9 : 1), H * 0.46);                                                    // one dark band of glass from end to end
    if (cab) { x.beginPath(); x.moveTo(W * 0.74, H * 0.1); x.lineTo(W, H * 0.13); x.lineTo(W, H * 0.66); x.lineTo(W * 0.74, H * 0.62); x.closePath(); x.fillStyle = lit ? '#2c2618' : '#0c1115'; x.fill(); }   // the windscreen wraps round the nose
    for (const dx of cab ? [0.34] : [0.27, 0.73]) { x.fillStyle = lit ? '#ffe9c4' : '#161d24'; x.fillRect(W * (dx - 0.1), H * 0.18, W * 0.2, H * 0.71); x.strokeStyle = lit ? '#000' : '#3a444d'; x.lineWidth = 3; x.strokeRect(W * (dx - 0.1), H * 0.18, W * 0.2, H * 0.71); x.fillStyle = lit ? '#000' : '#3a444d'; x.fillRect(W * dx - 1.5, H * 0.18, 3, H * 0.71); }
    if (!lit) { x.fillStyle = '#20262c'; x.fillRect(0, H * 0.16, 5, H * 0.75); if (!cab) x.fillRect(W - 5, H * 0.16, 5, H * 0.75); }
    // top right: the roof (wood along both edges, grey units between); bottom right: the end (bellows, or the cab's face)
    x.fillStyle = lit ? '#000' : '#c9cbcc'; x.fillRect(W, 0, W, 256); if (!lit) { x.fillStyle = '#c88a50'; x.fillRect(W, 0, cab ? W * 0.5 : W, 34); x.fillRect(W, 222, cab ? W * 0.5 : W, 34); x.fillStyle = '#8f9499'; x.fillRect(W + 60, 78, 250, 100); x.fillStyle = '#74797f'; x.fillRect(W + 90, 98, 190, 60); if (cab) { x.fillStyle = '#eceae5'; x.fillRect(W + 300, 0, 212, 256); } }
    x.fillStyle = lit ? '#000' : '#1c1f23'; x.fillRect(W, 256, W, 256);
    if (cab) { x.fillStyle = lit ? '#000' : '#eceae5'; x.fillRect(W, 256, W, 256); x.fillStyle = lit ? '#2a2418' : '#0c1115'; x.fillRect(W + 30, 256 + 44, W - 60, 118); x.fillStyle = lit ? '#e8ffe8' : '#cfd3d6'; x.beginPath(); x.arc(W + 256, 256 + 22, 13, 0, 7); x.fill();
      x.fillStyle = lit ? '#fff3c4' : '#f6f5f0'; for (const hx of [70, 110, 402, 442]) { x.beginPath(); x.arc(W + hx, 256 + 198, 11, 0, 7); x.fill(); } if (!lit) { x.fillStyle = '#2b2f35'; x.fillRect(W, 256 + 236, W, 20); } }
    const t = toTex(c, true, false); t.anisotropy = ANISO; return t; };
  const mat = (cab) => new THREE.MeshStandardMaterial({ map: sheet(cab, false), emissiveMap: sheet(cab, true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.42, metalness: 0.15 });
  return [mat(false), mat(true)];
}
function tramModule(len, cab, u) {                                           // a box whose faces read the sheet above; the cab narrows and leans back towards its nose, like a ship's stem
  const g = new THREE.BoxGeometry(len * u, 3.25 * u, TRAM.wid * u), uv = g.attributes.uv, p = g.attributes.position;
  const map = (f, u0, v0, u1, v1, flip) => { for (let k = 0; k < 4; k++) { const i = f * 4 + k, a = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + a * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); } };
  map(0, 0.5, 0, 1, 0.5); map(1, 0.5, cab ? 0.02 : 0, 1, cab ? 0.04 : 0.5); map(2, 0.5, 0.5, 1, 1); map(3, 0.5, 0.01, 0.52, 0.03); map(4, 0, 0, 0.5, 1); map(5, 0, 0, 0.5, 1, true);
  if (cab) for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) { p.setZ(i, p.getZ(i) * 0.74); if (p.getY(i) > 0) p.setX(i, p.getX(i) - 0.85 * u); else p.setX(i, p.getX(i) - 0.25 * u); }
  g.translate(0, (0.3 + 3.25 / 2) * u, 0); g.computeVertexNormals(); return g;
}
function tramBuild() {
  const T = tram, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.seen = []; T.parts = []; T.lines = [];
  // ---- every track of the map, as a path with heights
  T.ways = T.data.ways.filter((w) => !w.t).map((w) => { const P = tramResample(w.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); return P; });
  // ---- the lines: one path per direction, its speed limits, its stops, its trams
  for (const Ld of T.data.lines) {
    if (!Ld.p || Ld.p.length < 4) continue; const P = tramResample(Ld.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); P.ref = Ld.ref; P.colour = Ld.colour || '#888';
    P.tun = new Uint8Array(P.n); for (const [a, b] of Ld.tun || []) for (let k = 0; k < P.n; k++) if (P.D[k] >= a - 1 && P.D[k] <= b + 1) P.tun[k] = 1;
    P.v = new Float32Array(P.n).fill(TRAM.vmax);                                                                                  // what a curve allows (0.9 m/s² sideways), then what braking for the next curve allows
    for (let k = 3; k < P.n - 3; k++) { const a = Math.atan2(P.Z[k] - P.Z[k - 3], P.X[k] - P.X[k - 3]), b = Math.atan2(P.Z[k + 3] - P.Z[k], P.X[k + 3] - P.X[k]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; const R = d > 1e-4 ? 3 * TRAM.step / d : 1e9; P.v[k] = clamp(Math.sqrt(0.9 * R), 3.2, TRAM.vmax); }
    for (let k = P.n - 2; k >= 0; k--) P.v[k] = Math.min(P.v[k], Math.sqrt(P.v[k + 1] * P.v[k + 1] + 2 * TRAM.brk * 0.8 * TRAM.step));
    const tl = TRAM.mods.reduce((a, b) => a + b, 0) + TRAM.gap * (TRAM.mods.length - 1); P.Ys = new Float32Array(P.n).fill(NaN); P.stops = (Ld.stops || []).map(([n, s]) => ({ n, s: clamp(s, tl / 2 + 0.5, P.len - tl / 2 - 0.5) }));
    if (!P.stops.length || P.stops[P.stops.length - 1].s < P.len - 30) P.stops.push({ n: '', s: P.len - tl / 2 - 1, end: true }); else P.stops[P.stops.length - 1].end = true;
    const sp = (TRAM.headway[Ld.ref] || 330) * 4.0, n = Math.max(1, Math.round(P.len / sp)); P.cars = [];
    for (let i = 0; i < n; i++) { const s = (i + 0.5 + ((T.lines.length * 0.37) % 1) * 0.5) * P.len / n % P.len; P.cars.push({ s, v: 0, wait: 0, next: tramNext(P, s), vis: false, dist: 1e9 }); }
    T.lines.push(P);
  }
  // ---- the trams: every module of every set is one instance
  const [mm, cm] = tramTextures(), nc = T.lines.reduce((a, P) => a + P.cars.length, 0); T.mats = [mm, cm]; T.n = nc;
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _tr0); root.add(m); return m; };
  T.mid = inst(tramModule(TRAM.mods[1], false, u), mm, nc * (TRAM.mods.length - 2)); T.cab = inst(tramModule(TRAM.mods[0], true, u), cm, nc * 2);
  const pg = mergeGeometries([new THREE.BoxGeometry(1.6 * u, 0.12 * u, 1.5 * u).translate(0, 5.5 * u, 0), new THREE.BoxGeometry(1.9 * u, 0.06 * u, 0.06 * u).rotateZ(0.62).translate(-0.7 * u, 4.55 * u, 0), new THREE.BoxGeometry(1.9 * u, 0.06 * u, 0.06 * u).rotateZ(-0.62).translate(-0.7 * u, 4.55 * u + 0.0001, 0.3 * u), new THREE.BoxGeometry(1.8 * u, 0.3 * u, 1.3 * u).translate(0, 3.7 * u, 0)], false);
  T.panto = inst(pg, flat(0x2a2d31, 0.5, 0.6), nc);
  T.shared = { rail: flat(0x6f757b, 0.35, 0.85, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), bed: new THREE.MeshStandardMaterial({ color: 0xa9a59b, roughness: 0.95, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    wire: new THREE.LineBasicMaterial({ color: 0x23262a, transparent: true, opacity: 0.75 }), pole: flat(0x4b5258, 0.5, 0.6), slab: flat(0xc9c5bb, 0.9), glass: new THREE.MeshStandardMaterial({ color: 0x9fc0cf, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.38, depthWrite: false }), frame: flat(0x30353b, 0.5, 0.5) };
}
function tramLabel(name, colour) {
  const k = name + colour; if (tram.labels.has(k)) return tram.labels.get(k);
  const c = newCanvas(512, 96), x = c.getContext('2d'); x.fillStyle = '#12324f'; x.fillRect(0, 0, 512, 96); x.fillStyle = colour; x.fillRect(0, 0, 14, 96); x.fillStyle = '#f4f3ef'; x.textBaseline = 'middle'; x.font = '600 46px Barlow, "Helvetica Neue", Arial, sans-serif'; x.fillText(name, 30, 50, 470);
  const t = toTex(c, true, false); t.anisotropy = ANISO; const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.6 }); tram.labels.set(k, m); return m;
}
/* the fixed part of the network that lies in one district: built when its ground is there, dropped with it */
function tramDistrictBuild(i) {
  const T = tram, S = city.col.S, u = 1 / S, old = T.parts[i]; if (old) { for (const m of old.children) if (m.geometry) m.geometry.dispose(); T.root.remove(old); T.parts[i] = null; }
  const on = !!tramCol(i); for (const P of T.ways) tramHeights(P, i, on); for (const P of T.lines) if (tramHeights(P, i, on, P.tun)) tramSmooth(P);
  if (!on) return; const G_ = T.parts[i] = new THREE.Group(); T.root.add(G_);
  const rail = [], railI = [], bed = [], bedI = [], wire = [], poles = [], lift = 0.07 * u;
  const ribbon = (P, k, off0, off1, pos, idx, dy) => { const j = k + 1, tx = P.X[j] - P.X[k], tz = P.Z[j] - P.Z[k], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l, b = pos.length / 3;
    pos.push(P.X[k] + nx * off0, P.Ys[k] + dy, P.Z[k] + nz * off0, P.X[k] + nx * off1, P.Ys[k] + dy, P.Z[k] + nz * off1, P.X[j] + nx * off0, P.Ys[j] + dy, P.Z[j] + nz * off0, P.X[j] + nx * off1, P.Ys[j] + dy, P.Z[j] + nz * off1); idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
  for (const P of T.ways) { tramSmooth(P);
    for (let k = 0; k + 1 < P.n; k++) { if (P.own[k] !== i || P.own[k + 1] < 0) continue;
      ribbon(P, k, -1.3 * u, 1.3 * u, bed, bedI, lift); for (const s of [-1, 1]) ribbon(P, k, (s * 0.7175 - 0.035) * u, (s * 0.7175 + 0.035) * u, rail, railI, lift + 0.03 * u);
      wire.push(P.X[k], P.Ys[k] + 5.7 * u, P.Z[k], P.X[k + 1], P.Ys[k + 1] + 5.7 * u, P.Z[k + 1]);
    } }
  const seenPole = new Set();                                                                                                   // poles stand on the right of each direction of travel (the outer side of a double track); lines that share a track share its poles
  for (const P of T.lines) { let since = 1e9; for (let k = 0; k + 1 < P.n; k++) { if (P.own[k] !== i || P.tun[k] || P.Ys[k] !== P.Ys[k]) continue; if ((since += TRAM.step) < 38) continue;
    const tx = P.X[k + 1] - P.X[k], tz = P.Z[k + 1] - P.Z[k], l = Math.hypot(tx, tz) || 1, x = P.X[k] - tz / l * 2.25 * u, z = P.Z[k] + tx / l * 2.25 * u, cell = Math.round(x * S / 14) + ':' + Math.round(z * S / 14); if (seenPole.has(cell)) continue; seenPole.add(cell); since = 0; poles.push([x, P.Ys[k], z, Math.atan2(-tx, -tz)]); } }
  const mesh = (pos, idx, mat, shadow) => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.renderOrder = shadow; G_.add(m); };
  mesh(bed, bedI, T.shared.bed, 1); mesh(rail, railI, T.shared.rail, 2);
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); G_.add(new THREE.LineSegments(g, T.shared.wire)); }
  if (poles.length) { const pg = mergeGeometries([new THREE.CylinderGeometry(0.09 * u, 0.13 * u, 7 * u, 7).translate(0, 3.5 * u, 0), new THREE.BoxGeometry(2.6 * u, 0.09 * u, 0.09 * u).translate(-1.2 * u, 6.2 * u, 0), new THREE.BoxGeometry(0.05 * u, 0.5 * u, 0.05 * u).translate(-2.25 * u, 5.95 * u, 0)], false), m = new THREE.InstancedMesh(pg, T.shared.pole, poles.length);
    poles.forEach(([x, y, z, a], k) => { _trm.compose(_trp.set(x, y, z), _trq.setFromEuler(_tre.set(0, a, 0)), _trs); m.setMatrixAt(k, _trm); }); m.castShadow = true; G_.add(m); }
  // ---- stops: a platform on the right of each direction's track, a glass shelter, the name of the stop
  const slab = [], glass = [], frame = [], done = [];
  for (const P of T.lines) for (const st of P.stops) { if (!st.n) continue; const k = Math.min(P.n - 2, Math.round(st.s / TRAM.step)); if (P.own[k] !== i) continue;
    const x = P.X[k], z = P.Z[k], y = P.Ys[k]; if (done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 14 * u)) continue; done.push([x, z]);
    const k0 = Math.max(0, k - 4), k1 = Math.min(P.n - 1, k + 4), a = Math.atan2(-(P.Z[k1] - P.Z[k0]), P.X[k1] - P.X[k0]), put = (g) => { g.rotateY(a); g.translate(x, y, z); return g; };          // local +X along the track, +Z to its right
    slab.push(put(new THREE.BoxGeometry(36 * u, 0.3 * u, 2.7 * u).translate(0, 0.15 * u, 2.85 * u)));
    for (const sx of [-6, 6]) { glass.push(put(new THREE.BoxGeometry(5.2 * u, 2.1 * u, 0.04 * u).translate(sx * u, 1.5 * u, 3.95 * u))); frame.push(put(new THREE.BoxGeometry(5.8 * u, 0.1 * u, 1.9 * u).translate(sx * u, 2.75 * u, 3.3 * u)));
      for (const e of [-2.7, 2.7]) frame.push(put(new THREE.BoxGeometry(0.09 * u, 2.45 * u, 0.09 * u).translate((sx + e) * u, 1.52 * u, 3.98 * u))); }
    frame.push(put(new THREE.BoxGeometry(0.16 * u, 3.4 * u, 0.5 * u).translate(-15 * u, 2 * u, 3.6 * u)));
    for (const sx of [-6, 6]) for (const ry of [0, Math.PI]) { const lg = new THREE.PlaneGeometry(3.4 * u, 0.62 * u); lg.rotateY(ry); lg.translate(sx * u, 2.38 * u, (3.95 + (ry ? -0.035 : 0.035)) * u); const m = new THREE.Mesh(put(lg), tramLabel(st.n, P.colour)); G_.add(m); }
  }
  for (const [list, mat, cast] of [[slab, T.shared.slab, true], [glass, T.shared.glass, false], [frame, T.shared.frame, true]]) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = cast; m.receiveShadow = true; G_.add(m); for (const g of list) g.dispose(); }
}
function tramAt(P, s, out) {                                                 // the point of a path at distance s (metres); false where the track is not built or runs underground
  const f = clamp(s, 0, P.len - 0.01) / TRAM.step, k = Math.min(P.n - 2, Math.floor(f)), t = f - k, a = P.Ys[k], b = P.Ys[k + 1];
  if (a !== a || b !== b || P.tun[k]) return false; out.set(P.X[k] + (P.X[k + 1] - P.X[k]) * t, a + (b - a) * t, P.Z[k] + (P.Z[k + 1] - P.Z[k]) * t); return true;
}
const _ta2 = new V3(), _tb2 = new V3();
function tramNext(P, s) { const i = P.stops.findIndex((q) => q.s > s + 5); return i < 0 ? P.stops.length - 1 : i; }
function keepColliders(list) { if (list.length && !world.colliders.includes(list[0])) world.colliders.push(...list); }      // the walls of the districts are rebuilt from an empty list: put ours back
function dropColliders(list) { for (const c of list) { const i = world.colliders.indexOf(c); if (i >= 0) world.colliders.splice(i, 1); } list.length = 0; }
function tramLeave() {
  const T = tram; if (T.root) { disposeTree(T.root); scene.remove(T.root); } for (const m of T.labels.values()) { m.map.dispose(); m.dispose(); } T.labels.clear();
  dropColliders(T.boxes);
  T.root = null; T.parts = []; T.seen = []; T.lines = []; T.ways = []; T.mid = T.cab = T.panto = null; T.mats = [];
}
function updateTram(dt) {
  const T = tram, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; tramLeave(); } if (!key) return;
  if (!T.data) { tramStart(); return; } if (!T.root) tramBuild();
  // ---- the fixed network follows the districts that are built
  if ((T.t -= dt) <= 0) { T.t = 0.5; const n = dist.list ? dist.list.length : 1; for (let i = 0; i < n; i++) { const c = tramCol(i), id = c ? c[0] : null; if (T.seen[i] !== id) { T.seen[i] = id; tramDistrictBuild(i); break; } } }       // one district per pass: each costs a frame
  if (!T.lines.length) return;
  // ---- the trams
  const S = city.col.S, u = 1 / S, M = TRAM.mods, nm = M.length, total = M.reduce((a, b) => a + b, 0) + TRAM.gap * (nm - 1), night = amb.uni.uNight.value, cam = camera.position; let ci = 0, mi = 0, bi = 0;
  const step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu';
  for (const P of T.lines) for (const c of P.cars) {
    if (moving) {
      if (c.wait > 0) { c.wait -= step; if (c.wait <= 0) { if (c.end) { c.end = false; c.s = total / 2 + 1; c.v = 0; c.next = tramNext(P, c.s); } else if (c.vis && c.dist < 45) { const k = clamp(1 - c.dist / 45, 0, 1) * 0.16; blip(1245, 0.55, 'sine', k, 0, 0, 0.6); blip(1245, 0.7, 'sine', k, 0, 0.38, 0.6); } } }
      else { const st = P.stops[Math.min(c.next, P.stops.length - 1)], d = st.s - c.s, k = Math.min(P.n - 1, Math.round(c.s / TRAM.step)), want = Math.min(P.v[k], Math.sqrt(2 * TRAM.brk * 0.85 * Math.max(0, d - 0.25)));
        c.v += clamp(want - c.v, -TRAM.brk * 1.4 * step, TRAM.acc * step); c.s += c.v * step;
        if (d < 0.6 && c.v < 0.5) { c.v = 0; c.s = st.s; if (st.end) { c.wait = TRAM.lay; c.end = true; } else { c.wait = TRAM.dwell; c.next++; } } }
    }
    // each module sits on the track by its two ends: the set bends where the track bends
    let head = c.s + total / 2, ok = !c.end || c.wait > TRAM.lay - 8; const base = ci * (nm - 2), near = ok && tramAt(P, c.s, _ta2) && cam.distanceTo(_ta2) < 1400 * u;
    for (let m = 0; m < nm; m++) { const a = head, b = head - M[m]; head = b - TRAM.gap; const mesh = m === 0 || m === nm - 1 ? T.cab : T.mid, ix = m === 0 ? ci * 2 : m === nm - 1 ? ci * 2 + 1 : base + m - 1;
      if (!near || !tramAt(P, a, _ta2) || !tramAt(P, b, _tb2)) { mesh.setMatrixAt(ix, _tr0); if (m === 3) T.panto.setMatrixAt(ci, _tr0); continue; }
      const dx = _ta2.x - _tb2.x, dy = _ta2.y - _tb2.y, dz = _ta2.z - _tb2.z, yaw = Math.atan2(-dz, dx) + (m === nm - 1 ? Math.PI : 0), pitch = Math.atan2(dy, Math.hypot(dx, dz)) * (m === nm - 1 ? -1 : 1);
      _trp.set((_ta2.x + _tb2.x) / 2, (_ta2.y + _tb2.y) / 2 + 0.06 * u, (_ta2.z + _tb2.z) / 2); _trq.setFromEuler(_tre.set(0, yaw, pitch, 'YZX')); _trm.compose(_trp, _trq, _trs); mesh.setMatrixAt(ix, _trm); if (m === 3) T.panto.setMatrixAt(ci, _trm);
      if (bi < 28 && drone.pos.distanceTo(_trp) < 60 * u) { let bx = T.boxes[bi]; if (!bx) { bx = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(bx); } bi++;                       // what the drone can hit: the modules close to it
        const hx = (Math.abs(dx) + Math.abs(dz) * 0.4) / 2 + 0.3 * u, hz = (Math.abs(dz) + Math.abs(dx) * 0.4) / 2 + 0.3 * u; bx.min[0] = _trp.x - hx; bx.max[0] = _trp.x + hx; bx.min[2] = _trp.z - hz; bx.max[2] = _trp.z + hz; bx.min[1] = _trp.y; bx.max[1] = _trp.y + 3.7 * u; }
    }
    c.vis = near; c.dist = near && tramAt(P, c.s, _ta2) ? cam.distanceTo(_ta2) : 1e9; ci++; mi++;
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { const b = T.boxes[k]; b.min[1] = -9999; b.max[1] = -9998; }
  for (const m of [T.mid, T.cab, T.panto]) m.instanceMatrix.needsUpdate = true; for (const m of T.mats) m.emissiveIntensity = (night || 0) * 1.15;
}

/* === 28-bateaux.js === */
/* ------------------------------------------------------------------ the boats of the RTM: the Ferry Boat of the Vieux-Port and the shuttles to the islands and along the coast
   Routes as OpenStreetMap draws them (levels/global/bateaux.json, built by tools/pipeline/boat/mkbateaux.py). The Ferry Boat crosses the
   Vieux-Port from the town hall to the place aux Huiles, one boat going back and forth so that each quay sees a departure every twenty
   minutes (the RTM timetable of winter 2026-27). The Frioul - If boats and the two coastal shuttles (Pointe Rouge, l'Estaque: seasonal in
   reality) leave the quai de la Fraternité, keep to harbour speed until the forts, then go their way and sail off the map.
   Boats need no ground: they float at sea level wherever they are, in whichever district. Marseille global only. Sizes in metres times u. */
const BATEAU = { url: 'levels/global/bateaux.json', box: [-2750, -1800, 1900, 4450], port: [-393, 370], slow: 1150,                                   // box: where a boat is shown (the districts and a margin, metres); port: the Vieux-Port quay, round which boats go slowly
  fleet: [{ route: 'Ferry Boat', kind: 'ferry', n: 1, v: 1.15, vslow: 1.15, dwell: 330, turn: false }, { route: 159314289, kind: 'navette', n: 2, v: 5.2, vslow: 2.6, dwell: 240, turn: true },
    { route: 'Navette 1', kind: 'navette', n: 1, v: 5.4, vslow: 2.6, dwell: 300, turn: true }, { route: 'Navette 2', kind: 'navette', n: 1, v: 5.4, vslow: 2.6, dwell: 300, turn: true }] };
const boats = { key: '', data: null, loading: false, failed: false, root: null, list: [], boxes: [], t: 0 };
function boatModel(kind, u, M) {
  const g = new THREE.Group(), P = { white: [], blue: [], dark: [], win: [] }, ferry = kind === 'ferry', L = ferry ? 13.5 : 27, B = ferry ? 4.6 : 7.4, hb = B / 2;
  const box = (k, w, h, d, x, y, z) => P[k].push(new THREE.BoxGeometry(w * u, h * u, d * u).translate(x * u, (y + h / 2) * u, z * u));
  const band = (w, h, x, y, z) => { for (const s of [-1, 1]) { const pg = new THREE.PlaneGeometry(w * u, h * u), uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 4); if (s < 0) pg.rotateY(Math.PI); pg.translate(x * u, (y + h / 2) * u, s * (z + 0.03) * u); P.win.push(pg); } };
  const half = (x) => ferry ? hb * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (L / 2), 2.6)), 0.5) : x > L * 0.12 ? hb * Math.pow(Math.max(0, 1 - (x - L * 0.12) / (L * 0.38)), 0.6) : hb * 0.96, sh = new THREE.Shape(), out = [];
  for (let x = -L / 2; x <= L / 2 + 1e-6; x += L / 28) out.push([x, Math.max(0.05, half(x))]);
  out.forEach(([x, w], i) => (i ? sh.lineTo(x * u, w * u) : sh.moveTo(x * u, w * u))); for (let i = out.length - 1; i >= 0; i--) sh.lineTo(out[i][0] * u, -out[i][1] * u);
  const hull = (y0, y1, mat) => { const e = new THREE.ExtrudeGeometry(sh, { depth: (y1 - y0) * u, bevelEnabled: false }); e.rotateX(-Math.PI / 2); e.translate(0, y0 * u, 0); const m = new THREE.Mesh(e, mat); m.castShadow = m.receiveShadow = true; g.add(m); };
  if (ferry) { hull(-0.5, 0.35, M.blue); hull(0.35, 1.05, M.white); box('white', 6.6, 2.05, 3.3, 0, 1.05, 0); band(6.2, 1.0, 0, 1.75, 1.65); box('white', 10.4, 0.14, 4.2, 0, 3.15, 0); for (const x of [-4.8, 4.8]) for (const z of [-1.8, 1.8]) box('dark', 0.1, 2.1, 0.1, x, 1.05, z); box('blue', 10.4, 0.22, 0.06, 0, 2.93, 2.1); box('blue', 10.4, 0.22, 0.06, 0, 2.93, -2.1); }
  else { hull(-0.7, 0.5, M.blue); hull(0.5, 2.3, M.white); box('white', 16.5, 2.4, 6.3, -2.6, 2.3, 0); band(15.6, 1.1, -2.6, 3.1, 3.15); box('white', 9, 2.2, 5, -4.6, 4.7, 0); band(8.4, 1.05, -4.6, 5.4, 2.5);
    box('white', 4.2, 2.1, 4.4, 3.6, 4.7, 0); band(3.8, 1.0, 3.6, 5.5, 2.2); box('dark', 0.06, 1.0, 4.0, 5.72, 5.5, 0); box('blue', 16.5, 0.3, 0.06, -2.6, 2.45, 3.18); box('blue', 16.5, 0.3, 0.06, -2.6, 2.45, -3.18);
    box('white', 0.14, 3.4, 0.14, 2.4, 6.8, 0); box('white', 0.1, 0.1, 2.6, 2.4, 9.2, 0); box('dark', 8.6, 0.1, 4.8, -4.6, 6.9, 0); }
  for (const k in P) if (P[k].length) { const m = new THREE.Mesh(mergeGeometries(P[k], false), M[k]); m.castShadow = k !== 'win'; m.receiveShadow = true; g.add(m); for (const q of P[k]) q.dispose(); }
  const wk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0), M.wake); wk.position.set(-L * 0.42 * u, 0.06 * u, 0); wk.renderOrder = 3; g.add(wk); g.userData = { wake: wk, L, B, H: ferry ? 3.3 : 7 };
  return g;
}
function boatsBuild() {
  const T = boats, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.list = [];
  const wc = newCanvas(64, 256), wx = wc.getContext('2d'), gr = wx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.75)'); wx.fillStyle = gr; wx.beginPath(); wx.moveTo(32, 256); wx.lineTo(0, 0); wx.lineTo(64, 0); wx.closePath(); wx.fill();
  const wt = toTex(wc, true, false); wt.center.set(0.5, 0.5); wt.rotation = -Math.PI / 2;
  const bc = newCanvas(128, 32), bx = bc.getContext('2d'); bx.fillStyle = '#f2f1ed'; bx.fillRect(0, 0, 128, 32); bx.fillStyle = '#17212a'; for (let i = 0; i < 4; i++) bx.fillRect(i * 32 + 3, 4, 26, 24); const bt = toTex(bc, true, true);
  const M = T.mats = { white: flat(0xf3f2ee, 0.5), blue: flat(0x1d5fa8, 0.5, 0.1), dark: flat(0x20262c, 0.5, 0.3), win: new THREE.MeshStandardMaterial({ map: bt, roughness: 0.3, metalness: 0.2, emissive: 0xffe2b0, emissiveIntensity: 0 }), wake: new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.6, depthWrite: false }) };
  for (const F of BATEAU.fleet) { const R = T.data.routes.find((r) => r.id === F.route || r.name === F.route); if (!R) continue; const P = tramResample(R.p, S, 5);
    const a = Math.hypot(R.p[0] - BATEAU.port[0], R.p[1] - BATEAU.port[1]), n = R.p.length, b = Math.hypot(R.p[n - 2] - BATEAU.port[0], R.p[n - 1] - BATEAU.port[1]); P.home = a < b ? 0 : P.len;      // the end at the Vieux-Port
    for (let i = 0; i < F.n; i++) { const g = boatModel(F.kind, u, M); root.add(g); g.visible = false; T.list.push({ F, P, g, s: F.n > 1 ? (i ? P.len : 0) : P.home, dir: F.n > 1 && i ? -1 : P.home ? -1 : 1, v: 0, wait: 20 + i * 400 + T.list.length * 35, yaw: null, ph: Math.random() * 6 }); }
  }
}
function boatsLeave() { const T = boats; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.list = []; }
function updateBateaux(dt) {
  const T = boats, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; boatsLeave(); } if (!key) return;
  if (!T.data) { if (!T.loading && !T.failed) { T.loading = true; fetch(BATEAU.url).then((r) => { if (!r.ok) throw new Error(BATEAU.url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); } return; }
  if (!T.root) boatsBuild();
  const S = city.col.S, u = 1 / S, sea = (0.4 - city.data.head.alt0) / S + city.off.y, moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', step = Math.min(dt, 0.1), night = amb.uni.uNight.value || 0, cam = camera.position, Bx = BATEAU.box; let bi = 0;
  T.t += step; T.mats.win.emissiveIntensity = night * 0.9;
  for (const b of T.list) { const P = b.P, F = b.F;
    if (moving) { if (b.wait > 0) b.wait -= step; else { const end = b.dir > 0 ? P.len : 0, d = Math.abs(end - b.s), k = clamp(Math.round(b.s / 5), 0, P.n - 1), near = Math.hypot(P.X[k] * S - BATEAU.port[0], P.Z[k] * S - BATEAU.port[1]) < BATEAU.slow;
        const want = Math.min(near ? F.vslow : F.v, Math.sqrt(2 * 0.25 * Math.max(0, d - 0.2)) + 0.05); b.v += clamp(want - b.v, -0.5 * step, 0.3 * step); b.s += b.dir * b.v * step;
        if (d < 0.6) { b.s = end; b.v = 0; b.wait = F.dwell; b.dir = -b.dir; } } }
    const f = clamp(b.s, 0, P.len - 0.01) / 5, k = Math.min(P.n - 2, Math.floor(f)), t = f - k, x = P.X[k] + (P.X[k + 1] - P.X[k]) * t, z = P.Z[k] + (P.Z[k + 1] - P.Z[k]) * t, mx = x * S, mz = z * S;
    const show = mx > Bx[0] && mx < Bx[2] && mz > Bx[1] && mz < Bx[3] && Math.hypot(cam.x - x, cam.z - z) < 900; b.g.visible = show; if (!show) continue;
    const k0 = Math.max(0, k - 2), k1 = Math.min(P.n - 1, k + 3), head = Math.atan2(-(P.Z[k1] - P.Z[k0]), P.X[k1] - P.X[k0]) + (b.dir < 0 && F.turn ? Math.PI : 0); if (b.yaw === null) b.yaw = head;
    let dy = head - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, step * (b.v > 0.3 ? 1.2 : 0.09));                                      // under way she follows her route; at the quay she swings round slowly for the trip back
    b.g.position.set(x, sea + Math.sin(T.t * 0.9 + b.ph) * 0.05 * u, z); b.g.rotation.set(Math.sin(T.t * 0.7 + b.ph) * 0.018, b.yaw, Math.sin(T.t * 1.1 + b.ph) * 0.01);
    const D = b.g.userData, wk = D.wake, wl = clamp(b.v / F.v, 0, 1); wk.visible = wl > 0.05; wk.scale.set((4 + wl * D.L * 2.2) * u, 1, (D.B * (0.9 + wl * 1.4)) * u); T.mats.wake.opacity = 0.4;
    if (drone.pos.distanceTo(b.g.position) < 80 * u && bi < 6) { let c = T.boxes[bi]; if (!c) { c = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(c); } bi++;
      { const d = drone, top = c.max[1], on = b.box === c && game.state === 'play' && d.state === 'fly' && (d.grounded || d.landed) && d.pos.x > c.min[0] && d.pos.x < c.max[0] && d.pos.z > c.min[2] && d.pos.z < c.max[2] && Math.abs(d.pos.y - top - craftR()) < 0.1;      // a craft set down on the roof goes with the boat
        if (on) { d.pos.x += x - b.px; d.pos.z += z - b.pz; if (!b.ridden) { b.ridden = true; toast(F.kind === 'ferry' ? 'Posé sur le Ferry Boat : la traversée est offerte' : 'Posé sur la navette : en route pour le large'); if (freeOn()) trottScore(200, F.kind === 'ferry' ? 'Posé sur le Ferry Boat' : 'Posé sur la navette'); } } else if (b.ridden && !(d.pos.x > c.min[0] && d.pos.x < c.max[0] && d.pos.z > c.min[2] && d.pos.z < c.max[2])) b.ridden = false;
        b.box = c; b.px = x; b.pz = z; }
      const cs = Math.abs(Math.cos(b.yaw)), sn = Math.abs(Math.sin(b.yaw)), hx = (cs * D.L * 0.46 + sn * D.B * 0.5) / 2 * u, hz = (sn * D.L * 0.46 + cs * D.B * 0.5) / 2 * u; c.min[0] = x - hx; c.max[0] = x + hx; c.min[2] = z - hz; c.max[2] = z + hz; c.min[1] = sea - 1 * u; c.max[1] = sea + D.H * u; }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
}

/* === 29-lampes.js === */
/* ------------------------------------------------------------------ the street lighting of Marseille, light by light
   The city publishes where each of its light points stands and what carries it (« Marseille - Eclairage 2023 », Licence Ouverte 2.0;
   levels/global/lampes.json, built by tools/pipeline/lampes/mklampes.py): 19 000 of them on the map. A mast on the avenues, a bracket on
   the façades of the old streets, a wooden or concrete pole in the outer districts. Three more kinds have no post and only glow:
   9 a light set in the ground (a small glow at the level of the paving), 7 a floodlight of a monument fixed on its front (a small glow
   6 m up the wall), 8 a lantern hung on a cable over the street (a lamp's glow 7.5 m up). Until 2 December 2026 the three were one
   kind, drawn as a lamp's 4.4 m halo half a metre above the ground: 2 900 balls of light lying on the pavements, 44 of them round
   the Hôtel de Ville, which the owner saw as a bug. Every district draws its own, three instanced meshes and two clouds of glows that
   come up with the night.
   The lamp turns towards the nearest street. Marseille global only (its districts then leave out the lamp posts they used to invent). */
const LAMPES = { url: 'levels/global/lampes.json', h: [8.2, 5.6, 7.6] };                                          // height of the lantern by kind (m)
const lampes = { key: '', data: null, loading: false, failed: false, root: null, parts: [], seen: [], t: 0, mats: null, near: [], boxes: [], scan: 0 };
function lampesGeos(u) {
  const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const B = (w, h, d, x, y, z, hex) => col(new THREE.BoxGeometry(w * u, h * u, d * u).translate(x * u, y * u, z * u), hex), C = (r0, r1, h, hex) => col(new THREE.CylinderGeometry(r0 * u, r1 * u, h * u, 5, 1, true).translate(0, h / 2 * u, 0), hex);
  // local +Z looks at the street; the lantern hangs over it
  const mast = mergeGeometries([C(0.07, 0.11, 8, 0x1f2a24), B(0.07, 0.07, 1.5, 0, 8, 0.7, 0x1f2a24), B(0.34, 0.2, 0.62, 0, 7.92, 1.5, 0xf2ead2)], false);
  const wall = mergeGeometries([B(0.06, 0.06, 0.9, 0, 5.75, 0.45, 0x23272b), B(0.05, 0.4, 0.05, 0, 5.55, 0.02, 0x23272b), B(0.3, 0.34, 0.3, 0, 5.5, 0.95, 0xf2ead2), B(0.36, 0.05, 0.36, 0, 5.7, 0.95, 0x23272b)], false);
  const pole = mergeGeometries([C(0.1, 0.14, 8, 0x6b5a48), B(0.06, 0.06, 1.3, 0, 7.5, 0.6, 0x4a4f54), B(0.3, 0.16, 0.6, 0, 7.42, 1.3, 0xe9e4d2)], false);
  return [mast, wall, pole];
}
function lampesBuildDistrict(i) {
  const T = lampes, S = city.col.S, u = 1 / S, old = T.parts[i]; if (old) { old.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); T.root.remove(old); T.parts[i] = null; }
  const c = tramCol(i); if (!c) return; const [col, off] = c, L = dist.list, D = !L || i === dist.cur ? city.data : L[i].state.data, sea = (0.4 - D.head.alt0) / S + off.y, P = T.data.p, G_ = T.parts[i] = new THREE.Group(); T.root.add(G_);
  // the streets of the district, in a grid, to turn each lamp towards the nearest one
  const cell = 40 / S, grid = new Map(), key = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
  for (const r of D.head.roads || []) for (let k = 0; k + 1 < r.pts.length; k++) { const a = r.pts[k], b = r.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell)); for (let s = 0; s <= n; s++) { const q = key(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n); let l = grid.get(q); if (!l) grid.set(q, l = []); if (l[l.length - 2] !== a || l[l.length - 1] !== b) l.push(a, b); } }
  const toward = (x, z) => { let best = 1e9, dx = 0, dz = 0; const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) { const l = grid.get(gx + ':' + gz); if (!l) continue; for (let q = 0; q < l.length; q += 2) { const a = l[q], b = l[q + 1], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-9, t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l2, 0, 1), px = a[0] + ex * t - x, pz = a[1] + ez * t - z, d = px * px + pz * pz; if (d < best && d > 1e-6) { best = d; dx = px; dz = pz; } } }
    return best < 1e8 ? Math.atan2(dx, dz) : (x * 12.9898 + z * 78.233) % 6.283; };
  const lists = new Map(), CH = 420 / S, glow = [], low = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new V3(), one = new V3(1, 1, 1), keep = [];
  for (let k = 0; k < P.length; k += 3) { const x = P[k] / 10 / S, z = P[k + 1] / 10 / S, kind = P[k + 2]; if (tramDistrict(x, z) !== i) continue; const lx = x - off.x, lz = z - off.z, y = col.groundAt(lx, lz) + off.y; if (y < sea + 0.3 * u) continue;      // not in the water: the lights of the road tunnels are in the data too
    if (kind === 9) { low.push(x, y + 0.12 * u, z); continue; } if (kind === 7) { low.push(x, y + 6 * u, z); continue; } if (kind === 8) { glow.push(x, y + 7.5 * u, z); continue; } if (LITE && kind === 1) { glow.push(x, y + LAMPES.h[1] * u, z); continue; }
    const yaw = toward(lx, lz), h = LAMPES.h[kind], r = kind === 1 ? 0.95 : 1.45; { const ck = kind + ':' + Math.floor(x / CH) + ':' + Math.floor(z / CH); let l = lists.get(ck); if (!l) lists.set(ck, l = []); l.push([x, y, z, yaw]); } glow.push(x + Math.sin(yaw) * r * u, y + (h - 0.25) * u, z + Math.cos(yaw) * r * u); if (kind !== 1) keep.push(x, y, z); }
  const count = [0, 0, 0];                                                                                                     // one mesh per kind and per square of 420 m: only the squares round the camera are drawn
  lists.forEach((Lk, ck) => { const [kind, cx, cz] = ck.split(':').map(Number), m = new THREE.InstancedMesh(T.geos[kind], T.mats.post, Lk.length); count[kind] += Lk.length; Lk.forEach(([x, y, z, yaw], n) => { m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(0, yaw, 0)), one); m.setMatrixAt(n, m4); }); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.userData.c = [(cx + 0.5) * CH, (cz + 0.5) * CH]; m.visible = false; G_.add(m); });
  if (glow.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3)); const pts = new THREE.Points(g, T.mats.glow); pts.frustumCulled = false; pts.renderOrder = 4; G_.add(pts); }
  if (low.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(low, 3)); const pts = new THREE.Points(g, T.mats.low); pts.frustumCulled = false; pts.renderOrder = 4; G_.add(pts); }
  G_.userData = { posts: Float32Array.from(keep), n: count, glow: glow.length / 3, low: low.length / 3 };
}
function lampesLeave() { const T = lampes; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.parts = []; T.seen = []; }
function updateLampes(dt) {
  const T = lampes, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; lampesLeave(); } if (!key) return;
  if (!T.data) { if (!T.loading && !T.failed) { T.loading = true; fetch(LAMPES.url).then((r) => { if (!r.ok) throw new Error(LAMPES.url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); } return; }
  const S = city.col.S, u = 1 / S;
  if (!T.root) { T.root = new THREE.Group(); scene.add(T.root); T.geos = T.geos || lampesGeos(u);
    const gc = newCanvas(64, 64), gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,205,130,0.55)'); gr.addColorStop(1, 'rgba(255,180,90,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    T.mats = { post: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, emissive: 0xffc878, emissiveIntensity: 0 }), glow: new THREE.PointsMaterial({ map: toTex(gc, true, false), size: 4.4 * u, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 }) };
    T.mats.low = new THREE.PointsMaterial({ map: T.mats.glow.map, size: 0.9 * u, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b4 });      // the lights in the ground and the floodlights: a fifth of a lamp's halo, and nothing at all from far
    T.mats.glow.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n\tgl_PointSize = max(gl_PointSize, 3.0);'); }; }      // from high up a lamp is still a point of light, never less than three pixels
  if ((T.t -= dt) <= 0) { T.t = 0.6; const n = dist.list ? dist.list.length : 1; for (let i = 0; i < n; i++) { const c = tramCol(i), id = c ? c[0] : null; if (T.seen[i] !== id) { T.seen[i] = id; lampesBuildDistrict(i); break; } } }
  const night = amb.uni.uNight.value || 0; T.mats.glow.opacity = night * 0.95; T.mats.glow.visible = night > 0.03; T.mats.low.opacity = night * 0.8; T.mats.low.visible = night > 0.03; T.mats.post.emissiveIntensity = night * 0.25;
  // what the drone can hit: the posts within a few metres of it
  if ((T.scan -= dt) <= 0) { T.scan = 0.25; const p = drone.pos, R = 14 * u, cam = camera.position, far = 800 * u; let bi = 0;
    for (const G_ of T.parts) if (G_) for (const m of G_.children) if (m.userData.c) m.visible = Math.hypot(m.userData.c[0] - cam.x, m.userData.c[1] - cam.z) < far;
    for (const G_ of T.parts) { if (!G_ || !G_.userData.posts) continue; const A = G_.userData.posts; for (let k = 0; k < A.length && bi < 10; k += 3) { const dx = A[k] - p.x, dz = A[k + 2] - p.z; if (dx > R || dx < -R || dz > R || dz < -R) continue;
      let c = T.boxes[bi]; if (!c) { c = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(c); } bi++; const r = 0.12 * u; c.min[0] = A[k] - r; c.max[0] = A[k] + r; c.min[2] = A[k + 2] - r; c.max[2] = A[k + 2] + r; c.min[1] = A[k + 1]; c.max[1] = A[k + 1] + 8 * u; } }
    keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; } }
}

/* === 30-bus.js === */
/* ------------------------------------------------------------------ the buses of the RTM
   Forty lines cross the map. Their routes, stops and weekday daytime headways come from the timetable feed the Métropole publishes
   (GTFS, transport.data.gouv.fr; levels/global/bus.json, built by tools/pipeline/bus/mkbus.py): for each line and direction, the stretch
   of the route that lies on the map. A bus enters at one end, keeps to the right of the route's line, slows in the bends, stops twelve
   seconds at each stop and leaves at the other end; the next one follows a headway later. Standard 12 m buses in the orange livery of
   the network. They share the path machinery of the trams (27-tram.js). Marseille global only. */
const BUS = { url: 'levels/global/bus.json', vmax: 10.5, acc: 1.0, brk: 1.3, dwell: 12, L: 12, W: 2.55, H: 3.05, side: 1.7 };
const bus = { key: '', data: null, loading: false, failed: false, root: null, lines: [], mesh: null, mat: null, seen: [], t: 0, boxes: [], n: 0 };
function busMaterial() {
  const sheet = (lit) => { const c = newCanvas(1024, 512), x = c.getContext('2d'), W = 512, H = 512, O = '#f0641e';
    x.fillStyle = lit ? '#000' : O; x.fillRect(0, 0, 1024, 512);
    if (!lit) { x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, W, H * 0.07);                                                                                    // the white edge of the roof
      x.fillStyle = '#f4f2ec'; x.beginPath(); x.moveTo(W * 0.74, H * 0.9); x.lineTo(W * 0.80, H * 0.58); x.lineTo(W * 0.835, H * 0.58); x.lineTo(W * 0.775, H * 0.9); x.fill();      // the white and yellow strokes behind the front wheel
      x.fillStyle = '#f7c21a'; x.beginPath(); x.moveTo(W * 0.785, H * 0.9); x.lineTo(W * 0.845, H * 0.58); x.lineTo(W * 0.865, H * 0.58); x.lineTo(W * 0.805, H * 0.9); x.fill();
      x.fillStyle = '#f4f2ec'; x.fillRect(0, H * 0.6, W * 0.2, H * 0.3); x.fillStyle = O; for (const v of [0.66, 0.74, 0.82]) x.fillRect(0, H * v, W * 0.2, H * 0.03);                 // the white tail with its orange lines
      x.fillStyle = '#23272c'; x.fillRect(0, H * 0.9, W, H * 0.1); for (const u of [0.22, 0.78]) { x.fillStyle = '#15171a'; x.beginPath(); x.arc(W * u, H * 0.89, H * 0.105, 0, 7); x.fill(); x.fillStyle = '#8b9096'; x.beginPath(); x.arc(W * u, H * 0.89, H * 0.045, 0, 7); x.fill(); } }
    x.fillStyle = lit ? '#ffe6bd' : '#141b21'; x.fillRect(W * 0.03, H * 0.13, W * 0.945, H * 0.4);                                                         // the glass
    for (const u of [0.1, 0.5, 0.9]) { x.fillStyle = lit ? '#fff0d2' : '#182027'; x.fillRect(W * (u - 0.055), H * 0.13, W * 0.11, H * 0.74); if (!lit) { x.strokeStyle = '#2f3840'; x.lineWidth = 3; x.strokeRect(W * (u - 0.055), H * 0.13, W * 0.11, H * 0.74); x.fillStyle = '#2f3840'; x.fillRect(W * u - 1.5, H * 0.13, 3, H * 0.74); } }
    if (!lit) { x.fillStyle = '#2a3138'; for (const u of [0.29, 0.4, 0.62, 0.73]) x.fillRect(W * u, H * 0.13, 4, H * 0.4); }
    // top right: the roof; bottom right: the face (left) and the back (right)
    x.fillStyle = lit ? '#000' : '#f1efe9'; x.fillRect(W, 0, W, 256); if (!lit) { x.fillStyle = '#c9ccce'; x.fillRect(W + 90, 70, 150, 116); x.fillRect(W + 300, 86, 120, 84); }
    const fx = W, bx = W + 256, y0 = 256;
    x.fillStyle = lit ? '#000' : O; x.fillRect(fx, y0, 512, 256);
    x.fillStyle = lit ? '#2b2518' : '#10161b'; x.fillRect(fx + 10, y0 + 34, 236, 128); x.fillStyle = lit ? '#ffb53a' : '#2a2110'; x.fillRect(fx + 22, y0 + 8, 212, 24); if (!lit) { x.fillStyle = '#ffb53a'; x.font = '700 20px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MARSEILLE', fx + 128, y0 + 21); }
    x.fillStyle = lit ? '#fff6d8' : '#f3f1ea'; for (const hx of [30, 226]) { x.beginPath(); x.arc(fx + hx, y0 + 196, 15, 0, 7); x.fill(); } if (!lit) { x.fillStyle = '#23272c'; x.fillRect(fx, y0 + 232, 256, 24); }
    x.fillStyle = lit ? '#231d12' : '#10161b'; x.fillRect(bx + 18, y0 + 26, 220, 96); x.fillStyle = lit ? '#ff3a2a' : '#8a1c14'; for (const hx of [14, 226]) x.fillRect(bx + hx, y0 + 140, 16, 60); if (!lit) { x.fillStyle = '#23272c'; x.fillRect(bx, y0 + 232, 256, 24); }
    const t = toTex(c, true, false); t.anisotropy = ANISO; return t; };
  return new THREE.MeshStandardMaterial({ map: sheet(false), emissiveMap: sheet(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4, metalness: 0.15 });
}
function busGeo(u) {
  const g = new THREE.BoxGeometry(BUS.L * u, BUS.H * u, BUS.W * u), uv = g.attributes.uv, p = g.attributes.position;
  const map = (f, u0, v0, u1, v1, flip) => { for (let k = 0; k < 4; k++) { const i = f * 4 + k, a = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + a * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); } };
  map(0, 0.5, 0, 0.75, 0.5); map(1, 0.75, 0, 1, 0.5); map(2, 0.5, 0.5, 1, 1); map(3, 0.5, 0.01, 0.52, 0.03); map(4, 0, 0, 0.5, 1); map(5, 0, 0, 0.5, 1, true);
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0 && p.getY(i) > 0) p.setX(i, p.getX(i) - 0.35 * u);                                                  // the windscreen leans back a little
  g.translate(0, (0.28 + BUS.H / 2) * u, 0); g.computeVertexNormals(); return g;
}
function busBuild() {
  const T = bus, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.lines = []; T.seen = []; let n = 0;
  for (const Ld of T.data.lines) { if (!Ld.p || Ld.p.length < 4) continue; const P = tramResample(Ld.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.Ys = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); P.tun = new Uint8Array(P.n); P.ref = Ld.ref;
    P.v = new Float32Array(P.n).fill(BUS.vmax); for (let k = 3; k < P.n - 3; k++) { const a = Math.atan2(P.Z[k] - P.Z[k - 3], P.X[k] - P.X[k - 3]), b = Math.atan2(P.Z[k + 3] - P.Z[k], P.X[k + 3] - P.X[k]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; P.v[k] = clamp(Math.sqrt(1.4 * (d > 1e-4 ? 3 * TRAM.step / d : 1e9)), 2.8, BUS.vmax); }
    for (let k = P.n - 2; k >= 0; k--) P.v[k] = Math.min(P.v[k], Math.sqrt(P.v[k + 1] * P.v[k + 1] + 2 * BUS.brk * 0.8 * TRAM.step));
    P.stops = (Ld.stops || []).filter((s) => s > 12 && s < P.len - 12); P.head = Ld.headway || 600; const sp = P.head * 4.2, nb = Math.max(1, Math.round(P.len / sp)); P.cars = []; P.gap = Math.max(25, P.head * nb - P.len / 4.2);      // the wait off the map that keeps one bus per headway
    for (let i = 0; i < nb; i++) { const s = ((i + ((T.lines.length * 0.61) % 1)) / nb) * P.len; const nx = P.stops.findIndex((q) => q > s + 4); P.cars.push({ s, v: 0, wait: 0, next: nx < 0 ? P.stops.length : nx, away: false, ix: n++ }); }
    T.lines.push(P); }
  T.n = n; T.mat = busMaterial(); T.mesh = new THREE.InstancedMesh(busGeo(u), T.mat, n); T.mesh.frustumCulled = false; T.mesh.castShadow = true; T.mesh.receiveShadow = true; for (let i = 0; i < n; i++) T.mesh.setMatrixAt(i, _tr0); root.add(T.mesh);
}
function busLeave() { const T = bus; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.lines = []; T.mesh = null; T.seen = []; }
function updateBus(dt) {
  const T = bus, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col && !LITE, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; busLeave(); } if (!key) return;
  if (!T.data) { if (!T.loading && !T.failed) { T.loading = true; fetch(BUS.url).then((r) => { if (!r.ok) throw new Error(BUS.url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); } return; }
  if (!T.root) busBuild();
  if ((T.t -= dt) <= 0) { T.t = 0.7; const n = dist.list ? dist.list.length : 1; for (let i = 0; i < n; i++) { const c = tramCol(i), id = c ? c[0] : null; if (T.seen[i] !== id) { T.seen[i] = id; for (const P of T.lines) if (tramHeights(P, i, !!c)) tramSmooth(P); break; } } }
  const S = city.col.S, u = 1 / S, step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', cam = camera.position, hl = BUS.L / 2 - 0.4; let bi = 0;
  for (const P of T.lines) for (const c of P.cars) {
    if (moving) { if (c.wait > 0) { c.wait -= step; if (c.wait <= 0 && c.away) { c.away = false; c.s = hl + 1; c.v = BUS.vmax * 0.6; c.next = 0; } }
      else { const end = c.next >= P.stops.length, tgt = end ? P.len - hl - 1 : P.stops[c.next], d = tgt - c.s, k = Math.min(P.n - 1, Math.round(c.s / TRAM.step)), want = end ? P.v[k] : Math.min(P.v[k], Math.sqrt(2 * BUS.brk * 0.85 * Math.max(0, d - 0.25)));
        c.v += clamp(want - c.v, -BUS.brk * 1.4 * step, BUS.acc * step); c.s += c.v * step;
        if (end ? d < 1 : (d < 0.6 && c.v < 0.5)) { if (end) { c.away = true; c.wait = P.gap; c.v = 0; } else { c.v = 0; c.s = tgt; c.wait = BUS.dwell; c.next++; } } } }
    if (c.away || !tramAt(P, c.s + hl, _ta2) || !tramAt(P, c.s - hl, _tb2)) { T.mesh.setMatrixAt(c.ix, _tr0); continue; }
    const dx = _ta2.x - _tb2.x, dy = _ta2.y - _tb2.y, dz = _ta2.z - _tb2.z, l = Math.hypot(dx, dz) || 1; _trp.set((_ta2.x + _tb2.x) / 2 - dz / l * BUS.side * u, (_ta2.y + _tb2.y) / 2 + 0.03 * u, (_ta2.z + _tb2.z) / 2 + dx / l * BUS.side * u);
    if (cam.distanceTo(_trp) > 1300 * u) { T.mesh.setMatrixAt(c.ix, _tr0); continue; }
    _trq.setFromEuler(_tre.set(0, Math.atan2(-dz, dx), Math.atan2(dy, l), 'YZX')); _trm.compose(_trp, _trq, _trs); T.mesh.setMatrixAt(c.ix, _trm);
    if (bi < 6 && drone.pos.distanceTo(_trp) < 50 * u) { let b = T.boxes[bi]; if (!b) { b = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(b); } bi++; const hx = (Math.abs(dx) + Math.abs(dz) * 0.25) / 2 + 0.3 * u, hz = (Math.abs(dz) + Math.abs(dx) * 0.25) / 2 + 0.3 * u; b.min[0] = _trp.x - hx; b.max[0] = _trp.x + hx; b.min[2] = _trp.z - hz; b.max[2] = _trp.z + hz; b.min[1] = _trp.y; b.max[1] = _trp.y + 3.4 * u; }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
  T.mesh.instanceMatrix.needsUpdate = true; T.mat.emissiveIntensity = (amb.uni.uNight.value || 0) * 1.1;
}

/* === 31-trafic.js === */
/* ------------------------------------------------------------------ cars in traffic
   Most of the cars that used to sit along the kerbs of Marseille global now drive. A pool of cars lives on the street network of the
   active district, round the camera: each follows its street on the right, slows for the junction at its end, takes one of the streets
   that meet there (it only turns back in a dead end), and is moved somewhere else out of sight once the camera has left it far behind.
   The network is the district's own (BD TOPO sections end at junctions, so their ends are the nodes); it carries no one-way data, so
   every street runs both ways here. Same body, glasshouse and wheels as the parked cars, until real models replace both. */
const TRAFIC = { n: LITE ? 40 : 150, near: 520, far: 720, lane: 1.5 };
const trafic = { key: '', col: null, g: null, body: null, cabin: null, wheel: null, roads: [], nodes: null, cars: [], boxes: [] };
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(), _fp = new V3(), _fs = new V3(1, 1, 1), _fc = new THREE.Color(), _tOpt = [];
function traficNet() {                                                       // the streets of the active district as a graph (scene units, district axes)
  const T = trafic, S = city.col.S, snap = 3 / S, key = (p) => Math.round(p[0] / snap) + ':' + Math.round(p[1] / snap); T.roads = []; T.nodes = new Map();
  for (const r of city.data.head.roads || []) { if (!(r.w >= 5.5) || r.pts.length < 2) continue; const cum = [0]; for (let k = 1; k < r.pts.length; k++) cum.push(cum[k - 1] + Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]));
    const len = cum[cum.length - 1]; if (len < 8 / S) continue; const R = { p: r.pts, cum, len, w: r.w, a: key(r.pts[0]), b: key(r.pts[r.pts.length - 1]), mid: r.pts[r.pts.length >> 1] }, i = T.roads.push(R) - 1;
    for (const [k, end] of [[R.a, 0], [R.b, 1]]) { let l = T.nodes.get(k); if (!l) T.nodes.set(k, l = []); l.push(i, end); } }
}
function traficPlace(c, first) {                                             // put a car on a street round the camera: anywhere at first, later only out of the foreground
  const T = trafic, S = city.col.S, o = city.off, cx = camera.position.x - o.x, cz = camera.position.z - o.z, lo = first ? 0 : 300 / S, hi = TRAFIC.near / S;
  for (let t = 0; t < 16; t++) { const i = (Math.random() * T.roads.length) | 0, R = T.roads[i], d = Math.hypot(R.mid[0] - cx, R.mid[1] - cz); if (d < lo || d > hi) continue;
    c.r = i; c.dir = Math.random() < 0.5 ? 1 : -1; c.s = Math.random() * R.len; c.v = 0; c.yaw = null; c.on = true; return; }
  c.on = false;
}
function traficBuild() {
  const T = trafic, S = city.col.S, u = 1 / S, n = TRAFIC.n; T.g = new THREE.Group(); scene.add(T.g);
  const bodyGeo = new RoundedBoxGeometry(4.1 * u, 0.75 * u, 1.75 * u, 2, 0.18 * u).translate(0, 0.62 * u, 0), cabinGeo = new RoundedBoxGeometry(2.2 * u, 0.6 * u, 1.55 * u, 2, 0.2 * u).translate(-0.2 * u, 1.22 * u, 0);
  const wheels = []; for (const fx of [-1.35, 1.35]) for (const sz of [-0.8, 0.8]) wheels.push(new THREE.CylinderGeometry(0.32 * u, 0.32 * u, 0.22 * u, 10).rotateX(Math.PI / 2).translate(fx * u, 0.32 * u, sz * u));
  const VK = voitKit(u, true); T.mod = null;
  T.body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.15 }), n); T.cabin = new THREE.InstancedMesh(cabinGeo, new THREE.MeshPhysicalMaterial({ color: 0x1a2028, roughness: 0.08, metalness: 0.2, clearcoat: 1 }), n); T.wheel = new THREE.InstancedMesh(mergeGeometries(wheels, false), flat(0x15171a, 0.8), n);
  T.cars = []; for (let i = 0; i < n; i++) { T.cars.push({ r: 0, dir: 1, s: 0, v: 0, yaw: null, on: false, vm: 0.85 + Math.random() * 0.3 }); T.body.setColorAt(i, _fc.set(CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0])); }
  for (const m of [T.body, T.cabin, T.wheel]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; T.g.add(m); } T.body.instanceColor.needsUpdate = true;
  if (VK) {                                                                             // real cars: each car of the traffic is one of the four models, in one of the ten paints
    for (const m of [T.body, T.cabin, T.wheel]) { m.visible = false; for (let i = 0; i < n; i++) m.setMatrixAt(i, _tr0); }
    T.mod = VK.geos.map((geo) => { const im = new THREE.InstancedMesh(geo, VK.mat, n); for (let i = 0; i < n; i++) { im.setMatrixAt(i, _tr0); im.setColorAt(i, _fc.setRGB((Math.random() * voit.n) | 0, 0, 0)); } im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; T.g.add(im); return im; });
  }
}
function traficPut(i, m) { const T = trafic; if (T.mod) T.mod[i % T.mod.length].setMatrixAt(i, m); else { T.body.setMatrixAt(i, m); T.cabin.setMatrixAt(i, m); T.wheel.setMatrixAt(i, m); } }
function traficLeave() { const T = trafic; if (T.g) { disposeTree(T.g); scene.remove(T.g); } dropColliders(T.boxes); T.g = null; T.col = null; T.cars = []; T.roads = []; }
function updateTrafic(dt) {
  const T = trafic, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; traficLeave(); } if (!key) return;
  if (!T.g) traficBuild();
  if (T.col !== city.col) { T.col = city.col; traficNet(); for (const c of T.cars) traficPlace(c, true); }                 // another district became the active one: its streets, and the cars start again on them
  if (!T.roads.length) return;
  const S = city.col.S, u = 1 / S, o = city.off, step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', cam = camera.position, far2 = (TRAFIC.far * u) * (TRAFIC.far * u); let bi = 0;
  for (let i = 0; i < T.cars.length; i++) {
    const c = T.cars[i];
    if (!c.on) { if (moving && Math.random() < step * 0.5) traficPlace(c, false); if (!c.on) { traficPut(i, _tr0); continue; } }
    let R = T.roads[c.r];
    if (moving) { const end = c.dir > 0 ? R.len - c.s : c.s, vmax = (R.w >= 9 ? 10 : 6.8) * c.vm, want = Math.min(vmax, 2.2 + end * S * 0.4); c.v += clamp(want - c.v, -4 * step, 1.8 * step); c.s += c.dir * c.v * u * step;
      if (c.s <= 0 || c.s >= R.len) { const l = T.nodes.get(c.dir > 0 ? R.b : R.a); _tOpt.length = 0; if (l) for (let k = 0; k < l.length; k += 2) if (l[k] !== c.r) _tOpt.push(k);
        if (_tOpt.length) { const k = _tOpt[(Math.random() * _tOpt.length) | 0]; c.r = l[k]; R = T.roads[c.r]; c.dir = l[k + 1] ? -1 : 1; c.s = c.dir > 0 ? 0 : R.len; } else { c.dir = -c.dir; c.s = clamp(c.s, 0, R.len); } } }
    let k = 1; while (k < R.cum.length - 1 && R.cum[k] < c.s) k++; const a = R.p[k - 1], b = R.p[k], sl = R.cum[k] - R.cum[k - 1] || 1e-6, t = clamp((c.s - R.cum[k - 1]) / sl, 0, 1), tx = (b[0] - a[0]) / sl * c.dir, tz = (b[1] - a[1]) / sl * c.dir, ln = (R.w >= 7 ? TRAFIC.lane : 0.75) * u;
    const lx = a[0] + (b[0] - a[0]) * t - tz * ln, lz = a[1] + (b[1] - a[1]) * t + tx * ln, x = lx + o.x, z = lz + o.z;
    const cdx = x - cam.x, cdz = z - cam.z;
    if (cdx * cdx + cdz * cdz > far2) { c.on = false; traficPut(i, _tr0); continue; }
    const head = Math.atan2(-tz, tx); if (c.yaw === null) c.yaw = head; let dy = head - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * Math.min(1, step * 5);
    const y = city.col.groundAt(lx, lz) + o.y; _fm.compose(_fp.set(x, y, z), _fq.setFromEuler(_fe.set(0, c.yaw, 0)), _fs); traficPut(i, _fm);
    if (bi < 8 && Math.abs(x - drone.pos.x) < 30 * u && Math.abs(z - drone.pos.z) < 30 * u) { let bx = T.boxes[bi]; if (!bx) { bx = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(bx); } bi++; const h = 1.6 * u; bx.min[0] = x - h; bx.max[0] = x + h; bx.min[2] = z - h; bx.max[2] = z + h; bx.min[1] = y; bx.max[1] = y + 1.5 * u; }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
  for (const m of T.mod || [T.body, T.cabin, T.wheel]) m.instanceMatrix.needsUpdate = true;
}

/* === 32-circuit.js === */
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

/* === 33-freestyle.js === */
/* ------------------------------------------------------------------ the drone's freestyle: flying close pays, gates or not
   Over a city the quad scores the way the scooter does (same tally and chain, trottScore): skimming the ground, the water or the roofs,
   brushing a wall, threading a narrow street, a long dive pulled out of, a flip, the Ombrière from underneath. Distances are real metres
   (game units × the scale of the level). A crash breaks the chain. The city collides as a height field, so « under » exists only where
   the model is open: the Ombrière today, the arch of the Vallon des Auffes when the pipeline carves it. */
const FREE = { V: 9, SKIM: 2, WALL: 1.5, GAP: 6, DIVE_V: 7, DIVE_H: 25 };
const free = { t: 0, skim: 0, wall: 0, wallOut: 9, gap: 0, gapOut: 9, dive: false, diveTop: 0, inv: false, under: 0, arch: 0 };
const _fu = new V3();
const freeOn = () => !!world.city && !!city.col && settings.craft === 'quad' && game.state === 'play';
function freeNear(slug, r) { if (world.cityId !== 'global') return false; const l = LIEUX.find((q) => q[0] === slug); return !!l && Math.hypot(drone.pos.x - l[2], drone.pos.z - l[3]) < r; }
function updateFreestyle(dt) {
  if (!freeOn()) return; const d = drone, F = free;
  if (d.state !== 'fly' || d.landed) { if (d.state !== 'fly') trott.combo = 0; F.skim = F.wall = F.gap = 0; F.wallOut = F.gapOut = 9; F.dive = false; F.inv = false; return; }
  _fu.set(0, 1, 0).applyQuaternion(d.quat); if (_fu.y < -0.3) F.inv = true; else if (F.inv && _fu.y > 0.8) { F.inv = false; trottScore(120, 'Figure à l\'envers'); }
  F.t += dt; if (F.t < 0.1) return; const h = F.t; F.t = 0;
  const S = city.col.S, p = d.pos, vh = Math.hypot(d.vel.x, d.vel.z), v = d.vel.length() * S, vy = d.vel.y * S, g = world.groundAt(p.x, p.z), surf = world.surfAt(p.x, p.z), agl = (p.y - surf) * S;
  const roof = (surf - g) * S > 2.5, wet = g <= (0.4 - city.data.head.alt0) / S + city.off.y + 0.01, port = world.cityId === 'global' && p.x > -330 && p.x < -70 && Math.abs(p.z - 68) < 60;
  // low and fast: over the ground, the water, the roofs
  if (v > FREE.V && agl > 0.05 && agl < FREE.SKIM) { F.skim += h; if (F.skim >= 1) { F.skim -= 1; trottScore(roof ? 30 : 20, roof ? 'Au ras des toits' : wet ? (port ? 'Rase-mottes sur le port' : 'Rase-mottes sur l\'eau') : 'Rase-mottes'); } } else F.skim = 0;
  // walls: one close by, or one on each side
  let tight = false, close = false;
  if (vh * S > FREE.V) {
    const nx = -d.vel.z / vh, nz = d.vel.x / vh, probe = (s) => { for (let k = 1; k <= 6; k++) { const r = k * 0.75 / S; if (pointBlocked(p.x + nx * s * r, p.y, p.z + nz * s * r)) return k * 0.75; } return 99; }, L = probe(1), R = probe(-1);
    tight = L + R <= FREE.GAP; close = !tight && Math.min(L, R) <= FREE.WALL;
  }
  if (tight) { if (F.gapOut > 0.5) { trottScore(60, 'Passage étroit'); F.gap = 0; } else if ((F.gap += h) >= 1) { F.gap -= 1; trottScore(30, 'Passage étroit', false); } F.gapOut = 0; } else F.gapOut += h;
  if (close) { if (F.wallOut > 1) { trottScore(25, 'Au ras du mur'); F.wall = 0; } else if ((F.wall += h) >= 1) { F.wall -= 1; trottScore(15, 'Au ras du mur', false); } F.wallOut = 0; } else F.wallOut += h;
  // the Ombrière of the Vieux-Port, from underneath
  const M = city.mirror, below = M && v > 3 && p.y < M.y + city.off.y && Math.hypot(p.x - M.x - city.off.x, p.z - M.z - city.off.z) < 3;
  if (below) { if (F.under <= 0) trottScore(150, 'Sous l\'Ombrière'); F.under = 4; } else F.under = Math.max(0, F.under - h);
  // the viaduct of the Vallon des Auffes, through an arch
  if (v > 3 && archUnder(p.x, p.y, p.z) !== null) { if (!(F.arch > 0)) trottScore(200, 'Sous l\'arche du Vallon des Auffes'); F.arch = 3; } else F.arch = Math.max(0, (F.arch || 0) - h);
  // a dive, pulled out of
  if (vy < -FREE.DIVE_V) { if (!F.dive) { F.dive = true; F.diveTop = p.y; } }
  else if (F.dive && vy > -2) { const drop = (F.diveTop - p.y) * S, low = agl < 8; F.dive = false; if (drop >= FREE.DIVE_H) trottScore(Math.round(drop) * 2 + (low ? 60 : 0), `${freeNear('velodrome', 45) ? 'Plongeon Vélodrome' : 'Plongeon'} de ${Math.round(drop)} m${low ? ' · redressé au ras' : ''}`); }
}

/* === 34-vent.js === */
/* ------------------------------------------------------------------ a wind that pushes: the mistral (and the storm) felt in the sticks
   When the sky of the flight is windy (mistral, storm), the drone is pushed downwind, in gusts. A wall, a block or a hill
   just upwind shelters: streets are calm, squares, quays, roofs and ridges are not, and it blows harder with height. In assisted mode
   the drone leans into it by itself and still drifts a little; in manual it is all the pilot's. The scooter is spared. A line of the
   display gives the wind, its direction against the view, and says when a gust is on or when one is in the lee. */
const VENT = { MIN: 0.5, A: 1.0, KMH: 55 };
const vent = { t: 0, gust: 1, lee: 1, leeT: 1, probe: 0, k: 0, hud: 0, shown: '' };
const ventOn = () => !!world.city && !!city.col && amb.on && AMBIANCES[amb.id].wind >= VENT.MIN;
const ventLoud = () => (ventOn() ? 0.6 + 0.45 * vent.gust : 1);                          // the sound of the wind follows the gusts
/* per physics step, for a craft in the air */
function ventPush(dt) {
  const d = drone; if (!ventOn() || isCar() || d.state !== 'fly' || d.landed) { vent.k = 0; return; }
  const P = AMBIANCES[amb.id], W = amb.uni.uWindDir.value, S = city.col.S, p = d.pos;
  if ((vent.probe -= dt) <= 0) { vent.probe = 0.15; vent.leeT = 1; for (const [m, k] of [[5, 0.12], [12, 0.3], [24, 0.55]]) if (pointBlocked(p.x - W.x * m / S, p.y, p.z - W.y * m / S)) { vent.leeT = k; break; } }
  vent.lee += (vent.leeT - vent.lee) * Math.min(1, dt * 3);
  const agl = (p.y - world.groundAt(p.x, p.z)) * S; vent.k = P.wind * vent.gust * vent.lee * clamp(0.65 + agl / 110, 0.65, 1.3);
  const a = VENT.A * vent.k * 1; d.vel.x += W.x * a * dt; d.vel.z += W.y * a * dt;
}
/* per frame: the gusts (a slow swell, a burst now and then), the trees that follow them, and the line of the display */
function ventFrame(dt) {
  const el = $('osd-wind'), on = ventOn() && game.state === 'play';
  if (ventOn()) { vent.t += dt; const t = vent.t; vent.gust = 0.75 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1.3) + 0.6 * Math.max(0, Math.sin(t * 0.31 + 2.1)) ** 6; amb.uni.uWind.value = AMBIANCES[amb.id].wind * (0.55 + 0.45 * vent.gust); }
  if (el.hidden === on) el.hidden = !on; if (!on || (vent.hud -= dt) > 0) return; vent.hud = 0.2;
  const W = amb.uni.uWindDir.value, P = AMBIANCES[amb.id], air = !isCar() && !drone.landed, kmh = Math.round(VENT.KMH * P.wind * vent.gust * (air ? vent.lee : 1) / 5) * 5;
  camera.getWorldDirection(_fu); const fl = Math.hypot(_fu.x, _fu.z) || 1, fx = _fu.x / fl, fz = _fu.z / fl, ang = Math.atan2(W.x * -fz + W.y * fx, W.x * fx + W.y * fz);
  const word = isCar() ? '' : air && vent.lee < 0.45 ? ' · à l\'abri' : vent.gust > 1.2 ? ' · rafale' : '', txt = `${P.storm ? 'Vent d\'orage' : 'Mistral'} ${kmh} km/h${word}`;
  if (txt !== vent.shown) { vent.shown = txt; el.lastChild.textContent = ' ' + txt; el.classList.toggle('hot', word === ' · rafale'); }
  el.firstChild.style.transform = `rotate(${ang.toFixed(2)}rad)`;
}

/* === 35-quartier.js === */
/* ------------------------------------------------------------------ one's own quarter: the personal half of the « guerre des quartiers »
   The player picks a quarter of Marseille to fly for; kilometres covered, euros of deliveries and sardines caught over the city are counted
   for it, on the device. « Partager » sends the tally with a link to the quarter. The other half, the ranking of the quarters against each
   other, needs somewhere to add everyone's tallies up (a server): the figures kept here are what it would be sent. */
const QUARTIERS = [['panier', 'Le Panier'], ['vieux-port', 'Le Vieux-Port'], ['canebiere', 'Noailles · la Canebière'], ['la-plaine', 'La Plaine'], ['cours-julien', 'Le Cours Julien'], ['reformes', 'Les Réformés'], ['saint-charles', 'Saint-Charles'],
  ['friche', 'La Belle de Mai'], ['longchamp', 'Longchamp · les Cinq-Avenues'], ['major', 'La Joliette · la Major'], ['opera', 'L\'Opéra'], ['prefecture', 'Préfecture'], ['castellane', 'Castellane'], ['bonne-mere', 'Vauban · la Bonne Mère'],
  ['pharo', 'Le Pharo'], ['catalans', 'Les Catalans'], ['vallon-des-auffes', 'Endoume · le vallon des Auffes'], ['prophete', 'Le Roucas Blanc · le Prophète'], ['velodrome', 'Saint-Giniez · le Vélodrome'], ['plages-du-prado', 'Le Prado · les plages'], ['borely', 'Bonneveine · Borély'], ['cite-radieuse', 'Sainte-Anne · la Cité radieuse']];
const quartier = { id: '', km: 0, eur: 0, sard: 0, dirty: 0, shown: '' };
(() => { try { const q = JSON.parse(store.get('drone-bureau-quartier') || 'null'); if (q && QUARTIERS.some((k) => k[0] === q.id)) Object.assign(quartier, { id: q.id, km: +q.km || 0, eur: +q.eur || 0, sard: Math.round(+q.sard || 0) }); } catch { /* nothing kept */ } })();
function quartierSave() { quartier.dirty = 0; store.set('drone-bureau-quartier', JSON.stringify({ id: quartier.id, km: +quartier.km.toFixed(3), eur: +quartier.eur.toFixed(2), sard: quartier.sard })); }
const quartierOn = () => !!quartier.id && !!world.city && !world.monde && !!city.col;
function quartierAdd(what, v) { if (!quartierOn() || !(v > 0)) return; quartier[what] += v; if (what !== 'km') quartierSave(); }
/* per frame of a flight: the distance covered, in real kilometres */
function quartierTick(dt) {
  if (!quartierOn() || drone.state !== 'fly') return; const v = drone.vel.length() * city.col.S; if (v < 0.5) return;
  quartier.km += v * dt / 1000; if ((quartier.dirty += dt) > 5) quartierSave();
}
const quartierLine = () => `${quartier.km.toFixed(1).replace('.', ',')} km · ${eur(quartier.eur)} livrés · ${quartier.sard} sardine${quartier.sard > 1 ? 's' : ''}`;
function quartierUi() {
  const row = $('quartier-row'), ok = !!world.city && !world.monde; row.hidden = !ok; $('quartier-tally').hidden = !ok || !quartier.id; if (!ok) return; if (quartier.dirty) quartierSave();
  const sel = $('quartier-select'); if (!sel.options.length) { const o = (v, t) => { const e = document.createElement('option'); e.value = v; e.textContent = t; return e; }; sel.append(o('', 'Aucun pour l\'instant'), ...QUARTIERS.map((q) => o(q[0], q[1]))); }
  sel.value = quartier.id; if (quartier.id) $('quartier-txt').textContent = `Pour ${QUARTIERS.find((q) => q[0] === quartier.id)[1]} : ${quartierLine()}`;
}
async function quartierShare() {
  const q = QUARTIERS.find((k) => k[0] === quartier.id); if (!q) return;
  const u = new URL(location.href); u.search = ''; u.hash = ''; const url = u.toString() + '?lieu=' + q[0], text = `Je vole pour ${q[1]} à Marseille : ${quartierLine()}. Et ton quartier ?`;
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Copié : votre quartier, vos chiffres et le lien'); } catch { scanStatus(text + ' ' + url); }
}
$('quartier-select').addEventListener('change', (e) => { const id = e.target.value; if (id === quartier.id) return; quartier.id = QUARTIERS.some((q) => q[0] === id) ? id : ''; quartier.km = 0; quartier.eur = 0; quartier.sard = 0; quartierSave(); quartierUi(); });      // another quarter starts from nothing
$('quartier-share').addEventListener('click', quartierShare);

/* === 36-arche.js === */
/* ------------------------------------------------------------------ the viaduct of the Vallon des Auffes, open underneath
   The pack of the district fills road bridges up to the deck (tools/pipeline/bb7/bridges.py) and lines them with two stone walls: one
   drives over, one cannot fly under. Here the viaduct of the Corniche is rebuilt from what the pack already holds, with no new data: the
   line and the height of the deck are read from the filled ground, the valley floor is stretched across from the ground 9 m to each side
   of it, and three round stone arches on two piers take the place of the fill (the real bridge has three). The ground grid keeps the deck
   (buses, traffic, lamps and the scooter go on using it) and loses the fill beside it; under the deck the collisions are the bridge's own:
   the vault, the piers, the floor, the faces and the parapets. Lengths in metres along (s) and across (w) the deck, heights as altitudes. */
const ARCHE = { 'global-c2': { mu: [-118.76, -356.28], ax: [-0.5212, 0.8534], half: 5.2, s0: -19.5, s1: 28.5, abut: 4.5, pier: 2.6, n: 3, crown: 1.2, skirt: 7.5, side: 9, par: 1.0, parW: 0.4, base: -1.5, ext: 4.5 } };      // ext: how far the deck and the faces run over the approaches, to cover the last cells of the ground mesh
/* read the bridge out of the ground grid of a district being built, then take the fill out of that grid; null for a district without one */
function archPrepare(Hd, gnd, n, cg, hg, S, z0, groundAt) {
  const K = ARCHE[Hd.id]; if (!K || Hd.S !== S) return null;
  const l = Math.hypot(K.ax[0], K.ax[1]), ax = [K.ax[0] / l, K.ax[1] / l], nr = [-ax[1], ax[0]], alt0 = Hd.alt0, SA0 = K.s0 - K.abut, SA1 = K.s1 + K.abut, step = 1.5, i0 = Math.floor((SA0 - 6) / step), m = Math.ceil((SA1 + 6) / step) - i0 + 1;
  const alt = (s, w) => groundAt((K.mu[0] + ax[0] * s + nr[0] * w) / S, (K.mu[1] + ax[1] * s + nr[1] * w) / S) * S + alt0, FL = new Float32Array(m), FR = new Float32Array(m);
  let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0; for (let i = 0; i < m; i++) { const s = (i0 + i) * step; FL[i] = alt(s, K.side); FR[i] = alt(s, -K.side); if (s >= SA0 && s <= SA1) { const y = alt(s, 0); sx += s; sy += y; sxx += s * s; sxy += s * y; k++; } }
  const d1 = (k * sxy - sx * sy) / (k * sxx - sx * sx), d0 = (sy - d1 * sx) / k, span = (K.s1 - K.s0 - (K.n - 1) * K.pier) / K.n, R = span / 2, arcs = [];
  for (let a = 0; a < K.n; a++) { const sc = K.s0 + R + a * (span + K.pier); arcs.push({ sc, spring: d0 + d1 * sc - K.crown - R }); }
  const A = { K, S, alt0, ax, nr, SA0, SA1, R, arcs, d0, d1, FL, FR, i0, step, m };
  if (A.arcs[0].spring - Math.max(FL[Math.round((K.s0 - i0 * step) / step)], 0) < 2) return null;                      // not the valley expected: leave the fill alone
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {                                 // the grid: the deck flat from parapet to parapet, the valley floor beside it
    const x = (-hg + (c + 0.5) * cg) * S - K.mu[0], z = (-hg + (r + 0.5) * cg) * S - K.mu[1], s = x * ax[0] + z * ax[1], w = x * nr[0] + z * nr[1]; if (s < SA0 || s > SA1 || Math.abs(w) > K.skirt) continue;
    gnd[r * n + c] = ((Math.abs(w) <= K.half ? d0 + d1 * s : archFloor(A, s, w)) - alt0) / S;
  }
  return A;
}
const archDeckAt = (A, s) => A.d0 + A.d1 * s;
function archFloor(A, s, w) { const f = clamp(s / A.step - A.i0, 0, A.m - 1.001), i = f | 0, t = f - i, k = clamp((w + A.K.side) / (2 * A.K.side), 0, 1), R = A.FR[i] + (A.FR[i + 1] - A.FR[i]) * t, L = A.FL[i] + (A.FL[i + 1] - A.FL[i]) * t; return R + (L - R) * k; }
/* the arch a point along the deck stands under (-1: a pier or an abutment), and whether (s, altitude) is in the open under it */
function archOf(A, s) { for (let a = 0; a < A.arcs.length; a++) if (Math.abs(s - A.arcs[a].sc) < A.R) return a; return -1; }
function archOpen(A, s, y) { const a = archOf(A, s); if (a < 0) return false; const q = A.arcs[a], dy = y - q.spring; return dy <= 0 || (s - q.sc) * (s - q.sc) + dy * dy < A.R * A.R; }
const _arS = [0, 0];
function archLocal(A, x, z) { const K = A.K, dx = x * A.S - K.mu[0], dz = z * A.S - K.mu[1]; _arS[0] = dx * A.ax[0] + dz * A.ax[1]; _arS[1] = dx * A.nr[0] + dz * A.nr[1]; return _arS; }
/* the ground mesh: the valley floor under and beside the bridge instead of the fill (x, z in the district's own game units) */
function archMeshY(A, x, z, y) { const [s, w] = archLocal(A, x, z); return s < A.SA0 || s > A.SA1 || Math.abs(w) > A.K.skirt ? y : (archFloor(A, s, w) - A.alt0) / A.S; }

/* ---- what is drawn */
const archPt = (A, s, w, y) => [(A.K.mu[0] + A.ax[0] * s + A.nr[0] * w) / A.S, (y - A.alt0) / A.S, (A.K.mu[1] + A.ax[1] * s + A.nr[1] * w) / A.S];
/* the road on the deck, with the ground's own material (so the photo, the markings and the rain stay), and the floor under the bridge:
   water or quay in the colours the photo has on each side of it, since the photo itself shows the deck there */
function archDeck(A, G, mat, uvOf, D) {
  const K = A.K, pos = [], uv = [], idx = [], a = A.SA0 - K.ext, b = A.SA1 + K.ext, ns = 24;
  for (let i = 0; i <= ns; i++) { const s = a + (b - a) * i / ns; for (const w of [-K.half, K.half]) { const p = archPt(A, s, w, archDeckAt(A, s) + 0.04); pos.push(...p); uv.push(uvOf(p[0]), uvOf(p[2])); } if (i) { const q = i * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) g.setIndex(idx.map((v, i) => idx[i - i % 3 + [0, 2, 1][i % 3]])), g.computeVertexNormals();
  const deck = new THREE.Mesh(g, mat); deck.castShadow = deck.receiveShadow = true; deck.userData.noAO = true; G.add(deck);
  // the floor: a strip under the bridge, coloured from the photo 9 m to each side
  let px = null, pw = 0; const img = D.ortho && D.ortho.image, box = [archPt(A, a, K.side, 0), archPt(A, a, -K.side, 0), archPt(A, b, K.side, 0), archPt(A, b, -K.side, 0)];
  const u0 = Math.min(...box.map((p) => uvOf(p[0]))), u1 = Math.max(...box.map((p) => uvOf(p[0]))), v0 = Math.min(...box.map((p) => uvOf(p[2]))), v1 = Math.max(...box.map((p) => uvOf(p[2])));
  try { if (img && img.width) { pw = 96; const cv = newCanvas(pw, pw), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, u0 * img.width, v0 * img.height, (u1 - u0) * img.width, (v1 - v0) * img.height, 0, 0, pw, pw); px = cx.getImageData(0, 0, pw, pw).data; } } catch { px = null; }
  const tint = new THREE.Color(), pick = (s, w) => { if (!px) return tint.setRGB(0.05, 0.13, 0.16); const p = archPt(A, s, w, 0), i = clamp(Math.floor((uvOf(p[0]) - u0) / (u1 - u0) * pw), 0, pw - 1), j = clamp(Math.floor((uvOf(p[2]) - v0) / (v1 - v0) * pw), 0, pw - 1), o = (j * pw + i) * 4; return tint.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace); };
  const fp = [], fc = [], fi = [], nf = 40, ws = [-K.half - 1.6, -K.half * 0.4, K.half * 0.4, K.half + 1.6], cl = new THREE.Color(), cr = new THREE.Color();
  for (let i = 0; i <= nf; i++) { const s = A.SA0 + (A.SA1 - A.SA0) * i / nf; cl.copy(pick(s, K.side)); cr.copy(pick(s, -K.side));
    ws.forEach((w) => { const k = (w + K.side) / (2 * K.side); fp.push(...archPt(A, s, w, archFloor(A, s, w) + 0.06)); fc.push((cr.r + (cl.r - cr.r) * k) * 0.8, (cr.g + (cl.g - cr.g) * k) * 0.8, (cr.b + (cl.b - cr.b) * k) * 0.8); });
    if (i) for (let j = 0; j < ws.length - 1; j++) { const q = i * ws.length + j, p = q - ws.length; fi.push(p, q, p + 1, p + 1, q, q + 1); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  if (fg.attributes.normal.getY(0) < 0) fg.setIndex(fi.map((v, i) => fi[i - i % 3 + [0, 2, 1][i % 3]])), fg.computeVertexNormals();
  const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 })); floor.receiveShadow = true; floor.userData.noAO = true; G.add(floor);
}
/* the stone: faces, vaults, piers and parapets, pushed into the batch of the city's dressed-stone walls (positions, normals, colours, uvs) */
function archMasonry(A, B, col) {
  const K = A.K, top = (s) => archDeckAt(A, s) + K.par;
  const quad = (P, nx, ny, nz, k, U) => {                                             // four corners; the winding is put right against the normal wanted
    const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]], cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    for (const i of (cx * nx + cy * ny + cz * nz >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])) { B.p.push(P[i][0], P[i][1], P[i][2]); B.n.push(nx, ny, nz); B.c.push(col.r * k, col.g * k, col.b * k); B.u.push(U[i][0], U[i][1]); } };
  const cuts = [A.SA0 - K.ext, A.SA0]; for (const q of A.arcs) { for (let i = 0; i <= 18; i++) cuts.push(q.sc - A.R * Math.cos(Math.PI * i / 18)); } cuts.push(A.SA1, A.SA1 + K.ext);
  const low = (s, a) => (a < 0 ? K.base : A.arcs[a].spring + Math.sqrt(Math.max(0, A.R * A.R - (s - A.arcs[a].sc) * (s - A.arcs[a].sc))));
  for (let i = 0; i < cuts.length - 1; i++) { const sa = cuts[i], sb = cuts[i + 1]; if (sb - sa < 1e-6) continue; const a = archOf(A, (sa + sb) / 2), ya = low(sa, a), yb = low(sb, a);
    for (const sg of [1, -1]) { const w = sg * K.half; quad([archPt(A, sa, w, ya), archPt(A, sb, w, yb), archPt(A, sb, w, top(sb)), archPt(A, sa, w, top(sa))], sg * A.nr[0], 0, sg * A.nr[1], 1, [[sa / 4, ya / 4], [sb / 4, yb / 4], [sb / 4, top(sb) / 4], [sa / 4, top(sa) / 4]]); }      // the two faces
    if (a >= 0) { const q = A.arcs[a], sm = (sa + sb) / 2, ym = low(sm, a), l = Math.hypot(sm - q.sc, ym - q.spring) || 1, ns = -(sm - q.sc) / l, ny = -(ym - q.spring) / l, ua = Math.acos(clamp((q.sc - sa) / A.R, -1, 1)) * A.R / 4, ub = Math.acos(clamp((q.sc - sb) / A.R, -1, 1)) * A.R / 4;
      quad([archPt(A, sa, -K.half, ya), archPt(A, sb, -K.half, yb), archPt(A, sb, K.half, yb), archPt(A, sa, K.half, ya)], ns * A.ax[0], ny, ns * A.ax[1], 0.72, [[ua, 0], [ub, 0], [ub, K.half / 2], [ua, K.half / 2]]); }                                             // the vault
    // parapets: the inner face and the top, on each side
    for (const sg of [1, -1]) { const wi = sg * (K.half - K.parW), wo = sg * K.half, da = archDeckAt(A, sa), db = archDeckAt(A, sb);
      quad([archPt(A, sa, wi, da), archPt(A, sb, wi, db), archPt(A, sb, wi, top(sb)), archPt(A, sa, wi, top(sa))], -sg * A.nr[0], 0, -sg * A.nr[1], 0.95, [[sa / 4, 0], [sb / 4, 0], [sb / 4, 0.25], [sa / 4, 0.25]]);
      quad([archPt(A, sa, wi, top(sa)), archPt(A, sb, wi, top(sb)), archPt(A, sb, wo, top(sb)), archPt(A, sa, wo, top(sa))], 0, 1, 0, 1, [[sa / 4, 0], [sb / 4, 0], [sb / 4, 0.1], [sa / 4, 0.1]]); }
  }
  for (const q of A.arcs) for (const sg of [-1, 1]) { const s = q.sc + sg * A.R;                                                   // the faces of the piers and abutments, under each springing
    quad([archPt(A, s, -K.half, K.base), archPt(A, s, K.half, K.base), archPt(A, s, K.half, q.spring), archPt(A, s, -K.half, q.spring)], -sg * A.ax[0], 0, -sg * A.ax[1], 0.82, [[0, K.base / 4], [K.half / 2, K.base / 4], [K.half / 2, q.spring / 4], [0, q.spring / 4]]); }
}
/* the pack lines the filled bridge with two walls: where they run along the viaduct they go, so that the arches show (x, z in metres) */
function archWallCut(A, V) {
  const K = A.K, loc = (v) => { const dx = v.x * A.S - K.mu[0], dz = v.z * A.S - K.mu[1]; return [dx * A.ax[0] + dz * A.ax[1], dx * A.nr[0] + dz * A.nr[1]]; }, out = [], a = A.SA0 - 0.5, b = A.SA1 + 0.5, near = K.skirt + 1.5;
  for (let i = 0; i < V.length; i++) { const v = V[i], w = V[i + 1]; out.push(v); if (!w) break; const p = loc(v), q = loc(w); if (Math.abs(p[1]) > near || Math.abs(q[1]) > near) continue;
    const ts = [a, b].map((e) => (e - p[0]) / (q[0] - p[0])).filter((t) => t > 1e-3 && t < 1 - 1e-3).sort((x, y) => x - y); for (const t of ts) out.push({ x: v.x + (w.x - v.x) * t, z: v.z + (w.z - v.z) * t, b: v.b + (w.b - v.b) * t, t: v.t + (w.t - v.t) * t }); }
  A.wallGone = (u, v) => { const p = loc({ x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }); return p[0] > a && p[0] < b && Math.abs(p[1]) < near; };
  return out;
}

/* ---- what stops a craft: a sphere against the bridge (p in the district's own game units); true when the bridge has dealt with it */
function archCollide(A, p, r, onHit) {
  const K = A.K, S = A.S, rm = r * S, sw = archLocal(A, p.x, p.z); let s = sw[0], w = sw[1], y = p.y * S + A.alt0;
  if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > K.skirt + rm) return false;
  const s_0 = s, w_0 = w, y_0 = y, deck = archDeckAt(A, s), hitS = (sg) => onHit(_cn.set(sg * A.ax[0], 0, sg * A.ax[1])), hitW = (sg) => onHit(_cn.set(sg * A.nr[0], 0, sg * A.nr[1]));
  if (Math.abs(w) <= K.half) {
    if (y >= deck - 0.8) {                                                           // on the deck: the road, and the parapets that keep a craft on it
      if (y - rm < deck) { y = deck + rm; onHit(_cn.set(0, 1, 0)); }
      if (y - rm < deck + K.par && K.half - K.parW - Math.abs(w) < rm) { const sg = w < 0 ? -1 : 1; w = sg * (K.half - K.parW - rm); hitW(-sg); }
    } else {                                                                         // under it: the vault, the piers, the floor
      const a = archOf(A, s);
      if (a < 0) { const sg = w < 0 ? -1 : 1; w = sg * (K.half + rm); hitW(sg); }                                             // caught inside a pier: out by the nearer face
      else { const q = A.arcs[a], ds = s - q.sc, dy = y - q.spring;
        if (dy <= 0) { if (A.R - Math.abs(ds) < rm) { const sg = ds < 0 ? -1 : 1; s = q.sc + sg * (A.R - rm); hitS(-sg); } }
        else { const d = Math.hypot(ds, dy); if (d > A.R - rm) { const f = Math.max(0, A.R - rm) / d; s = q.sc + ds * f; y = q.spring + dy * f; onHit(_cn.set(-ds / d * A.ax[0], -dy / d, -ds / d * A.ax[1])); } } }
      const fl = archFloor(A, s, w); if (y - rm < fl) { y = fl + rm; onHit(_cn.set(0, 1, 0)); }
    }
  } else {                                                                           // beside it: the faces of the bridge, and the valley floor
    if (y < deck + K.par && !archOpen(A, s, y) && Math.abs(w) - K.half < rm) { const sg = w < 0 ? -1 : 1; w = sg * (K.half + rm); hitW(sg); }
    const fl = archFloor(A, s, w); if (y - rm < fl) { y = fl + rm; onHit(_cn.set(0, 1, 0)); }
  }
  if (s !== s_0 || w !== w_0) { p.x = (K.mu[0] + A.ax[0] * s + A.nr[0] * w) / S; p.z = (K.mu[1] + A.ax[1] * s + A.nr[1] * w) / S; } if (y !== y_0) p.y = (y - A.alt0) / S;
  return true;
}
/* is a point in something solid there: true or false inside the bridge's zone, null outside it (the height field answers) */
function archBlocked(A, x, y, z) {
  const K = A.K, sw = archLocal(A, x, z), s = sw[0], w = sw[1]; if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > K.skirt) return null;
  const alt = y * A.S + A.alt0; if (alt < archFloor(A, s, w) + 0.1) return true; if (Math.abs(w) > K.half) return false;
  const deck = archDeckAt(A, s); return alt < deck + 0.1 && !archOpen(A, s, alt) ? true : Math.abs(w) > K.half - K.parW && alt < deck + K.par;
}
/* under the deck, in the open of an arch (world axes): the freestyle pays for it, and the ground there is the valley floor, not the road above */
function archUnder(x, y, z) {
  const A = world.city && city.col && city.col.arche; if (!A) return null; const o = city.off, sw = archLocal(A, x - o.x, z - o.z), s = sw[0], w = sw[1]; if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > A.K.half) return null;
  const alt = (y - o.y) * A.S + A.alt0; return alt < archDeckAt(A, s) - 0.8 && archOpen(A, s, alt) ? (archFloor(A, s, w) - A.alt0) / A.S + o.y : null;
}
/* the ground under a craft: the height field, except under the viaduct */
function groundUnder(p) { const f = archUnder(p.x, p.y, p.z); return f === null ? world.groundAt(p.x, p.z) : f; }

/* === 37-voitures.js === */
/* ------------------------------------------------------------------ real cars in the streets
   Four low-poly models of cars one meets in Marseille (Renault Clio II, Peugeot 206, Peugeot 208, Renault Mégane I; Sketchfab, CC BY 4.0,
   credits in vendor/cars/CREDITS.md and in the menu) take the place of the boxes, parked along the kerbs and in the traffic.
   vendor/cars/cars.json holds their shapes (metres, +Z forward, wheels on y = 0) and cars.webp one picture per model and per paint: the
   ten paints of CAR_COLORS, a column each (tools/pipeline/cars/mkcars.py). One material draws them all: the paint of an instance is its
   column, passed in the red of its instance colour. Until the two files have come, or if they do not, the boxes stay. */
const voit = { models: null, tex: null, n: 10, loading: null, near: 260 };                   // near: metres within which a parked car is its model; beyond, the box it used to be
function voituresLoad() {
  if (!voit.loading) voit.loading = (async () => {
    try {
      const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' : ' + r.status); return r; };
      const [j, bmp] = await Promise.all([get('vendor/cars/cars.json').then((r) => r.json()), get('vendor/cars/cars.webp').then((r) => r.blob()).then((b) => createImageBitmap(b))]);
      const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; voit.tex = t; voit.n = j.paints;
      voit.models = j.models.map((m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2)); g.setIndex(m.i); g.computeVertexNormals(); return { geo: g, name: m.name, author: m.author, size: m.size }; });
    } catch (e) { console.error(e); voit.models = null; }
  })();
  return voit.loading;
}
/* the four shapes at the scale of a level (u: game units to the metre), nose to +Z, or to +X for the traffic, and the material that paints them */
function voitKit(u, alongX) {
  if (!voit.models) return null;
  const mat = new THREE.MeshStandardMaterial({ map: voit.tex, roughness: 0.4, metalness: 0.22, side: THREE.DoubleSide }), step = (1 / voit.n).toFixed(6);
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\t#ifdef USE_INSTANCING_COLOR\n\tvMapUv.x += floor(instanceColor.r + 0.5) * ' + step + ';\n\t#endif').replace('#include <color_vertex>', '#include <color_vertex>\n\t#ifdef USE_INSTANCING_COLOR\n\tvColor.xyz = vec3(1.0);\n\t#endif'); };
  mat.customProgramCacheKey = () => 'voit' + voit.n;
  return { mat, geos: voit.models.map((m) => { const g = m.geo.clone(); if (alongX) g.rotateY(Math.PI / 2); g.scale(u, u, u); return g; }) };
}
const voitPaint = (col) => Math.max(0, CAR_COLORS.indexOf(col));

/* === 38-pro.js === */
/* ------------------------------------------------------------------ « Pilote Pro »: a real radio, an acro mode with rates and a PID loop, the drone's tune
   For pilots who fly with a radio (RadioMaster, TBS, DJI… plugged in by USB, seen by the browser as a joystick) and want the sticks to do
   what they do on a real quad. Off by default: `?pro=1` in the address turns it on for this browser (`?pro=0` off again), then the menu
   has a button « Pilote Pro » that opens a page of flight settings, and a fourth way of flying, « Acro ».
   - Radio: which axis of the joystick is which stick. Two presets follow the channel order of EdgeTX/OpenTX radios (AETR, TAER); any other
     radio is assigned by hand, stick after stick (the browser does not say what an axis is). The gas stick does not spring back on most
     radios: its travel is the whole throttle, bottom = motors idle. A sprung gas stick (DJI) is assigned the same way.
   - Acro: the sticks ask for a rate of rotation, the drone keeps the attitude it was left in (no self-levelling), the gas is the thrust.
   - Rates: Betaflight's own model (RC Rate, Rate, RC Expo: 1.15 / 0.70 / 0.00 gives 767 °/s at full stick) or its « Actual » one
     (degrees per second at the centre, at full stick, an expo between the two), per axis; sets of rates kept by name.
   - PID: one rate loop per axis. The sticks give the rate asked for; P, I and D turn the gap into a torque, the motors follow with a
     short lag and a limit. Low gains make her soft, a high P with little D makes her shake, and the wash of her own propellers in a
     descent is what the loop has to hold against.
   - Gas: start, end, middle and expo of the throttle curve, and the idle the motors keep in the air.
   Everything is kept in this browser. Nothing here is a pass to real flight. */
const PRO = { AXES: ['roll', 'pitch', 'yaw'], AXIS_FR: { roll: 'Roulis', pitch: 'Tangage', yaw: 'Lacet' }, AXIS_COL: { roll: '#ff4a3d', pitch: '#35d07f', yaw: '#4d8dff' },
  PROFILES: { defaut: ['Défaut (1.15 · 0.70 · 0.00)', [1.15, 0.7, 0], [1.15, 0.7, 0], [1.15, 0.7, 0]], freestyle: ['Freestyle', [1, 0.75, 0.2], [1, 0.75, 0.2], [1, 0.7, 0.15]], course: ['Course', [1.2, 0.6, 0.15], [1.2, 0.6, 0.15], [1.1, 0.55, 0.1]], cine: ['Cinématique', [0.8, 0.5, 0.3], [0.8, 0.5, 0.3], [0.6, 0.45, 0.3]] },
  RADIOS: { pad: ['Manette de jeu (standard)', null], aetr: ['Radio EdgeTX / OpenTX, ordre AETR (RadioMaster, TBS…)', { roll: [0, 1], pitch: [1, 1], thr: [2, 1], yaw: [3, 1] }], taer: ['Radio, ordre TAER', { thr: [0, 1], roll: [1, 1], pitch: [2, 1], yaw: [3, 1] }], custom: ['Assignée à la main', null] },
  STEPS: [['thr', 'Gaz : manche tout en bas, puis tout en haut'], ['yaw', 'Lacet : manche à fond à droite'], ['pitch', 'Tangage : manche à fond vers l\'avant'], ['roll', 'Roulis : manche à fond à droite']],
  PID: { KP: { roll: 0.9, pitch: 0.9, yaw: 0.35 }, KI: { roll: 0.12, pitch: 0.12, yaw: 0.06 }, KD: 0.02, LIM: { roll: 180, pitch: 180, yaw: 50 }, TAU: 0.02 } };
const proDefaults = () => ({ radio: 'pad', map: null, dev: '', model: 'bf', bf: { roll: [1.15, 0.7, 0], pitch: [1.15, 0.7, 0], yaw: [1.15, 0.7, 0] }, act: { roll: [70, 670, 0], pitch: [70, 670, 0], yaw: [70, 670, 0] },
  pid: { roll: [58, 50, 22], pitch: [44, 40, 20], yaw: [70, 45, 0] }, thr: [0, 100, 50, 0], idle: 0.04, angle: 55, tilt: 25, twr: 3.2, drag: 1, wash: 1 });
const pro = { on: false, cfg: proDefaults(), thr: null, radio: false, wiz: null, tiltQ: new THREE.Quaternion(), ui: null, seen: '', profs: {},
  pid: { i: { roll: 0, pitch: 0, yaw: 0 }, m: { roll: 0, pitch: 0, yaw: 0 }, lp: { roll: 0, pitch: 0, yaw: 0 }, n: { roll: 0, pitch: 0, yaw: 0 } } };
/* a saved value is taken only where it has the shape of the default it replaces */
function proTake(def, v) {
  if (typeof def === 'number') return typeof v === 'number' && Number.isFinite(v) ? v : def;
  if (typeof def === 'string') return typeof v === 'string' ? v : def;
  if (Array.isArray(def)) return Array.isArray(v) && v.length === def.length ? def.map((x, i) => proTake(x, v[i])) : def;
  if (def && typeof def === 'object') { const o = {}; for (const k of Object.keys(def)) o[k] = proTake(def[k], v ? v[k] : undefined); return o; }
  return def;
}
const proMapOk = (m) => !!m && typeof m === 'object' && ['thr', 'yaw', 'pitch', 'roll'].every((k) => Array.isArray(m[k]) && m[k].length >= 2 && m[k].every((x) => typeof x === 'number' && Number.isFinite(x)));
(() => { try { const q = new URLSearchParams(location.search).get('pro'); if (q === '1' || q === '0') store.set('drone-bureau-pro', q); pro.on = store.get('drone-bureau-pro') !== '0';
  const c = JSON.parse(store.get('drone-bureau-pro-reglages') || 'null'); if (c && typeof c === 'object') { pro.cfg = proTake(proDefaults(), c); pro.cfg.map = proMapOk(c.map) ? c.map : null; }
  if (!PRO.RADIOS[pro.cfg.radio] || (pro.cfg.radio === 'custom' && !pro.cfg.map)) pro.cfg.radio = 'pad'; if (pro.cfg.model !== 'act') pro.cfg.model = 'bf';
  const p = JSON.parse(store.get('drone-bureau-pro-profils') || 'null'); if (p && typeof p === 'object') for (const k of Object.keys(p).slice(0, 24)) { const v = p[k]; if (v && (v.model === 'bf' || v.model === 'act') && Array.isArray(v.r) && v.r.length === 3 && v.r.every((a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x)))) pro.profs[k.slice(0, 28)] = v; } } catch { /* defaults */ } })();
function proSave() { store.set('drone-bureau-pro-reglages', JSON.stringify(pro.cfg)); pro.tiltQ.setFromAxisAngle(_rt.set(1, 0, 0), pro.cfg.tilt * DEG); }
pro.tiltQ.setFromAxisAngle(new V3(1, 0, 0), pro.cfg.tilt * DEG);
/* rates: x in -1..1 -> degrees per second. Betaflight's own formula (rcRate, superRate, expo), or its « Actual » one (centre, full, expo) */
function proBf(x, r) { const a = Math.abs(x); let c = x, rc = r[0]; if (r[2]) c = x * a * a * a * r[2] + x * (1 - r[2]); if (rc > 2) rc += 14.54 * (rc - 2); let w = 200 * rc * c; if (r[1]) w /= clamp(1 - a * r[1], 0.01, 1); return w; }
function proActual(x, r) { const a = Math.abs(x), e = a * (Math.pow(x, 5) * r[2] + x * (1 - r[2])); return x * r[0] + Math.max(0, r[1] - r[0]) * e; }
function proRate(x, axis) { const C = pro.cfg; return C.model === 'act' ? proActual(x, C.act[axis]) : proBf(x, C.bf[axis]); }
/* the throttle curve: the stick's travel 0..1 -> the share of the thrust asked for (start, end, middle and expo as in Betaflight) */
function proThr(t) { const [s, e, mid, ex] = pro.cfg.thr, m = clamp(mid / 100, 0.01, 0.99), x = ex / 100, d = t - m, y = d > 0 ? 1 - m : m, c = m + d * (1 - x + x * d * d / (y * y)); return clamp((s + (e - s) * c) / 100, 0, 1); }
/* the radio to read: the one the sticks were assigned on when it is plugged in, otherwise the first device with four axes */
function proPads() { try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter((g) => g && g.connected); } catch { return []; } }
function proPad() { const L = proPads().filter((g) => g.axes.length >= 4); return (pro.on && pro.cfg.dev && L.find((g) => g.id === pro.cfg.dev)) || L.find((g) => g.mapping !== 'standard' && pro.on && pro.cfg.radio !== 'pad') || L[0] || null; }
/* the four sticks read from a radio: null when the radio is a plain game pad, or not there */
function proRadio(gp) {
  if (!pro.on || pro.cfg.radio === 'pad') return null; const M = pro.cfg.radio === 'custom' ? pro.cfg.map : PRO.RADIOS[pro.cfg.radio][1]; if (!M) return null;
  const A = gp.axes, get = (k) => { const m = M[k]; if (!m || m[0] >= A.length) return null; const lo = m[2] ?? -1, hi = m[3] ?? 1, v = clamp((A[m[0]] - (lo + hi) / 2) / Math.max(0.05, (hi - lo) / 2), -1, 1) * m[1]; return v; };
  const t = get('thr'), y = get('yaw'), p = get('pitch'), r = get('roll'); if (t === null || y === null || p === null || r === null) return null;
  const c = (v) => (Math.abs(v) < 0.02 ? 0 : v); return { thr: (t + 1) / 2, yaw: c(y), pitch: c(p), roll: c(r) };
}
/* the rate loop: for each axis the gap between the rate asked for and the rate she has becomes a torque (P), with what the gap has
   added up to (I, held back while the stick moves) and against her own angular acceleration (D); the motors follow with a lag and a limit.
   Stepped at 480 Hz or finer whatever the frame. */
function proPid(dt, sp) {
  const d = drone, S = pro.pid, C = pro.cfg.pid, P = PRO.PID, n = Math.max(1, Math.ceil(dt * 480 - 1e-6)), h = dt / n, kM = 1 - Math.exp(-h / P.TAU), kL = 1 - Math.exp(-h * 60), kN = 1 - Math.exp(-h * 75);
  const unit = world.city && city.col ? city.col.S : 1, sink = -(d.vel.x * _up.x + d.vel.y * _up.y + d.vel.z * _up.z) * unit, wash = pro.cfg.wash * clamp((sink - 2) / 6, 0, 1) * clamp(d.thrust / G, 0, 1.5);      // she sinks through the air her propellers have just stirred
  const w = { pitch: d.pr, roll: d.rr, yaw: d.yawRate };
  for (let s = 0; s < n; s++) for (const a of PRO.AXES) {
    const g = C[a], e = sp[a] - w[a]; S.lp[a] += (sp[a] - S.lp[a]) * kL;
    const relax = clamp(1 - Math.abs(sp[a] - S.lp[a]) / 0.7, 0, 1), lim = P.LIM[a];
    let u = P.KP[a] * g[0] * e + S.i[a] - P.KD * g[2] * S.m[a];
    if (Math.abs(u) < lim) S.i[a] = clamp(S.i[a] + P.KI[a] * g[1] * e * h * relax, -30, 30);
    u = clamp(u, -lim, lim); S.m[a] += (u - S.m[a]) * kM;
    if (wash > 0) S.n[a] += ((Math.random() * 2 - 1) * (a === 'yaw' ? 14 : 55) * wash - S.n[a]) * kN; else S.n[a] *= 1 - kN;
    w[a] += (S.m[a] + S.n[a]) * h;
  }
  d.pr = w.pitch; d.rr = w.roll; d.yawRate = w.yaw;
}
function proPidReset() { const S = pro.pid; for (const a of PRO.AXES) S.i[a] = S.m[a] = S.lp[a] = S.n[a] = 0; }
/* acro: body rates from the sticks through the rate loop, attitude kept as a quaternion, thrust straight from the gas */
function flyAcro(dt) {
  const d = drone, C = pro.cfg, air = d.grounded && d.thrust < G * 0.9 ? 0.15 : 1;
  _up.set(0, 1, 0).applyQuaternion(d.quat);
  if (d.landed) { d.quat.slerp(_q.setFromEuler(_e.set(0, d.yaw, 0)), 1 - Math.exp(-8 * dt)); d.pr = d.rr = 0; d.yawRate = damp(d.yawRate, -proRate(input.yaw, 'yaw') * DEG, 12, dt); proPidReset(); d.quat.multiply(_q.setFromEuler(_e.set(0, d.yawRate * dt, 0))).normalize(); }      // on the ground she sits level, ready to leave
  else { proPid(dt, { pitch: -proRate(input.pitch, 'pitch') * DEG * air, roll: -proRate(input.roll, 'roll') * DEG * air, yaw: -proRate(input.yaw, 'yaw') * DEG }); d.quat.multiply(_q.setFromEuler(_e.set(d.pr * dt, d.yawRate * dt, d.rr * dt))).normalize(); }
  _e.setFromQuaternion(d.quat, 'YXZ'); d.pitch = _e.x; d.yaw = _e.y; d.roll = _e.z; _up.set(0, 1, 0).applyQuaternion(d.quat);
  // a radio gives the whole travel of its gas stick, through the throttle curve; keys, pads and touch sticks spring back to the middle, which is made the hover
  const radio = pro.radio && pro.thr !== null, it = input.throttle, t = radio ? C.idle + (1 - C.idle) * proThr(pro.thr) : clamp(it >= 0 ? (1 + (C.twr - 1) * it) / C.twr : (1 + it) / C.twr, 0, 1);
  d.thrust = damp(d.thrust, d.landed && (radio ? pro.thr < 0.04 : it < 0.08) ? 0 : G * C.twr * t, 24, dt);
  const sp = d.vel.length(); d.vel.addScaledVector(_up, d.thrust * dt); d.vel.y -= G * dt; d.vel.addScaledVector(d.vel, -(0.3 + 0.1 * sp) * C.drag * dt);
}
const proRaw = () => settings.mode === 'manual' || settings.mode === 'acro';                      // the two ways of flying where nothing levels or aims for the pilot
const proAngle = () => (pro.on ? pro.cfg.angle * DEG : 0.86);                                     // how far the manual mode lets her lean

/* ---- a radio plugged in: said at once, so that a pilot knows the browser has seen it (it shows a device only once a stick has moved) */
const proShort = (id) => String(id || 'sans nom').replace(/\s*\((STANDARD GAMEPAD )?Vendor:.*$/i, '').slice(0, 38) || 'sans nom';
window.addEventListener('gamepadconnected', (e) => {
  const g = e.gamepad, radio = g.mapping !== 'standard' && g.axes.length >= 4; pro.seen = g.id;
  if (pro.on && radio && (pro.cfg.radio === 'pad' || (pro.cfg.radio === 'custom' && pro.cfg.dev && pro.cfg.dev !== g.id))) toast(`Radio vue : ${proShort(g.id)} · menu, « Pilote Pro », « Assigner les manches »`);
  else toast(`${radio ? 'Radio' : 'Manette'} vue : ${proShort(g.id)}`);
  proUi();
});
window.addEventListener('gamepaddisconnected', (e) => { toast(`Débranchée : ${proShort(e.gamepad.id)}`); proUi(); });

/* ---- assigning a radio by hand: one stick after the other, the axis that moves is the stick.
   The gas is found by its travel, from one end to the other and held at the top: that works whether the stick stays where it is put
   or springs back to the middle. The three others are found by their throw from the rest position. */
function proWizard() {
  if (pro.wiz) { clearInterval(pro.wiz.timer); pro.wiz = null; proUi(); return; }
  const gp = proPad(); if (!gp) { toast('Aucune radio vue : branchez-la en USB, allumée, et bougez un manche'); return; }
  const W = pro.wiz = { i: 0, map: {}, dev: gp.id, base: gp.axes.slice(), lo: gp.axes.slice(), hi: gp.axes.slice(), hold: 0, rest: 0, timer: 0, last: performance.now() };
  W.timer = setInterval(() => {
    const now = performance.now(), h = Math.min(0.5, (now - W.last) / 1000); W.last = now;                                    // real time: a busy page ticks late
    const g = proPads().find((x) => x.id === W.dev); if (!g) return; const A = g.axes, [key] = PRO.STEPS[W.i], used = new Set(Object.values(W.map).map((m) => m[0]));
    if (W.rest > 0) { W.rest -= h; if (W.rest <= 0) { W.base = A.slice(); W.lo = A.slice(); W.hi = A.slice(); } proUi(); return; }       // between two sticks: let go, then the rest position is read again
    let best = -1, span = 0; for (let a = 0; a < A.length; a++) { W.lo[a] = Math.min(W.lo[a], A[a]); W.hi[a] = Math.max(W.hi[a], A[a]); const s = key === 'thr' ? W.hi[a] - W.lo[a] : Math.abs(A[a] - W.base[a]); if (!used.has(a) && s > span) { span = s; best = a; } }
    const atEnd = best >= 0 && (W.hi[best] - A[best] < 0.12 || A[best] - W.lo[best] < 0.12), ok = key === 'thr' ? span > 1.2 && atEnd : span > 0.6; W.hold = best >= 0 && ok ? W.hold + h : 0;
    if (W.hold >= 0.5) {
      if (key === 'thr') W.map.thr = [best, W.hi[best] - A[best] < A[best] - W.lo[best] ? 1 : -1, +W.lo[best].toFixed(3), +W.hi[best].toFixed(3)];
      else { const s = Math.sign(A[best] - W.base[best]) || 1, half = Math.abs(A[best] - W.base[best]); W.map[key] = [best, s, +(W.base[best] - half).toFixed(3), +(W.base[best] + half).toFixed(3)]; }
      W.i++; W.hold = 0; W.rest = 1.2;
      if (W.i >= PRO.STEPS.length) { clearInterval(W.timer); pro.cfg.map = W.map; pro.cfg.dev = W.dev; pro.cfg.radio = 'custom'; pro.wiz = null; proSave(); toast('Radio assignée : essayez les manches, les barres doivent suivre'); } }
    proUi();
  }, 50);
  proUi();
}

/* ---- the page of flight settings (the button « Pilote Pro » of the menu): one card per subject, numbers typed or stepped */
function proBuild() {
  const B = $('pro-body'), U = pro.ui = { sync: [], max: {} }, C = () => pro.cfg, el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids); return e; };
  const sel = (id, opts) => { const s = el('select', { id }); for (const [v, t] of opts) s.append(el('option', { value: v, textContent: t })); return s; };
  const card = (title, cls, ...kids) => el('section', { className: 'pro-card ' + (cls || '') }, el('h3', { textContent: title }), ...kids);
  const num = (label, min, max, step, get, set, list) => { const i = el('input', { type: 'number', min, max, step, value: get(), ariaLabel: label, title: label }); i.addEventListener('input', () => { const v = +i.value; if (i.value === '' || !Number.isFinite(v)) return; set(clamp(v, min, max)); proSave(); proDraw(); });
    i.addEventListener('change', () => { i.value = get(); }); (list || U.sync).push(() => { if (document.activeElement !== i) i.value = get(); }); return i; };
  const slide = (label, min, max, step, get, set, unit) => { const out = el('output'), r = el('input', { type: 'range', min, max, step, value: get() }), show = () => { out.textContent = `${(+r.value).toLocaleString('fr-FR')}${unit || ''}`; }; r.addEventListener('input', () => { set(+r.value); show(); proSave(); proDraw(); }); show(); U.sync.push(() => { r.value = get(); show(); }); return el('label', { className: 'pro-row' }, el('span', { textContent: label }), r, out); };
  const head = (...names) => names.map((n) => el('b', { textContent: n }));
  // radio
  U.radio = sel('pro-radio', Object.entries(PRO.RADIOS).map(([k, v]) => [k, v[0]])); U.radio.addEventListener('change', () => { if (U.radio.value === 'custom' && !C().map) { proWizard(); U.radio.value = C().radio; return; } C().radio = U.radio.value; proSave(); proUi(); });
  U.assign = el('button', { type: 'button', textContent: 'Assigner les manches…' }); U.assign.addEventListener('click', proWizard);
  U.live = el('p', { className: 'pro-live' }); U.step = el('p', { className: 'pro-step', hidden: true }); U.sticks = el('canvas', { width: 250, height: 110, className: 'pro-sticks' });
  // rates: a table per axis, the top speed each line gives, the three curves
  U.model = sel('pro-model', [['bf', 'Betaflight'], ['act', 'Actual']]); U.model.addEventListener('change', () => { C().model = U.model.value; proSave(); rates(); proUi(); });
  U.rates = el('div', { className: 'pro-grid g5' }); U.curve = el('canvas', { width: 300, height: 170, className: 'pro-curve' });
  const rates = () => { const act = C().model === 'act', key = act ? 'act' : 'bf', lim = act ? [[10, 400, 5], [100, 1600, 10], [0, 1, 0.05]] : [[0.1, 2.55, 0.01], [0, 0.99, 0.01], [0, 1, 0.01]], names = act ? ['Centre', 'Max', 'Expo'] : ['RC Rate', 'Rate', 'RC Expo'];
    U.rates.textContent = ''; U.rs = []; U.rates.append(el('span'), ...head(...names, 'Vitesse max'));
    for (const a of PRO.AXES) { U.max[a] = el('output'); U.rates.append(el('span', { textContent: PRO.AXIS_FR[a], style: `border-left:3px solid ${PRO.AXIS_COL[a]};padding-left:6px` }), ...[0, 1, 2].map((k) => num(`${PRO.AXIS_FR[a]} · ${names[k]}`, lim[k][0], lim[k][1], lim[k][2], () => C()[key][a][k], (v) => { C()[key][a][k] = v; }, U.rs)), U.max[a]); } };
  rates(); U.rebuild = rates;
  // sets of rates kept by name
  U.prof = el('select', { id: 'pro-prof' }); U.pname = el('input', { type: 'text', maxLength: 28, placeholder: 'Nom du profil', ariaLabel: 'Nom du profil de rates' });
  const btn = (text, fn) => { const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', fn); return b; };
  U.profs = () => { const cur = U.prof.value; U.prof.textContent = ''; for (const [k, v] of Object.entries(PRO.PROFILES)) U.prof.append(el('option', { value: 'b:' + k, textContent: v[0] })); for (const k of Object.keys(pro.profs)) U.prof.append(el('option', { value: 'u:' + k, textContent: '★ ' + k })); if ([...U.prof.options].some((o) => o.value === cur)) U.prof.value = cur; U.pdel.disabled = !U.prof.value.startsWith('u:'); };
  const keepProfs = () => store.set('drone-bureau-pro-profils', JSON.stringify(pro.profs));
  U.papply = btn('Appliquer le profil', () => { const v = U.prof.value, id = v.slice(2); if (v.startsWith('b:')) { const p = PRO.PROFILES[id]; C().model = 'bf'; PRO.AXES.forEach((a, i) => { C().bf[a] = p[i + 1].slice(); }); } else { const p = pro.profs[id]; if (!p) return; C().model = p.model; PRO.AXES.forEach((a, i) => { C()[p.model][a] = p.r[i].slice(); }); } proSave(); rates(); proUi(); toast('Rates appliqués'); });
  U.psave = btn('Sauvegarder le profil', () => { const name = U.pname.value.trim().slice(0, 28); if (!name) { U.pname.focus(); toast('Donnez un nom au profil'); return; } if (!pro.profs[name] && Object.keys(pro.profs).length >= 24) { toast('24 profils au plus : supprimez-en un'); return; } const m = C().model; pro.profs[name] = { model: m, r: PRO.AXES.map((a) => C()[m][a].slice()) }; keepProfs(); U.profs(); U.prof.value = 'u:' + name; U.pdel.disabled = false; U.pname.value = ''; toast(`Profil « ${name} » gardé`); });
  U.pdel = btn('Supprimer le profil', () => { const v = U.prof.value; if (!v.startsWith('u:')) return; delete pro.profs[v.slice(2)]; keepProfs(); U.profs(); });
  U.prof.addEventListener('change', () => { U.pdel.disabled = !U.prof.value.startsWith('u:'); }); U.profs();
  // the rate loop
  const pid = el('div', { className: 'pro-grid g4' }, el('span'), ...head('P', 'I', 'D'));
  for (const a of PRO.AXES) pid.append(el('span', { textContent: PRO.AXIS_FR[a] }), ...[0, 1, 2].map((k) => num(`${PRO.AXIS_FR[a]} · ${'PID'[k]}`, 0, 250, 1, () => C().pid[a][k], (v) => { C().pid[a][k] = Math.round(v); })));
  // gas
  const TH = ['Début', 'Fin', 'Mid', 'Expo'], gas = el('div', { className: 'pro-grid g4' }, ...TH.flatMap((n, k) => [el('b', { textContent: n }), num('Gaz · ' + n, 0, 100, 1, () => C().thr[k], (v) => { C().thr[k] = Math.round(v); })]));
  U.gcurve = el('canvas', { width: 300, height: 130, className: 'pro-curve' });
  U.reset = btn('Paramètres par défaut', () => { const keep = { radio: C().radio, map: C().map, dev: C().dev }; pro.cfg = Object.assign(proDefaults(), keep); proSave(); rates(); proUi(); toast('Rates, PID, gaz et drone remis aux valeurs par défaut'); });
  U.close = btn('Fermer', proClose);
  B.append(
    card('Radio', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Type' }), U.radio), el('div', { className: 'circ-btns' }, U.assign), U.step, U.sticks, U.live),
    card('Drone (mode Acro)', '', slide('Caméra FPV, inclinaison', 0, 60, 1, () => C().tilt, (v) => { C().tilt = v; }, '°'), slide('Poussée pour le poids', 1.8, 8, 0.1, () => C().twr, (v) => { C().twr = v; }, ' ×'), slide('Traînée', 0.4, 1.6, 0.05, () => C().drag, (v) => { C().drag = v; }, ' ×'), slide('Turbulences en descente', 0, 2, 0.1, () => C().wash, (v) => { C().wash = v; }, ' ×')),
    card('Rates', 'wide', el('label', { className: 'pro-row' }, el('span', { textContent: 'Modèle sélectionné' }), U.model), U.rates, U.curve),
    card('Profils de rates', '', U.prof, el('div', { className: 'circ-btns' }, U.papply), U.pname, el('div', { className: 'circ-btns' }, U.psave, U.pdel)),
    card('PID', '', pid, el('p', { className: 'pro-note', textContent: 'Une boucle de vitesse par axe. P bas : mou ; P haut avec peu de D : elle vibre. I tient contre les turbulences.' })),
    card('Mode stabilisé (Manuel)', '', el('label', { className: 'pro-row' }, el('span', { textContent: 'Angle limite' }), num('Angle limite', 20, 80, 1, () => C().angle, (v) => { C().angle = Math.round(v); }), el('output', { textContent: '°' }))),
    card('Gaz', '', gas, U.gcurve, el('label', { className: 'pro-row' }, el('span', { textContent: 'Ralenti des moteurs en vol' }), num('Ralenti des moteurs', 0, 0.2, 0.01, () => C().idle, (v) => { C().idle = v; }), el('output'))),
  );
  $('pro-foot').append(U.close, U.reset);
  setInterval(proLive, 100);
}
/* the curves: the three rates over the whole stick, and the throttle */
function proDraw() {
  const U = pro.ui; if (!U || $('proset').hidden) return; const ink = 'rgba(243,239,228,.3)';
  { const c = U.curve, x = c.getContext('2d'), W = c.width, H = c.height, top = Math.max(200, ...PRO.AXES.map((a) => Math.abs(proRate(1, a)))); x.clearRect(0, 0, W, H);
    x.strokeStyle = ink; x.lineWidth = 1; x.beginPath(); x.moveTo(W / 2 + 0.5, 0); x.lineTo(W / 2 + 0.5, H); x.moveTo(0, H / 2 + 0.5); x.lineTo(W, H / 2 + 0.5); x.stroke(); x.font = '11px ui-monospace, monospace'; x.fillStyle = 'rgba(243,239,228,.75)'; x.textAlign = 'right'; x.fillText(`${Math.round(top)} deg/s`, W / 2 - 5, 12);
    PRO.AXES.forEach((a, k) => { x.strokeStyle = PRO.AXIS_COL[a]; x.lineWidth = 2; x.globalAlpha = 0.9; x.beginPath(); for (let i = 0; i <= 80; i++) { const s = i / 40 - 1, y = H / 2 - proRate(s, a) / top * (H / 2 - 6) + (k - 1) * 0.8; i ? x.lineTo(i / 80 * (W - 4) + 2, y) : x.moveTo(2, y); } x.stroke(); }); x.globalAlpha = 1;
    for (const a of PRO.AXES) if (U.max[a]) U.max[a].textContent = String(Math.round(Math.abs(proRate(1, a)))); }
  { const c = U.gcurve, x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); x.strokeStyle = ink; x.lineWidth = 1; x.strokeRect(0.5, 0.5, W - 1, H - 1); x.beginPath(); x.moveTo(W / 2 + 0.5, 0); x.lineTo(W / 2 + 0.5, H); x.moveTo(0, H / 2 + 0.5); x.lineTo(W, H / 2 + 0.5); x.stroke();
    x.strokeStyle = '#ff7a1a'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 60; i++) { const y = H - 3 - proThr(i / 60) * (H - 6); i ? x.lineTo(i / 60 * (W - 4) + 2, y) : x.moveTo(2, y); } x.stroke(); }
}
/* what the browser sees, shown while the page is open: every device, its raw axes, and the four sticks as the game reads them */
function proLive() {
  const U = pro.ui; if (!U || $('proset').hidden) return; const all = proPads(), gp = proPad(), c = U.sticks, x = c.getContext('2d'), R = gp ? proRadio(gp) : null;
  x.clearRect(0, 0, c.width, c.height);
  for (const [k, cx] of [[0, 60], [1, 190]]) { x.strokeStyle = 'rgba(243,239,228,.6)'; x.lineWidth = 1; x.strokeRect(cx - 45.5, 9.5, 91, 91); x.setLineDash([3, 3]); x.beginPath(); x.moveTo(cx, 10); x.lineTo(cx, 100); x.moveTo(cx - 45, 55); x.lineTo(cx + 45, 55); x.stroke(); x.setLineDash([]);
    if (R) { const sx = k ? R.roll : R.yaw, sy = k ? R.pitch : R.thr * 2 - 1; x.fillStyle = '#ff7a1a'; x.beginPath(); x.arc(cx + sx * 42, 55 - sy * 42, 5, 0, 6.2832); x.fill(); } }
  if (!all.length) { const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    U.live.textContent = 'Aucune radio ni manette vue. ' + (safari ? 'Safari ne montre pas les radios USB : ouvrez le jeu dans Chrome, Edge ou Firefox.' : 'Branchez-la en USB, allumée, puis bougez un manche à fond : le navigateur ne la montre qu\'après. Cette page doit rester au premier plan.'); return; }
  const line = (g) => `${proShort(g.id)} · ${g.axes.length} axes, ${g.buttons.length} boutons` + (g.axes.length < 4 ? ' (pas assez d\'axes pour une radio)' : '');
  let t = all.map(line).join('  |  ');
  if (gp) { t += ` · axes ${Array.from(gp.axes, (v, i) => `${i}:${v >= 0 ? '+' : ''}${v.toFixed(2)}`).join(' ')}`; t += R ? ` · gaz ${Math.round(R.thr * 100)} %` : pro.cfg.radio === 'pad' ? (gp.mapping !== 'standard' ? ' · pas encore assignée : « Assigner les manches »' : ' · lue comme une manette de jeu') : ' · pas assez d\'axes pour ce réglage'; }
  U.live.textContent = t;
}
function proOpen() { if (!pro.on) return; $('proset').hidden = false; proUi(); pro.ui.close.focus?.(); $('proset').scrollTop = 0; }
function proClose() { if (pro.wiz) proWizard(); $('proset').hidden = true; $('btn-pro').focus?.(); }
function proUi() {
  $('btn-pro').hidden = !pro.on; $('mode-acro').hidden = !pro.on; $('rp-4k').hidden = !pro.on; if (!pro.on || $('proset').hidden) return; if (!pro.ui) proBuild(); const U = pro.ui, W = pro.wiz;
  U.radio.value = pro.cfg.radio; U.model.value = pro.cfg.model; U.sync.forEach((f) => f()); U.rs.forEach((f) => f()); U.assign.textContent = W ? 'Annuler l\'assignation' : 'Assigner les manches…';
  U.step.hidden = !W; if (W) U.step.textContent = W.rest > 0 ? `${W.i} sur 4 · relâchez les manches…` : `${W.i + 1} sur 4 · ${PRO.STEPS[W.i][1]}, et tenez-le une demi-seconde`;
  proDraw();
}
$('btn-pro').addEventListener('click', proOpen);
$('proset').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); proClose(); } else e.stopPropagation(); });

/* ---- a replay written to a film, frame after frame (the button « Export 4K » of the replay)
   Not a recording of the screen: the renderer is set to the size of the film (3840 × 2160, or the largest the browser's encoder takes),
   the replay is stepped a thirtieth of a second at a time however long each frame takes to draw, and every frame goes through WebCodecs
   into an MP4 (vendor/mp4-muxer, MIT). Written straight to a file the pilot chooses where the browser allows it, otherwise kept in
   memory and downloaded. No sound. A second press stops it and keeps what is done. */
async function proExport(opt = {}) {
  if (pro.exp) { pro.exp.stop = true; return null; }
  if (game.state !== 'replay') return null;
  if (!window.VideoEncoder || !window.VideoFrame) { toast('Ce navigateur ne sait pas encoder un film image par image : il faut Chrome ou Edge sur ordinateur'); return null; }
  const fps = opt.fps || 30, sizes = opt.w ? [[opt.w, opt.h]] : [[3840, 2160], [2560, 1440], [1920, 1080]]; let cfg = null;
  for (const [w, h] of sizes) { for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.42E01F', 'vp09.00.51.08', 'vp09.00.40.08']) { const c = { codec, width: w, height: h, bitrate: opt.bitrate || Math.round(w * h * fps * 0.14), framerate: fps }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break; } } catch { /* next */ } } if (cfg) break; }
  if (!cfg) { toast('Aucun encodeur vidéo utilisable dans ce navigateur'); return null; }
  const W = cfg.width, H = cfg.height, name = `tarpin-haut-replay-${W}x${H}.mp4`; let handle = null;
  if (window.showSaveFilePicker && !opt.memory) { try { handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Film MP4', accept: { 'video/mp4': ['.mp4'] } }] }); } catch (e) { if (e && e.name === 'AbortError') return null; handle = null; } }
  let MX; try { MX = await import(new URL('vendor/mp4-muxer/mp4-muxer.mjs', document.baseURI).href); } catch (e) { console.error(e); toast('Le module d\'écriture du film n\'a pas pu être chargé'); return null; }
  if (game.state !== 'replay' || pro.exp) return null;
  const stream = handle ? await handle.createWritable() : null, target = stream ? new MX.FileSystemWritableFileStreamTarget(stream) : new MX.ArrayBufferTarget();
  const muxer = new MX.Muxer({ target, video: { codec: cfg.codec.startsWith('avc') ? 'avc' : 'vp9', width: W, height: H, frameRate: fps }, fastStart: stream ? false : 'in-memory' });
  let err = null; const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { err = e; } }); enc.configure(cfg);
  const X = pro.exp = { stop: false, now: 0, n: 0 }, pr = renderer.getPixelRatio(), max = Math.min(opt.sec || 90, rp.dur), btn = $('rp-4k'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); if (fx.composer) { fx.composer.setPixelRatio(1); fx.composer.setSize(W, H); }
  seekReplay(0, false); rp.paused = false; rp.speed = 1; X.now = last = performance.now();
  try {
    for (let i = 0; i < max * fps * 4 && !X.stop && !err && game.state === 'replay'; i++) {
      X.now += 1000 / fps; frame(X.now);
      const vf = new VideoFrame(renderer.domElement, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); X.n = i + 1;
      if (i % 3 === 0) btn.textContent = `Export ${Math.min(99, Math.round(rp.t / max * 100))} % · arrêter`;
      while (enc.encodeQueueSize > 3) await wait(4); await wait(0);
      if (rp.t >= max - 1.5 / fps) break;
    }
  } finally { renderer.setPixelRatio(pr); resize(); last = performance.now(); pro.exp = null; btn.textContent = 'Export 4K'; }
  try { await enc.flush(); enc.close(); muxer.finalize(); if (err) throw err;
    if (stream) { await stream.close(); toast(`Film écrit : ${X.n} images en ${W} × ${H}`); return { frames: X.n, w: W, h: H, codec: cfg.codec, file: true }; }
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    if (!opt.keep) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast(`Film prêt : ${X.n} images en ${W} × ${H}, ${(blob.size / 1e6).toFixed(1)} Mo`); }
    return { frames: X.n, w: W, h: H, codec: cfg.codec, bytes: blob.size, blob: opt.keep ? blob : null, head: new TextDecoder().decode(new Uint8Array(await blob.slice(4, 12).arrayBuffer())) };
  } catch (e) { console.error(e); try { if (stream) await stream.abort(); } catch { /* gone */ } toast(`L'export a échoué (${e.message || e})`); return null; }
}
$('rp-4k').addEventListener('click', () => { proExport(); });

/* === 39-ecran.js === */
/* ------------------------------------------------------------------ what the pilot reads in flight: the FPV screen of the acro mode, a mini-map, a landing camera
   - The FPV screen (`fosd`): in acro the corners of the usual display give way to what an FPV pilot's goggles show: the mode and the
     battery top left, the clock and the gate top centre, a compass tape, the true horizon between two side bars, the two sticks at the bottom. Mode, altitude and speed stay where they
     always are, bottom right. Drawn on one canvas over the view.
   - The mini-map (`mini`, key I, a switch in the menu): a disc, the craft at its centre and the way it points at the top. Over a city it
     is the level's aerial photo (the one of the start map), wider the higher one flies; in a room, the walls. Gates, the delivery to
     make and the start are marked, pushed to the rim when they are off the disc.
   - The landing camera (`atterr`, key U, a switch in the menu): a second view straight down from under the craft, shown by itself when
     it comes down slowly near the ground and gone once it has landed or left. It is drawn into a corner of the same canvas after the
     frame (the scene a second time, shadows not redone), so it costs frames only while it shows. Not on the scooter. */
const fosd = { cv: null, g: null, on: false, air: 0, used: 0, volt: 16.8, w: 0, h: 0 };
const mini = { cv: null, g: null, img: null, imgFor: '', rad: 300, t: 0 };
const atterr = { cam: new THREE.PerspectiveCamera(80, 1, 0.02, 4000), on: false, down: 0, box: [0, 0, 0], h: 0 };
settings.mini = (store.get('drone-bureau-minicarte') || (window.matchMedia?.('(pointer: coarse)').matches ? 'non' : 'oui')) === 'oui';
settings.atterr = (store.get('drone-bureau-atterrissage') || (window.matchMedia?.('(pointer: coarse)').matches ? 'non' : 'oui')) === 'oui';      // both are off at first on a phone: the screen is small and the second view costs frames
GAME_KEYS.add('KeyI'); GAME_KEYS.add('KeyU');
const ecranUnit = () => (world.city && city.col ? city.col.S : 1);                                   // metres in a game unit
/* height of the craft over what lies under it (ground, roof, deck of a bridge), in game units */
function ecranAlt() { const d = drone, y = d.pos.y - craftR(); if (!world.city || !world.groundAt) return Math.max(0, y); const s = world.surfAt ? world.surfAt(d.pos.x, d.pos.z) : -1e9, g = groundUnder(d.pos); return Math.max(0, y - (s <= y + 0.05 ? Math.max(s, g) : g)); }
function setMini(on) { settings.mini = on; store.set('drone-bureau-minicarte', on ? 'oui' : 'non'); const b = $('btn-mini'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Mini-carte : affichée' : 'Mini-carte : masquée'; }
function setAtterr(on) { settings.atterr = on; store.set('drone-bureau-atterrissage', on ? 'oui' : 'non'); const b = $('btn-atterr'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Caméra d\'atterrissage : automatique' : 'Caméra d\'atterrissage : coupée'; if (!on) atterr.on = false; }
$('btn-mini').addEventListener('click', () => setMini(!settings.mini)); $('btn-atterr').addEventListener('click', () => setAtterr(!settings.atterr));
window.addEventListener('keydown', (e) => {
  if (game.state !== 'play' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyI') { setMini(!settings.mini); toast(settings.mini ? 'Mini-carte affichée' : 'Mini-carte masquée'); }
  else if (e.code === 'KeyU' && !isCar()) { setAtterr(!settings.atterr); toast(settings.atterr ? 'Caméra d\'atterrissage : elle paraît seule en descente près du sol' : 'Caméra d\'atterrissage coupée'); }
});

/* ---- the FPV screen of the acro mode */
function fosdText(g, t, x, y, size, align = 'left', col = '#fff') {
  g.font = `${size.toFixed(1)}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`; g.textAlign = align; g.textBaseline = 'middle';
  g.lineWidth = Math.max(2, size * 0.16); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
}
const fosdClock = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(ms).padStart(3, '0')}`; };
function fosdFrame(dt) {
  const d = drone, on = hudLive() && settings.craft === 'quad' && settings.mode === 'acro' && d.state !== 'held', O = $('osd');
  if (on !== fosd.on) { fosd.on = on; O.classList.toggle('fpv', on); $('fosd').hidden = !on; }
  if (!on) return;
  const cv = fosd.cv || (fosd.cv = $('fosd')), W = window.innerWidth, H = window.innerHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1);
  if (fosd.w !== Math.round(W * dpr) || fosd.h !== Math.round(H * dpr)) { fosd.w = cv.width = Math.round(W * dpr); fosd.h = cv.height = Math.round(H * dpr); fosd.g = cv.getContext('2d'); }
  const g = fosd.g, u = clamp(Math.min(H / 720, W / 900), 0.62, 1.7), cx = W / 2, cy = H / 2, unit = ecranUnit();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  // the battery of the flight: four cells that sag with the gas and empty over some six minutes; a pack costs nothing here, it is only read
  const thr = clamp(d.thrust / (G * pro.cfg.twr), 0, 1); if (d.landed && d.thrust < 0.5) { if (fosd.air > 20) { fosd.used = 0; fosd.air = 0; } } else { fosd.air += dt; fosd.used = Math.min(1, fosd.used + dt * (0.12 + 0.88 * thr * thr) / 150); }
  fosd.volt = damp(fosd.volt, 16.8 - 2.4 * fosd.used - 1.1 * thr, 3, dt);
  // top left: the mode in its box, the battery
  { const x = 22 * u, y = 34 * u, bw = 78 * u, bh = 30 * u; g.lineWidth = 2 * u; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeRect(x - 1, y - bh / 2 - 1, bw + 2, bh + 2); g.strokeStyle = '#fff'; g.beginPath(); g.roundRect(x, y - bh / 2, bw, bh, 9 * u); g.stroke();
    fosdText(g, 'ACRO', x + bw / 2, y + u, 20 * u, 'center'); const low = fosd.volt < 14.2; fosdText(g, `${fosd.volt.toFixed(1)}V`, x + bw + 18 * u, y + u, 17 * u, 'left', low ? '#ff5a4a' : '#fff');
    const bx = x + bw + 76 * u; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * u; g.strokeRect(bx, y - 7 * u, 26 * u, 14 * u); g.fillStyle = low ? '#ff5a4a' : '#fff'; g.fillRect(bx + 26 * u, y - 3 * u, 2.5 * u, 6 * u); g.fillRect(bx + 2 * u, y - 5 * u, 22 * u * clamp(1 - fosd.used, 0.04, 1), 10 * u); }
  // top centre: the clock of the course (or of the flight), the gate and the time since the last one
  { const gates = world.gates.length, lv = livOn(), t = lv ? liv.clock : gates ? game.time : fosd.air, lap = gates ? game.time - (game.splits[game.splits.length - 1] || 0) : 0;
    fosdText(g, fosdClock(Math.max(0, t)), cx, 34 * u, 26 * u, 'center');
    fosdText(g, lv ? `SERVICE · ${liv.n} LIVRÉ${liv.n > 1 ? 'S' : ''}` : gates ? `PORTE ${Math.min(game.next + 1, gates)}/${gates}   ${fosdClock(lap)}` : 'VOL LIBRE', cx, 62 * u, 15 * u, 'center'); }
  // the compass tape: the heading at its middle, a mark every 15 degrees, the four winds named
  { const hd = ((-d.yaw / DEG) % 360 + 360) % 360, y = Math.max(104 * u, H * 0.17), half = 150 * u, pxDeg = half / 67.5, N = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' };
    for (let a = Math.ceil((hd - 67.5) / 15) * 15; a <= hd + 67.5; a += 15) { const x = cx + (a - hd) * pxDeg, n = ((a % 360) + 360) % 360, big = n % 90 === 0;
      if (big) fosdText(g, N[n], x, y, 21 * u, 'center'); else { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 1.5 * u, y - (n % 45 ? 5 : 8) * u - 1, 3 * u, (n % 45 ? 10 : 16) * u + 2); g.fillStyle = '#fff'; g.fillRect(x - u, y - (n % 45 ? 5 : 8) * u, 2 * u, (n % 45 ? 10 : 16) * u); } }
    fosdText(g, '▾', cx, y - 20 * u, 14 * u, 'center'); }
  // the side bars, and between them the true horizon as the camera sees it
  { const half = Math.min(170 * u, W * 0.3), top = H * 0.42, bot = H * 0.76; g.fillStyle = '#fff';
    for (const sx of [-1, 1]) for (let i = 0; i <= 10; i++) { const y = top + (bot - top) * i / 10, long = i % 5 === 0, w = (long ? 11 : 6) * u, x = cx + sx * half - (sx < 0 ? w : 0); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - 1, y - 2.5 * u - 1, w + 2, 5 * u + 2); g.fillStyle = '#fff'; g.fillRect(x, y - 2.5 * u, w, 5 * u); }
    camera.matrixWorld.extractBasis(_cr, _cu, _cf); const roll = Math.atan2(_cr.y, _cu.y), off = Math.asin(clamp(-_cf.y, -1, 1)) * H / (camera.fov * DEG);
    if (Math.abs(off) < H * 0.42) { g.save(); g.translate(cx, cy); g.rotate(roll); g.translate(0, off); g.setLineDash([14 * u, 9 * u]); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(-half * 0.72, 0); g.lineTo(-26 * u, 0); g.moveTo(26 * u, 0); g.lineTo(half * 0.72, 0); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.restore(); }
    g.setLineDash([]); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(cx, cy, 8 * u, 0, 6.2832); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 8 * u, 0, 6.2832); g.moveTo(cx, cy + 8 * u); g.lineTo(cx, cy + 14 * u); g.moveTo(cx - 8 * u, cy); g.lineTo(cx - 14 * u, cy); g.moveTo(cx + 8 * u, cy); g.lineTo(cx + 14 * u, cy); g.stroke(); }
  // bottom: the two sticks, gas and yaw on the left, pitch and roll on the right
  { const s = 78 * u, gap = 14 * u, y = H - 46 * u - s, radio = pro.radio && pro.thr !== null, L = [input.yaw, radio ? pro.thr * 2 - 1 : input.throttle], R = [input.roll, input.pitch];
    for (const [k, P] of [[0, L], [1, R]]) { const x = cx + (k ? gap / 2 : -gap / 2 - s); g.fillStyle = 'rgba(10,14,18,.28)'; g.fillRect(x, y, s, s); g.setLineDash([5 * u, 4 * u]); g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(x + s / 2, y); g.lineTo(x + s / 2, y + s); g.moveTo(x, y + s / 2); g.lineTo(x + s, y + s / 2); g.stroke(); g.setLineDash([]);
      const px = x + s / 2 + clamp(P[0], -1, 1) * (s / 2 - 5 * u), py = y + s / 2 - clamp(P[1], -1, 1) * (s / 2 - 5 * u); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(px, py, 5 * u, 0, 6.2832); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#fff'; g.beginPath(); g.arc(px, py, 5 * u, 0, 6.2832); g.stroke(); }
    fosdText(g, `GAZ ${Math.round(thr * 100)} %`, cx, y + s + 15 * u, 13 * u, 'center');
    if (rec.on) { const ry = H * 0.8; g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(30 * u, ry, 6 * u, 0, 6.2832); g.fill(); fosdText(g, 'Rec.', 42 * u, ry + u, 16 * u, 'left', '#ff5a4a'); } }
}

/* ---- the mini-map */
function miniImage() {
  const id = world.cityId; if (!departOk()) return null; if (depart.img && depart.imgFor === id) return depart.img;
  if (mini.imgFor !== id) { mini.imgFor = id; mini.img = null; const im = new Image(); im.onload = () => { if (mini.imgFor === id) mini.img = im; }; im.src = MAPS[id].src; }
  return mini.img;
}
function miniFrame(dt) {
  const cv = mini.cv || (mini.cv = $('minimap')), d = drone, on = settings.mini && hudLive() && d.state !== 'held';
  if (cv.hidden === on) { cv.hidden = !on; mini.snap = true; } if (!on) return;
  const css = cv.clientWidth || 160, dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(css * dpr); if (cv.width !== px) { cv.width = cv.height = px; mini.g = cv.getContext('2d'); }
  const g = mini.g || (mini.g = cv.getContext('2d')), R = css / 2, unit = ecranUnit(), outdoors = world.city && !!world.groundAt;
  const want = outdoors ? clamp(170 + ecranAlt() * unit * 2.4, 170, 900) : 7; mini.rad = mini.snap || mini.out !== outdoors ? want : damp(mini.rad, want, 2.5, dt); mini.snap = false; mini.out = outdoors;                      // metres from the centre to the rim: wider from higher up
  const k = (R - 3) / (mini.rad / unit), yaw = d.yaw, X = d.pos.x, Z = d.pos.z, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (x, z) => { const dx = (x - X) * k, dz = (z - Z) * k; return [dx * c - dz * s, dx * s + dz * c]; };             // level axes -> the disc, the craft's nose up
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, css, css); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 6.2832); g.clip(); g.fillStyle = outdoors ? '#16242f' : 'rgba(12,24,34,.72)'; g.fillRect(0, 0, css, css);
  g.translate(R, R); g.save(); g.rotate(yaw); g.scale(k, k); g.translate(-X, -Z);
  const im = outdoors ? miniImage() : null;
  if (im) { const B = departBox(), bw = B[2] - B[0], bh = B[3] - B[1], m = (R / k) * 1.45, x0 = Math.max(B[0], X - m), z0 = Math.max(B[1], Z - m), x1 = Math.min(B[2], X + m), z1 = Math.min(B[3], Z + m);
    if (x1 > x0 && z1 > z0) { g.imageSmoothingQuality = 'high'; g.drawImage(im, (x0 - B[0]) / bw * im.naturalWidth, (z0 - B[1]) / bh * im.naturalHeight, (x1 - x0) / bw * im.naturalWidth, (z1 - z0) / bh * im.naturalHeight, x0, z0, x1 - x0, z1 - z0); } }
  else if (!outdoors) { const b = world.bounds; g.lineWidth = 2 / k; g.strokeStyle = 'rgba(243,239,228,.8)'; g.strokeRect(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z);
    g.fillStyle = 'rgba(243,239,228,.16)'; for (const o of world.colliders) if (o.max[1] - o.min[1] > 0.35 && o.min[1] < 1.2) g.fillRect(o.min[0], o.min[2], o.max[0] - o.min[0], o.max[2] - o.min[2]); }
  g.restore();
  // marks: pushed to the rim when they are further than the disc shows
  const mark = (x, z, draw) => { let [mx, my] = at(x, z); const r = Math.hypot(mx, my), lim = R - 9, far = r > lim; if (far) { mx *= lim / r; my *= lim / r; } draw(mx, my, far); };
  const dot = (col, rad, ring) => (mx, my, far) => { g.beginPath(); g.arc(mx, my, far ? rad * 0.7 : rad, 0, 6.2832); if (ring) { g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,14,20,.8)'; g.stroke(); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(8,14,20,.85)'; g.stroke(); } };
  mark(world.spawn.pos.x, world.spawn.pos.z, dot('#fff', 4.5, true));
  const gates = world.gates; for (let i = gates.length - 1; i >= 0; i--) if (i !== game.next) mark(gates[i].pos.x, gates[i].pos.z, dot(i < game.next ? 'rgba(243,239,228,.45)' : '#f3efe4', 2.6));
  if (gates[game.next] && !livOn()) mark(gates[game.next].pos.x, gates[game.next].pos.z, dot('#ff7a1a', 5.5));
  if (livOn() && liv.zone && liv.order) mark(liv.zoneAt.x, liv.zoneAt.z, dot(liv.state === 'drop' ? '#35d07f' : '#ff7a1a', 5.5));
  if (!world.city || world.monde) { if (dog.root.visible) mark(dog.pos.x, dog.pos.z, dot('#ffc629', 3.2)); }
  // the craft, the north, the scale
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#0b0e12'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3.5); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
  g.restore(); g.lineWidth = 2; g.strokeStyle = 'rgba(243,239,228,.75)'; g.beginPath(); g.arc(R, R, R - 2, 0, 6.2832); g.stroke();
  const nx = R + s * (R - 12), ny = R - c * (R - 12); g.font = '700 11px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(8,14,20,.8)'; g.beginPath(); g.arc(nx, ny, 8, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.fillText('N', nx, ny + 0.5);
  g.font = '10px "Share Tech Mono", ui-monospace, monospace'; g.lineWidth = 3; g.strokeStyle = 'rgba(8,14,20,.8)'; const lab = mini.rad >= 100 ? `${Math.round(mini.rad / 10) * 10} m` : `${mini.rad.toFixed(0)} m`; g.strokeText(lab, R, css - 13); g.fillStyle = '#f3efe4'; g.fillText(lab, R, css - 13);
}

/* ---- the landing camera */
function atterrWanted(dt) {
  const A = atterr, d = drone; if (!settings.atterr || !hudLive() || isCar() || d.state !== 'fly' || clip.on || pro.exp || cine.on) { A.on = false; return false; }
  const unit = ecranUnit(), out = world.city && !!world.groundAt, sc = out ? 1 : 0.045, alt = ecranAlt() * unit, vy = d.vel.y * unit, hs = Math.hypot(d.vel.x, d.vel.z) * unit; A.h = alt;
  A.down = d.landed ? A.down + dt : 0;
  if (!A.on) { if (!d.landed && d.airT > 0.6 && ((alt < 14 * sc && vy < -0.4 * sc && hs < 7 * sc) || (alt < 4.5 * sc && hs < 3.5 * sc && vy < 0.3 * sc))) A.on = true; }
  else if (A.down > 1.1 || alt > 20 * sc || hs > 12 * sc || (vy > 1.2 * sc && alt > 5 * sc)) A.on = false;
  return A.on;
}
function atterrDraw(dt) {
  const A = atterr, el = $('atterr'), show = atterrWanted(dt); if (el.hidden === show) el.hidden = !show; if (!show) return;
  const d = drone, w = window.innerWidth, h = window.innerHeight, s = Math.round(clamp(Math.min(w, h) * 0.27, 132, 290)), x = w - s - 16, top = Math.round(clamp(h * 0.42, 150, h - s - 150)), unit = ecranUnit();
  if (A.box[0] !== x || A.box[1] !== top || A.box[2] !== s) { A.box = [x, top, s]; el.style.left = x + 'px'; el.style.top = top + 'px'; el.style.width = el.style.height = s + 'px'; }
  $('atterr-h').textContent = `${A.h < 10 ? A.h.toFixed(1).replace('.', ',') : Math.round(A.h)} m`; const vy = d.vel.y * unit; $('atterr-v').textContent = d.landed ? 'posé' : `${vy < -0.05 ? '↓' : vy > 0.05 ? '↑' : '·'} ${Math.abs(vy).toFixed(1).replace('.', ',')} m/s`;
  const C = A.cam; C.position.copy(d.pos); C.position.y -= craftR() * 0.85; C.quaternion.setFromEuler(_e.set(-Math.PI / 2, d.yaw, 0, 'YXZ')); C.near = Math.max(0.004, craftR() * 0.1); C.far = camera.far; C.updateProjectionMatrix(); C.updateMatrixWorld();
  const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setViewport(x, h - top - s, s, s); renderer.setScissor(x, h - top - s, s, s);
  try { renderer.render(scene, C); } finally { renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.shadowMap.autoUpdate = auto; }
}
function ecranFrame(dt) { fosdFrame(dt); miniFrame(dt); }

/* === 40-colin.js === */
/* ------------------------------------------------------------------ buildings dressed after the photographs of Matthieu Colin
   Two buildings of Marseille global that the packs hold as plain extruded outlines, found there by their number (see CLAUDE.md), get what
   his pictures show and an outline cannot say:
   - the FRAC (Kengo Kuma, boulevard de Dunkerque): its tower at the tip of the block and its main body along rue Vincent-Leblanc (both
     checked on a satellite view: the tower's panels show round its roof, the main body has the planted terrace): a skin of white glass panels set in a chequer a hand's breadth off the
     walls, each tilted its own way, from above the ground floor to past the roof line, lit a cold white at night;
   - the roof of the Cité radieuse: the parapet, the tall board-marked block of the lifts, the two flared ventilation stacks, the glazed box
     on stilts and its paddling pool in turquoise mosaic, the vault of the gymnasium, the wall of the open-air stage. Their places along the
     roof were read on a satellite view (looked at, not copied): from the north end, the stage wall, the gymnasium some 45 m in, the lifts and
     the stacks near the middle, the box on stilts some 20 m south of the middle and the pool south of it.
   A building is dressed only if the pack's record still has the height expected of it. */
const COLIN = { global: { frac: [[28477, 24, 38], [24746, 10, 20]], ndmont: [0, 7, 14], gare: [7766, 4816, 4815] }, 'global-s3': { radieuse: 1558 }, 'global-n1': { tower: true, marseillaise: [32, 115, 140] } };
function colinExtras(D, G, S, Bs, segs) {
  const C = COLIN[D.head.id]; if (!C) return;
  for (const [i, h0, h1] of C.frac || []) { const b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) colinFrac(G, S, b); }
  if (C.tower) {                                                                                                         // the CMA CGM tower in its own district: the tallest building there, the glass bodies set round its outline
    let best = null; for (const b of Bs) { const h = (b.eave - b.base) * S; if (h > 125 && (!best || h > (best.eave - best.base) * S)) best = b; }
    if (best) { const R = best.rings[0]; let len = 0, th = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > len) { len = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
      const ca = Math.cos(th), sa = Math.sin(th); for (const p of R) { const u = p[0] * ca + p[1] * sa, v = -p[0] * sa + p[1] * ca; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
      const um = (x0 + x1) / 2, vm = (z0 + z1) / 2, hl = (x1 - x0) / 2 * S, hw = (z1 - z0) / 2 * S, g = towerModel((best.eave - best.base) * S + 1.5, 0.985);      // the model: 36 m over its two bodies (X, set along the long side, as seen from the sea), 30 m deep (Z)
      g.scale.set(Math.max(1, hl * 2.2 / 36) / S, 1 / S, Math.max(1, hw * 2.2 / 30) / S); g.position.set(um * ca - vm * sa, best.base, um * sa + vm * ca); g.rotation.y = -th; G.add(g); farTower.real = true; if (farTower.g) farTower.g.visible = false; } }
  if (C.radieuse !== undefined) { const b = Bs[C.radieuse]; if (b && (b.eave - b.base) * S > 48) colinRadieuse(G, S, b, segs); }
  if (C.ndmont) { const [i, h0, h1] = C.ndmont, b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) colinNDMont(G, S, b, segs); }
  if (C.gare) { const [i, j, k] = C.gare, b = Bs[i], sh = Bs[j], hh = Bs[k], h = b ? (b.eave - b.base) * S : 0; if (h > 14 && h < 20 && sh && hh) colinGare(G, S, b, sh, hh, segs); }
  if (C.marseillaise) { const [i, h0, h1] = C.marseillaise, b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) colinMarseillaise(G, S, b); }
}
function colinInside(R, x, z) { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < (R[j][0] - R[i][0]) * (z - R[i][1]) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; }
function colinFrac(G, S, b) {
  const back = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.55, metalness: 0.15 });
  const R = b.rings[0], n = R.length, pw = 1.0 / S, ph = 1.4 / S, y0 = b.base + 3.8 / S, rows = Math.ceil((b.eave - y0 + 1.5 / S) / ph), M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(pw * 0.94, ph * 0.94, 0.05 / S), p3 = new V3();
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); if (len < pw * 1.5) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 / S, (a[1] + c[1]) / 2 + nz * 0.6 / S)) { nx = -nx; nz = -nz; }          // the side of the wall that looks out
    const cols = Math.floor(len / pw), yaw = Math.atan2(nx, nz);
    { const hW = b.eave - b.base, wall = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), back); wall.position.set((a[0] + c[0]) / 2 + nx * 0.12 / S, b.base + hW / 2, (a[1] + c[1]) / 2 + nz * 0.12 / S); wall.rotation.y = yaw; wall.receiveShadow = true; G.add(wall); }      // the wall behind the panels: pale and plain, in place of the photo of an ordinary front
    for (let k = 0; k < cols; k++) for (let j = 0; j < rows; j++) { if ((k + j + i) % 2) continue; const t = (k + 0.5) * len / cols;
      p3.set(a[0] + ux * t + nx * 0.42 / S, y0 + (j + 0.5) * ph, a[1] + uz * t + nz * 0.42 / S); e.set(((k * 7 + j * 3) % 3 - 1) * 0.15, yaw + (((k * 5 + j) % 4) - 1.5) * 0.1, 0, 'YXZ'); q.setFromEuler(e); m4.compose(p3, q, sc); M.push(m4.clone()); }
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xf1f4f6, roughness: 0.2, metalness: 0.08, envMapIntensity: 1.1, emissive: 0xcfe0ff, emissiveIntensity: 0 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, M.length);
  M.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.userData.noAO = true; G.add(im); amb.night.push({ mat, key: 'emissiveIntensity', day: 0, night: 0.6 });
}
function colinRadieuse(G, S, b, segs) {
  // the frame of the roof: along the longest side of the outline, centred on its extent (the corners are not spread evenly: their mean is not the middle)
  const R = b.rings[0]; let best = 0, th = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > best) { best = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  if (Math.sin(th) > 0) th += Math.PI;                                                                                  // +X of the roof: along the building, towards the north
  const ca = Math.cos(th), sa = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const u = p[0] * ca + p[1] * sa, v = -p[0] * sa + p[1] * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, cx = um * ca - vm * sa, cz = um * sa + vm * ca, L = (u1 - u0) / 2 * S, W = (v1 - v0) / 2 * S;       // the middle of the roof (game units), half length and half width (metres)
  const g = new THREE.Group(), std = (c, r = 0.9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), conc = std(0xbfb3a1), dark = std(0x23272b, 0.3, 0.4), frame = std(0x7a3b22, 0.7), pool = std(0x0d8a8c, 0.25, 0.1);
  const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const solid = (x, z, y1, r) => { const wx = cx + (x * ca - z * sa) / S, wz = cz + (x * sa + z * ca) / S; segs.push([wx, wz, wx, wz, b.eave, b.eave + y1 / S, r / S]); };
  box(L * 2, 1.6, 0.3, 0, 0, W - 0.15, conc); box(L * 2, 1.6, 0.3, 0, 0, -W + 0.15, conc); box(0.3, 1.6, W * 2, L - 0.15, 0, 0, conc); box(0.3, 1.6, W * 2, -L + 0.15, 0, 0, conc);          // the parapet
  box(8.5, 12, 8, -3, 0, -1.5, conc); box(0.12, 5, 0.12, -3, 12, -1.5, dark); solid(-3, -1.5, 12, 5.6);                                                                                       // the block of the lifts, its mast
  const prof = [[1.5, 0], [1.45, 3], [1.7, 6.5], [2.5, 9.2], [2.75, 9.6], [2.45, 9.6]].map(([r, y]) => new THREE.Vector2(r, y));
  for (const [x, z] of [[6, -4.5], [-12, 4]]) { const o = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), conc); o.position.set(x, 0, z); o.scale.set(1, 1, 0.72); o.castShadow = true; g.add(o); solid(x, z, 9.6, 2.4); }      // the ventilation stacks
  { const x = -21, z = -1.5; for (const px of [-6, 0, 6]) for (const pz of [-3, 3]) box(0.35, 3.2, 0.35, x + px, 0, z + pz, conc); box(15, 0.4, 8.5, x, 3.2, z, conc); box(15, 0.5, 8.5, x, 6.9, z, conc);                      // the box on stilts: slabs, glass, frames
    box(14.6, 3.3, 8.1, x, 3.6, z, dark); for (let k = 0; k <= 10; k++) box(0.12, 3.3, 8.3, x - 7.3 + k * 1.46, 3.6, z, frame); box(14.8, 0.12, 8.3, x, 5.2, z, frame); solid(x, z, 7.4, 6.5);
    box(12.4, 0.35, 8.6, x - 15, 0, 1, conc); box(11.6, 0.06, 7.8, x - 15, 0.35, 1, pool); }                                                                                              // the paddling pool
  { const o = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 22, 18, 1, false, 0, Math.PI), conc); o.rotation.z = Math.PI / 2; o.rotation.y = Math.PI / 2; o.position.set(L - 45, 0, 0); o.scale.set(1, 1, 0.95); o.castShadow = true; g.add(o); box(22, 2.2, 10.4, L - 45, 0, 0, conc); solid(L - 45, 0, 5.2, 7); }      // the gymnasium: a vault like a hull turned over
  box(0.4, 5.5, 13, L - 9, 0, 0, conc); box(5, 0.7, 9, L - 13, 0, 0, conc);                                                                                                               // the stage and its wall
  g.scale.setScalar(1 / S); g.position.set(cx, b.eave, cz); g.rotation.y = -th; G.add(g);
}

/* ------------------------------------------------------------------ La Marseillaise (Jean Nouvel, quai d'Arenc), 2 December 2026
   The pack holds it as a plain block of 127 m. What the street panoramas of Panoramax (June 2025) and Street View (October 2024, looked at,
   nothing copied) show: glass behind a lattice of thin concrete sunshades, a fin every bay and a shelf every floor, painted in some
   thirty shades of the city: the blues of the sky, mostly on the east front where a deep blue patch runs across the middle; the white
   of the clouds on the south front and at every edge; the reds of the roof tiles low on the fronts and in a block of squares half-way
   up the north one. Half-way up the south front two floors are set back behind planting. Above the roof the lattice goes on, empty,
   white against the sky, round a terrace with trees. Here: on each wall of the block a skin of glass and floor edges, the fins a metre in
   front of it on a second skin cut out by its alpha, the open crown in thin white bars, a few trees. The west front, towards the sea,
   was not seen in any picture: it is given blues and whites like the east one, paler. No collisions for the crown. */
function colinMarseillaise(G, S, b) {
  const R = b.rings[0], n = R.length, u = 1 / S, hW = b.eave - b.base, hM = hW * S, FL = 31, fh = hM / FL, BAY = 1.35, ppm = 8;
  const rnd = (k) => { const v = Math.sin(k * 12.9898 + 4.1414) * 43758.5453; return v - Math.floor(v); };
  const BLUE = ['#1f58b8', '#2a6fd0', '#3f86dc', '#6aa3e6', '#93bdec', '#b9d4f1'], WHITE = ['#f4f3ee', '#ecebe5', '#fafaf7', '#e4e6e6'], RED = ['#b9472f', '#c95a3c', '#d9764f', '#e39a72', '#a63d2c'];
  const pick = (A, r) => A[Math.min(A.length - 1, Math.floor(r * A.length))];
  // the colour of the fin of a cell: side 0 south, 1 east, 2 north, 3 west; x across the front (0..1, as seen from outside, left to right), v up it
  const fin = (side, x, v, r, r2) => {
    const edge = Math.min(x, 1 - x) < 0.07 || v > 0.94, low = Math.max(0, 0.34 - v) / 0.34;
    if (side === 0) return r < low * 0.5 ? pick(RED, r2) : r < 0.2 + 0.25 * (1 - v) ? pick(BLUE.slice(3), r2) : pick(WHITE, r2);
    if (side === 2) { if (x > 0.5 && x < 0.95 && v > 0.36 && v < 0.56) return r < 0.6 ? pick(RED, r2) : pick(WHITE, r2); return edge ? pick(WHITE, r2) : r < low * 0.35 ? pick(RED, r2) : r < 0.75 ? pick(BLUE, 0.25 + r2 * 0.75) : pick(WHITE, r2); }
    const d = Math.hypot((x - 0.56) * 1.5 - (v - 0.5) * 0.45, (v - 0.5) * 1.1), deep = Math.max(0, 1 - d / 0.42), pale = side === 3 ? 0.35 : 0;      // the deep patch leans across the middle
    if (edge) return pick(WHITE, r2); if (x < 0.3 && v < 0.2 && r < 0.5) return pick(RED, r2);
    return r < 0.18 + pale ? pick(WHITE, r2) : pick(BLUE, Math.min(0.999, Math.max(0, 1 - deep - pale * 0.5) * 0.8 + r2 * 0.2));
  };
  const bars = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new V3(), sc = new V3();
  const bar = (x, y, z, sx, sy, sz, yaw, roll) => { p3.set(x, y, z); e.set(0, yaw, roll || 0, 'YXZ'); q.setFromEuler(e); sc.set(sx, sy, sz); m4.compose(p3, q, sc); bars.push(m4.clone()); };
  let cx = 0, cz = 0; for (const p of R) { cx += p[0] / n; cz += p[1] / n; }
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 6) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz), side = Math.abs(nz) > Math.abs(nx) ? (nz > 0 ? 0 : 2) : (nx > 0 ? 1 : 3);      // the canvas of a front is read from outside: its left is the viewer's left
    const W = Math.round(lenM * ppm), H = Math.round(hM * ppm), ga = newCanvas(W, H), g = ga.getContext('2d'), la = newCanvas(W, H), l = la.getContext('2d'), em = newCanvas(W, H), y = em.getContext('2d'), cols = Math.round(lenM / BAY), bw = W / cols, rh = H / FL;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, side === 2 ? '#4d6a84' : '#6d8fad'); gr.addColorStop(1, side === 2 ? '#22303d' : '#2c3d4d'); g.fillStyle = gr; g.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
    for (let f = 0; f < FL; f++) { const v = (f + 0.5) / FL, y0 = H - (f + 1) * rh, back = side === 0 && f >= 12 && f <= 13;           // row f from the ground; the two floors set back on the south front
      for (let k = 0; k < cols; k++) { const x = (k + 0.5) / cols, id = i * 7919 + f * 131 + k, r = rnd(id), r2 = rnd(id + 0.37), x0 = k * bw;
        if (back) { g.fillStyle = r < 0.45 ? '#2f4a2c' : '#141b20'; g.fillRect(x0, y0, bw + 1, rh); continue; }
        if (r2 < 0.22) { g.fillStyle = 'rgba(226,230,228,0.55)'; g.fillRect(x0 + 1, y0 + rh * 0.12, bw - 1, rh * (0.25 + r * 0.5)); }                // a blind half down
        if (rnd(id + 0.71) < 0.4) { y.fillStyle = `rgba(255,${226 + Math.floor(r * 24)},${180 + Math.floor(r2 * 50)},${0.4 + r * 0.6})`; y.fillRect(x0 + 1, y0 + rh * 0.16, bw - 1, rh * 0.72); }
        l.fillStyle = fin(side, x, v, r, r2); l.fillRect(x0, y0, Math.max(2, bw * 0.34), rh); if (r < 0.3) l.fillRect(x0, y0 + rh * (0.3 + r2 * 0.4), bw, Math.max(1, rh * 0.06)); }       // the fin of the bay, and now and then a shelf across it
      g.fillStyle = '#e9e8e2'; g.fillRect(0, y0 + rh - Math.max(2, rh * 0.11), W, Math.max(2, rh * 0.11)); if (!back) { l.fillStyle = side === 2 ? '#dfe2e2' : '#f4f3ee'; l.fillRect(0, y0 + rh - Math.max(2, rh * 0.09), W, Math.max(2, rh * 0.09)); } }
    const glass = new THREE.MeshStandardMaterial({ map: toTex(ga, true, false), roughness: 0.25, metalness: 0.45, envMapIntensity: 1.1, emissive: 0xffffff, emissiveMap: toTex(em, true, false), emissiveIntensity: 0 }); amb.night.push({ mat: glass, key: 'emissiveIntensity', day: 0, night: 0.9 });
    const lat = new THREE.MeshStandardMaterial({ map: toTex(la, true, false), roughness: 0.8, alphaTest: 0.4, side: THREE.DoubleSide });
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    for (const [mat, off, grow] of [[glass, 0.25, 0], [lat, 1.1, 1.1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len + grow * 2 * u, hW), mat); m.position.set(mx + nx * off * u, b.base + hW / 2, mz + nz * off * u); m.rotation.y = yaw; m.receiveShadow = true; G.add(m); }
    // the crown: the lattice goes on above the roof, three storeys of posts, rails and braces with nothing behind
    const CH = 2.6 * fh, t = 0.22 * u, posts = Math.round(lenM / (BAY * 2));
    for (let k = 0; k <= posts; k++) { const s = k / posts, px = a[0] + dx * s + nx * 1.1 * u, pz = a[1] + dz * s + nz * 1.1 * u, hh = CH * (0.72 + 0.28 * rnd(i * 53 + k));        // an uneven top edge, as if left unfinished
      bar(px, b.eave + hh * u / 2, pz, t, hh * u, t, yaw); if (k < posts && k % 2 === (i % 2)) { const L2 = Math.hypot(lenM / posts, fh); bar(px + dx / posts / 2, b.eave + (fh * 1.5) * u, pz + dz / posts / 2, L2 * u, t * 0.8, t * 0.8, Math.atan2(-uz, ux), (k % 4 < 2 ? 1 : -1) * Math.atan2(fh, lenM / posts)); } }
    for (let j = 1; j <= 2; j++) bar(mx + nx * 1.1 * u, b.eave + j * fh * u, mz + nz * 1.1 * u, len + 2.2 * u, t, t, Math.atan2(-uz, ux));
  }
  const white = new THREE.MeshStandardMaterial({ color: 0xf3f2ec, roughness: 0.7 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), white, bars.length); bars.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.userData.noAO = true; G.add(im);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3d6a38, roughness: 0.95 }), tg = new THREE.IcosahedronGeometry(1, 1);        // the trees of the terrace, between the bars
  for (let k = 0; k < 9; k++) { const p = R[k % n], s = 0.25 + 0.5 * rnd(k + 90), r = (1.6 + 1.4 * rnd(k + 40)) * u, m = new THREE.Mesh(tg, leaf); m.position.set(cx + (p[0] - cx) * s, b.eave + r * 1.3 + 0.8 * u, cz + (p[1] - cz) * s); m.scale.set(r, r * 1.25, r); m.castShadow = true; G.add(m); }
}

/* ------------------------------------------------------------------ Notre-Dame-du-Mont (place Notre-Dame-du-Mont), 2 December 2026
   The pack holds the church as two low outlines (buildings 0 and 1 of the centre) under a roof read from the LiDAR, which already gives
   the long ridge of the nave; its front on the square and its bell tower were missing. After Street View (January 2022 and November
   2025, looked at): a front of pale stone in three parts, the nave under a pediment that holds a coloured panel and carries a cross,
   an aisle each side under a half-pediment, a tall door in the middle and a smaller one each side with a round window above; at the
   south end of the front the square tower: two arched windows over its door, a balustrade, the clock, the belfry open on four
   sides, a small dome and a cross, 29 m in all (the height the LiDAR gives there). The front follows the west edge of the outline
   (metres of the level, x east, z south: from 540, 650 to 536, 682). The tower collides, the pediment does not. */
function colinNDMont(G, S, b, segs) {
  const u = 1 / S, A = [540, 650], dx = -0.124, dz = 0.992, nx = -0.992, nz = -0.124, yaw = Math.atan2(nx, nz), y0 = b.base;
  const at = (t, o, h) => new V3((A[0] + dx * t + nx * o) * u, y0 + h * u, (A[1] + dz * t + nz * o) * u);
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.9 }), grey = new THREE.MeshStandardMaterial({ color: 0xb4b2aa, roughness: 0.6, metalness: 0.15 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8 });
  const paint = (wM, hM, ppm, draw) => { const c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'); x.fillStyle = '#e8dfca'; x.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r * 0.42 < hM; r++) { x.fillStyle = 'rgba(120,105,80,0.10)'; x.fillRect(0, c.height - r * 0.42 * ppm, c.width, 1); }                                  // the courses of the stone
    const R = (X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X * ppm, c.height - (Y + H) * ppm, W * ppm, H * ppm); }, O = (X, Y, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(X * ppm, c.height - Y * ppm, r * ppm, 0, 6.2832); x.fill(); };
    const arch = (X, Y, W, H, col) => { R(X - W / 2, Y, W, H - W / 2, col); O(X, Y + H - W / 2, W / 2, col); };
    draw({ R, O, arch, x, c, ppm }); const t = toTex(c, true, true); t.anisotropy = ANISO; return t; };
  const mesh = (geo, mat, pos, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.rotation.y = yaw; m.castShadow = shadow; m.receiveShadow = true; G.add(m); return m; };
  const box = (w, h, d, mat, t, o, y) => mesh(new THREE.BoxGeometry(w * u, h * u, d * u), mat, at(t, o, y + h / 2));
  // ---- the front: one slab cut to the outline of the nave and its two aisles (X along the front from its north end, Y up), 1.2 m thick
  const FW = 22, FH = 17.4, T0 = 1, sh = new THREE.Shape(); [[0, 0], [22, 0], [22, 9.8], [16.6, 12.7], [16.6, 13.3], [11, 17.4], [5.4, 13.3], [5.4, 12.7], [0, 9.8]].forEach(([X, Y], k) => k ? sh.lineTo((X - FW / 2) * u, Y * u) : sh.moveTo((X - FW / 2) * u, Y * u));
  const ft = paint(FW, FH, 28, ({ R, O, x, c, ppm }) => {
    for (const X of [5.5, 7.7, 13.75, 15.95]) R(X, 0.6, 0.55, 12.1, '#d9cfb6');                                                    // the pilasters of the nave front
    for (const X of [0.25, 21.2]) R(X, 0.6, 0.55, 8.7, '#d9cfb6');
    R(0, 0, FW, 0.6, '#cbc1a8'); R(5.2, 12.7, 11.6, 0.6, '#f3ecda'); R(5.5, 11.9, 11.0, 0.55, '#d6ccb2');                            // plinth, cornice, the band of the inscription
    R(0, 9.25, 5.4, 0.35, '#f3ecda'); R(16.6, 9.25, 5.4, 0.35, '#f3ecda');
    R(9.2, 0.6, 3.6, 6.5, '#d4cab0'); R(9.6, 0.6, 2.8, 5.7, '#4a3626'); R(9.0, 7.1, 4.0, 0.35, '#f3ecda'); R(10.95, 0.6, 0.1, 5.7, '#2e2118');    // the great door in its frame, its two leaves
    for (const X of [2.7, 19.3]) { R(X - 1.25, 0.6, 2.5, 4.4, '#d4cab0'); R(X - 0.95, 0.6, 1.9, 3.7, '#4a3626'); R(X - 1.4, 5.0, 2.8, 0.3, '#f3ecda'); O(X, 7.3, 0.95, '#d4cab0'); O(X, 7.3, 0.7, '#3a4650'); }    // the side doors, a round window over each
    R(8.6, 8.4, 4.8, 2.4, '#ded4bc');                                                                                            // a blind panel over the great door
    const px = (X, Y) => [X * ppm, c.height - Y * ppm];                                                                           // the coloured panel of the pediment: gold ground, figures in blue and red
    x.fillStyle = '#c9a54a'; x.beginPath(); x.moveTo(...px(7.6, 13.6)); x.lineTo(...px(14.4, 13.6)); x.lineTo(...px(11, 16.1)); x.closePath(); x.fill();
    for (let k = 0; k < 7; k++) { x.fillStyle = ['#2f5fa8', '#a8402f', '#e9e2cf', '#3f7a5a'][k % 4]; x.fillRect((8.6 + k * 0.72) * ppm, c.height - (13.75 + 1.3 * (1 - Math.abs(k - 3) / 3.4)) * ppm, 0.42 * ppm, 1.25 * (1 - Math.abs(k - 3) / 4.5) * ppm); }
  }); ft.repeat.set(S / FW, S / FH); ft.offset.set(0.5, 0);                                                                       // the caps of the slab take the shape's own coordinates (scene units) as texture coordinates
  const front = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9 }), slab = mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.2 * u, bevelEnabled: false }), [front, stone], at(T0 + FW / 2, 0.1, 0));
  void slab; for (const [X, Y, W] of [[11, 12.7, 12.2], [2.7, 9.25, 5.6], [19.3, 9.25, 5.6]]) box(W, 0.4, 1.9, stone, T0 + X, 0.95, Y);                 // the cornices stand out of the wall
  box(0.22, 1.7, 0.22, grey, T0 + 11, 0.7, 17.4); box(0.95, 0.22, 0.22, grey, T0 + 11, 0.7, 18.45);                                 // the cross of the pediment
  // ---- the bell tower, at the south end of the front
  const TT = 26, TO = -3.0, TW = 6.2, tt = paint(TW, 17.5, 28, ({ R, arch, O }) => { R(0, 0, TW, 0.6, '#cbc1a8'); R(0, 0.6, 0.5, 16.9, '#d9cfb6'); R(TW - 0.5, 0.6, 0.5, 16.9, '#d9cfb6'); R(0, 9.6, TW, 0.4, '#f3ecda'); R(0, 16.9, TW, 0.6, '#f3ecda');
    R(2.2, 0.6, 1.8, 3.4, '#4a3626'); for (const X of [2.0, 4.2]) arch(X, 5.0, 1.3, 3.6, '#3a4650'); O(TW / 2, 13.4, 1.25, '#f6f2e6'); O(TW / 2, 13.4, 1.05, '#fbf9f2'); R(TW / 2 - 0.05, 13.4, 0.1, 0.8, '#222'); R(TW / 2, 13.35, 0.55, 0.1, '#222'); });       // door, two arched windows, the clock
  const side = new THREE.MeshStandardMaterial({ map: tt, roughness: 0.9 }); box(TW, 17.5, TW, [side, side, stone, stone, side, side], TT, TO, 0);
  box(TW + 0.5, 0.35, TW + 0.5, stone, TT, TO, 17.5); for (const [a, c2] of [[TW / 2 + 0.1, 0], [-TW / 2 - 0.1, 0]]) { box(0.18, 0.9, TW + 0.4, stone, TT + a, TO + c2, 17.85); box(TW + 0.4, 0.9, 0.18, stone, TT, TO + a, 17.85); }                // the ledge and its balustrade
  const bt = paint(4.6, 6, 28, ({ R, arch }) => { R(0, 0, 0.45, 6, '#d9cfb6'); R(4.15, 0, 0.45, 6, '#d9cfb6'); R(0, 5.5, 4.6, 0.5, '#f3ecda'); arch(2.3, 0.8, 1.9, 4.2, '#23272b'); R(1.4, 0.8, 1.8, 0.9, '#6a5a44'); }), bs = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9 });
  box(4.6, 6, 4.6, [bs, bs, stone, stone, bs, bs], TT, TO, 17.85); box(5.1, 0.35, 5.1, stone, TT, TO, 23.85);                         // the belfry, open on four sides
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.25 * u, 1.4 * u, 2.2 * u, 12), stone); lan.position.copy(at(TT, TO, 25.3)); lan.castShadow = true; G.add(lan);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5 * u, 14, 8, 0, 6.2832, 0, 1.5708), grey); dome.position.copy(at(TT, TO, 26.4)); dome.castShadow = true; G.add(dome);
  box(0.16, 1.5, 0.16, dark, TT, TO, 27.9); box(0.8, 0.16, 0.16, dark, TT, TO, 28.8);
  const c0 = at(TT, TO, 0); segs.push([c0.x, c0.z, c0.x, c0.z, y0, y0 + 24 * u, 3.3 * u], [c0.x, c0.z, c0.x, c0.z, y0 + 24 * u, y0 + 28 * u, 1.6 * u]);
}

/* ------------------------------------------------------------------ the gare Saint-Charles, 2 December 2026
   The pack holds the station as plain outlines: the head building across the end of the tracks (7766), the train shed (4816) and the thin
   strip of the Halle Honnorat's colonnade (4815). After Street View (October 2016 on the forecourt, January 2022 from boulevard
   Maurice-Bourdet; looked at): the old front on the forecourt is white stone, a row of great arched bays glazed in small panes behind
   brown timber, carved shields between the louvred windows of the floor above, a strong cornice, and at each end a pavilion of plain
   ashlar with tall louvred openings; the Halle Honnorat beyond it is a long glass hall behind a close row of white blades, on a base
   of pale stone, under a thin flat roof. The LiDAR saw through the glazed ridge of the train shed and left a trench along its roof:
   a glass lantern closes it. All in metres of the level (x east, y north); the fronts are skins a hand's breadth off the walls of the
   pack. Not seen: the forecourt side of the Halle Honnorat from close by, the shed from inside. */
function colinGare(G, S, b, shed, hon, segs) {
  const u = 1 / S, inside = [100, 590];
  const tex = (wM, hM, ppm, draw) => { const c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'); x.fillStyle = '#ece7db'; x.fillRect(0, 0, c.width, c.height);
    const R = (X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X * ppm, c.height - (Y + H) * ppm, W * ppm, H * ppm); }, O = (X, Y, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(X * ppm, c.height - Y * ppm, r * ppm, 0, 6.2832); x.fill(); };
    const joints = (Y0, Y1, step, a) => { for (let Y = Y0; Y < Y1; Y += step) R(0, Y, wM, 0.05, `rgba(110,100,84,${a})`); };
    const louvre = (X, Y, W, H) => { R(X - 0.25, Y - 0.15, W + 0.5, H + 0.4, '#f5f2ea'); R(X, Y, W, H, '#5d4332'); for (let k = 0.15; k < H; k += 0.28) R(X, Y + k, W, 0.07, '#3d2b20'); };
    draw({ R, O, joints, louvre, x, c, ppm }); return toTex(c, true, false); };
  const snap = (B_, x, y) => { let best = [x, y], d = 2.5; for (const R of B_.rings) for (const p of R) { const px = p[0] * S, py = -p[1] * S, q = Math.hypot(px - x, py - y); if (q < d) { d = q; best = [px, py]; } } return best; };      // the corner of the outline nearest to a point read off the plan: a skin set from rounded figures cut through its wall
  const skin = (ax, ay, bx, by, yb, hM, off, map, rough = 0.9) => { const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uz = -(by - ay) / len; let nx = uz, nz = -ux; const mx = (ax + bx) / 2, mz = -(ay + by) / 2; if ((mx - inside[0]) * nx + (mz + inside[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len * u, hM * u), new THREE.MeshStandardMaterial({ map, roughness: rough })); m.position.set((mx + nx * off) * u, yb + hM * u / 2, (mz + nz * off) * u); m.rotation.y = Math.atan2(nx, nz); m.receiveShadow = true; G.add(m); return { len, ux, uz, nx, nz, mx, mz }; };
  // ---- the old front on the forecourt: two pavilions and the arcade between them
  const H = (b.eave - b.base) * S, pav = (wM) => tex(wM, H, 22, ({ R, joints, louvre }) => { joints(0, 9.4, 0.52, 0.22); joints(10.2, H, 0.6, 0.1); R(0, 0, wM, 0.8, '#d9d3c4'); R(0, 9.4, wM, 0.75, '#f7f4ec'); R(0, 9.3, wM, 0.12, '#b9b2a2'); R(0, H - 1.5, wM, 0.9, '#f7f4ec'); R(0, H - 1.62, wM, 0.14, '#b0a998');
    const n = Math.max(2, Math.round(wM / 5)); for (let k = 0; k < n; k++) { const X = (k + 0.5) * wM / n; louvre(X - 1.05, 2.2, 2.1, 4.6); louvre(X - 0.95, 11.2, 1.9, 3.3); } });
  const arc = (wM) => tex(wM, H, 22, ({ R, O, joints, louvre, x, c, ppm }) => { joints(0, 9.4, 0.52, 0.2); joints(10.2, H, 0.6, 0.1); R(0, 0, wM, 0.5, '#d9d3c4'); R(0, 9.4, wM, 0.75, '#f7f4ec'); R(0, 9.3, wM, 0.12, '#b9b2a2'); R(0, H - 1.5, wM, 0.9, '#f7f4ec'); R(0, H - 1.62, wM, 0.14, '#b0a998');
    const n = Math.round(wM / 7.8), bw = wM / n; for (let k = 0; k < n; k++) { const X = (k + 0.5) * bw, w = 5.4, sp = 5.6;                             // a bay: the arch, its timber and glass, the carved key, the window above between two shields
      R(X - w / 2 - 0.35, 0.5, w + 0.7, sp - 0.5, '#f7f4ec'); O(X, sp, w / 2 + 0.35, '#f7f4ec'); R(X - w / 2, 0.5, w, sp - 0.5, '#31404a'); O(X, sp, w / 2, '#31404a'); R(X - w / 2, 0.5, w, 1.15, '#a8683a');
      x.strokeStyle = '#7d4f2e'; x.lineWidth = Math.max(1, 0.09 * ppm); x.save(); x.beginPath(); x.rect((X - w / 2) * ppm, c.height - (sp + w / 2) * ppm, w * ppm, (sp + w / 2 - 1.65) * ppm); x.clip(); x.beginPath(); x.arc(X * ppm, c.height - sp * ppm, w / 2 * ppm, 3.1416, 0); x.lineTo((X + w / 2) * ppm, c.height - 1.65 * ppm); x.lineTo((X - w / 2) * ppm, c.height - 1.65 * ppm); x.closePath(); x.clip();
      for (let q = -w / 2; q <= w / 2 + 0.01; q += 0.675) { x.beginPath(); x.moveTo((X + q) * ppm, c.height - 1.65 * ppm); x.lineTo((X + q) * ppm, c.height - 9 * ppm); x.stroke(); } for (let q = 1.65; q < 9; q += 0.8) { x.beginPath(); x.moveTo((X - w / 2) * ppm, c.height - q * ppm); x.lineTo((X + w / 2) * ppm, c.height - q * ppm); x.stroke(); } x.restore();
      R(X - 0.35, sp + w / 2 - 0.1, 0.7, 0.95, '#ddd6c6'); louvre(X - 1.0, 11.1, 2.0, 3.4); for (const q of [-bw / 2 + 0.2, bw / 2 - 1.5]) { R(X + q, 11.5, 1.3, 2.3, '#e2dccd'); O(X + q + 0.65, 12.7, 0.5, '#d2cbbb'); } } });
  const E = [[146.2, 503.8, 134, 494.6, pav], [134, 494.6, 124.6, 507.2, pav], [123.9, 506.8, 90.7, 551.4, arc], [91.5, 551.9, 82, 564.9, pav]];
  for (const [x0, y0, x1, y1, f] of E) { const [ax, ay] = snap(b, x0, y0), [bx, by] = snap(b, x1, y1); skin(ax, ay, bx, by, b.base, H, 0.35, f(Math.hypot(bx - ax, by - ay))); }
  // ---- the Halle Honnorat: stone base, glass, the row of white blades, the flat roof
  { const [ax, ay] = snap(hon, 81, 564), [bx, by] = snap(hon, 35, 624), len = Math.hypot(bx - ax, by - ay), HB = 3.8, HT = 15.2;                 // the base up to the level of the forecourt, the roof at 15 m
    const base = tex(len, HB, 18, ({ R, joints }) => { joints(0, HB, 0.62, 0.25); for (let X = 0; X < len; X += 1.3) R(X, 0, 0.04, HB, 'rgba(110,100,84,0.16)'); R(0, HB - 0.25, len, 0.25, '#f7f4ec'); });
    const glass = tex(len, HT - HB, 14, ({ R }) => { R(0, 0, len, HT - HB, '#27353f'); for (let X = 0; X < len; X += 2.4) R(X, 0, 0.1, HT - HB, '#101820'); for (const Y of [3.2, 6.4, 9.2]) R(0, Y, len, 0.1, '#101820'); R(0, 0, len, 0.5, '#3a4852'); });
    const e = skin(ax, ay, bx, by, hon.base, HB, 0.4, base); skin(ax, ay, bx, by, hon.base + HB * u, HT - HB, 0.35, glass, 0.25);
    const white = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.75 }), n = Math.floor(len / 2.4), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), white, n + 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(e.nx, e.nz), 0)), sc = new V3(0.42 * u, (HT - HB) * u, 1.5 * u), p3 = new V3();
    for (let k = 0; k <= n; k++) { const t = (k * 2.4 + (len - n * 2.4) / 2 - len / 2); p3.set((e.mx + e.ux * t + e.nx * 1.15) * u, hon.base + (HB + (HT - HB) / 2) * u, (e.mz + e.uz * t + e.nz * 1.15) * u); m4.compose(p3, q, sc); im.setMatrixAt(k, m4); }
    im.castShadow = true; im.userData.noAO = true; G.add(im);
    const roof = new THREE.Mesh(new THREE.BoxGeometry((len + 1.5) * u, 0.45 * u, 5 * u), white); roof.position.set((e.mx + e.nx * 0.6) * u, hon.base + (HT + 0.22) * u, (e.mz + e.nz * 0.6) * u); roof.rotation.y = Math.atan2(-e.uz, e.ux); roof.castShadow = true; G.add(roof); }
  // ---- the glazed ridge of the train shed, over the trench the LiDAR left
  { const o = [116.5, 535.5], ax = [0.791, 0.611], pr = [-0.611, 0.791], s0 = 38, s1 = 161, tc = 2.2, W = 10, top = shed.base + 28.2 * u, L = s1 - s0, cx = o[0] + ax[0] * (s0 + s1) / 2 + pr[0] * tc, cy = o[1] + ax[1] * (s0 + s1) / 2 + pr[1] * tc, yaw = Math.atan2(ax[1], ax[0]);
    const gl = new THREE.MeshStandardMaterial({ color: 0xa9cbd9, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.6, envMapIntensity: 1.2 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a5a55, roughness: 0.6, metalness: 0.4 });
    for (const sgn of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(L * u, 0.12 * u, (W / 2 + 0.2) * u), gl); m.position.set((cx + pr[0] * sgn * W / 4) * u, top + 0.75 * u, -(cy + pr[1] * sgn * W / 4) * u); m.rotation.order = 'YXZ'; m.rotation.y = yaw; m.rotation.x = sgn * -0.3; G.add(m);
      const w = new THREE.Mesh(new THREE.BoxGeometry(L * u, 1.6 * u, 0.15 * u), gl); w.position.set((cx + pr[0] * sgn * W / 2) * u, top - 0.75 * u, -(cy + pr[1] * sgn * W / 2) * u); w.rotation.y = yaw; G.add(w); }
    const ribs = Math.floor(L / 6), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16 * u, 0.2 * u, (W + 0.4) * u), iron, ribs + 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), one = new V3(1, 1, 1), p3 = new V3();
    for (let k = 0; k <= ribs; k++) { const s = s0 + k * L / ribs; p3.set((o[0] + ax[0] * s + pr[0] * tc) * u, top + 0.05 * u, -(o[1] + ax[1] * s + pr[1] * tc) * u); m4.compose(p3, q, one); im.setMatrixAt(k, m4); }
    p3.set(cx * u, top + 1.5 * u, -cy * u); m4.compose(p3, q, new V3(L / 0.16, 1, 0.3 / (W + 0.4))); im.setMatrixAt(ribs + 1, m4); im.userData.noAO = true; G.add(im);                                                        // the ridge beam
    segs.push([(o[0] + ax[0] * s0 + pr[0] * tc) * u, -(o[1] + ax[1] * s0 + pr[1] * tc) * u, (o[0] + ax[0] * s1 + pr[0] * tc) * u, -(o[1] + ax[1] * s1 + pr[1] * tc) * u, top - 4 * u, top + 1.5 * u, (W / 2) * u]); }
}

/* === 41-ia.js === */
/* ------------------------------------------------------------------ AI rivals: drones that race the course beside the pilot
   In a race over a city (a circuit of one's own, one received by link, or the level's own course), up to three AI drones take the start
   beside the pilot and set off when the pilot leaves the ground. Each leaves a trail of its colour, three seconds long, so its line reads.
   They fly the same airframe as the assisted drone (same attitude dynamics, thrust, drag, collisions, crash at the same impact), steered by
   an autopilot: a route through the gates planned once (straight where the way is clear, round the buildings along the streets otherwise,
   over the roofs as a last resort), followed with a lookahead point and a speed limited by the turns ahead and the braking it takes to make them.
   The six numbers of that autopilot are learnt for each course by self-play: simulated laps, no drawing, the best tried around the best so far
   (a cross-entropy search), a crash costing six seconds; the result is kept on the device for that course and level. */
const IA = {
  COL: [0x27e1ff, 0xff3df0, 0xb6ff3a], CSS: ['#27e1ff', '#ff3df0', '#b6ff3a'], NAME: ['Cyan', 'Magenta', 'Citron'], ME: 0xff7a1a,
  LVL: { facile: { vmax: 4.2, tilt: 0.6, fr: 'facile' }, moyen: { vmax: 5.6, tilt: 0.72, fr: 'moyen' }, fort: { vmax: 7.4, tilt: 0.86, fr: 'fort' } },
  PACE: [1, 0.95, 0.9], R: 0.13, CLR: 0.22, TRAIL_S: 3,
  DEF: [0.55, 0.16, 0.9, 6, 3.2, 1], SIG: [0.25, 0.08, 0.35, 2.5, 1.2, 0.15], LO: [0.2, 0, 0.1, 1.5, 1, 0.45], HI: [2, 0.6, 1.8, 16, 7, 1],     // lookahead, lookahead per m/s, corner bite, braking, speed gain, share of the top speed used
  GENS: 10, POP: 10,
};
const ia = { n: clamp(+store.get('drone-bureau-ia-n') || 0, 0, 3), lvl: IA.LVL[store.get('drone-bureau-ia-niveau')] ? store.get('drone-bureau-ia-niveau') : 'moyen',
  bots: [], route: null, key: '', train: null, trainTxt: '', started: false, group: new THREE.Group(), trails: [], me: null };
scene.add(ia.group);
const _iaE = new THREE.Euler(0, 0, 0, 'YXZ'), _iaU = new V3(), _iaT = new V3(), _iaD = new V3(), _iaA = new V3(), _iaV = new V3(), _iaW = new V3();
const iaWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const iaOn = () => ia.n > 0 && !!world.city && circOk() && !freeRoam() && !livOn() && settings.craft === 'quad' && world.gates.length > 0;
const iaStoreKey = () => `drone-bureau-ia-${world.cityId}-${ia.key}-${ia.lvl}`;
function iaParams() { try { const s = JSON.parse(store.get(iaStoreKey()) || 'null'); if (s && Array.isArray(s.p) && s.p.length === 6) return s; } catch { /* none kept */ } return null; }

/* ---- the route */
const _iaC = new V3(), iaNop = () => {};
function iaSolid(x, y, z, c) { _iaC.set(x, y, z); collideSphere(_iaC, c, iaNop); return _iaC.x !== x || _iaC.y !== y || _iaC.z !== z; }      // roofs, ground, trees, lamp posts: whatever the craft would hit
function iaFree(a, b, c) {                                                 // a segment with room round it
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.12));
  for (let i = 0; i <= n; i++) { const t = i / n; if (iaSolid(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, c)) return false; }
  return true;
}
function iaSpot(g, t) {                                                    // where to go through a gate: its centre, or the nearest clear point inside its hoop
  const ux = t.z, uz = -t.x, l = Math.hypot(ux, uz) || 1;
  for (const r of [0, 0.1, 0.18, 0.26, 0.33]) for (let k = 0; k < (r ? 8 : 1); k++) { const a = k * Math.PI / 4, x = g.pos.x + ux / l * Math.cos(a) * r, y = g.pos.y + Math.sin(a) * r, z = g.pos.z + uz / l * Math.cos(a) * r; if (!iaSolid(x, y, z, 0.15)) return new V3(x, y, z); }
  return g.pos.clone();
}
function iaGrid(A, B, h) {                                                 // the streets at height h between two points: A* over the roofs that stand lower
  const pad = 14, sx = Math.abs(A.x - B.x) + 2 * pad, sz = Math.abs(A.z - B.z) + 2 * pad, cs = Math.max(0.4, Math.max(sx, sz) / 240);
  const x0 = Math.min(A.x, B.x) - pad, z0 = Math.min(A.z, B.z) - pad, nx = Math.ceil(sx / cs) + 1, nz = Math.ceil(sz / cs) + 1, N = nx * nz, e = Math.min(0.25, cs * 0.6);
  const blk = new Uint8Array(N);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const x = x0 + i * cs, z = z0 + k * cs;
    const s = Math.max(citySurf(x, z), citySurf(x + e, z), citySurf(x - e, z), citySurf(x, z + e), citySurf(x, z - e)); blk[k * nx + i] = s > h - 0.3 ? 1 : 0; }
  const cell = (p) => clamp(Math.round((p.z - z0) / cs), 0, nz - 1) * nx + clamp(Math.round((p.x - x0) / cs), 0, nx - 1);
  const s0 = cell(A), s1 = cell(B); blk[s0] = 0; blk[s1] = 0;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), hk = [], hv = [];
  const hpush = (f, v) => { let i = hk.length; hk.push(f); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= f) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = f; hv[i] = v; };
  const hpop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } return v; };
  const tx = s1 % nx, tz = (s1 / nx) | 0, heur = (c) => { const dx = Math.abs(c % nx - tx), dz = Math.abs(((c / nx) | 0) - tz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  g[s0] = 0; hpush(heur(s0), s0); let found = false;
  while (hk.length) {
    const c = hpop(); if (done[c]) continue; done[c] = 1; if (c === s1) { found = true; break; }
    const ci = c % nx, ck = (c / nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue; const i = ci + di, k = ck + dk; if (i < 0 || k < 0 || i >= nx || k >= nz) continue; const q = k * nx + i;
      if (blk[q] || done[q] || (di && dk && (blk[ck * nx + i] || blk[k * nx + ci]))) continue;
      const ng = g[c] + (di && dk ? 1.414 : 1); if (ng < g[q]) { g[q] = ng; from[q] = c; hpush(ng + heur(q), q); }
    }
  }
  if (!found) return null;
  const cells = []; for (let c = s1; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  const out = []; let pd = -1;
  for (let j = 1; j < cells.length - 1; j++) { const d = cells[j + 1] - cells[j]; if (d !== pd) out.push(new V3(x0 + (cells[j] % nx) * cs, h, z0 + ((cells[j] / nx) | 0) * cs)); pd = d; }
  return out;
}
function iaLeg(A, B) {                                                     // the points after A that lead to B
  if (iaFree(A, B, IA.CLR)) return [B.clone()];
  let h = Math.max(A.y, B.y);
  for (let k = 0; k < 5; k++, h += 2) {
    const mid = iaGrid(A, B, h); if (!mid) continue;
    const P = [A, ...(A.y < h - 0.05 ? [new V3(A.x, h, A.z)] : []), ...mid, ...(B.y < h - 0.05 ? [new V3(B.x, h, B.z)] : []), B], out = [];
    for (let i = 0; i < P.length - 1;) { let j = P.length - 1; while (j > i + 1 && !iaFree(P[i], P[j], IA.CLR)) j--; out.push(P[j].clone()); i = j; }
    return out;
  }
  let top = Math.max(A.y, B.y); const n = Math.ceil(A.distanceTo(B) / 0.5);                                   // over the roofs
  for (let i = 0; i <= n; i++) top = Math.max(top, citySurf(lerp(A.x, B.x, i / n), lerp(A.z, B.z, i / n)) + 1.2);
  return [new V3(A.x, top, A.z), new V3(B.x, top, B.z), B.clone()];
}
function iaKey() { const s = world.spawn.pos, parts = [world.colliders.length, ...[s.x, s.y, s.z].map((v) => v.toFixed(1))];      // the obstacles too: a route planned before they all arrived is planned again for (const g of world.gates) parts.push(g.pos.x.toFixed(1), g.pos.y.toFixed(1), g.pos.z.toFixed(1));
  let h = 2166136261; for (const ch of parts.join(',')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }
function iaBuildRoute() {
  const S = world.spawn.pos, pts = [new V3(S.x, S.y + 0.6, S.z)], gateK = [], gates = world.gates.map((g) => ({ pos: g.pos.clone(), n: g.n.clone(), r: g.r }));
  for (const g of gates) {
    const prev = pts[pts.length - 1], t = g.n.clone(); if (t.dot(_iaV.copy(g.pos).sub(prev)) < 0) t.negate();
    const c = iaSpot(g, t), pre = c.clone().addScaledVector(t, -0.7), post = c.clone().addScaledVector(t, 0.7), useP = iaFree(pre, c, 0.15) && prev.distanceTo(c) > 1.2;
    pts.push(...iaLeg(prev, useP ? pre : c)); if (useP) pts.push(c); gateK.push(pts.length - 1);
    if (iaFree(c, post, 0.15)) pts.push(post);
  }
  for (let i = pts.length - 1; i > 0; i--) if (pts[i].distanceTo(pts[i - 1]) < 0.05) { pts.splice(i, 1); for (let k = 0; k < gateK.length; k++) if (gateK[k] >= i) gateK[k]--; }
  const n = pts.length, s = new Float32Array(n), dir = [], len = new Float32Array(n), th = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) { const d = pts[i + 1].clone().sub(pts[i]); len[i] = d.length(); dir.push(d.multiplyScalar(1 / Math.max(1e-6, len[i]))); s[i + 1] = s[i] + len[i]; }
  dir.push(dir[n - 2] ? dir[n - 2].clone() : new V3(0, 0, -1));
  for (let i = 1; i < n - 1; i++) th[i] = Math.acos(clamp(dir[i - 1].dot(dir[i]), -1, 1));
  const gt = gateK.map((k) => (k > 0 ? dir[k - 1] : dir[k]).clone());
  return { pts, s, dir, len, th, n, gateK, gates, gt, total: s[n - 1] };
}
function iaAt(R, s, out) {                                                 // the point at distance s along the route
  if (s >= R.total) return out.copy(R.pts[R.n - 1]).addScaledVector(R.dir[R.n - 1], s - R.total);
  let lo = 0, hi = R.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.s[m] <= s) lo = m; else hi = m; }
  return out.copy(R.pts[lo]).addScaledVector(R.dir[lo], Math.max(0, s - R.s[lo]));
}

/* ---- one AI drone: the same airframe as the assisted drone, the autopilot on the sticks */
function iaBot(i, sim) {
  const b = { i, sim, pos: new V3(), vel: new V3(), prev: new V3(), quat: new THREE.Quaternion(), pitch: 0, roll: 0, pr: 0, rr: 0, yaw: 0, yawRate: 0, thrust: 0,
    state: 'fly', ct: 0, seg: 0, s: 0, next: 0, stuck: 0, crashes: 0, time: 0, t: 0, p: IA.DEF, vmax: 5.6, tilt: 0.72, landed: true, mesh: null, trail: null, rpm: 0 };
  b.hit = (n) => { const vn = b.vel.dot(n); if (vn >= 0) return; if (b.state !== 'fly') { b.vel.addScaledVector(n, -1.35 * vn); return; }
    b.vel.addScaledVector(n, -1.3 * vn); if (-vn > 5) iaCrash(b); else if (-vn > 1.1) { b.pr += rand(-1, 1) * -vn; b.rr += rand(-1, 1) * -vn; } };
  return b;
}
function iaPlace(b, p, yaw, ground) {
  b.pos.copy(p); b.prev.copy(p); b.vel.set(0, 0, 0); b.gT = b.t; b.pitch = b.roll = b.pr = b.rr = b.yawRate = 0; b.yaw = yaw; b.thrust = ground ? 0 : G; b.landed = !!ground;
  b.quat.setFromEuler(_iaE.set(0, yaw, 0)); b.state = 'fly'; b.stuck = 0;
}
function iaCrash(b) { b.why = 'hit'; b.state = 'crash'; b.ct = 1.4; b.crashes++; b.thrust = 0; }
function iaRespawn(b, R) {
  const k = b.next > 0 ? R.gateK[b.next - 1] : 0, d = R.dir[Math.min(k, R.n - 1)];
  iaPlace(b, R.pts[k], Math.atan2(-d.x, -d.z), false); b.seg = Math.min(k, R.n - 2); b.s = R.s[k];
}
function iaStep(b, R, h) {
  const P = b.pos, V = b.vel; b.t += h;
  if (b.state === 'crash') { V.y -= G * h; V.multiplyScalar(1 - 0.4 * h); P.addScaledVector(V, h); collideSphere(P, IA.R, b.hit); b.pitch += 9 * h; b.roll += 6 * h; b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll)); if ((b.ct -= h) <= 0) iaRespawn(b, R); return; }
  if (b.state === 'done') { V.multiplyScalar(1 - Math.min(1, 2.5 * h)); P.addScaledVector(V, h); collideSphere(P, IA.R, b.hit); return; }
  // where it is along the route: the nearest point of the next few segments, never going back
  let bd = Infinity, bk = b.seg, bs = b.s;
  for (let k = b.seg; k < Math.min(R.n - 1, b.seg + 6); k++) { const a = R.pts[k], t = clamp(_iaV.copy(P).sub(a).dot(R.dir[k]), 0, R.len[k]); _iaW.copy(a).addScaledVector(R.dir[k], t); const d2 = _iaW.distanceToSquared(P); if (d2 < bd) { bd = d2; bk = k; bs = R.s[k] + t; } }
  b.seg = bk; if (bs > b.s) b.s = bs; b.stuck = V.lengthSq() < 0.09 ? b.stuck + h : 0;
  const legT = b.next < R.gates.length ? 12 + 3 * (R.s[R.gateK[b.next]] - (b.next ? R.s[R.gateK[b.next - 1]] : 0)) / b.vmax : 1e9;
  if (b.stuck > 2.5 || bd > 16 || b.t - b.gT > legT) { b.why = b.stuck > 2.5 ? 'stuck' : bd > 16 ? 'lost' : 'slow'; b.crashes++; iaRespawn(b, R); return; }                                   // wedged or lost: back to the last gate, like a crash
  const gs = b.next < R.gates.length ? R.s[R.gateK[b.next]] : Infinity;
  if (b.s > gs + 2.5) { b.s = Math.max(0, gs - 2); while (b.seg > 0 && R.s[b.seg] > b.s) b.seg--; }          // the gate went by outside its hoop: back to it
  const p = b.p, spd = V.length(); iaAt(R, Math.min(b.s + p[0] + p[1] * spd, gs + 0.35), _iaT);                 // never aim past a gate not yet passed: no corner cut round it
  if (gs < Infinity) { const g = R.gates[b.next], t = R.gt[b.next]; const dg = P.distanceTo(g.pos); if (dg < 2.5 && dg > g.r * 0.7 && _iaV.copy(P).sub(g.pos).dot(t) > -0.05) _iaT.copy(R.pts[R.gateK[b.next]]).addScaledVector(t, -1.1); }   // past its plane outside the hoop: come round in front of it again
  const vm = b.vmax * p[5]; let vl = vm;                                             // the speed the turns ahead allow, braking included
  for (let k = b.seg + 1; k < R.n - 1 && R.s[k] - b.s < 40; k++) { const vc = Math.max(0.8, vm * clamp(1 - p[2] * R.th[k] / Math.PI, 0.16, 1)); vl = Math.min(vl, Math.sqrt(vc * vc + 2 * p[3] * Math.max(0, R.s[k] - b.s))); }
  _iaD.copy(_iaT).sub(P); const dl = _iaD.length(); if (dl > 1e-4) _iaD.multiplyScalar(vl / dl);
  _iaA.copy(_iaD).sub(V).multiplyScalar(p[4]).addScaledVector(V, 0.3 + 0.1 * spd); _iaA.y = clamp(_iaA.y, -8, 11);
  const gy = G + _iaA.y, ah = Math.hypot(_iaA.x, _iaA.z), am = gy * Math.tan(b.tilt); if (ah > am) { _iaA.x *= am / ah; _iaA.z *= am / ah; }
  const hv = Math.hypot(_iaD.x, _iaD.z);
  b.yawRate = damp(b.yawRate, hv > 0.4 ? clamp(iaWrap(Math.atan2(-_iaD.x, -_iaD.z) - b.yaw) * 4, -3.5, 3.5) : 0, 12, h); b.yaw += b.yawRate * h;
  const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), af = -_iaA.x * sy - _iaA.z * cy, ar = _iaA.x * cy - _iaA.z * sy;
  const tp = -Math.atan2(af, gy), tr = -Math.atan2(ar, gy);
  b.pr += ((tp - b.pitch) * 210 - b.pr * 27) * h; b.pitch += b.pr * h; b.rr += ((tr - b.roll) * 210 - b.rr * 27) * h; b.roll += b.rr * h;
  b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll)); _iaU.set(0, 1, 0).applyQuaternion(b.quat);
  b.thrust = damp(b.thrust, clamp(gy / Math.max(0.5, _iaU.y), 0, 27), 20, h); b.landed = false;
  V.addScaledVector(_iaU, b.thrust * h); V.y -= G * h; V.addScaledVector(V, -(0.3 + 0.1 * spd) * h);
  b.prev.copy(P); P.addScaledVector(V, h); collideSphere(P, IA.R, b.hit);
  const g = R.gates[b.next]; if (!g || b.state !== 'fly') return;                     // its own next gate, crossed the way the pilot's are
  const s0 = _iaV.copy(b.prev).sub(g.pos).dot(g.n), s1 = _iaV.copy(P).sub(g.pos).dot(g.n);
  if (s0 * s1 < 0) { _iaV.copy(b.prev).lerp(P, s0 / (s0 - s1)); if (_iaV.distanceTo(g.pos) < g.r * 0.95) { b.next++; b.gT = b.t; if (b.next >= R.gates.length) { b.state = 'done'; b.time = b.t; } } }
}

/* ---- self-play: simulated laps, nothing drawn, a few milliseconds a frame */
function iaLap(R, p, L) {
  const b = iaBot(0, true); b.p = p; b.vmax = L.vmax; b.tilt = L.tilt; const d = R.dir[0]; iaPlace(b, R.pts[0], Math.atan2(-d.x, -d.z), false);
  return { b, limit: 30 + R.total / 0.8 };
}
function* iaTrainGen(R, lvl) {
  const L = IA.LVL[lvl], kept = iaParams(), seeds = Object.values(IA.LVL).map((o) => [...IA.DEF.slice(0, 5), Math.min(1, o.vmax / L.vmax)]); let sig = IA.SIG.slice(), best = null, laps = 0, total = IA.GENS * IA.POP;
  for (const k of Object.keys(IA.LVL)) { try { const o = JSON.parse(store.get(`drone-bureau-ia-${world.cityId}-${ia.key}-${k}`) || 'null'); if (o && o.p && o.p.length === 6) seeds.push([...o.p.slice(0, 5), clamp(o.p[5] * IA.LVL[k].vmax / L.vmax, IA.LO[5], 1)]); } catch { /* none */ } }      // what was learnt at the other levels is a good first guess, at the same speed
  let mu = (kept ? kept.p : seeds[seeds.length - 1]).slice();
  const cost = (b, lim) => (b.state === 'done' ? b.time : lim + 200 + (R.gates.length - b.next) * 20) + 6 * b.crashes;
  for (let gen = 0; gen < IA.GENS; gen++) {
    const tried = [];
    for (let j = 0; j < IA.POP; j++) {
      const p = j === 0 ? mu.slice() : gen === 0 && j < seeds.length + 1 ? seeds[j - 1].slice() : mu.map((m, k) => clamp(m + sig[k] * (Math.random() + Math.random() + Math.random() - 1.5) * 1.4, IA.LO[k], IA.HI[k]));
      const { b, limit } = iaLap(R, p, L); let n = 0;
      while (b.state !== 'done' && b.t < limit) { iaStep(b, R, STEP); if (++n % 500 === 0) yield; }
      const c = cost(b, limit); tried.push([c, p, b]); laps++; ia.trainTxt = `Les rivaux apprennent ce parcours : tour d'essai ${laps}/${total}`; iaUi();
      if (!best || c < best.c) best = { c, p: p.slice(), t: b.state === 'done' ? b.time : 0, crashes: b.crashes };
    }
    tried.sort((a, b) => a[0] - b[0]); const top = tried.slice(0, 3);
    mu = mu.map((_, k) => top.reduce((a, e) => a + e[1][k], 0) / top.length);
    sig = sig.map((s, k) => Math.max(IA.SIG[k] * 0.15, Math.sqrt(top.reduce((a, e) => a + (e[1][k] - mu[k]) ** 2, 0) / top.length) * 1.2 + s * 0.2));
  }
  if (best && best.t > 0 && (!kept || best.c < kept.c)) store.set(iaStoreKey(), JSON.stringify({ p: best.p.map((v) => +v.toFixed(3)), c: +best.c.toFixed(2), t: +best.t.toFixed(2) }));
  const k = iaParams(); ia.trainTxt = k ? `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(k.t)}` : 'Les rivaux n\'ont pas trouvé de tour sans faute : ils courront avec leurs réglages de base';
  for (const b of ia.bots) b.p = k ? k.p : IA.DEF;
  return best;
}

/* ---- what is seen: the drones in their colours, and their trails */
function iaMesh(i) {
  const src = drone.quadG, cl = src.clone(true), a = [], c = []; src.traverse((o) => a.push(o)); cl.traverse((o) => c.push(o));
  const col = IA.COL[i], mats = new Map();
  cl.traverse((o) => { if (o.isPointLight) o.visible = false; if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xff7a1a) { if (!mats.has(o.material)) { const m = o.material.clone(); m.color.setHex(col); m.emissive = new THREE.Color(col); m.emissiveIntensity = 0.6; mats.set(o.material, m); } o.material = mats.get(o.material); } });
  const props = drone.props.map((p) => ({ blade: c[a.indexOf(p.blade)], dir: p.dir }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 6, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; cl.add(ring);
  cl.visible = true; const g = new THREE.Group(); g.add(cl); g.userData.props = props; return g;
}
function iaTrail(col) {
  const N = 180, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), side = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N; i++) { side[2 * i] = -1; side[2 * i + 1] = 1; } for (let i = 0; i < N - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(al, 1)); geo.setAttribute('aS', new THREE.BufferAttribute(side, 1)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; attribute float aS; varying float vA; varying float vS; void main(){ vA = aA; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; varying float vS; void main(){ float e = 1.0 - vS * vS; float a = vA * e; gl_FragColor = vec4(uCol * (0.6 + 1.6 * a) + vec3(0.7) * a * a * e, a); }' });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.noAO = true; ia.group.add(mesh);
  return { mesh, N, pts: [], ts: [] };
}
function iaTrailPush(T, p, now) { const L = T.pts.length; if (!L || T.pts[L - 1].distanceToSquared(p) > 0.0009) { T.pts.push(p.clone()); T.ts.push(now); } while (T.pts.length > T.N || (T.ts.length && now - T.ts[0] > IA.TRAIL_S)) { T.pts.shift(); T.ts.shift(); } }
function iaTrailDraw(T, now) {
  const P = T.pts, n = P.length, pos = T.mesh.geometry.attributes.position.array, al = T.mesh.geometry.attributes.aA.array; T.mesh.visible = n > 1;
  for (let i = 0; i < T.N; i++) {
    const j = Math.min(i, n - 1); if (j < 0) break; const p = P[j], a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)];
    _iaD.copy(b).sub(a); _iaV.copy(camera.position).sub(p); _iaW.crossVectors(_iaD, _iaV); const l = _iaW.length();
    const u = n > 1 ? j / (n - 1) : 0, age = clamp((now - T.ts[j]) / IA.TRAIL_S, 0, 1), w = (0.018 + 0.07 * u) * (i < n ? 1 : 0);
    if (l > 1e-6) _iaW.multiplyScalar(w / l); else _iaW.set(0, 0, 0);
    pos.set([p.x - _iaW.x, p.y - _iaW.y, p.z - _iaW.z, p.x + _iaW.x, p.y + _iaW.y, p.z + _iaW.z], i * 6);
    const k = i < n ? Math.pow(1 - age, 1.6) * 0.95 : 0; al[2 * i] = k; al[2 * i + 1] = k;
  }
  T.mesh.geometry.attributes.position.needsUpdate = true; T.mesh.geometry.attributes.aA.needsUpdate = true;
}
function iaTrailClear(T) { if (T) { T.pts.length = 0; T.ts.length = 0; T.mesh.visible = false; } }

/* ---- the race */
function iaClear() { for (const b of ia.bots) { if (b.mesh) { ia.group.remove(b.mesh); } } ia.bots = []; for (const T of ia.trails) { T.mesh.geometry.dispose(); T.mesh.material.dispose(); ia.group.remove(T.mesh); } ia.trails = []; if (ia.me) { ia.me.mesh.geometry.dispose(); ia.me.mesh.material.dispose(); ia.group.remove(ia.me.mesh); ia.me = null; } }
function iaPrepare() {
  ia.started = false;
  if (!iaOn()) { iaClear(); ia.route = null; $('osd-ia').hidden = true; iaUi(); return; }
  ia.nCol = world.colliders.length; const key = iaKey(); if (key !== ia.key || !ia.route) { ia.key = key; ia.train = null; ia.route = iaBuildRoute(); }
  if (ia.bots.length !== ia.n) { iaClear(); for (let i = 0; i < ia.n; i++) { const b = iaBot(i, false); b.mesh = iaMesh(i); ia.group.add(b.mesh); b.trail = iaTrail(IA.COL[i]); ia.trails.push(b.trail); ia.bots.push(b); } ia.me = iaTrail(IA.ME); }
  const L = IA.LVL[ia.lvl], kept = iaParams(), S = world.spawn, rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw), bx = Math.sin(S.yaw), bz = Math.cos(S.yaw), OFF = [[-0.7, 0.3], [0.7, 0.3], [0, 1.2]];
  ia.bots.forEach((b, i) => {
    let x = S.pos.x + rx * OFF[i][0] + bx * OFF[i][1], z = S.pos.z + rz * OFF[i][0] + bz * OFF[i][1];
    if (pointBlocked(x, world.groundAt(x, z) + 0.3, z)) { x = S.pos.x + bx * (1 + i * 0.6); z = S.pos.z + bz * (1 + i * 0.6); }
    iaPlace(b, _iaV.set(x, world.groundAt(x, z) + IA.R, z), S.yaw, true); b.seg = 0; b.s = 0; b.next = 0; b.crashes = 0; b.time = 0; b.t = b.gT = 0;
    b.p = kept ? kept.p : IA.DEF; b.vmax = L.vmax * IA.PACE[i]; b.tilt = L.tilt; iaTrailClear(b.trail);
  });
  iaTrailClear(ia.me);
  if (!kept && !ia.train) { ia.train = iaTrainGen(ia.route, ia.lvl); ia.trainTxt = 'Les rivaux apprennent ce parcours…'; }
  else if (kept && !ia.train) ia.trainTxt = `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(kept.t)}`;
  iaUi();
}
function iaTick(h) {
  if (!ia.route || !ia.bots.length) return;
  if (!ia.started) { if (!game.running) return; ia.started = true; for (const b of ia.bots) b.t = b.gT = 0; }
  for (const b of ia.bots) iaStep(b, ia.route, h);
}
function iaPlace1() {                                                      // the pilot's place: gates passed, then the distance to the next one
  const R = ia.route; if (!R) return [1, 1];
  const me = game.next * 1e4 - (world.gates[game.next] ? drone.pos.distanceTo(world.gates[game.next].pos) : 0);
  let ahead = 0; for (const b of ia.bots) { const v = b.state === 'done' ? 1e9 - b.time : b.next * 1e4 - (R.gates[b.next] ? b.pos.distanceTo(R.gates[b.next].pos) : 0); if (v > me) ahead++; }
  return [ahead + 1, ia.bots.length + 1];
}
function iaFrame(dt) {
  if (!ia.started && ia.route && ia.nCol !== world.colliders.length && game.state !== 'replay') iaPrepare();          // landmarks (the Ombrière, the arches) bring their obstacles after the level: the route is planned again before the start
  if (ia.train) { const t0 = performance.now(), budget = game.state === 'play' ? 2 : 8; while (performance.now() - t0 < budget) { if (ia.train.next().done) { ia.train = null; iaUi(); break; } } }
  const show = !!ia.route && ia.bots.length > 0 && game.state !== 'replay' && iaOn(); ia.group.visible = show; if (!show) { $('osd-ia').hidden = true; return; }
  if (game.state === 'play') ia.clock = (ia.clock || 0) + dt; const now = ia.clock || 0;                // the trails age with the race: a pause freezes them
  for (const b of ia.bots) {
    b.mesh.position.copy(b.pos); b.mesh.quaternion.copy(b.quat);
    b.rpm = damp(b.rpm, b.state === 'fly' ? (b.landed ? 14 : 34 + b.thrust * 5) : 6, 6, dt); for (const p of b.mesh.userData.props) if (p.blade) p.blade.rotation.y += p.dir * b.rpm * dt;
    if (game.state === 'play' && ia.started && b.state !== 'crash') iaTrailPush(b.trail, b.pos, now); iaTrailDraw(b.trail, now);
  }
  if (game.state === 'play' && ia.started && drone.state === 'fly') iaTrailPush(ia.me, drone.pos, now); if (ia.me) { ia.me.mesh.visible = viewOf() !== 'fpv'; iaTrailDraw(ia.me, now); if (viewOf() === 'fpv') ia.me.mesh.visible = false; }
  const el = $('osd-ia'); el.hidden = game.state !== 'play';
  if (!el.hidden && (osd.iaT = (osd.iaT || 0) - dt) <= 0) { osd.iaT = 0.2; const [k, n] = iaPlace1();
    el.innerHTML = `Position <b>${k}</b>/${n} ` + ia.bots.map((b) => `<i style="color:${IA.CSS[b.i]}">${b.state === 'done' ? '✓' : b.state === 'crash' ? '✕' : '●'}</i>`).join(''); }
}
function iaResult() {                                                      // the race's ranking, after the pilot's own result
  if (!ia.bots.length || !ia.route || !ia.started) return;
  const rows = [{ name: 'Vous', t: game.time }, ...ia.bots.map((b) => ({ name: IA.NAME[b.i], t: b.state === 'done' ? b.time : Infinity }))].sort((a, b) => a.t - b.t);
  const k = rows.findIndex((r) => r.name === 'Vous') + 1, beat = rows.filter((r) => r.name !== 'Vous' && r.t < game.time);
  $('res-detail').textContent += ` · ${k === 1 ? 'Premier' : k + 'e'} sur ${rows.length} contre les rivaux${beat.length ? ' (' + beat.map((r) => `${r.name} ${fmt(r.t)}`).join(', ') + ')' : ''}`;
  if (k === 1) $('res-medal').textContent = 'Victoire contre les rivaux';
}

/* ---- the menu */
function iaUi() {
  const n = $('ia-n'), l = $('ia-lvl'), t = $('ia-txt'); if (!n) return;
  n.textContent = `Rivaux IA : ${ia.n ? ia.n : 'aucun'}`; n.setAttribute('aria-pressed', String(ia.n > 0)); l.hidden = !ia.n; l.textContent = `Niveau : ${IA.LVL[ia.lvl].fr}`;
  let txt = '';
  if (ia.n) txt = !world.city || !circOk() ? '' : freeRoam() ? 'Les rivaux courent en mode Course : votre circuit ou celui du niveau' : livOn() ? 'Pas de rivaux pendant une livraison' : settings.craft !== 'quad' ? 'Les rivaux sont des drones : prenez le drone pour les affronter' : ia.trainTxt;
  t.hidden = !txt; t.textContent = txt;
}
function iaSetN(v) { ia.n = v; store.set('drone-bureau-ia-n', String(v)); if (game.state !== 'play') iaPrepare(); else iaUi(); }
function iaSetLvl(v) { ia.lvl = v; store.set('drone-bureau-ia-niveau', v); ia.train = null; if (game.state !== 'play') iaPrepare(); else iaUi(); }
$('ia-n').addEventListener('click', () => iaSetN((ia.n + 1) % 4));
$('ia-lvl').addEventListener('click', () => { const ks = Object.keys(IA.LVL); iaSetLvl(ks[(ks.indexOf(ia.lvl) + 1) % ks.length]); });

/* === 41-viral.js === */
/* ------------------------------------------------------------------ viral flight juice, ghost racer, daily challenge, player sync & postcard share */
const viral = {
  bestCombo: 1,
  maxKmh: 0,
  runStyle: 0,
  totalKm: 0,
  trails: null,
  daily: {
    active: false,
    challenge: null,
    timeLeft: 0,
    startStyle: 0,
    ghostFrames: null,
    ghostPilot: '',
    ghostMesh: null,
    recFrames: [],
    recTimer: 0,
    elapsed: 0,
    finished: false,
  },
  sync: {
    km: 0,
    eur: 0,
    sard: 0,
    style: 0,
    timer: 0,
    pilotId: '',
    pilotName: '',
  },
};

try {
  let pid = store.get('tarpin-pilot-id');
  if (!pid) {
    pid = 'p-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    store.set('tarpin-pilot-id', pid);
  }
  viral.sync.pilotId = pid;
  viral.sync.pilotName = (store.get('tarpin-pilot-name') || '').slice(0, 24);
} catch { /* fallback */ }

const _vv1 = new V3();
const _vq1 = new THREE.Quaternion();
const _vq2 = new THREE.Quaternion();
const _vc1 = new THREE.Color();

/* ---- 1. Aerodynamic wingtip / propwash ribbon trails (zero GC ring buffer) */
function initViralTrails() {
  if (viral.trails) return;
  const N = 36;
  const mkRibbon = () => {
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.userData.noAO = true;
    line.renderOrder = 6;
    scene.add(line);
    return { line, pos, col, pts: new Float32Array(N * 3), head: 0, filled: 0 };
  };
  viral.trails = { N, left: mkRibbon(), right: mkRibbon(), acc: 0 };
}

function updateViralTrails(dt) {
  initViralTrails();
  const T = viral.trails;
  const show = (game.state === 'play' || game.state === 'replay')
    && !isCar()
    && viewOf() !== 'fpv'
    && !(game.state === 'replay' && rp.onboard)
    && !(typeof iaOn === 'function' && iaOn())
    && drone.state === 'fly'
    && !drone.landed;

  T.left.line.visible = show;
  T.right.line.visible = show;
  if (!show) {
    T.left.filled = 0;
    T.right.filled = 0;
    return;
  }

  const S = world.city && city.col ? city.col.S : 1;
  const spdKmh = drone.vel.length() * S * 3.6;
  const intensity = clamp((spdKmh - 12) / 55, 0.08, 1);

  const halfSpan = 0.055;
  const rear = 0.04;

  T.acc += dt;
  if (T.acc >= 1 / 60) {
    T.acc = 0;
    const pushPt = (rib, sx) => {
      _vv1.set(sx * halfSpan, 0.005, rear).applyQuaternion(drone.quat).add(drone.pos);
      rib.head = (rib.head + 1) % T.N;
      const j = rib.head * 3;
      rib.pts[j] = _vv1.x;
      rib.pts[j + 1] = _vv1.y;
      rib.pts[j + 2] = _vv1.z;
      if (rib.filled < T.N) rib.filled++;
    };
    pushPt(T.left, -1);
    pushPt(T.right, 1);
  }

  const combo = trott.combo || 1;
  if (combo >= 5) _vc1.setHex(0xffd23a);
  else if (spdKmh > 55 || combo >= 3) _vc1.setHex(0xff7a1a);
  else _vc1.setHex(0x52c7ff);

  const syncRib = (rib) => {
    const cnt = rib.filled;
    for (let i = 0; i < T.N; i++) {
      const idx = i < cnt ? (rib.head - i + T.N) % T.N : rib.head;
      const sj = idx * 3;
      const dj = i * 3;
      rib.pos[dj] = rib.pts[sj];
      rib.pos[dj + 1] = rib.pts[sj + 1];
      rib.pos[dj + 2] = rib.pts[sj + 2];
      const fade = i < cnt ? Math.pow(1 - i / Math.max(1, cnt - 1), 1.6) * intensity : 0;
      rib.col[dj] = _vc1.r * fade;
      rib.col[dj + 1] = _vc1.g * fade;
      rib.col[dj + 2] = _vc1.b * fade;
    }
    rib.line.geometry.attributes.position.needsUpdate = true;
    rib.line.geometry.attributes.color.needsUpdate = true;
  };
  syncRib(T.left);
  syncRib(T.right);
}

/* ---- 2. Escalating pentatonic chimes & freestyle combo tracking */
const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98];
const _origTrottScore = typeof trottScore === 'function' ? trottScore : null;
if (_origTrottScore) {
  window.__origTrottScore = _origTrottScore;
  // eslint-disable-next-line no-global-assign
  trottScore = function (pts, what, chain = true) {
    const prevCombo = trott.combo;
    const prevStyle = trott.style;
    _origTrottScore(pts, what, chain);
    const gained = Math.max(0, trott.style - prevStyle);
    viral.runStyle += gained;
    viral.sync.style += gained;
    if (trott.combo > viral.bestCombo) viral.bestCombo = trott.combo;
    if (audio.ctx && trott.combo > prevCombo && trott.combo >= 2) {
      const freq = PENTA_HZ[Math.min(PENTA_HZ.length - 1, trott.combo - 2)];
      blip(freq, 0.14, 'triangle', 0.14, freq * 1.12, 0, 0.45);
    }
  };
}

/* ---- 3. 3D Ghost Drone for Daily Challenge */
function ensureGhostMesh() {
  const D = viral.daily;
  if (D.ghostMesh) return D.ghostMesh;
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.48, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.72, depthWrite: false });
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.14), bodyMat);
  g.add(core);
  const ringGeo = new THREE.TorusGeometry(0.055, 0.008, 6, 16);
  ringGeo.rotateX(Math.PI / 2);
  for (const [rx, rz] of [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]]) {
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.position.set(rx, 0.015, rz);
    g.add(r);
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.12, 1.8, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = 0.9;
  g.add(beam);

  const cv = newCanvas(256, 64);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(11,26,42,0.85)';
  ctx.fillRect(4, 8, 248, 48);
  ctx.strokeStyle = '#35d4ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 8, 248, 48);
  ctx.fillStyle = '#ffd23a';
  ctx.font = '700 24px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FANTÔME #1', 128, 33);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(cv, true, false), transparent: true, depthTest: false }));
  label.scale.set(0.95, 0.24, 1);
  label.position.y = 0.42;
  g.add(label);

  g.userData.noAO = true;
  g.visible = false;
  scene.add(g);
  D.ghostMesh = g;
  return g;
}

function updateDailyGhost(dt) {
  const D = viral.daily;
  if (!D.active || game.state !== 'play') {
    if (D.ghostMesh) D.ghostMesh.visible = false;
    return;
  }
  if (!D.finished) {
    D.elapsed += dt;
    D.timeLeft = Math.max(0, D.timeLeft - dt);
    D.recTimer += dt;
    if (D.recTimer >= 0.1 && D.recFrames.length < 700 && drone.state === 'fly') {
      D.recTimer = 0;
      D.recFrames.push([
        +D.elapsed.toFixed(2),
        +drone.pos.x.toFixed(3),
        +drone.pos.y.toFixed(3),
        +drone.pos.z.toFixed(3),
        +drone.quat.x.toFixed(3),
        +drone.quat.y.toFixed(3),
        +drone.quat.z.toFixed(3),
        +drone.quat.w.toFixed(3),
      ]);
    }
    if (D.timeLeft <= 0) {
      finishDailyChallenge();
    }
  }

  const frames = D.ghostFrames;
  if (!frames || frames.length < 2) {
    if (D.ghostMesh) D.ghostMesh.visible = false;
    return;
  }
  const mesh = ensureGhostMesh();
  const t = D.elapsed;
  let idx = 0;
  while (idx < frames.length - 2 && frames[idx + 1][0] < t) idx++;
  const f0 = frames[idx];
  const f1 = frames[idx + 1];
  const span = Math.max(0.01, f1[0] - f0[0]);
  const a = clamp((t - f0[0]) / span, 0, 1);

  mesh.position.set(lerp(f0[1], f1[1], a), lerp(f0[2], f1[2], a), lerp(f0[3], f1[3], a));
  _vq1.set(f0[4], f0[5], f0[6], f0[7]);
  _vq2.set(f1[4], f1[5], f1[6], f1[7]);
  mesh.quaternion.slerpQuaternions(_vq1, _vq2, a);
  mesh.visible = true;
}

function finishDailyChallenge() {
  const D = viral.daily;
  if (!D.active || D.finished) return;
  D.finished = true;
  const finalScore = Math.max(0, (trott.style || 0) - D.startStyle);
  const payload = {
    challenge: D.challenge,
    score: finalScore,
    bestCombo: viral.bestCombo,
    maxKmh: viral.maxKmh,
    ghost: D.recFrames,
  };
  openMenu('pause');
  window.dispatchEvent(new CustomEvent('tarpin:daily-finish', { detail: payload }));
}

/* ---- 4. Per-player live stats sync & Frame Hook */
let _prevLivEur = typeof liv !== 'undefined' ? (liv.earned || 0) : 0;
let _prevSardGone = typeof sard !== 'undefined' && Array.isArray(sard.gone) ? sard.gone.length : 0;
let _totalEur = 0;
let _totalSard = 0;

function flushPlayerSync(forceNameSync = false) {
  const S = viral.sync;
  if (!S.pilotId) return;
  const hasDelta = S.km >= 0.01 || S.eur > 0 || S.sard > 0 || S.style > 0;
  if (!hasDelta && !forceNameSync) return;

  const payload = {
    pilotId: S.pilotId,
    pilotName: S.pilotName,
    km: +S.km.toFixed(3),
    eur: +S.eur.toFixed(2),
    sard: Math.round(S.sard),
    style: Math.round(S.style),
    bestCombo: viral.bestCombo,
    maxKmh: viral.maxKmh,
  };
  S.km = 0; S.eur = 0; S.sard = 0; S.style = 0;
  window.dispatchEvent(new CustomEvent('tarpin:player-sync', { detail: payload }));
}

let _uiPulseT = 0;
let _lastUiState = '';
function viralFrame(dt) {
  updateViralTrails(dt);
  updateDailyGhost(dt);

  if (game.state === 'play' && drone.state === 'fly') {
    const S = world.city && city.col ? city.col.S : 1;
    const mps = drone.vel.length() * S;
    const kmh = Math.round(mps * 3.6);
    if (kmh > viral.maxKmh) viral.maxKmh = kmh;
    if (world.city && !world.monde && mps > 0.5) {
      const dk = (mps * dt) / 1000;
      viral.totalKm += dk;
      viral.sync.km += dk;
    }
  }

  // Track delivery earnings & sardines independently of quartier selection
  if (typeof liv !== 'undefined') {
    const curEur = liv.earned || 0;
    if (curEur > _prevLivEur) {
      const de = curEur - _prevLivEur;
      _totalEur += de;
      viral.sync.eur += de;
    }
    _prevLivEur = curEur;
  }
  if (typeof sard !== 'undefined' && Array.isArray(sard.gone)) {
    const curGone = sard.gone.length;
    if (curGone > _prevSardGone) {
      const ds = curGone - _prevSardGone;
      _totalSard += ds;
      viral.sync.sard += ds;
    }
    _prevSardGone = curGone;
  }

  viral.sync.timer += dt;
  if (viral.sync.timer >= 10) {
    viral.sync.timer = 0;
    flushPlayerSync();
  }

  const stateKey = `${game.state}|${settings.play}|${world.cityId}|${game.next}`;
  _uiPulseT += dt;
  const interval = viral.daily.active ? 0.25 : game.state === 'play' ? 0.75 : 0.4;
  if (stateKey !== _lastUiState || _uiPulseT >= interval) {
    _lastUiState = stateKey;
    _uiPulseT = 0;
    window.dispatchEvent(new CustomEvent('tarpin:tick'));
  }
}

/* ---- 5. Viral Postcard PNG Generator */
function exportMarseillePostcard(opts = {}) {
  try {
    renderFrame(0.016, performance.now());
    const W = 1200, H = 630;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');

    const cw = canvas.width || W, ch = canvas.height || H;
    const srcRatio = cw / ch, dstRatio = W / H;
    let sx = 0, sy = 0, sw = cw, sh = ch;
    if (srcRatio > dstRatio) { sw = ch * dstRatio; sx = (cw - sw) / 2; }
    else { sh = cw / dstRatio; sy = (ch - sh) / 2; }
    g.drawImage(canvas, sx, sy, sw, sh, 0, 0, W, H);

    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, 'rgba(11,26,42,0.82)');
    grad.addColorStop(0.55, 'rgba(11,26,42,0.28)');
    grad.addColorStop(1, 'rgba(11,26,42,0.88)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // Enamel Blue Street Plate
    const where = world.city ? placeName(drone.pos.x, drone.pos.z) : world.name;
    const street = (where || 'Marseille').split(', ')[0].toUpperCase();
    g.font = '800 42px "Big Shoulders Display", "Arial Narrow", sans-serif';
    g.textBaseline = 'middle';
    const pw = Math.min(620, g.measureText(street).width + 58);
    const px = 48, py = 44, ph = 72;
    g.fillStyle = '#17408b';
    g.beginPath();
    if (g.roundRect) g.roundRect(px, py, pw, ph, 6); else g.rect(px, py, pw, ph);
    g.fill();
    g.strokeStyle = '#ece6d8';
    g.lineWidth = 2.5;
    if (g.roundRect) { g.beginPath(); g.roundRect(px + 6, py + 6, pw - 12, ph - 12, 3); g.stroke(); }
    g.fillStyle = '#ece6d8';
    g.fillText(street, px + 28, py + ph / 2 + 2, pw - 56);

    g.fillStyle = '#ff7a1a';
    g.font = '700 22px "Share Tech Mono", monospace';
    g.fillText(opts.title || 'VOL TARPIN HAUT · MARSEILLE 3D', 48, H - 178);

    g.fillStyle = '#ece6d8';
    g.font = '900 72px "Big Shoulders Display", sans-serif';
    const mainMetric = opts.scoreText || `${viral.maxKmh} KM/H · STYLE ${trott.style || 0}`;
    g.fillText(mainMetric.toUpperCase(), 48, H - 115);

    g.fillStyle = '#9fc4d6';
    g.font = '400 22px "Share Tech Mono", monospace';
    const pilotTag = viral.sync.pilotName ? `PILOTE : ${viral.sync.pilotName.toUpperCase()}` : 'TARPIN HAUT';
    const sub = [
      pilotTag,
      `COMBO MAX ×${viral.bestCombo}`,
      `POINTE ${viral.maxKmh} KM/H`,
    ].join('  ·  ');
    g.fillText(sub, 48, H - 52);

    cv.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tarpin-haut-${Date.now()}.png`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Carte postale Marseille enregistrée !');
    }, 'image/png');
  } catch (err) {
    console.warn('Postcard failed:', err);
  }
}

/* ---- 6. Clean Bridge API for React Viral UI */
window.__tarpin = {
  getState() {
    const S = world.city && city.col ? city.col.S : 1;
    const spdKmh = Math.round(drone.vel.length() * S * 3.6);
    const street = world.city ? placeName(drone.pos.x, drone.pos.z) : world.name;
    let grandTourBest = 0;
    try {
      const rec = JSON.parse(store.get('drone-bureau-record-ville-global-quad') || 'null');
      if (rec && rec.time > 0) grandTourBest = rec.time;
    } catch { /* ignore */ }
    const nextGate = world.gates && world.gates[game.next] ? world.gates[game.next] : null;
    return {
      state: game.state,
      city: !!world.city,
      cityId: world.cityId || (world.isScan ? 'scan' : 'bureau'),
      craft: settings.craft,
      play: settings.play,
      mode: settings.mode,
      pilotId: viral.sync.pilotId,
      pilotName: viral.sync.pilotName,
      lieux: LIEUX,
      street,
      speedKmh: spdKmh,
      maxKmh: viral.maxKmh,
      style: trott.style || 0,
      combo: trott.combo || 1,
      bestCombo: viral.bestCombo,
      km: viral.totalKm,
      eur: _totalEur,
      sard: _totalSard,
      dailyActive: viral.daily.active,
      dailyTimeLeft: viral.daily.timeLeft,
      dailyScore: Math.max(0, (trott.style || 0) - viral.daily.startStyle),
      dailyTitle: viral.daily.challenge?.title || '',
      hasGhost: !!(viral.daily.ghostFrames && viral.daily.ghostFrames.length > 1),
      ghostPilot: viral.daily.ghostPilot || '',
      gateNext: game.next,
      gateTotal: world.gates ? world.gates.length : 0,
      nextGateName: nextGate && nextGate.name ? nextGate.name : '',
      grandTourBest,
      iaRivals: typeof ia !== 'undefined' ? ia.n : 0,
    };
  },
  setPilotName(name) {
    const clean = (typeof name === 'string' ? name.trim() : '').slice(0, 24);
    viral.sync.pilotName = clean;
    try {
      store.set('tarpin-pilot-name', clean);
    } catch { /* ignore */ }
    flushPlayerSync(true);
  },
  async launchSpot({ level = 'global', lieu = '', x = null, z = null, craft = '', ambiance = '', startNow = true } = {}) {
    viral.daily.active = false;
    if (craft) setCraft(craft);
    if (level !== 'bureau' && level !== 'marseille' && level !== 'bb' && level !== 'global' && level !== 'monde') level = 'global';
    if (level === 'bureau') {
      await setLevel('bureau');
    } else if (level === 'monde') {
      await setLevel('monde');
    } else {
      await setLevel(level);
      let pt = null;
      if (lieu) {
        const found = LIEUX.find((l) => l[0] === lieu);
        if (found) pt = { x: found[2], z: found[3] };
      } else if (typeof x === 'number' && typeof z === 'number') {
        pt = { x, z };
      }
      if (pt && typeof departApply === 'function') {
        await departApply(pt);
      }
      if (ambiance && typeof setAmbChoice === 'function') {
        setAmbChoice(ambiance);
      }
    }
    setPlay('libre', true);
    viral.bestCombo = 1;
    viral.maxKmh = 0;
    viral.runStyle = 0;
    if (startNow) {
      startGame();
    }
  },
  async startDefaultRace({ craft = 'quad', withRivals = null, ambiance = 'doree', startNow = true } = {}) {
    viral.daily.active = false;
    if (viral.daily.ghostMesh) viral.daily.ghostMesh.visible = false;
    const chosenCraft = craft === 'car' ? 'car' : 'quad';
    setCraft(chosenCraft);
    await setLevel('global');
    if (typeof circOff === 'function') circOff();
    if (settings.delivery && typeof setDelivery === 'function') setDelivery(false);
    if (typeof withRivals === 'number' && typeof ia !== 'undefined') {
      ia.n = clamp(Math.round(withRivals), 0, 3);
      store.set('drone-bureau-ia-n', String(ia.n));
      if (typeof iaUi === 'function') iaUi();
    }
    if (ambiance && typeof setAmbChoice === 'function') {
      setAmbChoice(ambiance);
    }
    setPlay('course', true);
    if (world.courses) setGates(isCar() ? world.courses.ground : world.courses.air);
    if (world.courseSpawns) {
      const sp0 = isCar() ? world.courseSpawns.ground : world.courseSpawns.air;
      depart.home.copy(sp0.pos);
      depart.homeYaw = sp0.yaw;
      world.bed.copy(depart.home);
    }
    if (typeof departApply === 'function') {
      await departApply(null);
    }
    viral.bestCombo = 1;
    viral.maxKmh = 0;
    viral.runStyle = 0;
    if (startNow) {
      startGame();
      showBanner(
        `${GRAND_TOUR.title} · ${world.gates.length} portes`,
        isCar() ? 'Course urbaine Marseille · au chrono' : `${GRAND_TOUR.km} km · Passez sous L'Ombrière !`,
        2.8
      );
    }
  },
  async startDailyChallenge(dailyData) {
    const ch = dailyData.challenge;
    const D = viral.daily;
    D.challenge = ch;
    D.ghostFrames = Array.isArray(dailyData.ghost) ? dailyData.ghost : null;
    D.ghostPilot = dailyData.ghostPilot || '';
    D.active = false;
    D.finished = false;
    await this.launchSpot({
      level: ch.level,
      lieu: ch.lieu,
      craft: ch.craft || 'quad',
      ambiance: ch.ambiance || 'doree',
      startNow: false,
    });
    D.active = true;
    D.timeLeft = ch.durationSec || 60;
    D.elapsed = 0;
    D.recFrames = [];
    D.recTimer = 0;
    D.startStyle = trott.style || 0;
    viral.bestCombo = 1;
    viral.maxKmh = 0;
    startGame();
    showBanner(ch.title, D.ghostPilot ? `Chassez ${D.ghostPilot} · ${D.timeLeft}s` : `Défi du Jour · ${D.timeLeft}s`, 2.6);
  },
  stopDailyChallenge() {
    viral.daily.active = false;
    if (viral.daily.ghostMesh) viral.daily.ghostMesh.visible = false;
  },
  finishDailyEarly() {
    finishDailyChallenge();
  },
  flushPlayerSync,
  exportPostcard: exportMarseillePostcard,
  openOriginalMenu() {
    openMenu('menu');
  },
  resumePlay() {
    if (game.state === 'paused') resumeGame();
    else startGame();
  },
};

/* === 04-game.js === */
/* ------------------------------------------------------------------ scanned levels (experimental)
   A Gaussian-splat file is loaded with Spark, then the level is derived from it:
   floor height, a voxel collision grid, the dog's floor map, a start point and the gates. */
const scan = {
  SPARK: null, spark: null, mesh: null, name: '', pts: null, cols: null, n: 0, stride: 1,
  orient: 1, scale: 1, floorAdj: 0, floorMode: 0, tint: '#8a8275', plane: null,
};
const ORIENTS = [[0, 0, 0], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]];
const FLOOR_MODES = ['ombres', 'parquet', 'moquette', 'beton', 'scan seul'];
const scanStatus = (t) => { $('scan-status').textContent = t; };

async function loadScanFile(file, remember = true, monde = false) {
  try {
    scanStatus('Chargement du moteur de rendu…');
    if (!scan.SPARK) {
      scan.SPARK = await import(SPARK_URL);
      scan.spark = new scan.SPARK.SparkRenderer({ renderer }); scene.add(scan.spark);
    }
    scanStatus(`Lecture de ${file.name}…`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mesh = new scan.SPARK.SplatMesh({ fileBytes: bytes, fileName: file.name });
    await mesh.initialized;
    scanStatus('Calcul des collisions…');
    await new Promise((r) => setTimeout(r, 30));
    let total = 0; mesh.forEachSplat(() => { total++; });
    if (!total) throw new Error('aucun point lisible dans ce fichier');
    const stride = Math.max(1, Math.ceil(total / 1.5e6)), cap = Math.ceil(total / stride);
    const pts = new Float32Array(cap * 3), cols = new Uint8Array(cap * 3), ext = new Float32Array(cap * 6), alp = new Uint8Array(cap); let n = 0;
    mesh.forEachSplat((i, c, sc, q, opacity, color) => {
      // skip the far background shell some capture apps add (huge splats hundreds of metres away) and the big hazy blobs
      if (i % stride || opacity < 0.2 || n >= cap || Math.max(sc.x, sc.y, sc.z) > 0.6) return;
      pts[n * 3] = c.x; pts[n * 3 + 1] = c.y; pts[n * 3 + 2] = c.z; alp[n] = clamp(opacity, 0, 1) * 255;
      cols[n * 3] = clamp(color.r, 0, 1) * 255; cols[n * 3 + 1] = clamp(color.g, 0, 1) * 255; cols[n * 3 + 2] = clamp(color.b, 0, 1) * 255;
      // the two widest axes of the splat, as vectors: a wall is often a few wide flat splats, not a cloud of centres
      const x = q.x, y = q.y, z = q.z, w = q.w, col = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
      const sg = [sc.x, sc.y, sc.z], lo = sg[0] <= sg[1] && sg[0] <= sg[2] ? 0 : sg[1] <= sg[2] ? 1 : 2, a1 = (lo + 1) % 3, a2 = (lo + 2) % 3, o = n * 6;
      for (let k = 0; k < 3; k++) { ext[o + k] = col[a1][k] * sg[a1]; ext[o + 3 + k] = col[a2][k] * sg[a2]; }
      n++;
    });
    if (n < 500) throw new Error('trop peu de points opaques pour calculer des collisions');
    if (scan.mesh) { scene.remove(scan.mesh); scan.mesh.dispose?.(); }
    clearPieces();
    Object.assign(scan, { mesh, name: file.name, pts, cols, ext, alp, n, stride, scale: 1, floorAdj: 0, floorAuto: true, monde, forceYaw: monde ? mondeYaw() : null });
    scan.orient = /\.spz$/i.test(file.name) ? 0 : bestOrientation();        // SPZ files are Y-up by specification
    scene.add(mesh);
    rebuildScan();
    scanStatus(`${file.name} : ${total.toLocaleString('fr-FR')} points, ${world.gateList.length} portes placées.`);
    if (monde) { syncLevelUi(); resetRun(); openMenu('menu'); return; }
    $('kicker').textContent = `Prototype · scan « ${file.name} »`; if (remember) recentsAdd(file); else syncLevelUi();
    $('lede').textContent = world.gateList.length ? `${world.gateList.length} portes ont été placées dans l'espace libre du scan. Le chien dort quelque part au sol.` : "Pas assez d'espace libre repéré pour placer des portes : vol libre, avec le chien.";
    resetRun(); openMenu('menu');
  } catch (err) {
    console.error(err);
    scanStatus(`Le scan n'a pas pu être chargé (${err && err.message ? err.message : err}). Le bureau test reste disponible.`);
  }
}
const _rot = new THREE.Matrix4(), _eu = new THREE.Euler();
function orientRow(i, row) { _rot.makeRotationFromEuler(_eu.set(...ORIENTS[i])); const e = _rot.elements; return [e[row], e[row + 4], e[row + 8]]; }
function percentile(sorted, p) { return sorted[clamp(Math.round(p * (sorted.length - 1)), 0, sorted.length - 1)]; }
/* Up is the orientation where the lowest part of the scan holds the densest horizontal layer: the floor. */
function bestOrientation() {
  const { pts, n } = scan, step = Math.max(1, Math.floor(n / 30000)); let best = 1, bs = -1;
  for (let o = 0; o < ORIENTS.length; o++) {
    const [a, b, c] = orientRow(o, 1), ys = [];
    for (let i = 0; i < n; i += step) ys.push(a * pts[i * 3] + b * pts[i * 3 + 1] + c * pts[i * 3 + 2]);
    ys.sort((p, q) => p - q);
    const lo = percentile(ys, 0.01), hi = percentile(ys, 0.99), bins = new Uint32Array(40);
    for (const y of ys) { const k = Math.floor(((y - lo) / (hi - lo || 1)) * 40); if (k >= 0 && k < 40) bins[k]++; }
    let m = 0; for (let k = 0; k < 12; k++) m = Math.max(m, bins[k]);
    const s = m / ys.length; if (s > bs + 1e-6) { bs = s; best = o; }
  }
  return best;
}
function rebuildScan() {
  const { pts, cols, n, mesh } = scan, s = scan.scale;
  leaveCity(); clearWorld(); recClear(); world.group.visible = false; world.isScan = true; world.name = scan.name;
  // a scan is already a photograph: no tone mapping, neutral light for the drone and the dog only
  renderer.toneMapping = THREE.NoToneMapping; air.group.visible = false; camera.far = 900; camera.updateProjectionMatrix();
  scene.environment = studioEnv; scene.environmentIntensity = 0.55; lights.hemi.intensity = 1.1; lights.sun.intensity = 2.6; scene.background.set(0x0b0e12);
  lights.windows.forEach((p) => { p.intensity = 0; }); lights.bounce.forEach((p) => { p.intensity = 0; }); lightsOn();
  aimSun(48, 25); syncFx();
  let rx = orientRow(scan.orient, 0), rz = orientRow(scan.orient, 2); const ry = orientRow(scan.orient, 1), { ext, alp } = scan;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  const place = () => { for (let i = 0; i < n; i++) { const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]; X[i] = s * (rx[0] * x + rx[1] * y + rx[2] * z); Y[i] = s * (ry[0] * x + ry[1] * y + ry[2] * z); Z[i] = s * (rz[0] * x + rz[1] * y + rz[2] * z); } };
  place();
  // turn the scan so its walls run along the axes: test every degree and keep the one where points pile up into the sharpest lines
  let yaw = 0, best = -1; const stp = Math.max(1, Math.floor(n / 30000)), hu = new Float32Array(512), hv = new Float32Array(512);
  for (let deg = 0; deg < 90 && scan.forceYaw == null; deg++) {
    const c = Math.cos(deg * DEG), sn = Math.sin(deg * DEG); hu.fill(0); hv.fill(0);
    for (let i = 0; i < n; i += stp) { const u = Math.floor((X[i] * c + Z[i] * sn) / 0.06) + 256, v = Math.floor((-X[i] * sn + Z[i] * c) / 0.06) + 256; if (u >= 0 && u < 512) hu[u]++; if (v >= 0 && v < 512) hv[v]++; }
    let sc = 0; for (let k = 0; k < 512; k++) sc += hu[k] * hu[k] + hv[k] * hv[k];
    if (sc > best) { best = sc; yaw = deg; }
  }
  if (yaw > 45) yaw -= 90; yaw *= DEG; if (scan.forceYaw != null) yaw = scan.forceYaw; scan.yaw = yaw;   // the world level turns the office to face its street
  { const c = Math.cos(yaw), sn = Math.sin(yaw), nxr = rx.map((v, k) => c * v + sn * rz[k]), nzr = rx.map((v, k) => -sn * v + c * rz[k]); rx = nxr; rz = nzr; }
  place();
  const step = Math.max(1, Math.floor(n / 40000)), sx = [], sy = [], sz = [];
  for (let i = 0; i < n; i += step) { sx.push(X[i]); sy.push(Y[i]); sz.push(Z[i]); }
  for (const a of [sx, sy, sz]) a.sort((p, q) => p - q);
  const x0 = percentile(sx, 0.01), x1 = percentile(sx, 0.99), z0 = percentile(sz, 0.01), z1 = percentile(sz, 0.99);
  const ylo = percentile(sy, 0.003), yhi = percentile(sy, 0.995);
  // floor: the lowest strong horizontal layer. Not the densest one: a table or a worktop often holds more points than the floor.
  const nb = Math.max(8, Math.ceil((yhi - ylo) / 0.04)), bins = new Float32Array(nb), raw = new Uint32Array(nb);
  for (const y of sy) { const k = Math.floor((y - ylo) / 0.04); if (k >= 0 && k < nb) raw[k]++; }
  let top = 0; for (let k = 0; k < nb; k++) { bins[k] = 0.25 * (raw[k - 1] || 0) + 0.5 * raw[k] + 0.25 * (raw[k + 1] || 0); top = Math.max(top, bins[k]); }
  let fk = 0; for (let k = 1; k < nb - 1; k++) if (bins[k] >= 0.22 * top && bins[k] >= bins[k - 1] && bins[k] >= bins[k + 1]) { fk = k; break; }
  const floorY = ylo + (fk + 0.5) * 0.04 + scan.floorAdj;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  mesh.quaternion.setFromEuler(_eu.set(...ORIENTS[scan.orient])).premultiply(_q.setFromAxisAngle(_up.set(0, 1, 0), yaw)); mesh.scale.setScalar(s);
  mesh.position.set(-cx, -floorY, -cz);
  const hx = Math.min(20, (x1 - x0) / 2 + 0.2), hz = Math.min(20, (z1 - z0) / 2 + 0.2), H = clamp(yhi - floorY + 0.3, 2.2, 4.5);
  world.bounds.min.set(-hx, 0, -hz); world.bounds.max.set(hx, H, hz);

  // voxel occupancy: each splat is spread over the surface it covers, weighted by its opacity
  let cs = 0.08; const vol = (2 * hx) * H * (2 * hz); if (vol / (cs * cs * cs) > 14e6) cs = Math.cbrt(vol / 14e6);
  const nx = Math.ceil(2 * hx / cs), ny = Math.ceil(H / cs), nz = Math.ceil(2 * hz / cs), N = nx * ny * nz, cs2 = cs * cs;
  const cov = new Float32Array(N), floorCov = new Float32Array(nx * nz); let fr = 0, fg = 0, fb = 0, fc = 0;
  const put = (x, y, z, w) => {
    const a = Math.floor((x + hx) / cs), c = Math.floor((z + hz) / cs); if (a < 0 || c < 0 || a >= nx || c >= nz) return;
    if (Math.abs(y) < 0.25) floorCov[c * nx + a] += w;
    const b = Math.floor(y / cs); if (b >= 0 && b < ny) cov[(b * nz + c) * nx + a] += w;
  };
  for (let i = 0; i < n; i++) {
    const x = X[i] - cx, y = Y[i] - floorY, z = Z[i] - cz, al = alp[i] / 255, o = i * 6;
    if (Math.abs(y) < 0.15) { fr += cols[i * 3]; fg += cols[i * 3 + 1]; fb += cols[i * 3 + 2]; fc++; }
    const tv = (k) => [s * (rx[0] * ext[k] + rx[1] * ext[k + 1] + rx[2] * ext[k + 2]), s * (ry[0] * ext[k] + ry[1] * ext[k + 1] + ry[2] * ext[k + 2]), s * (rz[0] * ext[k] + rz[1] * ext[k + 1] + rz[2] * ext[k + 2])];
    const A = tv(o), B = tv(o + 3), l1 = Math.hypot(A[0], A[1], A[2]), l2 = Math.hypot(B[0], B[1], B[2]), big = Math.max(l1, l2);
    if (big < 0.03) { put(x, y, z, al * Math.min(1, Math.PI * 2.25 * l1 * l2 / cs2)); continue; }
    const n1 = Math.min(8, Math.ceil(1.5 * l1 / (cs * 0.5))), n2 = Math.min(8, Math.ceil(1.5 * l2 / (cs * 0.5)));
    const w = al * Math.min(1, (n1 ? 1.5 * l1 / n1 : Math.min(cs, 3 * l1)) * (n2 ? 1.5 * l2 / n2 : Math.min(cs, 3 * l2)) / cs2);
    for (let i1 = -n1; i1 <= n1; i1++) for (let i2 = -n2; i2 <= n2; i2++) {
      const f1 = n1 ? i1 / n1 : 0, f2 = n2 ? i2 / n2 : 0; if (f1 * f1 + f2 * f2 > 1.05) continue;
      put(x + (A[0] * f1 + B[0] * f2) * 1.5, y + (A[1] * f1 + B[1] * f2) * 1.5, z + (A[2] * f1 + B[2] * f2) * 1.5, w);
    }
  }
  // a phone scan often rebuilds the floor as a fuzzy slab some 30 cm thick: nothing below that height counts as an obstacle
  const solid = new Uint8Array(N), jMin = Math.ceil(0.32 / cs);
  for (let j = jMin; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const id = (j * nz + k) * nx + i; if (cov[id] < 0.35) continue;
    let nb2 = 0;                                   // drop isolated cells: floating specks are not walls
    for (let dj = -1; dj <= 1 && nb2 < 2; dj++) for (let dk = -1; dk <= 1 && nb2 < 2; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj && !dk) continue;
      const a = i + di, b = j + dj, c = k + dk; if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      if (cov[(b * nz + c) * nx + a] >= 0.2 && ++nb2 >= 2) break;
    }
    if (nb2 >= 2) solid[id] = 1;
  }
  world.vox = { cs, nx, ny, nz, ox: -hx, oy: 0, oz: -hz, solid, jMin };
  if (!scan.monde) {                               // a scan alone is a closed box; in the world level the city holds the craft
    addCollider(-hx - 2, -2, -hz - 2, hx + 2, 0, hz + 2, true); addCollider(-hx - 2, H, -hz - 2, hx + 2, H + 2, hz + 2, true);
    addCollider(-hx - 2, 0, hz, hx + 2, H, hz + 2, true); addCollider(-hx - 2, 0, -hz - 2, hx + 2, H, -hz, true);
    addCollider(-hx - 2, 0, -hz, -hx, H, hz, true); addCollider(hx, 0, -hz, hx + 2, H, hz, true);
  }
  scan.H = H; scan.ceilY = yhi - floorY; buildNav();
  if (fc) scan.tint = '#' + new THREE.Color().setRGB(fr / fc / 255, fg / fc / 255, fb / fc / 255, THREE.SRGBColorSpace).getHexString();

  // keep to what the scan really saw: floor cells with no floor evidence nearby are unknown ground, closed to the dog and to gates
  const nav = world.nav, NN = nav.nx * nav.nz, known = new Uint8Array(NN);
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) {
    const a = Math.floor((navX(i) + hx) / cs), c = Math.floor((navZ(k) + hz) / cs); let f = 0;
    for (let dc = -1; dc <= 1; dc++) for (let da = -1; da <= 1; da++) { const aa = a + da, cc = c + dc; if (aa >= 0 && cc >= 0 && aa < nx && cc < nz) f += floorCov[cc * nx + aa]; }
    if (f >= 0.5) known[k * nav.nx + i] = 1;
  }
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) {                  // close small holes: a patch the camera missed inside the room
    let near = 0; for (let dk = -2; dk <= 2 && !near; dk++) for (let di = -2; di <= 2; di++) { const a = i + di, c = k + dk; if (a >= 0 && c >= 0 && a < nav.nx && c < nav.nz && known[c * nav.nx + a]) { near = 1; break; } }
    if (!near) nav.blocked[k * nav.nx + i] = 1;
  }
  const clearAt = (x, y, z, r) => { for (let a = -r; a <= r; a += cs) for (let b = -r; b <= r; b += cs) for (let c = -r; c <= r; c += cs) if (a * a + b * b + c * c <= r * r && voxAt(x + a, y + b, z + c)) return false; return true; };
  // distance of every free cell to the nearest obstacle, by a breadth-first sweep from all blocked cells
  const dist = new Int16Array(NN).fill(-1), bq = [];
  for (let id = 0; id < NN; id++) if (nav.blocked[id]) { dist[id] = 0; bq.push(id); }
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) if ((i === 0 || k === 0 || i === nav.nx - 1 || k === nav.nz - 1) && dist[k * nav.nx + i] < 0) { dist[k * nav.nx + i] = 1; bq.push(k * nav.nx + i); }
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let q = 0; q < bq.length; q++) { const id = bq[q], i = id % nav.nx, k = (id / nav.nx) | 0; for (const [di, dk] of N4) { const a = i + di, c = k + dk; if (a < 0 || c < 0 || a >= nav.nx || c >= nav.nz) continue; const nid = c * nav.nx + a; if (dist[nid] < 0) { dist[nid] = dist[id] + 1; bq.push(nid); } } }
  // start in the largest open area, at its roomiest spot with clear air above
  const comp = new Int32Array(NN).fill(-1), sizes = []; let bestComp = -1;
  for (let id = 0; id < NN; id++) {
    if (nav.blocked[id] || comp[id] >= 0) continue;
    const c = sizes.length, st = [id]; comp[id] = c; let sz = 0;
    while (st.length) { const cur = st.pop(), i = cur % nav.nx, k = (cur / nav.nx) | 0; sz++; for (const [di, dk] of N4) { const a = i + di, cc = k + dk; if (a < 0 || cc < 0 || a >= nav.nx || cc >= nav.nz) continue; const nid = cc * nav.nx + a; if (!nav.blocked[nid] && comp[nid] < 0) { comp[nid] = c; st.push(nid); } } }
    sizes.push(sz); if (bestComp < 0 || sz > sizes[bestComp]) bestComp = c;
  }
  const cand = []; for (let id = 0; id < NN; id++) if (comp[id] === bestComp) cand.push(id);
  cand.sort((p, q) => dist[q] - dist[p]);
  let sp = null;
  for (const id of cand.slice(0, 400)) { const x = navX(id % nav.nx), z = navZ((id / nav.nx) | 0); if (clearAt(x, 0.55, z, 0.3) && clearAt(x, 1.1, z, 0.3)) { sp = [id % nav.nx, (id / nav.nx) | 0]; break; } }
  if (!sp) sp = cand.length ? [cand[0] % nav.nx, (cand[0] / nav.nx) | 0] : nearestFree(navI(0), navK(0));
  world.spawn.pos.set(navX(sp[0]), 0, navZ(sp[1])); world.spawn.yaw = 0;
  // floor reachable from the start: keeps gates and the dog inside the scanned room
  const reach = new Uint8Array(NN), queue = [sp[1] * nav.nx + sp[0]]; reach[queue[0]] = 1;
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q], i = id % nav.nx, k = (id / nav.nx) | 0;
    for (const [di, dk] of N4) {
      const a = i + di, c = k + dk; if (a < 0 || c < 0 || a >= nav.nx || c >= nav.nz) continue;
      const nid = c * nav.nx + a; if (reach[nid] || nav.blocked[nid]) continue; reach[nid] = 1; queue.push(nid);
    }
  }
  // how much of the reachable floor did the scan really capture? If little, lay a library floor tinted to the measured colour
  let seen = 0; for (const id of queue) { const a = Math.floor((navX(id % nav.nx) + hx) / cs), c = Math.floor((navZ((id / nav.nx) | 0) + hz) / cs); if (floorCov[c * nx + a] >= 0.25) seen++; }
  scan.floorCoverage = seen / Math.max(1, queue.length);
  if (scan.floorAuto) {
    scan.floorAuto = false; const hsl = {}; new THREE.Color(scan.tint).getHSL(hsl);
    scan.floorMode = scan.floorCoverage >= 0.6 ? 0 : hsl.s < 0.14 ? 3 : hsl.h > 0.03 && hsl.h < 0.15 ? 1 : 2;
  }
  // the same scan always gets the same course, so a best time means something: the draw is seeded by the file's name and size
  let seed = n >>> 0; for (const ch of scan.name) seed = (Math.imul(seed ^ ch.charCodeAt(0), 2654435761) >>> 0) || 1;
  const srnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = () => { const id = queue[(srnd() * queue.length) | 0]; return [navX(id % nav.nx), navZ((id / nav.nx) | 0)]; };
  let bed = [world.spawn.pos.x, world.spawn.pos.z], bd = -1;
  for (let t = 0; t < 60; t++) { const [x, z] = pick(), d = Math.hypot(x - world.spawn.pos.x, z - world.spawn.pos.z); if (d > bd && d < 7) { bd = d; bed = [x, z]; } }
  world.bed.set(bed[0], 0, bed[1]);
  const found = [];
  // ask for roomy spots first; in a cluttered scan, settle for tighter ones rather than a two-gate course
  for (const [room, apart] of [[0.5, 1.3], [0.42, 1.1], [0.34, 0.95]]) {
    for (let t = 0; t < 1500 && found.length < 6; t++) {
      const [x, z] = pick(), y = 0.7 + srnd() * (Math.min(1.7, H - 0.7) - 0.7);
      if (Math.abs(x) > hx - 0.7 || Math.abs(z) > hz - 0.7) continue;
      if (Math.hypot(x - world.spawn.pos.x, z - world.spawn.pos.z) < apart) continue;
      if (found.some((g) => Math.hypot(g[0] - x, g[1] - y, g[2] - z) < apart)) continue;
      if (clearAt(x, y, z, room)) found.push([x, y, z]);
    }
    if (found.length >= 5) break;
  }
  const ordered = []; let px = world.spawn.pos.x, pz = world.spawn.pos.z;
  while (found.length) {
    let bi = 0, bdist = 1e9; found.forEach((g, i) => { const d = Math.hypot(g[0] - px, g[2] - pz); if (d < bdist) { bdist = d; bi = i; } });
    const g = found.splice(bi, 1)[0]; ordered.push({ pos: g, yaw: Math.atan2(g[0] - px, g[2] - pz), r: 0.45 }); px = g[0]; pz = g[2];
  }
  if (ordered.length) world.spawn.yaw = Math.atan2(-(ordered[0].pos[0] - world.spawn.pos.x), -(ordered[0].pos[2] - world.spawn.pos.z));
  const airGates = ordered.length >= 2 ? ordered : [];
  world.courses = { air: airGates, ground: airGates.map((g) => ({ pos: [g.pos[0], 0.4, g.pos[2]], yaw: g.yaw, r: 0.4 })) };       // same spots at floor level for the car
  setGates(isCar() ? world.courses.ground : world.courses.air);
  applyFloorMode(); syncPieces();
  $('scanbar').hidden = !!scan.monde;
  if (scan.monde) attachMonde();
}
function applyFloorMode() {
  const mode = FLOOR_MODES[scan.floorMode], b = world.bounds, w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  if (scan.plane) { scene.remove(scan.plane); scan.plane.geometry.dispose(); scan.plane.material.dispose(); scan.plane = null; }
  $('sc-floor').textContent = `Sol : ${mode}`;
  const blobs = world.isScan && mode === 'scan seul'; dog.parts.blob.visible = blobs; droneBlob.visible = blobs;
  if (!world.isScan || mode === 'scan seul') return;
  const mat = mode === 'ombres' ? new THREE.ShadowMaterial({ opacity: 0.36 }) : surfaceMaterial(mode, scan.tint, w, d);
  let geo = new THREE.PlaneGeometry(w, d);
  if (scan.monde) { const sh = new THREE.Shape(mondeOfficePoly(0).map(([x, z]) => new THREE.Vector2(x, -z))); geo = new THREE.ShapeGeometry(sh);
    const P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) - b.min.x) / w, (P.getY(i) + b.max.z) / d); }   // only the office floor, the street has its own
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2; plane.position.y = mode === 'ombres' ? 0.02 : 0.035; plane.receiveShadow = true; plane.renderOrder = 10; plane.userData.noAO = true;
  scene.add(plane); scan.plane = plane;
}
function leaveScan() {
  clearPieces(); if (world.monde) leaveCity(); scan.monde = false; scan.forceYaw = null;
  if (scan.mesh) { scene.remove(scan.mesh); scan.mesh.dispose?.(); scan.mesh = null; }
  if (scan.plane) { scene.remove(scan.plane); scan.plane.geometry.dispose(); scan.plane = null; }
  dog.parts.blob.visible = false; droneBlob.visible = false; world.isScan = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; air.group.visible = true; camera.far = 120; camera.updateProjectionMatrix();
  $('scanbar').hidden = true; scanStatus('');
}
const LEDE = {
  global: "Marseille en sept quartiers d'un seul tenant : le Vieux-Port, le Panier et le MUCEM, la Bonne Mère, la Corniche et le vallon des Auffes, les plages du Prado, la Cité radieuse et le Vélodrome. 51\u00a0000 immeubles et autant d'arbres à l'échelle 1:4, d'après les données ouvertes de l'IGN, d'OpenStreetMap et de Panoramax. Les tramways T1, T2 et T3 roulent sur leurs vraies voies, un paquebot est à quai au J4. En vol libre, cherchez votre rue sur la carte et décollez devant chez vous ; O prend une photo, « Partager ce lieu » donne le lien de l'endroit.",
  bureau: "Sept portes à passer dans l'ordre, le plus vite possible. Le chien dort près du canapé et se réveille de temps en temps : au-dessus de 1,5\u00a0m, vous êtes hors de portée.",
  monde: "Le bureau scanné, posé à sa vraie place au deuxième étage du 18 rue d'Italie. Un tour du Carton, puis sortie par la fenêtre à barreaux du couloir, côté cour (les barreaux ont été sciés), par-dessus le toit jusqu'à la rue, et retour par la même fenêtre. En voiture, on reste dedans : l'appui est à un mètre du sol.",
  bb: "Marseille en grand : 2,4\u00a0km de côté, du Vieux-Port à la gare Saint-Charles, des Réformés à la Major, de la Plaine à Castellane et jusqu'à Notre-Dame de la Garde, 24\u00a0000 immeubles, toujours à l'échelle 1:4. Le grand tour part du bureau, remonte la Canebière jusqu'aux Réformés, grimpe l'escalier de Saint-Charles, passe la Porte d'Aix, le Panier et la Major, survole le port, monte à la Bonne Mère et revient par Castellane et la Plaine. Relief et toits d'après le LiDAR de l'IGN, voirie et arbres d'après OpenStreetMap, façades photographiées (Panoramax) là où elles existent ; le nom de la rue et le numéro s'affichent en bas à gauche (Base Adresse Nationale).",
  marseille: "Le quartier du bureau, reconstruit depuis les données ouvertes de l'IGN : relief et toits au LiDAR à 50\u00a0cm, photo aérienne à 20\u00a0cm, 2\u00a0395 immeubles sur 640\u00a0m de côté, avec chaussées, trottoirs, passages piétons, rails du tram et arbres placés d'après OpenStreetMap, lampadaires, voitures garées, et le Kiosque de la place Félix-Baret à sa vraie mesure. Cours Lieutaud, autour de la préfecture et dans quelques rues voisines, les façades sont les vraies : 2,4\u00a0km de murs habillés avec les photos de rue Panoramax. Ailleurs, là où aucune photo libre n'existe encore (la rue d'Italie en fait partie), elles viennent de la bibliothèque. Tout est à l'échelle 1:4. Douze portes entre la rue d'Italie et la rue de Rome ; pas de chien dehors.",
};
/* Levels in the menu: the two built-in ones, then the scans loaded most recently. The scans are kept in the browser
   (IndexedDB) so they are still listed on the next visit; if storage is refused they last for the session only. */
const recents = { list: [], max: 5 };
/* Scans shipped with the site (a levels/ folder next to the page, listed in levels/index.json). Absent when the page is served alone. */
const bundled = { list: [] };
async function bundledLoad() {
  try { const r = await fetch('levels/index.json'); if (!r.ok) return; const j = await r.json(); if (Array.isArray(j)) bundled.list = j.filter((e) => e && typeof e.file === 'string' && /^[\w.-]+$/.test(e.file)).map((e) => ({ file: e.file, name: String(e.name || e.file) })); } catch { return; }
  syncLevelUi();
}
async function loadBundled(i) {
  const e = bundled.list[i]; if (!e) return;
  try { scanStatus(`Téléchargement de « ${e.name} »…`); const r = await fetch('levels/' + e.file); if (!r.ok) throw new Error(r.status); await loadScanFile(new File([await r.blob()], e.file), false); }
  catch (err) { console.error(err); scanStatus(`« ${e.name} » n'a pas pu être téléchargé.`); syncLevelUi(); }
}
function scanDb() {
  return new Promise((res, rej) => { try { const r = indexedDB.open('drone-bureau', 1); r.onupgradeneeded = () => r.result.createObjectStore('scans', { keyPath: 'name' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
}
async function recentsLoad() {
  try {
    const db = await scanDb(), all = await new Promise((res, rej) => { const q = db.transaction('scans').objectStore('scans').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    for (const r of all.sort((a, b) => b.time - a.time)) if (recents.list.length < recents.max && !recents.list.some((e) => e.name === r.name)) recents.list.push({ name: r.name, file: new File([r.blob], r.name), time: r.time });
  } catch { /* no storage here: the list simply starts empty */ }
  syncLevelUi();
}
async function recentsAdd(file) {
  const dropped = recents.list.filter((e) => e.name !== file.name).slice(recents.max - 1);
  recents.list = [{ name: file.name, file, time: Date.now() }, ...recents.list.filter((e) => e.name !== file.name)].slice(0, recents.max); syncLevelUi();
  try { const db = await scanDb(), st = db.transaction('scans', 'readwrite').objectStore('scans'); st.put({ name: file.name, blob: file, time: Date.now() }); for (const e of dropped) st.delete(e.name); } catch { /* kept for this session only */ }
}
function syncLevelUi() {
  const lvl = world.monde ? 'monde' : world.city ? (world.cityId || 'marseille') : world.isScan ? '' : 'bureau', sel = $('level-select'), opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
  sel.textContent = ''; sel.append(opt('bureau', 'Bureau · niveau par défaut'), opt('marseille', "Marseille · rue d'Italie"), opt('bb', 'Marseille BB · de Saint-Charles à la Bonne Mère'), opt('global', 'Marseille global · BB, MUCEM, Corniche, plages, Prado et Vélodrome'));
  if (bundled.list.some((e) => e.file === MONDE.file)) sel.append(opt('monde', 'Le Carton → Marseille · par la fenêtre'));
  if (bundled.list.length) { const grp = document.createElement('optgroup'); grp.label = 'Niveaux scannés'; bundled.list.forEach((e, i) => grp.append(opt('lvl:' + i, e.name))); sel.append(grp); }
  if (recents.list.length) { const grp = document.createElement('optgroup'); grp.label = 'Derniers scans chargés'; recents.list.forEach((e, i) => grp.append(opt('scan:' + i, e.name))); sel.append(grp); }
  const cur = recents.list.findIndex((e) => e.name === scan.name), shipped = bundled.list.findIndex((e) => e.file === scan.name);
  if (world.isScan && !world.monde && cur < 0 && shipped < 0) sel.append(opt('scan', scan.name || 'Scan'));
  sel.value = lvl || (shipped >= 0 ? 'lvl:' + shipped : cur >= 0 ? 'scan:' + cur : 'scan');
  departUi(); $('btn-dog').hidden = world.city && !world.monde; $('credits').hidden = !world.city; $('btn-street').hidden = !(world.city && streetView.ix); $('btn-liv').hidden = !(world.city && !world.monde && streetView.ix); $('amb-row').hidden = !world.city; ambLabel();
  if (!levelRestore.busy) store.set('drone-bureau-niveau', lvl || (shipped >= 0 ? 'lvl:' + bundled.list[shipped].file : cur >= 0 ? 'scan:' + scan.name : ''));
  if (lvl) { $('kicker').textContent = { bureau: 'Niveau « Bureau test »', marseille: "Niveau « Marseille, rue d'Italie »", bb: 'Niveau « Marseille BB » · 5,8 km²', global: 'Niveau « Marseille global » · 7 quartiers, 20 km²', monde: 'Niveau « Le Carton → Marseille »' }[lvl]; $('lede').textContent = LEDE[lvl]; }
}
function backToOffice() {
  recClear(); buildRoom(LEVEL_BUREAU); syncFx(); syncLevelUi();
  resetRun(); openMenu('menu');
}
function exitScan() { leaveScan(); backToOffice(); }
/* Come back to the level played last. A level that failed to open is not tried again automatically. */
const levelRestore = { busy: true };
async function restoreLevel() {
  lienBoot(); const want = store.get('drone-bureau-niveau') || '', failed = store.get('drone-bureau-niveau-essai') === want;
  levelRestore.busy = false;
  if (!want || want === 'bureau' || failed || game.state === 'play') return;
  store.set('drone-bureau-niveau-essai', want);
  try {
    if (want === 'marseille' || want === 'monde' || want === 'bb' || want === 'global') await setLevel(want);
    else if (want.startsWith('lvl:')) { const i = bundled.list.findIndex((e) => e.file === want.slice(4)); if (i >= 0) await loadBundled(i); }
    else if (want.startsWith('scan:')) { const r = recents.list.find((e) => e.name === want.slice(5)); if (r) await loadScanFile(r.file); }
  } finally { store.set('drone-bureau-niveau-essai', ''); }
}
let levelBusy = false;
async function setLevel(id) {
  if (levelBusy || game.state === 'play') return;
  if (id === 'monde') {
    if (world.monde) return;
    levelBusy = true; scanStatus('Chargement du Carton dans Marseille…');
    try { await new Promise((r) => setTimeout(r, 30)); await enterMonde(); syncLevelUi(); }
    catch (e) { console.error(e); scanStatus(`Le niveau Le Carton → Marseille n'a pas pu être chargé (${e.message}).`); if (world.isScan) leaveScan(); leaveCity(); backToOffice(); }
    levelBusy = false;
  } else if (id === 'marseille' || id === 'bb' || id === 'global') {
    if (world.city && !world.monde && world.cityId === id) return;
    levelBusy = true; scanStatus(id === 'bb' ? 'Chargement de Marseille BB (une quarantaine de Mo)…' : id === 'global' ? 'Chargement de Marseille global (une cinquantaine de Mo)…' : 'Chargement de Marseille…');
    const far = id !== 'marseille' || !document.getElementById('data-marseille'); if (far) loadBegin(id === 'bb' ? 'Marseille BB arrive' : 'Marseille arrive');
    try { await new Promise((r) => setTimeout(r, 30)); if (world.monde && world.isScan) leaveScan(); await enterCity(id, districtFirst(id)); scanStatus(''); syncLevelUi(); resetRun(); openMenu('menu'); circSync(); await departSync(); if (lien.note) { scanStatus(lien.note); lien.note = ''; } }
    catch (e) { console.error(e); scanStatus(`Le niveau Marseille n'a pas pu être chargé (${e.message}).`); if (world.city) { leaveCity(); backToOffice(); } }
    finally { if (far) loadEnd(); }
    levelBusy = false;
  } else if (world.city || world.isScan) { if (world.isScan) leaveScan(); leaveCity(); backToOffice(); }
}
const droneBlob = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
droneBlob.rotation.x = -Math.PI / 2; droneBlob.visible = false; droneBlob.userData.noAO = true; scene.add(droneBlob);

/* ------------------------------------------------------------------ game flow */
const game = { state: 'menu', next: 0, time: 0, running: false, caught: 0, crashes: 0, prev: new V3(), orbit: 0, splits: [], best: null, record: false, safe: new V3(), safeYaw: 0, safeT: 0, hasSafe: false };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };
const bestKey = () => (circIsOn() ? circRecKey(circ.cur) : `drone-bureau-record-${world.isScan ? 'scan-' + scan.name : world.city ? (world.cityId === 'marseille' ? 'marseille-italie' : 'ville-' + world.cityId) : LEVEL_BUREAU.id}-${settings.craft}`);      // one record per level and craft (the first city level keeps the key it always had)
function loadBest() { try { const b = JSON.parse(store.get(bestKey()) || 'null'); return b && b.time > 0 && Array.isArray(b.splits) ? b : null; } catch { return null; } }
const MEDAL_NAME = { or: 'Médaille d\'or', argent: 'Médaille d\'argent', bronze: 'Médaille de bronze' };
function activeMedals() {
  if (world.isScan || circIsOn()) return null;
  if (world.city) return world.cityId === 'global' && !isCar() ? GRAND_TOUR.medals[settings.craft] || null : null;
  return LEVEL_BUREAU.medals[settings.craft] || null;
}
function medalFor(t) { const m = activeMedals(); if (!m) return null; return t <= m.or ? 'or' : t <= m.argent ? 'argent' : t <= m.bronze ? 'bronze' : null; }

function resetRun() {
  Object.assign(game, { next: 0, time: 0, running: false, caught: 0, crashes: 0, splits: [], best: loadBest(), hasSafe: false, safeT: 0 });
  placeDrone(world.spawn.pos, world.spawn.yaw, true); game.prev.copy(drone.pos);
  dog.held = false; placeDog(); paintGates(0); updatePips(); resetTargets(); livReset(); iaPrepare();
}
function startHint() {
  if (!world.gateList.length && !world.city) return ['Vol libre', 'Aucune porte sur ce scan'];
  if (!freeRoam() && !isCar() && world.gates[0] && world.gates[0].name) return [`${GRAND_TOUR.title} · ${world.gates.length} portes`, `Cap sur ${world.gates[0].name} — passez la porte orange`];
  const t = freeRoam() ? (isCar() ? 'Balade libre' : 'Vol libre') : isCar() ? 'Zou !' : 'Gaz !';
  if (isCar()) return [t, touchAxes.active ? 'Stick gauche pour rouler, boutons Saut et Turbo à droite' : 'Flèches pour rouler, Espace pour sauter et déraper, Maj pour le turbo'];
  if (settings.mode === 'mouse') return [t, 'Espace pour monter, Z (W) pour avancer'];
  if (settings.mode === 'assist' && !touchAxes.active) return [t, 'Z (W) pour monter, flèches pour avancer'];
  return [t, freeRoam() ? 'Allez où vous voulez' : 'Passez la porte orange'];
}
function startGame() {
  if (depart.busy) return;                                   // the district of the chosen start is still on its way
  if (world.city && settings.weather && amb.played) { const id = rollAmbiance(); if (id !== amb.id || settings.ambChoice === 'alea') setAmbiance(id); } amb.played = true;      // a new flight, another sky
  showCraft(); resetRun(); recStart(); game.state = 'play';
  $('menu').hidden = true; $('osd').hidden = false; $('touch').hidden = !touchAxes.active; labelSticks();
  initAudio(); if (usesMouse()) lockMouse(); canvas.focus?.();
  const [a, b] = startHint(); showBanner(a, b, 2.4);
}
const usesMouse = () => !isCar() && settings.mode === 'mouse';
function resumeGame() { game.state = 'play'; $('menu').hidden = true; $('osd').hidden = false; $('touch').hidden = !touchAxes.active; initAudio(); if (usesMouse()) lockMouse(); }
function openMenu(kind) {
  game.state = kind === 'pause' ? 'paused' : kind === 'finished' ? 'finished' : 'menu'; game.menuKind = kind;
  unlockMouse(); renderKeys(); $('btn-replay').hidden = !hasReplay(); $('replay').hidden = true;
  $('menu').hidden = false; $('touch').hidden = true; touchRelease(); setMotorSound(0, 0);
  $('osd').hidden = true;
  $('scanbar').hidden = !world.isScan || world.monde || kind === 'pause'; $('add-label').hidden = !world.isScan || world.monde || kind === 'pause';
  $('btn-play').textContent = kind === 'pause' ? 'Reprendre' : kind === 'finished' ? 'Rejouer' : 'Décoller';
  $('btn-restart').hidden = kind !== 'pause'; departUi();
  const res = $('result'), best = freeRoam() ? null : loadBest(), medal = $('res-medal');
  res.className = ''; medal.textContent = '';
  if (kind === 'finished') {
    const m = medalFor(game.time);
    res.hidden = false; $('res-time').textContent = fmt(game.time); if (m) { res.className = 'medal-' + m; medal.textContent = MEDAL_NAME[m]; }
    $('res-detail').textContent = `${game.record ? 'Nouveau record' : `Record ${fmt(best ? best.time : game.time)}`} · attrapé ${game.caught} fois · ${game.crashes} crash${game.crashes > 1 ? 's' : ''}`;
  } else if (best && kind !== 'pause') {
    const m = medalFor(best.time); res.hidden = false; $('res-time').textContent = fmt(best.time); $('res-detail').textContent = 'Meilleur temps sur ce niveau';
    if (m) { res.className = 'medal-' + m; medal.textContent = MEDAL_NAME[m]; }
  } else res.hidden = true;
  const md = $('medals'), mm = freeRoam() ? null : activeMedals(); md.hidden = !mm; if (mm) { md.innerHTML = `<span class="m-or">Or ${fmt(mm.or)}</span><span class="m-argent">Argent ${fmt(mm.argent)}</span><span class="m-bronze">Bronze ${fmt(mm.bronze)}</span>`; }
  circUi(); quartierUi(); proUi();
}
function finishRun() {
  const best = loadBest(); game.record = !best || game.time < best.time;
  if (game.record) store.set(bestKey(), JSON.stringify({ time: +game.time.toFixed(2), splits: game.splits.map((v) => +v.toFixed(2)) }));
  sfx.finish(); recPush(); rec.on = false; openMenu('finished'); iaResult();
}
function checkGate() {
  const g = world.gates[game.next]; if (!g || drone.state !== 'fly' || livOn()) { game.prev.copy(drone.pos); return; }      // on delivery the course is closed
  const s0 = _v.copy(game.prev).sub(g.pos).dot(g.n), s1 = _v.copy(drone.pos).sub(g.pos).dot(g.n);
  if (s0 * s1 < 0) {
    const t = s0 / (s0 - s1); _v.copy(game.prev).lerp(drone.pos, t);
    if ((isCar() ? Math.hypot(_v.x - g.pos.x, _v.z - g.pos.z) : _v.distanceTo(g.pos)) < g.r * 0.95) {
      g.flash = 1; game.fovPunch = 6.5; triggerGateBurst(g); game.splits.push(game.time); game.next++; paintGates(game.next); sfx.gate(); updatePips(); if (isCar()) trottGate();
      window.dispatchEvent(new CustomEvent('tarpin:tick'));
      if (game.next >= world.gates.length) { finishRun(); return; }
      const ref = game.best && game.best.splits[game.next - 1], dlt = ref ? game.time - ref : null;   // split against the record run
      const nextG = world.gates[game.next], title = g.name ? `${game.next}/${world.gates.length} · ${g.name}` : `Porte ${game.next}/${world.gates.length}`;
      const subParts = []; if (dlt !== null) subParts.push(`${dlt <= 0 ? '−' : '+'}${Math.abs(dlt).toFixed(2)} s`); if (nextG && nextG.name) subParts.push(`→ ${nextG.name}`);
      showBanner(title, subParts.join('  ·  '), g.name ? 1.5 : 1.1, dlt === null ? '' : dlt <= 0 ? 'good' : 'bad');
    }
  }
  game.prev.copy(drone.pos);
}
const MODE_LABEL = { assist: 'Assisté', mouse: 'Souris', manual: 'Manuel', ...(pro.on ? { acro: 'Acro' } : {}) };
function setMode(m) {
  settings.mode = MODE_LABEL[m] ? m : 'assist';
  for (const k of Object.keys(MODE_LABEL)) $('mode-' + k).setAttribute('aria-pressed', String(k === settings.mode));
  $('btn-mode').textContent = MODE_LABEL[settings.mode]; renderKeys();
  if (game.state === 'play') { if (usesMouse()) lockMouse(); else unlockMouse(); }
}
function nextMode() { const ks = Object.keys(MODE_LABEL); setMode(ks[(ks.indexOf(settings.mode) + 1) % ks.length]); }
const VIEW_LABEL = { quad: { fpv: 'Vue FPV', chase: 'Vue suivie' }, car: { fpv: 'Vue guidon', chase: 'Vue poursuite' } };
function labelView() { $('btn-cam').textContent = VIEW_LABEL[settings.craft][viewOf()]; }
function toggleCam() { const k = isCar() ? 'camCar' : 'cam'; settings[k] = settings[k] === 'fpv' ? 'chase' : 'fpv'; labelView(); }
function setCraft(c) {
  if (c !== settings.craft) recClear();
  settings.craft = c; store.set('drone-bureau-engin', c);
  for (const k of ['quad', 'car']) $('craft-' + k).setAttribute('aria-pressed', String(k === c));
  $('mode-seg').hidden = c !== 'quad'; $('btn-mode').hidden = c !== 'quad';
  if (world.courses) setGates(c === 'car' ? world.courses.ground : world.courses.air);       // the car has its own course on the floor
  if (world.city && world.courseSpawns && !circIsOn()) {
    const sp0 = c === 'car' ? world.courseSpawns.ground : world.courseSpawns.air;
    depart.home.copy(sp0.pos); depart.homeYaw = sp0.yaw; world.bed.copy(depart.home);
    if (!freeRoam()) { world.spawn.pos.copy(sp0.pos); world.spawn.yaw = sp0.yaw; }
  } else if (world.city && world.gates[0]) world.spawn.yaw = Math.atan2(-(world.gates[0].pos.x - world.spawn.pos.x), -(world.gates[0].pos.z - world.spawn.pos.z));
  showCraft(); labelView(); labelSticks(); renderKeys();
  if (game.state !== 'play') { resetRun(); openMenu('menu'); }
}
function setPlay(p, quiet) {
  if (p !== 'course') circOff();                                     // free roam gives the level its own course back
  settings.play = p === 'course' ? 'course' : 'libre'; store.set('drone-bureau-jeu', settings.play);
  $('play-libre').setAttribute('aria-pressed', String(freeRoam())); $('play-course').setAttribute('aria-pressed', String(!freeRoam()));
  world.gateGroup.visible = !freeRoam() && !livOn(); syncGateGuides(game.next); lightsOn(); renderKeys();
  if (!quiet && game.state !== 'play') { recClear(); resetRun(); openMenu('menu'); departSync(); }
}
function setDelivery(on) {
  settings.delivery = on; store.set('drone-bureau-livraison-on', on ? 'oui' : 'non');
  $('btn-liv').setAttribute('aria-pressed', String(on)); $('btn-liv').textContent = on ? 'Livraison (expérimental) : service de 5 min, drone ou trottinette' : 'Livraison (expérimental) : désactivée';
  if (game.state !== 'play') livReset(); syncGateGuides(game.next); renderKeys();
}
function setCombat(on) {
  settings.combat = on; store.set('drone-bureau-combat', on ? 'oui' : 'non');
  lightsOn(); $('btn-combat').setAttribute('aria-pressed', String(on)); $('btn-combat').textContent = on ? 'Combat : activé · cibles Marseille' : 'Combat : désactivé';
  if (game.state !== 'play') resetTargets(); renderKeys();
}
function setDogAsleep(on) {
  settings.dogAsleep = on; store.set('drone-bureau-chien', on ? 'dort' : 'actif');
  $('btn-dog').setAttribute('aria-pressed', String(on)); $('btn-dog').textContent = on ? 'Chien : il dort, quoi qu\'il arrive' : 'Chien : il se réveille et vous chasse';
}
/* The key list in the menu follows the craft and the mode. Letters are given for AZERTY, then QWERTY. */
const backWord = () => (freeRoam() ? 'revenir au départ' : 'revenir à la dernière porte');
function renderKeys() {
  const rows = isCar() ? [
    ['Flèches', 'Accélérer, freiner (puis reculer), tourner. Jusqu\'à 90 km/h en ville'], ['Z Q S D', 'Font la même chose (W A S D)'], ['Espace', 'Saut ; maintenu, il monte plus haut : de quoi passer une voiture'], ['Espace + virage', 'Dérapage. Guidon dans le virage : plus d\'angle, ça charge plus vite (bleu, jaune, rose). Trop : tête-à-queue. Relâchez : mini-turbo'], ['Frein + virage', 'À vive allure, l\'arrière décroche : dérapage au frein'], ['Espace en l\'air', 'Figure : tailwhip, 360 avec une flèche, backflip avec le frein. À finir avant de retomber'], ['A / E', 'Wheelie (Q / E) : A penché en arrière avec les gaz lève la roue avant ; on le tient aux gaz, on le rattrape au frein ou avec E. E penché en avant avec le frein lève la roue arrière. Dans la bande verte, les points doublent ; la chute les efface'], ['Maj', 'Turbo, tant que la jauge en a'], ['B', 'Sonnette'], ['C · R', 'Vue, ' + backWord()],
  ] : settings.mode === 'assist' ? [
    ['Z / S', 'Monter, descendre (W / S)'], ['Q / D', 'Pivoter à gauche, à droite (A / D)'], ['Flèches', 'Avancer, reculer, glisser : il freine seul au relâché'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ] : settings.mode === 'mouse' ? [
    ['Souris', 'Tourne et regarde : le drone va où vous regardez'], ['Z Q S D', 'Avancer, reculer, glisser (W A S D)'], ['Espace · Maj', 'Monter, descendre'], ['A / E', 'Pivoter sans souris (Q / E)'],
    ['Flèches', 'Tournent le regard sans souris'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ] : [
    ['Z / S', 'Gaz : monter, descendre (W / S)'], ['Q / D', 'Pivoter à gauche, à droite (A / D)'], ['Flèches', 'Incliner : avancer, reculer, glisser'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ];
  const pad = (isCar() ? [['R2 · L2', 'Accélérer · freiner, reculer'], ['Stick gauche', 'Tourner'], ['Croix', 'Saut (maintenue : plus haut), dérapage (maintenue en virage), figure en l\'air'], ['Stick droit haut · bas', 'Se pencher : en arrière pour le wheelie, en avant pour la roue avant'], ['L1', 'Turbo']] : [['Stick gauche', 'Gaz (haut, bas) et rotation (gauche, droite)'], ['Stick droit', 'Tangage et roulis : avancer, reculer, glisser']]).concat([['Croix · Options', 'Décoller, reprendre · pause'], ['Carré · Triangle', 'Revenir à la dernière porte · changer de vue']], settings.combat ? [[isCar() ? 'R1' : 'R2', 'Tirer (verrouillage auto près du viseur)'], ['Croix directionnelle ↑ ↓', 'Incliner le canon']] : []);
  if (world.city) rows.push(['Vent', 'Par mistral ou par orage, le vent pousse le drone, par rafales : calme à l\'abri des immeubles, fort sur les quais, les toits et les crêtes, plus fort en altitude']);
  if (world.city) rows.push(['L', 'Ambiances activées : passer à la suivante (heure dorée, plein jour, mistral, aube, orage, nuit)']);
  if (settings.craft === 'quad' && settings.mode === 'acro') rows.push(['Acro', 'Les manches règlent des vitesses de rotation, les gaz la poussée ; rien ne remet le drone à plat. Radio, rates, PID et gaz : « Pilote Pro » dans le menu']);
  if (world.city && settings.craft === 'quad') rows.push(['Style', 'En ville le drone marque des points de style : rase-mottes (sol, eau, toits), mur frôlé, passage étroit, plongeon redressé, figure à l\'envers, l\'Ombrière par-dessous. Ils s\'enchaînent tant qu\'on ne casse rien']);
  if (circOk()) rows.push(['X', 'En mode Libre : poser ici une porte de votre circuit (Retour arrière : retirer la dernière). Le menu le fait courir et donne son lien']);
  rows.push(['I · U', isCar() ? 'Mini-carte (I)' : 'Mini-carte (I) · caméra d\'atterrissage (U) : une vue vers le bas qui paraît seule en descente près du sol']);
  rows.push(['O', 'Photo de la vue' + (world.city ? ', signée du nom de la rue' : '')]); rows.push(['J', 'Clip vidéo vertical de 12 secondes, prêt pour les réseaux']);
  if (settings.delivery && world.city) rows.push(['Livraison', 'S\'arrêter dans la zone orange pour prendre le colis, dans la verte pour le livrer'], ['F · clic gauche', 'Lancer le colis : livré s\'il traverse la colonne verte, bonus selon la distance'], ['K', 'Nouveau service']);
  if (settings.combat) rows.push(['F · clic gauche', 'Tirer : le canon suit la caméra, verrouille la cible la plus proche du viseur'], ['T / G', 'Incliner le canon vers le haut, le bas']);
  if (isCar()) pad.push(['Tactile : Saut · Turbo', 'Les boutons près du stick droit : Saut fait tout ce que fait Espace (maintenu : plus haut ; en virage : dérapage ; en l\'air : figure), Turbo se maintient']);
  if (settings.combat || (settings.delivery && world.city)) pad.push(['Tactile : Lancer · Tirer', 'Le bouton paraît quand il y a un colis à bord ou un canon : à droite en trottinette, au-dessus du stick gauche en vol']);
  const el = $('keys'); el.textContent = '';
  const group = (title, list) => { const g = document.createElement('div'); g.className = 'grp'; g.textContent = title; el.appendChild(g); for (const [k, v] of list) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; el.append(dt, dd); } };
  group('Clavier et souris', rows); group('Manette ou tactile', pad);
}

/* ------------------------------------------------------------------ camera */
const camPos = new V3(0, 1.8, 4), _look = new V3(), _tilt = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), 0.35), _cf = new V3(), _cr = new V3(), _cu = new V3();
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let fpvFov = 96;
function setFov(f) { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
const cine = { on: false, pos: new V3(), look: new V3(), fov: 70, roll: 0 };
function updateCamera(dt) {
  if (cine.on) { camera.position.copy(cine.pos); camera.up.set(0, 1, 0); camera.lookAt(cine.look); if (cine.roll) camera.rotateZ(cine.roll); setFov(cine.fov); camPos.copy(cine.pos); return; }   // a camera on rails, for filming
  const d = drone, b = world.bounds;
  if (game.state === 'replay') { replayCamera(dt); return; }
  if (game.state === 'menu' || game.state === 'finished') {
    if (!reduceMotion) game.orbit += dt * 0.06;
    setFov(46);
    if (game.shot) { camera.position.fromArray(game.shot.pos); camera.lookAt(game.shot.look[0], game.shot.look[1], game.shot.look[2]); if (game.shot.fov) setFov(game.shot.fov); return; }
    if (world.city) {                                              // the street: a slow rise behind the craft, looking down the first leg
      const u = 0.5 - 0.5 * Math.cos(game.orbit * 1.4), s = world.spawn, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      setFov(52); camera.position.set(s.pos.x - fx * lerp(1.5, 2.3, u) - fz * 0.25, s.pos.y + lerp(0.34, 1.5, u), s.pos.z - fz * lerp(1.5, 2.3, u) + fx * 0.25); camera.lookAt(s.pos.x + fx * 5, s.pos.y + lerp(0.5, 1.3, u), s.pos.z + fz * 5);
    } else if (world.isScan) {                                     // unknown layout: slow circle around the centre
      const a = game.orbit * 0.7 + 0.75; camera.position.set(Math.cos(a) * (b.max.x - b.min.x) * 0.3, Math.min(1.4, b.max.y - 0.5), Math.sin(a) * (b.max.z - b.min.z) * 0.3); camera.lookAt(0, 0.8, 0);
    } else {                                                       // the office: a slow dolly past the sofa, windows and dog in frame
      const u = 0.5 - 0.5 * Math.cos(game.orbit);                  // low, by the landing pad: drone in front, lit gate, dog in its sun patch
      setFov(50); camera.position.set(lerp(-5.45, -5.32, u), lerp(0.76, 0.7, u), lerp(0.6, 0.85, u)); camera.lookAt(lerp(-2.02, -1.9, u), lerp(0.2, 0.24, u), lerp(2.66, 2.74, u));
    }
    camPos.copy(camera.position); return;
  }
  const punch = reduceMotion ? 0 : (game.fovPunch = damp(game.fovPunch || 0, 0, 5.5, dt));
  const view = viewOf(), sp = d.vel.length();
  if (isCar()) {
    if (view === 'fpv' && d.state !== 'held') {                    // hood camera
      fpvFov = damp(fpvFov, 84 + 20 * Math.pow(clamp(sp / (CAR.VMAX * carK() * 1.2), 0, 1), 0.8) + (d.turbo ? 10 : d.miniT > 0 ? 6 : 0) + punch, 4, dt); setFov(fpvFov);                  // the rider's eyes, over the bars
      camera.quaternion.setFromEuler(_e.set(-0.24 + d.pitch * 0.5, d.yaw, d.roll * 0.55, 'YXZ')); camera.position.set(d.pos.x + Math.sin(d.yaw) * 0.035 + Math.cos(d.yaw) * d.roll * -0.12, d.pos.y + 0.34 - Math.abs(d.roll) * 0.05, d.pos.z + Math.cos(d.yaw) * 0.035 - Math.sin(d.yaw) * d.roll * -0.12); camPos.copy(camera.position); return;
    }
    // pursuit: low behind the car, turning a little late so a slide shows
    const sk = clamp(sp / (CAR.VMAX * carK() * 1.2), 0, 1);                                // the faster, the wider the lens and the further back
    fpvFov = damp(fpvFov, 60 + 24 * Math.pow(sk, 0.8) + (d.turbo ? 10 : d.miniT > 0 ? 6 : 0) + punch, 3, dt); setFov(fpvFov);
    const hs = Math.hypot(d.vel.x, d.vel.z), way = d.drift && hs > 0.5 ? d.yaw + Math.atan2(Math.sin(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw), Math.cos(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw)) * 0.6 : d.yaw;   // in a slide it looks along the travel: the scooter shows side on
    d.camYaw += Math.atan2(Math.sin(way - d.camYaw), Math.cos(way - d.camYaw)) * (1 - Math.exp(-(d.drift ? 4.5 : 5.5) * dt));
    const cx = Math.sin(d.camYaw), cz = Math.cos(d.camYaw), CD = 0.82 + 0.26 * sk - (d.turbo ? 0.1 : 0), CH = 0.3 + 0.05 * sk; let ok = 0;
    for (let s = 1; s <= 8; s++) { const f = s / 8; if (pointBlocked(d.pos.x + cx * CD * f, d.pos.y + 0.1 + CH * f, d.pos.z + cz * CD * f)) break; ok = f; }
    _v.set(d.pos.x + cx * CD * ok, d.pos.y + 0.12 + CH * ok, d.pos.z + cz * CD * ok);
    camPos.x = damp(camPos.x, _v.x, 12, dt); camPos.y = damp(camPos.y, _v.y, 12, dt); camPos.z = damp(camPos.z, _v.z, 12, dt);
    camPos.x = clamp(camPos.x, b.min.x + 0.05, b.max.x - 0.05); camPos.z = clamp(camPos.z, b.min.z + 0.05, b.max.z - 0.05);
    camera.position.copy(camPos);
    if (d.state === 'held') _look.copy(dog.pos).setY(dog.pos.y + 0.4); else _look.set(d.pos.x - cx * 0.6, d.pos.y + 0.2, d.pos.z - cz * 0.6);
    camera.lookAt(_look); const rumble = Math.max(d.shake, sk > 0.72 && d.state === 'fly' ? (sk - 0.72) * 0.5 : 0); if (rumble > 0) camera.quaternion.multiply(_q.setFromEuler(_e.set(rand(-1, 1) * rumble * 0.02, 0, rand(-1, 1) * rumble * 0.035))); return;
  }
  const assisted = !proRaw(), lp = assisted ? aim.pitch : 0;
  if (view === 'fpv' && d.state !== 'held') {
    fpvFov = damp(fpvFov, 96 + Math.min(14, sp * 1.75) + punch, 5, dt); setFov(fpvFov);
    if (assisted) camera.quaternion.setFromEuler(_e.set(lp, d.yaw, d.roll * 0.44));          // stabilised camera: it looks where you look, with crisp bank feel
    else camera.quaternion.copy(d.quat).multiply(settings.mode === 'acro' ? pro.tiltQ : _tilt);
    const airBuzz = !reduceMotion && d.state === 'fly' && sp > 3.6 ? clamp((sp - 3.6) / 7, 0, 1) * 0.065 : 0;
    const sh = Math.max(d.shake, airBuzz);
    if (sh > 0) camera.quaternion.multiply(_q.setFromEuler(_e.set(rand(-1, 1) * sh * 0.03, 0, rand(-1, 1) * sh * 0.05)));
    camera.position.copy(d.pos).addScaledVector(_up.set(0, 1, 0).applyQuaternion(d.quat), 0.03); camPos.copy(camera.position);
    return;
  }
  fpvFov = damp(fpvFov, 62 + Math.min(12, sp * 1.45) + punch * 0.75, 4, dt); setFov(fpvFov);
  const cpk = Math.cos(lp * 0.7), spk = Math.sin(lp * 0.7), bx = Math.sin(d.yaw) * cpk, bz = Math.cos(d.yaw) * cpk, by = 0.36 - spk * 1.15, CD = 1.15; let ok = 0;
  for (let s = 1; s <= 10; s++) {                              // pull the camera in when furniture is in the way
    const f = s / 10; if (pointBlocked(d.pos.x + bx * CD * f, d.pos.y + by * f, d.pos.z + bz * CD * f)) break; ok = f;
  }
  _v.set(d.pos.x + bx * CD * ok, d.pos.y + by * ok + 0.04, d.pos.z + bz * CD * ok);
  camPos.x = damp(camPos.x, _v.x, 10, dt); camPos.y = damp(camPos.y, _v.y, 10, dt); camPos.z = damp(camPos.z, _v.z, 10, dt);
  camPos.x = clamp(camPos.x, b.min.x + 0.12, b.max.x - 0.12); camPos.y = clamp(camPos.y, b.min.y + 0.12, b.max.y - 0.12); camPos.z = clamp(camPos.z, b.min.z + 0.12, b.max.z - 0.12);
  camera.position.copy(camPos);
  if (d.state === 'held') _look.copy(dog.pos).setY(dog.pos.y + 0.45); else _look.set(d.pos.x - bx * 1.4, d.pos.y + spk * 1.4 + 0.02, d.pos.z - bz * 1.4);
  camera.lookAt(_look);
}

/* ------------------------------------------------------------------ on-screen display */
const osd = { t: 0, bannerT: 0, staticLvl: 0 };
function showBanner(text, sub, dur, tone = '') {
  if (rec.on && game.state === 'play') rec.events.push([rec.t, '@banner', [text, sub, dur, tone]]);      // seen again in « Vue pilote »
  const el = $('banner'); el.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; s.className = tone; el.appendChild(s); }
  el.classList.add('on'); osd.bannerT = dur;
}
function toast(text) { const el = $('toast'); el.textContent = text; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3200); }
function updatePips() {
  const el = $('pips'), n = world.gates.length;
  if (el.childElementCount !== n) { el.textContent = ''; for (let i = 0; i < n; i++) el.appendChild(document.createElement('i')); }
  [...el.children].forEach((c, i) => { c.className = i < game.next ? 'done' : i === game.next ? 'next' : ''; });
}
/* Edge-of-screen pointer toward a world position; hidden while the target is comfortably in view. */
/* The pointer to a target. Off screen: an arrow on a circle round the centre, towards it (a target behind the camera is given by its
   bearing: turn that way, never the flicker of a point that projects through the eye). On screen: a marker over the target itself,
   so that a goal hidden by buildings or lost in the distance stays shown. near: closer than this and in view, nothing is drawn. */
function pointAt(el, pos, label, near = 0) {
  _v.copy(pos).applyMatrix4(camera.matrixWorldInverse);
  const w = window.innerWidth, h = window.innerHeight, t = Math.tan(camera.fov * DEG / 2), front = _v.z < -0.02, sx = front ? _v.x / (-_v.z * t * camera.aspect) : 0, sy = front ? _v.y / (-_v.z * t) : 0, vis = front && Math.abs(sx) < 0.9 && Math.abs(sy) < 0.84;
  if (vis && _v.length() < near) { el.hidden = true; return; }
  el.hidden = false; el.classList.toggle('on', vis); el.lastElementChild.textContent = label;
  if (vis) { el.style.transform = `translate(${(sx * w / 2).toFixed(0)}px,${(-sy * h / 2).toFixed(0)}px)`; el.firstElementChild.style.transform = 'rotate(3.1416rad)'; return; }
  const a = front ? Math.atan2(_v.x, _v.y) : Math.atan2(_v.x, -Math.max(_v.z, 0.35 * Math.abs(_v.x), 1e-3)), R = Math.min(w, h) * 0.34;
  el.style.transform = `translate(${(Math.sin(a) * R).toFixed(0)}px,${(-Math.cos(a) * R).toFixed(0)}px)`; el.firstElementChild.style.transform = `rotate(${a.toFixed(2)}rad)`;
}
const staticCtx = $('static').getContext('2d'), staticImg = staticCtx.createImageData(160, 90);
function flashStatic(level) { if (!reduceMotion) osd.staticLvl = level; }
function updateHud(dt) {
  if (osd.bannerT > 0 && (osd.bannerT -= dt) <= 0) $('banner').classList.remove('on');
  const st = $('static');
  if (osd.staticLvl > 0.02) {
    osd.staticLvl *= Math.exp(-dt * 2.2); const px = staticImg.data;
    for (let i = 0; i < px.length; i += 4) { const v = Math.random() * 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    staticCtx.putImageData(staticImg, 0, 0); st.style.opacity = osd.staticLvl.toFixed(2);
  } else if (st.style.opacity !== '0') st.style.opacity = '0';
  { // manual mode, as in the FPV simulators: both sticks shown live, throttle and yaw on the left, pitch and roll on the right
    const sk = $('sticks'), show = game.state === 'play' && settings.craft === 'quad' && proRaw() && drone.state !== 'held'; if (sk.hidden === show) sk.hidden = !show;
    if (show) { const R = 34; $('sb-l').style.transform = `translate(${(input.yaw * R).toFixed(1)}px,${(-input.throttle * R).toFixed(1)}px)`; $('sb-r').style.transform = `translate(${(input.roll * R).toFixed(1)}px,${(-input.pitch * R).toFixed(1)}px)`;
      $('sb-thr').textContent = `${Math.round(clamp(drone.thrust / (G * 2.2), 0, 1) * 100)} %`; } }
  if (!hudLive()) return;
  if (game.state === 'play') touchSync();
  const d = drone, fpv = viewOf() === 'fpv' && d.state !== 'held', h = window.innerHeight, w = window.innerWidth;
  const car = isCar();
  $('reticle').style.display = $('fpvmark').style.display = fpv && !car ? '' : 'none';      // the cannon's cross, and the dot and horizon of the FPV view (they shared an id, and the second sat in the corner of the screen)
  if (fpv && !car) {                                            // artificial horizon, read from the camera itself
    camera.matrixWorld.extractBasis(_cr, _cu, _cf);
    $('horizon').style.transform = `rotate(${Math.atan2(_cr.y, _cu.y).toFixed(3)}rad) translateY(${(Math.asin(clamp(-_cf.y, -1, 1)) * h / (camera.fov * DEG)).toFixed(1)}px)`;
  }
  const g = world.gates[game.next], unit = world.city ? city.col.S : 1, arrow = $('arrow'), lv = livOn() && liv.zone && liv.order;
  arrow.classList.toggle('to-drop', !!lv && liv.state === 'drop'); arrow.classList.toggle('to-pick', !!lv && liv.state === 'pick');      // names of their own: `pick` is the menu's start button, and the pointer wore its dark box and pin
  if (lv) pointAt(arrow, liv.zoneAt, `${(liv.zoneAt.distanceTo(d.pos) * unit).toFixed(0)} m`, 3);
  else if (g && !livOn()) { const dist = g.pos.distanceTo(d.pos) * unit; pointAt(arrow, g.pos, dist < 100 ? `${dist.toFixed(1)} m` : `${dist.toFixed(0)} m`, world.city ? 12 : 2.5); } else arrow.hidden = true;
  const hunting = dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump';
  if (hunting) pointAt($('dogarrow'), _t.set(dog.pos.x, dog.pos.y + 0.4, dog.pos.z), 'chien'); else $('dogarrow').hidden = true;
  if ((osd.t -= dt) > 0) return; osd.t = 0.08;
  const total = world.gates.length, lvOn = livOn(); $('osd-time').textContent = lvOn ? mmss(liv.clock) : total ? fmt(game.time) : ''; $('pips').style.visibility = lvOn ? 'hidden' : '';
  $('osd-gates').innerHTML = lvOn ? `Service · <b>${liv.n}</b> livré${liv.n > 1 ? 's' : ''}` : total ? `Porte <b>${Math.min(game.next + 1, total)}</b>/${total}` : car ? 'Balade libre' : 'Vol libre';
  $('osd-mode').textContent = car ? 'Trottinette' : MODE_LABEL[settings.mode];
  $('osd-alt').textContent = car ? (d.drift ? 'Dérapage' : d.turbo ? 'Turbo' : '') : (world.city ? `Alt ${Math.max(0, (d.pos.y - craftR() - groundUnder(d.pos)) * city.col.S).toFixed(0)} m` : `Alt ${Math.max(0, d.pos.y - craftR()).toFixed(1)} m`);
  $('osd-spd').textContent = car ? `${Math.round(Math.abs(d.vF || 0) * (world.city ? city.col.S : 1) * 3.6)} km/h` : `Vit ${d.vel.length().toFixed(1)} m/s`;
  const dd = Math.hypot(d.pos.x - dog.pos.x, d.pos.z - dog.pos.z), el = $('osd-dog'); el.hidden = world.city && !world.monde;
  el.textContent = settings.dogAsleep ? 'Chien · dort pour de bon' : `Chien · ${DOG_LABEL[dog.state]} · ${dd.toFixed(1)} m`;
  el.classList.toggle('hot', dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump');
}

/* ------------------------------------------------------------------ main loop */
const STEP = 1 / 120; let last = performance.now(), acc = 0;
function tick(h) {
  if (cine.puppet) return;                     // filming: the craft is posed by hand
  updateDrone(h); checkGate(); updateCannon(h); if (game.state !== 'play') return;
  iaTick(h);
  if (!world.city || world.monde) updateDog(h); recTick(h); updateDelivery(h);
  if (!game.running && !drone.landed && world.gates.length) game.running = true;
  if (drone.state === 'fly' && (game.safeT -= h) <= 0 && (isCar() ? drone.grounded : true) && !pointBlocked(drone.pos.x, drone.pos.y, drone.pos.z)) { game.safeT = 1.5; game.safe.copy(drone.pos); game.safeYaw = drone.yaw; game.hasSafe = true; }
  if (game.running) game.time += h;
}
/* ?prof=1 : where the time of a frame goes (window.__prof.t, milliseconds summed by stage; n frames), and a handle on the scene to try things live */
const PROF = /[?&]prof=1/.test(location.search) ? (window.__prof = { n: 0, t: {}, calls: 0, tris: 0, renderer, scene, city, camera, world, fx, dist, amb }) : null;
const pf = PROF ? (k, f) => { const a = performance.now(); f(); PROF.t[k] = (PROF.t[k] || 0) + performance.now() - a; } : (k, f) => f();
function afterDraw(cb) {
  try {
    const gl = renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) window.setTimeout(poll, 5);
      else { if (sync) gl.deleteSync(sync); window.setTimeout(() => requestAnimationFrame(cb), 80); }
    };
    window.setTimeout(poll, 5);
  } catch { window.setTimeout(() => requestAnimationFrame(cb), 80); }
}
function frame(now) {
  const film = pro.exp && now === pro.exp.now; if (pro.exp && !film) { requestAnimationFrame(frame); return; }      // a film is being written (Pilote Pro): the export steps the frames itself
  if (PROF) { PROF.n++; renderer.info.autoReset = false; PROF.calls = renderer.info.render.calls; PROF.tris = renderer.info.render.triangles; renderer.info.reset(); }
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, raw); last = now;   // up to 10 fps the game keeps real time
  if (city.mirror) { const M = city.mirror; M.mesh.visible = !!world.city && fx.quality !== 'low' && camera.position.y < M.y + city.off.y && Math.hypot(camera.position.x - M.x - city.off.x, camera.position.z - M.z - city.off.z) < 32; }
  watchFrameRate(raw); pf('fx', () => { updateCannonFx(dt); if (world.city) animateKiosque(dt); trottFx(dt); });
  if (world.city) {
    pf('facadeLod', () => updateFacadeLod(dt)); pf('streetOsd', () => updateStreetOsd(dt)); pf('ambiance', () => updateAmbiance(dt, now));
    pf('places', () => { updateFete(dt); updateFeu(dt); updateLongchamp(dt); updateVelodrome(dt); updateConcert(dt); updatePort(); updateTram(dt); updateBateaux(dt); updateLampes(dt); updateBus(dt); updateTrafic(dt); });
    pf('delivery', () => updateDeliveryHud(dt)); pf('districts', () => { districtUpdate(dt); updateTiers(dt); });
  }
  if (game.state === 'play') {
    readInput(dt); acc += dt * (settings.combat ? cannon.timeScale : 1) * (liv.slowT > 0 ? 0.3 : 1); let n = 0;
    pf('physics', () => { while (acc >= STEP && n < 14 && game.state === 'play') { tick(STEP); acc -= STEP; n++; } });
    if (n === 14) acc = 0;
    updateFreestyle(dt); quartierTick(dt);
    const loud = viewOf() === 'fpv' ? 1 : clamp(1.6 / (0.6 + camPos.distanceTo(drone.pos)), 0.25, 1), fly = drone.state === 'fly';
    if (isCar()) setMotorSound(fly ? 0.1 + 0.2 * drone.vel.length() / (CAR.VMAX * carK() / 3.5) + 0.1 * Math.abs(input.throttle) + (drone.turbo ? 0.25 : drone.miniT > 0 ? 0.12 : 0) : 0, fly ? loud * 0.55 : 0, true);
    else setMotorSound(fly ? clamp(drone.thrust / (G * 2.2), 0, 1) : 0, fly ? loud : 0);
  }
  if (game.state === 'replay') {
    updateReplay(dt);
    const fly = drone.state === 'fly' && !rp.paused, dist = camera.position.distanceTo(drone.pos), loud = rp.onboard ? 1 : clamp(1.3 / (0.4 + dist / rigScale()), 0.12, 1), rate = 0.55 + 0.45 * rp.slow * rp.speed;
    if (isCar()) setMotorSound(fly ? 0.08 + 0.3 * drone.vel.length() / (CAR.VMAX * carK() / 3.5) : 0, fly ? loud * 0.7 : 0, true, rate);
    else setMotorSound(fly ? clamp(drone.thrust / (G * 2.2), 0, 1) : 0, fly ? loud : 0, false, rate);
  }
  pf('craft', () => { if (!world.city || world.monde) animateDog(dt); syncDroneMesh(dt); animateGates(dt, now); }); pf('ia', () => iaFrame(dt));
  if (!world.city) droneBlob.position.set(drone.pos.x, 0.014, drone.pos.z);
  pf('sun', () => { if (world.city) { const c = game.state === 'play' || game.state === 'replay' || game.state === 'paused' ? drone.pos : world.spawn.pos; citySun(c.x, c.y, c.z); } });
  pf('camera', () => updateCamera(dt)); pf('hud', () => { updateHud(dt); ventFrame(dt); ecranFrame(dt); });
  if (typeof viralFrame === 'function') viralFrame(dt, now);
  // in FPV the camera sits inside the airframe: stop drawing it but keep its shadow
  ghostDrone(((game.state === 'play' || game.state === 'paused') && viewOf() === 'fpv' && drone.state !== 'held') || (game.state === 'replay' && rp.onboard));      // in « Vue pilote », onboard = the recorded view was FPV
  pf('render', () => renderFrame(dt, now)); if (photo.want) photoTake(); if (clip.on) clipFrame(dt); pf('atterr', () => atterrDraw(dt));     // the landing camera goes over the finished frame, after a photo has been taken of it
  if (!film) { if (IS_SOFTWARE_GL) afterDraw(frame); else requestAnimationFrame(frame); }
}
function ghostDrone(on) {
  if (drone.ghost === on) return; drone.ghost = on; drone.group.userData.noAO = on; drone.glow.visible = !on;
  drone.group.traverse((o) => { if (o.isMesh) { o.material.colorWrite = !on; if (!o.material.transparent && o.material !== drone.surf.bladeMat) o.material.depthWrite = !on; } });
}

/* ------------------------------------------------------------------ wiring and start-up */
$('btn-play').addEventListener('click', () => { if (game.state === 'paused') resumeGame(); else startGame(); });
$('btn-restart').addEventListener('click', startGame);
$('play-libre').addEventListener('click', () => setPlay('libre')); $('play-course').addEventListener('click', () => setPlay('course'));
$('btn-replay').addEventListener('click', startReplay);
$('btn-menu').addEventListener('click', () => openMenu('pause'));
$('btn-cam').addEventListener('click', toggleCam);
$('btn-mode').addEventListener('click', nextMode);
$('mode-mouse').addEventListener('click', () => setMode('mouse'));
$('btn-snd').addEventListener('click', toggleSound);
$('btn-quality').addEventListener('click', cycleQuality);
$('craft-quad').addEventListener('click', () => setCraft('quad'));
$('craft-car').addEventListener('click', () => setCraft('car'));
$('btn-dog').addEventListener('click', () => setDogAsleep(!settings.dogAsleep));
$('btn-combat').addEventListener('click', () => setCombat(!settings.combat)); $('btn-liv').addEventListener('click', () => setDelivery(!settings.delivery));
$('btn-street').addEventListener('click', () => setStreetNames(!settings.streetNames));
$('vol').value = String(Math.round(settings.volume * 100)); $('vol-out').textContent = Math.round(settings.volume * 100) + ' %';
$('vol').addEventListener('input', (e) => setVolume(+e.target.value / 100));
$('amb-select').addEventListener('change', (e) => { e.target.blur(); setAmbChoice(e.target.value); });
document.querySelector('.osd-btns').addEventListener('click', (e) => e.target.blur?.());   // keep Space for the throttle
$('mode-assist').addEventListener('click', () => setMode('assist'));
$('mode-manual').addEventListener('click', () => setMode('manual')); $('mode-acro').addEventListener('click', () => setMode('acro'));
$('scan-file').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) loadScanFile(f); e.target.value = ''; });
const retune = (fn) => () => { fn(); rebuildScan(); resetRun(); if (game.state !== 'menu') openMenu('menu'); };
$('sc-flip').addEventListener('click', retune(() => { scan.orient = (scan.orient + 1) % ORIENTS.length; scan.floorAdj = 0; }));
$('sc-up').addEventListener('click', retune(() => { scan.floorAdj += 0.03; }));
$('sc-down').addEventListener('click', retune(() => { scan.floorAdj -= 0.03; }));
$('sc-small').addEventListener('click', retune(() => { scan.scale *= 0.9; scan.floorAdj = 0; }));
$('sc-big').addEventListener('click', retune(() => { scan.scale *= 1.1; scan.floorAdj = 0; }));
$('sc-floor').addEventListener('click', () => { scan.floorMode = (scan.floorMode + 1) % FLOOR_MODES.length; applyFloorMode(); });
$('sc-exit').addEventListener('click', exitScan);
$('level-select').addEventListener('change', (e) => { const v = e.target.value; e.target.blur(); if (v.startsWith('lvl:')) loadBundled(+v.slice(4)); else if (v.startsWith('scan:')) { const r = recents.list[+v.slice(5)]; if (r) loadScanFile(r.file); } else if (v !== 'scan') setLevel(v); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && game.state !== 'play') loadScanFile(f); });

function start(saved) {
  if (saved && saved.mode) settings.mode = saved.mode;
  if (saved && saved.cam) settings.cam = saved.cam;
  if (saved && saved.craft) settings.craft = saved.craft;
  initFx(); buildDrone(); buildDog(); buildRoom(LEVEL_BUREAU);
  const q = store.get('drone-bureau-qualite');
  if (q === 'high' || q === 'medium' || q === 'low') setQuality(q, true); else setQuality(LITE ? 'low' : window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high', false);
  setPlay(settings.play, true); setMode(settings.mode); setDogAsleep(settings.dogAsleep); setCombat(settings.combat); setDelivery(settings.delivery); setCraft(settings.craft); setStreetNames(settings.streetNames); setMini(settings.mini); setAtterr(settings.atterr);
  Promise.all([recentsLoad(), bundledLoad()]).then(restoreLevel);
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => ({ mode: settings.mode, cam: settings.cam, craft: settings.craft }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
window.__game = { rpSetCam, showBanner, rpSetPilot, rpFilm, rpFilmStop, rec, farSea, ia, IA, iaTick, iaFree, iaTrailPush, cine, citySurf, iaPrepare, iaBuildRoute, iaTrainGen, iaStep, iaLap, iaSetN, iaSetLvl, iaParams, iaResult, iaPlace1, STEP, toggleCam, proExport, proBf, proActual, proThr, proPid, proOpen, proClose, proPad, fosd, mini, atterr, ecranAlt, setMini, setAtterr, atterrWanted, miniFrame, fosdFrame, atterrDraw, startReplay, pro, PRO, proRate, proRadio, flyAcro, proWizard, setMode, readInput, voit, trafic, recTick, stopReplay, hasReplay, livAgain, livReplayCam, rp, rec, livFlight, livThrow, districtFirst, districtGoto, DISTRICTS, groundUnder, ARCHE, archUnder, archBlocked, archCollide, archFloor, archDeckAt, archPt, collideSphere, pointBlocked, quartier, quartierTick, quartierUi, quartierAdd, QUARTIERS, LIV_PLATS, LIV_MOTS, livDeliver, livNewOrder, vent, VENT, ventPush, ventFrame, ventOn, updateDrone, free, FREE, updateFreestyle, trott, checkGate, finishRun, circ, circDrop, circRun, circEnc, circDec, circUrl, circIsOn, circSync, circBest, fmt, touchBtn, touchSync, touchRelease, openMenu, resumeGame, THREE, LITE, clip, clipToggle, clipStop, trafic, updateTrafic, bus, updateBus, lampes, updateBateaux, boats, BATEAU, updateTram, port, tram, PAQUEBOT, TRAM, lien, lienHere, lienShare, photo, photoAsk, loadUi, watchFrameRate, LIEUX, ruesFind, setAmbChoice, AMBIANCES, FLOCK, amb, FEU, concert, CONCERT, VELO_M, musicStream, camera, audio, depart, departApply, departSpot, departOpen, departRects, setPlay, settings, districtGoto, velo, DISTRICTS, dist, districtUpdate, districtBuild, districtSwap, loadCityData, streetAt, scene, touchAxes, FEU_M, longchamp, liv, LIV, livReset, livNewOrder, setDelivery, updateDelivery, livStreet, pointAt, livThrow, WH, trott, updateFacadeLod, citySurf, collide: collideSphere, sard, fete, feu, FETE, FEU, feuHit, explode, updateFeu, updateFete, audio, initAudio, tick, trott, setAmbiance, setAmbChoice2: setAmbChoice, amb, fx, setQuality, QUALITY, frame, cine, lights, setCombat, cannon, canvas, applyAmbiance, respawnDrone, updateHud, renderer, pointBlocked, camera, scene, readInput, aim, mouse, setCraft, setMode, setDogAsleep, rec, rp, startReplay, stopReplay, seekReplay, updateReplay, replayCamera, game, drone, dog, world, input, keys, scan, settings, fx, lights, startGame, loadScanFile, setLevel, city, recents, readInput, cannon, targets, setCombat, place, startPlacement, applyPlacement, drawPlacement, tick, placeDrone, findPath, navFree, setQuality, camera };
