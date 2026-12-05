/* ------------------------------------------------------------------ son: the craft's engine, the air round it, the rivals passing (3 December 2026)
   The owner: « on me dit que le bruit de moteur est insupportable … ajouter des effets sonores d'"air", rendre les moteurs plus doux ».
   What tired the ear before (measured offline, tools/tests/son.py): four sawtooth oscillators, a triangle whine at 5.9 times the motor
   note and a band of noise centred on 2.6 kHz, all at a level that barely moved in steady flight. Done here, as racing and FPV games do:
   - the motors: four voices with a few soft harmonics (a periodic wave, no sawtooth), each on its own speed (acro: the model's own
     per-motor speeds; other modes: the hover note shaded by the rates), slightly apart so they beat softly instead of buzzing, through a
     24 dB/octave low-pass that opens with the power, a compressor, and a level that sinks in steady flight and comes back on any change
     of the gas (the ear follows changes; a constant drone is what wears it);
   - the air: a rush of filtered noise that grows with the square of the speed, a low buffeting rumble that gusts, and a whistle in tight,
     fast turns and under load; all kept under 2 kHz in their centre;
   - the views: in FPV the motors are close and bright; in chase (or a replay camera) they are farther, darker and in more of the room's
     reverb, and the air is what one hears most;
   - the rivals (41-ia.js): one soft voice each, panned, filtered by distance, with the Doppler shift of their speed against the camera's
     (the speed of sound in game units: 343 m/s over the city's metres a unit), so a rival passing drops its note;
   - « Volume moteur » in the menu's Réglages (tarpin-volume-moteur, 0 to 1, 0.5 by default), on the motors and the rivals; the air stays.
   Everything is built once with the audio context (sonBuild, from initAudio); sonApply only moves AudioParams, and only when a value
   changed (sonSet), with no allocation a frame. sonBuild and sonApply take the context and the state as arguments, so the test renders the
   same graph in an OfflineAudioContext. Top-level names start with son / SON (one shared scope). */
const SON = {
  MOTOR: [0, 1, 0.55, 0.34, 0.2, 0.12, 0.07, 0.04, 0.02],            // harmonics of a motor voice (sine series): no sawtooth's 1/n tail up to Nyquist
  TROTT: [0, 1, 0.22, 0.08, 0.03],                        // the scooter's hub motor: rounder still
  SPREAD: [1, 1.0072, 0.9947, 1.0121],                    // the four motors a few cents apart: a beat of 1 to 3 Hz at hover, not a buzz
  TROTT_MIX: [0.4, 0.09, 0, 0],                           // the scooter: one motor, a faint second voice for a shallow beat (two equal voices pulse)
  VMAX: 9,                                                // game units a second where the air is « full » (an acro 5" flat out at real scale, manual flat out)
  K: 1.0,                                                 // the motors' overall level (at « Volume moteur » 1)
};
const son = { vol: (() => { const v = parseFloat(store.get('tarpin-volume-moteur')); return v >= 0 && v <= 1 ? v : 0.5; })(),
  st: { p: 0, loud: 0, high: false, rate: 1, sp: 0, vmax: SON.VMAX, load: 1, w: 0, wash: 0, prox: 0, brush: 0, canyon: 0, fpv: true, vol: 0.5, m: new Float32Array(4), riv: [0, 1, 2].map(() => ({ on: false, d: 99, dop: 1, pan: 0, p: 0 })) } };

