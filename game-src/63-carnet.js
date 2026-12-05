/* ------------------------------------------------------------------ « Carnet de vol »: what the pilot has done, on this device
   A page over the menu (home, pause and result: the button « Carnet de vol » of the menu, or window.__tarpin.openCarnet()), in tabs:
   Résumé (the tutorial's badge `tarpin-brevet`, kilometres and time flown, districts seen, medals and achievements counted), Parcours (every
   official course and sprint: record, medal, the AI's best and whether it is beaten), Succès (all the achievements of 51-succes.js, locked
   or unlocked, French and English texts), Quartiers (the districts of Marseille global seen in flight, the quarter one flies for, 35-quartier).
   Its own small tally is `tarpin-carnet` ({ km, s, vus }): real kilometres and seconds flown over every level, the global districts flown over;
   sampled twice a second from the craft's place, a jump (respawn, teleport, place link) is not counted.
   HOOK for a later section (a « spots / gaps » counter): call carnetSection({ id, title, order, count?, render(el) }) from a later module;
   it gets its own tab, `count()` (optional) is shown in the tab's title and in the summary line, `render(el)` fills an empty element each time
   the page or the tab is opened. The texts of the achievements (CARNET_SUCC) must stay the same as desktop/steam/achievements.json
   (tools/tests/k86.py checks it). */
