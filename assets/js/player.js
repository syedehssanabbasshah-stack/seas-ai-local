/* ══════════════════════════════════════════════
   player.js — SEAS PLAYER
   Ask for a song or a video. It opens here, in one
   small panel that stays over the app. The next
   videos sit beside it. By voice or by key: next,
   previous, pause, or a number from the list.
   ══════════════════════════════════════════════ */

import { cloud } from './cloud.js?v=6';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const list = [];
let index = -1;
let pinned = false;
let yt = null;
let ready = false;
let apiPromise = null;

/* ───────────────────────── tools ───────────────────────── */

function videoId(raw) {
  const s = String(raw || '').trim();
  const m =
    s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/) ||
    s.match(/^([\w-]{11})$/);
  return m ? m[1] : '';
}

const current = () => (index >= 0 ? list[index] : null);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function setState(text) {
  const el = $('#plState');
  if (el) el.textContent = text;
}

function ensureCSS() {
  if ($('link[data-seas-player]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'assets/css/player.css?v=1';
  link.dataset.seasPlayer = '';
  document.head.append(link);
}

/* ───────────────────────── playback ───────────────────────── */

function loadAPI() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('player api timeout')), 9000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => {
      clearTimeout(timer);
      reject(new Error('player api blocked'));
    };
    document.head.append(tag);
  });
  return apiPromise;
}

function destroy() {
  try {
    yt?.destroy?.();
  } catch {
    /* already gone */
  }
  yt = null;
  ready = false;
}

function paintPlay() {
  const btn = $('#plToggle');
  if (!btn) return;
  let playing = false;
  try {
    playing = ready && yt?.getPlayerState?.() === 1;
  } catch {
    playing = false;
  }
  btn.textContent = playing ? '❚❚' : '▶';
  btn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
}

