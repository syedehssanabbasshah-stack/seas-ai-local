/* ══════════════════════════════════════════════
   pc.js — desktop control toolkit (main process)
   The renderer can only ask for a named tool with
   plain arguments; no shell string ever crosses the
   bridge. Windows gets the full set, macOS a subset,
   Linux answers "Windows only" instead of failing
   silently.
   ══════════════════════════════════════════════ */

const { clipboard } = require('electron');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const { pathToFileURL } = require('node:url');
const { resolvePackDir } = require('./local-ai/paths.cjs');

const WIN = process.platform === 'win32';
const MAC = process.platform === 'darwin';
const HOME = os.homedir();
const FILES = path.join(HOME, 'Seas_Files');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

try { fs.mkdirSync(FILES, { recursive: true }); } catch { /* noop */ }

/* ───────────────────── allowed folders ───────────────────── */

const ROOTS = [];
for (const base of [HOME, path.join(HOME, 'OneDrive')]) {
  for (const name of ['Desktop', 'Documents', 'Downloads', 'Music', 'Videos', 'Pictures']) {
    try {
      const dir = path.join(base, name);
      if (fs.statSync(dir).isDirectory()) ROOTS.push(fs.realpathSync(dir));
    } catch { /* folder not present */ }
  }
}
try { ROOTS.push(fs.realpathSync(FILES)); } catch { /* noop */ }

const fail = (message, code = 400) => Object.assign(new Error(message), { code });

function inside(input) {
  const raw = String(input || '').replace(/^~(?=$|[\\/])/, HOME);
  if (!raw.trim()) return [false, ''];
  let real;
  try { real = fs.realpathSync(path.resolve(raw)); } catch { return [false, '']; }
  const allowed = ROOTS.some((root) => real === root || real.startsWith(root + path.sep));
  return [allowed, real];
}

/* ───────────────────── process helpers ───────────────────── */

const run = (file, args, ms = 15000) =>
  new Promise((resolve) => {
    cp.execFile(file, args, { windowsHide: true, timeout: ms }, (error, stdout, stderr) =>
      resolve(String(stdout || stderr || '').trim().slice(0, 400))
    );
  });

const powershell = (script, env = {}, ms = 15000) =>
  new Promise((resolve, reject) => {
    cp.execFile(
      'powershell',
      ['-NoProfile', '-Command', script],
      { windowsHide: true, timeout: ms, env: { ...process.env, ...env } },
      (error, stdout, stderr) => {
        const out = String(stdout || '').trim();
        if (error && !out) {
          reject(fail(String(stderr || error.message).trim().slice(0, 300) || 'PowerShell failed', 500));
          return;
        }
        resolve(out.slice(0, 400));
      }
    );
  });

const needWin = (what) => {
  if (!WIN) throw fail(`${what} works on Windows only`);
};

/* ───────────────────── lookup tables ───────────────────── */

const APPS = {
  notepad: 'notepad',
  calculator: 'calc',
  calc: 'calc',
  paint: 'mspaint',
  chrome: 'chrome',
  edge: 'msedge',
  firefox: 'firefox',
  explorer: 'explorer',
  files: 'explorer',
  'file explorer': 'explorer',
  'this pc': 'explorer',
  vscode: 'code',
  code: 'code',
  word: 'winword',
  excel: 'excel',
  powerpoint: 'powerpnt',
  spotify: 'spotify',
  whatsapp: 'whatsapp:',
  telegram: 'telegram',
  discord: 'discord',
  vlc: 'vlc',
  cmd: 'cmd',
  terminal: 'wt',
  settings: 'ms-settings:',
  'task manager': 'taskmgr',
  camera: 'microsoft.windows.camera:',
  'snipping tool': 'snippingtool',
  clock: 'ms-clock:',
  store: 'ms-windows-store:',
  control: 'control',
};

const KILL = {
  chrome: 'chrome.exe',
  edge: 'msedge.exe',
  firefox: 'firefox.exe',
  notepad: 'notepad.exe',
  calculator: 'CalculatorApp.exe',
  calc: 'CalculatorApp.exe',
  spotify: 'Spotify.exe',
  whatsapp: 'WhatsApp.exe',
  telegram: 'Telegram.exe',
  discord: 'Discord.exe',
  vlc: 'vlc.exe',
  word: 'WINWORD.EXE',
  excel: 'EXCEL.EXE',
  powerpoint: 'POWERPNT.EXE',
  vscode: 'Code.exe',
  code: 'Code.exe',
  paint: 'mspaint.exe',
};

const VK = { volume_up: 175, volume_down: 174, mute: 173, next: 176, previous: 177, play_pause: 179 };

const WIN_ACT = {
  minimize_all: '(New-Object -ComObject Shell.Application).MinimizeAll()',
  show_desktop: '(New-Object -ComObject Shell.Application).ToggleDesktop()',
  restore_all: '(New-Object -ComObject Shell.Application).UndoMinimizeALL()',
  switch_window: "(New-Object -ComObject WScript.Shell).SendKeys('%{TAB}')",
  close_window: "(New-Object -ComObject WScript.Shell).SendKeys('%{F4}')",
  maximize: "(New-Object -ComObject WScript.Shell).SendKeys('% x')",
  minimize: "(New-Object -ComObject WScript.Shell).SendKeys('% n')",
  task_view: "(New-Object -ComObject WScript.Shell).SendKeys('^{ESC}')",
};