function sonBuild(ctx, dest, wet, noise, lite = false) {      // lite (phones, LITE): one low-pass, no compressor of its own
  const g = (v = 0) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const bq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q !== undefined) b.Q.value = q; return b; };
  const wave = (h) => ctx.createPeriodicWave(new Float32Array(h.length), Float32Array.from(h), { disableNormalization: false });
  const src = (off) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, off); return s; };
  const W = { motor: wave(SON.MOTOR), trott: wave(SON.TROTT) };
  // motors -> two low-passes (24 dB/oct) -> level -> compressor -> out, and a send to the room
  const lp1 = bq('lowpass', 900, lite ? 0.5 : 0.55), lp2 = lite ? null : bq('lowpass', 900, 0.55), lvl = g(0), comp = lite ? g(1) : ctx.createDynamicsCompressor(), send = g(0.12);
  if (!lite) { comp.threshold.value = -30; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.25; }
  if (lp2) { lp1.connect(lp2); lp2.connect(lvl); } else lp1.connect(lvl); lvl.connect(comp); comp.connect(dest); comp.connect(send); if (wet) send.connect(wet);
  const osc = [], mg = [];
  for (let i = 0; i < 4; i++) { const o = ctx.createOscillator(); o.setPeriodicWave(W.motor); o.frequency.value = 120; const m = g(0.25); o.connect(m); m.connect(lp1); o.start(); osc.push(o); mg.push(m); }
  // the props' wash: soft noise round the blade note
  const washBp = bq('bandpass', 500, 0.7), washLp = bq('lowpass', 1300, 0.5), wash = g(0); src(0.3).connect(washBp); washBp.connect(washLp); washLp.connect(wash); wash.connect(comp);
  // the air: rush (band of noise rising with speed), rumble (low, gusting), whistle (narrow band in tight turns)
  const n1 = src(0.9), rushBp = bq('bandpass', 500, 0.6), rushLp = bq('lowpass', 1500, 0.5), rushLp2 = bq('lowpass', 1700, 0.5), rush = g(0); n1.connect(rushBp); rushBp.connect(rushLp); rushLp.connect(rushLp2); rushLp2.connect(rush); rush.connect(dest);
  const whBp = bq('bandpass', 900, 5), whLp = bq('lowpass', 1900, 0.5), whistle = g(0); n1.connect(whBp); whBp.connect(whLp); whLp.connect(whistle); whistle.connect(dest);
  const rumLp = bq('lowpass', 140, 0.7), gust = g(1), rumble = g(0); src(1.4).connect(rumLp); rumLp.connect(gust); gust.connect(rumble); rumble.connect(dest);
  for (const [f, a] of [[0.53, 0.28], [1.7, 0.16]]) { const l = ctx.createOscillator(); l.frequency.value = f; const lg = g(a); l.connect(lg); lg.connect(gust.gain); l.start(); }
  // the needles of a crown brushed (65-canopee.js): dry noise through a band round 2 kHz, cut above 5 kHz; its level flickers by frame (crackle).
  // Built the first time a crown is brushed (a noise source is never silent for the audio thread: it would cost in every level)
  const mkRs = () => { const rsHp = bq('highpass', 700, 0.6), rsBp = bq('bandpass', 2000, 0.9), rsLp = bq('lowpass', 5200, 0.5), rustle = g(0); src(2.1).connect(rsHp); rsHp.connect(rsBp); rsBp.connect(rsLp); rsLp.connect(rustle); rustle.connect(dest); return { rustle, rsBp }; };
  // the rivals: a voice each, filtered by distance and panned; built the first time a rival is heard (never for a flight without rivals)
  const mkRiv = () => [0, 1, 2].map(() => { const o = ctx.createOscillator(); o.setPeriodicWave(W.motor); o.frequency.value = 150; const lp = bq('lowpass', 800, 0.6), lv = g(0);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; o.connect(lp); lp.connect(lv); if (pan) { lv.connect(pan); pan.connect(comp); } else lv.connect(comp); o.start(); return { o, lp, lv, pan }; });
  return { W, osc, mg, lp1, lp2, lvl, send, wash, washBp, rush, rushBp, whistle, whBp, rumble, rumLp, rs: null, mkRs, riv: null, mkRiv, wave: 'motor', t0: -1, pSlow: 0, pPrev: 0, dyn: 0, last: new Float32Array(64).fill(NaN) };
}
/* an AudioParam moved only when its value changed by more than a hair (each call is an automation event for the audio thread) */
function sonSet(G, k, param, v, t, tau) { const L = G.last[k]; if (L === L && Math.abs(v - L) <= 0.004 * Math.abs(L) + 1e-5) return; G.last[k] = v; param.setTargetAtTime(v, t, tau); }

