/* ------------------------------------------------------------------ settings and persistence */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage may be unavailable */ } },
};
const savedCraft = store.get('drone-bureau-engin');
const settings = {
  craft: savedCraft === 'plane' || savedCraft === 'car' ? savedCraft : 'quad', mode: 'assist', planeMode: store.get('drone-bureau-avion') === 'mouse' ? 'mouse' : 'keys',
  planeUpClimbs: store.get('drone-bureau-avion-haut') === 'monte', cam: 'fpv', camPlane: 'chase', camCar: 'chase', delivery: store.get('drone-bureau-livraison-on') === 'oui', play: store.get('drone-bureau-jeu') === 'course' ? 'course' : 'libre', muted: false, volume: (() => { const v = parseFloat(store.get('drone-bureau-volume')); return v >= 0 && v <= 1 ? v : 0.8; })(), dogAsleep: store.get('drone-bureau-chien') === 'dort', combat: store.get('drone-bureau-combat') === 'oui', streetNames: store.get('drone-bureau-rues') !== 'non',
};
const isPlane = () => settings.craft === 'plane', isCar = () => settings.craft === 'car';
const viewOf = () => (isPlane() ? settings.camPlane : isCar() ? settings.camCar : settings.cam);

/* ------------------------------------------------------------------ input: mouse aim, keyboard, gamepad, touch sticks
   Mouse aim, as in arcade flight games: the mouse moves an aim direction and the craft follows it.
   With pointer lock the mouse is relative; if the browser refuses the lock, the cursor's offset
   from the centre of the screen steers instead. */
const keys = new Set();
const input = { throttle: 0, yaw: 0, pitch: 0, roll: 0, brake: 0, boost: 0, lean: 0 };
const aim = { yaw: 0, pitch: 0 };                       // world angles of the aim direction
const mouse = { dx: 0, dy: 0, locked: false, wasLocked: false, nx: 0, ny: 0, seen: false };
const touchAxes = { lx: 0, ly: 0, rx: 0, ry: 0, active: false };
const touchBtn = { hop: false, boost: false, fire: false };      // the buttons beside the sticks: what Space, Shift and F do on a keyboard
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'KeyC', 'KeyM', 'KeyR', 'KeyN', 'Escape', 'KeyP', 'ShiftRight', 'KeyB', 'KeyL']);
window.addEventListener('keydown', (e) => {
  if (game.state === 'replay') { if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); replayKey(e.code); } return; }
  if (!GAME_KEYS.has(e.code) || e.metaKey || e.altKey || e.ctrlKey) return;
  if (game.state === 'play' || e.code === 'Escape') e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyC') toggleCam();
  else if (e.code === 'KeyM' && settings.craft === 'quad') nextMode();
  else if (e.code === 'KeyN') toggleSound();
  else if (e.code === 'KeyO') photoAsk();
  else if (e.code === 'KeyJ') clipToggle();
  else if (e.code === 'KeyB' && isCar() && game.state === 'play') sfx.bell();
  else if (e.code === 'KeyL' && world.city && game.state === 'play') nextAmbiance(true);
  else if (e.code === 'KeyK' && game.state === 'play' && livOn()) { livReset(); toast('Nouveau service : cinq minutes'); }
  else if (e.code === 'KeyX') circDrop();
  else if (e.code === 'KeyV' && game.state === 'play') livAgain();
  else if (e.code === 'Backspace' && game.state === 'play' && freeRoam()) circUndo();
  else if (e.code === 'KeyR' && game.state === 'play') respawnDrone(true);
  else if (e.code === 'Escape' || e.code === 'KeyP') { if (game.state === 'play') openMenu('pause'); else if (game.state === 'paused') resumeGame(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; }
  else { mouse.nx = (e.clientX / window.innerWidth) * 2 - 1; mouse.ny = (e.clientY / window.innerHeight) * 2 - 1; mouse.seen = true; }
});
document.addEventListener('pointerlockchange', () => {
  mouse.locked = document.pointerLockElement === canvas; mouse.dx = mouse.dy = 0;
  if (!mouse.locked && mouse.wasLocked && game.state === 'play') openMenu('pause');      // Esc releases the mouse: treat it as pause
  mouse.wasLocked = mouse.locked;
});
function lockMouse() {
  if (touchAxes.active) return;
  try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch { /* refused: the cursor-offset fallback takes over */ }
}
function unlockMouse() { mouse.wasLocked = false; try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* nothing to release */ } }

function bindStick(el, ax, ay) {
  const knob = el.querySelector('i'); let id = null;
  const set = (e) => {
    const r = el.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    touchAxes[ax] = x; touchAxes[ay] = -y; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; touchAxes[ax] = touchAxes[ay] = 0; knob.style.transform = ''; };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* not capturable */ } set(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
bindStick($('stick-l'), 'lx', 'ly'); bindStick($('stick-r'), 'rx', 'ry');
function bindTouchBtn(el, key) {
  let id = null;
  const end = (e) => { if (e.pointerId !== id) return; id = null; touchBtn[key] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* not capturable */ } touchBtn[key] = true; el.classList.add('on'); try { navigator.vibrate?.(8); } catch { /* no haptics */ } e.preventDefault(); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindTouchBtn($('tb-hop'), 'hop'); bindTouchBtn($('tb-boost'), 'boost'); bindTouchBtn($('tb-fire'), 'fire');
/* A finger still down when the menu or the replay hides the controls never sends its release there: let go of everything. */
function touchRelease() {
  touchAxes.lx = touchAxes.ly = touchAxes.rx = touchAxes.ry = 0; touchBtn.hop = touchBtn.boost = touchBtn.fire = false;
  for (const el of $('touch').children) { el.classList.remove('on'); const k = el.querySelector('i'); if (k) k.style.transform = ''; }
}
/* Which buttons the craft has: jump and turbo on the scooter, the throw when there is a bag on board or a cannon. */
function touchSync() {
  if (!touchAxes.active || $('touch').hidden) return;
  const car = isCar(), bag = livOn() && liv.state === 'drop' && !liv.shot, fire = bag || settings.combat, T = $('touch'), set = (el, show) => { if (el.hidden === show) el.hidden = !show; };
  set($('tb-hop'), car); set($('tb-boost'), car); set($('tb-fire'), fire); if (!fire) touchBtn.fire = false;
  if (T.classList.contains('air') === car) T.classList.toggle('air', !car);
  const f = $('tb-fire'), word = bag ? 'Lancer' : 'Tirer'; if (fire && f.textContent !== word) { f.textContent = word; f.setAttribute('aria-label', word); }
  if (car) { const b = $('tb-boost'), empty = !(drone.gauge > 0.01); if (b.classList.contains('empty') !== empty) b.classList.toggle('empty', empty); }
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !touchAxes.active) { touchAxes.active = true; if (game.state === 'play') $('touch').hidden = false; labelSticks(); }
}, true);

