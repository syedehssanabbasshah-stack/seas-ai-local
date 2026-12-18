/* ══════════════════════════════════════════════
   voice.js — speech out (TTS) + speech in (STT)
   ══════════════════════════════════════════════ */

import { state, saveState } from './state.js';
import { cloud, pcmToWav } from './cloud.js?v=7';
import { isDesktop, pcRun } from './desktop.js';

const synth = window.speechSynthesis || null;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

/* ───────────────────────── TTS ───────────────────────── */

const MALE = /(male|daniel|david|guy|ryan|alex|aaron|arthur|fred|oliver|george|james|mark|tom|microsoft (david|guy|mark|ryan|george)|google uk english male)/i;
const FEMALE = /(female|samantha|victoria|karen|moira|tessa|fiona|serena|zira|susan|ava|jenny|aria|libby|sonia|natasha|hazel|microsoft (zira|hazel|aria|jenny|sonia|libby|natasha)|google uk english female|google us english)/i;

let cachedVoices = [];

function refreshVoices() {
  if (!synth) return [];
  cachedVoices = synth.getVoices().filter((v) => /^en/i.test(v.lang) || /^ur/i.test(v.lang));
  if (!cachedVoices.length) cachedVoices = synth.getVoices();
  return cachedVoices;
}

if (synth) {
  refreshVoices();
  synth.addEventListener?.('voiceschanged', refreshVoices);
}

export function voices() {
  return cachedVoices.length ? cachedVoices : refreshVoices();
}

export function defaultVoice() {
  const all = voices();
  if (!all.length) return null;

  const exact = state.voiceURI && all.find((v) => v.voiceURI === state.voiceURI);
  if (exact) return exact;

  const wantFemale = state.gender === 'female';
  const match = wantFemale ? FEMALE : MALE;
  const mismatch = wantFemale ? MALE : FEMALE;

  return (
    all.find((v) => /^en/i.test(v.lang) && match.test(v.name) && !mismatch.test(v.name)) ||
    all.find((v) => match.test(v.name) && !mismatch.test(v.name)) ||
    all.find((v) => /^en/i.test(v.lang)) ||
    all[0]
  );
}

/* Studio voice presets — free, no key. The worker maps each id to a natural
   native voice (urdu / english accents / hindi / arabic) and uses Gemini's
   studio voices instead when a GEMINI_API_KEY is connected. */
export const STUDIO_VOICES = ['auto', 'ur', 'ur-slow', 'en-us', 'en-gb', 'en-au', 'en-in', 'hi', 'ar', 'system'];

/* Every script the free voice set can read natively. The reply's own letters
   choose the voice, so Hindi, Arabic, Chinese or Spanish text is never read
   with an English accent. */
const LANG_BY_SCRIPT = [
  [/[\u0900-\u097F]/, 'hi'],
  [/[\u0980-\u09FF]/, 'bn'],
  [/[\u0A00-\u0A7F]/, 'pa'],
  [/[\u0A80-\u0AFF]/, 'gu'],
  [/[\u0B80-\u0BFF]/, 'ta'],
  [/[\u0C00-\u0C7F]/, 'te'],
  [/[\u0C80-\u0CFF]/, 'kn'],
  [/[\u0D00-\u0D7F]/, 'ml'],
  [/[\u0E00-\u0E7F]/, 'th'],
  [/[\u0590-\u05FF]/, 'iw'],
  [/[\u0370-\u03FF]/, 'el'],
  [/[\u0400-\u04FF]/, 'ru'],
  [/[\u3040-\u30FF]/, 'ja'],
  [/[\u4E00-\u9FFF]/, 'zh'],
  [/[\uAC00-\uD7AF]/, 'ko'],
];
const URDU_ONLY = /[\u0679\u0688\u0691\u06BA\u06D2\u06BE\u06C1\u06CC\u06AF\u06D3]/;

