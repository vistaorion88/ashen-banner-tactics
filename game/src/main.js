// Browser controller: input (mouse, keyboard, touch), animation of moves
// and enemy turns, screens, and the campaign flow between the three maps.

import { CLASSES, DIFFICULTIES, GRID_H, GRID_W } from './classes.js';
import {
  beginPhase, checkEnd, createBattle, endFoeTurn, endPartyTurn,
  healTargetsFrom, key, living, moveUnit, reachableTiles, resolveAttack,
  resolveHeal, starsFor, targetsFrom, unitAt,
} from './battle-state.js';
import { chooseAction } from './enemy-ai.js';
import {
  BOARD_X, BOARD_Y, END_BUTTON, PANEL_BUTTONS, TILE, TITLE_BUTTONS,
  VIEW_H, VIEW_W, drawGame, tileCenter,
} from './draw-board.js';
import { sound } from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let screen = 'title'; // title | battle | help
let difficultyIdx = 1;
let state = createBattle(0, 20261213, DIFFICULTIES[difficultyIdx].id);
let scoreAtMapStart = 0;
let selected = null;
let moveTiles = null;
let pendingTarget = null;
let undoInfo = null;
let cursor = { x: 1, y: 3 };
let hoverTile = null;
let animating = false;
let banner = null;
let floaters = [];
let particles = [];
let unitPos = {};
let viewScale = 1;
let viewOffset = { x: 0, y: 0 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function announce(text) { if (statusEl) statusEl.textContent = text; }

function refreshSelection() {
  if (!selected || !selected.alive || selected.acted) {
    selected = null; moveTiles = null; pendingTarget = null;
    return;
  }
  moveTiles = selected.moved ? new Map() : reachableTiles(state, selected);
}

function attackTilesFor(unit) {
  return targetsFrom(state, unit).map((t) => [t.x, t.y]);
}
function healTilesFor(unit) {
  return healTargetsFrom(state, unit).map((t) => [t.x, t.y]);
}

function select(unit) {
  selected = unit;
  pendingTarget = null;
  undoInfo = null;
  cursor = { x: unit.x, y: unit.y };
  refreshSelection();
  sound.select();
  announce(`${unit.name}, ${CLASSES[unit.kind].title}. Blue tiles move, red tiles attack.`);
}

function burst(x, y, color, count = 16) {
  const { cx, cy } = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 130;
    particles.push({
      x: cx, y: cy - 10, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
      r: 2 + Math.random() * 3, color, t: 0,
    });
  }
}

function showEvents(events) {
  for (const e of events) {
    if (e.type === 'damage') {
      floaters.push({ x: e.x, y: e.y, text: `-${e.amount}`, color: e.why === 'splash' ? '#ffb04a' : '#ff7a5c', t: 0 });
      burst(e.x, e.y, '#ff9a5c', 14);
    } else if (e.type === 'miss') {
      floaters.push({ x: e.x, y: e.y, text: `MISS — ${e.why}`, color: '#cfe4ff', t: 0 });
    } else if (e.type === 'heal') {
      floaters.push({ x: e.x, y: e.y, text: `+${e.amount} HP`, color: '#7fe8a8', t: 0 });
      burst(e.x, e.y, '#7fe8a8', 12);
    } else if (e.type === 'mark') {
      floaters.push({ x: e.x, y: e.y, text: 'MARKED', color: '#ff8a7a', t: 0 });
    } else if (e.type === 'death') {
      floaters.push({ x: e.x, y: e.y, text: '☠ DOWN', color: '#ffd75e', t: 0 });
      burst(e.x, e.y, '#ffd75e', 26);
      sound.death();
    }
  }
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sound.move();
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const a = tileCenter(ax, ay), b = tileCenter(bx, by);
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unitPos[unit.id] = { cx: a.cx + (b.cx - a.cx) * s / steps, cy: a.cy + (b.cy - a.cy) * s / steps };
      await sleep(26);
    }
  }
  delete unitPos[unit.id];
}

