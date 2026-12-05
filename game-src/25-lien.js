/* ------------------------------------------------------------------ links to a place, street search, photos, the loading screen
   What makes a flight worth passing on: an address that opens the game in a given street (?niveau=global&d=x,z, or ?lieu=vieux-port),
   a search of the street names on the start map, and a photo of the view signed with the name of the street. */
const MARQUE = 'Tarpin Haut';                                         // the name of the game: « tarpin », Marseille for « very »
const SITE = 'atoll92.github.io/Tarpin-Haut';                    // printed on the photos
const LIEUX = [                                                      // slug, name, x, z (level axes of « Marseille global », game units)
  ['vieux-port', 'Vieux-Port', -83, 75.8], ['mucem', 'MUCEM · fort Saint-Jean', -331.6, 45.8], ['arenc', 'Arenc · tour CMA CGM', -262, -462], ['pointe-rouge', 'Pointe Rouge', -175, 1490], ['bonne-mere', 'Notre-Dame de la Garde', -140.6, 389], ['velodrome', 'Stade Vélodrome', 337.5, 747.1],
  ['vallon-des-auffes', 'Vallon des Auffes', -560, 357], ['plages-du-prado', 'Plages du Prado · David', -59.3, 1052], ['cite-radieuse', 'Cité radieuse', 373.8, 1004.6], ['chateau-borely', 'Château Borély', 100, 1110], ['archipel', 'Résidence Archipel · rue Callelongue', 240, 1110], ['longchamp', 'Palais Longchamp', 299.2, -180.4],
  ['panier', 'Le Panier', -230.9, -49], ['la-plaine', 'La Plaine', 151.1, 91], ['cours-julien', 'Cours Julien', 97.2, 123.2], ['saint-charles', 'Gare Saint-Charles', 28.9, -122.2], ['canebiere', 'La Canebière', 6.8, 23.1],
  ['pharo', 'Palais du Pharo', -386, 129.4], ['borely', 'Parc Borély', 98.3, 1035.2], ['catalans', 'Plage des Catalans', -462.6, 215.1], ['castellane', 'Place Castellane', 111.4, 325.8], ['major', 'La Major', -283.2, -32.1],
  ['friche', 'Friche la Belle de Mai', 227.3, -342.2], ['opera', 'Opéra', -46.9, 127.6], ['prefecture', 'Préfecture', 11, 228.7], ['reformes', 'Les Réformés', 138.9, -42.1], ['prophete', 'Plage du Prophète', -312.3, 691.6], ['refuge', 'Place du Refuge', -232.8, -17.4],
  ['grande-roue', 'La Grande Roue · Escale Borély', -44.4, 1199.4], ['hippodrome', 'Hippodrome Borély', 20, 1150], ['plage-huveaune', 'Plage de l’Huveaune · surf', -56, 1098], ['escalette', 'Parapentes de l’Escalette', -430, 2162],
  ['montredon', 'La Madrague de Montredon', -428, 1845], ['mont-rose', 'Le Mont Rose', -490, 1890],
  ['goudes', 'Les Goudes', -608, 2205], ['callelongue', 'Callelongue', -452, 2378],
  ['marseilleveyre', 'Sommet de Marseilleveyre', -76.25, 2075.25], ['calanque-de-marseilleveyre', 'Calanque de Marseilleveyre', -62.75, 2474.25], ['podestat', 'Calanque de Podestat', 177.75, 2421.25], ['escu', 'Calanque de l\'Escu', 295.5, 2381.5],
  ['jarre', 'Île de Jarre', -242.25, 2764.25], ['jarron', 'Jarron', -353.5, 2722.75],
  ['porte-d-aix', 'Porte d’Aix', -83.5, -98], ['semaphore', 'Sémaphore de Callelongue', -386, 2436], ['viaduc-des-auffes', 'Viaduc du Vallon des Auffes', -552, 372]];
MAPS.global.rues = 'levels/maps/global-rues.json';
const TELEPHONE_GRAND = false;                                      // true once the whole city has been seen to hold on real phones: links then open it there too
const lien = { note: '', pending: null, rues: null, ruesFor: '', ruesFail: false };
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* The address of the page says where to start: applied once, before the level played last is opened, then taken out of the address
   so that a reload does not bring the player back there. On a phone, an explicit link to a place or circuit in Marseille global opens
   the light rue d'Italie first and offers to load the requested spot in LITE via tutoLourdOk (unless the player already accepted it). */
