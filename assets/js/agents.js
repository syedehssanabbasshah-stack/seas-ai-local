/* ══════════════════════════════════════════════
   agents.js — Agent Town
   A pixel office where four local agents work at
   their own desk. You walk in as the manager, pick
   a seat with a click or press E next to it, and
   give the task. The seat answers with the brain
   when one is bound, and with its own rules when not.
   ══════════════════════════════════════════════ */

import { respond } from './brain.js?v=8';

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
  const shadows = [];
  PIXELS.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '#') shadows.push(`${x * 2.6}px ${y * 2.6}px 0 0 ${color}`);
    });
  });
  el.style.width = '2.6px';
  el.style.height = '2.6px';
  el.style.margin = '0 auto';
  el.style.background = 'transparent';
  el.style.boxShadow = shadows.join(',');
  return el;
}

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/* ── the office ── */
const DESKS = [
  { x: 14, y: 78 },
  { x: 38, y: 78 },
  { x: 62, y: 78 },
  { x: 86, y: 78 },
];
const SPOTS = {
  board: { x: 16, y: 30 },
  rack: { x: 84, y: 30 },
  plant: { x: 66, y: 22 },
  rug: { x: 50, y: 50 },
};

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
  { name: 'ALICE', role: 'Researcher', color: '#35f0ff' },
  { name: 'BOB', role: 'Builder', color: '#7c5cff' },
  { name: 'CAROL', role: 'Analyst', color: '#4dffa8' },
  { name: 'DAVE', role: 'Critic', color: '#ffb13c' },
];

export class AgentTown {
  constructor({ stage, logEl, seatEl }) {
    this.stage = stage;
    this.logEl = logEl;
    this.seatEl = seatEl;
    this.agents = [];
    this.deployed = false;
    this.turn = 0;
    this.busy = false;
    this.queue = [];
    this.selected = null;
    this.walkTimer = null;
    this.keys = new Set();
  }

  deploy() {
    if (this.deployed) return;
    this.deployed = true;
    this.stage.innerHTML = '';

    this.stage.append(
      this.furn('rug', { x: 50, y: 52 }, 'Meeting rug'),
      this.furn('board', { x: 15, y: 17 }, 'Whiteboard'),
      this.furn('rack', { x: 85, y: 16 }, 'Server rack'),
      this.furn('plant', { x: 66, y: 15 }, 'Plant')
    );

    ROSTER.forEach((spec, i) => {
      const desk = DESKS[i];
      this.stage.append(this.furn('desk', desk, `${spec.role} desk`));

      const el = document.createElement('div');
      el.className = 'agent';
      el.style.color = spec.color;

      const bubble = document.createElement('div');
      bubble.className = 'bubble';

      const tag = document.createElement('div');
      tag.className = 'tag';
      tag.textContent = spec.role.toUpperCase();

      el.append(bubble, sprite(spec.color), tag);
      el.style.left = `${desk.x}%`;
      el.style.top = `${desk.y - 16}%`;
      el.addEventListener('click', () => this.select(this.agents.find((a) => a.el === el)));
      this.stage.appendChild(el);

      this.agents.push({
        ...spec,
        el,
        bubble,
        tag,
        desk,
        home: { x: desk.x, y: desk.y - 16 },
        status: 'idle',
        memory: [],
      });
    });

    this.stage.append(this.manager());
    this.log('Agent Town online', '4 local seats ready. Click a seat or press E next to it.');
    this.paintSeat();
    this.bindKeys();
    this.walkTimer = setInterval(() => this.wander(), 3200);
  }

  furn(kind, pos, label) {
    const el = document.createElement('i');
    el.className = `furn f-${kind}`;
    el.style.left = `${pos.x}%`;
    el.style.top = `${pos.y}%`;
    if (label) el.title = label;
    return el;
  }

  manager() {
    const el = document.createElement('div');
    el.className = 'agent me';
    el.id = 'townMe';
    el.style.color = '#8ff0ff';
    el.style.left = '50%';
    el.style.top = '44%';

    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = 'YOU · MANAGER';

    el.append(sprite('#8ff0ff'), tag);
    this.me = { x: 50, y: 44, el };
    return el;
  }

