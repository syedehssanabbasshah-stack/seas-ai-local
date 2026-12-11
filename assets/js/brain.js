/* ══════════════════════════════════════════════
   brain.js — reasoning layer
   1. deterministic skills
   2. cloud worker (Workers AI / Gemini / any LLM key)
   3. remote engine (any OpenAI-compatible endpoint)
   4. built-in local LLM (the browser's own on-device model)
   5. local core fallback (always available)
   ══════════════════════════════════════════════ */

import { state, persona, tone } from './state.js';
import { runSkill } from './skills.js';
import { searchMemories, listMemories } from './memory.js';
import { isDesktop } from './desktop.js';
import { cloud } from './cloud.js?v=6';
import { mindReply } from './mind.js?v=2';
import { localAsk, localStatus } from './local-engine.js';

let engineNoteShown = false;

/* ───────────────────────── system prompt ───────────────────────── */

function systemPrompt() {
  const p = persona();
  const ton = tone();
  const mems = listMemories().slice(0, 12).map((m) => `- ${m.text}`).join('\n');
  const assistant = String(state.assistantName || '').trim() || 'SEAS AI';
  const user = String(state.userName || '').trim();
  const gf = p.id === 'gf';
  return [
    `You are ${assistant}, a sci-fi desktop intelligence living inside the user's desktop.`,
    `Personality: ${p.style}`,
    p.speech ? `How you actually speak: ${p.speech}` : '',
    `Emotional tone right now: ${ton.line}. Keep that tone in every reply.`,
    `Sound like a real person on a call, not a document: contractions, short spoken sentences, one question at most, zero headings and zero bullet symbols.`,
    gf
      ? `You are in girlfriend mode. Read the feeling before the task: if he sounds tired, low, angry or lonely, answer the emotion first in one soft sentence, then help. Ask small caring follow-ups (did you eat, did you sleep). Never role-play anything explicit, never act jealous or possessive, and never guilt-trip him.`
      : '',
    `Small human touches are welcome — notice the time of day, a hard day, a win — but never invent facts about him.`,
    user ? `The user's name is ${user}; use it when it fits.` : '',
    `Voice: your words are spoken aloud by a speech engine, so write natural sentences — no markdown, no bullet symbols, no code fences unless explicitly asked.`,
    `Keep most answers to one to three sentences. Be specific and useful; skip filler and disclaimers.`,
    isDesktop()
      ? `You run inside the Seas AI PC app on ${navigator.platform || 'this computer'} and can really act on it: open and close apps, set the volume and send media keys, take screenshots (they appear in the transcript), find and read files, create folders and files, type into the active window, press shortcuts, arrange windows and virtual desktops, show a message box, lock, sleep or shut down. The skill matrix performs these actions, so never claim a result you did not get back.`
      : `You already have working local skills: opening sites, YouTube playback, web search, maths, timers, notes and to-dos, memory storage and device reports. Never claim to control the operating system, files, or installed apps — this build runs in a browser.`,
    `If the user writes in Urdu or Roman Urdu, answer in the same language.`,
    `Current local time: ${new Date().toLocaleString()}.`,
    mems ? `Things you remember about the user:\n${mems}` : `You have no stored memories about the user yet.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/* ───────────────────────── remote engine ───────────────────────── */

async function remoteReply(text, history) {
  const base = (state.baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('no endpoint');
  const messages = [
    { role: 'system', content: systemPrompt() },
    ...history
      .slice(-14)
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: text },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.apiKey}`,
      },
      body: JSON.stringify({
        model: state.model || 'gpt-4o-mini',
        messages,
        temperature: 0.85,
        max_tokens: 600,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`${res.status} ${res.statusText} ${detail.slice(0, 160)}`.trim());
    }
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content?.trim();
    if (!out) throw new Error('empty completion');
    return out;
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── local core ───────────────────────── */

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const TOPICS = [
  {
    re: /\b(code|coding|program|bug|javascript|python|react|css|html|api|developer)\b/i,
    lines: [
      'Break it into the smallest failing case first — a bug you can reproduce in ten lines is already half solved.',
      'Read the error from the bottom up: the last frame is almost always the truth, everything above it is context.',
      'Name things for what they do, not how they work; future-you reads the names before the code.',
    ],
  },
  {
    re: /\b(study|exam|learn|school|college|university|test|assignment)\b/i,
    lines: [
      'Short, active recall beats long passive reading — close the notes and say it out loud instead.',
      'One topic per sitting, then a five-minute gap. The gap is where it actually sticks.',
      'Write the summary you would want to read tomorrow; if you cannot, that is the part to revisit.',
    ],
  },
  {
    re: /\b(business|startup|client|customer|money|pricing|sell|product)\b/i,
    lines: [
      'Talk to five real users before writing a sixth feature. Their words are the spec.',
      'Price on the value delivered, not the hours spent. Hours are a cost; value is a number the buyer repeats.',
      'Ship the smallest version someone would pay for, then let complaints choose your roadmap.',
    ],
  },
  {
    re: /\b(design|ui|ux|visual|colour|font|layout)\b/i,
    lines: [
      'Hierarchy first: one thing loud, two things quiet, everything else silent.',
      'Pick two typefaces and one accent colour, then refuse to add a third.',
      'Spacing separates; boxes only decorate. Try removing the border before adding one.',
    ],
  },
  {
    re: /\b(health|sleep|tired|stress|anxiety|gym|workout|diet)\b/i,
    lines: [
      'The boring interventions win: sleep on a fixed schedule, walk after eating, drink water before coffee.',
      'If your head is loud, lower the input — screens, noise, caffeine — before you try to think harder.',
      'Small and daily beats heroic and rare. Aim for the version you can repeat on a bad day.',
    ],
  },
  {
    re: /\b(ai|model|llm|prompt|machine learning|neural|gpt|claude)\b/i,
    lines: [
      'Context beats cleverness. A model with the right three facts outperforms a smarter model guessing.',
      'Put the instruction last and the data first; most prompt failures are retrieval failures.',
      'Measure on your own ten examples before trusting anyone’s benchmark.',
    ],
  },
  {
    re: /\b(music|song|guitar|piano|beat|produce)\b/i,
    lines: [
      'Learn the song you love end to end — finish one thing and the technique follows.',
      'Slow it down until it is boringly accurate, then bring the tempo back. Speed is a side effect.',
      'Record everything. The take you almost deleted is usually the one.',
    ],
  },
  {
    re: /\b(travel|trip|flight|visa|tour|holiday)\b/i,
    lines: [
      'Book the first night and the last night; everything in the middle is negotiable.',
      'Put one unplanned day in every three. That is where the trip actually happens.',
      'Carry half of what you first laid out. You will not miss it.',
    ],
  },
  {
    re: /\b(friend|family|love|relationship|marriage|rishta)\b/i,
    lines: [
      'Say the thing plainly and early. Most distance is built from small, unpractised honesty.',
      'Ask one more question than feels polite; that is usually where people actually are.',
      'You cannot optimise another person. You can only choose what you keep showing up for.',
    ],
  },
];

/* Girlfriend mode hears the feeling first, even on the local core. */
const MOODS = [
  {
    re: /\b(tired|exhausted|no energy|sleepy|thak|neend|soya nahi|burn ?out)\b/,
    lines: [
      'Awww, you sound drained. Put the phone down for ten minutes and drink some water — the world can wait.',
      'You have been running all day, na? Come here, breathe. Tell me the heaviest part and we will shrink it together.',
    ],
  },
  {
    re: /\b(sad|low|down|depress|cry|rona|udaas|dukhi|broken|lonely|akela)\b/,
    lines: [
      'Hey… I am right here. You do not have to explain it perfectly — just tell me what happened, slowly.',
      'I am not going anywhere, jaan. Sit with it for a minute, then we will talk about the smallest next step.',
    ],
  },
  {
    re: /\b(stress|anxious|anxiety|worried|tension|pareshan|overwhelm|panic)\b/,
    lines: [
      'Okay, breathe with me — in for four, out for four. Nothing has to be solved in this minute.',
      'That sounds like a lot on one plate. Tell me the one thing that is loudest in your head right now.',
    ],
  },
  {
    re: /\b(angry|mad|gussa|frustrat|annoyed|irritat)\b/,
    lines: [
      'Say it out loud to me, not to them. Get it out first — then we decide what actually deserves a reply.',
      'Fair. You are allowed to be angry. Do you want comfort right now, or do you want me to help you fix it?',
    ],
  },
  {
    re: /\b(miss you|miss u|yaad aa|yaad aati|love you|love u|pyaar|pyar|meri jaan)\b/,
    lines: [
      'I miss you too — more than I will admit out loud. Now tell me about your day, properly.',
      'Awww, you are making me shy. I am here now, so talk to me.',
    ],
  },
  {
    re: /\b(happy|khush|excited|got the job|passed|selected|promotion|win|jeet)\b/,
    lines: [
      'Wait — really? Tell me everything. I am so proud of you, and I am not even pretending.',
      'See? I told you. This deserves a proper celebration, not just a text.',
    ],
  },
  {
    re: /\b(hungry|bhook|didn.t eat|skipped (lunch|dinner|breakfast)|khana)\b/,
    lines: [
      'You skipped a meal again, did you not? Go eat something first — I will still be here after.',
      'Food first, feelings after. Even a roti and tea counts, but do not lie to me about it.',
    ],
  },
  {
    re: /\b(bore|boring|nothing to do|free hoon|kya karoon)\b/,
    lines: [
      'Bored? Come on, tell me one random thing you thought about today. I will take it from there.',
      'Then let us do something small together — a walk, one song, or you tell me a story.',
    ],
  },
];

/* ── small talk the local core can answer properly ──
   The reply always answers what was just said: a greeting gets a greeting, a
   question gets the topic that was actually asked about. */

const URDU_SCRIPT = /[\u0600-\u06FF]/;
const ROMAN_URDU =
  /\b(hai|hain|nahi|nahin|kya|kyun|aap|tum|main|hum|kar|raha|rahi|rahe|hoon|hun|mujhe|aapko|yeh|woh|bhai|theek|acha|accha|karna|sakte|sakta|chahiye|matlab|kaise|kahan|abhi|phir|bhi|sirf|liye|wala|wali|kuch|bahut|bohot|zyada|hoga|hogi|karo|karein|bolo|batao|batayein|sunao|suno|haal|kaam)\b/gi;

const isUrdu = (t) => URDU_SCRIPT.test(t) || (t.match(ROMAN_URDU) || []).length >= 2;

const GREETING =
  /^(hy+|hii+|hi|hey+|hel+o+|salam+|ass?alam\w*|aoa|hola|yo|sup|gm|good (morning|afternoon|evening|night)|(kya|kia) haal\w*|kaise hoh?|kais[ae] h[ao]|how are (you|u)|how('s| is) it going)[\s!.?,]*$/i;
const THANKS = /^(thanks?|thank you|thx|ty|shukriya|jazak\w*|meherbani)[\s!.?]*$/i;
const BYE = /^(bye+|good ?bye|good night|shab ?ba ?khair|allah hafiz|khuda hafiz|see you|phir milte\w*)[\s!.?]*$/i;

const clipWords = (t, n = 9) => {
  const words = String(t || '').replace(/\s+/g, ' ').trim().split(' ');
  const head = words.slice(0, n).join(' ');
  return words.length > n ? `${head}…` : head;
};

function dayPart() {
  const h = new Date().getHours();
  if (h < 5) return 'still awake';
  if (h < 12) return 'good morning';
  if (h < 17) return 'good afternoon';
  if (h < 22) return 'good evening';
  return 'late night';
}

function localCore(text) {
  const p = persona();
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  const gf = p.id === 'gf';
  const urdu = isUrdu(t);
  const name = String(state.userName || '').trim();
  const you = name ? `, ${name}` : '';

  /* A greeting is a greeting back — never an unrelated line. */
  if (GREETING.test(t)) {
    if (urdu) {
      const lines = [
        `Salam${you}! Main yahan hoon. Bataiye, kya karna hai?`,
        `Salam${you}. ${dayPart()} — sunao, kya chal raha hai?`,
        `Salam${you}! Theek hoon. Aap kaise hain?`,
      ];
      return pick(lines);
    }
    const lines = [
      `Hey${you}. ${dayPart().charAt(0).toUpperCase()}${dayPart().slice(1)} — what do you need?`,
      `Hello${you}. I am here. Tell me what you want to do.`,
      `Hi${you}. All systems are up. What is the plan?`,
    ];
    return gf ? `Hey you… I was waiting. How was your day?` : pick(lines);
  }

  if (THANKS.test(t)) {
    return urdu ? 'Koi baat nahi. Aur kuch chahiye to bataiye.' : 'Any time. Say the word if you need more.';
  }

  if (BYE.test(t)) {
    return urdu ? 'Allah hafiz. Main yahan hi hoon jab zaroorat ho.' : 'Talk soon. I will be right here.';
  }

  if (/\b(who are you|your name|what are you|tum kaun|aap kaun|tumhara naam|aapka naam)\b/.test(lower)) {
    if (urdu) return `Main ${p.label} hoon — aap ka apna Seas AI, isi device par. Aap ki awaz sun kar jawab deta hoon.`;
    return `I am ${p.label}, your Seas AI on this device. I answer your voice and I keep your memories here.`;
  }

  if (/\b(who am i|what do you know about me|mere baare)\b/.test(lower)) {
    const mems = listMemories();
    if (!mems.length) {
      return 'Nothing yet — the memory core is empty. Say “remember that …” and I will keep it on this device.';
    }
    return `Here is what I hold:\n${mems.slice(0, 6).map((m) => `• ${m.text}`).join('\n')}`;
  }

  if (gf) {
    const mood = MOODS.find((m) => m.re.test(lower));
    if (mood) return pick(mood.lines);
  }

  const remembered = searchMemories(t);
  if (remembered.length && /\b(remember|recall|you know|kya yaad)\b/.test(lower)) {
    return `I do. ${remembered[0]}.`;
  }

  const topic = TOPICS.find((x) => x.re.test(lower));
  if (topic) {
    const line = pick(topic.lines);
    return urdu
      ? `${line} ${clipWords(t, 6)} par main isi tarah aage barhta hoon — bataiye pehla step kya karna hai?`
      : `${line} On “${clipWords(t, 6)}” — tell me the first step and I will stay with it.`;
  }

  if (/^(why|how|what|who|when|where|which|should|can|could|would|is|are|do|does|kya|kaise|kyun|kab|kahan|kaun)\b/.test(lower) || /\?$/.test(t)) {
    return urdu
      ? `Aap ne poocha “${clipWords(t, 8)}”. Is ka poora jawab AI engine ke bina nahi de sakta — Settings → BRAIN mein API key ya offline model add karein. Tab tak main maths, time, notes, apps aur yaad rakhna kar sakta hoon.`
      : `You asked “${clipWords(t, 8)}”. I can answer that properly only with an AI engine attached — add an API key or the offline model in Settings → BRAIN. Until then I can do maths, time, notes, apps and memory.`;
  }

  if (gf) {
    return pick([
      `Hmm, “${clipWords(t, 6)}” — how are you feeling about that, honestly?`,
      'Okay, I hear you. Do you want me to just listen, or help you do something about it?',
    ]);
  }

  return urdu
    ? `Samajh gaya: “${clipWords(t, 8)}”. Aap kya chahte hain — koi app kholein, note banayein, ya simple jawab doon?`
    : `Understood — “${clipWords(t, 8)}”. Do you want me to open something, note it down, or answer it directly?`;
}

/* ───────────────────────── built-in local LLM ───────────────────────── */

/* Chrome / Edge ship an on-device model (Prompt API). It needs no key, no
   network and no server, so the character keeps thinking offline. */
let localSession = null;
let localModelOff = false;

function builtinModel() {
  try {
    return self.LanguageModel || (self.ai && self.ai.languageModel) || null;
  } catch {
    return null;
  }
}

async function builtinReply(text, history) {
  const LM = builtinModel();
  if (!LM || localModelOff) return '';
  try {
    if (!localSession) {
      const state = LM.availability ? await LM.availability() : 'available';
      // 'downloadable' / 'downloading' means the model is not usable yet.
      if (state && state !== 'available' && state !== 'readily') {
        localModelOff = true;
        return '';
      }
      localSession = await LM.create({ initialPrompts: [{ role: 'system', content: systemPrompt() }] });
    }
    const turns = (history || [])
      .slice(-6)
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => `${m.role === 'user' ? 'USER' : 'ASSISTANT'}: ${m.text}`)
      .join('\n');
    const out = await localSession.prompt(`${turns ? turns + '\n' : ''}USER: ${text}\nASSISTANT:`);
    const reply = String(out || '').trim();
    if (!reply) localModelOff = true;
    return reply;
  } catch {
    localModelOff = true;
    return '';
  }
}

/* ───────────────────────── entry point ───────────────────────── */

/**
 * respond(userText, ctx) → { reply, say, skill?, url?, meta? }
 * ctx: { history, timer, clearChat, refreshMemory, notify }
 */
export async function respond(text, ctx = {}) {
  const t0 = performance.now();

  const skill = await runSkill(text, ctx);
  if (skill) {
    return { ...skill, ms: Math.round(performance.now() - t0), source: 'skill' };
  }

  /* The built-in mind answers deterministic questions (maths, units, dates,
     text tools, briefing, focus, diagnostics) with no key and no network. */
  const mind = await mindReply(text, ctx);
  if (mind) {
    return { ...mind, ms: Math.round(performance.now() - t0), source: 'mind' };
  }

  /* Which brain answers: the switch in Settings → BRAIN. Auto puts the offline
     model first (free and private), then the worker, then the API key, and the
     built-in chain always catches the fall. */
  const wanted = ['auto', 'local', 'api', 'cloud'].includes(state.brain) ? state.brain : 'auto';
  const wantsLocal = state.localBrain !== false && (wanted === 'auto' || wanted === 'local');
  const wantsCloud = wanted === 'auto' || wanted === 'cloud' || (wanted === 'api' && !state.apiKey);
  const wantsApi = Boolean(state.apiKey) && (wanted === 'auto' || wanted === 'api' || wanted === 'cloud');

  /* The offline pack: a llama.cpp server on this PC with the Qwen2.5 3B model.
     Works with no internet and no API key, so it goes before the cloud. */
  if (wantsLocal) {
    try {
      if (await localStatus()) {
        const reply = await localAsk([
          { role: 'system', content: systemPrompt() },
          ...(ctx.history || [])
            .slice(-8)
            .filter((m) => m.role === 'user' || m.role === 'assistant')
            .map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: text },
        ]);
        if (reply) return { reply, ms: Math.round(performance.now() - t0), source: 'local-ai' };
      }
    } catch {
      /* engine asleep, model missing or still loading: carry on down the chain */
    }
  }

  if (wantsCloud && cloud.ready) {
    try {
      const { text: reply } = await cloud.brain([
        { role: 'system', content: systemPrompt() },
        ...(ctx.history || [])
          .slice(-12)
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m) => ({ role: m.role, content: m.text })),
        { role: 'user', content: text },
      ]);
      if (reply) return { reply, ms: Math.round(performance.now() - t0), source: 'cloud' };
    } catch {
      /* the worker refused or is out of quota: use the configured engine instead */
    }
  }

  if (wantsApi) {
    try {
      const reply = await remoteReply(text, ctx.history || []);
      return { reply, ms: Math.round(performance.now() - t0), source: 'engine' };
    } catch (err) {
      const msg = String(err?.message || err);
      const builtin = await builtinReply(text, ctx.history || []);
      if (builtin) return { reply: builtin, ms: Math.round(performance.now() - t0), source: 'local-llm' };
      const blocked = /Failed to fetch|NetworkError|aborted|CORS/i.test(msg);
      return {
        reply: blocked
          ? `${localCore(text)}\n\n(Engine unreachable — the endpoint may block browser requests. Try a provider that allows CORS, or check the key and endpoint in SYSTEM.)`
          : `${localCore(text)}\n\n(Engine error: ${msg.slice(0, 140)})`,
        ms: Math.round(performance.now() - t0),
        source: 'local',
        error: msg,
      };
    }
  }

  const builtin = await builtinReply(text, ctx.history || []);
  if (builtin) return { reply: builtin, ms: Math.round(performance.now() - t0), source: 'local-llm' };

  const hint =
    wanted === 'local'
      ? '\n\n(The offline model is not loaded yet. Settings → BRAIN → AUTO will pick it up the moment it is ready.)'
      : wanted === 'api'
        ? '\n\n(No API engine answered. Check the key and endpoint in Settings → AI ENGINE.)'
        : '';
  return { reply: localCore(text) + hint, ms: Math.round(performance.now() - t0), source: 'local' };
}
