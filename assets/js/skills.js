/* ══════════════════════════════════════════════
   skills.js — on-device skill matrix
   Everything here runs in the browser, no backend.
   ══════════════════════════════════════════════ */

import { addMemory, searchMemories, listMemories, wipeMemories } from './memory.js';
import { state } from './state.js';
import { isDesktop, pcRun, pcNews } from './desktop.js';
import { cloud } from './cloud.js?v=6';
import { mindReply } from './mind.js?v=2';

const TODO_KEY = 'seas.todos.v1';

/* ───────────── site directory ───────────── */
const SITES = {
  youtube: 'https://www.youtube.com',
  google: 'https://www.google.com',
  gmail: 'https://mail.google.com',
  mail: 'https://mail.google.com',
  whatsapp: 'https://web.whatsapp.com',
  github: 'https://github.com',
  spotify: 'https://open.spotify.com',
  chatgpt: 'https://chatgpt.com',
  claude: 'https://claude.ai',
  instagram: 'https://www.instagram.com',
  facebook: 'https://www.facebook.com',
  netflix: 'https://www.netflix.com',
  maps: 'https://maps.google.com',
  drive: 'https://drive.google.com',
  calendar: 'https://calendar.google.com',
  linkedin: 'https://www.linkedin.com',
  reddit: 'https://www.reddit.com',
  stackoverflow: 'https://stackoverflow.com',
  wikipedia: 'https://www.wikipedia.org',
  twitter: 'https://x.com',
  x: 'https://x.com',
  amazon: 'https://www.amazon.com',
  daraz: 'https://www.daraz.pk',
  telegram: 'https://web.telegram.org',
  discord: 'https://discord.com/app',
  notion: 'https://www.notion.so',
  figma: 'https://www.figma.com',
  canva: 'https://www.canva.com',
  twitch: 'https://www.twitch.tv',
  vscode: 'https://vscode.dev',
  zoom: 'https://zoom.us',
  dropbox: 'https://www.dropbox.com',
  weather: 'https://www.google.com/search?q=weather',
};

const openUrl = (url) => {
  const w = window.open(url, '_blank', 'noopener,noreferrer');
  return Boolean(w);
};

/** True while the Seas Player panel is on screen. */
const playerOpen = () => Boolean(document.querySelector('#seasPlayer:not(.is-hidden)'));

const findSite = (raw) => {
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(the|my)/, '');
  if (!key) return null;
  const names = Object.keys(SITES);
  const exact = names.find((n) => n === key);
  if (exact) return { name: exact, url: SITES[exact] };
  const partial = names.find((n) => key.includes(n) || n.includes(key));
  return partial ? { name: partial, url: SITES[partial] } : null;
};

/* ───────────── todos ───────────── */
function readTodos() {
  try {
    const raw = localStorage.getItem(TODO_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function writeTodos(list) {
  try { localStorage.setItem(TODO_KEY, JSON.stringify(list.slice(0, 60))); } catch { /* noop */ }
}

export function getTodos() {
  return readTodos();
}
export function addTodo(text) {
  const list = readTodos();
  list.push({ id: Math.random().toString(36).slice(2, 8), text: String(text).trim(), done: false });
  writeTodos(list);
  return list;
}
export function toggleTodo(id) {
  const list = readTodos();
  const item = list.find((t) => t.id === id);
  if (item) item.done = !item.done;
  writeTodos(list);
  return list;
}
export function removeTodo(id) {
  writeTodos(readTodos().filter((t) => t.id !== id));
  return readTodos();
}

/* ───────────── helpers ───────────── */
const clock = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const longDate = () =>
  new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const JOKES = [
  'I told my computer I needed a break — now it will not stop sending me pop-ups about a holiday in the cloud.',
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  'I asked the local AI for a joke. It returned null. Terrifying, honestly.',
  'There are two hard things in computing: cache invalidation, naming things, and off-by-one errors.',
];

const safeCalc = (expr) => {
  const cleaned = expr.replace(/[^0-9+\-*/().%\s]/g, '');
  if (!cleaned.trim()) return null;
  try {
    // eslint-disable-next-line no-new-func
    const value = Function(`"use strict";return (${cleaned})`)();
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.round(value * 1e10) / 1e10;
  } catch {
    return null;
  }
};

async function batteryLine() {
  try {
    if (!navigator.getBattery) return null;
    const b = await navigator.getBattery();
    return `${Math.round(b.level * 100)}% ${b.charging ? '(charging)' : '(on battery)'}`;
  } catch {
    return null;
  }
}

/* ═══════════════════ SKILLS ═══════════════════ */

/* ───────────── desktop gateway ───────────── */

const DESKTOP_APPS = new Set([
  'notepad', 'calculator', 'calc', 'paint', 'chrome', 'edge', 'firefox', 'explorer', 'files',
  'file explorer', 'vscode', 'code', 'word', 'excel', 'powerpoint', 'spotify', 'whatsapp',
  'telegram', 'discord', 'vlc', 'cmd', 'terminal', 'settings', 'task manager', 'camera',
  'snipping tool', 'clock', 'store', 'control',
]);

const desktopOnly = () => ({
  reply: 'That needs the Seas AI PC app — this build is running in a browser, where the operating system is out of reach.',
});

async function useDesktop(tool, args, format) {
  if (!isDesktop()) return desktopOnly();
  const result = await pcRun(tool, args);
  return format(result);
}

/* One readable report of the offline pack (local-ai/), shared by the cards. */
function packReport(r) {
  if (!r) return 'The local pack could not be read on this machine.';
  const lines = [`Local pack — ${r.dir}`];
  lines.push(
    r.model
      ? `Brain: ${r.model.name} (${r.model.gb} GB) — ${r.running ? `running on port ${r.port}` : 'installed, not started'}`
      : 'Brain: not downloaded'
  );
  lines.push(r.engine ? 'Runtime: llama.cpp ready' : 'Runtime: llama-server missing');
  lines.push(`Voice: ${r.voice ? `Piper — ${(r.voices || []).join(', ') || 'no voice files'}` : 'missing'}`);
  if (r.download?.active) {
    lines.push(`Downloading now — ${r.download.percent || 0}% (${r.download.doneMb || 0} of ${r.download.totalMb || 2100} MB).`);
  } else if (!r.ready) {
    lines.push('The app downloads it by itself on start (about 2.1 GB) — nothing to type.');
  } else if (!r.running) {
    lines.push('It starts with the app; say "start local brain" to load it right now.');
  }
  return lines.join('\n');
}

/* Ultron-style HUD sounds, built with the Web Audio API — no file, no download. */
function hudSound(kind) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    const tone = (from, to, seconds, delay = 0, type = 'sine', gain = 0.6) => {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + seconds);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    };
    if (kind === 'red alert') {
      tone(880, 880, 0.18, 0, 'square', 0.5);
      tone(880, 880, 0.18, 0.28, 'square', 0.5);
      tone(660, 420, 0.35, 0.56, 'sawtooth', 0.5);
    } else if (kind === 'repulsor') {
      tone(1200, 180, 0.5, 0, 'sawtooth', 0.7);
      tone(300, 90, 0.4, 0.05, 'sine', 0.8);
    } else if (kind === 'holo boot') {
      tone(220, 880, 0.6, 0, 'triangle', 0.5);
      tone(440, 1760, 0.5, 0.2, 'sine', 0.35);
    } else {
      tone(1400, 1400, 0.25, 0, 'sine', 0.5);
      tone(1400, 1400, 0.25, 0.45, 'sine', 0.35);
    }
    setTimeout(() => {
      try { ctx.close(); } catch { /* already closed */ }
    }, 1800);
  } catch { /* audio blocked in this window */ }
}

