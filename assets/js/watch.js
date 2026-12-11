/* ══════════════════════════════════════════════
   watch.js — SEAS WATCH
   A YouTube desk that lives inside Seas AI:
   · search a topic or paste a link, play it here
   · resume where you stopped, queue what comes next
   · timestamped notes while it plays
   · AI BRIEF — the brain reads the title, channel and
     your notes, then tells you what to watch for
   Everything (queue, history, notes) stays on this device.
   ══════════════════════════════════════════════ */

import { state } from './state.js';
import { cloud } from './cloud.js?v=6';
import { respond } from './brain.js?v=8';
import { tts } from './voice.js?v=8';

const KEY = 'seas.watch.v1';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ───────────────────────── store ───────────────────────── */

const blank = () => ({ current: null, queue: [], recent: [], notes: [] });

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== 'object') return blank();
    return {
      current: saved.current || null,
      queue: Array.isArray(saved.queue) ? saved.queue : [],
      recent: Array.isArray(saved.recent) ? saved.recent : [],
      notes: Array.isArray(saved.notes) ? saved.notes : [],
    };
  } catch {
    return blank();
  }
}

let store = load();

function save() {
  try {
    store.queue = store.queue.slice(0, 30);
    store.recent = store.recent.slice(0, 40);
    store.notes = store.notes.slice(-300);
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('[seas] watch store write failed', err);
  }
}

const uid = () => Math.random().toString(36).slice(2, 9);

/* ───────────────────────── helpers ───────────────────────── */

function videoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/
  );
  return m ? m[1] : '';
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmt(t) {
  const s = Math.max(0, Math.floor(Number(t) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(sec).padStart(2, '0')}`;
}

const when = (ts) =>
  new Date(ts).toLocaleDateString([], { day: '2-digit', month: 'short' }) +
  ' · ' +
  new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function thumb(id) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
}

async function fetchMeta(id) {
  try {
    const res = await fetch(
      `https://noembed.com/embed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data && data.title) return { title: String(data.title), channel: String(data.author_name || '') };
    }
  } catch {
    /* offline or blocked: the title stays whatever we already had */
  }
  return { title: '', channel: '' };
}

/* ───────────────────────── player ───────────────────────── */

let player = null;
let ytReady = false;
let apiPromise = null;
let ticker = null;

function loadAPI() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('iframe api timeout')), 9000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => {
      clearTimeout(timer);
      reject(new Error('iframe api blocked'));
    };
    document.head.append(tag);
  });
  return apiPromise;
}

function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
}

function currentTime() {
  try {
    return player && ytReady ? Math.max(0, Math.floor(player.getCurrentTime() || 0)) : 0;
  } catch {
    return 0;
  }
}

function savePosition() {
  const cur = store.current;
  if (!cur) return;
  const pos = currentTime();
  if (!pos) return;
  const rec = store.recent.find((r) => r.id === cur.id);
  if (rec) rec.pos = pos;
  save();
}

function startTicker() {
  stopTicker();
  ticker = setInterval(savePosition, 4000);
}

function destroyPlayer() {
  stopTicker();
  try {
    player?.destroy?.();
  } catch {
    /* already gone */
  }
  player = null;
  ytReady = false;
}

