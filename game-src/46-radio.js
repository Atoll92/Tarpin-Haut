/* ------------------------------------------------------------------ the radio of the flight settings: travels, switches, DJI radios, what the computer sees
   - Calibration of the travels (« Calibrer les courses ») : the sticks moved into every corner for five seconds, then let go: the ends of
     every axis and where each stick rests are read, and the assigned map gets them (a radio whose sticks do not reach ±1, or whose centre
     sits off the middle, flies true after it).
   - Switches (« Interrupteurs ») : the arm switch, then turtle, found by flipping them (a button or an axis that jumps). With an arm
     switch the quad arms only with the gas down, as Betaflight does; without one she is always armed.
   - DJI RC-N1 / RC231 (the radio of the Mini, Air and Mavic): it is not a joystick for the computer but a serial port (« DJI USB VCOM For
     Protocol », vendor 0x2ca3). Chrome and Edge open it (WebSerial) once the player picks it: the radio is put in its simulator mode and
     asked for its sticks 50 times a second over DJI's own protocol (DUML), as the open-source bridges do (github.com/IvanYaky/
     DJI_RC-N1_SIMULATOR_FLY_DCL, pverhaert/DJI_RCN1_for_drone_simulators). It then shows as one more radio, axes in AETR order, gas sprung.
   - The DJI FPV Remote Controller 2 and 3 are USB joysticks (HID) for the computer: they come through the browser's gamepads like any
     radio; their gas stick springs back unless its spring was taken out.
   - « Diagnostic USB » (WebHID): the browser's list of the USB devices the system presents as HID, and for the one picked whether the
     system calls it a joystick or a game pad. A radio that shows there as one but never in the gamepads is a browser matter; one that is
     not there at all is not a joystick for the system (wrong mode, a cable for charging only, DJI's serial radios). */
