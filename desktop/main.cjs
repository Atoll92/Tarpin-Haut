/* Tarpin Haut — the desktop build (Electron), for Steam on macOS and Windows.

   The game is the same page as on the web (dist/ of the root build, with levels/, vendor/, data/, landing/ beside it), served from
   disk through a private scheme, app://tarpin/, which Chromium treats as a secure origin (WebCodecs, gamepads, pointer lock,
   localStorage all work as on https). Only /api/* goes to the network, forwarded to the scores server (apiProxy below); without
   one the home screen keeps its scores on the machine, as on GitHub Pages.

   The page knows it runs here by `window.tarpinDesktop` (preload.cjs): it then offers the « Ultra » quality and never the light build. */
const { app, BrowserWindow, protocol, net, session, shell, ipcMain, Menu, desktopCapturer, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app', HOST = 'tarpin';
const START = `${SCHEME}://${HOST}/play.html`;

/* ------------------------------------------------------------------ Chromium: the whole GPU, no tab limits */
app.commandLine.appendSwitch('ignore-gpu-blocklist');                 // some laptop GPUs are on Chrome's blocklist for WebGL: a game wants them anyway
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('force_high_performance_gpu');           // macOS with two GPUs: the discrete one
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192'); // Marseille global holds a few GB of meshes and pictures while districts come and go
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'win32') app.commandLine.appendSwitch('use-angle', 'd3d11');

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, codeCache: true } }]);

/* ------------------------------------------------------------------ Steam (optional): steamworks.js when an app id is known */
let steam = null;
function steamInit() {
  const idFile = [path.join(process.resourcesPath || '', 'steam_appid.txt'), path.join(__dirname, 'steam_appid.txt')].find((f) => fs.existsSync(f));
  const appId = Number(process.env.STEAM_APP_ID || process.env.SteamAppId || (idFile ? fs.readFileSync(idFile, 'utf8').trim() : 0));
  if (!appId) return;
  try {
    const sw = require('steamworks.js');
    steam = sw.init(appId);
    sw.electronEnableSteamOverlay();                                    // before the first window: the overlay hooks the GPU process
    console.log('Steam:', steam.localplayer.getName());
  } catch (e) { console.warn('Steam indisponible :', e.message); steam = null; }
}
steamInit();

/* ------------------------------------------------------------------ where the game's files are */
function gameRoot() {
  const packed = path.join(process.resourcesPath || '', 'game');
  if (app.isPackaged && fs.existsSync(packed)) return packed;
  const dev = path.join(__dirname, 'game');                             // desktop/game, written by `npm run prepare-game`
  if (fs.existsSync(path.join(dev, 'play.html'))) return dev;
  return path.join(__dirname, '..', 'dist');                            // straight from the root build (GITHUB_PAGES=true npm run build)
}

/* The scores server (server.ts, hosted on the owner's machine): the page calls /api/* on its own origin, as on the web, and this
   shell forwards the call there, so no CORS and the same client code. Its address comes from TARPIN_API, or api_base.txt beside
   the app (written at packaging time), e.g. https://tarpin.example.org. None, or no network: 404, and the home screen keeps its
   scores on the machine as on GitHub Pages. */
const API_BASE = (() => {
  if (process.env.TARPIN_API) return process.env.TARPIN_API.replace(/\/+$/, '');
  const f = [path.join(process.resourcesPath || '', 'api_base.txt'), path.join(__dirname, 'api_base.txt')].find((x) => fs.existsSync(x));
  const v = f ? fs.readFileSync(f, 'utf8').trim().replace(/\/+$/, '') : '';
  return /^https:\/\/[^/\s]+$/.test(v) ? v : '';
})();
const offline = () => new Response('{"error":"hors ligne"}', { status: 404, headers: { 'content-type': 'application/json' } });
async function apiProxy(req, u) {
  if (!API_BASE) return offline();
  try {
    const h = new Headers(); for (const k of ['content-type', 'accept', 'authorization']) { const v = req.headers.get(k); if (v) h.set(k, v); }
    h.set('x-tarpin-client', 'desktop/' + app.getVersion());
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();
    const res = await net.fetch(API_BASE + u.pathname + u.search, { method: req.method, headers: h, body, redirect: 'error' });
    const out = new Headers(); const ct = res.headers.get('content-type'); if (ct) out.set('content-type', ct);
    return new Response(res.body, { status: res.status, headers: out });
  } catch { return offline(); }
}

