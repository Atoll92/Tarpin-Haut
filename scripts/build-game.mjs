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
  '39-ecran.js', '40-colin.js', '41-ia.js', '41-viral.js', '42-communaute.js', '42-iles.js', '43-vie.js', '44-meteo.js', '45-acro.js', '46-radio.js', '47-accueil.js', '48-tuto.js', '49-editeur.js', '50-chrono.js', '51-succes.js', '52-nature.js', '53-son.js', '54-replay-vehicules.js', '58-toits-cheminees-lidar.js', '04-game.js',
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
  fs.writeFileSync(idx, html.slice(0, open + 6) + '\n' + body + '\n    ' + html.slice(rootDiv), 'utf8');
  console.log(`Built public/tarpin-engine.js, public/tarpin-engine.css and public/version.json (${version.id})`);
}
