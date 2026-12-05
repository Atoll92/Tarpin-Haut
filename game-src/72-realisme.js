/* ------------------------------------------------------------------ réalisme (72-realisme.js)
   Five realism layers designed to stay zero-GC per frame and near-zero cost when idle:
   1. Physical FPV VTX link (Analog 5.8 GHz / Digital O3): line-of-sight RF attenuation & building/cliff occlusion -> RSSI, LQ, shader breakup.
   2. Surface interaction & wet optics: pooled rotor downwash particles (sea spray over water, dust over dry ground) + rain/spray lens wetness.
   3. Urban canyon acoustics: throttled lateral/overhead enclosure probes modulating 53-son.js's existing reverb send (`G.send`).
   4. Real camera optics: analytical CMOS auto-exposure adaptation (no GPU readback), sun-in-lens flare projection & occlusion, ND-filter blur vector.
   5. Physical quad presence in FPV: tilt-reactive front prop tips & standoffs in bottom corners, progressive bent-prop damage, ESC chime & LiPo buzzer. */
const REALISME = {
  DW_POOL: LITE ? 48 : 96,                  // pooled downwash particles (0 draw calls when inactive)
  DW_AGL: 4.2,                              // metres AGL under which rotor downwash kicks up spray/dust
  VTX_PROBE: 0.10,                          // seconds between VTX line-of-sight RF probes
  CANYON_PROBE: 0.12,                       // seconds between acoustic enclosure probes
  SUN_PROBE: 0.10,                          // seconds between sun occlusion probes
  SUN_STEPS: [12, 34, 80],                  // hoisted ray steps (m) for sun occlusion probe
  ESC_NOTES: [[1318, 0.055, 0], [1568, 0.055, 0.068], [2093, 0.065, 0.136], [1760, 0.065, 0.255], [2349, 0.095, 0.335]],
};

const realisme = {
  // 1. VTX link
  home: new V3(), homeSet: false,
  vtxT: 0, vtxLoss: 0, vtxLossT: 0, rssi: -44, lq: 100, distM: 0, occ: 0,
  // 2. Surface downwash & wet lens
  dw: null, dwActive: 0, dwEmit: 0, overWater: false, aglM: 99,
  rainLens: 0, sprayLens: 0,
  // 3. Urban canyon acoustics (read by 53-son.js)
  canyon: 0, canyonT: 0, canyonP: 0,
  // 4. Camera optics (auto-exposure, sun flare, ND motion blur)
  autoExp: 1, expBase: 1.2, expActive: false,
  sunT: 0, sunVis: 0, sunVisT: 0, sunPos: new THREE.Vector2(0.5, 0.5),
  ndBlur: new THREE.Vector2(0, 0), prevCamQ: new THREE.Quaternion(), prevCamOk: false,
  // 5. Physical quad presence (FPV prop tips, bent prop, ESC/LiPo audio)
  propHud: null, propDiscs: null, propPhase: [0, 0],
  bent: 0, bentMot: -1, jello: 0,
  wasArmed: true, chimeCd: 0, beepT: 0,
};

const _rlA = new V3(), _rlB = new V3(), _rlC = new V3(), _rlQ = new THREE.Quaternion();

/* ---- helper: is the craft over open sea or Vieux-Port harbour water? (O(1), zero texture read) */
function realismeSeaTopY() {
  if (!world.city || !city.col || !city.data || !city.data.head) return -1e9;
  return (1.25 - city.data.head.alt0) / city.col.S + city.off.y;
}
function realismeIsOverWater(pos) {
  if (!world.city || !world.groundAt) return false;
  const seaTop = realismeSeaTopY();
  const g = typeof groundUnder === 'function' ? groundUnder(pos) : world.groundAt(pos.x, pos.z);
  return g <= seaTop;
}

