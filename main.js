/* ══════════════════════════════════════════════
   Seas AI — Electron main process
   Serves the static shell over a private app://
   scheme (ES modules need a real origin), opens a
   frameless desktop window and hands the microphone
   permission to the app origin.
   ══════════════════════════════════════════════ */

const { app, BrowserWindow, globalShortcut, ipcMain, net, protocol, session, shell } = require('electron');

/* The character speaks first — the greeting, a timer, an awareness line — with
   no click behind it. Chromium's user-gesture rule would keep that audio
   silent, so the shell is allowed to play its own voice from the start. */
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const pcTools = require('./pc.js');

const ROOT = __dirname;
const ORIGIN = 'app://seas';
const DEV = process.argv.includes('--dev');
const LOCAL_ENTRY = `${ORIGIN}/index.html`;

/* ───────────── where the UI comes from ─────────────
   cloud.json can point the shell at the Cloudflare Pages build: every change
   published there then shows up in the desktop app too. With no url (or with
   --local) the bundled files are used, so the app still opens offline. */

function readCloudConfig() {
  const config = { url: '', clearCache: true };
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud.json'), 'utf8'));
    if (typeof raw.url === 'string') config.url = raw.url.trim();
    if (raw.clearCache === false) config.clearCache = false;
  } catch {
    /* no cloud.json → bundled shell */
  }
  if (process.env.SEAS_CLOUD_URL) config.url = process.env.SEAS_CLOUD_URL.trim();
  return config;
}

const CLOUD = process.argv.includes('--local') ? { url: '', clearCache: true } : readCloudConfig();

const CLOUD_ENTRY = (() => {
  if (!CLOUD.url) return '';
  try {
    const url = new URL(CLOUD.url);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.toString();
  } catch {
    console.error(`[seas] cloud.json url is not a valid URL: ${CLOUD.url}`);
    return '';
  }
})();

const CLOUD_ORIGIN = CLOUD_ENTRY ? new URL(CLOUD_ENTRY).origin : '';
const TRUSTED_ORIGINS = new Set([CLOUD_ORIGIN].filter(Boolean));

/* The bundled shell (app://seas) and the configured cloud build are the only
   pages allowed to keep the window controls and the desktop toolkit. */