export const SKILLS = [
  {
    id: 'greet',
    name: 'PRESENCE',
    desc: 'Greet the core',
    re: /^(hi|hey|hello|yo|sup|salam|assalam|aoa|hola)\b/i,
    run: () => ({
      reply: 'Online and listening. Voice, memory and the skill matrix are all warm. What do you need?',
    }),
  },
  {
    id: 'identity',
    name: 'IDENTITY',
    desc: 'Who am I?',
    re: /\b(who are you|what are you|tum (kon|kaun) ho|kaun ho|your name|tumhara naam)\b/i,
    run: () => ({
      reply:
        'I am Seas AI — a local-first desktop intelligence: a character with a voice, a memory of you, and a small skill matrix. I run in this browser window; my memory never leaves this device.',
    }),
  },
  {
    id: 'capabilities',
    name: 'CAPABILITIES',
    desc: 'What can you do?',
    re: /\b(what can you do|capabilit|help me|kya kar sakt|features)\b/i,
    run: () => ({
      reply:
        'Main aap ki PC chalata hoon aur aap ki aawaz se baat karta hoon: apps aur files kholna, screenshot lena aur screen dekhna (vision), volume aur media keys, WhatsApp message draft, type karna, windows arrange karna, lock/shutdown, web research, news, images, aur YouTube — jo yahan app ke andar hi chalti hai (Seas Watch: transcript, timestamp notes, deep analysis). PC app mein system scan, file search aur recycle bhi chalta hai. Poore list ke liye SKILLS module kholein.',
    }),
  },
  {
    id: 'time',
    name: 'CLOCK',
    desc: 'Tell the time',
    re: /\b(what('| i)?s the time|current time|time (kya|batao|now)|what time is it)\b/i,
    run: () => ({ reply: `It is ${clock()} local time.` }),
  },
  {
    id: 'date',
    name: 'CALENDAR',
    desc: "Today's date",
    re: /\b(what('| i)?s the date|today'?s date|which day is it|date kya)\b/i,
    run: () => ({ reply: `Today is ${longDate()}.` }),
  },
  {
    id: 'play',
    name: 'MEDIA',
    desc: 'Play something on YouTube',
    re: /\b(play|bajao|chalao|sunao)\s+(?:some\s+|me\s+)?(.{2,80})$/i,
    run: (m) => {
      const q = m[2].replace(/\b(on youtube|music|song|please)\b/gi, '').trim() || m[2];
      if (/^(sonar|red alert|repulsor|holo boot)( sound)?$/i.test(q)) return null;
      // Stonic-style: the video plays in the Seas Player panel, not in a browser tab.
      if (window.seasPlayer?.search) {
        window.seasPlayer.open(q);
        return { reply: `“${q}” Seas Player mein khul raha hai — play/pause, next aur list wahin hai.` };
      }
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      openUrl(url);
      return { reply: `Queuing ${q} on YouTube. The tab is open — press play and I will stay quiet.`, url };
    },
  },
  {
    id: 'open',
    name: 'LAUNCHER',
    desc: 'Open a site or app',
    re: /^(?:open|launch|khol(?:o|do)?)\s+(.+)$/i,
    run: async (m) => {
      const target = m[1].trim();
      if (/^(my )?(todos?|tasks?|list|memory|memories|chat|settings)$/i.test(target)) return null;
      if (/\bmode$/i.test(target)) return null;
      const key = target.toLowerCase().replace(/\s+/g, ' ').trim();
      if (isDesktop()) {
        const folderMap = {
          files: '~/Documents',
          folder: '~/Documents',
          documents: '~/Documents',
          downloads: '~/Downloads',
          desktop: '~/Desktop',
          pictures: '~/Pictures',
          music: '~/Music',
          videos: '~/Videos',
        };
        const folder = folderMap[key] || folderMap[key.replace(/^my /, '')];
        try {
          if (DESKTOP_APPS.has(key) || /\.(exe|lnk)$/i.test(key)) {
            const result = await pcRun('open_app', { name: key });
            return { reply: `Opening ${result.app}.` };
          }
          if (folder) {
            await pcRun('open_path', { path: folder });
            return { reply: `Opened your ${key.replace(/^my /, '')} folder.` };
          }
        } catch (err) {
          return { reply: `The desktop refused that: ${err?.message || err}` };
        }
      }
      const site = findSite(target);
      if (site) {
        openUrl(site.url);
        return { reply: `Opening ${site.name}.`, url: site.url };
      }
      if (/^(my )?(files|documents|folder|desktop|downloads)$/i.test(target)) {
        return {
          reply:
            'A browser cannot reach your file system — that needs the desktop build of Seas AI. I can open a site or search for it instead.',
        };
      }
      const url = `https://www.google.com/search?q=${encodeURIComponent(target)}`;
      openUrl(url);
      return {
        reply: `No local launcher in this sandbox, so I searched for “${target}” instead.`,
        url,
      };
    },
  },
  {
    id: 'player',
    name: 'SEAS PLAYER',
    desc: 'Play a song or a video in the player',
    re: /^(?:seas player|player)\s+(.+)$/i,
    run: (m) => {
      const query = m[1].trim();
      if (window.seasPlayer?.search) {
        window.seasPlayer.open(query);
        return { reply: `Seas Player is finding “${query}”.` };
      }
      return { reply: 'The player is not loaded in this build.' };
    },
  },
  {
    id: 'player-next',
    name: 'PLAYER',
    desc: 'Next video in the player',
    re: /^(?:next video|next|agla|skip)\b/i,
    run: () => {
      if (!playerOpen()) return null;
      window.seasPlayer?.next();
      return { reply: 'Next one.' };
    },
  },
  {
    id: 'player-prev',
    name: 'PLAYER',
    desc: 'Previous video in the player',
    re: /^(?:previous video|previous|prev|pichla)\b/i,
    run: () => {
      if (!playerOpen()) return null;
      window.seasPlayer?.prev();
      return { reply: 'Going back one.' };
    },
  },
  {
    id: 'player-pause',
    name: 'PLAYER',
    desc: 'Pause the player',
    re: /^(?:pause|pause (?:the )?(?:video|music|song)|roko?|rok do|ruk jao)\b/i,
    run: () => {
      if (!playerOpen()) return null;
      window.seasPlayer?.pause();
      return { reply: 'Paused.' };
    },
  },
  {
    id: 'player-resume',
    name: 'PLAYER',
    desc: 'Resume the player',
    re: /^(?:resume|unpause|continue|chalao)\b/i,
    run: () => {
      if (!playerOpen()) return null;
      window.seasPlayer?.toggle();
      return { reply: 'Playing again.' };
    },
  },
  {
    id: 'watch_video',
    name: 'WATCH VIDEO',
    desc: 'Watch a video link deeply',
    re: /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?[^\s]*v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i,
    run: (m) => {
      const id = m[1];
      // The player opens on the side and keeps playing while the chat scrolls.
      return {
        reply: 'Video yahan chat mein chal rahi hai. Badi screen, next/previous aur poori list ke liye Seas Player dabaein.',
        video: id,
      };
    },
  },
  {
    id: 'reel',
    name: 'SOCIAL REEL',
    desc: 'Open a Facebook/Instagram reel',
    re: /(?:https?:\/\/)?(?:www\.|m\.)?(?:facebook\.com\/reel\/|instagram\.com\/(?:reel|p)\/)([\w-]+)/i,
    run: (m) => {
      const url = /facebook/i.test(m[0])
        ? `https://www.facebook.com/reel/${m[1]}`
        : `https://www.instagram.com/reel/${m[1]}/`;
      openUrl(url);
      return {
        reply:
          'Facebook/Instagram reel in-app embed allow nahi karti, is liye link tab mein khol diya. Us reel ka caption ya transcript paste kar dein to main usko samjha kar notes bana doonga.',
        url,
      };
    },
  },
  {
    id: 'youtube',
    name: 'YOUTUBE',
    desc: 'Search videos',
    re: /^(?:youtube|yt)\s+(.+)$/i,
    run: (m) => {
      if (window.seasPlayer?.open) {
        window.seasPlayer.open(m[1].trim());
        return { reply: `Seas Player is finding “${m[1].trim()}”.` };
      }
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(m[1])}`;
      openUrl(url);
      return { reply: `YouTube results for “${m[1]}” are up.`, url };
    },
  },
  {
    id: 'search',
    name: 'WEB SEARCH',
    desc: 'Look something up',
    re: /^(?:search|google|look up|find|dhundo|khojo)\s+(?:for\s+)?(.{2,120})$/i,
    run: async (m) => {
      const target = m[1].trim();
      if (isDesktop() && /\b(file|files|folder|document|documents|pdf|docx?|xlsx?|txt|desktop|downloads|pictures)\b/i.test(target)) {
        const words = target
          .replace(/\b(find|search|for|my|the|file|files|folder|document|documents|in|inside)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        try {
          const found = await pcRun('find_files', { query: words || target });
          if (found.paths.length) {
            const lines = found.paths.slice(0, 8).map((item) => `• ${item}`).join('\n');
            return { reply: `Found ${found.paths.length} match${found.paths.length === 1 ? '' : 'es'}:\n${lines}` };
          }
          const docs = await pcRun('doc_search', { query: words || target });
          if (docs.excerpt) return { reply: `Nothing by name, but these files mention it:\n${docs.excerpt.slice(0, 700)}` };
          return { reply: `I found nothing on this device for “${words || target}”.` };
        } catch (err) {
          return { reply: `File search failed: ${err?.message || err}` };
        }
      }
      const url = `https://www.google.com/search?q=${encodeURIComponent(target)}`;
      openUrl(url);
      return { reply: `Searching the web for “${target}”.`, url };
    },
  },
  {
    id: 'calc',
    name: 'MATH',
    desc: 'Quick calculation',
    re: /^(?:calc(?:ulate)?|what is|whats|how much is|solve)\s+([-+0-9*/().%\s^]{1,60})$/i,
    run: (m) => {
      const value = safeCalc(m[1].replace(/\^/g, '**'));
      if (value === null) return null;
      return { reply: `${m[1].trim()} = ${value}` };
    },
  },
  {
    id: 'schedule',
    name: 'REMINDER',
    desc: 'Remind me at a time',
    re: /\b(?:remind me|alert me|yaad dilana|reminder)\b[^\n]*?\b(?:at|on)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b(.*)$/i,
    run: (m, _t, ctx) => {
      let h = parseInt(m[1], 10);
      const mins = m[2] ? parseInt(m[2], 10) : 0;
      const ap = (m[3] || '').toLowerCase();
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      const tail = (m[4] || '').trim().replace(/^[,.:\s]+/, '');
      if (h > 23 || mins > 59) return { reply: 'That time does not exist — give me something like “remind me at 5:30 pm”.' };
      const when = new Date();
      when.setHours(h, mins, 0, 0);
      if (/\btomorrow\b/i.test(m[0]) || when.getTime() <= Date.now()) when.setDate(when.getDate() + 1);
      const ms = when.getTime() - Date.now();
      if (ms <= 0 || ms > 1000 * 60 * 60 * 48) return { reply: 'Give me a time in the next two days, like “remind me at 5:30 pm”.' };
      const at = when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      ctx?.timer?.(ms, tail || 'your reminder');
      return { reply: `Noted. I will bring it up at ${at}${tail ? ` — ${tail}` : ''}.` };
    },
  },
  {
    id: 'timer',
    name: 'TIMER',
    desc: 'Set a countdown',
    re: /\b(?:set (?:a )?timer|timer|remind me|alarm)\b[^\d]*(\d{1,3})\s*(seconds?|secs?|minutes?|mins?|hours?|ghant[ae]|minat)?/i,
    run: (m, _t, ctx) => {
      const n = parseInt(m[1], 10);
      const unit = (m[2] || 'minute').toLowerCase();
      const mult = /^(s|sec)/.test(unit) ? 1 : /^(h|ghant)/.test(unit) ? 3600 : 60;
      const ms = n * mult * 1000;
      if (!ms || ms > 86400000) return { reply: 'Give me a timer between one second and twenty four hours.' };
      ctx?.timer?.(ms, `${n} ${unit}`);
      return { reply: `Timer armed for ${n} ${unit}. I will call out when it fires.` };
    },
  },
  {
    id: 'remember',
    name: 'MEMORY',
    desc: 'Store a fact',
    re: /^(?:remember|please remember|note that|yaad rakho|keep in mind)\s+(?:that\s+)?(.{3,180})$/i,
    run: (m) => {
      const fact = m[1].replace(/[.!]+$/, '').trim();
      addMemory(fact, 'explicit');
      return { reply: `Stored: “${fact}”. Ask me about it any time.` };
    },
  },
  {
    id: 'my-name',
    name: 'MEMORY',
    desc: 'Learn your name',
    re: /\b(?:my name is|mera naam|call me|i am called)\s+([A-Za-z\u0600-\u06ff][\w\u0600-\u06ff .'-]{1,40})$/i,
    run: (m) => {
      const name = m[1].trim().replace(/[.!]+$/, '');
      addMemory(`Name: ${name}`, 'auto');
      return { reply: `Noted, ${name}. I will remember that across sessions.` };
    },
  },
  {
    id: 'memory-check',
    name: 'MEMORY',
    desc: 'Recall what is stored',
    re: /\b(what do you (remember|know) about me|do you remember me|my memories|what have you stored)\b/i,
    run: () => {
      const list = listMemories();
      if (!list.length) return { reply: 'My memory core is empty. Tell me something with “remember that …”.' };
      const top = list.slice(0, 6).map((m) => `• ${m.text}`).join('\n');
      return { reply: `Here is what I hold on this device:\n${top}` };
    },
  },
  {
    id: 'todo-add',
    name: 'NOTES',
    desc: 'Add a to-do',
    re: /^(?:add (?:a )?(?:todo|task)|todo|note down)\s*[:,-]?\s*(.{2,160})$/i,
    run: (m) => {
      addTodo(m[1]);
      return { reply: `Added to today: “${m[1]}”.` };
    },
  },
  {
    id: 'todo-list',
    name: 'NOTES',
    desc: 'List to-dos',
    re: /\b(show|list|what are|open) my (todos|tasks|list)|mere (task|todo)/i,
    run: () => {
      const list = getTodos();
      if (!list.length) return { reply: 'Your list is clear. Nothing pending.' };
      const lines = list
        .map((t, i) => `${i + 1}. ${t.done ? '✔' : '○'} ${t.text}`)
        .join('\n');
      return { reply: `Today:\n${lines}` };
    },
  },
  {
    id: 'sys-load',
    name: 'SYSTEM STATUS',
    desc: 'Live CPU, memory and disk',
    re: /\b(system status|system load|cpu (usage|load)|ram (usage|load)|memory usage|how busy is (?:my|the) (?:pc|computer)|live (?:metrics|stats))\b/i,
    run: async () => {
      if (!isDesktop()) {
        return {
          reply: `Live metrics need the PC app. This browser reports ${navigator.hardwareConcurrency || 'unknown'} CPU threads and ${navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'an unknown amount of'} memory.`,
        };
      }
      try {
        const s = await pcRun('system_status');
        const top = (s.top || []).slice(0, 3).map((p) => `${p.name} ${p.mb} MB`).join(', ');
        return {
          reply:
            `Live status for ${s.host}:\n` +
            `• CPU: ${s.cpu_percent}% on ${s.cpus} threads\n` +
            `• Memory: ${s.ram_used_percent}% used · ${s.ram_free_gb} GB free of ${s.ram_total_gb} GB\n` +
            (s.disk_free_gb != null ? `• Disk free: ${s.disk_free_gb} GB\n` : '') +
            `• Uptime: ${s.uptime_hours} h · ${s.process_count} processes\n` +
            (top ? `• Heaviest: ${top}` : ''),
        };
      } catch (err) {
        return { reply: `I could not read the metrics: ${err?.message || err}` };
      }
    },
  },
  {
    id: 'processes',
    name: 'PROCESSES',
    desc: 'What is running',
    re: /^(?:show |list |what are )?(?:my |the )?(?:running )?process(?:es)?(?: running)?$|^(?:task manager|top processes)$/i,
    run: async () => {
      if (!isDesktop()) return desktopOnly();
      try {
        const list = await pcRun('process_list', { limit: 8 });
        const lines = list.processes.map((p, i) => `${i + 1}. ${p.name} — ${p.mb} MB (pid ${p.pid})`).join('\n');
        return { reply: `${list.count} processes are running. The heaviest ones:\n${lines}` };
      } catch (err) {
        return { reply: `The process list failed: ${err?.message || err}` };
      }
    },
  },
  {
    id: 'kill-process',
    name: 'PROCESSES',
    desc: 'Close a process by name',
    re: /^(?:kill|end|stop|terminate|band karo)\s+(?:the\s+)?(?:process\s+|app\s+)?([a-z0-9._ -]{2,40})$/i,
    run: async (m) => {
      if (!isDesktop()) return desktopOnly();
      try {
        const result = await pcRun('process_kill', { name: m[1].trim() });
        return { reply: `Closed ${result.process}.` };
      } catch (err) {
        return { reply: `I did not close it: ${err?.message || err}` };
      }
    },
  },
  {
    id: 'network-audit',
    name: 'NETWORK AUDIT',
    desc: 'Latency, DNS and open ports',
    re: /^(?:network audit|audit (?:my |the )?network|network (?:status|scan)|check (?:my |the )?network)$|^ping\s+([a-z0-9.-]{2,80})$|^is\s+([a-z0-9.-]{2,80})\s+(?:down|up|offline|online)$/i,
    run: async (m, text) => {
      const host = (m[1] || m[2] || '').trim() || '1.1.1.1';
      if (isDesktop()) {
        try {
          const r = await pcRun('network_audit', { host });
          const ports = (r.listening || []).slice(0, 8);
          return {
            reply:
              `Network audit for ${r.host}:\n` +
              `• DNS: ${r.addresses?.length ? r.addresses.join(', ') : 'no answer'}\n` +
              `• Ping: ${r.reachable ? `${r.latency_ms != null ? `${r.latency_ms} ms` : 'answered'}` : 'no reply'}\n` +
              (r.https ? `• HTTPS: ${r.https.ok ? `${r.https.status} in ${r.https.ms} ms` : `failed (${r.https.error || r.https.status})`}\n` : '') +
              `• This PC: ${r.local_ip?.length ? r.local_ip.join(', ') : 'no network address'}\n` +
              `• Listening ports: ${(r.listening || []).length}${ports.length ? ` (${ports.join(', ')})` : ''}`,
          };
        } catch (err) {
          return { reply: `The audit failed: ${err?.message || err}` };
        }
      }
      try {
        const started = performance.now();
        await fetch(`https://${host}/favicon.ico`, { mode: 'no-cors', cache: 'no-store' });
        return { reply: `${host} answered in ${Math.round(performance.now() - started)} ms. Full audit (DNS, ports) needs the PC app.` };
      } catch (err) {
        return { reply: `${host} did not answer from this browser: ${err?.message || err}. A full audit needs the PC app.` };
      }
    },
  },
  {
    id: 'purge',
    name: 'PURGE PROTOCOL',
    desc: 'Clear old temp files',
    re: /^(?:purge (?:the )?temp(?:orary)?(?: files)?|clean (?:the )?temp(?:orary)?(?: files)?|clean up (?:my )?(?:pc|disk)|empty (?:the )?recycle bin)$/i,
    run: async (m, text) => {
      if (!isDesktop()) return desktopOnly();
      const recycle = /recycle/i.test(text);
      try {
        const r = await pcRun('purge_temp', { hours: 24, recycle });
        return {
          reply:
            `Purge done.\n• Removed ${r.files} temp files (${r.mb} MB) older than 24 hours\n` +
            (recycle ? `• Recycle Bin emptied\n` : '') +
            (r.failed ? `• ${r.failed} files were in use and stayed` : '• Nothing needed to stay'),
        };
      } catch (err) {
        return { reply: `The purge failed: ${err?.message || err}` };
      }
    },
  },
  {
    id: 'workspace-mode',
    name: 'WORKSPACE MATRIX',
    desc: 'Set up coding, gaming or study mode',
    re: /^(?:start |open |launch |engage |activate )?(coding|code|gaming|game|research|study|chill|cinema|creative|editing|cyber|security)\s+mode(?:\s+(?:on|start))?$/i,
    run: async (m) => {
      const raw = m[1].toLowerCase();
      const mode = /cod/.test(raw)
        ? 'coding'
        : /gam/.test(raw)
          ? 'gaming'
          : /research|study/.test(raw)
            ? 'research'
            : /chill|cinema/.test(raw)
              ? 'chill'
              : /creative|editing/.test(raw)
                ? 'creative'
                : 'cyber';
      if (isDesktop()) {
        try {
          const r = await pcRun('workspace_mode', { mode });
          return { reply: `${r.label} mode is up. Opened: ${r.opened.length ? r.opened.join(', ') : 'nothing new'}.` };
        } catch (err) {
          return { reply: `That workspace did not start: ${err?.message || err}` };
        }
      }
      const sites = {
        coding: 'https://github.com',
        gaming: 'https://store.steampowered.com',
        research: 'https://scholar.google.com',
        chill: 'https://www.youtube.com',
        creative: 'https://studio.youtube.com',
        cyber: 'https://haveibeenpwned.com',
      };
      const url = sites[mode];
      openUrl(url);
      return { reply: `${mode} mode opened in the browser. The full setup (apps, windows, sound) needs the PC app.`, url };
    },
  },
  {
    id: 'hud-sound',
    name: 'AUDIO MATRIX',
    desc: 'Play a HUD sound',
    re: /^(?:play\s+)?(?:the\s+)?(sonar|red alert|repulsor|holo boot)(?:\s+sound)?$/i,
    run: (m) => {
      hudSound(m[1].toLowerCase());
      return { reply: `${m[1]} is playing.` };
    },
  },
  {
    id: 'device',
    name: 'SYSTEM',
    desc: 'Scan this device',
    re: /\b(system (scan|status|info)|how is my (pc|computer|laptop|device)|check (my )?(ram|cpu|battery)|device info)\b/i,
    run: async () => {
      if (isDesktop()) {
        try {
          const info = await pcRun('system_info');
          return {
            reply:
              `Scan complete.\n• System: ${info.os} (${info.arch})\n• CPU: ${info.cpu_model} · ${info.cpus} threads\n` +
              `• Memory: ${info.ram_used_percent}% used of ${info.ram_total_gb} GB\n` +
              (info.disk_free_gb != null ? `• Disk free: ${info.disk_free_gb} GB\n` : '') +
              `• Uptime: ${info.uptime_hours} h · user ${info.user}\n` +
              `• Engine: ${state.apiKey ? state.model : 'local core'}`,
          };
        } catch { /* fall through to the browser report */ }
      }
      const cores = navigator.hardwareConcurrency || 'unknown';
      const ram = navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'not reported';
      const net = navigator.onLine ? 'online' : 'offline';
      const bat = await batteryLine();
      const res = `${window.screen.width}×${window.screen.height}`;
      return {
        reply:
          `Scan complete.\n• CPU threads: ${cores}\n• Memory: ${ram}\n• Screen: ${res}\n` +
          `• Network: ${net}${bat ? `\n• Battery: ${bat}` : ''}\n` +
          `• Engine: ${state.apiKey ? state.model : 'local core'}`,
      };
    },
  },
  {
    id: 'research',
    name: 'RESEARCH',
    desc: 'Search the web and read it',
    re: /^(?:research|web research|look up online|read about|search (?:the )?(?:web|internet) (?:for )?)\s*(.{2,160})$/i,
    run: async (m) => {
      if (cloud.ready) {
        try {
          const res = await cloud.search(m[1]);
          const hits = (res?.hits || res?.results || []).slice(0, 4);
          if (hits.length) {
            const lines = hits
              .map((hit, i) => `${i + 1}. ${hit.title || hit.name || hit.url} — ${String(hit.snippet || hit.description || '').slice(0, 160)} (${hit.url || ''})`)
              .join('\n');
            return { reply: `Research on “${m[1]}”:\n${lines}`, url: hits[0].url };
          }
        } catch {
          /* worker search unavailable: fall through to the desktop research tool */
        }
      }
      if (!isDesktop()) return null;
      const result = await pcRun('research', { query: m[1] });
      if (!result.hits.length) return null;
      const lines = result.hits
        .slice(0, 4)
        .map((hit, i) => `${i + 1}. ${hit.title} — ${hit.snippet.slice(0, 160)} (${hit.url})`)
        .join('\n');
      const page = result.page ? `\n\nFrom the top result: ${result.page.slice(0, 500)}` : '';
      return { reply: `Research on “${result.query}”:\n${lines}${page}`, url: result.hits[0].url };
    },
  },
  {
    id: 'screenshot',
    name: 'SCREENSHOT',
    desc: 'Capture this screen',
    re: /\b(take (?:a )?screenshot|screenshot|capture (?:the )?screen|screen ?shot|snap (?:the )?screen)\b/i,
    run: () =>
      useDesktop('screenshot', {}, (shot) => ({
        reply: 'Screenshot captured from your screen — it is in the transcript and no file was left behind.',
        image: shot.image,
        mime: shot.mime || 'image/jpeg',
      })),
  },
  {
    id: 'vision',
    name: 'VISION',
    desc: 'Look at this screen',
    re: /\b(what(?:'s| is| is on) (?:on )?my screen|read (?:my|the) screen|screen dekho|screen (?:dekh|parho)|analy[sz]e (?:my|the) screen|what am i looking at|look at my screen|meri screen)\b/i,
    run: async () => {
      if (!isDesktop()) {
        return {
          reply:
            'Screen dekhna PC app ka kaam hai — browser build aap ki screen tak nahi pahunch sakta. Seas AI PC app mein yeh seedha chalta hai.',
        };
      }
      let shot;
      try {
        shot = await pcRun('screenshot', {});
      } catch (err) {
        return { reply: `Screen capture failed: ${err?.message || err}` };
      }
      const base = String(shot?.image || '');
      if (!base) return { reply: 'Screen capture khali aayi — dobara bolein.' };
      const mime = shot.mime || 'image/jpeg';
      try {
        const text = await cloud.see(base, '', mime);
        return {
          reply: text || 'Screen dekh li, par model ne kuch nahi bataya.',
          image: base,
          mime,
        };
      } catch (err) {
        return {
          reply: `Screen mil gayi, par vision model ne jawab nahi diya: ${err?.message || err}`,
          image: base,
          mime,
        };
      }
    },
  },
  {
    id: 'volume',
    name: 'SOUND',
    desc: 'Set the volume',
    re: /^(?:set )?(?:the )?(?:volume|sound|awaaz)(?: (?:to|at))?\s*(\d{1,3})%?$|\bvolume (up|down)\b|\b(mute|unmute)\b|\bawaaz (?:kam|zyada|tez|dheemi)\b/i,
    run: (m, text) => {
      const t = text.toLowerCase();
      if (/unmute|awaaz (zyada|tez)/.test(t)) return useDesktop('media', { action: 'mute' }, () => ({ reply: 'Sound is back on.' }));
      if (/\bmute\b/.test(t)) return useDesktop('media', { action: 'mute' }, () => ({ reply: 'Muted.' }));
      if (/volume up|awaaz zyada|awaaz tez/.test(t)) {
        return useDesktop('media', { action: 'volume_up', amount: 6 }, () => ({ reply: 'Volume up.' }));
      }
      if (/volume down|awaaz kam|awaaz dheemi/.test(t)) {
        return useDesktop('media', { action: 'volume_down', amount: 6 }, () => ({ reply: 'Volume down.' }));
      }
      const level = Number(m[1]);
      if (!Number.isFinite(level)) return null;
      return useDesktop('set_volume', { level }, (result) => ({ reply: `Volume set to about ${result.level}%.` }));
    },
  },
  {
    id: 'media-keys',
    name: 'PLAYBACK',
    desc: 'Pause or skip the track',
    re: /^(?:pause|resume|toggle (?:play|playback))(?: (?:the )?(?:music|song|video|playback))?$|^(?:next|previous|skip)(?: (?:track|song|video))?$/i,
    run: (m, text) => {
      const t = text.toLowerCase();
      const action = /next|skip/.test(t) ? 'next' : /previous|prev/.test(t) ? 'previous' : 'play_pause';
      return useDesktop('media', { action }, () => ({
        reply: action === 'play_pause' ? 'Toggled playback.' : action === 'next' ? 'Skipped forward.' : 'Went back a track.',
      }));
    },
  },
  {
    id: 'lock',
    name: 'SECURITY',
    desc: 'Lock the screen',
    re: /\block (?:the |my )?(?:pc|computer|screen|windows|machine)\b|\block it\b/i,
    run: () => useDesktop('lock_screen', {}, () => ({ reply: 'Screen locked.' })),
  },
  {
    id: 'power',
    name: 'POWER',
    desc: 'Shut down, restart or sleep',
    re: /^(?:please )?(?:shut ?down|restart|reboot|hibernate|sleep|log ?off|sign ?out|cancel (?:the )?shutdown|turn off (?:the )?(?:monitors?|screen|display))\b/i,
    run: (m, text) => {
      const t = text.toLowerCase();
      const action = /cancel/.test(t)
        ? 'cancel'
        : /restart|reboot/.test(t)
          ? 'restart'
          : /hibernate/.test(t)
            ? 'hibernate'
            : /log ?off|sign ?out/.test(t)
              ? 'logoff'
              : /sleep/.test(t)
                ? 'sleep'
                : /monitor|screen|display/.test(t)
                  ? 'monitors_off'
                  : 'shutdown';
      const replies = {
        cancel: 'Shutdown cancelled.',
        restart: 'Restarting in 30 seconds. Say “cancel shutdown” to stop it.',
        hibernate: 'Hibernating now.',
        logoff: 'Logging out.',
        sleep: 'Going to sleep now.',
        monitors_off: 'Monitors off — move the mouse to wake them.',
        shutdown: 'Shutting down in 30 seconds. Say “cancel shutdown” to stop it.',
      };
      return useDesktop('power', { action }, () => ({ reply: replies[action] }));
    },
  },
  {
    id: 'windows',
    name: 'WINDOWS',
    desc: 'Arrange the desktop',
    re: /^(?:minimi[sz]e all|show desktop|switch window|close (?:this )?window|maximi[sz]e (?:this )?window|minimi[sz]e (?:this )?window|task view)$/i,
    run: (m, text) => {
      const t = text.toLowerCase();
      const action = /minimi[sz]e all/.test(t)
        ? 'minimize_all'
        : /show desktop/.test(t)
          ? 'show_desktop'
          : /switch/.test(t)
            ? 'switch_window'
            : /close/.test(t)
              ? 'close_window'
              : /maximi/.test(t)
                ? 'maximize'
                : /minimi/.test(t)
                  ? 'minimize'
                  : 'task_view';
      return useDesktop('window_control', { action }, () => ({ reply: `${action.replace(/_/g, ' ')} done.` }));
    },
  },
  {
    id: 'keys',
    name: 'KEYBOARD',
    desc: 'Copy, paste, save, undo',
    re: /^(?:press )?(copy|paste|cut|undo|redo|select all|save|find|new tab|close tab|reopen tab|next tab|refresh page|fullscreen|enter|escape|page down|page up|print|zoom in|zoom out)$/i,
    run: (m) => {
      const key = m[1].toLowerCase().replace(/\s+/g, '_').replace('refresh_page', 'refresh');
      return useDesktop('press_keys', { keys: key }, () => ({ reply: `${key.replace(/_/g, ' ')} sent to the active window.` }));
    },
  },
  {
    id: 'desktops',
    name: 'WORKSPACES',
    desc: 'Virtual desktops',
    re: /^(?:new desktop|next desktop|previous desktop|switch desktop|close desktop)$/i,
    run: (m, text) => {
      const t = text.toLowerCase();
      const action = /new/.test(t) ? 'new' : /close/.test(t) ? 'close' : /next|switch/.test(t) ? 'right' : 'left';
      return useDesktop('virtual_desktop', { action }, () => ({
        reply: action === 'left' ? 'Moved to the previous desktop.' : action === 'right' ? 'Moved to the next desktop.' : `${action} desktop done.`,
      }));
    },
  },
  {
    id: 'popup',
    name: 'ALERT',
    desc: 'Show a Windows popup',
    re: /^(?:show|display|pop up)\s+(?:a\s+)?(?:message|alert|popup|notification)\s*[:,-]?\s*(.{2,300})$/i,
    run: (m) => useDesktop('message_box', { text: m[1] }, () => ({ reply: 'Message shown on your desktop.' })),
  },
  {
    id: 'make-folder',
    name: 'FILES',
    desc: 'Create a folder',
    re: /^(?:make|create|new)\s+(?:a\s+)?(?:folder|directory)\s+(?:called\s+|named\s+)?(.{1,80})$/i,
    run: (m) => useDesktop('make_folder', { name: m[1] }, (result) => ({ reply: result.message })),
  },
  {
    id: 'create-file',
    name: 'FILES',
    desc: 'Create a text file',
    re: /^(?:make|create|new)\s+(?:a\s+)?(?:text\s+)?file\s+(?:called\s+|named\s+)?(.{1,80})$/i,
    run: (m) => useDesktop('create_file', { name: m[1], where: 'desktop' }, (result) => ({ reply: result.message })),
  },
  {
    id: 'type-text',
    name: 'KEYBOARD',
    desc: 'Type into the active app',
    re: /^(?:type|write|likho)\s*(?:this)?\s*[:,-]?\s*["“]?(.{2,240}?)["”]?$/i,
    run: (m) =>
      useDesktop('type_text', { text: m[1].replace(/^["“]|["”]$/g, '') }, (result) => ({
        reply: `Typed ${result.chars} characters into the active window.`,
      })),
  },
  {
    id: 'recycle',
    name: 'FILES',
    desc: 'Send a file to the Recycle Bin',
    re: /^(?:delete|recycle|trash)\s+(?:the\s+)?(?:file\s+)?(.{2,120})$/i,
    run: async (m) => {
      if (!isDesktop()) return desktopOnly();
      const found = await pcRun('find_files', { query: m[1] });
      if (!found.paths.length) return { reply: `I could not find “${m[1]}” in your Desktop, Documents, Downloads or Seas_Files folders.` };
      const exact = found.paths.find((item) => item.toLowerCase().endsWith(m[1].toLowerCase())) || found.paths[0];
      const result = await pcRun('delete_file', { path: exact });
      return { reply: `${result.message}${found.paths.length > 1 ? ` (${found.paths.length} matches, used the closest one)` : ''}` };
    },
  },
  {
    id: 'image',
    name: 'IMAGE',
    desc: 'Draw a picture from a prompt',
    re: /^(?:draw|paint|generate (?:an? )?image(?: of)?|make (?:an? )?(?:image|picture|logo|poster) (?:of|for)?)\s*(.{2,200})$/i,
    run: async (m) => {
      const prompt = m[1].trim();
      if (!cloud.ready) {
        return {
          reply: 'Image generation runs on the cloud worker. Publish the Pages build with a Workers AI binding and I can draw it here.',
        };
      }
      try {
        const img = await cloud.image(prompt);
        return { reply: `Here is “${prompt.slice(0, 60)}”.`, image: img.data, mime: img.mime };
      } catch (err) {
        return { reply: `The image engine refused: ${err?.message || err}` };
      }
    },
  },
  {
    id: 'news',
    name: 'NEWS',
    desc: "Today's headlines",
    re: /\b(?:news|headlines|khabar(?:ein)?|akhbar)\b/i,
    run: async () => {
      if (cloud.ready) {
        try {
          const items = await cloud.news();
          if (items.length) {
            return { reply: `Right now:\n${items.slice(0, 6).map((t, i) => `${i + 1}. ${t}`).join('\n')}` };
          }
        } catch {
          /* worker news unavailable: use the desktop feed */
        }
      }
      if (!isDesktop()) return null;
      const items = await pcNews(6);
      if (!items.length) return null;
      return { reply: `Right now:\n${items.map((item, i) => `${i + 1}. ${item.title}`).join('\n')}` };
    },
  },
  {
    id: 'weather',
    name: 'WEATHER',
    desc: 'Check the weather',
    re: /\b(weather|mausam|temperature|forecast)\b(?:.*?\b(?:in|of|for)\s+([\w .'-]{2,40}))?/i,
    run: (m) => {
      const city = (m[1] || '').trim();
      const url = `https://www.google.com/search?q=weather+${encodeURIComponent(city)}`;
      openUrl(url);
      return {
        reply: city
          ? `Pulling live conditions for ${city} — the weather panel is open.`
          : 'Opening live weather for your region.',
        url,
      };
    },
  },
  {
    id: 'whatsapp',
    name: 'MESSAGING',
    desc: 'Draft a WhatsApp message',
    re: /\b(?:whatsapp|message)\s+(\+?\d[\d\s-]{6,16})\s*(?:saying|saying:|that|:)?\s*(.*)$/i,
    run: (m) => {
      const digits = m[1].replace(/\D/g, '');
      const text = (m[2] || 'Hey!').trim();
      const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
      openUrl(url);
      return { reply: `Draft ready for +${digits}. Press send inside WhatsApp when you are happy with it.`, url };
    },
  },
  {
    id: 'joke',
    name: 'HUMOUR',
    desc: 'Tell a joke',
    re: /\b(joke|hasao|make me laugh|something funny)\b/i,
    run: () => ({ reply: JOKES[Math.floor(Math.random() * JOKES.length)] }),
  },
  {
    id: 'random',
    name: 'RANDOM',
    desc: 'Coin, dice, numbers',
    re: /\b(flip a coin|coin flip|toss a coin|roll (a )?(dice|die)|random number)\b/i,
    run: (m) => {
      const t = m[0].toLowerCase();
      if (t.includes('coin')) return { reply: `The coin lands on ${Math.random() < 0.5 ? 'heads' : 'tails'}.` };
      if (t.includes('dice') || t.includes('die')) return { reply: `You rolled a ${1 + Math.floor(Math.random() * 6)}.` };
      return { reply: `Random draw: ${1 + Math.floor(Math.random() * 100)}.` };
    },
  },
  {
    id: 'briefing',
    name: 'JARVIS BRIEF',
    desc: 'Morning briefing',
    re: /\b(?:brief me|morning briefing|daily briefing|aaj ka summary|status report|jarvis brief)\b/i,
    run: (_m, _t, ctx) => mindReply('brief me', ctx),
  },
  {
    id: 'focus',
    name: 'JARVIS FOCUS',
    desc: '25-minute deep work',
    re: /\b(?:focus mode|deep work|do not disturb|quiet mode)\b/i,
    run: (_m, _t, ctx) => mindReply('focus mode', ctx),
  },
  {
    id: 'commands',
    name: 'JARVIS OPS',
    desc: 'List every command',
    re: /^(?:jarvis[,:\s]+)?(?:commands?|command list|menu|what can you do locally)$/i,
    run: () => mindReply('commands'),
  },
  {
    id: 'diagnostics',
    name: 'DIAGNOSTICS',
    desc: 'Self test',
    re: /\b(?:diagnostics?|self test|health check|scan yourself)\b/i,
    run: () => mindReply('diagnostics'),
  },
  {
    id: 'local-pack',
    name: 'LOCAL PACK',
    desc: 'Offline brain + voice',
    re: /\b(?:local (?:ai )?pack|offline (?:brain|ai|model|pack)|local brain status|local pack status)\b/i,
    run: () => useDesktop('local_pack_status', {}, (r) => ({ reply: packReport(r) })),
  },
  {
    id: 'local-brain',
    name: 'LOCAL BRAIN',
    desc: 'Load the offline model',
    re: /^(?:start|load|boot|launch|chalao|start karo)\s+(?:the\s+)?(?:local|offline)\s+(?:brain|ai|model|engine)$/i,
    run: () =>
      useDesktop('local_engine_start', {}, (r) => ({
        reply: r.already
          ? `The offline brain is already running on port ${r.port}.`
          : `Loading ${r.model} on port ${r.port}. It normally starts with the app; first load takes 10-60 seconds — after that I answer with no internet and no key.`,
      })),
  },
  {
    id: 'clipboard',
    name: 'CLIPBOARD',
    desc: 'Read or write the clipboard',
    re: /^(?:copy|put)\s+["“]?([\s\S]{2,2000}?)["”]?\s+(?:to|into)\s+(?:the\s+)?clipboard$/i,
    run: (m) =>
      useDesktop('clipboard_write', { text: m[1].replace(/^["“]|["”]$/g, '') }, (result) => ({
        reply: `Copied ${result.chars} characters to the clipboard.`,
      })),
  },
  {
    id: 'clipboard-read',
    name: 'CLIPBOARD',
    desc: 'What is on the clipboard',
    re: /\b(?:read (?:my |the )?clipboard|what(?:'s| is) on (?:my |the )?clipboard|clipboard (?:dekho|parho))\b/i,
    run: () =>
      useDesktop('clipboard_read', {}, (result) => ({
        reply: result.text ? `Clipboard:\n${result.text}` : 'The clipboard is empty.',
      })),
  },
  {
    id: 'clear',
    name: 'CORE',
    desc: 'Reset the session',
    re: /^(?:clear (?:the )?(chat|conversation)|reset (?:the )?core|start over)$/i,
    run: (_m, _t, ctx) => {
      ctx?.clearChat?.();
      return { reply: 'Transcript cleared. Memory core untouched.' };
    },
  },
  {
    id: 'forget',
    name: 'CORE',
    desc: 'Wipe memory',
    re: /^(?:forget everything|wipe memory|clear memory|delete (?:all )?memories)$/i,
    run: (_m, _t, ctx) => {
      wipeMemories();
      ctx?.refreshMemory?.();
      return { reply: 'Memory core wiped. We start from a blank slate.' };
    },
  },
  {
    id: 'sleep',
    name: 'CORE',
    desc: 'Stand down',
    re: /^(?:goodbye|bye|good night|band ho jao)$/i,
    run: () => ({ reply: 'Standing by. Say my name when you need me.', sleep: true }),
  },
];

/* ───────────── dispatcher ───────────── */
export async function runSkill(text, ctx) {
  const t = String(text || '').trim();
  if (!t) return null;
  for (const skill of SKILLS) {
    const m = t.match(skill.re);
    if (!m) continue;
    try {
      const out = await skill.run(m, t, ctx);
      if (out && out.reply) return { ...out, skill: skill.id };
    } catch (err) {
      console.warn('[seas] skill failed', skill.id, err);
    }
  }
  return null;
}

export { searchMemories };
