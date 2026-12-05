/* ------------------------------------------------------------------ outdoor level built from open map data
   The block around the office, from IGN open data: LiDAR HD surface and ground models at 50 cm, the 20 cm aerial
   photo and BD TOPO building footprints. The world is drawn at 1:4, so a 13 cm plane behaves like a 50 cm one in
   real streets. Ground and roofs carry the photo; walls are extruded from the footprints and dressed with facades
   from the library, because nothing seen from the sky tells what a facade looks like. */
const city = { data: null, built: false, key: '', off: new V3(), group: new THREE.Group(), col: null, sky: null, env: null, toSun: new V3(), tex: {} };
city.group.visible = false; scene.add(city.group);
const CITY_PALETTE = [0xe9dcc3, 0xdfc79d, 0xe5cbb8, 0xdcd6c8, 0xecdcab, 0xe7e3da, 0xdbb093, 0xd9c9b0, 0xe8d3bd, 0xcfd3d0];

const CITY_PICS = new Set(['ortho', 'ortho_m', 'ctxortho', 'roadmask', 'road_m', 'paintmask', 'paint_m']);      // the parts of a pack that are pictures (loadCityData)
const PACK_PARTS = new Set(['global-cal1', 'global-cal2']);                             // district packs over 12 MiB, cut in parts (tools/split-pack.py)
async function loadCityData(which = 'marseille', activate = true) {
  city.packs = city.packs || {};
  const had = city.packs[which];                                           // a pack whose pictures went to the card and left main memory (spent) is fetched again, unless it is the city on show
  if (had && ((!had.spent && (had.dsm || which === 'marseille')) || had === city.data)) return activate ? (city.data = had) : had;
  if (had) { cityPackFree(had); delete city.packs[which]; }
  /* What comes beside the pack is asked for at once, and the pack's four pictures are decoded together (they were fetched and decoded one
     after the other: 1.9 s of decoding in a row for the centre). The light build keeps the queue: its pictures are resized while they are
     decoded, and how much memory several at once take on a phone was not measured. */
  const par = !LITE, natP = par ? natureFetch(which) : null, voitP = par ? voituresLoad() : null, toitP = toitFetch(which);      // toitP: what stands on the roofs (58-toits-cheminees-lidar.js; null under LITE)
  let gz; if (/^global/.test(which)) traficLoad();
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
    if (which === 'global' || which === 'bb' || PACK_PARTS.has(which)) {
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
  if (typeof transPrefetch === 'function') transPrefetch(which);           // trams, lamps, buses, boats, islands (27-tram.js; Marseille global only, it looks at `which`): asked for once the pack is here, while it is unpacked and built. Not earlier: nineteen requests ahead of the pack's parts on a server without http2 (six connections) would hold them back
  if (/^global/.test(which)) await traficLoad();                            // the streets of the cars and walkers: parked cars keep to the car streets (31-trafic.js)
  const raw = new Uint8Array(await cityGunzip(gz));                        // in a worker (20-districts.js): on the page's thread it held a frame 130-170 ms
  const hl = new DataView(raw.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  const part = {}; for (const [k, off, len] of head.index) part[k] = CITY_PICS.has(k) ? raw.subarray(4 + hl + off, 4 + hl + off + len) : raw.slice(4 + hl + off, 4 + hl + off + len);      // the pictures are only read (a Blob copies them): no copy of their 28 MB; the grids need buffers of their own
  const big = which !== 'marseille' && LITE, free = (t) => cityTexOwn(t, which !== 'marseille');       // the big levels' pictures leave main memory once the card has them (the pack is then « spent »)
  const fit = (max) => (big ? { resizeWidth: max, resizeHeight: max, resizeQuality: 'medium' } : {});
  const image = async (bytes, max = 0) => { const t = new THREE.Texture(await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), { premultiplyAlpha: 'none', ...(max ? fit(max) : {}) })); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; return free(t); };
  const mask = async (bytes, red) => { const t = new THREE.Texture(await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...fit(2048) }));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; if (red) t.format = THREE.RedFormat; t.anisotropy = ANISO; t.needsUpdate = true; return free(t); };
  head.id = which;
  const DD = { nature: null, toits: null,                                               // a calanque's vegetation and trails (52-nature.js), beside its pack
    head, dsm: new Uint16Array(part.dsm.buffer), dtm: new Uint16Array(part.dtm.buffer), ids: new Uint16Array(part.ids.buffer), coords: new Int16Array(part.coords.buffer), flags: part.flags,
    trees: new Float32Array(part.trees.buffer), ctx: new Uint16Array(part.ctx.buffer), ortho: null, ctxOrtho: null,
    photo: part.photo ? new Float32Array(part.photo.buffer) : null, photoTex: [], road: null, paint: null, boats: part.boats ? new Float32Array(part.boats.buffer) : null, addr: part.addr ? new Int16Array(part.addr.buffer) : null,
  };
  const facP = par ? loadFacadePhotos(DD) : null; if (facP) facP.catch(() => {});      // marked as handled here; the await below still throws                          // the façade pages: asked for as soon as the head names them (eight at a time, as ever)
  const pics = [() => image(big && part.ortho_m ? part.ortho_m : part.ortho, big ? (LITE_SMALL ? 2048 : 4096) : 0), () => image(part.ctxortho),
    () => (part.roadmask ? mask(big && part.road_m ? part.road_m : part.roadmask, false) : null),      // carriageways (R), road paint and kerbs (G), paved public space (B), from OpenStreetMap
    () => (part.paintmask ? mask(big && part.paint_m ? part.paint_m : part.paintmask, true) : null)];   // large levels: the paint alone, twice as fine, one byte a texel
  let got;
  if (par) got = await Promise.all([natP, ...pics.map((f) => f())]);
  else { got = [await natureFetch(which)]; for (const f of pics) got.push(await f()); }
  DD.toits = await toitP; DD.nature = got[0]; DD.ortho = got[1]; DD.ctxOrtho = got[2]; DD.road = got[3]; DD.paint = got[4];
  city.packs[which] = DD;
  await (facP || loadFacadePhotos(DD)); await (voitP || voituresLoad()); if (activate) city.data = DD;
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
/* The waves both seas share (the open sea's disc and the water of a district's own photograph): eight trains of waves in directions
   about a golden angle apart, from a swell of 48 m to a chop of 3 m, over a slow warp, each faster the longer it is (deep water: c = sqrt(g / k)); the short
   ones fade out where a pixel covers a good part of their length (pw: the pixel's size in metres, from fwidth) before they can shimmer. Returns the slope (dh/dx, dh/dz) at p, metres. A few cosines a
   pixel, no texture. */
const SEA_WAVES = `vec2 seaSlope(vec2 p, float t, float w, float pw) {
  vec2 s = vec2(0.0); float k = 0.13, a = 0.42 + 0.6 * w;
  p += 4.0 * vec2(sin(p.y * 0.021 + t * 0.05), sin(p.x * 0.017 - t * 0.04));                // a slow warp: no train runs straight for long
  for (int i = 0; i < 8; i++) { float ang = float(i) * 2.39996 + 0.7 + 0.35 * sin(float(i) * 7.1); vec2 d = vec2(cos(ang), sin(ang));
    float f = exp(-k * k * pw * pw * 0.5); s += d * cos(dot(d, p) * k + t * sqrt(9.8 * k) + float(i) * 1.7) * a * k * f; k *= 1.5; a *= 0.7; }
  return s; }
float seaCrest(vec2 p, float t) { return sin(p.x * 0.31 + t * 0.9) * sin(p.y * 0.27 - t * 0.7) * sin((p.x + p.y) * 0.53 + t * 1.3); }`;
function seaMaterial(col, R, sky, land, S = 4) {
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace), roughness: 0.34, metalness: 0.08 }), U = sky.uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSeaR: { value: R }, uSeaLand: { value: land }, uSeaPlain: { value: new THREE.Color(0x56708a) }, uSun: U.uSun, uSunCol: U.uSunCol, uHorizon: U.uHorizon, uZenith: U.uZenith, uDisc: U.uDisc, uTime: amb.uni.uTime, uWind: amb.uni.uWind, uFoam: amb.uni.uFoam, uSeaS: { value: S } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaW; varying vec2 vSeaL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaW = (modelMatrix * vec4(position, 1.0)).xyz; vSeaL = position.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSeaLand; uniform float uSeaR, uDisc, uTime, uWind, uFoam, uSeaS; uniform vec3 uSeaPlain, uSun, uSunCol, uHorizon, uZenith; varying vec3 vSeaW; varying vec2 vSeaL; float gSeaLand = 0.0;\n' + SEA_WAVES)
      .replace('#include <map_fragment>', `#include <map_fragment>
      gSeaLand = texture2D(uSeaLand, vSeaL / (2.0 * uSeaR) + 0.5).r;
      vec3 deepMed = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.96, 1.12), 0.45);
      diffuseColor.rgb = mix(deepMed, uSeaPlain, gSeaLand);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.22 + 0.14 * uWind, 0.72, gSeaLand);')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { vec3 viewVec = vSeaW - cameraPosition; float vDist = length(viewVec); vec3 d = viewVec / max(vDist, 1e-4); vec2 wp = vSeaW.xz * uSeaS; float pw = length(fwidth(wp));
        float seaMask = 1.0 - gSeaLand;
        if (seaMask > 0.01) {
          float dampFar = 1.0 / (1.0 + vDist * 0.0018);
          vec2 sl = seaSlope(wp, uTime, uWind, pw);
          vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
          vec3 V = -d;
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
          vec3 Rf = reflect(d, N); float up = clamp(Rf.y, 0.0, 1.0);
          vec3 skyRef = mix(uHorizon * 1.05, uZenith * 0.95, pow(up, 0.55));                       // the sky the wave's face mirrors
          float sss = clamp(dot(normalize(vec3(sl.x, 0.0, sl.y) + 1e-4), -normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0, 1.0) * length(sl) * 3.0;
          gl_FragColor.rgb += vec3(0.02, 0.09, 0.085) * sss * uDisc * seaMask * dampFar;            // light through the backs of the waves, a green-blue
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRef, fres * 0.62 * seaMask);
          vec3 H = normalize(uSun + V);
          float ndh = max(dot(N, H), 0.0);
          float glint = pow(ndh, 420.0) * 3.2 + pow(ndh, 48.0) * 0.28;
          gl_FragColor.rgb += uSunCol * glint * uDisc * seaMask * (0.45 + 0.55 * dampFar);
          float foam = smoothstep(0.86, 0.98, seaCrest(wp, uTime) * 0.5 + 0.5 + length(sl) * 0.6) * smoothstep(0.45, 0.9, uWind) * dampFar;
          // Animated coastal surf band only on the narrow coastline rim (skipped over open sea, in low quality & LITE)
          float coastFoam = 0.0;
          if (uFoam > 0.5) {
            float coastRim = smoothstep(0.01, 0.28, gSeaLand) * (1.0 - smoothstep(0.28, 0.82, gSeaLand));
            if (coastRim > 0.01) {
              float surfWave = sin(uTime * 1.65 - gSeaLand * 14.0 + seaCrest(wp * 0.45, uTime * 0.8) * 2.2) * 0.5 + 0.5;
              coastFoam = coastRim * smoothstep(0.32, 0.88, surfWave + 0.25 * uWind) * (0.45 + 0.55 * dampFar);
            }
          }
          float allFoam = clamp(foam * 0.55 + coastFoam * 0.72, 0.0, 0.85);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.90, 0.93) * (0.5 + 0.5 * uDisc), allFoam * seaMask);   // whitecaps & coastal surf
        }
        float s = max(dot(d, uSun), 0.0);
        vec3 c = uHorizon + uSunCol * (pow(s, 5.0) * 0.22 + pow(s, 900.0) * 30.0 + pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.16) * uDisc;
        c = mix(c, uHorizon * 0.92, smoothstep(0.0, -0.06, d.y)) * 1.15;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, c, smoothstep(0.58, 0.96, length(vSeaL) / uSeaR)); }`);
  };
  mat.customProgramCacheKey = () => 'open-sea6'; mat.addEventListener('dispose', () => land.dispose());
  return mat;
}
/* Where the disc of the sea lies under land: a small picture of the disc, north at the top, white for land. Inside the square of the
   far relief (the part of it that is drawn: `box`, from farSea) it is all sea (the relief itself is the land there, and its sea cells are under the disc). Beyond it, SEA_COAST: the
   mainland around Marseille as one outline, in hectometres of the frame of « Marseille global » (x east, z south), from the Côte Bleue
   to La Ciotat: the BD TOPO's line between land and sea (IGN, Licence Ouverte 2.0), filled on a grid of 10 m, jetties under 50 m
   opened away, simplified to 120 m (tools/pipeline/sea/mkcoast.py, 3 December 2026; until then its two ends were drawn by hand from
   memory); the islands are left out (42-iles.js draws them). SEA_FRAME: where the centre of a level lies in that
   frame, metres (a district adds its own offset); a level that has no entry is taken to stand in the middle of the land. */
