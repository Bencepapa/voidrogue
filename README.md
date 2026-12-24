# Voidrogue

A turn-based sci-fi roguelike about cover, sentry turrets and finding your way through a station that listens. First 2D prototype.

**Play it here: https://bencepapa.github.io/voidrogue/**

Three generated decks. Each has two coloured locks, their cards, a console, cameras, at least one sentry turret and a lift to the next deck. Works with keyboard, mouse and touch; the run is saved in the browser after every turn. `?seed=12` starts a fixed station.

## Run locally

Needs Node.js 24.

```
npm install
npm run dev
```

`npm run check` type-checks and runs the tests: 3000 generated decks must be solvable in the right order, and a simple bot plays 40 games. `npm run build` writes `dist/`. A push to `main` tests, builds and publishes the page.

## How it is built

- `src/core/` holds the rules and knows nothing about the screen. The whole game is one JSON object, so saving is `JSON.stringify`, and the same seed and actions always give the same run.
  - `gen.ts`: a graph of rooms gets its locks and cards first, the map is drawn from it afterwards. Guide lines on the floor come from the same graph.
  - `game.ts`: turns, damage, enemies. `aim()` and `hitOnPlayer()` give both the preview and the real result.
  - `grid.ts`: sight, lines of fire, cover, paths. `text.ts`: names, numbers, logs.
- `src/render.ts` draws a `Game` on a canvas. It is the only file a 3D view has to replace.
- `src/main.ts`: input and panels.

All code, text and graphics were made for this game.