function mountPlayer(vid, startAt = 0) {
  const host = $('#wPlayer');
  if (!host) return;
  destroyPlayer();
  host.innerHTML = '<div id="wFrame"></div>';
  const start = Math.max(0, Math.floor(startAt || 0));
  const vars = {
    autoplay: 1,
    rel: 0,
    modestbranding: 1,
    playsinline: 1,
    iv_load_policy: 3,
    cc_load_policy: 1,
    fs: 1,
    color: 'white',
    enablejsapi: 1,
    origin: location.origin,
    start,
  };
  loadAPI()
    .then((YT) => {
      player = new YT.Player('wFrame', {
        videoId: vid,
        host: 'https://www.youtube-nocookie.com',
        playerVars: vars,
        events: {
          onReady: (event) => {
            ytReady = true;
            setStatus(start > 3 ? `Resuming at ${fmt(start)}.` : 'Playing.');
            if (start > 3) event.target.seekTo(start, true);
            // Autoplay without a gesture is often blocked: tell the user to tap play.
            setTimeout(() => {
              try {
                if (player?.getPlayerState?.() !== 1 && player?.getPlayerState?.() !== 3) {
                  setStatus('Player ready — agar khud start na ho to play ▶ dabaein.');
                }
              } catch { /* noop */ }
            }, 1500);
            startTicker();
          },
          onStateChange: (event) => {
            if (event.data === 1) {
              setStatus('Playing.');
              startTicker();
            }
            if (event.data === 3) stopTicker();
            if (event.data === 2) {
              savePosition();
              stopTicker();
            }
            if (event.data === 0) {
              savePosition();
              stopTicker();
              playNext();
            }
          },
          onError: (event) => {
            const code = Number(event?.data);
            const why =
              code === 101 || code === 150
                ? 'Is video ke owner ne in-app play band rakha hai'
                : code === 100
                ? 'Video private ya delete ho chuki hai'
                : code === 2
                ? 'Video link ghalat hai'
                : `Player error ${code || 'unknown'}`;
            setStatus(`${why} — YouTube ↗ par khol dein.`);
            host.innerHTML = `<div class="watch-blocked"><img src="${thumb(vid)}" alt="" /><b>${esc(
              why
            )}</b><a class="watch-ghost" href="https://www.youtube.com/watch?v=${encodeURIComponent(
              vid
            )}&t=${start}" target="_blank" rel="noopener">OPEN ON YOUTUBE ↗</a></div>`;
          },
        },
      });
    })
    .catch(() => {
      host.innerHTML = `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(
        vid
      )}?autoplay=1&rel=0&start=${start}&playsinline=1" title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
      setStatus('Playing in basic mode — captions and resume need the full player.');
    });
}

function seek(seconds) {
  try {
    player?.seekTo?.(seconds, true);
    player?.playVideo?.();
  } catch {
    /* fallback player cannot seek */
  }
}

/* ───────────────────────── play + search ───────────────────────── */

function touchRecent(vid, meta, pos = 0) {
  const list = store.recent.filter((r) => r.id !== vid);
  const old = store.recent.find((r) => r.id === vid);
  list.unshift({
    id: vid,
    title: meta.title || old?.title || 'YouTube video',
    channel: meta.channel || old?.channel || '',
    at: Date.now(),
    pos: pos || old?.pos || 0,
  });
  store.recent = list.slice(0, 40);
}

function play(id, title = '', channel = '', alternatives = []) {
  const vid = videoId(id) || String(id || '').trim();
  if (!vid) return;
  const known = store.recent.find((r) => r.id === vid);
  const resume = known?.pos && known.pos > 8 ? known.pos : 0;
  store.current = {
    id: vid,
    title: title || known?.title || 'YouTube video',
    channel: channel || known?.channel || '',
  };
  touchRecent(vid, { title: store.current.title, channel: store.current.channel }, resume);
  save();
  renderNow();
  txState = readTx(vid);
  renderTranscript();
  setStatus('Loading player…');
  mountPlayer(vid, resume);

  if (!title) {
    fetchMeta(vid).then((meta) => {
      if (!meta.title || store.current?.id !== vid) return;
      store.current.title = meta.title;
      store.current.channel = meta.channel || store.current.channel;
      const rec = store.recent.find((r) => r.id === vid);
      if (rec) {
        rec.title = store.current.title;
        rec.channel = store.current.channel;
      }
      save();
      renderNow();
      renderRecent();
    });
  }

  if (alternatives.length) renderResults(alternatives, '');
  renderQueue();
  renderRecent();
  renderNotes();
  return vid;
}

function playNext() {
  while (store.queue.length) {
    const next = store.queue.shift();
    save();
    renderQueue();
    if (next?.id) {
      setStatus(`Up next — ${next.title || 'queued video'}`);
      play(next.id, next.title, next.channel);
      return;
    }
  }
}

async function search(raw) {
  const query = String(raw || '').trim();
  if (!query) return;
  const input = $('#wSearch');
  if (input) input.value = query;

  const direct = videoId(query);
  if (direct) return play(direct);

  setStatus(`Searching “${query}”…`);
  const results = [];

  try {
    await cloud.detect();
    if (cloud.ready) {
      const found = await cloud.youtube(query);
      if (found?.id) {
        results.push({ id: found.id, title: found.title || '', channel: found.channel || '' });
        for (const alt of found.alternatives || []) {
          if (alt?.id) results.push({ id: alt.id, title: alt.title || '', channel: '' });
        }
      }
    }
  } catch {
    /* worker not bound or refused: try the reader below */
  }

  if (!results.length) {
    try {
      const res = await fetch(
        `https://r.jina.ai/https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
        { signal: AbortSignal.timeout(14000) }
      );
      const text = await res.text();
      const re = /\[([^\]\n]{4,160})\]\((https?:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{11})[^)\s]*)\)/g;
      const seen = new Set();
      let hit;
      while ((hit = re.exec(text)) && results.length < 10) {
        if (seen.has(hit[3])) continue;
        seen.add(hit[3]);
        results.push({ id: hit[3], title: hit[1].replace(/\s+/g, ' ').trim(), channel: '' });
      }
    } catch {
      /* reader blocked too */
    }
  }

  if (!results.length) {
    renderResults([], query);
    setStatus('No in-app results for that. Paste a video link, or open YouTube in a tab.');
    return;
  }

  renderResults(results, query);
  setStatus(`${results.length} results — pick one.`);
  play(results[0].id, results[0].title, results[0].channel, results.slice(1));
}