const KEYS = {
  copy: '^c', paste: '^v', cut: '^x', undo: '^z', redo: '^y', select_all: '^a', save: '^s',
  find: '^f', new_tab: '^t', close_tab: '^w', reopen_tab: '^+t', next_tab: '^{TAB}',
  refresh: '{F5}', fullscreen: '{F11}', enter: '{ENTER}', escape: '{ESC}', tab: '{TAB}',
  page_down: '{PGDN}', page_up: '{PGUP}', backspace: '{BACKSPACE}', delete: '{DEL}',
  print: '^p', zoom_in: '^{ADD}', zoom_out: '^{SUBTRACT}',
};

const VDESK = { new: '0x5B,0x11,0x44', left: '0x5B,0x11,0x25', right: '0x5B,0x11,0x27', close: '0x5B,0x11,0x73' };

/* ───────────────────── file helpers ───────────────────── */

const safeName = (name) =>
  String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80);

async function whereDir(where) {
  const key = String(where || 'desktop').toLowerCase().replace(/[^a-z]/g, '') || 'desktop';
  const name =
    { desktop: 'Desktop', documents: 'Documents', downloads: 'Downloads', pictures: 'Pictures', music: 'Music', videos: 'Videos' }[key] ||
    'Desktop';
  if (WIN && name === 'Desktop') {
    const out = await powershell("[Environment]::GetFolderPath('Desktop')", {}).catch(() => '');
    if (out && inside(out)[0]) return inside(out)[1];
  }
  const match = ROOTS.filter((dir) => path.basename(dir).toLowerCase() === name.toLowerCase());
  if (!match.length) throw fail(`Could not find your ${name} folder`);
  return match[match.length - 1];
}

function unique(dir, name, ext = '') {
  let target = path.join(dir, name + ext);
  let i = 2;
  while (fs.existsSync(target)) target = path.join(dir, name + ' (' + i++ + ')' + ext);
  return target;
}

/* ───────────────────── web helpers ───────────────────── */

const clean = (value) =>
  String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function httpText(url, { method = 'GET', body = '', headers = {}, timeout = 9000, depth = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let target;
    try { target = new URL(url); } catch { reject(fail('That is not a valid address')); return; }
    if (!/^https?:$/.test(target.protocol)) { reject(fail('Only http(s) addresses are allowed')); return; }
    const lib = target.protocol === 'http:' ? http : https;
    const req = lib.request(
      {
        method,
        hostname: target.hostname,
        path: target.pathname + target.search,
        headers: { 'User-Agent': UA, ...headers },
        timeout,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 3) {
          res.resume();
          resolve(httpText(new URL(res.headers.location, target).toString(), { method: 'GET', headers, timeout, depth: depth + 1 }));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { if (data.length < 1_500_000) data += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, body: data, type: String(res.headers['content-type'] || '') }));
      }
    );
    req.on('timeout', () => req.destroy(new Error('The request timed out')));
    req.on('error', (error) => reject(fail(error.message || 'network error', 502)));
    if (body) req.write(body);
    req.end();
  });
}

