/* ---- The aerial photograph re-lit by day (4 December 2026; the owner: « rendre la ville plus réaliste encore »).
   Roofs, ground and far relief of a district wear the aerial photograph as their albedo (`map: D.ortho`, `D.ctxOrtho`). That
   photograph already holds the sun of the day it was flown, and the game then lights it a second time (sun 4.8, hemisphere 0.84,
   exposure 1.22): by day roofs came out pale pink-white and the ground milky (stills at 30 m: mean luma 146–182 of 255 on the lower
   half of the frame, against 108 for the photograph itself). Here the photograph is read as a picture already lit and turned back
   into an albedo: a gain under one, a soft knee on what is nearly white, a little gamma for the shadows, a touch of saturation, and
   where the photograph is warm (tile) a push towards terracotta; zinc, gravel and concrete stay neutral. The sea of the photograph
   and the harbour's water are left as they are (the open sea's disc was matched to them), the procedural asphalt and paving get a
   factor of their own.
   Only the districts of Marseille global (TEINTE.levels); the rock districts of the calanques (NATURE.rock) already tint their
   ground and far relief and only get the roofs. Everything is a uniform shared by every material (teinte.uni): tuned live from
   window.__game.teinte, no #define, no needsUpdate. `?teinte=0` (read once, here) leaves the materials as they were.
   No texture read, no draw call: a few dozen arithmetic operations a pixel. One program variant more per material ('-teinte'). */
const TEINTE = {
  on: (() => { try { return new URLSearchParams(location.search).get('teinte') !== '0'; } catch { return true; } })(),
  levels: /^global/,
  gain: 0.42,          // the photograph's linear value × gain = albedo
  knee: 0.20,          // albedo over which highlights are folded down (soft: never above knee + span)
  span: 0.10,
  gamma: 1.22,         // > 1 deepens what is darker than the pivot (0.18 of the photograph), leaves what is brighter
  sat: 1.14,
  warm: 0.80,          // how far a warm (tile) pixel goes towards TERRA at its own luminance
  terra: [1.90, 0.77, 0.42],      // terracotta, as multipliers of the luminance (their weighted sum is 1)
  grain: 0.55,         // canal tiles: ridges, tile-to-tile and weathering, where the photograph is warm
  asphalt: 0.80, paving: 0.48,    // the procedural layers of the streets (the paving came out near white: 227/218/206)
  night: 0.5,          // how much of the ground's and far relief's correction is given back at night (0: kept; 1: none at night). At 0 the Vieux-Port's lower half was 18 % darker by night (60.6 → 49.6); roofs keep the whole correction
  by: {},              // a factor on the gain per district id, if one photograph needs its own (none so far)
  // the day's haze over Marseille global (teinteAmbiance): factors on the preset's density, low layer and sun scatter, and contrast added to its grade
  amb: { jour: { dens: 0.72, low: 0.35, scatter: 0.75, con: 0.08 }, mistral: { dens: 1, low: 1, scatter: 1, con: 0.03 } },
};
const teinte = { warned: {}, n: { roof: 0, ground: 0, far: 0 }, uni: {
  uTeinteA: { value: new THREE.Vector4(TEINTE.gain, TEINTE.knee, TEINTE.span, TEINTE.gamma) },
  uTeinteB: { value: new THREE.Vector4(TEINTE.sat, TEINTE.warm, TEINTE.grain, 1) },                   // w: 1 on, 0 off (live A/B)
  uTeinteC: { value: new THREE.Vector4(TEINTE.asphalt, TEINTE.paving, TEINTE.night, 0) },
  uTeinteT: { value: new THREE.Vector3(...TEINTE.terra) } } };