const dz = (v) => (Math.abs(v) < 0.1 ? 0 : (v - Math.sign(v) * 0.1) / 0.9);
const expo = (v) => v * (0.45 + 0.55 * v * v);                                              // gentle around the centre, full at the edge
const MOUSE_SENS = 0.0023;
let padPrev = [];
function readInput(dt) {
  const k = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  const plane = isPlane(), car = isCar(), planeMouse = plane && settings.planeMode === 'mouse', byMouse = !plane && !car && settings.mode === 'mouse', aimed = planeMouse || byMouse;
  // analogue sources
  let lx = 0, ly = 0, rx = 0, ry = 0, analog = false, gas = 0, brk = 0; let padHop = false, padBoost = false;
  pro.radio = false;
  try {
    const pad0 = proPad();                                                              // the radio the sticks were assigned on, otherwise the first device with four axes
    for (const gp of pad0 ? [pad0] : []) {
      const PR = !car && !plane ? proRadio(gp) : null;                                 // a radio with its sticks assigned: the four axes as they are, the gas over its whole travel
      if (PR) { lx = PR.yaw; ly = PR.thr * 2 - 1; rx = PR.roll; ry = PR.pitch; analog = true; pro.thr = PR.thr; pro.radio = true; padPrev = gp.buttons.map((x) => x.pressed); break; }
      // Mode 2, as in Liftoff and other FPV sims: left stick throttle and yaw, right stick pitch and roll.
      // Browsers without the standard layout (Firefox with a DualSense) put the right stick on axes 2 and 5, the triggers on 3 and 4.
      const raw = gp.mapping !== 'standard' && gp.axes.length >= 6, A = gp.axes, a = [A[0], A[1], A[2], raw ? A[5] : A[3]].map(dz);
      if (a[0] || a[1] || a[2] || a[3]) { lx = a[0]; ly = -a[1]; rx = a[2]; ry = -a[3]; analog = true; }
      const btn = (i) => gp.buttons[i] || { pressed: false, value: 0 };
      gas = raw ? Math.max(btn(7).value, (A[4] + 1) / 2 || 0) : btn(7).value; brk = raw ? Math.max(btn(6).value, (A[3] + 1) / 2 || 0) : btn(6).value;
      if (gas < 0.05) gas = 0; if (brk < 0.05) brk = 0; if (gas || brk) analog = true; padHop = btn(0).pressed || btn(1).pressed; padBoost = btn(4).pressed;
      const b = gp.buttons.map((x) => x.pressed), hit = (i) => b[i] && !padPrev[i];
      // Cross confirms, Circle goes back, Square resets to the last gate, Triangle changes the view, Options pauses
      if (game.state === 'play') {
        if (hit(2)) respawnDrone(true);
        if (hit(3)) toggleCam();
        if (hit(9)) openMenu('pause');
      } else if (game.state === 'paused') { if (hit(9) || hit(1) || hit(0)) resumeGame(); }
      else if (hit(0) && !$('menu').hidden && document.activeElement?.tagName !== 'SELECT') $('btn-play').click();
      padPrev = b; break;
    }
  } catch { /* gamepads can be blocked inside an embedded frame */ }
  if (touchAxes.lx || touchAxes.ly || touchAxes.rx || touchAxes.ry) { lx = touchAxes.lx; ly = touchAxes.ly; rx = touchAxes.rx; ry = touchAxes.ry; analog = true; }
  // look / aim deltas: mouse, cursor-offset fallback, arrow keys
  let lookX = mouse.dx * MOUSE_SENS, lookY = mouse.dy * MOUSE_SENS; mouse.dx = mouse.dy = 0;
  if (aimed) {
    if (!mouse.locked && mouse.seen && !touchAxes.active) { const f = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); lookX += expo(f(mouse.nx)) * 2.8 * dt; lookY += expo(f(mouse.ny)) * 1.7 * dt; }
    lookX += k('ArrowRight', 'ArrowLeft') * 2.0 * dt; lookY -= k('ArrowUp', 'ArrowDown') * 1.4 * dt;
  }
  const ramp = (cur, tgt, r = 7) => cur + clamp(tgt - cur, -r * dt, r * dt);                 // keys are on/off: ease them like a stick
  if (car) {                                                        // arrows or the left-hand keys: gas, brake and reverse, steering
    let t = clamp(k('ArrowUp', 'ArrowDown') + k('KeyW', 'KeyS'), -1, 1), st = clamp(k('ArrowRight', 'ArrowLeft') + k('KeyD', 'KeyA'), -1, 1);
    const trig = gas || brk;                                      // R2 gas, L2 brake then reverse, left stick steers (as in most racing games)
    if (analog) { if (trig) t = gas - brk; else if (ly) t = ly; if (lx || rx) st = lx || rx; }
    input.throttle = analog && (trig || ly) ? t : ramp(input.throttle, t, 9); input.roll = analog && (lx || rx) ? st : ramp(input.roll, st, 8); input.brake = keys.has('Space') || padHop || touchBtn.hop ? 1 : 0; input.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || padBoost || touchBtn.boost ? 1 : 0;
    input.lean = analog && Math.abs(ry) > 0.12 ? clamp(-ry * 1.15, -1, 1) : ramp(input.lean, k('KeyQ', 'KeyE'), 14);       // the rider's weight: back to lift the front wheel, forward for the rear one
  } else if (planeMouse) {
    if (analog) { lookX += expo(rx) * 2.4 * dt; lookY -= expo(ry) * 1.7 * dt; }
    aim.yaw -= lookX * 0.8; aim.pitch = clamp(aim.pitch - lookY * 0.8, -1.35, 1.35);
    drone.throttle = clamp(drone.throttle + (k('KeyW', 'KeyS') + ly) * 0.9 * dt, 0, 1);
    input.roll = 0; input.yaw = analog && lx ? lx : ramp(input.yaw, k('KeyD', 'KeyA'), 9);
  } else if (plane) {                                               // keyboard only: arrows are the stick, left hand has engine and rudder
    drone.throttle = clamp(drone.throttle + (k('KeyW', 'KeyS') + (analog ? ly : 0)) * 0.9 * dt, 0, 1);
    if (analog) { input.pitch = expo(ry); input.roll = expo(rx); input.yaw = expo(lx); }
    else { input.pitch = ramp(input.pitch, k('ArrowUp', 'ArrowDown'), 5); input.roll = ramp(input.roll, k('ArrowRight', 'ArrowLeft'), 5); input.yaw = ramp(input.yaw, k('KeyD', 'KeyA'), 6); }
  } else if (byMouse) {
    drone.yaw -= lookX; aim.pitch = clamp(aim.pitch - lookY, -1.0, 1.0);
    if (analog) { input.throttle = expo(ly); input.yaw = expo(lx); input.pitch = expo(ry); input.roll = expo(rx); }
    else {
      input.pitch = ramp(input.pitch, k('KeyW', 'KeyS')); input.roll = ramp(input.roll, k('KeyD', 'KeyA')); input.yaw = ramp(input.yaw, k('KeyE', 'KeyQ'));
      input.throttle = ramp(input.throttle, k('Space', 'ShiftLeft'));
    }
  } else if (analog) { const sh = pro.radio || settings.mode === 'acro' ? (v) => v : expo; aim.pitch = 0; input.throttle = sh(ly); input.yaw = sh(lx); input.pitch = sh(ry); input.roll = sh(rx); }      // a radio, or the acro mode with its own rates: the sticks as they are
  else {                                                          // keyboard layout of the first version: left hand gas and turn, arrows to move
    aim.pitch = 0;
    input.throttle = ramp(input.throttle, clamp(k('KeyW', 'KeyS') + k('Space', 'ShiftLeft'), -1, 1)); input.yaw = ramp(input.yaw, k('KeyD', 'KeyA'));
    input.pitch = ramp(input.pitch, k('ArrowUp', 'ArrowDown')); input.roll = ramp(input.roll, k('ArrowRight', 'ArrowLeft'));
  }
}
function labelSticks() {
  const [l, r] = isCar() ? ['Accélérer · freiner', 'Tourner'] : isPlane() ? (settings.planeMode === 'mouse' ? ['Moteur · dérive', 'Viser'] : ['Moteur · dérive', 'Manche']) : ['Gaz · rotation', 'Avancer · glisser'];
  $('stick-l').querySelector('span').textContent = l; $('stick-r').querySelector('span').textContent = r;
}

/* ------------------------------------------------------------------ sound: everything is synthesised
   Dry sounds go to the master bus and to a small-room reverb, so barks and impacts sit in the office. */
