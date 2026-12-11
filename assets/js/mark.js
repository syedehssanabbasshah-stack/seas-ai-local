/* ══════════════════════════════════════════════
   mark.js — the Mark LVII power pack
   Borrowed from Mark LVII's way of working and rebuilt for this app:
   · wake word that sleeps when quiet
   · routines — once at start-up, daily at a time, or every N minutes
   · background tasks with a checkpoint after every step (resume after reload)
   · deep research — plans the questions, answers each, writes a report
   · instant acknowledgment before a long job starts
   · memory panel — see and delete every stored fact
   · voice picker
   Everything runs on this device; nothing is uploaded by this module.
   ══════════════════════════════════════════════ */

import { state, saveState } from './state.js';
import { respond } from './brain.js?v=8';
import { listMemories, removeMemory } from './memory.js';
import { STUDIO_VOICES, tts } from './voice.js?v=8';

const KEY = 'seas.mark.v1';
const $ = (sel) => document.querySelector(sel);

const VOICE_LABELS = {
  auto: 'auto · reply language',
  ur: 'Urdu',
  'ur-slow': 'Urdu · slow',
  'en-us': 'English · US',
  'en-gb': 'English · UK',
  'en-au': 'English · AU',
  'en-in': 'English · IN',
  hi: 'Hindi',
  ar: 'Arabic',
  system: 'this device',
};

let hooks = {
  send: async () => {},
  say: async () => {},
  addMsg: () => {},
  syncWake: () => {},
};

let store = loadStore();
let runningTaskId = null;
let booted = false;

/* ───────────────────── storage ───────────────────── */

const uid = () => Math.random().toString(36).slice(2, 9);

function blank() {
  return { routines: [], tasks: [], reports: [] };
}

function loadStore() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return blank();
    return {
      routines: Array.isArray(parsed.routines) ? parsed.routines : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    };
  } catch {
    return blank();
  }
}

function saveStore() {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        routines: store.routines.slice(-40),
        tasks: store.tasks.slice(0, 30),
        reports: store.reports.slice(0, 20),
      }),
    );
  } catch (err) {
    console.warn('[seas] mark store failed', err);
  }
}

/* ───────────────────── small helpers ───────────────────── */

function lines(text) {
  return String(text || '')
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((l) => l.length > 3 && l.length < 200);
}

function slug(text) {
  return String(text || 'report')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'report';
}

const romanUrdu = /\b(hai|kya|karo|kar|mujhe|mera|meri|batao|acha|theek|abhi|shuru)\b/i;

function ackLine(text) {
  return romanUrdu.test(String(text || ''))
    ? 'Theek hai — kaam shuru kar raha hoon.'
    : 'On it — starting now.';
}