/* Urdu written with English letters ("aap kaise hain, main theek hoon") is the
   normal Seas reply. Read by the English voice it sounds wrong, so two or more
   Urdu words switch the voice to the Urdu one. */
const ROMAN_URDU = /\b(hai|hain|nahi|nahin|kya|kyun|aap|tum|main|hum|kar|raha|rahi|rahe|hoon|hun|mujhe|aapko|yeh|woh|bhai|theek|acha|accha|karna|sakte|sakta|chahiye|matlab|kaise|kahan|abhi|phir|bhi|sirf|liye|wala|wali|kuch|bahut|bohot|zyada|hoga|hogi|karo|karein|bolo|batayein)\b/gi;

/** Script → language code (urdu, arabic, hindi, bengali, chinese, …; latin → en). */
export function detectLang(text) {
  const s = String(text || '');
  if (/[\u0600-\u06FF]/.test(s)) return URDU_ONLY.test(s) ? 'ur' : 'ar';
  for (const [re, code] of LANG_BY_SCRIPT) if (re.test(s)) return code;
  const hits = s.match(ROMAN_URDU);
  if (hits && new Set(hits.map((w) => w.toLowerCase())).size >= 2) return 'roman';
  return 'en';
}

/** A device voice that really speaks this language, if the browser has one. */
function voiceFor(lang) {
  if (!synth || !lang || lang === 'en') return null;
  const code = lang === 'iw' ? 'he' : lang === 'roman' ? 'ur' : lang;
  const all = synth.getVoices();
  return all.find((v) => String(v.lang || '').toLowerCase().startsWith(code)) || null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* The chosen emotional tone also colours the voice itself, not only the words. */
const TONE_WORDS = {
  warm: 'warm, friendly',
  romantic: 'soft, affectionate',
  playful: 'playful, cheerful',
  calm: 'calm, relaxed',
  honest: 'sincere, direct',
};

/** Split an answer at sentence ends: long single utterances get cut off by
    Chrome (and never start at all on iOS), short pieces always play. */
function chunks(text, size = 170) {
  const out = [];
  let rest = String(text || '').replace(/\s+/g, ' ').trim();
  while (rest && out.length < 30) {
    if (rest.length <= size) {
      out.push(rest);
      break;
    }
    let cut = rest.slice(0, size);
    const at = Math.max(
      cut.lastIndexOf('. '),
      cut.lastIndexOf('! '),
      cut.lastIndexOf('? '),
      cut.lastIndexOf('۔ '),
      cut.lastIndexOf('، ')
    );
    if (at > 60) cut = rest.slice(0, at + 1);
    else {
      const sp = cut.lastIndexOf(' ');
      if (sp > 60) cut = rest.slice(0, sp);
    }
    out.push(cut.trim());
    rest = rest.slice(cut.length).trim();
  }
  return out.filter(Boolean);
}

let currentAudio = null;
let speakGen = 0;
/* Resolves the clip that is playing right now, so cancel() can never leave a
   speak() call waiting on audio that will not continue. */
let pendingClipDone = null;

/* Phones only allow sound after a real tap: the first gesture primes the audio
   graph, so the reply that arrives a moment later is not blocked and silent. */
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
let audioUnlocked = false;

export function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  context();
  try {
    const el = new Audio(SILENT_WAV);
    el.volume = 0.01;
    el.play().catch(() => {});
  } catch {
    /* noop */
  }
}

/* Safari/iOS speech synthesis stays locked until an utterance starts inside a
   click. A muted one-word utterance on the first tap unlocks the session, so
   the spoken reply that follows the fetch is allowed. */
let speechPrimed = false;

export function primeSpeech() {
  if (!synth || speechPrimed) return;
  speechPrimed = true;
  try {
    const u = new SpeechSynthesisUtterance('.');
    u.volume = 0;
    u.rate = 1;
    u.lang = 'en-US';
    synth.speak(u);
    setTimeout(() => {
      try {
        synth.cancel();
      } catch {
        /* noop */
      }
    }, 300);
  } catch {
    /* noop */
  }
}