const FEEDS = [
  { source: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { source: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { source: 'Google News', url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en' },
  { source: 'Dawn', url: 'https://www.dawn.com/feeds/home' },
  { source: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml' },
];

async function readFeed(feed) {
  const res = await httpText(feed.url, { headers: { Accept: 'application/rss+xml,application/xml,text/xml,*/*' }, timeout: 7000 });
  const out = [];
  for (const block of res.body.matchAll(/<(?:item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/g)) {
    const title = (block[0].match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1];
    if (!title) continue;
    const text = clean(title.replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/\s+-\s+[^-]{2,40}$/, '').trim();
    const link = (block[0].match(/<link[^>]*>([\s\S]*?)<\/link>/) || [])[1];
    if (text.length < 15) continue;
    out.push({ title: text, summary: feed.source, source: feed.source, url: clean(link || '') });
  }
  return out;
}

async function news(limit = 6) {
  const settled = await Promise.allSettled(FEEDS.map(readFeed));
  const buckets = settled.map((entry) => (entry.status === 'fulfilled' ? entry.value : []));
  const items = [];
  for (let i = 0; items.length < limit && i < 6; i += 1) {
    for (const bucket of buckets) {
      const item = bucket[i];
      if (item && !items.some((existing) => existing.title === item.title) && items.length < limit) items.push(item);
    }
  }
  if (!items.length) throw fail('No news feed was reachable just now', 502);
  return items;
}

/* ───────────────────── tools ───────────────────── */

const tools = {};

tools.system_info = async () => {
  const info = {
    os: `${os.type()} ${os.release()}`,
    platform: process.platform,
    arch: process.arch,
    cpus: os.cpus().length,
    cpu_model: (os.cpus()[0] || {}).model || 'unknown',
    ram_total_gb: +(os.totalmem() / 1e9).toFixed(1),
    ram_used_percent: Math.round(100 - (os.freemem() / os.totalmem()) * 100),
    user: os.userInfo().username,
    uptime_hours: +(os.uptime() / 3600).toFixed(1),
    host: os.hostname(),
  };
  try {
    const stat = fs.statfsSync(HOME);
    info.disk_free_gb = +((stat.bavail * stat.bsize) / 1e9).toFixed(1);
  } catch { /* disk stats unavailable */ }
  return info;
};

tools.open_app = async ({ name } = {}) => {
  const key = String(name || '').trim().toLowerCase();
  if (!key) throw fail('Tell me which app to open');
  const target = APPS[key] || key;
  if (!/^[a-z0-9 ._:-]{1,60}$/.test(target)) throw fail('That app name is not allowed');
  const child = WIN
    ? cp.spawn('cmd', ['/c', 'start', '', target], { windowsHide: true, detached: true, stdio: 'ignore' })
    : MAC
      ? cp.spawn('open', ['-a', key], { detached: true, stdio: 'ignore' })
      : cp.spawn(target, [], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return { app: key };
};

tools.close_app = async ({ name } = {}) => {
  const key = String(name || '').trim().toLowerCase();
  const exe = KILL[key];
  if (!exe) throw fail(`I only close: ${Object.keys(KILL).join(', ')}`);
  const out = WIN ? await run('taskkill', ['/IM', exe, '/F']) : await run('pkill', ['-f', exe.replace('.exe', '')]);
  return { app: key, output: out };
};

tools.media = async ({ action, amount } = {}) => {
  needWin('Media keys');
  const key = VK[String(action || '')];
  if (!key) throw fail(`Pick one of: ${Object.keys(VK).join(', ')}`);
  const times = Math.max(1, Math.min(Number(amount) || 1, 25));
  await powershell(`$w=New-Object -ComObject WScript.Shell;1..${times}|%{$w.SendKeys([char]${key})}`);
  return { action, amount: times };
};

tools.set_volume = async ({ level } = {}) => {
  needWin('Volume control');
  const value = Math.max(0, Math.min(100, Math.round(Number(level))));
  if (!Number.isFinite(value)) throw fail('level must be 0-100');
  await powershell(
    `$w=New-Object -ComObject WScript.Shell;1..50|%{$w.SendKeys([char]174)};1..${Math.round(value / 2)}|%{$w.SendKeys([char]175)}`,
    {},
    30000
  );
  return { level: value };
};

tools.lock_screen = async () => {
  needWin('Locking');
  cp.spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  return { action: 'lock' };
};

tools.power = async ({ action } = {}) => {
  needWin('Power control');
  const key = String(action || '').toLowerCase().replace(/[^a-z_ ]/g, '');
  if (/cancel|abort/.test(key)) {
    await run('shutdown', ['/a']);
    return { action: 'cancel' };
  }
  if (/lock/.test(key)) return tools.lock_screen();
  if (/sleep|suspend/.test(key)) {
    cp.spawn('rundll32.exe', ['powrprof.dll,SetSuspendState 0,1,0'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    return { action: 'sleep' };
  }
  if (/hibernate/.test(key)) {
    await run('shutdown', ['/h']);
    return { action: 'hibernate' };
  }
  if (/log ?off|log ?out|sign ?out/.test(key)) {
    await run('shutdown', ['/l']);
    return { action: 'logoff' };
  }
  if (/monitor|screen.*off|display.*off/.test(key)) {
    await powershell(
      "Add-Type -Name W -Namespace S -MemberDefinition '[DllImport(\"user32.dll\")] public static extern int SendMessage(int h,int m,int w,int l);'; [S.W]::SendMessage(-1,0x0112,0xF170,2)"
    );
    return { action: 'monitors_off' };
  }
  if (/restart|reboot/.test(key)) {
    await run('shutdown', ['/r', '/t', '30']);
    return { action: 'restart' };
  }
  if (/shut/.test(key)) {
    await run('shutdown', ['/s', '/t', '30']);
    return { action: 'shutdown' };
  }
  throw fail(`Unknown power action: ${key}`);
};

tools.message_box = async ({ text, title } = {}) => {
  needWin('Message boxes');
  const body = String(text || '').slice(0, 400);
  if (!body.trim()) throw fail('The message is empty');
  cp.spawn(
    'powershell',
    [
      '-NoProfile',
      '-WindowStyle',
      'Hidden',
      '-Command',
      'Add-Type -AssemblyName System.Windows.Forms;[void][System.Windows.Forms.MessageBox]::Show($env:SEAS_MSG,$env:SEAS_TITLE)',
    ],
    {
      windowsHide: true,
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, SEAS_MSG: body, SEAS_TITLE: String(title || 'Seas AI').slice(0, 60) },
    }
  ).unref();
  return { shown: true };
};

tools.type_text = async ({ text } = {}) => {
  needWin('Typing into other apps');
  const value = String(text || '').slice(0, 2000);
  if (!value) throw fail('There is no text to type');
  await powershell(
    "Set-Clipboard -Value $env:SEAS_T; Start-Sleep -Milliseconds 150; (New-Object -ComObject WScript.Shell).SendKeys('^v')",
    { SEAS_T: value }
  );
  return { chars: value.length };
};

tools.clipboard_read = async () => ({
  text: String(clipboard.readText() || '').slice(0, 4000),
});

tools.clipboard_write = async ({ text } = {}) => {
  const value = String(text || '').slice(0, 20000);
  if (!value) throw fail('There is nothing to copy');
  clipboard.writeText(value);
  return { chars: value.length };
};

tools.press_keys = async ({ keys, times } = {}) => {
  needWin('Keyboard shortcuts');
  const key = String(keys || '').toLowerCase().replace(/[^a-z_]/g, '_');
  if (!KEYS[key]) throw fail(`Shortcuts: ${Object.keys(KEYS).join(', ')}`);
  const count = Math.max(1, Math.min(10, Number(times) || 1));
  await powershell(
    `$w=New-Object -ComObject WScript.Shell;1..${count}|%{$w.SendKeys($env:SEAS_K);Start-Sleep -Milliseconds 80}`,
    { SEAS_K: KEYS[key] }
  );
  return { keys: key, times: count };
};

tools.window_control = async ({ action } = {}) => {
  needWin('Window control');
  const key = String(action || '').toLowerCase().replace(/[^a-z_]/g, '_');
  const script = WIN_ACT[key];
  if (!script) throw fail(`Actions: ${Object.keys(WIN_ACT).join(', ')}`);
  await powershell(script);
  return { action: key };
};

tools.virtual_desktop = async ({ action } = {}) => {
  needWin('Virtual desktops');
  const key = String(action || 'new').toLowerCase();
  const combo = VDESK[key];
  if (!combo) throw fail(`Actions: ${Object.keys(VDESK).join(', ')}`);
  await powershell(`$w=New-Object -ComObject WScript.Shell;$w.SendKeys([char]${combo})`);
  return { action: key };
};

tools.make_folder = async ({ name, where } = {}) => {
  const cleanName = safeName(name);
  if (!cleanName) throw fail('Give the folder a name');
  const dir = await whereDir(where);
  const target = unique(dir, cleanName);
  fs.mkdirSync(target);
  return { message: `Created the folder "${path.basename(target)}" in ${path.basename(dir)}.`, path: target };
};

tools.create_file = async ({ name, text, where } = {}) => {
  const cleanName = safeName(name);
  if (!cleanName) throw fail('Give the file a name');
  const dir = await whereDir(where);
  const ext = path.extname(cleanName) || '.txt';
  const base = path.basename(cleanName, path.extname(cleanName));
  const target = unique(dir, base, ext);
  fs.writeFileSync(target, String(text || '').slice(0, 200000), 'utf8');
  return { message: `Created the file "${path.basename(target)}" in ${path.basename(dir)}.`, path: target };
};

tools.find_files = async ({ query } = {}) => {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) throw fail('Give me something to look for');
  const found = [];
  const started = Date.now();
  const walk = (dir, depth) => {
    if (depth > 4 || found.length >= 40 || Date.now() - started > 5000) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (words.every((word) => entry.name.toLowerCase().includes(word))) found.push(full);
      if (entry.isDirectory() && entry.name !== 'node_modules') walk(full, depth + 1);
    }
  };
  ROOTS.forEach((root) => walk(root, 0));
  return { paths: found.slice(0, 40), count: found.length };
};

tools.open_path = async ({ path: target } = {}) => {
  const [allowed, real] = inside(target);
  if (!allowed) throw fail('That path is not found or is outside your Desktop, Documents, Downloads, Music, Videos, Pictures and Seas_Files folders');
  const child = WIN
    ? cp.spawn('cmd', ['/c', 'start', '', real], { windowsHide: true, detached: true, stdio: 'ignore' })
    : cp.spawn(MAC ? 'open' : 'xdg-open', [real], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return { path: real };
};

tools.read_text = async ({ path: target } = {}) => {
  const [allowed, real] = inside(target);
  if (!allowed) throw fail('That file is not found or is outside the allowed folders');
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw fail('That is a folder, not a file');
  if (stat.size > 2e6) throw fail('That file is too large to read here');
  return { text: fs.readFileSync(real, 'utf8').slice(0, 12000), path: real };
};

tools.save_text = async ({ filename, content } = {}) => {
  const base = safeName(path.basename(String(filename || '').replace(/\\/g, '/')));
  if (!base) throw fail('Give the file a name');
  const target = path.join(FILES, base);
  fs.writeFileSync(target, String(content || ''), 'utf8');
  return { message: `Saved to ${target}`, path: target };
};

tools.doc_search = async ({ query } = {}) => {
  const words = String(query || '').toLowerCase().split(/\s+/).filter((word) => word.length > 1);
  if (!words.length) throw fail('Give me some words to search for');
  const EXT = /\.(txt|md|csv|json|py|js|html|log|ini|cfg|xml|tex)$/i;
  const hits = [];
  const started = Date.now();
  let scanned = 0;
  const walk = (dir, depth) => {
    if (depth > 3 || scanned > 400 || Date.now() - started > 6000) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!EXT.test(entry.name)) continue;
      try {
        if (fs.statSync(full).size > 1e6) continue;
        scanned += 1;
        const text = fs.readFileSync(full, 'utf8');
        const lower = text.toLowerCase();
        let score = 0;
        let first = -1;
        for (const word of words) {
          let index = 0;
          let count = 0;
          while ((index = lower.indexOf(word, index)) >= 0 && count < 20) {
            if (first < 0) first = index;
            count += 1;
            index += word.length;
          }
          score += count;
        }
        if (score) hits.push({ score, path: full, excerpt: text.slice(Math.max(0, first - 80), first + 220).replace(/\s+/g, ' ') });
      } catch { /* unreadable file */ }
    }
  };
  ROOTS.forEach((root) => walk(root, 0));
  hits.sort((a, b) => b.score - a.score);
  if (!hits.length) return { excerpt: '', count: 0 };
  const top = hits.slice(0, 3);
  return {
    count: hits.length,
    excerpt: top.map((hit) => `${hit.path}: ...${hit.excerpt}...`).join('\n'),
    paths: top.map((hit) => hit.path),
  };
};

tools.screenshot = async () => {
  const target = path.join(os.tmpdir(), `seas_shot_${Date.now()}.jpg`);
  if (WIN) {
    await powershell(
      `Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$b=[System.Windows.Forms.SystemInformation]::VirtualScreen;$bm=New-Object System.Drawing.Bitmap $b.Width,$b.Height;$g=[System.Drawing.Graphics]::FromImage($bm);$g.CopyFromScreen($b.Left,$b.Top,0,0,$bm.Size);$w=1280;$h=[int]($b.Height*$w/$b.Width);$s=New-Object System.Drawing.Bitmap $bm,$w,$h;$s.Save('${target}',[System.Drawing.Imaging.ImageFormat]::Jpeg)`,
      {},
      20000
    );
  } else if (MAC) {
    await run('screencapture', ['-x', '-t', 'jpg', target], 20000);
  } else {
    throw fail('Screenshots are supported on Windows and macOS');
  }
  if (!fs.existsSync(target)) throw fail('The screenshot failed — try again');
  const image = fs.readFileSync(target).toString('base64');
  try { fs.unlinkSync(target); } catch { /* noop */ }
  return { image, mime: 'image/jpeg' };
};

tools.delete_file = async ({ path: target } = {}) => {
  const [allowed, real] = inside(target);
  if (!allowed) throw fail('That file is not found or is outside the allowed folders');
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw fail('Only single files can be deleted this way');
  if (WIN) {
    await powershell(
      "Add-Type -AssemblyName Microsoft.VisualBasic;[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:SEAS_P,'OnlyErrorDialogs','SendToRecycleBin')",
      { SEAS_P: real }
    );
    return { message: `Moved to the Recycle Bin: ${path.basename(real)}`, path: real };
  }
  fs.rmSync(real);
  return { message: `Deleted ${path.basename(real)}`, path: real };
};

tools.research = async ({ query } = {}) => {
  const question = String(query || '').trim().slice(0, 300);
  if (!question) throw fail('Give me something to research');
  const response = await httpText('https://html.duckduckgo.com/html/', {
    method: 'POST',
    body: `q=${encodeURIComponent(question)}`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  const hits = [];
  const pattern =
    /class="result__a" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let match;
  while ((match = pattern.exec(response.body)) && hits.length < 6) {
    let url = match[1];
    const unwrapped = url.match(/uddg=([^&]+)/);
    if (unwrapped) url = decodeURIComponent(unwrapped[1]);
    hits.push({ title: clean(match[2]), url, snippet: clean(match[3]) });
  }
  if (!hits.length) throw fail('No results came back — try a shorter query', 502);
  let page = '';
  try {
    const top = await httpText(hits[0].url, { timeout: 8000 });
    page = clean(top.body).slice(0, 1400);
  } catch { /* the snippet is enough */ }
  return { query: question, hits, page, checked: new Date().toISOString() };
};

tools.news = async ({ limit } = {}) => ({ items: await news(Number(limit) || 6) });

/* ───────────── local AI pack: offline brain + offline voice ───────────── */
/* The pack lives in local-ai/ (see local-ai/manifest.json). The weights are
   never bundled with the app: `npm run local:setup` downloads them. These tools
   read that folder, start llama-server, ask the model, and speak with Piper. */

const LOCAL_PORT = 8787;
/* Where a fresh copy of the pack is written. The installer module does the
   download (the same one `npm run local:setup` uses). */
const LOCAL_MANIFEST = path.join(__dirname, 'local-ai', 'manifest.json');
let engineProc = null;
let installing = null;
let lastInstallProgress = { active: false, percent: 0, doneMb: 0, totalMb: 0, label: '', error: '' };

/* One folder for the pack, shared with `npm run local:setup` — see
   local-ai/paths.cjs. A folder that already holds a pack wins, so an older
   install in the repo is reused and the 2 GB model is never fetched twice. */
function localRoot() {
  return resolvePackDir([path.join(__dirname, 'local-ai')]);
}

/* The folder to install into is the folder the app reads. */
function installDir() {
  return localRoot();
}

function findFile(dir, name, depth = 3) {
  const wanted = String(name).toLowerCase();
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return '';
  }
  for (const e of entries) if (e.isFile() && e.name.toLowerCase() === wanted) return path.join(dir, e.name);
  if (depth <= 0) return '';
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const hit = findFile(path.join(dir, e.name), wanted, depth - 1);
    if (hit) return hit;
  }
  return '';
}

function findExt(dir, ext, depth = 2) {
  const wanted = String(ext).toLowerCase();
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return '';
  }
  for (const e of entries) if (e.isFile() && e.name.toLowerCase().endsWith(wanted)) return path.join(dir, e.name);
  if (depth <= 0) return '';
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const hit = findExt(path.join(dir, e.name), wanted, depth - 1);
    if (hit) return hit;
  }
  return '';
}

const gbOf = (file) => {
  try {
    return +(fs.statSync(file).size / 1e9).toFixed(2);
  } catch {
    return 0;
  }
};

function engineUp(timeout = 1200) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${LOCAL_PORT}/health`, { timeout }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

function postJSON(url, body, timeout = 120000) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body));
    const req = http.request(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length, Connection: 'close' },
      },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (text.length < 2_000_000) text += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, text }));
      }
    );
    req.setTimeout(timeout, () => req.destroy(new Error('the local engine did not answer in time')));
    req.on('error', reject);
    req.end(payload);
  });
}

function voiceFiles(root) {
  try {
    return fs
      .readdirSync(path.join(root, 'voice'))
      .filter((f) => f.endsWith('.onnx'))
      .map((f) => f.replace(/\.onnx$/, ''));
  } catch {
    return [];
  }
}

async function packReport() {
  const root = localRoot();
  const gguf = findExt(path.join(root, 'models'), '.gguf');
  const server = findFile(path.join(root, 'runtime'), WIN ? 'llama-server.exe' : 'llama-server');
  const piper = findFile(path.join(root, 'voice'), WIN ? 'piper.exe' : 'piper');
  const voices = voiceFiles(root);
  return {
    dir: root,
    ready: Boolean(gguf),
    model: gguf ? { name: path.basename(gguf), gb: gbOf(gguf) } : null,
    engine: Boolean(server),
    voice: Boolean(piper),
    voices,
    running: await engineUp(),
    port: LOCAL_PORT,
    gb: +((gbOf(gguf) + gbOf(server) + (piper ? 0.01 : 0)) || 0).toFixed(2),
    installing: Boolean(installing),
    download: { ...lastInstallProgress },
  };
}

tools.local_pack_status = packReport;

/* Download the pack from inside the app: the same installer the CLI uses.
   Small pieces (the engine, the voices) land first; the model follows. */
tools.local_pack_install = async () => {
  if (installing) return { active: true, started: false, dir: installDir(), ...lastInstallProgress };
  if (await findExt(path.join(localRoot(), 'models'), '.gguf')) {
    return { active: false, started: false, installed: true, dir: localRoot(), ...lastInstallProgress };
  }

  const dir = installDir();
  lastInstallProgress = { active: true, percent: 0, doneMb: 0, totalMb: 2100, label: 'starting', error: '' };

  const run = async () => {
    const { installPack } = await import(pathToFileURL(LOCAL_MANIFEST.replace(/manifest\.json$/, 'installer.mjs')).toString());
    return installPack({
      dir,
      manifestPath: LOCAL_MANIFEST,
      onLog: (line) => console.log(`[seas local-ai] ${line}`),
      onProgress: (p) => {
        lastInstallProgress = {
          active: p.percent < 100,
          percent: p.percent,
          doneMb: p.doneMb || 0,
          totalMb: p.totalMb || 0,
          label: p.label || '',
          error: '',
        };
      },
    });
  };

  installing = run()
    .then((result) => {
      lastInstallProgress = { ...lastInstallProgress, active: false, percent: 100, error: '' };
      return { active: false, started: true, installed: true, dir, ...result };
    })
    .catch((err) => {
      lastInstallProgress = { ...lastInstallProgress, active: false, error: String(err?.message || err) };
      throw err;
    })
    .finally(() => {
      installing = null;
    });

  return { active: true, started: true, dir, totalMb: 2100 };
};

tools.local_engine_start = async () => {
  const root = localRoot();
  const gguf = findExt(path.join(root, 'models'), '.gguf');
  if (!gguf) throw fail('The offline brain is still downloading — the app starts it by itself when the file is complete.');
  if (await engineUp()) return { running: true, already: true, port: LOCAL_PORT, model: path.basename(gguf) };

  const server = findFile(path.join(root, 'runtime'), WIN ? 'llama-server.exe' : 'llama-server');
  if (!server) throw fail('llama-server has not downloaded yet — it is one of the first pieces of the pack.');

  const log = path.join(root, 'engine.log');
  let out = 'ignore';
  try {
    out = fs.openSync(log, 'a');
  } catch { /* keep it quiet */ }
  const args = [
    '-m',
    gguf,
    '--host',
    '127.0.0.1',
    '--port',
    String(LOCAL_PORT),
    '-c',
    '4096',
    '-t',
    String(Math.max(2, Math.min(8, (os.cpus() || []).length - 1))),
  ];
  engineProc = cp.spawn(server, args, {
    cwd: path.dirname(server),
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  engineProc.on('exit', () => {
    engineProc = null;
  });
  if (typeof engineProc.unref === 'function') engineProc.unref();
  return {
    running: true,
    starting: true,
    pid: engineProc.pid || 0,
    port: LOCAL_PORT,
    model: path.basename(gguf),
    note: 'First load of the model takes 10-60 seconds on a laptop CPU.',
  };
};

tools.local_engine_stop = async () => {
  if (!engineProc) return { stopped: false, note: 'the engine was not started from this app' };
  const pid = engineProc.pid;
  try {
    engineProc.kill();
  } catch { /* already gone */ }
  engineProc = null;
  return { stopped: true, pid };
};

tools.local_engine_status = async () => ({
  running: await engineUp(),
  pid: engineProc ? engineProc.pid : 0,
  port: LOCAL_PORT,
});

/* One call the app makes on every start: what is installed, what is still
   downloading, and is the brain live on this port right now. */
tools.local_brain_info = async () => {
  const report = await packReport();
  return {
    ...report,
    present: report.ready && report.engine,
    packDir: report.dir,
    installDir: installDir(),
  };
};

tools.local_ask = async ({ messages, temperature, max_tokens } = {}) => {
  const list = Array.isArray(messages) ? messages : [];
  if (!list.length) throw fail('There is nothing to ask');
  if (!(await engineUp())) throw fail('The offline brain is not running yet.');
  const body = {
    model: 'local',
    messages: list.map((m) => ({ role: String(m.role || 'user'), content: String(m.content || '') })),
    temperature: Number.isFinite(temperature) ? temperature : 0.7,
    max_tokens: Number.isFinite(max_tokens) ? max_tokens : 600,
    stream: false,
  };
  const started = Date.now();
  const res = await postJSON(`http://127.0.0.1:${LOCAL_PORT}/v1/chat/completions`, body, 180000);
  if (res.status !== 200) throw fail(`The local engine answered HTTP ${res.status}`, 502);
  let data = {};
  try {
    data = JSON.parse(res.text);
  } catch {
    throw fail('The local engine sent an unreadable reply', 502);
  }
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw fail('The local engine sent an empty reply', 502);
  return { text, model: path.basename(data?.model || 'local'), ms: Date.now() - started };
};

tools.tts_local = async ({ text, lang } = {}) => {
  const value = String(text || '').slice(0, 1200).trim();
  if (!value) throw fail('There is nothing to say');
  const root = localRoot();
  const piper = findFile(path.join(root, 'voice'), WIN ? 'piper.exe' : 'piper');
  if (!piper) throw fail('The offline voice is not installed. Run: npm run local:setup');

  const urdu = /[\u0600-\u06FF]/.test(value) || /^ur/i.test(String(lang || ''));
  const voice = urdu ? 'ur_PK-fasih-medium' : 'en_US-lessac-medium';
  const model = path.join(root, 'voice', `${voice}.onnx`);
  if (!fs.existsSync(model)) throw fail(`Voice ${voice} is not installed. Run: npm run local:setup`);

  const wav = path.join(os.tmpdir(), `seas-voice-${Date.now()}.wav`);
  const started = Date.now();
  const run = cp.spawnSync(piper, ['--model', model, '--output_file', wav], {
    input: value,
    cwd: path.dirname(piper),
    timeout: 40000,
    windowsHide: true,
  });
  if (run.error) throw fail(`The offline voice failed: ${run.error.message}`);
  if (run.status !== 0 || !fs.existsSync(wav)) throw fail('The offline voice could not synthesise that line');

  const audio = fs.readFileSync(wav);
  try {
    fs.unlinkSync(wav);
  } catch { /* temp file */ }
  return {
    audio: `data:audio/wav;base64,${audio.toString('base64')}`,
    voice,
    bytes: audio.length,
    ms: Date.now() - started,
  };
};

/* ───────────── ops pack: live metrics, network, cleanup, workspace modes ───────────── */
/* The ideas come from Ultron (github.com/AbuZar-Ansarii/Ultron) and are rebuilt
   in plain Node: no Python, no OpenCV, no extra package. */

const runFull = (file, args, ms = 20000) =>
  new Promise((resolve) => {
    cp.execFile(
      file,
      args,
      { windowsHide: true, timeout: ms, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => resolve(String(stdout || stderr || '').trim())
    );
  });

function cpuSnapshot() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    const t = cpu.times;
    idle += t.idle;
    total += t.idle + t.user + t.nice + t.sys + t.irq;
  }
  return { idle, total };
}

