/* ══════════════════════════════════════════════
   agents.js — Agent Town
   A multi-agent workspace: four seats with their own
   role, a shared task, and real thinking behind them.
   Each seat answers with the brain when one is bound,
   and falls back to its own local reasoning when not.
   ══════════════════════════════════════════════ */

import { respond } from './brain.js?v=7';

const PIXELS = [
  '..####..',
  '.#....#.',
  '.#.##.#.',
  '.#....#.',
  '..####..',
  '.######.',
  '.#.##.#.',
  '..#..#..',
];

function sprite(color) {
  const el = document.createElement('div');
  el.className = 'sprite';
  el.style.color = color;
  const shadows = [];
  PIXELS.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '#') shadows.push(`${x * 2.6}px ${y * 2.6}px 0 0 ${color}`);
    });
  });
  el.style.width = '2.6px';
  el.style.height = '2.6px';
  el.style.marginLeft = 'auto';
  el.style.marginRight = 'auto';
  el.style.boxShadow = shadows.join(',');
  el.style.background = 'transparent';
  return el;
}

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ── local reasoning, one per role (also the fallback) ── */
const WORK = {
  Researcher: (task) => {
    const angle = pick([
      'three angles worth checking',
      'one strong counter-argument',
      'two sources that disagree',
      'a primary source to verify',
    ]);
    return `Scanned the brief for “${trim(task)}”. Found ${angle}.`;
  },
  Builder: (task) => {
    const parts = pick([
      'split it into three steps, first one is small enough to start now',
      'sketched the structure, dependencies are all local',
      'drafted a first version and marked the risky part',
      'listed what to remove before adding anything',
    ]);
    return `On “${trim(task)}”: I ${parts}.`;
  },
  Analyst: (task) => {
    const note = pick([
      'the cost is mostly waiting time, not effort',
      'two of the requirements overlap and can merge',
      'the first 20% delivers most of the value',
      'there is one assumption nobody has tested yet',
    ]);
    return `Read “${trim(task)}”. My read: ${note}.`;
  },
  Critic: (task) => {
    const note = pick([
      'the goal is clear but the success measure is not',
      'it is framed as a feature when it is really a decision',
      'you are solving the symptom, not the cause',
      'scope is the risk here, not difficulty',
    ]);
    return `On “${trim(task)}” — ${note}.`;
  },
};

function trim(t) {
  const s = String(t).replace(/\s+/g, ' ').trim();
  return s.length > 34 ? `${s.slice(0, 34)}…` : s;
}

const ROLE_BRIEF = {
  Researcher:
    'You gather what matters: the two or three facts that decide the task, the source to verify, and the angle nobody has checked. Two sentences, no lists.',
  Builder:
    'You make the first working version: the smallest concrete next step, what to build first, and what to leave out. Two sentences, no lists.',
  Analyst:
    'You read the shape of the problem: where the cost really sits, what overlaps, what the first 20% buys. Two sentences, no lists.',
  Critic:
    'You find the weak point: the untested assumption, the missing success measure, the symptom being mistaken for the cause. Two sentences, no lists.',
};

export const ROSTER = [
  { name: 'HERMES-1', role: 'Researcher', color: '#35f0ff' },
  { name: 'HERMES-2', role: 'Builder', color: '#7c5cff' },
  { name: 'HERMES-3', role: 'Analyst', color: '#4dffa8' },
  { name: 'HERMES-4', role: 'Critic', color: '#ffb13c' },
];

export class AgentTown {
  constructor({ stage, logEl }) {
    this.stage = stage;
    this.logEl = logEl;
    this.agents = [];
    this.deployed = false;
    this.turn = 0;
    this.busy = false;
    this.queue = [];
    this.walkTimer = null;
  }

  deploy() {
    if (this.deployed) return;
    this.deployed = true;
    this.stage.innerHTML = '';

    ROSTER.forEach((spec, i) => {
      const el = document.createElement('div');
      el.className = 'agent';
      el.style.color = spec.color;

      const bubble = document.createElement('div');
      bubble.className = 'bubble';

      el.appendChild(bubble);
      el.appendChild(sprite(spec.color));

      const tag = document.createElement('div');
      tag.className = 'tag';
      tag.textContent = spec.role.toUpperCase();
      el.appendChild(tag);

      const x = 14 + i * 23;
      const y = 45 + (i % 2 ? -14 : 16);
      el.style.left = `${x}%`;
      el.style.top = `${y}%`;
      this.stage.appendChild(el);

      this.agents.push({ ...spec, el, bubble, x, y, status: 'idle', memory: [] });
    });

    this.log('Agent Town online', '4 local seats ready. Assign a task.');
    this.walkTimer = setInterval(() => this.wander(), 2600);
  }

