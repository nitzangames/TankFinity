const test = require('node:test');
const assert = require('node:assert');
const { balance, PALETTE_RGB } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { computeHeights, generateTerrain } = require('../js/terrain.js');
const {
  DIFFICULTY_CYCLE, classifyHeights, targetStarsForSlot, nextMatchingSeed,
} = require('../js/difficulty.js');

// Build a grader that mirrors what the game uses: cheap heights-only path.
function makeGrader(g) {
  const scratch = new Float32Array(balance.TERRAIN_RES);
  return (seed) => {
    computeHeights(scratch, seed, g.randomTable, balance);
    return classifyHeights(scratch, balance.TERRAIN_RES).stars;
  };
}

test('classifyHeights returns a 1..5 star rating for every seed', () => {
  const g = allocGameData(balance);
  const grade = makeGrader(g);
  for (let seed = 0; seed < 200; seed++) {
    const stars = grade(seed);
    assert.ok(stars >= 1 && stars <= 5, `seed ${seed} graded ${stars}`);
  }
});

test('heights-only grading matches full generateTerrain heights', () => {
  const g = allocGameData(balance);
  const t = g.terrains[0];
  const scratch = new Float32Array(balance.TERRAIN_RES);
  for (const seed of [0, 7, 42, 199]) {
    generateTerrain(t, seed, PALETTE_RGB[0], g.randomTable, balance);
    computeHeights(scratch, seed, g.randomTable, balance);
    const a = classifyHeights(t.heights, balance.TERRAIN_RES);
    const b = classifyHeights(scratch, balance.TERRAIN_RES);
    assert.strictEqual(a.stars, b.stars, `seed ${seed} stars differ`);
  }
});

test('targetStarsForSlot walks the cycle and wraps', () => {
  const n = DIFFICULTY_CYCLE.length;
  for (let slot = 0; slot < n * 3; slot++) {
    assert.strictEqual(targetStarsForSlot(slot), DIFFICULTY_CYCLE[slot % n]);
  }
});

test('forward-scan ramp reproduces the target cycle exactly', () => {
  const g = allocGameData(balance);
  const grade = makeGrader(g);
  let cursor = -1;
  for (let slot = 0; slot < 28; slot++) {       // 4 full cycles
    const target = targetStarsForSlot(slot);
    const r = nextMatchingSeed(cursor, target, grade, 5000);
    assert.ok(r.matched, `slot ${slot} fell back to closest (target ${target})`);
    assert.strictEqual(r.stars, target, `slot ${slot} graded ${r.stars}, wanted ${target}`);
    assert.ok(r.seed > cursor, `slot ${slot} seed did not advance`);
    cursor = r.seed;
  }
});

test('forward-scan seeds are strictly increasing and never repeat', () => {
  const g = allocGameData(balance);
  const grade = makeGrader(g);
  const seen = new Set();
  let cursor = -1;
  for (let slot = 0; slot < 50; slot++) {
    const r = nextMatchingSeed(cursor, targetStarsForSlot(slot), grade, 5000);
    assert.ok(!seen.has(r.seed), `seed ${r.seed} repeated`);
    seen.add(r.seed);
    cursor = r.seed;
  }
});

test('_deriveSeeds-style replay is deterministic for a given level', () => {
  // Two independent replays from slot 0 to the same level must agree.
  const replay = (level) => {
    const g = allocGameData(balance);
    const grade = makeGrader(g);
    let prev = -1, seed = -1;
    for (let slot = 0; slot <= level; slot++) {
      seed = nextMatchingSeed(prev, targetStarsForSlot(slot), grade, 5000).seed;
      prev = seed;
    }
    const next = nextMatchingSeed(seed, targetStarsForSlot(level + 1), grade, 5000).seed;
    return { levelSeed: seed, nextLevelSeed: next };
  };
  for (const level of [0, 1, 6, 7, 20]) {
    assert.deepStrictEqual(replay(level), replay(level), `level ${level} not deterministic`);
  }
});

test('incremental advance matches replay-from-zero', () => {
  // Walking slot-by-slot (game runtime path) must land on the same seeds as a
  // fresh replay (load-from-save path) for the same level.
  const g = allocGameData(balance);
  const grade = makeGrader(g);
  const seedForSlot = (slot, after) =>
    nextMatchingSeed(after, targetStarsForSlot(slot), grade, 5000).seed;

  // Incremental: simulate the game advancing levelSeed/nextLevelSeed each kill.
  let levelSeed = seedForSlot(0, -1);
  let nextLevelSeed = seedForSlot(1, levelSeed);
  for (let level = 1; level <= 20; level++) {
    levelSeed = nextLevelSeed;
    nextLevelSeed = seedForSlot(level + 1, levelSeed);

    // Replay-from-zero for this level:
    let prev = -1, seed = -1;
    for (let slot = 0; slot <= level; slot++) { seed = seedForSlot(slot, prev); prev = seed; }
    const replayNext = seedForSlot(level + 1, seed);

    assert.strictEqual(levelSeed, seed, `level ${level} levelSeed mismatch`);
    assert.strictEqual(nextLevelSeed, replayNext, `level ${level} nextLevelSeed mismatch`);
  }
});
