/* ------------------------------------------------------------------ « Clip 15 s »: the last fifteen seconds as a film ready to post (4 December 2026)
   The owner, for the Steam release: one key or button, in free flight or after a race, saves the last 15 seconds as a video for TikTok,
   Shorts or Reddit, with a small mark « TARPIN HAUT ». Free (it is marketing): not behind the « Passe Pilote Pro ».
   How: nothing is captured from the screen and no permission is asked. The flight recorder (06-replay.js) already holds the whole flight
   (craft, camera, events; the vehicles in 54-replay-vehicules.js, the rivals in 41-ia.js): the game goes into its replay, the renderer is set
   to the film's size, the replay is stepped a thirtieth of a second at a time however long each frame takes to draw (as « Export 4K » does,
   38-pro.js: pro.exp holds the frame loop), each frame goes through WebCodecs (H.264, else VP9) and the whole into an MP4 (vendor/mp4-muxer).
   The game waits behind a progress card (« Clip en cours… 40 % », a preview, Échap cancels); then it is back on the screen it came from
   (a flight comes back in the pause menu: the craft does not fly off by itself after a wait).
   - Format: upright 1080 × 1920 (phones' feeds, the default) or 1920 × 1080 (Réglages: « Clip 15 s : vertical / paysage »); 720 × 1280
     or 1280 × 720 under LITE. 30 images a second.
   - Camera: « comme en vol » by default: the pilot's own view with his flight screen (proDrawPilotHud) when the flight ended in FPV, else the
     replay's automatic director, with its slow motion on gates and crashes (the film is then a little longer than 15 s); or always one of them.
     From the replay itself, the 15 seconds that end where the replay stands, with the replay's camera.
   - Sound: the state of the sound is kept for each image (sonRead) and rendered once the length is known, in an OfflineAudioContext: the motors, the air and the rivals of 53-son.js
     (sonBuild/sonApply on that context, moved image by image with the values the replay gives) and the flight's sound effects logged by the
     recorder (gates, finish, knocks, crash, tricks…), played through blip/thud with `audio` pointed at the offline context for the call.
     Not in it: the ambiance beds (wind, sea, city), the places' music and sounds, the fanfare. Encoded as AAC where the browser can, else Opus.
   - The mark: « TARPIN HAUT » and the site under it (« sur Steam » in the desktop build), small, in a corner (landscape: bottom right; upright:
     on the left above the band where the apps print their caption).
   - Where the file goes: downloaded on the web (tarpin-haut-clip-<lieu>-<date>.mp4), into Vidéos › Tarpin Haut in the desktop build (its
     will-download, desktop/main.cjs); on a phone the share sheet with the file when the browser takes files (a tap on « Partager »: the sheet
     needs a fresh touch after the wait).
   - Without WebCodecs (old browsers): the live clip of 25-lien.js (12 s from now, MediaRecorder) as before.
   Keys: J (O and J were missing from GAME_KEYS: neither key did anything), the pad's R3 (button 11), « Clip » among the flight's buttons (now
   also on phones), « Clip 15 s » in the pause and result menus and in the replay's bar. Top-level names start with clip15 / CLIP15. */
const CLIP15 = { sec: 15, fps: 30, cap: 2.2, size: { v: [1080, 1920], h: [1920, 1080] }, lite: { v: [720, 1280], h: [1280, 720] }, sr: 48000 };
const clip15 = {
  x: null, last: null, file: null,
  fmt: store.get('tarpin-clip-format') === 'h' ? 'h' : 'v',
  cam: ['vue', 'auto', 'pilot'].includes(store.get('tarpin-clip-cam')) ? store.get('tarpin-clip-cam') : 'vue',
};
GAME_KEYS.add('KeyJ'); GAME_KEYS.add('KeyO');
const clip15Can = () => !!(window.VideoEncoder && window.VideoFrame);
const clip15Ready = () => !clip15.x && !pro.exp && !rp.film && (game.state === 'replay' || ((game.state === 'play' || game.state === 'paused' || game.state === 'finished') && hasReplay()));
function clip15Key() {
  if (clip15.x) { clip15.x.stop = true; return; }
  if (!clip15Can()) { if (game.state === 'play' || game.state === 'replay') clipToggle(); else toast('Ce navigateur ne sait pas écrire de vidéo image par image'); return; }
  if (!clip15Ready()) { if (game.state === 'play' && !hasReplay()) toast('Volez quelques secondes, puis J garde les 15 dernières en vidéo'); return; }
  clip15Make();
}