function shortDate(ts) {
  try {
    return new Date(ts).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/* ───────────────────── the panel ───────────────────── */

export function initMark(options = {}) {
  hooks = { ...hooks, ...options };
  boot();
}

export function renderMark() {
  if (!document.querySelector('[data-view="mark"]')) return;
  const wake = $('#markWake');
  if (wake) wake.checked = Boolean(state.wake);
  paintVoice();
  paintRoutines();
  paintTasks();
  paintReports();
  paintMemory();
}

function boot() {
  if (booted) return;
  booted = true;
  renderMark();
  bind();

  // A reload in the middle of a job must not lose it: the checkpoint is the
  // saved step list, so the task simply continues from the first step that did
  // not finish.
  let resumed = false;
  for (const t of store.tasks) {
    if (t.status === 'running' || t.status === 'planning') {
      t.status = 'queued';
      resumed = true;
    }
  }
  if (resumed) saveStore();
  setTimeout(pumpTasks, 2500);

  for (const r of store.routines) {
    if (r.when !== 'startup' || !r.on) continue;
    if (r.last && Date.now() - r.last < 3600000) continue;
    setTimeout(() => {
      r.last = Date.now();
      saveStore();
      runRoutine(r);
    }, 8000);
  }
  setInterval(tickRoutines, 20000);
}

function bind() {
  const on = (sel, evt, fn) => $(sel)?.addEventListener(evt, fn);

  on('#markWake', 'change', (e) => {
    state.wake = Boolean(e.target.checked);
    saveState();
    const mirror = $('#listenToggle');
    if (mirror) mirror.checked = state.wake;
    hooks.syncWake();
    hooks.addMsg('sys', state.wake ? 'Wake word armed — say “Hey Seas”.' : 'Wake word off.');
  });

  on('#markAck', 'click', () => hooks.say(ackLine('')));

  on('#markTaskForm', 'submit', (e) => {
    e.preventDefault();
    const input = $('#markTaskInput');
    const title = String(input?.value || '').trim();
    if (!title) return;
    queueTask(title);
    if (input) input.value = '';
  });

  on('#markResearchForm', 'submit', (e) => {
    e.preventDefault();
    const input = $('#markResearchInput');
    const topic = String(input?.value || '').trim();
    if (!topic) return;
    startResearch(topic);
    if (input) input.value = '';
  });

  on('#markRoutineForm', 'submit', (e) => {
    e.preventDefault();
    const text = String($('#markRoutineText')?.value || '').trim();
    if (!text) return;
    const routine = {
      id: uid(),
      text,
      mode: $('#markRoutineMode')?.value || 'say',
      when: $('#markRoutineWhen')?.value || 'startup',
      at: $('#markRoutineAt')?.value || '08:30',
      every: Math.max(1, Number($('#markRoutineEvery')?.value) || 30),
      on: true,
      last: 0,
    };
    store.routines.push(routine);
    saveStore();
    if ($('#markRoutineText')) $('#markRoutineText').value = '';
    paintRoutines();
    hooks.addMsg('sys', `Routine added — ${routineSchedule(routine)} · ${routine.mode === 'do' ? 'do' : 'say'}: ${text}`);
  });

  on('#markVoice', 'change', (e) => {
    state.voice = e.target.value;
    // "Device voice" here is the device engine, not a language.
    if (state.voice === 'system') state.voiceEngine = 'device';
    else if (state.voiceEngine === 'device') state.voiceEngine = 'auto';
    saveState();
    if ($('#voicePick')) $('#voicePick').value = state.voice;
    if ($('#voiceEngine')) $('#voiceEngine').value = state.voiceEngine;
    hooks.addMsg('sys', `Voice → ${VOICE_LABELS[state.voice] || state.voice}`);
  });

  on('#markRate', 'input', (e) => {
    state.rate = Number(e.target.value) || 1;
    saveState();
    const label = $('#markRateVal');
    if (label) label.textContent = `${Number(state.rate).toFixed(1)}×`;
  });

  // Ctrl/Cmd + Shift + M opens the pack from anywhere.
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.key.toLowerCase() !== 'm') return;
    e.preventDefault();
    $('#markBtn')?.click();
  });
}

/* ───────────────────── paint ───────────────────── */

function paintVoice() {
  const pick = $('#markVoice');
  if (pick && !pick.options.length) {
    for (const id of STUDIO_VOICES) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = VOICE_LABELS[id] || id;
      pick.appendChild(opt);
    }
  }
  if (pick) pick.value = state.voice || 'auto';
  const rate = $('#markRate');
  if (rate) rate.value = String(state.rate || 1);
  const label = $('#markRateVal');
  if (label) label.textContent = `${Number(state.rate || 1).toFixed(1)}×`;
}

function routineSchedule(r) {
  if (r.when === 'daily') return `daily ${r.at || '08:30'}`;
  if (r.when === 'interval') return `every ${r.every || 30} min`;
  return 'at start-up';
}

function item(text, small, { running = false, done = false } = {}) {
  const li = document.createElement('li');
  li.className = `mark-item${running ? ' is-running' : ''}${done ? ' is-done' : ''}`;
  const main = document.createElement('span');
  main.className = 'mark-main';
  main.textContent = text;
  const meta = document.createElement('small');
  meta.textContent = small;
  const row = document.createElement('div');
  row.className = 'mark-row';
  row.append(main, meta);
  li.appendChild(row);
  return li;
}

