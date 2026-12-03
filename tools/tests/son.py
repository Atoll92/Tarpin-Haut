# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/son.py   (SON_OUT=~/Downloads/Tarpin-Haut-visuels/10-son for the folder the owner listens to)
# The craft's sound (game-src/53-son.js) against the one before it (the motor of 02-drone.js up to 3 December 2026), rendered offline.
# Flights are stepped by the test (readInput + updateDrone at 1/120 s, a fake pad or radio), in « marseille » (1:4); every 1/60 s the
# state the sound reads is kept (sonRead: power, speed, load, turn rate, per-motor speeds). Each flight is then rendered twice in an
# OfflineAudioContext, through the game's own master bus (volume 0.8, the room's reverb, the master compressor), without the room tone:
#   avant  the old graph (four sawtooth, a triangle whine at 5.9 f, noise at 2.6 kHz), its code copied below;
#   apres  sonBuild / sonApply of the build under test, « Volume moteur » at its default unless VOL=.
# WAV files (10 s, 44.1 kHz, stereo) go to OUT/son/ (SON_OUT= another folder); the figures: RMS (dBFS), level in 2-5 kHz (dBFS) and its share
# of the energy, spectral centroid, and the time an offline render takes (the audio thread's cost). SCEN=a,b only those flights.
import json, os, base64, pathlib, wave
import numpy as np
SON_OUT = pathlib.Path(os.environ.get('SON_OUT', '/home/claude/test/son')); SON_OUT.mkdir(parents=True, exist_ok=True)
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(2500)
await page.evaluate("window.FAKE = { id: 'Manette de test (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [FAKE];")
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
VOL = os.environ.get('VOL', '')
await page.evaluate("""(() => { const G = __game; G.setAmbiance('jour'); G.setPlay('libre'); G.setCraft('quad'); G.setMode('assist'); G.startGame(); window.requestAnimationFrame = () => 0;
  window.S = {}; const d = G.drone, H = 1 / 120;
  S.y0 = d.pos.y + 80;
  S.fresh = () => { d.pos.y = S.y0; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.grounded = false; d.airT = 1; d.quat.set(0, 0, 0, 1); d.pitch = d.roll = 0; d.pr = d.rr = d.yawRate = 0; d.thrust = 9.81; G.proPidReset && G.proPidReset();
    if (G.settings.mode === 'acro') { G.acroNewPack(); const h = G.acroHover(), C = G.pro.cfg, c = C.idle + (1 - C.idle) * h; G.acro.r.fill(c * (1.15 - 0.15 * c)); G.acro.armed = true; } };
  S.power = () => G.settings.mode === 'acro' ? Math.min(1, Math.max(0, (G.acro.r[0] + G.acro.r[1] + G.acro.r[2] + G.acro.r[3]) / 4)) : Math.min(1, Math.max(0, d.thrust / (9.81 * 2.2)));
  // segs: [seconds, [lx, ly, rx, ry] (pad: yaw, gas up, roll, pitch forward) or for a radio [roll, pitch, gas -1..1, yaw]]
  S.fly = (o) => { const { mode, segs, cam = 'fpv', loud = 1, radio = false, car = false } = o; S.radio0 = S.radio0 === undefined ? G.pro.cfg.radio : S.radio0; G.pro.cfg.radio = radio ? 'aetr' : S.radio0;
    FAKE.id = radio ? 'Radio de test (Vendor: 1209 Product: 4f54)' : 'Manette de test (STANDARD GAMEPAD)'; FAKE.mapping = radio ? '' : 'standard';
    if (car) { G.setCraft('car'); G.settings.camCar = cam; } else { G.setCraft('quad'); G.setMode(mode); G.settings.cam = cam; }
    G.startGame(); if (!car) S.fresh(); const fr = []; let i = 0;
    for (const [sec, ax, gas] of segs) { FAKE.axes = radio ? ax.concat([0, 0, 0, 0]) : [ax[0], -ax[1], ax[2], -ax[3]]; FAKE.buttons[7] = { pressed: !!gas, value: gas || 0 };
      for (let k = 0; k < Math.round(sec * 120); k++, i++) { G.readInput(H); G.updateDrone(H); if (!car && d.pos.y < S.y0 - 75) d.pos.y = S.y0 - 75; if (d.state !== 'fly') { d.state = 'fly'; }
        if (i % 2 === 1) { const p = car ? 0.1 + 0.2 * d.vel.length() / (6.25 / 3.5) + 0.1 * Math.abs(G.input.throttle) : S.power(); const st = G.sonRead(G.son.st, p, car ? loud * 0.55 : loud, car, 1);
          fr.push({ p, loud: st.loud, high: car, sp: st.sp, load: st.load, w: st.w, fpv: st.fpv, m: Array.from(st.m), pr: d.pr, rr: d.rr, riv: null }); } } }
    return fr; };
})()""")
SCEN = [
  ('1-stationnaire', "S.fly({ mode: 'assist', segs: [[10, [0, 0, 0, 0]]] })"),
  ('2-acceleration', "S.fly({ mode: 'assist', segs: [[1, [0, 0, 0, 0]], [6, [0, 0, 0, 1]], [3, [0, 0, 0, 0]]] })"),
  ('3-virage-serre', "S.fly({ mode: 'manual', segs: [[2.5, [0, 0.55, 0, 1]], [5.5, [1, 0.7, 1, 1]], [2, [0, 0.4, 0, 0]]] })"),
  ('4-plongee', "S.fly({ mode: 'manual', segs: [[2.5, [0, 0.9, 0, 0]], [5, [0, -0.6, 0, 1]], [2.5, [0, 1, 0, -1]]] })"),
  ('5-acro', "S.fly({ mode: 'acro', radio: true, segs: [[1.5, [0, 0, -0.45, 0]], [1.2, [0, 0, 1, 0]], [0.5, [1, 0, -0.4, 0]], [0.6, [0, 0, -0.45, 0]], [0.25, [0, 1, -0.45, 0]], [2.2, [0, 0, 1, 0]], [0.7, [0, -1, 0.2, 0]], [1.4, [0, 0, -1, 0]], [1.65, [0, 0, 1, 0]]] })"),
  ('6-acceleration-poursuite', "S.fly({ mode: 'assist', cam: 'chase', loud: 0.7, segs: [[1, [0, 0, 0, 0]], [6, [0, 0, 0, 1]], [3, [0, 0, 0, 0]]] })"),
  ('7-rivaux-passent', "(() => { const fr = S.fly({ mode: 'assist', segs: [[10, [0, 0, 0, 0]]] }), c = 343 / 4; fr.forEach((f, k) => { const t = k / 60; f.riv = [0, 1, 2].map((i) => { const x = -30 + 9 * (t - 1.5 * i), z = 1.5 + 1.2 * i, d = Math.hypot(x, z), vs = -9 * x / d; return { on: d < 60, d, dop: Math.min(1.7, Math.max(0.6, c / Math.max(c * 0.3, c - vs))), pan: x / d, p: 0.55 }; }); }); return fr; })()"),
  ('8-trottinette', "S.fly({ car: true, cam: 'chase', loud: 1, segs: [[1, [0, 0, 0, 0], 0], [5, [0, 0, 0, 0], 1], [2, [1, 0, 0, 0], 1], [2, [0, 0, 0, 0], 0]] })"),
]
want = os.environ.get('SCEN')
if want: SCEN = [s for s in SCEN if any(w in s[0] for w in want.split(','))]
# the render: the master bus of initAudio, then either graph
await page.evaluate("""(() => {
  S.bus = (ctx) => { const sr = ctx.sampleRate, master = ctx.createGain(); master.gain.value = 0.8; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ir = ctx.createBuffer(2, sr * 0.7, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * (i < sr * 0.004 ? 0 : 1); }
    const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(master);
    const nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
    return { master, wet, nb }; };
  // the motor of 02-drone.js before 53-son.js, as it was (initAudio's motor part and setMotorSound), the time given instead of read
  S.oldBuild = (ctx, B) => { const { master, wet, nb } = B; const loop = () => { const n = ctx.createBufferSource(); n.buffer = nb; n.loop = true; n.start(); return n; };
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1400; filt.Q.value = 0.8;
    const gain = ctx.createGain(); gain.gain.value = 0; filt.connect(gain); gain.connect(master); gain.connect(wet);
    const oscs = [0, 9, -7, 14].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det * 5; o.connect(filt); o.start(); return o; });
    const whine = ctx.createOscillator(); whine.type = 'triangle'; const wg = ctx.createGain(); wg.gain.value = 0; whine.connect(wg); wg.connect(gain); whine.start();
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.5; const ng = ctx.createGain(); ng.gain.value = 0; loop().connect(nf); nf.connect(ng); ng.connect(master);
    return { oscs, gain, filt, ng, whine, wg }; };
  S.oldSet = (M, f0, t) => { const { p: power, loud, high } = f0, rate = 1, strain = Math.abs(f0.pr) + Math.abs(f0.rr);
    const f = (high ? 150 + power * 250 : 92 + power * 165) * rate;
    M.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * (i > 1 ? 2 : 1) * (1 + (i % 2 ? 1 : -1) * Math.min(0.06, strain * 0.01)), t, 0.035));
    M.whine.frequency.setTargetAtTime(f * 5.9, t, 0.035); M.wg.gain.setTargetAtTime(0.25 * power, t, 0.05);
    M.filt.frequency.setTargetAtTime(650 + power * 1700, t, 0.05);
    M.gain.gain.setTargetAtTime(loud * (0.016 + power * 0.03), t, 0.05); M.ng.gain.setTargetAtTime(loud * power * 0.04, t, 0.05); };
  S.render = async (fr, which, vol, lite = false) => { const sr = 44100, ctx = new OfflineAudioContext(2, sr * fr.length / 60, sr), B = S.bus(ctx), off = { on: false, d: 99, dop: 1, pan: 0, p: 0 };
    if (which === 'avant') { const M = S.oldBuild(ctx, B); fr.forEach((f, k) => S.oldSet(M, f, k / 60)); }
    else { const Gr = __game.sonBuild(ctx, B.master, B.wet, B.nb, lite), st = { m: new Float32Array(4), riv: [0, 1, 2].map(() => ({ ...off })) };
      fr.forEach((f, k) => { Object.assign(st, f, { rate: 1, vol, m: st.m, riv: st.riv }); for (let i = 0; i < 4; i++) st.m[i] = f.m[i]; for (let i = 0; i < 3; i++) Object.assign(st.riv[i], f.riv ? f.riv[i] : off); __game.sonApply(Gr, st, k / 60); }); }
    const t0 = performance.now(), buf = await ctx.startRendering(), ms = performance.now() - t0;
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, i16 = new Int16Array(n * 2); let clip = 0;
    for (let i = 0; i < n; i++) { const a = Math.max(-1, Math.min(1, L[i])), b = Math.max(-1, Math.min(1, R[i])); if (Math.abs(L[i]) > 1 || Math.abs(R[i]) > 1) clip++; i16[2 * i] = a * 32767; i16[2 * i + 1] = b * 32767; }
    const u8 = new Uint8Array(i16.buffer); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { b64: btoa(s), ms: Math.round(ms), sec: n / sr, clip }; };
})()""")
def metrics(x, sr=44100):
    m = x.mean(axis=1); rms = np.sqrt((m ** 2).mean()) + 1e-12
    # Welch-like: 4096-point Hann frames, power spectrum averaged
    N = 4096; w = np.hanning(N); frames = [m[i:i + N] * w for i in range(0, len(m) - N, N // 2)]
    P = np.mean([np.abs(np.fft.rfft(f)) ** 2 for f in frames], axis=0); fq = np.fft.rfftfreq(N, 1 / sr)
    band = P[(fq >= 2000) & (fq < 5000)].sum() / P.sum(); hi = P[fq >= 5000].sum() / P.sum()
    cen = (P * fq).sum() / P.sum()
    # loudness swing: RMS in 100 ms windows, 10th to 90th percentile
    win = sr // 10; seg = np.sqrt(np.array([(m[i:i + win] ** 2).mean() for i in range(0, len(m) - win, win)]) + 1e-12)
    sw = 20 * np.log10(np.percentile(seg, 90) / max(np.percentile(seg, 10), 1e-9))
    return {'rms_dbfs': round(20 * np.log10(rms), 1), 'band_2_5k_dbfs': round(20 * np.log10(rms * np.sqrt(band) + 1e-12), 1), 'band_2_5k_pct': round(100 * band, 1),
            'above_5k_pct': round(100 * hi, 2), 'centroid_hz': int(cen), 'swing_db': round(sw, 1)}
vol = float(VOL) if VOL else await page.evaluate("__game.son.vol")
results = {}
for name, js in SCEN:
    fr = await page.evaluate("JSON.stringify(" + js + ")"); frames = json.loads(fr)
    prof = {'top_speed': round(max(f['sp'] for f in frames), 2), 'max_load_g': round(max(f['load'] for f in frames), 2), 'max_turn_rad_s': round(max(f['w'] for f in frames), 2),
            'power_min_max': [round(min(f['p'] for f in frames), 2), round(max(f['p'] for f in frames), 2)]}
    await page.evaluate("(fr) => { S.fr = JSON.parse(fr); }", fr)
    res = {'vol': vol, 'flight': prof}
    for which in ['avant', 'apres']:
        r = await page.evaluate("S.render(S.fr, '%s', %s)" % (which, vol))
        raw = base64.b64decode(r['b64']); path = SON_OUT / f'{name}-{which}.wav'
        with wave.open(str(path), 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(raw)
        x = np.frombuffer(raw, dtype=np.int16).reshape(-1, 2).astype(np.float64) / 32768
        res[which] = dict(metrics(x), render_ms=r['ms'], clipped=r['clip'])
    results[name] = res
    print(name, json.dumps(res, ensure_ascii=False))
(SON_OUT / 'mesures.json').write_text(json.dumps(results, indent=1, ensure_ascii=False))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
# the audio thread on a phone's graph (LITE: one low-pass, no motor compressor), the last flight rendered again; and the time to build each graph
lite = await page.evaluate("S.render(S.fr, 'apres', %s, true).then((r) => r.ms)" % vol)
build = await J("""(() => { const ctx = new AudioContext(), B = S.bus(ctx), r = {}; let t = performance.now(); S.oldBuild(ctx, B); r.old_motor_ms = +(performance.now() - t).toFixed(2);
  t = performance.now(); __game.sonBuild(ctx, B.master, B.wet, B.nb); r.son_ms = +(performance.now() - t).toFixed(2); t = performance.now(); __game.sonBuild(ctx, B.master, B.wet, B.nb, true); r.son_lite_ms = +(performance.now() - t).toFixed(2);
  const ctx2 = new AudioContext(); t = performance.now(); const G2 = __game.sonBuild(ctx2, ctx2.destination, null, B.nb); G2.mkRiv(); r.son_with_rivals_ms = +(performance.now() - t).toFixed(2); ctx.close(); ctx2.close(); return r; })()""")
print('lite render ms (last flight)', lite, '| build', build)
# the main thread's share: sonRead + sonApply a frame, with the game's own audio context (opened here), speed and turn varying
cost = await J("""(() => { const G = __game; G.initAudio(); const A = G.audio; if (!A.son) return { error: 'no audio' }; const d = G.drone; G.setCraft('quad'); G.setMode('assist'); G.startGame();
  const t0 = A.ctx.currentTime; let t = performance.now(); const N = 6000; const ti = performance.now(); A.ctx.close(); A.ctx = null; A.son = null; G.initAudio(); const initMs = performance.now() - ti; t = performance.now();
  for (let i = 0; i < N; i++) { d.vel.set(Math.sin(i / 50) * 6, 0, 3); d.thrust = 9.81 * (1 + 0.5 * Math.sin(i / 30)); d.rr = Math.sin(i / 20) * 4; G.sonApply(A.son, G.sonRead(G.son.st, 0.4 + 0.3 * Math.sin(i / 40), 1, false, 1), t0 + i / 60); }
  const ms = (performance.now() - t) / N; return { ms_per_frame: +ms.toFixed(4), rivals_built: !!G.audio.son.riv, initAudio_ms: +initMs.toFixed(1) }; })()""")
print('main thread', cost)
