/* ══════════════════════════════════════════════
   app.js — the console that binds it all together
   ══════════════════════════════════════════════ */

import { state, saveState, persona, tone, DEFAULTS } from './state.js';
import { loadSite, site } from './config.js';
import { renderSupport, bindSupport } from './support.js';
import { displayName, initAuth, signedIn, signIn, signOut } from './auth.js?v=3';
import { respond } from './brain.js?v=8';
import { SKILLS, getTodos, toggleTodo, removeTodo, addTodo } from './skills.js';
import {
  addMemory,
  listMemories,
  removeMemory,
  wipeMemories,
  extractMemory,
} from './memory.js';
import { tts, stt, defaultVoice } from './voice.js?v=8';
import { Starfield, createWave } from './character.js';
import { Avatar } from './avatar.js?v=5';
import { cloud } from './cloud.js?v=6';
import { AgentTown } from './agents.js';
import { Globe } from './globe.js';
import { createTelemetry } from './telemetry.js';
import { localStt } from './local-stt.js?v=2';
import { owner, printOfBlob } from './owner.js?v=1';

import { bootLine, localBoot, localStatus } from './local-engine.js?v=2';
import { pcNews } from './desktop.js';
import { initMark, renderMark } from './mark.js?v=1';
import { trackSession, newSession, adoptSession, renderHistory, getSession, deleteSession } from './sessions.js?v=1';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ───────────────────── globals ───────────────────── */

let orb;
let wave;
let town;
let currentView = 'chat';
const ctx = {};
let lastActivity = Date.now();
let nudged = false;
let studioWarned = false;
let autoVoiced = false;

/* ───────────────────── chat ───────────────────── */

const chatEl = () => $('#chat');

function scrollChat() {
  const el = chatEl();
  el.scrollTop = el.scrollHeight;
}