async function cpuPercent(ms = 250) {
  const a = cpuSnapshot();
  await new Promise((resolve) => setTimeout(resolve, ms));
  const b = cpuSnapshot();
  const dt = b.total - a.total;
  const di = b.idle - a.idle;
  return dt > 0 ? Math.max(0, Math.min(100, Math.round(100 - (di / dt) * 100))) : 0;
}

function listeningPorts() {
  return runFull(WIN ? 'netstat' : 'ss', WIN ? ['-ano', '-p', 'tcp'] : ['-ltn'], 15000).then((out) => {
    const ports = new Set();
    for (const line of out.split(/\r?\n/)) {
      if (!/LISTEN/i.test(line)) continue;
      const match = line.match(/[\s:](\d{2,5})\s/);
      if (match) ports.add(Number(match[1]));
    }
    return [...ports].sort((x, y) => x - y);
  });
}

function headCheck(url, timeout = 7000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const req = https.request(url, { method: 'HEAD', timeout, headers: { 'User-Agent': UA } }, (res) => {
      res.resume();
      resolve({ ok: (res.statusCode || 0) < 500, status: res.statusCode || 0, ms: Date.now() - started });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, ms: Date.now() - started, error: 'timeout' });
    });
    req.on('error', (err) => resolve({ ok: false, status: 0, ms: Date.now() - started, error: err.message }));
    req.end();
  });
}

