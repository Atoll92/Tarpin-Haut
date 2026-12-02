import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  '39-ecran.js', '40-colin.js', '41-ia.js', '41-viral.js', '04-game.js',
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'tarpin-engine.js'), assembleEngineJs(), 'utf8');
  fs.writeFileSync(path.join(outDir, 'tarpin-engine.css'), assembleEngineCss(), 'utf8');
  console.log('Built public/tarpin-engine.js and public/tarpin-engine.css');
}