/* ---- 5c. Audio signatures: ESC BLHeli startup chime, LiPo low-voltage piezo buzzer, prop-graze clack */
function realismeEscChime() {
  if (!audio.ctx || !settings.sound || isCar()) return;
  const now = performance.now();
  if (now - realisme.chimeCd < 1400) return;
  realisme.chimeCd = now;
  // Classic 3-ascending + 2-confirming BLHeli_S tones, soft & crisp
  for (const [f, dur, dly] of REALISME.ESC_NOTES) blip(f, dur, 'triangle', 0.055, f * 1.01, dly, 0.2);
}
function realismeLipoBeep(critical) {
  if (!audio.ctx || !settings.sound) return;
  blip(3750, 0.055, 'sine', critical ? 0.042 : 0.028, 3720, 0, 0.1);
  blip(3750, 0.055, 'sine', critical ? 0.042 : 0.028, 3720, 0.09, 0.1);
}
function realismePropClack(imp) {
  if (!audio.ctx || !settings.sound) return;
  const v = clamp(imp / 10, 0.04, 0.16);
  blip(260 + Math.random() * 140, 0.032, 'triangle', v, 95, 0, 0.25);
  blip(1450 + Math.random() * 450, 0.02, 'sine', v * 0.45, 720, 0.005, 0.15);
}

/* ---- 5b. Progressive bent-prop damage (Acro) */
function realismeBentProp(imp) {
  if (!pro.cfg.dmg || settings.mode !== 'acro' || isCar()) return;
  if (imp < 2.2) return;
  realismePropClack(imp);
  const add = clamp((imp - 2.0) * 0.13, 0.08, 0.42);
  realisme.bent = clamp(realisme.bent + add, 0, 1);
  if (realisme.bentMot < 0) realisme.bentMot = Math.floor(Math.random() * 4);
}
function realismeRepair() {
  realisme.bent = 0;
  realisme.bentMot = -1;
  realisme.jello = 0;
}

/* ---- Reset on placeDrone / resetRun / startGame */
function realismeReset(keepHome) {
  if (!keepHome) {
    realisme.home.copy(world.spawn ? world.spawn.pos : drone.pos);
    const S = world.city && city.col ? city.col.S : 1;
    realisme.home.y += 1.7 / S;
    realisme.homeSet = true;
  }
  realisme.vtxLoss = 0; realisme.vtxLossT = 0; realisme.rssi = -44; realisme.lq = 100; realisme.occ = 0; realisme.distM = 0;
  realisme.rainLens = 0; realisme.sprayLens = 0;
  realisme.canyon = 0; realisme.canyonT = 0;
  realisme.autoExp = 1; realisme.prevCamOk = false;
  realisme.ndBlur.set(0, 0);
  realisme.sunVis = 0; realisme.sunVisT = 0;
  realisme.beepT = 0;
  realismeRepair();
  if (realisme.dw) {
    realisme.dw.life.fill(0);
    realisme.dw.mesh.visible = false;
    realisme.dwActive = 0;
  }
}

/* ---- 2b. Pooled rotor downwash particle system (sea spray & dry dust) */
function realismeInitDownwash() {
  if (realisme.dw) return realisme.dw;
  const N = REALISME.DW_POOL;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const life = new Float32Array(N);
  const maxL = new Float32Array(N);
  const size = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3); aPos.setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 3); aCol.setUsage(THREE.DynamicDrawUsage);
  const aAlpha = new THREE.BufferAttribute(new Float32Array(N), 1); aAlpha.setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1); aSize.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aColor', aCol);
  geo.setAttribute('aAlpha', aAlpha);
  geo.setAttribute('aSize', aSize);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uScale: { value: 360 } },
    vertexShader: `attribute vec3 aColor; attribute float aAlpha, aSize; uniform float uScale; varying vec3 vCol; varying float vAlp;
      void main(){
        vCol = aColor; vAlp = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(0.35, -mv.z), 1.0, 56.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `precision mediump float; varying vec3 vCol; varying float vAlp;
      void main(){
        if (vAlp <= 0.005) discard;
        vec2 p = gl_PointCoord - 0.5;
        float r2 = dot(p, p);
        if (r2 > 0.25) discard;
        float a = smoothstep(0.25, 0.02, r2) * vAlp;
        gl_FragColor = vec4(vCol, a);
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.userData.noAO = true;
  mesh.visible = false;
  scene.add(mesh);
  return (realisme.dw = { N, pos, vel, col, life, maxL, size, aPos, aCol, aAlpha, aSize, mat, mesh, cursor: 0 });
}

