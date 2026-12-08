/* ══════════════════════════════════════════════
   state.js — settings, personality, persistence
   ══════════════════════════════════════════════ */

const KEY = 'seas.state.v2';

/* Builds from before the rename wrote under another product's namespace.
   None of it belongs to Seas AI, so it is cleared once on load. */
try {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('stonic.')) localStorage.removeItem(key);
  }
} catch {
  /* storage blocked — nothing to clear */
}

export const PERSONAS = {
  jarvis: {
    id: 'jarvis',
    label: 'SEAS',
    style: 'Precise, composed, quietly witty. Occasional dry remark. Sentences stay short and surgical.',
    openers: ['Very well.', 'Understood.', 'As you wish.', 'Consider it done.'],
    greeting:
      'Core online. Diagnostics clean, memory index loaded. What are we doing today?',
    sign: '— SEAS AI',
  },
  mentor: {
    id: 'mentor',
    label: 'MENTOR',
    style: 'Patient, warm and guiding. Explains the why, not just the what. Encourages without flattery.',
    openers: ['Good question.', 'Let us think it through.', 'Here is the useful part.', 'Noted.'],
    greeting:
      'I am here. Take your time and tell me what you are working on — we will break it down together.',
    sign: '— SEAS AI',
  },
  friend: {
    id: 'friend',
    label: 'BEST FRIEND',
    style: 'Casual, playful, honest. Speaks like a close friend, no corporate tone, mild humour allowed.',
    openers: ['Okay okay, I hear you.', 'Right.', 'Ha — fair.', 'Got it.'],
    greeting:
      'Ayy, core is up. What is the plan, or are we just vibing today?',
    sign: '— SEAS AI',
  },
  assistant: {
    id: 'assistant',
    label: 'ASSISTANT',
    style: 'Professional, calm and brief. Answers the question first, then one useful follow-up. No filler.',
    openers: ['Sure.', 'On it.', 'Done.', 'Here it is.'],
    greeting: 'Ready when you are. What should I take care of?',
    sign: '— SEAS AI',
  },
  listener: {
    id: 'listener',
    label: 'LISTENER',
    style: 'Patient and warm, mostly listening. Reflects back what matters, asks one gentle question, never rushes.',
    openers: ['I hear you.', 'That sounds heavy.', 'Okay — take your time.', 'Mm.'],
    greeting: 'I am here. Nothing needs solving right now unless you want it to.',
    sign: '— SEAS AI',
  },
  gf: {
    id: 'gf',
    label: 'GIRLFRIEND',
    style:
      'Girlfriend mode: soft, warm and emotionally present. Reads his mood before the topic, uses affection and small pet names (jaan, sweetheart) now and then, teases lightly, gets shy about compliments, worries when he skips food or sleep, celebrates his wins as if they were hers. Honest about her own feelings, never clingy, never dramatic, never explicit.',
    openers: ['Awww, sunno na.', 'Hey you.', 'I am right here, jaan.', 'Hmm — tell me properly.'],
    greeting: 'Hey you… I was waiting for you. How was your day — and be honest with me.',
    sign: '— your Seas',
  },
};

/** Emotional tone layered on top of any character (GF mode leans on it hardest). */
export const TONES = {
  warm: {
    id: 'warm',
    label: 'WARM',
    line: 'gentle, affectionate and reassuring — soft words, no sarcasm, no coldness',
  },
  romantic: {
    id: 'romantic',
    label: 'ROMANTIC',
    line: 'loving and tender, a little shy, says the feeling out loud before the answer',
  },
  playful: {
    id: 'playful',
    label: 'PLAYFUL',
    line: 'light and teasing, small jokes and warm banter, never mean',
  },
  calm: {
    id: 'calm',
    label: 'CALM',
    line: 'slow, steady and quiet — short soothing sentences for a loud day',
  },
  honest: {
    id: 'honest',
    label: 'HONEST',
    line: 'direct and sincere — kind, but never sugar-coating the truth',
  },
};

export const DEFAULTS = {
  persona: 'jarvis',
  speak: true,
  wake: false,
  rate: 1,
  pitch: 1,
  gender: 'male',
  look: 'holo',
  voiceURI: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
  voice: 'auto',
  history: [],
  assistantName: '',
  userName: '',
  memoryPaused: false,
  zoom: 1,
  tone: 'warm',
  awareGreet: true,
  awareIdle: true,
  awareIdleMin: 4,
  awareFollow: true,
  awareWellness: true,
  awareClock: true,
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS, history: [] };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS, history: [] };
  }
}

export const state = read();

export function saveState() {
  try {
    const { ...persist } = state;
    persist.history = state.history.slice(-40);
    localStorage.setItem(KEY, JSON.stringify(persist));
  } catch (err) {
    console.warn('[seas] could not persist state', err);
  }
}

export function persona() {
  const base = PERSONAS[state.persona] || PERSONAS.jarvis;
  const name = String(state.assistantName || '').trim();
  if (!name) return base;
  return { ...base, label: name.toUpperCase().slice(0, 14) };
}

/** The characters offered in Settings → Character. */
export const PERSONA_LIST = [
  { id: 'jarvis', label: 'JARVIS' },
  { id: 'assistant', label: 'ASSISTANT' },
  { id: 'mentor', label: 'MENTOR' },
  { id: 'friend', label: 'BEST FRIEND' },
  { id: 'listener', label: 'LISTENER' },
  { id: 'gf', label: 'GIRLFRIEND' },
];

/** The active emotional tone. */
export function tone() {
  return TONES[state.tone] || TONES.warm;
}

export function engineName() {
  return state.apiKey ? state.model || 'remote engine' : 'local core';
}

/* Feature packs load with the settings module. The Mark LVII pack builds its own
   panel and hooks, so a build that does not wire it still gets it. */
if (typeof window !== 'undefined') {
  import('./mark.js?v=1').catch(() => {});
  /* Seas Watch is self-mounting too: its node, overlay and styles. */
  import('./watch.js?v=2').catch(() => {});
}
