/* ------------------------------------------------------------------ the whole game with a gamepad alone (Steam Deck): menus, cards, windows
   One focus that the pad moves over whatever is on top: a window of the shell (src/, `.fixed.inset-0`), a card or a page of the engine
   (the list MNT_MODALS), else the menu (#menu, its three screens) or the replay's bar. D-pad or left stick: the nearest control that way;
   A: press it; B: back (the window's own « Fermer » / « Annuler », else Échap, else close the « Réglages » fold, else resume from the pause);
   LB / RB: the tabs of the window (`[role=tablist]`, `[data-pad-tabs]`); Start: pause and resume; right stick: scroll. Selects and sliders
   take left / right; a text field asks Steam's keyboard on the desktop build (tarpinDesktop.textInput) or says how to type. A map (the start
   map, the editor's) gets a cursor: A on it, the stick moves the cross, A clicks (held: drags), LB / RB zoom, B leaves it.
   In flight the pad flies (02-drone.js readInput); Select (« View » on the Deck) lends the D-pad to the buttons on the screen (the tutorial's
   box, the first-flight card, the editor's bar, a mission's « Quitter », the corner buttons) while the sticks keep flying.
   Who has the pad: mntOwns() (asked by readInput) is 2 when a menu or a window has it (the flight reads no stick and no button), 1 while Select
   lends the D-pad (sticks only), 0 in flight. Buttons held across a change are ignored until let go, on both sides, so a Start that pauses
   does not also resume, nor the A of « Décoller » jump.
   Only standard-mapping pads drive it: a radio (non-standard, 46-radio.js) never moves the focus, and nothing is read while the flight
   settings listen to a radio (assignment, calibration, switches: pro.wiz, radio.wiz). The focus is moved only once the pad has been used, and
   given back to the mouse and keyboard at their first move (html.pad-nav draws the ring). */
const MNT = { dead: 0.5, rep0: 0.38, rep: 0.11, cursor: 620, scroll: 1100,
  MODALS: '#loading, #carnet, #ed-pubbox, #tuto-lourd, #tuto-fin, #feug-choix, #feug-fin, #sec-fin, #arc-fin, #bienvenue, #proset, #startmap, #place, #editeur, [role=dialog][aria-modal=true], #root .fixed.inset-0',
  FOCUS: 'button, a[href], input:not([type=hidden]):not([type=file]), select, textarea, summary, [role=button], [role=tab], [tabindex], #sm-canvas, #ed-canvas',
  HUD: ['#tuto-box', '#tuto-fin', '#bienvenue', '#ed-bar', '#feug-quit', '#sec-quit', '#osd .osd-btns'],
  BACK: { startmap: ['sm-cancel'], editeur: ['ed-close'], 'ed-pubbox': ['ed-pub-cancel', 'ed-pub-close'], bienvenue: ['bv-close', 'bv-go'], 'tuto-lourd': ['tl-no'],
    'feug-choix': ['fgc-fermer'], 'arc-fin': ['arc-fin-quit'], place: ['pl-cancel'], replay: ['rp-exit'], carnet: ['carnet-close'] },
  FIRST: { menu: ['btn-play'], startmap: ['sm-canvas'], bienvenue: ['bv-go'], 'tuto-lourd': ['tl-no'], 'tuto-fin': ['tf-libre'], 'arc-fin': ['arc-fin-again'], replay: ['rp-play'] },
  CANVAS: ['sm-canvas', 'ed-canvas'] };
const mnt = { on: false, own: 0, grace: 0, prev: [], axOk: true, dir: '', dirT: 0, scope: null, el: null, rect: null, mem: new WeakMap(), hud: false, cur: null, last: 0, pads: 0 };

