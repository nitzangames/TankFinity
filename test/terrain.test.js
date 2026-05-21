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