function isTrustedShellUrl(url) {
  if (!url) return false;
  if (url.startsWith(`${ORIGIN}/`) || url === ORIGIN) return true;
  try {
    return TRUSTED_ORIGINS.has(new URL(url).origin);
  } catch {
    return false;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

let mainWindow = null;

/* ───────────────────── static file scheme ───────────────────── */

/* Every place the static shell can live: source folder, app.asar, or an
   unpacked resources/app folder. Trying all of them keeps the packaged app
   working whether asar is on or off. */
function filesystemRoots() {
  const roots = [
    app.getAppPath(),
    ROOT,
    path.join(process.resourcesPath, 'app'),
    path.join(process.resourcesPath, 'app.asar'),
  ];
  return [...new Set(roots.filter(Boolean))];
}

function insideRoot(root, filePath) {
  return filePath === root || filePath.startsWith(root + path.sep);
}

function readFile(filePath) {
  return new Promise((resolve, reject) => {
    fs.readFile(filePath, (error, data) => (error ? reject(error) : resolve(data)));
  });
}

function errorPage(pathname, roots, error) {
  const detail = error ? `${error.code || error.name}: ${error.message}` : 'file not found';
  return `<!doctype html><meta charset="utf-8"><title>Seas AI — file missing</title>
<style>body{margin:0;padding:32px;background:#05070a;color:#dbe7f3;font:14px/1.6 ui-monospace,Menlo,Consolas,monospace}h1{font-size:16px;color:#35f0ff;letter-spacing:.08em}code{color:#ffd479}p{opacity:.75}</style>
<h1>SEAS AI · FILE NOT FOUND</h1>
<p>Requested: <code>${pathname.replace(/[<>&]/g, '')}</code></p>
<p>Searched: <code>${roots.join(' · ').replace(/[<>&]/g, '')}</code></p>
<p>${detail.replace(/[<>&]/g, '')}</p>`;
}

async function serveFile(request) {
  let pathname = '/index.html';
  try {
    pathname = decodeURIComponent(new URL(request.url).pathname) || '/index.html';
  } catch {
    /* malformed URL → entry point */
  }
  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const roots = filesystemRoots();
  let lastError = null;

  for (const root of roots) {
    const filePath = path.normalize(path.join(root, pathname));
    if (!insideRoot(root, filePath)) continue;

    try {
      const data = await readFile(filePath);
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          'cache-control': 'no-cache',
        },
      });
    } catch (error) {
      lastError = error;
    }

    /* Electron's net stack can read files (including inside app.asar) even
       when the plain fs view cannot; use it as a second attempt. */
    try {
      const response = await net.fetch(pathToFileURL(filePath).toString());
      if (response.ok) return response;
      lastError = new Error(`net.fetch ${response.status} ${response.statusText}`);
    } catch (error) {
      lastError = error;
    }
  }

  const detail = `[seas] cannot serve ${pathname} — searched: ${roots.join(', ')} — ${lastError?.message || 'not found'}`;
  console.error(detail);
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'serve-error.log'), `${new Date().toISOString()} ${detail}\n`);
  } catch {
    /* logging is best effort */
  }
  return new Response(errorPage(pathname, roots, lastError), {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

/* ───────────────────── shell loader ───────────────────── */

/* Cloud first (so a Cloudflare deploy is what the app shows), bundled files as
   the fallback. The cache is cleared in cloud mode so a fresh deploy is never
   hidden behind a stale module. */
/* A cloud build is only trusted once it publishes version.json — the marker the
   live update loop reads. An older deployment without it is skipped, so the
   bundled UI of this installer is shown instead of a stale page. */
/* Every network call gets a deadline. Without one a blocked or half-open
   connection keeps the window on a blank page until Windows gives up. */
function withTimeout(promise, ms, label) {
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, guard]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function cloudBuild() {
  if (!CLOUD_ENTRY) return null;
  try {
    const probe = new URL(`version.json?t=${Date.now()}`, CLOUD_ENTRY).toString();
    const res = await net.fetch(probe, {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.build) return null;
    return { version: String(data.version || ''), build: String(data.build) };
  } catch (error) {
    console.error(`[seas] cloud build check failed: ${error?.message || error}`);
    return null;
  }
}

/* The build the window shows now. '' means the bundled copy is on screen. */
let shellBuild = '';
let shellOnCloud = false;
let shellTimer = null;
let lastShellCheck = 0;

async function clearShellCaches() {
  try {
    await session.defaultSession.clearCache();
  } catch {
    /* best effort */
  }
  try {
    await session.defaultSession.clearStorageData({ storages: ['cachestorage'] });
  } catch {
    /* older Electron keeps only the page cache */
  }
}

async function showCloud(win, build) {
  await clearShellCaches();
  shellBuild = build.build;
  shellOnCloud = true;
  try {
    await withTimeout(win.loadURL(CLOUD_ENTRY), 20000, 'cloud page load');
  } catch (error) {
    /* A stalled page leaves the window empty: stop it and let the caller show
       the bundled copy instead. */
    try {
      win.webContents.stop();
    } catch {
      /* window may be gone */
    }
    shellBuild = '';
    shellOnCloud = false;
    throw error;
  }
  console.log(`[seas] UI loaded from cloud: ${CLOUD_ENTRY} (${build.build})`);
}

async function loadShell(win) {
  const build = CLOUD_ENTRY ? await cloudBuild() : null;
  if (build) {
    try {
      /* No session on this PC: the site's own login page is the first thing the
         window shows. Its sign-in then lands on the app page by itself, with
         the same account the browser uses. */
      if (!(await signedInOnCloud())) {
        await clearShellCaches();
        shellBuild = build.build;
        shellOnCloud = true;
        await withTimeout(
          win.loadURL(new URL('access?mode=signin', CLOUD_ENTRY).toString()),
          20000,
          'sign-in page load',
        );
        console.log('[seas] no session yet — showing the sign-in page');
        return;
      }
      await showCloud(win, build);
      return;
    } catch (error) {
      console.error(`[seas] cloud UI unreachable, using bundled files: ${error?.message || error}`);
    }
  } else if (CLOUD_ENTRY) {
    console.log('[seas] cloud build has no version.json yet — using bundled files');
  }
  shellBuild = '';
  shellOnCloud = false;
  await win.loadURL(LOCAL_ENTRY);
}

const SHELL_CHECK_MS = 30000;

/* Cloudflare is the source of the interface. Every 30 seconds the shell asks
   version.json which build the site serves: a new deploy reloads the window
   into the new files, and a bundled copy switches to the cloud as soon as the
   cloud answers again. No reinstall is needed after a deploy. */
async function checkShellUpdate() {
  if (!CLOUD_ENTRY || !mainWindow || mainWindow.isDestroyed()) return;
  if (Date.now() - lastShellCheck < 8000) return;
  lastShellCheck = Date.now();
  const build = await cloudBuild();
  if (!build) return;
  if (shellOnCloud && build.build === shellBuild) return;
  try {
    console.log(`[seas] new cloud build ${build.build} — reloading the window`);
    await showCloud(mainWindow, build);
  } catch (error) {
    console.error(`[seas] update reload failed: ${error?.message || error}`);
  }
}

function watchShellUpdates() {
  if (shellTimer) clearInterval(shellTimer);
  shellTimer = setInterval(checkShellUpdate, SHELL_CHECK_MS);
  if (typeof shellTimer.unref === 'function') shellTimer.unref();
  setTimeout(checkShellUpdate, 15000);
}

/* ───────────────────── push-to-talk ───────────────────── */

let pttAccelerator = '';

function registerPushToTalk() {
  const accelerators = ['`', 'CommandOrControl+`', 'Alt+`'];
  for (const accelerator of accelerators) {
    try {
      if (!globalShortcut.register(accelerator, () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isFocused()) return; // the page handles it when it has focus
        mainWindow.show();
        mainWindow.webContents.send('ptt:toggle');
      })) continue;
    } catch {
      continue;
    }
    pttAccelerator = accelerator;
    console.log(`[seas] push-to-talk key: ${accelerator}`);
    return;
  }
  console.log('[seas] push-to-talk key could not be registered');
}

/* A second copy of the app quits before Electron is ready, and
   globalShortcut throws "cannot be used before the app is ready" there. Guard
   the call so the copy exits with no error dialog. */
app.on('will-quit', () => {
  if (!app.isReady()) return;
  try {
    globalShortcut.unregisterAll();
  } catch {
    /* nothing was registered */
  }
});

/* ───────────────────── permissions ───────────────────── */

function hardenSession() {
  const ses = session.defaultSession;
  const allowed = new Set(['media', 'audioCapture', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen']);

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (permission === 'media') {
      const types = details?.mediaTypes || [];
      callback(types.length === 0 || types.includes('audio'));
      return;
    }
    callback(allowed.has(permission));
  });

  ses.setPermissionCheckHandler((webContents, permission) => {
    if (!allowed.has(permission)) return false;
    const url = webContents?.getURL?.() || '';
    return !url || isTrustedShellUrl(url);
  });
}

/* ───────────────────── window ───────────────────── */

function sendMaximized(win, value) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('window:maximized', value);
}

