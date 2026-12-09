/* ══════════════════════════════════════════════
   paths.cjs — one folder for the offline pack

   The app (pc.js) and the terminal setup
   (scripts/local-ai-setup.mjs) must agree on
   where the 2 GB pack lives, or the model is
   downloaded twice. Both call this file.

   Order:
     1. SEAS_LOCAL_AI            (explicit choice)
     2. the per-user data folder (the app's userData)
     3. any folder that already holds a pack
        (for example an older local-ai/ in the repo)

   The userData path is built here with plain
   Node, so the terminal can find it without
   starting Electron. The folder name is the
   same one Electron uses for app.name.
   ══════════════════════════════════════════════ */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_FOLDER = 'Seas AI';

/* Same value as Electron's app.getPath('appData') on each platform. */
function appDataDir() {
  if (process.platform === 'win32') {
    return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support');
  }
  return process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
}

/* Same value as Electron's app.getPath('userData') + local-ai. */
function defaultPackDir() {
  return path.join(appDataDir(), APP_FOLDER, 'local-ai');
}

/* A folder counts only when it really holds the pack. The bundled copy always
   has manifest.json, so that file alone cannot decide. */
function hasPack(dir) {
  try {
    if (fs.existsSync(path.join(dir, 'installed.json'))) return true;
    return ['models', 'runtime', 'voice'].some((name) => {
      const sub = path.join(dir, name);
      return fs.existsSync(sub) && fs.readdirSync(sub).length > 0;
    });
  } catch {
    return false;
  }
}

function candidates(extra = []) {
  const list = [];
  if (process.env.SEAS_LOCAL_AI) list.push(process.env.SEAS_LOCAL_AI);
  list.push(defaultPackDir(), ...extra);
  return [...new Set(list.filter(Boolean).map((dir) => path.resolve(dir)))];
}

/* The folder to use: an explicit one, an already installed one, or the place
   a fresh download goes. */
function resolvePackDir(extra = []) {
  if (process.env.SEAS_LOCAL_AI) return path.resolve(process.env.SEAS_LOCAL_AI);
  const list = candidates(extra);
  return list.find(hasPack) || defaultPackDir();
}

module.exports = { APP_FOLDER, appDataDir, defaultPackDir, hasPack, candidates, resolvePackDir };