/* Pre-compile the downwash particle shader off-scene on entering a city (zero first-sight hitch in flight) */
function realismeWarm() {
  if (IS_SOFTWARE_GL || fx.quality === 'low') return;
  const W = realismeInitDownwash();
  if (typeof fxCompile !== 'function') return;
  const dummy = new THREE.Points(W.mesh.geometry, W.mesh.material);
  try {
    const pr = fxCompile(dummy, scene, !!renderer.compileAsync);
    if (pr && pr.catch) pr.catch(() => { /* compiled on first sight then */ });
  } catch { /* compiled on first sight then */ }
}

function realismeUpdateDownwash(dt, live, aglM, overWater, thr) {
  if (fx.quality === 'low') {
    if (realisme.dw && (realisme.dwActive > 0 || realisme.dw.mesh.visible)) {
      realisme.dw.life.fill(0);
      realisme.dw.aAlpha.array.fill(0);
      realisme.dw.mesh.visible = false;
      realisme.dwActive = 0;
    }
    return;
  }
  const wantEmit = live && !isCar() && drone.state === 'fly' && !drone.landed && aglM < REALISME.DW_AGL && thr > 0.14;
  if (!wantEmit && (!realisme.dw || realisme.dwActive === 0)) return;
  const W = realismeInitDownwash();
  const S = world.city && city.col ? city.col.S : 1;
  const night = world.city && amb.on ? AMBIANCES[amb.id].night : 0;
  const shade = 1 - 0.68 * night;
  W.mat.uniforms.uScale.value = (window.innerHeight * renderer.getPixelRatio()) * 0.52;

  if (wantEmit) {
    const prox = clamp(1 - aglM / REALISME.DW_AGL, 0, 1);
    const rate = (LITE ? 24 : 52) * prox * clamp(thr * 1.4, 0.25, 1.25);
    realisme.dwEmit += rate * dt;
    const gY = (typeof groundUnder === 'function' && world.city) ? groundUnder(drone.pos) : 0;
    const baseY = overWater ? Math.max(gY, realismeSeaTopY() - 0.4 / S) : gY;
    const sp = drone.vel.length() * S;
    while (realisme.dwEmit >= 1) {
      realisme.dwEmit -= 1;
      const idx = W.cursor; W.cursor = (W.cursor + 1) % W.N;
      const ang = Math.random() * 6.2832;
      const rad = (0.25 + Math.random() * 0.95) / S;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      W.pos[idx * 3] = drone.pos.x + ca * rad;
      W.pos[idx * 3 + 1] = baseY + (0.12 + Math.random() * 0.35) / S;
      W.pos[idx * 3 + 2] = drone.pos.z + sa * rad;
      const outV = (2.2 + 4.8 * thr * prox + Math.random() * 2.0) / S;
      W.vel[idx * 3] = ca * outV + drone.vel.x * 0.28;
      W.vel[idx * 3 + 1] = (0.7 + 1.8 * prox + Math.random() * 0.9) / S;
      W.vel[idx * 3 + 2] = sa * outV + drone.vel.z * 0.28;
      W.maxL[idx] = overWater ? 0.38 + Math.random() * 0.36 : 0.48 + Math.random() * 0.45;
      W.life[idx] = W.maxL[idx];
      W.size[idx] = (overWater ? 0.55 + Math.random() * 0.55 : 0.65 + Math.random() * 0.7) / S * (0.75 + 0.45 * Math.min(1, sp / 18));
      if (overWater) {
        W.col[idx * 3] = 0.88 * shade; W.col[idx * 3 + 1] = 0.95 * shade; W.col[idx * 3 + 2] = 1.0 * shade;
      } else {
        // Warm Marseille limestone / ochre dust
        W.col[idx * 3] = 0.84 * shade; W.col[idx * 3 + 1] = 0.78 * shade; W.col[idx * 3 + 2] = 0.68 * shade;
      }
    }
  }

  let active = 0;
  const alp = W.aAlpha.array;
  const drag = Math.exp(-2.8 * dt);
  const grav = (overWater ? 3.2 : 1.4) * dt / S;
  for (let i = 0; i < W.N; i++) {
    let l = W.life[i];
    if (l <= 0) { alp[i] = 0; continue; }
    l -= dt;
    if (l <= 0) { W.life[i] = 0; alp[i] = 0; continue; }
    W.life[i] = l;
    active++;
    const k = i * 3;
    W.vel[k] *= drag; W.vel[k + 1] = W.vel[k + 1] * drag - grav; W.vel[k + 2] *= drag;
    W.pos[k] += W.vel[k] * dt; W.pos[k + 1] += W.vel[k + 1] * dt; W.pos[k + 2] += W.vel[k + 2] * dt;
    const t = l / W.maxL[i];
    W.size[i] += 0.42 * dt / S;
    alp[i] = Math.sin(t * Math.PI) * (overWater ? 0.44 : 0.34);
  }
  realisme.dwActive = active;
  W.mesh.visible = active > 0;
  if (active > 0) {
    W.aPos.needsUpdate = true;
    W.aCol.needsUpdate = true;
    W.aAlpha.needsUpdate = true;
    W.aSize.needsUpdate = true;
  }
}

