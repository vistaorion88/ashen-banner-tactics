// The war-band's brain — and, in the headless simulation, the party's too.
// Every reachable tile is scored: expected damage and kills first, then
// cover, then how much danger the tile invites, then closing distance.

import { CLASSES } from './classes.js';
import {
  forecast, healTargetsFrom, living, manhattan, reachableTiles,
  targetsFrom, terrainAt,
} from './battle-state.js';

// Rough incoming damage if every foe in reach chose this tile next turn.
function exposure(state, unit, x, y) {
  let danger = 0;
  for (const foe of living(state, unit.side === 'party' ? 'foe' : 'party')) {
    const reach = CLASSES[foe.kind].move + CLASSES[foe.kind].range[1];
    if (manhattan(x, y, foe.x, foe.y) <= reach) danger += Math.max(1, foe.atk - CLASSES[unit.kind].def);
  }
  return danger;
}

function coverValue(state, x, y) {
  const t = terrainAt(state, x, y);
  return t.defence * 3 + t.avoid * 0.12;
}

// Returns { moveTo:{x,y,path}, attack:unit|null, heal:unit|null }.
export function chooseAction(state, unit) {
  const tiles = [...reachableTiles(state, unit).values()];
  const foes = living(state, unit.side === 'party' ? 'foe' : 'party');
  let best = null;

  const consider = (score, plan) => {
    if (!best || score > best.score + 1e-9) best = { score, ...plan };
  };

  for (const tile of tiles) {
    const cover = coverValue(state, tile.x, tile.y);
    const danger = exposure(state, unit, tile.x, tile.y);
    const frail = unit.hp <= unit.maxHp * 0.35 ? 0.55 : 0.22;

    // Healing beats everything when a friend is bleeding.
    for (const patient of healTargetsFrom(state, unit, tile.x, tile.y)) {
      const missing = patient.maxHp - patient.hp;
      if (missing >= 5) {
        consider(60 + missing * 4 + cover - danger * frail,
          { moveTo: tile, attack: null, heal: patient });
      }
    }

    for (const target of targetsFrom(state, unit, tile.x, tile.y)) {
      const f = forecast(state, unit, target, tile.x, tile.y);
      const expected = (f.damage * f.hit) / 100;
      let score = expected * 6 + cover - danger * frail;
      if (f.kills) score += 55 + (target.kind === 'captain' ? 200 : 0);
      if (target.hp <= f.damage + 4) score += 14; // finish the wounded
      if (CLASSES[target.kind].heals) score += 12; // silence their healer
      if (f.counter) score -= (f.counter.damage * f.counter.hit) / 100 * 3.2;
      if (unit.kind === 'scout' && !target.marked) score += 9; // set up allies
      if (f.splash) score += 8;
      consider(score, { moveTo: tile, attack: target, heal: null });
    }

    // No shot from here: advance toward the nearest foe, prefer cover,
    // and keep ranged units from wandering into melee reach.
    const nearest = Math.min(...foes.map((f) => manhattan(tile.x, tile.y, f.x, f.y)));
    const ranged = CLASSES[unit.kind].range[1] >= 2;
    let score = -nearest * 4 + cover - danger * frail - tile.cost * 0.4;
    if (ranged && nearest <= 2) score -= 16;
    if (CLASSES[unit.kind].heals) score -= danger * 0.3;
    consider(score, { moveTo: tile, attack: null, heal: null });
  }

  return best || { moveTo: { x: unit.x, y: unit.y, path: [[unit.x, unit.y]] }, attack: null, heal: null };
}

// One full AI phase, applied instantly. The browser animates the same
// decisions one unit at a time; the simulation uses this.
export function runAiPhase(state, side, apply) {
  const order = living(state, side)
    .sort((a, b) => (CLASSES[b.kind].move - CLASSES[a.kind].move) || (a.id - b.id));
  for (const unit of order) {
    if (!unit.alive || state.phase === 'won' || state.phase === 'lost') break;
    const plan = chooseAction(state, unit);
    apply(state, unit, plan);
  }
}
