# Voidrogue

A turn-based sci-fi roguelike about cover, sentry turrets and finding your way through a station that listens.

**Play it here: https://bencepapa.github.io/voidrogue/** or take it for Windows and Android from the [releases](https://github.com/Bencepapa/voidrogue/releases).

One station of seven decks, all made when the game starts and joined by lifts that lead both ways. Five coloured locks stand between you and the last lifeboat, each card mostly on another deck than its lock, so the way leads back through known places; an orange card opens vaults on several decks. No card ever lies behind its own lock. Cameras, a console and at least one sentry turret on every deck. Ten kinds of moving enemies, each deck with its own mix (`PACKS` in `text.ts`), swarms and stronger ones among them. Works with keyboard, mouse and touch; the run is saved in the browser after every turn. `?seed=12` starts a fixed station.

## Run locally

Needs Node.js 24.

```
git submodule update --init --depth 1
npm install
npm run dev
```

`npm run check` type-checks and runs the tests: 1200 generated stations are walked cell by cell over all decks (every card without its own lock, every lock needed, a way out), and a simple bot plays 16 games (`GAMES=40` for more). `npm run build` writes `dist/`. A push to `main` tests, builds and publishes the page.

## Windows, Android and releases

Both are thin shells round the same `dist/`, with nothing of the game in them.

- `apps/desktop`: Electron (`main.cjs`). `npm run build` in the root, then `npm install` and `npm start` there; `npm run windows` makes the installer and the zip on Windows.
- `apps/android`: one Java class with a WebView, no libraries. `gradle assembleRelease` there makes the APK (Android SDK, JDK 17 or newer). It is signed with `sideload.keystore`, which is public: good for installing by hand, not for a store. For a store set `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` to a key of your own.
- The addresses the shells load the game from (`app://voidrogue/`, `appassets.androidplatform.net`) must never change: saved games belong to them.
- A release: set the version in `package.json`, write `notes/v<version>.md`, push to `main`, then push the tag `v<version>` or make a release with that new tag on GitHub. `.github/workflows/release.yml` builds everything, starts each program and begins a new game in it (`tools/smoke.mjs`), and only then makes the release.

## How it is built