function lienBoot() {
  let q; try { q = new URLSearchParams(location.search); } catch { return; }
  const lieu = LIEUX.find((l) => l[0] === (q.get('lieu') || '').toLowerCase()), d = (q.get('d') || '').split(',').map(Number), ciel = q.get('ciel'); let cc = circDec(q.get('circuit') || '');
  let niv = lieu ? 'global' : q.get('niveau') || (cc ? 'global' : null), pt = lieu ? { x: lieu[2], z: lieu[3] } : d.length === 2 && d.every(Number.isFinite) ? { x: d[0], z: d[1] } : null;
  if (!['bureau', 'marseille', 'bb', 'global'].includes(niv)) niv = null;
  const strip = () => { try { for (const k of ['lieu', 'niveau', 'd', 'ciel', 'grand', 'nouveau', 'circuit', 't', 'nom', 'pn', 'pr', 'dep', 'c', 'par']) q.delete(k); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch { /* the address stays as it is */ } };
  if (!niv && !ciel) {
    return;
  }
  const isNouveau = q.get('nouveau') === '1';
  if (isNouveau && store.get('drone-bureau-niveau')) { strip(); return; }      // « for a first visit only »: a player who already has a level keeps it
  if (niv) {
    const t = parseFloat(q.get('t'));
    const ex = cc ? { nom: q.get('nom') || '', id: q.get('c') || '', auteur: q.get('par') || '', pn: q.get('pn') ? q.get('pn').split('|') : null, pr: q.get('pr') ? q.get('pr').split('_').map(Number) : null, dep: q.get('dep') ? q.get('dep').split(',').map(Number) : null } : null;
    const heavyOk = store.get('tarpin-telephone-lourd') === 'oui';
    if (LITE && !TELEPHONE_GRAND && (niv === 'bb' || niv === 'global') && q.get('grand') !== '1' && !heavyOk) {
      if (!isNouveau) {
        lien.pending = { niv, pt, cc, ex, t: t > 0 && t < 36000 ? +t.toFixed(2) : 0, label: lieu ? lieu[1] : ex && ex.nom ? ex.nom : cc ? 'ce circuit' : '', ciel: ciel && AMB_ORDER.includes(ciel) ? ciel : '' };
      } else {
        lien.note = "Sur téléphone, on commence par le quartier de la rue d'Italie. Toute la ville est dans « Niveau ».";
      }
      cc = null; niv = 'marseille'; pt = null;
    }
    if (cc && CIRC.LEVELS.includes(niv)) {                              // a circuit sent by someone: kept for this level, and raced as soon as it opens
      store.set('drone-bureau-circuit-recu-' + niv, JSON.stringify({ c: circEnc(cc), t: t > 0 && t < 36000 ? +t.toFixed(2) : 0, ...circExtraOf(circExtra(cc, ex)) })); store.set('drone-bureau-circuit-ouvrir', niv); pt = null;
    }
    store.set('drone-bureau-niveau', niv); store.set('drone-bureau-niveau-essai', '');
    if (pt && MAPS[niv]) { store.set('drone-bureau-depart-' + niv, JSON.stringify({ x: +pt.x.toFixed(2), z: +pt.z.toFixed(2) })); setPlay('libre', true); }
  }
  if (ciel && AMB_ORDER.includes(ciel)) amb.once = ciel;
  strip();
}
/* On a phone, when a shared link pointed into Marseille global / BB and the player has not yet accepted the heavy level,
   offer to load the exact requested place or circuit (only its target district is fetched first via districtFirst). */
async function lienOfferPending() {
  const p = lien.pending; if (!p) return; lien.pending = null;
  if (typeof tutoLourdOk !== 'function') return;
  const ok = await tutoLourdOk(p.niv, p.label);
  if (!ok) return;
  if (p.cc && CIRC.LEVELS.includes(p.niv)) {
    store.set('drone-bureau-circuit-recu-' + p.niv, JSON.stringify({ c: circEnc(p.cc), t: p.t, ...circExtraOf(circExtra(p.cc, p.ex)) }));
    store.set('drone-bureau-circuit-ouvrir', p.niv);
  } else if (p.pt && MAPS[p.niv]) {
    store.set('drone-bureau-depart-' + p.niv, JSON.stringify({ x: +p.pt.x.toFixed(2), z: +p.pt.z.toFixed(2) }));
    setPlay('libre', true);
  }
  if (p.ciel) amb.once = p.ciel;
  store.set('drone-bureau-niveau', p.niv); store.set('drone-bureau-niveau-essai', '');
  await setLevel(p.niv);
}
/* the address that opens the game where the craft is (in flight or paused), or at the chosen start (in the menu) */
function lienHere() {
  const fly = game.state === 'paused' || game.state === 'play', x = fly ? drone.pos.x : depart.at ? depart.at.x : depart.home.x, z = fly ? drone.pos.z : depart.at ? depart.at.z : depart.home.z;
  const u = new URL(SHARE_BASE); u.search = ''; u.hash = ''; u.searchParams.set('niveau', world.cityId); u.searchParams.set('d', x.toFixed(1) + ',' + z.toFixed(1));
  if (settings.weather && AMB_ORDER.includes(amb.id)) u.searchParams.set('ciel', amb.id);
  return { url: u.toString().replace('%2C', ','), where: placeName(x, z) };
}
function placeName(x, z) { if (!world.city) return ''; const o = city.off, st = streetAt(x - o.x, z - o.z), L = dist.list; return [st, L ? L[dist.cur].name.split(' · ')[0] : ''].filter(Boolean).join(', '); }
async function lienShare() {
  if (!departOk()) return; const { url, where } = lienHere(), text = where ? `Viens voler tarpin haut : ${where}, Marseille.` : 'Viens voler tarpin haut au-dessus de Marseille.';
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Lien copié : il ouvre le jeu ici' + (where ? ' (' + where + ')' : '')); }
  catch { scanStatus('Lien de ce lieu : ' + url); }
}

/* ---- street search on the start map: the names of every district of the level, one point each, plus the well-known places */
function ruesLoad() {
  const id = world.cityId, m = MAPS[id]; $('sm-find').hidden = !(m && m.rues); $('sm-q').value = ''; $('sm-res').textContent = '';
  if (!m || !m.rues || lien.ruesFor === id) return; lien.ruesFor = id; lien.rues = null; lien.ruesFail = false;
  fetch(m.rues).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => { if (lien.ruesFor !== id) return; lien.rues = j.n.map((n, i) => ({ n, k: plain(n), x: j.p[2 * i], z: j.p[2 * i + 1] })); if (depart.open && $('sm-q').value) ruesFind(); })
    .catch((e) => { console.error(e); if (lien.ruesFor === id) { lien.ruesFail = true; lien.ruesFor = ''; } });
}
function ruesFind() {
  const box = $('sm-res'), q = plain($('sm-q').value), add = (r) => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), t = document.createElement('small'), L = dist.list;
    const d = L && L.find((qd, i) => districtRects(qd, i).some((c) => r.x > c[0] && r.x < c[2] && r.z > c[1] && r.z < c[3]));
    b.type = 'button'; n.textContent = r.n; t.textContent = r.tag || (d ? d.name.split(' · ')[0] : ''); b.append(n, t); li.append(b); box.append(li);
    b.addEventListener('click', () => ruesPick(r));
  };
  box.textContent = '';
  if (!q) { if (world.cityId === 'global' && document.activeElement === $('sm-q')) for (const l of LIEUX.slice(0, 8)) add({ n: l[1], x: l[2], z: l[3], tag: 'lieu' }); return; }      // nothing typed yet: the places everyone asks for
  const words = q.split(' '), hit = (k) => { let s = 0; for (const w of words) { const i = (' ' + k).indexOf(' ' + w); if (i < 0) { if (!k.includes(w)) return -1; s += 3; } else s += i ? 1 : 0; } return s + k.length * 0.001; };
  const out = []; if (world.cityId === 'global') for (const l of LIEUX) { const s = hit(plain(l[1] + ' ' + l[0])); if (s >= 0) out.push({ s: s - 1, n: l[1], x: l[2], z: l[3], tag: 'lieu' }); }
  const known = new Set(out.map((r) => plain(r.n))); for (const r of lien.rues || []) { const s = hit(r.k); if (s >= 0 && !known.has(r.k)) out.push({ s, n: r.n, x: r.x, z: r.z, tag: '' }); }
  out.sort((a, b) => a.s - b.s);
  if (!out.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = lien.rues ? 'Aucune rue de ce nom dans la zone modélisée. Touchez la carte pour choisir un point.' : lien.ruesFail ? 'La liste des rues est indisponible : touchez la carte.' : 'Chargement des rues…'; box.append(li); return; }
  for (const r of out.slice(0, 8)) add(r);
}
function ruesPick(r) {
  const V = depart.view; depart.pick = { x: r.x, z: r.z }; V.k = Math.max(V.k, Math.max(depart.fit * 2, 6) * 0.6); V.x = r.x; V.z = r.z + 50 / V.k; departClampView();
  $('sm-q').value = r.n; $('sm-res').textContent = ''; departInfo(r.n + ' : « Partir d\'ici » pour valider'); $('sm-ok').disabled = false; departDraw(); $('sm-ok').focus?.();
}
$('sm-q').addEventListener('input', ruesFind); $('sm-q').addEventListener('focus', ruesFind);
$('sm-q').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); $('sm-res').querySelector('button')?.click(); } else if (e.code === 'Escape') { if ($('sm-q').value) { $('sm-q').value = ''; ruesFind(); } else departClose(); } });
$('btn-share').addEventListener('click', lienShare);

