/* ------------------------------------------------------------------ post-processing: the "camera" of the game
   Ambient occlusion and bloom in linear light, then tone mapping, then a lens pass:
   barrel distortion, chromatic aberration, speed blur, vignette, grade and sensor grain. */
const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, uK: { value: 0 }, uCA: { value: 0.001 }, uVig: { value: 0.3 }, uGrain: { value: 0.03 }, uTime: { value: 0 },
    uBlur: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 }, uLetter: { value: 0 }, uDanger: { value: 0 }, uFade: { value: 0 },
    uHi: { value: new THREE.Vector3(1.04, 1.0, 0.95) }, uLo: { value: new THREE.Vector3(-0.012, 0.002, 0.026) }, uSat: { value: 1 }, uCon: { value: 0.14 },
    uSunPos: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }, uRainLens: { value: 0 },
    uVtxMode: { value: 0 }, uVtxLoss: { value: 0 }, uNdBlur: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `precision highp float;
    uniform sampler2D tDiffuse; uniform float uK, uCA, uVig, uGrain, uTime, uBlur, uSpeed, uAspect, uLetter, uDanger, uFade, uSat, uCon;
    uniform float uSunVis, uRainLens, uVtxMode, uVtxLoss; uniform vec2 uSunPos, uNdBlur; uniform vec3 uHi, uLo; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 lens(vec2 uv, float k){ vec2 c = uv - 0.5; c.x *= uAspect; float r2 = dot(c, c), rm = 0.25 * uAspect * uAspect + 0.25; c *= (1.0 + k * r2) / (1.0 + k * rm); c.x /= uAspect; return c + 0.5; }
    // Procedural rain/spray droplet refraction cell (zero extra textures)
    vec3 lensDrops(vec2 uv, float t, float scale) {
      vec2 g = uv * vec2(uAspect, 1.0) * scale;
      float colId = floor(g.x);
      float sp = 0.45 + 0.55 * hash(vec2(colId, scale));
      g.y += t * sp;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float rnd = hash(id + scale * 13.7);
      if (rnd < 0.46) return vec3(0.0);
      float ox = (hash(id + 4.1) - 0.5) * 0.44 + sin(t * 2.2 + rnd * 19.0) * 0.04;
      float oy = (hash(id + 9.3) - 0.5) * 0.34;
      vec2 dp = f - vec2(ox, oy);
      dp.y *= 0.72;
      float r = 0.13 + 0.14 * fract(rnd * 7.3);
      float d = length(dp);
      float m = smoothstep(r, r * 0.18, d);
      return vec3(dp * m * 0.095, m);
    }
    void main(){
      vec2 uvIn = vUv;
      float dropSpec = 0.0;
      if (uRainLens > 0.01) {
        vec3 d1 = lensDrops(uvIn, uTime * 0.55, 7.0);
        vec3 d2 = lensDrops(uvIn + vec2(0.37, 0.19), uTime * 0.32, 14.0);
        vec2 off = (d1.xy + d2.xy * 0.55) * uRainLens;
        uvIn = clamp(uvIn - off, 0.001, 0.999);
        dropSpec = clamp((d1.z + d2.z * 0.6) * uRainLens, 0.0, 1.0);
      }
      vec2 c = uvIn - 0.5; vec2 ca = c * vec2(uAspect, 1.0); float r2 = dot(ca, ca) / (0.25 * uAspect * uAspect + 0.25);
      // Physical VTX link UV artifacts: Digital O3 edge macroblocking (mode 1) or Analog 5.8 GHz sync tear (mode 2)
      if (uVtxMode > 1.5 && uVtxLoss > 0.04) {
        float row = floor(uvIn.y * 140.0);
        float rollBand = smoothstep(0.86, 1.0, sin(uvIn.y * 9.0 - uTime * 5.5) * 0.5 + 0.5);
        float tear = (hash(vec2(row, floor(uTime * 30.0))) - 0.5) * (0.018 + 0.065 * rollBand) * uVtxLoss * uVtxLoss;
        uvIn.x = fract(uvIn.x + tear);
      } else if (uVtxMode > 0.5 && uVtxMode < 1.5 && uVtxLoss > 0.08) {
        float edge = smoothstep(max(0.05, 0.85 - uVtxLoss * 0.82), 1.05, r2);
        if (edge > 0.02) {
          float cells = mix(110.0, 26.0, clamp(edge * uVtxLoss, 0.0, 1.0));
          vec2 blk = (floor(uvIn * vec2(cells * uAspect, cells)) + 0.5) / vec2(cells * uAspect, cells);
          uvIn = mix(uvIn, blk, smoothstep(0.15, 0.75, edge * uVtxLoss));
        }
      }
      vec3 col = vec3(0.0);
      if (uBlur < 0.001 && uCA < 0.0005) {
        col = texture2D(tDiffuse, lens(uvIn, uK)).rgb;
      } else {
        // Fast 3-tap radial speed blur + 1-pass chromatic fringe (5 texture fetches instead of 15)
        vec2 o = c * uCA * (0.45 + r2 * 3.8);
        vec2 uv0 = lens(uvIn, uK);
        vec2 uv1 = lens(0.5 + c * (1.0 - uBlur * 0.5 * r2), uK);
        vec2 uv2 = lens(0.5 + c * (1.0 - uBlur * r2), uK);
        vec3 base = vec3(
          texture2D(tDiffuse, lens(uvIn + o, uK)).r,
          texture2D(tDiffuse, uv0).g,
          texture2D(tDiffuse, lens(uvIn - o, uK)).b
        );
        if (uBlur >= 0.001) {
          col = base * 0.52 + texture2D(tDiffuse, uv1).rgb * 0.30 + texture2D(tDiffuse, uv2).rgb * 0.18;
        } else {
          col = base;
        }
      }
      // GoPro ND-filter directional angular motion blur (4 symmetric taps, skipped when off/still)
      if (dot(uNdBlur, uNdBlur) > 1e-6) {
        vec3 mb = col * 0.34;
        mb += texture2D(tDiffuse, lens(clamp(uvIn + uNdBlur * 0.45, 0.001, 0.999), uK)).rgb * 0.20;
        mb += texture2D(tDiffuse, lens(clamp(uvIn - uNdBlur * 0.45, 0.001, 0.999), uK)).rgb * 0.20;
        mb += texture2D(tDiffuse, lens(clamp(uvIn + uNdBlur, 0.001, 0.999), uK)).rgb * 0.13;
        mb += texture2D(tDiffuse, lens(clamp(uvIn - uNdBlur, 0.001, 0.999), uK)).rgb * 0.13;
        col = mb;
      }
      if (dropSpec > 0.01) col += vec3(0.06, 0.075, 0.09) * dropSpec;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * uHi, smoothstep(0.45, 1.0, l));                                // the grade of the hour: highlights,
      col += uLo * (1.0 - smoothstep(0.0, 0.55, l));                                      // shadows,
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSat);                 // saturation
      col = mix(col, col * col * (3.0 - 2.0 * col), uCon);                                // and a little contrast
      // Optical sun veiling glare & subtle spherical lens ghosts (zero extra texture fetches)
      if (uSunVis > 0.01) {
        vec2 ds = (vUv - uSunPos) * vec2(uAspect, 1.0);
        float sd = length(ds);
        float veil = exp(-sd * 3.1) * 0.26 + exp(-sd * 11.0) * 0.22;
        float streak = exp(-abs(ds.y) * 28.0) * exp(-abs(ds.x) * 2.2) * 0.11;
        vec2 axis = vec2(0.5) - uSunPos;
        vec2 g1p = vec2(0.5) + axis * 0.55, g2p = vec2(0.5) + axis * 1.15;
        float g1 = smoothstep(0.11, 0.0, length((vUv - g1p) * vec2(uAspect, 1.0))) * 0.085;
        float g2 = smoothstep(0.065, 0.0, length((vUv - g2p) * vec2(uAspect, 1.0))) * 0.07;
        col += (vec3(1.0, 0.88, 0.68) * (veil + streak) + vec3(0.65, 0.85, 1.0) * g1 + vec3(1.0, 0.72, 0.45) * g2) * uSunVis;
      }
      // Kinetic peripheral speed streaks at high velocity (zero extra texture fetches)
      if (uSpeed > 0.02) {
        float ang = atan(ca.y, ca.x);
        float s1 = pow(max(0.0, sin(ang * 26.0 + floor(uTime * 18.0) * 1.7)), 14.0);
        float s2 = pow(max(0.0, sin(ang * 41.0 - floor(uTime * 24.0) * 2.3)), 18.0);
        float edge = smoothstep(0.42, 1.08, r2);
        col += vec3(1.0, 0.94, 0.86) * (s1 * 0.65 + s2 * 0.45) * edge * uSpeed * 0.14;
      }
      // Analog 5.8 GHz RF static snow, multipath streaks & chroma fade
      if (uVtxMode > 1.5 && uVtxLoss > 0.02) {
        float nSnow = hash(vec2(floor(vUv.x * 380.0), floor(vUv.y * 220.0)) + fract(uTime * 19.3) * 97.0);
        float streakRow = hash(vec2(floor(vUv.y * 160.0), floor(uTime * 28.0)));
        float whiteHit = step(1.0 - uVtxLoss * 0.48, nSnow) * (0.35 + 0.65 * step(0.55, streakRow));
        float gray = dot(col, vec3(0.3, 0.59, 0.11));
        col = mix(col, vec3(gray), clamp(uVtxLoss * 0.72, 0.0, 0.82));
        col = mix(col, vec3(0.86, 0.89, 0.92), clamp(whiteHit * uVtxLoss * 0.92, 0.0, 0.88));
        float hum = sin(vUv.y * 320.0 + uTime * 34.0) * 0.045 * uVtxLoss;
        col *= 1.0 - hum;
      }
      col *= 1.0 - uVig * smoothstep(0.22, 1.2, r2);
      col = mix(col, col * vec3(1.2, 0.55, 0.45) + vec3(0.1, 0.0, 0.0), uDanger * smoothstep(0.25, 1.0, r2));
      col += (hash(vUv * vec2(1733.0, 977.0) + fract(uTime) * vec2(37.0, 91.0)) - 0.5) * uGrain * (1.0 - 0.55 * l);
      col *= step(abs(c.y), 0.5 - uLetter) * uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
const fx = { composer: null, render: null, gtao: null, bloom: null, out: null, lens: null, quality: 'high', auto: true, drs: 1, acc: 0, frames: 0, k: 0, blur: 0, speed: 0, letter: 0.09, danger: 0, fade: 0 };
/* « ultra » exists only in the desktop build (DESKTOP, 01-core.js): native resolution up to 2×, 4× MSAA, ambient occlusion over the city too,
   and, read elsewhere through fx.quality, a wider and finer sun shadow (cityShadowBox), twice the detail distance (cityRange),
   more full-size façade pages (updateFacadeLod) and a sharper reflection probe (captureCityEnv). */
const QUALITY = { ultra: { dpr: 1.5, samples: 4, ao: true, cityAo: true, shadow: 4096, post: true }, high: { dpr: 1.5, samples: 2, ao: true, shadow: 2048, post: true }, medium: { dpr: 1.2, samples: 0, ao: false, shadow: 1024, post: true }, low: { dpr: 1, samples: 0, ao: false, shadow: 1024, post: false } };
const QUALITY_LABEL = { ultra: 'ultra', high: 'haute', medium: 'moyenne', low: 'basse' };
const _fxSz = new THREE.Vector2();
function initFx() {
  fx.render = new RenderPass(scene, camera);
  if (!IS_SOFTWARE_GL) {
    fx.gtao = new GTAOPass(scene, camera, 256, 256, undefined, { radius: 0.32, distanceExponent: 1.4, thickness: 1.3, scale: 1.15, samples: 12, screenSpaceRadius: false }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    fx.gtao.blendIntensity = 0.95;
    const hidden = [];                                               // light shafts, glass and the like must not cast occlusion
    /* the list of what casts no occlusion is gathered once a second, not by a walk of the whole scene each frame (some 4 ms in « Ultra ») */
    const noAo = []; let noAoT = -1e9;
    fx.gtao._overrideVisibility = function () { const t = performance.now();
      if (t - noAoT > 1000) { noAoT = t; noAo.length = 0; this.scene.traverse((o) => { if (o.isPoints || o.isLine || o.userData.noAO || (o.material && (o.material.transparent || o.material.depthWrite === false))) noAo.push(o); }); }
      for (const o of noAo) if (o.visible) { o.visible = false; hidden.push(o); } };
    /* « Ultra » over a city: the occlusion is worked out at half the frame's size, and laid on it smoothed */
    const gtaoSize = fx.gtao.setSize; fx.gtao.setSize = function (w, h) { const k = world.city ? 0.5 : 1; this._full = [w, h]; return gtaoSize.call(this, Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); };
    fx.gtao._restoreVisibility = function () { for (const o of hidden) o.visible = true; hidden.length = 0; };
    /* the occlusion is multiplied straight onto the frame (no copy, no swap): the frame keeps its own depth for the haze that follows (AtmoPass) */
    const gtaoRender = fx.gtao.render; fx.gtao.needsSwap = false;
    fx.gtao.render = function (r, writeBuffer, readBuffer) { const o = this.output; this.output = GTAOPass.OUTPUT.Off; try { gtaoRender.call(this, r, writeBuffer, readBuffer); } finally { this.output = o; }
      this.blendMaterial.uniforms.intensity.value = this.blendIntensity; this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture; this._renderPass(r, this.blendMaterial, readBuffer); };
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
  const targetSh = IS_SOFTWARE_GL ? 1024 : Math.min(renderer.capabilities.maxTextureSize, renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE) || 4096, q === 'high' && !world.city ? 4096 : q === 'ultra' && !world.city ? 4096 : Q.shadow);
  if (sh.mapSize.x !== targetSh) { sh.mapSize.set(targetSh, targetSh); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  if (fx.composer) { fx.composer.dispose(); fx.composer = null; }
  if (Q.post && !IS_SOFTWARE_GL) {
    const sz = renderer.getDrawingBufferSize(_fxSz);
    fx.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.max(2, sz.x), Math.max(2, sz.y), { type: THREE.HalfFloatType, samples: Q.samples, ...(settings.weather ? { depthTexture: new THREE.DepthTexture(Math.max(2, sz.x), Math.max(2, sz.y)) } : {}) }));
    const passes = [fx.render];
    if (fx.gtao && Q.ao && (!world.city || Q.cityAo) && !world.isScan) passes.push(fx.gtao);      // occlusion before the haze: the haze must not be darkened by it
    passes.push(amb.pass, fx.bloom, fx.out, fx.lens);
    for (const p of passes) fx.composer.addPass(p);
  }
  if (world.city && typeof cityShadowBox === 'function') { setShadowBox(cityShadowBox()); cityRangeApply(); }
  syncFx(); resize(); fx.acc = 0; fx.frames = 0; if (amb.on && world.city) applyAmbiance(false);
  qualityUi();
}
/* the buttons « Qualité d'image » of the settings: Auto (it says which level it chose), Ultra (desktop build only), Haute, Moyenne, Basse */
function qualityUi() {
  const cur = fx.auto ? 'auto' : fx.quality;
  for (const k of ['auto', 'ultra', 'high', 'medium', 'low']) { const b = $('q-' + k); if (b) b.setAttribute('aria-pressed', String(k === cur)); }
  const a = $('q-auto'); if (a && a.lastElementChild) a.lastElementChild.textContent = fx.auto ? `Ici : ${QUALITY_LABEL[fx.quality]}` : "S'adapte à l'appareil";
}
function setQualityChoice(nx) {
  fx.trial = null; fx.hold = false; fx.drs = 1; store.set('drone-bureau-qualite', nx);
  if (nx === 'auto') setQuality(qualityAuto(), false); else setQuality(nx, true);
  toast(`Qualité d'image : ${nx === 'auto' ? 'automatique (' + QUALITY_LABEL[fx.quality] + ')' : QUALITY_LABEL[nx]}`);
}
function syncFx() { const Q = QUALITY[fx.quality];
  if (fx.gtao) { fx.gtao.enabled = !IS_SOFTWARE_GL && Q.ao && !world.isScan && (!world.city || !!Q.cityAo);
    const r = world.city ? 0.7 : 0.32; if (fx.gtao._aoR !== r) { fx.gtao._aoR = r; fx.gtao.updateGtaoMaterial({ radius: r, thickness: world.city ? 2.4 : 1.3 }); } }      // over a city a unit is four metres: contact shadows of streets and courtyards, not of a desk
  fx.bloom.strength = world.isScan && !world.city ? 0.16 : world.city ? AMBIANCES[amb.id].bloom * (world.isScan ? 0.7 : 1) : 0.26;
  if (typeof amb !== 'undefined' && amb.uni && amb.uni.uFoam) amb.uni.uFoam.value = (LITE || fx.quality === 'low' || fx.quality === 'medium') ? 0 : 1; }   // the shoreline foam: « haute » and « ultra » only (+0.3 ms of GPU on an M1 Pro)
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
/* « Ultra » is never the first choice: on the desktop build the automatic choice is « haute », and it moves up to « ultra » after a test in
   flight (watchFrameRate: a full frame rate at « haute », then forty-five frames in « ultra » kept only at 55 images a second or more);
   the verdict is kept on the device (tarpin-ultra-essai). */