const RADIO = { DJI_VID: 0x2ca3, STEPS: [['arm', 'Armement'], ['turtle', 'Turtle']] };
const radio = { wiz: null, dji: null, djiPad: null, hidText: '' };
/* a switch's state: null when none is assigned (or its radio is not there), otherwise on or off */
function radioSw(name) {
  const w = pro.cfg.sw && pro.cfg.sw[name]; if (!w) return null; const gp = proPad(); if (!gp) return null;
  if (w.t === 'b') { const b = gp.buttons[w.i]; return b ? (b.pressed || b.value > 0.5) === w.on > 0.5 : null; }
  const x = gp.axes[w.i]; if (x === undefined) return null; const off = Number.isFinite(w.off) ? w.off : -w.on; return Math.abs(x - w.on) < Math.abs(x - off);
}
function radioSwLine() {
  const S = pro.cfg.sw || {}, say = (k, fr) => { const w = S[k], st = radioSw(k); return `${fr} : ${w ? `${w.t === 'b' ? 'bouton' : 'axe'} ${w.i}${st === null ? '' : st ? ' · ACTIF' : ' · repos'}` : 'aucun'}`; };
  const extra = settings.mode === 'acro' ? ` · ${acro.armed ? 'armé' : 'désarmé'}${acro.block ? ' (gaz à baisser pour armer)' : ''}` : '';
  return `Interrupteurs · ${say('arm', 'armement')} · ${say('turtle', 'turtle')}${extra}`;
}
/* the travels: five seconds in every corner, then the sticks let go */
function radioCalibrate() {
  if (radio.wiz) { radioWizEnd('Calibration annulée'); return; }
  const gp = proPad(); if (!gp) { toast('Aucune radio vue : branchez-la en USB, allumée, et bougez un manche'); return; }
  const M = pro.cfg.radio === 'custom' ? pro.cfg.map : PRO.RADIOS[pro.cfg.radio] && PRO.RADIOS[pro.cfg.radio][1]; if (!M) { toast('Assignez d\'abord les manches (ou choisissez un type de radio)'); return; }
  const W = radio.wiz = { kind: 'cal', dev: gp.id, t: 0, lo: Array.from(gp.axes), hi: Array.from(gp.axes), rest: null, map: JSON.parse(JSON.stringify(M)), last: performance.now() };
  W.timer = setInterval(() => {
    const now = performance.now(), h = Math.min(0.5, (now - W.last) / 1000); W.last = now; W.t += h; const g = proPads().find((x) => x.id === W.dev); if (!g) return; const A = g.axes;
    if (W.t < 5) for (let i = 0; i < A.length; i++) { W.lo[i] = Math.min(W.lo[i], A[i]); W.hi[i] = Math.max(W.hi[i], A[i]); }
    else if (W.t > 6.5) {
      for (const k of ['thr', 'yaw', 'pitch', 'roll']) { const m = W.map[k]; if (!m) continue; const i = m[0], lo = W.lo[i], hi = W.hi[i]; if (hi - lo < 0.5) continue; m[2] = +lo.toFixed(3); m[3] = +hi.toFixed(3); m[4] = +clamp(A[i], lo, hi).toFixed(3); }
      pro.cfg.map = W.map; pro.cfg.radio = 'custom'; pro.cfg.dev = W.dev; proSave(); radioWizEnd('Courses calibrées : les barres doivent aller aux bords et revenir au centre');
      return;
    }
    proUi();
  }, 50);
  proUi();
}
/* the switches: each one flipped in turn; eight seconds without a move skips it */
function radioSwitches() {
  if (radio.wiz) { radioWizEnd('Interrupteurs : fini'); return; }
  const gp = proPad(); if (!gp) { toast('Aucune radio vue : branchez-la en USB, allumée, et bougez un manche'); return; }
  const used = new Set(Object.values(pro.cfg.radio === 'custom' && pro.cfg.map ? pro.cfg.map : (PRO.RADIOS[pro.cfg.radio] && PRO.RADIOS[pro.cfg.radio][1]) || {}).map((m) => m[0]));
  const snap = (g) => ({ a: Array.from(g.axes), b: g.buttons.map((x) => (x.pressed || x.value > 0.5 ? 1 : 0)) });
  const W = radio.wiz = { kind: 'sw', dev: gp.id, i: 0, t: 0, base: snap(gp), last: performance.now(), sw: { ...(pro.cfg.sw || {}) } };
  W.timer = setInterval(() => {
    const now = performance.now(), h = Math.min(0.5, (now - W.last) / 1000); W.last = now; W.t += h; const g = proPads().find((x) => x.id === W.dev); if (!g) return; const S = snap(g), [key] = RADIO.STEPS[W.i];
    let found = null; for (let i = 0; i < S.b.length && !found; i++) if (S.b[i] !== W.base.b[i]) found = { t: 'b', i, on: S.b[i], off: W.base.b[i] };
    for (let i = 0; i < S.a.length && !found; i++) if (!used.has(i) && Math.abs(S.a[i] - W.base.a[i]) > 0.6) found = { t: 'a', i, on: +S.a[i].toFixed(3), off: +W.base.a[i].toFixed(3) };
    if (found || W.t > 8) { W.sw[key] = found; W.i++; W.t = 0; if (found) toast(`${RADIO.STEPS[W.i - 1][1]} : ${found.t === 'b' ? 'bouton' : 'axe'} ${found.i}`); W.base = S;
      if (W.i >= RADIO.STEPS.length) { pro.cfg.sw = W.sw; proSave(); radioWizEnd(W.sw.arm ? 'Armement assigné : gaz en bas pour armer' : 'Pas d\'interrupteur d\'armement : le quad reste armé'); return; } }
    proUi();
  }, 50);
  proUi();
}
function radioWizEnd(msg) { const W = radio.wiz; if (W) clearInterval(W.timer); radio.wiz = null; if (msg) toast(msg); proUi(); }
function radioWizText() {
  const W = radio.wiz; if (!W) return '';
  if (W.kind === 'cal') return W.t < 5 ? `Calibration · manches dans tous les coins, plusieurs tours (${Math.ceil(5 - W.t)} s)` : 'Calibration · relâchez les manches, gaz tout en bas…';
  return `Interrupteurs ${W.i + 1} sur ${RADIO.STEPS.length} · basculez l'interrupteur « ${RADIO.STEPS[W.i][1]} » (rien en ${Math.ceil(8 - W.t)} s : aucun)`;
}