const audio = { ctx: null, master: null, motor: null, wet: null };
function initAudio() {
  if (audio.ctx) { audio.ctx.resume?.(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC(), sr = ctx.sampleRate;
    const master = ctx.createGain(); master.gain.value = settings.muted ? 0 : settings.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
    // reverb: decaying noise as the impulse of a furnished room
    const ir = ctx.createBuffer(2, sr * 0.7, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * (i < sr * 0.004 ? 0 : 1); }
    const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(master);
    const nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const loop = () => { const n = ctx.createBufferSource(); n.buffer = nb; n.loop = true; n.start(); return n; };
    // motors: four detuned saws, a higher whine, and prop wash
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1400; filt.Q.value = 0.8;
    const gain = ctx.createGain(); gain.gain.value = 0; filt.connect(gain); gain.connect(master); gain.connect(wet);
    const oscs = [0, 9, -7, 14].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det * 5; o.connect(filt); o.start(); return o; });
    const whine = ctx.createOscillator(); whine.type = 'triangle'; const wg = ctx.createGain(); wg.gain.value = 0; whine.connect(wg); wg.connect(gain); whine.start();
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.5; const ng = ctx.createGain(); ng.gain.value = 0; loop().connect(nf); nf.connect(ng); ng.connect(master);
    // room tone: ventilation rumble and a faint mains hum
    const tf = ctx.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 220; const tg = ctx.createGain(); tg.gain.value = 0.05; loop().connect(tf); tf.connect(tg); tg.connect(master);
    const hum = ctx.createOscillator(); hum.frequency.value = 100; const hg = ctx.createGain(); hg.gain.value = 0.004; hum.connect(hg); hg.connect(master); hum.start();
    Object.assign(audio, { ctx, master, wet, motor: { oscs, gain, filt, ng, whine, wg }, noiseBuf: nb });
  } catch { /* no audio available */ }
}
function setMotorSound(power, loud, plane = false, rate = 1) {
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime, f = (plane ? 150 + power * 250 : 92 + power * 165) * rate, strain = Math.abs(drone.pr) + Math.abs(drone.rr);
  a.motor.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * (i > 1 ? 2 : 1) * (1 + (i % 2 ? 1 : -1) * Math.min(0.06, strain * 0.01)), t, 0.035));
  a.motor.whine.frequency.setTargetAtTime(f * 5.9, t, 0.035); a.motor.wg.gain.setTargetAtTime(0.25 * power, t, 0.05);
  a.motor.filt.frequency.setTargetAtTime(650 + power * 1700, t, 0.05);
  a.motor.gain.gain.setTargetAtTime(loud * (0.016 + power * 0.03), t, 0.05); a.motor.ng.gain.setTargetAtTime(loud * power * 0.04, t, 0.05);
}
function out(node, wetAmt = 0.6) { node.connect(audio.master); if (wetAmt) { const g = audio.ctx.createGain(); g.gain.value = wetAmt; node.connect(g); g.connect(audio.wet); } }
function blip(freq, dur, type = 'sine', vol = 0.2, slide = 0, when = 0, wetAmt = 0.5) {
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime + when, o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(g, wetAmt); o.start(t); o.stop(t + dur + 0.05);
}
function thud(vol = 0.3, dur = 0.16, freq = 500, type = 'lowpass') {
  const a = audio; if (!a.ctx) return;
  const t = a.ctx.currentTime, s = a.ctx.createBufferSource(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
  s.buffer = a.noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); out(g, 0.7); s.start(t, Math.random() * 0.5, dur + 0.05);
}
const near = (d) => clamp(2.2 / (1 + d), 0.2, 1);
const sfx = {
  gate() { blip(660, 0.12, 'triangle', 0.2); blip(990, 0.2, 'triangle', 0.18, 0, 0.085); blip(1320, 0.3, 'sine', 0.08, 0, 0.17); },
  finish() { [523, 659, 784, 1047, 1319].forEach((f, i) => blip(f, 0.32, 'triangle', 0.2, 0, i * 0.1)); },
  bump(v) { thud(clamp(v * 0.12, 0.08, 0.4), 0.13, 800); blip(140, 0.08, 'sine', clamp(v * 0.05, 0.03, 0.15), -60); },
  hop() { blip(240, 0.09, 'triangle', 0.07, 160); },
  tier(n) { blip(520 + n * 190, 0.12, 'square', 0.05, 220); blip(780 + n * 280, 0.16, 'triangle', 0.08, 0, 0.05); },
  turbo(n) { thud(0.22 + 0.06 * n, 0.5, 1500, 'bandpass'); blip(180, 0.45, 'sawtooth', 0.07, 420 + 160 * n); blip(660 + 110 * n, 0.2, 'triangle', 0.09, 300, 0.04); },
  skid(v) { thud(0.05 + 0.04 * v, 0.1, 3200 + 900 * v, 'highpass'); },
  near() { thud(0.12, 0.16, 2200, 'bandpass'); blip(1180, 0.09, 'triangle', 0.06, 500); },
  sardine(n) { blip(740 * Math.pow(1.0595, Math.min(12, n - 1)), 0.09, 'triangle', 0.09, 60); },
  trick() { thud(0.12, 0.22, 2400, 'bandpass'); blip(420, 0.2, 'sine', 0.06, 520); },
  pad() { blip(330, 0.3, 'sawtooth', 0.06, 900); blip(990, 0.25, 'triangle', 0.1, 600, 0.03); thud(0.2, 0.3, 1800, 'bandpass'); },
  ramp() { thud(0.25, 0.14, 500); blip(200, 0.25, 'triangle', 0.08, 500); },
  oops() { blip(300, 0.3, 'sawtooth', 0.08, -180); thud(0.25, 0.2, 700); },
  bell() { blip(2090, 0.5, 'sine', 0.16, 0); blip(2640, 0.6, 'sine', 0.1, 0, 0.012); blip(2090, 0.5, 'sine', 0.14, 0, 0.19); blip(2640, 0.6, 'sine', 0.09, 0, 0.2); },
  crash() { thud(0.55, 0.45, 1800); thud(0.3, 0.2, 4200, 'highpass'); blip(180, 0.4, 'sawtooth', 0.12, -120); },
  bark() {
    const v = near(Math.hypot(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z));
    for (const w of [0, 0.2]) { blip(470, 0.1, 'sawtooth', 0.26 * v, -250, w, 0.9); blip(235, 0.13, 'square', 0.1 * v, -100, w, 0.9); blip(900, 0.05, 'sawtooth', 0.07 * v, -400, w, 0.9); }
    thud(0.1 * v, 0.09, 1400);
  },
  paw(d) { thud(0.05 * near(d), 0.035, 2400, 'highpass'); },
  caught() { blip(300, 0.3, 'sawtooth', 0.2, -160); thud(0.3, 0.2, 900); },
  ui() { blip(520, 0.05, 'triangle', 0.08, 0, 0, 0); },
  launch() { thud(0.3, 0.25, 2600, 'bandpass'); blip(220, 0.25, 'sawtooth', 0.1, 380); },
};
function setVolume(v) {                                              // the slider of the menu: everything the game plays goes through it
  settings.volume = clamp(v, 0, 1); store.set('drone-bureau-volume', String(settings.volume)); if (v > 0 && settings.muted) { settings.muted = false; $('btn-snd').textContent = 'Son'; }
  if (audio.master) audio.master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, audio.ctx.currentTime, 0.03); $('vol-out').textContent = Math.round(settings.volume * 100) + ' %';
}
function toggleSound() {
  settings.muted = !settings.muted;
  if (audio.master) audio.master.gain.value = settings.muted ? 0 : settings.volume;
  $('btn-snd').textContent = settings.muted ? 'Son coupé' : 'Son';
}

/* ------------------------------------------------------------------ the craft: a cinewhoop drone or a tiny RC plane
   One object carries whichever craft is flown, so gates, dog, camera and HUD treat both alike. */