/* ---- photo: the view as it was drawn (no instruments), signed with the street like a Marseille street plate */
const photo = { want: false, busy: false };
function photoAsk() { if (photo.busy || (game.state !== 'play' && game.state !== 'replay')) return; photo.want = true; }
function photoTake() {                                               // called straight after the frame is drawn: the picture is still in the canvas
  photo.want = false; photo.busy = true;
  try {
    const W = canvas.width, H = canvas.height, k = Math.min(1, 2560 / W), w = Math.round(W * k), h = Math.round(H * k), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), u = h / 1080, P = game.state === 'replay' ? camera.position : drone.pos, where = placeName(P.x, P.z), st = where.split(', ')[0].replace(/^\d+\s*(bis|ter|[a-c])?\s+/i, '');                // the plate bears the street, not the house number
    g.drawImage(canvas, 0, 0, w, h);
    const sh = g.createLinearGradient(0, h - 190 * u, 0, h); sh.addColorStop(0, 'rgba(8,14,20,0)'); sh.addColorStop(1, 'rgba(8,14,20,.62)'); g.fillStyle = sh; g.fillRect(0, h - 190 * u, w, 190 * u);
    const name = (world.city ? st || where || 'Marseille' : world.name || MARQUE).toUpperCase(), pad = 34 * u, ph = 78 * u; g.font = `800 ${46 * u}px "Big Shoulders Display","Arial Narrow",sans-serif`; g.textBaseline = 'middle';
    const pw = Math.min(w - 2 * pad, g.measureText(name).width + 56 * u), x0 = pad, y0 = h - pad - ph - 30 * u, rr = (x, y, a, b, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + a, y, x + a, y + b, r); g.arcTo(x + a, y + b, x, y + b, r); g.arcTo(x, y + b, x, y, r); g.arcTo(x, y, x + a, y, r); g.closePath(); };
    rr(x0, y0, pw, ph, 7 * u); g.fillStyle = '#17408b'; g.fill(); rr(x0 + 6 * u, y0 + 6 * u, pw - 12 * u, ph - 12 * u, 3 * u); g.lineWidth = 2.2 * u; g.strokeStyle = '#f3efe4'; g.stroke();
    g.fillStyle = '#f3efe4'; g.fillText(name, x0 + 28 * u, y0 + ph / 2 + 2 * u, pw - 56 * u);
    g.font = `${19 * u}px "Share Tech Mono",ui-monospace,Menlo,monospace`; g.fillStyle = 'rgba(243,239,228,.92)';
    g.fillText(MARQUE + ' · ' + (world.city ? 'Marseille à vol de drone · ' : '') + SITE, x0 + 2 * u, h - pad - 4 * u, w - 2 * pad);
    const slug = plain(st || where || world.name || 'vol').replace(/ /g, '-').slice(0, 40) || 'vol', file = `marseille-${slug}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.jpg`;
    cv.toBlob(async (b) => {
      try {
        if (!b) throw new Error('image vide');
        const f = new File([b], file, { type: 'image/jpeg' });
        if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: MARQUE }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('Photo enregistrée' + (st ? ' : ' + st : ''));
      } catch (e) { console.error(e); toast("La photo n'a pas pu être enregistrée"); } finally { photo.busy = false; }
    }, 'image/jpeg', 0.92);
  } catch (e) { console.error(e); photo.busy = false; toast("La photo n'a pas pu être enregistrée"); }
}
$('btn-photo').addEventListener('click', photoAsk);