async function animateStrike(attacker, target) {
  const a = tileCenter(attacker.x, attacker.y);
  const b = tileCenter(target.x, target.y);
  const dx = (b.cx - a.cx) * 0.32, dy = (b.cy - a.cy) * 0.32;
  for (let s = 1; s <= 4; s++) {
    unitPos[attacker.id] = { cx: a.cx + dx * s / 4, cy: a.cy + dy * s / 4 };
    await sleep(30);
  }
  const kind = attacker.kind;
  if (kind === 'archer' || kind === 'bowman') sound.bow();
  else if (kind === 'mage' || kind === 'hexer') sound.magic();
  else sound.sword();
  await sleep(90);
  for (let s = 3; s >= 0; s--) {
    unitPos[attacker.id] = { cx: a.cx + dx * s / 4, cy: a.cy + dy * s / 4 };
    await sleep(30);
  }
  delete unitPos[attacker.id];
}

async function afterAction() {
  refreshSelection();
  checkEnd(state);
  if (state.phase === 'won') { sound.victory(); announce('Victory!'); return; }
  if (state.phase === 'lost') { sound.defeat(); announce('Defeat.'); return; }
  if (state.phase === 'party' && living(state, 'party').every((u) => u.acted)) {
    await sleep(450);
    await runEnemyPhase();
  }
}

async function playerAttack(target) {
  const attacker = selected;
  pendingTarget = null;
  animating = true;
  await animateStrike(attacker, target);
  const events = resolveAttack(state, attacker, target);
  if (events.some((e) => e.type === 'miss')) sound.miss();
  showEvents(events);
  undoInfo = null;
  animating = false;
  await afterAction();
}

async function playerHeal(target) {
  const healer = selected;
  animating = true;
  sound.heal();
  showEvents(resolveHeal(state, healer, target));
  undoInfo = null;
  animating = false;
  await sleep(350);
  await afterAction();
}

async function runEnemyPhase() {
  if (state.phase !== 'party') return;
  selected = null; moveTiles = null; pendingTarget = null; undoInfo = null;
  endPartyTurn(state);
  banner = 'ENEMY TURN';
  sound.foeTurn();
  announce(`Enemy turn ${state.turn}`);
  await sleep(750);
  banner = null;
  animating = true;
  const order = living(state, 'foe')
    .sort((a, b) => (CLASSES[b.kind].move - CLASSES[a.kind].move) || (a.id - b.id));
  for (const unit of order) {
    if (!unit.alive || state.phase === 'won' || state.phase === 'lost') break;
    const plan = chooseAction(state, unit);
    cursor = { x: unit.x, y: unit.y };
    if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
      await animateMove(unit, plan.moveTo.path);
      moveUnit(state, unit, plan.moveTo.x, plan.moveTo.y);
    }
    if (plan.attack && plan.attack.alive) {
      await animateStrike(unit, plan.attack);
      const events = resolveAttack(state, unit, plan.attack);
      if (events.some((e) => e.type === 'miss')) sound.miss();
      showEvents(events);
      await sleep(420);
    } else if (plan.heal && plan.heal.alive) {
      sound.heal();
      showEvents(resolveHeal(state, unit, plan.heal));
      await sleep(420);
    } else {
      unit.acted = true;
      await sleep(180);
    }
    checkEnd(state);
  }
  animating = false;
  if (state.phase === 'won') { sound.victory(); return; }
  if (state.phase === 'lost') { sound.defeat(); return; }
  endFoeTurn(state);
  if (state.phase === 'lost') { sound.defeat(); return; }
  banner = `YOUR TURN ${state.turn}`;
  sound.turn();
  announce(`Your turn ${state.turn} of ${state.map.turnLimit}`);
  await sleep(700);
  banner = null;
  const first = living(state, 'party').find((u) => !u.acted);
  if (first) select(first);
}

function startCampaign() {
  scoreAtMapStart = 0;
  state = createBattle(0, 20261213, DIFFICULTIES[difficultyIdx].id, 0);
  screen = 'battle';
  selected = null; floaters = []; particles = [];
  banner = state.map.name.toUpperCase();
  sound.turn();
  setTimeout(() => { banner = null; const f = living(state, 'party')[0]; if (f) select(f); }, 900);
  announce(state.map.objective);
}