const DRONE_R = 0.13, PLANE_R = 0.04, CAR_R = 0.05;
const craftR = () => (isPlane() ? PLANE_R : isCar() ? CAR_R : DRONE_R);
const drone = {
  pos: new V3(), vel: new V3(), quat: new THREE.Quaternion(), yaw: 0, pitch: 0, roll: 0, pr: 0, rr: 0, yawRate: 0, omega: new V3(),
  thrust: 0, throttle: 0, state: 'fly', landed: true, grounded: false, airT: 0, spin: new V3(), t: 0, shake: 0, autoLift: 0, launchCd: 0, stall: false, bank: 0,
  steer: 0, slip: 0, camYaw: 0,
  group: new THREE.Group(), quadG: new THREE.Group(), planeG: new THREE.Group(), carG: new THREE.Group(), props: [], surf: {}, wheels: [],
};
function buildQuad() {
  const g = drone.quadG; drone.group.add(g);
  const carbon = flat(0x14161a, 0.38, 0.45), duct = flat(0x202328, 0.5, 0.1), accent = flat(0xff7a1a, 0.42, 0.1), metal = flat(0xa3a8ae, 0.28, 1), dark = flat(0x0c0d0f, 0.3, 0.2);
  const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; g.add(m); return m; };
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
  add(rb(0.066, 0.004, 0.15, 0.0018), carbon, 0, -0.004, 0); add(rb(0.048, 0.003, 0.108, 0.0014), carbon, 0, 0.022, 0.004);
  for (const sx of [-0.019, 0.019]) for (const sz of [-0.044, 0.05]) add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.026, 8), accent, sx, 0.009, sz, false);
  add(new THREE.BoxGeometry(0.032, 0.012, 0.032), flat(0x1c3a2a, 0.6), 0, 0.006, 0.008, false);                    // flight controller stack
  add(rb(0.036, 0.025, 0.08, 0.004), flat(0x25282d, 0.5), 0, 0.0365, 0.014); add(new THREE.BoxGeometry(0.0365, 0.014, 0.03), accent, 0, 0.036, 0.03, false);
  add(new THREE.BoxGeometry(0.04, 0.028, 0.014), dark, 0, 0.036, 0.0, false);                                        // battery strap
  add(rb(0.032, 0.026, 0.022, 0.004), dark, 0, 0.036, -0.058); const lens = add(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16), metal, 0.006, 0.038, -0.071); lens.rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.0075, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0x070a12, roughness: 0.02, clearcoat: 1 }), 0.006, 0.038, -0.073, false);
  const pod = add(rb(0.018, 0.018, 0.016, 0.003), dark, 0, 0.008, -0.078); pod.rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    const an = new THREE.Group(); an.position.set(sx * 0.018, 0.024, 0.05); an.rotation.set(0.5, 0, -sx * 0.45); g.add(an);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.07, 5), dark); st.position.y = 0.035; an.add(st);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 6), accent); tip.position.y = 0.07; an.add(tip);
  }
  drone.discMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf0, transparent: true, opacity: 0.0, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false });
  drone.bladeMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.45, transparent: true, opacity: 1 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = sx * 0.074, z = sz * 0.074;
    const arm = add(new THREE.BoxGeometry(0.013, 0.005, 0.105), carbon, x / 2, -0.004, z / 2); arm.rotation.y = Math.atan2(x, z);
    add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.013, 16), metal, x, 0.005, z); add(new THREE.CylinderGeometry(0.006, 0.0115, 0.004, 16), accent, x, 0.0135, z, false);
    const shell = add(new THREE.CylinderGeometry(0.0525, 0.0495, 0.03, 36, 1, true), duct, x, 0.012, z); shell.material.side = THREE.DoubleSide;
    for (const [yy, rr] of [[0.027, 0.0525], [-0.003, 0.0495]]) add(new THREE.TorusGeometry(rr, 0.0032, 8, 36), duct, x, yy, z).rotation.x = Math.PI / 2;
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5, st = add(new THREE.BoxGeometry(0.04, 0.003, 0.004), duct, x + Math.cos(a) * 0.031, -0.001, z + Math.sin(a) * 0.031, false); st.rotation.y = -a; }
    const disc = add(new THREE.CircleGeometry(0.046, 24), drone.discMat, x, 0.021, z, false); disc.rotation.x = -Math.PI / 2;
    const hub = new THREE.Group(); hub.position.set(x, 0.019, z); g.add(hub);
    for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.0014, 0.011), drone.bladeMat); bl.position.set(Math.cos(k * 2.094) * 0.023, 0, Math.sin(k * 2.094) * 0.023); bl.rotation.set(0.25, -k * 2.094, 0); hub.add(bl); }
    drone.props.push({ blade: hub, dir: sx * sz });
  }
  const led = (c, x, z, w) => add(new THREE.BoxGeometry(w, 0.003, 0.004), new THREE.MeshStandardMaterial({ color: 0, emissive: c, emissiveIntensity: 6 }), x, 0.0, z, false);
  led(0xff2a1a, 0, 0.076, 0.04); led(0xffffff, 0, -0.07, 0.018);
  drone.glow = new THREE.PointLight(0xff7a1a, 0.3, 1.3, 2); drone.glow.position.set(0, -0.03, 0); g.add(drone.glow);
}
/* A micro RC plane, 26 cm of wingspan: foam airframe, high wing with dihedral, moving control surfaces. */
function buildPlane() {
  const g = drone.planeG; drone.group.add(g); g.scale.setScalar(0.5);
  const foam = flat(0xf1eee6, 0.7), orange = flat(0xff7a1a, 0.5), dark = flat(0x16181b, 0.4, 0.2), S = drone.surf;
  const add = (parent, geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; parent.add(m); return m; };
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
  const body = add(g, new THREE.CapsuleGeometry(0.015, 0.1, 6, 14), foam, 0, 0, -0.01); body.rotation.x = Math.PI / 2; body.scale.set(0.9, 1, 1.15);
  const boom = add(g, new THREE.CylinderGeometry(0.004, 0.011, 0.11, 10), foam, 0, 0.002, 0.095); boom.rotation.x = Math.PI / 2;
  add(g, new THREE.ConeGeometry(0.012, 0.028, 14), orange, 0, 0, -0.088).rotation.x = -Math.PI / 2;                 // spinner
  add(g, new THREE.SphereGeometry(0.012, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0x0b1018, roughness: 0.05, clearcoat: 1 }), 0, 0.014, -0.03).scale.set(0.9, 0.8, 2.1);
  for (const sx of [-1, 1]) {                                     // wing halves with dihedral
    const w = new THREE.Group(); w.position.set(0, 0.02, -0.012); w.rotation.z = sx * 0.1; g.add(w);
    add(w, rb(0.13, 0.0045, 0.042, 0.002), foam, sx * 0.065, 0, -0.006); add(w, rb(0.028, 0.005, 0.043, 0.002), orange, sx * 0.118, 0, -0.006, false);
    const ail = new THREE.Group(); ail.position.set(sx * 0.075, 0, 0.016); w.add(ail); add(ail, rb(0.085, 0.003, 0.016, 0.001), orange, 0, 0, 0.008, false); S[sx < 0 ? 'ailL' : 'ailR'] = ail;
    add(w, new THREE.SphereGeometry(0.003, 8, 6), new THREE.MeshStandardMaterial({ color: 0, emissive: sx < 0 ? 0xff2a1a : 0x2aff6a, emissiveIntensity: 5 }), sx * 0.131, 0, -0.006, false);
    add(g, new THREE.CylinderGeometry(0.0012, 0.0012, 0.03, 5), dark, sx * 0.02, -0.024, -0.03, false).rotation.z = sx * 0.5;
    add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.004, 14), dark, sx * 0.027, -0.037, -0.03).rotation.z = Math.PI / 2;
  }
  add(g, rb(0.1, 0.003, 0.02, 0.001), foam, 0, 0.004, 0.128); S.elev = new THREE.Group(); S.elev.position.set(0, 0.004, 0.138); g.add(S.elev); add(S.elev, rb(0.1, 0.003, 0.016, 0.001), orange, 0, 0, 0.008, false);
  add(g, rb(0.003, 0.04, 0.022, 0.001), foam, 0, 0.026, 0.128); S.rud = new THREE.Group(); S.rud.position.set(0, 0.026, 0.139); g.add(S.rud); add(S.rud, rb(0.003, 0.04, 0.016, 0.001), orange, 0, 0, 0.008, false);
  S.disc = add(g, new THREE.CircleGeometry(0.034, 24), new THREE.MeshStandardMaterial({ color: 0xe6ecf0, transparent: true, opacity: 0, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false }), 0, 0, -0.094, false);
  S.prop = new THREE.Group(); S.prop.position.set(0, 0, -0.092); g.add(S.prop);
  for (const sx of [-1, 1]) { const bl = add(S.prop, new THREE.BoxGeometry(0.03, 0.007, 0.0015), dark, sx * 0.016, 0, 0, false); bl.rotation.x = sx * 0.3; }
  S.bladeMat = dark;
}
/* The ground craft: an electric scooter and its rider (it replaced the RC buggy). */
function buildCar() {
  // The ground craft is an electric scooter with its rider, in the colours of Marseille: sky blue and white, a touch of pastis yellow.
  const root = drone.carG; drone.group.add(root); const g = new THREE.Group(); g.position.y = -CAR_R; root.add(g); const B = drone.carBody = new THREE.Group(); g.add(B);
  const sky = flat(0x2fa8e0, 0.45, 0.1), white = flat(0xf4f1ea, 0.5), yellow = flat(0xffc629, 0.5), navy = flat(0x1c2b4a, 0.7), skin = flat(0xc98d62, 0.75), dark = flat(0x15171a, 0.5, 0.3), tyre = flat(0x0d0e10, 0.95), metal = flat(0xb9c0c6, 0.3, 0.8);
  const add = (parent, geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; parent.add(m); return m; };
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r), WR = 0.027;
  // deck, grip tape with a yellow line, rear mudguard and its light
  const DK = drone.deckG = new THREE.Group(); DK.position.set(0, 0, -0.1); B.add(DK);                 // the deck swings about the stem in a tailwhip
  add(DK, rb(0.046, 0.012, 0.2, 0.005), sky, 0, 0.034, 0.112); add(DK, rb(0.04, 0.002, 0.15, 0.0008), dark, 0, 0.0408, 0.112, false); add(DK, new THREE.BoxGeometry(0.006, 0.0006, 0.15), yellow, 0, 0.0421, 0.112, false);
  const fender = add(DK, new THREE.CylinderGeometry(WR + 0.006, WR + 0.006, 0.02, 14, 1, true, 0, Math.PI * 0.62), sky, 0, WR, 0.208); fender.rotation.z = Math.PI / 2; fender.rotation.y = Math.PI / 2; fender.material.side = THREE.DoubleSide;
  drone.tail = add(DK, new THREE.BoxGeometry(0.014, 0.005, 0.003), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xff2010, emissiveIntensity: 2.5 }), 0, 0.058, 0.234, false);
  const wheel = (parent, z) => { const spin = new THREE.Group(); spin.position.set(0, WR, z); parent.add(spin); add(spin, new THREE.CylinderGeometry(WR, WR, 0.014, 20), tyre, 0, 0, 0).rotation.z = Math.PI / 2; add(spin, new THREE.CylinderGeometry(WR * 0.55, WR * 0.55, 0.0145, 6), white, 0, 0, 0, false).rotation.z = Math.PI / 2; return spin; };
  // the front end turns as one: wheel, fork, stem, bars
  const fork = drone.fork = new THREE.Group(); fork.position.set(0, 0, -0.1); B.add(fork);
  drone.wheels.length = 0; drone.wheels.push({ spin: wheel(fork, -0.012), front: true }, { spin: wheel(DK, 0.208), front: false });
  const stem = add(fork, new THREE.CylinderGeometry(0.006, 0.007, 0.235, 8), white, 0, 0.158, 0.012); stem.rotation.x = 0.1;
  for (const sx of [-1, 1]) add(fork, new THREE.BoxGeometry(0.003, 0.05, 0.008), white, sx * 0.01, 0.045, -0.006, false);
  const bar = add(fork, new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 8), dark, 0, 0.275, 0.024); bar.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) { const gr = add(fork, new THREE.CylinderGeometry(0.0065, 0.0065, 0.03, 8), sky, sx * 0.052, 0.275, 0.024, false); gr.rotation.z = Math.PI / 2; }
  add(fork, rb(0.022, 0.012, 0.008, 0.002), dark, 0, 0.268, 0.016, false); add(fork, new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xfff4d8, emissiveIntensity: 6 }), 0, 0.2, -0.002, false);
  // turbo flame behind the rear wheel
  const flame = drone.flame = add(B, new THREE.ConeGeometry(0.016, 0.11, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0.03, 0.19, false); flame.rotation.x = Math.PI / 2; flame.visible = false;
  // the rider: jersey white and sky, navy shorts, cap worn backwards, sunglasses; limbs are posed every frame
  const R = new THREE.Group(); B.add(R); const limb = (mat, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 1, 8), mat); m.castShadow = true; R.add(m); return m; }, joint = (mat, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat); R.add(m); return m; };
  const torso = new THREE.Group(); R.add(torso);
  add(torso, rb(0.078, 0.118, 0.042, 0.016), white, 0, 0.062, 0); add(torso, rb(0.08, 0.026, 0.044, 0.01), sky, 0, 0.078, 0, false); add(torso, rb(0.072, 0.05, 0.046, 0.014), navy, 0, -0.008, 0);
  add(torso, new THREE.BoxGeometry(0.02, 0.02, 0.002), yellow, 0, 0.082, -0.0225, false);
  const head = new THREE.Group(); head.position.set(0, 0.158, -0.004); torso.add(head);
  add(head, new THREE.CylinderGeometry(0.011, 0.012, 0.02, 8), skin, 0, -0.03, 0, false); add(head, new THREE.SphereGeometry(0.029, 14, 10), skin, 0, 0, 0);
  add(head, new THREE.SphereGeometry(0.0305, 14, 8, 0, 6.2832, 0, 1.45), sky, 0, 0.003, 0.001, false); add(head, rb(0.036, 0.004, 0.03, 0.0015), sky, 0, 0.008, 0.036, false);
  add(head, rb(0.05, 0.011, 0.006, 0.002), dark, 0, 0.001, -0.027, false);
  drone.rig = { R, torso, head, thigh: [limb(navy, 0.016), limb(navy, 0.016)], shin: [limb(skin, 0.011), limb(skin, 0.011)], knee: [joint(skin, 0.012), joint(skin, 0.012)], shoe: [0, 1].map(() => add(R, rb(0.022, 0.014, 0.046, 0.005), white, 0, 0, 0)),
    upper: [limb(sky, 0.011), limb(sky, 0.011)], fore: [limb(skin, 0.0085), limb(skin, 0.0085)], hand: [joint(skin, 0.0095), joint(skin, 0.0095)], crouch: 0, kick: 0, kickW: 0, yaw: 0, hop: 0, tuck: 0 };
}
function buildDrone() {
  buildQuad(); buildPlane(); buildCar();
  drone.group.traverse((o) => { if (o.isMesh && o.material.transparent) o.userData.noAO = true; });
  scene.add(drone.group); showCraft();
}
function showCraft() { drone.quadG.visible = settings.craft === 'quad'; drone.planeG.visible = isPlane(); drone.carG.visible = isCar(); }
const _up = new V3(), _fwd = new V3(), _rt = new V3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _v = new V3(), _t = new V3(), _vb = new V3(), _ab = new V3(), _f = new V3();
const aimDir = (out) => out.set(-Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch));