function serve(root) {
  protocol.handle(SCHEME, async (req) => {
    const u = new URL(req.url);
    if (u.host !== HOST) return new Response('', { status: 404 });
    let rel = decodeURIComponent(u.pathname);
    if (rel.startsWith('/api/')) return apiProxy(req, u);
    if (rel === '/' || rel === '') rel = '/play.html';
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root + path.sep) && file !== root) return new Response('', { status: 403 });
    try { if (!fs.statSync(file).isFile()) return new Response('', { status: 404 }); } catch { return new Response('', { status: 404 }); }
    // file:// through net.fetch keeps Range requests (the stadium's and the concert's tracks are streamed) and the mime types
    const res = await net.fetch(pathToFileURL(file).toString(), { headers: req.headers });
    const h = new Headers(res.headers);
    if (file.endsWith('.mjs') || file.endsWith('.js')) h.set('content-type', 'text/javascript');
    else if (file.endsWith('.wasm')) h.set('content-type', 'application/wasm');
    else if (file.endsWith('.webp')) h.set('content-type', 'image/webp');
    else if (file.endsWith('.json')) h.set('content-type', 'application/json');
    return new Response(res.body, { status: res.status, headers: h });
  });
}

/* ------------------------------------------------------------------ the window */
const prefsFile = () => path.join(app.getPath('userData'), 'fenetre.json');
function readPrefs() { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return { fullscreen: true }; } }
function writePrefs(p) { try { fs.writeFileSync(prefsFile(), JSON.stringify(p)); } catch { /* read-only disk */ } }

let win = null;
function createWindow() {
  const prefs = readPrefs(), area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: prefs.width || Math.min(1920, Math.round(area.width * 0.9)), height: prefs.height || Math.min(1080, Math.round(area.height * 0.9)),
    minWidth: 960, minHeight: 540, fullscreen: !!prefs.fullscreen, backgroundColor: '#0b0e12', title: 'Tarpin Haut', show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, devTools: !app.isPackaged || process.env.TARPIN_DEVTOOLS === '1' },
  });
  win.once('ready-to-show', () => win.show());
  const save = () => { if (!win || win.isDestroyed()) return; const p = readPrefs(); p.fullscreen = win.isFullScreen(); if (!p.fullscreen && !win.isMaximized()) { const b = win.getBounds(); p.width = b.width; p.height = b.height; } writePrefs(p); };
  win.on('enter-full-screen', save); win.on('leave-full-screen', save); win.on('resized', save); win.on('close', save);

  // links to the outside open in the user's browser; the game itself never leaves app://
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${SCHEME}://${HOST}/`)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12' && (!app.isPackaged || process.env.TARPIN_DEVTOOLS === '1')) win.webContents.toggleDevTools();
  });
  win.webContents.on('render-process-gone', (_e, d) => { console.error('rendu perdu', d.reason); if (d.reason !== 'clean-exit') win.reload(); });
  win.loadURL(START + (process.env.TARPIN_QUERY ? '?' + process.env.TARPIN_QUERY : ''));
  return win;
}

