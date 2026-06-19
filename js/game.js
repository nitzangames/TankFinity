// game.js — drives state transitions each frame.

// --- Difficulty ramp: progression slot → terrain seed ------------------------
// currentLevel is the player's progression slot (saved; drives color, castle
// tier, HUD). The terrain SHAPE comes from a separate seed chosen by forward-
// scanning until a seed grades at the slot's target star rating (difficulty.js).

// Grade a seed cheaply — heights only, no 512×512 pixel fill.
function _gradeSeed(gameData, balance, seed) {
  computeHeights(gameData.gradeHeights, seed, gameData.randomTable, balance);
  return classifyHeights(gameData.gradeHeights, balance.TERRAIN_RES).stars;
}

// "★★★☆☆" for an n-star rating. Called only on level transitions, not per frame.
function _starsText(n) {
  return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
}

// First seed strictly after `afterSeed` whose grade matches the slot's target.
function _seedForSlot(gameData, balance, slot, afterSeed) {
  const target = targetStarsForSlot(slot);
  return nextMatchingSeed(afterSeed, target, (s) => _gradeSeed(gameData, balance, s)).seed;
}

// (Re)derive levelSeed + nextLevelSeed for `level` by replaying the forward-scan
// cursor from slot 0 (it's cumulative). Cheap heights-only grading, a handful of
// scans per slot; called on (re)start from saved progress, not per frame.
function _deriveSeeds(gameData, balance, level) {
  let prev = -1, seed = -1;
  for (let slot = 0; slot <= level; slot++) {
    seed = _seedForSlot(gameData, balance, slot, prev);
    prev = seed;
  }
  gameData.levelSeed = seed;
  gameData.nextLevelSeed = _seedForSlot(gameData, balance, level + 1, seed);
}

function startLevel(gameData, balance) {
  const ai = gameData.activeTerrainIdx;
  const oi = (ai + 1) % 2;

  const active = gameData.terrains[ai];
  const next   = gameData.terrains[oi];

  // Resolve which seeds back the current level and the upcoming one.
  _deriveSeeds(gameData, balance, gameData.currentLevel);
  gameData.levelStarsText     = _starsText(_gradeSeed(gameData, balance, gameData.levelSeed));
  gameData.nextLevelStarsText = _starsText(_gradeSeed(gameData, balance, gameData.nextLevelSeed));

  const colorThis = _colorForLevel(gameData.currentLevel, PALETTE_RGB);
  generateTerrain(active, gameData.levelSeed,     colorThis, gameData.randomTable, balance);
  generateTerrain(next,   gameData.nextLevelSeed, _colorForLevel(gameData.currentLevel + 1, PALETTE_RGB),
                  gameData.randomTable, balance);

  active.worldX = balance.CANVAS_W / 2;
  next.worldX   = balance.CANVAS_W * 1.5;

  _placeEntities(gameData, balance, ai);
  _placeEntities(gameData, balance, oi);

  gameData.castle[ai].alive = true;
  gameData.castle[oi].alive = true;

  gameData.state = 'READY_FOR_INPUT';
}

function _placeEntities(gameData, balance, terrainIdx) {
  const t = gameData.terrains[terrainIdx];
  const xFracTank   = balance.TANK_X_FRAC;
  const xFracCastle = balance.CASTLE_X_FRAC;
  const topRowTank   = getYForX(t, xFracTank,   balance);
  const topRowCastle = getYForX(t, xFracCastle, balance);
  const xT = (t.worldX - balance.CANVAS_W / 2) + xFracTank   * balance.CANVAS_W;
  const xC = (t.worldX - balance.CANVAS_W / 2) + xFracCastle * balance.CANVAS_W;
  const yT = balance.TERRAIN_AREA_TOP_Y + (topRowTank   / balance.TERRAIN_RES) * balance.TERRAIN_AREA_H;
  const yC = balance.TERRAIN_AREA_TOP_Y + (topRowCastle / balance.TERRAIN_RES) * balance.TERRAIN_AREA_H;
  gameData.tank[terrainIdx].x = xT;
  gameData.tank[terrainIdx].y = yT;
  gameData.castle[terrainIdx].x = xC;
  gameData.castle[terrainIdx].y = yC;
}