function addMsg(role, text, { reveal = false, image = '', mime = 'image/jpeg', video = '' } = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = `msg ${role}`;

  const who = document.createElement('div');
  who.className = 'who';
  who.textContent = role === 'me' ? 'YOU' : role === 'ai' ? persona().label : 'SYSTEM';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  wrapper.append(who, bubble);

  chatEl().appendChild(wrapper);
  $('#voiceBody')?.classList.add('has-chat');
  scrollChat();

  if (reveal && text.length < 620 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typeOut(bubble, text);
  } else {
    bubble.textContent = text;
  }

  // A tap-to-hear button on every reply: phones block speech that starts after
  // an await, so this gives the user a guaranteed, gesture-started replay.
  if (role === 'ai' && text && !image) {
    const spk = document.createElement('button');
    spk.type = 'button';
    spk.className = 'msg-speak';
    spk.title = 'Sun kar dekhein (tap to hear)';
    spk.setAttribute('aria-label', 'Play this reply aloud');
    spk.textContent = '🔊';
    spk.addEventListener('click', (e) => {
      e.stopPropagation();
      tts.replay(text);
    });
    bubble.append(spk);
  }

  if (video) {
    const frame = document.createElement('div');
    frame.className = 'msg-video';
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(
      video
    )}?autoplay=1&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3`;
    iframe.title = 'YouTube video';
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allowFullscreen = true;
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'msg-video-open';
    open.textContent = 'SEAS WATCH ↗ transcript · notes · deep analysis';
    open.addEventListener('click', (e) => {
      e.stopPropagation();
      window.seasWatch?.open?.();
      window.seasWatch?.play?.(video, '', '');
    });
    frame.append(iframe, open);
    bubble.appendChild(frame);
    scrollChat();
  }

  if (image) {
    const shot = document.createElement('img');
    shot.src = `data:${mime};base64,${image}`;
    shot.alt = 'Screenshot captured from this screen';
    shot.style.cssText =
      'max-width:100%;border-radius:10px;display:block;margin-top:6px;border:1px solid rgba(53,240,255,.28)';
    bubble.appendChild(shot);
    scrollChat();
  }
  return wrapper;
}

function typeOut(node, text) {
  const words = text.split(/(\s+)/);
  let i = 0;
  node.textContent = '';
  const step = () => {
    if (i >= words.length) {
      scrollChat();
      return;
    }
    node.textContent += words[i++];
    scrollChat();
    setTimeout(step, 22);
  };
  step();
}

function addTyping() {
  const wrap = document.createElement('div');
  wrap.className = 'msg ai';
  wrap.id = 'typingMsg';
  wrap.innerHTML = `<div class="who">${persona().label}</div><div class="typing"><i></i><i></i><i></i></div>`;
  chatEl().appendChild(wrap);
  scrollChat();
  return wrap;
}

/* ───────────────────── core state helpers ───────────────────── */

function setOrb(mode, label) {
  orb?.setMode(mode);
  const map = { idle: 'IDLE', listening: 'LISTENING', thinking: 'PROCESSING', speaking: 'SPEAKING', sleep: 'STANDBY' };
  $('#orbState').textContent = map[mode] || 'IDLE';
  if (label) $('#orbLabel').textContent = label;
  const levels = { idle: 0.15, listening: 0.62, thinking: 0.38, speaking: 0.95, sleep: 0.05 };
  wave?.set(levels[mode] ?? 0.2, mode === 'listening' ? '#4dffa8' : mode === 'thinking' ? '#b58cff' : '#35f0ff');
  $('#micChip').classList.toggle('on', mode === 'listening');
  $('#micChip').classList.toggle('warn', mode === 'thinking');
}

async function say(text, { ms = 0 } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return;
  // Replies are always spoken. A mute saved on an older visit must not turn the
  // character silent again, so the first reply of a session turns voice back on.
  if (!state.speak && !autoVoiced) {
    autoVoiced = true;
    state.speak = true;
    saveState();
    const toggle = $('#speakToggle');
    if (toggle) toggle.checked = true;
  }
  if (!state.speak) return;
  setOrb('speaking');
  const channel = $('#channel');
  channel?.classList.remove('is-off');
  channel?.classList.add('live');
  $('#caption').textContent = clean.replace(/\s+/g, ' ').slice(0, 210);
  await tts.speak(clean, {
    onError: (message) => {
      if (studioWarned) return;
      studioWarned = true;
      addMsg('sys', `Voice: ${message}`);
    },
  });
  channel?.classList.remove('live');
  setOrb('idle');
  if (ms) $('#latency').textContent = `${ms} ms`;
}

function remember(text) {
  if (state.memoryPaused) return null;
  const found = extractMemory(text);
  if (!found) return null;
  const entry = addMemory(found.text, found.kind);
  if (entry) refreshMemory();
  return entry;
}

/* ───────────────────── send pipeline ───────────────────── */

async function send(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return;

  lastActivity = Date.now();
  tts.cancel();

  addMsg('me', text);
  state.history.push({ role: 'user', text });
  $('#input').value = '';
  autosize($('#input'));

  // silent memory capture
  const learned = remember(text);

  const typing = addTyping();
  setOrb('thinking');
  $('#statusLine').textContent = `SYS · ${state.apiKey ? 'engine' : cloud.ready ? 'cloud worker' : 'local core'} · processing`;

  /* A slow engine must not look like a frozen app: the status line counts the
     wait, so the user sees that work is still going on. */
  const startedAt = Date.now();
  const ticker = setInterval(() => {
    const secs = Math.round((Date.now() - startedAt) / 1000);
    $('#statusLine').textContent = `SYS · waiting for an answer · ${secs}s`;
  }, 1000);

  let result;
  try {
    result = await respond(text, ctx);
  } catch (err) {
    result = { reply: `Core fault: ${err?.message || err}`, source: 'local', ms: 0 };
  }

  clearInterval(ticker);
  typing.remove();
  setOrb('idle');

  addMsg('ai', result.reply, {
    reveal: !result.image && !result.video,
    image: result.image,
    mime: result.mime,
    video: result.video,
  });
  state.history.push({ role: 'assistant', text: result.reply });
  saveState();
  trackSession(state.history);

  $('#latency').textContent = `${result.ms ?? 0} ms`;
  $('#statusLine').textContent = `SYS · ${
    result.source === 'engine' ? state.model : result.source === 'cloud' ? 'cloud worker' : result.source === 'skill' ? 'skill matrix' : result.source === 'mind' ? 'built-in mind' : result.source === 'local-ai' ? 'offline brain' : result.source === 'local-llm' ? 'built-in brain' : 'local core'
  }`;
  $('#netChip').classList.toggle('on', Boolean(state.apiKey));
  $('#netChip').querySelector('span').textContent = state.apiKey ? 'REMOTE ENGINE' : 'LOCAL BRAIN';

  if (learned) addMsg('sys', `Memory stored — “${learned.text}”`);

  say(result.reply, { ms: result.ms });

  if (result.sleep) setOrb('sleep');
}

/* ───────────────────── views ───────────────────── */

const DRAWER_VIEWS = {
  skills: 'SKILLS',
  agents: 'CHARACTER · AGENT TOWN',
  settings: 'SETTING',
  support: 'SUPPORT · CONTACT',
  mark: 'MARK LVII',
  history: 'HISTORY · SESSIONS',
};

function setTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));
}

function showView(name) {
  currentView = name;
  const inDrawer = name in DRAWER_VIEWS;
  $$('.node[data-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.dataset.view === name));
  $('#drawer').classList.toggle('is-open', inDrawer);
  $('#drawer').setAttribute('aria-hidden', String(!inDrawer));
  if (inDrawer) $('#drawerTitle').textContent = DRAWER_VIEWS[name];
  if (!inDrawer) setTab(name === 'memory' ? 'notes' : 'voice');
  if (name === 'memory') refreshMemory();
  if (name === 'skills') renderSkills();
  if (name === 'agents') town.deploy();
  if (name === 'chat') $('#input').focus();
  if (name === 'mark') renderMark();
  if (name === 'history') renderHistoryView();
  if (name === 'settings') telemetry.start(paintDiag);
  else telemetry.stop();
}

/* ───────────────────── sessions ───────────────────── */

function newChat() {
  if (state.history.length) trackSession(state.history);
  newSession();
  chatEl().innerHTML = '';
  $('#voiceBody')?.classList.remove('has-chat');
  state.history = [];
  saveState();
  addMsg('sys', 'New session — the last one is waiting in HISTORY.');
  showView('chat');
}

function renderHistoryView() {
  renderHistory({
    onNew: newChat,
    onOpen: (id) => {
      const session = getSession(id);
      if (!session) return;
      adoptSession(id);
      state.history = session.messages.map((m) => ({ ...m }));
      saveState();
      chatEl().innerHTML = '';
      $('#voiceBody')?.classList.add('has-chat');
      for (const message of session.messages) {
        addMsg(message.role === 'user' ? 'me' : 'ai', message.text);
      }
      addMsg('sys', `Session restored — ${session.count} turns.`);
      showView('chat');
    },
    onDelete: (id) => {
      deleteSession(id);
      renderHistoryView();
    },
  });
}

/* ───────────────────── memory view ───────────────────── */

function refreshMemory() {
  const list = $('#memoryList');
  const items = listMemories();
  list.innerHTML = '';
  if (!items.length) {
    list.innerHTML = '<li class="empty">NO ENTRIES · say “remember that …”</li>';
    return;
  }
  for (const m of items) {
    const li = document.createElement('li');
    li.className = 'memory-item';
    const span = document.createElement('span');
    span.textContent = m.text;
    const time = document.createElement('time');
    time.textContent = new Date(m.ts).toLocaleDateString([], { day: '2-digit', month: 'short' });
    const btn = document.createElement('button');
    btn.innerHTML = '×';
    btn.title = 'Forget';
    btn.addEventListener('click', () => {
      removeMemory(m.id);
      refreshMemory();
    });
    li.append(span, time, btn);
    list.appendChild(li);
  }
}

/* ───────────────────── skills view ───────────────────── */

const SKILL_PROMPTS = {
  greet: 'hello',
  identity: 'who are you',
  capabilities: 'what can you do',
  time: 'what is the time',
  date: "what's the date",
  play: 'play lo-fi beats',
  open: 'open youtube',
  youtube: 'youtube seas ai',
  search: 'search weather today',
  calc: 'calculate 128 * 4',
  timer: 'set a timer 1 minute',
  remember: 'remember that I prefer dark interfaces',
  'my-name': 'my name is Ali',
  'memory-check': 'what do you remember about me',
  'todo-add': 'add todo review the design',
  'todo-list': 'show my todos',
  device: 'system scan',
  briefing: 'brief me',
  focus: 'focus mode',
  commands: 'jarvis commands',
  diagnostics: 'diagnostics',
  'local-pack': 'local pack status',
  'local-brain': 'start local brain',
  clipboard: 'copy hello from Seas to the clipboard',
  'clipboard-read': 'read my clipboard',
  weather: 'weather',
  whatsapp: 'whatsapp 923001234567 saying hello',
  joke: 'tell me a joke',
  random: 'flip a coin',
  clear: 'clear the chat',
  forget: 'forget everything',
  sleep: 'good night',
};

function renderSkills() {
  const grid = $('#skillGrid');
  grid.innerHTML = '';
  for (const s of SKILLS) {
    const card = document.createElement('button');
    card.className = 'skill-card';
    card.type = 'button';
    const b = document.createElement('b');
    b.textContent = s.name;
    const span = document.createElement('span');
    span.textContent = s.desc;
    card.append(b, span);
    card.addEventListener('click', () => {
      showView('chat');
      send(SKILL_PROMPTS[s.id] || s.desc);
    });
    grid.appendChild(card);
  }
  renderTodos();
}

function renderTodos() {
  const list = $('#todoList');
  const todos = getTodos();
  list.innerHTML = '';
  if (!todos.length) {
    list.innerHTML = '<li class="empty">Nothing scheduled</li>';
    return;
  }
  for (const t of todos) {
    const li = document.createElement('li');
    li.className = t.done ? 'done' : '';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = t.done;
    box.addEventListener('change', () => {
      toggleTodo(t.id);
      renderTodos();
    });
    const span = document.createElement('span');
    span.textContent = t.text;
    const del = document.createElement('button');
    del.className = 'ghost-btn';
    del.textContent = '×';
    del.addEventListener('click', () => {
      removeTodo(t.id);
      renderTodos();
    });
    li.append(box, span, del);
    list.appendChild(li);
  }
}

/* ───────────────────── voice ───────────────────── */

let localMode = false;

function channelSay(text, live = true) {
  const channel = $('#channel');
  if (!channel) return;
  channel.classList.remove('is-off');
  channel.classList.toggle('live', live);
  $('#caption').textContent = text;
}

/* ── owner voice check ──
   Voice input only counts when the speaker is the owner. The print is made on
   this device and never leaves it. Typing is not affected. */

function ownerGateOn() {
  return Boolean(state.ownerLock) && owner.enrolled;
}

function paintOwner() {
  const box = $('#ownerLock');
  const strict = $('#ownerStrict');
  const out = $('#ownerState');
  if (box) box.checked = Boolean(state.ownerLock);
  if (strict) strict.value = String(state.ownerStrict || 90);
  const val = $('#ownerStrictVal');
  if (val) val.textContent = `${state.ownerStrict || 90}%`;
  if (!out) return;
  if (owner.enrolled) {
    const when = owner.data?.at ? new Date(owner.data.at).toLocaleDateString() : '';
    out.textContent = `Owner voice set${when ? ` (${when})` : ''} · ${owner.data.samples} samples · match level ${owner.strict}%.`;
  } else {
    out.textContent = 'Owner voice set nahi — mic dabate hi setup shuru hoga.';
  }
}

function ownerReject(score) {
  const pct = Math.round(score * 100);
  const line = $('#ownerScore');
  if (line) line.textContent = `Last voice: ${pct}% match · level ${owner.strict}% — jawab nahi diya.`;
  channelSay(`Not the owner (${pct}%) — ignored.`, false);
  addMsg('sys', `Awaz owner ki nahi lagi (${pct}% match, level ${owner.strict}%). Jawab nahi diya. Settings → OWNER VOICE se level kam kar sakte hain.`);
}

async function ownerOk(print, quiet = false) {
  if (!ownerGateOn()) return true;
  if (!print) {
    if (!quiet) channelSay('Voice check: awaz nahi mili — dobara bolein.', false);
    return false;
  }
  const score = owner.match(print);
  const pct = Math.round(score * 100);
  const line = $('#ownerScore');
  if (line) line.textContent = `Last voice: ${pct}% match · level ${owner.strict}%.`;
  if (score * 100 >= owner.strict) return true;
  if (quiet) {
    channelSay(`Not the owner (${pct}%) — ignored.`, false);
  } else {
    ownerReject(score);
  }
  return false;
}

let settingUpVoice = false;

async function voiceSetup() {
  if (settingUpVoice) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    addMsg('sys', 'Owner voice setup needs a microphone — this window cannot reach one.');
    return;
  }
  settingUpVoice = true;
  const btn = $('#ownerSetup');
  if (btn) btn.disabled = true;
  if (currentView !== 'chat') showView('chat');
  addMsg('sys', 'Owner voice setup shuru. 3 samples hain, har sample 3 second ka. Aaram se bolein: “Hey Seas, yeh meri awaz hai.”');

  const prints = [];
  try {
    for (let i = 1; i <= 3; i++) {
      channelSay(`Sample ${i} of 3 — speak now…`, true);
      setOrb('listening');
      const print = await owner.record(3000, (p) => channelSay(`Sample ${i} of 3 — ${Math.round(p * 100)}%`));
      setOrb('idle');
      if (!print) {
        addMsg('sys', 'Koi awaz nahi mili. Mic check karein, awaz thori oonchi karein, phir dobara koshish karein.');
        channelSay('Setup stopped — no voice captured.', false);
        return;
      }
      prints.push(print);
      await wait(450);
    }
    const agree = owner.enroll(prints);
    state.ownerLock = true;
    saveState();
    paintOwner();
    const pct = Math.round((agree || 0) * 100);
    addMsg(
      'sys',
      pct >= 80
        ? `Owner voice saved (${pct}% self-match). Ab sirf aap ki awaz sun kar jawab dunga.`
        : `Owner voice saved, lekin samples mein ${pct}% match tha. Behtar result ke liye “reset voice” kar ke shaant kamre mein dobara set karein.`
    );
    channelSay('Owner voice ready.', false);
  } finally {
    settingUpVoice = false;
    if (btn) btn.disabled = false;
    setOrb('idle');
  }
}

async function startLocalMic(auto = false) {
  const btn = $('#micBtn');
  if (state.ownerLock && !owner.enrolled) {
    voiceSetup();
    return;
  }
  if (!localStt.supported) {
    addMsg('sys', 'On-device speech needs a microphone and WebAssembly — typing still works.');
    return;
  }
  try {
    tts.cancel();
    await localStt.start();
    localMode = true;
    btn.classList.add('is-live');
    setOrb('listening');
    channelSay('Recording on this device — tap the mic again to stop');
    $('#micChip').querySelector('span').textContent = 'LOCAL MIC';
    if (auto) addMsg('sys', 'Cloud recognition is unavailable here — switched to the on-device speech model.');
  } catch (err) {
    addMsg('sys', `Microphone: ${err?.message || err}`);
    setOrb('idle');
  }
}

async function stopLocalMic() {
  const btn = $('#micBtn');
  const blob = await localStt.stop();
  localMode = false;
  btn.classList.remove('is-live');
  $('#micChip').querySelector('span').textContent = 'MIC IDLE';
  if (!blob) {
    channelSay('Nothing captured — hold a little longer.', false);
    setOrb('idle');
    return;
  }
  if (state.ownerLock) {
    channelSay('Checking your voice…');
    const print = await printOfBlob(blob);
    if (!(await ownerOk(print))) {
      setOrb('idle');
      return;
    }
  }
  setOrb('thinking');
  channelSay('Transcribing on this device…');
  try {
    const text = await localStt.transcribe(blob, (p) => {
      if (p.status === 'download') channelSay(`Loading the speech model ${p.pct}%…`);
      else if (p.status === 'ready') channelSay('Transcribing on this device…');
    });
    if (text) {
      channelSay('Heard you.');
      if (currentView !== 'chat') showView('chat');
      send(text);
    } else {
      channelSay('No speech detected.', false);
      addMsg('sys', 'No speech detected — try again a little closer to the mic.');
    }
  } catch (err) {
    channelSay('On-device speech failed.', false);
    addMsg('sys', `On-device speech failed: ${err?.message || err}`);
  } finally {
    setOrb('idle');
  }
}

let micCapture = null;

function dropCapture() {
  micCapture?.cancel();
  micCapture = null;
}

/** The mic runs beside speech recognition, so the same words can be checked
    against the owner print before they reach the brain. */
async function speakCheck(quiet = false) {
  const cap = micCapture;
  micCapture = null;
  if (!cap) return true;
  let print = null;
  try {
    print = await cap.stop();
  } catch {
    print = null;
  }
  if (!ownerGateOn()) return true;
  if (!print) {
    if (!quiet) addMsg('sys', 'Voice check: is baar awaz capture nahi hui — dobara bolein.');
    return false;
  }
  return ownerOk(print);
}

function initMic() {
  const btn = $('#micBtn');

  const onResult = async (text) => {
    const ok = await speakCheck();
    if (!ok) return;
    if (!text) return;
    if (currentView !== 'chat') showView('chat');
    send(text);
  };

  btn.addEventListener('click', async () => {
    if (localMode) {
      stopLocalMic();
      return;
    }
    if (stt.active) {
      stt.stop();
      dropCapture();
      btn.classList.remove('is-live');
      setOrb('idle');
      return;
    }
    if (!stt.supported) {
      startLocalMic();
      return;
    }
    if (state.ownerLock && !owner.enrolled) {
      voiceSetup();
      return;
    }
    tts.cancel();
    btn.classList.add('is-live');
    if (state.ownerLock) micCapture = owner.watch();
    const ok = stt.start({
      mode: 'command',
      onResult,
      onState: (s, code) => {
        if (s === 'ended' || s === 'error' || s === 'silent' || s === 'blocked') dropCapture();
        if (s === 'listening') {
          setOrb('listening');
          $('#channel').classList.remove('is-off');
          $('#caption').textContent = 'Listening…';
          $('#channel').classList.add('live');
          $('#micChip').querySelector('span').textContent = 'MIC LIVE';
          return;
        }
        btn.classList.remove('is-live');
        if (s === 'blocked') addMsg('sys', 'Microphone permission was denied for this page.');
        if (s === 'ended' || s === 'error' || s === 'silent' || s === 'blocked') setOrb('idle');
        if (s === 'error' && (code === 'network' || code === 'service-not-allowed')) {
          startLocalMic(true);
        }
      },
    });
    if (!ok) {
      btn.classList.remove('is-live');
      addMsg('sys', 'Could not open the microphone on this page.');
    }
  });

  if (!stt.supported) btn.title = 'Cloud recognition unavailable — tap for on-device speech';
}

let wakeActive = false;
let wakeCapture = null;

function syncWake() {
  if (!stt.supported) return;
  if (state.wake && !owner.enrolled && state.ownerLock) {
    // Hands-free without an owner print would answer anyone in the room.
    addMsg('sys', 'Wake word needs the owner voice first. Settings → OWNER VOICE → SET UP MY VOICE.');
    return;
  }
  if (state.wake && !wakeActive) {
    wakeActive = true;
    /* The mic is recorded beside the wake listener, so the phrase that follows
       “hey Seas” can be checked against the owner print before it is answered. */
    const armWake = () => {
      if (!ownerGateOn()) return;
      wakeCapture?.cancel();
      wakeCapture = owner.watch();
    };
    armWake();
    stt.start({
      mode: 'wake',
      onResult: async (text) => {
        const m = text.toLowerCase().match(/\b(hey\s+)?(seas|seez|seaz)\b(.*)/);
        if (!m) return;
        if (state.ownerLock) {
          const cap = wakeCapture;
          wakeCapture = null;
          const print = cap ? await cap.stop() : null;
          if (!(await ownerOk(print, true))) {
            armWake();
            return;
          }
        }
        const rest = (m[3] || '').replace(/^[,.\s]+/, '').trim();
        if (rest.length > 2) {
          if (currentView !== 'chat') showView('chat');
          send(rest);
        } else {
          setOrb('listening');
          addMsg('sys', 'Wake word detected — listening.');
          tts.speak('I am here.');
        }
      },
      onState: (s) => {
        if (s === 'listening') {
          $('#micChip').querySelector('span').textContent = 'WAKE ARMED';
          if (!wakeCapture) armWake();
        }
      },
    });
  } else if (!state.wake && wakeActive) {
    wakeActive = false;
    wakeCapture?.cancel();
    wakeCapture = null;
    stt.stop();
  }
}

/* ───────────────────── settings ───────────────────── */

function bindSettings() {
  $('#speakToggle').checked = state.speak;
  $('#listenToggle').checked = state.wake;
  $('#rate').value = state.rate;
  $('#pitch').value = state.pitch;
  $('#rateVal').textContent = Number(state.rate).toFixed(1);
  $('#pitchVal').textContent = Number(state.pitch).toFixed(1);
  $('#baseUrl').value = state.baseUrl;
  $('#model').value = state.model;
  $('#apiKey').value = state.apiKey;
  if ($('#voicePick')) $('#voicePick').value = state.voice || 'auto';

  /* Which voice speaks first. Every engine falls back to the next one, and the
     device voice is always last, so a reply is never silent. */
  const voiceEngine = $('#voiceEngine');
  if (voiceEngine) {
    voiceEngine.value = state.voiceEngine || 'auto';
    voiceEngine.addEventListener('change', () => {
      state.voiceEngine = voiceEngine.value || 'auto';
      saveState();
      const names = { auto: 'Auto', studio: 'Studio voice', offline: 'Offline voice', device: 'Device voice' };
      addMsg('sys', `Voice engine → ${names[state.voiceEngine] || state.voiceEngine}`);
      tts.speak('Voice engine set. Yeh Seas AI ki awaz hai.');
    });
  }

  /* Owner voice — the setup runs once, then only that voice is answered. */
  paintOwner();
  const ownerSetupBtn = $('#ownerSetup');
  if (ownerSetupBtn) {
    ownerSetupBtn.addEventListener('click', () => voiceSetup());
  }
  const ownerResetBtn = $('#ownerReset');
  if (ownerResetBtn) {
    ownerResetBtn.addEventListener('click', () => {
      owner.reset();
      paintOwner();
      const line = $('#ownerScore');
      if (line) line.textContent = '';
      addMsg('sys', 'Owner voice print delete ho gaya. Agli baar mic dabane par setup phir chalega.');
    });
  }
  const ownerLockBox = $('#ownerLock');
  if (ownerLockBox) {
    ownerLockBox.addEventListener('change', () => {
      state.ownerLock = ownerLockBox.checked;
      saveState();
      paintOwner();
      if (state.ownerLock && !owner.enrolled) voiceSetup();
      else addMsg('sys', state.ownerLock ? 'Owner lock ON — sirf aap ki awaz suni jayegi.' : 'Owner lock OFF — har awaz suni jayegi.');
    });
  }
  const ownerStrict = $('#ownerStrict');
  if (ownerStrict) {
    ownerStrict.addEventListener('input', () => {
      state.ownerStrict = Number(ownerStrict.value) || 90;
      owner.setStrict(state.ownerStrict);
      const val = $('#ownerStrictVal');
      if (val) val.textContent = `${state.ownerStrict}%`;
      saveState();
      paintOwner();
    });
  }

  /* Which brain answers. AUTO puts the offline model first and attaches it by
     itself the moment the download is complete. */
  const brainSeg = $('#brainSeg');
  const paintBrain = () => {
    if (!brainSeg) return;
    [...brainSeg.children].forEach((b) =>
      b.classList.toggle('is-active', b.dataset.brain === (state.brain || 'auto'))
    );
  };
  const refreshBrainState = async () => {
    const out = $('#brainState');
    if (!out) return;
    let up = false;
    try {
      up = await localStatus({ force: true });
    } catch {
      up = false;
    }
    if (up) {
      out.textContent = 'Offline model: attached — it answers first in AUTO, no internet needed.';
      return;
    }
    let boot = null;
    try {
      boot = await localBoot();
    } catch {
      boot = null;
    }
    if (boot?.phase === 'downloading') {
      out.textContent = `Offline model: downloading ${Math.round(Number(boot.percent) || 0)}% — AUTO attaches it when it is ready.`;
    } else if (boot?.phase === 'loading') {
      out.textContent = 'Offline model: loading — AUTO attaches it in a moment.';
    } else if (boot?.phase === 'error') {
      out.textContent = `Offline model: ${boot.error || 'stopped'} — AUTO resumes it on the next start.`;
    } else {
      out.textContent = state.apiKey
        ? 'Offline model: not on this PC yet — your API engine answers.'
        : 'Offline model: not on this PC yet — the built-in mind answers until it arrives.';
    }
  };
  paintBrain();
  refreshBrainState();
  if (brainSeg) {
    brainSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-brain]');
      if (!btn || btn.dataset.brain === (state.brain || 'auto')) return;
      state.brain = btn.dataset.brain;
      saveState();
      paintBrain();
      const names = {
        auto: 'AUTO · offline model, then cloud, then API',
        local: 'LOCAL MODEL · this PC only',
        api: 'API · your endpoint and key',
        cloud: 'CLOUD · the Seas worker',
      };
      addMsg('sys', `Brain → ${names[state.brain] || state.brain}`);
      tts.speak(`Brain set to ${btn.textContent.trim()}.`);
      refreshBrainState();
    });
  }

  const engineLine = () => {
    $('#engineState').textContent = state.apiKey
      ? `Engine linked → ${state.model} @ ${state.baseUrl}`
      : 'Running on the local core. No key needed, no data leaves this device.';
  };
  engineLine();

  const seg = $('#genderSeg');
  const paintGender = () => {
    [...seg.children].forEach((b) => b.classList.toggle('is-active', b.dataset.gender === state.gender));
    const v = defaultVoice();
    $('#voiceInfo').textContent = v ? `engine voice · ${v.name} (${v.lang})` : 'engine voice · system default';
  };
  paintGender();
  setTimeout(paintGender, 600);

  seg.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-gender]');
    if (!btn || btn.dataset.gender === state.gender) return;
    state.gender = btn.dataset.gender;
    state.voiceURI = '';
    saveState();
    paintGender();
    orb?.setGender(state.gender);
    addMsg('sys', `Voice set to ${state.gender.toUpperCase()}`);
    tts.speak(`Voice calibrated. ${state.gender} voice online.`);
  });

  const lookSeg = $('#lookSeg');
  if (lookSeg) {
    const paintLook = () => [...lookSeg.children].forEach((b) => b.classList.toggle('is-active', b.dataset.look === state.look));
    paintLook();
    lookSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-look]');
      if (!btn || btn.dataset.look === state.look) return;
      state.look = btn.dataset.look;
      saveState();
      orb?.setLook(state.look);
      paintLook();
    });
  }

  const avatarGender = $('#avatarGender');
  if (avatarGender) {
    const paintAvatarGender = () =>
      [...avatarGender.children].forEach((b) => b.classList.toggle('is-active', b.dataset.gender === state.gender));
    paintAvatarGender();
    avatarGender.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-gender]');
      if (!btn || btn.dataset.gender === state.gender) return;
      state.gender = btn.dataset.gender;
      state.voiceURI = '';
      saveState();
      orb?.setGender(state.gender);
      paintAvatarGender();
      paintGender();
      addMsg('sys', `Character and voice set to ${state.gender.toUpperCase()}`);
    });
  }

  $('#speakToggle').addEventListener('change', (e) => {
    state.speak = e.target.checked;
    saveState();
    if (!state.speak) tts.cancel();
  });

  $('#listenToggle').addEventListener('change', (e) => {
    state.wake = e.target.checked;
    saveState();
    syncWake();
    paintAware();
  });

  const awareSwitch = $('#awernessSwitch');
  awareSwitch?.addEventListener('click', () => {
    state.wake = !state.wake;
    saveState();
    $('#listenToggle').checked = state.wake;
    paintAware();
    syncWake();
    addMsg('sys', state.wake ? 'Awerness armed — say “Hey Seas”.' : 'Awerness paused.');
  });

  const voicePick = $('#voicePick');
  if (voicePick) {
    voicePick.addEventListener('change', () => {
      state.voice = voicePick.value || 'auto';
      // "Device voice" in this list is the device engine, not a language.
      if (state.voice === 'system') state.voiceEngine = 'device';
      else if (state.voiceEngine === 'device') state.voiceEngine = 'auto';
      if (voiceEngine) voiceEngine.value = state.voiceEngine;
      saveState();
      const line =
        state.voice === 'system'
          ? 'Device voice selected — offline speaking.'
          : `Studio voice → ${voicePick.options[voicePick.selectedIndex].textContent}`;
      addMsg('sys', line);
      if (state.voice !== 'system') tts.speak('Voice set. Yeh Seas AI ki nayi awaz hai.');
    });
  }

  const voiceTest = $('#voiceTest');
  if (voiceTest) {
    voiceTest.addEventListener('click', async () => {
      const out = $('#voiceState');
      voiceTest.disabled = true;
      if (out) out.textContent = 'Testing voice…';
      try {
        const engines = await tts.testVoice();
        const names = { free: 'free studio voice', gemini: 'Gemini studio voice', device: 'device voice' };
        if (out) out.textContent = `Urdu: ${names[engines[0]] || engines[0]} · English: ${names[engines[1]] || engines[1]}`;
      } catch (err) {
        if (out) out.textContent = `Voice test failed — ${err?.message || 'unknown error'}`;
      } finally {
        voiceTest.disabled = false;
      }
    });
  }

  $('#rate').addEventListener('input', (e) => {
    state.rate = Number(e.target.value);
    $('#rateVal').textContent = state.rate.toFixed(1);
  });
  $('#pitch').addEventListener('input', (e) => {
    state.pitch = Number(e.target.value);
    $('#pitchVal').textContent = state.pitch.toFixed(1);
  });
  $('#rate').addEventListener('change', saveState);
  $('#pitch').addEventListener('change', saveState);

  $('#saveSettings').addEventListener('click', () => {
    state.baseUrl = $('#baseUrl').value.trim() || DEFAULTS.baseUrl;
    state.model = $('#model').value.trim() || DEFAULTS.model;
    state.apiKey = $('#apiKey').value.trim();
    if ($('#voicePick')) state.voice = $('#voicePick').value || 'auto';
    saveState();
    tts.lastError = '';
    engineLine();
    $('#netChip').classList.toggle('on', Boolean(state.apiKey));
    $('#netChip').querySelector('span').textContent = state.apiKey ? 'REMOTE ENGINE' : 'LOCAL BRAIN';
    addMsg('sys', state.apiKey ? `Engine saved · ${state.model}` : 'Engine cleared · local core active');
  });

  $('#resetSettings').addEventListener('click', () => {
    state.apiKey = '';
    state.baseUrl = DEFAULTS.baseUrl;
    state.model = DEFAULTS.model;
    state.voice = DEFAULTS.voice;
    saveState();
    $('#apiKey').value = '';
    $('#baseUrl').value = DEFAULTS.baseUrl;
    $('#model').value = DEFAULTS.model;
    if ($('#voicePick')) $('#voicePick').value = DEFAULTS.voice;
    tts.lastError = '';
    engineLine();
    $('#netChip').classList.remove('on');
    $('#netChip').querySelector('span').textContent = 'LOCAL BRAIN';
  });
}

/* ───────────────────── character, names & remembering ───────────────────── */

function paintPersona() {
  $$('#personaSeg button').forEach((b) => b.classList.toggle('is-active', b.dataset.persona === state.persona));
  const label = persona().label;
  if (label) $('#orbLabel').textContent = label;
}

function paintTone() {
  $$('#toneSeg button').forEach((b) => b.classList.toggle('is-active', b.dataset.tone === state.tone));
}

function bindCharacter() {
  const seg = $('#personaSeg');
  const nameInput = $('#assistantName');
  const userInput = $('#userName');
  const pause = $('#pauseMemory');
  if (!seg || !nameInput || !userInput || !pause) return;

  nameInput.value = state.assistantName || '';
  userInput.value = state.userName || '';
  pause.checked = Boolean(state.memoryPaused);
  paintPersona();

  seg.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-persona]');
    if (!btn || btn.dataset.persona === state.persona) return;
    state.persona = btn.dataset.persona;
    saveState();
    paintPersona();
    tts.cancel();
    addMsg('sys', `Character set to ${btn.textContent.trim()} — ${persona().greeting}`);
    tts.speak(persona().greeting);
  });

  const commitName = () => {
    state.assistantName = nameInput.value.trim().slice(0, 14);
    saveState();
    paintPersona();
    if (state.assistantName) addMsg('sys', `You can call me ${state.assistantName}.`);
  };
  nameInput.addEventListener('change', commitName);
  nameInput.addEventListener('blur', commitName);

  const commitUser = () => {
    state.userName = userInput.value.trim();
    saveState();
    if (!state.userName) return;
    addMemory(`Name: ${state.userName}`, 'manual');
    refreshMemory();
    addMsg('sys', `Noted — I will call you ${state.userName}.`);
  };
  userInput.addEventListener('change', commitUser);
  userInput.addEventListener('blur', commitUser);

  pause.addEventListener('change', (e) => {
    state.memoryPaused = e.target.checked;
    saveState();
    addMsg(
      'sys',
      state.memoryPaused
        ? 'Remembering paused — nothing new is stored until you switch it back on.'
        : 'Remembering on again.'
    );
  });

  const tones = $('#toneSeg');
  tones?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tone]');
    if (!btn || btn.dataset.tone === state.tone) return;
    state.tone = btn.dataset.tone;
    saveState();
    paintTone();
    const t = tone();
    addMsg('sys', `Emotional tone: ${t.label} — ${t.line}.`);
  });
  paintTone();
}

/* ───────────────────── push-to-talk ───────────────────── */

let pttDown = false;

function pttStart() {
  if (pttDown) return;
  pttDown = true;
  $('#pttChip')?.classList.add('is-on');
  showView('chat');
  if (!stt.active && !localMode) $('#micBtn').click();
}

function pttStop() {
  if (!pttDown) return;
  pttDown = false;
  $('#pttChip')?.classList.remove('is-on');
  if (localMode) stopLocalMic();
  else if (stt.active) {
    stt.stop();
    $('#micBtn').classList.remove('is-live');
    setOrb('idle');
  }
}

function pttToggle() {
  if (pttDown) pttStop();
  else pttStart();
}

/* ───────────────────── interface scale ───────────────────── */

function applyZoom() {
  const z = Math.max(0.8, Math.min(1.6, Number(state.zoom) || 1));
  document.documentElement.style.zoom = z === 1 ? '' : String(z);
}

/* ───────────────────── awerness switch ───────────────────── */

function paintAware() {
  const sw = $('#awernessSwitch');
  if (!sw) return;
  sw.classList.toggle('is-on', Boolean(state.wake));
  sw.setAttribute('aria-pressed', String(Boolean(state.wake)));
}

/* ───────────────────── diagnostics ───────────────────── */

const telemetry = createTelemetry({ pingUrl: 'assets/favicon.svg' });

function paintDiag(s) {
  const diag = $('#diag');
  if (!diag) return;
  const rows = {
    load: { text: `${s.load}%`, pct: s.load, warn: s.load > 55 },
    mem: { text: s.memLabel, pct: s.memRatio, warn: s.memRatio != null && s.memRatio > 82 },
    net: {
      text: s.rtt != null ? `${s.rtt} ms` : 'offline',
      pct: s.rtt != null ? Math.max(8, 100 - Math.min(100, s.rtt / 2.5)) : 4,
      warn: s.rtt == null || s.rtt > 260,
    },
    fps: { text: `${s.fps} fps`, pct: Math.min(100, (s.fps / 60) * 100), warn: s.fps < 20 },
  };
  for (const [k, r] of Object.entries(rows)) {
    const row = diag.querySelector(`[data-k="${k}"]`);
    if (!row) continue;
    row.querySelector('strong').textContent = r.text;
    const bar = row.querySelector('.meter > b');
    bar.style.width = `${r.pct == null ? 0 : Math.max(r.pct > 0 ? 3 : 0, Math.round(r.pct))}%`;
    bar.classList.toggle('is-warn', Boolean(r.warn));
  }
  const note = $('#diagNote');
  if (note) {
    note.textContent = `${s.cores || '?'} threads · ${
      s.deviceMemory ? `${s.deviceMemory} GB device` : 'device memory n/a'
    } · session ${s.uptimeLabel}`;
  }
}

/* ───────────────────── command console ───────────────────── */

let paletteItems = [];
let paletteIndex = 0;
let paletteOpen = false;

function paletteCommands() {
  const list = [
    {
      label: 'Start listening',
      hint: 'MIC',
      run: () => {
        showView('chat');
        $('#micBtn').click();
      },
    },
    { label: 'System diagnostics', hint: 'SETTING', run: () => showView('settings') },
    { label: 'Notes & memories', hint: 'NOTES', run: () => showView('memory') },
    { label: 'Skill matrix', hint: 'SKILLS', run: () => showView('skills') },
    { label: 'Agent town', hint: 'CHARACTER', run: () => showView('agents') },
    { label: 'Seas Watch — YouTube desk', hint: 'WATCH', run: () => window.seasWatch?.open() },
    { label: 'Session history', hint: 'HISTORY', run: () => showView('history') },
    { label: 'New chat session', hint: 'HISTORY', run: () => newChat() },
    { label: 'Clear transcript', hint: 'CHAT', run: () => $('#clearChat').click() },
    {
      label: state.gender === 'female' ? 'Switch to male voice' : 'Switch to female voice',
      hint: 'VOICE',
      run: () => {
        const next = state.gender === 'female' ? 'male' : 'female';
        $('#genderSeg').querySelector(`[data-gender="${next}"]`)?.click();
      },
    },
    {
      label: state.speak ? 'Mute spoken replies' : 'Unmute spoken replies',
      hint: 'VOICE',
      run: () => {
        state.speak = !state.speak;
        saveState();
        $('#speakToggle').checked = state.speak;
        if (!state.speak) tts.cancel();
        addMsg('sys', state.speak ? 'Voice output on.' : 'Voice output muted.');
      },
    },
    {
      label: state.wake ? 'Pause awerness' : 'Arm awerness — hey Seas',
      hint: 'WAKE',
      run: () => $('#awernessSwitch').click(),
    },
  ];

  for (const prompt of $$('.hub-list button').map((b) => b.dataset.prompt).filter(Boolean)) {
    list.push({
      label: prompt,
      hint: 'HUB',
      run: () => {
        showView('chat');
        send(prompt);
      },
    });
  }
  return list;
}

function setPaletteIndex(i) {
  const items = $$('#paletteList li');
  if (!items.length) return;
  paletteIndex = (i + items.length) % items.length;
  items.forEach((li, idx) => li.classList.toggle('is-active', idx === paletteIndex));
  items[paletteIndex].scrollIntoView({ block: 'nearest' });
}

function runPalette(i) {
  const cmd = paletteItems[i];
  closePalette();
  cmd?.run();
}

function renderPalette(query = '') {
  const q = query.trim().toLowerCase();
  paletteItems = paletteCommands().filter(
    (c) => !q || c.label.toLowerCase().includes(q) || String(c.hint).toLowerCase().includes(q)
  );
  paletteIndex = 0;
  const list = $('#paletteList');
  list.innerHTML = '';
  if (!paletteItems.length) {
    list.innerHTML = '<li class="palette-empty">No command matches that.</li>';
    return;
  }
  paletteItems.forEach((cmd, i) => {
    const li = document.createElement('li');
    if (i === 0) li.className = 'is-active';
    const btn = document.createElement('button');
    btn.type = 'button';
    const label = document.createElement('span');
    label.textContent = cmd.label;
    const hint = document.createElement('em');
    hint.className = 'p-hint';
    hint.textContent = cmd.hint || '';
    btn.append(label, hint);
    btn.addEventListener('mouseenter', () => setPaletteIndex(i));
    btn.addEventListener('click', () => runPalette(i));
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function openPalette() {
  paletteOpen = true;
  const box = $('#palette');
  box.classList.add('is-open');
  box.setAttribute('aria-hidden', 'false');
  const input = $('#paletteInput');
  input.value = '';
  renderPalette('');
  input.focus();
}

function closePalette() {
  paletteOpen = false;
  const box = $('#palette');
  box.classList.remove('is-open');
  box.setAttribute('aria-hidden', 'true');
}

$('#exploreBtn')?.addEventListener('click', openPalette);
$$('[data-palette-close]').forEach((el) => el.addEventListener('click', closePalette));

$('#paletteInput').addEventListener('input', (e) => renderPalette(e.target.value));
$('#paletteInput').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    setPaletteIndex(paletteIndex + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    setPaletteIndex(paletteIndex - 1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    runPalette(paletteIndex);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closePalette();
  }
});

/* ───────────────────── misc UI ───────────────────── */

function bindWindowControls() {
  const api = window.seasDesktop?.win;
  if (!api) return;
  document.body.classList.add('is-desktop');
  const [min, max, close] = $$('.win-btns button');
  min?.addEventListener('click', () => api.minimize());
  max?.addEventListener('click', () => api.maximize());
  close?.addEventListener('click', () => api.close());
  api.onMaximized?.((value) => max?.classList.toggle('is-max', value));
}

function autosize(el) {
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
}

/* ───────────────────── live headlines ───────────────────── */

async function loadHeadlines() {
  let items = [];
  try {
    items = await pcNews(3);
  } catch {
    items = [];
  }
  if (!items.length && cloud.ready) {
    try {
      const list = await cloud.news();
      items = list.slice(0, 3).map((title) => ({ title: String(title), source: 'live feed' }));
    } catch {
      return;
    }
  }
  if (!items.length) return;
  const cards = $$('#worldCards .wcard');
  items.slice(0, 3).forEach((item, i) => {
    const card = cards[i];
    if (!card) return;
    card.dataset.prompt = `Tell me more about this news: ${item.title}`;
    const head = card.querySelector('.wcard-head b');
    if (head) head.textContent = item.title.length > 78 ? `${item.title.slice(0, 78)}…` : item.title;
    const body = card.querySelector('.wcard-body p');
    if (body) body.textContent = `${item.source} · live headline. Tap to talk it through.`;
  });
  const date = $('#worldDate');
  if (date) date.textContent = `${date.textContent} · live`;
}

function tickClock() {
  const now = new Date();
  const worldDate = $('#worldDate');
  if (worldDate) {
    worldDate.textContent = now.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }
  const clock = $('#clock');
  if (clock) clock.textContent = now.toLocaleTimeString([], { hour12: false });
}

function bindComposer() {
  const input = $('#input');
  $('#composer').addEventListener('submit', (e) => {
    e.preventDefault();
    send(input.value);
  });
  input.addEventListener('input', () => autosize(input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input.value);
    }
  });

  $('#clearChat').addEventListener('click', () => newChat());

  $('#memoryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = $('#memoryInput').value;
    if (!val.trim()) return;
    addMemory(val, 'manual');
    $('#memoryInput').value = '';
    refreshMemory();
  });

  $('#wipeMemory').addEventListener('click', () => {
    wipeMemories();
    refreshMemory();
    addMsg('sys', 'Memory core wiped.');
  });

  $$('.quick button').forEach((b) => {
    b.addEventListener('click', () => {
      showView('chat');
      send(b.dataset.quick);
    });
  });

  $$('.node[data-view]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));

  const TAB_VIEWS = { voice: 'chat', notes: 'memory', history: 'history' };
  $$('.tab').forEach((t) =>
    t.addEventListener('click', () => showView(TAB_VIEWS[t.dataset.tab] || 'chat'))
  );

  $$('[data-close]').forEach((b) => b.addEventListener('click', () => showView('chat')));

  $('#channelX').addEventListener('click', () => $('#channel').classList.add('is-off'));

  $$('.wcard').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.wcard-arrow') && card.classList.contains('is-collapsed')) {
        card.classList.remove('is-collapsed');
        return;
      }
      showView('chat');
      send(card.dataset.prompt);
    });
  });

  $$('.hub-list button').forEach((b) =>
    b.addEventListener('click', () => {
      showView('chat');
      send(b.dataset.prompt);
    })
  );

  window.addEventListener('resize', drawWires);

  $('#taskForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = $('#taskInput').value;
    if (!val.trim()) return;
    $('#taskInput').value = '';
    town.assign(val);
  });

  $('#teamRun')?.addEventListener('click', () => {
    const val = $('#taskInput').value.trim();
    if (!val) return;
    $('#taskInput').value = '';
    town.assignTeam(val);
  });

  $('#deployTeam').addEventListener('click', () => {
    town.deploy();
    town.log('Command', 'team redeployed');
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (paletteOpen) closePalette();
      else openPalette();
      return;
    }
    if (paletteOpen) {
      if (e.key === 'Escape') closePalette();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) {
      e.preventDefault();
      if (e.key === '0') state.zoom = 1;
      else {
        const step = e.key === '-' || e.key === '_' ? -0.1 : 0.1;
        state.zoom = Math.max(0.8, Math.min(1.6, Number(state.zoom || 1) + step));
      }
      saveState();
      applyZoom();
      addMsg('sys', `Interface scale ${Math.round((Number(state.zoom) || 1) * 100)}% · Ctrl 0 resets.`);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      tts.cancel();
      setOrb('idle');
      $('#channel')?.classList.add('is-off');
      return;
    }
    if (e.code === 'Backquote' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.repeat) return;
      if (document.activeElement === $('#input') || document.activeElement === $('#paletteInput')) return;
      e.preventDefault();
      pttStart();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      $('#micBtn').click();
    }
    if (e.key === '/' && document.activeElement !== $('#input')) {
      e.preventDefault();
      showView('chat');
      $('#input').focus();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Backquote' && !e.ctrlKey && !e.metaKey && !e.altKey) pttStop();
  });

  /* The PC app registers the same key globally: when the window is not focused it
     arrives through this bridge as a start/stop toggle. */
  window.seasDesktop?.onPushToTalk?.(pttToggle);
}

/* ───────────────────── awerness behaviour ───────────────────── */

function paintAwareCard() {
  const note = $('#awareNote');
  if (!note) return;
  const on = [];
  if (state.awareGreet) on.push('greeting');
  if (state.awareIdle) on.push(`idle after ${state.awareIdleMin || 4} min`);
  if (state.awareFollow) on.push('follow-ups');
  if (state.awareWellness) on.push('wellness');
  if (state.awareClock) on.push('clock');
  note.textContent = on.length ? `Awareness: ${on.join(' · ')}.` : 'Awareness ke saare hisse off hain.';
}

function bindAwareness() {
  const map = {
    awareGreet: 'awareGreet',
    awareIdle: 'awareIdle',
    awareFollow: 'awareFollow',
    awareWellness: 'awareWellness',
    awareClock: 'awareClock',
  };
  for (const [id, key] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.checked = Boolean(state[key]);
    el.addEventListener('change', () => {
      state[key] = el.checked;
      saveState();
      paintAwareCard();
    });
  }

  const min = $('#awareIdleMin');
  const label = $('#awareIdleVal');
  if (min) {
    min.value = String(state.awareIdleMin || 4);
    if (label) label.textContent = String(state.awareIdleMin || 4);
    min.addEventListener('input', () => {
      if (label) label.textContent = min.value;
    });
    min.addEventListener('change', () => {
      state.awareIdleMin = Math.max(1, Math.min(20, Number(min.value) || 4));
      saveState();
      paintAwareCard();
    });
  }
  paintAwareCard();
}

function timeGreeting() {
  const h = new Date().getHours();
  const p = persona();
  if (p.id === 'gf') {
    if (h < 5) return 'It is late, jaan… why are you still awake?';
    if (h < 12) return 'Good morning, sleepyhead. Did you sleep properly?';
    if (h < 17) return 'Hey you — how is the day going so far?';
    if (h < 22) return 'Good evening. Tell me about your day, all of it.';
    return 'It is getting late… finish up and rest, okay?';
  }
  if (h < 5) return 'Late night again. I am here if you need something.';
  if (h < 12) return 'Good morning. Core is up — what is the first thing today?';
  if (h < 17) return 'Good afternoon. Everything is running quietly. What do you need?';
  if (h < 22) return 'Good evening. Want a quick summary of the day, or shall we just talk?';
  return 'It is late. Anything left before you stop for the night?';
}

function wellnessLine() {
  const h = new Date().getHours();
  const p = persona();
  if (p.id === 'gf') {
    if (h >= 23 || h < 5) return 'It is way past your bedtime. Close the laptop — I will be here tomorrow.';
    if (h >= 12 && h < 15) return 'Did you eat lunch, or are you running on tea again?';
    if (h < 11) return 'Did you have breakfast? Only water is not breakfast.';
    return 'You have been at it for a while. Stand up, stretch, drink some water — for me.';
  }
  if (h >= 23 || h < 5) return 'It is late. Whatever is left will still be here in the morning.';
  if (h >= 12 && h < 15) return 'A break and a proper lunch would do more for this than another hour of staring.';
  return 'You have been sitting a long time. Water, a stretch, then back to it.';
}

let lastNudge = 0;
let lastWellness = 0;
let lastFollow = 0;
let dayKey = new Date().toDateString();

function speakAware(line) {
  addMsg('ai', line);
  say(line);
  const caption = $('#caption');
  if (caption) caption.textContent = `AWARENESS · ${line.slice(0, 90)}`;
}

function awarenessTick() {
  if (document.body.classList.contains('is-locked') || document.hidden) return;
  if (tts.speaking || stt.active) return;
  const now = Date.now();
  const quiet = now - lastActivity;
  const p = persona();

  if (state.awareClock) {
    const today = new Date().toDateString();
    if (today !== dayKey) {
      dayKey = today;
      return speakAware(
        `New day — ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}. What is today about?`
      );
    }
  }

  if (state.awareWellness && quiet > 90 * 60000 && now - lastWellness > 90 * 60000) {
    lastWellness = now;
    lastNudge = now;
    return speakAware(wellnessLine());
  }

  if (state.awareFollow && quiet > Math.max(2, state.awareIdleMin || 4) * 60000 && now - lastFollow > 40 * 60000) {
    const open = getTodos().filter((t) => !t.done);
    if (open.length) {
      lastFollow = now;
      lastNudge = now;
      return speakAware(`Aap ne “${open[0].text}” note kiya tha — us par kuch karna hai, ya list se hata dein?`);
    }
  }

  if (!state.awareIdle) return;
  const gap = Math.max(1, Number(state.awareIdleMin) || 4) * 60000;
  if (quiet < gap || now - lastNudge < gap) return;
  lastNudge = now;
  const lines = {
    jarvis: 'Still here. Diagnostics idle, memory intact. Say the word.',
    assistant: 'Nothing pending on my side. Tell me what you need next.',
    mentor: 'You have been quiet for a while — no rush. I am here when you want to pick it back up.',
    friend: 'You went quiet on me. Everything good?',
    listener: 'I am still here. No need to fill the silence unless you want to.',
    gf: 'Hey… you got quiet. Everything okay, or are you just thinking about me?',
  };
  speakAware(lines[p.id] || lines.jarvis);
}

function startAwareness() {
  if (state.awareGreet) {
    setTimeout(() => {
      if (document.body.classList.contains('is-locked')) return;
      speakAware(timeGreeting());
    }, 9000);
  }
  setInterval(awarenessTick, 30000);
}

/* ───────────────────── live site config, account & modes ───────────────────── */

function applyAnnouncement() {
  const bar = $('#announceBar');
  const text = $('#announceText');
  if (!bar || !text) return;
  const a = site.announcement || {};
  if (!a.active || !String(a.text || '').trim()) {
    bar.classList.add('is-hidden');
    return;
  }
  text.textContent = a.text;
  bar.classList.remove('is-hidden');
  $('#announceClose')?.addEventListener('click', () => bar.classList.add('is-hidden'), { once: true });
}

function applyModes() {
  const enabled = new Set((site.modes?.enabled || []).map(String));
  if (!enabled.size) return;
  $$('#personaSeg button').forEach((b) => b.classList.toggle('is-hidden', !enabled.has(b.dataset.persona)));
  if (!enabled.has(state.persona)) {
    const fallback = enabled.has(site.modes?.default) ? site.modes.default : [...enabled][0];
    if (fallback) {
      state.persona = fallback;
      saveState();
    }
  }
  paintPersona();
}

function openSupport() {
  renderSupport();
  showView('support');
}

async function initSite() {
  const loaded = await loadSite();
  bindSupport();
  applyAnnouncement();
  applyModes();

  $('#acctSignIn')?.addEventListener('click', () => signIn());
  $('#acctSignOut')?.addEventListener('click', () => signOut());

  const avatar = $('#userAvatar');
  const openAccount = () => {
    showView('settings');
    setTimeout(() => $('#acctCard')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 140);
  };
  avatar?.addEventListener('click', openAccount);
  avatar?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') openAccount();
  });

  await initAuth({ base: loaded.base, cfg: { ...loaded.cfg.auth, live: loaded.live } });
  if (signedIn()) {
    const name = displayName().split(/\s+/)[0];
    if (name && !state.userName) {
      state.userName = name;
      saveState();
    }
  }
}

/* ───────────────────── start ───────────────────── */

function drawWires() {
  const row = $('.core-row');
  const svg = $('#wires');
  const orbPanel = $('.orb-panel');
  const nodes = $$('#nodes .node');
  if (!row || !svg || !orbPanel || !nodes.length) return;
  if (window.matchMedia('(max-width: 940px)').matches) {
    svg.innerHTML = '';
    return;
  }

  const r = row.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  const b = orbPanel.getBoundingClientRect();
  const px = b.left - r.left;
  const py = r.height / 2;
  const colors = ['#2f9bff', '#35e08d', '#ff4d6d', '#a9b7c6'];
  let out = '';

  nodes.forEach((n, i) => {
    const nb = n.getBoundingClientRect();
    const y = nb.top - r.top + nb.height / 2;
    const x1 = nb.right - r.left + 3;
    const xm = x1 + (px - x1) * 0.58;
    const c = colors[i] || '#2f9bff';
    const path = `M${x1} ${y} H${xm} L${px - 1} ${py}`;
    out += `<path d="${path}" fill="none" stroke="${c}" stroke-width="4" stroke-opacity=".07" stroke-linejoin="round"/>`;
    out += `<path d="${path}" fill="none" stroke="${c}" stroke-width="1.2" stroke-opacity=".55" stroke-linejoin="round"/>`;
    out += `<circle cx="${x1}" cy="${y}" r="1.7" fill="${c}"/>`;
  });

  out += `<circle cx="${px}" cy="${py}" r="20" fill="#2bd7f0" opacity=".07"/>`;
  out += `<circle cx="${px}" cy="${py}" r="9" fill="#2bd7f0" opacity=".14"/>`;
  out += `<circle cx="${px}" cy="${py}" r="3.2" fill="#7ff0ff"/>`;
  out += `<circle cx="${px}" cy="${py}" r="1" fill="#ffffff"/>`;

  svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  svg.innerHTML = out;
}

function start() {
  orb = new Avatar($('#orb'), { gender: state.gender, look: state.look });
  new Starfield($('#starfield'));
  new Globe($('#globe'));
  wave = createWave($('#wave'));
  town = new AgentTown({ stage: $('#townAgents'), logEl: $('#townLog') });

  ctx.history = state.history;
  ctx.clearChat = () => {
    chatEl().innerHTML = '';
    state.history = [];
    saveState();
  };
  ctx.refreshMemory = refreshMemory;
  ctx.notify = (text) => {
    addMsg('sys', text);
    say(text);
  };
  ctx.timer = (ms, label) => {
    setTimeout(() => {
      addMsg('sys', `Timer finished — ${label}`);
      say(`Timer finished. ${label} is up.`);
      $('#caption').textContent = `TIMER · ${label} complete`;
    }, ms);
  };

  bindWindowControls();
  bindExtras();
  bindCharacter();
  bindAwareness();
  applyZoom();
  watchBuild();
  watchLocalBrain();
  const refreshBtn = $('#worldRefresh') || $('.panel.world .ph-actions button[title="Refresh"]');
  refreshBtn?.addEventListener('click', loadHeadlines);
  if (window.seasDesktop?.pc) loadHeadlines();
  bindComposer();
  bindSettings();
  initMark({ send, say, addMsg, syncWake });
  $('#markBtn')?.addEventListener('click', () => showView('mark'));
  $('#watchBtn')?.addEventListener('click', () => window.seasWatch?.open());
  $('#newChat')?.addEventListener('click', newChat);
  initMic();
  tickClock();
  setInterval(tickClock, 1000);
  setOrb('idle');

  // restore transcript
  const history = state.history.filter((m) => m.role === 'user' || m.role === 'assistant');
  if (history.length) {
    for (const m of history.slice(-14)) addMsg(m.role === 'user' ? 'me' : 'ai', m.text);
    addMsg('sys', 'Session restored from local archive.');
  } else {
    $('#voiceBody').classList.remove('has-chat');
  }

  const greetName = listMemories().find((m) => m.text.startsWith('Name:'));
  if (greetName) $('#orbLabel').textContent = 'SEAS';
  $('#statusLine').textContent = `SYS · ${state.apiKey ? state.model : 'local core'}`;
  $('#netChip').classList.toggle('on', Boolean(state.apiKey));
  $('#netChip').querySelector('span').textContent = state.apiKey ? 'REMOTE ENGINE' : 'LOCAL BRAIN';

  if (state.wake) syncWake();
  paintAware();
  paintDiag(telemetry.snapshot());

  // cloud worker: streaming brain, voice, ears, news, images
  cloud.detect().then((status) => {
    if (!status) return;
    const chip = $('#netChip');
    if (chip) {
      chip.classList.toggle('on', cloud.ready);
      chip.querySelector('span').textContent = cloud.ready ? 'CLOUD WORKER' : 'LOCAL BRAIN';
    }
    if (cloud.ready && !state.apiKey) {
      $('#statusLine').textContent = 'SYS · cloud worker';
      const line = $('#engineState');
      if (line) line.textContent = `Cloud worker connected (${cloud.info}) — brain, voice and ears run there.`;
    }
    addMsg('sys', cloud.ready ? `Cloud worker connected — ${cloud.info}.` : `Cloud worker online, but nothing is bound yet (${cloud.info}).`);
    loadHeadlines();
  });

  drawWires();
  setTimeout(drawWires, 120);
  window.addEventListener('load', drawWires);

  // awareness — speaks first: greeting, idle check-in, follow-up, wellness, clock
  startAwareness();
  initSite();
}

/* ───────────────────── menu, panels & floating mode ───────────────────── */

function bindExtras() {
  const menu = $$('.tb-menu button');
  const feedbackBtn = $('#feedbackBtn') || menu[0];
  const billingBtn = $('#billingBtn') || menu[1];
  const supportBtn = $('#supportBtn') || menu[2];

  feedbackBtn?.addEventListener('click', () => {
    showView('chat');
    const input = $('#input');
    input.value = 'Feedback: ';
    input.focus();
    autosize(input);
  });

  billingBtn?.addEventListener('click', () =>
    addMsg('sys', 'Seas AI is free — there is no billing attached to this copy.')
  );

  supportBtn?.addEventListener('click', () => openSupport());

  const floatBtn = $('.float-pill');
  const topApi = window.seasDesktop?.win?.setAlwaysOnTop;
  floatBtn?.addEventListener('click', async () => {
    if (!topApi) {
      addMsg('sys', 'Floating mode pins the window above other apps — that needs the Seas AI PC app.');
      return;
    }
    const next = !floatBtn.classList.contains('is-on');
    try {
      const on = await topApi(next);
      floatBtn.classList.toggle('is-on', Boolean(on));
      addMsg('sys', on ? 'Floating mode on — this window stays above other apps.' : 'Floating mode off.');
    } catch (err) {
      addMsg('sys', `Floating mode failed: ${err?.message || err}`);
    }
  });

  const fullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      return;
    }
    const pending = document.documentElement.requestFullscreen?.();
    if (pending?.catch) pending.catch(() => window.seasDesktop?.win?.maximize?.());
  };
  $$('.panel .ph-actions button[title="Expand"]').forEach((b) => b.addEventListener('click', fullscreen));

  const voicePanel = $('#voicePanel');
  $('.voice .ph-actions button[title="Collapse"]')?.addEventListener('click', () => {
    voicePanel?.classList.toggle('is-collapsed');
    setTimeout(drawWires, 80);
  });

  $('.voice .ph-actions button[title="Layout"]')?.addEventListener('click', () => {
    const on = document.body.classList.toggle('focus-layout');
    addMsg('sys', on ? 'Focus layout — the world panel is hidden.' : 'Full layout restored.');
    setTimeout(drawWires, 80);
  });

  $('.voice .ph-actions button[title="New"]')?.addEventListener('click', () => {
    $('#clearChat').click();
    showView('chat');
  });

  $('.composer .composer-ic[title="Attach"]')?.addEventListener('click', () => {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.txt,.md,.json,.csv,.log,.js,.ts,.py,.html,.css';
    picker.addEventListener('change', async () => {
      const file = picker.files?.[0];
      if (!file) return;
      if (file.size > 200 * 1024) {
        addMsg('sys', `${file.name} is larger than 200 KB — attach a smaller file.`);
        return;
      }
      const text = await file.text();
      const box = $('#input');
      box.value = `${box.value}${box.value ? '\n\n' : ''}[${file.name}]\n${text.slice(0, 12000)}`;
      autosize(box);
      box.focus();
      addMsg('sys', `${file.name} attached — ${Math.max(1, Math.round(file.size / 1024))} KB in the composer.`);
    });
    picker.click();
  });

  const hubTabs = $$('.hub-tabs button');
  hubTabs.forEach((btn, i) =>
    btn.addEventListener('click', () => {
      hubTabs.forEach((b) => b.classList.toggle('is-active', b === btn));
      $('#hubBlueprint')?.classList.toggle('is-hidden', i !== 0);
      $('#hubGesture')?.classList.toggle('is-hidden', i === 0);
    })
  );
}

/* ───────────────────── the offline brain boots itself ─────────────────────
   The PC app downloads the pack and starts llama-server by itself, so this only
   reports it: a line in the status bar and two chat notes (started, ready).
   Nothing to type, nothing to install by hand. */

async function watchLocalBrain() {
  if (!window.seasDesktop?.localBrainBoot) return;
  let bubble = null; // one line in the transcript, rewritten as the number moves
  let announced = '';

  const say = (text) => {
    if (bubble && bubble.isConnected) {
      bubble.textContent = text;
      scrollChat();
      return;
    }
    addMsg('sys', text);
    bubble = chatEl().lastElementChild?.querySelector('.bubble') || null;
  };

  const paint = async () => {
    const boot = await localBoot();
    if (!boot || !boot.phase || boot.phase === 'idle') return;

    const engineState = $('#engineState');
    const status = $('#statusLine');

    if (boot.phase === 'waiting') {
      announced = 'waiting';
      if (status) status.textContent = 'SYS · sign in';
      if (engineState) engineState.textContent = 'Sign in — offline brain download us ke baad shuru hota hai.';
      return;
    }

    if (boot.phase === 'downloading') {
      announced = 'downloading';
      const pct = Math.max(0, Math.min(99, Number(boot.percent) || 0));
      const total = Number(boot.totalMb) || 2100;
      const done = Number(boot.doneMb) || 0;
      say(
        `Offline brain: downloading Qwen2.5 3B — ${pct}% (${done} of ${total} MB). It starts by itself the moment the file is complete, so there is nothing to type.`
      );
      if (status) status.textContent = `SYS · offline brain ${pct}%`;
      if (engineState) engineState.textContent = `Offline brain download: ${pct}% — ${done} / ${total} MB`;
      return;
    }

    if (boot.phase === 'loading') {
      if (announced === 'downloading') say('Offline brain downloaded — loading the model now (a few seconds on first start).');
      if (status) status.textContent = 'SYS · offline brain starting';
      if (engineState) engineState.textContent = 'Offline brain downloaded — loading the model. First start takes a few seconds.';
      return;
    }

    if (boot.phase === 'ready') {
      if (announced === 'downloading' || announced === 'loading') {
        announced = 'ready';
        say('Offline brain ready — answers now come from this PC, with no internet and no API key.');
      }
      if (status) status.textContent = 'SYS · offline brain';
      if (engineState) engineState.textContent = 'Offline brain ready — every answer runs on this PC.';
      return;
    }

    if (boot.phase === 'error' && announced !== 'error') {
      announced = 'error';
      const line = bootLine(boot);
      if (line) say(line);
    }
  };

  await paint();
  const timer = setInterval(async () => {
    await paint();
    const boot = await localBoot();
    if (boot?.phase === 'ready' || boot?.phase === 'error') clearInterval(timer);
  }, 2500);
}

/* ───────────────────── live updates from the published build ─────────────────────
   version.json is written by the web build. Whenever the Cloudflare Pages
   deployment changes, the desktop app and the site reload into the new files
   by themselves — no reinstall. */

const BUILD_KEY = 'seas.build.id';

async function watchBuild() {
  const check = async () => {
    try {
      const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const label = $('#verLabel');
      if (data.version && label) label.textContent = `v${data.version}`;
      const build = String(data.build || '');
      if (!build) return;
      const seen = localStorage.getItem(BUILD_KEY);
      localStorage.setItem(BUILD_KEY, build);
      if (!seen || seen === build) return;
      const url = new URL(location.href);
      url.searchParams.set('b', build);
      location.replace(url.toString());
    } catch {
      /* offline — keep the running shell */
    }
  };
  await check();
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });

  /* A new service worker claims the page right after a deploy. Reload once so
     the new modules load instead of the old cached ones. */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      try {
        if (sessionStorage.getItem('seas.sw.reload')) return;
        sessionStorage.setItem('seas.sw.reload', '1');
      } catch {
        return;
      }
      location.reload();
    });
  }
}

/* go */
start();