tools.system_status = async () => {
  const cpu = await cpuPercent();
  const total = os.totalmem();
  const free = os.freemem();
  const info = {
    cpu_percent: cpu,
    cpus: os.cpus().length,
    ram_used_percent: Math.round(100 - (free / total) * 100),
    ram_free_gb: +(free / 1e9).toFixed(1),
    ram_total_gb: +(total / 1e9).toFixed(1),
    uptime_hours: +(os.uptime() / 3600).toFixed(1),
    load: os.loadavg().map((n) => +n.toFixed(2)),
    host: os.hostname(),
    user: os.userInfo().username,
  };
  try {
    const stat = fs.statfsSync(HOME);
    info.disk_free_gb = +((stat.bavail * stat.bsize) / 1e9).toFixed(1);
  } catch { /* disk stats unavailable */ }
  try {
    const list = await tools.process_list({ limit: 5 });
    info.process_count = list.count;
    info.top = list.processes;
  } catch { /* process list unavailable */ }
  return info;
};

tools.process_list = async ({ limit } = {}) => {
  const max = Math.min(40, Math.max(3, Number(limit) || 10));
  if (WIN) {
    const out = await runFull('tasklist', ['/fo', 'csv', '/nh'], 25000);
    const rows = out
      .split(/\r?\n/)
      .map((line) => {
        const cells = (line.match(/"([^"]*)"/g) || []).map((cell) => cell.replace(/"/g, ''));
        if (cells.length < 5) return null;
        return { name: cells[0], pid: Number(cells[1]) || 0, mb: Math.round(Number(cells[4].replace(/[^\d]/g, '')) / 1024) || 0 };
      })
      .filter(Boolean)
      .sort((a, b) => b.mb - a.mb);
    return { processes: rows.slice(0, max), count: rows.length };
  }
  const out = await runFull('ps', ['-axo', 'comm=,pid=,rss='], 15000);
  const rows = out
    .split(/\r?\n/)
    .map((line) => {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 3) return null;
      const rss = Number(parts.pop()) || 0;
      const pid = Number(parts.pop()) || 0;
      return { name: parts.join(' '), pid, mb: Math.round(rss / 1024) };
    })
    .filter(Boolean)
    .sort((a, b) => b.mb - a.mb);
  return { processes: rows.slice(0, max), count: rows.length };
};