function mount(id) {
  const host = $('#plFrame');
  if (!host) return;
  destroy();
  host.innerHTML = '<div id="plBox"></div>';
  setState('Loading video…');
  loadAPI()
    .then((API) => {
      yt = new API.Player('plBox', {
        videoId: id,
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3,
          fs: 1,
          color: 'white',
          enablejsapi: 1,
          origin: location.origin,
        },
        events: {
          onReady: () => {
            ready = true;
            setState('Playing.');
            paintPlay();
          },
          onStateChange: (event) => {
            if (event.data === 0) next();
            paintPlay();
          },
          onError: () => {
            setState('This video cannot play inside the app — use YOUTUBE ↗.');
            paintPlay();
          },
        },
      });
    })
    .catch(() => {
      host.innerHTML = `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(
        id
      )}?autoplay=1&rel=0&playsinline=1" title="Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
      setState('Playing in basic mode.');
    });
}

function paintList() {
  const el = $('#plList');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = '<li class="pl-empty">No videos in the list yet. Ask for a song or a video.</li>';
    return;
  }
  el.innerHTML = list
    .map(
      (v, i) => `<li class="${i === index ? 'is-active' : ''}">
        <button type="button" data-pl-pick="${i}">
          <i>${String(i + 1).padStart(2, '0')}</i>
          <span><b>${esc(v.title || 'Video')}</b>${v.channel ? `<em>${esc(v.channel)}</em>` : ''}</span>
        </button>
      </li>`
    )
    .join('');
  $$('[data-pl-pick]', el).forEach((b) =>
    b.addEventListener('click', () => playAt(Number(b.dataset.plPick)))
  );
}

function paintNow() {
  const v = current();
  const title = $('#plTitle');
  const chan = $('#plChannel');
  const open = $('#plOpen');
  if (title) title.textContent = v?.title || 'Nothing playing';
  if (chan) chan.textContent = v?.channel || (v ? 'YouTube' : '');
  if (open) {
    open.hidden = !v;
    open.href = v ? `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}` : '#';
  }
  paintList();
}

function add(entry) {
  const id = videoId(entry.id) || entry.id;
  if (!id) return -1;
  const known = list.findIndex((v) => v.id === id);
  if (known >= 0) {
    if (entry.title && !list[known].title) list[known].title = entry.title;
    return known;
  }
  list.push({ id, title: entry.title || '', channel: entry.channel || '' });
  return list.length - 1;
}

function playAt(i) {
  const v = list[i];
  if (!v) return;
  index = i;
  paintNow();
  mount(v.id);
}

/* ───────────────────────── shell ───────────────────────── */

function mountUI() {
  if ($('#seasPlayer')) return;
  ensureCSS();
  const wrap = document.createElement('div');
  wrap.className = 'pl is-hidden';
  wrap.id = 'seasPlayer';
  wrap.innerHTML = `
    <div class="pl-card" role="dialog" aria-label="Seas Player">
      <header class="pl-head">
        <b>SEAS PLAYER</b>
        <span id="plState">Ready.</span>
        <div class="pl-head-acts">
          <button type="button" id="plPin" title="Keep the player above the app">KEEP ON TOP</button>
          <button type="button" id="plClose" aria-label="Close">✕</button>
        </div>
      </header>

      <div class="pl-frame" id="plFrame">
        <div class="pl-idle"><b>ASK FOR ANYTHING</b><span>“Play Arijit Singh”, “TED talk on sleep”, or paste a YouTube link.</span></div>
      </div>

      <div class="pl-now">
        <div class="pl-now-txt"><b id="plTitle">Nothing playing</b><span id="plChannel"></span></div>
        <div class="pl-acts">
          <button type="button" id="plPrev" aria-label="Previous">⏮</button>
          <button type="button" id="plToggle" aria-label="Pause">❚❚</button>
          <button type="button" id="plNext" aria-label="Next">⏭</button>
          <a id="plOpen" target="_blank" rel="noopener" hidden>YOUTUBE ↗</a>
        </div>
      </div>

      <form class="pl-search" id="plForm">
        <input id="plInput" placeholder="Song, video or a link…" autocomplete="off" spellcheck="false" />
        <button type="submit">PLAY</button>
      </form>

      <ol class="pl-list" id="plList"></ol>
      <p class="pl-hint">N next · P previous · Space pause · 1–9 pick · Esc close</p>
    </div>`;
  document.body.append(wrap);
  bind();
  paintNow();
}

function bind() {
  $('#plForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('#plInput')?.value.trim();
    if (!q) return;
    $('#plInput').value = '';
    search(q);
  });
  $('#plClose')?.addEventListener('click', () => close(true));
  $('#plPin')?.addEventListener('click', () => {
    pinned = !pinned;
    $('#plPin')?.classList.toggle('is-on', pinned);
    setState(pinned ? 'Kept on top.' : 'Playing.');
  });
  $('#plNext')?.addEventListener('click', next);
  $('#plPrev')?.addEventListener('click', prev);
  $('#plToggle')?.addEventListener('click', toggle);

  document.addEventListener('keydown', (e) => {
    const wrap = $('#seasPlayer');
    if (!wrap || wrap.classList.contains('is-hidden')) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
    const key = e.key.toLowerCase();
    if (/^[1-9]$/.test(key)) {
      playAt(Number(key) - 1);
      e.preventDefault();
      return;
    }
    if (key === 'n') { next(); e.preventDefault(); return; }
    if (key === 'p') { prev(); e.preventDefault(); return; }
    if (key === ' ') { toggle(); e.preventDefault(); return; }
    if (key === 'escape') close();
  });
}

/* ───────────────────────── public actions ───────────────────────── */

function open(query = '') {
  mountUI();
  const wrap = $('#seasPlayer');
  wrap.classList.remove('is-hidden');
  if (String(query || '').trim()) search(query);
  else setState(current() ? 'Playing.' : 'Ready.');
}

function close(force = false) {
  if (pinned && !force) {
    setState('Player is kept on top. Press ✕ to close it.');
    return;
  }
  $('#seasPlayer')?.classList.add('is-hidden');
  if (force) {
    pinned = false;
    $('#plPin')?.classList.remove('is-on');
    try {
      yt?.pauseVideo?.();
    } catch {
      /* noop */
    }
  }
}

async function search(query) {
  const q = String(query || '').trim();
  if (!q) return;
  open();
  setState('Searching…');

  const direct = videoId(q);
  if (direct) {
    const i = add({ id: direct, title: 'Video' });
    playAt(i);
    return;
  }

  try {
    const data = await cloud.youtube(q);
    const mainId = videoId(data?.id) || data?.id;
    if (mainId) {
      const i = add({ id: mainId, title: data.title || q, channel: data.channel || '' });
      for (const alt of data.alternatives || []) add({ id: alt.id, title: alt.title });
      playAt(i);
      return;
    }
  } catch (err) {
    const why = String(err?.message || err);
    if (/sign in|login|401/i.test(why)) {
      setState('Sign in karein — phir video list aa jayegi. Ya link paste karein.');
      return;
    }
    /* worker offline or no result: fall back to the browser */
  }

  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  setState('No video list from the worker — YouTube search opened in a tab.');
}

function play(id, title = '', channel = '') {
  const vid = videoId(id) || id;
  if (!vid) return;
  open();
  const i = add({ id: vid, title: title || '', channel: channel || '' });
  playAt(i);
}

function next() {
  if (index + 1 >= list.length) {
    setState('End of the list. Ask for another song or video.');
    return;
  }
  playAt(index + 1);
}

function prev() {
  playAt(Math.max(0, index - 1));
}

function toggle() {
  if (!current()) {
    setState('Nothing playing. Ask for a song or video.');
    return;
  }
  if (!ready) {
    mount(current().id);
    return;
  }
  try {
    if (yt.getPlayerState() === 1) yt.pauseVideo();
    else yt.playVideo();
  } catch {
    mount(current().id);
  }
  setTimeout(paintPlay, 300);
}

function stop() {
  try {
    yt?.stopVideo?.();
  } catch {
    /* noop */
  }
  paintPlay();
}

window.seasPlayer = { open, close, search, play, next, prev, toggle, pause: stop, list };