const CARNET_SUCC = {
  'brevet': ["Brevet du Vieux-Port", "Terminer le tutoriel et recevoir son brevet de pilote.", "Vieux-Port licence", "Finish the tutorial and get your pilot's licence."],
  'premier-parcours': ["Tarpin loin", "Boucler La Corniche ou le Grand Tour de Marseille.", "Tarpin far", "Finish La Corniche or the Grand Tour of Marseille."],
  'premier-sprint': ["Une minute chrono", "Boucler un des sprints officiels.", "One minute flat", "Finish one of the official sprints."],
  'corniche-ia-fort': ["Roi de la Corniche", "Battre le meilleur temps de l'IA sur La Corniche.", "King of the Corniche", "Beat the AI's best time on La Corniche."],
  'grand-tour-ia-fort': ["Plus fort que la machine", "Battre le meilleur temps de l'IA sur le Grand Tour de Marseille.", "Faster than the machine", "Beat the AI's best time on the Grand Tour of Marseille."],
  'sprints-ia-fort': ["Sprinteur", "Battre le temps de l'IA sur tous les sprints officiels.", "Sprinter", "Beat the AI's time on every official sprint."],
  'medaille-or': ["Médaille d'or", "Décrocher l'or sur un parcours officiel.", "Gold medal", "Win gold on an official course."],
  'record-battu': ["Encore mieux", "Battre son propre record sur un parcours.", "Even better", "Beat your own record on a course."],
  'chrono-vert': ["Tout au vert", "Passer chaque porte d'un parcours en avance sur son record.", "Green all the way", "Pass every gate of a course ahead of your record."],
  'defi-du-jour': ["Défi relevé", "Gagner un défi du jour contre le chrono de l'IA.", "Challenge met", "Win a daily challenge against the AI's clock."],
  'rivaux-battus': ["Devant tout le monde", "Finir premier contre trois rivaux IA de niveau fort.", "Ahead of them all", "Finish first against three strong AI rivals."],
  'parcours-publie': ["Bâtisseur", "Publier son premier parcours pour la communauté.", "Course builder", "Publish your first course for the community."],
  'circuit-perso': ["Fait maison", "Courir jusqu'au bout un circuit que l'on a posé soi-même.", "Home-made", "Race a circuit you laid yourself to the finish."],
  'acro-backflip': ["Salto arrière", "Faire un flip arrière en mode acro.", "Backflip", "Do a backflip in acro mode."],
  'mistral-reel': ["Contre le mistral", "Voler trente secondes dans le vrai mistral (Météo réelle).", "Into the mistral", "Fly thirty seconds in the real mistral (live weather)."],
  'sous-le-viaduc': ["Sous les arches", "Passer sous le viaduc du Vallon des Auffes.", "Under the arches", "Fly under the Vallon des Auffes viaduct."],
  'porte-kiosque': ["Le Kiosque", "Passer la porte du Kiosque, place Félix-Baret.", "The Fries Kiosk", "Fly through the Fries Kiosk gate, place Félix-Baret."],
  'porte-orient': ["Porte de l'Orient", "Traverser l'arche du monument aux héros de l'Armée d'Orient.", "Gate of the East", "Fly through the arch of the monument to the Armée d'Orient."],
  'sommet-cma': ["Tout là-haut", "Passer la porte au sommet de la tour CMA CGM.", "Top of the tower", "Pass the gate at the top of the CMA CGM tower."],
  'livraison': ["Livré !", "Livrer sa première commande dans Marseille.", "Delivered!", "Deliver your first order in Marseille."],
  'tarpin-fort': ["Tarpin Fort", "Décrocher la médaille cachée Tarpin Fort, au-delà de l'or, sur un parcours officiel.", "Tarpin Fort", "Win the hidden Tarpin Fort medal, beyond gold, on an official course."],
  'spots-10': ["Chasseur de spots", "Réussir 10 spots en vol libre dans Marseille.", "Spot hunter", "Fly 10 spots in free flight over Marseille."],
  'spots-tous': ["Légende de Marseille", "Réussir tous les spots de Marseille.", "Legend of Marseille", "Fly every spot in Marseille."],
  'arcade-150': ["Tarpin chaud", "Gagner 150 € en une partie de Livraison Tarpin Chaud (drone ou trottinette).", "Tarpin hot", "Earn €150 in one game of Tarpin Chaud deliveries (drone or scooter)."],
  'arcade-serie-10': ["Dix à la suite", "Enchaîner 10 livraisons sans un crash dans Livraison Tarpin Chaud.", "Ten in a row", "Chain 10 deliveries without a crash in Tarpin Chaud deliveries."],
};
const CARNET_KEY = 'tarpin-carnet';
const carnet = { km: 0, s: 0, vus: new Set(), p: null, at: 0, dirty: 0, open: false, tab: 'resume', sections: [], lang: /[?&]lang=en\b/.test(location.search) ? 'en' : 'fr' };
(() => { try { const c = JSON.parse(store.get(CARNET_KEY) || 'null'); if (c) { carnet.km = +c.km || 0; carnet.s = +c.s || 0; for (const v of c.vus || []) carnet.vus.add(String(v)); } } catch { /* nothing kept */ } })();
function carnetSave() { carnet.dirty = 0; store.set(CARNET_KEY, JSON.stringify({ km: +carnet.km.toFixed(3), s: Math.round(carnet.s), vus: [...carnet.vus] })); }
/* twice a second: the distance flown (a jump is not counted) and the district under the craft */
function carnetTick() {
  const now = performance.now(), dt = carnet.at ? (now - carnet.at) / 1000 : 0; carnet.at = now;
  const flying = game.state === 'play' && drone.state === 'fly' && !world.isScan && !(typeof cine !== 'undefined' && cine.on);
  if (!flying) { carnet.p = null; return; }
  const p = drone.pos, S = world.city && city.col ? city.col.S : 1;
  if (carnet.p && dt > 0 && dt < 2) {
    const d = Math.hypot(p.x - carnet.p.x, p.y - carnet.p.y, p.z - carnet.p.z) * S;
    if (d / dt < 70) { carnet.km += d / 1000; carnet.s += dt; carnet.dirty += dt; }
  }
  carnet.p = { x: p.x, y: p.y, z: p.z };
  if (world.cityId === 'global' && dist.list && dist.list[dist.cur] && city.col) { const id = dist.list[dist.cur].id; if (!carnet.vus.has(id)) { carnet.vus.add(id); carnet.dirty = 99; } }
  if (carnet.dirty > 10) carnetSave();
}
setInterval(carnetTick, 500);
window.addEventListener('pagehide', () => { if (carnet.dirty) carnetSave(); });

