# ashen-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/vistaorion88/ashen-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/vistaorion88/ashen-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ashen Banner Tactics** is a complete turn-based tactics campaign in the
browser: lead six banner-sworn heroes — knight, pike warden, hill archer,
ember mage, dawn cleric and ash scout — across three maps (a river ford,
a ruined chapel, and the gate where Captain Vex waits). Blue tiles are
movement, red tiles are weapon range, and every blow is previewed before
you commit: damage, hit chance, the counter, and exactly which cover,
guard or mark changed the numbers. Classes combine — the scout marks a
foe for +15 HIT, the knight guards adjacent allies, pikes brace against
swift wolves, archers reach farther from hills, the mage splashes
neighbours and the cleric mends. Terrain matters: cinderwood and ruins
give cover, the river forces the bridge, the shrine heals. The enemy
heals its wounded, focuses yours, and uses cover too. Win before dusk
(the turn limit) on Story, Standard or Hard; stars reward speed and
keeping everyone standing. Mouse, keyboard (arrows/WASD, TAB, ENTER, E)
or touch; all art is drawn on canvas and all sound is synthesized with
WebAudio. Plain static files under `game/`, fully offline, no build step.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in check (copies `game/` and `screenshots/` to `out/`, writes the
dossier the judge reads, and prints the deterministic AI-versus-AI
campaign log):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
