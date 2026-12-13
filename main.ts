// Ashen Banner Tactics — hand-in program (Node 22, standard library only).
//
// It does two deterministic things:
//   1. Copies game/ and screenshots/ beside this file into /output and
//      writes /output/dossier.json with the kit's buildDossier, exactly
//      as the make.fun game bounty asks. Outside the grader,
//      MAKEFUN_OUTPUT_DIR stands in for /output.
//   2. Fights the whole three-map campaign AI-versus-AI from a fixed seed
//      using the game's own rules (game/src/), printing the action log.
//      Two runs print the same log and write the same bytes: no clock,
//      no Math.random, no network anywhere in the path.
//
// Run it:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it: node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';
// @ts-ignore -- plain ES modules shared with the browser game
import { createBattle, endFoeTurn, endPartyTurn, living, moveUnit, resolveAttack, resolveHeal } from './game/src/battle-state.js';
// @ts-ignore -- plain ES modules shared with the browser game
import { runAiPhase } from './game/src/enemy-ai.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

// ---- deterministic campaign simulation (the game's own AI both sides) ----

type AnyUnit = { alive: boolean; acted: boolean; x: number; y: number; name: string };
type AnyState = {
  phase: string; turn: number; score: number; kills: number; losses: number;
  actionLog: string[]; map: { name: string; turnLimit: number };
};

function applyPlan(state: AnyState, unit: AnyUnit, plan: {
  moveTo: { x: number; y: number }; attack: AnyUnit | null; heal: AnyUnit | null;
}) {
  if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
    moveUnit(state, unit, plan.moveTo.x, plan.moveTo.y);
  }
  if (plan.attack && plan.attack.alive) resolveAttack(state, unit, plan.attack);
  else if (plan.heal && plan.heal.alive) resolveHeal(state, unit, plan.heal);
  else unit.acted = true;
}

let carryScore = 0;
for (let mapIndex = 0; mapIndex < 3; mapIndex++) {
  const state: AnyState = createBattle(mapIndex, 20261213 + mapIndex, 'standard', carryScore);
  console.log(`== ${state.map.name} (seed ${20261213 + mapIndex}) ==`);
  let guard = 0;
  while (state.phase === 'party' && guard++ < 40) {
    runAiPhase(state, 'party', applyPlan);
    if (state.phase !== 'party') break;
    endPartyTurn(state);
    runAiPhase(state, 'foe', applyPlan);
    if (state.phase !== 'foe') break;
    endFoeTurn(state);
  }
  for (const line of state.actionLog) console.log(line);
  console.log(
    `${state.map.name}: ${state.phase} on turn ${state.turn}/${state.map.turnLimit}, ` +
    `kills ${state.kills}, losses ${state.losses}, ` +
    `party standing ${living(state, 'party').length}, foes standing ${living(state, 'foe').length}, ` +
    `score ${state.score}`,
  );
  carryScore = state.score;
}
console.log(`campaign simulation complete, final score ${carryScore}`);
