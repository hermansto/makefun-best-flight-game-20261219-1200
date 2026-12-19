# Nusa Skies — Terbang Kepulauan

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/hermansto/makefun-best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/hermansto/makefun-best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original browser flight game: take off from a dawn island runway, thread
eight glowing target rings over sea, rice terraces, river, rainforest and a
volcano, then land at the destination runway before the fuel runs out.

## Play

Serve the folder and open the game (Node 22, standard library only):

```sh
node serve.ts
# http://localhost:8080
```

Or open `game/index.html` through any static file server. The game makes
zero network requests; all art and sound are generated in code.

## Controls

- **Enter** start · **W/S** throttle · **←/→ or A/D** bank · **↑/↓** pitch
- **Mouse hold** steers · **C** chase/cockpit camera · **Space** brake
- **G** gear · **P** pause · **R** restart

## The flight model

Throttle drives speed, speed makes lift, bank turns the nose, pitch trades
speed for height. Fly too slowly and the wing stalls; burn all the fuel and
the engine dies; hit water or terrain hard and the hull is lost. Landings
are graded on sink rate, speed and runway alignment, and the score rewards
centred rings, a gentle arrival, leftover fuel and an intact hull.

## Layout

- `game/` — the static game (`index.html` + ES modules in `game/src/`)
  - `flight-model.js` physics, stall, fuel, touchdown and crash rules
  - `terrain.js` deterministic archipelago heightfield and land colours
  - `missions.js` the eight rings, scoring and landing grades
  - `render.js` perspective renderer, aircraft and cockpit art
  - `hud.js` instruments, compass tape, guidance arrow, panels
  - `input.js`, `audio.js` keyboard/mouse and procedural WebAudio
- `screenshots/` — four real renders of the game (cover first)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output folder and writes `dossier.json` with the vendored library
- `vendor/makefun-game.ts` — vendored make.fun library, unmodified

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Licence

MIT — see `LICENSE`. Original code, art and sound; no external assets.
