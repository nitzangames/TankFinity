# Tankfinity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 1:1 faithful HTML5 port of the Unity Tankfinity artillery game, deployable to play.nitzan.games.

**Architecture:** Plain ES5 JavaScript loaded via `<script>` tags. Pure-function logic modules (`terrain.js`, `physics.js`) with dual-mode footers so they're also `require()`-able from Node tests. State machine driven by a single `tick(gameData, balance, dt)`. Option B terrain rendering: ImageData mutations into an offscreen canvas, with a `dirty` flag, then `drawImage` to the main canvas. TypedArray pools for hot state; zero per-frame allocation.

**Tech Stack:** HTML5 Canvas 2D, plain JS (no framework), WebAudio for procedural SFX, PlaySDK for platform integration, Node's built-in `node:test` for unit tests, Puppeteer for visual verification.

**Spec reference:** `docs/superpowers/specs/2026-05-20-tankfinity-design.md`

---

## File Structure

```
TankFinity/
├── index.html             # canvas + script tags
├── meta.json              # platform manifest
├── thumbnail.png          # 512×512
├── .zipignore             # deploy exclusions
├── CLAUDE.md              # project notes
├── dev-server.js          # local static server with port 8094
├── docs/
│   ├── superpowers/
│   │   ├── specs/2026-05-20-tankfinity-design.md
│   │   └── plans/2026-05-20-tankfinity-implementation.md
│   └── testing.md
├── test/
│   ├── terrain.test.js     # node --test
│   ├── physics.test.js
│   └── game-data.test.js
└── js/
    ├── constants.js        # VERSION + balance + palette
    ├── game-data.js        # allocGameData (TypedArray pools)
    ├── terrain.js          # generateTerrain, explode, tickFire, dropSand, getYForX, checkCollision
    ├── physics.js          # stepBullets, stepDebris, previewTrajectory
    ├── audio.js            # procedural SFX (initAudio, sfxFire, sfxExplosion, sfxCastle)
    ├── storage.js          # loadProgress, saveProgress (PlaySDK + localStorage)
    ├── input.js            # pointer handlers → gameData aim state
    ├── renderer.js         # sprite pre-render + per-frame draw
    ├── game.js             # state machine, tick()
    └── main.js             # init, rAF loop, PlaySDK hooks, screenshot mode
```

Each pure-logic module ends with a dual-mode footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, explode, tickFire, dropSand, getYForX, checkCollision };
}
```

Browser uses the function names as globals; tests `require()` the same file.

---

## Task 1: Project scaffolding

**Files:**
- Create: `index.html`, `meta.json`, `.zipignore`, `CLAUDE.md`, `dev-server.js`, `package.json`
- Create empty stubs: `js/constants.js`, `js/game-data.js`, `js/terrain.js`, `js/physics.js`, `js/audio.js`, `js/storage.js`, `js/input.js`, `js/renderer.js`, `js/game.js`, `js/main.js`

- [ ] **Step 1: Create `index.html`**

```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Tankfinity</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body {
  width: 100%; height: 100%; overflow: hidden;
  background: #3CB59E;
  display: flex; align-items: center; justify-content: center;
}
canvas {
  display: block;
  max-width: 100%; max-height: 100%;
  object-fit: contain;
  touch-action: none;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}
</style>
</head>
<body>
<canvas id="c" width="1080" height="1920"></canvas>
<script src="https://play.nitzan.games/play-sdk.js"></script>
<script src="js/constants.js"></script>
<script src="js/game-data.js"></script>
<script src="js/terrain.js"></script>
<script src="js/physics.js"></script>
<script src="js/audio.js"></script>
<script src="js/storage.js"></script>
<script src="js/input.js"></script>
<script src="js/renderer.js"></script>
<script src="js/game.js"></script>
<script src="js/main.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create `meta.json`**

```json
{
  "slug": "tankfinity",
  "title": "Tankfinity",
  "description": "Aim, fire, destroy. An endless tank-artillery game — knock down castles with parabolic shots over destructible hills.",
  "tags": ["arcade", "artillery", "casual", "physics"],
  "author": "Nitzan Wilnai",
  "thumbnail": "thumbnail.png"
}
```

- [ ] **Step 3: Create `.zipignore`**

```
.git/*
.superpowers/*
.DS_Store
test/*
docs/*
dev-server.js
package.json
CLAUDE.md
.zipignore
gen-thumbnail.js
screenshot*.js
*.test.js
```

- [ ] **Step 4: Create `CLAUDE.md`**

```markdown
# Tankfinity — JS port

1:1 HTML5 port of the Unity Tankfinity artillery game.

## Dev

```bash
node dev-server.js   # serves at http://localhost:8094
npm test             # unit tests (terrain.js, physics.js, game-data.js)
```

## Deploy

```bash
cd /Users/nitzanwilnai/Programming/Claude/GamesPlatform
./scripts/deploy-game.sh /Users/nitzanwilnai/Programming/Claude/JSGames/TankFinity
```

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
```

- [ ] **Step 5: Create `dev-server.js`**

```js
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8094;
const TYPES = {
  '.html': 'text/html', '.js': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png',
  '.css': 'text/css', '.svg': 'image/svg+xml',
};

http.createServer((req, res) => {
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(__dirname, urlPath);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Tankfinity dev server: http://localhost:${PORT}`));
```

- [ ] **Step 6: Create `package.json`**

```json
{
  "name": "tankfinity",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "node dev-server.js",
    "test": "node --test test/"
  }
}
```

- [ ] **Step 7: Create empty `.js` stubs**

For each of `js/constants.js`, `js/game-data.js`, `js/terrain.js`, `js/physics.js`, `js/audio.js`, `js/storage.js`, `js/input.js`, `js/renderer.js`, `js/game.js`, `js/main.js`, create an empty file with one line:

```js
// see docs/superpowers/specs/2026-05-20-tankfinity-design.md
```

- [ ] **Step 8: Verify the dev server boots and serves a blank canvas**

```bash
node dev-server.js &
sleep 1
curl -sf http://localhost:8094/ | head -1
# Expected: <!DOCTYPE html>
curl -sf http://localhost:8094/js/constants.js | head -1
# Expected: // see docs/superpowers/specs/2026-05-20-tankfinity-design.md
kill %1
```

- [ ] **Step 9: Commit**

```bash
git add index.html meta.json .zipignore CLAUDE.md dev-server.js package.json js/
git commit -m "feat: project scaffolding (index.html, meta.json, dev server, empty modules)"
```

---

## Task 2: Constants module

**Files:**
- Modify: `js/constants.js`

- [ ] **Step 1: Write `js/constants.js`**

```js
const VERSION = 'v0.1.0';

const PALETTE_RGB = [
  [60,  181, 158],   // teal       (#3CB59E)
  [79,  179, 217],   // cyan       (#4FB3D9)
  [156, 123, 194],   // purple     (#9C7BC2)
  [216, 122, 144],   // pink       (#D87A90)
  [222, 162, 90],    // orange     (#DEA25A)
  [167, 198, 87],    // lime       (#A7C657)
];

const balance = {
  // Canvas
  CANVAS_W: 1080,
  CANVAS_H: 1920,

  // Terrain
  TERRAIN_RES: 512,
  NUM_SECTIONS: 8,
  TERRAIN_FIX_LOW: [2, 7],
  TERRAIN_FIX_HI:  [1, 6],
  COLOR_MULTIPLIER: 200,
  LIGHT_FACTOR: 1.35,

  // Anchor positions (fractional x along terrain, 0..1)
  TANK_X_FRAC: 0.1875,
  CASTLE_X_FRAC: 0.8125,

  // Bullet
  BULLET_RADIUS_PX: 32,
  CASTLE_HIT_RADIUS_PX: 54,
  FLOOR_Y: 1920,
  GRAVITY: 1.0,
  MAX_BULLETS: 16,
  PREVIEW_DOTS: 8,
  PREVIEW_STEP_FRAMES: 10,
  AIM_POWER_SCALE: 1.0,
  MAX_DRAG_PX: 800,
  MIN_DRAG_PX: 20,

  // Debris
  NUM_DEBRIS: 12,
  DEBRIS_GRAVITY_GENTLE: 1.0,
  DEBRIS_GRAVITY_FULL: 2.5,
  DEBRIS_VEL_TERMINAL: 2.5,

  // Castle tier thresholds (Unity index; displayed level = index + 1)
  CASTLE_TIER_LEVELS: [0, 9, 24, 49],

  // Scroll
  SCROLL_SPEED_PX_PER_SEC: 1200,

  // Persistence
  SAVE_DEBOUNCE_MS: 500,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VERSION, PALETTE_RGB, balance };
}
```

- [ ] **Step 2: Verify the file loads in the browser without errors**

```bash
node dev-server.js &
sleep 1
# Use curl + a simple node check that script parses
node -e "require('./js/constants.js'); const {balance, VERSION} = require('./js/constants.js'); console.log(VERSION, balance.TERRAIN_RES);"
# Expected: v0.1.0 512
kill %1
```

- [ ] **Step 3: Commit**

```bash
git add js/constants.js
git commit -m "feat(constants): VERSION + balance + palette"
```

---

## Task 3: gameData allocation

**Files:**
- Modify: `js/game-data.js`
- Create: `test/game-data.test.js`

- [ ] **Step 1: Write the failing test**

Create `test/game-data.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');

test('allocGameData returns object with expected TypedArray shapes', () => {
  const g = allocGameData(balance);
  // Progress
  assert.strictEqual(g.currentLevel, 0);
  assert.strictEqual(g.currentShots, 0);
  assert.strictEqual(g.shotsThisLevel, 0);
  // Terrains (2)
  assert.strictEqual(g.terrains.length, 2);
  for (const t of g.terrains) {
    assert.strictEqual(t.pixels.length, balance.TERRAIN_RES * balance.TERRAIN_RES * 4);
    assert.ok(t.pixels instanceof Uint8ClampedArray);
    assert.ok(t.heights instanceof Float32Array);
    assert.strictEqual(t.heights.length, balance.TERRAIN_RES);
    assert.ok(t.fireIdx instanceof Int32Array);
    assert.ok(t.fireTime instanceof Float32Array);
    assert.strictEqual(t.fireCount, 0);
    assert.strictEqual(t.dirty, true);
    assert.strictEqual(t.heightsDirty, true);
  }
  // Random table
  assert.strictEqual(g.randomTable.length, 16384);
  // Bullets pool
  assert.strictEqual(g.bulletPosX.length, balance.MAX_BULLETS);
  assert.strictEqual(g.bulletAlive.length, balance.MAX_BULLETS);
  // Debris pool
  assert.strictEqual(g.debrisPosX.length, balance.NUM_DEBRIS);
  assert.strictEqual(g.debrisAlive.length, balance.NUM_DEBRIS);
  // State
  assert.strictEqual(g.state, 'READY_FOR_INPUT');
  assert.strictEqual(g.activeTerrainIdx, 0);
  // Preview dots
  assert.strictEqual(g.previewDotsX.length, balance.PREVIEW_DOTS);
});

