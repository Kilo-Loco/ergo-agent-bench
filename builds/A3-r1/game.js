/* AEGIS — Core Defense
 * A one-button-plus arcade game. Rotate the shield, deflect the swarm.
 * Plain canvas + WebAudio. No dependencies, no build step.
 */
(() => {
'use strict';

const TAU = Math.PI * 2;
const CFG = {
  maxHp: 5,
  shieldArc: 1.22,
  shieldTurn: 3.7,
  pulseCooldown: 8,
  waveLength: 20,
  invulnTime: 0.7,
};

const TYPES = {
  drone:    { r: 10, speed: 1.00, hp: 1, damage: 1, score: 100, color: '#ff4d8d', name: 'DRONE' },
  darter:   { r: 7,  speed: 1.55, hp: 1, damage: 1, score: 150, color: '#ffd166', name: 'DARTER' },
  tank:     { r: 20, speed: 0.62, hp: 2, damage: 2, score: 300, color: '#ff8c42', name: 'SIEGE' },
  splitter: { r: 13, speed: 0.85, hp: 1, damage: 1, score: 250, color: '#b388ff', name: 'SPLITTER' },
  shard:    { r: 6,  speed: 1.18, hp: 1, damage: 1, score: 75,  color: '#e3b8ff', name: 'SHARD' },
};

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

function angWrap(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function fmt(n) { return Math.floor(n).toLocaleString('en-US'); }
function timeFmt(s) {
  const m = (s / 60) | 0;
  const sec = (s % 60) | 0;
  return m + ':' + String(sec).padStart(2, '0');
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/* ------------------------------ storage ------------------------------ */
const Store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('aegis.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('aegis.' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  },
};

/* ------------------------------- audio ------------------------------- */
const Sound = {
  ctx: null,
  master: null,
  muted: Store.get('muted', false),
  hum: null,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  setMuted(m) {
    this.muted = m;
    Store.set('muted', m);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.015);
    }
    updateSoundButton();
  },
  toggle() { this.setMuted(!this.muted); },

  tone(f1, f2, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f1), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  },

  noise(dur = 0.25, vol = 0.25, freq = 1200, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, (this.ctx.sampleRate * dur) | 0);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.25), t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  },

  ui() { this.tone(520, 760, 0.07, 'square', 0.10); },
  start() {
    this.tone(220, 440, 0.16, 'sawtooth', 0.16);
    this.tone(440, 880, 0.20, 'square', 0.10, 0.10);
    this.tone(660, 1320, 0.22, 'sine', 0.14, 0.20);
  },
  deflect(combo) {
    const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
    const semi = scale[Math.min(combo, scale.length - 1)];
    const f = 360 * Math.pow(2, semi / 12);
    this.tone(f, f * 1.8, 0.09, 'square', 0.13);
    this.tone(f * 2, f * 2.4, 0.06, 'sine', 0.10);
  },
  crack() {
    this.tone(180, 70, 0.16, 'square', 0.20);
    this.noise(0.14, 0.18, 900);
  },
  split() { this.tone(700, 240, 0.16, 'sawtooth', 0.10); },
  pulse() {
    this.tone(130, 980, 0.34, 'sawtooth', 0.16);
    this.tone(260, 1560, 0.28, 'sine', 0.16, 0.03);
    this.noise(0.3, 0.10, 2400);
  },
  coreHit() {
    this.tone(150, 36, 0.42, 'sawtooth', 0.30);
    this.noise(0.4, 0.34, 700);
  },
  wave() {
    this.tone(440, 440, 0.10, 'square', 0.10);
    this.tone(660, 660, 0.12, 'square', 0.10, 0.11);
    this.tone(880, 990, 0.18, 'square', 0.10, 0.23);
  },
  gameOver() {
    this.tone(392, 392, 0.22, 'sawtooth', 0.18);
    this.tone(311, 311, 0.22, 'sawtooth', 0.18, 0.22);
    this.tone(233, 110, 0.60, 'sawtooth', 0.20, 0.44);
    this.noise(0.8, 0.24, 600, 0.44);
  },
  startHum() {
    if (!this.ctx || !this.master || this.hum) return;
    try {
      const gain = this.ctx.createGain();
      gain.gain.value = 0.022;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sine'; o2.type = 'triangle';
      o1.frequency.value = 55;
      o2.frequency.value = 55.7;
      o1.connect(filter); o2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      o1.start(); o2.start();
      this.hum = { o1, o2, gain };
    } catch (e) { this.hum = null; }
  },
  stopHum() {
    if (!this.hum || !this.ctx) return;
    const { o1, o2, gain } = this.hum;
    this.hum = null;
    try {
      const t = this.ctx.currentTime;
      gain.gain.setTargetAtTime(0.0001, t, 0.08);
      o1.stop(t + 0.5); o2.stop(t + 0.5);
    } catch (e) { /* already stopped */ }
  },
};