export function primeAudio() {
  unlockAudio();
  primeSpeech();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', primeAudio, { once: true, capture: true });
  window.addEventListener('keydown', primeAudio, { once: true, capture: true });
}

/* The voice list is empty on the first call in Chrome and iOS; wait for the
   browser to announce its voices instead of speaking with "default". */
function voicesReady(timeout = 1400) {
  if (!synth) return Promise.resolve([]);
  const have = synth.getVoices();
  if (have.length) return Promise.resolve(have);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        synth.removeEventListener?.('voiceschanged', finish);
      } catch {
        /* noop */
      }
      resolve(synth.getVoices());
    };
    try {
      synth.addEventListener?.('voiceschanged', finish);
    } catch {
      /* noop */
    }
    setTimeout(finish, timeout);
  });
}

/* ── lip-sync meter ──────────────────────────
   The avatar reads voiceSync.level on every frame. While cloud or studio audio
   plays the level comes from an analyser on that very audio element, so the
   lips move exactly with the sound. The system voice cannot be analysed, so it
   gets a speech-shaped envelope that starts with the utterance itself. */

export const voiceSync = { level: 0, active: false };

let audioCtx = null;
let analyser = null;
let srcNode = null;
let waveData = null;
let syncRaf = 0;

const clampLevel = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

function context() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      audioCtx = new AC();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function stopSync() {
  cancelAnimationFrame(syncRaf);
  syncRaf = 0;
  try { srcNode?.disconnect(); } catch { /* noop */ }
  try { analyser?.disconnect(); } catch { /* noop */ }
  srcNode = null;
  analyser = null;
  waveData = null;
  voiceSync.level = 0;
  voiceSync.active = false;
}

function startAudioSync(el) {
  stopSync();
  const ctx = context();
  if (!ctx) return;
  // Routing a playing element through a suspended graph silences it. Play the
  // element straight and move the lips with the speech envelope instead.
  if (ctx.state !== 'running') {
    startSystemSync();
    return;
  }
  try {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    srcNode = ctx.createMediaElementSource(el);
    srcNode.connect(analyser);
    analyser.connect(ctx.destination);
    waveData = new Uint8Array(analyser.fftSize);
    voiceSync.active = true;
    const tick = () => {
      if (!analyser || !voiceSync.active) return;
      analyser.getByteTimeDomainData(waveData);
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < waveData.length; i++) {
        const v = (waveData[i] - 128) / 128;
        sum += v * v;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
      const rms = Math.sqrt(sum / waveData.length);
      voiceSync.level = clampLevel(Math.max(rms * 3.6, peak * 0.85));
      syncRaf = requestAnimationFrame(tick);
    };
    tick();
  } catch {
    stopSync();
  }
}

function startSystemSync() {
  stopSync();
  voiceSync.active = true;
  const t0 = performance.now();
  const tick = () => {
    if (!voiceSync.active) return;
    const t = (performance.now() - t0) / 1000;
    const syl = Math.abs(Math.sin(t * 8.6)) * 0.5 + Math.abs(Math.sin(t * 3.7 + 1.1)) * 0.3;
    voiceSync.level = clampLevel(0.22 + syl);
    syncRaf = requestAnimationFrame(tick);
  };
  tick();
}

