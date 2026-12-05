/* ------------------------------------------------------------------ the first flight: how to fly, and what to do first
   A card over the view at the first take-off of a device (never again once read): the controls of whatever the player holds (keyboard,
   mouse, gamepad or radio, fingers; guessed, and a tab away), then three steps. It does not stop the game: the craft waits on the
   ground until the first throttle, and the card goes by itself after a few seconds in the air, or on « Compris » / Entrée.
   From the pause, « Commandes » shows the same card over the menu. Automated browsers (the tests) do not get it unasked (?accueil=1). */
const BIENV_KEY = 'tarpin-bienvenue';
const bienv = { open: false, ctx: 'vol', tab: 'clavier', airT: 0 };
const bienvAuto = !navigator.webdriver || /[?&]accueil=1/.test(location.search);
function bienvGuess() {
  try { if ([...(navigator.getGamepads?.() || [])].some((g) => g && g.connected)) return 'manette'; } catch { /* no gamepads here */ }
  if (touchAxes.active || window.matchMedia?.('(pointer: coarse)').matches) return 'tactile';
  return !isCar() && settings.mode === 'mouse' ? 'souris' : 'clavier';
}
function bienvRows(tab) {
  const car = isCar(), raw = !car && (settings.mode === 'manual' || settings.mode === 'acro');
  if (tab === 'souris' && car) tab = 'clavier';
  if (tab === 'clavier') return car ? [['Flèches', 'Accélérer, freiner (puis reculer), tourner'], ['Espace', 'Saut ; maintenu dans un virage : dérapage, et le turbo se charge'], ['Maj', 'Turbo'], ['R', 'Revenir à la dernière porte'], ['C', 'Vue guidon ou poursuite'], ['Échap', 'Pause, réglages']]
    : [['Z / S', raw ? 'Gaz : plus, moins (W / S en QWERTY)' : 'Monter, descendre (W / S en QWERTY)'], ['Q / D', 'Pivoter à gauche, à droite (A / D)'], ['Flèches', raw ? 'Incliner : avancer, reculer, glisser. Rien ne freine pour vous' : 'Avancer, reculer, glisser : il freine seul quand on lâche'], ['R', 'Revenir à la dernière porte (au départ en vol libre)'], ['C · M', 'Vue FPV ou suivie · mode de pilotage'], ['Échap', 'Pause, réglages']];
  if (tab === 'souris') return [['Souris', 'Le drone va où vous regardez'], ['Z / S', 'Avancer, reculer (W / S)'], ['Espace · Maj', 'Monter, descendre'], ['Échap', 'Libère la souris : pause'], ['Mode', settings.mode === 'mouse' ? 'Mode « Souris » choisi' : 'Choisissez « Souris » dans le menu, ou la touche M en vol']];
  if (tab === 'manette') return car ? [['R2 · L2', 'Accélérer · freiner'], ['Stick gauche', 'Tourner'], ['Croix (A)', 'Saut, dérapage en virage'], ['L1', 'Turbo'], ['Carré (X)', 'Revenir à la dernière porte'], ['Options', 'Pause']]
    : [['Stick gauche', 'Gaz (haut, bas) et rotation (gauche, droite)'], ['Stick droit', 'Avancer, reculer, glisser'], ['Croix (A)', 'Décoller depuis le menu, reprendre'], ['Carré (X)', 'Revenir à la dernière porte'], ['Triangle (Y)', 'Changer de vue'], ['Options', 'Pause'], ...(pro.on ? [['Radio USB', 'Pilote Pro : assignez vos manches dans « Pilote Pro » du menu']] : [])];
  return car ? [['Stick gauche', 'Accélérer, freiner, tourner'], ['Saut · Turbo', 'Les boutons ronds à droite'], ['Menu', 'En haut à droite : pause, réglages']]
    : [['Stick gauche', 'Haut : monter, bas : descendre ; à gauche, à droite : tourner'], ['Stick droit', 'Avancer, reculer, glisser'], ['Menu', 'En haut à droite : pause, réglages']];
}
function bienvSteps(tab) {
  const car = isCar(), touch = tab === 'tactile', gates = !freeRoam() && world.gates.length > 0 && !livOn();
  const up = car ? (touch ? 'Poussez le stick gauche vers le haut pour partir.' : 'Accélérez, puis sautez et dérapez dans les virages : le turbo se charge.')
    : tab === 'manette' ? 'Montez de quelques mètres : stick gauche vers le haut.' : touch ? 'Montez de quelques mètres : stick gauche vers le haut.' : tab === 'souris' ? 'Montez de quelques mètres avec Espace, puis regardez où aller.' : 'Montez de quelques mètres avec Z (W), puis avancez avec la flèche du haut.';
  const go = gates ? 'Suivez la flèche orange jusqu\'à la porte et passez-la par le milieu. Le chrono part au décollage.'
    : world.city ? 'Vol libre : allez où vous voulez. Le menu fait partir de votre rue (« Choisir sur la carte ») ou d\'un monument.' : 'Vol libre : allez où vous voulez.';
  const oops = gates ? `Un choc trop fort, c'est le crash : vous repartez de la dernière porte${touch ? '' : ' (une touche pour repartir plus vite)'}.`
    : touch ? 'Photo garde la vue, Clip les 15 dernières secondes en vidéo ; Menu met en pause.' : 'O prend une photo, J garde les 15 dernières secondes en vidéo ; Échap met en pause.';
  return [up, go, oops];
}
function bienvFill() {
  const k = $('bv-keys'); k.textContent = '';
  for (const [a, b] of bienvRows(bienv.tab)) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; k.append(dt, dd); }
  const o = $('bv-steps'); o.textContent = ''; for (const t of bienvSteps(bienv.tab)) { const li = document.createElement('li'); li.textContent = t; o.append(li); }
  for (const b of $('bv-tabs').children) { b.setAttribute('aria-pressed', String(b.dataset.k === bienv.tab)); b.hidden = b.dataset.k === 'souris' && isCar(); }
}
/* in flight: the first take-off of this device */
function bienvFlight() {
  if (tutoFirstFlight()) return;                             // a first visit, or « Tutoriel »: the tutorial takes the place of the card (48-tuto.js)
  if (!bienvAuto || store.get(BIENV_KEY) === '1' || cine.on) return;
  bienvShow('vol');
}
function bienvShow(ctx) {
  bienv.ctx = ctx; bienv.tab = bienvGuess(); bienv.airT = 0; bienv.open = true;
  const B = $('bienvenue'); B.classList.toggle('bv-menu', ctx === 'menu');
  $('bv-kicker').textContent = ctx === 'menu' ? 'Aide' : 'Premier vol'; $('bv-t').textContent = ctx === 'menu' ? 'Les commandes' : isCar() ? 'En selle' : 'Pour décoller';
  $('bv-go').textContent = ctx === 'menu' ? 'Reprendre le vol' : 'Compris'; $('bv-close').hidden = ctx !== 'menu'; $('bv-close').textContent = 'Fermer';
  bienvFill(); B.hidden = false; if (ctx === 'menu') $('bv-go').focus?.();
}
function bienvHide(read) {
  if (!bienv.open) return; bienv.open = false; $('bienvenue').hidden = true;
  if (read) store.set(BIENV_KEY, '1');
}
/* the « Commandes » button of the pause */
function bienvOpen() { bienvShow('menu'); }
/* each frame: a pilot who has stayed in the air for a few seconds has found the controls */
function bienvTick(dt) {
  if (!bienv.open) return;
  if (bienv.ctx === 'vol') {
    if (game.state !== 'play') { bienvHide(false); return; }
    const air = drone.state === 'fly' && !drone.landed && (isCar() ? drone.vel.length() > 0.5 : true);
    if (air && (bienv.airT += dt) > 6) bienvHide(true);
  } else if (game.state === 'play' || game.state === 'replay') bienvHide(false);
}
$('bv-tabs').addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (!b) return; bienv.tab = b.dataset.k; bienvFill(); b.blur?.(); });
$('bv-go').addEventListener('click', (e) => { e.currentTarget.blur?.(); const ctx = bienv.ctx; bienvHide(true); if (ctx === 'menu' && game.state === 'paused') resumeGame(); });
$('bv-close').addEventListener('click', () => bienvHide(false));
window.addEventListener('keydown', (e) => {
  if (!bienv.open) return;
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); $('bv-go').click(); }
  else if (e.code === 'Escape' && bienv.ctx === 'menu') { e.preventDefault(); e.stopImmediatePropagation(); bienvHide(false); }
}, true);