/* ───────────────────────── notes ───────────────────────── */

function addNote() {
  const input = $('#wNoteInput');
  const text = String(input?.value || '').trim();
  if (!text) return;
  const cur = store.current;
  if (!cur) {
    setStatus('Play a video first, then the note gets its timestamp.');
    return;
  }
  store.notes.push({
    id: uid(),
    vid: cur.id,
    title: cur.title,
    t: currentTime(),
    text,
    ts: Date.now(),
  });
  input.value = '';
  save();
  renderNotes();
  setStatus(`Note saved at ${fmt(store.notes[store.notes.length - 1].t)}.`);
}

function exportNotes() {
  if (!store.notes.length) {
    setStatus('No notes to export yet.');
    return;
  }
  const groups = new Map();
  for (const n of store.notes) {
    if (!groups.has(n.vid)) groups.set(n.vid, []);
    groups.get(n.vid).push(n);
  }
  let md = `# Seas Watch — notes\n\n_Exported ${new Date().toLocaleString()}_\n`;
  for (const [vid, notes] of groups) {
    md += `\n## ${notes[0].title || vid}\n\nhttps://www.youtube.com/watch?v=${vid}\n\n`;
    for (const n of notes.sort((a, b) => a.t - b.t)) {
      md += `- \`${fmt(n.t)}\` — ${n.text}\n`;
    }
  }
  const blob = new Blob([md], { type: 'text/markdown' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `seas-watch-notes-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  setStatus('Notes exported.');
}

/* ───────────────────────── AI brief ───────────────────────── */

async function brief(question = '') {
  const cur = store.current;
  if (!cur) {
    setStatus('Play a video first — the brief needs something to read.');
    return;
  }
  const notes = store.notes
    .filter((n) => n.vid === cur.id)
    .slice(-14)
    .map((n) => `[${fmt(n.t)}] ${n.text}`)
    .join('\n');
  const ask = String(question || $('#wAsk')?.value || '').trim();
  const tx = txState?.id === cur.id ? txState : readTx(cur.id);
  const transcript = tx?.text ? tx.text.slice(0, 4500) : '';
  const prompt = [
    'You are Seas AI, sitting next to the user in the Seas Watch desk while a YouTube video plays.',
    `Video title: "${cur.title}"${cur.channel ? ` · channel: ${cur.channel}` : ''}.`,
    transcript ? `REAL transcript so far (timestamps):\n${transcript}` : '',
    notes ? `The user's timestamped notes so far:\n${notes}` : 'The user has not written any notes yet.',
    transcript
      ? 'Base your answer on the transcript above and quote timestamps that matter. Never invent a timestamp or a claim that is not in it.'
      : 'You cannot see the pixels yet, so never invent quotes, timestamps or claims about the video. Say what the title and notes imply, and suggest pressing DEEP WATCH for the real transcript.',
    ask ? `The user asks: ${ask}` : 'Give a short brief: what this is about, what to watch for, and one question worth keeping in mind.',
    'Answer in Roman Urdu (English technical words are fine), two to four spoken sentences. No markdown, no bullet points.',
  ]
    .filter(Boolean)
    .join('\n');

  setStatus('Thinking…');
  try {
    const result = await respond(prompt, { history: [] });
    const text = String(result?.reply || '').trim() || 'The brain returned nothing for that one.';
    const wrap = $('#wBriefWrap');
    const out = $('#wBrief');
    if (out) out.textContent = text;
    wrap?.classList.remove('is-hidden');
    if (state.speak) tts.speak(text, {});
    setStatus(`Brief ready · ${result?.source || 'local'}`);
    if ($('#wAsk')) $('#wAsk').value = '';
  } catch (err) {
    setStatus(`Brief failed: ${err?.message || err}`);
  }
}

/* ───────────────────────── captions + deep watch ───────────────────────── */

const txKey = (vid) => `seas.watch.tx.${vid}`;
let txState = null;

function readTx(vid) {
  try {
    const raw = localStorage.getItem(txKey(vid));
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || !Array.isArray(saved.cues) || !saved.cues.length) return null;
    if (saved.at && Date.now() - saved.at > 3 * 86400000) return null;
    return saved;
  } catch {
    return null;
  }
}