  wander() {
    for (const a of this.agents) {
      if (a.status !== 'idle' || Math.random() > 0.55) continue;
      const x = Math.round(rand(8, 88));
      const y = Math.round(rand(18, 82));
      a.x = x;
      a.y = y;
      a.el.style.left = `${x}%`;
      a.el.style.top = `${y}%`;
    }
  }

  log(title, text) {
    const li = document.createElement('li');
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    li.innerHTML = `<b>${time}</b> ${title}${text ? ` — ${text}` : ''}`;
    this.logEl.prepend(li);
    while (this.logEl.children.length > 24) this.logEl.lastElementChild.remove();
  }

  say(agent, text, keep = 5200) {
    agent.bubble.textContent = text;
    agent.el.classList.add('has-bubble');
    clearTimeout(agent._bubbleTimer);
    agent._bubbleTimer = setTimeout(() => agent.el.classList.remove('has-bubble'), keep);
  }

  /* ── one seat thinks about the task ── */
  async think(agent, task, context = '') {
    const prompt = [
      `You are ${agent.name}, the ${agent.role} seat in Seas AI's Agent Town.`,
      ROLE_BRIEF[agent.role] || '',
      context ? `What the other seats already reported:\n${context}` : '',
      agent.memory.length ? `What you already established:\n${agent.memory.slice(-3).join('\n')}` : '',
      `The manager's task: "${String(task).replace(/\s+/g, ' ').trim()}"`,
      'Answer as this seat, in first person, two sentences at most. No markdown, no lists, no preamble.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const result = await respond(prompt, { history: [] });
      const reply = String(result?.reply || '').trim();
      if (reply && reply.length > 8) return reply;
    } catch {
      /* no brain bound: the seat still answers from its own rules */
    }
    return (WORK[agent.role] || WORK.Analyst)(task);
  }

  async work(agent, task, context = '') {
    agent.status = 'working';
    agent.el.classList.add('is-working');
    agent.el.style.left = `${Math.round(rand(30, 68))}%`;
    agent.el.style.top = `${Math.round(rand(34, 66))}%`;
    this.say(agent, 'Working…', 2400);

    await wait(520 + Math.random() * 420);

    const output = await this.think(agent, task, context);
    agent.memory.push(output);
    if (agent.memory.length > 6) agent.memory.shift();
    this.say(agent, output, 7000);
    this.log(agent.name, output);

    agent.status = 'idle';
    agent.el.classList.remove('is-working');
    return output;
  }

  /* ── assign one task to the next free seat ── */
  async assign(task, { context = '' } = {}) {
    const clean = String(task || '').trim();
    if (!clean) return null;
    if (!this.deployed) this.deploy();
    if (this.busy) {
      this.queue.push(clean);
      this.log('Queued', trim(clean));
      return null;
    }
    this.busy = true;

    const agent = this.agents[this.turn % this.agents.length];
    this.turn += 1;
    this.log(agent.name, `started — ${trim(clean)}`);

    const output = await this.work(agent, clean, context);

    this.busy = false;
    if (this.queue.length) {
      const next = this.queue.shift();
      this.assign(next);
    }
    return { agent: agent.name, role: agent.role, output };
  }

  /* ── the whole team, each seat building on the last ── */
  async assignTeam(task) {
    const clean = String(task || '').trim();
    if (!clean) return null;
    if (!this.deployed) this.deploy();
    if (this.busy) {
      this.queue.push(clean);
      this.log('Queued', trim(clean));
      return null;
    }
    this.busy = true;
    this.log('TEAM', `briefed on — ${trim(clean)}`);

    const reports = [];
    let context = '';
    for (const agent of this.agents) {
      const output = await this.work(agent, clean, context);
      reports.push({ agent: agent.name, role: agent.role, output });
      context += `${agent.name} (${agent.role}): ${output}\n`;
    }

    const summary = reports.map((r) => `${r.role}: ${r.output}`).join(' ');
    this.log('TEAM', `done — ${reports.length} seats reported`);
    this.busy = false;
    if (this.queue.length) {
      const next = this.queue.shift();
      this.assignTeam(next);
    }
    return { reports, summary };
  }

  stop() {
    clearInterval(this.walkTimer);
    this.deployed = false;
    this.agents = [];
    this.queue = [];
    this.stage.innerHTML = '';
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