function qualityAuto() { return DESKTOP && !IS_SOFTWARE_GL && store.get('tarpin-ultra-essai') === 'oui' ? 'ultra' : LITE ? 'low' : window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high'; }
function cycleQuality() { const order = DESKTOP ? ['auto', 'ultra', 'high', 'medium', 'low'] : ['auto', 'high', 'medium', 'low']; setQualityChoice(order[(order.indexOf(fx.auto ? 'auto' : fx.quality) + 1) % order.length]); }
/* Smooth Dynamic Resolution Scaling during flight: keeps frame rate silky without mid-race pipeline rebuild stalls. */
function watchFrameRate(rawDt) {
  if (!fx.auto || IS_SOFTWARE_GL || rawDt > 0.25 || document.visibilityState !== 'visible' || game.state !== 'play') return;
  fx.acc += rawDt; fx.frames++;
  if (fx.trial === 'ultra') {                                              // the test of « Ultra »: forty-five frames
    if (fx.frames < 45) return; const ok = fx.acc / fx.frames <= 1 / 55; fx.acc = 0; fx.frames = 0; fx.trial = null;
    store.set('tarpin-ultra-essai', ok ? 'oui' : 'non'); if (!ok) { fx.hold = true; setQuality('high', false); } return;
  }
  if (fx.frames < 90 && fx.acc < 2.5) return;
  const avg = fx.acc / fx.frames; fx.acc = 0; fx.frames = 0;
  if (DESKTOP && world.city && fx.quality === 'high' && fx.drs >= 1 && !fx.hold && avg < 1 / 58 && !store.get('tarpin-ultra-essai')) { fx.trial = 'ultra'; setQuality('ultra', false); return; }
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
    setQuality(fx.quality === 'ultra' ? 'high' : fx.quality === 'high' ? 'medium' : 'low', false);
    toast('Résolution adaptée pour garder un vol fluide');
  }
}
function renderFrame(dt, now) {
  const u = fx.lens.uniforms, live = game.state === 'play' || (game.state === 'replay' && rp.pilot);
  const fpv = live && (game.state === 'replay' ? rp.onboard : viewOf() === 'fpv') && drone.state !== 'held';
  const sp = drone.vel.length(), pursuit = live && isCar() && !fpv;
  const fastRatio = (fpv || pursuit) && drone.state === 'fly' ? clamp(isCar() ? (sp - 2.2 * carK()) / (3.8 * carK()) + (drone.turbo ? 0.45 : 0) : (sp - 2.5) / 5.5, 0, 1.2) : 0;
  fx.k = damp(fx.k, fpv || (game.state === 'replay' && rp.onboard) ? 0.24 : pursuit ? 0.11 : live ? 0.06 : 0.03, 6, dt);
  fx.blur = damp(fx.blur, fastRatio * (isCar() ? 0.045 : 0.068), 5, dt);
  fx.speed = damp(fx.speed, fastRatio, 6, dt);
  fx.letter = clip15.x ? 0 : damp(fx.letter, live ? 0 : 0.085, 4, dt);      // no film bars in a « Clip 15 s » (70-clip.js): an upright feed has no room for them
  fx.danger = damp(fx.danger, live && (dog.state === 'crouch' || dog.state === 'jump') ? 1 : live && dog.state === 'chase' ? 0.3 + 0.2 * Math.sin(now * 0.008) : 0, 8, dt);
  fx.fade = Math.min(1, fx.fade + dt * 0.9);
  u.uK.value = fx.k; u.uBlur.value = reduceMotion ? 0 : fx.blur; u.uSpeed.value = reduceMotion ? 0 : fx.speed;
  u.uCA.value = reduceMotion ? 0.0005 : 0.0009 + fx.speed * 0.0022;
  u.uLetter.value = fx.letter; u.uDanger.value = fx.danger; u.uFade.value = fx.fade; u.uTime.value = now * 0.001;
  u.uGrain.value = fpv ? 0.034 : 0.024; u.uVig.value = (fpv ? 0.34 : 0.24) + fx.speed * 0.12;
  if (typeof acroLens === 'function') acroLens(u, fpv);                                          // acro: its own lens and picture (45-acro.js)
  if (typeof realismeLens === 'function') realismeLens(u, fpv);                                  // VTX link, rain/spray drops, sun flare, ND blur (72-realisme.js)
  if (fx.composer) fx.composer.render(dt); else renderer.render(scene, camera);
}
/* Compile the shaders of `obj` as the frame will draw them. A program's key holds the output colour space and tone mapping, which three
   takes from the render target in use: compiled with none (the screen: sRGB, ACES), as `renderer.compile` did, every program was the wrong
   variant when the frame draws into the composer's target (linear, no tone mapping), and each was compiled again the first time its object
   came into view: 7 programs and 100 geometries in one frame of 113 to 1 260 ms over Borély when the camera first turned north. */
function fxCompile(obj, target, async) {
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(fx.composer ? fx.composer.readBuffer : null);
  try { return async ? renderer.compileAsync(obj, camera, target) : renderer.compile(obj, camera, target); }
  finally { renderer.setRenderTarget(prev); }
}
