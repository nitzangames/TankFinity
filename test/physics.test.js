const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { spawnBullet, stepBullets, castleHitTest, previewTrajectory } = require('../js/physics.js');
const { spawnDebris, stepDebris, liveDebrisCount } = require('../js/physics.js');

test('spawnBullet returns slot index and marks alive', () => {
  const g = allocGameData(balance);
  const i = spawnBullet(g, 100, 200, 50, -120);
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
  const g = allocGameData(balance);
  // Pin gravity locally so this test stays robust against constant tuning.
  const localBalance = Object.assign({}, balance, { GRAVITY: 1.0 });
  const vy0 = -2.0;
  const i = spawnBullet(g, 100, 500, 1.0, vy0);
  let maxY = 500;
  const dt = 1 / 240;
  // Run for 2 * |vy0| / GRAVITY seconds so we capture the apex.
  const apexT = Math.abs(vy0) / localBalance.GRAVITY;
  const totalSteps = Math.ceil(2 * apexT * 240);
  for (let step = 0; step < totalSteps; step++) {
    stepBullets(g, localBalance, dt);
    if (g.bulletPosY[i] < maxY) maxY = g.bulletPosY[i];
  }
  const apexY = 500 - (vy0 * vy0) / (2 * localBalance.GRAVITY);
  assert.ok(Math.abs(maxY - apexY) < 0.05,
    `apex y = ${maxY}, expected near ${apexY}`);
});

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
  previewTrajectory(g, balance, 100, 500, 200, -400);
  for (let i = 0; i < balance.PREVIEW_DOTS; i++) {
    assert.ok(!Number.isNaN(g.previewDotsX[i]));
    assert.ok(!Number.isNaN(g.previewDotsY[i]));
  }
  for (let i = 1; i < balance.PREVIEW_DOTS; i++) {
    assert.ok(g.previewDotsX[i] > g.previewDotsX[i-1],
      `dot ${i} x=${g.previewDotsX[i]} not > prev ${g.previewDotsX[i-1]}`);
  }
});

test('spawnDebris fills the pool', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  assert.strictEqual(liveDebrisCount(g), balance.NUM_DEBRIS);
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    assert.strictEqual(g.debrisAlive[i], 1);
  }
});

test('stepDebris applies gravity (canvas-y down: vy increases)', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  const vyBefore = g.debrisVelY[0];
  const dummyTerrain = { fireCount: 1, heights: new Float32Array(balance.TERRAIN_RES), pixels: new Uint8ClampedArray(0), heightsDirty: false };
  stepDebris(g, balance, 0.1, dummyTerrain);
  assert.ok(g.debrisVelY[0] > vyBefore, `vy should increase under gravity (was ${vyBefore}, is ${g.debrisVelY[0]})`);
});

test('stepDebris caps downward velocity at DEBRIS_VEL_TERMINAL', () => {
  const g = allocGameData(balance);
  spawnDebris(g, balance, 500, 200);
  g.debrisVelY[0] = 999;
  const dummyTerrain = { fireCount: 0, heights: new Float32Array(balance.TERRAIN_RES), pixels: new Uint8ClampedArray(0), heightsDirty: false };
  stepDebris(g, balance, 0.01, dummyTerrain);
  assert.ok(g.debrisVelY[0] <= balance.DEBRIS_VEL_TERMINAL,
    `velY = ${g.debrisVelY[0]} exceeds terminal ${balance.DEBRIS_VEL_TERMINAL}`);
});