/* -------------------------------- view ------------------------------- */
const View = {
  w: 0, h: 0, dpr: 1,
  cx: 0, cy: 0,
  coreR: 48, orbit: 150, spawnR: 600, pulseMax: 420,
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  View.w = window.innerWidth;
  View.h = window.innerHeight;
  View.dpr = dpr;
  View.cx = View.w / 2;
  View.cy = View.h / 2;
  const m = Math.min(View.w, View.h);
  View.orbit = clamp(m * 0.225, 104, 178);
  View.coreR = View.orbit * 0.34;
  View.spawnR = Math.hypot(View.w, View.h) / 2 + 70;
  View.pulseMax = Math.min(Math.hypot(View.w, View.h) * 0.44, 500);
  const canvas = $('game');
  canvas.width = Math.round(View.w * dpr);
  canvas.height = Math.round(View.h * dpr);
  canvas.style.width = View.w + 'px';
  canvas.style.height = View.h + 'px';
  buildStars();
}

/* ------------------------------- state ------------------------------- */
const Game = {
  state: 'title',
  runId: 0,
  time: 0,
  globalTime: 0,
  score: 0,
  best: Store.get('best', 0),
  hp: CFG.maxHp,
  wave: 1,
  combo: 0,
  maxCombo: 0,
  multiplier: 1,
  deflects: 0,
  kills: 0,
  shake: 0,
  flash: 0,
  invuln: 0,
  spawnTimer: 0.8,
  spawnQueue: [],
  projectiles: [],
  particles: [],
  rings: [],
  texts: [],
  pulses: [],
  pulseSeq: 0,
  pulseCd: 0,
  banner: null,
  gridRot: 0,
  shield: {
    angle: -Math.PI / 2,
    target: -Math.PI / 2,
    arc: CFG.shieldArc,
    flash: 0,
  },
};

const Input = {
  keys: new Set(),
  pointerDriven: false,
  pointerX: 0,
  pointerY: 0,
  touching: false,
};

let stars = [];
function buildStars() {
  stars = [];
  const count = Math.round(clamp((View.w * View.h) / 9000, 70, 190));
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * View.w,
      y: Math.random() * View.h,
      r: rand(0.4, 1.6),
      phase: rand(0, TAU),
      speed: rand(0.6, 2.2),
      tint: Math.random() < 0.18 ? '#9fd8ff' : '#ffffff',
    });
  }
}

/* ------------------------------ effects ------------------------------ */
function burst(x, y, color, count = 14, power = 240, size = 3) {
  const room = 700 - Game.particles.length;
  count = Math.min(count, room);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const sp = rand(power * 0.2, power);
    const life = rand(0.25, 0.75);
    Game.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life,
      maxLife: life,
      size: rand(size * 0.4, size * 1.3),
      color,
      drag: rand(1.5, 4),
    });
  }
}

function addRing(x, y, color, maxR = 100, dur = 0.4, width = 3) {
  Game.rings.push({ x, y, r: 6, maxR, t: 0, dur, color, width });
}

function floatText(x, y, text, color = '#c9faff', size = 16) {
  Game.texts.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9 });
}

/* ----------------------------- spawning ------------------------------ */
function currentBaseSpeed() {
  return 118 + Math.min(200, Game.time * 1.7);
}
function currentSpawnInterval() {
  return Math.max(0.30, 0.98 - Game.time * 0.0076);
}

function pickType() {
  const t = Game.time;
  const r = Math.random();
  const tankP = t > 30 ? Math.min(0.20, 0.08 + (t - 30) * 0.0016) : 0;
  const splitP = t > 48 ? Math.min(0.17, 0.06 + (t - 48) * 0.0012) : 0;
  const dartP = t > 12 ? Math.min(0.32, 0.14 + (t - 12) * 0.0020) : 0;
  if (r < tankP) return 'tank';
  if (r < tankP + splitP) return 'splitter';
  if (r < tankP + splitP + dartP) return 'darter';
  return 'drone';
}

function spawnProjectile(typeName, angle = Math.random() * TAU) {
  if (Game.projectiles.length > 110) return null;
  const type = typeName || pickType();
  const def = TYPES[type];
  const sx = View.cx + Math.cos(angle) * View.spawnR;
  const sy = View.cy + Math.sin(angle) * View.spawnR;
  const tx = View.cx + rand(-16, 16);
  const ty = View.cy + rand(-16, 16);
  const a = Math.atan2(ty - sy, tx - sx);
  const speed = currentBaseSpeed() * def.speed * rand(0.92, 1.08);
  const p = {
    id: (Game.pulseSeq += 1),
    type,
    def,
    x: sx, y: sy, px: sx, py: sy,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    speed,
    r: def.r,
    hp: def.hp,
    rot: a,
    spin: rand(-2.5, 2.5),
    age: 0,
    seed: rand(0, TAU),
    hitCd: 0,
    pulseMark: -1,
  };
  Game.projectiles.push(p);
  return p;
}

function spawnShard(x, y, angle) {
  const def = TYPES.shard;
  const speed = currentBaseSpeed() * def.speed * rand(0.95, 1.08);
  const p = {
    id: (Game.pulseSeq += 1),
    type: 'shard', def,
    x, y, px: x, py: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    speed, r: def.r, hp: 1,
    rot: angle, spin: rand(-5, 5),
    age: 0, seed: rand(0, TAU), hitCd: 0, pulseMark: -1,
  };
  Game.projectiles.push(p);
  return p;
}