/* ---- 5a. Camera-attached FPV front prop tips & frame standoffs (tilt-reactive!) */
function realismeInitPropHud() {
  if (realisme.propHud) return realisme.propHud;
  const g = new THREE.Group();
  g.name = 'fpv-prop-hud';
  g.userData.noAO = true;
  g.visible = false;

  // Radial blurred prop-disc canvas texture (generated once, tiny 64x64)
  const c = newCanvas(64, 64), x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0.0, 'rgba(20,22,26,0.55)');
  gr.addColorStop(0.22, 'rgba(30,33,38,0.22)');
  gr.addColorStop(0.76, 'rgba(28,32,38,0.14)');
  gr.addColorStop(0.88, 'rgba(255,122,26,0.28)');
  gr.addColorStop(0.97, 'rgba(255,122,26,0.42)');
  gr.addColorStop(1.0, 'rgba(255,122,26,0.0)');
  x.fillStyle = gr; x.beginPath(); x.arc(32, 32, 31, 0, Math.PI * 2); x.fill();
  // Two faint motion-blurred blade streaks
  x.fillStyle = 'rgba(18,20,24,0.26)';
  x.beginPath(); x.ellipse(32, 32, 30, 5.5, 0.3, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.ellipse(32, 32, 30, 5.5, 1.87, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const discMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const armMat = new THREE.MeshBasicMaterial({ color: 0x11151b, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  const discGeo = new THREE.CircleGeometry(0.068, 22);
  const armGeo = new THREE.BoxGeometry(0.014, 0.005, 0.055);
  const standGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.055, 8);

  const discs = [];
  for (const sx of [-1, 1]) {
    const d = new THREE.Mesh(discGeo, discMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(sx * 0.088, -0.044, -0.105);
    d.renderOrder = 8;
    d.userData.noAO = true;
    g.add(d);
    discs.push(d);

    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(sx * 0.072, -0.052, -0.095);
    arm.rotation.y = sx * -0.58;
    arm.renderOrder = 7;
    arm.userData.noAO = true;
    g.add(arm);

    // Tiny anodized aluminum front standoff corner
    const st = new THREE.Mesh(standGeo, armMat);
    st.position.set(sx * 0.056, -0.036, -0.062);
    st.renderOrder = 7;
    st.userData.noAO = true;
    g.add(st);
  }
  camera.add(g);
  if (!camera.parent) scene.add(camera);
  realisme.propHud = g;
  realisme.propDiscs = discs;
  return g;
}

function realismeUpdatePropHud(dt, fpv) {
  const show = fpv && !isCar() && !!pro.cfg.props && drone.state === 'fly' && (game.state === 'play' || (game.state === 'replay' && rp.onboard));
  if (!show) { if (realisme.propHud) realisme.propHud.visible = false; return; }
  const g = realismeInitPropHud();
  g.visible = true;
  // Authentic tilt response: at low tilt (10–25°) front props sit visibly in the lower corners; at high racing tilt (45°+) they tuck lower
  const tiltDeg = settings.mode === 'acro' ? pro.cfg.tilt : 18;
  const tiltRad = clamp(tiltDeg, 0, 60) * DEG;
  const drop = clamp((tiltDeg - 20) * 0.0011, -0.015, 0.036);
  const thr = settings.mode === 'acro' ? (acro.r[1] + acro.r[3]) * 0.5 : clamp(drone.thrust / (G * 2.2), 0, 1);
  const vib = game.state === 'play' ? (0.0005 * thr + 0.0022 * realisme.bent * thr) : 0;
  const pt = performance.now() * 0.14;
  g.position.set(
    Math.sin(pt * 1.17) * vib,
    -drop + Math.cos(pt) * vib,
    0
  );
  g.rotation.set(-tiltRad * 0.55, 0, 0);
  // Spin the two front discs (Motor 4 front-left, Motor 2 front-right)
  const rL = settings.mode === 'acro' ? acro.r[3] : thr;
  const rR = settings.mode === 'acro' ? acro.r[1] : thr;
  realisme.propPhase[0] = (realisme.propPhase[0] + (8 + 65 * rL) * dt) % 6.2832;
  realisme.propPhase[1] = (realisme.propPhase[1] - (8 + 65 * rR) * dt) % 6.2832;
  realisme.propDiscs[0].rotation.z = realisme.propPhase[0];
  realisme.propDiscs[1].rotation.z = realisme.propPhase[1];
  realisme.propDiscs[0].material.opacity = clamp(0.28 + 0.42 * thr, 0.25, 0.72);
}

/* ---- 1. Physical FPV VTX radio link simulation (throttled ~10 Hz, 0 cost when vtx === 'off') */
function realismeUpdateVtx(dt, live) {
  const mode = pro.cfg.vtx || 'off';
  if (!live || mode === 'off' || isCar() || settings.mode !== 'acro') {
    realisme.vtxLoss = damp(realisme.vtxLoss, 0, 8, dt);
    realisme.lq = 100; realisme.rssi = -44; realisme.occ = 0;
    return;
  }
  const S = world.city && city.col ? city.col.S : 1;
  if (!realisme.homeSet) {
    realisme.home.copy(world.spawn ? world.spawn.pos : drone.pos);
    realisme.home.y += 1.7 / S;
    realisme.homeSet = true;
  }
  if ((realisme.vtxT -= dt) <= 0) {
    realisme.vtxT = REALISME.VTX_PROBE;
    const p = drone.pos, h = realisme.home;
    const distM = p.distanceTo(h) * S;
    realisme.distM = distM;
    let occ = 0;
    if (distM > 6) {
      // 5 sample points along line-of-sight from pilot goggles to quad
      for (let i = 1; i <= 5; i++) {
        const f = i / 6;
        const x = h.x + (p.x - h.x) * f;
        const y = h.y + (p.y - h.y) * f;
        const z = h.z + (p.z - h.z) * f;
        let blk = false;
        if (typeof pointBlocked === 'function' && pointBlocked(x, y, z)) blk = true;
        else if (world.city && world.groundAt && world.groundAt(x, z) > y + 0.2 / S) blk = true;
        if (blk) occ++;
      }
    }
    realisme.occ = occ;
    // Free-space path loss (gentle urban range: clean up to ~350 m LOS, degrades behind concrete/cliffs)
    const pathDb = Math.log10(Math.max(12, distM) / 12) * (mode === 'analog' ? 16.5 : 14.5);
    const occDb = occ * (mode === 'analog' ? 9.5 : 8.5);
    const jitter = (Math.random() - 0.5) * (2.0 + occ * 1.4);
    const rssi = clamp(-42 - pathDb - occDb + jitter, -110, -38);
    realisme.rssi = Math.round(rssi);
    realisme.lq = clamp(Math.round(100 - Math.max(0, (-rssi - 70) * 2.1) - occ * 5), 10, 100);
    realisme.vtxLossT = clamp((-rssi - 66) / 36, 0, 0.94);
  }
  // Fast breakup on occlusion, slightly smoother recovery
  const rate = realisme.vtxLossT > realisme.vtxLoss ? 9 : 4.5;
  realisme.vtxLoss = damp(realisme.vtxLoss, realisme.vtxLossT, rate, dt);
}

/* ---- 3b. Urban canyon enclosure probe (throttled ~8 Hz -> modulates 53-son.js reverb send) */
function realismeUpdateCanyon(dt, live) {
  if (!live || !world.city || !city.col || typeof pointBlocked !== 'function') {
    realisme.canyon = damp(realisme.canyon, 0, 4, dt);
    return;
  }
  if ((realisme.canyonP -= dt) <= 0) {
    realisme.canyonP = REALISME.CANYON_PROBE;
    const S = city.col.S, p = drone.pos, r = 8 / S, ru = 7 / S;
    let hits = 0;
    if (pointBlocked(p.x + r, p.y, p.z)) hits++;
    if (pointBlocked(p.x - r, p.y, p.z)) hits++;
    if (pointBlocked(p.x, p.y, p.z + r)) hits++;
    if (pointBlocked(p.x, p.y, p.z - r)) hits++;
    if (pointBlocked(p.x, p.y + ru, p.z)) hits += 2;
    if (typeof archUnder === 'function' && archUnder(p.x, p.y, p.z) !== null) hits += 2.5;
    realisme.canyonT = clamp(hits / 4.5, 0, 1);
  }
  realisme.canyon = damp(realisme.canyon, realisme.canyonT, 4.5, dt);
}

/* ---- 4a & 4b. Analytical CMOS auto-exposure + optical sun flare projection/occlusion */
function realismeUpdateOptics(dt, live) {
  const canOptics = live && world.city && amb.on && city.sky && city.sky.material && city.sky.material.uniforms;
  if (!canOptics) {
    realisme.sunVis = damp(realisme.sunVis, 0, 8, dt);
    if (realisme.expActive) {
      realisme.expActive = false;
      if (world.city && amb.on) renderer.toneMappingExposure = AMBIANCES[amb.id].exposure;
    }
    return;
  }
  const P = AMBIANCES[amb.id], U = city.sky.material.uniforms;
  const sunDir = U.uSun.value, disc = U.uDisc.value;
  camera.getWorldDirection(_rlA);
  const sunDot = _rlA.dot(sunDir);

  // Project sun direction onto screen UV [0..1]
  _rlB.copy(camera.position).addScaledVector(sunDir, 100);
  _rlB.project(camera);
  realisme.sunPos.set(_rlB.x * 0.5 + 0.5, _rlB.y * 0.5 + 0.5);

  // Throttled 3-step occlusion test toward the sun (for flare & auto-exposure)
  if ((realisme.sunT -= dt) <= 0) {
    realisme.sunT = REALISME.SUN_PROBE;
    let vis = 0;
    if (disc > 0.12 && sunDir.y > 0.02 && sunDot > 0.25 && _rlB.z < 1) {
      vis = clamp((sunDot - 0.32) / 0.62, 0, 1) * clamp(disc, 0, 1);
      if (vis > 0.02 && typeof pointBlocked === 'function' && city.col) {
        const S = city.col.S, cp = camera.position, steps = REALISME.SUN_STEPS;
        for (let i = 0; i < steps.length; i++) {
          const m = steps[i];
          if (pointBlocked(cp.x + sunDir.x * m / S, cp.y + sunDir.y * m / S, cp.z + sunDir.z * m / S)) { vis = 0; break; }
        }
      }
    }
    realisme.sunVisT = vis;
  }
  realisme.sunVis = damp(realisme.sunVis, realisme.sunVisT, 9, dt);

  // Analytical CMOS auto-exposure (no GPU readback; toggleable in Réglages de vol -> pro.cfg.autoExp):
  if (!pro.cfg.autoExp) {
    if (realisme.expActive) {
      realisme.expActive = false;
      realisme.autoExp = 1;
      renderer.toneMappingExposure = P.exposure;
    }
    return;
  }
  const shadeLift = realisme.canyon * 0.13 * (1 - P.night);
  const sunDuck = realisme.sunVis * 0.22 * (1 - P.night);
  const pitchSky = clamp(_rlA.y, -0.5, 0.8) * 0.07 * (1 - P.night);
  const targetK = clamp(1 + shadeLift - sunDuck - pitchSky, 0.76, 1.16);
  // Real CMOS adapts slightly faster to bright light than to darkness
  const tau = targetK < realisme.autoExp ? 3.2 : 1.7;
  realisme.autoExp = damp(realisme.autoExp, targetK, tau, dt);
  if (amb.flash < 0.02) {
    renderer.toneMappingExposure = P.exposure * realisme.autoExp;
    realisme.expActive = true;
  }
}

/* ---- 4c. ND-filter directional angular motion blur vector */
function realismeUpdateNdBlur(dt, live) {
  const nd = pro.cfg.nd || 0;
  if (!live || !nd || reduceMotion || dt <= 1e-4) {
    realisme.ndBlur.set(0, 0);
    realisme.prevCamOk = false;
    return;
  }
  if (!realisme.prevCamOk) {
    realisme.prevCamQ.copy(camera.quaternion);
    realisme.prevCamOk = true;
    realisme.ndBlur.set(0, 0);
    return;
  }
  // Compute camera local angular velocity from quaternion delta
  _rlQ.copy(realisme.prevCamQ).invert().multiply(camera.quaternion);
  if (_rlQ.w < 0) { _rlQ.x = -_rlQ.x; _rlQ.y = -_rlQ.y; _rlQ.z = -_rlQ.z; _rlQ.w = -_rlQ.w; }
  const halfAng = Math.acos(clamp(_rlQ.w, -1, 1));
  const s = Math.sin(halfAng);
  const k = (nd >= 2 ? 0.011 : 0.0055);
  if (s > 1e-5) {
    const rate = (2 * halfAng) / dt;
    const wx = (_rlQ.x / s) * rate;
    const wy = (_rlQ.y / s) * rate;
    // Yaw rotates screen horizontally, pitch rotates vertically
    realisme.ndBlur.x = clamp(-wy * k, -0.028, 0.028);
    realisme.ndBlur.y = clamp(wx * k, -0.028, 0.028);
  } else {
    realisme.ndBlur.multiplyScalar(0.5);
  }
  realisme.prevCamQ.copy(camera.quaternion);
}

/* ---- Per-frame master update (called from 04-game.js frame()) */
function realismeFrame(dt, now) {
  const live = game.state === 'play' || (game.state === 'replay' && rp.pilot);
  const fpv = live && (game.state === 'replay' ? rp.onboard : viewOf() === 'fpv') && drone.state !== 'held';
  const S = world.city && city.col ? city.col.S : 1;

  // Height above surface + water check
  const aglM = typeof ecranAlt === 'function' ? ecranAlt() * S : 99;
  realisme.aglM = aglM;
  const overWater = realisme.overWater = realismeIsOverWater(drone.pos);
  const thr = settings.mode === 'acro' ? (acro.r[0] + acro.r[1] + acro.r[2] + acro.r[3]) * 0.25 : clamp(drone.thrust / (G * 2.2), 0, 1);

  // 1. VTX radio link
  realismeUpdateVtx(dt, live);

  // 2. Downwash particles & wet lens droplets
  realismeUpdateDownwash(dt, live, aglM, overWater, thr);
  const spM = drone.vel.length() * S;
  const inRain = live && world.city && amb.on && AMBIANCES[amb.id].rain > 0.1 && realisme.canyon < 0.72;
  const inSpray = live && !isCar() && drone.state === 'fly' && !drone.landed && overWater && aglM < 3.0 && thr > 0.15;
  const targetRain = inRain ? AMBIANCES[amb.id].rain * (0.72 + 0.28 * Math.min(1, spM / 18)) : 0;
  const targetSpray = inSpray ? clamp((1 - aglM / 3.0) * (0.55 + 0.6 * Math.min(1, spM / 14)), 0, 1) : 0;
  const dryRate = 0.45 + 0.09 * Math.min(25, spM);           // airflow clears droplets off the lens faster at speed
  realisme.rainLens = damp(realisme.rainLens, targetRain, targetRain > realisme.rainLens ? 1.8 : dryRate, dt);
  realisme.sprayLens = damp(realisme.sprayLens, targetSpray, targetSpray > realisme.sprayLens ? 3.5 : dryRate * 1.4, dt);

  // 3. Urban canyon reverb enclosure
  realismeUpdateCanyon(dt, live);

  // 4. Camera optics (auto-exposure, sun flare, ND motion blur)
  realismeUpdateOptics(dt, live);
  realismeUpdateNdBlur(dt, live);

  // 5. FPV prop tips + ESC arming chime + LiPo low-voltage buzzer + micro-jello level
  realismeUpdatePropHud(dt, fpv);
  if (settings.mode === 'acro' && game.state === 'play' && !isCar()) {
    if (!realisme.wasArmed && acro.armed) realismeEscChime();
    realisme.wasArmed = acro.armed;
    // LiPo buzzer when battery simulation is active and voltage sags under 3.45 V/cell
    if (pro.cfg.batt && drone.state === 'fly' && !drone.landed) {
      const Q = acroQuad(), vCell = acro.volt / Q.cells;
      if (vCell < 3.45) {
        const crit = vCell < 3.30;
        realisme.beepT -= dt;
        if (realisme.beepT <= 0) {
          realismeLipoBeep(crit);
          realisme.beepT = crit ? 1.5 : 3.4;
        }
      } else realisme.beepT = 0;
    } else realisme.beepT = 0;
    realisme.jello = clamp(realisme.bent * thr * 0.9 + acro.washS * 0.22, 0, 1);
  } else {
    realisme.jello = 0;
  }
}

/* ---- Push realism uniforms into LensShader (05-fx.js, called right after acroLens) */
function realismeLens(U, fpv) {
  const wet = clamp(Math.max(realisme.rainLens, realisme.sprayLens), 0, 1);
  U.uRainLens.value = reduceMotion ? 0 : (fpv ? wet : wet * 0.45);
  U.uSunPos.value.copy(realisme.sunPos);
  U.uSunVis.value = reduceMotion ? 0 : realisme.sunVis;
  const vtxM = fpv && settings.mode === 'acro' && !isCar() ? (pro.cfg.vtx === 'analog' ? 2 : pro.cfg.vtx === 'o3' ? 1 : 0) : 0;
  U.uVtxMode.value = vtxM;
  U.uVtxLoss.value = vtxM ? realisme.vtxLoss : 0;
  U.uNdBlur.value.copy(realisme.ndBlur);
}

queueMicrotask(() => {
  if (window.__game) Object.assign(window.__game, { realisme, REALISME, realismeReset, realismeWarm, realismeBentProp, realismeRepair, realismeEscChime });
});