function saveTx(tx) {
  try {
    localStorage.setItem(
      txKey(tx.id),
      JSON.stringify({
        id: tx.id,
        title: tx.title || '',
        channel: tx.channel || '',
        description: String(tx.description || '').slice(0, 2000),
        source: tx.source || '',
        cues: (tx.cues || []).slice(0, 1200),
        text: String(tx.text || '').slice(0, 40000),
        at: Date.now(),
      })
    );
  } catch {
    /* storage full: the transcript still works for this session */
  }
}

const toSec = (s) => {
  const p = String(s).split(':').map(Number);
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
};

async function transcriptFor(cur, { refresh = false } = {}) {
  if (!refresh) {
    const hit = readTx(cur.id);
    if (hit) {
      txState = hit;
      renderTranscript();
      return hit;
    }
  }
  await cloud.detect();
  const tx = await cloud.transcript(cur.id);
  if (!tx || (!tx.text && !(tx.cues || []).length)) throw new Error(tx?.error || 'is video ke captions nahi mile');
  txState = tx;
  saveTx(tx);
  renderTranscript();
  return tx;
}

function renderTranscript() {
  const list = $('#wTx');
  if (!list) return;
  const q = String($('#wTxSearch')?.value || '').trim().toLowerCase();
  const cues = txState?.cues || [];
  list.innerHTML = '';
  if (!cues.length) {
    list.innerHTML = `<li class="watch-empty">${
      txState ? 'NO CAPTIONS FOR THIS ONE.' : 'DEEP WATCH dabaein — asli captions yahan aayengi.'
    }</li>`;
    return;
  }
  const shown = q ? cues.filter((c) => String(c.text || '').toLowerCase().includes(q)) : cues;
  if (!shown.length) {
    list.innerHTML = '<li class="watch-empty">Is word ke captions nahi mile.</li>';
    return;
  }
  for (const cue of shown.slice(0, 400)) {
    const li = document.createElement('li');
    li.className = 'watch-tx-line';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'watch-stamp';
    b.textContent = fmt(cue.t);
    b.addEventListener('click', () => {
      if (store.current?.id === txState?.id) seek(cue.t);
    });
    const span = document.createElement('span');
    span.textContent = cue.text;
    li.append(b, span);
    list.append(li);
  }
}