/* ----------------------------- gameplay ------------------------------ */
function resetGame() {
  Game.runId += 1;
  Game.time = 0;
  Game.score = 0;
  Game.hp = CFG.maxHp;
  Game.wave = 1;
  Game.combo = 0;
  Game.maxCombo = 0;
  Game.multiplier = 1;
  Game.deflects = 0;
  Game.kills = 0;
  Game.shake = 0;
  Game.flash = 0;
  Game.invuln = 0;
  Game.spawnTimer = 0.65;
  Game.spawnQueue.length = 0;
  Game.projectiles.length = 0;
  Game.particles.length = 0;
  Game.rings.length = 0;
  Game.texts.length = 0;
  Game.pulses.length = 0;
  Game.pulseCd = 0;
  Game.shield.angle = -Math.PI / 2;
  Game.shield.target = -Math.PI / 2;
  Game.shield.flash = 0;
  Game.banner = { title: 'WAVE 1', sub: 'CONTACT IMMINENT', t: 0, dur: 2.4 };
}

function startGame() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  Sound.init();
  Sound.resume();
  Sound.ui();
  Sound.startHum();
  resetGame();
  Game.state = 'playing';
  $('titleScreen').classList.add('hidden');
  $('gameoverScreen').classList.add('hidden');
  $('pauseScreen').classList.add('hidden');
  $('pulseBtn').classList.remove('hidden');
  Input.keys.clear();
  Input.pointerDriven = false;
  Sound.start();
}

function showTitle() {
  Game.runId += 1;
  Game.state = 'title';
  Game.hp = CFG.maxHp;
  Game.shake = 0;
  Game.flash = 0;
  Sound.stopHum();
  $('gameoverScreen').classList.add('hidden');
  $('pauseScreen').classList.add('hidden');
  $('pulseBtn').classList.add('hidden');
  $('titleScreen').classList.remove('hidden');
  $('titleBest').textContent = fmt(Game.best);
}

function togglePause(force) {
  if (Game.state === 'playing') {
    if (force === false) return;
    Game.state = 'paused';
    $('pauseScreen').classList.remove('hidden');
    $('pulseBtn').classList.add('hidden');
    Input.keys.clear();
    Sound.stopHum();
  } else if (Game.state === 'paused') {
    if (force === true) return;
    Game.state = 'playing';
    $('pauseScreen').classList.add('hidden');
    $('pulseBtn').classList.remove('hidden');
    Sound.startHum();
    Sound.ui();
  }
}

function endGame() {
  if (Game.state !== 'playing') return;
  Game.state = 'gameover';
  Game.shake = 24;
  Game.flash = 1;
  Sound.stopHum();
  Sound.gameOver();
  burst(View.cx, View.cy, '#6ff7ff', 70, 520, 5);
  burst(View.cx, View.cy, '#ff4d8d', 50, 400, 4);
  addRing(View.cx, View.cy, '#ffffff', View.pulseMax, 0.7, 6);
  for (const p of Game.projectiles) {
    burst(p.x, p.y, p.def.color, 6, 180, 3);
  }
  Game.projectiles.length = 0;
  Game.pulses.length = 0;
  $('pulseBtn').classList.add('hidden');

  const isNewBest = Game.score > Game.best;
  if (isNewBest) {
    Game.best = Math.floor(Game.score);
    Store.set('best', Game.best);
  }
  const token = Game.runId;
  setTimeout(() => {
    if (token !== Game.runId || Game.state !== 'gameover') return;
    $('finalScore').textContent = fmt(Game.score);
    $('finalBest').textContent = fmt(Game.best);
    $('finalTime').textContent = timeFmt(Game.time);
    $('finalWave').textContent = Game.wave;
    $('finalDeflects').textContent = fmt(Game.deflects);
    $('finalCombo').textContent = Game.maxCombo;
    $('newBest').classList.toggle('hidden', !(isNewBest && Game.score > 0));
    $('gameoverScreen').classList.remove('hidden');
  }, 550);
}

function damageCore(amount, x, y, color) {
  burst(x, y, color, 24, 360, 4);
  addRing(View.cx, View.cy, '#ff4d8d', View.coreR * 2.8, 0.45, 5);
  if (Game.invuln > 0) return;
  Game.hp -= amount;
  Game.invuln = CFG.invulnTime;
  Game.combo = 0;
  Game.multiplier = 1;
  Game.shake = Math.min(22, Game.shake + 13);
  Game.flash = Math.max(Game.flash, 0.6);
  Sound.coreHit();
  if (Game.hp <= 0) {
    Game.hp = 0;
    endGame();
  } else {
    floatText(View.cx, View.cy - View.coreR - 34, 'CORE HIT', '#ff7aa5', 18);
  }
}

