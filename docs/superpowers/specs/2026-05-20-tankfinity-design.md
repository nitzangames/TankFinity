# Tankfinity — JS port design

**Date:** 2026-05-20
**Author:** brainstormed with Claude (Opus 4.7, 1M)
**Source game:** Unity Tankfinity at `/Users/nitzanwilnai/Programming/UnityRelease/Tankfinity`
**Target:** HTML5 game on the nitzan.games platform (1080×1920 portrait canvas)
**Game slug:** `tankfinity`
**Dev port:** 8094

## Goal

Recreate the Unity Tankfinity artillery game as a 1:1 faithful HTML5/Canvas port deployable to play.nitzan.games. Keep the flat-silhouette art, the procedural Bezier hill terrain with pixel-perfect destruction, the falling-sand and fire-fade effects, the drag-to-aim slingshot input, the endless level counter with castle-tier upgrades, and the simple "Shots / Avg" HUD. No new gameplay features, no economy, no failure state.

## Reference behavior (the Unity game)

Single-player artillery shooter, portrait orientation.

- Tank silhouette anchored on the left hill, castle silhouette with a level-number flag anchored on the right hill, both sitting on a procedurally-generated terrain.
- Player drags from anywhere on screen; release fires a parabolic shot from the tank's turret along the negated drag vector. A dotted trajectory previews the flight while dragging.
- Bullet hits punch a circular crater into the destructible terrain (the inner radius becomes fire pixels that fade out over 0.5s; pixels above the new crater rim "fall" downward over the next half-second in a sand-cellular-automaton step).
- Bullet hits the castle → castle explodes into debris, level counter increments, terrain scrolls left, a new terrain at `currentLevel + 1` scrolls in from the right.
- Castle silhouette upgrades at levels 10, 25, 50, then every 100 (Unity uses 9/24/49 indices, but the displayed level is `index + 1`).
- Terrain and background colors cycle through a palette every 200 levels.
- HUD shows total `Shots: N +M` (lifetime total plus current-level count) and `Avg: X.XX` (total / level). No fail state.
- Progress (`currentLevel`, `currentShots`) persists across sessions.

## Architectural decisions