function sonApply(G, S, t) {
  const dt = G.t0 < 0 ? 0 : Math.min(0.1, Math.max(0, t - G.t0)); G.t0 = t;
  const on = S.loud > 0, p = on ? S.p : 0, vol = S.vol, rate = S.rate, hi = S.high, fpv = S.fpv;
  if (hi !== (G.wave === 'trott')) { G.wave = hi ? 'trott' : 'motor'; for (const o of G.osc) o.setPeriodicWave(hi ? G.W.trott : G.W.motor); }
  // the ear tires of what does not change: in steady flight the motors sink by up to 5 dB and come back with any move of the gas
  G.pSlow += (p - G.pSlow) * Math.min(1, dt / 1.4); const dp = dt > 0 ? Math.abs(p - G.pPrev) / dt : 0; G.pPrev = p;
  G.dyn = Math.max(G.dyn * Math.exp(-dt / 0.6), Math.min(1, Math.abs(p - G.pSlow) * 6 + dp * 0.25));
  const level = on ? vol * S.loud * SON.K * (0.012 + 0.036 * p) * (0.56 + 0.44 * G.dyn) : 0;
  for (let i = 0; i < 4; i++) {
    const m = hi ? p : S.m[i], f = (hi ? 150 + 250 * m : 78 + 185 * m) * rate * SON.SPREAD[i];
    sonSet(G, i, G.osc[i].frequency, Math.max(20, f), t, 0.03);
    sonSet(G, 4 + i, G.mg[i].gain, hi ? SON.TROTT_MIX[i] : 0.25 * (0.75 + 0.25 * Math.min(1.4, m / Math.max(0.05, p))), t, 0.05);
  }
  const can = S.canyon > 0 ? S.canyon : 0;
  const fc = ((hi ? 700 + 1100 * p : 520 + 1600 * p) + can * 190) * (fpv ? 1 : 0.68) * Math.min(1, 0.5 + 0.5 * rate);
  sonSet(G, 8, G.lp1.frequency, fc, t, 0.05); if (G.lp2) sonSet(G, 9, G.lp2.frequency, fc * 1.15, t, 0.05);
  sonSet(G, 10, G.lvl.gain, level, t, 0.06);
  sonSet(G, 11, G.send.gain, (fpv ? 0.12 : 0.5) + can * (fpv ? 0.44 : 0.28), t, 0.16);
  const washS = S.wash > 0 ? S.wash : 0;
  sonSet(G, 12, G.wash.gain, on && !hi ? vol * S.loud * (p * p * 0.05 + washS * 0.14) : 0, t, 0.05);
  sonSet(G, 13, G.washBp.frequency, (260 + 900 * p + washS * 340) * rate, t, 0.05);
  // the air: speed against the « full » speed (scaled to city or office), load in g over a level 1.3, turn rate over 1.2 rad/s, plus proximity whoosh
  const vmax = S.vmax > 0 ? S.vmax : SON.VMAX;
  const s = on ? Math.min(1.4, S.sp / vmax) : 0, gx = Math.min(1, Math.max(0, (S.load - 1.3) / 2.5)), tw = Math.min(1, Math.max(0, (S.w - 1.2) / 4.5)), prox = on && S.prox > 0 ? S.prox : 0;
  const airK = (hi ? 0.55 : 1) * (fpv ? 1 : 0.45 + 0.75 * Math.min(1, S.loud)), x = Math.min(1, s * 1.3) * Math.max(tw, gx);
  sonSet(G, 14, G.rush.gain, airK * 0.13 * s * s * (1 + 0.55 * prox), t, 0.1); sonSet(G, 15, G.rushBp.frequency, 280 + 820 * Math.min(1, s) + 260 * prox * Math.min(1, s), t, 0.1);
  sonSet(G, 16, G.rumble.gain, airK * 0.22 * Math.pow(s, 1.5) * (1 + 0.9 * gx + 0.35 * prox), t, 0.12); sonSet(G, 17, G.rumLp.frequency, 90 + 120 * Math.min(1, s), t, 0.2);
  sonSet(G, 18, G.whistle.gain, airK * 0.11 * x * x, t, 0.1); sonSet(G, 19, G.whBp.frequency, 620 + 760 * x, t, 0.1);
  // a crown brushed: level by frame with a random flicker (dry crackle), brighter with the speed
  const br = on && S.brush > 0 ? S.brush : 0;
  if (br > 0 && !G.rs) G.rs = G.mkRs();
  if (G.rs && (br > 0 || G.last[40] > 0)) { sonSet(G, 40, G.rs.rustle.gain, br > 0 ? 0.16 * br * (0.45 + 1.1 * Math.random()) : 0, t, br > 0 ? 0.012 : 0.08); sonSet(G, 41, G.rs.rsBp.frequency, 1500 + 1500 * Math.min(1, s), t, 0.05); }
  // the rivals
  if (!G.riv) { if (!on || !(S.riv[0].on || S.riv[1].on || S.riv[2].on)) return; G.riv = G.mkRiv(); }
  for (let i = 0; i < 3; i++) {
    const R = S.riv[i], V = G.riv[i], k = 20 + i * 4, live = on && R.on;
    const f = (78 + 185 * R.p) * rate * SON.SPREAD[i + 1] * R.dop;
    sonSet(G, k, V.o.frequency, Math.max(20, f), t, 0.04);
    sonSet(G, k + 1, V.lp.frequency, 260 + 2000 / (1 + 0.18 * R.d), t, 0.06);
    sonSet(G, k + 2, V.lv.gain, live ? vol * SON.K * 0.05 * Math.pow(Math.min(1, 1.6 / (0.6 + R.d)), 1.4) * (0.5 + R.p) : 0, t, 0.05);
    if (V.pan) sonSet(G, k + 3, V.pan.pan, R.pan * 0.85, t, 0.05);
  }
}

