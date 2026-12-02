/* Builds the game as for GitHub Pages (React shell + engine + levels, vendor, data, landing in dist/) and copies it into desktop/game,
   which electron-builder ships beside the app as resources/game.

   The four commercial tracks (JuL, Fonky Family, Mad Rey, Casual Gabberz: friche, plaine, velodrome, concert) are LEFT OUT unless
   TARPIN_MUSIQUE=1: selling the game on Steam with them needs the rights holders' licence. Without them the places stay silent
   (musicLoop / musicStream give up quietly on a missing file). */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desk = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(desk, '..');
const out = path.join(desk, 'game');
const MUSIC = ['levels/bb/friche.mp3', 'levels/bb/plaine.mp3', 'levels/global-sud/velodrome.mp3', 'levels/global/concert.mp3'];
const withMusic = process.env.TARPIN_MUSIQUE === '1';

if (!process.argv.includes('--no-build')) {
  execSync(`${process.platform === 'win32' ? 'python' : 'python3'} tools/check-packs.py`, { cwd: root, stdio: 'inherit' });      // the level packs cut in parts must be whole (see CLAUDE.md)
  execSync('npm run build', { cwd: root, stdio: 'inherit', env: { ...process.env, GITHUB_PAGES: 'true' } });
}
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'play.html'))) throw new Error('dist/play.html introuvable: la construction du jeu a échoué');

fs.rmSync(out, { recursive: true, force: true });
const skip = new Set([...(withMusic ? [] : MUSIC), 'index.html'].map((f) => path.join(dist, f)));      // index.html: the web landing page (counter, donation link), not part of the game
fs.cpSync(dist, out, { recursive: true, filter: (src) => !skip.has(src) && !src.endsWith('.DS_Store') });

const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`desktop/game prêt : ${(size(out) / 1048576).toFixed(0)} Mo, musiques commerciales ${withMusic ? 'INCLUSES' : 'exclues'}`);
