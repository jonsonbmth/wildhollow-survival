# wildhollow-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/jonsonbmth/wildhollow-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/jonsonbmth/wildhollow-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**WILDHOLLOW — Survive Three Nights.** A complete 3D survival game that runs
offline in a desktop browser from its own files. Shipwrecked in a bright green
valley, you gather wood, stone, fiber and berries by day, build a campfire, a
shelter and a signal fire, and outlast the wolves that hunt after dark. Light
the signal fire and live to see dawn — rescue is coming.

## v2 polish (1 Dec 2026)

Blind round 2 ranked the entry 474 of 6,802, so this update polishes what the
judge sees: snow-capped mountains on the horizon, birch trees, a shimmering
lake, brighter wolf eyes, stronger campfire light at night, floating "+1 Wood"
pickup text, chip-burst feedback on every chop, a clearer "Night 1 of 3"
objective, and a sharper title screen. Same game, same rules — only richer.

## How to play

- **WASD / arrows** — move · **Mouse drag** — look around · **Wheel** — zoom
- **Click / E** — chop a pine, mine a boulder, pick a bush, swing the axe at a wolf
- **1–4** — build: Campfire, Torch, Shelter, Signal Fire (click to place)
- **F** — eat a berry · **C** — cook raw meat at a campfire · **G** — eat cooked meat
- **Shift** — sprint (uses stamina) · **P** — pause · **M** — mute

## The loop

1. **Day** — gather. Pines give wood, boulders give stone, bushes give fiber
   and berries. Eat berries when hunger falls.
2. **Dusk** — wolves spawn at the forest edge and hunt you. Your axe beats
   them in three hits; a beaten wolf drops meat. Wolves will not cross a
   campfire's light.
3. **Night** — stay near the fire, cook meat, keep your health up.
4. **Three nights** — build the signal fire, light it with **F**, and survive
   until dawn. Dawn after the signal is lit means rescue — you win.

Health, hunger and stamina are on the HUD (top left), the day clock and the
sun/moon dial are top center, and your inventory sits at the bottom.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html`.
No build step, no network requests: every script, sound and texture is a
local file (three.js is vendored as `game/vendor/three.min.js`), and all
sound is synthesized live with WebAudio.

## Tests

```sh
node --test tests/*.test.js
```

The pure game rules (`game/src/logic.js`: crafting costs, eating, cooking,
day/night clock, vitals) run under Node's built-in test runner with no
browser. The screenshots under `screenshots/` are real renders of the game,
taken with `?shot=title|day|night|build&seed=1` (see `shots.json`).

## Limits

- One valley, one seed per run (`?seed=N`); the world is the same every
  time for a given seed.
- Wolves only hunt at night; by day the valley is (mostly) peaceful.
- No saving: a run lasts until rescue or death, then starts fresh.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a14mmr4n&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