/* TEINTE's numbers into the uniforms, after a change by hand (window.__game.teinte.set({ gain: 0.5 })). */
function teinteSet(o) {
  if (o) Object.assign(TEINTE, o); const U = teinte.uni;
  U.uTeinteA.value.set(TEINTE.gain, TEINTE.knee, TEINTE.span, TEINTE.gamma); U.uTeinteB.value.set(TEINTE.sat, TEINTE.warm, TEINTE.grain, U.uTeinteB.value.w); U.uTeinteC.value.set(TEINTE.asphalt, TEINTE.paving, TEINTE.night, 0); U.uTeinteT.value.fromArray(TEINTE.terra);
  return TEINTE;
}
teinte.set = teinteSet; teinte.live = (v) => { teinte.uni.uTeinteB.value.w = v ? 1 : 0; if (amb.on) applyAmbiance(false); };       // live A/B for the tests (the haze follows)
const TEINTE_GLSL = `
uniform vec4 uTeinteA, uTeinteB, uTeinteC; uniform vec3 uTeinteT; uniform float uTeinteK, uTeinteN;
/* how warm the photograph is at a pixel: red over green over blue (tile, ochre render, bare earth), not grey, zinc or foliage */
float teinteWarm(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return smoothstep(0.012, 0.075, c.r - max(c.g, c.b)) * smoothstep(0.0, 0.03, c.g - c.b + 0.012) * smoothstep(0.02, 0.08, l); }
/* the photograph (linear, already lit by its own sun) as an albedo */
vec3 teinteAlbedo(vec3 c, float warm) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) + 1e-4;
  float a = l * uTeinteA.x * uTeinteK * pow(min(l / 0.18, 1.0), uTeinteA.w - 1.0);            // gain, and the shadows a little deeper
  float over = max(a - uTeinteA.y, 0.0); a = min(a, uTeinteA.y) + uTeinteA.z * over / (over + uTeinteA.z);        // soft knee
  vec3 o = c * (a / l); o = max(mix(vec3(a), o, uTeinteB.x), 0.0);                            // saturation round the new luminance
  return mix(o, a * uTeinteT, warm * uTeinteB.y);                                             // tile: towards terracotta, same luminance
}
`;
function teinteFor(Hd) { return TEINTE.on && !!Hd && TEINTE.levels.test(Hd.id || ''); }
/* Chains onto the material's own onBeforeCompile: `edit(fragment)` gives the new fragment shader, or null when its anchor is gone. */
function teinteWrap(mat, Hd, kind, edit) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey, k = { value: TEINTE.by[Hd.id] ?? 1 };
  mat.onBeforeCompile = (sh, r) => {
    if (before) before.call(mat, sh, r);
    const f = edit(sh.fragmentShader);
    if (f == null) { if (!teinte.warned[kind]) { teinte.warned[kind] = true; console.warn('teinte: anchor not found in the ' + kind + ' shader, the photograph is left as it is'); } return; }
    sh.fragmentShader = f.replace('#include <common>', '#include <common>\n' + TEINTE_GLSL);
    Object.assign(sh.uniforms, teinte.uni); sh.uniforms.uTeinteK = k; sh.uniforms.uTeinteN = amb.uni.uNight;
  };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '-teinte';
  mat.userData.teinte = kind; teinte.n[kind]++;
}
const TEINTE_ROOF_AT = 'diffuseColor.rgb = mix(c, c * (0.72 + 0.42 * row), warm * 0.8); }';
const TEINTE_GROUND_AT = 'diffuseColor.rgb *= 1.0 - 0.38 * uWet * (1.0 - gWater); }';
/* Roofs (every district of Marseille global, the rock ones too): after roofTiles' own block, whose `c` is the untouched photograph.
   The grain is arithmetic and fades with the pixel's footprint (fwidth): ridges of the canal tiles (0.2 m), one tile lighter or
   darker than the next (0.2 × 0.4 m), and patches of weathering a few metres wide that are still there from 30 m up. */
