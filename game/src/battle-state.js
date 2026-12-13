// Battle state and rules: movement, forecasts, combat, healing, endings.
// Pure and deterministic — the same seed always fights the same battle,
// which is what main.ts and the headless tests lean on.

import { CLASSES, DIFFICULTIES, GRID_H, GRID_W, MAPS, TERRAIN, partyRoster } from './classes.js';

export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// mulberry32 carried inside the state so a battle replays exactly.
export function roll(state) {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let nextId = 1;
function makeUnit(kind, name, side, x, y, difficulty) {
  const c = CLASSES[kind];
  const foeBonus = side === 'foe' ? difficulty : { foeHp: 0, foeAtk: 0 };
  const maxHp = Math.max(8, c.hp + foeBonus.foeHp);
  return {
    id: nextId++, kind, name, side, x, y,
    hp: maxHp, maxHp, atk: c.atk + foeBonus.foeAtk,
    acted: false, moved: false, marked: false, alive: true,
  };
}

export function createBattle(mapIndex = 0, seed = 20261213, difficultyId = 'standard', carryScore = 0) {
  const map = MAPS[mapIndex];
  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[1];
  const units = [];
  partyRoster().forEach((p, i) => {
    const [x, y] = map.partyAt[i];
    units.push(makeUnit(p.kind, p.name, 'party', x, y, difficulty));
  });
  for (const [kind, name, x, y] of map.foes) units.push(makeUnit(kind, name, 'foe', x, y, difficulty));
  return {
    mapIndex, map, difficulty, units,
    turn: 1, phase: 'party', // 'party' | 'foe' | 'won' | 'lost'
    rngState: seed >>> 0, seed,
    log: [`${map.name} — ${map.objective}`],
    score: carryScore, kills: 0, losses: 0, heals: 0,
    actionLog: [],
  };
}

export const terrainAt = (state, x, y) => TERRAIN[state.map.rows[y][x]];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs. Allies may be passed through, foes block,
// and nobody may stop on an occupied tile.
export function reachableTiles(state, unit) {
  const budget = CLASSES[unit.kind].move;
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inGrid(x, y)) continue;
      const step = terrainAt(state, x, y).moveCost;
      if (step >= 99) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, [x, y]] };
      best.set(k, node);
      queue.push(node);
    }
  }
  for (const [k, node] of best) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

export function weaponRange(state, unit, fromX = unit.x, fromY = unit.y) {
  const c = CLASSES[unit.kind];
  let [min, max] = c.range;
  const onHill = state.map.rows[fromY][fromX] === 'H';
  if (onHill && (unit.kind === 'archer' || unit.kind === 'bowman')) max += 1;
  return { min, max, onHill };
}

export function targetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  const { min, max } = weaponRange(state, unit, fromX, fromY);
  return living(state, unit.side === 'party' ? 'foe' : 'party')
    .filter((t) => { const d = manhattan(fromX, fromY, t.x, t.y); return d >= min && d <= max; });
}

export function healTargetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  if (!CLASSES[unit.kind].heals) return [];
  return living(state, unit.side)
    .filter((t) => t.id !== unit.id && t.hp < t.maxHp && manhattan(fromX, fromY, t.x, t.y) <= 2);
}

function guardBonus(state, defender) {
  return living(state, defender.side).some((u) =>
    u.id !== defender.id && (u.kind === 'knight' || u.kind === 'captain') &&
    manhattan(u.x, u.y, defender.x, defender.y) === 1) ? 2 : 0;
}

// The forecast is the contract with the player: every modifier is named,
// so a miss or a shrug of damage always has a visible reason.
export function forecast(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const a = CLASSES[attacker.kind];
  const d = CLASSES[defender.kind];
  const ground = terrainAt(state, defender.x, defender.y);
  const notes = [];
  let atk = attacker.atk;
  if (attacker.kind === 'spear' && d.move >= 6) { atk += 4; notes.push('Brace +4 ATK vs swift'); }
  const guard = guardBonus(state, defender);
  if (guard) notes.push('Guard +2 DEF');
  if (ground.defence) notes.push(`${ground.name} +${ground.defence} DEF`);
  const damage = Math.max(1, atk - d.def - ground.defence - guard);
  let hit = a.hit - ground.avoid;
  if (defender.marked) { hit += 15; notes.push('Marked +15 HIT'); }
  const range = weaponRange(state, attacker, fromX, fromY);
  if (range.onHill && (attacker.kind === 'archer' || attacker.kind === 'bowman')) {
    hit += 10; notes.push('High ground +10 HIT');
  }
  if (ground.avoid) notes.push(`${ground.name} +${ground.avoid} avoid`);
  hit = Math.max(35, Math.min(97, hit));
  const dist = manhattan(fromX, fromY, defender.x, defender.y);
  const counterRange = weaponRange(state, defender);
  const canCounter = dist >= counterRange.min && dist <= counterRange.max;
  let counter = null;
  if (canCounter) {
    const aGround = terrainAt(state, fromX, fromY);
    const cDamage = Math.max(1, defender.atk - a.def - aGround.defence);
    const cHit = Math.max(35, Math.min(97, d.hit - aGround.avoid - 10));
    counter = { damage: cDamage, hit: cHit };
  }
  const splash = a.splash ?? (attacker.kind === 'mage' ? 3 : 0);
  return { damage, hit, notes, counter, splash, kills: damage >= defender.hp };
}