- `src/core/` holds the rules and knows nothing about the screen. The whole game is one JSON object, so saving is `JSON.stringify`, and the same seed and actions always give the same run.
  - `station.ts`: the plan of the whole station, before a wall is drawn: a tree of decks and lifts, the rooms of each, and on that one graph the locks and cards, laid from the lifeboat back to the first room (an idea of [TraumaRL](https://github.com/Bencepapa/traumaRL), with code of its own).
  - `gen.ts`: what lies where, and the map of every deck drawn from the plan. Guide lines on the floor come from the same graph.
  - `rooms.ts`: the outlines of the rooms (rhombus, cross, L, T, long, with pillars, a ward in two halves, a ring round the core; looking at TraumaRL's vaults helped), how often a deck throws two rooms into one, and the furniture by the name on the door. A new piece needs a line in `PLACE` and `COVER_HP`, a model in `view3d/furniture.ts` and a colour in `render.ts`.
  - `game.ts`: turns, damage, enemies. `aim()` and `hitOnPlayer()` give both the preview and the real result.
  - `grid.ts`: sight, lines of fire, cover, paths. `text.ts`: names, numbers, logs.
- `src/render.ts`: signs, items and the small map, drawn on a canvas; `src/title.ts` is the picture of the title; `src/credits.ts` what the credits say.
  - `scenes.ts`: rooms where something happened, each told by what lies there and by the log that goes with it. Every deck has one of its own (`SIGNATURE`), a few more are spread over the station. A new scene is one entry in `SCENES`: the rooms it likes, its log, and `play()`, which sets it up. What can lie about needs a model in `view3d/furniture.ts`, a drawing in `render.ts` and a line in `REMAINS_TEXT`.
- `src/markers.ts`: the arrows to foes off the screen, over both pictures.
- `src/view3d/air.ts`: shafts of light, fog, leaves, steam, fire, sparks, puddles and the colour of the painted stripes, drawn for each deck from its own plan, and the red lamps, lanterns and flashlights of the dark deck (`Level.dark`, set by `darken()` in `gen.ts`). Only to look at.
- `src/view3d/doors.ts`: which decks have doors of two leaves that part and which a heavy one that slides into the wall.
- The pit (`Level.pit`, one in the Cargo Hold): `canCut` in `grid.ts` lets a step in or out only at a ladder, `overEdge` halves shots from below; `floorAt` in `src/view3d/level.ts` says how high to draw things.
- Fire (see `blaze` in `src/core/game.ts`): fuel on the floor, furniture that burns and passes it on, napalm, and tanks and pipes that leak where you shoot them (`flow`, `spray`). `src/view3d/spills.ts` draws the fuel, `src/view3d/fire.ts` flames, steam and the dust that cover gives off.
- `src/view3d/decals.ts` hangs signs on walls and floors and places posts and gratings. Its own signs are drawn by `python3 tools/decals.py`, the sheets of the hero and the enemies are made by `python3 tools/actors.py [folder]`, the walls of two decks by `tools/walls.sh`; `node tools/logs.ts` prints all logs.
- Stories (`src/core/scenes.ts`): a room where something happened, its log, how often it comes (`w`) and on which decks. `tales` in `gen.ts` picks them for a station, those the player has met before less often. `LORE` are loose logs. Names in logs are coloured by `src/names.ts`: add new people there.
- Grenades (`toss`, `burst`, `blow`, `tread` in `game.ts`): thrown, or set as a trap (`Level.mines`). What lies in one cell goes off at once and adds up; `chain` sets off what is near. `Level.clouds` is smoke, which `sees` knows and `clear` does not.
- What is special about a deck (`Traits` in `gen.ts`, drawn per station): a queen's nest, robots in store, doors that seal, loose ducts, smoke. Combos in `game.ts`: `leaderOf` (controller), `egg` (queen), `down` (rewired husk, cantor), `overseer` (the last fight). `Game.hard` is 0 to 2.
- `vite.config.ts` leaves out the `wall4` of voidcrew's shared library (a stone wall since its revision 10): the metal panel under it is what this game wants. Take `ownWall4` out once the library is put right.
- `src/sound.ts` is all you hear. The rules only say what happened (`Ev`, with `cue` for what is only heard); shots, doors, creatures and the rest are synthesised. The footstep, the rumble of a door and the music are files in `public/sounds/` (`SOURCES.md` says from where; their licences are still to be checked).
- `src/core/marr.ts` is what the Overseer says and does before you meet him; `overhead` in `game.ts` decides when.
- `src/ears.ts` says by which ways a sound reaches the hero, with VoidCrew's own model of sound (`engine/src/audio`): sides, the shadow behind, walls, the way round through an open door, and how rooms, corridors and halls ring. Distances count from the hero; "in front" is up the screen.
- `src/view3d/` draws the `Game` from above with the [Void Crew](https://github.com/Bencepapa/voidcrew) engine. It is the only view there is. `?seed=5` goes past the title, right into that station.
  - `level.ts`: a deck in the engine's map format, and its fog of war: cells in sight get all their light, remembered ones 80/255 of the baked light and no moving lights, unseen ones are not drawn. Windows go into the walls that face out of the deck. A door that a brute tears out keeps its frame and leaves its pieces on the floor, so the scene is not built again.
  - `actors.ts`: figures, their steps, hits and deaths. `scene.ts`: floor marks, pickups, turrets, cameras, barriers. `furniture.ts`: beds, desks, tanks and the rest from simple parts, one mesh per material. `paint.ts`: the guide lines as worn paint that follows the floor's depth map. `cone.ts`: the security cameras' light in the dust. `cut.ts`: the timing of the film at a lift, where the camera goes down to the hero's eyes, the door shuts, opens on the next deck, and it goes up again (any key or tap skips it; only dark and light for a deck you know; no flight with "reduce motion"). `labels.ts`: words and numbers.
  - The camera looks down at 45 to 65 degrees, as set by the player (`settings.ts`; 45 at first): sprites for this view should be painted from about 50.
  - `heights()` makes halls two panels high, but only where the wall behind a room is as thick as the wall is high, so no floor is hidden. The rules know nothing of it.
  - `engine/` is the engine, a git submodule at a fixed commit. `engine-files.txt` lists the pictures a build takes from it.
- `src/main.ts`: input and panels.

The 2D graphics, the code and the text were made for this game; the 3D view's engine and pictures are Void Crew's.
