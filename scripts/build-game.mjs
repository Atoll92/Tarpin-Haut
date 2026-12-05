import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'game-src');
const outDir = path.join(root, 'public');

export const GAME_MODULES = [
  '01-core.js', '01b-art.js', '01c-physics.js', '01d-room.js',
  '02-drone.js', '03-dog.js', '05-fx.js', '06-replay.js',
  '07-city.js', '08-place.js', '09-cannon.js', '10-monde.js',
  '11-landmarks.js', '12-streets.js', '13-monuments.js', '14-trott.js',
  '15-ambiance.js', '16-fete.js', '17-longchamp.js', '18-livraison.js',
  '19-mucem.js', '20-districts.js', '21-velodrome.js', '22-sud.js',
  '23-depart.js', '24-concert.js', '25-lien.js', '26-port.js',
  '27-tram.js', '28-bateaux.js', '29-lampes.js', '30-bus.js',
  '31-trafic.js', '32-circuit.js', '33-freestyle.js', '34-vent.js',
  '35-quartier.js', '36-arche.js', '37-voitures.js', '38-pro.js',
  '39-ecran.js', '40-colin.js', '41-ia.js', '41-viral.js', '42-communaute.js', '42-iles.js', '43-vie.js', '44-meteo.js', '45-acro.js', '46-radio.js', '47-accueil.js', '48-tuto.js', '49-editeur.js', '50-chrono.js', '51-succes.js', '52-nature.js', '53-son.js', '54-replay-vehicules.js', '55-secours.js', '56-feu.js', '57-teinte-photo-jour.js', '58-toits-cheminees-lidar.js', '59-terrasses-marches.js', '60-loisirs.js', '61-rival.js', '62-manette.js', '63-carnet.js', '66-presence.js', '67-relance.js', '68-tarpin-fort.js', '64-spots.js', '65-canopee.js', '69-i18n.js', '70-clip.js', '71-arcade.js', '72-realisme.js', '04-game.js',
];

export function assembleEngineJs() {
  return GAME_MODULES.map((file) => {
    const full = path.join(srcDir, file);
    if (!fs.existsSync(full)) return '';
    return `/* === ${file} === */\n` + fs.readFileSync(full, 'utf8');
  }).join('\n');
}

export function assembleEngineCss() {
  return fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8');
}

/* What this build is: the commit it was made from and when. Written next to the page as version.json (Vite copies public/ into dist/),
   read again by vite.config.ts so that the page knows its own version: a page left open after a new deploy sees that version.json
   no longer matches and offers to reload (« Nouvelle version disponible »). */
export function buildVersion() {
  let commit = '';
  try { commit = execSync('git rev-parse --short=10 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* no git here */ }
  const date = new Date().toISOString();
  return { id: commit ? commit + '-' + date.replace(/\D/g, '').slice(0, 12) : 'build-' + date.replace(/\D/g, '').slice(0, 14), commit, date };
}

/* The modules the engine imports when it starts (three.js and its add-ons, and what those import in turn), as the page's import map
   resolves them: play.html names them as <link rel="modulepreload">, so the browser fetches them while the React bundle loads and
   runs, instead of finding them one level at a time once the engine has arrived. An address must be exactly the one the import
   resolves to, or the module is downloaded twice: tools/tests/reseau.py checks that every link is used once. Only static imports
   (`import … from '…'`); what is imported on demand (Spark, mp4-muxer) is left alone. */
export function enginePreloads(importMap) {
  const imports = (importMap && importMap.imports) || {};
  const prefixes = Object.keys(imports).filter((k) => k.endsWith('/')).sort((x, y) => y.length - x.length);
  const resolve = (spec, from) => {                                      // -> a path from the site's root, or null (unknown, or another site)
    if (/^[a-z]+:/i.test(spec) || spec.startsWith('//')) return null;
    if (spec.startsWith('./') || spec.startsWith('../')) return from == null ? null : path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    let to = imports[spec];
    if (to == null) { const pre = prefixes.find((k) => spec.startsWith(k)); if (pre) to = imports[pre] + spec.slice(pre.length); }
    return to == null || !to.startsWith('./') ? null : path.posix.normalize(to);
  };
  const specs = (src) => [...src.matchAll(/(?:^|[;}\s])(?:import|export)\b[^'"();]*?\bfrom\s*["']([^"']+)["']|(?:^|[;}\s])import\s*["']([^"']+)["']/g)].map((m) => m[1] || m[2]);
  const seen = new Set(), queue = [];
  const add = (rel) => { if (rel && !rel.startsWith('..') && !seen.has(rel) && fs.existsSync(path.join(root, rel))) { seen.add(rel); queue.push(rel); } };
  for (const s of specs(assembleEngineJs())) add(resolve(s, null));
  while (queue.length) { const rel = queue.shift(); for (const s of specs(fs.readFileSync(path.join(root, rel), 'utf8'))) add(resolve(s, rel)); }
  return [...seen].map((rel) => './' + rel);
}

/* play.html's own lines that depend on the build: the engine's stylesheet asked for at its versioned address at once (App.tsx used
   to change the link once React ran: the sheet was fetched twice), and the block of modulepreload links, after the import map
   (a module fetched before the map exists would close it). Written again at every build, between the two marks. */
export function stampPlayHtml(html, version) {
  const v = '?v=' + encodeURIComponent(version.id);
  html = html.replace(/(<link rel="stylesheet" href="\.\/tarpin-engine\.css)(?:\?v=[^"]*)?(")/, (_, a, b) => a + v + b);
  if (!html.includes('./tarpin-engine.css' + v + '"')) throw new Error('play.html: the link to tarpin-engine.css was not found');
  html = html.replace(/\n[ \t]*<!-- preload:begin[\s\S]*?<!-- preload:end -->/, '');
  const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  if (!map) throw new Error('play.html: no import map');
  const links = ['./tarpin-engine.js' + v, ...enginePreloads(JSON.parse(map[1]))].map((href) => `    <link rel="modulepreload" href="${href}" vite-ignore />`);        // vite-ignore: Vite would copy each file into assets/ under another name, a second download
  const at = map.index + map[0].length;
  return html.slice(0, at) + '\n    <!-- preload:begin (written by scripts/build-game.mjs: do not edit) -->\n' + links.join('\n') + '\n    <!-- preload:end -->' + html.slice(at);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(outDir, { recursive: true });
  const version = buildVersion();
  fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify(version) + '\n', 'utf8');
  fs.writeFileSync(path.join(outDir, 'tarpin-engine.js'), assembleEngineJs(), 'utf8');
  fs.writeFileSync(path.join(outDir, 'tarpin-engine.css'), assembleEngineCss(), 'utf8');
  // the game's markup lives in game-src/body.html (also used by build.py for play.html and the tests): copied into play.html (the React page of the game; index.html is the landing page, in public/) so the two never drift
  const idx = path.join(root, 'play.html'), html = fs.readFileSync(idx, 'utf8'), open = html.indexOf('<body>'), rootDiv = html.indexOf('<div id="root"></div>');
  if (open < 0 || rootDiv < 0) throw new Error('play.html: <body> or <div id="root"></div> not found');
  const body = fs.readFileSync(path.join(srcDir, 'body.html'), 'utf8').replace(/\s+$/, '').split('\n').map((l) => (l ? '    ' + l : l)).join('\n');
  fs.writeFileSync(idx, stampPlayHtml(html.slice(0, open + 6) + '\n' + body + '\n    ' + html.slice(rootDiv), version), 'utf8');
  console.log(`Built public/tarpin-engine.js, public/tarpin-engine.css and public/version.json (${version.id})`);
}