  bindKeys() {
    if (this.keysBound) return;
    this.keysBound = true;

    document.addEventListener('keydown', (e) => {
      if (!this.open()) return;
      const t = (e.target?.tagName || '').toLowerCase();
      if (t === 'input' || t === 'textarea' || e.target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      const move = { arrowup: [0, -4], w: [0, -4], arrowdown: [0, 4], s: [0, 4], arrowleft: [-4, 0], a: [-4, 0], arrowright: [4, 0], d: [4, 0] };
      if (move[k]) {
        e.preventDefault();
        this.walkMe(move[k][0], move[k][1]);
        return;
      }
      if (k === 'e') {
        e.preventDefault();
        const near = this.nearest();
        if (near) this.select(near);
        document.querySelector('#taskInput')?.focus();
      }
    });
  }

  open() {
    const drawer = document.querySelector('#drawer');
    return Boolean(drawer && drawer.getAttribute('aria-hidden') === 'false');
  }

  walkMe(dx, dy) {
    if (!this.me) return;
    this.me.x = clamp(this.me.x + dx, 4, 96);
    this.me.y = clamp(this.me.y + dy, 10, 88);
    this.me.el.style.left = `${this.me.x}%`;
    this.me.el.style.top = `${this.me.y}%`;
  }

  nearest() {
    if (!this.me) return null;
    let best = null;
    let gap = 16;
    for (const a of this.agents) {
      const d = Math.hypot(a.home.x - this.me.x, a.home.y - this.me.y);
      if (d < gap) {
        gap = d;
        best = a;
      }
    }
    return best;
  }

  select(agent) {
    if (!agent) return;
    this.selected = agent;
    for (const a of this.agents) a.el.classList.toggle('is-selected', a === agent);
    this.paintSeat();
    this.say(agent, `Baat karein — task likhein.`, 3600);
    this.log('Seat', `${agent.name} selected`);
  }

  paintSeat() {
    if (!this.seatEl) return;
    const a = this.selected;
    this.seatEl.textContent = a
      ? `TALKING TO ${a.name} · ${a.role}`
      : 'SEAT: AUTO — click an agent or press E next to one';
  }

  setStatus(agent, status) {
    agent.status = status;
    const label =
      status === 'running'
        ? 'RUNNING'
        : status === 'queued'
        ? 'QUEUED'
        : status === 'done'
        ? 'DONE'
        : agent.role.toUpperCase();
    agent.tag.textContent = label;
    agent.el.classList.toggle('is-working', status === 'running');
    agent.el.classList.toggle('is-done', status === 'done');
  }

  wander() {
    if (this.busy) return;
    for (const a of this.agents) {
      if (a.status !== 'idle' || Math.random() > 0.4) continue;
      const spot = pick([a.home, SPOTS.board, SPOTS.rack, SPOTS.plant, SPOTS.rug]);
      a.el.style.left = `${spot.x}%`;
      a.el.style.top = `${spot.y}%`;
    }
    if (this.me && Math.random() > 0.7) this.walkMe(rand(-6, 6), rand(-6, 6));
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
    this.setStatus(agent, 'running');
    /* walk to the desk and sit down */
    agent.el.style.left = `${agent.home.x}%`;
    agent.el.style.top = `${agent.home.y + 3}%`;
    this.say(agent, 'Working…', 2400);

    await wait(520 + Math.random() * 420);

    const output = await this.think(agent, task, context);
    agent.memory.push(output);
    if (agent.memory.length > 6) agent.memory.shift();
    this.say(agent, output, 7000);
    this.log(agent.name, output);
    this.setStatus(agent, 'done');

    await wait(5200);
    if (agent.status === 'done') this.setStatus(agent, 'idle');
    return output;
  }

  pickSeat() {
    if (this.selected) return this.selected;
    const agent = this.agents[this.turn % this.agents.length];
    this.turn += 1;
    return agent;
  }

  /* ── assign one task to the picked seat ── */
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

    const agent = this.pickSeat();
    this.setStatus(agent, 'queued');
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
    this.selected = null;
    this.queue = [];
    this.stage.innerHTML = '';
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