function placeDrone(pos, yaw, onGround) {
  const d = drone, R = craftR();
  d.pos.copy(pos); if (onGround) d.pos.y = pos.y + R;
  d.vel.set(0, 0, 0); d.yaw = yaw; d.pitch = d.roll = d.pr = d.rr = d.yawRate = 0; d.omega.set(0, 0, 0); d.quat.setFromEuler(_e.set(0, yaw, 0));
  d.thrust = onGround ? 0 : G; d.state = 'fly'; d.landed = !!onGround; d.grounded = !!onGround; d.airT = onGround ? 0 : 1; d.t = 0; d.autoLift = 0; d.launchCd = 0; d.stall = false;
  aim.yaw = yaw; aim.pitch = 0; mouse.dx = mouse.dy = 0; d.steer = 0; d.slip = 0; d.camYaw = yaw; d.drift = 0; d.driftT = 0; d.tier = 0; d.miniT = 0; d.wheelie = 0; d.wh = 0; d.whV = 0; d.whT = 0; d.whPts = 0; d.whZone = false; d.leanWas = 0; d.hopV = 0; d.turbo = false; d.vF = 0; d.trick = null; d.tricks = 0; d.kickV = 0; d.stumble = 0; d.holdSpent = false; d.miniK = 1; d.driftBy = ''; d.driftPts = 0; d.driftMax = 0; d.driftAge = 0; d.slipDeg = 0; d.near = 0; d.jump = 0; d.launch = 0; d.brakeK = 0; d.braking = 0; d.revT = 0; d.trickPts = 0; d.gy0 = undefined; d.gr0 = 0; d.over = null; d.lastDrift = null;
  if (isPlane()) { d.throttle = onGround ? 0 : 0.65; if (!onGround) d.vel.set(-Math.sin(yaw) * PL.VREF, 0, -Math.cos(yaw) * PL.VREF); }
  input.throttle = input.yaw = input.pitch = input.roll = 0; proPidReset();
}
function crashDrone() {
  if (drone.state !== 'fly') return;
  drone.state = 'crash'; drone.t = 0; drone.thrust = 0; game.crashes++; livKnock(true);
  drone.spin.set(rand(-12, 12), rand(-6, 6), rand(-12, 12));
  sfx.crash(); flashStatic(0.9); showBanner('Crash', isPlane() ? 'Avion au tapis' : 'Signal perdu', 1.4);
}
function respawnDrone(asked) {                // asked: the pilot's own key (back to the start in free roam); otherwise after a crash
  if (livOn() && liv.hasSafe) { placeDrone(isCar() ? _v.set(liv.safe.x, world.groundAt(liv.safe.x, liv.safe.z), liv.safe.z) : liv.safe, liv.safeYaw, isCar()); game.prev.copy(drone.pos); return; }     // on a delivery: back where the craft last was whole, not at the start
  if (!asked && !world.gates.length && game.hasSafe) { placeDrone(isCar() ? _v.set(game.safe.x, world.groundAt(game.safe.x, game.safe.z), game.safe.z) : game.safe, game.safeYaw, isCar()); game.prev.copy(drone.pos); return; }     // free roam: a crash puts the craft back where it last was whole, not kilometres away at the start
  const cp = game.next > 0 && world.gates[game.next - 1], nx = world.gates[game.next];
  if (cp) placeDrone(isCar() ? _v.set(cp.pos.x, 0, cp.pos.z) : cp.pos, nx ? Math.atan2(-(nx.pos.x - cp.pos.x), -(nx.pos.z - cp.pos.z)) : drone.yaw, isCar());
  else placeDrone(world.spawn.pos, world.spawn.yaw, true);
  game.prev.copy(drone.pos);
}

/* Quadcopter. Assisted: the sticks command a velocity, the drone tilts to reach it and brakes by itself,
   and it climbs or dives along the line of sight. Manual: the sticks command tilt and thrust directly. */
function flyQuad(dt) {
  if (settings.mode === 'acro') { flyAcro(dt); return; }
  const d = drone, manual = settings.mode === 'manual', air = d.grounded && d.thrust < G * 0.9 ? 0.15 : 1;
  const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), vf = d.vel.x * fx + d.vel.z * fz, vr = d.vel.x * -fz + d.vel.z * fx;
  let tp, tr, vyT = 0;
  if (manual) { const lim = proAngle(); tp = -input.pitch * lim * air; tr = -input.roll * lim * air; }
  else {
    const VMAX = 5.6, cp = Math.cos(aim.pitch), fwdIn = Math.max(0, input.pitch);
    // tilt = what it takes to hold the wanted speed against drag, plus a correction on the speed error
    const tiltFor = (tv, v) => clamp(Math.atan((0.3 * tv + 0.1 * tv * Math.abs(tv)) / G) + (tv - v) * 0.21, -0.72, 0.72);
    tp = -tiltFor(input.pitch * VMAX * (input.pitch > 0 ? cp : 0.7), vf) * air; tr = -tiltFor(input.roll * VMAX * 0.8, vr) * air;
    vyT = input.throttle * 3.0 + fwdIn * VMAX * Math.sin(aim.pitch);
    if (d.landed && Math.abs(input.pitch) + Math.abs(input.roll) > 0.3) d.autoLift = 0.45;            // pushing a direction on the ground lifts off
    if (d.autoLift > 0) { d.autoLift -= dt; vyT = Math.max(vyT, 1.6); }
  }
  const K = manual ? 170 : 210, C = manual ? 23 : 27;
  d.pr += ((tp - d.pitch) * K - d.pr * C) * dt; d.pitch += d.pr * dt;
  d.rr += ((tr - d.roll) * K - d.rr * C) * dt; d.roll += d.rr * dt;
  d.yawRate = damp(d.yawRate, -input.yaw * (manual ? 4.4 : 3.0), 12, dt); d.yaw += d.yawRate * dt;
  _e.set(d.pitch, d.yaw, d.roll); d.quat.setFromEuler(_e); _up.set(0, 1, 0).applyQuaternion(d.quat);
  let target;
  if (manual) target = d.landed && input.throttle < 0.08 ? 0 : G * (input.throttle >= 0 ? 1 + 1.35 * input.throttle : 1 + input.throttle);   // stick fully down: motors idle, as on a real radio
  else if (d.landed && vyT < 0.25) target = 0;
  else target = clamp((G + clamp((vyT - d.vel.y) * 7, -8, 11)) / Math.max(0.5, _up.y), 0, 27);
  d.thrust = damp(d.thrust, target, 20, dt);
  const sp = d.vel.length();
  d.vel.addScaledVector(_up, d.thrust * dt); d.vel.y -= G * dt;
  d.vel.addScaledVector(d.vel, -(0.3 + 0.1 * sp) * dt);
}

/* RC plane. Lift, drag and side force from angle of attack and sideslip; the "instructor" turns the
   aim direction into stick movements: bank toward the aim, pull, keep the ball centred. */
/* The plane is a 13 cm slow-flyer. It cruises at walking pace and its gravity is cut to a fifth, which is the
   trick that keeps banked turns wide and slow: at that scale the office is a hangar and there is time to aim. */