/* ---- clip: twelve seconds of the flight as an upright video (9:16, the shape of phone feeds), signed like the photos. The middle of the
   view is copied to a small canvas after each frame and that canvas is recorded: nothing leaves the device, the file is saved at the end. */
const clip = { on: false, cv: null, g: null, rec: null, parts: [], t: 0, len: 12, name: '', nt: 0 };
function clipToggle() {
  if (clip.on) { clipStop(); return; } if (game.state !== 'play' && game.state !== 'replay') return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('Ce navigateur ne sait pas enregistrer de vidéo'); return; }
  const cv = clip.cv = document.createElement('canvas'); cv.width = 720; cv.height = 1280; clip.g = cv.getContext('2d');
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  try { clip.rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined); } catch (e) { console.error(e); toast("L'enregistrement n'a pas pu démarrer"); return; }
  clip.parts = []; clip.rec.ondataavailable = (e) => { if (e.data && e.data.size) clip.parts.push(e.data); };
  clip.rec.onstop = () => { const b = new Blob(clip.parts, { type: clip.rec.mimeType || 'video/webm' }); if (!b.size) { toast("Le clip est vide : l'enregistrement a échoué"); return; }
    const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = `tarpin-haut-${plain(clip.name || 'vol').replace(/ /g, '-').slice(0, 40) || 'vol'}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.${/mp4/.test(b.type) ? 'mp4' : 'webm'}`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000); toast('Clip enregistré'); };
  clip.rec.start(); clip.on = true; clip.t = 0; clip.nt = 0; $('btn-clip').classList.add('rec'); toast(`Enregistrement : ${clip.len} s (J pour arrêter avant)`);
}
function clipFrame(dt) {                                             // straight after the frame is drawn
  const g = clip.g, W = 720, H = 1280, cw = canvas.width, ch = canvas.height, wide = cw / ch > 9 / 16, sw = wide ? ch * 9 / 16 : cw, sh = wide ? ch : cw * 16 / 9;
  g.drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, W, H);
  if ((clip.nt -= dt) <= 0) { clip.nt = 0.5; const P = game.state === 'replay' ? camera.position : drone.pos; clip.name = world.city ? (placeName(P.x, P.z).split(', ')[0].replace(/^\d+\s*(bis|ter|[a-c])?\s+/i, '') || 'Marseille') : (world.name || MARQUE); }
  const sh2 = g.createLinearGradient(0, H - 260, 0, H); sh2.addColorStop(0, 'rgba(8,14,20,0)'); sh2.addColorStop(1, 'rgba(8,14,20,.7)'); g.fillStyle = sh2; g.fillRect(0, H - 260, W, 260);
  const name = clip.name.toUpperCase(); g.font = '800 44px "Big Shoulders Display","Arial Narrow",sans-serif'; g.textBaseline = 'middle'; const pw = Math.min(W - 60, g.measureText(name).width + 52), x0 = 30, y0 = H - 168;
  g.fillStyle = '#17408b'; g.beginPath(); g.roundRect ? g.roundRect(x0, y0, pw, 74, 7) : g.rect(x0, y0, pw, 74); g.fill(); g.strokeStyle = '#f3efe4'; g.lineWidth = 2.2; g.strokeRect(x0 + 6, y0 + 6, pw - 12, 62); g.fillStyle = '#f3efe4'; g.fillText(name, x0 + 26, y0 + 39, pw - 52);
  g.font = '22px "Share Tech Mono",ui-monospace,Menlo,monospace'; g.fillStyle = 'rgba(243,239,228,.94)'; g.fillText(MARQUE + ' · ' + SITE, x0 + 2, H - 52, W - 60);
  if ((clip.t += dt) >= clip.len) clipStop();
}
function clipStop() { if (!clip.on) return; clip.on = false; $('btn-clip').classList.remove('rec'); try { clip.rec.stop(); } catch (e) { console.error(e); } }
$('btn-clip').addEventListener('click', () => clip15Key());      // « Clip 15 s » (70-clip.js); the live clip above is its fallback where WebCodecs is missing

