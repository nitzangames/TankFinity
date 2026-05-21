const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { generateTerrain, getYForX, recomputeHeights } = require('../js/terrain.js');
const { checkCollision } = require('../js/terrain.js');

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

test('getYForX returns row of topmost solid pixel; matches heights[] cache', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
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
  t.heights.fill(0);
  t.heightsDirty = true;
  recomputeHeights(t, balance);
  assert.strictEqual(t.heightsDirty, false);
  for (let col = 0; col < balance.TERRAIN_RES; col++) {
    assert.ok(t.heights[col] >= 0 && t.heights[col] < balance.TERRAIN_RES);
  }
});

test('checkCollision returns true above terrain, false below', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  for (const xFrac of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const col = (xFrac * balance.TERRAIN_RES) | 0;
    const top = t.heights[col];
    const yFracAir   = 1 - (top - 5) / balance.TERRAIN_RES;
    const yFracSolid = 1 - (top + 5) / balance.TERRAIN_RES;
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

const { explode } = require('../js/terrain.js');

test('explode punches a hole + adds fire pixels at center', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  generateTerrain(t, 0, [60, 181, 158], g.randomTable, balance);
  const col = 256;
  const row = t.heights[col] + 60;
  const xFrac = col / balance.TERRAIN_RES;
  const yFrac = 1 - row / balance.TERRAIN_RES;
  const radius = balance.BULLET_RADIUS_PX;
  assert.strictEqual(checkCollision(t, xFrac, yFrac, balance), true);
  explode(t, xFrac, yFrac, radius, balance);
  assert.strictEqual(t.dirty, true);
  assert.strictEqual(t.heightsDirty, true);
  const expectedMin = Math.floor(Math.PI * radius * radius * 0.5);
  assert.ok(t.fireCount >= expectedMin,
    `fireCount ${t.fireCount} too low (expected >= ${expectedMin})`);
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
  for (let i = 0; i < 60; i++) tickFire(t, 0.01);
  assert.strictEqual(t.fireCount, 0, 'all fire pixels expired');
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

const { dropSand } = require('../js/terrain.js');

test('dropSand: a floating pixel falls down toward solid ground', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  for (let i = 3; i < t.pixels.length; i += 4) t.pixels[i] = 0;
  const col = 100;
  const colOff = col * balance.TERRAIN_RES;
  for (let row = balance.TERRAIN_RES - 50; row < balance.TERRAIN_RES; row++) {
    const p = (colOff + row) * 4;
    t.pixels[p] = 100; t.pixels[p+1] = 100; t.pixels[p+2] = 100; t.pixels[p+3] = 255;
  }
  const floatingRow = 20;
  const fp = (colOff + floatingRow) * 4;
  t.pixels[fp] = 255; t.pixels[fp+1] = 0; t.pixels[fp+2] = 0; t.pixels[fp+3] = 255;
  t.heightsDirty = true;

  let moved = true, iterations = 0;
  while (moved && iterations < 1000) {
    moved = dropSand(t, balance);
    iterations++;
  }
  assert.ok(iterations < 1000, 'dropSand should converge');
  assert.strictEqual(t.pixels[fp + 3], 0, 'original floating pixel position should be empty');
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
  for (let i = 0; i < 10; i++) dropSand(t, balance);
  const moved = dropSand(t, balance);
  assert.strictEqual(moved, false);
});