const PROTECTED = new Set([
  'system', 'registry', 'smss.exe', 'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe',
  'lsass.exe', 'svchost.exe', 'explorer.exe', 'dwm.exe', 'electron.exe', 'seas ai.exe',
]);

tools.process_kill = async ({ name } = {}) => {
  const raw = String(name || '').trim().toLowerCase();
  if (!/^[a-z0-9._ -]{2,60}$/.test(raw)) throw fail('That process name is not allowed');
  const exe = raw.includes('.') ? raw : WIN ? `${raw}.exe` : raw;
  if (PROTECTED.has(exe) || PROTECTED.has(raw)) throw fail('That process keeps Windows or this app alive — I will not close it');
  const out = WIN ? await runFull('taskkill', ['/IM', exe, '/F'], 15000) : await runFull('pkill', ['-f', raw], 15000);
  if (!/success|killed|SUCCESS/i.test(out) && !WIN) throw fail(out.slice(0, 200) || `No process named ${exe}`);
  return { process: exe, output: out.slice(0, 300) };
};

tools.network_audit = async ({ host } = {}) => {
  const target = String(host || '1.1.1.1')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  if (!/^[a-z0-9.-]{1,80}$/i.test(target)) throw fail('That host name is not allowed');
  const out = { host: target, checked: new Date().toISOString() };
  try {
    const addrs = await dns.promises.lookup(target, { all: true });
    out.addresses = addrs.map((a) => a.address).slice(0, 4);
  } catch {
    out.addresses = [];
  }
  const pingOut = WIN
    ? await runFull('ping', ['-n', '1', '-w', '1500', target], 6000)
    : await runFull('ping', ['-c', '1', '-W', '2', target], 6000);
  const ms = pingOut.match(/(?:time|Time)[=<]\s*(\d+)\s*ms/i);
  out.latency_ms = ms ? Number(ms[1]) : null;
  out.reachable = /ttl=/i.test(pingOut);
  if (/^https?:/i.test('https://' + target) && target.includes('.')) {
    out.https = await headCheck(`https://${target}`);
  }
  out.local_ip = Object.values(os.networkInterfaces())
    .flat()
    .filter((item) => item && item.family === 'IPv4' && !item.internal)
    .map((item) => item.address)
    .slice(0, 3);
  try {
    out.listening = await listeningPorts();
  } catch {
    out.listening = [];
  }
  return out;
};

