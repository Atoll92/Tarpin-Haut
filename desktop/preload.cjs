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
});
