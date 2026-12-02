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
  const inReplay = game.state === 'replay';
  if (!D.active || (game.state !== 'play' && !inReplay)) {
    if (D.ghostMesh) D.ghostMesh.visible = false;
    return;
  }
  if (!inReplay && !D.finished) {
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
  const t = inReplay ? rp.t : D.elapsed;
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
