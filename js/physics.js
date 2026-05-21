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

function castleHitTest(x, y, castle, radius) {
  const dx = x - castle.x, dy = y - castle.y;
  return (dx*dx + dy*dy) < radius * radius;
}

function previewTrajectory(g, balance, x, y, vx, vy) {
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { spawnBullet, despawnBullet, stepBullets, liveBulletCount, castleHitTest, previewTrajectory };
}