function nextOrRetry() {
  if (state.phase === 'won' && state.mapIndex < 2) {
    scoreAtMapStart = state.score;
    state = createBattle(state.mapIndex + 1, 20261213 + state.mapIndex + 1,
      DIFFICULTIES[difficultyIdx].id, state.score);
  } else if (state.phase === 'won') {
    startCampaign();
    return;
  } else {
    state = createBattle(state.mapIndex, 20261213 + state.mapIndex,
      DIFFICULTIES[difficultyIdx].id, scoreAtMapStart);
  }
  screen = 'battle';
  selected = null; floaters = []; particles = [];
  banner = state.map.name.toUpperCase();
  sound.turn();
  setTimeout(() => { banner = null; const f = living(state, 'party')[0]; if (f) select(f); }, 900);
}

async function clickTile(x, y) {
  if (screen !== 'battle' || animating || state.phase !== 'party') return;
  cursor = { x, y };
  const clicked = unitAt(state, x, y);
  if (selected) {
    if (clicked && clicked.side === 'foe' &&
        targetsFrom(state, selected).some((t) => t.id === clicked.id)) {
      if (pendingTarget && pendingTarget.id === clicked.id) { await playerAttack(clicked); return; }
      pendingTarget = clicked;
      sound.select();
      announce(`Preview: ${selected.name} strikes ${clicked.name}. Click again to strike.`);
      return;
    }
    if (clicked && clicked.side === 'party' &&
        healTargetsFrom(state, selected).some((t) => t.id === clicked.id)) {
      await playerHeal(clicked);
      return;
    }
    if (!selected.moved && moveTiles && moveTiles.has(key(x, y)) &&
        !(x === selected.x && y === selected.y)) {
      const node = moveTiles.get(key(x, y));
      undoInfo = { unit: selected, x: selected.x, y: selected.y };
      animating = true;
      await animateMove(selected, node.path);
      moveUnit(state, selected, x, y);
      animating = false;
      pendingTarget = null;
      refreshSelection();
      announce(`${selected.name} moved. Red tiles are in range; WAIT to hold.`);
      return;
    }
    if (clicked && clicked.id === selected.id && !selected.moved) {
      selected = null; moveTiles = null; pendingTarget = null;
      return;
    }
  }
  if (clicked && clicked.side === 'party' && !clicked.acted) {
    if (selected && selected.moved && !selected.acted && clicked.id !== selected.id) {
      announce(`${selected.name} must act, WAIT, or UNDO first.`);
      return;
    }
    select(clicked);
  } else {
    pendingTarget = null;
  }
}

function panelAction(id) {
  if (screen !== 'battle' || animating || state.phase !== 'party') return;
  if (id === 'end') { runEnemyPhase(); return; }
  if (!selected) return;
  if (id === 'wait') {
    selected.acted = true;
    state.log.push(`${selected.name} holds position.`);
    undoInfo = null;
    afterAction();
  } else if (id === 'undo' && undoInfo && undoInfo.unit.id === selected.id) {
    selected.x = undoInfo.x;
    selected.y = undoInfo.y;
    selected.moved = false;
    undoInfo = null;
    pendingTarget = null;
    refreshSelection();
    sound.select();
  }
}

function toView(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - viewOffset.x) / viewScale,
    y: (clientY - rect.top - viewOffset.y) / viewScale,
  };
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

canvas.addEventListener('pointermove', (event) => {
  const p = toView(event.clientX, event.clientY);
  const tx = Math.floor((p.x - BOARD_X) / TILE);
  const ty = Math.floor((p.y - BOARD_Y) / TILE);
  hoverTile = tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H ? { x: tx, y: ty } : null;
  if (hoverTile && screen === 'battle') cursor = hoverTile;
});

