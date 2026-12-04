/* FR / EN switcher for the Tarpin Haut landing page (public/index.html).
   Shares localStorage['tarpin-lang'] with game-src/69-i18n.js; auto-detects English browsers when !navigator.webdriver. */
(() => {
  const KEY = 'tarpin-lang';
  const readLang = () => {
    try {
      const q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'fr') { try { localStorage.setItem(KEY, q); } catch { /* private */ } return q; }
      const saved = localStorage.getItem(KEY);
      if (saved === 'en' || saved === 'fr') return saved;
      if (!navigator.webdriver && /^en\b/i.test(navigator.language || '')) return 'en';
    } catch { /* ignore */ }
    return 'fr';
  };
  let cur = readLang();

  const st = document.createElement('style');
  st.textContent = `
    .lang-sw{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background:rgba(11,26,42,.65);border:1px solid rgba(159,196,214,.35);margin-left:10px;vertical-align:middle}
    .lang-sw button{border:0;background:transparent;color:rgba(243,239,228,.65);padding:3px 7px;border-radius:999px;cursor:pointer;font:inherit;font-size:11px;line-height:1}
    .lang-sw button[aria-pressed="true"]{background:#ff7a1a;color:#0b1a2a;font-weight:700}
  `;
  document.head.appendChild(st);

  const TITLE_FR = document.title;
  const TITLE_EN = 'Tarpin Haut · Free Browser FPV Drone Simulator over Marseille & the Calanques';

  const DICT = new Map([
    ['Soutenir', 'Support'],
    ['Jouer', 'Play'],
    ['Jouer maintenant', 'Play now'],
    ['Soutenir le jeu', 'Support the game'],
    ['Pilotez un drone FPV au\u2011dessus de Marseille', 'Fly an FPV Drone over Marseille'],
    ['Pilotez un drone FPV au-dessus de Marseille', 'Fly an FPV Drone over Marseille'],
    ['Apprenez à piloter un drone au\u2011dessus de Marseille', 'Fly an FPV Drone over Marseille'],
    ['Apprenez à piloter un drone au-dessus de Marseille', 'Fly an FPV Drone over Marseille'],
    ['Pilotez un drone dans Marseille', 'Fly an FPV Drone over Marseille'],
    ['Le seul simulateur FPV gratuit dans le navigateur, du vol assisté au mode Acro avec votre radiocommande USB — au-dessus de Marseille et des Calanques, reconstruits rue par rue.', 'The only free browser FPV drone simulator — from Assisted mode to full 480 Hz Acro with your USB radio — flying over Marseille and the Calanques rebuilt street by street.'],
    ['Ou décollez de chez vous', 'Or take off from any street'],
    ['Votre rue à Marseille', 'Search any street in Marseille'],
    ['Gratuit, sans installation ni compte. Clavier, souris, manette ou radio USB (EdgeTX, OpenTX, DJI) ; jouable aussi sur téléphone.', 'Free, no install, no account required. Keyboard, mouse, gamepad, or USB radio (EdgeTX, OpenTX, DJI); also playable on mobile.'],
    ['Quatre façons de tenir les manches', 'Four ways to fly'],
    ["Du premier décollage au vrai vol acrobatique, on change de mode en plein vol. Un crash ne coûte rien : l'engin repart aussitôt.", 'From your very first take-off to full acro freestyle — switch flight modes mid-air. Crashes cost nothing: instant respawn.'],
    ['Assisté', 'Assisted'],
    ['Le drone tient son altitude et freine seul dès que vous lâchez les touches. Vous apprenez les quatre axes sans vous battre avec la gravité.', 'Holds altitude and auto-brakes when you release the keys. Learn all four axes without fighting gravity.'],
    ['Souris', 'Mouse'],
    ['Il va où vous regardez. Vous apprenez à tracer une trajectoire, à enchaîner les virages et à passer dans les rues étroites.', 'Flies where you aim. Carve smooth lines, chain turns, and thread narrow streets effortlessly.'],
    ['Manuel', 'Manual (Angle)'],
    ["Gaz directs et inclinaison libre jusqu'à 55°. Les deux manches s'affichent à l'écran pour voir ce que font vos mains.", 'Direct throttle control and up to 55° tilt. On-screen stick overlay shows your exact inputs.'],
    ['Acro & radio USB', 'Acro & USB Radio'],
    ['Physique 480 Hz, rates et PID Betaflight, préréglages 5″ / cinewhoop / whoop et branchement direct de votre radiocommande USB — gratuit dans le navigateur.', '480 Hz physics, Betaflight rates & PIDs, 5″ / cinewhoop / whoop presets, and plug-and-play USB radio support — free in your browser.'],
    ["Le jeu donne des réflexes, pas une autorisation de vol. Avant de faire voler un vrai drone dehors, consultez les règles de la DGAC.", 'This simulator builds reflexes, not flight clearance. Always check local drone regulations before flying outdoors.'],
    ['Les quatre axes, à essayer ici', 'Try all four flight axes'],
    ['Gaz', 'Throttle'],
    ['Lacet', 'Yaw'],
    ['Tangage', 'Pitch'],
    ['Roulis', 'Roll'],
    ['Manche gauche', 'Left stick'],
    ['Manche droit', 'Right stick'],
    ['Marseille et les Calanques, à leur vraie place', 'Marseille & the Calanques, to real scale'],
    ['Marseille, à sa vraie place', 'Marseille, to real scale'],
    ['Mission · Secours en calanques', 'Mission · Calanques Rescue'],
    ['Voler à Callelongue', 'Fly Callelongue'],
    ['Y voler', 'Fly here'],
    ['Vingt-six siècles de port, et la Bonne Mère qui surveille le tout.', '26 centuries of harbour history, watched over by Notre-Dame de la Garde.'],
    ['La colline monte à 149 mètres : en drone, une longue montée au-dessus des toits.', 'A 149 m climb over terracotta roofs to Marseille’s iconic hilltop basilica.'],
    ['Un port de pêche de poche sous le viaduc de la Corniche.', 'A tiny fishing cove tucked under the stone arches of the Corniche viaduct.'],
    ["La Corniche se suit d'un trait, des Catalans aux plages du Prado.", 'Sweep along the coastal Corniche from Catalans beach to the Prado.'],
    ["La nuit, c'est soir de match : pelouse éclairée, tribunes pleines.", 'At night, it’s match day: floodlit pitch and roaring stands.'],
    ['Au Panier, un concert de rap sur la place : la scène, les enceintes, le public.', 'In Le Panier, an open-air night concert on the square.'],
    ['Place Jean-Jaurès, un feu haut comme un immeuble et la foule qui tourne autour.', 'A towering bonfire and dancing crowd on Place Jean-Jaurès.'],
    ["Ce qu'on y fait", 'What you can do'],
    ['Vol libre & Calanques', 'Free Roam & Calanques'],
    ["Pas de chrono : décollez de n'importe quelle rue de la carte et explorez la ville, la mer, les parapentes, la Grande Roue et les falaises jusqu'à Jarre.", 'No timer: take off from any street and explore the city, sea, paragliders, Ferris wheel, and limestone cliffs down to Jarre Island.'],
    ['Missions Secours & Incendie', 'Rescue & Wildfire Missions'],
    ['Hélitreuillez des randonneurs sur les sentiers des Calanques, ou combattez un feu de garrigue aux côtés des Canadairs.', 'Winch stranded hikers off Calanques trails, or fight a wind-driven brush fire alongside Canadair water bombers.'],
    ['Défi du jour & Rivaux IA', 'Daily Challenge & AI Rivals'],
    ["Un parcours quotidien avec le drone fantôme du meilleur pilote, jusqu'à trois rivaux IA et un classement en ligne sans compte.", 'A daily course with the top pilot’s ghost drone, up to three AI rivals, and an online leaderboard with no account needed.'],
    ['Éditeur de parcours', 'Community Course Editor'],
    ["Posez vos portes en vol ou sur la carte, vérifiez votre tracé avec l'IA, publiez-le à la communauté et défiez vos amis avec un lien.", 'Drop gates mid-flight or on the map, test-verify with AI, publish to the community, and challenge friends with a single link.'],
    ['Livraison & Trottinette', 'Express Delivery & Scooter'],
    ['Livrez des commandes marseillaises en drone ou traversez les rues en trottinette électrique : dérapages, sauts, wheelies et turbo.', 'Deliver local orders by drone or tear through the streets on an electric scooter: drifts, hops, wheelies, and turbo.'],
    ['Replay, Photo & Clip 9:16', 'Replay, Photo & 9:16 Clips'],
    ['Rejouez votre vol en montage auto ou vue pilote avec le son, signez vos photos de la plaque de rue et filmez des clips verticaux en 12 s.', 'Watch cinematic or FPV cockpit replays with audio, snap postcards stamped with the street sign, and record 12 s vertical clips.'],
    ["La carte de départ : seize quartiers, d'Arenc aux Calanques.", 'The start map: 16 seamless districts from Arenc to the Calanques.'],
    ['Fait de données ouvertes', 'Built from open geospatial data'],
    ["Le relief et les toits viennent du LiDAR HD de l'IGN, le sol de sa photo aérienne, les rues et les arbres d'OpenStreetMap, les adresses de la Base Adresse Nationale, les transports de la RTM. Là où Panoramax a des vues de rue, les façades sont les vraies ; les monuments emblématiques sont modélisés à la main.", 'Terrain and roofs come from IGN HD LiDAR and aerial orthophotos; streets and trees from OpenStreetMap; transit from RTM. Real street-level facades come from Panoramax, with iconic landmarks hand-modeled.'],
    ['Tout se joue dans le navigateur, sans compte ni cookie publicitaire. Vos scores, votre défi du jour et vos parcours publiés restent modifiables, exportables et effaçables à tout moment en un clic.', 'Everything runs in your browser with no account and no ad cookies. Export or delete your scores and published courses anytime in one click.'],
    ['Édition Desktop & Steam', 'Desktop & Steam Edition'],
    ['Liste de souhaits Steam', 'Wishlist on Steam'],
    ['En préparation · macOS & Windows', 'Coming soon · macOS & Windows'],
    ['Un café pour le prochain quartier', 'Buy a coffee for the next district'],
    ['Offrir un café', 'Buy a coffee'],
    ['Le ciel de Marseille est libre', 'The skies of Marseille are open'],
    ['Tarpin Haut est un projet indépendant, sans lien avec les lieux, clubs et institutions représentés.', 'Tarpin Haut is an independent project, unaffiliated with the places, clubs, or institutions depicted.'],
  ]);

  const AXES_EN = {
    gaz: '<b>Throttle, left stick up &amp; down.</b> Climbs or descends. In Manual/Acro, throttle holds you in the air.',
    lacet: '<b>Yaw, left stick left &amp; right.</b> Rotates the drone in place like turning your head.',
    tangage: '<b>Pitch, right stick up &amp; down.</b> Pitches the nose forward to fly ahead, or back to reverse/brake.',
    roulis: '<b>Roll, right stick left &amp; right.</b> Banks and strafes sideways without changing heading.',
  };

  const savedNodes = new Set();
  const savedAttrs = new Set();
  const savedHtml = new Map();

  function applyEn() {
    document.documentElement.lang = 'en';
    document.title = TITLE_EN;
    // Rich HTML paragraphs containing <b> tags
    const chiffres = document.querySelector('.chiffres');
    if (chiffres) {
      if (!savedHtml.has(chiffres)) savedHtml.set(chiffres, chiffres.innerHTML);
      chiffres.innerHTML = '<b>16 seamless districts</b> — from Arenc and the CMA CGM Tower down to <b>Les Goudes, Callelongue, Marseilleveyre &amp; Jarre Island</b> — with <b>51,000 real-height buildings</b>, <b>51,000 trees</b>, RTM trams, buses &amp; harbour ferry, <b>24,300 street lamps</b>, and paragliders at l’Escalette.';
    }
    const deskP = document.querySelector('#desktop p');
    if (deskP) {
      if (!savedHtml.has(deskP)) savedHtml.set(deskP, deskP.innerHTML);
      deskP.innerHTML = 'The same game offline for macOS and Windows, unlocking <b>Ultra</b> quality (Retina, 4K shadows, full-city ambient occlusion, hi-res facades) and Steam achievements.';
    }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = w.nextNode())) {
      if (node.nodeType === 3) {
        const p = node.parentElement;
        if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('.lang-sw') || p === chiffres || p === deskP) continue;
        const raw = node.nodeValue, tr = raw && raw.trim();
        if (!tr) continue;
        const en = DICT.get(tr);
        if (en && en !== tr) {
          if (node._fr === undefined) node._fr = raw;
          node.nodeValue = raw.replace(tr, en);
          savedNodes.add(node);
        }
      } else if (node.nodeType === 1 && !node.closest('.lang-sw')) {
        for (const a of ['placeholder', 'aria-label', 'title']) {
          const v = node.getAttribute(a);
          if (!v) continue;
          const en = DICT.get(v.trim());
          if (en && en !== v) {
            if (!node._frA) node._frA = {};
            if (node._frA[a] === undefined) node._frA[a] = v;
            node.setAttribute(a, en);
            savedAttrs.add(node);
          }
        }
      }
    }
    const effet = document.getElementById('effet'), banc = document.querySelector('.manches');
    if (effet && banc && AXES_EN[banc.dataset.axe]) {
      if (!savedHtml.has(effet)) savedHtml.set(effet, effet.innerHTML);
      effet.innerHTML = AXES_EN[banc.dataset.axe];
    }
  }

  function applyFr() {
    document.documentElement.lang = 'fr';
    document.title = TITLE_FR;
    for (const [el, html] of savedHtml) el.innerHTML = html;
    savedHtml.clear();
    for (const n of savedNodes) if (n._fr !== undefined) n.nodeValue = n._fr;
    savedNodes.clear();
    for (const el of savedAttrs) if (el._frA) for (const [a, v] of Object.entries(el._frA)) el.setAttribute(a, v);
    savedAttrs.clear();
  }

  // Keep stick demo text in EN when user clicks axis buttons
  const banc = document.querySelector('.manches');
  if (banc) {
    banc.querySelectorAll('.axes button').forEach((b) => b.addEventListener('click', () => {
      if (cur === 'en' && AXES_EN[b.dataset.axe]) {
        const effet = document.getElementById('effet');
        if (effet) effet.innerHTML = AXES_EN[b.dataset.axe];
      }
    }));
  }

  // Mount FR | EN switcher in top-right OSD bar
  const tr = document.querySelector('.feed .osd.tr');
  let sw = null;
  function setLang(lang) {
    cur = lang === 'en' ? 'en' : 'fr';
    try { localStorage.setItem(KEY, cur); } catch { /* ignore */ }
    if (sw) for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.lang === cur));
    if (cur === 'en') applyEn(); else applyFr();
  }
  if (tr) {
    sw = document.createElement('span');
    sw.className = 'lang-sw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Language / Langue');
    for (const code of ['fr', 'en']) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.lang = code; b.textContent = code.toUpperCase();
      b.setAttribute('aria-pressed', String(cur === code));
      b.addEventListener('click', () => setLang(code));
      sw.appendChild(b);
    }
    tr.appendChild(sw);
  }
  if (cur === 'en') applyEn();
  window.__landingI18n = { get: () => cur, set: setLang };
})();