function createWindow() {
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 640,
    show: false,
    frame: false,
    titleBarStyle: isMac ? 'hiddenInset' : undefined,
    trafficLightPosition: isMac ? { x: 14, y: 12 } : undefined,
    backgroundColor: '#05070a',
    title: 'Seas AI',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // A minimised window must keep talking and keep its timers honest.
      backgroundThrottling: false,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('focus', () => checkShellUpdate());
  mainWindow.on('maximize', () => sendMaximized(mainWindow, true));
  mainWindow.on('unmaximize', () => sendMaximized(mainWindow, false));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  /* Push-to-talk from any app: the key under Esc. While the window has focus the
     page handles the key itself, so this only fires when another app is in front. */
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isTrustedShellUrl(url)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });

  loadShell(mainWindow);

  if (DEV) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

/* ───────────────────── sign in inside the app ─────────────────────
   "Sign in" opens the published site's login page in a small window of its
   own. It uses the same session as the app, so the member id the app shows is
   the same one the browser shows. The offline brain waits for this, so a 2 GB
   download never starts before anyone has signed in. */

const SITE = CLOUD_ENTRY || 'https://seas-ai-local.syedarida1673.workers.dev/';

let loginWin = null;
let loginPoll = null;
let signedCache = { at: 0, ok: false };