function teinteRoof(mat, Hd) {
  if (!teinteFor(Hd)) return;
  teinteWrap(mat, Hd, 'roof', (f) => !f.includes(TEINTE_ROOF_AT) ? null : f.replace(TEINTE_ROOF_AT, TEINTE_ROOF_AT.slice(0, -1) + `
        { float tw = teinteWarm(c); vec3 ta = teinteAlbedo(diffuseColor.rgb, tw);
          vec2 tq = (abs(vWN.x) > abs(vWN.z) ? m.yx : m) * 8.0; float tf = max(fwidth(tq.x), fwidth(tq.y));
          float tr = cos(6.2832 * tq.x) * (1.0 - smoothstep(0.2, 0.6, tf));
          vec2 tc = floor(vec2(tq.x, tq.y * 0.5)); float th = (fract(sin(dot(tc, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (1.0 - smoothstep(0.35, 1.0, tf));
          float tp = sin(tq.x * 0.31 + 1.7 * sin(tq.y * 0.23)) * sin(tq.y * 0.27 + 1.3 * sin(tq.x * 0.19)) * (1.0 - smoothstep(4.0, 12.0, tf));
          ta *= 1.0 + tw * uTeinteB.z * (0.16 * tr + 0.38 * th + 0.22 * tp);
          diffuseColor.rgb = mix(diffuseColor.rgb, ta, uTeinteB.w); } }`));
}
/* Ground: at the end of groundLayers' block, after it has read the untouched photograph for its water, sea and shade. */
function teinteGround(mat, Hd) {
  if (!teinteFor(Hd) || NATURE.rock.has(Hd.id)) return;
  teinteWrap(mat, Hd, 'ground', (f) => !f.includes(TEINTE_GROUND_AT) ? null : f.replace(TEINTE_GROUND_AT, TEINTE_GROUND_AT.slice(0, -1) + `
        { float tSea = smoothstep(0.015, 0.06, photo.b - photo.r) * smoothstep(-0.02, 0.01, photo.g - photo.r) * (1.0 - smoothstep(1.05, 1.3, photo.r + photo.g + photo.b)) * (1.0 - smoothstep(uSeaY, uSeaY + 0.5, vGW.y));
          float tKeep = max(max(gWater, gSea), tSea), tStreet = clamp(lay.r + lay.b * uPave, 0.0, 1.0);
          vec3 tp = photo * photo; vec3 ta = teinteAlbedo(diffuseColor.rgb, teinteWarm(tp) * (1.0 - tStreet) * 0.3);
          ta = mix(ta, diffuseColor.rgb * mix(uTeinteC.y, uTeinteC.x, lay.r / max(lay.r + lay.b * uPave, 1e-3)) * uTeinteK, tStreet);
          diffuseColor.rgb = mix(diffuseColor.rgb, ta, uTeinteB.w * (1.0 - tKeep) * (1.0 - uTeinteC.z * uTeinteN)); } }`));
}
/* Far relief (the 8 km context photograph): the same albedo, so no seam shows where a district's own ground ends. Its sea cells
   are under the sea's disc; what blue is left along the shore is kept as it is. */
function teinteFar(mat, Hd) {
  if (!teinteFor(Hd) || NATURE.rock.has(Hd.id)) return;
  teinteWrap(mat, Hd, 'far', (f) => !f.includes('#include <map_fragment>') ? null : f.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 tc = diffuseColor.rgb, ts = sqrt(max(tc, 0.0));
        float tSea = smoothstep(0.015, 0.06, ts.b - ts.r) * smoothstep(-0.02, 0.01, ts.g - ts.r) * (1.0 - smoothstep(1.05, 1.3, ts.r + ts.g + ts.b));
        diffuseColor.rgb = mix(tc, teinteAlbedo(tc, teinteWarm(tc) * 0.45), uTeinteB.w * (1.0 - tSea) * (1.0 - uTeinteC.z * uTeinteN)); }`));
}
/* The day's haze, Marseille global only (one line at the end of applyAmbiance's uniforms; never per frame). The presets of
   15-ambiance.js are shared with Marseille BB, the small level and the office, and stay as they are: by « Plein jour » their low
   layer of haze (four times the density at street level) whitened everything beyond 300 m, which no albedo can undo. */
function teinteAmbiance(P) {
  const A = TEINTE.on && teinte.uni.uTeinteB.value.w > 0 && TEINTE.levels.test(world.cityId || '') ? TEINTE.amb[amb.id] : null; if (!A || P.plain) return;
  if (amb.pass && amb.usePass) { const u = amb.pass.uniforms; u.uDensity.value *= A.dens; u.uLow.value = P.fog.low * A.low; u.uScatter.value = P.scatter * A.scatter; }
  if (fx.lens) fx.lens.uniforms.uCon.value = P.grade.con + A.con;
}
