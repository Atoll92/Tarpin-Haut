/* Dynamic Open Graph / Twitter Card metadata for shared Tarpin Haut links (?lieu=, ?parcours=, ?circuit=, ?mission=).
   Injected server-side into dist/play.html (and dist/index.html when opened with a share query) so WhatsApp, Discord, X,
   iMessage and LinkedIn show a tailored title, description and absolute preview image instead of the generic fallback. */
import type Database from 'better-sqlite3';

export interface OgMeta {
  title: string;
  description: string;
  image: string;
  url: string;
}

const LIEU_META: Record<string, [string, string]> = {
  'vieux-port': ['Vieux-Port', 'vieux-port.webp'],
  'mucem': ['MUCEM · fort Saint-Jean', 'hero.webp'],
  'arenc': ['Arenc · tour CMA CGM', 'partage.jpg'],
  'pointe-rouge': ['Pointe Rouge', 'prophete.webp'],
  'bonne-mere': ['Notre-Dame de la Garde', 'bonne-mere.webp'],
  'velodrome': ['Stade Vélodrome', 'velodrome.webp'],
  'vallon-des-auffes': ['Vallon des Auffes', 'vallon.webp'],
  'plages-du-prado': ['Plages du Prado · David', 'prophete.webp'],
  'cite-radieuse': ['Cité radieuse', 'partage.jpg'],
  'chateau-borely': ['Château Borély', 'partage.jpg'],
  'archipel': ['Résidence Archipel · rue Callelongue', 'partage.jpg'],
  'longchamp': ['Palais Longchamp', 'partage.jpg'],
  'panier': ['Le Panier', 'refuge.webp'],
  'la-plaine': ['La Plaine', 'plaine.webp'],
  'cours-julien': ['Cours Julien', 'plaine.webp'],
  'saint-charles': ['Gare Saint-Charles', 'partage.jpg'],
  'canebiere': ['La Canebière', 'vieux-port.webp'],
  'pharo': ['Palais du Pharo', 'hero.webp'],
  'borely': ['Parc Borély', 'partage.jpg'],
  'catalans': ['Plage des Catalans', 'vallon.webp'],
  'castellane': ['Place Castellane', 'partage.jpg'],
  'major': ['La Major', 'hero.webp'],
  'friche': ['Friche la Belle de Mai', 'plaine.webp'],
  'opera': ['Opéra de Marseille', 'vieux-port.webp'],
  'prefecture': ['Préfecture', 'partage.jpg'],
  'reformes': ['Les Réformés', 'partage.jpg'],
  'prophete': ['Plage du Prophète', 'prophete.webp'],
  'refuge': ['Place du Refuge', 'refuge.webp'],
  'grande-roue': ['La Grande Roue · Escale Borély', 'prophete.webp'],
  'hippodrome': ['Hippodrome Borély', 'partage.jpg'],
  'plage-huveaune': ['Plage de l’Huveaune · surf', 'prophete.webp'],
  'escalette': ['Parapentes de l’Escalette', 'hero.webp'],
  'montredon': ['La Madrague de Montredon', 'hero.webp'],
  'mont-rose': ['Le Mont Rose', 'hero.webp'],
  'goudes': ['Les Goudes', 'hero.webp'],
  'callelongue': ['Callelongue', 'hero.webp'],
  'marseilleveyre': ['Sommet de Marseilleveyre', 'hero.webp'],
  'calanque-de-marseilleveyre': ['Calanque de Marseilleveyre', 'hero.webp'],
  'podestat': ['Calanque de Podestat', 'hero.webp'],
  'escu': ['Calanque de l’Escu', 'hero.webp'],
  'jarre': ['Île de Jarre', 'hero.webp'],
  'jarron': ['Jarron', 'hero.webp'],
};

const CIEL_LABEL: Record<string, string> = {
  nuit: 'de nuit',
  doree: 'à l’heure dorée',
  mistral: 'par mistral',
  orage: 'sous l’orage',
  aube: 'à l’aube',
  jour: 'en plein jour',
};

const DEFAULT_TITLE = 'Tarpin Haut — Simulateur FPV Marseille & Calanques 3D';
const DEFAULT_DESC = 'Pilotez un drone FPV (clavier, manette ou radio USB) ou une trottinette dans un Marseille 3D reconstruit rue par rue : Défi du Jour, missions secours & incendie, parcours communautaires.';

function fmtSec(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m > 0 ? `${m}:${r.toFixed(2).padStart(5, '0')}` : `${r.toFixed(2)} s`;
}