| Decision | Choice | Why |
|---|---|---|
| Terrain rendering pipeline | **Option B:** ImageData mutations → offscreen canvas, with a `dirty` flag, then `drawImage` to the main canvas | Stays cheap during quiet states (`putImageData` only fires during EXPLOSION/DROP_SAND); GPU-accelerated `drawImage` for the per-frame composite. Identical visual behavior to Unity. |
| Terrain resolution | 512×512 (down from Unity's 1024) | Stays safely inside mobile memory + per-frame upload budget. Still looks identical at the 1080-wide canvas because we upscale crisply. |
| Persistence | `PlaySDK.save/load` with localStorage fallback | Cross-device progress sync, standard for the platform. |
| Economy | None | Faithful 1:1 port. No shop, no NBucks, no soft currency. |
| Audio | Procedural WebAudio (no sample files) | Platform convention; three short SFX (`sfxFire`, `sfxExplosion`, `sfxCastle`). |
| Module split | `balance` / `gameData` / `logic` per platform pattern | Pure-function physics + terrain modules; render reads only. |
| Allocation policy | Zero per-frame allocations | TypedArray pools for bullets, debris, fire-pixel indices, preview dots; pre-rendered sprite offscreens for tank/castle/flag. |

## Module layout

```
TankFinity/
├── index.html             # canvas + script tags (one canvas, 1080×1920)
├── meta.json              # { slug: "tankfinity", title: "Tankfinity", ... }
├── thumbnail.png          # 512×512, rendered from the actual game
├── .zipignore             # excludes dev files, docs, screenshots
├── CLAUDE.md              # project notes (per-game pattern)
└── js/
    ├── constants.js       # VERSION, balance, palette
    ├── game-data.js       # allocGameData() — TypedArrays for hot state
    ├── terrain.js         # Bezier-gen, explode, sand-tick, fire-tick, getYForX, checkCollision
    ├── physics.js         # bullet step, trajectory preview, debris step
    ├── input.js           # pointerdown/move/up → aim state
    ├── renderer.js        # blit terrains + draw tank/castle/bullets/HUD
    ├── audio.js           # WebAudio fire/explosion/castle SFX (procedural)
    ├── storage.js         # PlaySDK.save/load with localStorage fallback
    ├── game.js            # state machine (READY → FIRING → EXPLOSION → DROP_SAND → SCROLL)
    └── main.js            # init, rAF loop, PlaySDK hooks
```

**Source-of-truth correspondence to Unity:**

| Unity file | JS equivalent |
|---|---|
| `TerrainLogic.cs` | `terrain.js` |
| `BoardVisual.cs` | split across `game.js` (state machine) + `renderer.js` (draws) + `input.js` (pointer) |
| `Game.cs` | `main.js` |
| `GameData.cs` | `game-data.js` |
| `TankfinityTerrain.cs` | terrain-instance state lives inside `gameData.terrains[]` (no class wrapper) |
| `FPSCounter.cs` | diagnostic overlay in `main.js` (work/gap timing per platform convention) |

## Data shape

### `balance` (constants.js)

```js
const VERSION = 'v0.1.0';

const balance = {
  // Canvas
  CANVAS_W: 1080, CANVAS_H: 1920,

  // Terrain
  TERRAIN_RES: 512,            // pixel buffer size
  NUM_SECTIONS: 8,             // Bezier sections per terrain
  TERRAIN_FIX_LOW: [2, 7],     // indices forced to stay at prev y (tank & castle shelves)
  TERRAIN_FIX_HI:  [1, 6],
  COLOR_MULTIPLIER: 200,       // levels per palette step
  PALETTE: [/* ported 1:1 from Unity's TerrainColor[] array in the MainGameScene prefab; ~8 entries cycling teal→cyan→purple→back */],
  LIGHT_FACTOR: 1.35,

  // Anchor positions (fractional x along terrain)
  TANK_X_FRAC: 0.1875,
  CASTLE_X_FRAC: 0.8125,

  // Bullet
  BULLET_RADIUS_PX: 32,        // explosion radius in terrain-pixel space (Unity 64 @ 1024 → 32 @ 512)
  CASTLE_HIT_RADIUS_PX: 54,    // canvas-px radius for bullet vs castle center hit-test (Unity: 64/1024 × terrainWidth scaled to 1080-wide canvas)
  FLOOR_Y: 1920,               // bullets below this canvas y are despawned with no explosion
  GRAVITY: 1.0,                // y-accel per second
  MAX_BULLETS: 16,             // pool size matching Unity; in practice only 1 bullet is ever live
  PREVIEW_DOTS: 8,
  PREVIEW_STEP_FRAMES: 10,
  AIM_POWER_SCALE: 1.0,        // multiplier on the drag vector to get bullet velocity; tuned by feel during impl
  MAX_DRAG_PX: 800,            // clamp drag length so a huge pull doesn't fire bullets at unplayable speeds
  MIN_DRAG_PX: 20,             // below this, treat as a tap (no fire)

  // Debris
  NUM_DEBRIS: 12,
  DEBRIS_GRAVITY_GENTLE: 1.0,
  DEBRIS_GRAVITY_FULL: 2.5,
  DEBRIS_VEL_TERMINAL: 2.5,

  // Castle tier thresholds (Unity index values; displayed level = index + 1)
  CASTLE_TIER_LEVELS: [0, 9, 24, 49],  // tier 4+ = every (level+1)%100===0

  // Scroll — initial value, tuned during impl to feel snappy without skipping past the new castle reveal
  SCROLL_SPEED_PX_PER_SEC: 1200,

  // Persistence
  SAVE_DEBOUNCE_MS: 500,
};
```

### `gameData` — allocated once via `allocGameData(balance)`

```js
{
  // Persistent progress
  currentLevel: 0,       // saved
  currentShots: 0,       // total shots all-time (saved)
  shotsThisLevel: 0,     // resets when castle destroyed

  // Two terrains (A is active, B scrolls in)
  terrains: [
    {
      pixels: Uint8ClampedArray(TERRAIN_RES * TERRAIN_RES * 4),
      imageData: ImageData,           // wraps pixels (allocated once)
      offscreen: HTMLCanvasElement,   // 512×512
      offscreenCtx: CanvasRenderingContext2D,
      dirty: true,                    // re-blit pixels → offscreen when true
      heights: Float32Array(TERRAIN_RES),   // top-of-terrain row per column (lazy cache)
      heightsDirty: true,
      fireIdx: Int32Array(TERRAIN_RES * TERRAIN_RES),
      fireTime: Float32Array(TERRAIN_RES * TERRAIN_RES),
      fireCount: 0,
      worldX: 0,        // world-space x of terrain center
      colorRGB: [0,0,0],
      levelSection: 0,  // seed for Bezier
    },
    /* second terrain, same shape */
  ],
  activeTerrainIdx: 0,
  randomTable: Float32Array(16384),  // pre-generated CustomRandFloat() table

  // Entities (one per terrain)
  tank: [
    { x: 0, y: 0, turretAngleRad: 0 },
    { x: 0, y: 0, turretAngleRad: 0 },
  ],
  castle: [
    { x: 0, y: 0, tier: 0, alive: true, flagSprite: null /* offscreen with level number */ },
    { x: 0, y: 0, tier: 0, alive: true, flagSprite: null },
  ],

  // Bullets — TypedArray pool
  bulletPosX: Float32Array(MAX_BULLETS),
  bulletPosY: Float32Array(MAX_BULLETS),
  bulletVelX: Float32Array(MAX_BULLETS),
  bulletVelY: Float32Array(MAX_BULLETS),
  bulletAlive: Uint8Array(MAX_BULLETS),

  // Debris — TypedArray pool
  debrisPosX: Float32Array(NUM_DEBRIS),
  debrisPosY: Float32Array(NUM_DEBRIS),
  debrisVelX: Float32Array(NUM_DEBRIS),
  debrisVelY: Float32Array(NUM_DEBRIS),
  debrisRot: Float32Array(NUM_DEBRIS),
  debrisAngVel: Float32Array(NUM_DEBRIS),
  debrisCheckColl: Uint8Array(NUM_DEBRIS),
  debrisTimer: Float32Array(NUM_DEBRIS),
  debrisAlive: Uint8Array(NUM_DEBRIS),

  // State machine
  state: 'READY_FOR_INPUT',  // 'READY_FOR_INPUT' | 'FIRING' | 'EXPLOSION' | 'DROP_SAND' | 'SCROLL'

  // Input
  pointerDown: false,
  pointerDownX: 0, pointerDownY: 0,
  pointerX: 0, pointerY: 0,
  pointerId: -1,             // tracked pointer id; secondary pointers ignored
  aimVisible: false,
  previewDotsX: Float32Array(PREVIEW_DOTS),
  previewDotsY: Float32Array(PREVIEW_DOTS),
  previewVisible: false,

  // Cached HUD strings (avoid per-frame toString)
  shotsHudText: 'Shots:\n0',
  avgHudText: 'Avg:\n',

  // Diagnostics
  workMs: 0, gapMs: 0,
}
```

## Game state machine

```
READY_FOR_INPUT ──[pointerup w/ valid drag]──▶ FIRING
                                                │
                                                ▼
                                       (every bullet hit terrain or castle?)
                                                │
                                                ▼
                                          EXPLOSION  (waits for terrain.fireCount === 0)
                                                │
                                                ▼
                                          DROP_SAND  (sand-fall + tank/castle y lerp)
                                                │
                                  ┌─────────────┴─────────────┐
                          [castle alive]                 [castle dead]
                                  │                             │
                                  ▼                             ▼
                          READY_FOR_INPUT                    SCROLL
                                                                 │
                                                       [active terrain off-screen]
                                                                 │
                                                                 ▼
                                                  regenerate now-offscreen terrain
                                                  at currentLevel+1, swap activeTerrainIdx
                                                                 │
                                                                 ▼
                                                          READY_FOR_INPUT
```

The Unity enum values `DROP_CASTLE` and `CASTLE_HIT` are declared but never set in the original code; the JS port omits them.

**Behaviors:**

- **READY_FOR_INPUT** — input.js drives `aimVisible`/`previewVisible`/turret angle from pointer. Valid release spawns a bullet → FIRING.
- **FIRING** — bullets integrate with 2 substeps/frame (tunneling resistance), check castle hit then terrain pixel hit. On hit: `terrain.explode()`, despawn bullet, set `terrain.dirty = true`. When live-bullet count → 0, go EXPLOSION.
- **EXPLOSION** — each frame `terrain.tickFire(dt)`. When `fireCount === 0`, go DROP_SAND.
- **DROP_SAND** — each frame `terrain.dropSand()` (4 iterations per Unity), lerp tank/castle y toward new column-top heights. When sand stops + tank/castle settled + debrisCount === 0 → if castle alive go READY_FOR_INPUT, else SCROLL.
- **SCROLL** — both terrains' `worldX` decrease at `SCROLL_SPEED_PX_PER_SEC * dt`. Tank/castle follow. When active terrain fully off-screen left, regenerate it at `currentLevel+1`, reposition at `+CANVAS_W`, swap `activeTerrainIdx`, go READY_FOR_INPUT.

## Terrain pipeline (Option B in detail)

Five operations in `terrain.js`, all operating on `terrain.pixels`. The `dirty` flag tells the renderer to re-blit pixels → offscreen canvas.

### `generateTerrain(terrain, levelSection, color, randomTable)`

Port of `TerrainLogic.GenerateTerrain`. Eight Bezier sections across the width with control points sampled from `randomTable` (seeded by `levelSection`). Sections at indices 1, 2, 6, 7 are tied to neighbor heights to create the two flat shelves under tank and castle. After computing column heights, fill pixels: top 25% of each column darkened by `LIGHT_FACTOR`, bottom 75% solid color. Below terrain top: alpha = 0. Cache column tops into `heights[]`. Set `dirty = true`, `heightsDirty = false`.

### `explode(terrain, x, y, radius)`

Port of `TerrainLogic.Explode`. Two concentric circles in pixel space:

- Inner radius (`r²`): pixels → orange-red opaque; push to `fireIdx`/`fireTime` with `time = 0.5s`; `fireCount++`.
- Outer radius (`r * 1.2`): darken existing solid pixels proportionally to distance (scorched halo).

Then `heightsDirty = true`, `dirty = true`.

### `tickFire(terrain, dt)`

Port of `TerrainLogic.Tick`. Walk `fireIdx[0..fireCount]`; subtract `dt`; if alive update fade color, else clear pixel alpha. Compact survivors in-place into `[0..count]` — no allocation. Set `dirty = true` if anything changed. `fireCount = count`.

### `dropSand(terrain) → bool`

Port of `TerrainLogic.DropSand`. Four iterations of: per column, per row from bottom up, swap rows where `alpha[i] == 0 && alpha[i+1] == 0xff`. Returns true if any swap. Set `dirty = true` and `heightsDirty = true` if moved.

### `getYForX(terrain, xFrac)` and `checkCollision(terrain, xFrac, yFrac)`

Port of the Unity helpers. `getYForX` uses the `heights[]` cache (recomputed lazily when `heightsDirty`). `checkCollision` is one pixel-alpha lookup.

### Render hook (Option B)

```js
function blitTerrainIfDirty(terrain) {
  if (!terrain.dirty) return;
  terrain.offscreenCtx.putImageData(terrain.imageData, 0, 0);
  terrain.dirty = false;
}

function drawTerrain(ctx, terrain) {
  blitTerrainIfDirty(terrain);
  ctx.drawImage(terrain.offscreen, terrain.worldX - CANVAS_W/2, 0, CANVAS_W, CANVAS_H);
}
```

During READY_FOR_INPUT and FIRING the `putImageData` cost is zero (terrain hasn't changed). During EXPLOSION/DROP_SAND it's once per frame while active. During SCROLL it's zero — just `drawImage` at a moving x.

### Coordinate-system note

Unity's `[tx, ty]` convention uses `tx = (1 - x) * width` (right-to-left, image rotated 90° via `transform.localScale`). The JS port uses conventional `[col, row]` with `col = x * W` and `row = (1 - y) * H` (top-down). Bezier curve math stays identical; we remap coordinates only at the boundary (input → terrain coords, terrain → screen coords).

## Input, aim, fire

Port of `BoardVisual.HandleInput()`. Pointer events on the canvas (per platform convention).

- **Coordinate conversion:** cache `canvasRect` once at init and on resize. `screenToCanvas(clientX, clientY)` writes into module-scope scratch `_pointerCanvas = {x, y}` (no allocation).
- **pointerdown:** store `pointerDownX/Y`, set `pointerDown = true`, `aimVisible = true`. Lock onto first pointer; secondary pointers ignored. Init AudioContext on this first gesture.
- **pointermove (while down):** compute drag vector `dx = pointerDownX - pointerX`, `dy = pointerDownY - pointerY` (pull-back convention).
  - Turret angle: `turretAngleRad = Math.atan2(-dy, -dx)`, clamped so cannon never points into ground.
  - Trajectory preview: integrate from fire-point with velocity `(-dx, -dy) * AIM_POWER_SCALE` and gravity; sample every `PREVIEW_STEP_FRAMES * (1/60)` seconds for `PREVIEW_DOTS` dots; write to `previewDotsX/Y[]`.
  - Aim line: just exposes `pointerDownX/Y` and `pointerX/Y` for the renderer.
- **pointerup:** compute drag vector. If `dy > 0` (drag down — invalid) clamp `dy = 0`. If `magnitude < MIN_DRAG_PX` dismiss aim, no fire. Clamp magnitude to `MAX_DRAG_PX`. Otherwise spawn bullet at tank fire-point with velocity `(-dx, -dy) * AIM_POWER_SCALE`. `shotsThisLevel++`, update HUD text. Clear aim/preview. Play `sfxFire`. Transition → FIRING.
- **pointercancel:** treat as up with no fire.
- **Pointer events outside READY_FOR_INPUT** are ignored.

## Bullet physics, collision, debris

### Bullet integration (physics.js)

Two substeps per frame for tunneling resistance (Unity does `for (k = 0; k < 2; k++)`). Each substep, per live bullet:

```
posX[i] += velX[i] * (dt/2)
posY[i] += velY[i] * (dt/2)
velY[i] += GRAVITY * (dt/2)
```

JS canvas-y is downward; we flip signs once at fire-time so bullet code is "y goes down."

### Collision (in order, each substep, each live bullet)

1. Castle hit? `dist(bullet, castle) < CASTLE_HIT_RADIUS` → mark castle dead, mark bullet for explode.
2. Below floor? `posY > FLOOR_Y` → explode at floor.
3. Terrain pixel hit? `terrain.checkCollision(xFrac, yFrac)` → explode here. Also: if distance to castle within `BULLET_RADIUS_PX` worth of canvas-px, the splash kills castle too.
4. Off-screen sideways? Despawn, no explosion.

On any explode: `terrain.explode(x, y, BULLET_RADIUS_PX)`, despawn bullet, play `sfxExplosion`. If castle was hit, `destroyCastle(gameData)`.

### `destroyCastle(gameData)`

- `currentLevel++`, `currentShots += shotsThisLevel`, `shotsThisLevel = 0`
- Save progress (storage.js, throttled)
- `castle[active].alive = false`
- Seed all `NUM_DEBRIS` chunks at `castle.x, castle.y` with random velocity (`vx ∈ [-2, 2]`, `vy ∈ [-4, -2]` upward), random angular velocity ±[3°, 6°]/frame
- Play `sfxCastle`

### Debris step (physics.js)

Per live debris piece every frame:

- `pos += vel * dt`, `vel.y += DEBRIS_GRAVITY_GENTLE * dt` (until `terrain.fireCount === 0`, then `DEBRIS_GRAVITY_FULL`)
- Cap `vel.y >= -DEBRIS_VEL_TERMINAL` (Unity's `Mathf.Max(.., -2.5f)`)
- Once `terrain.fireCount === 0`, set `debrisCheckColl[i] = 1`
- If colliding with terrain → freeze velocity, start 1s fade timer, then despawn
- If off-screen → despawn

### Tank/castle settle (DROP_SAND)

After each sand-tick, lazy-recompute `terrain.heights[]`, lerp each entity's y toward new column-top y at rate `dt * 2`. When `|y - target| < 0.5px` AND sand stopped AND `debrisCount === 0`, snap to target and exit state.

## Rendering pipeline

### Frame draw order (`render(gameData, balance)`)

1. Sky — `fillRect` covering canvas with `paletteColor * 1.3`.
2. Active terrain A — `drawTerrain(ctx, terrains[active])`.
3. Upcoming terrain B — same (off-screen except during SCROLL).
4. Ground band — `fillRect` of `paletteColor * 0.75` below terrain bottom.
5. Tanks — pre-rendered body + rotating turret, one per terrain.
6. Castles — pre-rendered tier sprite with flag offscreen drawn on top.
7. Bullets — small dark circles, one `arc + fill` per live bullet.
8. Debris chunks — small dark squares with rotation.
9. Aim line + trajectory dots (if `aimVisible`).
10. HUD text — "Shots: N +M" top-left, "Avg: X.XX" top-right, `VERSION` bottom-center.

### Pre-rendered sprites (created once at init)

- `sprites.tankBody` — silhouette body (tracks + hull), drawn into a ~144×72 offscreen, points right.
- `sprites.tankTurret` — turret + cannon offscreen with rotation pivot at center-base; rotated via `translate + rotate + drawImage` per frame.
- `sprites.castle[0..4]` — five tiers matching Unity:
  - Tier 0 (lvls 1–9): flag-on-tiny-block
  - Tier 1 (lvls 10–24): small keep
  - Tier 2 (lvls 25–49): medium keep with battlements
  - Tier 3 (lvls 50–99): tall castle with two towers
  - Tier 4 (lvls 100+): full fantasy castle
- `sprites.flag` — per-castle small offscreen with the level number drawn in white on dark; re-rendered on level-up only.
- `sprites.aimStart`, `sprites.aimEnd`, `sprites.previewDot` — tiny offscreens.

### Per-frame allocation rule

Zero. All sprite offscreens at init; `fillStyle` from pre-built `balance.PALETTE_STRINGS[]`; HUD text cached and only updated when shots change.

### Idle-state economy

When `state === 'READY_FOR_INPUT'` and `!aimVisible`, `terrain.dirty === false` → no `putImageData`. Still calls `requestAnimationFrame` for input responsiveness, but most frames redraw the same scene cheaply.

### Typography

CSS-px equivalents from the platform's 7-step ladder. HUD labels & numbers at **Body 36** to **Body Large 48** matching Unity look. Castle flag number at **Body 36**. `VERSION` at **Caption 21**. Canvas-px values may be larger (typically ~1.5× CSS) to match perceived size on phone-sized iframes.

### Mutation rule

Renderer reads `gameData`, never mutates — with the one exception that `blitTerrainIfDirty` clears `terrain.dirty` after the blit. This exception is the heart of Option B; it's intentional and documented in the code.

## Audio (audio.js)

Procedural WebAudio. AudioContext created on first `pointerdown`. Three SFX matching Unity:

- `sfxFire` — square-wave oscillator sweep 220 → 110 Hz, ~120ms exponential decay.
- `sfxExplosion` — white-noise burst through lowpass filter sweeping 2 kHz → 200 Hz over ~250ms.
- `sfxCastle` — triangle-wave triad arpeggio (C5–E5–G5–C6), ~400ms.

Each <10 lines of WebAudio. `audioCtx.suspend()` on `PlaySDK.onPause`, `resume()` on `onResume`.

## Persistence (storage.js)

Two values: `currentLevel`, `currentShots`.

```js
async function loadProgress()         // PlaySDK.load → localStorage → defaults
function saveProgress(gameData)       // debounced 500ms trailing-edge; writes both PlaySDK + localStorage
```

Called from `destroyCastle()` (the only mutation site).

## PlaySDK integration (main.js)

```js
await PlaySDK.ready();
const saved = await loadProgress();
Object.assign(gameData, saved);

PlaySDK.onPause(() => { cancelAnimationFrame(rafId); if (audioCtx) audioCtx.suspend(); });
PlaySDK.onResume(() => { if (audioCtx) audioCtx.resume(); rafId = requestAnimationFrame(frame); });

function frame(t) {
  if (PlaySDK.isPaused) return;
  const dt = Math.min((t - lastT) / 1000, 1/30);   // spiral-of-death cap
  lastT = t;
  tick(gameData, balance, dt);
  render(gameData, balance);
  rafId = requestAnimationFrame(frame);
}
```

Uncapped FPS counter from raw `t` delta, separate from the capped `dt` used in physics (per platform convention).

## Screenshot mode

```js
if (window.PlaySDK && PlaySDK.screenshotMode) {
  gameData.currentLevel = 9;  // tier-1 castle for visual interest
  gameData.pointerDown = true;
  gameData.aimVisible = true;
  gameData.previewVisible = true;
  // Place pointerDown/pointer to produce a nice arc through the gap; values tuned by trial.
}
```

The platform's screenshot script loads at 1290×2796 and 1242×2688 with `?screenshot=1` and waits 6 seconds before capturing.

## Testing & verification

### Unit tests (Node, no DOM)

For `terrain.js` and `physics.js`:

- `generateTerrain` — deterministic per seed, no NaNs, tank/castle shelf columns flat, `pixels.length === RES*RES*4`.
- `explode` — center pixel alpha = 0xFF orange, outside `r * 1.2` unchanged, `fireCount` increases by ~πr².
- `dropSand` — a single floating pixel falls toward solid ground in O(rows) calls.
- `tickFire` — fire pixels fade to alpha 0 after 0.5s, `fireCount` compacts correctly, no allocation.
- Bullet integration — analytic check on apex height and landing distance within 1%.
- Castle hit-test — bullet near center hits; far away misses.

### Visual verification (Puppeteer)

- Boot at the dev port, screenshot at levels 1, 9, 24, 49, 100; confirm castle silhouette and palette match.
- Inject `pointerdown/up` events, screenshot mid-flight, mid-explosion, post-sand-settle; confirm crater and no rendering artifacts.
- 60fps probe with diagnostic overlay (`work avg / work max / gap max`) during EXPLOSION and DROP_SAND. Target: `work` < 8ms, `gap` < 20ms on desktop Chrome.

### Manual checklist (docs/testing.md)

- First-launch defaults render correctly with no saved state.
- Reload mid-SCROLL resumes at the right level number.
- PlaySDK pause/resume doesn't drop audio context.
- Screenshot mode renders a nice frame at 1290×2796.

## Acceptance criteria

1. Player can fire shots, destroy terrain pixel-by-pixel, hit the castle, and advance through levels endlessly.
2. Castle silhouette upgrades at levels 10, 25, 50, then every 100 — visually distinct tiers.
3. Background + terrain palette cycles smoothly across levels (every 200 levels = one full palette step).
4. HUD shows `Shots:` total + per-level, and `Avg:` total / level to 2 decimals.
5. Progress (`currentLevel`, `currentShots`) survives page reload via PlaySDK.save (with localStorage fallback).
6. Pause/resume from the platform iframe stops audio and the rAF loop, resumes cleanly.
7. Screenshot mode produces a frame with aim line and trajectory dots visible.
8. 60fps sustained on desktop Chrome; no JS allocations during READY_FOR_INPUT or FIRING per frame (verified by Chrome Memory tab).
9. Deploys via `./scripts/deploy-game.sh /Users/nitzanwilnai/Programming/Claude/JSGames/TankFinity` with no errors.

## Out of scope (YAGNI)

- No menu / pause UI (Unity has none; iframe handles pause).
- No game-over / fail state — infinite shots.
- No leaderboard, multiplayer.
- No tank skins, NBucks, shop, daily challenge.
- No accelerometer / device tilt input. Pointer only.
- No music — SFX only.
- No haptic feedback.
- No achievements.
- No localization.
- No accessibility features beyond default contrast.
- No analytics beyond what the platform iframe injects.
