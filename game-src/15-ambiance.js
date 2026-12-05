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
const amb = { id: 'doree', uni: { uTime: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uWind: { value: 0.3 }, uWindDir: { value: new THREE.Vector2(0.55, 0.83) }, uFlash: { value: 0 }, uFoam: { value: LITE ? 0 : 1 } },
  sky: null, pass: null, rain: null, dust: null, gulls: null, flock: null, flash: 0, nextFlash: 8, thunder: 0, audio: null, gullT: 4, on: false, night: [] };
settings.ambChoice = (() => { const v = store.get('drone-bureau-ambiance'); return v === 'off' || v === 'reel' || AMB_ORDER.includes(v) ? v : v === 'alea' ? 'alea' : store.get('drone-bureau-meteo') === 'non' ? 'off' : 'alea'; })();      // 'alea': another sky at each flight; an ambiance by name; 'off': no weather at all, the lighter rendering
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

/* A gain of the ambiance is given a new target only when the target moved (as sonSet does for the motors, 53-son.js): the same
   setTargetAtTime sixty times a second is sixty automation events for the audio thread and the same curve. More than 0.4 % from the
   last target given (0.035 dB), and always when it goes to or from silence. `amb.aLast` is emptied wherever else these gains are driven. */
function ambGain(A, k, v, t) {
  const L = (amb.aLast || (amb.aLast = {}))[k]; if (L === v || (v !== 0 && L > 0 && Math.abs(v - L) <= 0.004 * L)) return;
  amb.aLast[k] = v; A[k].gain.setTargetAtTime(v, t, 0.4);
}

queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { ambGain }); });      // for tools/tests/kp-drone.py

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
  teinteAmbiance(P);                                                      // 57-teinte-photo-jour.js: less haze by day over Marseille global
  syncFx(); ambLabel();
  if (recapture && city.built) { const c = game.state === 'play' || game.state === 'paused' ? drone.pos : world.spawn.pos; citySun(c.x, c.y, c.z); captureCityEnv(amb.envAt || (game.state === 'play' || game.state === 'paused' ? c.clone().setY(c.y + 1.5) : undefined)); scene.environmentIntensity = P.env; }
}
function ambianceOff() {
  amb.on = false; renderer.toneMappingExposure = 1.2; for (const o of [amb.rain, amb.dust]) if (o) o.visible = false;
  if (fx.lens) { const u = fx.lens.uniforms; u.uHi.value.set(1.04, 1.0, 0.95); u.uLo.value.set(-0.012, 0.002, 0.026); u.uSat.value = 1; u.uCon.value = 0.14; }
  if (amb.audio && audio.ctx) { for (const g of Object.values(amb.audio)) g.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.2); amb.aLast = {}; }
  syncFx();
}
function ambLabel() { const sel = $('amb-select'); if (!sel) return;
  if (!sel.options.length) { const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); }; opt('alea', 'Aléatoire'); opt('reel', 'Météo réelle'); for (const id of AMB_ORDER) opt(id, AMBIANCES[id].name); opt('off', 'Désactivée · rendu plus léger'); }
  sel.options[0].textContent = settings.ambChoice === 'alea' && world.city ? `Aléatoire · ${AMBIANCES[amb.id].name} cette fois` : 'Aléatoire · change à chaque vol'; sel.options[1].textContent = meteoLabel(); sel.value = settings.ambChoice; }      // the real weather: 44-meteo.js
function setAmbiance(id, announce) {
  if (!AMBIANCES[id]) return; amb.id = id; amb.played = false;
  if (world.city) { applyAmbiance(); if (announce && game.state === 'play') toast(`Ambiance : ${AMBIANCES[id].name}`); } else ambLabel();
}
function nextAmbiance(announce) { if (!settings.weather) { if (announce) toast('Ambiances désactivées (menu)'); return; } setAmbiance(AMB_ORDER[(AMB_ORDER.indexOf(amb.id) + 1) % AMB_ORDER.length], announce); }
/* With the weather option on, the hour and the weather are drawn at random: on entering a level, and again for each new flight. */
function rollAmbiance() {
  if (!settings.weather) return 'base'; if (amb.once) { const k = amb.once; amb.once = null; return k; }                    // the sky asked by a link, for the first flight only
  if (settings.ambChoice === 'reel') return meteoAmbiance(); meteoReset();                                              // the weather of Marseille now (44-meteo.js)
  if (AMB_ORDER.includes(settings.ambChoice)) return settings.ambChoice;
  let tot = 0; for (const k of AMB_ORDER) if (k !== amb.id) tot += AMB_ODDS[k]; let r = Math.random() * tot;
  for (const k of AMB_ORDER) if (k !== amb.id && (r -= AMB_ODDS[k]) <= 0) return k; return 'doree';
}
function setAmbChoice(v) {
  const was = settings.weather; settings.ambChoice = v === 'off' || v === 'reel' || AMB_ORDER.includes(v) ? v : 'alea'; settings.weather = settings.ambChoice !== 'off'; store.set('drone-bureau-ambiance', settings.ambChoice); store.set('drone-bureau-meteo', settings.weather ? 'oui' : 'non');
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
    ambGain(A, 'cicadas', on * (s.cicadas || 0) * 0.035 * inside, t); ambGain(A, 'wind', on * (s.wind || 0) * 0.5 * inside * ventLoud(), t); ambGain(A, 'rain', on * (s.rain || 0) * 0.16 * inside, t); ambGain(A, 'crickets', on * (s.crickets || 0) * 0.012 * inside, t);
    if (on && s.gulls && (amb.gulls || (amb.flock && amb.flock.visible)) && (amb.gullT -= dt) <= 0) { amb.gullT = rand(5, 13) / s.gulls; const f = rand(1500, 2100), n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) blip(f * (1 - i * 0.05), 0.28, 'sawtooth', 0.016, -f * 0.42, i * 0.3, 0.9); } }
}