canvas.addEventListener('pointerdown', (event) => {
  const p = toView(event.clientX, event.clientY);
  if (screen === 'help') { screen = 'battle'; return; }
  if (screen === 'title') {
    for (const b of TITLE_BUTTONS) {
      if (!inRect(p, b)) continue;
      if (b.id === 'start') startCampaign();
      else {
        difficultyIdx = Number(b.id.slice(4));
        state = createBattle(0, 20261213, DIFFICULTIES[difficultyIdx].id);
        sound.select();
      }
      return;
    }
    return;
  }
  if (state.phase === 'won' || state.phase === 'lost') {
    if (inRect(p, END_BUTTON)) nextOrRetry();
    return;
  }
  for (const b of PANEL_BUTTONS) if (inRect(p, b)) { panelAction(b.id); return; }
  const tx = Math.floor((p.x - BOARD_X) / TILE);
  const ty = Math.floor((p.y - BOARD_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H) clickTile(tx, ty);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') { announce(sound.toggle() ? 'Sound off' : 'Sound on'); return; }
  if (screen === 'title') {
    if (k === '1' || k === '2' || k === '3') {
      difficultyIdx = Number(k) - 1;
      state = createBattle(0, 20261213, DIFFICULTIES[difficultyIdx].id);
    }
    if (k === 'enter' || k === ' ') { event.preventDefault(); startCampaign(); }
    return;
  }
  if (k === 'h') { screen = screen === 'help' ? 'battle' : 'help'; return; }
  if (screen === 'help') { screen = 'battle'; return; }
  if (state.phase === 'won' || state.phase === 'lost') {
    if (k === 'enter' || k === ' ') { event.preventDefault(); nextOrRetry(); }
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    event.preventDefault();
    cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, cursor.x + dirs[k][0])),
      y: Math.max(0, Math.min(GRID_H - 1, cursor.y + dirs[k][1])),
    };
    hoverTile = cursor;
  } else if (k === 'enter') {
    event.preventDefault();
    clickTile(cursor.x, cursor.y);
  } else if (k === 'tab') {
    event.preventDefault();
    const ready = living(state, 'party').filter((u) => !u.acted);
    if (ready.length) {
      const idx = selected ? ready.findIndex((u) => u.id === selected.id) : -1;
      select(ready[(idx + 1) % ready.length]);
    }
  } else if (k === 'e') panelAction('end');
  else if (k === ' ') { event.preventDefault(); panelAction('wait'); }
  else if (k === 'escape') {
    if (pendingTarget) pendingTarget = null;
    else if (undoInfo) panelAction('undo');
    else { selected = null; moveTiles = null; }
  }
});

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  viewScale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  viewOffset = {
    x: (canvas.width - VIEW_W * viewScale) / 2,
    y: (canvas.height - VIEW_H * viewScale) / 2,
  };
}
window.addEventListener('resize', resize);
resize();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  for (const f of floaters) f.t += dt / 1200;
  floaters = floaters.filter((f) => f.t < 1);
  for (const p of particles) {
    p.t += dt / 800;
    p.x += p.vx * dt / 1000;
    p.y += p.vy * dt / 1000;
    p.vy += 260 * dt / 1000;
  }
  particles = particles.filter((p) => p.t < 1);

  const hoverUnit = hoverTile ? unitAt(state, hoverTile.x, hoverTile.y) : null;
  let forecastPair = null;
  if (selected && pendingTarget && pendingTarget.alive) forecastPair = [selected, pendingTarget];
  else if (selected && hoverUnit && hoverUnit.side === 'foe' &&
           targetsFrom(state, selected).some((t) => t.id === hoverUnit.id)) {
    forecastPair = [selected, hoverUnit];
  }
  let path = null;
  if (selected && !selected.moved && moveTiles && hoverTile && moveTiles.has(key(hoverTile.x, hoverTile.y))) {
    path = moveTiles.get(key(hoverTile.x, hoverTile.y)).path;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10121a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewScale, 0, 0, viewScale, viewOffset.x, viewOffset.y);
  drawGame(ctx, state, {
    screen,
    time: now,
    difficultyIdx,
    selectedId: selected ? selected.id : null,
    cursor: screen === 'battle' ? cursor : null,
    moveTiles: selected && !selected.moved ? moveTiles : null,
    attackTiles: selected ? attackTilesFor(selected) : null,
    healTiles: selected ? healTilesFor(selected) : null,
    path,
    focusUnit: hoverUnit || selected,
    forecastPair,
    floaters,
    particles,
    unitPos,
    banner,
    stars: starsFor(state),
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Screenshot staging (?shot=cover|title|battle|victory): the same states
// the shipped screenshots render, reachable in a real browser too.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot === 'battle' || shot === 'cover' || shot === 'victory') {
  screen = 'battle';
  if (shot === 'victory') {
    state = createBattle(0, 7, 'standard', 0);
    for (const foe of living(state, 'foe')) { foe.alive = false; foe.hp = 0; }
    state.kills = 6; state.turn = 5; state.score = 940;
    checkEnd(state);
  } else {
    const archer = living(state, 'party').find((u) => u.kind === 'archer');
    select(archer);
  }
}
void beginPhase;