function ghost(text, cls, title, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.title = title || text;
  b.addEventListener('click', fn);
  return b;
}

function empty(ul, text) {
  const li = document.createElement('li');
  li.className = 'mark-empty';
  li.textContent = text;
  ul.appendChild(li);
}

function paintRoutines() {
  const ul = $('#markRoutines');
  if (!ul) return;
  ul.innerHTML = '';
  if (!store.routines.length) {
    empty(ul, 'NO ROUTINES · "every weekday at 08:30 tell me the weather"');
    return;
  }
  for (const r of store.routines) {
    const li = item(r.text, `${routineSchedule(r)} · ${r.mode === 'do' ? 'do' : 'say'}${r.on ? '' : ' · paused'}`);
    const acts = document.createElement('div');
    acts.className = 'mark-acts';
    acts.append(
      ghost(r.on ? '⏸' : '▶', 'mark-x', r.on ? 'Pause' : 'Resume', () => {
        r.on = !r.on;
        saveStore();
        paintRoutines();
      }),
      ghost('×', 'mark-x', 'Delete', () => {
        store.routines = store.routines.filter((x) => x.id !== r.id);
        saveStore();
        paintRoutines();
      }),
    );
    li.appendChild(acts);
    ul.appendChild(li);
  }
}

function paintTasks() {
  const ul = $('#markTasks');
  if (!ul) return;
  ul.innerHTML = '';
  if (!store.tasks.length) {
    empty(ul, 'NOTHING RUNNING · queue a long job and keep chatting');
    return;
  }
  for (const t of store.tasks) {
    const steps = Array.isArray(t.steps) ? t.steps : [];
    const done = steps.filter((s) => s.status === 'done').length;
    const li = item(t.title, `${t.status}${steps.length ? ` · ${done}/${steps.length} steps` : ''}`, {
      running: t.status === 'running' || t.status === 'planning',
      done: t.status === 'done',
    });
    const acts = document.createElement('div');
    acts.className = 'mark-acts';
    if (t.status !== 'running' && t.status !== 'planning') {
      acts.append(
        ghost('RUN', 'mark-go', t.status === 'done' ? 'Run again' : 'Run', () => {
          if (t.status === 'done') t.steps = [];
          t.status = 'queued';
          saveStore();
          paintTasks();
          pumpTasks();
        }),
      );
    } else {
      acts.append(
        ghost('STOP', 'mark-go', 'Stop after this step', () => {
          t.status = 'stopped';
          saveStore();
          paintTasks();
        }),
      );
    }
    acts.append(
      ghost('×', 'mark-x', 'Remove', () => {
        if (t.id === runningTaskId) t.status = 'stopped';
        store.tasks = store.tasks.filter((x) => x.id !== t.id);
        saveStore();
        paintTasks();
      }),
    );
    li.appendChild(acts);
    ul.appendChild(li);
  }
}

function paintReports() {
  const ul = $('#markReports');
  if (!ul) return;
  ul.innerHTML = '';
  if (!store.reports.length) {
    empty(ul, 'NO REPORTS YET · research a topic above');
    return;
  }
  for (const r of store.reports) {
    const li = item(r.topic, shortDate(r.ts));
    const acts = document.createElement('div');
    acts.className = 'mark-acts';
    acts.append(
      ghost('SAVE', 'mark-go', 'Download the report as Markdown', () => downloadReport(r)),
      ghost('×', 'mark-x', 'Delete', () => {
        store.reports = store.reports.filter((x) => x.id !== r.id);
        saveStore();
        paintReports();
      }),
    );
    li.appendChild(acts);
    ul.appendChild(li);
  }
}

