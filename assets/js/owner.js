/* ══════════════════════════════════════════════
   owner.js — owner voice print (speaker check)
   Enroll the owner's voice once. After that only
   that voice may talk to Seas. Everything stays
   on this device.
   ══════════════════════════════════════════════ */

const KEY = 'seas.owner.voice.v1';
const FRAME = 1024;        // ~21 ms at 48 kHz
const MEL_BANDS = 26;
const MFCC = 13;           // c0 is dropped, c1..c12 are used

/* ───────────────────────── dsp ───────────────────────── */

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const ar = re[i + k];
        const ai = im[i + k];
        const br = re[i + k + half];
        const bi = im[i + k + half];
        const vr = br * cr - bi * ci;
        const vi = br * ci + bi * cr;
        re[i + k] = ar + vr;
        im[i + k] = ai + vi;
        re[i + k + half] = ar - vr;
        im[i + k + half] = ai - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

const hann = (n) => {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
};

const hzToMel = (hz) => 2595 * Math.log10(1 + hz / 700);
const melToHz = (m) => 700 * (10 ** (m / 2595) - 1);

function melBank(rate) {
  const lo = hzToMel(120);
  const hi = hzToMel(Math.min(7600, rate / 2 - 200));
  const points = [];
  for (let i = 0; i < MEL_BANDS + 2; i++) points.push(melToHz(lo + ((hi - lo) * i) / (MEL_BANDS + 1)));
  const bins = points.map((hz) => Math.max(1, Math.round((hz / rate) * FRAME)));
  const filters = [];
  for (let m = 1; m <= MEL_BANDS; m++) {
    const a = bins[m - 1];
    const b = bins[m];
    const c = bins[m + 1];
    const f = new Float32Array(FRAME / 2);
    for (let k = a; k < b; k++) f[k] = (k - a) / Math.max(1, b - a);
    for (let k = b; k < c; k++) f[k] = (c - k) / Math.max(1, c - b);
    filters.push(f);
  }
  return filters;
}

function dct(vec) {
  const out = new Float32Array(MFCC);
  for (let k = 0; k < MFCC; k++) {
    let sum = 0;
    for (let m = 0; m < vec.length; m++) sum += vec[m] * Math.cos((Math.PI * k * (m + 0.5)) / vec.length);
    out[k] = sum;
  }
  return out;
}

const rmsOf = (frame) => {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / frame.length);
};

/* Pitch by autocorrelation. A low, steady voice and a high one are told apart
   even when the room and the microphone are the same. */
function pitchOf(frame, rate) {
  const minLag = Math.floor(rate / 420);
  const maxLag = Math.floor(rate / 70);
  if (maxLag >= frame.length) return 0;
  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag < maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < frame.length - lag; i++) sum += frame[i] * frame[i + lag];
    sum /= frame.length - lag;
    if (sum > best) {
      best = sum;
      bestLag = lag;
    }
  }
  return bestLag ? rate / bestLag : 0;
}

const median = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function framesOf(samples, rate) {
  const out = [];
  for (let i = 0; i + FRAME <= samples.length; i += FRAME >> 2) out.push(samples.subarray(i, i + FRAME));
  return out;
}

/**
 * frames + sampleRate → voice print.
 * Means of MFCC 1..12 (voice timbre) plus the median pitch.
 */
export function voicePrint(frames, rate) {
  if (!frames?.length || !rate) return null;
  const energies = frames.map(rmsOf);
  const peak = Math.max(...energies);
  if (peak < 0.004) return null;

  const bank = melBank(rate);
  const win = hann(FRAME);
  const keep = frames
    .map((f, i) => ({ f, e: energies[i] }))
    .filter((x) => x.e >= Math.max(0.006, peak * 0.28))
    .slice(0, 260);

  if (keep.length < 6) return null;

  const coeffs = [];
  const pitches = [];
  const re = new Float32Array(FRAME);
  const im = new Float32Array(FRAME);

  for (const { f } of keep) {
    for (let i = 0; i < FRAME; i++) {
      re[i] = f[i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    const power = new Float32Array(FRAME / 2);
    for (let k = 0; k < FRAME / 2; k++) power[k] = re[k] * re[k] + im[k] * im[k];

    const logMel = new Float32Array(MEL_BANDS);
    for (let m = 0; m < MEL_BANDS; m++) {
      let sum = 0;
      const filt = bank[m];
      for (let k = 0; k < filt.length; k++) sum += power[k] * filt[k];
      logMel[m] = Math.log(sum + 1e-9);
    }
    coeffs.push(dct(logMel));
    const p = pitchOf(f, rate);
    if (p > 60 && p < 500) pitches.push(p);
  }

  if (!coeffs.length) return null;

  const mean = new Float32Array(MFCC - 1);
  for (let d = 0; d < MFCC - 1; d++) {
    let sum = 0;
    for (const c of coeffs) sum += c[d + 1];
    mean[d] = sum / coeffs.length;
  }

  return { mfcc: Array.from(mean, (v) => Math.round(v * 1000) / 1000), f0: Math.round(median(pitches) || 0) };
}

/** Decode a recorded blob and take its voice print (on-device STT path). */
export async function printOfBlob(blob) {
  if (!blob) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  try {
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    return voicePrint(framesOf(buffer.getChannelData(0), buffer.sampleRate), buffer.sampleRate);
  } catch {
    return null;
  } finally {
    try { ctx.close(); } catch { /* noop */ }
  }
}

/* ───────────────────────── live capture ───────────────────────── */

class Capture {
  constructor() {
    this.frames = [];
    this.rate = 0;
    this.ready = null;
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.timer = 0;
  }

  async start() {
    this.ready = (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no microphone');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.stream = stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('no audio context');
      this.ctx = new AC();
      this.rate = this.ctx.sampleRate;
      const src = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = FRAME;
      src.connect(this.analyser);
      const buf = new Float32Array(FRAME);
      this.timer = setInterval(() => {
        if (!this.analyser) return;
        this.analyser.getFloatTimeDomainData(buf);
        this.frames.push(Float32Array.from(buf));
        if (this.frames.length > 1400) this.frames.shift();
      }, 30);
      return true;
    })();
    try {
      await this.ready;
    } catch {
      return false;
    }
    return true;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    try { this.stream?.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
    try { this.ctx?.close(); } catch { /* noop */ }
    this.analyser = null;
    return this.frames;
  }
}

/* ───────────────────────── owner store ───────────────────────── */

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (!data || !Array.isArray(data.mfcc)) return null;
    return data;
  } catch {
    return null;
  }
}