/* ---- the state of a frame, read from the game (no allocation) */
const _sonV = new V3(), _sonR = new V3();
function sonRead(S, power, loud, high, rate) {
  const d = drone, on = loud > 0, ac = settings.mode === 'acro' && !high;
  S.p = power; S.loud = loud; S.high = high; S.rate = rate; S.vol = son.vol;
  S.fpv = game.state === 'replay' ? !!rp.onboard : viewOf() === 'fpv';
  const scale = world.city && city.col ? city.col.S : 1;
  S.vmax = world.city ? 36 / scale : 14;
  S.sp = on ? d.vel.length() : 0; S.load = on && !high ? d.thrust / G : 1; S.w = on && !high ? Math.hypot(d.pr, d.rr, d.yawRate) : 0;
  S.wash = on && ac ? clamp(acro.washS, 0, 1) : 0;
  let prox = 0;
  if (world.city && world.groundAt && on && !high && !d.landed && S.sp > S.vmax * 0.25) {      // a city only: the office has no groundAt (and its room is all « near the ground »)
    const aglM = Math.max(0, (d.pos.y - (typeof groundUnder === 'function' ? groundUnder(d.pos) : world.groundAt(d.pos.x, d.pos.z))) * scale);
    if (aglM < 6) prox = Math.max(prox, 1 - aglM / 6);
    if (world.city && typeof archUnder === 'function' && archUnder(d.pos.x, d.pos.y, d.pos.z) !== null) prox = 1;
  }
  S.prox = prox;
  S.brush = typeof canop !== 'undefined' ? canop.snd : 0;
  S.canyon = typeof realisme !== 'undefined' ? realisme.canyon : 0;
  if (ac) {
    for (let i = 0; i < 4; i++) S.m[i] = acro.r[i];
    if (typeof realisme !== 'undefined' && realisme.bent > 0.05 && realisme.bentMot >= 0) S.m[realisme.bentMot] *= 1 + 0.12 * realisme.bent;
  } else { const MOT = ACRO.MOT, k = 0.012; for (let i = 0; i < 4; i++) S.m[i] = power * clamp(1 + k * (MOT[i][0] * d.rr - MOT[i][1] * d.pr) + 0.004 * MOT[i][2] * d.yawRate, 0.9, 1.1); }
  // the rivals, against the camera: distance, pan, Doppler (active in both play and replay)
  const bots = (game.state === 'play' || game.state === 'replay') && typeof ia !== 'undefined' && ia.bots ? ia.bots : null, c = 343 / scale;
  _sonR.setFromMatrixColumn(camera.matrixWorld, 0);
  for (let i = 0; i < 3; i++) {
    const R = S.riv[i], b = bots && bots[i];
    if (!b || !on || b.state === 'crash' || (b.mesh && !b.mesh.visible)) { R.on = false; continue; }
    _sonV.copy(b.pos).sub(camera.position); const dist = _sonV.length() || 1e-3; _sonV.multiplyScalar(1 / dist);
    const vs = -b.vel.dot(_sonV), vl = d.vel.dot(_sonV);                      // the source coming closer, the listener going towards it
    R.on = dist < 60; R.d = dist; R.dop = clamp((c + vl) / Math.max(c * 0.3, c - vs), 0.6, 1.7); R.pan = clamp(_sonV.dot(_sonR), -1, 1); R.p = clamp(b.thrust / (G * 2.2), 0, 1);
  }
  return S;
}
function sonFrame(power, loud, high, rate) { if (!audio.son) return; sonApply(audio.son, sonRead(son.st, power, loud, high, rate), audio.ctx.currentTime); }
function sonSetVol(v) { son.vol = clamp(v, 0, 1); store.set('tarpin-volume-moteur', String(son.vol)); const o = $('vol-moteur-out'); if (o) o.textContent = Math.round(son.vol * 100) + ' %'; }
{ const el = $('vol-moteur'); if (el) { el.value = String(Math.round(son.vol * 100)); $('vol-moteur-out').textContent = Math.round(son.vol * 100) + ' %'; el.addEventListener('input', (e) => sonSetVol(+e.target.value / 100)); } }
document.addEventListener('visibilitychange', () => { if (!audio.ctx) return; if (document.hidden) audio.ctx.suspend?.().catch?.(() => {}); else audio.ctx.resume?.().catch?.(() => {}); });      // a tab in the background makes no sound
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { son, SON, sonBuild, sonApply, sonRead, sonSetVol }); });