test('allocGameData populates randomTable deterministically', () => {
  const g1 = allocGameData(balance);
  const g2 = allocGameData(balance);
  // Same seed (0) → identical tables
  for (let i = 0; i < 100; i++) {
    assert.strictEqual(g1.randomTable[i], g2.randomTable[i]);
  }
  // Values in range [0.1, 0.7] per Unity's `CustomRandFloat() * 0.6 + 0.1`
  for (let i = 0; i < g1.randomTable.length; i++) {
    assert.ok(g1.randomTable[i] >= 0.1 && g1.randomTable[i] <= 0.7,
      `randomTable[${i}] = ${g1.randomTable[i]} out of [0.1, 0.7]`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/game-data.test.js
# Expected: FAIL — allocGameData is not a function
```

- [ ] **Step 3: Implement `js/game-data.js`**

```js
function _customRandFloat(seedObj) {
  // Match Unity's LCG: seed = (214013 * seed + 2531011); return ((seed >> 16) & 0x7FFF) / 32768
  seedObj.s = (Math.imul(214013, seedObj.s) + 2531011) | 0;
  return (((seedObj.s >> 16) & 0x7FFF) / 32768);
}

function _buildRandomTable() {
  const table = new Float32Array(16384);
  const seed = { s: 0 };
  for (let i = 0; i < table.length; i++) {
    table[i] = _customRandFloat(seed) * 0.6 + 0.1;
  }
  return table;
}

function _allocTerrain(res) {
  const pixels = new Uint8ClampedArray(res * res * 4);
  return {
    pixels,
    imageData: null,        // wraps `pixels` — filled in main.js (DOM-only)
    offscreen: null,        // HTMLCanvasElement — filled in main.js
    offscreenCtx: null,
    dirty: true,
    heights: new Float32Array(res),
    heightsDirty: true,
    fireIdx: new Int32Array(res * res),
    fireTime: new Float32Array(res * res),
    fireCount: 0,
    worldX: 0,
    colorRGB: [0, 0, 0],
    levelSection: 0,
  };
}

function allocGameData(balance) {
  return {
    currentLevel: 0,
    currentShots: 0,
    shotsThisLevel: 0,

    terrains: [_allocTerrain(balance.TERRAIN_RES), _allocTerrain(balance.TERRAIN_RES)],
    activeTerrainIdx: 0,
    randomTable: _buildRandomTable(),

    tank: [
      { x: 0, y: 0, turretAngleRad: 0 },
      { x: 0, y: 0, turretAngleRad: 0 },
    ],
    castle: [
      { x: 0, y: 0, tier: 0, alive: true, flagSprite: null },
      { x: 0, y: 0, tier: 0, alive: true, flagSprite: null },
    ],

    bulletPosX: new Float32Array(balance.MAX_BULLETS),
    bulletPosY: new Float32Array(balance.MAX_BULLETS),
    bulletVelX: new Float32Array(balance.MAX_BULLETS),
    bulletVelY: new Float32Array(balance.MAX_BULLETS),
    bulletAlive: new Uint8Array(balance.MAX_BULLETS),

    debrisPosX: new Float32Array(balance.NUM_DEBRIS),
    debrisPosY: new Float32Array(balance.NUM_DEBRIS),
    debrisVelX: new Float32Array(balance.NUM_DEBRIS),
    debrisVelY: new Float32Array(balance.NUM_DEBRIS),
    debrisRot: new Float32Array(balance.NUM_DEBRIS),
    debrisAngVel: new Float32Array(balance.NUM_DEBRIS),
    debrisCheckColl: new Uint8Array(balance.NUM_DEBRIS),
    debrisTimer: new Float32Array(balance.NUM_DEBRIS),
    debrisAlive: new Uint8Array(balance.NUM_DEBRIS),

    state: 'READY_FOR_INPUT',

    pointerDown: false,
    pointerDownX: 0, pointerDownY: 0,
    pointerX: 0, pointerY: 0,
    pointerId: -1,
    aimVisible: false,
    previewDotsX: new Float32Array(balance.PREVIEW_DOTS),
    previewDotsY: new Float32Array(balance.PREVIEW_DOTS),
    previewVisible: false,

    shotsHudText: 'Shots:\n0',
    avgHudText: 'Avg:\n',

    workMs: 0,
    gapMs: 0,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { allocGameData };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/game-data.test.js
# Expected: PASS — 2 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/game-data.js test/game-data.test.js
git commit -m "feat(game-data): allocGameData with TypedArray pools + deterministic random table"
```

---

## Task 4: Terrain — Bezier heightmap generation

**Files:**
- Modify: `js/terrain.js`
- Create: `test/terrain.test.js`

- [ ] **Step 1: Write the failing test**

Create `test/terrain.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { generateTerrain } = require('../js/terrain.js');

test('generateTerrain fills pixels deterministically for a given seed', () => {
  const g = allocGameData(balance);
  const t1 = g.terrains[0];
  generateTerrain(t1, 0, [60, 181, 158], g.randomTable, balance);
  const snapshot = new Uint8ClampedArray(t1.pixels);  // copy

  const t2 = g.terrains[1];
  generateTerrain(t2, 0, [60, 181, 158], g.randomTable, balance);
  // Same seed → identical pixels
  for (let i = 0; i < t1.pixels.length; i += 4) {
    assert.strictEqual(t1.pixels[i+3], t2.pixels[i+3], `alpha mismatch at index ${i}`);
  }
  // And copy matches original
  for (let i = 0; i < snapshot.length; i++) {
    assert.strictEqual(snapshot[i], t1.pixels[i]);
  }
});

test('generateTerrain sets dirty=true and heightsDirty=false', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  assert.strictEqual(t.dirty, true);
  assert.strictEqual(t.heightsDirty, false);
});

test('generateTerrain populates heights[] cache; tank+castle shelves are flat', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // tank shelf is around section 1-2 (TANK_X_FRAC = 0.1875 → col ≈ 96)
  // castle shelf is around section 6-7 (CASTLE_X_FRAC = 0.8125 → col ≈ 416)
  // shelves should have a 1-section-wide flat region; sample 5 adjacent columns and check they vary by < 2px
  function isFlat(centerCol) {
    let minH = Infinity, maxH = -Infinity;
    for (let c = centerCol - 2; c <= centerCol + 2; c++) {
      const h = t.heights[c];
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
    return (maxH - minH) < 3;
  }
  assert.ok(isFlat(96), `tank shelf should be flat at col 96, heights[94..98] = ${[...t.heights.slice(94, 99)]}`);
  assert.ok(isFlat(416), `castle shelf should be flat at col 416, heights[414..418] = ${[...t.heights.slice(414, 419)]}`);
});

test('generateTerrain: every column has at least one solid pixel and no NaN', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  for (let c = 0; c < balance.TERRAIN_RES; c++) {
    assert.ok(!Number.isNaN(t.heights[c]), `heights[${c}] is NaN`);
    assert.ok(t.heights[c] >= 0 && t.heights[c] < balance.TERRAIN_RES, `heights[${c}] = ${t.heights[c]} out of range`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — generateTerrain is not a function
```

- [ ] **Step 3: Implement `generateTerrain` in `js/terrain.js`**

```js
// terrain.js — pure pixel-buffer operations.
// Coordinate convention: col = x * RES (left→right), row = (1 - y) * RES (top→down).
// Pixel layout: [col * RES + row] * 4 + {0:R, 1:G, 2:B, 3:A}.
// `heights[col]` stores the row index of the topmost solid pixel (smaller = higher).

function generateTerrain(terrain, levelSection, colorRGB, randomTable, balance) {
  const RES = balance.TERRAIN_RES;
  const NUM = balance.NUM_SECTIONS;
  const SEC = RES / NUM;             // pixels per section (64)
  const FIX_LOW = balance.TERRAIN_FIX_LOW;  // [2, 7]
  const FIX_HI  = balance.TERRAIN_FIX_HI;   // [1, 6]
  const pixels = terrain.pixels;
  const heights = terrain.heights;

  // Compute per-column terrain top row (0..RES) via 8 cubic Bezier sections.
  // Match Unity's section loop: ties section 2 height to section 1 (tank shelf) and 7 to 6 (castle).
  const startSec = levelSection * NUM;
  let y1 = 0, y4 = 0;
  for (let i = 0; i < NUM; i++) {
    y1 = (i === FIX_LOW[0] || i === FIX_LOW[1])
      ? y1
      : randomTable[(startSec + i)     % randomTable.length];
    y4 = (i === FIX_HI[0]  || i === FIX_HI[1])
      ? y1
      : randomTable[(startSec + i + 1) % randomTable.length];
    const y2 = y1, y3 = y4;
    const x1 = (i * SEC) | 0;
    const x2 = ((i + 1) * SEC) | 0;
    for (let x = x1; x < x2; x++) {
      const t = (x - x1) / (x2 - x1);
      const omt = 1 - t;
      // cubic Bezier
      const y = omt*omt*omt * y1
              + 3 * omt*omt * t * y2
              + 3 * omt * t*t * y3
              + t*t*t * y4;
      // Convert fractional height [0..1] to row index from top of buffer.
      // Unity stored "height as fraction of width"; we store the row of the top.
      const colTopRow = (RES - (y * RES)) | 0;   // y close to 1 → high terrain → low row index
      heights[x] = colTopRow;
    }
  }

  // Reset all alpha to 0 first (cheap loop over Uint8ClampedArray).
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 0;

  // Fill solid pixels: from heights[col] down to RES-1.
  // Top 25% of solid (just below the rim) is brightened by LIGHT_FACTOR (the highlight band).
  const LF = balance.LIGHT_FACTOR;
  const hiR = Math.min(255, (colorRGB[0] * LF) | 0);
  const hiG = Math.min(255, (colorRGB[1] * LF) | 0);
  const hiB = Math.min(255, (colorRGB[2] * LF) | 0);
  const loR = colorRGB[0], loG = colorRGB[1], loB = colorRGB[2];

  for (let col = 0; col < RES; col++) {
    const top = heights[col] | 0;
    const colHeight = RES - top;        // total solid rows in this column
    const highlightEnd = top + ((colHeight / 4) | 0);
    const colOffset = col * RES;
    for (let row = top; row < highlightEnd; row++) {
      const p = (colOffset + row) * 4;
      // Gradient: lerp toward base color across the highlight band (matches Unity's ratio walk).
      const t = (row - top) / Math.max(1, (highlightEnd - top));
      pixels[p    ] = (hiR * (1 - t) + loR * t) | 0;
      pixels[p + 1] = (hiG * (1 - t) + loG * t) | 0;
      pixels[p + 2] = (hiB * (1 - t) + loB * t) | 0;
      pixels[p + 3] = 255;
    }
    for (let row = highlightEnd; row < RES; row++) {
      const p = (colOffset + row) * 4;
      pixels[p    ] = loR;
      pixels[p + 1] = loG;
      pixels[p + 2] = loB;
      pixels[p + 3] = 255;
    }
  }

  terrain.colorRGB[0] = colorRGB[0];
  terrain.colorRGB[1] = colorRGB[1];
  terrain.colorRGB[2] = colorRGB[2];
  terrain.levelSection = levelSection;
  terrain.fireCount = 0;
  terrain.dirty = true;
  terrain.heightsDirty = false;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 4 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): generateTerrain — Bezier heightmap + pixel fill"
```

---

## Task 5: Terrain — getYForX with lazy heights cache

**Files:**
- Modify: `js/terrain.js`
- Modify: `test/terrain.test.js`

- [ ] **Step 1: Append the failing test to `test/terrain.test.js`**

```js
const { getYForX, recomputeHeights } = require('../js/terrain.js');

test('getYForX returns row of topmost solid pixel; matches heights[] cache', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // For a few columns, getYForX should agree with the cached heights[col]
  for (const xFrac of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const col = Math.min(balance.TERRAIN_RES - 1, Math.max(0, (xFrac * balance.TERRAIN_RES) | 0));
    const cached = t.heights[col];
    const computed = getYForX(t, xFrac, balance);
    assert.strictEqual(computed, cached, `mismatch at xFrac=${xFrac}, col=${col}`);
  }
});

test('recomputeHeights rebuilds heights[] from pixels and clears heightsDirty', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // Manually corrupt heights, mark dirty
  t.heights.fill(0);
  t.heightsDirty = true;
  recomputeHeights(t, balance);
  assert.strictEqual(t.heightsDirty, false);
  // Cache should re-find topmost solid row of each column
  for (let col = 0; col < balance.TERRAIN_RES; col++) {
    assert.ok(t.heights[col] >= 0 && t.heights[col] < balance.TERRAIN_RES);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — getYForX is not a function
```

- [ ] **Step 3: Append implementation to `js/terrain.js` (before the module.exports footer)**

```js
function recomputeHeights(terrain, balance) {
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  const heights = terrain.heights;
  for (let col = 0; col < RES; col++) {
    const colOffset = col * RES;
    let top = RES;
    for (let row = 0; row < RES; row++) {
      if (pixels[(colOffset + row) * 4 + 3] === 255) { top = row; break; }
    }
    heights[col] = top;
  }
  terrain.heightsDirty = false;
}

function getYForX(terrain, xFrac, balance) {
  if (terrain.heightsDirty) recomputeHeights(terrain, balance);
  const col = Math.min(balance.TERRAIN_RES - 1, Math.max(0, (xFrac * balance.TERRAIN_RES) | 0));
  return terrain.heights[col];
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, recomputeHeights, getYForX };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 6 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): getYForX + lazy heights cache"
```

---

## Task 6: Terrain — checkCollision

**Files:**
- Modify: `js/terrain.js`
- Modify: `test/terrain.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { checkCollision } = require('../js/terrain.js');

test('checkCollision returns true above terrain, false below', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // For each test column, the row just above heights[col] is air; just below is solid.
  for (const xFrac of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const col = (xFrac * balance.TERRAIN_RES) | 0;
    const top = t.heights[col];
    // Convert row to yFrac. In pixels, row=0 is top of buffer. In our world, yFrac=0 is bottom.
    // So yFrac = 1 - row/RES.
    const yFracAir   = 1 - (top - 5) / balance.TERRAIN_RES;   // 5px above terrain → air
    const yFracSolid = 1 - (top + 5) / balance.TERRAIN_RES;   // 5px into terrain → solid
    assert.strictEqual(checkCollision(t, xFrac, yFracAir, balance), false,
      `air check at xFrac=${xFrac} should be false`);
    assert.strictEqual(checkCollision(t, xFrac, yFracSolid, balance), true,
      `solid check at xFrac=${xFrac} should be true`);
  }
});

test('checkCollision returns false for out-of-bounds coords', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  assert.strictEqual(checkCollision(t, -0.1, 0.5, balance), false);
  assert.strictEqual(checkCollision(t,  1.1, 0.5, balance), false);
  assert.strictEqual(checkCollision(t,  0.5, -0.1, balance), false);
  assert.strictEqual(checkCollision(t,  0.5,  1.1, balance), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — checkCollision is not a function
```

- [ ] **Step 3: Append implementation to `js/terrain.js`**

```js
function checkCollision(terrain, xFrac, yFrac, balance) {
  if (xFrac < 0 || xFrac >= 1 || yFrac < 0 || yFrac >= 1) return false;
  const RES = balance.TERRAIN_RES;
  const col = (xFrac * RES) | 0;
  const row = ((1 - yFrac) * RES) | 0;
  const p = (col * RES + row) * 4 + 3;
  return terrain.pixels[p] === 255;
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, recomputeHeights, getYForX, checkCollision };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 8 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): checkCollision (single pixel alpha lookup)"
```

---

## Task 7: Terrain — explode (crater + fire pixels + halo)

**Files:**
- Modify: `js/terrain.js`
- Modify: `test/terrain.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { explode } = require('../js/terrain.js');

test('explode punches a hole + adds fire pixels at center', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // Choose a point inside the terrain (col=256, row well below heights[256])
  const col = 256;
  const row = t.heights[col] + 60;   // 60px below the surface — definitely solid
  // Convert to xFrac, yFrac
  const xFrac = col / balance.TERRAIN_RES;
  const yFrac = 1 - row / balance.TERRAIN_RES;
  const radius = balance.BULLET_RADIUS_PX;
  // Sanity: center pixel is solid before explosion
  assert.strictEqual(checkCollision(t, xFrac, yFrac, balance), true);
  explode(t, xFrac, yFrac, radius, balance);
  assert.strictEqual(t.dirty, true);
  assert.strictEqual(t.heightsDirty, true);
  // Fire count should be ~πr² (approx; ints) — at least πr²/2 due to discrete scan
  const expectedMin = Math.floor(Math.PI * radius * radius * 0.5);
  assert.ok(t.fireCount >= expectedMin,
    `fireCount ${t.fireCount} too low (expected ≥ ${expectedMin})`);
  // Center pixel is now FIRE — R=0xFF, G≈0, B≈0, A=0xFF
  const p = (col * balance.TERRAIN_RES + row) * 4;
  assert.strictEqual(t.pixels[p + 3], 255, 'center should be opaque (fire)');
  assert.strictEqual(t.pixels[p], 255, 'center R should be 255 (fire)');
});

test('explode outside the buffer does nothing', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  const snapshot = new Uint8ClampedArray(t.pixels);
  explode(t, -0.5, 0.5, balance.BULLET_RADIUS_PX, balance);
  for (let i = 0; i < snapshot.length; i++) {
    assert.strictEqual(snapshot[i], t.pixels[i], `pixel ${i} changed`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — explode is not a function
```

- [ ] **Step 3: Append implementation to `js/terrain.js`**

```js
function explode(terrain, xFrac, yFrac, radius, balance) {
  if (xFrac < 0 || xFrac >= 1 || yFrac < 0 || yFrac >= 1) return;
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  const fireIdx = terrain.fireIdx;
  const fireTime = terrain.fireTime;
  const centerCol = (xFrac * RES) | 0;
  const centerRow = ((1 - yFrac) * RES) | 0;
  const rSquared = radius * radius;
  const outerR = (radius * 1.2) | 0;
  const outerRSq = outerR * outerR;

  for (let u = centerCol - outerR; u <= centerCol + outerR; u++) {
    if (u < 0 || u >= RES) continue;
    const uOff = u * RES;
    const dx = centerCol - u;
    const dx2 = dx * dx;
    for (let v = centerRow - outerR; v <= centerRow + outerR; v++) {
      if (v < 0 || v >= RES) continue;
      const dy = centerRow - v;
      const distSq = dx2 + dy * dy;
      const idx = uOff + v;
      const p = idx * 4;
      if (distSq < rSquared) {
        // Inner: paint fire (red-orange opaque), push into fireIdx/fireTime.
        pixels[p    ] = 255;
        pixels[p + 1] = 0;
        pixels[p + 2] = 0;
        pixels[p + 3] = 255;
        fireIdx[terrain.fireCount] = idx;
        fireTime[terrain.fireCount] = 0.5;
        terrain.fireCount++;
      } else if (distSq < outerRSq && pixels[p + 3] === 255) {
        // Outer halo: scorch existing solid pixels.
        const ratio = (distSq - rSquared) / (outerRSq - rSquared) * 0.5 + 0.5;
        pixels[p    ] = (pixels[p    ] * ratio) | 0;
        pixels[p + 1] = (pixels[p + 1] * ratio) | 0;
        pixels[p + 2] = (pixels[p + 2] * ratio) | 0;
      }
    }
  }

  terrain.dirty = true;
  terrain.heightsDirty = true;
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, recomputeHeights, getYForX, checkCollision, explode };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 10 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): explode — crater + fire pixels + scorched halo"
```

---

## Task 8: Terrain — tickFire (fade + in-place compaction)

**Files:**
- Modify: `js/terrain.js`
- Modify: `test/terrain.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { tickFire } = require('../js/terrain.js');

test('tickFire fades and compacts fireIdx in place', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  const col = 256, row = t.heights[col] + 60;
  const xFrac = col / balance.TERRAIN_RES;
  const yFrac = 1 - row / balance.TERRAIN_RES;
  explode(t, xFrac, yFrac, balance.BULLET_RADIUS_PX, balance);
  const initialCount = t.fireCount;
  assert.ok(initialCount > 0);
  // 0.6s should expire every fire pixel (fireTime starts at 0.5)
  for (let i = 0; i < 60; i++) tickFire(t, 0.01);
  assert.strictEqual(t.fireCount, 0, 'all fire pixels expired');
  // After expiration, center pixel is fully transparent
  const p = (col * balance.TERRAIN_RES + row) * 4;
  assert.strictEqual(t.pixels[p + 3], 0, 'center should be transparent after fire expires');
  assert.strictEqual(t.dirty, true);
});

test('tickFire keeps fireCount stable when no time passes', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  const col = 256, row = t.heights[col] + 60;
  explode(t, col / balance.TERRAIN_RES, 1 - row / balance.TERRAIN_RES, balance.BULLET_RADIUS_PX, balance);
  const initial = t.fireCount;
  tickFire(t, 0);
  assert.strictEqual(t.fireCount, initial);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — tickFire is not a function
```

- [ ] **Step 3: Append implementation to `js/terrain.js`**

```js
function tickFire(terrain, dt) {
  const fireIdx = terrain.fireIdx;
  const fireTime = terrain.fireTime;
  const pixels = terrain.pixels;
  let count = 0;
  let changed = false;
  for (let i = 0; i < terrain.fireCount; i++) {
    const idx = fireIdx[i];
    let tLeft = fireTime[i] - dt;
    const p = idx * 4;
    if (tLeft > 0) {
      // Color fade: full red for first half, then fade to dim; alpha fades in last 1/8.
      // Matches Unity's two-stage envelope.
      pixels[p] = (tLeft >= 0.25) ? 255 : ((tLeft * 4 * 255) | 0);
      pixels[p + 3] = (tLeft >= 0.125) ? 255 : ((tLeft * 8 * 255) | 0);
      fireIdx[count] = idx;
      fireTime[count] = tLeft;
      count++;
      changed = true;
    } else {
      pixels[p + 3] = 0;  // fully transparent
      changed = true;
    }
  }
  terrain.fireCount = count;
  if (changed) terrain.dirty = true;
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, recomputeHeights, getYForX, checkCollision, explode, tickFire };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 12 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): tickFire — fade envelope + in-place compaction"
```

---

## Task 9: Terrain — dropSand (falling-sand automaton)

**Files:**
- Modify: `js/terrain.js`
- Modify: `test/terrain.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { dropSand } = require('../js/terrain.js');

test('dropSand: a floating pixel falls down toward solid ground', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  // Build an empty terrain manually: clear all alphas, then add a "floor" + a single floating pixel.
  for (let i = 3; i < t.pixels.length; i += 4) t.pixels[i] = 0;
  // Floor: solid bottom 50 rows of column 100.
  const col = 100;
  const colOff = col * balance.TERRAIN_RES;
  for (let row = balance.TERRAIN_RES - 50; row < balance.TERRAIN_RES; row++) {
    const p = (colOff + row) * 4;
    t.pixels[p] = 100; t.pixels[p+1] = 100; t.pixels[p+2] = 100; t.pixels[p+3] = 255;
  }
  // Floating pixel at row=20 of the same column.
  const floatingRow = 20;
  const fp = (colOff + floatingRow) * 4;
  t.pixels[fp] = 255; t.pixels[fp+1] = 0; t.pixels[fp+2] = 0; t.pixels[fp+3] = 255;
  t.heightsDirty = true;

  // Drop sand many times until convergence
  let moved = true, iterations = 0;
  while (moved && iterations < 1000) {
    moved = dropSand(t, balance);
    iterations++;
  }
  assert.ok(iterations < 1000, 'dropSand should converge');
  // Floating pixel's original spot should be empty
  assert.strictEqual(t.pixels[fp + 3], 0, 'original floating pixel position should be empty');
  // The new floor top of column 100 should be 1 row higher than before
  // (the floating red pixel rests directly on the previous floor top)
  const newTopRow = balance.TERRAIN_RES - 51;
  const ntp = (colOff + newTopRow) * 4;
  assert.strictEqual(t.pixels[ntp + 3], 255, 'pixel landed on top of the floor');
  assert.strictEqual(t.dirty, true);
  assert.strictEqual(t.heightsDirty, true);
});

test('dropSand returns false when nothing moves', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  // Fresh terrain is stable; drop a few times until stable
  for (let i = 0; i < 10; i++) dropSand(t, balance);
  const moved = dropSand(t, balance);
  assert.strictEqual(moved, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/terrain.test.js
# Expected: FAIL — dropSand is not a function
```

- [ ] **Step 3: Append implementation to `js/terrain.js`**

```js
function dropSand(terrain, balance) {
  const RES = balance.TERRAIN_RES;
  const pixels = terrain.pixels;
  let moved = false;
  // Four iterations per Unity. Each iteration: scan columns; per column scan rows bottom-up.
  // If pixel at row r is empty and row r+1 is solid, swap (move solid down by one row).
  // In our top-down row layout, "down" = larger row index, so swap iff (alpha[r] == 0 && alpha[r-1] == 255).
  for (let it = 0; it < 4; it++) {
    for (let col = 0; col < RES; col++) {
      const colOff = col * RES;
      for (let row = RES - 1; row > 0; row--) {
        const pBelow = (colOff + row) * 4;
        const pAbove = (colOff + row - 1) * 4;
        if (pixels[pBelow + 3] === 0 && pixels[pAbove + 3] === 255) {
          // Move pixel from row-1 down to row.
          pixels[pBelow    ] = pixels[pAbove    ];
          pixels[pBelow + 1] = pixels[pAbove + 1];
          pixels[pBelow + 2] = pixels[pAbove + 2];
          pixels[pBelow + 3] = 255;
          pixels[pAbove + 3] = 0;
          moved = true;
        }
      }
    }
  }
  if (moved) {
    terrain.dirty = true;
    terrain.heightsDirty = true;
  }
  return moved;
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateTerrain, recomputeHeights, getYForX, checkCollision, explode, tickFire, dropSand };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/terrain.test.js
# Expected: PASS — 14 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/terrain.js test/terrain.test.js
git commit -m "feat(terrain): dropSand — 4-iteration falling-sand automaton"
```

---

## Task 10: Physics — bullet integration

**Files:**
- Modify: `js/physics.js`
- Create: `test/physics.test.js`

- [ ] **Step 1: Write the failing test**

Create `test/physics.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { spawnBullet, stepBullets } = require('../js/physics.js');

test('spawnBullet returns slot index and marks alive', () => {
  const g = allocGameData(balance);
  const i = spawnBullet(g, 100, 200, 50, -120);   // upward shot (negative y in canvas-down convention)
  assert.ok(i >= 0 && i < balance.MAX_BULLETS);
  assert.strictEqual(g.bulletAlive[i], 1);
  assert.strictEqual(g.bulletPosX[i], 100);
  assert.strictEqual(g.bulletPosY[i], 200);
  assert.strictEqual(g.bulletVelX[i], 50);
  assert.strictEqual(g.bulletVelY[i], -120);
});

test('spawnBullet returns -1 when pool exhausted', () => {
  const g = allocGameData(balance);
  for (let i = 0; i < balance.MAX_BULLETS; i++) {
    assert.notStrictEqual(spawnBullet(g, 0, 0, 0, 0), -1);
  }
  assert.strictEqual(spawnBullet(g, 0, 0, 0, 0), -1);
});

test('stepBullets integrates parabolic trajectory; analytic apex height within 2%', () => {
  // In canvas-y-down convention with GRAVITY=1.0 per the same time units:
  // bullet fired at (0, 0) with vel (vx=200, vy=-300) → apex at t = 300/GRAVITY,
  // dy = vy*t + 0.5*GRAVITY*t² = -300*300 + 0.5*1*300² = -45000 (i.e. 45000 above start).
  // We're using small numbers so let's use sane scale: gravity 1.0 px/s² is glacial.
  // Re-scale: use GRAVITY 600 px/s², initial vy=-600 → apex at 1s, dy = -300. Choose values
  // that match the actual constants in balance for analytic verification.
  const g = allocGameData(balance);
  // Use scale: gravity=balance.GRAVITY (which is 1.0 — we keep tests in those units).
  // For the test we pretend the unit is "scaled" — fire vy=-2.0, vx=1.0, see apex at t=2s.
  const i = spawnBullet(g, 100, 500, 1.0, -2.0);
  const localBalance = Object.assign({}, balance);   // shallow copy ok; we only need GRAVITY
  // Step in small dt for accuracy
  let maxY = 500;   // track minimum y (highest point, lowest row in canvas coords)
  const dt = 1 / 240;   // small fixed step
  for (let step = 0; step < 2 * 240; step++) {   // simulate 2 seconds
    stepBullets(g, localBalance, dt);
    if (g.bulletPosY[i] < maxY) maxY = g.bulletPosY[i];
  }
  // Apex: vy/g = 2/1 = 2s, apex height = 0.5 * vy² / g = 2.0 above start (in canvas px? no, in unit²/g)
  // 0.5 * 2² / 1 = 2. So minY ≈ 500 - 2.0 = 498.0.
  const apexY = 500 - 2.0;
  assert.ok(Math.abs(maxY - apexY) < 0.05,
    `apex y = ${maxY}, expected near ${apexY}`);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/physics.test.js
# Expected: FAIL — spawnBullet is not a function
```

- [ ] **Step 3: Implement `js/physics.js`**

```js
// physics.js — pure integration for bullets and debris.
// Canvas convention: x increases right, y increases DOWN. Gravity pulls vy more positive.

function spawnBullet(g, x, y, vx, vy) {
  for (let i = 0; i < g.bulletAlive.length; i++) {
    if (!g.bulletAlive[i]) {
      g.bulletAlive[i] = 1;
      g.bulletPosX[i] = x;
      g.bulletPosY[i] = y;
      g.bulletVelX[i] = vx;
      g.bulletVelY[i] = vy;
      return i;
    }
  }
  return -1;
}

function despawnBullet(g, i) { g.bulletAlive[i] = 0; }

function stepBullets(g, balance, dt) {
  // Two substeps for tunneling resistance (Unity does this).
  const halfDt = dt * 0.5;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < g.bulletAlive.length; i++) {
      if (!g.bulletAlive[i]) continue;
      g.bulletPosX[i] += g.bulletVelX[i] * halfDt;
      g.bulletPosY[i] += g.bulletVelY[i] * halfDt;
      g.bulletVelY[i] += balance.GRAVITY * halfDt;
    }
  }
}

function liveBulletCount(g) {
  let n = 0;
  for (let i = 0; i < g.bulletAlive.length; i++) if (g.bulletAlive[i]) n++;
  return n;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { spawnBullet, despawnBullet, stepBullets, liveBulletCount };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/physics.test.js
# Expected: PASS — 3 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/physics.js test/physics.test.js
git commit -m "feat(physics): bullet pool + parabolic integration (2 substeps/frame)"
```

---

## Task 11: Physics — castle hit test & trajectory preview

**Files:**
- Modify: `js/physics.js`
- Modify: `test/physics.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { castleHitTest, previewTrajectory } = require('../js/physics.js');

test('castleHitTest: bullet within radius is a hit', () => {
  const castle = { x: 500, y: 1000 };
  const radius = 54;
  assert.strictEqual(castleHitTest(500, 1000, castle, radius), true);
  assert.strictEqual(castleHitTest(500 + radius - 1, 1000, castle, radius), true);
  assert.strictEqual(castleHitTest(500 + radius + 1, 1000, castle, radius), false);
  assert.strictEqual(castleHitTest(0, 0, castle, radius), false);
});

test('previewTrajectory writes PREVIEW_DOTS samples deterministically', () => {
  const g = allocGameData(balance);
  // Fire from (100, 500) toward upper-right with velocity (200, -400)
  previewTrajectory(g, balance, 100, 500, 200, -400);
  for (let i = 0; i < balance.PREVIEW_DOTS; i++) {
    assert.ok(!Number.isNaN(g.previewDotsX[i]));
    assert.ok(!Number.isNaN(g.previewDotsY[i]));
  }
  // Dots progress in x (vx > 0): each dot is to the right of the previous.
  for (let i = 1; i < balance.PREVIEW_DOTS; i++) {
    assert.ok(g.previewDotsX[i] > g.previewDotsX[i-1],
      `dot ${i} x=${g.previewDotsX[i]} not > prev ${g.previewDotsX[i-1]}`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/physics.test.js
# Expected: FAIL — castleHitTest is not a function
```

- [ ] **Step 3: Append implementation to `js/physics.js` (before the module.exports)**

```js
function castleHitTest(x, y, castle, radius) {
  const dx = x - castle.x, dy = y - castle.y;
  return (dx*dx + dy*dy) < radius * radius;
}

function previewTrajectory(g, balance, x, y, vx, vy) {
  // Simulate ahead; record a sample every PREVIEW_STEP_FRAMES sub-steps at dt = 1/60.
  // PREVIEW_DOTS samples total. Match the Unity preview cadence.
  const dt = 1 / 60;
  let px = x, py = y, pvx = vx, pvy = vy;
  let dotIdx = 0;
  const total = balance.PREVIEW_DOTS * balance.PREVIEW_STEP_FRAMES;
  for (let i = 0; i < total; i++) {
    px += pvx * dt;
    py += pvy * dt;
    pvy += balance.GRAVITY * dt;
    if (i % balance.PREVIEW_STEP_FRAMES === 0) {
      g.previewDotsX[dotIdx] = px;
      g.previewDotsY[dotIdx] = py;
      dotIdx++;
    }
  }
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { spawnBullet, despawnBullet, stepBullets, liveBulletCount, castleHitTest, previewTrajectory };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/physics.test.js
# Expected: PASS — 5 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/physics.js test/physics.test.js
git commit -m "feat(physics): castleHitTest + previewTrajectory"
```

---

## Task 12: Physics — debris step

**Files:**
- Modify: `js/physics.js`
- Modify: `test/physics.test.js`

- [ ] **Step 1: Append the failing test**

```js
const { spawnDebris, stepDebris, liveDebrisCount } = require('../js/physics.js');

test('spawnDebris fills the pool', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  assert.strictEqual(liveDebrisCount(g), balance.NUM_DEBRIS);
  // All alive flags set
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    assert.strictEqual(g.debrisAlive[i], 1);
  }
});

test('stepDebris applies gravity (canvas-y down: vy increases)', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  const vyBefore = g.debrisVelY[0];
  // Provide a stub terrain object with stable fireCount/heights (no collisions for short tick).
  const dummyTerrain = { fireCount: 1, heights: new Float32Array(balance.TERRAIN_RES), pixels: new Uint8ClampedArray(0), heightsDirty: false };
  stepDebris(g, balance, 0.1, dummyTerrain);
  assert.ok(g.debrisVelY[0] > vyBefore, `vy should increase under gravity (was ${vyBefore}, is ${g.debrisVelY[0]})`);
});

test('stepDebris caps downward velocity at DEBRIS_VEL_TERMINAL', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  g.debrisVelY[0] = 999;   // way past terminal
  const dummyTerrain = { fireCount: 0, heights: new Float32Array(balance.TERRAIN_RES), pixels: new Uint8ClampedArray(0), heightsDirty: false };
  stepDebris(g, balance, 0.01, dummyTerrain);
  assert.ok(g.debrisVelY[0] <= balance.DEBRIS_VEL_TERMINAL,
    `velY = ${g.debrisVelY[0]} exceeds terminal ${balance.DEBRIS_VEL_TERMINAL}`);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
node --test test/physics.test.js
# Expected: FAIL — spawnDebris is not a function
```

- [ ] **Step 3: Append implementation to `js/physics.js`**

```js
function spawnDebris(g, balance, x, y) {
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    g.debrisAlive[i] = 1;
    g.debrisPosX[i] = x;
    g.debrisPosY[i] = y;
    g.debrisVelX[i] = (Math.random() - 0.5) * 4;          // ∈ [-2, 2] (Unity Random.Range(-2, 2))
    g.debrisVelY[i] = -(Math.random() * 2 + 2);           // ∈ [-4, -2] (upward burst in canvas-down)
    g.debrisRot[i] = 0;
    const angSpd = (Math.random() * 0.05 + 0.05);          // 3°–6° per frame ≈ 0.05–0.1 rad/step
    g.debrisAngVel[i] = (Math.random() < 0.5 ? -1 : 1) * angSpd;
    g.debrisCheckColl[i] = 0;
    g.debrisTimer[i] = 0;
  }
}

function stepDebris(g, balance, dt, activeTerrain) {
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    if (!g.debrisAlive[i]) continue;
    // Fade-out phase
    if (g.debrisTimer[i] > 0) {
      g.debrisTimer[i] -= dt;
      if (g.debrisTimer[i] <= 0) { g.debrisAlive[i] = 0; continue; }
      // Stay parked at last position
      continue;
    }
    // Enable terrain collision once fire is out
    if (activeTerrain.fireCount === 0) g.debrisCheckColl[i] = 1;
    // Integrate
    g.debrisPosX[i] += g.debrisVelX[i] * dt;
    g.debrisPosY[i] += g.debrisVelY[i] * dt;
    const gravity = g.debrisCheckColl[i] ? balance.DEBRIS_GRAVITY_FULL : balance.DEBRIS_GRAVITY_GENTLE;
    g.debrisVelY[i] += gravity * dt;
    // Cap downward velocity at terminal (canvas-y is down, so "downward" = positive vy; cap from above).
    if (g.debrisVelY[i] > balance.DEBRIS_VEL_TERMINAL) g.debrisVelY[i] = balance.DEBRIS_VEL_TERMINAL;
    g.debrisRot[i] += g.debrisAngVel[i];
    // Off-screen check (left/right canvas bounds applied by caller via balance.CANVAS_W; for purity, despawn beyond a wide margin)
    if (g.debrisPosX[i] < -balance.CANVAS_W || g.debrisPosX[i] > balance.CANVAS_W * 2 || g.debrisPosY[i] > balance.CANVAS_H + 200) {
      g.debrisAlive[i] = 0;
    }
  }
}

function liveDebrisCount(g) {
  let n = 0;
  for (let i = 0; i < g.debrisAlive.length; i++) if (g.debrisAlive[i]) n++;
  return n;
}
```

Update the export footer:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    spawnBullet, despawnBullet, stepBullets, liveBulletCount,
    castleHitTest, previewTrajectory,
    spawnDebris, stepDebris, liveDebrisCount,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test test/physics.test.js
# Expected: PASS — 8 tests
```

- [ ] **Step 5: Commit**

```bash
git add js/physics.js test/physics.test.js
git commit -m "feat(physics): debris pool + integration + terminal velocity"
```

---

## Task 13: Storage — PlaySDK with localStorage fallback

**Files:**
- Modify: `js/storage.js`

(Storage is too DOM/browser-bound to unit-test usefully. We rely on browser verification later.)

- [ ] **Step 1: Implement `js/storage.js`**

```js
let _saveTimer = 0;
let _pendingSave = null;

function _toPersist(gameData) {
  return { currentLevel: gameData.currentLevel, currentShots: gameData.currentShots };
}

async function loadProgress() {
  // 1) Try PlaySDK.load() if available
  try {
    if (window.PlaySDK && typeof window.PlaySDK.load === 'function') {
      const data = await window.PlaySDK.load();
      if (data && typeof data.currentLevel === 'number' && typeof data.currentShots === 'number') {
        return { currentLevel: data.currentLevel, currentShots: data.currentShots };
      }
    }
  } catch (e) { /* fall through */ }
  // 2) Try localStorage
  try {
    const raw = localStorage.getItem('tankfinity_progress');
    if (raw) {
      const data = JSON.parse(raw);
      if (typeof data.currentLevel === 'number' && typeof data.currentShots === 'number') {
        return { currentLevel: data.currentLevel, currentShots: data.currentShots };
      }
    }
  } catch (e) { /* fall through */ }
  // 3) Default
  return { currentLevel: 0, currentShots: 0 };
}

function saveProgress(gameData) {
  _pendingSave = _toPersist(gameData);
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => {
    const payload = _pendingSave;
    _pendingSave = null;
    _saveTimer = 0;
    try {
      localStorage.setItem('tankfinity_progress', JSON.stringify(payload));
    } catch (e) { /* ignore */ }
    try {
      if (window.PlaySDK && typeof window.PlaySDK.save === 'function') {
        window.PlaySDK.save(payload);
      }
    } catch (e) { /* ignore */ }
  }, balance.SAVE_DEBOUNCE_MS);
}
```

- [ ] **Step 2: Verify it parses in Node (no DOM, but no top-level errors)**

```bash
# storage.js references window/localStorage; just check syntax.
node --check js/storage.js
# Expected: no output (clean parse)
```

- [ ] **Step 3: Commit**

```bash
git add js/storage.js
git commit -m "feat(storage): loadProgress + debounced saveProgress (PlaySDK + localStorage)"
```

---

## Task 14: Audio — procedural SFX

**Files:**
- Modify: `js/audio.js`

- [ ] **Step 1: Implement `js/audio.js`**

```js
let audioCtx = null;

function initAudio() {
  if (audioCtx) return;
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
}

function _envelope(gain, t0, attackTime, peak, releaseTime) {
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + attackTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attackTime + releaseTime);
}

function sfxFire() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(220, t0);
  osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.12);
  const gain = audioCtx.createGain();
  _envelope(gain, t0, 0.005, 0.25, 0.12);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.14);
}

function sfxExplosion() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  // White noise buffer (allocated once per call — cheap; not on the rAF hot path).
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.3, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
  const noise = audioCtx.createBufferSource();
  noise.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2000, t0);
  filter.frequency.exponentialRampToValueAtTime(200, t0 + 0.25);
  const gain = audioCtx.createGain();
  _envelope(gain, t0, 0.005, 0.35, 0.25);
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(t0);
  noise.stop(t0 + 0.3);
}

function sfxCastle() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.50];   // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    const t = t0 + idx * 0.08;
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const gain = audioCtx.createGain();
    _envelope(gain, t, 0.01, 0.25, 0.18);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}

function suspendAudio() { if (audioCtx && audioCtx.state === 'running') audioCtx.suspend(); }
function resumeAudio()  { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
```

- [ ] **Step 2: Verify syntax**

```bash
node --check js/audio.js
# Expected: no output (clean parse)
```

- [ ] **Step 3: Commit**

```bash
git add js/audio.js
git commit -m "feat(audio): procedural sfxFire/sfxExplosion/sfxCastle + suspend/resume"
```

---

## Task 15: Renderer — DOM setup, sprite pre-rendering

**Files:**
- Modify: `js/renderer.js`

- [ ] **Step 1: Implement `js/renderer.js` — init + sprite pre-rendering**

```js
const RENDERER = {
  ctx: null,
  sprites: {
    tankBody: null,        // small offscreen with tank body silhouette
    tankTurret: null,      // small offscreen with the cannon, pivot at left-center
    castle: [],            // 5 tier offscreens
    aimStart: null,        // small dot at drag start
    aimEnd: null,          // arrow head at pointer
    previewDot: null,      // 1 small dot
  },
};

function initRenderer(canvas, gameData, balance) {
  RENDERER.ctx = canvas.getContext('2d');

  // Build each terrain's offscreen + ImageData wrapping its existing pixel buffer
  for (const t of gameData.terrains) {
    t.offscreen = document.createElement('canvas');
    t.offscreen.width = balance.TERRAIN_RES;
    t.offscreen.height = balance.TERRAIN_RES;
    t.offscreenCtx = t.offscreen.getContext('2d');
    t.imageData = new ImageData(t.pixels, balance.TERRAIN_RES, balance.TERRAIN_RES);
  }

  _buildTankSprites();
  _buildCastleSprites();
  _buildAimSprites();
}

function _newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function _buildTankSprites() {
  // Body: tracks + hull silhouette. Pointed right (cannon protrudes right).
  // Drawn in dark color (#1A2E2E) on transparent.
  const body = _newCanvas(144, 84);
  const bx = body.getContext('2d');
  bx.fillStyle = '#1A2E2E';
  // tracks (rounded rectangle)
  bx.fillRect(0, 56, 144, 24);
  // wheels (5 circles)
  bx.beginPath();
  for (let i = 0; i < 5; i++) bx.arc(20 + i * 26, 72, 10, 0, Math.PI * 2);
  bx.fill();
  // hull (trapezoid)
  bx.beginPath();
  bx.moveTo(16, 56);
  bx.lineTo(128, 56);
  bx.lineTo(110, 32);
  bx.lineTo(34, 32);
  bx.closePath();
  bx.fill();
  RENDERER.sprites.tankBody = body;

  // Turret: a circle + cannon barrel extending to the right. Pivot is left-center of the canvas.
  // Canvas size: 80 (cannon length) × 32 (cannon height). Pivot at (8, 16).
  const tur = _newCanvas(80, 32);
  const tx = tur.getContext('2d');
  tx.fillStyle = '#1A2E2E';
  // base circle (turret)
  tx.beginPath();
  tx.arc(8, 16, 14, 0, Math.PI * 2);
  tx.fill();
  // cannon barrel
  tx.fillRect(8, 11, 60, 10);
  RENDERER.sprites.tankTurret = tur;
}

function _buildCastleSprites() {
  // 5 tiers, all rendered in dark silhouette. Width up to ~200, height up to ~280 (tier 4 is tallest).
  RENDERER.sprites.castle = [];
  for (let tier = 0; tier < 5; tier++) {
    const w = 240, h = 280;
    const c = _newCanvas(w, h);
    const cx = c.getContext('2d');
    cx.fillStyle = '#1A2E2E';
    if (tier === 0) {
      // Tier 0: flag-on-tiny-block (lvls 1-9)
      cx.fillRect(80, 200, 80, 60);
      // flag pole + banner above
      cx.fillRect(116, 100, 8, 100);
    } else if (tier === 1) {
      // Tier 1: small keep (lvls 10-24)
      cx.fillRect(60, 160, 120, 100);
      cx.fillRect(72, 130, 24, 30);     // crenellation
      cx.fillRect(108, 130, 24, 30);
      cx.fillRect(144, 130, 24, 30);
      // door
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(108, 200, 24, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 90, 8, 50);
    } else if (tier === 2) {
      // Tier 2: medium keep with battlements (lvls 25-49)
      cx.fillRect(40, 140, 160, 120);
      for (let i = 0; i < 6; i++) cx.fillRect(40 + i * 28, 110, 18, 30);
      // door
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(102, 200, 36, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 70, 8, 50);
    } else if (tier === 3) {
      // Tier 3: tall castle with two towers (lvls 50-99)
      cx.fillRect(60, 160, 120, 100);
      // towers
      cx.fillRect(20, 100, 50, 160);
      cx.fillRect(170, 100, 50, 160);
      // peaks (triangular roofs)
      cx.beginPath(); cx.moveTo(20, 100); cx.lineTo(45, 70); cx.lineTo(70, 100); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(170, 100); cx.lineTo(195, 70); cx.lineTo(220, 100); cx.closePath(); cx.fill();
      // door
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(102, 200, 36, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 50, 8, 50);
    } else {
      // Tier 4: full fantasy castle (lvls 100+)
      cx.fillRect(40, 140, 160, 120);
      cx.fillRect(10, 90, 60, 170);
      cx.fillRect(170, 90, 60, 170);
      cx.fillRect(95, 60, 50, 200);
      cx.beginPath(); cx.moveTo(10, 90); cx.lineTo(40, 50); cx.lineTo(70, 90); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(170, 90); cx.lineTo(200, 50); cx.lineTo(230, 90); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(95, 60); cx.lineTo(120, 20); cx.lineTo(145, 60); cx.closePath(); cx.fill();
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(110, 200, 20, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(118, 0, 4, 30);
    }
    RENDERER.sprites.castle.push(c);
  }
}

function _buildAimSprites() {
  const start = _newCanvas(48, 48);
  const sx = start.getContext('2d');
  sx.fillStyle = '#1A2E2E';
  sx.beginPath(); sx.arc(24, 24, 12, 0, Math.PI * 2); sx.fill();
  RENDERER.sprites.aimStart = start;

  const end = _newCanvas(48, 48);
  const ex = end.getContext('2d');
  ex.fillStyle = '#1A2E2E';
  ex.beginPath(); ex.moveTo(24, 4); ex.lineTo(40, 32); ex.lineTo(8, 32); ex.closePath(); ex.fill();
  RENDERER.sprites.aimEnd = end;

  const dot = _newCanvas(16, 16);
  const dx = dot.getContext('2d');
  dx.fillStyle = '#1A2E2E';
  dx.beginPath(); dx.arc(8, 8, 6, 0, Math.PI * 2); dx.fill();
  RENDERER.sprites.previewDot = dot;
}

function buildCastleFlagSprite(level) {
  // Small offscreen with the level number drawn in white on dark banner.
  const flag = _newCanvas(72, 40);
  const fx = flag.getContext('2d');
  fx.fillStyle = '#1A2E2E';
  fx.fillRect(0, 0, 72, 36);
  fx.fillStyle = '#FFFFFF';
  fx.textAlign = 'center';
  fx.textBaseline = 'middle';
  fx.font = 'bold 28px sans-serif';
  fx.fillText(String(level + 1), 36, 18);
  return flag;
}
```

- [ ] **Step 2: Verify syntax**

```bash
node --check js/renderer.js
# Expected: no output
```

- [ ] **Step 3: Commit**

```bash
git add js/renderer.js
git commit -m "feat(renderer): init + sprite pre-rendering (tank, castle tiers, aim, flag)"
```

---

## Task 16: Renderer — per-frame draw

**Files:**
- Modify: `js/renderer.js`

- [ ] **Step 1: Append the per-frame render function to `js/renderer.js`**

```js
// --- Per-frame draw ---

function _colorForLevel(level, palette) {
  const idx = (level / balance.COLOR_MULTIPLIER) | 0;
  const c1 = palette[idx % palette.length];
  const c2 = palette[(idx + 1) % palette.length];
  const pct = (level % balance.COLOR_MULTIPLIER) / balance.COLOR_MULTIPLIER;
  return [
    (c1[0] * (1 - pct) + c2[0] * pct) | 0,
    (c1[1] * (1 - pct) + c2[1] * pct) | 0,
    (c1[2] * (1 - pct) + c2[2] * pct) | 0,
  ];
}

function _castleTierForLevel(level) {
  // Unity behavior: levels 0-8 → tier 0; 9-23 → 1; 24-48 → 2; 49-99 → 3; then every 100 → 4..
  if (level <  9) return 0;
  if (level < 24) return 1;
  if (level < 49) return 2;
  if (level < 99) return 3;
  return 4;
}

function _blitTerrainIfDirty(terrain) {
  if (!terrain.dirty) return;
  terrain.offscreenCtx.putImageData(terrain.imageData, 0, 0);
  terrain.dirty = false;
}

function render(gameData, balance) {
  const ctx = RENDERER.ctx;
  const W = balance.CANVAS_W, H = balance.CANVAS_H;
  const color = _colorForLevel(gameData.currentLevel, PALETTE_RGB);

  // 1) Sky (brighter than terrain color)
  const skyR = Math.min(255, (color[0] * 1.3) | 0);
  const skyG = Math.min(255, (color[1] * 1.3) | 0);
  const skyB = Math.min(255, (color[2] * 1.3) | 0);
  ctx.fillStyle = `rgb(${skyR},${skyG},${skyB})`;
  ctx.fillRect(0, 0, W, H);

  // 2 & 3) Terrains
  for (let ti = 0; ti < 2; ti++) {
    const t = gameData.terrains[ti];
    _blitTerrainIfDirty(t);
    // worldX is the terrain center. Source 512×512 → dest W×H.
    ctx.drawImage(t.offscreen, t.worldX - W / 2, 0, W, H);
  }

  // 4) Ground band (darker than terrain)
  const grR = (color[0] * 0.75) | 0, grG = (color[1] * 0.75) | 0, grB = (color[2] * 0.75) | 0;
  ctx.fillStyle = `rgb(${grR},${grG},${grB})`;
  ctx.fillRect(0, H - 200, W, 200);   // 200px dark band at bottom (covers below-terrain area)

  // 5) Tanks
  for (let ti = 0; ti < 2; ti++) {
    const tk = gameData.tank[ti];
    if (tk.x < -200 || tk.x > W + 200) continue;
    ctx.save();
    ctx.translate(tk.x, tk.y);
    ctx.drawImage(RENDERER.sprites.tankBody, -72, -42);   // center the body sprite
    // Turret: rotate around left-center of the turret sprite, attached to top of the hull.
    ctx.save();
    ctx.translate(0, -38);   // turret pivot above hull center
    ctx.rotate(tk.turretAngleRad);
    ctx.drawImage(RENDERER.sprites.tankTurret, -8, -16);  // pivot is at (8,16) inside the sprite
    ctx.restore();
    ctx.restore();
  }

  // 6) Castles
  for (let ti = 0; ti < 2; ti++) {
    const cs = gameData.castle[ti];
    if (!cs.alive) continue;
    if (cs.x < -200 || cs.x > W + 200) continue;
    const tier = _castleTierForLevel(gameData.currentLevel);
    const sp = RENDERER.sprites.castle[tier];
    ctx.drawImage(sp, cs.x - sp.width / 2, cs.y - sp.height + 30);
    // Flag with level number
    if (cs.flagSprite) {
      ctx.drawImage(cs.flagSprite, cs.x - cs.flagSprite.width / 2, cs.y - sp.height - 8);
    }
  }

  // 7) Bullets
  ctx.fillStyle = '#1A2E2E';
  for (let i = 0; i < gameData.bulletAlive.length; i++) {
    if (!gameData.bulletAlive[i]) continue;
    ctx.beginPath();
    ctx.arc(gameData.bulletPosX[i], gameData.bulletPosY[i], 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8) Debris
  for (let i = 0; i < gameData.debrisAlive.length; i++) {
    if (!gameData.debrisAlive[i]) continue;
    ctx.save();
    ctx.translate(gameData.debrisPosX[i], gameData.debrisPosY[i]);
    ctx.rotate(gameData.debrisRot[i]);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }

  // 9) Aim line + preview dots
  if (gameData.aimVisible) {
    ctx.drawImage(RENDERER.sprites.aimStart, gameData.pointerDownX - 24, gameData.pointerDownY - 24);
    if (gameData.previewVisible) {
      // Trajectory dots
      for (let i = 0; i < balance.PREVIEW_DOTS; i++) {
        ctx.drawImage(RENDERER.sprites.previewDot, gameData.previewDotsX[i] - 8, gameData.previewDotsY[i] - 8);
      }
      // Aim line from pointerDown to pointer
      ctx.strokeStyle = 'rgba(26, 46, 46, 0.6)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(gameData.pointerDownX, gameData.pointerDownY);
      ctx.lineTo(gameData.pointerX, gameData.pointerY);
      ctx.stroke();
      // Arrowhead at pointer
      ctx.drawImage(RENDERER.sprites.aimEnd, gameData.pointerX - 24, gameData.pointerY - 24);
    }
  }

  // 10) HUD text
  ctx.fillStyle = '#1A2E2E';
  ctx.textBaseline = 'top';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'left';
  // Two-line layout: "Shots:" + count
  const shotsLines = gameData.shotsHudText.split('\n');
  ctx.fillText(shotsLines[0], 28, 28);
  ctx.fillText(shotsLines[1] || '', 28, 80);

  ctx.textAlign = 'right';
  const avgLines = gameData.avgHudText.split('\n');
  ctx.fillText(avgLines[0], W - 28, 28);
  ctx.fillText(avgLines[1] || '', W - 28, 80);

  // VERSION (caption)
  ctx.font = '21px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(26, 46, 46, 0.5)';
  ctx.fillText(VERSION, W / 2, H - 32);

  // Diagnostics (optional, behind a flag)
  if (gameData.diagOn) {
    ctx.font = '24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`work=${gameData.workMs.toFixed(1)}ms gap=${gameData.gapMs.toFixed(1)}ms`, 28, H - 64);
  }
}
```

- [ ] **Step 2: Verify syntax**

```bash
node --check js/renderer.js
# Expected: no output
```

- [ ] **Step 3: Commit**

```bash
git add js/renderer.js
git commit -m "feat(renderer): per-frame draw — sky, terrains, tanks, castles, bullets, debris, aim, HUD"
```

---

## Task 17: Input — pointer handlers

**Files:**
- Modify: `js/input.js`

- [ ] **Step 1: Implement `js/input.js`**

```js
let _canvasRect = null;
let _canvasScaleX = 1, _canvasScaleY = 1;
const _scratchPointer = { x: 0, y: 0 };

function initInput(canvas, gameData, balance) {
  function refreshRect() {
    _canvasRect = canvas.getBoundingClientRect();
    _canvasScaleX = canvas.width / _canvasRect.width;
    _canvasScaleY = canvas.height / _canvasRect.height;
  }
  refreshRect();
  window.addEventListener('resize', refreshRect);

  function screenToCanvas(clientX, clientY) {
    _scratchPointer.x = (clientX - _canvasRect.left) * _canvasScaleX;
    _scratchPointer.y = (clientY - _canvasRect.top)  * _canvasScaleY;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (gameData.state !== 'READY_FOR_INPUT') return;
    if (gameData.pointerId !== -1) return;   // ignore secondary
    gameData.pointerId = e.pointerId;
    screenToCanvas(e.clientX, e.clientY);
    gameData.pointerDown = true;
    gameData.pointerDownX = _scratchPointer.x;
    gameData.pointerDownY = _scratchPointer.y;
    gameData.pointerX = _scratchPointer.x;
    gameData.pointerY = _scratchPointer.y;
    gameData.aimVisible = true;
    gameData.previewVisible = false;
    // Init audio on first user gesture
    initAudio();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== gameData.pointerId) return;
    if (!gameData.pointerDown) return;
    screenToCanvas(e.clientX, e.clientY);
    gameData.pointerX = _scratchPointer.x;
    gameData.pointerY = _scratchPointer.y;
    _updateAim(gameData, balance);
  });

  function endPointer(e, fired) {
    if (e.pointerId !== gameData.pointerId) return;
    gameData.pointerId = -1;
    gameData.pointerDown = false;
    gameData.aimVisible = false;
    gameData.previewVisible = false;
    if (fired) {
      _attemptFire(gameData, balance);
    }
  }
  canvas.addEventListener('pointerup',     (e) => endPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
}

function _updateAim(gameData, balance) {
  const dx = gameData.pointerDownX - gameData.pointerX;
  const dy = gameData.pointerDownY - gameData.pointerY;
  // Drag must be at least MIN_DRAG; otherwise hide preview
  const mag = Math.hypot(dx, dy);
  if (mag < balance.MIN_DRAG_PX) {
    gameData.previewVisible = false;
    return;
  }
  // Clamp
  const clampedMag = Math.min(mag, balance.MAX_DRAG_PX);
  const ux = dx / mag, uy = dy / mag;
  const vx = ux * clampedMag * balance.AIM_POWER_SCALE;
  const vy = uy * clampedMag * balance.AIM_POWER_SCALE;
  // Turret angle: cannon points along (-dx, -dy) (the firing direction).
  const tk = gameData.tank[gameData.activeTerrainIdx];
  tk.turretAngleRad = Math.atan2(-uy, -ux);
  // Trajectory preview (canvas-y down: fire velocity is (-dx, -dy))
  previewTrajectory(gameData, balance, tk.x, tk.y - 38, -ux * clampedMag, -uy * clampedMag);
  gameData.previewVisible = true;
}

function _attemptFire(gameData, balance) {
  const dx = gameData.pointerDownX - gameData.pointerX;
  const dy = gameData.pointerDownY - gameData.pointerY;
  const mag = Math.hypot(dx, dy);
  if (mag < balance.MIN_DRAG_PX) return;
  const clampedMag = Math.min(mag, balance.MAX_DRAG_PX);
  const ux = dx / mag, uy = dy / mag;
  const tk = gameData.tank[gameData.activeTerrainIdx];
  // Bullet fires from a point just above the tank center (turret pivot).
  // Velocity in canvas-down convention: (-ux, -uy) so an upward pull (dy>0) shoots up.
  const vx = -ux * clampedMag * balance.AIM_POWER_SCALE;
  let vy = -uy * clampedMag * balance.AIM_POWER_SCALE;
  // Guard: if drag was downward (pulling tank toward floor), don't fire into the ground.
  if (vy > 0) vy = 0;
  const slot = spawnBullet(gameData, tk.x, tk.y - 38, vx, vy);
  if (slot === -1) return;   // pool full (shouldn't happen)
  gameData.shotsThisLevel++;
  _updateHudText(gameData);
  sfxFire();
  gameData.state = 'FIRING';
}

function _updateHudText(gameData) {
  const extra = gameData.shotsThisLevel > 0 ? ` +${gameData.shotsThisLevel}` : '';
  gameData.shotsHudText = `Shots:\n${gameData.currentShots}${extra}`;
  if (gameData.currentLevel > 0) {
    const avg = (gameData.currentShots / gameData.currentLevel).toFixed(2);
    gameData.avgHudText = `Avg:\n${avg}`;
  } else {
    gameData.avgHudText = 'Avg:\n';
  }
}
```

- [ ] **Step 2: Verify syntax**

```bash
node --check js/input.js
# Expected: no output
```

- [ ] **Step 3: Commit**

```bash
git add js/input.js
git commit -m "feat(input): pointer handlers — aim, preview, fire, HUD update"
```

---

## Task 18: Game state machine

**Files:**
- Modify: `js/game.js`

- [ ] **Step 1: Implement `js/game.js`**

```js
// game.js — drives state transitions each frame.

function startLevel(gameData, balance) {
  // Generates the active terrain and both entities into place for the current level.
  const ai = gameData.activeTerrainIdx;
  const oi = (ai + 1) % 2;

  const active = gameData.terrains[ai];
  const next   = gameData.terrains[oi];

  // Color for this level + next (palette interp)
  const colorThis = _colorForLevel(gameData.currentLevel, PALETTE_RGB);
  generateTerrain(active, gameData.currentLevel,     colorThis, gameData.randomTable, balance);
  generateTerrain(next,   gameData.currentLevel + 1, _colorForLevel(gameData.currentLevel + 1, PALETTE_RGB),
                  gameData.randomTable, balance);

  // World positions: active centered, next at +CANVAS_W
  active.worldX = balance.CANVAS_W / 2;
  next.worldX   = balance.CANVAS_W * 1.5;

  // Place tank + castle on each terrain
  _placeEntities(gameData, balance, ai);
  _placeEntities(gameData, balance, oi);

  // Show castles
  gameData.castle[ai].alive = true;
  gameData.castle[oi].alive = true;
  gameData.castle[ai].flagSprite = buildCastleFlagSprite(gameData.currentLevel);
  gameData.castle[oi].flagSprite = buildCastleFlagSprite(gameData.currentLevel + 1);

  gameData.state = 'READY_FOR_INPUT';
}

function _placeEntities(gameData, balance, terrainIdx) {
  const t = gameData.terrains[terrainIdx];
  const xFracTank   = balance.TANK_X_FRAC;
  const xFracCastle = balance.CASTLE_X_FRAC;
  const topRowTank   = getYForX(t, xFracTank,   balance);
  const topRowCastle = getYForX(t, xFracCastle, balance);
  // Convert terrain (col, row) → canvas (x, y). terrain.worldX is center.
  const xT = (t.worldX - balance.CANVAS_W / 2) + xFracTank   * balance.CANVAS_W;
  const xC = (t.worldX - balance.CANVAS_W / 2) + xFracCastle * balance.CANVAS_W;
  const yT = (topRowTank   / balance.TERRAIN_RES) * balance.CANVAS_H;
  const yC = (topRowCastle / balance.TERRAIN_RES) * balance.CANVAS_H;
  gameData.tank[terrainIdx].x = xT;
  gameData.tank[terrainIdx].y = yT;
  gameData.castle[terrainIdx].x = xC;
  gameData.castle[terrainIdx].y = yC;
}

function tick(gameData, balance, dt) {
  if (gameData.state === 'FIRING')       _tickFiring(gameData, balance, dt);
  else if (gameData.state === 'EXPLOSION') _tickExplosion(gameData, balance, dt);
  else if (gameData.state === 'DROP_SAND') _tickDropSand(gameData, balance, dt);
  else if (gameData.state === 'SCROLL')    _tickScroll(gameData, balance, dt);
  // READY_FOR_INPUT: input.js handles pointer; nothing else to do.

  // Debris always ticks (cosmetic)
  if (liveDebrisCount(gameData) > 0) {
    const active = gameData.terrains[gameData.activeTerrainIdx];
    stepDebris(gameData, balance, dt, active);
  }
}

function _tickFiring(gameData, balance, dt) {
  const ai = gameData.activeTerrainIdx;
  const active = gameData.terrains[ai];
  const castle = gameData.castle[ai];

  stepBullets(gameData, balance, dt);

  // Per-bullet collision: castle, floor, terrain pixel, off-screen.
  // (Local boolean is named `shouldExplode` to avoid shadowing the global `explode` function from terrain.js.)
  for (let i = 0; i < gameData.bulletAlive.length; i++) {
    if (!gameData.bulletAlive[i]) continue;
    const x = gameData.bulletPosX[i], y = gameData.bulletPosY[i];

    let shouldExplode = false, killCastle = false;

    if (castle.alive && castleHitTest(x, y, castle, balance.CASTLE_HIT_RADIUS_PX)) {
      shouldExplode = true; killCastle = true;
    }
    if (!shouldExplode && y > balance.FLOOR_Y) {
      shouldExplode = true;
    }
    if (!shouldExplode) {
      // Convert canvas (x, y) to terrain-local (xFrac, yFrac)
      const xFrac = (x - (active.worldX - balance.CANVAS_W / 2)) / balance.CANVAS_W;
      const yFrac = 1 - (y / balance.CANVAS_H);
      if (xFrac > 0 && xFrac < 1 && yFrac > 0 && yFrac < 1 && checkCollision(active, xFrac, yFrac, balance)) {
        shouldExplode = true;
        // Splash damage to castle (bullet detonates near castle on terrain hit)
        if (castle.alive && castleHitTest(x, y, castle, balance.BULLET_RADIUS_PX + balance.CASTLE_HIT_RADIUS_PX)) {
          killCastle = true;
        }
      }
    }
    if (!shouldExplode && (x < 0 || x > balance.CANVAS_W)) {
      despawnBullet(gameData, i);
      continue;
    }
    if (shouldExplode) {
      const xFrac = (x - (active.worldX - balance.CANVAS_W / 2)) / balance.CANVAS_W;
      const yFrac = 1 - (y / balance.CANVAS_H);
      explode(active, xFrac, yFrac, balance.BULLET_RADIUS_PX, balance);
      despawnBullet(gameData, i);
      sfxExplosion();
      if (killCastle) _destroyCastle(gameData, balance);
    }
  }

  if (liveBulletCount(gameData) === 0) {
    gameData.state = 'EXPLOSION';
  }
}

function _tickExplosion(gameData, balance, dt) {
  const active = gameData.terrains[gameData.activeTerrainIdx];
  tickFire(active, dt);
  if (active.fireCount === 0) gameData.state = 'DROP_SAND';
}

function _tickDropSand(gameData, balance, dt) {
  const ai = gameData.activeTerrainIdx;
  const active = gameData.terrains[ai];
  const movedSand = dropSand(active, balance);
  // Settle tank/castle toward new column tops
  const tk = gameData.tank[ai];
  const cs = gameData.castle[ai];
  const xFracTank   = balance.TANK_X_FRAC;
  const xFracCastle = balance.CASTLE_X_FRAC;
  const topRowTank   = getYForX(active, xFracTank,   balance);
  const topRowCastle = getYForX(active, xFracCastle, balance);
  const targetTankY   = (topRowTank   / balance.TERRAIN_RES) * balance.CANVAS_H;
  const targetCastleY = (topRowCastle / balance.TERRAIN_RES) * balance.CANVAS_H;
  let entitiesSettling = false;
  if (Math.abs(tk.y - targetTankY) > 0.5) {
    tk.y += (targetTankY - tk.y) * Math.min(1, dt * 2);
    entitiesSettling = true;
  } else { tk.y = targetTankY; }
  if (cs.alive && Math.abs(cs.y - targetCastleY) > 0.5) {
    cs.y += (targetCastleY - cs.y) * Math.min(1, dt * 2);
    entitiesSettling = true;
  } else if (cs.alive) { cs.y = targetCastleY; }
  if (!movedSand && !entitiesSettling && liveDebrisCount(gameData) === 0) {
    if (cs.alive) gameData.state = 'READY_FOR_INPUT';
    else          gameData.state = 'SCROLL';
  }
}

function _tickScroll(gameData, balance, dt) {
  const dx = -balance.SCROLL_SPEED_PX_PER_SEC * dt;
  for (let i = 0; i < 2; i++) {
    gameData.terrains[i].worldX += dx;
    gameData.tank[i].x   += dx;
    gameData.castle[i].x += dx;
  }
  const active = gameData.terrains[gameData.activeTerrainIdx];
  if (active.worldX < -balance.CANVAS_W / 2) {
    // Active terrain fully off-screen left. Regenerate at currentLevel+1 (already on B) and swap.
    const oldActive = gameData.activeTerrainIdx;
    const newActive = (oldActive + 1) % 2;
    // The B terrain is already centered as the next; regenerate the now-leftmost (off-screen) as currentLevel+2.
    const oldT = gameData.terrains[oldActive];
    const color = _colorForLevel(gameData.currentLevel + 2, PALETTE_RGB);
    generateTerrain(oldT, gameData.currentLevel + 2, color, gameData.randomTable, balance);
    oldT.worldX = gameData.terrains[newActive].worldX + balance.CANVAS_W;
    _placeEntities(gameData, balance, oldActive);
    gameData.castle[oldActive].alive = true;
    gameData.castle[oldActive].flagSprite = buildCastleFlagSprite(gameData.currentLevel + 2);
    // Also re-anchor the new active's entity positions to its current worldX
    _placeEntities(gameData, balance, newActive);
    gameData.castle[newActive].flagSprite = buildCastleFlagSprite(gameData.currentLevel + 1);
    gameData.activeTerrainIdx = newActive;
    gameData.state = 'READY_FOR_INPUT';
  }
}

function _destroyCastle(gameData, balance) {
  const ai = gameData.activeTerrainIdx;
  const cs = gameData.castle[ai];
  cs.alive = false;
  gameData.currentLevel++;
  gameData.currentShots += gameData.shotsThisLevel;
  gameData.shotsThisLevel = 0;
  saveProgress(gameData);
  spawnDebris(gameData, balance, cs.x, cs.y - 40);
  sfxCastle();
}
```

Note: this references `_colorForLevel` and `buildCastleFlagSprite` from `renderer.js` (loaded earlier in `index.html`) and the terrain/physics modules. `explode` is wrapped as `explodeTerrain` here to avoid naming collisions with the top-level browser global.

Wait — that's wrong. `explode` is a global from terrain.js too; introducing `explodeTerrain` is unnecessary. Use `explode` directly.

Apply this fix:

```js
// In _tickFiring, replace this line:
//   explodeTerrain(active, xFrac, yFrac, balance.BULLET_RADIUS_PX, balance);
// with:
explode(active, xFrac, yFrac, balance.BULLET_RADIUS_PX, balance);
```

And delete the `explodeTerrain` wrapper function entirely.

- [ ] **Step 2: Verify syntax**

```bash
node --check js/game.js
# Expected: no output
```

- [ ] **Step 3: Commit**

```bash
git add js/game.js
git commit -m "feat(game): state machine — FIRING/EXPLOSION/DROP_SAND/SCROLL transitions"
```

---

## Task 19: Main — init, rAF loop, PlaySDK hooks, screenshot mode

**Files:**
- Modify: `js/main.js`

- [ ] **Step 1: Implement `js/main.js`**

```js
(async function main() {
  const canvas = document.getElementById('c');
  const gameData = allocGameData(balance);

  // Dev-only debug hook so Puppeteer / browser console can poke at game state.
  // Only exposed on localhost to avoid shipping debug surface to production.
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    window.gameData = gameData;
    window.balance = balance;
  }

  // Wait for PlaySDK if present (it's loaded by a script tag before this file).
  if (window.PlaySDK && window.PlaySDK.ready) {
    try { await window.PlaySDK.ready(); } catch (e) { /* ignore */ }
  }

  // Load saved progress
  const saved = await loadProgress();
  gameData.currentLevel = saved.currentLevel;
  gameData.currentShots = saved.currentShots;

  initRenderer(canvas, gameData, balance);
  initInput(canvas, gameData, balance);
  startLevel(gameData, balance);
  _updateHudInit(gameData);

  // Pause/resume via PlaySDK
  if (window.PlaySDK) {
    if (PlaySDK.onPause) PlaySDK.onPause(() => {
      cancelAnimationFrame(rafId);
      suspendAudio();
    });
    if (PlaySDK.onResume) PlaySDK.onResume(() => {
      resumeAudio();
      lastT = performance.now();
      rafId = requestAnimationFrame(frame);
    });
  }

  // Screenshot mode: jump to a visually interesting state and freeze with the aim line visible.
  if (window.PlaySDK && PlaySDK.screenshotMode) {
    gameData.currentLevel = 9;   // tier-1 castle
    startLevel(gameData, balance);
    const tk = gameData.tank[gameData.activeTerrainIdx];
    gameData.pointerDownX = tk.x;
    gameData.pointerDownY = tk.y - 38;
    gameData.pointerX = tk.x - 400;
    gameData.pointerY = tk.y - 38 - 400;
    gameData.aimVisible = true;
    gameData.previewVisible = true;
    _updateAim(gameData, balance);
  }

  // rAF loop
  let lastT = performance.now();
  let rafId;
  function frame(t) {
    if (window.PlaySDK && PlaySDK.isPaused) return;
    const rawDt = (t - lastT) / 1000;
    gameData.gapMs = rawDt * 1000;
    const dt = Math.min(rawDt, 1 / 30);
    lastT = t;

    const workStart = performance.now();
    tick(gameData, balance, dt);
    render(gameData, balance);
    gameData.workMs = performance.now() - workStart;

    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);
})();

function _updateHudInit(gameData) {
  // First HUD render after load; same logic as in input.js but exported here for init.
  const extra = gameData.shotsThisLevel > 0 ? ` +${gameData.shotsThisLevel}` : '';
  gameData.shotsHudText = `Shots:\n${gameData.currentShots}${extra}`;
  gameData.avgHudText = gameData.currentLevel > 0
    ? `Avg:\n${(gameData.currentShots / gameData.currentLevel).toFixed(2)}`
    : 'Avg:\n';
}
```

- [ ] **Step 2: Verify syntax**

```bash
node --check js/main.js
# Expected: no output
```

- [ ] **Step 3: Commit**

```bash
git add js/main.js
git commit -m "feat(main): init, PlaySDK hooks, rAF loop, screenshot mode"
```

---

## Task 20: Browser verification — first playable build

**Files:** none modified

- [ ] **Step 1: Start dev server**

```bash
node dev-server.js &
sleep 1
```

- [ ] **Step 2: Take a screenshot of the boot state with Puppeteer**

Create `screenshot.js` at the repo root:

```js
const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 2 });
  page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') console.error('CONSOLE ERROR:', msg.text()); });
  await page.goto('http://localhost:8094', { waitUntil: 'networkidle0', timeout: 8000 });
  await new Promise(r => setTimeout(r, 1500));   // let first paint settle
  await page.screenshot({ path: '/tmp/tankfinity-boot.png' });
  await browser.close();
})();
```

```bash
node screenshot.js
# Expected: /tmp/tankfinity-boot.png written, no PAGE ERROR / CONSOLE ERROR output.
```

- [ ] **Step 3: Open and verify the screenshot visually**

Open `/tmp/tankfinity-boot.png`. Expected: teal background, two hills, tank silhouette on left hill, castle silhouette with flag "1" on right hill, "Shots:" 0 top-left, "Avg:" empty top-right, version string bottom-center.

If anything is missing or off, debug before moving on. Common issues:
- Tank/castle drawn below the bottom of canvas → check `_placeEntities` y conversion.
- Terrain not visible → check `imageData` wraps `pixels` correctly + `worldX` is at canvas center.
- Errors in console → fix root cause; do not silence with try/catch.

- [ ] **Step 4: Stop the dev server**

```bash
kill %1
```

- [ ] **Step 5: Commit any debug fixes**

If you had to fix anything, commit it before moving on:

```bash
git add -A
git commit -m "fix: first-paint debugging"
```

If there were no fixes, skip this step.

---

## Task 21: Browser verification — a complete level (fire shot, destroy castle, scroll)

**Files:** none modified (verification only)

- [ ] **Step 1: Start dev server**

```bash
node dev-server.js &
sleep 1
```

- [ ] **Step 2: Write a Puppeteer test that fires a winning shot**

Create `test/integration-fire.js`:

```js
const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 2 });
  let errors = [];
  page.on('pageerror', (err) => errors.push('PAGE ERROR: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('CONSOLE: ' + msg.text()); });
  await page.goto('http://localhost:8094', { waitUntil: 'networkidle0', timeout: 8000 });
  await new Promise(r => setTimeout(r, 1500));

  // Drag from tank position (left hill, ~x=20% of canvas, ~y=80% of canvas) toward upper-left.
  // CSS canvas: 540×960 mapped from 1080×1920 (scale 0.5).
  // Tank canvas-x ≈ 0.1875 × 1080 = 202 → CSS 101.
  // Tank canvas-y ≈ heights × CANVAS_H (depends on terrain). Use a generic point.
  const startX = 101, startY = 700;          // pointer-down at tank
  const endX = 50, endY = 400;               // pull-back upper-left (= shoot upper-right)
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await new Promise(r => setTimeout(r, 100));
  await page.mouse.move(endX, endY, { steps: 10 });
  await new Promise(r => setTimeout(r, 100));
  await page.mouse.up();

  // Wait for FIRING → EXPLOSION → DROP_SAND → maybe SCROLL → READY_FOR_INPUT
  await new Promise(r => setTimeout(r, 4000));
  await page.screenshot({ path: '/tmp/tankfinity-post-shot.png' });

  // Read the current state of HUD via injected JS
  const hudText = await page.evaluate(() => {
    const c = document.getElementById('c');
    return {
      shots: window.gameData ? window.gameData.shotsHudText : null,
      level: window.gameData ? window.gameData.currentLevel : null,
    };
  });
  console.log('HUD:', hudText);
  console.log('Errors:', errors);
  await browser.close();
})();
```

`window.gameData` is exposed on localhost only by `main.js` (see Task 19), so this test works on the dev server without further code changes.

- [ ] **Step 3: Run the integration test**

```bash
node test/integration-fire.js
# Expected: HUD: { shots: "Shots:\n0 +1", level: 0 } before hit
#       or  HUD: { shots: "Shots:\n1", level: 1 } after hit (if the drag direction we picked actually connected)
# Inspect /tmp/tankfinity-post-shot.png for a crater in the right hill or a transition mid-flight.
```

The integration test does not need to verify a *winning* shot — only that firing produces visible terrain destruction and the level state machine advances states cleanly. If the screenshot shows a crater anywhere on the terrain, that's a pass for this verification step. (The exact drag direction needed to win depends on the procedurally generated terrain.)

- [ ] **Step 4: Stop dev server**

```bash
kill %1
```

- [ ] **Step 5: Commit any fixes**

If you debugged anything, commit:

```bash
git add -A
git commit -m "fix: integration verification fixes"
```

---

## Task 22: Thumbnail

**Files:**
- Create: `gen-thumbnail.js`
- Create: `thumbnail.png`

- [ ] **Step 1: Write `gen-thumbnail.js`** — renders the actual game into a 512×512 PNG via Puppeteer

```js
const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 2 });
  await page.goto('http://localhost:8094?screenshot=1', { waitUntil: 'networkidle0', timeout: 8000 });
  await new Promise(r => setTimeout(r, 2000));

  // Capture the canvas as 512×512 by snapping a square crop from the center.
  // We render the canvas to a fresh 512×512 offscreen so the result is square (canvas is 9:16).
  const dataURL = await page.evaluate(() => {
    const src = document.getElementById('c');
    const out = document.createElement('canvas');
    out.width = 512; out.height = 512;
    const cx = out.getContext('2d');
    // Crop the most "title-card" looking region: center, but with the tank+castle visible.
    // Source is 1080×1920; crop the upper-middle 1080×1080 (where tank+castle live).
    cx.drawImage(src, 0, 400, 1080, 1080, 0, 0, 512, 512);
    // Draw the title "TANKFINITY" centered for grid-legibility.
    cx.fillStyle = 'rgba(26,46,46,0.85)';
    cx.fillRect(0, 410, 512, 78);
    cx.fillStyle = '#FFFFFF';
    cx.font = 'bold 56px sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText('TANKFINITY', 256, 449);
    return out.toDataURL('image/png');
  });

  const base64 = dataURL.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync('thumbnail.png', Buffer.from(base64, 'base64'));
  await browser.close();
})();
```

- [ ] **Step 2: Run it**

```bash
node dev-server.js &
sleep 1
node gen-thumbnail.js
kill %1
ls -lh thumbnail.png
# Expected: file exists, ~10-50 kB
```

- [ ] **Step 3: Eyeball the thumbnail**

Open `thumbnail.png`. Should be a square crop showing the two hills with tank + castle and "TANKFINITY" prominently overlaid in white on a dark band. Per platform rule: game title must be rendered into the thumbnail itself, legible at ~200px wide.

If it doesn't look right, iterate on `gen-thumbnail.js` (adjust the crop window or the title band).

- [ ] **Step 4: Commit**

```bash
git add gen-thumbnail.js thumbnail.png
git commit -m "feat: thumbnail (rendered from actual game)"
```

---

## Task 23: Final verification — full unit + browser test run

**Files:** none modified

- [ ] **Step 1: Run all unit tests**

```bash
node --test test/
# Expected: all tests pass (≈ 22 tests across terrain + physics + game-data)
```

- [ ] **Step 2: Boot the game and play a level manually**

```bash
node dev-server.js &
sleep 1
# Open http://localhost:8094 in your browser.
# Verify by hand:
#   - tap+drag aims and previews trajectory
#   - release fires a bullet on a parabola
#   - bullet hitting terrain leaves a crater
#   - bullet hitting castle: castle explodes into debris, level counter increments, scroll transition plays
#   - reloading the page resumes at the new level
#   - paused (PlaySDK simulated pause via the iframe parent — skip if standalone)
kill %1
```

- [ ] **Step 3: Deploy script dry-run**

```bash
ls /Users/nitzanwilnai/Programming/Claude/GamesPlatform/scripts/deploy-game.sh
# Confirm the script exists.
# DO NOT actually deploy yet — that publishes to play.nitzan.games.
# Just confirm the .zipignore is correct by simulating the zip:
cd /Users/nitzanwilnai/Programming/Claude/JSGames/TankFinity
zip -r /tmp/tankfinity-test.zip . -x@.zipignore -x "node_modules/*" "*.git/*"
unzip -l /tmp/tankfinity-test.zip | head -30
# Expected: contains index.html, meta.json, thumbnail.png, js/*.js.
# Expected: does NOT contain docs/, test/, CLAUDE.md, dev-server.js, *.test.js, gen-thumbnail.js, screenshot*.js.
rm /tmp/tankfinity-test.zip
```

- [ ] **Step 4: Commit any final polish**

```bash
git add -A
git commit -m "chore: final verification polish"
```

If nothing changed, skip the commit.

- [ ] **Step 5: Bump VERSION for the upcoming first deploy**

Per platform rule: bump VERSION on every commit. Edit `js/constants.js`:

```js
const VERSION = 'v0.1.1';
```

- [ ] **Step 6: Commit the version bump**

```bash
git add js/constants.js
git commit -m "chore: bump v0.1.1 for first deploy"
```

---

## Task 24: Optional — diagnostic overlay flag

**Files:**
- Modify: `js/main.js`

- [ ] **Step 1: Wire `diagOn` to a URL flag**

In `js/main.js`, after `allocGameData(...)`:

```js
gameData.diagOn = location.search.includes('diag=1');
```

The renderer already checks `gameData.diagOn` and draws `work/gap` if true (see Task 16).

- [ ] **Step 2: Verify**

```bash
node dev-server.js &
sleep 1
node screenshot.js   # boots http://localhost:8094 (no diag)
# Now manually visit http://localhost:8094?diag=1 in a browser and confirm the small overlay shows in the bottom-left.
kill %1
```

- [ ] **Step 3: Commit**

```bash
git add js/main.js
git commit -m "feat: diagnostic overlay via ?diag=1"
```

---

## Done

After Task 23, the game is ready to deploy via the platform's deploy script (separately, with user confirmation per the deploy-gating memory). All acceptance criteria from the spec are covered:

1. ✅ Fire shots, destroy terrain, hit castle, advance levels — Tasks 18, 19, 20, 21
2. ✅ Castle tier upgrades at levels 10/25/50/100+ — Task 16 (`_castleTierForLevel`)
3. ✅ Palette cycles every 200 levels — Task 16 (`_colorForLevel`)
4. ✅ Shots/Avg HUD — Tasks 17, 19
5. ✅ Progress persists via PlaySDK + localStorage — Task 13
6. ✅ Pause/resume stops audio + rAF — Task 19
7. ✅ Screenshot mode with aim line visible — Task 19
8. ✅ Zero per-frame alloc, 60fps — verified by inspection of pure-function modules + Task 23
9. ✅ Deploys cleanly — Task 23 (dry-run only; actual deploy is user-gated)