/* ---- the mark, in a corner */
function clip15Mark(g, W, H) {
  const u = Math.min(W, H) / 1080, up = H > W, title = MARQUE.toUpperCase(), sub = DESKTOP ? 'sur Steam' : SITE;
  g.save(); g.textBaseline = 'alphabetic';
  g.font = `800 ${(40 * u).toFixed(1)}px "Big Shoulders Display","Arial Narrow",sans-serif`; const tw = g.measureText(title).width;
  g.font = `${(17 * u).toFixed(1)}px "Share Tech Mono",ui-monospace,Menlo,monospace`; const sw = g.measureText(sub).width;
  const pad = 14 * u, bw = Math.max(tw, sw) + 2 * pad + 6 * u, bh = 82 * u, m = 30 * u;
  const x = up ? m : W - m - bw, y = up ? H * 0.78 - bh : H - m - bh;
  g.globalAlpha = 0.9; g.fillStyle = 'rgba(8,14,20,.5)'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, bw, bh, 8 * u); else g.rect(x, y, bw, bh); g.fill();
  g.fillStyle = '#17408b'; g.fillRect(x, y + 10 * u, 5 * u, bh - 20 * u);                       // the blue of the street plates (25-lien.js)
  g.fillStyle = '#f3efe4'; g.font = `800 ${(40 * u).toFixed(1)}px "Big Shoulders Display","Arial Narrow",sans-serif`; g.fillText(title, x + pad + 6 * u, y + 44 * u);
  g.fillStyle = 'rgba(243,239,228,.85)'; g.font = `${(17 * u).toFixed(1)}px "Share Tech Mono",ui-monospace,Menlo,monospace`; g.fillText(sub, x + pad + 6 * u, y + 68 * u);
  g.restore();
}