const PL = { G: 2.1, KL: 2.49, CLA: 5.5, CL0: 0.15, A_STALL: 0.22, CD0: 0.19, KI: 0.12, KS: 5, TMAX: 1.9, VREF: 1.3 };
const liftCoef = (a) => (a < PL.A_STALL ? Math.max(-0.7, PL.CL0 + PL.CLA * a) : (PL.CL0 + PL.CLA * PL.A_STALL) * Math.max(0.5, 1 - (a - PL.A_STALL) * 2.2));
function flyPlane(dt) {
  const d = drone, q = d.quat; _qi.copy(q).invert(); d.launchCd -= dt;
  _fwd.set(0, 0, -1).applyQuaternion(q); _up.set(0, 1, 0).applyQuaternion(q); _rt.set(1, 0, 0).applyQuaternion(q);
  const v = d.vel.length(); _vb.copy(d.vel).applyQuaternion(_qi);
  const fs = Math.max(0.05, -_vb.z), alpha = v > 0.15 ? Math.atan2(-_vb.y, fs) : 0, beta = v > 0.15 ? Math.atan2(_vb.x, fs) : 0;
  const auth = clamp(v * v / (PL.VREF * PL.VREF), 0.12, 1.35), bank = Math.atan2(-_rt.y, _up.y), theta = Math.asin(clamp(_fwd.y, -1, 1));
  d.yaw = Math.atan2(-_fwd.x, -_fwd.z); d.pitch = theta; d.roll = -bank; d.bank = bank;
  // ---- instructor
  aimDir(_ab).applyQuaternion(_qi);                                               // aim direction seen from the cockpit
  let hErr = d.yaw - aim.yaw; hErr = Math.atan2(Math.sin(hErr), Math.cos(hErr));  // positive: the aim is to the right
  const behind = _ab.z > 0, up2 = Math.atan2(_ab.y, Math.hypot(_ab.x, _ab.z)), side = Math.atan2(_ab.x, Math.max(1e-3, -_ab.z));
  let ail, elev, rud;
  if (settings.planeMode === 'mouse') {
    ail = clamp((clamp(hErr * 1.9, -1.05, 1.05) - bank) * 2.2, -1, 1); elev = behind ? 1 : clamp(up2 * 3.0, -0.6, 1); rud = clamp(side * 1.4, -1, 1) * 0.6;
    if (Math.abs(input.yaw) > 0.05) rud = input.yaw;
  } else {
    // keyboard: the arrows ask for a bank angle and a climb angle; hands off, the plane levels out and flies straight.
    // It also refuses to fly into the floor or the ceiling, and lowers its nose before it runs out of speed.
    const under = world.surfAt ? world.surfAt(d.pos.x, d.pos.z) : 0, H = world.bounds.max.y - under, alt = d.pos.y - under, wantBank = clamp(input.roll * 0.85 + input.yaw * 0.3, -0.95, 0.95);
    let wantPitch = input.pitch * (settings.planeUpClimbs ? 0.45 : -0.45);
    const floorAt = 0.3 + Math.max(0, -d.vel.y) * 0.75, ceilAt = H - 0.38 - Math.max(0, d.vel.y) * 0.6;                 // the faster it sinks or climbs, the earlier it reacts
    if (d.throttle > 0.2 && alt < floorAt) wantPitch = Math.max(wantPitch, clamp((floorAt - alt) * 2.6, 0, 0.45));
    if (alt > ceilAt) wantPitch = Math.min(wantPitch, clamp((ceilAt - alt) * 2.6, -0.45, 0));
    if (v < 1.0) wantPitch = Math.min(wantPitch, (v - 0.85) * 2.5);
    ail = clamp((wantBank - bank) * 2.6, -1, 1); elev = clamp((wantPitch - theta) * 3.2 + Math.abs(bank) * 0.2, -0.6, 1); rud = clamp(input.yaw * 0.9 + input.roll * 0.45, -1, 1);   // the stick brings some rudder with it
    aim.yaw += Math.atan2(Math.sin(d.yaw - aim.yaw), Math.cos(d.yaw - aim.yaw)) * (1 - Math.exp(-3.5 * dt)); aim.pitch = damp(aim.pitch, theta * 0.5, 3, dt);   // the pursuit camera follows the plane
    hErr = clamp(input.yaw + input.roll, -1, 1) * 0.7;                                 // on the ground: steer with rudder or stick
  }
  // ---- angular rates (body frame: x pitch up, y yaw left, z roll left)
  const om = d.omega; let wx, wy, wz;
  if (d.grounded && v < 0.95) {                                                       // on its wheels: level, steer toward the aim
    wx = (0.12 - theta) * 6; wy = clamp(-hErr * 3.5, -3, 3); wz = bank * 8;
  } else {
    const nLevel = clamp(Math.cos(theta) / Math.max(0.35, Math.cos(bank)), 0, 2.2), aTrim = clamp((PL.G * nLevel / (PL.KL * Math.max(0.4, v * v)) - PL.CL0) / PL.CLA, -0.05, 0.19);
    const aCmd = clamp(aTrim + elev * 0.2, -0.12, 0.21), qff = (PL.KL * v * v * liftCoef(aCmd) - PL.G * _up.y) / Math.max(0.6, v);
    wx = clamp(qff + (aCmd - alpha) * 10, -4.5, 4.5) * Math.min(1, auth * 1.3); wy = -rud * 1.4 * auth - beta * 5; wz = -ail * 3.2 * auth;
  }
  om.x = damp(om.x, wx, 10, dt); om.y = damp(om.y, wy, 10, dt); om.z = damp(om.z, wz, 6, dt);           // inertia on the roll: weight, not twitch
  q.multiply(_q.setFromEuler(_e.set(om.x * dt, om.y * dt, om.z * dt))).normalize();
  d.elevCmd = elev; d.ailCmd = ail; d.rudCmd = rud;
  // ---- forces
  const CL = liftCoef(alpha), qd = PL.KL * v * v;
  d.stall = !d.grounded && (alpha > PL.A_STALL * 0.95 || v < 0.8);
  if (v > 0.05) {
    _f.copy(d.vel).multiplyScalar(1 / v);
    _t.copy(_up).addScaledVector(_f, -_up.dot(_f)); if (_t.lengthSq() > 1e-6) d.vel.addScaledVector(_t.normalize(), qd * CL * dt);
    _t.copy(_rt).addScaledVector(_f, -_rt.dot(_f)); if (_t.lengthSq() > 1e-6) d.vel.addScaledVector(_t.normalize(), -PL.KS * v * v * beta * dt);
    d.vel.addScaledVector(_f, -qd * (PL.CD0 + PL.KI * CL * CL) * dt);
  }
  d.vel.addScaledVector(_fwd, d.throttle * PL.TMAX * dt); d.vel.y -= PL.G * dt; d.thrust = d.throttle * PL.TMAX;
  if (d.grounded) {
    const lat = d.vel.dot(_rt); d.vel.addScaledVector(_rt, -lat * Math.min(1, 10 * dt));                // wheels do not slide sideways
    const hs = Math.hypot(d.vel.x, d.vel.z), brake = (d.throttle < 0.15 ? 0.9 : 0.15) * dt; if (hs > 1e-3) { const k = Math.max(0, hs - brake) / hs; d.vel.x *= k; d.vel.z *= k; }
    if (hs < 0.3 && d.throttle > 0.25 && d.launchCd <= 0) {                                             // bungee launch off the ground
      d.vel.set(_fwd.x, 0, _fwd.z).normalize().multiplyScalar(1.3); d.vel.y = 0.45; d.pos.y += 0.03; d.launchCd = 1.2; sfx.launch();
    }
  }
}

/* RC car. Speed along the heading, steering by wheelbase, tyres that hold up to a grip limit and slide beyond it. */
/* The scooter: arcade handling, built to cruise. In the streets it tops out at 90 km/h, more on a boost; indoors it is a toy at walking pace.
   It pulls hard from rest and needs a long straight for the last kilometres an hour; at speed the tyres set how tight it turns, so a corner
   is braked for, or drifted.
   Brakes: Down slows hard, nose diving; held at a standstill it reverses. Braked with the bars turned hard at speed, the rear locks and steps out.
   Drift: Space held with the bars turned (or the brake, as above). The nose points inside the travel by an angle the rider holds: bars into
   the turn for more angle, a tighter line and a faster charge, against it to hold it wide; too much and it spins. Sparks go blue, yellow,
   then pink; letting go fires a mini-turbo the way the nose points.
   Jump: Space; held, it goes higher, over a parked car and more. In the air Space again is a trick (tailwhip, 360 with a direction held,
   backflip with Down held): landed it pays in turbo, cut short it costs speed.
   Drifts, gates, jumps, tricks, cars cleared or brushed, boost pads and ramps fill the turbo gauge (Shift). */
const CAR = { VMAX: 6.25, VREV: 0.9, ACC: 5.0, BRAKE: 5.0, GRIP: 13, YAW: 2.9, RMIN: 0.32, ALAT: 7.6, TURBO: 1.22, MINI: [1, 1.08, 1.14, 1.2], TIERS: [0.6, 1.5, 2.8], MINI_T: [0, 0.9, 1.4, 2.1],
  HOP: 2.9, HOP_HOLD: 0.24, HOP_DRIFT: 1.2, SLIDE: 9.5, SCRUB: 4.2, WSPIN: 3.4 };
