/* ══════════════════════════════════════════════
   mind.js — built-in offline mind (no key, no server)
   Deterministic reasoning that always works:
   maths, unit conversion, dates/time zones, text
   tools, device diagnostics, briefing, focus mode
   and the Jarvis command surface.
   ══════════════════════════════════════════════ */

import { isDesktop, pcRun } from './desktop.js';
import { listMemories } from './memory.js';

const TODO_KEY = 'seas.todos.v1';

function readTodos() {
  try {
    const raw = localStorage.getItem(TODO_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const clock = (date = new Date()) =>
  date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const longDate = (date = new Date()) =>
  date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const round = (n, places = 2) => {
  const p = 10 ** places;
  return Math.round(n * p) / p;
};

const strip = (text) =>
  String(text || '')
    .trim()
    .replace(/^jarvis[,:\s]+/i, '')
    .replace(/[?]+$/, '')
    .trim();

/* ───────────────────── safe maths ───────────────────── */

function evaluate(expr) {
  const source = String(expr || '').replace(/\s+/g, '');
  if (!source || !/^[0-9+\-*/^%().a-z]+$/i.test(source)) return null;
  let i = 0;

  const peek = () => source[i];
  const eat = (ch) => {
    if (source[i] === ch) {
      i += 1;
      return true;
    }
    return false;
  };

  function expression() {
    let value = term();
    for (;;) {
      if (eat('+')) value += term();
      else if (eat('-')) value -= term();
      else return value;
    }
  }

  function term() {
    let value = power();
    for (;;) {
      if (eat('*')) value *= power();
      else if (eat('/')) value /= power();
      else if (eat('%')) value %= power();
      else return value;
    }
  }

  function power() {
    const value = unary();
    if (eat('^')) return value ** power();
    return value;
  }

  function unary() {
    if (eat('+')) return unary();
    if (eat('-')) return -unary();
    return primary();
  }

  function primary() {
    if (eat('(')) {
      const value = expression();
      eat(')');
      return value;
    }
    const fn = source.slice(i).match(/^(sqrt|abs|round|floor|ceil|sin|cos|tan|log|ln|pi|e)\b/i);
    if (fn) {
      const name = fn[1].toLowerCase();
      i += fn[0].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      let arg = null;
      if (eat('(')) {
        arg = expression();
        eat(')');
      } else {
        arg = unary();
      }
      const fns = {
        sqrt: Math.sqrt,
        abs: Math.abs,
        round: Math.round,
        floor: Math.floor,
        ceil: Math.ceil,
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        log: Math.log10,
        ln: Math.log,
      };
      return fns[name](arg);
    }
    const num = source.slice(i).match(/^\d*\.?\d+(?:e[+-]?\d+)?/i);
    if (!num) throw new Error('bad expression');
    i += num[0].length;
    return Number(num[0]);
  }

  try {
    const value = expression();
    if (i !== source.length || !Number.isFinite(value)) return null;
    return round(value, 10);
  } catch {
    return null;
  }
}

function normaliseMath(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/^(?:jarvis[,:\s]+)?(?:please\s+)?(?:can you\s+)?/i, '')
    .replace(/\b(?:what is|what's|whats|how much is|calculate|calc|compute|solve|evaluate|tell me)\b/g, ' ')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\b(?:times|multiplied by|multiply by)\b/g, '*')
    .replace(/\b(?:divided by|divide by)\b/g, '/')
    .replace(/\b(?:to the power of|raised to|power)\b/g, '^')
    .replace(/\bsquared\b/g, '^2')
    .replace(/\bcubed\b/g, '^3')
    .replace(/\bhalf of\b/g, '0.5*')
    .replace(/\bdouble(?: of)?\b/g, '2*')
    .replace(/\btriple(?: of)?\b/g, '3*')
    .replace(/\bpercent of\b/g, '/100*')
    .replace(/\bpercent\b/g, '/100')
    .replace(/\bmod(?:ulo)?\b/g, '%')
    .replace(/\s+/g, ' ')
    .trim();
}

function mathReply(text) {
  const lower = text.toLowerCase();
  const pct = lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(\d+(?:\.\d+)?)/);
  if (pct) {
    const value = (Number(pct[1]) / 100) * Number(pct[2]);
    return { reply: `${pct[1]}% of ${pct[2]} is ${round(value, 6)}.`, mind: 'math' };
  }
  const intent =
    /^(?:jarvis[,:\s]+)?(?:please\s+)?(?:calculate|calc|compute|solve|evaluate|what is|what's|whats|how much is)\b/i.test(lower) ||
    /\b(?:plus|minus|times|multiplied by|divided by|squared|cubed|half of|double|triple|percent of)\b/i.test(lower);
  const expr = normaliseMath(text);
  if (!intent && !/^[\d\s+\-*/^%().]+$/.test(expr)) return null;
  if (!/[0-9]/.test(expr) || !/[+\-*/^%]/.test(expr)) return null;
  const value = evaluate(expr);
  if (value === null) return null;
  return { reply: `${text.replace(/^jarvis[,:\s]+/i, '').trim()} = ${value}`, mind: 'math' };
}

/* ───────────────────── unit conversion ───────────────────── */

const UNITS = {
  length: { m: 1, meter: 1, meters: 1, km: 1000, kilometer: 1000, kilometers: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, mile: 1609.344, miles: 1609.344, ft: 0.3048, foot: 0.3048, feet: 0.3048, in: 0.0254, inch: 0.0254, inches: 0.0254, yd: 0.9144, yard: 0.9144, yards: 0.9144 },
  mass: { kg: 1, kilogram: 1, kilograms: 1, g: 0.001, gram: 0.001, grams: 0.001, lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237, oz: 0.028349523, ounce: 0.028349523, ounces: 0.028349523, ton: 1000, tons: 1000 },
  volume: { l: 1, liter: 1, liters: 1, litre: 1, litres: 1, ml: 0.001, gallon: 3.785411784, gallons: 3.785411784, gal: 3.785411784, cup: 0.2365882365, cups: 0.2365882365, pint: 0.473176473, pints: 0.473176473 },
  data: { b: 1, byte: 1, bytes: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 },
  speed: { kmh: 1, kph: 1, mph: 1.609344, ms: 3.6, 'm/s': 3.6 },
};

const UNIT_LABELS = { kmh: 'km/h', kph: 'km/h', mph: 'mph', ms: 'm/s' };

function convertReply(text) {
  const lower = text.toLowerCase();
  if (/\b(?:usd|dollar|pkr|rupee|eur|gbp|inr)\b/.test(lower) && /\b(?:to|in|into)\b/.test(lower)) {
    return {
      reply:
        'Live currency rates need a network feed, and my built-in mind stays offline. Connect the cloud brain or ask me to open Google for the current rate.',
      mind: 'convert',
    };
  }
  const temp = lower.match(/(-?\d+(?:\.\d+)?)\s*(?:°\s*)?(c|f|k|celsius|fahrenheit|kelvin)\b[^a-z]*(?:to|in|into)\s*(?:°\s*)?(c|f|k|celsius|fahrenheit|kelvin)\b/);
  if (temp) {
    const value = Number(temp[1]);
    const from = temp[2][0].toLowerCase();
    const to = temp[3][0].toLowerCase();
    const c = from === 'c' ? value : from === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    const out = to === 'c' ? c : to === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
    return { reply: `${value}°${from.toUpperCase()} is ${round(out, 2)}°${to.toUpperCase()}.`, mind: 'convert' };
  }
  const m = lower.match(/(-?\d+(?:\.\d+)?)\s*([a-z/]+)\s*(?:to|in|into)\s*([a-z/]+)/);
  if (!m) return null;
  const value = Number(m[1]);
  const from = m[2];
  const to = m[3];
  for (const table of Object.values(UNITS)) {
    if (table[from] && table[to]) {
      const out = (value * table[from]) / table[to];
      return { reply: `${value} ${UNIT_LABELS[from] || from} is ${round(out, 6)} ${UNIT_LABELS[to] || to}.`, mind: 'convert' };
    }
  }
  return null;
}

/* ───────────────────── dates & time zones ───────────────────── */

const ZONES = {
  karachi: 'Asia/Karachi',
  lahore: 'Asia/Karachi',
  islamabad: 'Asia/Karachi',
  pakistan: 'Asia/Karachi',
  london: 'Europe/London',
  paris: 'Europe/Paris',
  berlin: 'Europe/Berlin',
  dubai: 'Asia/Dubai',
  istanbul: 'Europe/Istanbul',
  delhi: 'Asia/Kolkata',
  mumbai: 'Asia/Kolkata',
  india: 'Asia/Kolkata',
  tokyo: 'Asia/Tokyo',
  beijing: 'Asia/Shanghai',
  singapore: 'Asia/Singapore',
  sydney: 'Australia/Sydney',
  'new york': 'America/New_York',
  'los angeles': 'America/Los_Angeles',
  chicago: 'America/Chicago',
  toronto: 'America/Toronto',
  'sao paulo': 'America/Sao_Paulo',
};

function timeZoneReply(text) {
  const m = text.match(/\b(?:time|date)\b[^.]*?\bin\s+([a-z .'-]{2,30})$/i);
  if (!m) return null;
  const city = m[1].trim().toLowerCase();
  const zone = ZONES[city];
  if (!zone) return null;
  const label = m[1].trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const now = new Date();
  const time = now.toLocaleTimeString([], { timeZone: zone, hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString([], { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });
  return { reply: `It is ${time} in ${label}, ${date}.`, mind: 'timezone' };
}

function parseDate(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(text);
  if (!Number.isNaN(d.getTime()) && d.getFullYear() > 1900) return d;
  return null;
}

function dateReply(text) {
  const lower = text.toLowerCase();
  const offset = lower.match(/\b(?:in|after)\s+(\d{1,4})\s*(day|days|week|weeks|month|months|year|years)\b/);
  if (offset) {
    const n = Number(offset[1]);
    const unit = offset[2];
    const d = new Date();
    if (/day/.test(unit)) d.setDate(d.getDate() + n);
    else if (/week/.test(unit)) d.setDate(d.getDate() + n * 7);
    else if (/month/.test(unit)) d.setMonth(d.getMonth() + n);
    else d.setFullYear(d.getFullYear() + n);
    return { reply: `${n} ${unit} from now is ${longDate(d)} (${clock(d)}).`, mind: 'date' };
  }
  const until = lower.match(/\b(?:days?|how many days)\s+(?:until|till|to)\s+(.+)$/);
  if (until) {
    const target = parseDate(until[1]);
    if (target) {
      const diff = Math.ceil((target.setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
      const word = diff === 0 ? 'today' : diff > 0 ? `${diff} day${diff === 1 ? '' : 's'} from now` : `${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'} ago`;
      return { reply: `${longDate(target)} is ${word}.`, mind: 'date' };
    }
  }
  const dayOf = lower.match(/\b(?:what|which)\s+day\s+(?:is|was|will)\s+(.+)$/);
  if (dayOf) {
    const target = parseDate(dayOf[1]);
    if (target) return { reply: `${longDate(target)} falls on a ${target.toLocaleDateString([], { weekday: 'long' })}.`, mind: 'date' };
  }
  return null;
}

/* ───────────────────── text tools ───────────────────── */

function textReply(text) {
  let m = text.match(/^(?:count|how many)\s+words?\s+(?:in|does)\s+["“]?([\s\S]+?)["”]?$/i);
  if (m) {
    const words = m[1].trim().split(/\s+/).filter(Boolean).length;
    return { reply: `That is ${words} word${words === 1 ? '' : 's'} (${m[1].trim().length} characters).`, mind: 'text' };
  }
  m = text.match(/^(?:count|how many)\s+(?:characters|chars|letters)\s+(?:in|does)\s+["“]?([\s\S]+?)["”]?$/i);
  if (m) return { reply: `That is ${m[1].length} characters.`, mind: 'text' };
  m = text.match(/^(?:reverse|flip)\s+(?:the\s+)?(?:text|word|string)?\s*["“]?([\s\S]+?)["”]?$/i);
  if (m) return { reply: `Reversed: ${[...m[1].trim()].reverse().join('')}`, mind: 'text' };
  m = text.match(/^(?:upper ?case|make (?:it )?uppercase)\s*["“]?([\s\S]+?)["”]?$/i);
  if (m) return { reply: m[1].trim().toUpperCase(), mind: 'text' };
  m = text.match(/^(?:lower ?case|make (?:it )?lowercase)\s*["“]?([\s\S]+?)["”]?$/i);
  if (m) return { reply: m[1].trim().toLowerCase(), mind: 'text' };
  m = text.match(/^(?:base64 )?encode\s+(?:to base64\s+)?["“]?([\s\S]+?)["”]?$/i);
  if (m) {
    try {
      return { reply: btoa(unescape(encodeURIComponent(m[1]))), mind: 'text' };
    } catch {
      return { reply: 'That text could not be encoded.', mind: 'text' };
    }
  }
  m = text.match(/^(?:base64 )?decode\s+(?:base64\s+)?["“]?([\s\S]+?)["”]?$/i);
  if (m) {
    try {
      return { reply: decodeURIComponent(escape(atob(m[1].trim()))), mind: 'text' };
    } catch {
      return { reply: 'That is not valid base64.', mind: 'text' };
    }
  }
  m = text.match(/^(?:slugify|make (?:a )?slug)\s+["“]?([\s\S]+?)["”]?$/i);
  if (m) {
    const slug = m[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { reply: slug, mind: 'text' };
  }
  return null;
}

/* ───────────────────── small local knowledge base ───────────────────── */

const FACTS = [
  { re: /\b(?:what is|define|explain)\s+(?:artificial intelligence|ai)\b/i, text: 'AI is software that learns patterns from data instead of following only hand-written rules. Modern systems use neural networks trained on large datasets to predict, classify or generate.' },
  { re: /\b(?:what is|define|explain)\s+(?:machine learning|ml)\b/i, text: 'Machine learning is the part of AI where a model improves from examples rather than explicit instructions. Training adjusts the model’s parameters until its predictions match the data well.' },
  { re: /\b(?:what is|define|explain)\s+(?:a )?neural network\b/i, text: 'A neural network is layers of small weighted units that transform an input step by step. Training tunes those weights so the final output is closer to the right answer.' },
  { re: /\b(?:what is|define|explain)\s+(?:a )?black hole\b/i, text: 'A black hole is a region where gravity is so strong that nothing, not even light, escapes once it crosses the event horizon. They form when massive stars collapse and can be detected by the way they bend light and heat nearby matter.' },
  { re: /\b(?:what is|define|explain)\s+(?:quantum computing|a quantum computer)\b/i, text: 'A quantum computer stores information in qubits, which can hold superpositions of 0 and 1. It is not faster at everything; it is useful for specific problems such as factoring, simulation and certain optimisation tasks.' },
  { re: /\b(?:what is|define|explain)\s+(?:blockchain)\b/i, text: 'A blockchain is an append-only ledger copied across many machines, where each block is linked to the previous one by a hash. Changing old data would require changing every later block on most of the network.' },
  { re: /\b(?:what is|define|explain)\s+(?:http|https)\b/i, text: 'HTTP is the request/response protocol browsers use to fetch pages and data. HTTPS is the same protocol inside TLS, which encrypts the connection and verifies the server’s identity.' },
  { re: /\b(?:what is|define|explain)\s+(?:dns)\b/i, text: 'DNS is the internet’s phone book: it translates a name such as example.com into an IP address machines can route to. Records are cached at several layers, which is why changes can take time to appear.' },
  { re: /\b(?:what is|define|explain)\s+(?:javascript|js)\b/i, text: 'JavaScript is the programming language browsers run for interactive pages, and Node.js runs it on servers too. It is single-threaded with an event loop, so slow work should be async or moved to a worker.' },
  { re: /\b(?:what is|define|explain)\s+(?:python)\b/i, text: 'Python is a readable general-purpose language with a very large library ecosystem. It is common in scripting, data work and AI, though its default runtime is slower than compiled languages for tight numeric loops.' },
  { re: /\b(?:what is|define|explain)\s+(?:react)\b/i, text: 'React is a UI library that describes the screen as a function of state and updates the DOM when that state changes. Components, props and hooks are the core ideas.' },
  { re: /\b(?:what is|define|explain)\s+(?:electron)\b/i, text: 'Electron packages a Chromium browser and Node.js into a desktop app. The renderer draws the UI while the main process owns windows, files and system access through a preload bridge.' },
  { re: /\b(?:what is|define|explain)\s+(?:cloudflare workers|workers)\b/i, text: 'Cloudflare Workers run JavaScript at the edge, close to the user, on a serverless runtime. They are good for APIs, auth and light processing; they are not a full Node server or a persistent filesystem.' },
  { re: /\b(?:capital of pakistan|pakistan ka capital)\b/i, text: 'The capital of Pakistan is Islamabad. Karachi is the largest city by population.' },
  { re: /\b(?:capital of india|india ka capital)\b/i, text: 'The capital of India is New Delhi.' },
  { re: /\b(?:capital of (?:the )?(?:usa|united states|america))\b/i, text: 'The capital of the United States is Washington, D.C. New York City is the largest city.' },
  { re: /\b(?:currency of pakistan|pakistan ki currency)\b/i, text: 'Pakistan’s currency is the Pakistani rupee (PKR).' },
  { re: /\b(?:speed of light)\b/i, text: 'Light travels at 299,792,458 metres per second in a vacuum — about 300,000 km/s.' },
  { re: /\b(?:boiling point of water)\b/i, text: 'Water boils at 100°C (212°F) at standard sea-level pressure. At higher altitude the boiling point drops.' },
];

function factReply(text) {
  const hit = FACTS.find((fact) => fact.re.test(text));
  return hit ? { reply: hit.text, mind: 'knowledge' } : null;
}

/* ───────────────────── system / Jarvis ops ───────────────────── */

async function diagnosticsReply() {
  const cores = navigator.hardwareConcurrency || 'unknown';
  const ram = navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'not reported';
  const online = navigator.onLine ? 'online' : 'offline';
  const speech = 'speechSynthesis' in window ? 'ready' : 'missing';
  const mic = navigator.mediaDevices?.getUserMedia ? 'available' : 'missing';
  let battery = '';
  try {
    if (navigator.getBattery) {
      const b = await navigator.getBattery();
      battery = `\n• Battery: ${Math.round(b.level * 100)}% ${b.charging ? '(charging)' : '(on battery)'}`;
    }
  } catch {
    /* battery not exposed */
  }
  let desktop = '';
  if (isDesktop()) {
    try {
      const info = await pcRun('system_info');
      desktop =
        `\n• PC: ${info.os} · ${info.cpus} threads · ${info.ram_used_percent}% RAM used` +
        (info.disk_free_gb != null ? ` · ${info.disk_free_gb} GB free` : '') +
        `\n• Uptime: ${info.uptime_hours} h · user ${info.user}`;
    } catch {
      /* keep the browser report */
    }
  }
  return {
    reply:
      `Diagnostics complete.\n• Mind: online (offline core)\n• Voice: ${speech} · mic ${mic}\n` +
      `• CPU threads: ${cores} · memory: ${ram}\n• Network: ${online}${battery}${desktop}`,
    mind: 'diagnostics',
  };
}

async function briefingReply(ctx) {
  const now = new Date();
  const todos = readTodos().filter((t) => !t.done);
  const mems = listMemories().slice(0, 3);
  let device = '';
  if (isDesktop()) {
    try {
      const info = await pcRun('system_info');
      device = `\n• PC: ${info.ram_used_percent}% RAM · ${info.disk_free_gb ?? '?'} GB free · up ${info.uptime_hours} h`;
    } catch {
      /* optional */
    }
  }
  const lines = [
    `Briefing — ${longDate(now)}, ${clock(now)}.`,
    todos.length ? `• Pending: ${todos.slice(0, 5).map((t) => t.text).join(' · ')}` : '• Pending: nothing on your list.',
    mems.length ? `• Remembered: ${mems.map((m) => m.text).join(' · ')}` : '• Memory: nothing stored yet.',
    `• Network: ${navigator.onLine ? 'online' : 'offline'}${device}`,
    'Say “news”, “weather”, “system scan” or “focus mode” for the next layer.',
  ];
  if (ctx?.timer) lines.push('Tip: “focus mode” arms a 25-minute session.');
  return { reply: lines.join('\n'), mind: 'briefing' };
}

async function focusReply(ctx) {
  const opened = [];
  if (isDesktop()) {
    for (const app of ['vscode', 'chrome']) {
      try {
        await pcRun('open_app', { name: app });
        opened.push(app);
      } catch {
        /* app not installed */
      }
    }
    try {
      await pcRun('set_volume', { level: 30 });
    } catch {
      /* volume is optional */
    }
  }
  ctx?.timer?.(25 * 60 * 1000, 'focus session complete');
  return {
    reply: isDesktop()
      ? `Focus mode armed for 25 minutes.${opened.length ? ` Opened ${opened.join(' and ')}.` : ''} Volume set low, and I will call out when the session ends.`
      : 'Focus mode armed for 25 minutes in this window. I will call out when the session ends. (Opening apps and lowering system volume needs the PC build.)',
    mind: 'focus',
  };
}

function commandsReply() {
  return {
    reply:
      'Jarvis command surface:\n' +
      '• Mind — maths, percentages, unit and temperature conversion, dates, time zones, word/character count, base64, slugify.\n' +
      '• Ops — “brief me”, “focus mode”, “diagnostics”, “system scan”, “screenshot”, “read screen”.\n' +
      '• Desktop — open/close apps, files and folders, type text, press shortcuts, volume/media, windows, virtual desktops, lock, sleep, restart, clipboard.\n' +
      '• Knowledge — “news”, “weather”, “research …”, YouTube and Seas Watch.\n' +
      '• Personal — reminders, timers, notes/todos, memory, names, WhatsApp drafts.\n' +
      'Try “Jarvis, brief me” or “Jarvis, focus mode”.',
    mind: 'commands',
  };
}

function decisionReply(text) {
  const m = text.match(/^(?:jarvis[,:\s]+)?should i\s+(.+)$/i);
  if (!m) return null;
  return {
    reply:
      `Decision frame for “${m[1].trim()}”:\n` +
      '1. What is the cost of waiting one more week?\n' +
      '2. What is the smallest reversible test you can run today?\n' +
      '3. If the test fails, what do you lose — time, money, reputation?\n' +
      'If the loss is small and the test is quick, run it. If it is irreversible, sleep on it once.',
    mind: 'decision',
  };
}

/* ───────────────────── entry point ───────────────────── */

export async function mindReply(rawText, ctx = {}) {
  const text = strip(rawText);
  if (!text) return null;
  const lower = text.toLowerCase();

  if (/^(?:jarvis[,:\s]+)?(?:commands?|command list|what can you do locally|menu)$/i.test(text)) {
    return commandsReply();
  }
  if (/\b(?:brief me|morning briefing|daily briefing|aaj ka summary|status report|jarvis brief)\b/i.test(lower)) {
    return briefingReply(ctx);
  }
  if (/\b(?:focus mode|deep work|do not disturb|quiet mode)\b/i.test(lower)) {
    return focusReply(ctx);
  }
  if (/\b(?:diagnostics?|self test|health check|scan yourself)\b/i.test(lower)) {
    return diagnosticsReply();
  }

  const zone = timeZoneReply(text);
  if (zone) return zone;

  const date = dateReply(text);
  if (date) return date;

  const math = mathReply(text);
  if (math) return math;

  const convert = convertReply(text);
  if (convert) return convert;

  const textTool = textReply(text);
  if (textTool) return textTool;

  const fact = factReply(text);
  if (fact) return fact;

  const decision = decisionReply(text);
  if (decision) return decision;

  return null;
}

export function mindStatus() {
  return {
    online: true,
    label: 'built-in mind',
    skills: ['math', 'convert', 'date', 'timezone', 'text', 'knowledge', 'briefing', 'focus', 'diagnostics', 'commands'],
  };
}
