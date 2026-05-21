# Tankfinity — JS port

1:1 HTML5 port of the Unity Tankfinity artillery game.

## Dev

`node dev-server.js`   serves at http://localhost:8094
`npm test`             unit tests (terrain.js, physics.js, game-data.js)

## Deploy

`cd /Users/nitzanwilnai/Programming/Claude/GamesPlatform && ./scripts/deploy-game.sh /Users/nitzanwilnai/Programming/Claude/JSGames/TankFinity`

## Architecture

See `docs/superpowers/specs/2026-05-20-tankfinity-design.md`.

- `constants.js` — VERSION, balance, palette.
- `game-data.js` — allocates the single mutable `gameData` (TypedArray pools).
- `terrain.js` — pure pixel-buffer ops (generate, explode, tickFire, dropSand). Node-testable.
- `physics.js` — pure bullet + debris integration. Node-testable.
- `input.js` — pointer → aim state. DOM.
- `renderer.js` — pre-rendered sprites + per-frame draw.
- `audio.js` — procedural WebAudio SFX.
- `storage.js` — PlaySDK.save/load with localStorage fallback.
- `game.js` — state machine + `tick()`.
- `main.js` — init, rAF, PlaySDK hooks.

Per-frame: zero allocations. All hot state in TypedArrays. Terrain blits offscreen only when `terrain.dirty === true`.