function deepLine(line) {
  const p = document.createElement('p');
  p.className = 'watch-deep-line';
  const head = /^(SUMMARY|CHAPTERS|KEY POINTS|ACTION)\s*:?\s*$/i.exec(line);
  if (head) {
    p.classList.add('is-head');
    p.textContent = head[1].toUpperCase();
    return p;
  }
  const re = /(\d{1,2}:\d{2}(?::\d{2})?)/g;
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m.index > last) p.append(document.createTextNode(line.slice(last, m.index)));
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'watch-stamp inline';
    b.textContent = m[1];
    b.addEventListener('click', () => seek(toSec(m[1])));
    p.append(b);
    last = m.index + m[1].length;
  }
  if (last < line.length) p.append(document.createTextNode(line.slice(last)));
  return p;
}

function renderDeep(text) {
  const out = $('#wBrief');
  if (!out) return;
  out.innerHTML = '';
  const lines = String(text || '')
    .split(/\n+/)
    .map((s) => s.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
  for (const line of lines) out.append(deepLine(line));
}

async function deepWatch() {
  const cur = store.current;
  if (!cur) {
    setStatus('Pehle koi video play karein.');
    return;
  }
  const wrap = $('#wBriefWrap');
  const out = $('#wBrief');
  wrap?.classList.remove('is-hidden');
  if (out) out.innerHTML = '<p class="watch-deep-line">Video dekh raha hoon…</p>';
  setStatus('Seas video khud dekh raha hai (audio + screen)…');

  // 1) The video model watches the real video: speech, on-screen text and demos.
  try {
    await cloud.detect();
    const seen = await cloud.watchVideo(cur.id, '');
    if (seen?.text) {
      renderDeep(seen.text);
      setStatus(`Deep watch ready · ${seen.model || 'video model'}`);
      if (state.speak) tts.speak(String(seen.text).slice(0, 700), {});
      return;
    }
  } catch (err) {
    setStatus(`Video model: ${err?.message || err} — captions se try kar raha hoon…`);
  }

  // 2) Fallback: real captions + the brain.
  let tx;
  try {
    tx = await transcriptFor(cur);
  } catch (err) {
    setStatus(`Video nahi dekh saka: ${err?.message || err}`);
    if (out) {
      out.textContent =
        'Video dekhne ke liye worker par GEMINI_API_KEY chahiye (Gemini YouTube URL seedha dekhta hai), aur captions bhi is network se nahi mile. Main title se guess karke analysis nahi banaunga — AI BRIEF se sirf title-based short brief le sakte hain.';
    }
    return;
  }

  if (out) out.innerHTML = '<p class="watch-deep-line">Transcript padh liya — brain se deep analysis…</p>';
  setStatus(`${tx.cues.length} captions mile · poora video padha ja raha hai…`);

  const lines = (tx.cues || [])
    .slice(0, 1200)
    .map((c) => `[${fmt(c.t)}] ${c.text}`)
    .join('\n')
    .slice(0, 26000);

  const prompt = [
    'You are Seas AI watching a YouTube video together with the user, like a friend sitting next to them in the Seas Watch desk.',
    `Video: "${cur.title}"${cur.channel ? ` · ${cur.channel}` : ''}. Link: https://www.youtube.com/watch?v=${cur.id}`,
    tx.description ? `Description:\n${String(tx.description).slice(0, 1200)}` : '',
    'REAL transcript with timestamps (this is what is actually said in the video — trust it over the title):',
    lines,
    'Read all of it before answering. Answer in Roman Urdu (English technical words are fine), plain text:',
    'SUMMARY: 3-4 sentences — video asal mein kis bare mein hai.',
    'CHAPTERS: 5-10 lines, har line "mm:ss — chhota title — us waqt kya ho raha hai".',
    'KEY POINTS: max 6 short lines, sirf woh cheezein jo video mein sach mein kahi gayi hain.',
    'ACTION: 2-4 practical steps jo user ab kar sakta hai (tools, settings, commands jo video mein dikhaye gaye).',
    'Never invent a timestamp or a claim that is not in the transcript. Agar transcript adhoora hai to saaf bata dein.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const result = await respond(prompt, { history: [] });
    const text = String(result?.reply || '').trim() || 'Brain ne kuch return nahi kiya.';
    renderDeep(text);
    setStatus(`Deep watch ready · ${tx.cues.length} captions · ${result?.source || 'local'}`);
    if (state.speak) tts.speak(text.slice(0, 700), {});
  } catch (err) {
    setStatus(`Deep watch fail: ${err?.message || err}`);
  }
}

/* ───────────────────────── render ───────────────────────── */

function setStatus(text) {
  const line = $('#wStatus');
  if (line) line.textContent = text || 'Ready.';
}

function renderNow() {
  const cur = store.current;
  const title = $('#wTitle');
  const channel = $('#wChannel');
  const open = $('#wOpen');
  if (title) title.textContent = cur?.title || 'Nothing playing';
  if (channel) channel.textContent = cur?.channel || (cur ? 'YouTube' : 'Search a topic or paste a link');
  if (open) {
    if (cur?.id) {
      open.href = `https://www.youtube.com/watch?v=${encodeURIComponent(cur.id)}`;
      open.hidden = false;
    } else {
      open.hidden = true;
    }
  }
}

function renderResults(items, query) {
  const list = $('#wResults');
  if (!list) return;
  list.innerHTML = '';
  if (!items.length) {
    if (!query) return;
    const li = document.createElement('li');
    li.className = 'watch-empty';
    const link = document.createElement('a');
    link.className = 'watch-ghost';
    link.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = `OPEN “${query}” ON YOUTUBE ↗`;
    li.append(link);
    list.append(li);
    return;
  }
  for (const item of items.slice(0, 10)) {
    const li = document.createElement('li');
    li.className = 'watch-result';
    li.innerHTML = `<img src="${thumb(item.id)}" alt="" loading="lazy" /><div><b>${esc(
      item.title || item.id
    )}</b><span>${esc(item.channel || 'YouTube')}</span></div>`;
    li.tabIndex = 0;
    const open = () => play(item.id, item.title, item.channel);
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
    list.append(li);
  }
}

function renderQueue() {
  const list = $('#wQueue');
  if (!list) return;
  list.innerHTML = '';
  if (!store.queue.length) {
    list.innerHTML = '<li class="watch-empty">QUEUE EMPTY · use + QUEUE on a playing video.</li>';
    return;
  }
  store.queue.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'watch-item';
    li.innerHTML = `<div><b>${index + 1}. ${esc(item.title || item.id)}</b><span>${esc(
      item.channel || 'YouTube'
    )}</span></div>`;
    const acts = document.createElement('div');
    acts.className = 'watch-item-acts';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.textContent = 'PLAY';
    playBtn.addEventListener('click', () => {
      store.queue.splice(index, 1);
      save();
      renderQueue();
      play(item.id, item.title, item.channel);
    });
    const drop = document.createElement('button');
    drop.type = 'button';
    drop.textContent = '×';
    drop.title = 'Remove';
    drop.addEventListener('click', () => {
      store.queue.splice(index, 1);
      save();
      renderQueue();
    });
    acts.append(playBtn, drop);
    li.append(acts);
    list.append(li);
  });
}