function paintMemory() {
  const ul = $('#markMemory');
  if (!ul) return;
  ul.innerHTML = '';
  const items = listMemories().slice(0, 24);
  if (!items.length) {
    empty(ul, 'MEMORY EMPTY · say "remember that …"');
    return;
  }
  for (const m of items) {
    const li = item(m.text, new Date(m.ts).toLocaleDateString([], { day: '2-digit', month: 'short' }));
    const acts = document.createElement('div');
    acts.className = 'mark-acts';
    acts.append(
      ghost('×', 'mark-x', 'Forget this', () => {
        removeMemory(m.id);
        paintMemory();
      }),
    );
    li.appendChild(acts);
    ul.appendChild(li);
  }
}

function downloadReport(entry) {
  try {
    const blob = new Blob([entry.markdown || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug(entry.topic)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    hooks.addMsg('sys', `Report saved — ${slug(entry.topic)}.md`);
  } catch (err) {
    hooks.addMsg('sys', `Could not save the report: ${err?.message || err}`);
  }
}

/* ───────────────────── routines ───────────────────── */

async function runRoutine(r) {
  hooks.addMsg('sys', `Routine · ${routineSchedule(r)} · ${r.text}`);
  if (r.mode === 'do') {
    await hooks.say(ackLine(r.text));
    hooks.send(r.text);
    return;
  }
  hooks.say(r.text);
}

function tickRoutines() {
  const now = new Date();
  for (const r of store.routines) {
    if (!r.on || r.when === 'startup') continue;
    if (r.when === 'daily') {
      const [h, m] = String(r.at || '08:30').split(':').map(Number);
      const ranToday = r.last && new Date(r.last).toDateString() === now.toDateString();
      if (!ranToday && now.getHours() === (h || 0) && now.getMinutes() === (m || 0)) {
        r.last = Date.now();
        saveStore();
        runRoutine(r);
      }
    } else if (r.when === 'interval') {
      if (!r.last) {
        r.last = Date.now();
        saveStore();
        continue;
      }
      if (Date.now() - r.last >= Math.max(1, Number(r.every) || 30) * 60000) {
        r.last = Date.now();
        saveStore();
        runRoutine(r);
      }
    }
  }
}

/* ───────────────────── background tasks ───────────────────── */

function queueTask(title) {
  store.tasks.unshift({
    id: uid(),
    title,
    status: 'queued',
    steps: [],
    ts: Date.now(),
  });
  store.tasks = store.tasks.slice(0, 30);
  saveStore();
  paintTasks();
  hooks.addMsg('sys', `Task queued — ${title}. It runs beside the chat.`);
  pumpTasks();
}

async function pumpTasks() {
  if (runningTaskId) return;
  const task = store.tasks.find((t) => t.status === 'queued');
  if (!task) return;
  runningTaskId = task.id;
  try {
    await runTask(task);
  } catch (err) {
    task.status = 'failed';
    saveStore();
    hooks.addMsg('sys', `Task failed — ${err?.message || err}`);
  } finally {
    runningTaskId = null;
    paintTasks();
    setTimeout(pumpTasks, 800);
  }
}

async function planSteps(title) {
  try {
    const { reply } = await respond(
      `Break this job into at most four short, self-contained steps. Reply with the steps only, one per line, no numbering and no intro.\nJob: ${title}`,
      {},
    );
    const list = lines(reply).slice(0, 4);
    return list.length ? list : [title];
  } catch {
    return [title];
  }
}

async function runTask(task) {
  const first = !Array.isArray(task.steps) || !task.steps.length;
  if (first) {
    task.status = 'planning';
    saveStore();
    paintTasks();
    await hooks.say(ackLine(task.title));
    const steps = await planSteps(task.title);
    task.steps = steps.map((text) => ({ text, status: 'pending', result: '' }));
    saveStore();
    hooks.addMsg('sys', `Task planned — ${steps.length} steps.`);
    paintTasks();
  }

  task.status = 'running';
  saveStore();
  paintTasks();

  for (const step of task.steps) {
    if (task.status === 'stopped') break;
    if (step.status === 'done') continue;
    step.status = 'running';
    saveStore();
    paintTasks();
    try {
      const ctx = task.steps
        .filter((s) => s.status === 'done' && s.result)
        .map((s) => `${s.text}: ${s.result.slice(0, 300)}`)
        .join('\n');
      const { reply } = await respond(
        ctx ? `${step.text}\n\nWhat we have so far:\n${ctx}` : step.text,
        {},
      );
      step.result = String(reply || '').trim();
      step.status = 'done';
    } catch (err) {
      step.result = `failed: ${err?.message || err}`;
      step.status = 'failed';
    }
    saveStore();
    paintTasks();
    hooks.addMsg('sys', `Task · ${task.title} · ${step.status} — ${step.text.slice(0, 78)}`);
  }

  if (task.status === 'stopped') {
    saveStore();
    paintTasks();
    hooks.addMsg('sys', `Task stopped — ${task.title}. The checkpoint is saved.`);
    return;
  }

  task.status = 'done';
  saveStore();
  paintTasks();
  const last = [...task.steps].reverse().find((s) => s.result);
  const summary = `${task.title} — finished. ${last ? last.result : ''}`.replace(/\s+/g, ' ').trim();
  hooks.addMsg('ai', summary.slice(0, 900));
  hooks.say(summary.slice(0, 320));
}

/* ───────────────────── deep research ───────────────────── */

async function startResearch(topic) {
  hooks.addMsg('sys', `Deep research started — ${topic}`);
  await hooks.say(ackLine(topic));

  let questions = [];
  try {
    const { reply } = await respond(
      `List three focused research questions about "${topic}". Reply with the questions only, one per line, no numbering.`,
      {},
    );
    questions = lines(reply).slice(0, 3);
  } catch {
    /* fall through to the single default question */
  }
  if (!questions.length) questions = [`What matters most about ${topic}?`];

  const notes = [];
  for (const q of questions) {
    hooks.addMsg('sys', `Research · ${q}`);
    try {
      const { reply } = await respond(`Answer this question plainly, in four sentences: ${q}`, {});
      notes.push(`### ${q}\n\n${String(reply || '').trim()}`);
    } catch (err) {
      notes.push(`### ${q}\n\nCould not be answered: ${err?.message || err}`);
    }
  }

  let body = '';
  try {
    const { reply } = await respond(
      `Write a short report on "${topic}" in Markdown: a title, three short sections and a closing takeaway. Use these notes:\n\n${notes.join('\n\n').slice(0, 3000)}`,
      {},
    );
    body = String(reply || '').trim();
  } catch {
    body = notes.join('\n\n');
  }

  const entry = {
    id: uid(),
    topic,
    ts: Date.now(),
    markdown: `# ${topic}\n\n${body}\n\n## Working notes\n\n${notes.join('\n\n')}\n`,
  };
  store.reports.unshift(entry);
  store.reports = store.reports.slice(0, 20);
  saveStore();
  paintReports();

  hooks.addMsg('ai', `Research ready — ${topic}. ${body.slice(0, 500)}`);
  hooks.say(`Research on ${topic} is ready. It is saved in the Mark panel as a report you can download.`);
}

/* ───────────────────── standalone boot ─────────────────────
   A build that wires the pack itself (index.html ships the panel and app.js
   calls initMark with its send/say hooks) skips all of this. Any other build —
   the published single file, or this module dropped into a page by hand —
   gets the panel, the button and the hooks it needs here, so the pack works
   without touching the shell. */

const PANEL_HTML = `
  <h3 class="sub-head">MARK LVII PACK</h3>
  <p class="view-note">Wake word, routines, background tasks, deep research, memory and voice — all in one place, all on this device.</p>

  <h3 class="sub-head">WAKE WORD</h3>
  <label class="switch-row">
    <input type="checkbox" id="markWake" />
    <i></i><span>“Hey Seas” — hands free</span>
  </label>

  <h3 class="sub-head">DEEP RESEARCH</h3>
  <form class="inline-form" id="markResearchForm">
    <input id="markResearchInput" placeholder="Research a topic…" autocomplete="off" />
    <button type="submit">START</button>
  </form>
  <ul class="mark-list" id="markReports"></ul>

  <h3 class="sub-head">BACKGROUND TASKS</h3>
  <p class="view-note">A long job runs beside the chat — every step is checkpointed, so a reload continues where it stopped.</p>
  <form class="inline-form" id="markTaskForm">
    <input id="markTaskInput" placeholder="A long job…" autocomplete="off" />
    <button type="submit">QUEUE</button>
  </form>
  <ul class="mark-list" id="markTasks"></ul>

  <h3 class="sub-head">ROUTINES</h3>
  <form class="mark-form" id="markRoutineForm">
    <input id="markRoutineText" placeholder="Say or do this…" autocomplete="off" />
    <div class="mark-row">
      <select id="markRoutineWhen">
        <option value="startup">at start-up</option>
        <option value="daily">daily at</option>
        <option value="interval">every N minutes</option>
      </select>
      <input id="markRoutineAt" type="time" value="08:30" aria-label="Daily time" />
      <input id="markRoutineEvery" type="number" min="1" max="1440" value="30" aria-label="Every N minutes" />
      <select id="markRoutineMode">
        <option value="say">say it</option>
        <option value="do">do it</option>
      </select>
      <button type="submit">ADD</button>
    </div>
  </form>
  <ul class="mark-list" id="markRoutines"></ul>

  <h3 class="sub-head">VOICE</h3>
  <div class="mark-row">
    <select id="markVoice" aria-label="Studio voice"></select>
    <input id="markRate" type="range" min="0.6" max="1.6" step="0.05" aria-label="Rate" />
    <b class="mark-rate" id="markRateVal">1.0×</b>
  </div>

  <h3 class="sub-head">MEMORY</h3>
  <ul class="mark-list" id="markMemory"></ul>
  <p class="view-note tiny">Ctrl + Shift + M — the panel opens from anywhere.</p>
`;

function injectStyles() {
  if (document.querySelector('link[data-mark-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'assets/css/mark.css?v=1';
  link.dataset.markCss = '1';
  document.head.appendChild(link);
}

function chatLine(role, text) {
  const chat = document.querySelector('#chat');
  if (!chat) return;
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  const who = document.createElement('div');
  who.className = 'who';
  who.textContent = role === 'me' ? 'YOU' : role === 'ai' ? 'SEAS' : 'SYSTEM';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  wrap.append(who, bubble);
  chat.appendChild(wrap);
  chat.scrollTop = chat.scrollHeight;
  document.querySelector('#voiceBody')?.classList.add('has-chat');
}

function openPanel() {
  const drawer = document.querySelector('#drawer');
  if (!drawer) return;
  drawer.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
  const title = document.querySelector('#drawerTitle');
  if (title) title.textContent = 'MARK LVII';
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.dataset.view === 'mark'));
  document.querySelectorAll('.node[data-view]').forEach((b) => b.classList.remove('is-active'));
  renderMark();
}

function mountPanel() {
  const body = document.querySelector('#drawer .drawer-body');
  if (!body) return false;

  const section = document.createElement('section');
  section.className = 'view';
  section.dataset.view = 'mark';
  section.innerHTML = PANEL_HTML;
  body.appendChild(section);

  const actions = document.querySelector('.voice .ph-actions') || document.querySelector('.ph-actions');
  if (actions && !document.querySelector('#markBtn')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'markBtn';
    btn.title = 'Mark LVII pack';
    btn.setAttribute('aria-label', 'Mark LVII pack');
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg>';
    btn.addEventListener('click', openPanel);
    actions.prepend(btn);
  }

  hooks.send = (text) => {
    const input = document.querySelector('#input');
    const form = document.querySelector('#composer');
    if (!input || !form) {
      chatLine('sys', 'The composer is missing on this page — the pack cannot send.');
      return;
    }
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    form.requestSubmit();
  };
  hooks.say = (text) => tts.speak(text);
  hooks.addMsg = (role, text) => chatLine(role, text);
  return true;
}

if (typeof document !== 'undefined') {
  injectStyles();
  if (!document.querySelector('[data-view="mark"]')) mountPanel();
  boot();
}
