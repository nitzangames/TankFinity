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