function destroyProjectile(p, { pulse = false, award = true } = {}) {
  const idx = Game.projectiles.indexOf(p);
  if (idx !== -1) Game.projectiles.splice(idx, 1);
  const d = p.def;
  burst(p.x, p.y, d.color, p.type === 'tank' ? 30 : 14, p.type === 'tank' ? 380 : 250, p.type === 'tank' ? 5 : 3);
  addRing(p.x, p.y, d.color, p.r * 3.4, 0.28, 2.5);
  if (award) {
    if (pulse) {
      const pts = Math.round(d.score * 0.5);
      Game.score += pts;
      floatText(p.x, p.y - 10, '+' + pts, '#9fd8ff', 13);
    } else {
      Game.combo += 1;
      Game.deflects += 1;
      Game.maxCombo = Math.max(Game.maxCombo, Game.combo);
      Game.multiplier = Math.min(8, 1 + Math.floor(Game.combo / 4));
      const pts = d.score * Game.multiplier;
      Game.score += pts;
      floatText(p.x, p.y - 12, '+' + fmt(pts), Game.multiplier > 1 ? '#ffd166' : '#c9faff', 15 + Math.min(8, Game.multiplier));
      Sound.deflect(Game.combo);
    }
    Game.kills += 1;
  }
}

function hitShield(p, angle) {
  p.hitCd = 0.3;
  Game.shield.flash = 0.16;
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);

  if (p.hp > 1) {
    p.hp -= 1;
    p.x = View.cx + nx * (View.orbit + 46);
    p.y = View.cy + ny * (View.orbit + 46);
    p.px = p.x; p.py = p.y;
    p.vx *= 0.94;
    p.vy *= 0.94;
    Game.shake = Math.min(22, Game.shake + 4);
    burst(p.x, p.y, '#ffe0b0', 14, 260, 3);
    addRing(p.x, p.y, '#ff8c42', 60, 0.25, 3);
    floatText(p.x, p.y - 18, 'ARMOR CRACKED', '#ffc08a', 13);
    Sound.crack();
    return;
  }

  Game.shake = Math.min(22, Game.shake + 2.4);
  burst(
    View.cx + nx * View.orbit,
    View.cy + ny * View.orbit,
    p.def.color, 16, 300, 3
  );
  destroyProjectile(p, { award: true });
}

function activatePulse() {
  if (Game.state !== 'playing' || Game.pulseCd > 0) return;
  Game.pulseCd = CFG.pulseCooldown;
  Game.pulses.push({ id: ++Game.pulseSeq, r: 0, prev: 0, maxR: View.pulseMax });
  Game.shake = Math.min(22, Game.shake + 5);
  addRing(View.cx, View.cy, '#a9fbff', 90, 0.3, 3);
  burst(View.cx, View.cy, '#6ff7ff', 22, 260, 3);
  Sound.pulse();
}

function updateSpawning(dt) {
  Game.spawnTimer -= dt;
  if (Game.spawnTimer <= 0) {
    const type = pickType();
    spawnProjectile(type);
    if (Game.time > 24 && Math.random() < 0.14) {
      Game.spawnQueue.push({ t: 0.16, type });
      if (Math.random() < 0.45) Game.spawnQueue.push({ t: 0.32, type });
    }
    Game.spawnTimer = currentSpawnInterval() * rand(0.78, 1.22);
  }
  for (let i = Game.spawnQueue.length - 1; i >= 0; i--) {
    const q = Game.spawnQueue[i];
    q.t -= dt;
    if (q.t <= 0) {
      spawnProjectile(q.type);
      Game.spawnQueue.splice(i, 1);
    }
  }
}

function updateProjectiles(dt) {
  const cx = View.cx;
  const cy = View.cy;
  const orbit = View.orbit;
  const arcHalf = Game.shield.arc / 2;

  for (let i = Game.projectiles.length - 1; i >= 0; i--) {
    const p = Game.projectiles[i];
    p.age += dt;
    p.hitCd -= dt;
    p.px = p.x;
    p.py = p.y;

    let speedScale = 1;
    if (p.type === 'darter') speedScale = 1 + Math.sin(p.age * 9 + p.seed) * 0.13;
    p.x += p.vx * speedScale * dt;
    p.y += p.vy * speedScale * dt;
    p.rot += p.spin * dt;

    if (p.type === 'splitter') {
      const dSplit = Math.hypot(p.x - cx, p.y - cy);
      if (dSplit < orbit + 96) {
        const base = Math.atan2(cy - p.y, cx - p.x);
        spawnShard(p.x, p.y, base - 0.24);
        spawnShard(p.x, p.y, base + 0.24);
        burst(p.x, p.y, p.def.color, 12, 200, 3);
        addRing(p.x, p.y, p.def.color, 55, 0.25, 2);
        Game.projectiles.splice(i, 1);
        Sound.split();
        continue;
      }
    }

    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < orbit + 28 && dist > orbit - 26 && p.hitCd <= 0) {
      const a = Math.atan2(dy, dx);
      const extra = Math.asin(clamp(p.r / orbit, 0, 1));
      if (Math.abs(angWrap(a - Game.shield.angle)) < arcHalf + extra * 0.7 + 0.035) {
        hitShield(p, a);
        continue;
      }
    }

    if (dist < View.coreR + p.r * 0.55) {
      Game.projectiles.splice(i, 1);
      damageCore(p.def.damage, p.x, p.y, p.def.color);
      if (Game.state !== 'playing') return;
      continue;
    }

    if (dist > View.spawnR + 160) {
      Game.projectiles.splice(i, 1);
    }
  }
}