const cos = (a, b) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / Math.sqrt(na * nb);
};

export const owner = {
  data: read(),

  get enrolled() {
    return Boolean(this.data && Array.isArray(this.data.mfcc) && this.data.samples >= 1);
  },

  /** Accept score in percent: `strict` comes from Settings → OWNER VOICE. */
  get strict() {
    return Math.max(60, Math.min(99, Number(this.data?.strict) || 90));
  },

  /** Average the recorded samples into one template. Returns sample agreement (0–1). */
  enroll(prints) {
    const good = prints.filter(Boolean);
    if (!good.length) return null;
    const mfcc = new Array(MFCC - 1).fill(0);
    for (const p of good) for (let i = 0; i < mfcc.length; i++) mfcc[i] += p.mfcc[i] / good.length;
    const f0 = median(good.map((p) => p.f0).filter(Boolean)) || 0;

    let agree = 1;
    if (good.length > 1) {
      let sum = 0;
      let n = 0;
      for (let i = 0; i < good.length; i++) {
        for (let j = i + 1; j < good.length; j++) {
          sum += cos(good[i].mfcc, good[j].mfcc);
          n++;
        }
      }
      agree = n ? sum / n : 1;
    }

    this.data = {
      mfcc,
      f0: Math.round(f0),
      samples: good.length,
      agree: Math.round(agree * 100) / 100,
      at: Date.now(),
      strict: this.data?.strict || 90,
    };
    save();
    return agree;
  },

  setStrict(pct) {
    if (!this.data) return;
    this.data.strict = Math.max(60, Math.min(99, Number(pct) || 90));
    save();
  },

  reset() {
    this.data = null;
    try { localStorage.removeItem(KEY); } catch { /* noop */ }
  },

  /** Match 0–1: timbre cosine (0.65) plus pitch closeness (0.35). */
  match(print) {
    if (!this.data || !print) return 0;
    const c = Math.max(0, cos(this.data.mfcc, print.mfcc));
    let pitch = 1;
    if (this.data.f0 && print.f0) {
      const diff = Math.abs(Math.log2(print.f0 / this.data.f0));
      pitch = Math.max(0, 1 - diff / 0.45);
    }
    return Math.max(0, Math.min(1, c * 0.65 + pitch * 0.35));
  },

  /** Record a sample and return its print. Used for setup and for checks. */
  async record(ms = 3000, onTick) {
    const cap = new Capture();
    const ok = await cap.start();
    if (!ok) return null;
    const t0 = Date.now();
    if (onTick) {
      const tick = setInterval(() => onTick(Math.min(1, (Date.now() - t0) / ms)), 100);
      setTimeout(() => clearInterval(tick), ms + 200);
    }
    await new Promise((r) => setTimeout(r, ms));
    const frames = cap.stop();
    return voicePrint(frames, cap.rate);
  },

  /** Start listening to the mic alongside speech recognition. */
  watch() {
    const cap = new Capture();
    const ready = cap.start();
    return {
      /** true when the microphone really opened, so the caller knows whether a
          null print means "another voice" or "no audio at all". */
      ok: ready,
      async stop() {
        const live = await ready;
        if (!live) return null;
        return voicePrint(cap.stop(), cap.rate);
      },
      cancel() {
        cap.stop();
      },
    };
  },
};

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(owner.data));
  } catch (err) {
    console.warn('[seas] owner voice could not be saved', err);
  }
}
