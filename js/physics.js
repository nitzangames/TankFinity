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

function spawnDebris(g, balance, x, y) {
  // Spec velocities (±2 px, [-4,-2] up) match Unity's per-frame math. In this
  // port we integrate in canvas px/s, so scale by ~80 to get a satisfying
  // pop. Range vx ∈ [-160, 160] px/s, vy ∈ [-480, -240] px/s upward.
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    g.debrisAlive[i] = 1;
    g.debrisPosX[i] = x;
    g.debrisPosY[i] = y;
    g.debrisVelX[i] = (Math.random() - 0.5) * 320;
    g.debrisVelY[i] = -(Math.random() * 160 + 160);
    g.debrisRot[i] = 0;
    const angSpd = (Math.random() * 0.05 + 0.05);
    g.debrisAngVel[i] = (Math.random() < 0.5 ? -1 : 1) * angSpd;
    g.debrisCheckColl[i] = 0;
    g.debrisTimer[i] = 0;
  }
}

function stepDebris(g, balance, dt, activeTerrain) {
  for (let i = 0; i < balance.NUM_DEBRIS; i++) {
    if (!g.debrisAlive[i]) continue;
    if (g.debrisTimer[i] > 0) {
      g.debrisTimer[i] -= dt;
      if (g.debrisTimer[i] <= 0) { g.debrisAlive[i] = 0; continue; }
      continue;
    }
    if (activeTerrain.fireCount === 0) g.debrisCheckColl[i] = 1;
    g.debrisPosX[i] += g.debrisVelX[i] * dt;
    g.debrisPosY[i] += g.debrisVelY[i] * dt;
    const gravity = g.debrisCheckColl[i] ? balance.DEBRIS_GRAVITY_FULL : balance.DEBRIS_GRAVITY_GENTLE;
    g.debrisVelY[i] += gravity * dt;
    if (g.debrisVelY[i] > balance.DEBRIS_VEL_TERMINAL) g.debrisVelY[i] = balance.DEBRIS_VEL_TERMINAL;
    g.debrisRot[i] += g.debrisAngVel[i];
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    spawnBullet, despawnBullet, stepBullets, liveBulletCount,
    castleHitTest, previewTrajectory,
    spawnDebris, stepDebris, liveDebrisCount,
  };
}