function renderRecent() {
  const list = $('#wRecent');
  if (!list) return;
  list.innerHTML = '';
  if (!store.recent.length) {
    list.innerHTML = '<li class="watch-empty">NOTHING WATCHED YET.</li>';
    return;
  }
  for (const item of store.recent) {
    const li = document.createElement('li');
    li.className = 'watch-item is-clickable';
    li.innerHTML = `<div><b>${esc(item.title || item.id)}</b><span>${esc(
      item.channel || 'YouTube'
    )} · ${when(item.at)}${item.pos ? ` · resume ${fmt(item.pos)}` : ''}</span></div>`;
    li.tabIndex = 0;
    const open = () => play(item.id, item.title, item.channel);
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') open();
    });
    list.append(li);
  }
}

function renderNotes() {
  const list = $('#wNotes');
  if (!list) return;
  list.innerHTML = '';
  const notes = [...store.notes].sort((a, b) => b.ts - a.ts);
  if (!notes.length) {
    list.innerHTML = '<li class="watch-empty">NO NOTES YET · type below while it plays.</li>';
    return;
  }
  for (const note of notes) {
    const li = document.createElement('li');
    li.className = 'watch-note';
    li.innerHTML = `<button type="button" class="watch-stamp" title="Jump to this second">${fmt(
      note.t
    )}</button><div><b>${esc(note.text)}</b><span>${esc(
      note.title || note.vid
    )} · ${when(note.ts)}</span></div><button type="button" class="watch-drop" title="Delete note">×</button>`;
    li.querySelector('.watch-stamp')?.addEventListener('click', () => {
      if (store.current?.id === note.vid) seek(note.t);
      else play(note.vid, note.title, '');
    });
    li.querySelector('.watch-drop')?.addEventListener('click', () => {
      store.notes = store.notes.filter((n) => n.id !== note.id);
      save();
      renderNotes();
    });
    list.append(li);
  }
}