export const tts = {
  supported: Boolean(synth),
  speaking: false,
  engine: '',
  lastError: '',
  lastText: '',

  cancel() {
    speakGen++;
    stopSync();
    try { pendingClipDone?.(); } catch { /* noop */ }
    pendingClipDone = null;
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.src = ''; } catch { /* noop */ }
      currentAudio = null;
    }
    try { synth?.cancel(); } catch { /* noop */ }
    this.speaking = false;
  },

  /** The voices to try, best first. The device voice is always last, so a
      reply is never silent just because the studio or offline voice failed. */
  _order() {
    const chosen = String(state.voiceEngine || 'auto').toLowerCase();
    const studio = Boolean(cloud.ready || cloud.voice);
    const offline = isDesktop() ? ['offline'] : [];
    const last = [...offline, 'device'];
    if (chosen === 'device' || chosen === 'system') return ['device'];
    if (chosen === 'offline' || chosen === 'local') return last;
    if (chosen === 'studio' || chosen === 'cloud') return studio ? ['studio', ...last] : last;
    return [...(studio ? ['studio'] : []), ...last];
  },

  /** speak(text) → Promise resolved when speech ends (or immediately if muted). */
  async speak(text, { onStart, onEnd, onError } = {}) {
    const clean = String(text || '')
      .replace(/```[\s\S]*?```/g, ' code block ')
      .replace(/[*_#`>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || !state.speak) return;
    this.lastText = clean;

    // A speak() in the same tick as cancel() is silently dropped by Chrome, and
    // two replies must never talk over each other.
    this.cancel();
    const gen = speakGen;
    await sleep(90);
    if (gen !== speakGen) return;

    const lang = detectLang(clean);
    /* One engine at a time, best first. A failure moves to the next engine, so
       a reply is spoken in every setup: studio voice, offline voice, or the
       device voice that ships with Windows. */
    for (const engine of this._order()) {
      if (gen !== speakGen) return;
      try {
        if (engine === 'studio') return await this.speakCloud(clean, { onStart, onEnd, gen });
        if (engine === 'offline') return await this.speakLocal(clean, { onStart, onEnd, gen });
        return await this.speakSystem(clean, { onStart, onEnd, onError, lang, gen });
      } catch (err) {
        if (gen !== speakGen) return;
        this.speaking = false;
        this.lastError = `${engine} voice — ${err?.message || 'unavailable'}`;
        onError?.(this.lastError);
      }
    }
  },

  /** Tap-to-hear: always runs inside a real click, so phones allow the sound. */
  replay(text) {
    const clean = String(text || this.lastText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return Promise.resolve();
    if (!state.speak) {
      state.speak = true;
      saveState();
      const toggle = document.querySelector('#speakToggle');
      if (toggle) toggle.checked = true;
    }
    primeAudio();
    return this.speak(clean, {});
  },

  /** One studio-voice request → a blob URL that is ready to play. */
  async _fetchSpeech(text, male) {
    const { audio, mime, engine } = await cloud.tts(
      text,
      male,
      detectLang(text),
      state.voice || 'auto',
      state.rate,
      TONE_WORDS[state.tone] || 'warm, friendly'
    );
    if (!audio) throw new Error('no audio');
    const type = String(mime || '');
    if (/pcm|l16/i.test(type)) {
      const rate = Number((/rate=(\d+)/i.exec(type) || [])[1]) || 24000;
      return { url: URL.createObjectURL(pcmToWav(audio, rate)), engine: engine || 'gemini' };
    }
    const binary = atob(audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { url: URL.createObjectURL(new Blob([bytes], { type: type || 'audio/mpeg' })), engine: engine || 'free' };
  },

  /** Play one clip; resolves on end, on error, or when cancel() cuts it off. */
  _playClip(clip, { onStart, gen } = {}) {
    return new Promise((resolve) => {
      if (gen !== speakGen) {
        resolve();
        return;
      }
      const el = new Audio(clip.url);
      currentAudio = el;
      this.engine = clip.engine || 'cloud';
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (pendingClipDone === finish) pendingClipDone = null;
        this.speaking = false;
        stopSync();
        if (currentAudio === el) currentAudio = null;
        resolve();
      };
      pendingClipDone = finish;
      el.onplay = () => {
        // The free voice set has one natural voice per language: a slightly
        // lower read gives the male character its deeper voice with no key.
        if (this.engine === 'free' && state.gender === 'male') {
          el.playbackRate = 0.94;
          el.preservesPitch = false;
        }
        this.speaking = true;
        startAudioSync(el);
        onStart?.();
      };
      el.onended = finish;
      el.onerror = finish;
      el.play().catch(async () => {
        // A blocked first play is the usual reason a reply looks silent; a
        // second try after resuming the audio graph usually goes through.
        try {
          unlockAudio();
          context();
          await sleep(120);
          await el.play();
          return;
        } catch { /* the caller falls back to the device voice */ }
        finish();
      });
    });
  },

  /** Studio voice, one sentence at a time.
      Every sentence is its own small request: the first words start playing in
      about a second while the next sentence is already downloading, long
      answers never arrive as one broken MP3, and if the worker is unreachable
      the very first sentence throws so the device voice takes over at once. */
  async speakCloud(text, { onStart, onEnd, gen = speakGen } = {}) {
    const parts = chunks(text, 160);
    if (!parts.length) return;
    const male = state.gender === 'male';
    let prefetch = this._fetchSpeech(parts[0], male);
    let started = false;

    for (let i = 0; i < parts.length; i++) {
      let clip = null;
      try {
        clip = await prefetch;
      } catch (err) {
        if (gen !== speakGen) return;
        if (!started) throw err;
        break;
      }
      if (gen !== speakGen) {
        if (clip) URL.revokeObjectURL(clip.url);
        return;
      }
      if (!clip) break;

      prefetch =
        i + 1 < parts.length
          ? this._fetchSpeech(parts[i + 1], male).catch(() => null)
          : null;

      await this._playClip(clip, { onStart: started ? null : onStart, gen });
      URL.revokeObjectURL(clip.url);
      started = true;
      if (gen !== speakGen) return;
    }

    this.speaking = false;
    stopSync();
    onEnd?.();
  },

  /** Offline voice: Piper on this PC, one clip per chunk, no network at all. */
  async speakLocal(text, { onStart, onEnd, gen = speakGen } = {}) {
    if (!isDesktop()) throw new Error('the offline voice needs the Seas AI PC app');
    const parts = chunks(text, 240);
    if (!parts.length) return;
    let started = false;
    for (const part of parts) {
      if (gen !== speakGen) return;
      const clip = await pcRun('tts_local', { text: part, lang: detectLang(part) });
      if (!clip?.audio) throw new Error('no audio');
      if (gen !== speakGen) return;
      await this._playClip({ url: clip.audio, engine: 'local' }, { onStart: started ? null : onStart, gen });
      started = true;
    }
    this.speaking = false;
    stopSync();
    onEnd?.();
  },

  speakSystem(text, { onStart, onEnd, onError, lang = '', gen = speakGen } = {}) {
    return new Promise(async (resolve) => {
      if (!synth || !text || !state.speak) {
        if (!synth) {
          this.lastError = 'is browser mein device voice nahi hai';
          onError?.(this.lastError);
        }
        resolve();
        return;
      }

      await voicesReady(1400);
      const parts = chunks(text, 170);
      let dead = false;
      let first = true;

      for (const part of parts) {
        if (gen !== speakGen || dead) break;
        try {
          await this._utter(part, {
            lang,
            gen,
            onStart: first ? onStart : undefined,
          });
          first = false;
        } catch (err) {
          dead = true;
          this.lastError = err?.message || 'device voice failed';
          onError?.(this.lastError);
        }
      }

      this.speaking = false;
      stopSync();
      onEnd?.();
      resolve();
    });
  },

  /** One sentence, with a watchdog: some browsers accept speak() and stay mute. */
  _utter(text, { lang = '', gen = speakGen, onStart } = {}) {
    return new Promise((resolve, reject) => {
      let done = false;
      let started = false;
      let tries = 0;
      let watchdog = 0;
      let cap = 0;

      const finish = (err) => {
        if (done) return;
        done = true;
        clearTimeout(watchdog);
        clearTimeout(cap);
        this.speaking = false;
        stopSync();
        if (err) reject(err);
        else resolve();
      };

      const build = () => {
        const u = new SpeechSynthesisUtterance(text);
        const v = voiceFor(lang || detectLang(text)) || defaultVoice();
        if (v) u.voice = v;
        u.lang = lang ? (lang === 'iw' ? 'he' : lang === 'roman' ? 'ur-PK' : lang) : (v && v.lang) || 'en-US';
        u.rate = Number(state.rate) || 1;
        u.pitch = Number(state.pitch) || 1;
        u.volume = 1;
        u.onstart = () => {
          started = true;
          clearTimeout(watchdog);
          this.engine = 'device';
          this.speaking = true;
          startSystemSync();
          if (onStart) {
            const fn = onStart;
            onStart = null;
            fn();
          }
        };
        u.onend = () => finish();
        u.onerror = (e) => {
          const why = String(e?.error || '');
          if (why === 'interrupted' || why === 'canceled') finish();
          else finish(new Error(`device voice error: ${why || 'unknown'}`));
        };
        return u;
      };

      const fire = () => {
        if (gen !== speakGen || done) {
          finish();
          return;
        }
        // Chrome sometimes leaves the queue paused after a cancel.
        try { synth.resume(); } catch { /* noop */ }
        try {
          synth.speak(build());
        } catch (e) {
          finish(e);
          return;
        }
        watchdog = setTimeout(() => {
          if (started || done) return;
          if (gen !== speakGen) {
            finish();
            return;
          }
          if (tries++ < 1) {
            try { synth.cancel(); } catch { /* noop */ }
            setTimeout(fire, 140);
            return;
          }
          finish(new Error('device voice start nahi hui — tap 🔊 to hear the reply'));
        }, 2400);
      };

      cap = setTimeout(() => {
        if (!done) finish();
      }, Math.max(9000, text.split(/\s+/).length * 620) + 9000);

      fire();
    });
  },

  /** Voice check (Settings → TEST VOICE): speaks Urdu, then English, and says which engine did it. */
  async testVoice() {
    const out = [];
    for (const line of ['Yeh Seas AI ki Urdu awaz hai. Aap kaise hain?', 'This is the Seas AI English voice.']) {
      this.engine = '';
      await this.speak(line);
      out.push(this.engine === 'free' ? 'free' : this.engine === 'gemini' ? 'gemini' : this.engine || 'device');
    }
    return out;
  },
};

/* ───────────────────────── STT ───────────────────────── */

export const stt = {
  supported: Boolean(SR),
  active: false,
  _rec: null,
  _mode: 'command',
  _onResult: null,
  _onState: null,
  _manualStop: false,

  get mode() {
    return this._mode;
  },

  start({ mode = 'command', onResult, onState } = {}) {
    if (!SR) return false;
    tts.cancel();

    this._mode = mode;
    this._onResult = onResult || this._onResult;
    this._onState = onState || this._onState;
    this._manualStop = false;

    try { this._rec?.abort(); } catch { /* noop */ }

    const rec = new SR();
    rec.lang = 'en-US';
    rec.continuous = mode === 'wake';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      this.active = true;
      this._onState?.('listening');
    };

    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const text = (last?.[0]?.transcript || '').trim();
      if (!text) return;
      this._onResult?.(text, last.isFinal);
      if (mode === 'command') this.stop();
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this._onState?.('blocked', e.error);
      } else if (e.error === 'no-speech') {
        this._onState?.('silent', e.error);
      } else if (e.error !== 'aborted') {
        this._onState?.('error', e.error);
      }
    };

    rec.onend = () => {
      this.active = false;
      this._onState?.('ended');
      if (mode === 'wake' && !this._manualStop) {
        // keep the wake listener alive
        setTimeout(() => { if (this._mode === 'wake' && !this.active) this.start({ mode: 'wake' }); }, 600);
      }
    };

    this._rec = rec;
    try {
      rec.start();
      return true;
    } catch {
      return false;
    }
  },

  stop() {
    this._manualStop = true;
    try { this._rec?.stop(); } catch { /* noop */ }
    this.active = false;
  },
};