function tick(gameData, balance, dt) {
  if (gameData.state === 'FIRING')         _tickFiring(gameData, balance, dt);
  else if (gameData.state === 'EXPLOSION') _tickExplosion(gameData, balance, dt);
  else if (gameData.state === 'DROP_SAND') _tickDropSand(gameData, balance, dt);
  else if (gameData.state === 'SCROLL')    _tickScroll(gameData, balance, dt);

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

  // Local boolean is named `shouldExplode` to avoid shadowing the global `explode` function from terrain.js.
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
      const xFrac = (x - (active.worldX - balance.CANVAS_W / 2)) / balance.CANVAS_W;
      const yFrac = 1 - (y - balance.TERRAIN_AREA_TOP_Y) / balance.TERRAIN_AREA_H;
      if (xFrac > 0 && xFrac < 1 && yFrac > 0 && yFrac < 1 && checkCollision(active, xFrac, yFrac, balance)) {
        shouldExplode = true;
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
      const yFrac = 1 - (y - balance.TERRAIN_AREA_TOP_Y) / balance.TERRAIN_AREA_H;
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
  const tk = gameData.tank[ai];
  const cs = gameData.castle[ai];
  const xFracTank   = balance.TANK_X_FRAC;
  const xFracCastle = balance.CASTLE_X_FRAC;
  const topRowTank   = getYForX(active, xFracTank,   balance);
  const topRowCastle = getYForX(active, xFracCastle, balance);
  const targetTankY   = balance.TERRAIN_AREA_TOP_Y + (topRowTank   / balance.TERRAIN_RES) * balance.TERRAIN_AREA_H;
  const targetCastleY = balance.TERRAIN_AREA_TOP_Y + (topRowCastle / balance.TERRAIN_RES) * balance.TERRAIN_AREA_H;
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
    const oldActive = gameData.activeTerrainIdx;
    const newActive = (oldActive + 1) % 2;
    // The terrain becoming active represents the level the player is now on
    // (currentLevel — already incremented in _destroyCastle). The terrain we
    // recycle (oldActive) becomes the next upcoming level, currentLevel + 1.
    const oldT = gameData.terrains[oldActive];
    const nextLevel = gameData.currentLevel + 1;
    const color = _colorForLevel(nextLevel, PALETTE_RGB);
    generateTerrain(oldT, gameData.nextLevelSeed, color, gameData.randomTable, balance);
    oldT.worldX = gameData.terrains[newActive].worldX + balance.CANVAS_W;
    _placeEntities(gameData, balance, oldActive);
    gameData.castle[oldActive].alive = true;
    _placeEntities(gameData, balance, newActive);
    gameData.activeTerrainIdx = newActive;
    gameData.state = 'READY_FOR_INPUT';
  }
}

function _destroyCastle(gameData, balance) {
  const ai = gameData.activeTerrainIdx;
  const cs = gameData.castle[ai];
  cs.alive = false;
  gameData.currentLevel++;
  // Advance the ramp cursor: the level we move to is backed by the seed we had
  // queued as "next"; queue a fresh next-seed for the upcoming level. (The
  // off-screen terrain shown after the scroll was already generated from this
  // same nextLevelSeed in the previous startLevel/scroll, so they stay in sync.)
  gameData.levelSeed = gameData.nextLevelSeed;
  gameData.nextLevelSeed = _seedForSlot(gameData, balance, gameData.currentLevel + 1, gameData.levelSeed);
  // Difficulty readout: the incoming level inherits the rating we'd queued; grade
  // the new upcoming level once here (not per frame).
  gameData.levelStarsText = gameData.nextLevelStarsText;
  gameData.nextLevelStarsText = _starsText(_gradeSeed(gameData, balance, gameData.nextLevelSeed));
  gameData.currentShots += gameData.shotsThisLevel;
  gameData.shotsThisLevel = 0;
  // Refresh HUD strings now — otherwise "Shots: N +M" stays visible through the
  // SCROLL animation even though shotsThisLevel was reset and currentShots
  // already absorbed M.
  const extra = gameData.shotsThisLevel > 0 ? ` +${gameData.shotsThisLevel}` : '';
  gameData.shotsHudText = `Shots:\n${gameData.currentShots}${extra}`;
  gameData.avgHudText = gameData.currentLevel > 0
    ? `Avg:\n${(gameData.currentShots / gameData.currentLevel).toFixed(2)}`
    : 'Avg:\n';
  saveProgress(gameData);
  spawnDebris(gameData, balance, cs.x, cs.y - 40);
  sfxCastle();
}