async function sessionWhoami() {
  if (!CLOUD_ENTRY) return null;
  try {
    const res = await net.fetch(new URL(`api/whoami?t=${Date.now()}`, CLOUD_ENTRY).toString(), {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
}

/* Signed in on this PC? A bundled shell with no cloud has no account to ask,
   so it passes and the app works offline. */
async function signedInOnCloud() {
  if (!CLOUD_ENTRY) return true;
  if (Date.now() - signedCache.at < 8000) return signedCache.ok;
  const me = await sessionWhoami();
  signedCache = { at: Date.now(), ok: Boolean(me && (me.email || me.id)) };
  return signedCache.ok;
}

function stopLoginPoll() {
  if (loginPoll) {
    clearInterval(loginPoll);
    loginPoll = null;
  }
}

function afterSignIn(info) {
  signedCache = { at: 0, ok: true };
  stopLoginPoll();
  if (loginWin && !loginWin.isDestroyed()) loginWin.close();
  loginWin = null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('seas:signed-in', info || {});
    mainWindow.reload();
  }
  /* The download starts now, not at launch. */
  watchLocalBrain();
}

function openLoginWindow() {
  if (!CLOUD_ENTRY) {
    shell.openExternal(`${SITE.replace(/\/+$/, '')}/access?mode=signin`);
    return { ok: false, error: 'Sign in needs the website — opened it in your browser.' };
  }
  if (loginWin && !loginWin.isDestroyed()) {
    loginWin.focus();
    return { ok: true, already: true };
  }

  loginWin = new BrowserWindow({
    width: 470,
    height: 760,
    minWidth: 380,
    minHeight: 560,
    parent: mainWindow || undefined,
    modal: false,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#05070a',
    title: 'Seas AI — sign in',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });

  loginWin.once('ready-to-show', () => loginWin.show());
  loginWin.on('closed', () => {
    loginWin = null;
    stopLoginPoll();
  });

  loginWin.loadURL(new URL('access?mode=signin', CLOUD_ENTRY).toString());

  /* The cookie is the proof: as soon as the site knows this member, the login
     window closes and the app reloads signed in. */
  stopLoginPoll();
  loginPoll = setInterval(async () => {
    const me = await sessionWhoami();
    if (me && (me.email || me.id)) afterSignIn({ name: me.name, email: me.email, id: me.id });
  }, 2000);
  if (typeof loginPoll.unref === 'function') loginPoll.unref();

  return { ok: true };
}

ipcMain.handle('seas:auth-login', () => openLoginWindow());
ipcMain.handle('seas:auth-whoami', () => sessionWhoami());

/* ───────────────────── offline brain on start ─────────────────────
   Opening the app is the whole install: no terminal, no command. On the first
   run the pack downloads by itself (engine and voices first, the 2 GB model
   follows, and a cut download resumes next time). The moment the model file is
   complete llama-server is started, so the first question is already answered
   on this PC with no internet and no key. */

const BOOT_TAB = 'seas-local-brain';
let bootTimer = null;
let bootState = { phase: 'idle' };
/* A failed download or a slow model load is retried after a pause, so the app
   does not hammer the server or start the engine again on every tick. */
let bootRetryAt = 0;

function stopBootTimer() {
  if (bootTimer) {
    clearInterval(bootTimer);
    bootTimer = null;
  }
}

function setBootState(next) {
  bootState = { ...bootState, ...next };
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitle(bootTitle());
  } catch {
    /* title is cosmetic */
  }
}

function bootTitle() {
  if (bootState.phase === 'waiting') return 'Seas AI — sign in to start the offline brain';
  if (bootState.phase === 'downloading') return `Seas AI — downloading the offline brain ${bootState.percent || 0}%`;
  if (bootState.phase === 'loading') return 'Seas AI — loading the offline brain';
  return 'Seas AI';
}

async function brainOnBoot() {
  /* Sign in first: the brain belongs to the signed-in member, so the download
     waits until the site confirms one. */
  if (!(await signedInOnCloud())) {
    if (bootState.phase !== 'waiting') setBootState({ phase: 'waiting', percent: 0 });
    return;
  }

  if (bootState.phase === 'waiting') setBootState({ phase: 'idle', percent: 0 });

  let info;
  try {
    info = await pcTools.invoke('local_brain_info', {});
  } catch (error) {
    console.error(`[seas] local brain check failed: ${error?.message || error}`);
    return;
  }

  if (info.running) {
    setBootState({ phase: 'ready', percent: 100 });
    stopBootTimer();
    return;
  }

  if (Date.now() < bootRetryAt) return;

  if (info.download?.error) {
    setBootState({ phase: 'error', error: info.download.error });
    bootRetryAt = Date.now() + 60000;
    return;
  }

  if (!info.present) {
    if (!info.installing) {
      try {
        const started = await pcTools.invoke('local_pack_install', {});
        console.log(`[seas] offline pack → ${started.dir} (${started.installing || started.started ? 'downloading' : 'present'})`);
      } catch (error) {
        console.error(`[seas] offline pack download failed: ${error?.message || error}`);
        setBootState({ phase: 'error', error: String(error?.message || error) });
        bootRetryAt = Date.now() + 60000;
        return;
      }
    }
    setBootState({
      phase: 'downloading',
      percent: info.download?.percent || 0,
      doneMb: info.download?.doneMb || 0,
      totalMb: info.download?.totalMb || 2100,
    });
    return;
  }

  /* The pack is complete: start llama-server. While it loads the app keeps
     polling; if it never answers, try once more after the pause. */
  const cold = bootState.phase !== 'loading' && bootState.phase !== 'ready';
  const retry = bootState.phase === 'loading' && Date.now() >= bootRetryAt + 180000;
  if (cold || retry) {
    try {
      await pcTools.invoke('local_engine_start', {});
      setBootState({ phase: 'loading' });
      bootRetryAt = Date.now();
      console.log('[seas] offline brain starting — first load of the model takes a few seconds');
    } catch (error) {
      setBootState({ phase: 'error', error: String(error?.message || error) });
      bootRetryAt = Date.now() + 60000;
    }
  }
}

/* The poll runs for the whole download and until the engine answers, then it
   stops. It is the only place that starts the pack download by itself. */
function watchLocalBrain() {
  stopBootTimer();
  const tick = () => {
    brainOnBoot().catch((error) => console.error(`[seas] offline brain tick failed: ${error?.message || error}`));
  };
  tick();
  bootTimer = setInterval(tick, 5000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();
}

ipcMain.handle('seas:local-brain-boot', () => ({ ...bootState }));

/* ───────────────────── IPC ───────────────────── */

function windowFrom(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

ipcMain.on('window:minimize', (event) => windowFrom(event)?.minimize());
ipcMain.on('window:maximize', (event) => {
  const win = windowFrom(event);
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on('window:close', (event) => windowFrom(event)?.close());
ipcMain.handle('window:always-on-top', (event, value) => {
  const win = windowFrom(event);
  if (!win) return false;
  win.setAlwaysOnTop(Boolean(value), 'floating');
  return win.isAlwaysOnTop();
});

/* ───────────────── desktop control ───────────────── */

/* The renderer names a tool and passes plain arguments; pc.js owns the
   allow-lists, so a prompt injection cannot turn into a shell command. */
ipcMain.handle('pc:tool', async (event, payload) => {
  const from = event.senderFrame?.url || event.sender?.getURL?.() || '';
  if (!isTrustedShellUrl(from)) {
    return { ok: false, error: 'desktop control is only available to the Seas AI shell' };
  }
  try {
    const result = await pcTools.invoke(payload?.tool, payload?.args);
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error?.message || 'the desktop tool failed' };
  }
});

/* ───────────────────── lifecycle ───────────────────── */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.seas.ai');
    protocol.handle('app', serveFile);
    hardenSession();
    registerPushToTalk();
    console.log(`[seas] UI source: ${CLOUD_ENTRY || 'bundled files'}`);
    createWindow();
    /* The window reloads itself when Cloudflare publishes a new build. */
    watchShellUpdates();
    /* The download starts after the window is up, so the interface is never
       held back by 2 GB of weights. */
    setTimeout(watchLocalBrain, 1500);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
