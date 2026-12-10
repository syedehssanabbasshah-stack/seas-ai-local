/* ══════════════════════════════════════════════
   Seas AI — preload bridge
   The renderer keeps zero Node access; it only
   gets the window controls it needs.
   ══════════════════════════════════════════════ */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('seasDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
  /* Desktop control: one named tool per call, never a shell string. */
  pc: {
    run: (tool, args) => ipcRenderer.invoke('pc:tool', { tool, args }),
  },
  /* The offline brain boots by itself: how far the download is and whether
     the model is loaded. Read-only, no arguments. */
  localBrainBoot: () => ipcRenderer.invoke('seas:local-brain-boot'),
  /* Sign in: the login page of the site opens in its own small window and
     gives the app the same cookie and member id as the browser. */
  auth: {
    openLogin: () => ipcRenderer.invoke('seas:auth-login'),
    whoami: () => ipcRenderer.invoke('seas:auth-whoami'),
    onSignedIn: (callback) => {
      const handler = (_event, info) => callback(info || {});
      ipcRenderer.on('seas:signed-in', handler);
      return () => ipcRenderer.removeListener('seas:signed-in', handler);
    },
  },
  /* Push-to-talk from any app reaches the page as a start/stop toggle. */
  onPushToTalk: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('ptt:toggle', handler);
    return () => ipcRenderer.removeListener('ptt:toggle', handler);
  },
  win: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    setAlwaysOnTop: (value) => ipcRenderer.invoke('window:always-on-top', Boolean(value)),
    onMaximized: (callback) => {
      const handler = (_event, value) => callback(Boolean(value));
      ipcRenderer.on('window:maximized', handler);
      return () => ipcRenderer.removeListener('window:maximized', handler);
    },
  },
});