/* ---- the sound, offline: the motors and air of 53-son.js and the recorded effects, on an OfflineAudioContext moved image by image */
function clip15AudioMake(sec) {
  if (!window.OfflineAudioContext) return null;
  try {
    const sr = CLIP15.sr, ctx = new OfflineAudioContext(2, Math.ceil(sec * sr), sr);
    const master = ctx.createGain(); master.gain.value = 0.85;                       // the clip's own level: the player's volume or mute does not empty it
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
    const ir = ctx.createBuffer(2, Math.floor(sr * 0.7), sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * (i < sr * 0.004 ? 0 : 1); }
    const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(master);
    const nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const G = sonBuild(ctx, master, wet, nb, false);
    const A = { ctx, master, wet, nb, G, at: 0, n: 0 };
    A.P = new Proxy(ctx, { get(t, k) { if (k === 'currentTime') return A.at; const v = Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; } });      // what blip and thud read as « now »: the film's time
    return A;
  } catch (e) { console.error(e); return null; }
}
function clip15Motor() {                                                             // what frame() gives setMotorSound in the replay (04-game.js)
  const fly = drone.state === 'fly' && !rp.paused, dist = camera.position.distanceTo(drone.pos), rate = 0.55 + 0.45 * rp.slow * rp.speed;
  const loud = rp.onboard ? 1 : rp.pilot ? clamp(1.6 / (0.6 + dist), 0.25, 1) : clamp(1.3 / (0.4 + dist / rigScale()), 0.12, 1);
  if (isCar()) return [fly ? 0.08 + 0.3 * drone.vel.length() / (CAR.VMAX * carK() / 3.5) : 0, fly ? loud * 0.7 : 0, true, rate];
  return [fly ? motorPower() : 0, fly ? loud : 0, false, rate];
}
function clip15Sfx(A, k, arg) {
  const f = sfx[k]; if (typeof f !== 'function') return;
  const sv = { ctx: audio.ctx, master: audio.master, wet: audio.wet, noiseBuf: audio.noiseBuf };
  Object.assign(audio, { ctx: A.P, master: A.master, wet: A.wet, noiseBuf: A.nb });
  try { f(arg); A.n++; } catch (e) { console.warn('clip15 sfx', k, e); } finally { Object.assign(audio, sv); }
}
async function clip15AudioEncode(buf, frames) {
  if (!window.AudioEncoder || !window.AudioData || !buf) return null;
  let cfg = null, mux = '';
  for (const [codec, m] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const c = { codec, sampleRate: CLIP15.sr, numberOfChannels: 2, bitrate: 160000 }; try { if ((await AudioEncoder.isConfigSupported(c)).supported) { cfg = c; mux = m; break; } } catch { /* next */ } }
  if (!cfg) return null;
  const out = []; let err = null; const enc = new AudioEncoder({ output: (c, m) => out.push([c, m]), error: (e) => { err = e; } }); enc.configure(cfg);
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = Math.min(buf.length, frames), step = 1024;
  for (let o = 0; o < n; o += step) {
    const k = Math.min(step, n - o), d = new Float32Array(k * 2); d.set(L.subarray(o, o + k), 0); d.set(R.subarray(o, o + k), k);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: CLIP15.sr, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(o / CLIP15.sr * 1e6), data: d }); enc.encode(ad); ad.close();
  }
  await enc.flush(); enc.close(); if (err) throw err;
  return { chunks: out, codec: mux, cfg: cfg.codec };
}

/* ---- the card while it is written */
function clip15Ui(on, txt, pct) {
  const el = $('clip15'); el.hidden = !on; document.body.classList.toggle('clip15-on', !!on && !!clip15.x);
  if (txt != null) $('clip15-txt').textContent = txt;
  if (pct != null) $('clip15-fill').style.width = `${Math.round(clamp(pct, 0, 1) * 100)}%`;
}