const SEA_COAST = [-600,-600,-600,-33,-158,-34,-153,-31,-148,-31,-148,-36,-146,-35,-147,-34,-139,-31,-129,-33,-129,-30,-111,-34,-102,-42,-98,-41,-97,-46,-93,-46,-93,-48,-89,-50,-75,-64,-67,-65,-71,-66,-61,-69,-58,-68,-59,-69,-54,-68,-55,-66,-53,-66,-49,-63,-47,-65,-44,-63,-47,-61,-52,-64,-55,-61,-49,-56,-52,-60,-48,-58,-51,-62,-46,-58,-45,-61,-44,-59,-30,-50,-33,-50,-30,-49,-33,-50,-33,-47,-40,-52,-42,-51,-35,-45,-30,-44,-28,-42,-31,-42,-30,-41,-23,-40,-22,-38,-28,-38,-24,-36,-26,-34,-24,-34,-22,-30,-22,-28,-19,-29,-18,-27,-20,-25,-17,-26,-17,-28,-14,-26,-17,-26,-18,-23,-15,-22,-17,-20,-15,-20,-15,-17,-12,-18,-15,-15,-12,-15,-13,-8,-12,-7,-14,-5,-12,-5,-14,-3,-13,-1,-16,1,-13,4,-5,2,-4,4,-11,6,-19,4,-20,6,-19,10,-26,19,-23,21,-20,20,-13,27,-12,31,-6,34,-5,36,-7,36,-8,38,-6,38,-6,40,-4,40,-4,42,-1,45,-4,48,-2,49,-4,51,-2,58,-5,59,-6,58,-7,59,-10,58,-7,60,-8,62,-10,61,-10,58,-13,69,-23,77,-22,79,-25,85,-23,92,-27,91,-26,93,-32,93,-31,95,-23,95,-20,97,-18,96,-19,98,-14,100,-11,99,-9,101,-4,101,-2,98,-1,100,4,97,10,97,12,95,20,95,22,93,43,104,42,101,37,96,43,96,49,100,53,99,56,102,58,101,61,104,63,104,63,106,65,104,59,99,57,94,64,97,65,94,66,95,67,94,73,97,76,97,77,100,83,102,88,100,94,104,96,102,97,105,102,109,106,107,100,103,108,106,111,101,110,108,113,104,112,100,118,94,113,101,114,102,130,89,129,91,132,91,134,94,138,93,138,96,142,96,140,103,142,111,162,134,175,138,180,143,182,140,182,143,183,142,186,600,600,600,600,-600];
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
function farSea(D, C) { return cityRun(farSeaGen(D, C)); }
function* farSeaGen(D, C) {                                                  // in slices: whole-grid passes and floods yield every 64 k cells (built a few ms a frame)
  const m = C.n, sea = new Uint8Array(m * m), el = (i) => C.zmin + D.ctx[i] / 10, todo = []; let px = null;
  try { const c = newCanvas(m, m), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(D.ctxOrtho.image, 0, 0, m, m); px = g.getImageData(0, 0, m, m).data; } catch { /* a light build lets the picture go once the card has it: then only the cells without data count, and the colour is the usual one */ }
  const blue = (i) => { if (!px) return false; const r = px[i * 4], gr = px[i * 4 + 1], b = px[i * 4 + 2]; return b > r + 10 && gr > r && r + gr + b < 300; };
  yield;
  for (let i = 0; i < m * m; i++) { if ((i & 0xffff) === 0xffff) yield; const e = el(i); if (e <= -0.5 || (e <= 0.25 && blue(i))) { sea[i] = 1; todo.push(i); } }
  for (let q = 0; todo.length; q++) { if ((q & 0xffff) === 0xffff) yield; const i = todo.pop(), c = i % m; for (const j of [c > 0 ? i - 1 : -1, c < m - 1 ? i + 1 : -1, i - m, i + m]) if (j >= 0 && j < m * m && !sea[j] && el(j) <= FAR_SEA_TOP && blue(j)) { sea[j] = 1; todo.push(j); } }
  const col = [0, 0, 0], box = [0, 0, m, m]; let n = 0;
  if (px) { const flat = (i0, step) => { for (let k = 1; k < m; k++) for (let ch = 0; ch < 3; ch++) if (Math.abs(px[(i0 + k * step) * 4 + ch] - px[i0 * 4 + ch]) > 4) return false; return true; };       // a whole row or column of one colour, at an edge
    while (box[1] < m / 2 && flat(box[1] * m, 1)) box[1]++; while (box[3] > m / 2 && flat((box[3] - 1) * m, 1)) box[3]--; while (box[0] < m / 2 && flat(box[0], m)) box[0]++; while (box[2] > m / 2 && flat(box[2] - 1, m)) box[2]--;
    for (let k = 0; k < 4; k++) if (box[k] !== [0, 0, m, m][k]) box[k] += k < 2 ? 1 : -1;                  // and one more: the photograph's last line is smeared into the flat colour
    yield;
    for (let r = box[1]; r < box[3]; r++) for (let c = box[0]; c < box[2]; c++) { const i = r * m + c; if (c === box[0] && (r & 63) === 63) yield; if (sea[i] && blue(i)) { col[0] += px[i * 4]; col[1] += px[i * 4 + 1]; col[2] += px[i * 4 + 2]; n++; } }
    // what is left standing in the water with nothing but water in its photograph is no land: a ship that was there for the surface
    // model and gone for the photograph, or heights made up along the edge of the data (60 to 140 m of them north of the Catalans)
    const seen = new Uint8Array(m * m); let work = 0;
    for (let i0 = 0; i0 < m * m; i0++) { if ((i0 & 0xffff) === 0xffff) yield; if (sea[i0] || seen[i0]) continue; const part = [i0]; let wet = true; seen[i0] = 1;
      for (let k = 0; k < part.length; k++) { if ((++work & 0xffff) === 0) yield; const i = part[k], c = i % m; if (wet && !blue(i)) wet = false; for (const j of [c > 0 ? i - 1 : -1, c < m - 1 ? i + 1 : -1, i - m, i + m]) if (j >= 0 && j < m * m && !sea[j] && !seen[j]) { seen[j] = 1; part.push(j); } }
      if (wet) for (const i of part) sea[i] = 1; }
    // and a patch that is water in the photograph, higher than FAR_SEA_TOP, and mostly surrounded by sea: the ground model drawn
    // over a moored ferry or cruise ship, a hump of 10 to 28 m in the basins of the port (it stood in the harbour as a blue swell)
    const own = new Int32Array(m * m).fill(-1);
    for (let i0 = 0; i0 < m * m; i0++) { if ((i0 & 0xffff) === 0xffff) yield; if (sea[i0] || own[i0] >= 0 || !blue(i0)) continue; const part = [i0]; own[i0] = i0; let rim = 0, wetRim = 0;
      for (let k = 0; k < part.length; k++) { if ((++work & 0xffff) === 0) yield; const i = part[k], c = i % m; for (const j of [c > 0 ? i - 1 : -1, c < m - 1 ? i + 1 : -1, i - m, i + m]) { if (j < 0 || j >= m * m || own[j] === i0) continue;
        if (!sea[j] && blue(j)) { own[j] = i0; part.push(j); } else { rim++; if (sea[j]) wetRim++; } } }
      if (wetRim * 2 >= rim && rim) for (const i of part) sea[i] = 1; } }
  return { sea, col: n > 200 ? col.map((v) => v / n) : FAR_SEA_COL, box };
}
function groundLayers(mat, mask, span, paint, seaY = -1e9, pave = 1) {
  groundTextures();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoad = { value: mask }; sh.uniforms.uPaint = { value: paint || mask }; sh.uniforms.uAsphalt = { value: city.tex.asphalt }; sh.uniforms.uPaving = { value: city.tex.paving }; sh.uniforms.uPave = { value: pave }; sh.uniforms.uSpan = { value: span }; sh.uniforms.uWet = amb.uni.uWet; sh.uniforms.uTime = amb.uni.uTime; sh.uniforms.uNight = amb.uni.uNight; sh.uniforms.uWind = amb.uni.uWind; sh.uniforms.uFoam = amb.uni.uFoam; sh.uniforms.uSeaY = { value: seaY };
    const U = city.sky && city.sky.material.uniforms; sh.uniforms.uHorizon = U ? U.uHorizon : { value: new THREE.Color(0.7, 0.8, 0.9) }; sh.uniforms.uZenith = U ? U.uZenith : { value: new THREE.Color(0.3, 0.5, 0.8) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRoad, uPaint, uAsphalt, uPaving; uniform float uPave; uniform float uSpan, uWet, uTime, uNight, uWind, uFoam, uSeaY; uniform vec3 uHorizon, uZenith; varying vec3 vGW; float gWater = 0.0, gPuddle = 0.0, gPool = 0.0, gSea = 0.0;\n' + SEA_WAVES)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 photo = sqrt(max(diffuseColor.rgb, 0.0)); vec3 lay = texture2D(uRoad, vMapUv).rgb; vec2 m = vMapUv * uSpan; float water = 0.0; ${paint ? 'water = lay.g; lay.g = texture2D(uPaint, vMapUv).r;' : ''}
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), shade = clamp(0.74 + lum * 1.2, 0.74, 1.15);
        vec3 big = texture2D(uAsphalt, m / 23.0 + 0.37).rgb;
        vec3 asp = texture2D(uAsphalt, m / 3.3).rgb * (0.95 + 1.5 * big.g) * shade;
        vec3 pav = texture2D(uPaving, m / 2.4).rgb * (0.66 + 0.6 * big.r) * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, pav, lay.b * uPave);
        diffuseColor.rgb = mix(diffuseColor.rgb, asp, lay.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.82, 0.78) * min(shade, 1.0), lay.g * (0.6 + 1.6 * big.b));
        gWater = water * (1.0 - smoothstep(0.34, 0.55, lum));                                    // the harbour: dark, glossy water; boats and pontoons (bright in the photo) stay
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.10, 0.125) * (0.75 + 0.9 * big.r), gWater);
        gSea = smoothstep(0.015, 0.06, photo.b - photo.r) * smoothstep(-0.02, 0.01, photo.g - photo.r) * (1.0 - smoothstep(1.05, 1.3, photo.r + photo.g + photo.b))       // the sea in the photograph: dark and blue, at sea level, not a street
          * (1.0 - smoothstep(uSeaY, uSeaY + 0.5, vGW.y)) * (1.0 - max(lay.r, lay.b)) * (1.0 - gWater);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.95, 1.08), gSea * 0.6);
        gPuddle = uWet * (0.45 + 0.55 * smoothstep(0.35, 0.6, big.g + 0.25 * big.r)) * max(lay.r, lay.b * 0.8);          // rain: streets darken and shine, more where the water gathers
        gPool = (0.25 + smoothstep(0.38, 0.7, texture2D(uAsphalt, m / 37.0 + 0.11).g)) * max(lay.r, lay.b) * (1.0 - gWater);                 // where the street lamps reach
        diffuseColor.rgb *= 1.0 - 0.38 * uWet * (1.0 - gWater); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.6, 0.28) * gPool * uNight * 0.75;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(roughnessFactor, 0.1, gPuddle), 0.07, gWater), 0.1 + 0.12 * uWind, gSea);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (gWater > 0.01) { vec2 w = vMapUv * uSpan; vec2 rp = vec2(sin(w.x * 2.3 + uTime * 1.7) + sin(w.y * 3.1 - uTime * 1.3 + w.x) + sin(w.x * 7.1 - uTime * 2.6), sin(w.y * 2.7 + uTime * 1.9) + sin(w.x * 3.7 + uTime * 1.1 - w.y) + sin(w.y * 6.3 + uTime * 2.2)) * 0.022;
        normal = normalize(normal + (viewMatrix * vec4(rp.x, 0.0, rp.y, 0.0)).xyz * gWater); }
      vec2 seaP = vMapUv * uSpan; float seaPw = length(fwidth(seaP));
      if (gSea > 0.01) { vec2 sl = seaSlope(seaP, uTime, uWind, seaPw) * gSea;
        normal = normalize(normal + (viewMatrix * vec4(-sl.x, 0.0, -sl.y, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (gSea > 0.01) { vec3 d = normalize(vGW - cameraPosition), Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(Nw, -d), 0.0, 1.0), 5.0);
        vec3 Rf = reflect(d, Nw); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uHorizon * 1.05, uZenith * 0.95, pow(clamp(Rf.y, 0.0, 1.0), 0.55)) * (1.0 - 0.85 * uNight), f * 0.6 * gSea);
        // Animated Mediterranean shoreline surf strictly on the shore transition band (skipped over flat open sea, low quality & LITE)
        if (uFoam > 0.5) {
          float shoreEdge = gSea * (1.0 - gSea) * 4.0;
          if (shoreEdge > 0.04) {
            vec2 shP = vMapUv * uSpan;
            float sw = sin(uTime * 1.75 - (shP.x + shP.y) * 0.16 + seaCrest(shP * 0.85, uTime * 0.85) * 2.4) * 0.5 + 0.5;
            float lace = smoothstep(0.28, 0.84, sw + 0.22 * uWind + shoreEdge * 0.22);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.88, 0.92, 0.95) * (1.0 - 0.72 * uNight), shoreEdge * lace * 0.68);
          }
        } }`);
  };
  mat.customProgramCacheKey = () => 'ground-layers6' + (paint ? '-p' : '');
}

/* Real facades: street-level photos (Panoramax, open licence) projected on the walls the cameras saw, in a few atlas pages kept
   beside the page. A page that does not load (file opened from disk, offline) leaves its walls to the facade library. */
async function loadFacadePhotos(D) {
  const P = D.head.photo; if (!P || !D.photo) return;
  let next = 0; const one = async () => { for (;;) { const i = next++; if (i >= P.pages.length) return; const file = P.pages[i];      // eight at a time: sixty requests at once starve everything else the level is fetching
    try {
      const r = await fetch(P.dir + file); if (!r.ok) throw new Error(r.status);
      const lite = LITE && P.lod, t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', ...(lite ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'medium' } : {}) })); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; cityTexOwn(t, true, D); D.photoTex[i] = t;
    } catch (e) { console.warn('façades photo', file, e.message); }
  } };
  await Promise.all(Array.from({ length: 8 }, one));
  D.photoHi = new Map(); D.photoBusy = false;
}
/* Large levels keep a small copy of every atlas page and fetch the full one for the walls round the drone: three full pages at most
   (six in « Ultra »), all districts together; a district left (districtSwap) gives its full pages back at once. A page is as near as the
   nearest wall it covers: `D.photoCells[page]` holds boxes (metres of the pack's frame) of its photographed walls by cells of FAC_CELL m,
   gathered by buildCityGen. A page packed DENSE (Mapillary: one page for a whole district) had one centre and a radius of a kilometre in
   `head.photo.pos`, so it was always « near » and held a place for good. `head.photo.pos` stays the fallback. */
const FAC_CELL = 48;
let _lodT = 0;
const _lodDist = [], _lodWant = new Set();
function facadePageDist(D, i, x, z) {
  const C = D.photoCells && D.photoCells[i];
  if (C && C.length) { let best = 1e18; for (let k = 0; k < C.length; k += 4) { const dx = Math.max(C[k] - x, 0, x - C[k + 2]), dz = Math.max(C[k + 1] - z, 0, z - C[k + 3]), d = dx * dx + dz * dz; if (d < best) best = d; } return Math.sqrt(best); }
  const p = D.head.photo.pos && D.head.photo.pos[i]; return p ? Math.hypot(p[0] - x, p[1] - z) - p[2] : 1e9;
}
function facadeHiCap() { return fx.quality === 'ultra' ? 6 : 3; }
function facadeHiFree(D, meshes, i) {                                       // back to the small copy, the full page let go
  const t = D.photoHi && D.photoHi.get(i); if (!t) return;
  const m = meshes && meshes[i]; if (m && D.photoTex[i]) m.material.map = m.material.emissiveMap = D.photoTex[i];
  t.dispose(); try { t.image?.close?.(); } catch { /* gone */ } D.photoHi.delete(i);
}
function facadeHiDrop(D, meshes) { if (D && D.photoHi) for (const i of [...D.photoHi.keys()]) facadeHiFree(D, meshes, i); }
function facadeHiCount() {
  let n = city.data && city.data.photoHi ? city.data.photoHi.size : 0;
  if (typeof dist !== 'undefined' && dist.list) for (const d of dist.list) { const D = d.state && d.state.data; if (D && D !== city.data && D.photoHi) n += D.photoHi.size; }
  return n;
}
function updateFacadeLod(dt) {
  _lodT -= dt; if (_lodT > 0 || !world.city || !city.data || !city.photoMesh || !city.col) return; _lodT = 0.75;      // city.col: not while the first district is still being built (buildCityAsync)
  // Avoid mid-race GPU texture upload & mipmap hitches on web/lower presets; Desktop Ultra streams freely
  const S = city.col.S, ultraDesk = DESKTOP && fx.quality === 'ultra';
  if (!ultraDesk && game.state === 'play' && (!freeRoam() || drone.vel.length() * S > 18)) return;
  const D = city.data, P = D.head.photo; if (!P || !P.lod || !D.photoHi) return;
  const x = (drone.pos.x - city.off.x) * S, z = (drone.pos.z - city.off.z) * S;
  _lodDist.length = 0;
  for (let i = 0; i < P.pages.length; i++) _lodDist.push([facadePageDist(D, i, x, z), i]);
  const byPage = _lodDist.slice();
  _lodDist.sort((a, b) => a[0] - b[0]);
  _lodWant.clear();
  const U = fx.quality === 'ultra', cap = facadeHiCap(), rHi = U ? 520 : 240, rOut = U ? 620 : 300;      // « Ultra »: six full pages within 520 m instead of three within 240
  for (let k = 0; k < cap && k < _lodDist.length; k++) if (_lodDist[k][0] < rHi) _lodWant.add(_lodDist[k][1]);
  const far = (i) => (byPage[i] ? byPage[i][0] : 1e9);
  for (const i of [...D.photoHi.keys()]) if (!_lodWant.has(i) && far(i) > rOut) facadeHiFree(D, city.photoMesh, i);      // far again
  const spare = () => { let f = -1, fd = -1; for (const i of D.photoHi.keys()) if (!_lodWant.has(i) && far(i) > fd) { fd = far(i); f = i; } return f; };
  while (facadeHiCount() > cap) { const f = spare(); if (f < 0) break; facadeHiFree(D, city.photoMesh, f); }      // over the cap (« Ultra » left): the farthest goes
  if (D.photoBusy) return;
  for (let k = 0; k < _lodDist.length; k++) {
    const i = _lodDist[k][1];
    if (_lodWant.has(i) && !D.photoHi.has(i) && city.photoMesh[i]) {
      if (facadeHiCount() >= cap) { const f = spare(); if (f < 0) break; facadeHiFree(D, city.photoMesh, f); }      // a nearer page wanted: the farthest kept one makes room
      D.photoBusy = true; const key = city.key;
      fetch(P.dir + (LITE ? P.pages[i] : P.hi[i])).then((r) => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none' })).then((bmp) => {
        if (city.key !== key || city.data !== D) { bmp.close(); return; }
        const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; cityTexOwn(t, true);
        return new Promise((ok) => texSendLater(t, ok)).then(() => {                // sent to the card in bands first (20-districts.js): whole, a page held its frame ~200 ms
          if (city.key !== key || city.data !== D || facadeHiCount() >= facadeHiCap()) { try { t.image?.close?.(); } catch { /* already closed */ } t.dispose(); return; }      // the district was left meanwhile
          D.photoHi.set(i, t); const m = city.photoMesh[i]; if (m) m.material.map = m.material.emissiveMap = t; });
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
/* A pack's own textures (aerial photo, context photo, road and paint masks, façade pages) are marked `userData.own`; with `close`, the
   ImageBitmap is closed once the card has it (its pack is then « spent »: it can no longer be built again, loadCityData fetches it anew). */
function cityTexOwn(t, close, D) {
  t.userData.own = true; if (!close) return t;
  t.onUpdate = () => { try { t.image.close?.(); } catch { /* already gone */ } t.onUpdate = null; t.userData.spent = true; };
  return t;
}
function cityPackFree(D) {
  if (!D) return;
  for (const t of [D.ortho, D.ctxOrtho, D.road, D.paint, ...(D.photoTex || []), ...(D.photoHi ? D.photoHi.values() : [])]) if (t) { t.dispose(); try { t.image?.close?.(); } catch { /* gone */ } }
  D.spent = true; if (D.photoHi) D.photoHi.clear();
  if (city.packs) for (const k in city.packs) if (city.packs[k] === D) delete city.packs[k];
}
/* Frees a city group's GPU memory: its geometries, and the materials and textures nothing else in the scene uses. */
function cityGroupFree(g, keepMats) {
  const usedM = new Set(keepMats), usedT = new Set(), tex = (m) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) usedT.add(v); } if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture) usedT.add(u.value); };
  const walk = (o) => { if (o === g) return; if (o.material) for (const m of [].concat(o.material)) if (!usedM.has(m)) { usedM.add(m); tex(m); } for (const c of o.children) walk(c); };
  walk(scene); for (const m of keepMats) if (m) tex(m);
  const mats = new Set(); const free = (o) => { if (o.userData.shared) return; if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) if (!usedM.has(m) && !m.userData.shared) mats.add(m); for (const c of o.children) free(c); }; free(g);      // a shared object is skipped with all it holds
  for (const m of mats) { for (const k in m) { const v = m[k]; if (v && v.isTexture && !usedT.has(v) && (v.userData.own || v.isCanvasTexture || (v.image && v.image.getContext))) v.dispose(); } m.dispose(); }
}
function disposeCity() {
  natureDrop(city.group); cityGroupFree(city.group, [city.sky?.material, ...Object.values(city.mat || {})]);
  const old = city.packs && city.packs[city.key.split(':')[0]]; if (old && old !== city.data) cityPackFree(old);      // the level left: its pack goes (fetched again on the way back)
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
/* A neighbour district is built a slice a frame (buildCityGen): the heavy helpers are generators too, run through with yield* there and
   at once elsewhere (cityRun). They touch nothing but their own arrays and the group they are given between two yields. */
function cityRun(g) { for (;;) { const r = g.next(); if (r.done) return r.value; } }
const CITY_SLICE = 15000;                                                    // triangles, cells or items between two yields of a heavy loop (a few ms)
/* geo.computeVertexNormals() of three.js, on the arrays: the same sums in the same order (the same normals, to the last bit), faster, in slices */
function* cityNormalsGen(geo) {
  const P = geo.attributes.position.array, nv = P.length / 3; let A = geo.attributes.normal;
  if (!A || A.count !== nv) { A = new THREE.BufferAttribute(new Float32Array(nv * 3), 3); geo.setAttribute('normal', A); } else A.array.fill(0);
  const N = A.array, I = geo.index ? geo.index.array : null, nt = Math.floor((I ? I.length : nv) / 3);
  for (let t = 0; t < nt; t++) {
    const a = (I ? I[t * 3] : t * 3) * 3, b = (I ? I[t * 3 + 1] : t * 3 + 1) * 3, c = (I ? I[t * 3 + 2] : t * 3 + 2) * 3;
    const cx = P[c] - P[b], cy = P[c + 1] - P[b + 1], cz = P[c + 2] - P[b + 2], ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2];
    const nx = cy * az - cz * ay, ny = cz * ax - cx * az, nz = cx * ay - cy * ax;
    N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
    if (t % CITY_SLICE === CITY_SLICE - 1) yield;
  }
  yield;
  for (let i = 0; i < nv * 3; i += 3) { const x = N[i], y = N[i + 1], z = N[i + 2], k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); N[i] = x * k; N[i + 1] = y * k; N[i + 2] = z * k; }
  A.needsUpdate = true;
}
function addTiled(G, geo, mat, cast, recv, T, hg, add = true) { return cityRun(addTiledGen(G, geo, mat, cast, recv, T, hg, add)); }
function* addTiledGen(G, geo, mat, cast, recv, T, hg, add = true) {
  const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null, nTri = (idx ? idx.length : pos.length / 3) / 3, tid = new Uint16Array(nTri), cnt = new Uint32Array(T * T), w = 2 * hg / T;
  const vx = (t, j) => idx ? idx[t * 3 + j] : t * 3 + j;
  for (let t = 0; t < nTri; t++) { const a = vx(t, 0) * 3, b = vx(t, 1) * 3, c = vx(t, 2) * 3, tx = clamp(Math.floor(((pos[a] + pos[b] + pos[c]) / 3 + hg) / w), 0, T - 1), tz = clamp(Math.floor(((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 + hg) / w), 0, T - 1); tid[t] = tz * T + tx; cnt[tid[t]]++; if (t % CITY_SLICE === CITY_SLICE - 1) yield; }
  const start = new Uint32Array(T * T + 1); for (let i = 0; i < T * T; i++) start[i + 1] = start[i] + cnt[i]; const fill = start.slice(0, T * T), order = new Uint32Array(nTri); for (let t = 0; t < nTri; t++) order[fill[tid[t]]++] = t;
  const names = Object.keys(geo.attributes), nv = pos.length / 3, remap = new Int32Array(nv), stamp = new Uint16Array(nv), out = new Array(T * T).fill(null);
  for (let i = 0; i < T * T; i++) { if (!cnt[i]) continue; if (cnt[i] > 2000) yield;
    const vl = [], ni = new Uint32Array(cnt[i] * 3); let k = 0;
    for (let q = start[i]; q < start[i + 1]; q++) for (let j = 0; j < 3; j++) { const v = vx(order[q], j); if (stamp[v] !== i + 1) { stamp[v] = i + 1; remap[v] = vl.length; vl.push(v); } ni[k++] = remap[v]; }
    const g = new THREE.BufferGeometry();
    for (const nm of names) { const A = geo.attributes[nm], n = A.itemSize, src = A.array, arr = new Float32Array(vl.length * n); for (let a = 0; a < vl.length; a++) for (let c = 0; c < n; c++) arr[a * n + c] = src[vl[a] * n + c]; g.setAttribute(nm, new THREE.BufferAttribute(arr, n)); }
    g.setIndex(new THREE.BufferAttribute(vl.length > 65535 ? ni : new Uint16Array(ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; if (add) G.add(m); out[i] = m;      // the city does not move: its tiles' matrices are made once (cityStatic)
  }
  geo.dispose(); return out;
}
/* Districts far from the drone are drawn from a light copy (flat roof caps, coarse ground): the fine one comes back within `dist`. */
/* How far the detail of a city reaches: 1, and 2 with « Ultra » (desktop): coarse ground and roofs, trees, lamp posts and parked cars
   (their models and their boxes) are drawn out to twice the distance. LODs keep their own distance in userData.d0 and follow a change. */
function cityRange() { return fx.quality === 'ultra' ? 2 : 1; }
function cityRangeApply() { const k = cityRange(); scene.traverse((o) => { if (o.isLOD && o.userData.d0 && o.levels[1]) o.levels[1].distance = o.userData.d0 * k; }); }
function addLod(G, fine, coarse, T, hg, dist) {
  const w = 2 * hg / T;
  for (let i = 0; i < T * T; i++) { const a = fine[i], b = coarse[i]; if (!a && !b) continue;
    if (!a || !b) { G.add(a || b); continue; }
    const lod = new THREE.LOD(), cx = -hg + (i % T + 0.5) * w, cz = -hg + (Math.floor(i / T) + 0.5) * w, cy = a.geometry.boundingSphere.center.y;
    lod.position.set(cx, cy, cz); a.position.set(-cx, -cy, -cz); b.position.set(-cx, -cy, -cz); for (const o of [lod, a, b]) { o.matrixAutoUpdate = false; o.updateMatrix(); } lod.addLevel(a, 0); lod.addLevel(b, (dist + w * 0.71) * cityRange(), 0.08); lod.userData.d0 = dist + w * 0.71; G.add(lod); }
}
/* buildCity runs the generator at once (the city one opens); a neighbour district runs it a slice a frame (districtJob, 20-districts.js),
   with the city of the moment put aside around each slice. The yields sit between the big loops, never inside the helpers. */
function buildCity(D, opt = {}) { const g = buildCityGen(D, opt); while (!g.next().done) { /* all at once */ } }
/* the first district of a level, behind the loading screen, in slices of `budget` ms (no long task of 5-7 s). Meanwhile the game loop does nothing
   (city.building, frame() in 04-game.js): no module reads a half-built city and nothing draws it. A hidden tab gets no frames and its timers
   come once a second: there the rest is built at once */
function buildCityAsync(D, opt = {}, budget = 14) {
  return new Promise((resolve, reject) => {
    const g = buildCityGen(D, opt), end = (e) => { city.building = false; if (e) reject(e); else resolve(); };
    city.building = true;
    const step = () => {
      const t0 = performance.now(), B = document.hidden ? Infinity : budget;
      try {
        while (performance.now() - t0 < B) {
          if (g.next().done) { end(); return; }
        }
      } catch (e) { end(e); return; }
      if (document.hidden) setTimeout(step, 0); else requestAnimationFrame(step);
    };
    if (document.hidden) setTimeout(step, 0); else requestAnimationFrame(step);
  });
}
function* buildCityGen(D, opt = {}) {
  if (!D.dsm) throw new Error('pack ' + (D.head && D.head.id) + ' : ses grilles ont été libérées après sa construction, il faut le recharger');      // a pack is built once (the end of this function lets its grids go); enterCity fetches it again
  amb.night.length = 0;
  const Hd = cityHead(D.head, opt.S || D.head.S), S = Hd.S, n = Hd.n, cg = Hd.cs / S, hg = Hd.half / S, G = city.group, z0 = Hd.zmin - Hd.alt0, cuts = opt.cuts || null;
  if (city.built) disposeCity();
  buildFacadeLibrary(); const CU = Hd.cu || 100, CM = Hd.cs / 0.5, TILES = Math.max(3, Math.round(2 * Hd.half / 180)), BT = Math.max(3, Math.round(2 * Hd.half / 420)), LODD = 300 / S;      // TILES: 180 m tiles for trees and street furniture; BT: 420 m tiles for ground, walls and roofs (a draw call costs the processor more than a few thousand triangles cost the graphics card)      // footprint units to the metre; cell size against the 50 cm the roof rules were written for
  const kq = Hd.kiosque ? Hd.kiosque.i : -1, ids = D.ids.slice(), LM = Hd.landmarks || {}, om = LM.ombriere ? LM.ombriere.i : -1, ghost = new Set([...(LM.ndg ? LM.ndg.hide : []), ...(LM.hide || [])]), gone = new Set([kq, om, ...(LM.open || [])]); gone.delete(-1); let mute = false;
  if (gone.size) for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; if (ids[i] && gone.has(ids[i] - 1)) ids[i] = 0; }   // the kiosk is replaced, see below
  yield;
  const gnd = new Float32Array(n * n), roof = new Float32Array(n * n).fill(-1e9);
  yield;
  for (let i = 0; i < n * n; i++) { if ((i & 0xffff) === 0xffff) yield; gnd[i] = (z0 + D.dtm[i] / 100) / S; }
  yield;
  if (opt.flatten) { const F = opt.flatten, xs = F.poly.map((p) => p[0]), zs = F.poly.map((p) => p[1]);   // under the scanned office the ground steps down out of sight
    const c0 = Math.max(0, Math.floor((Math.min(...xs) + hg) / cg) - 1), c1 = Math.min(n - 1, Math.ceil((Math.max(...xs) + hg) / cg) + 1), r0 = Math.max(0, Math.floor((Math.min(...zs) + hg) / cg) - 1), r1 = Math.min(n - 1, Math.ceil((Math.max(...zs) + hg) / cg) + 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inPoly(F.poly, -hg + (c + 0.5) * cg, -hg + (r + 0.5) * cg)) gnd[r * n + c] = Math.min(gnd[r * n + c], F.y); }
  const X = (c) => -hg + (c + 0.5) * cg, uvOf = (x) => (x + hg) / (2 * hg);
  const groundAt = (x, z) => {
    const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c;
    return (gnd[i] * (1 - a) + gnd[i + 1] * a) * (1 - b) + (gnd[i + n] * (1 - a) + gnd[i + n + 1] * a) * b;
  };
  const AR = archPrepare(Hd, gnd, n, cg, hg, S, z0, groundAt);                      // a viaduct to open: its fill leaves the grid here, before anything is built on it
  yield;                                                                   // buildCityGen: a neighbour is built a slice a frame (districtJob)
  // ---- buildings: rings in game axes, bounding boxes on the grid
  const Bs = []; let ci = 0, fi = 0;
  for (const [eave, base, floors, usage, lens] of Hd.buildings) {
    const rings = lens.map((len) => { const r = []; for (let k = 0; k < len; k++, ci += 2) r.push([D.coords[ci] / CU / S, -D.coords[ci + 1] / CU / S, D.flags[fi++]]); return r; });
    Bs.push({ eave: eave / S, base: base / S, floors, usage, rings, r0: n, r1: -1, c0: n, c1: -1 }); if ((Bs.length & 1023) === 0) yield;
  }
  yield;
  for (let r = 0; r < n; r++) { if ((r & 63) === 63) yield; for (let c = 0; c < n; c++) { const id = ids[r * n + c]; if (!id) continue; const b = Bs[id - 1]; if (r < b.r0) b.r0 = r; if (r > b.r1) b.r1 = r; if (c < b.c0) b.c0 = c; if (c > b.c1) b.c1 = c; } }
  yield;
  // roof heights: the surface model inside each footprint, never far below the eave (unmapped courtyards become terraces)
  for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; if (ids[i]) { const b = Bs[ids[i] - 1]; roof[i] = clamp((z0 + D.dsm[i] / 100) / S, b.eave - 1.5 / S, b.eave + 5 / S); } }
  yield;
  { // distance to the edge of the footprint, in cells: a roof may only rise so fast from its eave (the photo would smear down a cliff otherwise)
    const dist = new Uint8Array(n * n).fill(255); let front = [];
    for (let r = 0; r < n; r++) { if ((r & 63) === 63) yield; for (let c = 0; c < n; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; if (r === 0 || c === 0 || r === n - 1 || c === n - 1 || ids[i - 1] !== id || ids[i + 1] !== id || ids[i - n] !== id || ids[i + n] !== id) { dist[i] = 1; front.push(i); } } }
    yield;
    for (let d = 2, w = 0; d <= 6 && front.length; d++) { const next = []; for (const i of front) { if ((++w & 0xffff) === 0) yield; for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && ids[j] === ids[i] && dist[j] === 255) { dist[j] = d; next.push(j); } } front = next; }
    yield;
    for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; if (ids[i] && dist[i] <= 6) { const e = Bs[ids[i] - 1].eave; roof[i] = clamp(roof[i], e - dist[i] * 0.5 * CM / S, e + (dist[i] - 0.5) * 0.45 * CM / S); } }
    const med = roof.slice(), w9 = new Float32Array(9);                                             // chimneys and aerials come out as needles at 50 cm: a median takes them off
    yield;
    for (let r = 1; r < n - 1; r++) { for (let c = 1; c < n - 1; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; let k = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const j = i + dr * n + dc; w9[k++] = ids[j] === id ? med[j] : med[i]; } w9.sort(); roof[i] = w9[4]; } if ((r & 15) === 15) yield; }
  }
  yield;
  { const tmp = roof.slice();                                                                     // light smoothing inside a roof: LiDAR noise would shade as bumps
    for (let r = 1; r < n - 1; r++) { for (let c = 1; c < n - 1; c++) { const i = r * n + c, id = ids[i]; if (!id) continue; let s = tmp[i] * 4, w = 4; for (const j of [i - 1, i + 1, i - n, i + n]) if (ids[j] === id) { s += tmp[j]; w++; } roof[i] = s / w; } if ((r & 63) === 63) yield; } }
  yield;
  { /* Clean roofs. The LiDAR at this grain gives lumps where Marseille has plain tiled slopes, so each roof is redrawn the way the town builds
       them: it rises from the outer edge of the block at the pitch the LiDAR measures for that building, up to the ridge height it measures,
       and stays flat where the building is flat. Rows of houses share one long ridge; the photo and the tile grain do the rest. */
    const dd = new Float32Array(n * n), BIG = 1e6; for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; dd[i] = ids[i] ? BIG : 0; }
    yield;
    for (let r = 1; r < n - 1; r++) { if ((r & 63) === 63) yield; for (let c = 1; c < n - 1; c++) { const i = r * n + c; if (!dd[i]) continue; dd[i] = Math.min(dd[i], dd[i - 1] + 1, dd[i - n] + 1, dd[i - n - 1] + 1.414, dd[i - n + 1] + 1.414); } }
    yield;
    for (let r = n - 2; r > 0; r--) { if ((r & 63) === 0) yield; for (let c = n - 2; c > 0; c--) { const i = r * n + c; if (!dd[i]) continue; dd[i] = Math.min(dd[i], dd[i + 1] + 1, dd[i + n] + 1, dd[i + n + 1] + 1.414, dd[i + n - 1] + 1.414); } }
    yield;
    const rise = Bs.map(() => []), pitch = Bs.map(() => []);
    for (let i = 0; i < n * n; i++) { if ((i & 0xffff) === 0xffff) yield; { const id = ids[i]; if (!id || dd[i] >= BIG) continue; const b = Bs[id - 1], v = (z0 + D.dsm[i] / 100) / S - b.eave; rise[id - 1].push(v); if (dd[i] >= 2 && v > 0.25 / S) pitch[id - 1].push(v / ((dd[i] - 0.5) * cg)); } }
    yield;
    const pct = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
    for (let bi = 0, w = 0; bi < Bs.length; bi++) { w += 64 + rise[bi].length + pitch[bi].length; if (w > 30000) { w = 0; yield; } const b = Bs[bi]; const big = b.usage === 2, h = clamp(pct(rise[bi], big ? 0.8 : 0.7), 0, (big ? 9 : 3.6) / S), t = pitch[bi].length > 6 ? clamp(pct(pitch[bi], 0.5), 0.18, big ? 0.9 : 0.42) : 0.33; /* canal tiles do not hold on more than a gentle slope: what the LiDAR shows above that is a set-back storey, not a roof */ b.ridge = h < 0.7 / S ? 0 : h; b.pitch = t; b.flat = h < 0.7 / S ? clamp(pct(rise[bi], 0.5), 0, 1 / S) : 0; }
    yield;
    for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; { const id = ids[i]; if (!id) continue; const b = Bs[id - 1]; roof[i] = b.eave + (b.ridge ? Math.min(Math.max(0, dd[i] - 0.6) * cg * b.pitch, b.ridge) : b.flat); } }
  }
  yield;

  // ---- ground: the terrain model at 1 m carrying the photo
  { const gs = LITE && (n >= 1600 || NATURE.ids.has(Hd.id)) ? 4 : 2, m = Math.floor(n / gs), pos = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2), idx = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;      // light build of a large level: a 6 m mesh instead of 3 m
    // a district of a larger level keeps its ground inside its rectangles of real data (its neighbours cover the rest): rows next to an edge are moved onto it
    const trim = Hd.district ? [Hd.box, ...(Hd.boxes || [])].filter(Boolean) : null, step = cg * gs, snap = (v, es) => { for (const e of es) if (Math.abs(v - e) <= step * 0.5001) return e; return v; };
    const ex = trim ? trim.flatMap((b) => [b[0], b[2]]) : [], ez = trim ? trim.flatMap((b) => [b[1], b[3]]) : [], inData = (x, z) => !trim || trim.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
    for (let r = 0; r < m; r++) { for (let c = 0; c < m; c++) { const x = c === 0 ? -hg : c === m - 1 ? hg : snap(-hg + (c + 0.5) * cg * gs, ex), z = r === 0 ? -hg : r === m - 1 ? hg : snap(-hg + (r + 0.5) * cg * gs, ez), i = r * m + c; pos[i * 3] = x;      // the last rows reach the edge of the frame: a neighbouring district starts there
      pos[i * 3 + 1] = AR ? archMeshY(AR, x, z, groundAt(x, z)) : groundAt(x, z); pos[i * 3 + 2] = z; uv[i * 2] = uvOf(x); uv[i * 2 + 1] = uvOf(z); } if ((r & 63) === 63) yield; }      // a slice every 64 rows (cal1's ground is 1068 rows: 0.4 s in one slice)
    for (let r = 0; r < m - 1; r++) { for (let c = 0; c < m - 1; c++) { const a = r * m + c; if (trim && !inData((pos[a * 3] + pos[(a + 1) * 3]) / 2, (pos[a * 3 + 2] + pos[(a + m) * 3 + 2]) / 2)) continue; idx[k++] = a; idx[k++] = a + m; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + m; idx[k++] = a + m + 1; } if ((r & 127) === 127) yield; }
    yield;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(trim ? idx.slice(0, k) : idx, 1)); yield* cityNormalsGen(geo);
    yield;
    const tar = surfaceMaterial('beton', 0x8f8f8f, 2 * hg * S, 2 * hg * S);                // fine grain under the photo, which is only 5 cm per texel at this scale
    const mat = new THREE.MeshStandardMaterial({ map: D.ortho, normalMap: tar.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.93, metalness: 0 });
    if (D.road) groundLayers(mat, D.road, 2 * Hd.half, D.paint, (2.5 - Hd.alt0) / S, natureOn(Hd) ? 0 : 1);      // the calanques: the paths are not paved (52-nature.js draws them)
    if (NATURE.rock.has(Hd.id)) mat.color.setRGB(...NATURE.ground);                 // bare limestone in the June sun turned white as snow on the slopes facing it (52-nature.js)
    teinteGround(mat, Hd);                                                  // 57-teinte-photo-jour.js
    if (AR) archDeck(AR, G, mat, uvOf, D);
    const cs4 = gs === 4 ? 2 : 4, ci = []; for (let r = 0; r + cs4 < m; r += cs4) for (let c = 0; c + cs4 < m; c += cs4) { const a = r * m + c; ci.push(a, a + cs4 * m, a + cs4, a + cs4, a + cs4 * m, a + cs4 * m + cs4); }
    yield;
    const far = new THREE.BufferGeometry(); for (const nm of ['position', 'uv', 'normal']) far.setAttribute(nm, geo.attributes[nm]); far.setIndex(trim ? geo.index : new THREE.BufferAttribute(new Uint32Array(ci), 1));
    const coarse = yield* addTiledGen(G, far, mat, false, true, BT, hg, false); addLod(G, yield* addTiledGen(G, geo, mat, false, true, BT, hg, false), coarse, BT, hg, LODD); }

  yield;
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
  const facCells = D.photoTex.map(() => new Map());                       // where each page's walls are (updateFacadeLod): boxes by cell of FAC_CELL m
  const facCell = (pg, xa, za, xb, zb) => { const M = facCells[pg], k = Math.floor((xa + xb) / 2 / FAC_CELL) * 65536 + Math.floor((za + zb) / 2 / FAC_CELL), b = M.get(k);
    if (b) { b[0] = Math.min(b[0], xa, xb); b[1] = Math.min(b[1], za, zb); b[2] = Math.max(b[2], xa, xb); b[3] = Math.max(b[3], za, zb); } else M.set(k, [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)]); };
  let nPhoto = 0; city.photoMesh = []; if (D.photoHi) { for (const t of D.photoHi.values()) t.dispose(); D.photoHi.clear(); }
  const wallOne = (b, bi) => {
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
        facCell(pg, x0 * S, z0 * S, x1 * S, z1 * S);
        for (let k = n0 * 3; k < o.p.length; k += 3) {                                // second UV set in metres, for the plaster grain: from the position along the edge and the height
          const tt = Math.abs(ex) > Math.abs(ez) ? (o.p[k] - ax) / ex : (o.p[k + 2] - az) / ez; o.u2.push(tt * Lm / 2.2, o.p[k + 1] * S / 2.2);
        }
      }
      if (t < 1 - 1e-4) dress(t, 1);
    } });
  };
  for (let bi = 0; bi < Bs.length; bi++) { wallOne(Bs[bi], bi); if ((bi & 127) === 127) yield; }
  const photoOne = function* (o, pg) {
    if (!o.p.length) return; const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    geo.setAttribute('uv1', new THREE.Float32BufferAttribute(o.u2, 2));
    // the photo carries its own light and shade: part of it glows so that the shaded side of a street does not go black, and the
    // plaster grain of the library (second UV set, in metres) gives the sun something to catch when the drone is close
    const grain = city.tex.blind.normalMap.clone(); grain.userData = { own: true }; grain.channel = 1;                    // its own copy: let go with the district grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: D.photoTex[pg], roughness: 0.92, metalness: 0, color: 0xd8d8d8, emissive: 0xffffff, emissiveMap: D.photoTex[pg], emissiveIntensity: 0.22, normalMap: grain, normalScale: new THREE.Vector2(0.55, 0.55) });
    ambWindows(m, null, 0.16); city.photoMesh[pg] = { material: m }; yield* addTiledGen(G, geo, m, true, true, BT, hg);
  };
  for (let pg = 0; pg < Wp.length; pg++) if (Wp[pg]) { yield* photoOne(Wp[pg], pg); yield; }
  city.photoQuads = nPhoto;
  D.photoCells = facCells.map((M) => Float32Array.from([...M.values()].flat()));
  yield;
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
    yield* addTiledGen(G, geo, city.mat[k], true, true, BT, hg);
    yield;
  }

  // ---- roofs: grid cells of the surface model, their rim pulled onto the footprint so it meets the wall top
  { const P = [], U = [], I = [], near = (b, x, z, out) => {
      let bd = 1e9; for (const ring of b.rings) for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length], ex = c[0] - a[0], ez = c[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), qx = a[0] + ex * t, qz = a[1] + ez * t, d = (x - qx) ** 2 + (z - qz) ** 2; if (d < bd) { bd = d; out[0] = qx; out[1] = qz; } }
    }, q = [0, 0];
    const flat = LITE && (n >= 1600 || NATURE.ids.has(Hd.id));                                                 // light build: no modelled roofs, the caps below everywhere
    const roofOne = (b, bi) => {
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
    };
    if (!flat) for (let bi = 0; bi < Bs.length; bi++) { roofOne(Bs[bi], bi); if ((bi & 127) === 127) yield; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); yield; geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); yield* cityNormalsGen(geo);
    yield;
    const roofMat = new THREE.MeshStandardMaterial({ map: D.ortho, roughness: 0.88, metalness: 0 }); roofTiles(roofMat, 2 * Hd.half);
    teinteRoof(roofMat, Hd);                                                // 57-teinte-photo-jour.js
    // far districts: one flat cap per building at its eaves
    const P2 = [], U2 = [], I2 = [];
    for (let bi = 0; bi < Bs.length; bi++) { if ((bi & 255) === 255) yield; const b = Bs[bi]; if (b.r1 < 0 || ghost.has(bi)) continue; const con = b.rings[0].map((v) => new THREE.Vector2(v[0], v[1])), holes = b.rings.slice(1).map((r) => r.map((v) => new THREE.Vector2(v[0], v[1]))), base = P2.length / 3;
      let tri; try { tri = THREE.ShapeUtils.triangulateShape(con, holes); } catch (e) { continue; }
      for (const v of [con, ...holes].flat()) { P2.push(v.x, b.eave + (b.ridge || 0) * 0.45 + 0.15 / S, v.y); U2.push(uvOf(v.x), uvOf(v.y)); } for (const t of tri) I2.push(base + t[0], base + t[2], base + t[1]); }
    const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); cap.setIndex(new THREE.BufferAttribute(new Uint32Array(I2), 1)); yield* cityNormalsGen(cap);
    { const nrm = cap.attributes.normal; let up = 0; for (let i = 0; i < nrm.count; i += 97) up += nrm.getY(i); if (up < 0) { const ix = cap.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } yield* cityNormalsGen(cap); } }
    yield;
    if (flat) yield* addTiledGen(G, cap, roofMat, true, true, BT, hg, false); else { const fine = yield* addTiledGen(G, geo, roofMat, true, true, BT, hg, false); addLod(G, fine, yield* addTiledGen(G, cap, roofMat, true, true, BT, hg, false), BT, hg, LODD); }
    city.stats = { roofVerts: P.length / 3, roofTris: I.length / 3, wallQuads: (W.upper.p.length + W.street.p.length + W.blind.p.length) / 18, buildings: Bs.length };
  }
  yield;

  // ---- trees: where the LiDAR saw canopy, sized and tinted from the data
  const T = D.trees, nt = T.length / 8, spheres = [];
  const canOn = canopOn(Hd), cans = []; let canSets = null;      // the calanques: soft crowns, solid trunks (65-canopee.js)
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
      if ((i & 2047) === 2047) yield;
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
      if (canOn) { cans.push(x, cy, z, rad * CANOP.GROW, ry * CANOP.GROW, tileOf[i], si); segs.push([x, z, x, z, gy, Math.max(gy + 0.05, cy - ry * CANOP.TRUNK), 0.3 / S]); }
      else { spheres.push([x, cy, z, Math.min(rad, ry) * 0.9]); segs.push([x, z, x, z, gy, cy, 0.3 / S]); }
    }
    canSets = sets;
    sets.forEach((st, k) => { if (!st) return; const { crowns, cores, trunks } = st; crowns.castShadow = cores.castShadow = trunks.castShadow = true; crowns.receiveShadow = cores.receiveShadow = true; for (const m of [crowns, cores, trunks]) { m.computeBoundingSphere(); m.computeBoundingBox(); } G.add(crowns, cores, trunks);
      tier(trunks, k, 0, 240); tier(crowns, k, 0, 480); tier(cores, k, 0, 480); });
    fars.forEach((far, k) => { if (!far) return; far.receiveShadow = true; far.computeBoundingSphere(); far.computeBoundingBox(); G.add(far);      // drawn from 200 m of its tile on: nearer trees keep it inside their leaves, like a second core, so nothing shows when a small tile changes hands
      city.tiers.push({ o: far, x: -hg + (k % BT + 0.5) * bw, z: -hg + (((k / BT) | 0) + 0.5) * bw, r: bw * 0.71, min: 200, max: 1e9 }); }); }
  yield;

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
    for (let ri = 0; ri < roads.length; ri++) {
      const r = roads[ri]; if ((ri & 31) === 31) yield;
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
              if (rnd() > (/^Marseille global/.test(Hd.name || '') ? 0.083 : 0.55)) continue; /* Marseille global keeps about one parked car in seven: the others now drive (31-trafic.js) */ const off = w / 2 - 1.05 / S; let cx = x + nx * side * off, cz = z + nz * side * off;
              if (/^Marseille global/.test(Hd.name || '')) { const dO = (Hd.district && Hd.district.off) || [0, 0], pk = traficPark(cx + dO[0] / S, cz - dO[1] / S, S); if (!pk) continue; cx = pk[0] - dO[0] / S; cz = pk[1] + dO[1] / S; }      // only along the asphalt of a car street, clear of the moving lanes (3 December 2026)
              if (clearAt(cx, cz, 1.2 / S) && !nearJunction(cx, cz, 9 / S) && farFromCourse(cx, cz, 8.8 / S) && !carGrid.near(cx, cz, 4.8 / S)) { cars.push([cx, cz, Math.atan2(ux, uz), CAR_COLORS[(rnd() * CAR_COLORS.length) | 0]]); carGrid.add(cx, cz); }
            }
          }
        }
      }
    }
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
    cars.forEach(([x, z, yaw]) => { const gy = groundAt(x, z), bx = Math.sin(yaw), bz = Math.cos(yaw); segs.push(['obb', x, z, gy, gy + 1.42 / S, 1.98 / S, 0.85 / S, bx, bz]); });
    city.cars = cars.map(([x, z, yaw]) => [x, z, yaw, groundAt(x, z), -9]); city.carGrid = new Map(); city.cars.forEach((c, i) => { const k = Math.floor(c[1] / 1.2) * 8192 + Math.floor(c[0] / 1.2), L = city.carGrid.get(k); if (L) L.push(i); else city.carGrid.set(k, [i]); });   // for the scooter: cars to clear, cars to brush
    city.furniture = { lamps: lamps.length, cars: cars.length }; }
  yield;

  if (Hd.kiosque) buildKiosque(Hd.kiosque, groundAt, segs, S);
  { const LMk = Hd.landmarks || {}, cs = [];                                 // gulls over the harbour and round the Bonne Mere; elsewhere, over the start
    if (LMk.ombriere) { const r = LMk.ombriere.ring, cx = r.reduce((q, v) => q + v[0], 0) / r.length / S, cz = r.reduce((q, v) => q + v[1], 0) / r.length / S; cs.push([cx - 260 / S, 38 / S, cz + 20 / S, 250 / S, 26]); }
    if (LMk.ndg) cs.push([LMk.ndg.x / S, (LMk.ndg.top - 8) / S, LMk.ndg.z / S, 90 / S, 9]);
    if (!cs.length) cs.push([Hd.spawn[0], 45 / S, Hd.spawn[1], 120 / S, 8]);
    amb.gulls = null; buildGulls(G, cs, S); }
  yield* natureBuildGen(D, Hd, G, groundAt, S, hg);                         // the calanques: garrigue, pines, trails (52-nature.js)
  yield* toitGen(D, Hd, G, Bs, ids, roof, ghost, S, n, cg, hg);              // chimney stacks and roof housings (58-toits-cheminees-lidar.js)
  mute = false; yield; yield* buildLandmarksGen(D, G, groundAt, segs, spheres, S); yield* buildMonumentsGen(D, G, groundAt, segs, spheres, S); yield* colinExtrasGen(D, G, S, Bs, segs); yield; buildStreetIndex(D, Hd);
  yield;

  // ---- the city beyond: 2 km of surface model at 8 m, in the haze
  farTower(D, G, S);
  yield;
  const wet = yield* farSeaGen(D, Hd.ctx);
  yield;
  { const C = Hd.ctx, m = C.n, cc = C.cs / S, hh = C.half / S, zc = C.zmin - Hd.alt0, pos = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2), idx = [];
    for (let r = 0; r < m; r++) { if ((r & 63) === 63) yield; for (let c = 0; c < m; c++) { const i = r * m + c, x = -hh + (c + 0.5) * cc, z = -hh + (r + 0.5) * cc; pos[i * 3] = x; pos[i * 3 + 1] = (wet.sea[i] ? Math.min(zc + D.ctx[i] / 10, FAR_SEA_DOWN - Hd.alt0) : zc + D.ctx[i] / 10) / S; pos[i * 3 + 2] = z; uv[i * 2] = (x + hh) / (2 * hh); uv[i * 2 + 1] = (z + hh) / (2 * hh); } }
    { const B = wet.box || [0, 0, m, m], low = (FAR_SEA_DOWN - Hd.alt0 - 40) / S;      // the rim of the far relief goes down under the sea: its last row seen side-on from the coast showed as land afloat over the sky
      for (let r = Math.max(0, B[1]); r < Math.min(m, B[3]); r++) { if ((r & 127) === 127) yield; for (let c = Math.max(0, B[0]); c < Math.min(m, B[2]); c++) if (r === Math.max(0, B[1]) || c === Math.max(0, B[0]) || r === Math.min(m, B[3]) - 1 || c === Math.min(m, B[2]) - 1) pos[(r * m + c) * 3 + 1] = low; } }
    yield;
    for (let r = 0; r < m - 1; r++) { if ((r & 63) === 63) yield; for (let c = 0; c < m - 1; c++) { const a = r * m + c, x0 = pos[a * 3], z0b = pos[a * 3 + 2]; if (Math.max(Math.abs(x0), Math.abs(x0 + cc), Math.abs(z0b), Math.abs(z0b + cc)) <= hg || c < wet.box[0] || r < wet.box[1] || c + 1 >= wet.box[2] || r + 1 >= wet.box[3]) continue; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } }
    yield;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    let fix = null;
    if (Hd.district) {                                                      // a district: the normals over every cell, as districtFar wants them (it did them, 30-50 ms in one go, the first time the district was the city)
      const all = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;
      for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const a = r * m + c; all[k++] = a; all[k++] = a + m; all[k++] = a + 1; all[k++] = a + 1; all[k++] = a + m; all[k++] = a + m + 1; }
      const own = geo.index; geo.setIndex(new THREE.BufferAttribute(all, 1)); yield* cityNormalsGen(geo); geo.setIndex(own);
      fix = new THREE.BufferAttribute(new Uint32Array(all.length), 1); fix.setUsage(THREE.DynamicDrawUsage);
    } else yield* cityNormalsGen(geo);
    yield;
    const far = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: D.ctxOrtho, roughness: 1, metalness: 0 })); if (NATURE.rock.has(Hd.id)) far.material.color.setRGB(...NATURE.ground); far.position.y = -0.12; G.add(far);
    teinteFar(far.material, Hd);                                            // 57-teinte-photo-jour.js: the photograph as an albedo, not lit twice
    city.far = { mesh: far, m, cc, hg, box: wet.box }; if (fix) city.far.ix = fix; ilesAttach(D, far, S); }          // the Frioul and If beyond it (42-iles.js)

  yield;
  // ---- sky
  { const a = Hd.sun.az * DEG, e = Hd.sun.el * DEG; city.toSun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    city.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), ambSkyMaterial()); amb.sky = city.sky.material;
    city.sky.userData.noAO = true; city.sky.frustumCulled = false; city.sky.renderOrder = -10; G.add(city.sky);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(3900, 96), seaMaterial(wet.col, 3900, city.sky.material, seaLand(Hd, D.head.id, 3900, wet.box), S)); sea.rotation.x = -Math.PI / 2; sea.position.y = (-0.5 - Hd.alt0) / S; G.add(sea); city.sea = sea; }      // the open sea, built after the sky whose colours its rim takes

  yield;
  // ---- collision data
  const CELL = 4 / S, gw = Math.ceil(2 * hg / CELL);
  const items = segs.map((s) => s[0] === 'obb'
    ? { t: 2, cx: s[1], cz: s[2], y0: s[3], y1: s[4], hx: s[5], hz: s[6], ca: s[7], sa: s[8], ax: Math.abs(s[7]) * s[5] + Math.abs(s[8]) * s[6], az: Math.abs(s[8]) * s[5] + Math.abs(s[7]) * s[6] }
    : { t: 0, ax: s[0], az: s[1], bx: s[2], bz: s[3], y0: s[4], y1: s[5], r: s[6] || 0 });
  for (const s of spheres) if (s[3] > 0) items.push({ t: 1, x: s[0], y: s[1], z: s[2], r: s[3] });
  yield;
  const cliff = yield* natureCliffsGen(Hd, gnd, n, cg, hg, CELL, items);                 // the calanques: steep ground as triangles of the collision grid (52-nature.js); null elsewhere
  // the items of each 4 m cell, as one list of indices and where each cell starts in it (two passes: count, then fill)
  const bOff = new Uint32Array(gw * gw + 1), span = (it, fn) => {
    let x0, x1, z0b, z1;
    if (it.t === 1) { const pad = 0.25 + it.r; x0 = it.x - pad; x1 = it.x + pad; z0b = it.z - pad; z1 = it.z + pad; }
    else if (it.t === 2) { x0 = it.cx - it.ax - 0.25; x1 = it.cx + it.ax + 0.25; z0b = it.cz - it.az - 0.25; z1 = it.cz + it.az + 0.25; }
    else if (it.t === 3) { x0 = it.x0 + 0.01; x1 = it.x1 - 0.01; z0b = it.z0 + 0.01; z1 = it.z1 - 0.01; }
    else { const pad = 0.25 + (it.r || 0); x0 = Math.min(it.ax, it.bx) - pad; x1 = Math.max(it.ax, it.bx) + pad; z0b = Math.min(it.az, it.bz) - pad; z1 = Math.max(it.az, it.bz) + pad; }
    for (let k = clamp(Math.floor((z0b + hg) / CELL), 0, gw - 1); k <= clamp(Math.floor((z1 + hg) / CELL), 0, gw - 1); k++) for (let j = clamp(Math.floor((x0 + hg) / CELL), 0, gw - 1); j <= clamp(Math.floor((x1 + hg) / CELL), 0, gw - 1); j++) fn(k * gw + j);
  };
  yield;
  const cnt1 = (c) => { bOff[c + 1]++; }; for (let i = 0; i < items.length; i++) { span(items[i], cnt1); if ((i & 16383) === 16383) yield; } for (let c = 0; c < gw * gw; c++) bOff[c + 1] += bOff[c];
  yield;
  const bIdx = new Uint32Array(bOff[gw * gw]), bFill = bOff.slice(0, gw * gw); let cur = 0; const put = (c) => { bIdx[bFill[c]++] = cur; };
  for (cur = 0; cur < items.length; cur++) { span(items[cur], put); if ((cur & 16383) === 16383) yield; }
  yield;
  let gmin = 1e9; for (let i = 0; i < n * n; i++) { if ((i & 0x3ffff) === 0x3ffff) yield; if (gnd[i] < gmin) gmin = gnd[i]; }
  yield;
  const gAt = cliff ? natureGround(gnd, n, cg, hg, cliff) : groundAt;
  yield;
  city.col = { can: canOn ? canopIndex(cans, hg, S, canSets) : null, n, cg, hg, gnd, roof, ids, groundAt: gAt, cliff, CELL, gw, bOff, bIdx, items, stamp: new Uint32Array(items.length), tick: 0, gmin, S, ceil: null, flr: null, ceilBox: null, arche: AR };
  city.built = true; city.key = opt.key || Hd.id + ':S' + S; landmarkCollision(D, city.col, S);
  yield;
  // the working lists of this function would live as long as the ground function kept in city.col (same scope): several hundred megabytes of plain arrays. Emptied here.
  for (const k in W) for (const a in W[k]) W[k][a].length = 0; segs.length = 0; spheres.length = 0; cans.length = 0; canSets = null;
  /* The pack's three grids (surface, ground, building numbers: 28 MB for a district the size of the centre) were only read here: let go
     once the city is built, its ceiling kept (cityTop). A build that was cancelled keeps them (nothing below ran). The home level keeps
     them: the world level builds it again at another scale and reads its ground (10-monde.js). */
  if (D.head.id !== 'marseille') { D.top = cityTop(D); D.dsm = D.dtm = D.ids = null; }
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
    if (it.t === 3) { natureCollide(C, it, p, r, onHit); continue; }
    if (it.t === 1) {
      const dx = p.x - it.x, dy = p.y - it.y, dz = p.z - it.z, rr = r + it.r, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-12) continue;
      const d = Math.sqrt(d2); _cn.set(dx / d, dy / d, dz / d); p.addScaledVector(_cn, rr - d); onHit(_cn);
    } else if (it.t === 2) {
      if (p.y + r <= it.y0 || p.y - r >= it.y1) continue;
      const dx = p.x - it.cx, dz = p.z - it.cz, ca = it.ca, sa = it.sa;
      const lx = dx * ca + dz * sa, lz = -dx * sa + dz * ca;
      const qx = clamp(lx, -it.hx, it.hx), qy = clamp(p.y, it.y0, it.y1), qz = clamp(lz, -it.hz, it.hz);
      const ex = lx - qx, ey = p.y - qy, ez = lz - qz, d2 = ex * ex + ey * ey + ez * ez;
      if (d2 >= r * r) continue;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2); _cn.set((ex * ca - ez * sa) / d, ey / d, (ex * sa + ez * ca) / d); p.addScaledVector(_cn, r - d);
      } else {
        let best = lx + it.hx, kk = 0;
        const p1 = it.hx - lx, p2 = p.y - it.y0, p3 = it.y1 - p.y, p4 = lz + it.hz, p5 = it.hz - lz;
        if (p1 < best) { best = p1; kk = 1; } if (p2 < best) { best = p2; kk = 2; }
        if (p3 < best) { best = p3; kk = 3; } if (p4 < best) { best = p4; kk = 4; } if (p5 < best) { best = p5; kk = 5; }
        if (kk === 0) _cn.set(-ca, 0, -sa); else if (kk === 1) _cn.set(ca, 0, sa);
        else if (kk === 2) _cn.set(0, -1, 0); else if (kk === 3) _cn.set(0, 1, 0);
        else if (kk === 4) _cn.set(sa, 0, -ca); else _cn.set(-sa, 0, ca);
        p.addScaledVector(_cn, best + r);
      }
      onHit(_cn);
    } else {
      if (p.y + r <= it.y0 || p.y - r >= it.y1) continue;
      const ex = it.bx - it.ax, ez = it.bz - it.az, l2 = ex * ex + ez * ez, t = l2 > 1e-9 ? clamp(((p.x - it.ax) * ex + (p.z - it.az) * ez) / l2, 0, 1) : 0;
      const dx = p.x - (it.ax + ex * t), dz = p.z - (it.az + ez * t), dh2 = dx * dx + dz * dz, rr = r + it.r;
      if (dh2 >= rr * rr) continue;
      if (p.y >= it.y0 && p.y <= it.y1) {
        if (dh2 < 1e-12) continue;
        const dh = Math.sqrt(dh2); _cn.set(dx / dh, 0, dz / dh); p.addScaledVector(_cn, rr - dh); onHit(_cn);
      } else {
        const qy = p.y > it.y1 ? it.y1 : it.y0, dy = p.y - qy;
        if (dh2 <= it.r * it.r) {
          if (Math.abs(dy) >= r) continue;
          _cn.set(0, dy >= 0 ? 1 : -1, 0); p.y = qy + _cn.y * r; onHit(_cn);
        } else {
          const dh = Math.sqrt(dh2), dr = dh - it.r, d2 = dr * dr + dy * dy;
          if (d2 >= r * r || d2 < 1e-12) continue;
          const d = Math.sqrt(d2), s = dr / (dh * d); _cn.set(dx * s, dy / d, dz * s); p.addScaledVector(_cn, r - d); onHit(_cn);
        }
      }
    }
  }
  if (C.arche && archCollide(C.arche, p, r, onHit)) { p.add(o); return; }                  // the viaduct: its own vault, piers, floor and parapets
  const i = cityCell(p.x, p.z);
  if (i >= 0 && C.ids[i]) { const ry = C.roof[i]; if (p.y - r < ry && p.y > ry - 0.4) { p.y = ry + r; onHit(_cn.set(0, 1, 0)); } }
  else if (i >= 0 && (C.ceil || C.ceilBox)) {                             // over the scanned office: its roof and its floor, both hard from above only (whole grids, 10-monde.js); the Ombrière's canopy: its own rectangle of the grid (ceilBox, 11-landmarks.js)
    let ry = NaN; if (C.ceil) ry = C.ceil[i]; else { const B = C.ceilBox, br = Math.floor(i / C.n) - B.r0, bc = i % C.n - B.c0; if (br >= 0 && bc >= 0 && br < B.h && bc < B.w) ry = B.a[br * B.w + bc]; }
    if (ry === ry && p.y - r < ry && p.y > ry - 0.05) { p.y = ry + r; onHit(_cn.set(0, 1, 0)); }
    if (C.flr) { const fy = C.flr[i]; if (fy === fy && p.y - r < fy && p.y > fy - 0.3) { p.y = fy + r; onHit(_cn.set(0, 1, 0)); } } }
  const gy = C.groundAt(p.x, p.z);
  if (p.y - r < gy) { p.y = gy + r; p.add(o); onHit(citySlope(p.x, p.z, _cn)); return; }
  p.add(o);
}
function cityBlocked(x, y, z) { const A = city.col.arche; if (A) { const b = archBlocked(A, x - city.off.x, y - city.off.y, z - city.off.z); if (b !== null) return b; } return y < citySurf(x, z) + 0.03; }

/* ---- entering and leaving */
const OFFICE_SHADOW = { left: -8.5, right: 8.5, top: 5.5, bottom: -5.5, near: 2, far: 60, bias: -0.00025, normalBias: 0.02 };
/* Over a city the sun's shadow map is a square that follows the craft. « Ultra » (desktop): 4096 texels over 72 units (288 m) instead of
   2048 over 30 (120 m): shadows of buildings and trees out to 2.4 times as far, texels nearly as fine. Its depth range grows with it.
   (8192 texels were tried on 2 December 2026: the software renderer of the tests then drew no shadow at all; not kept without a real GPU to check.) */
function cityShadowBox() { return fx.quality === 'ultra' ? { left: -36, right: 36, top: 36, bottom: -36, near: 10, far: 190, bias: -0.0004, normalBias: 0.03 } : { left: -15, right: 15, top: 15, bottom: -15, near: 20, far: 130, bias: -0.0005, normalBias: 0.035 }; }
function setShadowBox(o) { const s = lights.sun.shadow, c = s.camera; c.left = o.left; c.right = o.right; c.top = o.top; c.bottom = o.bottom; c.near = o.near; c.far = o.far; c.updateProjectionMatrix(); s.bias = o.bias; s.normalBias = o.normalBias; }
function citySun(x, y, z) {                                         // the shadow map follows the craft, in steps so its edges do not crawl
  const q = 0.5, t = lights.sun.target.position; t.set(Math.round(x / q) * q, Math.round(y / q) * q, Math.round(z / q) * q); lights.sun.position.copy(t).addScaledVector(city.toSun, fx.quality === 'ultra' ? 100 : 70);
}
/* The city's reflection probe, drawn one cube face a frame after the call (six frames, then the PMREM in a seventh): the whole city drawn
   six times in one task froze the start (2.2 s) and the first change of sky (1.9 s). Until it is done the previous probe stays. 128 px
   (512 in « Ultra »).
   The faces are drawn without reflections and without the craft. That used to be `scene.environment = null` and the craft's group hidden,
   its glow with it: both are part of a shader's key (environment map or none, number of point lights), so the six faces compiled a second
   variant of every program on show, used for nothing else (some sixty programs: 1.3 s in one frame at the first probe, as much at the first
   change of sky). Now the environment stays a probe-shaped texture at intensity 0 (the last probe when it has the size of the next one,
   else a texture of zeros: cityEnvBlank) and the glow stays in the scene at intensity 0: the same programs as the frame's, the same
   picture as before (0 × the map, 0 × the light; tools/tests/perf/ville.sh probe reads the six faces back both ways: 5 or 6 values
   of 294 912 differ, by the last bit of a half float).
   `done`: a promise kept by the job, resolved when the new probe is the scene's environment (or the job gave way). */
let cityEnvJob = null, cityEnvZero = null;
function cityEnvSize() { return fx.quality === 'ultra' ? 512 : 128; }
function cityEnvFits(t, size) { return !!t && t.mapping === THREE.CubeUVReflectionMapping && !!t.image && t.image.height === 4 * size; }      // what a program's key keeps of an environment: its mapping and its height (PMREM of a cube of `size`: 4 × size)
function cityEnvBlank(size) {
  if (cityEnvZero && cityEnvZero.size === size) return cityEnvZero.rt.texture;
  cityEnvBlankFree();
  const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), cur = renderer.getRenderTarget(), cf = renderer.getActiveCubeFace(), cm = renderer.getActiveMipmapLevel(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 1); for (let f = 0; f < 6; f++) { renderer.setRenderTarget(cube, f, 0); renderer.clear(); }
  renderer.setRenderTarget(cur, cf, cm); renderer.setClearColor(col, al);
  const rt = pmrem.fromCubemap(cube.texture); cube.dispose(); cityEnvZero = { size, rt };
  return rt.texture;
}
function cityEnvBlankFree() { if (!cityEnvZero) return; if (scene.environment === cityEnvZero.rt.texture) return; cityEnvZero.rt.dispose(); cityEnvZero = null; }
/* one face of the probe into `rt` (also called by the tests, with a target of their own) */
function cityEnvFace(rt, cam, face, size, mips) {
  if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
  const hide = [world.gateGroup, drone.group, dog.root, ...(scan.mesh ? [scan.mesh] : [])], was = hide.map((o) => o.visible), envWas = scene.environment, envI = scene.environmentIntensity; hide.forEach((o) => { o.visible = false; });
  const gl = drone.glow, glP = gl && gl.parent, glAt = glP ? glP.children.indexOf(gl) : -1, glI = gl ? gl.intensity : 0, glV = gl ? gl.visible && (!drone.group || drone.group.visible) : false;      // the craft's glow: counted as in the frame, lighting nothing
  if (glP && glV) { scene.add(gl); gl.intensity = 0; }                        // (a glow switched off, the ghost craft of a replay, is not counted in the frame either: left hidden with the craft)
  const cur = renderer.getRenderTarget(), cf = renderer.getActiveCubeFace(), cm = renderer.getActiveMipmapLevel(), xr = renderer.xr.enabled, gm = rt.texture.generateMipmaps;
  renderer.xr.enabled = false; rt.texture.generateMipmaps = mips ? gm : false; scene.environment = cityEnvFits(envWas, size) ? envWas : cityEnvBlank(size); scene.environmentIntensity = 0;
  try { renderer.setRenderTarget(rt, face, 0); renderer.render(scene, cam.children[face]); }
  finally {
    rt.texture.generateMipmaps = gm; renderer.setRenderTarget(cur, cf, cm); renderer.xr.enabled = xr; scene.environment = envWas; scene.environmentIntensity = envI; hide.forEach((o, i) => { o.visible = was[i]; });
    if (glP && glV) { glP.add(gl); const k = glP.children.indexOf(gl); if (k !== glAt && glAt >= 0) { glP.children.splice(k, 1); glP.children.splice(glAt, 0, gl); } gl.intensity = glI; }
  }
}
function captureCityEnv(at) {
  if (cityEnvJob) { const o = cityEnvJob; cityEnvJob = null; o.rt.dispose(); o.end(); }
  const size = cityEnvSize(), rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.1, 6000, rt);
  if (at) cam.position.copy(at); else { cam.position.copy(world.spawn.pos); cam.position.y += 3; }
  cam.updateMatrixWorld(); const J = cityEnvJob = { rt, cam, face: 0, key: city.key, size, t: performance.now(), end: null, done: null };
  J.done = new Promise((ok) => { J.end = ok; });
  const step = () => {
    if (cityEnvJob !== J) return;
    if (!city.built || !world.city || city.key !== J.key) { rt.dispose(); cityEnvJob = null; J.end(); cityEnvBlankFree(); return; }
    J.t = performance.now();
    if (J.face < 6) { cityEnvFace(rt, cam, J.face, size, J.face === 5); J.face++; requestAnimationFrame(step); return; }
    rt.texture.needsPMREMUpdate = true;
    const env = pmrem.fromCubemap(rt.texture); rt.dispose(); if (city.env) city.env.dispose(); city.env = env; cityEnvJob = null;
    scene.environment = env.texture; cityEnvBlankFree(); J.end();
  };
  requestAnimationFrame(step);
}
/* The probe under way, awaited (enterCity): resolved when it is the scene's environment, or when no face has been drawn for `stall` ms
   (frames that stop without the page being hidden; a hidden tab is citySeen's business: the level must open all the same, the probe
   then ends when frames come again). */
function cityEnvWait(stall = 1500) {
  const J = cityEnvJob; if (!J) return Promise.resolve();
  return new Promise((ok) => { let over = false; const end = () => { if (!over) { over = true; clearInterval(iv); ok(); } };
    const iv = setInterval(() => { if (cityEnvJob !== J || performance.now() - J.t > stall) end(); }, 100); J.done.then(end); });
}
/* `first`: the district of the level to open on when it is not the first one (the start asked for lies there): only its pack is fetched,
   the first district follows like any neighbour, when the craft comes near it or the level's own start or course is wanted */
function cityTop(D) { if (D.top !== undefined) return D.top; let zmax = 0; for (let i = 0; i < D.dsm.length; i += 7) if (D.dsm[i] > zmax) zmax = D.dsm[i]; return Math.max(25, (D.head.zmin - D.head.alt0 + zmax / 100) / D.head.S + 8); }
async function enterCity(which = 'marseille', first = 0) {
  districtsLeave(); const d1 = first > 0 && DISTRICTS[which] && DISTRICTS[which][first] ? DISTRICTS[which][first] : null; let D = await loadCityData(d1 ? d1.id : which);
  if (city.key !== D.head.id + ':S' + D.head.S && !D.dsm) { if (city.built) disposeCity(); if (city.data === D) city.data = null; cityPackFree(D); D = await loadCityData(d1 ? d1.id : which); }      // to be built again, and its grids went with its first build: fetched anew
  if (world.isScan) leaveScan();
  clearWorld(); recClear(); world.group.visible = false; world.isScan = false; world.city = true; world.name = D.head.name;
  if (city.key !== D.head.id + ':S' + D.head.S) await buildCityAsync(D);
  city.off.set(d1 ? d1.off[0] : 0, 0, d1 ? d1.off[1] : 0); city.group.position.copy(city.off); world.cityId = which;
  const C = city.col, lim = C.hg - 1.5, top = cityTop(D);                     // a hill with a basilica on it needs a higher ceiling
  const bx = D.head.box, x0 = bx ? Math.max(-lim, bx[0] + 1.5) : -lim, z0 = bx ? Math.max(-lim, bx[1] + 1.5) : -lim, x1 = bx ? Math.min(lim, bx[2] - 1.5) : lim, z1 = bx ? Math.min(lim, bx[3] - 1.5) : lim;   // the playable rectangle: where the square holds real data
  const annRaw = D.head.boxes || (D.head.box2 ? [D.head.box2] : []);
  const ann = D.head.id === 'global' ? annRaw.map((b) => (b[0] <= -400 && b[2] <= -299 && b[1] > -100 ? [b[0], -C.hg, b[2], b[3]] : b)) : annRaw;
  const east = ann.filter((b) => b[0] >= bx[2] - 1), west = ann.filter((b) => b[2] <= bx[0] + 1);   // annexes of real data against the east edge (Palais Longchamp) or the west one (MUCEM): walls close the corners left out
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
  setShadowBox(cityShadowBox());
  const builtC = cityCoursesFor(which, D.head, C, city.off.x, city.off.z, !d1);
  world.courses = builtC.courses; world.courseSpawns = builtC.spawns;
  const list = isCar() ? world.courses.ground : world.courses.air, sp0 = isCar() ? builtC.spawns.ground : builtC.spawns.air;
  world.spawn.pos.copy(sp0.pos); world.spawn.yaw = sp0.yaw; world.bed.copy(world.spawn.pos);
  setGates(list);
  amb.envAt = null; amb.id = rollAmbiance(); amb.played = false; applyAmbiance();                                       // the hour and the weather: sun, sky, haze, reflections
  districtsEnter(which, d1 ? first : 0); departHome();
  /* What follows only makes the menu's first frames lighter, and all of it waits for frames or timers, which a hidden tab does not get
     (no frames at all, timers once a second, later once a minute): each wait ends the moment the page is hidden (citySeen), and none is
     begun in a hidden page. What was not done is done as it always was, by each module's own update and at first sight. */
  if (typeof transPrebuild === 'function') await citySeen(() => transPrebuild());      // trams, buses and lamps built behind the loading screen (27-tram.js, 29-lampes.js, 30-bus.js), when those modules offer it
  if (typeof viePrebuild === 'function') await citySeen(() => viePrebuild());          // the same for the walkers and the boats (43-vie.js)
  if (typeof realismeWarm === 'function') realismeWarm();                              // pre-compile downwash particle shader off-scene (72-realisme.js)
  /* Shaders before the menu. The probe asked for by applyAmbiance above is awaited (seven frames behind the loading screen), then whatever
     the frames drawn meanwhile did not compile is compiled in the background (compileAsync), with the environment the frames will have.
     It used to be one synchronous compile here, with the studio's environment still in place (another height: another key): every program
     was compiled for nothing, then again in the menu, at the probe's first face and when the probe arrived (1.5 to 2 s of long tasks).
     Behind the loading screen the environment is at once a texture of zeros of the probe's size, so the frames drawn while the probe is
     made compile the final programs too. Software renderer, or no compileAsync: as before. */
  if (IS_SOFTWARE_GL || document.hidden) return;
  if (!renderer.compileAsync) { try { fxCompile(scene, null, false); } catch { /* ignore */ } return; }
  const envWas = scene.environment; let blank = null;
  if (cityEnvJob && loadUi.on && !cityEnvFits(envWas, cityEnvJob.size)) scene.environment = blank = cityEnvBlank(cityEnvJob.size);
  await citySeen(() => cityEnvWait());
  if (blank && scene.environment === blank) { scene.environment = envWas; cityEnvBlankFree(); }      // the probe did not come (no frames: a hidden tab): the menu opens as it always did, with the environment it had, until the probe is done
  await citySeen(() => Promise.race([fxCompile(scene, null, true), new Promise((ok) => setTimeout(ok, 4000))]));      // (a failed compile: compiled on first sight then)
}
/* what `make` starts, awaited while the page is seen: resolved when it ends (or fails), or at once when the page is or becomes hidden */
function citySeen(make) {
  if (document.hidden) return Promise.resolve();
  return new Promise((ok) => {
    const end = () => { document.removeEventListener('visibilitychange', on); ok(); }, on = () => { if (document.hidden) end(); };
    document.addEventListener('visibilitychange', on);
    let p; try { p = Promise.resolve(make()); } catch (e) { p = Promise.reject(e); }
    p.then(end, (e) => { console.error(e); end(); });
  });
}
/* which tiles of trees, cars and lamp posts are drawn, from where the camera is: checked five times a second, for the city and for every neighbour on show */
const tierClock = { t: 0 };
function updateTiers(dt) {
  if (!world.city || !city.col || (tierClock.t -= dt) > 0) return; tierClock.t = 0.2;
  const S = city.col.S / cityRange(), cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;      // with « Ultra » every distance counts for half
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