const mntBtn = (gp, i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
function mntPad() {
  if ((typeof pro !== 'undefined' && pro.wiz) || (typeof radio !== 'undefined' && radio.wiz)) return null;      // a card of the flight settings is listening to a radio
  let L = []; try { L = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { return null; }
  return L.find((g) => g && g.connected && g.mapping === 'standard') || null;
}
/* asked by readInput each frame of a flight: 2 = a menu has the pad, 1 = sticks only (Select), 0 = the flight has it */
function mntOwns() { if (mnt.grace > 0) { mnt.grace--; return 2; } return mnt.own; }

/* ---- what is on screen and on top */
function mntVis(el) {
  if (!el || !el.isConnected || !el.getClientRects().length) return false;
  const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') return false;
  if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) return false;
  for (let d = el.parentElement; d; d = d.parentElement) if (d.tagName === 'DETAILS' && !d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d)) return false;      // inside a closed fold: only its title shows
  return !el.closest('[inert],[aria-hidden="true"]');
}
function mntZ(el) { let z = 0; for (let e = el; e && e !== document.body; e = e.parentElement) { const v = parseInt(getComputedStyle(e).zIndex, 10); if (Number.isFinite(v)) z = Math.max(z, v); } return z; }
function mntModal() {
  let top = null, tz = -1;
  for (const el of document.querySelectorAll(MNT.MODALS)) {
    if (el.id === 'bienvenue' && !(typeof bienv !== 'undefined' && bienv.ctx === 'menu')) continue;      // the first-flight card does not stop the flight: Select reaches it
    if (el.id === 'tuto-fin' && el.parentElement && el.parentElement.hidden) continue;
    if (el.id !== 'loading' && getComputedStyle(el).pointerEvents === 'none' && !el.querySelector(MNT.FOCUS)) continue;
    if (!mntVis(el)) continue;
    const z = mntZ(el);
    if (!top || z > tz || (z === tz && (top.contains(el) || (!el.contains(top) && top.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)))) { top = el; tz = z; }
  }
  return top;
}
function mntScopeNow() {
  const m = mntModal(); if (m) return m;
  const st = game.state;
  if (st === 'menu' || st === 'paused' || st === 'finished') return mntVis($('menu')) ? $('menu') : null;
  if (st === 'replay') return mntVis($('replay')) ? $('replay') : null;
  if (st === 'play' && mnt.hud) return 'hud';
  return null;
}
function mntItems(scope) {
  const roots = scope === 'hud' ? MNT.HUD.map((s) => document.querySelector(s)).filter(mntVis) : [scope];
  if (scope && scope !== 'hud' && (scope.id === 'menu' || scope.id === 'replay')) for (const x of document.querySelectorAll('[data-pad-extra]')) if (mntVis(x)) roots.push(x);
  const out = [];
  for (const r of roots) for (const el of [r, ...r.querySelectorAll(MNT.FOCUS)]) {
    if (!el.matches || !el.matches(MNT.FOCUS) || out.includes(el)) continue;
    if (el.disabled || (el.tabIndex < 0 && el.tagName !== 'CANVAS' && el.getAttribute('role') !== 'tab' && !el.hasAttribute('tabindex'))) continue;
    if (el.getAttribute('tabindex') === '-1' && el.tagName !== 'CANVAS') continue;
    if (scope !== 'hud' && scope.id === 'menu' && el.closest('#osd')) continue;
    if (mntVis(el)) out.push(el);
  }
  return out;
}
function mntCurrent(scope, items) {
  const a = document.activeElement; if (a && items.includes(a)) return a;
  return mnt.el && items.includes(mnt.el) ? mnt.el : null;
}
function mntFirst(scope, items) {
  const id = scope === 'hud' ? 'hud' : scope.id;
  for (const k of MNT.FIRST[id] || []) { const e = $(k); if (e && items.includes(e)) return e; }
  if (mnt.rect) {                                                      // the control that was focused went away (hidden after its click): the nearest one to where it was
    const r = mnt.rect; let best = null, bd = Infinity;
    for (const e of items) { const q = e.getBoundingClientRect(), d = Math.hypot(q.left + q.width / 2 - r.x, q.top + q.height / 2 - r.y); if (d < bd) { bd = d; best = e; } }
    if (best && bd < 400) return best;
  }
  return items.find((e) => e.matches('[data-pad-first], .primary, [aria-selected="true"]') && !e.matches('[aria-label="Fermer"]'))
    || items.find((e) => !e.matches('[aria-label="Fermer"]')) || items[0] || null;
}
function mntFocus(el, scroll = true) {
  if (!el) return; mnt.el = el;
  if (el.tagName === 'CANVAS') { try { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } catch { /* nothing */ } }
  else { try { el.focus({ preventScroll: true }); } catch { /* not focusable */ } if (document.activeElement !== el) return false; }
  if (scroll) try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* old engine */ }
  const r = el.getBoundingClientRect(); mnt.rect = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  mntRing(el); return true;
}
/* the ring: :focus draws it, except on a canvas (a map), which gets a class */
function mntRing(el) { for (const c of document.querySelectorAll('.pad-focus')) if (c !== el) c.classList.remove('pad-focus'); if (el && el.tagName === 'CANVAS') el.classList.add('pad-focus'); }
function mntSetOn(on) {
  if (mnt.on === on) return; mnt.on = on; document.documentElement.classList.toggle('pad-nav', on);
  if (!on) { mntRing(null); mntCursorOff(); }
}
for (const ev of ['mousemove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, (e) => {
  if (!e.isTrusted || !mnt.on) return; if (ev === 'mousemove' && !(Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) return;
  mntSetOn(false);
}, { capture: true, passive: true });

/* ---- moving: the nearest control in a direction (centres beyond the current one's, overlap across preferred), else wrap round */
function mntNext(cur, dir, items) {
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, H = dir === 'left' || dir === 'right', s = dir === 'down' || dir === 'right' ? 1 : -1;
  let best = null, bs = Infinity;
  for (const e of items) {
    if (e === cur || e.contains(cur) || cur.contains(e)) continue;
    const q = e.getBoundingClientRect(), qx = q.left + q.width / 2, qy = q.top + q.height / 2;
    const main = H ? (qx - cx) * s : (qy - cy) * s; if (main <= 2) continue;
    const gap = H ? Math.max(0, s > 0 ? q.left - r.right : r.left - q.right) : Math.max(0, s > 0 ? q.top - r.bottom : r.top - q.bottom);
    const side = H ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
    const sc = gap + side * 3 + Math.abs(H ? qy - cy : qx - cx) * 0.08 + (H && side > 0 ? 400 : 0);
    if (sc < bs) { bs = sc; best = e; }
  }
  if (best || H) return best;
  let w = null, ws = Infinity;                                       // up from the top: the last control; down from the bottom: the first
  for (const e of items) { const q = e.getBoundingClientRect(), v = s > 0 ? q.top : -q.bottom, sc = v * 4 + Math.abs(q.left + q.width / 2 - cx) * 0.1; if (sc < ws && e !== cur) { ws = sc; w = e; } }
  return w;
}
const mntText = (el) => (el.tagName === 'INPUT' && /^(text|search|email|url|tel|password|)$/.test(el.type)) || el.tagName === 'TEXTAREA' || el.isContentEditable;
function mntSetValue(el, v) {
  const P = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const d = Object.getOwnPropertyDescriptor(P, 'value'); if (d && d.set) d.set.call(el, v); else el.value = v;       // the native setter: React sees the change
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}
/* left / right on a select, a slider or a number: change its value instead of moving */
function mntAdjust(el, d) {
  if (el.tagName === 'SELECT') {
    const o = [...el.options].filter((x) => !x.disabled && !x.hidden); if (!o.length) return true;
    const i = o.findIndex((x) => x.value === el.value), n = o[Math.max(0, Math.min(o.length - 1, (i < 0 ? 0 : i) + d))];
    if (n && n.value !== el.value) mntSetValue(el, n.value); return true;
  }
  if (el.tagName === 'INPUT' && (el.type === 'range' || el.type === 'number')) {
    const old = el.value; try { if (d > 0) el.stepUp(); else el.stepDown(); } catch { return true; }
    const v = el.value; el.value = old; if (v !== old) mntSetValue(el, v); return true;
  }
  return false;
}
async function mntTextEdit(el) {
  const D = window.tarpinDesktop;
  if (D && D.textInput) {
    try {
      const v = await D.textInput({ label: el.getAttribute('aria-label') || el.placeholder || 'Texte', max: el.maxLength > 0 ? el.maxLength : 120, value: el.value || '' });
      if (typeof v === 'string') { mntSetValue(el, v); return; }
    } catch { /* no Steam keyboard here */ }
  }
  try { el.focus(); } catch { /* gone */ }
  if (typeof toast === 'function') toast(DESKTOP ? 'Champ de texte : tapez au clavier (Steam Deck : Steam + X ouvre le clavier) · B pour revenir' : 'Champ de texte : tapez au clavier · B pour revenir', 4200);
}
function mntPress(el) {
  if (!el) return;
  if (el.tagName === 'CANVAS') { mntCursorOn(el); return; }
  if (el.tagName === 'SELECT') { mntAdjust(el, 1); return; }
  if (el.tagName === 'INPUT' && (el.type === 'range' || el.type === 'number')) return;
  if (mntText(el)) { mntTextEdit(el); return; }
  el.click();
}
function mntEsc() {
  const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : window;
  const o = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
  t.dispatchEvent(new KeyboardEvent('keydown', o)); t.dispatchEvent(new KeyboardEvent('keyup', o));
}
function mntBack(scope, items) {
  if (mnt.cur) { mntCursorOff(); return; }
  if (scope === 'hud') { mntHud(false); return; }
  const cur = mntCurrent(scope, items), det = cur && cur.closest('details[open]');
  if (det && scope.id === 'menu' && scope.contains(det)) { det.open = false; const s = det.querySelector('summary'); if (s) mntFocus(s); return; }      // the « Réglages » fold of the menu
  if (scope.id === 'proset') { proClose(); return; }
  for (const id of MNT.BACK[scope.id] || []) { const b = $(id); if (b && mntVis(b) && !b.disabled) { b.click(); return; } }
  if (scope.id === 'menu') { if (game.state === 'paused') $('btn-play').click(); return; }
  if (scope.id === 'loading') return;
  const close = items.find((e) => e.matches('[aria-label="Fermer"], [data-pad-back]')) || items.find((e) => e.tagName === 'BUTTON' && /^(fermer|annuler|retour|close|cancel)$/i.test(e.textContent.trim()));
  if (close) { close.click(); return; }
  mntEsc();
}
function mntTabs(scope, d) {
  if (scope === 'hud') return;
  if (scope.id === 'replay') { replayKey(d > 0 ? 'ArrowRight' : 'ArrowLeft'); return; }
  const g = [...scope.querySelectorAll('[role=tablist], [data-pad-tabs], #bv-tabs')].find(mntVis); if (!g) return;
  const tabs = [...g.querySelectorAll('[role=tab], button')].filter((t) => mntVis(t) && !t.disabled); if (!tabs.length) return;
  const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true' || t.getAttribute('aria-pressed') === 'true');
  const n = tabs[((i < 0 ? 0 : i) + d + tabs.length) % tabs.length], had = tabs.includes(document.activeElement);
  const k = tabs.indexOf(n); n.click();
  const cur = mntCurrent(scope, mntItems(scope));
  if (had || !cur || cur.matches('[aria-label="Fermer"]')) requestAnimationFrame(() => {   // on the close button the ring goes to the tab too        // the tabs may have been drawn again by the click: the one now selected, else the same place
    const G = [...scope.querySelectorAll('[role=tablist], [data-pad-tabs], #bv-tabs')].find(mntVis), T = G ? [...G.querySelectorAll('[role=tab], button')].filter(mntVis) : [];
    const t = T.find((x) => x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-pressed') === 'true') || T[k] || (mntVis(n) ? n : null); if (t) mntFocus(t);
  });
}
/* Select in flight: the D-pad to the buttons on the screen, the sticks still fly */
function mntHud(on) {
  if (on === mnt.hud) return;
  if (on) { const it = mntItems('hud'); if (!it.length) return; mnt.hud = true; mntSetOn(true); mntFocus(mntFirst('hud', it), false); if (typeof toast === 'function') toast('Boutons à l\'écran : croix pour choisir, A pour valider, B ou Select pour revenir au vol', 2600); }
  else { mnt.hud = false; mntRing(null); try { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } catch { /* nothing */ } canvas.focus?.(); }
}

/* ---- the cursor over a map (the start map, the editor's map): pointer events as a mouse would send them */
function mntCursorEl() { let c = $('pad-cursor'); if (!c) { c = document.createElement('div'); c.id = 'pad-cursor'; c.setAttribute('aria-hidden', 'true'); document.body.append(c); } return c; }
function mntCursorOn(cv) {
  const r = cv.getBoundingClientRect(); mnt.cur = { cv, x: r.left + r.width / 2, y: r.top + r.height / 2, down: false };
  const c = mntCursorEl(); c.hidden = false; mntCursorDraw();
  if (typeof toast === 'function') toast('Viseur : stick ou croix pour viser, A pour choisir (maintenu : faire glisser), LB / RB pour zoomer, B pour revenir aux boutons', 4200);
}
function mntCursorOff() { const C = mnt.cur; if (!C) return; if (C.down) mntPtr('pointerup'); mnt.cur = null; const c = $('pad-cursor'); if (c) c.hidden = true; }
function mntCursorDraw() { const C = mnt.cur, c = $('pad-cursor'); if (C && c) c.style.transform = `translate(${C.x}px,${C.y}px)`; }
function mntPtr(type) {
  const C = mnt.cur; if (!C) return; if (type === 'pointerdown') C.down = true; if (type === 'pointerup') C.down = false;
  C.cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: C.x, clientY: C.y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
}
for (const id of MNT.CANVAS) {                                     // a synthetic pointer has nothing to capture: the maps' setPointerCapture must not throw for it
  const cv = $(id); if (!cv) continue; const f = cv.setPointerCapture;
  cv.setPointerCapture = function (i) { try { return f.call(this, i); } catch { return undefined; } };
}
function mntCursorStep(gp, dt) {
  const C = mnt.cur; if (!C || !mntVis(C.cv)) { mntCursorOff(); return; }
  const ax = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85), A = gp.axes;
  let x = ax(A[0] || 0), y = ax(A[1] || 0); x += (mntBtn(gp, 15) ? 1 : 0) - (mntBtn(gp, 14) ? 1 : 0); y += (mntBtn(gp, 13) ? 1 : 0) - (mntBtn(gp, 12) ? 1 : 0);
  if (!x && !y) return; const k = MNT.cursor * dt * (0.35 + 0.65 * Math.min(1, Math.hypot(x, y)));
  const r = C.cv.getBoundingClientRect(); C.x = Math.max(r.left + 2, Math.min(r.right - 2, C.x + x * k)); C.y = Math.max(r.top + 2, Math.min(r.bottom - 2, C.y + y * k));
  mntCursorDraw(); if (C.down) mntPtr('pointermove');
}
function mntZoom(cv, d) { const ids = cv.id === 'sm-canvas' ? ['sm-in', 'sm-out'] : ['ed-in', 'ed-out']; const b = $(ids[d > 0 ? 0 : 1]); if (b) b.click(); }

/* right stick: scroll what holds the focus */
function mntScroll(el, dy, dt) {
  let s = el; while (s && s !== document.body) { const cs = getComputedStyle(s); if (/(auto|scroll)/.test(cs.overflowY) && s.scrollHeight > s.clientHeight + 2) break; s = s.parentElement; }
  if (s && s !== document.body) s.scrollTop += dy * MNT.scroll * dt;
}

/* ---- each frame */
function mntDir(gp) {
  const A = gp.axes, x = A[0] || 0, y = A[1] || 0;
  if (mntBtn(gp, 12)) return 'up'; if (mntBtn(gp, 13)) return 'down'; if (mntBtn(gp, 14)) return 'left'; if (mntBtn(gp, 15)) return 'right';
  if (Math.max(Math.abs(x), Math.abs(y)) < MNT.dead) return '';
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}
function mntFrame(now) {
  requestAnimationFrame(mntFrame);
  const dt = Math.min(0.1, Math.max(0, (now - (mnt.last || now)) / 1000)); mnt.last = now;
  const gp = mntPad();
  if (!gp) { if (mnt.own) { mnt.own = 0; mnt.grace = 3; } mnt.hud = false; mntCursorOff(); return; }
  const b = gp.buttons.map((x, i) => mntBtn(gp, i));
  // perf review: in flight the pad flies the craft and nothing is on top; the scope (querySelectorAll + computed styles) is looked at again
  // every 200 ms, at once when the game's state changes or a button goes down
  let scope;
  if (!mnt.own && !mnt.hud && game.state === mnt.stLast && now - (mnt.scT || 0) < 200 && !b.some((v, i) => v && !mnt.prev[i])) scope = null;
  else { scope = mntScopeNow(); mnt.scT = now; mnt.stLast = game.state; }
  const own = scope ? (scope === 'hud' ? 1 : 2) : 0;
  if (own !== mnt.own) {                                             // the pad changes hands: what is held now belongs to the other side
    if (own && !mnt.own) { mnt.prev = b; mnt.axOk = false; } else if (!own) mnt.grace = 3;
    mnt.own = own; if (!own) { mntCursorOff(); mntRing(null); }
  }
  if (!own) {
    if (b[8] && !mnt.prev[8] && game.state === 'play') mntHud(true);     // Select in flight
    mnt.prev = b; mnt.scope = null; return;
  }
  const hit = (i) => b[i] && !mnt.prev[i], dir = mntDir(gp), R = gp.axes;
  if (!mnt.axOk && (!dir || [12, 13, 14, 15].some(hit))) mnt.axOk = true;      // a stick held across the change counts again once back to the centre; the D-pad at once
  const any = b.some((v, i) => v && !mnt.prev[i]) || (mnt.axOk && dir) || Math.abs(R[2] || 0) > 0.5 || Math.abs(R[3] || 0) > 0.5;
  if (any) mntSetOn(true);
  // the scope changed: remember where the focus was in the one below, take it back when that one is on top again
  let woke = false;
  if (scope !== mnt.scope) {
    const old = mnt.scope;
    if (old && old !== 'hud' && mnt.el && old.contains(mnt.el)) mnt.mem.set(old, mnt.el);
    if (old && mnt.cur && old !== scope) mntCursorOff();
    mnt.scope = scope; mnt.rect = null;
    if (scope === 'hud' || scope.id !== 'loading') { const it = mntItems(scope), m = scope !== 'hud' && mnt.mem.get(scope); if (mnt.on) { mntFocus(m && it.includes(m) ? m : mntFirst(scope, it)); woke = any; } }
  }
  if (scope !== 'hud' && scope.id === 'loading') { mnt.prev = b; return; }
  // the controls are gathered again on a press, a move, a new scope or every 250 ms (not every frame: computed styles of every control)
  const ae = document.activeElement, fresh = any || !mnt.itC || mnt.itC.scope !== scope || now - mnt.itC.t > 250
    || (scope && scope !== 'hud' && ae && ae !== document.body && !mnt.itC.items.includes(ae) && scope.contains(ae));   // a redraw (the Carnet's tabs) put the focus on a control the list does not hold yet
  const items = fresh ? (mnt.itC = { scope, t: now, items: mntItems(scope) }).items : mnt.itC.items; let cur = mntCurrent(scope, items);
  if (mnt.on && !cur && items.length) { cur = mntFirst(scope, items); mntFocus(cur); woke = any; }      // the press that shows the ring does nothing else
  if (mnt.hud && !items.length) { mntHud(false); mnt.prev = b; return; }
  if (mnt.cur) {                                                     // a map's cursor
    mntCursorStep(gp, dt);
    if (hit(0)) mntPtr('pointerdown'); else if (!b[0] && mnt.prev[0] && mnt.cur && mnt.cur.down) mntPtr('pointerup');
    if (hit(1)) mntCursorOff(); if (hit(4) && mnt.cur) mntZoom(mnt.cur.cv, -1); if (hit(5) && mnt.cur) mntZoom(mnt.cur.cv, 1);
    mnt.prev = b; return;
  }
  // directions, repeated while held
  if (woke) { mnt.dir = dir; mnt.dirT = 0; mnt.prev = b; return; }
  if (dir && mnt.axOk) {
    const fresh = dir !== mnt.dir; mnt.dirT = fresh ? 0 : mnt.dirT + dt;
    if (fresh || mnt.dirT >= MNT.rep0) {
      if (!fresh) mnt.dirT -= MNT.rep;
      if (cur && (dir === 'left' || dir === 'right') && mntAdjust(cur, dir === 'right' ? 1 : -1)) { /* a value changed */ }
      else if (cur) { let L = items; for (let k = 0; k < 4; k++) { const n = mntNext(cur, dir, L); if (!n || mntFocus(n) !== false) break; L = L.filter((e) => e !== n); } }      // a control that refuses the focus: the next one
      else if (items.length) mntFocus(mntFirst(scope, items));
    }
  }
  mnt.dir = mnt.axOk ? dir : '';
  if (Math.abs(R[3] || 0) > 0.2 && scope !== 'hud') mntScroll(cur || scope, R[3], dt);
  // buttons
  if (hit(0)) { if (cur) { const wasHud = scope === 'hud'; mntPress(cur); if (wasHud) mntHud(false); } else if (items.length) mntFocus(mntFirst(scope, items)); }
  else if (hit(1)) mntBack(scope, items);
  else if (hit(4)) mntTabs(scope, -1);
  else if (hit(5)) mntTabs(scope, 1);
  else if (hit(9)) {
    if (scope === 'hud') { mntHud(false); openMenu('pause'); }
    else if (scope.id === 'menu' && game.state === 'paused') $('btn-play').click();
    else if (scope.id === 'replay') replayKey('Space');
  }
  else if (hit(8) && scope === 'hud') mntHud(false);
  else if (scope !== 'hud' && scope.id === 'replay') { if (hit(2)) replayKey('Space'); else if (hit(3)) replayKey('KeyC'); }
  mnt.prev = b;
}
requestAnimationFrame(mntFrame);
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { mnt, MNT, mntOwns, mntScopeNow, mntItems, mntNext, mntHud }); });