function hurt(state, unit, amount, events, why) {
  unit.hp -= amount;
  events.push({ type: 'damage', unitId: unit.id, x: unit.x, y: unit.y, amount, why });
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    events.push({ type: 'death', unitId: unit.id, x: unit.x, y: unit.y });
    if (unit.side === 'foe') { state.kills++; state.score += 100; } else state.losses++;
  }
}

// Resolve one attack (and counter, splash, mark). Returns event list for
// animation and a log line; the numbers were already shown in forecast.
export function resolveAttack(state, attacker, defender) {
  const events = [];
  const f = forecast(state, attacker, defender);
  const rollHit = Math.floor(roll(state) * 100);
  if (rollHit < f.hit) {
    hurt(state, defender, f.damage, events, 'hit');
    if (attacker.kind === 'scout' && defender.alive) {
      defender.marked = true;
      events.push({ type: 'mark', unitId: defender.id, x: defender.x, y: defender.y });
    }
    state.log.push(`${attacker.name} hits ${defender.name} for ${f.damage}${defender.alive ? '' : ' — down!'}`);
    if (f.splash) {
      for (const other of living(state, defender.side)) {
        if (other.id !== defender.id && manhattan(other.x, other.y, defender.x, defender.y) === 1) {
          hurt(state, other, f.splash, events, 'splash');
          state.log.push(`Splash scorches ${other.name} for ${f.splash}.`);
        }
      }
    }
  } else {
    const ground = terrainAt(state, defender.x, defender.y);
    const why = ground.avoid >= 15 ? `${ground.name} cover` : 'a sidestep';
    events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y, why });
    state.log.push(`${attacker.name} misses ${defender.name} — ${why}. (${f.hit}% to hit)`);
  }
  if (defender.alive && f.counter && attacker.alive) {
    const rollCounter = Math.floor(roll(state) * 100);
    if (rollCounter < f.counter.hit) {
      hurt(state, attacker, f.counter.damage, events, 'counter');
      state.log.push(`${defender.name} counters for ${f.counter.damage}.`);
    } else {
      events.push({ type: 'miss', unitId: attacker.id, x: attacker.x, y: attacker.y, why: 'counter dodged' });
      state.log.push(`${defender.name}'s counter goes wide.`);
    }
  }
  attacker.acted = true;
  state.actionLog.push(`T${state.turn} ${attacker.side} ${attacker.name}->${defender.name} hp:${defender.hp}/${attacker.hp}`);
  checkEnd(state);
  return events;
}

export function resolveHeal(state, healer, target) {
  const amount = Math.min(CLASSES[healer.kind].heals, target.maxHp - target.hp);
  target.hp += amount;
  healer.acted = true;
  state.heals++;
  state.score += amount * 2;
  state.log.push(`${healer.name} mends ${target.name} for ${amount} HP.`);
  state.actionLog.push(`T${state.turn} ${healer.side} ${healer.name} heals ${target.name} +${amount}`);
  return [{ type: 'heal', unitId: target.id, x: target.x, y: target.y, amount }];
}

export function moveUnit(state, unit, x, y) {
  unit.x = x; unit.y = y; unit.moved = true;
  state.actionLog.push(`T${state.turn} ${unit.side} ${unit.name} to ${x},${y}`);
}

export function checkEnd(state) {
  if (state.phase === 'won' || state.phase === 'lost') return state.phase;
  const captain = state.units.find((u) => u.kind === 'captain');
  if (captain && !captain.alive) state.phase = 'won';
  else if (living(state, 'foe').length === 0) state.phase = 'won';
  else if (living(state, 'party').length === 0) state.phase = 'lost';
  if (state.phase === 'won') {
    const bonus = Math.max(0, (state.map.turnLimit - state.turn) * 25) + living(state, 'party').length * 40;
    state.score += bonus;
    state.winBonus = bonus;
    state.log.push(`Victory on turn ${state.turn}! Bonus +${bonus}.`);
  }
  if (state.phase === 'lost') state.log.push('The banner falls…');
  return state.phase;
}

// Start a side's phase: refresh its units, shrine healing, dusk deadline.
export function beginPhase(state, side) {
  state.phase = side;
  for (const u of living(state, side)) {
    u.acted = false; u.moved = false;
    if (state.map.rows[u.y][u.x] === 'S' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 4);
      state.log.push(`The shrine mends ${u.name} (+4 HP).`);
    }
  }
  if (side === 'party') {
    if (state.turn > state.map.turnLimit) {
      state.phase = 'lost';
      state.log.push(`Dusk falls on turn ${state.map.turnLimit} — the road is lost.`);
    }
  }
}

export function endPartyTurn(state) {
  beginPhase(state, 'foe');
  state.log.push(`— Enemy turn ${state.turn} —`);
}

export function endFoeTurn(state) {
  state.turn++;
  beginPhase(state, 'party');
  if (state.phase === 'party') state.log.push(`— Your turn ${state.turn} of ${state.map.turnLimit} —`);
}

export function starsFor(state) {
  if (state.phase !== 'won') return 0;
  let stars = 1;
  if (state.losses === 0) stars++;
  if (state.turn <= Math.ceil(state.map.turnLimit * 0.6)) stars++;
  return stars;
}