/* ---- the film. opt: fmt 'v' | 'h', cam 'vue' | 'auto' | 'pilot', fps, w and h, sec, keep (no download: the blob is returned, for the tests) */
async function clip15Make(opt = {}) {
  if (!clip15Ready() || !clip15Can()) return null;
  const from = game.state, fmt = opt.fmt || clip15.fmt, fps = opt.fps || CLIP15.fps, sec = opt.sec || CLIP15.sec;
  const [W, H] = opt.w ? [opt.w, opt.h] : (LITE ? CLIP15.lite : CLIP15.size)[fmt === 'h' ? 'h' : 'v'];
  const X = clip15.x = { stop: false, now: 0, n: 0, from };
  // into the replay at once (the flight stops on the key, not after the encoder has answered), held still while the encoder is asked for
  const saved = from === 'replay' ? { t: rp.t, view: rp.view, paused: rp.paused, speed: rp.speed } : null;
  if (from !== 'replay') { startReplay(); if (game.state !== 'replay') { clip15.x = null; return null; } }
  rp.paused = true; clip15Ui(true, 'Clip en cours…', 0);
  let cfg = null;
  for (const codec of ['avc1.640028', 'avc1.4D0028', 'avc1.42E028', 'avc1.640033', 'vp09.00.40.08', 'vp09.00.41.08']) {
    const c = { codec, width: W, height: H, bitrate: opt.bitrate || Math.round(W * H * fps * 0.2), framerate: fps };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break; } } catch { /* next */ }
  }
  let MX = null; if (cfg) { try { MX = await import(new URL('vendor/mp4-muxer/mp4-muxer.mjs', document.baseURI).href); } catch (e) { console.error(e); } }
  if (!cfg || !MX || X.stop || game.state !== 'replay') { clip15Back(from, saved); clip15.x = null; clip15Ui(false); if (!X.stop) toast(!cfg ? 'Aucun encodeur vidéo utilisable dans ce navigateur' : 'Le module d\'écriture du film n\'a pas pu être chargé'); return null; }
  if (from === 'replay') rp.paused = saved.paused;
  const tEnd = from === 'replay' ? (rp.t > 3 ? rp.t : Math.min(rp.dur - 0.1, sec)) : rp.dur - 0.1, t0 = Math.max(0, tEnd - sec);
  const lastFpv = rec.data[(rec.n - 1) * RS + 25] > 0.5, want = opt.cam || clip15.cam;
  const view = from === 'replay' && want === 'vue' ? rp.view : want === 'pilot' || (want === 'vue' && lastFpv) ? 'pilot' : 'auto';
  if (rp.view !== view) rpSetCam(view);
  seekReplay(Math.max(0, t0 - 1 / fps), false); rp.shot = null; rp.paused = false; rp.speed = 1; $('banner').classList.remove('on'); osd.bannerT = 0;
  document.body.classList.add('clip15-on');

  const prev = $('clip15-prev'), pg = prev.getContext('2d'); prev.width = W >= H ? 320 : 180; prev.height = W >= H ? 180 : 320;
  const comp = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = comp.getContext('2d', { alpha: false });
  const vchunks = []; let err = null;
  const enc = new VideoEncoder({ output: (c, m) => vchunks.push([c, m]), error: (e) => { err = e; } }); enc.configure(cfg);
  const maxN = Math.ceil((tEnd - t0) * fps * CLIP15.cap) + fps, sndS = { ...son.st, m: new Float32Array(4), riv: son.st.riv.map((q) => ({ ...q })) }, snd = [], sfxQ = [];      // the sound's state of each image and the effects: rendered once the film's length is known
  const liveVol = audio.master ? audio.master.gain.value : 0; if (audio.master) audio.master.gain.setValueAtTime(0, audio.ctx.currentTime);      // the live sound is silent while the replay is stepped
  const pr = renderer.getPixelRatio(), times = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), uu = H > W ? W / 1080 * 1.1 : 0, ms0 = performance.now();
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  if (fx.composer) { fx.composer.setPixelRatio(1); fx.composer.setSize(W, H); } if (fx.lens) fx.lens.uniforms.uAspect.value = camera.aspect;
  pro.exp = X; X.now = last = performance.now();
  try {
    for (let i = 0; i < maxN && !X.stop && !err && game.state === 'replay'; i++) {
      const ev0 = rp.evI;
      X.now += 1000 / fps; frame(X.now); times.push(rp.t);
      g.drawImage(renderer.domElement, 0, 0, W, H);
      if (rp.pilot && typeof proDrawPilotHud === 'function') proDrawPilotHud(g, W, H, uu);
      clip15Mark(g, W, H);
      const vf = new VideoFrame(comp, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); X.n = i + 1;
      { const [p, l, hi, r] = clip15Motor(), S = sonRead(sndS, p, l, hi, r); snd.push({ ...S, m: Float32Array.from(S.m), riv: S.riv.map((q) => ({ ...q })) });
        for (let ei = ev0; ei < rp.evI && ei >= 0; ei++) { const e = rec.events[ei]; if (e[1][0] !== '@' && e[0] > rp.t - 0.3) sfxQ.push([i / fps, e[1], e[2]]); } }
      if (i % 3 === 0) { const pc = (rp.t - t0) / Math.max(0.1, tEnd - t0); clip15Ui(true, `Clip en cours… ${Math.min(99, Math.round(pc * 100))} %`, pc); if (i % 6 === 0) pg.drawImage(comp, 0, 0, prev.width, prev.height); }
      while (enc.encodeQueueSize > 3) await wait(4); await wait(0);
      if (rp.t >= tEnd - 0.25 / fps) break;
    }
  } finally {
    pro.exp = null; renderer.setPixelRatio(pr); resize(); last = performance.now();
    if (audio.master) audio.master.gain.setTargetAtTime(settings.muted ? 0 : (liveVol || settings.volume), audio.ctx.currentTime, 0.05);
    clip15Back(from, saved);
  }
  const msDraw = performance.now() - ms0;
  if (X.stop || err || X.n < fps) {
    try { enc.close(); } catch { /* closed */ } clip15.x = null; clip15Ui(false);
    if (err) { console.error(err); toast(`Le clip a échoué (${err.message || err})`); } else if (!X.stop) toast('Le clip est trop court'); else toast('Clip annulé');
    return null;
  }
  clip15Ui(true, 'Clip en cours… son et fichier', 1);
  try {
    await enc.flush(); enc.close(); if (err) throw err;
    let aud = null, msAudio = 0;
    const ta = performance.now(), A = clip15AudioMake(X.n / fps + 0.05);
    if (A) { try { for (let i = 0; i < snd.length; i++) sonApply(A.G, snd[i], i / fps); for (const [at, k, a] of sfxQ) { A.at = at; clip15Sfx(A, k, a); } const buf = await A.ctx.startRendering(); aud = await clip15AudioEncode(buf, Math.round(X.n / fps * CLIP15.sr)); } catch (e) { console.warn('clip15 audio', e); aud = null; } msAudio = performance.now() - ta; }
    const target = new MX.ArrayBufferTarget(), vc = cfg.codec.startsWith('avc') ? 'avc' : 'vp9';
    const muxer = new MX.Muxer({ target, video: { codec: vc, width: W, height: H, frameRate: fps }, audio: aud ? { codec: aud.codec, numberOfChannels: 2, sampleRate: CLIP15.sr } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    const ac = aud ? aud.chunks : []; let i = 0, j = 0;
    while (i < vchunks.length || j < ac.length) {
      if (j >= ac.length || (i < vchunks.length && vchunks[i][0].timestamp <= ac[j][0].timestamp)) { muxer.addVideoChunk(vchunks[i][0], vchunks[i][1]); i++; }
      else { muxer.addAudioChunk(ac[j][0], ac[j][1]); j++; }
    }
    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' }), d = new Date(), pad = (n) => String(n).padStart(2, '0');
    const P = drone.pos, where = world.city ? (placeName(P.x, P.z).split(', ')[0].replace(/^\d+\s*(bis|ter|[a-c])?\s+/i, '') || 'marseille') : (world.name || 'vol');
    const name = `tarpin-haut-clip-${plain(where).replace(/ /g, '-').slice(0, 32) || 'vol'}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.mp4`;
    const res = clip15.last = { name, frames: X.n, fps, w: W, h: H, codec: cfg.codec, audio: aud ? aud.cfg : null, sfx: A ? A.n : 0, bytes: blob.size, view, t0: times[0], t1: times[times.length - 1], tEnd, from, msDraw: Math.round(msDraw), msAudio: Math.round(msAudio), ms: Math.round(performance.now() - ms0) };
    clip15.x = null;
    if (opt.keep) { res.blob = blob; clip15Ui(false); return res; }
    clip15Save(blob, name, res);
    return res;
  } catch (e) { console.error(e); clip15.x = null; clip15Ui(false); toast(`Le clip a échoué (${e.message || e})`); return null; }
}
/* back to the screen the clip was asked from: a flight comes back paused, a result to its result, the replay where it was */
function clip15Back(from, saved) {
  document.body.classList.remove('clip15-on');
  if (game.state !== 'replay') return;
  if (from === 'replay') {
    if (saved.view !== rp.view) rpSetCam(saved.view); seekReplay(saved.t, false); rp.paused = saved.paused; rp.speed = saved.speed;
    $('rp-play').textContent = rp.paused ? 'Lecture' : 'Pause'; return;
  }
  livReplayEnd(); rp.onboard = false; rp.pilot = false; rp.view = 'auto'; rpPilotUi(); $('replay').hidden = true; restoreLive(rp.live);
  openMenu(from === 'play' ? 'pause' : rp.from);
}
function clip15Download(f) {
  const a = document.createElement('a'), url = URL.createObjectURL(f); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function clip15Save(blob, name, res) {
  const f = clip15.file = new File([blob], name, { type: 'video/mp4' }), mo = (blob.size / 1e6).toFixed(1), what = `${res.w} × ${res.h}, ${(res.frames / res.fps).toFixed(1)} s, ${mo} Mo${res.audio ? '' : ', sans le son'}`;
  if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {             // a phone: the share sheet needs a fresh touch after the wait
    $('clip15-share').hidden = false; $('clip15-save').hidden = false; $('clip15-stop').textContent = 'Fermer';
    clip15Ui(true, `Clip prêt (${what})`, 1); return;
  }
  clip15Ui(false); clip15Download(f);
  toast(`Clip prêt : ${DESKTOP ? 'enregistré dans Vidéos › Tarpin Haut' : 'téléchargé'} (${what})`, 4500);
}
function clip15Close() { clip15Ui(false); $('clip15-share').hidden = true; $('clip15-save').hidden = true; $('clip15-stop').textContent = 'Annuler (Échap)'; }
$('clip15-stop').addEventListener('click', () => { if (clip15.x) clip15.x.stop = true; else clip15Close(); });
$('clip15-save').addEventListener('click', () => { if (clip15.file) clip15Download(clip15.file); clip15Close(); });
$('clip15-share').addEventListener('click', async () => {
  const f = clip15.file; if (!f) return;
  try { await navigator.share({ files: [f], title: MARQUE, text: `${MARQUE} · ${DESKTOP ? 'sur Steam' : SITE}` }); clip15Close(); }
  catch (e) { if (!e || e.name !== 'AbortError') { clip15Download(f); clip15Close(); } }
});
window.addEventListener('keydown', (e) => {                                          // while it is written every key is the card's: Échap (or J) cancels
  if (clip15.x) { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyJ')) clip15.x.stop = true; return; }
  if (!$('clip15').hidden && e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); clip15Close(); }
}, true);
$('btn-clip15').addEventListener('click', () => clip15Key());
$('rp-clip15').addEventListener('click', (e) => { e.currentTarget.blur(); clip15Key(); });
function clip15Labels() {
  const f = $('btn-clip-fmt'), c = $('btn-clip-cam');
  f.textContent = clip15.fmt === 'h' ? 'Clip 15 s : paysage, 16:9' : 'Clip 15 s : vertical, pour téléphone';
  c.textContent = 'Clip 15 s : caméra ' + ({ vue: 'comme en vol', auto: 'montage auto', pilot: 'vue pilote' })[clip15.cam];
}
$('btn-clip-fmt').addEventListener('click', () => { clip15.fmt = clip15.fmt === 'h' ? 'v' : 'h'; store.set('tarpin-clip-format', clip15.fmt); clip15Labels(); });
$('btn-clip-cam').addEventListener('click', () => { const L = ['vue', 'auto', 'pilot']; clip15.cam = L[(L.indexOf(clip15.cam) + 1) % L.length]; store.set('tarpin-clip-cam', clip15.cam); clip15Labels(); });
clip15Labels();
{ const b = $('rp-clip15'); if (b && !clip15Can()) b.hidden = true; }
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { clip15, CLIP15, clip15Make, clip15Key, clip15Can, clip15Ready, clip15Mark }); });
