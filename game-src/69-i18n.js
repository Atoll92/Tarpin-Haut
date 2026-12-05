/* ------------------------------------------------------------------ FR / EN internationalisation + 3-step first-load progress bar (69-i18n.js)
   Self-contained module:
   - Enhances #loading with a 3-step visual indicator (Download -> 3D Build -> Shaders & Ready).
   - Provides FR / EN switching (?lang=en|fr, localStorage 'tarpin-lang', or browser language for real users; stays FR under webdriver unless explicitly requested).
   - Zero overhead in FR (no MutationObserver attached). In EN, translates text nodes & accessible attributes reversibly (never replaces DOM elements, safe with React #root).
   - Exposes window.__tarpin.i18n and window.__game.i18n ({ get, set, t }). */
(() => {
  const KEY = 'tarpin-lang';
  const readLang = () => {
    try {
      const q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'fr') { try { localStorage.setItem(KEY, q); } catch { /* private mode */ } return q; }
      const saved = localStorage.getItem(KEY);
      if (saved === 'en' || saved === 'fr') return saved;
      if (!navigator.webdriver && /^en\b/i.test(navigator.language || '')) return 'en';
    } catch { /* no storage */ }
    return 'fr';
  };
  let curLang = readLang();

  /* ---- CSS for the FR|EN pill and 3-step loading bar (self-contained, no style.css edits) */
  if (!document.getElementById('i18n-style')) {
    const st = document.createElement('style');
    st.id = 'i18n-style';
    st.textContent = `
      .ld-steps{display:flex;justify-content:center;gap:8px;margin:0 0 12px;font-family:var(--font-osd,monospace);font-size:11px;letter-spacing:.06em;text-transform:uppercase;flex-wrap:wrap}
      .ld-step{padding:3px 9px;border-radius:999px;border:1px solid rgba(243,239,228,.22);color:rgba(243,239,228,.45);transition:color .2s,border-color .2s,background .2s}
      .ld-step.now{color:#f3efe4;border-color:rgba(255,122,26,.85);background:rgba(255,122,26,.22)}
      .ld-step.done{color:#86efac;border-color:rgba(134,239,172,.5);background:rgba(134,239,172,.1)}
      .i18n-btn{position:fixed;top:max(12px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));z-index:260;
        display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:999px;
        background:rgba(12,24,34,.78);border:1px solid rgba(243,239,228,.28);backdrop-filter:blur(6px);
        font-family:var(--font-osd,monospace);font-size:11px;letter-spacing:.08em;color:#f3efe4}
      .i18n-btn button{border:0;background:transparent;color:rgba(243,239,228,.62);padding:4px 8px;border-radius:999px;cursor:pointer;font:inherit;line-height:1}
      .i18n-btn button[aria-pressed="true"]{background:#ff7a1a;color:#0c1822;font-weight:700}
      .i18n-btn[hidden]{display:none}
    `;
    document.head.appendChild(st);
  }

  /* ---- Exact FR -> EN dictionary (menus, Acro/Radio wizard, welcome, loading, OSD, editor, missions, React overlay) */
  const DICT = new Map([
    // Loading & stages
    ['Marseille arrive', 'Loading Marseille'],
    ['Connexion…', 'Connecting…'],
    ['En attendant, les commandes :', 'While it loads — controls:'],
    ['Construction des rues et des immeubles…', 'Building streets and buildings…'],
    ['Préparation…', 'Preparing…'],
    ['Compilation…', 'Compiling shaders…'],
    ['Chargement…', 'Loading…'],
    ['1. Téléchargement', '1. Download'],
    ['2. Construction 3D', '2. 3D Build'],
    ['3. Shaders & vol', '3. Shaders & Ready'],

    // Main menu & flight controls
    ['Niveau', 'Map'],
    ['Libre', 'Free Roam'],
    ['Sans portes ni chrono, où vous voulez', 'No gates or timer, fly anywhere'],
    ['Course', 'Race'],
    ["Les portes dans l'ordre, au chrono", 'Pass gates in order against the clock'],
    ['Missions', 'Missions'],
    ['expérimental · fictions', 'experimental · fictional'],
    ['Feu de garrigue', 'Wildfire Exercise'],
    ["Exercice fictif · un feu poussé par le vent dans les calanques : on largue des capsules d'eau, on écope en rasant la mer.", 'Fictional exercise · wind-driven brush fire in the Calanques: drop water capsules, scoop by skimming the sea.'],
    ['Secours en calanques', 'Calanques Rescue'],
    ["Départ : point d'origine", 'Start: default spot'],
    ['Départ : chargement du quartier…', 'Start: loading district…'],
    ['Choisir sur la carte', 'Pick on map'],
    ['Drone', 'Drone'],
    ['Cinewhoop', 'Cinewhoop'],
    ["Trott'", 'Scooter'],
    ['Trottinette électrique : dérapages et turbo', 'Electric scooter: drifts and turbo'],
    ['Assisté', 'Assisted'],
    ['Clavier, freine seul', 'Keyboard, auto-brakes'],
    ['Souris', 'Mouse'],
    ['Va où vous regardez', 'Flies where you aim'],
    ['Manuel', 'Manual'],
    ['Gaz directs', 'Direct throttle'],
    ['Acro', 'Acro'],
    ['Rates, sans remise à plat', 'Rates, no self-leveling'],
    ['Décoller', 'Take off'],
    ['Reprendre', 'Resume'],
    ['Recommencer', 'Restart'],
    ['Revoir le vol', 'Watch replay'],
    ['Partager ce lieu', 'Share this spot'],
    ['Partager mon temps', 'Share my time'],
    ['Commandes', 'Controls'],
    ['Accueil', 'Home'],
    ['Charger un scan', 'Load a 3D scan'],
    ['Ajouter un scan au niveau', 'Add a scan to map'],
    ['Réglages', 'Settings'],
    ['son, image, aides au vol, options', 'audio, graphics, flight aids, options'],
    ['Chien : il se réveille et vous chasse', 'Dog: wakes up and chases you'],
    ['Chien : endormi', 'Dog: asleep'],
    ['Combat : désactivé', 'Combat: off'],
    ['Combat : activé', 'Combat: on'],
    ['Livraison (expérimental) : désactivée', 'Delivery (experimental): off'],
    ['Livraison (expérimental) : activée', 'Delivery (experimental): on'],
    ['Ambiance', 'Sky & Weather'],
    ['Quartier', 'District'],
    ['Partager', 'Share'],
    ['Réglages de vol · radio, acro, rates, PID…', 'Flight settings · USB radio, Acro, rates, PID…'],
    ['Adresse : rue et numéro affichés', 'Street address: shown'],
    ['Adresse : masquée', 'Street address: hidden'],
    ['Mini-carte : masquée', 'Minimap: hidden'],
    ['Mini-carte : affichée', 'Minimap: shown'],
    ["Caméra d'atterrissage : coupée", 'Landing camera: off'],
    ["Caméra d'atterrissage : active", 'Landing camera: on'],
    ['Auto', 'Auto'],
    ["S'adapte à l'appareil", 'Adapts to device'],
    ['Ultra', 'Ultra'],
    ['Version de bureau', 'Desktop edition'],
    ['Haute', 'High'],
    ['Ombres fines, effets', 'Crisp shadows & FX'],
    ['Moyenne', 'Medium'],
    ['Plus fluide', 'Smoother FPS'],
    ['Basse', 'Low'],
    ['Petits appareils', 'Lightweight devices'],
    ['Conseils pour la fluidité', 'Performance tips'],
    ['Volume', 'Volume'],
    ['Moteur', 'Motors'],
    ['Plein écran', 'Fullscreen'],
    ['Quitter le jeu', 'Quit game'],
    ['Un café pour le prochain quartier', 'Buy a coffee for the next district'],
    ['Scan expérimental.', 'Experimental 3D scan.'],

    // Welcome / Controls modal
    ['Premier vol', 'First flight'],
    ['Avant de décoller', 'Before take-off'],
    ['Clavier', 'Keyboard'],
    ['Touches', 'Keys'],
    ['Elle dirige', 'Aims the drone'],
    ['Manette', 'Gamepad'],
    ['Ou radio', 'Or USB radio'],
    ['Tactile', 'Touch'],
    ['Deux sticks', 'Twin sticks'],
    ["C'est parti", "Let's fly"],
    ['Tutoriel · 1 min', 'Tutorial · 1 min'],
    ['Retour au menu', 'Back to menu'],

    // Phone heavy-city & friend-challenge dialogs
    ['Téléphone', 'Mobile'],
    ['Tout Marseille sur téléphone', 'Full Marseille on mobile'],
    ['Charger quand même', 'Load anyway'],
    ['Rester léger', 'Stay lightweight'],
    ["Défi d'un pilote", 'Pilot challenge'],
    ['Circuit partagé', 'Shared circuit'],
    ['Relever le défi', 'Accept challenge'],
    ['Voir le menu', 'Open menu'],

    // OSD, Replay & Touch
    ['Revoir', 'Replay'],
    ['Porte', 'Gate'],
    ['Vue FPV', 'FPV View'],
    ['Vue poursuite', 'Chase View'],
    ['Photo', 'Photo'],
    ['Clip', 'Clip'],
    ['Son', 'Sound'],
    ['Muet', 'Muted'],
    ['Menu', 'Menu'],
    ['Atterrissage', 'Landing'],
    ['Gaz · lacet', 'Throttle · Yaw'],
    ['Tangage · roulis', 'Pitch · Roll'],
    ['Style', 'Style'],
    ['Turbo', 'Turbo'],
    ['Replay', 'Replay'],
    ['Pause', 'Pause'],
    ['Lecture', 'Play'],
    ['Filmer', 'Record'],
    ['Export 4K', '4K Export'],
    ['Clip 15 s', '15 s clip'],
    ['Annuler (Échap)', 'Cancel (Esc)'],
    ['Clip en cours…', 'Making the clip…'],
    ['Clip en cours… son et fichier', 'Making the clip… sound and file'],
    ['Clip 15 s : vertical, pour téléphone', '15 s clip: upright, for phones'],
    ['Clip 15 s : paysage, 16:9', '15 s clip: landscape, 16:9'],
    ['Clip 15 s : caméra comme en vol', '15 s clip: camera as flown'],
    ['Clip 15 s : caméra montage auto', '15 s clip: camera auto edit'],
    ['Clip 15 s : caméra vue pilote', '15 s clip: camera pilot view'],
    ['Quitter', 'Exit'],
    ['Saut', 'Jump'],
    ['Tirer', 'Fire'],
    ['Lancer', 'Throw'],
    ['Ciel', 'Sky'],
    ['↺ Départ', '↺ Start'],
    ['↺ Porte', '↺ Gate'],

    // Circuits, AI rivals & Ghosts
    ['Courir ce circuit', 'Race this circuit'],
    ['Renvoyer avec mon temps', 'Send back with my time'],
    ["L'oublier", 'Dismiss'],
    ['Éditeur de parcours', 'Course editor'],
    ['Courir mon circuit', 'Race my circuit'],
    ['Partager le lien', 'Share link'],
    ['Retirer la dernière porte', 'Remove last gate'],
    ['Effacer', 'Clear'],
    ['Course du niveau', 'Official course'],
    ['Garder', 'Save'],
    ['Supprimer', 'Delete'],
    ['Rivaux IA : aucun', 'AI rivals: none'],
    ['Niveau : moyen', 'Skill: medium'],
    ['Niveau : facile', 'Skill: easy'],
    ['Niveau : difficile', 'Skill: hard'],
    ['Fantôme de mon record : oui', 'PB Ghost: on'],
    ['Fantôme de mon record : non', 'PB Ghost: off'],
    ['Fantôme du rival : oui', 'Rival ghost: on'],
    ['Fantôme du rival : non', 'Rival ghost: off'],
    ['Nom du circuit', 'Circuit name'],

    // Acro & USB Radio settings (#proset / 38-pro.js / 46-radio.js)
    ['Radio et mode acro', 'USB Radio & Acro mode'],
    ['Réglages de vol', 'Flight settings'],
    ["Pour voler à la radio comme sur un vrai quad. Le mode « Acro » ne remet rien à plat : les manches règlent des vitesses de rotation, les gaz la poussée.", 'Fly with a USB radio like a real FPV quad. Acro mode disables self-leveling: sticks control angular rates, throttle controls thrust.'],
    ['Radio', 'Radio / Controller'],
    ['Type', 'Type'],
    ['Assigner les manches…', 'Assign sticks…'],
    ["Annuler l'assignation", 'Cancel assignment'],
    ['Calibrer…', 'Calibrate…'],
    ['Inverser :', 'Invert:'],
    ['Gaz', 'Throttle'],
    ['Lacet', 'Yaw'],
    ['Tangage', 'Pitch'],
    ['Roulis', 'Roll'],
    ['Gaz à ressort (revient au centre : DJI…)', 'Spring-centered throttle (DJI, gamepad…)'],
    ['Zone morte', 'Deadzone'],
    ['Modèle sélectionné', 'Rates model'],
    ['Vitesse max', 'Max rate'],
    ['Nom du profil', 'Profile name'],
    ['Enregistrer', 'Save'],
    ['Profils', 'Profiles'],
    ['Profils de rates', 'Rate profiles'],
    ['Quad', 'Quadcopter'],
    ['Quad (mode Acro)', 'Quad (Acro mode)'],
    ["Dégâts d'hélice progressifs", 'Progressive prop damage'],
    ['Caméra FPV', 'FPV Camera'],
    ['Inclinaison', 'Camera tilt'],
    ['Champ de vision', 'FOV'],
    ['Liaison vidéo (VTX)', 'Video link (VTX)'],
    ['Parfaite (sans perte)', 'Perfect (no loss)'],
    ['Numérique O3 (débit adaptatif)', 'Digital O3 (adaptive bitrate)'],
    ['Analogique 5,8 GHz (neige & obstacles)', 'Analog 5.8 GHz (static & obstacles)'],
    ['Flou cinéma (filtre ND)', 'Cinema blur (ND filter)'],
    ['Coupé', 'Off'],
    ['ND16 · léger', 'ND16 · subtle'],
    ['ND32 · cinéma', 'ND32 · cinema'],
    ['Hélices dans le champ (FPV)', 'Props in view (FPV)'],
    ['Exposition automatique (CMOS)', 'Auto-exposure (CMOS)'],
    ['Batterie et hélices neuves', 'Fresh battery & props'],
    ['Hélices neuves', 'Fresh props'],
    ['SIGNAL FAIBLE', 'LOW SIGNAL'],
    ['HÉLICE TORDUE', 'BENT PROP'],
    ['Seuil gaz', 'Throttle breakpoint'],
    ['Mode stabilisé (Manuel)', 'Angle mode (Manual)'],
    ['Angle limite', 'Max tilt angle'],
    ['Ralenti des moteurs en vol', 'Air-mode motor idle'],
    ['Début', 'Min'],
    ['Fin', 'Max'],
    ['Fermer', 'Close'],
    ['Réinitialiser', 'Reset defaults'],
    ["La boucle de Betaflight, mêmes échelles. P bas : mou ; P haut avec peu de D : elle vibre. I tient contre le vent et les turbulences ; F donne d'avance le couple que demande le manche. TPA retire du D à plein gaz.", 'Betaflight PID loop, same scales. Low P: sluggish; high P with low D: oscillation. I holds against wind and gusts; F (feedforward) boosts stick response. TPA reduces D at high throttle.'],

    // Start map & Course Editor
    ["D'où partir ?", 'Pick your start'],
    ['Annuler', 'Cancel'],
    ["Départ d'origine", 'Default start'],
    ["Partir d'ici", 'Start here'],
    ['Votre rue, une place, un monument…', 'Search a street, square, landmark…'],
    ['Nom du parcours', 'Course name'],
    ['Ajouter sur la carte', 'Add on map'],
    ['Placer le départ', 'Place start'],
    ['Rétablir', 'Redo'],
    ['Monter', 'Raise'],
    ['Descendre', 'Lower'],
    ['Plus petite', 'Smaller'],
    ['Plus grande', 'Larger'],
    ['Insérer après', 'Insert after'],
    ['Voler et poser des portes', 'Fly & drop gates'],
    ['Tester', 'Test run'],
    ["Vérifier avec l'IA", 'Verify with AI'],
    ['Publier', 'Publish'],
    ['Tout effacer', 'Clear all'],
    ["Fermer l'éditeur", 'Close editor'],
    ['Votre parcours', 'Your course'],
    ['Votre nom de pilote', 'Pilot name'],
    ['Un pseudo suffit', 'A handle is enough'],
    ['Seulement le lien', 'Link only'],
    ["Télécharger l'image", 'Download card'],
    ['Prendre', 'Grab'],
    ['Carte', 'Map'],
    ["Retour à l'éditeur", 'Back to editor'],

    // Missions (Feu & Secours)
    ['exercice · mission expérimentale', 'exercise · experimental mission'],
    ["Quitter l'exercice", 'Exit exercise'],
    ['Rejouer', 'Play again'],
    ['Autre scénario', 'Other scenario'],
    ['Voler ici', 'Free fly here'],
    ['État du randonneur', 'Hiker condition'],
    ['Treuil', 'Winch'],
    ['Quitter la mission', 'Exit mission'],
    // Livraison Tarpin Chaud (71-arcade.js)
    ['Arcade', 'Arcade'],
    ['3 minutes · drone ou trottinette', '3 minutes · drone or scooter'],
    ['Livraison Tarpin Chaud · drone', 'Tarpin Chaud Deliveries · drone'],
    ['Livraison Tarpin Chaud · trottinette', 'Tarpin Chaud Deliveries · scooter'],
    ['Retrait', 'Pick-up'],
    ['Livraison', 'Drop-off'],
    ['Prêt ?', 'Ready?'],
    ['Livraison arcade', 'Arcade deliveries'],
    ['Entrée : rejouer · Échap : accueil. Parcours virtuel : ne livrez pas en drone en vrai, le centre de Marseille est réglementé pour les drones.', 'Enter: play again · Esc: home. A virtual city: do not deliver by drone for real, drones are regulated in central Marseille.'],

    // React overlay (App.tsx, Communaute.tsx, Pilotage.tsx, PiloteDonnees.tsx)
    ['Jouer dans Marseille', 'Fly over Marseille'],
    ['Vol libre où vous voulez', 'Free roam anywhere'],
    ['Décoller ici', 'Take off here'],
    ['Contre la montre : Défi du jour', 'Time Trial: Daily Challenge'],
    ['Les 10 meilleurs du jour', 'Today’s Top 10'],
    ['Classement des pilotes', 'Pilot Leaderboard'],
    ['Classement du parcours', 'Course Leaderboard'],
    ['Meilleur temps IA', 'Best AI time'],
    ['Temps IA à battre', 'AI time to beat'],
    ['Médaille d’or', 'Gold medal'],
    ['Votre record', 'Your PB'],
    ['Vitesse max.', 'Top speed'],
    ['Ou à votre façon :', 'Or fly your way:'],
    ['Avec vous', 'With you'],
    ['Carte postale', 'Postcard'],
    ['Parcours', 'Courses'],
    ['Sprint', 'Sprint'],
    ['Revanche', 'Rematch'],
    ['Scores gardés sur cet appareil seulement', 'Scores saved on this device only'],
    ['Circuits de la communauté', 'Community Circuits'],
    ['Communauté', 'Community'],
    ['Parcours créés par les pilotes', 'Player-made courses'],
    ['Parcours des pilotes', 'Community courses'],
    ['Créer un parcours', 'Create a course'],
    ['Crée le premier parcours', 'Create the first course'],
    ['Plus de parcours', 'Load more'],
    ['Éditeur · tester · publier', 'Editor · test · publish'],
    ['Voler', 'Fly'],
    ['Lien', 'Link'],
    ['Modifier', 'Edit'],
    ['Remixer', 'Remix'],
    ['Signaler', 'Report'],
    ['Mes données', 'My data'],
    ['Confidentialité', 'Privacy'],
    ['Jouer sur un autre appareil', 'Play on another device'],
    ['Afficher un code', 'Show transfer code'],
    ['Lier', 'Link'],
    ['Retirer', 'Remove'],
    ['Télécharger mes données', 'Download my data'],
    ['Effacer mes données', 'Delete my data'],
    ['Tout effacer du serveur, sans retour ?', 'Permanently delete everything from the server?'],
    ['Oui, effacer', 'Yes, delete'],
    ['Non', 'No'],
    ['Carnet de vol', 'Flight Log'],
  ]);

  /* ---- Pattern-based translations for dynamic counters & statuses */
  const PATTERNS = [
    [/^Clip en cours… (\d+) %$/, 'Making the clip… $1%'],
    [/^Clip prêt \((.+)\)$/, 'Clip ready ($1)'],
    [/^Tout Marseille sur téléphone · (.+)$/, 'Full Marseille on mobile · $1'],
    [/^Défi de (.+)$/, 'Challenge from $1'],
    [/^Temps à battre : (.+)$/, 'Time to beat: $1'],
    [/^(\d+)\s*%\s*·\s*([\d.,]+)\s*\/\s*([\d.,]+)\s*Mo$/, '$1% · $2 / $3 MB'],
    [/^([\d.,]+)\s*Mo reçus$/, '$1 MB received'],
    [/^Rivaux IA : (\d+)$/, 'AI rivals: $1'],
    [/^Départ : (.+)$/, 'Start: $1'],
    [/^Vitesse (\d+(?:\.\d+)?×)$/, 'Speed $1'],
    [/^Porte (\d+)\/(\d+)$/, 'Gate $1/$2'],
    [/^Alt ([\d.]+ m)$/, 'Alt $1'],
    [/^Vit ([\d.]+ m\/s)$/, 'Spd $1'],
    [/^Cibles (\d+\/\d+)$/, 'Targets $1'],
    [/^Aucune radio ni manette vue\. (.+)$/, 'No USB radio or gamepad detected. Plug it in via USB, power it on, and move a stick to full throw (Safari does not expose USB radios — use Chrome, Edge, or Firefox).'],
    [/^(\d+) sur 4 · relâchez les manches…$/, '$1 of 4 · release the sticks…'],
    [/^(\d+) sur 4 · (.+), et tenez-le une demi-seconde$/, '$1 of 4 · move $2 and hold for half a second'],
    [/^(\d+) g · (\d+) g de poussée par moteur · vol stationnaire vers (\d+) % de gaz · (.+)$/, '$1 g · $2 g thrust/motor · hover around $3% throttle · $4'],
    [/^Votre circuit : (\d+) portes \((drone|trottinette)\)(.*)$/, 'Your circuit: $1 gates ($2)$3'],
    [/^Circuit reçu : (\d+) portes \((drone|trottinette)\)(.*)$/, 'Shared circuit: $1 gates ($2)$3'],
  ];

  function translateStr(s) {
    if (!s || typeof s !== 'string') return s;
    const trimmed = s.trim();
    if (!trimmed) return s;
    const exact = DICT.get(trimmed);
    if (exact !== undefined) return s.replace(trimmed, exact);
    for (const [re, rep] of PATTERNS) {
      if (re.test(trimmed)) return s.replace(trimmed, trimmed.replace(re, rep));
    }
    return s;
  }

  /* ---- Reversible DOM translator (only mutates textNode.nodeValue & attrs, never replaces elements) */
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'CANVAS', 'SVG']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const translatedNodes = new Set();
  const translatedAttrs = new Set();
  let obs = null, mutating = false;

  function applyTextNode(n) {
    const p = n.parentElement;
    if (!p || SKIP_TAGS.has(p.tagName) || p.closest('.i18n-btn')) return;
    const raw = n.nodeValue;
    if (!raw || !/[A-Za-zÀ-ÿ]/.test(raw)) return;      // perf review: the race clock and numbers change every frame and have nothing to translate
    const en = translateStr(raw);
    if (en !== raw) {
      if (n._fr === undefined) n._fr = raw;
      else if (en !== raw && raw !== n._en) n._fr = raw; // French text changed dynamically
      n._en = en;
      n.nodeValue = en;
      translatedNodes.add(n);
      if (translatedNodes.size > 4000) for (const t of translatedNodes) if (!t.isConnected) translatedNodes.delete(t);      // nodes gone from the page are not kept
    }
  }

  function applyElementAttrs(el) {
    if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName) || el.closest('.i18n-btn')) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const en = translateStr(v);
      if (en !== v) {
        if (!el._frA) el._frA = {};
        if (el._frA[a] === undefined) el._frA[a] = v;
        el.setAttribute(a, en);
        translatedAttrs.add(el);
      }
    }
  }

  function translateSubtree(root) {
    if (!root || curLang !== 'en') return;
    mutating = true;
    try {
      if (root.nodeType === 3) { applyTextNode(root); return; }
      if (root.nodeType === 1) applyElementAttrs(root);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      let node;
      while ((node = w.nextNode())) {
        if (node.nodeType === 3) applyTextNode(node);
        else applyElementAttrs(node);
      }
    } finally { mutating = false; }
  }

  function restoreFrench() {
    mutating = true;
    try {
      for (const n of translatedNodes) {
        if (n._fr !== undefined && n.nodeValue === n._en) n.nodeValue = n._fr;
      }
      translatedNodes.clear();
      for (const el of translatedAttrs) {
        if (el._frA) for (const [a, v] of Object.entries(el._frA)) el.setAttribute(a, v);
      }
      translatedAttrs.clear();
    } finally { mutating = false; }
  }

  function startObserver() {
    if (obs || !document.body) return;
    obs = new MutationObserver((list) => {
      if (mutating || curLang !== 'en') return;
      for (const m of list) {
        if (m.type === 'characterData') { const v = m.target.nodeValue; if (v && /[A-Za-zÀ-ÿ]/.test(v)) translateSubtree(m.target); }
        else if (m.type === 'childList') for (const n of m.addedNodes) translateSubtree(n);
        else if (m.type === 'attributes') applyElementAttrs(m.target);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function stopObserver() { if (obs) { obs.disconnect(); obs = null; } }

  /* ---- 3-step first-load progress bar inside #loading */
  function setupLoadSteps() {
    const bar = document.getElementById('ld-bar'), sub = document.getElementById('ld-sub');
    if (!bar || !sub || document.getElementById('ld-steps')) return;
    const row = document.createElement('div');
    row.id = 'ld-steps'; row.className = 'ld-steps'; row.setAttribute('aria-hidden', 'true');
    const labels = ['1. Téléchargement', '2. Construction 3D', '3. Shaders & vol'];
    const els = labels.map((t) => { const s = document.createElement('span'); s.className = 'ld-step'; s.textContent = t; row.appendChild(s); return s; });
    bar.parentElement.insertBefore(row, bar);
    const sync = () => {
      const txt = (sub.textContent || '').toLowerCase();
      let step = 0;
      if (/shader|compil|prép|prep|env/i.test(txt)) step = 2;
      else if (/construc|build|rues|immeub/i.test(txt)) step = 1;
      els.forEach((e, i) => { e.classList.toggle('done', i < step); e.classList.toggle('now', i === step); });
    };
    sync();
    new MutationObserver(sync).observe(sub, { childList: true, characterData: true, subtree: true });
  }

  /* ---- Language switcher pill (visible on menu/welcome, hidden while actively flying) */
  let pill = null;
  function syncPillVisibility() {
    if (!pill) return;
    const osd = document.getElementById('osd');
    const inFlight = osd && !osd.hidden;
    pill.hidden = !!inFlight;
  }
  function setupPill() {
    if (pill || !document.body) return;
    pill = document.createElement('div');
    pill.className = 'i18n-btn';
    pill.setAttribute('role', 'group');
    pill.setAttribute('aria-label', 'Language / Langue');
    for (const code of ['fr', 'en']) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.lang = code; b.textContent = code.toUpperCase();
      b.setAttribute('aria-pressed', String(curLang === code));
      b.addEventListener('click', () => i18nSet(code));
      pill.appendChild(b);
    }
    document.body.appendChild(pill);
    const osd = document.getElementById('osd');
    if (osd) new MutationObserver(syncPillVisibility).observe(osd, { attributes: true, attributeFilter: ['hidden'] });
    syncPillVisibility();
  }

  function i18nSet(lang) {
    const next = lang === 'en' ? 'en' : 'fr';
    curLang = next;
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
    document.documentElement.lang = next;
    if (pill) for (const b of pill.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.lang === next));
    if (next === 'en') { translateSubtree(document.body); startObserver(); }
    else { stopObserver(); restoreFrench(); }
    try { window.dispatchEvent(new CustomEvent('tarpin:lang', { detail: { lang: next } })); } catch { /* ignore */ }
    return next;
  }

  const i18n = { get: () => curLang, set: i18nSet, t: (s) => (curLang === 'en' ? translateStr(s) : s) };
  queueMicrotask(() => {
    setupLoadSteps();
    setupPill();
    document.documentElement.lang = curLang;
    if (curLang === 'en') { translateSubtree(document.body); startObserver(); }
    if (window.__game) window.__game.i18n = i18n;
    if (window.__tarpin) window.__tarpin.i18n = i18n;
    else window.__tarpinI18n = i18n;
  });
})();
