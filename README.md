[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/akun-kerja/best-physics-sandbox-game-01/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/akun-kerja/best-physics-sandbox-game-01/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# TumbleYard — Physics Sandbox

A 2D physics sandbox that plays fully offline in a desktop browser.
Build with wood and steel beams, crates, balls, wheels, motor carts and
ropes — then watch it all collapse. The beams glow red as they strain and
snap when pushed too far; the cart drives with arrow keys, and gravity
itself can be flipped.

Three challenges plus free play:

- **Bridge the Gap** — span the gap with 10 wood + 4 steel beams so the
  motor cart can cross and reach the flag.
- **Tower Topple** — fling 3 balls at a crate tower; knock 8 of 12 crates
  off the platform.
- **Stack to the Star** — stack 12 crates high enough to touch the star.
- **Free Play** — no rules: a yard crane with a wrecking ball, ramps,
  ropes and unlimited parts.

Entry for the make.fun bounty [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

## How it works

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`. Run it locally with:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Play it locally with any static server pointed at `game/`:

```
python3 -m http.server 8080 --directory game
```

The physics engine is hand-written (verlet points, breakable beam
constraints, circle collision, motor wheels, ropes) in `game/src/` —
one file per job: `config.js`, `physics.js`, `parts.js`, `levels.js`,
`render.js`, `input.js`, `audio.js`, `shots.js`, `main.js`.
