/* ------------------------------------------------------------------ post-processing: the "camera" of the game
   Ambient occlusion and bloom in linear light, then tone mapping, then a lens pass:
   barrel distortion, chromatic aberration, speed blur, vignette, grade and sensor grain. */
const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, uK: { value: 0 }, uCA: { value: 0.001 }, uVig: { value: 0.3 }, uGrain: { value: 0.03 }, uTime: { value: 0 },
    uBlur: { value: 0 }, uAspect: { value: 1 }, uLetter: { value: 0 }, uDanger: { value: 0 }, uFade: { value: 0 },
    uHi: { value: new THREE.Vector3(1.04, 1.0, 0.95) }, uLo: { value: new THREE.Vector3(-0.012, 0.002, 0.026) }, uSat: { value: 1 }, uCon: { value: 0.14 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `precision highp float;
    uniform sampler2D tDiffuse; uniform float uK, uCA, uVig, uGrain, uTime, uBlur, uAspect, uLetter, uDanger, uFade, uSat, uCon; uniform vec3 uHi, uLo; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 lens(vec2 uv, float k){ vec2 c = uv - 0.5; c.x *= uAspect; float r2 = dot(c, c), rm = 0.25 * uAspect * uAspect + 0.25; c *= (1.0 + k * r2) / (1.0 + k * rm); c.x /= uAspect; return c + 0.5; }
    void main(){
      vec2 c = vUv - 0.5; vec2 ca = c * vec2(uAspect, 1.0); float r2 = dot(ca, ca) / (0.25 * uAspect * uAspect + 0.25);
      vec3 col = vec3(0.0);
      if (uBlur < 0.001 && uCA < 0.0005) {
        col = texture2D(tDiffuse, lens(vUv, uK)).rgb;
      } else {
        for (int i = 0; i < 5; i++) {
          float s = 1.0 - uBlur * (float(i) / 4.0) * r2; vec2 b = 0.5 + c * s, o = c * uCA * (0.4 + r2 * 4.0);
          col.r += texture2D(tDiffuse, lens(b + o, uK)).r; col.g += texture2D(tDiffuse, lens(b, uK)).g; col.b += texture2D(tDiffuse, lens(b - o, uK)).b;
        }
        col /= 5.0;
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * uHi, smoothstep(0.45, 1.0, l));                                // the grade of the hour: highlights,
      col += uLo * (1.0 - smoothstep(0.0, 0.55, l));                                      // shadows,
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSat);                 // saturation
      col = mix(col, col * col * (3.0 - 2.0 * col), uCon);                                // and a little contrast
      col *= 1.0 - uVig * smoothstep(0.22, 1.2, r2);
      col = mix(col, col * vec3(1.2, 0.55, 0.45) + vec3(0.1, 0.0, 0.0), uDanger * smoothstep(0.25, 1.0, r2));
      col += (hash(vUv * vec2(1733.0, 977.0) + fract(uTime) * vec2(37.0, 91.0)) - 0.5) * uGrain * (1.0 - 0.55 * l);
      col *= step(abs(c.y), 0.5 - uLetter) * uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
const fx = { composer: null, render: null, gtao: null, bloom: null, out: null, lens: null, quality: 'high', auto: true, acc: 0, frames: 0, k: 0, blur: 0, letter: 0.09, danger: 0, fade: 0 };
const QUALITY = { high: { dpr: 1.5, samples: 4, ao: true, shadow: 2048, post: true }, medium: { dpr: 1.25, samples: 2, ao: false, shadow: 2048, post: true }, low: { dpr: 1, samples: 0, ao: false, shadow: 1024, post: false } };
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
  fx.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.7, 1.5);
  fx.out = new OutputPass(); fx.lens = new ShaderPass(LensShader);
  amb.pass = new AtmoPass(AtmoShader); amb.pass.enabled = false;
}
function setQuality(q, manual) {
  const Q = QUALITY[q]; fx.quality = q; if (manual !== undefined) fx.auto = !manual;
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
  if (fx.lens) fx.lens.uniforms.uAspect.value = camera.aspect;
  if (air.dust) air.dust.material.uniforms.uScale.value = h * renderer.getPixelRatio() / 620;
}
window.addEventListener('resize', resize);
function cycleQuality() {
  fx.trial = null; fx.hold = false; const order = ['auto', 'high', 'medium', 'low'], cur = fx.auto ? 'auto' : fx.quality, nx = order[(order.indexOf(cur) + 1) % order.length];
  store.set('drone-bureau-qualite', nx);
  if (nx === 'auto') setQuality(LITE ? 'low' : window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high', false); else setQuality(nx, true);
}
/* Drop one quality level when the frame rate stays low: fluid flight matters more than effects. */
function watchFrameRate(rawDt) {
  if (!fx.auto || rawDt > 1.5 || document.visibilityState !== 'visible' || game.state !== 'play') return;      // a very long gap is a tab switch, not a slow frame; only flight is judged
  fx.acc += rawDt; fx.frames++;
  if (fx.frames < 90 && fx.acc < 4) return;
  const avg = fx.acc / fx.frames, t = fx.trial; fx.acc = 0; fx.frames = 0;
  if (t) {                                                                  // a lower quality is on trial: it stays only if it bought some speed (where the processor sets the pace it buys none)
    if (t.skip-- > 0) return; fx.trial = null;
    if (avg > t.avg * 0.87) { setQuality(t.from, false); fx.hold = true; return; }
    toast('Qualité réduite pour garder un vol fluide');
  }
  if (fx.hold || fx.quality === 'low') return;
  if (avg > 1 / 36) { fx.trial = { from: fx.quality, avg, skip: 1 }; setQuality(fx.quality === 'high' ? 'medium' : 'low', false); }
}
function renderFrame(dt, now) {
  const u = fx.lens.uniforms, playing = game.state === 'play', fpv = playing && viewOf() === 'fpv' && drone.state !== 'held', sp = drone.vel.length(), pursuit = playing && (isPlane() || isCar()) && !fpv;
  fx.k = damp(fx.k, fpv || (game.state === 'replay' && rp.onboard) ? 0.24 : pursuit ? 0.11 : playing ? 0.06 : 0.03, 6, dt);
  fx.blur = damp(fx.blur, (fpv || pursuit) && drone.state === 'fly' ? clamp(isPlane() ? (sp - 1.1) / 1.2 : isCar() ? (sp - 2.4 * carK()) / (4.4 * carK()) : (sp - 2.2) / 6, 0, 1) * (isPlane() ? 0.03 : isCar() ? 0.045 : 0.07) : 0, 5, dt);
  fx.letter = damp(fx.letter, game.state === 'play' ? 0 : 0.085, 4, dt);
  fx.danger = damp(fx.danger, game.state === 'play' && (dog.state === 'crouch' || dog.state === 'jump') ? 1 : game.state === 'play' && dog.state === 'chase' ? 0.3 + 0.2 * Math.sin(now * 0.008) : 0, 8, dt);
  fx.fade = Math.min(1, fx.fade + dt * 0.9);
  u.uK.value = fx.k; u.uBlur.value = reduceMotion ? 0 : fx.blur; u.uLetter.value = fx.letter; u.uDanger.value = fx.danger; u.uFade.value = fx.fade; u.uTime.value = now * 0.001;
  u.uGrain.value = fpv ? 0.04 : 0.028; u.uVig.value = fpv ? 0.36 : 0.26;
  if (fx.composer) fx.composer.render(dt); else renderer.render(scene, camera);
}