/* ---- the way back to the page that presents the game, where the support link lives (only where that page exists: not in a copy of the game alone) */
if (/github\.io$/.test(location.hostname) || location.hostname === 'game.test') $('lnk-soutien').hidden = false;
/* ---- visits: a count without cookies, off until COMPTEUR holds the address of a GoatCounter site (https://<name>.goatcounter.com/count) */
const COMPTEUR = '';
if (/^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/.test(COMPTEUR)) { const s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = COMPTEUR; document.head.append(s); }

/* ---- a level being fetched: a real bar (the big levels weigh tens of megabytes) and the controls to read meanwhile */
const loadUi = { on: 0, which: '', tip: 0, tipT: null };
/* what to know while the city comes: one at a time, a new one every few seconds */
const LOAD_TIPS = [
  ['Départ', "Dans le menu, « Choisir sur la carte » : cherchez votre rue et décollez devant chez vous."],
  ['Course', 'Suivez la flèche orange : elle montre la prochaine porte, même cachée derrière un immeuble.'],
  ['Crash', 'Après un crash, une touche ou un stick vous fait repartir tout de suite de la dernière porte.'],
  ['Photo', 'O prend une photo de la vue, signée du nom de la rue ; J filme 12 secondes à la verticale.'],
  ['Replay', "À l'arrivée, « Revoir le vol » : montage automatique, vue pilote, ou la caméra de votre choix."],
  ['Style', 'En ville, raser le sol, frôler un mur ou passer sous l’Ombrière rapporte des points de style.'],
  ['Mistral', 'Par mistral, le vent pousse le drone par rafales : à l’abri des immeubles, c’est plus calme.'],
  ['Circuit', 'En vol libre, X pose une porte où vous êtes : votre circuit, puis un lien pour défier vos amis.'],
  ['Vue', 'C passe de la vue FPV à la vue suivie ; R ramène à la dernière porte.'],
  ['Ciel', 'L change d’heure et de météo en vol : heure dorée, nuit, orage…'],
  ...(DESKTOP ? [] : [
    ['Fluidité', 'Gardez la fenêtre du jeu au premier plan : cachée ou en arrière-plan, elle ralentit.'],
    ['Fluidité', 'Fermez les onglets lourds : chacun prend de la mémoire au jeu.'],
    ['Fluidité', 'Le jeu est plus fluide dans Chrome ou Edge, accélération matérielle activée.'],
  ]),
];
/* « Conseils pour la fluidité » in the menu's Réglages, and once per device a toast when the browser or the renderer will hold the game back */
const PERF_BROWSER = (() => { const u = navigator.userAgent; return /Firefox\//.test(u) ? 'firefox' : (/Safari\//.test(u) && !/Chrome|Chromium|Edg\//.test(u)) ? 'safari' : 'chromium'; })();
function perfTips() {
  const list = $('perf-tips-list'), al = $('perf-tips-alert'); if (!list) return;
  const tips = DESKTOP ? [
    ['Qualité « Auto »', 'l’image passe en « Haute », essaie « Ultra » si la machine suit, et redescend d’elle-même si le jeu ralentit.'],
    ['Plein écran', 'F11 ou Alt+Entrée : rien d’autre à dessiner que le jeu.'],
    ['Autres logiciels', 'un navigateur ou un logiciel lourd ouvert à côté prend de la mémoire et de la carte graphique au jeu.'],
  ] : [
    ['Fenêtre au premier plan', 'le jeu ralentit dès qu’elle est cachée ou en arrière-plan.'],
    ['Peu d’onglets ouverts', 'un seul onglet lourd ouvert à côté suffit à prendre de la mémoire au jeu.'],
    ['Accélération matérielle activée', PERF_BROWSER === 'chromium' ? 'vérifiez dans chrome://settings/system (edge://settings/system dans Edge).' : PERF_BROWSER === 'firefox' ? 'vérifiez dans Paramètres › Général › Performances.' : 'elle est toujours active dans Safari.'],
    ['Qualité « Auto »', 'la qualité de l’image passe en « Haute » et redescend d’elle-même si le jeu ralentit.'],
    ['Chrome ou Edge', 'le jeu y est testé et plus fluide ; les radios USB, « Filmer » avec le son et l’export 4K n’y marchent que là.'],
  ];
  list.textContent = ''; for (const [k, t] of tips) { const li = document.createElement('li'); li.innerHTML = '<b></b> : '; li.firstChild.textContent = k; li.append(t); list.appendChild(li); }
  const msg = IS_SOFTWARE_GL ? 'La carte graphique n’est pas utilisée : le jeu est dessiné par le processeur, très lentement. Activez l’accélération matérielle du navigateur, puis relancez-le.'
    : !DESKTOP && PERF_BROWSER !== 'chromium' ? (PERF_BROWSER === 'firefox' ? 'Vous jouez dans Firefox' : 'Vous jouez dans Safari') + ' : le jeu y tourne, mais il est plus fluide dans Chrome ou Edge.' : '';
  al.hidden = !msg; al.textContent = msg;
  if (msg && !navigator.webdriver && !store.get('tarpin-conseil-fluidite')) { store.set('tarpin-conseil-fluidite', '1'); setTimeout(() => toast(msg.split(' : ')[0] + ' : voir Réglages › Conseils pour la fluidité'), 2500); }
}
queueMicrotask(perfTips);
function loadTip() {
  const el = $('ld-tip'); if (!el) return; const [k, t] = LOAD_TIPS[loadUi.tip++ % LOAD_TIPS.length];
  el.textContent = ''; const b = document.createElement('b'); b.textContent = k; el.append(b, t);
}
const mo = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',');
function loadBegin(title) {
  loadUi.on++; loadUi.which = ''; $('ld-title').textContent = title; $('ld-fill').style.width = '0'; $('ld-bar').classList.add('busy'); $('ld-sub').textContent = 'Connexion…';
  const k = $('ld-keys'); k.textContent = ''; let rows = 0;                        // the first group of the controls, whole pairs only (a key without its line was left at the end)
  for (const n of $('keys').children) { if (n.className === 'grp') { if (rows) break; k.append(n.cloneNode(true)); continue; } if (n.tagName === 'DT' && rows >= 6) break; k.append(n.cloneNode(true)); if (n.tagName === 'DD') rows++; }
  $('ld-keys').hidden = $('ld-h').hidden = LITE || touchAxes.active;                  // on a phone the keys mean nothing: the tips say enough
  loadUi.tip = Math.floor(Math.random() * LOAD_TIPS.length); loadTip(); clearInterval(loadUi.tipT); loadUi.tipT = setInterval(loadTip, 5200);
  tutoLoading();                                                                   // a newcomer, or the tutorial on its way: its first step's controls (48-tuto.js)
  $('loading').hidden = false;
}
function loadBytes(which, got, total) {
  if (!loadUi.on || (loadUi.which && loadUi.which !== which)) return; loadUi.which = which; const known = total > 0 && got <= total;
  $('ld-bar').classList.toggle('busy', !known); if (known) $('ld-fill').style.width = (got / total * 100).toFixed(1) + '%';
  $('ld-sub').textContent = known ? `${Math.round(got / total * 100)} % · ${mo(got)} / ${mo(total)} Mo` : `${mo(got)} Mo reçus`;
}
function loadSay(text) { if (!loadUi.on) return; loadUi.which = ''; $('ld-bar').classList.add('busy'); $('ld-sub').textContent = text; }
function loadEnd() { loadUi.on = Math.max(0, loadUi.on - 1); if (!loadUi.on) { $('loading').hidden = true; clearInterval(loadUi.tipT); } }