/* ───────────────────────── shell ───────────────────────── */

function ensureCSS() {
  if (document.querySelector('link[data-seas-watch]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'assets/css/watch.css?v=2';
  link.dataset.seasWatch = '';
  document.head.append(link);
}

function mountNode() {
  const nodes = $('#nodes');
  if (!nodes || nodes.querySelector('[data-watch-open]')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'node n-watch';
  btn.dataset.watchOpen = '';
  btn.innerHTML =
    '<span class="node-ic"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg></span><b>WATCH</b><i class="node-port"></i>';
  btn.addEventListener('click', open);
  nodes.append(btn);
}

function mountUI() {
  if ($('#seasWatch')) return;
  const wrap = document.createElement('div');
  wrap.className = 'watch-overlay';
  wrap.id = 'seasWatch';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `
    <div class="watch-scrim" data-wclose></div>
    <div class="watch-card" role="dialog" aria-modal="true" aria-label="Seas Watch">
      <header class="watch-head">
        <div><b>SEAS WATCH</b><span>YouTube desk · player, notes, AI brief</span></div>
        <div class="watch-head-acts">
          <button type="button" class="watch-ghost" id="wDeepBtn">DEEP WATCH</button>
          <button type="button" class="watch-ghost" id="wBriefBtn">AI BRIEF</button>
          <button type="button" class="watch-x" data-wclose aria-label="Close">✕</button>
        </div>
      </header>

      <form class="watch-search" id="wForm">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="wSearch" placeholder="Search YouTube or paste a link…" autocomplete="off" spellcheck="false" />
        <button type="submit">SEARCH</button>
      </form>

      <div class="watch-body">
        <div class="watch-stage">
          <div class="watch-player" id="wPlayer">
            <div class="watch-placeholder"><b>WATCH ANYTHING</b><span>Search a topic, or paste a YouTube link. Playback, resume and notes stay on this device.</span></div>
          </div>
          <div class="watch-now">
            <div><b id="wTitle">Nothing playing</b><span id="wChannel"></span></div>
            <div class="watch-now-acts">
              <button type="button" class="watch-ghost" id="wQueueBtn">+ QUEUE</button>
              <a class="watch-ghost" id="wOpen" target="_blank" rel="noopener" hidden>YOUTUBE ↗</a>
            </div>
          </div>
          <p class="watch-status" id="wStatus">Ready.</p>

          <div class="watch-brief is-hidden" id="wBriefWrap">
            <b>AI BRIEF</b>
            <p id="wBrief"></p>
            <div class="watch-ask">
              <input id="wAsk" placeholder="Ask about this video…" autocomplete="off" />
              <button type="button" id="wAskBtn">ASK</button>
            </div>
          </div>

          <ul class="watch-results" id="wResults"></ul>
        </div>

        <aside class="watch-side">
          <div class="watch-tabs" role="tablist">
            <button type="button" class="is-active" data-wtab="notes">NOTES</button>
            <button type="button" data-wtab="queue">QUEUE</button>
            <button type="button" data-wtab="recent">RECENT</button>
            <button type="button" data-wtab="transcript">CAPTIONS</button>
          </div>
          <div class="watch-pane" data-wpane="notes">
            <div class="watch-note-form">
              <input id="wNoteInput" placeholder="Note at the current second…" autocomplete="off" />
              <button type="button" id="wNoteAdd">ADD</button>
            </div>
            <ul class="watch-list" id="wNotes"></ul>
            <button type="button" class="watch-ghost wide" id="wExport">EXPORT NOTES .MD</button>
          </div>
          <div class="watch-pane is-hidden" data-wpane="queue">
            <ul class="watch-list" id="wQueue"></ul>
            <p class="watch-hint">The next one starts on its own when this one ends.</p>
          </div>
          <div class="watch-pane is-hidden" data-wpane="recent">
            <ul class="watch-list" id="wRecent"></ul>
            <button type="button" class="watch-ghost wide" id="wClearRecent">CLEAR HISTORY</button>
          </div>
          <div class="watch-pane is-hidden" data-wpane="transcript">
            <div class="watch-note-form">
              <input id="wTxSearch" placeholder="Search captions…" autocomplete="off" />
            </div>
            <ul class="watch-list" id="wTx"></ul>
            <p class="watch-hint">Kisi timestamp par click karein to video wahan se chalegi.</p>
          </div>
        </aside>
      </div>
    </div>`;
  document.body.append(wrap);
  bind();
  renderNow();
  renderNotes();
  renderQueue();
  renderRecent();
  renderResults([], '');
  renderTranscript();
}

function bind() {
  const overlay = $('#seasWatch');
  if (!overlay) return;

  $('#wForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    search($('#wSearch')?.value);
  });
  $$('[data-wclose]').forEach((el) => el.addEventListener('click', close));
  $('#wDeepBtn')?.addEventListener('click', () => deepWatch());
  $('#wBriefBtn')?.addEventListener('click', () => brief());
  $('#wTxSearch')?.addEventListener('input', () => renderTranscript());
  $('#wAskBtn')?.addEventListener('click', () => brief($('#wAsk')?.value));
  $('#wAsk')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      brief($('#wAsk').value);
    }
  });
  $('#wNoteAdd')?.addEventListener('click', addNote);
  $('#wNoteInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addNote();
    }
  });
  $('#wExport')?.addEventListener('click', exportNotes);
  $('#wClearRecent')?.addEventListener('click', () => {
    store.recent = [];
    save();
    renderRecent();
    setStatus('Watch history cleared.');
  });
  $('#wQueueBtn')?.addEventListener('click', () => {
    const cur = store.current;
    if (!cur) {
      setStatus('Nothing is playing to queue.');
      return;
    }
    if (store.queue.some((q) => q.id === cur.id)) {
      setStatus('Already in the queue.');
      return;
    }
    store.queue.push({ id: cur.id, title: cur.title, channel: cur.channel });
    save();
    renderQueue();
    setStatus('Added to the queue.');
  });
  $$('[data-wtab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      $$('[data-wtab]').forEach((t) => t.classList.toggle('is-active', t === tab));
      $$('[data-wpane]').forEach((pane) =>
        pane.classList.toggle('is-hidden', pane.dataset.wpane !== tab.dataset.wtab)
      );
    })
  );
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      overlay.classList.contains('is-open') ? close() : open();
    } else if (e.key === 'Escape' && overlay.classList.contains('is-open')) {
      close();
    }
  });
}

function open() {
  mountUI();
  const overlay = $('#seasWatch');
  overlay?.classList.add('is-open');
  overlay?.setAttribute('aria-hidden', 'false');
  setTimeout(() => $('#wSearch')?.focus(), 80);
}

function close() {
  const overlay = $('#seasWatch');
  overlay?.classList.remove('is-open');
  overlay?.setAttribute('aria-hidden', 'true');
  savePosition();
}

function boot() {
  ensureCSS();
  mountNode();
  mountUI();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

/* Reachable from the skill matrix, the command console and the wake word. */
window.seasWatch = { open, close, search, play, brief, deep: deepWatch, transcript: () => transcriptFor(store.current || {}), note: addNote };
