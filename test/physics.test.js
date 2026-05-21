const test = require('node:test');
const assert = require('node:assert');
const { balance } = require('../js/constants.js');
const { allocGameData } = require('../js/game-data.js');
const { spawnBullet, stepBullets } = require('../js/physics.js');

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
  const i = spawnBullet(g, 100, 500, 1.0, -2.0);
  const localBalance = Object.assign({}, balance);
  let maxY = 500;
  const dt = 1 / 240;
  for (let step = 0; step < 2 * 240; step++) {
    stepBullets(g, localBalance, dt);
    if (g.bulletPosY[i] < maxY) maxY = g.bulletPosY[i];
  }
  const apexY = 500 - 2.0;
  assert.ok(Math.abs(maxY - apexY) < 0.05,
    `apex y = ${maxY}, expected near ${apexY}`);
});