function cleanText(raw: unknown, max: number): string {
  return String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function hasShareQuery(query: Record<string, unknown>): boolean {
  return Boolean(query.parcours || query.circuit || query.lieu || query.mission);
}

/* the ?parcours= query is prepared once per database, not on every request (perf review) */
const ogStmts = new WeakMap<Database.Database, Database.Statement>();
function ogParcoursQ(db: Database.Database, sql: string): Database.Statement {
  let st = ogStmts.get(db); if (!st) { st = db.prepare(sql); ogStmts.set(db, st); } return st;
}

export function resolveOgMeta(
  query: Record<string, unknown>,
  db: Database.Database,
  origin: string,
  reqUrl: string,
): OgMeta {
  const base = origin.replace(/\/+$/, '');
  const fullUrl = base + (reqUrl.startsWith('/') ? reqUrl : '/' + reqUrl);
  const fallback: OgMeta = {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESC,
    image: `${base}/landing/partage.jpg`,
    url: fullUrl,
  };

  // 1. Published community circuit (?parcours=<slug>)
  const slug = cleanText(query.parcours, 20).toLowerCase();
  if (slug && /^[a-z0-9]{6,16}$/.test(slug)) {
    try {
      const row = ogParcoursQ(db, `
        SELECT c.nom, c.sol, c.gates, c.author_sec, c.best_sec,
               COALESCE(p.name, 'un pilote') AS auteur,
               bp.name AS holder
        FROM circuits c
        LEFT JOIN players p ON p.id = c.author_id
        LEFT JOIN players bp ON bp.id = c.best_player
        WHERE c.slug = ? AND c.statut IN ('visible', 'en-attente')
      `).get(slug) as { nom: string; sol: number; gates: string; author_sec: number | null; best_sec: number | null; auteur: string; holder: string | null } | undefined;
      if (row) {
        let nGates = 0;
        try { const g = JSON.parse(row.gates); if (Array.isArray(g)) nGates = g.length; } catch { /* ignore */ }
        const rec = row.best_sec && row.best_sec > 0 ? row.best_sec : row.author_sec && row.author_sec > 0 ? row.author_sec : 0;
        const kind = row.sol ? 'en trottinette' : 'en drone';
        const title = rec > 0
          ? `Bats les ${fmtSec(rec)} sur « ${row.nom} » · Tarpin Haut`
          : `« ${row.nom} » · parcours Tarpin Haut`;
        const holder = row.best_sec && row.best_sec > 0 && row.holder ? ` · record : ${fmtSec(row.best_sec)} (${row.holder})` : '';
        const description = `Parcours de ${nGates || 'plusieurs'} portes ${kind} à Marseille par ${row.auteur}${holder}. Jouable gratuitement dans le navigateur.`;
        return { title, description, image: `${base}/landing/partage.jpg`, url: fullUrl };
      }
    } catch { /* fall through to default */ }
  }

  // 2. Inline shared circuit (?circuit=...&t=...&nom=...&par=...)
  const circ = cleanText(query.circuit, 4096);
  if (circ && /^[as]-?[0-9.,_-]+$/.test(circ)) {
    const sol = circ.startsWith('s');
    const nGates = circ.split('_').length;
    if (nGates >= 2 && nGates <= 64) {
      const tRaw = Number(query.t);
      const t = Number.isFinite(tRaw) && tRaw > 0 && tRaw < 36000 ? tRaw : 0;
      const nom = cleanText(query.nom, 40);
      const par = cleanText(query.par, 24);
      const kind = sol ? 'en trottinette' : 'en drone';
      const title = t > 0
        ? `Bats les ${fmtSec(t)}${nom ? ` sur « ${nom} »` : ''}${par ? ` (${par})` : ''} · Tarpin Haut`
        : `${nom ? `« ${nom} »` : `Circuit de ${nGates} portes`}${par ? ` de ${par}` : ''} · Tarpin Haut`;
      const description = `Défi de ${nGates} portes ${kind} au-dessus de Marseille${t ? ` — temps à battre : ${fmtSec(t)}` : ''}. Gratuit, sans installation.`;
      return { title, description, image: `${base}/landing/partage.jpg`, url: fullUrl };
    }
  }

  // 3. Mission (?mission=secours | feu)
  const mission = cleanText(query.mission, 24).toLowerCase();
  if (mission === 'secours') {
    return {
      title: 'Mission Secours en calanques · Tarpin Haut',
      description: 'Hélitreuillez trois randonneurs sur les sentiers des Calanques de Marseille. Simulateur FPV gratuit dans le navigateur.',
      image: `${base}/landing/hero.webp`,
      url: fullUrl,
    };
  }
  if (mission === 'feu' || mission === 'incendie') {
    return {
      title: 'Mission Feu de garrigue · Tarpin Haut',
      description: 'Combattez un feu de garrigue au-dessus de Marseille aux côtés des Canadairs. Simulateur FPV gratuit dans le navigateur.',
      image: `${base}/landing/hero.webp`,
      url: fullUrl,
    };
  }

  // 4. Place (?lieu=<slug>&ciel=<sky>)
  const lieuSlug = cleanText(query.lieu, 40).toLowerCase();
  const lieu = LIEU_META[lieuSlug];
  if (lieu) {
    const [name, img] = lieu;
    const ciel = CIEL_LABEL[cleanText(query.ciel, 16).toLowerCase()] || '';
    return {
      title: `Vole au-dessus de ${name}${ciel ? ' ' + ciel : ''} · Tarpin Haut`,
      description: `Décolle directement à ${name} dans un Marseille 3D reconstruit rue par rue. Simulateur FPV gratuit dans le navigateur, clavier, manette ou radio USB.`,
      image: `${base}/landing/${img}`,
      url: fullUrl,
    };
  }

  return fallback;
}

/** Replaces <title> and OG/Twitter meta tags in an HTML page safely (escaping every value). */
export function injectOgHtml(html: string, meta: OgMeta): string {
  const t = escHtml(meta.title);
  const ta = escAttr(meta.title);
  const da = escAttr(meta.description);
  const ia = escAttr(meta.image);
  const ua = escAttr(meta.url);
  let out = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${t}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${da}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${ta}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${da}" />`)
    .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${ia}" />`);
  const extra = `\n    <meta property="og:url" content="${ua}" />\n    <meta name="twitter:title" content="${ta}" />\n    <meta name="twitter:description" content="${da}" />\n    <meta name="twitter:image" content="${ia}" />`;
  if (!/property="og:url"/i.test(out)) {
    out = out.replace(/<meta\s+name="twitter:card"[^>]*\/?>/i, (m) => m + extra);
  }
  return out;
}
