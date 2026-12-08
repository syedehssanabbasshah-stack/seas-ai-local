/* ══════════════════════════════════════════════
   sessions.js — conversation history, on this device
   Every chat is archived locally so a new session never
   loses the last one. Nothing is uploaded.
   ══════════════════════════════════════════════ */

const KEY = 'seas.sessions.v1';
const MAX = 40;

let activeId = null;

const uid = () => Math.random().toString(36).slice(2, 10);

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function persist(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch (err) {
    console.warn('[seas] session write failed', err);
  }
}

const clean = (messages) =>
  (messages || [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.text)
    .map((m) => ({ role: m.role, text: String(m.text) }));

/** Upsert the running conversation into the archive. */
export function trackSession(messages) {
  const msgs = clean(messages);
  if (!msgs.length) return null;
  const list = load();
  if (!activeId) activeId = uid();
  const first = msgs.find((m) => m.role === 'user');
  const title = String(first?.text || 'Untitled session')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  const entry = { id: activeId, title, ts: Date.now(), count: msgs.length, messages: msgs };
  const index = list.findIndex((s) => s.id === activeId);
  if (index >= 0) list[index] = entry;
  else list.push(entry);
  persist(list.sort((a, b) => a.ts - b.ts));
  return entry;
}

/** Start a fresh session — the next track creates a new entry. */
export function newSession() {
  activeId = null;
}

/** Continue writing into an existing archived session. */
export function adoptSession(id) {
  activeId = id || null;
}

export function listSessions() {
  return load().sort((a, b) => b.ts - a.ts);
}

export function getSession(id) {
  return load().find((s) => s.id === id) || null;
}

export function deleteSession(id) {
  persist(load().filter((s) => s.id !== id));
  if (activeId === id) activeId = null;
}

export function clearSessions() {
  persist([]);
  activeId = null;
}

/** Paint the HISTORY drawer view. */
export function renderHistory({ onOpen, onNew, onDelete } = {}) {
  const list = document.querySelector('#historyList');
  if (!list) return;
  const items = listSessions();
  const count = document.querySelector('#historyCount');
  if (count) count.textContent = String(items.length);

  list.innerHTML = '';
  if (!items.length) {
    list.innerHTML = '<li class="empty">NO SESSIONS YET · every conversation lands here.</li>';
    return;
  }

  for (const session of items) {
    const li = document.createElement('li');
    li.className = 'memory-item';

    const wrap = document.createElement('div');
    wrap.className = 'session-copy';
    const title = document.createElement('b');
    title.textContent = session.title;
    const meta = document.createElement('span');
    meta.textContent = `${new Date(session.ts).toLocaleDateString([], {
      day: '2-digit',
      month: 'short',
    })} · ${session.count} turns`;
    wrap.append(title, meta);

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'session-open';
    open.textContent = 'OPEN';
    open.addEventListener('click', () => onOpen?.(session.id));

    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '×';
    del.title = 'Delete session';
    del.addEventListener('click', () => onDelete?.(session.id));

    li.append(wrap, open, del);
    list.append(li);
  }

  if (onNew) {
    const newBtn = document.querySelector('#historyNew');
    if (newBtn && !newBtn.dataset.bound) {
      newBtn.dataset.bound = '1';
      newBtn.addEventListener('click', () => onNew());
    }
  }
}
