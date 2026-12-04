/* The bridge between the game's page and the desktop shell (main.cjs). The page checks `window.tarpinDesktop` to know it runs as the
   desktop build (01-core.js: DESKTOP). Nothing of Node reaches the page: only these calls. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tarpinDesktop', {
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('tarpin:fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('tarpin:is-fullscreen'),
  quit: () => ipcRenderer.invoke('tarpin:quit'),
  steam: () => ipcRenderer.invoke('tarpin:steam'),                       // { name, lang } when launched from Steam, otherwise null
  achievement: (id) => ipcRenderer.invoke('tarpin:achievement', id),     // for later: Steam achievements, by their API name
  onSaved: (fn) => ipcRenderer.on('tarpin:saved', (_e, file) => fn(file)),
  presence: (p) => ipcRenderer.invoke('tarpin:presence', p),             // Steam Rich Presence: { token, vars, status } (game-src/66-presence.js)
  textInput: (o) => ipcRenderer.invoke('tarpin:text-input', o),          // Steam's gamepad keyboard (Big Picture, Steam Deck): the text typed, or null (62-manette.js)
});

/* ------------------------------------------------------------------ Steam Cloud: the device's progress in one file that Steam syncs
   The game keeps everything in the page's localStorage (app://tarpin). This preload copies the keys that are progress or preferences
   (CLOUD_PREFIXES, less CLOUD_SKIP: what belongs to this machine or is only a cache) into userData/cloud/progression.json through the main
   process, every 15 s when something changed and when the page goes away; Steam Auto-Cloud uploads that file at exit and downloads it
   before the next start on any machine (the path is set in Steamworks, desktop/LISEZ-MOI.md § Steam Cloud). At start, before any script of
   the page runs, a file newer than this machine's last save (`tarpin-cloud-at`) is copied back into localStorage; on a machine that has
   progress but never saved (`tarpin-cloud-at` absent), only the keys it lacks are taken, so nothing local is overwritten. */
const CLOUD_PREFIXES = ['tarpin-', 'drone-bureau-'];
const CLOUD_SKIP = new Set(['tarpin-cloud-at', 'tarpin-device-key', 'tarpin-pilot-id', 'drone-bureau-qualite', 'tarpin-ultra-essai', 'tarpin-conseil-fluidite',
  'drone-bureau-meteo-reelle', 'drone-bureau-rues', 'drone-bureau-niveau-essai', 'tarpin-telephone-lourd']);
const cloudKey = (k) => !!k && CLOUD_PREFIXES.some((p) => k.startsWith(p)) && !CLOUD_SKIP.has(k);
function cloudPick() { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (cloudKey(k)) o[k] = localStorage.getItem(k); } } catch { /* no storage */ } return o; }
let cloudLast = '';
try {
  const c = ipcRenderer.sendSync('tarpin:cloud-load');
  if (c && c.v === 1 && c.keys && typeof c.at === 'number') {
    const local = Number(localStorage.getItem('tarpin-cloud-at')) || 0;
    if (c.at > local) {
      const keep = !local && Object.keys(cloudPick()).some((k) => /record|succes|brevet|carnet|quartier/.test(k));
      for (const [k, v] of Object.entries(c.keys)) if (cloudKey(k) && typeof v === 'string' && (!keep || localStorage.getItem(k) === null)) localStorage.setItem(k, v);
      localStorage.setItem('tarpin-cloud-at', String(c.at));
    }
  }
} catch { /* no file, or no storage */ }
try { cloudLast = JSON.stringify(cloudPick()); } catch { /* nothing */ }
function cloudFlush(sync) {
  let s; try { s = JSON.stringify(cloudPick()); } catch { return; }
  if (s === cloudLast) return; cloudLast = s;
  const at = Date.now(); try { localStorage.setItem('tarpin-cloud-at', String(at)); } catch { /* full */ }
  const doc = { v: 1, at, keys: JSON.parse(s) };
  if (sync) { try { ipcRenderer.sendSync('tarpin:cloud-save-sync', doc); } catch { /* closing */ } } else ipcRenderer.invoke('tarpin:cloud-save', doc).catch(() => {});
}
setInterval(() => cloudFlush(false), 15000);
window.addEventListener('pagehide', () => cloudFlush(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudFlush(false); });