/* ---- DJI RC-N1 / RC231 over its serial port: DUML packets (header CRC8 seeded 0x77, CRC16 seeded 0x3692, both reflected tables) */
const radioCrc8T = (() => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x8c : c >>> 1; t[i] = c; } return t; })();
const radioCrc16T = (() => { const t = new Uint16Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x8408 : c >>> 1; t[i] = c; } return t; })();
function radioDuml(src, tgt, type, set, id, payload = []) {
  const len = 13 + payload.length, p = [0x55, len & 0xff, (len >> 8) | 0x04]; let c8 = 0x77; for (const b of p) c8 = radioCrc8T[(b ^ c8) & 0xff]; p.push(c8);
  p.push(src, tgt, 0xeb, 0x34, type, set, id, ...payload); let c = 0x3692; for (const b of p) c = (c >>> 8) ^ radioCrc16T[(b ^ c) & 0xff]; p.push(c & 0xff, c >> 8); return new Uint8Array(p);
}
/* a 38-byte answer to « channel values »: four sticks and the camera wheel, 364..1684 round 1024 */
function radioDjiParse(pk) {
  if (pk.length !== 38) return false; const v = (o) => clamp(((pk[o] | (pk[o + 1] << 8)) - 1024) / 660, -1, 1);
  if (!radio.djiPad) radio.djiPad = { id: 'DJI RC-N1 / RC231 (USB série)', index: 90, connected: true, mapping: '', axes: [0, 0, 0, 0, 0, 0], buttons: [0, 1].map(() => ({ pressed: false, value: 0 })), timestamp: 0 };
  const P = radio.djiPad; P.axes[0] = v(13); P.axes[1] = v(16); P.axes[2] = v(19); P.axes[3] = v(22); P.axes[4] = v(25); P.timestamp = performance.now();
  P.buttons[0].pressed = P.axes[4] > 0.9; P.buttons[0].value = +P.buttons[0].pressed; P.buttons[1].pressed = P.axes[4] < -0.9; P.buttons[1].value = +P.buttons[1].pressed; return true;
}
async function radioDji() {
  if (radio.dji) { radioDjiStop('Radio DJI déconnectée'); return; }
  if (!navigator.serial) { toast('Ce navigateur ne parle pas aux ports série : Chrome ou Edge sur un ordinateur'); return; }
  let port; try { port = await navigator.serial.requestPort({ filters: [{ usbVendorId: RADIO.DJI_VID }] }); } catch { toast('Aucune radio DJI choisie : allumée, câble USB-C sur sa prise du bas, puis réessayez'); return; }
  try { await port.open({ baudRate: 115200 }); } catch (e) { toast('Le port de la radio DJI est pris (une autre application ?)'); return; }
  const D = radio.dji = { port, writer: port.writable.getWriter(), reader: port.readable.getReader(), buf: [], n: 0, alive: true, timer: 0 };
  try { await D.writer.write(radioDuml(0x0a, 0x06, 0x40, 0x06, 0x24, [0x01])); } catch { radioDjiStop('La radio DJI ne répond pas'); return; }   // its simulator mode: otherwise the sticks come slowly
  D.timer = setInterval(() => { if (D.alive) D.writer.write(radioDuml(0x0a, 0x06, 0x40, 0x06, 0x01)).catch(() => {}); }, 20);
  toast('Radio DJI reliée : lue dans l\'ordre AETR, gaz à ressort'); pro.cfg.radio = 'aetr'; pro.cfg.spring = 1; pro.cfg.dev = radio.djiPad ? radio.djiPad.id : 'DJI RC-N1 / RC231 (USB série)'; proSave(); proUi();
  (async () => {
    try { for (;;) { const { value, done } = await D.reader.read(); if (done || !D.alive) break; for (const b of value) D.buf.push(b);
      for (;;) { const s = D.buf.indexOf(0x55); if (s < 0) { D.buf.length = 0; break; } if (s > 0) D.buf.splice(0, s); if (D.buf.length < 3) break; const len = (D.buf[1] | (D.buf[2] << 8)) & 0x3ff; if (len < 13) { D.buf.shift(); continue; } if (D.buf.length < len) break; const pk = D.buf.splice(0, len); if (radioDjiParse(pk)) D.n++; }
      if (D.buf.length > 4096) D.buf.length = 0; } } catch { /* unplugged */ }
    if (D.alive) radioDjiStop('Radio DJI débranchée');
  })();
}
function radioDjiStop(msg) { const D = radio.dji; if (!D) return; D.alive = false; clearInterval(D.timer); radio.dji = null; radio.djiPad = null; try { D.reader.cancel(); D.reader.releaseLock(); } catch { /* gone */ } try { D.writer.releaseLock(); } catch { /* gone */ } D.port.close().catch(() => {}); if (msg) toast(msg); proUi(); }
/* the radios that are not the browser's gamepads (a DJI radio over its serial port), read with them */
const radioExtra = () => (radio.djiPad && performance.now() - radio.djiPad.timestamp < 1000 ? [radio.djiPad] : []);

