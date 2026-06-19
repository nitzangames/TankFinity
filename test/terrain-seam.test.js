const test = require('node:test');
const assert = require('node:assert');
const { balance, PALETTE_RGB } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { generateTerrain } = require('../js/terrain.js');
const { classifyHeights: classify } = require('../js/difficulty.js');

const RES = balance.TERRAIN_RES;
const RIGHT = RES - 1;

// The difficulty ramp puts NON-consecutive seeds next to each other on screen.
// For the scroll transition to be seamless, the incoming (right) tile's left
// edge must equal the outgoing (left) tile's right edge.
test('adjacent non-consecutive tiles join seamlessly when joinLeftRow is passed', () => {
  const g = allocGameData(balance);
  const left = g.terrains[0], right = g.terrains[1];

  // Two seeds that are NOT consecutive (what the ramp actually produces).
  const seedLeft = 9, seedRight = 24;
  generateTerrain(left, seedLeft, PALETTE_RGB[0], g.randomTable, balance);
  // Generate the right tile joined to the left tile's right edge.
  generateTerrain(right, seedRight, PALETTE_RGB[0], g.randomTable, balance, left.heights[RIGHT]);

  assert.strictEqual(
    right.heights[0], left.heights[RIGHT],
    'right tile left edge must match left tile right edge (no seam cliff)'
  );
});

test('without joinLeftRow, non-consecutive tiles still mismatch (documents the bug)', () => {
  const g = allocGameData(balance);
  const left = g.terrains[0], right = g.terrains[1];
  generateTerrain(left, 9, PALETTE_RGB[0], g.randomTable, balance);
  generateTerrain(right, 24, PALETTE_RGB[0], g.randomTable, balance); // no join
  assert.notStrictEqual(right.heights[0], left.heights[RIGHT]);
});

test('consecutive tiles already tiled (original invariant preserved)', () => {
  const g = allocGameData(balance);
  const left = g.terrains[0], right = g.terrains[1];
  generateTerrain(left, 5, PALETTE_RGB[0], g.randomTable, balance);
  generateTerrain(right, 6, PALETTE_RGB[0], g.randomTable, balance); // consecutive, no join needed
  // Left edge of N+1 is exact; right edge of N is the Bezier near-end — within 1 row.
  assert.ok(Math.abs(right.heights[0] - left.heights[RIGHT]) <= 1);
});

test('joinLeftRow only touches the left margin — difficulty grade is unchanged', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0], joined = g.terrains[1];
  generateTerrain(t, 24, PALETTE_RGB[0], g.randomTable, balance);
  const pristineStars = classify(t.heights, RES).stars;

  // Regenerate seed 24 joined to an arbitrary edge; grade must not change,
  // because classification samples cols 96..416, not the joined left margin.
  generateTerrain(joined, 24, PALETTE_RGB[0], g.randomTable, balance, 200);
  const joinedStars = classify(joined.heights, RES).stars;
  assert.strictEqual(joinedStars, pristineStars);
  // And the interior past the first section is identical.
  for (let col = 96; col < RES; col++) {
    assert.strictEqual(joined.heights[col], t.heights[col], `interior differs at col ${col}`);
  }
});