function updatePulses(dt) {
  for (let i = Game.pulses.length - 1; i >= 0; i--) {
    const pulse = Game.pulses[i];
    pulse.prev = pulse.r;
    pulse.r += (View.pulseMax / 0.42) * dt;

    for (let j = Game.projectiles.length - 1; j >= 0; j--) {
      const p = Game.projectiles[j];
      if (p.pulseMark === pulse.id) continue;
      const d = Math.hypot(p.x - View.cx, p.y - View.cy);
      if (d <= pulse.r + p.r && d >= pulse.prev - p.r - 12) {
        p.pulseMark = pulse.id;
        p.hp -= 1;
        if (p.hp <= 0) {
          destroyProjectile(p, { pulse: true });
        } else {
          const a = Math.atan2(p.y - View.cy, p.x - View.cx);
          p.x = View.cx + Math.cos(a) * (pulse.r + 42);
          p.y = View.cy + Math.sin(a) * (pulse.r + 42);
          p.px = p.x; p.py = p.y;
          p.hitCd = 0.3;
          burst(p.x, p.y, '#ffe0b0', 10, 200, 3);
          Sound.crack();
        }
      }
    }
    if (pulse.r >= pulse.maxR) Game.pulses.splice(i, 1);
  }
}

function updateEffects(dt) {
  for (let i = Game.particles.length - 1; i >= 0; i--) {
    const p = Game.particles[i];
    p.life -= dt;
    if (p.life <= 0) { Game.particles.splice(i, 1); continue; }
    const drag = Math.exp(-p.drag * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = Game.rings.length - 1; i >= 0; i--) {
    const r = Game.rings[i];
    r.t += dt;
    if (r.t >= r.dur) { Game.rings.splice(i, 1); continue; }
    const k = 1 - Math.pow(1 - r.t / r.dur, 3);
    r.r = lerp(6, r.maxR, k);
  }
  for (let i = Game.texts.length - 1; i >= 0; i--) {
    const t = Game.texts[i];
    t.life -= dt;
    if (t.life <= 0) { Game.texts.splice(i, 1); continue; }
    t.y -= 34 * dt;
  }
}

function update(dt) {
  Game.globalTime += dt;
  Game.gridRot += dt * 0.015;
  updateEffects(dt);

  if (Game.state === 'title') {
    Game.shield.angle += dt * 0.32;
    Game.shield.target = Game.shield.angle;
    Game.shake = Math.max(0, Game.shake - dt * 30);
    Game.flash = Math.max(0, Game.flash - dt * 1.9);
    return;
  }
  if (Game.state !== 'playing') {
    // Let the death explosion and damage flash settle behind the game-over panel.
    Game.shake = Math.max(0, Game.shake - dt * 26);
    Game.flash = Math.max(0, Game.flash - dt * 1.4);
    return;
  }

  Game.time += dt;
  Game.invuln = Math.max(0, Game.invuln - dt);
  Game.pulseCd = Math.max(0, Game.pulseCd - dt);
  Game.shield.flash = Math.max(0, Game.shield.flash - dt);
  Game.shake = Math.max(0, Game.shake - dt * 30);
  Game.flash = Math.max(0, Game.flash - dt * 1.9);

  const newWave = Math.floor(Game.time / CFG.waveLength) + 1;
  if (newWave !== Game.wave) {
    Game.wave = newWave;
    Game.score += 250 * (newWave - 1);
    Game.banner = { title: 'WAVE ' + newWave, sub: 'THREAT LEVEL RISING  ·  BONUS +' + fmt(250 * (newWave - 1)), t: 0, dur: 2.6 };
    Sound.wave();
  }
  if (Game.banner) {
    Game.banner.t += dt;
    if (Game.banner.t >= Game.banner.dur) Game.banner = null;
  }

  const left = Input.keys.has('ArrowLeft') || Input.keys.has('KeyA');
  const right = Input.keys.has('ArrowRight') || Input.keys.has('KeyD');
  if (left || right) {
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    Game.shield.angle = angWrap(Game.shield.angle + dir * CFG.shieldTurn * dt);
    Game.shield.target = Game.shield.angle;
    Input.pointerDriven = false;
  } else if (Input.pointerDriven) {
    const d = angWrap(Game.shield.target - Game.shield.angle);
    Game.shield.angle = angWrap(Game.shield.angle + d * Math.min(1, dt * 16));
  }

  updateSpawning(dt);
  updateProjectiles(dt);
  if (Game.state !== 'playing') return;
  updatePulses(dt);
}

/* ----------------------------- rendering ----------------------------- */
const canvas = $('game');
const ctx = canvas.getContext('2d');

function drawBackground() {
  ctx.fillStyle = '#05060f';
  ctx.fillRect(-60, -60, View.w + 120, View.h + 120);

  const g = ctx.createRadialGradient(View.cx, View.cy, 0, View.cx, View.cy, Math.max(View.w, View.h) * 0.72);
  g.addColorStop(0, 'rgba(28, 42, 92, 0.55)');
  g.addColorStop(0.42, 'rgba(14, 19, 48, 0.35)');
  g.addColorStop(1, 'rgba(3, 4, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, View.w, View.h);

  const g2 = ctx.createRadialGradient(
    View.cx + Math.cos(Game.globalTime * 0.07) * View.w * 0.34,
    View.cy + Math.sin(Game.globalTime * 0.09) * View.h * 0.3,
    0, View.cx, View.cy, Math.max(View.w, View.h) * 0.6
  );
  g2.addColorStop(0, 'rgba(110, 40, 140, 0.10)');
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, View.w, View.h);

  for (const s of stars) {
    const a = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(Game.globalTime * s.speed + s.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = s.tint;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(View.cx, View.cy);
  ctx.rotate(Game.gridRot);
  ctx.strokeStyle = 'rgba(120, 155, 230, 0.055)';
  ctx.lineWidth = 1;
  for (const r of [View.orbit, View.orbit * 1.75, View.orbit * 2.6]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * View.coreR * 1.6, Math.sin(a) * View.coreR * 1.6);
    ctx.lineTo(Math.cos(a) * View.spawnR, Math.sin(a) * View.spawnR);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCore() {
  const { cx, cy, coreR } = View;
  const lowHp = Game.hp <= 2;
  const pulse = 1 + Math.sin(Game.globalTime * 3.1) * 0.035;
  const coreColor = lowHp ? '#ff5f8f' : '#6ff7ff';

  ctx.save();
  ctx.translate(cx, cy);

  const glow = ctx.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 3.1);
  glow.addColorStop(0, lowHp ? 'rgba(255,80,130,0.34)' : 'rgba(111,247,255,0.30)');
  glow.addColorStop(0.45, lowHp ? 'rgba(255,60,120,0.10)' : 'rgba(77,124,255,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, coreR * 3.1, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.rotate(-Game.globalTime * 0.5);
  ctx.setLineDash([3, 9]);
  ctx.strokeStyle = hexA(coreColor, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, coreR + 10, 0, TAU);
  ctx.stroke();
  ctx.restore();
  ctx.setLineDash([]);

  ctx.save();
  ctx.rotate(Game.globalTime * 0.22);
  ctx.strokeStyle = hexA(coreColor, 0.25);
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(TAU / 3);
    ctx.beginPath();
    ctx.arc(0, 0, coreR + 22, -0.35, 0.35);
    ctx.stroke();
  }
  ctx.restore();

  const body = ctx.createRadialGradient(-coreR * 0.25, -coreR * 0.3, coreR * 0.1, 0, 0, coreR);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.28, lowHp ? '#ffb0c8' : '#c8ffff');
  body.addColorStop(0.68, lowHp ? '#ff4d8d' : '#49c8ef');
  body.addColorStop(1, lowHp ? '#8f1742' : '#173a8f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, coreR * 0.72 * pulse, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, coreR * 0.72 * pulse, 0, TAU);
  ctx.stroke();

  if (Game.invuln > 0 && Game.state === 'playing') {
    ctx.globalAlpha = clamp(Game.invuln / CFG.invulnTime, 0, 1) * 0.7;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.8, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const seg = TAU / CFG.maxHp;
  for (let i = 0; i < CFG.maxHp; i++) {
    const a0 = -Math.PI / 2 + i * seg + 0.07;
    const a1 = -Math.PI / 2 + (i + 1) * seg - 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, coreR + 30, a0, a1);
    ctx.strokeStyle = i < Game.hp
      ? (lowHp ? 'rgba(255,95,143,0.95)' : 'rgba(111,247,255,0.9)')
      : 'rgba(120,140,190,0.16)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawShield() {
  const { cx, cy, orbit } = View;
  const s = Game.shield;
  const half = s.arc / 2;
  const flashing = s.flash > 0;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';

  ctx.strokeStyle = 'rgba(111,247,255,0.10)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(0, 0, orbit, s.angle - half - 0.04, s.angle + half + 0.04);
  ctx.stroke();

  ctx.shadowColor = '#6ff7ff';
  ctx.shadowBlur = flashing ? 30 : 18;
  const grad = ctx.createLinearGradient(
    Math.cos(s.angle - half) * orbit, Math.sin(s.angle - half) * orbit,
    Math.cos(s.angle + half) * orbit, Math.sin(s.angle + half) * orbit
  );
  grad.addColorStop(0, '#4d7cff');
  grad.addColorStop(0.5, flashing ? '#ffffff' : '#a9fbff');
  grad.addColorStop(1, '#4d7cff');
  ctx.strokeStyle = grad;
  ctx.lineWidth = flashing ? 15 : 12;
  ctx.beginPath();
  ctx.arc(0, 0, orbit, s.angle - half, s.angle + half);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, orbit, s.angle - half + 0.03, s.angle + half - 0.03);
  ctx.stroke();

  for (const end of [s.angle - half, s.angle + half]) {
    const x = Math.cos(end) * orbit;
    const y = Math.sin(end) * orbit;
    ctx.fillStyle = '#eaffff';
    ctx.shadowColor = '#6ff7ff';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawProjectiles() {
  for (const p of Game.projectiles) {
    const color = p.def.color;
    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = color;
    ctx.lineWidth = p.r * 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-p.vx * 0.075, -p.vy * 0.075);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.rotate(p.type === 'darter' || p.type === 'shard' ? Math.atan2(p.vy, p.vx) : p.rot);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;

    if (p.type === 'drone') {
      ctx.beginPath();
      ctx.moveTo(p.r * 1.35, 0);
      ctx.lineTo(-p.r * 0.85, p.r * 0.82);
      ctx.lineTo(-p.r * 0.45, 0);
      ctx.lineTo(-p.r * 0.85, -p.r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#2b0b1c';
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 0.34, 0, TAU);
      ctx.fill();
    } else if (p.type === 'darter') {
      ctx.beginPath();
      ctx.moveTo(p.r * 1.7, 0);
      ctx.lineTo(0, p.r * 0.8);
      ctx.lineTo(-p.r * 1.3, 0);
      ctx.lineTo(0, -p.r * 0.8);
      ctx.closePath();
      ctx.fill();
    } else if (p.type === 'tank') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const x = Math.cos(a) * p.r;
        const y = Math.sin(a) * p.r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#3a1a08';
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (p.hp > 1 ? 0.48 : 0.28), 0, TAU);
      ctx.fill();
      if (p.hp < 2) {
        ctx.strokeStyle = '#ffe0b0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-p.r * 0.6, -p.r * 0.5);
        ctx.lineTo(0, 0);
        ctx.lineTo(-p.r * 0.3, p.r * 0.7);
        ctx.stroke();
      }
    } else {
      const sides = p.type === 'splitter' ? 4 : 3;
      ctx.rotate(p.type === 'splitter' ? Math.PI / 4 : 0);
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * TAU;
        const x = Math.cos(a) * p.r * 1.15;
        const y = Math.sin(a) * p.r * 1.15;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#2a1040';
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 0.42, 0, TAU);
      ctx.fill();
      if (p.type === 'splitter') {
        ctx.strokeStyle = '#f2e6ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-p.r, 0);
        ctx.lineTo(p.r, 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawEffects() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of Game.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  for (const r of Game.rings) {
    const a = 1 - r.t / r.dur;
    ctx.globalAlpha = a;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width * a + 0.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(0.1, r.r), 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const p of Game.pulses) {
    const a = clamp(1 - p.r / p.maxR, 0, 1);
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#a9fbff';
    ctx.lineWidth = 5 * a + 1;
    ctx.shadowColor = '#6ff7ff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(View.cx, View.cy, Math.max(0.1, p.r), 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  for (const t of Game.texts) {
    const a = clamp(t.life / t.maxLife, 0, 1);
    ctx.globalAlpha = Math.min(1, a * 1.6);
    ctx.fillStyle = t.color;
    ctx.font = `800 ${t.size}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 8;
    ctx.fillText(t.text, t.x, t.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

function drawHUD() {
  if (Game.state === 'title') return;
  const pad = 26;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(159,177,216,0.85)';
  ctx.font = '700 10px "Segoe UI", Arial, sans-serif';
  ctx.fillText('S C O R E', pad, pad + 6);

  ctx.fillStyle = '#eaffff';
  ctx.font = '800 34px "Courier New", monospace';
  ctx.shadowColor = 'rgba(111,247,255,0.5)';
  ctx.shadowBlur = 10;
  ctx.fillText(fmt(Game.score), pad, pad + 42);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(159,177,216,0.75)';
  ctx.font = '700 11px "Courier New", monospace';
  ctx.fillText('BEST ' + fmt(Math.max(Game.best, Game.score)), pad, pad + 62);

  if (Game.combo >= 2) {
    const color = Game.multiplier >= 4 ? '#ffd166' : '#6ff7ff';
    ctx.fillStyle = color;
    ctx.font = '800 16px "Courier New", monospace';
    ctx.fillText('×' + Game.multiplier + '  STREAK ' + Game.combo, pad, pad + 90);
    ctx.fillStyle = 'rgba(159,177,216,0.65)';
    ctx.font = '700 9px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DEFLECTS ' + Game.deflects, pad, pad + 108);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,232,255,0.95)';
  ctx.font = '800 18px "Courier New", monospace';
  ctx.fillText('WAVE ' + Game.wave, View.cx, pad + 12);
  ctx.fillStyle = 'rgba(159,177,216,0.75)';
  ctx.font = '700 12px "Courier New", monospace';
  ctx.fillText(timeFmt(Game.time), View.cx, pad + 32);

  const barW = 230;
  const barH = 7;
  const bx = View.cx - barW / 2;
  const by = View.h - 44;
  const ready = Game.pulseCd <= 0;
  const charge = ready ? 1 : 1 - Game.pulseCd / CFG.pulseCooldown;

  ctx.fillStyle = 'rgba(120,150,210,0.18)';
  ctx.fillRect(bx, by, barW, barH);
  ctx.fillStyle = ready ? '#6ff7ff' : '#4d7cff';
  ctx.shadowColor = '#6ff7ff';
  ctx.shadowBlur = ready ? 12 : 0;
  ctx.fillRect(bx, by, barW * clamp(charge, 0, 1), barH);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(159,197,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 0.5, by - 0.5, barW + 1, barH + 1);

  ctx.fillStyle = ready ? '#a9fbff' : 'rgba(159,177,216,0.7)';
  ctx.font = '800 10px "Segoe UI", Arial, sans-serif';
  ctx.fillText(ready ? 'PULSE READY  ·  SPACE / CLICK' : 'PULSE CHARGING  ' + Game.pulseCd.toFixed(1) + 's', View.cx, by - 10);

  ctx.fillStyle = 'rgba(159,177,216,0.6)';
  ctx.font = '700 9px "Segoe UI", Arial, sans-serif';
  ctx.fillText('CORE INTEGRITY', View.cx, View.cy + View.coreR + 52);

  if (Game.banner) {
    const b = Game.banner;
    const k = clamp(b.t / b.dur, 0, 1);
    const a = Math.sin(k * Math.PI);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaffff';
    ctx.shadowColor = '#6ff7ff';
    ctx.shadowBlur = 22;
    ctx.font = '800 42px "Segoe UI", Arial, sans-serif';
    ctx.fillText(b.title, View.cx, View.h * 0.27);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 11px "Segoe UI", Arial, sans-serif';
    ctx.fillText(b.sub, View.cx, View.h * 0.27 + 26);
    ctx.globalAlpha = 1;
  }
}

function render() {
  ctx.setTransform(View.dpr, 0, 0, View.dpr, 0, 0);
  ctx.clearRect(0, 0, View.w, View.h);
  ctx.save();
  if (Game.shake > 0.1) {
    ctx.translate(rand(-Game.shake, Game.shake) * 0.5, rand(-Game.shake, Game.shake) * 0.5);
  }
  drawBackground();
  drawCore();
  drawShield();
  drawProjectiles();
  drawEffects();
  ctx.restore();
  drawHUD();

  if (Game.flash > 0) {
    ctx.fillStyle = `rgba(255,50,105,${clamp(Game.flash, 0, 1) * 0.30})`;
    ctx.fillRect(0, 0, View.w, View.h);
  }
}

/* ------------------------------- input ------------------------------- */
function updateSoundButton() {
  $('soundBtn').textContent = Sound.muted ? 'SOUND · OFF' : 'SOUND · ON';
}

function setPointerAim(e) {
  Input.pointerX = e.clientX;
  Input.pointerY = e.clientY;
  Game.shield.target = Math.atan2(Input.pointerY - View.cy, Input.pointerX - View.cx);
  Input.pointerDriven = true;
}

window.addEventListener('keydown', (e) => {
  const c = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(c)) e.preventDefault();
  Sound.init();
  Sound.resume();

  if (c === 'KeyM') { Sound.toggle(); return; }

  if (Game.state === 'title') {
    if (c === 'Enter' || c === 'Space') startGame();
    return;
  }
  if (Game.state === 'gameover') {
    if (c === 'Enter' || c === 'Space' || c === 'KeyR') startGame();
    else if (c === 'Escape') showTitle();
    return;
  }
  if (c === 'KeyP' || c === 'Escape') { togglePause(); return; }
  if (Game.state === 'paused') {
    if (c === 'Enter') togglePause();
    return;
  }
  if (Game.state === 'playing') {
    Input.keys.add(c);
    if (c === 'Space' && !e.repeat) activatePulse();
  }
}, { passive: false });

window.addEventListener('keyup', (e) => { Input.keys.delete(e.code); });

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' || Input.touching) setPointerAim(e);
});

canvas.addEventListener('pointerdown', (e) => {
  Sound.init();
  Sound.resume();
  if (Game.state !== 'playing') return;
  setPointerAim(e);
  if (e.pointerType === 'mouse') {
    if (e.button === 0) activatePulse();
  } else {
    Input.touching = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') Input.touching = false;
});
canvas.addEventListener('pointercancel', () => { Input.touching = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

$('startBtn').addEventListener('click', startGame);
$('restartBtn').addEventListener('click', startGame);
$('titleBtn').addEventListener('click', () => { Sound.ui(); showTitle(); });
$('resumeBtn').addEventListener('click', () => togglePause());
$('soundBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  e.currentTarget.blur();
  Sound.init();
  Sound.resume();
  Sound.toggle();
});
$('pulseBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  Sound.init();
  Sound.resume();
  activatePulse();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && Game.state === 'playing') togglePause(true);
});
window.addEventListener('blur', () => {
  if (Game.state === 'playing') Input.keys.clear();
});
window.addEventListener('resize', resize);

/* -------------------------------- loop ------------------------------- */
let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (!isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.034);

  if (Game.state !== 'paused') update(dt);
  else Game.globalTime += dt * 0.25;

  if (Game.state === 'playing') {
    $('pulseBtn').classList.toggle('cooling', Game.pulseCd > 0);
    const label = Game.pulseCd > 0 ? Math.ceil(Game.pulseCd) + 's' : 'PULSE';
    if ($('pulseBtn').textContent !== label) $('pulseBtn').textContent = label;
  }

  render();
  requestAnimationFrame(frame);
}

/* Test/debug surface — harmless, and handy for verifying the build. */
window.AEGIS = {
  Game,
  View,
  Sound,
  Input,
  TYPES,
  start: startGame,
  title: showTitle,
  spawn: spawnProjectile,
  pulse: activatePulse,
};

resize();
updateSoundButton();
$('titleBest').textContent = fmt(Game.best);
requestAnimationFrame(frame);
})();