const carK = () => (world.city ? 1 : 0.56);                                             // a unit is 4 m in the streets, 1 m in a room
function trottBoost(t, k, kick = 0) { const d = drone; d.miniK = d.miniT > 0 ? Math.max(d.miniK || 1, k) : k; d.miniT = Math.max(d.miniT || 0, t); d.kickV = (d.kickV || 0) + kick * 1.5 * carK(); d.wheelie = Math.max(d.wheelie || 0, 0.22 + kick * 0.3); }
function trottRelease(reward) {
  const d = drone, tier = d.tier || 0, pts = Math.round(d.driftPts || 0), deg = Math.round(d.driftMax || 0), dir = d.drift; d.drift = 0; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.near = 0; d.holdSpent = !reward;
  if (!reward) return;
  const chained = d.lastDrift && d.lastDrift.dir === -dir && d.t - d.lastDrift.t < 1.2;                 // straight from one slide into the other
  if (tier) { trottBoost(CAR.MINI_T[tier], CAR.MINI[tier], 0.3 + 0.22 * tier); d.gauge = Math.min(1, (d.gauge || 0) + 0.1 * tier); sfx.turbo(tier); trottSay(tier); }
  if (tier || pts > 25) { trottScore(60 * tier + pts + (chained ? 150 : 0), (chained ? 'Enchaîné · ' : '') + `Dérapage ${deg}°`); d.lastDrift = { dir, t: d.t }; }
}
function trottSpin() {                                                                  // too much angle: it comes round, and the charge is lost
  const d = drone; d.drift = 0; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.holdSpent = true; d.stumble = 1; d.shake = Math.max(d.shake, 0.5); trott.combo = 0; sfx.oops();
  if (game.state === 'play') showBanner('Tête-à-queue !', 'Trop d\'angle', 900, 'bad');
}
function driveCar(dt) {
  const d = drone, K = carK(), fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), rx = -fz, rz = fx, T = input.throttle, st = input.roll, hold = input.brake > 0.5, press = hold && !d.holdWas;
  let vF = d.vel.x * fx + d.vel.z * fz, vR = d.vel.x * rx + d.vel.z * rz; const v0 = vF;
  if (d.kickV) { vF = Math.max(vF, 0) + d.kickV; d.kickV = 0; } if (d.stumble) { vF *= 0.45; vR *= 0.3; d.stumble = 0; }
  const sp = Math.abs(vF), ground = d.grounded || d.airT < 0.07;                          // a moment of grace over a bump: it still drives, and still jumps
  trottPadHits(dt); trottTraffic(dt); trottSardineHits(dt);
  d.miniT = Math.max(0, (d.miniT || 0) - dt); d.gauge = d.gauge || 0; d.wheelie = Math.max(0, (d.wheelie || 0) - dt * 0.9); if (!hold) d.holdSpent = false; d.launch = Math.max(0, (d.launch || 0) - dt);
  const turbo = input.boost > 0.5 && d.gauge > 0.01 && vF > -0.1, mini = d.miniT > 0, vmax = CAR.VMAX * K * (turbo ? CAR.TURBO : mini ? d.miniK || 1.08 : 1);
  if (turbo) { d.gauge = Math.max(0, d.gauge - dt / 3.4); if (!d.turbo) { sfx.turbo(2); d.wheelie = Math.max(d.wheelie, 0.3); d.shake = Math.max(d.shake, 0.35); } } d.turbo = turbo;
  if (d.drift) {
    if (hold && d.driftBy !== 'hold') d.driftBy = 'hold';
    const keep = d.driftBy === 'hold' ? hold : T < -0.3 || st * d.drift > 0.3;             // a brake slide lasts while the brake or the bars hold it
    if (!keep || Math.hypot(vF, vR) < 0.7 * K) { const ok = Math.hypot(vF, vR) >= 0.7 * K, paid = ok && d.tier > 0; trottRelease(ok); if (paid) { vF = Math.hypot(vF, vR) * 0.98; vR = 0; } }   // it leaves the way the nose points
  }
  // engine and brakes
  const gas = Math.max(T, turbo || mini ? 1 : 0), u = clamp(vF / vmax, 0, 1); let drive = 0, brakeA = 0;
  if (gas > 0.02) drive = vF < -0.05 ? CAR.BRAKE * gas : CAR.ACC * (turbo ? 2.1 : mini ? 1.7 : 1) * (0.06 + 0.94 * Math.pow(1 - u, 1.5)) * gas;   // pulls hard from rest, the last km/h take a long straight
  if (T < -0.02 && gas <= 0.02) {
    if (vF > 0.08) { d.brakeK = Math.min(1, (d.brakeK || 0) + dt * 7); brakeA = CAR.BRAKE * -T * (0.35 + 0.65 * d.brakeK); d.revT = 0; }
    else { d.revT = (d.revT || 0) + dt; d.brakeK = 0; if (d.revT > 0.22) drive = -CAR.ACC * 0.6 * Math.max(0, 1 + vF / CAR.VREV) * -T; else if (vF > 0) vF = 0; }
  } else { d.brakeK = 0; d.revT = 0; }
  d.braking = ground && brakeA > 0 ? d.brakeK : 0;
  trottWheelie(dt, vF, K, drive > 0 && vF > -0.1 ? Math.min(1.6, drive / CAR.ACC) : 0, brakeA / CAR.BRAKE, ground && !d.drift);
  if (ground) {
    const turning = Math.abs(st) > 0.25 && vF > 1.1 * K;
    if (press && !d.launch) { d.hopV = (turning ? CAR.HOP_DRIFT : CAR.HOP) * (K < 1 ? 0.8 : 1); d.jump = turning ? 0 : CAR.HOP_HOLD; d.launch = 0.2; sfx.hop(); }   // a jump; with the bars turned, a small hop into a drift
    if (!d.drift && !d.wh && turning && ((hold && !d.holdSpent) || (brakeA > 0 && T < -0.6 && Math.abs(st) > 0.6 && vF > 2.6 * K))) {
      d.drift = Math.sign(st); d.driftBy = hold ? 'hold' : 'brake'; d.driftT = 0; d.tier = 0; d.driftPts = 0; d.driftMax = 0; d.driftAge = 0; d.near = 0; if (d.driftBy === 'brake') sfx.skid(0.8);
    }
    const coast = gas <= 0.02 && T >= -0.02 ? 0.3 + 0.09 * sp : 0;
    d.steer = damp(d.steer, st * 0.5, 14, dt);
    if (d.drift) {
      const dir = d.drift, k = st * dir, s = Math.hypot(vF, vR), a = Math.atan2(-dir * vR, vF);        // a: how far the nose points inside the travel
      const q = clamp(0.55 + 0.5 * k + (turbo ? 0.08 : 0) - (gas < 0.1 ? 0.06 : 0), 0.12, 1.06);       // the angle it settles at, as its sine: 33° hands off; bars fully in it never settles, and comes round in the end
      const w = Math.min(CAR.WSPIN, CAR.SLIDE / Math.max(s, 1.2 * K) * q) + 1.8 * Math.exp(-d.driftAge / 0.12);   // with a flick as it breaks away
      d.yawRate = damp(d.yawRate, -dir * w, 9, dt);
      const a2 = a - CAR.SLIDE * clamp(Math.sin(a), -0.3, 1) / Math.max(s, 1.2 * K) * dt;               // the tyres pull the travel round towards the nose, harder the more sideways it is
      let sN = s + (drive * Math.cos(a) - brakeA * 0.4 - CAR.SCRUB * K * Math.sin(a) ** 2 * (1 - 0.5 * gas) - coast) * dt; if (sN > vmax) sN -= (sN - vmax) * 1.6 * dt; sN = Math.max(0, sN);
      vF = sN * Math.cos(a2); vR = -dir * sN * Math.sin(a2);
      d.driftAge += dt; d.driftMax = Math.max(d.driftMax, a * 57.3); d.slipDeg = a * 57.3;
      d.driftT += dt * (0.3 + clamp(a / 0.9, 0, 1)) * clamp(s / (4 * K), 0.6, 1.3); d.gauge = Math.min(1, d.gauge + dt * 0.06);
      d.driftPts += dt * clamp(a, 0, 1.3) * 57.3 * (s / K) * 0.5 * (d.near > 0 ? 2 : 1);                // angle times speed, doubled along a wall
      const tier = d.driftT > CAR.TIERS[2] ? 3 : d.driftT > CAR.TIERS[1] ? 2 : d.driftT > CAR.TIERS[0] ? 1 : 0; if (tier > d.tier) { d.tier = tier; sfx.tier(tier); d.shake = Math.max(d.shake, 0.12 * tier); }
      if (a > 1.75) trottSpin(); else if (a < -0.35 && d.driftAge > 0.3) trottRelease(false);
    } else {
      vF += drive * dt; if (brakeA) vF = Math.max(0, vF - brakeA * dt); if (coast) vF -= Math.sign(vF) * Math.min(Math.abs(vF), coast * dt);
      if (vF > vmax) vF -= (vF - vmax) * 1.6 * dt;                                         // speed above the limit bleeds off after a boost
      const quick = Math.min(CAR.YAW, sp / CAR.RMIN, CAR.ALAT * K / Math.max(sp, 0.01)) * (d.wh > WH.MIN ? 0.42 : d.wh < -WH.MIN ? 0.6 : 1);     // on the spot at walking pace; at speed, what the tyres hold; on one wheel, what the body can lean
      d.yawRate = damp(d.yawRate, -st * quick * (vF < 0 ? -1 : 1), sp > 3 * K ? 10 : 13, dt);
      vR += clamp(-vR * 16, -CAR.GRIP, CAR.GRIP) * dt; d.slipDeg = 0;
    }
    d.slip = d.drift ? 0.6 : Math.abs(vR);
  } else {
    d.yawRate = damp(d.yawRate, -st * 1.7, 5, dt);                                       // a little say in the air
    if (press && !d.trick && d.airT > 0.08) { const flip = T < -0.4, spin = !flip && Math.abs(st) > 0.4; d.trick = { flip, spin, dir: spin ? Math.sign(st) : 1, t: 0, dur: flip ? 0.52 : spin ? 0.42 : 0.3 }; sfx.trick(); }
  }
  if (d.jump > 0) { if (hold && !d.grounded) { d.vel.y += G * 0.93 * dt; d.jump -= dt; } else if (!hold) d.jump = 0; }   // Space held: it keeps rising
  if (d.trick) { d.trick.t += dt; if (d.trick.t >= d.trick.dur) { d.tricks = (d.tricks || 0) + 1; d.trickPts = (d.trickPts || 0) + (d.trick.flip ? 400 : 250); d.trickName = d.trick.flip ? 'Backflip' : d.trick.spin ? '360' : 'Tailwhip'; d.trick = null; sfx.tier(2); } }
  d.holdWas = hold;
  d.vel.x = fx * vF + rx * vR; d.vel.z = fz * vF + rz * vR; d.vel.y -= G * dt; if (d.hopV) { d.vel.y = Math.max(d.vel.y, d.hopV); d.hopV = 0; d.launch = Math.max(d.launch, 0.2); }
  d.yaw += d.yawRate * dt; d.vF = vF;
  if (d.wh) d.pitch = d.wh; else
  d.pitch = damp(d.pitch, clamp((vF - v0) / dt * 0.016, -0.2, 0.12) + d.wheelie + (d.grounded ? 0 : clamp(d.vel.y * 0.1, -0.22, 0.25)), 9, dt);   // nose up on a boost and on the way up, down under the brakes and on the way back
  d.roll = damp(d.roll, clamp(d.yawRate * vF * 0.05, -0.55, 0.55) - (d.drift || 0) * 0.1, 8, dt);   // lean into the turn
  d.quat.setFromEuler(_e.set(0, d.yaw, 0)); d.thrust = Math.abs(vF);
  if (world.city && d.grounded) d.quat.premultiply(_q.setFromUnitVectors(_up.set(0, 1, 0), citySlope(d.pos.x, d.pos.z, _t)));   // it sits on the slope of the street
}