tools.purge_temp = async ({ hours = 24, recycle = false } = {}) => {
  const folder = os.tmpdir();
  const cutoff = Date.now() - Math.max(0, Number(hours) || 0) * 3600e3;
  let files = 0;
  let bytes = 0;
  let failed = 0;
  const walk = (dir, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      try {
        const stat = fs.statSync(full);
        if (stat.mtimeMs > cutoff) continue;
        if (entry.isDirectory()) {
          if (depth < 3) walk(full, depth + 1);
          try { fs.rmdirSync(full); } catch { /* still in use */ }
          continue;
        }
        fs.unlinkSync(full);
        files += 1;
        bytes += stat.size;
      } catch {
        failed += 1;
      }
    }
  };
  walk(folder, 0);
  let emptied = false;
  if (recycle && WIN) {
    try {
      await powershell('Clear-RecycleBin -Force -ErrorAction SilentlyContinue', {}, 30000);
      emptied = true;
    } catch { /* bin already empty or blocked */ }
  }
  return { folder, files, mb: +(bytes / 1e6).toFixed(1), failed, recycle: emptied };
};

const WORKSPACES = {
  coding: { label: 'CODE', apps: ['vscode', 'terminal'], sites: [] },
  gaming: { label: 'MATRIX', apps: ['steam', 'discord'], sites: [] },
  research: { label: 'SEARCH', apps: [], sites: ['https://scholar.google.com', 'https://arxiv.org'] },
  chill: { label: 'SONIC', apps: [], sites: ['https://www.youtube.com'] },
  creative: { label: 'CODE', apps: [], sites: ['https://studio.youtube.com'] },
  cyber: { label: 'SENTRY', apps: ['terminal'], sites: [] },
};

tools.workspace_mode = async ({ mode } = {}) => {
  const key = String(mode || '').toLowerCase();
  const preset = WORKSPACES[key];
  if (!preset) throw fail(`I know these workspaces: ${Object.keys(WORKSPACES).join(', ')}`);
  const opened = [];
  for (const app of preset.apps) {
    try {
      await tools.open_app({ name: app });
      opened.push(app);
    } catch { /* app not installed */ }
  }
  for (const url of preset.sites) {
    try {
      const child = WIN
        ? cp.spawn('cmd', ['/c', 'start', '', url], { windowsHide: true, detached: true, stdio: 'ignore' })
        : cp.spawn(MAC ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' });
      child.on('error', () => {});
      child.unref();
      opened.push(url);
    } catch { /* browser missing */ }
  }
  return { mode: key, label: preset.label, opened };
};

/* ───────────────────── entry point ───────────────────── */

async function invoke(tool, args = {}) {
  const fn = tools[String(tool || '')];
  if (!fn) throw fail(`Unknown tool: ${tool}`);
  const safeArgs = args && typeof args === 'object' ? args : {};
  return fn(safeArgs);
}

module.exports = { invoke, news, tools: Object.keys(tools), roots: ROOTS, localRoot, installDir, LOCAL_PORT };