/* ---- the sections: the four of the game, and whatever later modules add */
function carnetSection(s) { carnet.sections = carnet.sections.filter((x) => x.id !== s.id).concat([s]).sort((a, b) => (a.order || 50) - (b.order || 50)); if (carnet.open) carnetRender(); }
const cnEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const cnKm = (v) => (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v).toString()).replace('.', ',');
const cnDur = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`; };
function carnetBrevet() { try { return JSON.parse(store.get('tarpin-brevet') || 'null'); } catch { return null; } }
function carnetCourses() {
  return OFFICIAL_COURSES.map((c) => {
    let best = 0; try { const r = JSON.parse(store.get(officialCourseBestKey(c.id, 'quad')) || 'null'); if (r && r.time > 0) best = r.time; } catch { /* none */ }
    const M = c.medals.quad, ai = officialAiBestSec(c), medal = !best ? null : best <= M.or ? 'or' : best <= M.argent ? 'argent' : best <= M.bronze ? 'bronze' : null;
    return { c, best, ai, medal, beat: best > 0 && best < ai, M };
  });
}
const carnetSucc = () => SUCC_IDS.filter((id) => succ_.kept.has(id)).length;
const CARNET_DISTRICTS = () => (DISTRICTS.global || []);
function cnStat(root, big, small) { const d = cnEl('div', 'cn-stat'); d.tabIndex = 0; d.append(cnEl('b', '', big), cnEl('span', '', small)); root.append(d); }
carnetSection({ id: 'resume', title: 'Résumé', order: 10, render(el) {
  const b = carnetBrevet(), card = cnEl('div', 'cn-brevet' + (b ? '' : ' off')); card.tabIndex = 0;
  if (b) {
    card.append(cnEl('em', 'cn-badge', '★'), cnEl('b', '', b.where === 'rue-italie' || b.where === 'italie' ? 'Brevet de la rue d\'Italie' : 'Brevet du Vieux-Port'),
      cnEl('span', '', `Obtenu le ${String(b.date || '').split('-').reverse().join('/')} · ${String(b.t ?? '').replace('.', ',')} s · ${b.crashes ? b.crashes + ' crash' + (b.crashes > 1 ? 's' : '') : 'sans un crash'}`));
  } else {
    card.append(cnEl('em', 'cn-badge', '☆'), cnEl('b', '', 'Brevet de pilote : pas encore'), cnEl('span', '', 'Une minute au-dessus du Vieux-Port : décoller, tourner, monter, plonger, se poser.'));
    if (game.state === 'menu' && window.__tarpin && window.__tarpin.startTutorial) { const go = cnEl('button', 'btn btn-sm', 'Passer le brevet'); go.type = 'button'; go.addEventListener('click', () => { carnetClose(); window.__tarpin.startTutorial(); }); card.append(go); }
  }
  el.append(card);
  const g = cnEl('div', 'cn-stats'), C = carnetCourses(), med = (m) => C.filter((x) => x.medal === m).length;
  cnStat(g, cnKm(carnet.km) + ' km', 'volés (distance réelle)'); cnStat(g, cnDur(carnet.s), 'en vol');
  cnStat(g, `${CARNET_DISTRICTS().filter((d) => carnet.vus.has(d.id)).length} / ${CARNET_DISTRICTS().length}`, 'quartiers de Marseille survolés');
  cnStat(g, `${carnetSucc()} / ${SUCC_IDS.length}`, 'succès');
  cnStat(g, `${med('or')} · ${med('argent')} · ${med('bronze')}`, 'médailles or · argent · bronze');
  cnStat(g, `${C.filter((x) => x.beat).length} / ${C.length}`, 'parcours où l\'IA est battue');
  for (const s of carnet.sections) if (s.count && !['resume', 'parcours', 'succes', 'quartiers'].includes(s.id)) { const n = s.count(); if (n) cnStat(g, n, s.title.toLowerCase()); }
  el.append(g);
} });
carnetSection({ id: 'parcours', title: 'Parcours', order: 20, render(el) {
  const list = cnEl('div', 'cn-courses');
  for (const x of carnetCourses()) {
    const row = cnEl('div', 'cn-course' + (x.medal ? ' m-' + x.medal : '')); row.tabIndex = 0;
    const head = cnEl('div', 'cn-c-h'); head.append(cnEl('b', '', x.c.shortTitle || x.c.title), cnEl('small', '', `${x.c.sprint ? 'Sprint · ' : ''}${String(x.c.km).replace('.', ',')} km · ${x.c.gates.length} portes`));
    const rec = cnEl('div', 'cn-c-r'); rec.append(cnEl('strong', '', x.best ? fmt(x.best) : '—'), cnEl('span', 'cn-medal', x.medal ? MEDAL_NAME[x.medal] : x.best ? 'Sans médaille' : 'Pas encore couru'));
    const ai = cnEl('div', 'cn-c-ai'); ai.append(cnEl('span', '', `IA ${fmt(x.ai)}`), cnEl('span', x.beat ? 'cn-ok' : 'cn-no', x.beat ? 'IA battue' : x.best ? `à ${(x.best - x.ai).toFixed(1).replace('.', ',')} s` : 'à battre'));
    const m = cnEl('small', 'cn-c-m', `Or ${fmt(x.M.or)} · Argent ${fmt(x.M.argent)} · Bronze ${fmt(x.M.bronze)}`);
    row.append(head, rec, ai, m); list.append(row);
  }
  el.append(list);
} });
carnetSection({ id: 'succes', title: 'Succès', order: 30, count: () => `${carnetSucc()}/${SUCC_IDS.length}`, render(el) {
  const g = cnEl('div', 'cn-succ'), en = carnet.lang === 'en';
  for (const id of SUCC_IDS) {
    const t = CARNET_SUCC[id] || [SUCC_NAMES[id] || id, '', SUCC_NAMES[id] || id, ''], on = succ_.kept.has(id), c = cnEl('div', 'cn-s' + (on ? ' on' : '')); c.tabIndex = 0;
    c.setAttribute('aria-label', `${on ? 'Débloqué' : 'Verrouillé'} : ${en ? t[2] : t[0]}. ${en ? t[3] : t[1]}`);
    c.append(cnEl('em', 'cn-s-i', on ? '★' : '🔒'), cnEl('b', '', en ? t[2] : t[0]), cnEl('span', '', en ? t[3] : t[1]));
    g.append(c);
  }
  el.append(g);
} });
carnetSection({ id: 'quartiers', title: 'Quartiers', order: 40, render(el) {
  const D = CARNET_DISTRICTS(), n = D.filter((d) => carnet.vus.has(d.id)).length;
  el.append(cnEl('p', 'cn-p', `${n} des ${D.length} quartiers de « Marseille global » survolés.`));
  const g = cnEl('div', 'cn-dist');
  for (const d of D) { const on = carnet.vus.has(d.id), c = cnEl('div', 'cn-d' + (on ? ' on' : '')); c.tabIndex = 0; c.append(cnEl('em', '', on ? '✓' : '·'), cnEl('span', '', d.name || d.id)); g.append(c); }
  el.append(g);
  const q = QUARTIERS.find((k) => k[0] === quartier.id), box = cnEl('div', 'cn-brevet' + (q ? '' : ' off')); box.tabIndex = 0;
  if (quartier.dirty) quartierSave();
  box.append(cnEl('em', 'cn-badge', q ? '⚑' : '·'), cnEl('b', '', q ? `Vous volez pour ${q[1]}` : 'Aucun quartier choisi'), cnEl('span', '', q ? quartierLine() : 'Réglages → Quartier : kilomètres, livraisons et sardines compteront pour lui.'));
  el.append(box);
} });

/* ---- the page */
function carnetBuild() {
  if ($('carnet')) return $('carnet');
  const S = cnEl('section'); S.id = 'carnet'; S.hidden = true; S.setAttribute('role', 'dialog'); S.setAttribute('aria-modal', 'true'); S.setAttribute('aria-labelledby', 'carnet-t');
  S.innerHTML = '<div class="cn-in"><header class="cn-head"><div><p class="kicker">Carnet de vol</p><h2 id="carnet-t"></h2><p class="cn-sum" id="carnet-sum"></p></div>'
    + '<button type="button" id="carnet-close" aria-label="Fermer">×</button></header><div class="cn-tabs" role="tablist" id="carnet-tabs" aria-label="Rubriques du carnet"></div>'
    + '<div class="cn-body" id="carnet-body" role="tabpanel"></div><p class="cn-foot">Sur cet appareil' + (DESKTOP ? ' (et Steam Cloud)' : '') + ' · Manette : LB / RB pour les rubriques, B pour fermer</p></div>';
  document.body.append(S);
  $('carnet-close').addEventListener('click', carnetClose);
  S.addEventListener('click', (e) => { if (e.target === S) carnetClose(); });
  return S;
}
function carnetRender() {
  const S = carnetBuild(), name = (store.get('tarpin-pilot-name') || '').trim();
  $('carnet-t').textContent = name ? `Pilote ${name}` : 'Votre carnet';
  $('carnet-sum').textContent = `${cnKm(carnet.km)} km · ${carnetSucc()}/${SUCC_IDS.length} succès · ${CARNET_DISTRICTS().filter((d) => carnet.vus.has(d.id)).length}/${CARNET_DISTRICTS().length} quartiers${carnetBrevet() ? ' · breveté' : ''}`;
  if (!carnet.sections.some((s) => s.id === carnet.tab)) carnet.tab = carnet.sections[0].id;
  const T = $('carnet-tabs'), onTab = !!(document.activeElement && T && T.contains(document.activeElement)); T.textContent = '';   // the row is drawn again: a focused tab gives its focus to the new selected one
  for (const s of carnet.sections) {
    const b = cnEl('button', 'cn-tab', s.title + ((c) => c ? ` · ${c}` : '')(s.count && s.count())); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.k = s.id;
    b.setAttribute('aria-selected', String(s.id === carnet.tab)); b.addEventListener('click', () => { carnet.tab = s.id; carnetRender(); }); T.append(b);
  }
  const body = $('carnet-body'); body.textContent = ''; body.scrollTop = 0;
  if (onTab) { const t = T.querySelector('.cn-tab[aria-selected="true"]'); if (t) { t.focus({ preventScroll: true }); if (typeof mnt !== 'undefined' && mnt.on && typeof mntFocus === 'function') mntFocus(t, false); } }
  const s = carnet.sections.find((x) => x.id === carnet.tab); try { s.render(body); } catch (e) { body.append(cnEl('p', 'cn-p', 'Cette rubrique n\'a pas pu s\'afficher.')); console.warn('carnet', s.id, e); }
  return S;
}
function carnetOpen(tab) {
  if (carnet.dirty) carnetSave(); if (tab) carnet.tab = tab;
  carnet.back = document.activeElement; carnet.open = true; const S = carnetRender(); S.hidden = false;
  if (!(typeof mnt !== 'undefined' && mnt.on)) { const t = S.querySelector('.cn-tab[aria-selected="true"]'); if (t) t.focus({ preventScroll: true }); }
  window.dispatchEvent(new CustomEvent('tarpin:carnet', { detail: { open: true } }));
}
function carnetClose() {
  if (!carnet.open) return; carnet.open = false; $('carnet').hidden = true;
  const b = carnet.back; if (b && b.isConnected && !(typeof mnt !== 'undefined' && mnt.on)) try { b.focus({ preventScroll: true }); } catch { /* gone */ }
  window.dispatchEvent(new CustomEvent('tarpin:carnet', { detail: { open: false } }));
}
window.addEventListener('keydown', (e) => { if (carnet.open && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); carnetClose(); } }, true);
{                                                                    // its button in the menu, on the three screens (home, pause, result)
  const b = cnEl('button', 'btn btn-sm', 'Carnet de vol'); b.type = 'button'; b.id = 'btn-carnet'; b.title = 'Succès, médailles, brevet, quartiers survolés, kilomètres';
  b.addEventListener('click', () => carnetOpen()); const h = $('btn-help'); if (h) h.after(b);
}
if (window.__tarpin) { window.__tarpin.openCarnet = carnetOpen; window.__tarpin.carnetSection = carnetSection; }
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { carnet, carnetOpen, carnetClose, carnetSection, carnetTick, carnetSave, CARNET_SUCC }); });