function updateDrone(dt) {
  const d = drone, plane = isPlane(), car = isCar(); d.t += dt;
  if (d.state === 'held') return;
  if (d.state === 'fly') { if (plane) flyPlane(dt); else if (car) driveCar(dt); else flyQuad(dt); ventPush(dt); }
  else {                                          // crashed: free fall, tumbling
    d.vel.y -= G * dt; d.vel.multiplyScalar(1 - 0.4 * dt);
    _q.setFromEuler(_e.set(d.spin.x * dt, d.spin.y * dt, d.spin.z * dt)); d.quat.multiply(_q);
    d.spin.multiplyScalar(1 - 1.2 * dt);
    if (d.t > (plane ? 1.3 : 1.7)) { respawnDrone(); return; }
  }
  const onHit = (n) => {
    const vn = d.vel.dot(n), floorish = n.y > 0.7;
    if (floorish) d.grounded = true;
    if (vn >= 0) return;
    const impact = -vn;
    if (d.state === 'crash') { d.vel.addScaledVector(n, -1.35 * vn); d.spin.multiplyScalar(0.6); if (impact > 1.5) sfx.bump(impact); return; }
    if (car) {                                                                       // a car bumps and carries on
      d.vel.addScaledVector(n, -(floorish ? 1 : 1.2) * vn);
      if (!floorish) {
        const hs = Math.hypot(d.vel.x, d.vel.z); if (hs > 0.5) { const dy = Math.atan2(Math.sin(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw), Math.cos(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw)); if (Math.abs(dy) < 1.15) { d.yaw += dy * 0.6; d.yawRate *= 0.5; } }
        if (impact > 0.9) { sfx.bump(impact + 0.5); d.shake = Math.min(0.7, impact / 3); if (d.drift) trottRelease(false); }
        if (impact > 3.2 * carK()) trottOuch(impact);                                   // a wall met head on at speed
      }
      if (floorish && d.airT > 0.34) { trottLand(d.airT, impact); d.airT = 0; }
      return;
    }
    if (plane) {
      const hard = floorish ? impact > 1.2 || Math.abs(d.bank) > 0.9 : impact > 1.6;                   // slow and light: only a square hit at full speed breaks it
      d.vel.addScaledVector(n, -(floorish ? 1 : 1.15) * vn);
      if (hard) { crashDrone(); return; }
      if (!floorish) { sfx.bump(impact + 1); d.shake = 0.4; d.omega.y += rand(-1.5, 1.5); }
      return;
    }
    d.vel.addScaledVector(n, -(1 + (floorish && impact < 2.2 ? 0 : 0.3)) * vn);
    _t.copy(d.vel).addScaledVector(n, -d.vel.dot(n)); d.vel.addScaledVector(_t, -0.12);
    if (impact > 5.0) { crashDrone(); return; }
    if (impact > 1.1) { sfx.bump(impact); d.shake = Math.min(1, impact / 5); d.pr += rand(-1, 1) * impact * 1.4; d.rr += rand(-1, 1) * impact * 1.4; }
  };
  // at 90 km/h the scooter covers more than its own size in a step: the move is cut so that no wall is stepped through
  const nSub = car ? clamp(Math.ceil(Math.hypot(d.vel.x, d.vel.z) * dt / 0.025), 1, 6) : 1, wasDown = d.grounded;
  d.grounded = false;
  for (let i = 0; i < nSub; i++) { d.pos.addScaledVector(d.vel, dt / nSub); collideSphere(d.pos, craftR(), onHit); }
  if (car && d.state === 'fly' && world.groundAt) {                                  // it follows the ground over a gentle crest, and takes off from a sharp one
    const gy = groundUnder(d.pos), rate = (gy - (d.gy0 ?? gy)) / dt;
    if (!d.grounded && wasDown && !d.launch && d.pos.y - CAR_R - gy < 0.08 && (d.gr0 || 0) - rate < 2.5 * G * dt + 0.02) { d.pos.y = gy + CAR_R; d.vel.y = Math.min(d.vel.y, rate); d.grounded = true; }
    d.gy0 = gy; d.gr0 = d.grounded ? rate : 0;
  }
  d.airT = d.grounded ? 0 : d.airT + dt;
  if (d.state === 'fly') {
    if (car) d.landed = d.vel.length() < 0.08;
    else if (plane) { if (d.grounded && d.vel.length() < 0.15) d.landed = true; else if (d.airT > 0.1) d.landed = false; }
    else if (d.grounded && d.thrust < G * 0.9) { d.vel.x *= 1 - Math.min(1, 9 * dt); d.vel.z *= 1 - Math.min(1, 9 * dt); d.landed = true; }
    else if (d.airT > 0.1) d.landed = false;
  }
  d.shake = Math.max(0, d.shake - dt * 3);
}
function syncDroneMesh(dt) {
  const d = drone; d.group.position.copy(d.pos); d.group.quaternion.copy(d.quat);
  if (isCar()) {
    syncTrott(dt); return;
  }
  if (isPlane()) {
    const S = d.surf, rpm = d.state === 'fly' ? 10 + d.throttle * 70 : 4; d.rpm = damp(d.rpm || 0, rpm, 6, dt);
    S.prop.rotation.z += d.rpm * dt; S.disc.material.opacity = clamp((d.rpm - 14) / 60, 0, 0.3); S.bladeMat.transparent = d.rpm > 26; S.bladeMat.opacity = d.rpm > 26 ? 0.25 : 1; S.bladeMat.depthWrite = d.rpm <= 26;
    const e = d.state === 'fly' ? d.elevCmd || 0 : 0, a = d.state === 'fly' ? d.ailCmd || 0 : 0, r = d.state === 'fly' ? d.rudCmd || 0 : 0;
    S.elev.rotation.x = damp(S.elev.rotation.x, -e * 0.5, 14, dt); S.rud.rotation.y = damp(S.rud.rotation.y, r * 0.5, 14, dt);
    S.ailL.rotation.x = damp(S.ailL.rotation.x, a * 0.45, 14, dt); S.ailR.rotation.x = damp(S.ailR.rotation.x, -a * 0.45, 14, dt);
    return;
  }
  const rpm = d.state === 'fly' ? (d.landed && d.thrust < 1 ? 14 : 34 + d.thrust * 5) : d.state === 'held' ? 0 : 6;
  d.rpm = damp(d.rpm || 0, rpm, 6, dt);
  for (const p of d.props) p.blade.rotation.y += p.dir * d.rpm * dt;
  d.discMat.opacity = clamp((d.rpm - 12) / 60, 0, 0.26); d.bladeMat.opacity = d.rpm > 26 ? 0.3 : 1; d.bladeMat.depthWrite = d.rpm <= 26;      // a blurred blade must not hide the haze behind it
}
