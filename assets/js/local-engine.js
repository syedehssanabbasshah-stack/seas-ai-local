/* ══════════════════════════════════════════════
   local-engine.js — the offline brain
   The local pack (see local-ai/) runs a llama.cpp
   server on 127.0.0.1:8787 with the Qwen2.5 3B model.
   Inside the PC app the request goes through the main
   process (no CORS, engine started on demand); in a
   plain browser we ask the server directly.
   Nothing here needs internet or an API key.
   ══════════════════════════════════════════════ */

import { isDesktop, pcRun } from './desktop.js';

export const LOCAL_PORT = 8787;
const ORIGIN = `http://127.0.0.1:${LOCAL_PORT}`;

let probedAt = 0;
let probedUp = false;
let starting = null;

/**
 * How the app-managed brain is doing right now — the download percentage, the
 * load phase, or an error. The PC app downloads and starts the model by itself
 * on launch, so nothing here needs a command from the user.
 */
export async function localBoot() {
  const read = typeof window !== 'undefined' ? window.seasDesktop?.localBrainBoot : null;
  if (!read) return null;
  try {
    return await read();
  } catch {
    return null;
  }
}

/** One readable sentence for the current boot state, or '' when there is nothing to say. */
export function bootLine(boot) {
  if (!boot || !boot.phase || boot.phase === 'idle') return '';
  if (boot.phase === 'waiting') return 'Sign in — the offline brain download starts after that.';
  if (boot.phase === 'downloading') {
    const pct = Math.max(0, Math.min(99, Number(boot.percent) || 0));
    const total = Number(boot.totalMb) || 2100;
    const done = Number(boot.doneMb) || 0;
    return `Downloading the offline brain — ${pct}% (${done} of ${total} MB). It starts the moment the file is complete.`;
  }
  if (boot.phase === 'loading') return 'Offline brain loading — the first answer takes a few seconds, then it runs entirely on this PC.';
  if (boot.phase === 'ready') return '';
  if (boot.phase === 'error') return `Offline brain: ${boot.error || 'the download stopped'}. It resumes the next time the app opens.`;
  return '';
}

/** Is the offline engine answering right now? (cached for a few seconds) */
export async function localStatus({ force = false, maxAge = 10000 } = {}) {
  if (!force && Date.now() - probedAt < maxAge) return probedUp;
  probedAt = Date.now();
  probedUp = false;

  if (isDesktop()) {
    try {
      const info = await pcRun('local_engine_status', {});
      probedUp = Boolean(info?.running);
    } catch {
      probedUp = false;
    }
    return probedUp;
  }

  try {
    const res = await fetch(`${ORIGIN}/health`, { cache: 'no-store', signal: AbortSignal.timeout(1500) });
    probedUp = res.ok;
  } catch {
    probedUp = false;
  }
  return probedUp;
}

/**
 * Make sure the engine is up (desktop only). The app normally does this by
 * itself on launch; this is the manual path behind "start local brain".
 */
export async function localStart() {
  if (!isDesktop()) throw new Error('The offline brain runs in the Seas AI PC app. Install the app, then open it.');
  if (starting) return starting;
  starting = (async () => {
    await pcRun('local_engine_start', {});
    for (let i = 0; i < 60; i++) {
      if (await localStatus({ force: true })) return true;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('The engine started but is not answering on port 8787 yet. First load of the model can take a minute.');
  })().finally(() => {
    starting = null;
  });
  return starting;
}

/**
 * localAsk(messages) → the model's reply text.
 * messages: [{ role: 'system'|'user'|'assistant', content }]
 */
export async function localAsk(messages, { temperature = 0.7, max_tokens = 600 } = {}) {
  if (isDesktop()) {
    const out = await pcRun('local_ask', { messages, temperature, max_tokens });
    const text = String(out?.text || '').trim();
    if (!text) throw new Error('the local engine sent an empty reply');
    return text;
  }

  const res = await fetch(`${ORIGIN}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'local', messages, temperature, max_tokens, stream: false }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`local engine HTTP ${res.status}`);
  const data = await res.json();
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('the local engine sent an empty reply');
  return text;
}