/* ------------------------------------------------------------------ bridge with the page */
ipcMain.handle('tarpin:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win ? win.isFullScreen() : false; });
ipcMain.handle('tarpin:is-fullscreen', () => (win ? win.isFullScreen() : false));
ipcMain.handle('tarpin:quit', () => app.quit());
ipcMain.handle('tarpin:steam', () => (steam ? { name: steam.localplayer.getName(), lang: steam.apps.currentGameLanguage?.() } : null));
ipcMain.handle('tarpin:achievement', (_e, id) => { try { return steam ? steam.achievement.activate(String(id)) : false; } catch { return false; } });

app.whenReady().then(() => {
  const root = gameRoot();
  if (!fs.existsSync(path.join(root, 'play.html'))) { console.error('Jeu introuvable dans', root, '— lancer `npm run prepare-game` dans desktop/'); }
  serve(root);

  const ses = session.defaultSession;
  // gamepads, pointer lock, full screen, clipboard (links copied), sound: yes; camera, microphone, location: no
  const allowed = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'clipboard-read', 'display-capture', 'speaker-selection', 'serial', 'hid']);
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
  ses.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
  // USB radios (46-radio.js): the DJI link goes through WebSerial, the « Diagnostic USB » through WebHID. Electron has no chooser of
  // its own: the page's filters have already narrowed the list (DJI's vendor id for the serial port), so take the first port; for HID
  // prefer a device of a known radio maker, else the first. Gamepads need none of this (the Gamepad API asks no permission).
  ses.setDevicePermissionHandler((d) => d.deviceType === 'serial' || d.deviceType === 'hid');
  ses.on('select-serial-port', (e, ports, _wc, cb) => { e.preventDefault(); cb(ports.length ? ports[0].portId : ''); });
  const RADIO_VIDS = new Set([0x2ca3, 0x1209, 0x0483, 0x16d0, 0x1915, 0x28de].map(String));      // DJI, pid.codes (EdgeTX / RadioMaster), STM32 (OpenTX), MCS (some Jumper), BetaFPV / ELRS, Valve (Steam controllers)
  ses.on('select-hid-device', (e, details, cb) => { e.preventDefault(); const L = details.deviceList || []; const d = L.find((x) => RADIO_VIDS.has(String(x.vendorId))) || L[0]; cb(d ? d.deviceId : ''); });
  // « Filmer » in the replay asks the browser to capture the tab: here, the game's own window, with its sound on Windows
  ses.setDisplayMediaRequestHandler(async (_req, cb) => {
    try {
      const id = win.getMediaSourceId(), list = await desktopCapturer.getSources({ types: ['window'] });
      const src = list.find((s) => s.id === id) || list.find((s) => s.name === win.getTitle()) || list[0];
      cb(process.platform === 'win32' ? { video: src, audio: 'loopback' } : { video: src });
    } catch (e) { console.warn('capture', e.message); cb({}); }
  });
  // pictures (O) and films are written where the player expects them, without a question
  ses.on('will-download', (_e, item) => {
    const kind = /\.(mp4|webm)$/i.test(item.getFilename()) ? 'videos' : 'pictures';
    const dir = path.join(app.getPath(kind), 'Tarpin Haut'); try { fs.mkdirSync(dir, { recursive: true }); } catch { /* exists */ }
    item.setSavePath(path.join(dir, item.getFilename()));
    item.once('done', (_ev, state) => { if (state === 'completed' && win) win.webContents.send('tarpin:saved', item.getSavePath()); });
  });

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Tarpin Haut', submenu: [{ role: 'about', label: 'À propos de Tarpin Haut' }, { type: 'separator' }, { role: 'hide', label: 'Masquer Tarpin Haut' }, { role: 'hideOthers', label: 'Masquer les autres' }, { type: 'separator' }, { role: 'quit', label: 'Quitter Tarpin Haut' }] },
      { label: 'Édition', submenu: [{ role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
      { label: 'Fenêtre', submenu: [{ role: 'togglefullscreen', label: 'Plein écran' }, { role: 'minimize', label: 'Réduire' }] },
    ]));
  } else Menu.setApplicationMenu(null);

  createWindow();
});
app.on('window-all-closed', () => app.quit());               // a game: closing the window quits, on the Mac too
