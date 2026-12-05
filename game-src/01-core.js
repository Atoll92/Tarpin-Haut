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

const SPARK_URL = new URL('vendor/spark/spark.module.min.js', document.baseURI).href;      // @sparkjsdev/spark 2.4.0 (MIT), served from the repository: the desktop build works offline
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
/* The desktop build (Electron, for Steam): the preload script puts `window.tarpinDesktop` on the page; ?desktop=1 fakes it in a browser.
   No tab memory limit there and a known Chromium: the light build is never chosen by itself, and the « Ultra » quality is offered. */
const DESKTOP = (() => { try { return !!window.tarpinDesktop || new URLSearchParams(location.search).get('desktop') === '1'; } catch { return false; } })();
/* what a link given away points at: the page itself on the web; the public site from the desktop build (its own address, app://, opens nothing elsewhere) */
const SHARE_BASE = (() => { try { return location.protocol === 'app:' || location.protocol === 'file:' ? 'https://atoll92.github.io/Tarpin-Haut/play.html' : location.href; } catch { return 'https://atoll92.github.io/Tarpin-Haut/play.html'; } })();
/* Optional CDN origin for heavy static packs (levels/, data/) — e.g. Cloudflare R2 (deploy/LISEZ-MOI.md § 12).
   Empty by default (same-origin Hetzner); always empty in offline Electron/file builds. */
const ASSETS_BASE = (() => {
  try {
    if (location.protocol === 'app:' || location.protocol === 'file:' || window.tarpinDesktop) return '';
    const raw = String(window.__TARPIN_ASSETS_BASE || '').trim().replace(/\/+$/, '');
    return /^https?:\/\/[^/\s]+(\/[^\s?#]*)?$/i.test(raw) ? raw : '';
  } catch { return ''; }
})();
function assetUrl(p) {
  if (!ASSETS_BASE || typeof p !== 'string') return p;
  const clean = p.replace(/^\.\//, '');
  return /^(levels|data)\//.test(clean) ? `${ASSETS_BASE}/${clean}` : p;
}
if (ASSETS_BASE) {
  const _origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string') { const u = assetUrl(input); if (u !== input) return _origFetch(u, init); }
    return _origFetch(input, init);
  };
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { ASSETS_BASE, assetUrl }); });
const LITE = (() => { try { const q = new URLSearchParams(location.search).get('lite'); if (q === '1') return true; if (q === '0') return false; } catch { /* no address */ }
  if (DESKTOP) return false;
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
    if (/[?&]gl=force\b/.test(location.search)) return false;            // tests: draw everything even on the software renderer (slow, for stills only)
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