/* ---- what the system presents: the WebHID chooser lists every HID device; the one picked is described */
const RADIO_KNOWN = { '1209:4f54': 'EdgeTX / OpenTX (RadioMaster, Jumper, TBS…)', '0483:5710': 'OpenTX ancien (Jumper, FrSky…)', '2ca3': 'DJI', '28de': 'Valve', '054c': 'Sony', '045e': 'Microsoft', '1915': 'BetaFPV / ELRS' };
async function radioHid() {
  const U = pro.ui; if (!U) return; U.hid.hidden = false;
  if (!navigator.hid) { U.hid.textContent = 'Diagnostic USB : ce navigateur n\'a pas WebHID (Chrome ou Edge sur ordinateur). Les manettes restent lues par le navigateur.'; return; }
  let L; try { L = await navigator.hid.requestDevice({ filters: [] }); } catch { L = []; }
  if (!L.length) { U.hid.textContent = 'Diagnostic USB : aucun appareil choisi. Si la radio n\'apparaît pas dans la liste du navigateur, le système ne la voit pas comme un appareil HID : câble de charge seulement, radio éteinte, ou pas en mode joystick (EdgeTX : « USB Joystick (HID) » au branchement ; DJI RC-N1 : bouton « DJI RC-N1 / RC231 »).'; return; }
  const hex = (n) => n.toString(16).padStart(4, '0'), pads = proPads();
  U.hid.textContent = 'Diagnostic USB · ' + L.map((dv) => {
    const vp = `${hex(dv.vendorId)}:${hex(dv.productId)}`, who = RADIO_KNOWN[vp] || RADIO_KNOWN[hex(dv.vendorId)] || '', kinds = dv.collections.map((c) => (c.usagePage === 1 ? { 4: 'joystick', 5: 'manette', 8: 'multi-axes', 2: 'souris', 6: 'clavier' }[c.usage] || `usage ${c.usage}` : `page 0x${c.usagePage.toString(16)}`));
    const joy = dv.collections.some((c) => c.usagePage === 1 && [4, 5, 8].includes(c.usage)), seen = pads.some((g) => g.id.toLowerCase().includes(hex(dv.vendorId)) || (dv.productName && g.id.includes(dv.productName)));
    return `${dv.productName || 'sans nom'} (${vp}${who ? ' · ' + who : ''}) : ${kinds.join(', ') || 'aucune collection'} · ` + (joy ? (seen ? 'vue aussi comme manette par le navigateur' : 'joystick pour le système mais pas encore vue par le navigateur : bougez un manche à fond, page au premier plan, puis rouvrez cette page') : 'ce n\'est pas un joystick pour le système');
  }).join('  |  ');
}
/* a radio plugged in: an EdgeTX or OpenTX joystick is read AETR at once; a DJI one is told sprung */
window.addEventListener('gamepadconnected', (e) => {
  const id = String(e.gamepad.id || '').toLowerCase(); if (e.gamepad.mapping === 'standard') return;
  if (pro.cfg.radio === 'pad' && !pro.cfg.map && /1209.*4f54|0483.*5710|edgetx|opentx/.test(id)) { pro.cfg.radio = 'aetr'; proSave(); setTimeout(() => toast('Radio EdgeTX vue : lue dans l\'ordre AETR. Autre ordre : « Assigner les manches »'), 3300); }
  if (/2ca3|dji/.test(id) && !pro.cfg.spring) { pro.cfg.spring = 1; proSave(); setTimeout(() => toast('Radio DJI vue : gaz à ressort. « Assigner les manches » pour la lire'), 3300); }
});
/* the handles of the tests, given once window.__game exists (end of 04-game.js; not in a release build) */
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { PRO_PASS, proHas, acro, ACRO, acroFly, acroHit, acroReset, proPidReset, acroHover, acroQuad, acroNewPack, acroU, acroCam, radio, RADIO, radioDuml, radioDjiParse, radioDji, radioSw, radioSwLine, radioCalibrate, radioSwitches, radioHid, radioExtra }); });
