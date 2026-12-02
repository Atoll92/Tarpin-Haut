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
const GATE_LED = { next: [0xff6410, 7], later: [0xdfe9ff, 1.3], done: [0x44ff96, 1.2] };
function setGates(list) {
  disposeTree(world.gateGroup); world.gateList.length = 0;
  const H = world.bounds.max.y, body = flat(0x17191c, 0.5, 0.3), wire = flat(0x202326, 0.6, 0.5);
  for (const g of list) {
    const grp = new THREE.Group(); grp.position.fromArray(g.pos); grp.rotation.y = g.yaw; world.gateGroup.add(grp);
    const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; grp.add(m); return m; };
    const out = g.out ?? world.city, fat = out ? 2.4 : 1;                                   // outdoors the hoops are seen from far away
    add(new THREE.TorusGeometry(g.r, 0.02 * fat, 12, 64), body, 0, 0, 0);
    const led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.4 });
    add(new THREE.TorusGeometry(g.r - 0.016 * fat, 0.0095 * fat * 1.3, 8, 64), led, 0, 0, 0, false);
    const gy = world.groundAt ? world.groundAt(g.pos[0], g.pos[2]) : 0, up = g.pos[1] - gy;
    if (out && up >= 1.0) {
      // outdoors a high gate simply hovers: four small rotor pods on the rim
      for (const a of [0.79, 2.36, 3.93, 5.5]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 12), body, Math.cos(a) * (g.r + 0.03), Math.sin(a) * (g.r + 0.03), 0, false).rotation.x = Math.PI / 2;
    } else if (up >= 1.0) {
      for (const sx of [-1, 1]) { const ax = sx * g.r * 0.5, ay = g.r * 0.866, len = Math.max(0.05, (g.ceil ?? H) - g.pos[1] - ay); add(new THREE.CylinderGeometry(0.0022, 0.0022, len, 5), wire, ax, ay + len / 2, 0, false); }
    } else {
      const len = Math.max(0.02, up - g.r); add(new THREE.CylinderGeometry(0.012, 0.012, len, 8), body, 0, -g.r - len / 2, 0);
      add(new THREE.CylinderGeometry(0.17, 0.19, 0.016, 24), body, 0, -up + 0.008, 0);
    }
    world.gateList.push({ pos: new V3().fromArray(g.pos), n: new V3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), r: g.r, yaw: g.yaw, name: g.name || '', led, flash: 0, base: 0.5 });
  }
}
function paintGates(next) {
  world.gates.forEach((g, i) => { const [c, k] = GATE_LED[i < next ? 'done' : i === next ? 'next' : 'later']; g.led.emissive.set(c); g.base = k; });
  const n = world.gates[next];
  if (n) { lights.gate.position.copy(n.pos); lights.gate.intensity = 2.4; } else lights.gate.intensity = 0;
}
function animateGates(dt, now) {
  for (const g of world.gates) { g.flash = Math.max(0, g.flash - dt * 2.5); g.led.emissiveIntensity = g.base * (g.base > 3 ? 0.82 + 0.18 * Math.sin(now * 0.006) : 1) + g.flash * 9; }
  if (air.dust) air.dust.material.uniforms.uTime.value = now * 0.001;
}
