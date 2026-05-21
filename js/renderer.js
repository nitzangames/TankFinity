const RENDERER = {
  ctx: null,
  sprites: {
    tankBody: null,
    tankTurret: null,
    castle: [],
    castleDestroyed: null,
    debris: [],
    aimStart: null,
    aimEnd: null,
    bullet: null,
    previewDot: null,
  },
};

async function initRenderer(canvas, gameData, balance) {
  RENDERER.ctx = canvas.getContext('2d');

  // Build each terrain's offscreen + ImageData wrapping its existing pixel buffer
  for (const t of gameData.terrains) {
    t.offscreen = document.createElement('canvas');
    t.offscreen.width = balance.TERRAIN_RES;
    t.offscreen.height = balance.TERRAIN_RES;
    t.offscreenCtx = t.offscreen.getContext('2d');
    t.imageData = new ImageData(t.pixels, balance.TERRAIN_RES, balance.TERRAIN_RES);
  }

  await _loadAllSprites();
  _buildPreviewDot();
}

function _newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function _loadImage(src) {
  const img = new Image();
  img.src = src;
  return img;
}

function _allLoaded(images) {
  return Promise.all(images.map(img => img.complete && img.naturalWidth > 0
    ? Promise.resolve()
    : new Promise(res => { img.onload = res; img.onerror = res; })));
}

function _loadAllSprites() {
  const sprites = RENDERER.sprites;
  sprites.tankBody   = _loadImage('assets/tank-body.png');
  sprites.tankTurret = _loadImage('assets/tank-turret.png');
  sprites.castle = [];
  for (let i = 1; i <= 19; i++) {
    sprites.castle.push(_loadImage(`assets/castle-${i}.png`));
  }
  sprites.castleDestroyed = _loadImage('assets/castle-destroyed.png');
  sprites.debris = [];
  for (let i = 1; i <= 4; i++) {
    sprites.debris.push(_loadImage(`assets/debris-${i}.png`));
  }
  sprites.aimStart = _loadImage('assets/aim-circle.png');
  sprites.aimEnd   = _loadImage('assets/aim-arrow.png');
  sprites.bullet   = _loadImage('assets/bullet.png');

  return _allLoaded([
    sprites.tankBody,
    sprites.tankTurret,
    ...sprites.castle,
    sprites.castleDestroyed,
    ...sprites.debris,
    sprites.aimStart,
    sprites.aimEnd,
    sprites.bullet,
  ]);
}

function _buildPreviewDot() {
  const dot = _newCanvas(16, 16);
  const dx = dot.getContext('2d');
  dx.fillStyle = '#1A2E2E';
  dx.beginPath(); dx.arc(8, 8, 6, 0, Math.PI * 2); dx.fill();
  RENDERER.sprites.previewDot = dot;
}

function buildCastleFlagSprite(level) {
  const flag = _newCanvas(72, 40);
  const fx = flag.getContext('2d');
  fx.fillStyle = '#1A2E2E';
  fx.fillRect(0, 0, 72, 36);
  fx.fillStyle = '#FFFFFF';
  fx.textAlign = 'center';
  fx.textBaseline = 'middle';
  fx.font = 'bold 28px sans-serif';
  fx.fillText(String(level + 1), 36, 18);
  return flag;
}

// --- Per-frame draw ---

function _colorForLevel(level, palette) {
  const idx = (level / balance.COLOR_MULTIPLIER) | 0;
  const c1 = palette[idx % palette.length];
  const c2 = palette[(idx + 1) % palette.length];
  const pct = (level % balance.COLOR_MULTIPLIER) / balance.COLOR_MULTIPLIER;
  return [
    (c1[0] * (1 - pct) + c2[0] * pct) | 0,
    (c1[1] * (1 - pct) + c2[1] * pct) | 0,
    (c1[2] * (1 - pct) + c2[2] * pct) | 0,
  ];
}

function _castleTierForLevel(level) {
  // Matches Unity's BoardVisual.ShowCastle exactly: castles only change at milestones.
  if (level === 9)  return 1;
  if (level === 24) return 2;
  if (level === 49) return 3;
  if (level > 0 && (level + 1) % 100 === 0) {
    return (Math.floor((level + 1) / 100) + 3) % 19;   // 19 castles total
  }
  return 0;
}

function _blitTerrainIfDirty(terrain) {
  if (!terrain.dirty) return;
  terrain.offscreenCtx.putImageData(terrain.imageData, 0, 0);
  terrain.dirty = false;
}

function render(gameData, balance) {
  const ctx = RENDERER.ctx;
  const W = balance.CANVAS_W, H = balance.CANVAS_H;
  const color = _colorForLevel(gameData.currentLevel, PALETTE_RGB);

  // 1) Sky
  const skyR = Math.min(255, (color[0] * 1.3) | 0);
  const skyG = Math.min(255, (color[1] * 1.3) | 0);
  const skyB = Math.min(255, (color[2] * 1.3) | 0);
  ctx.fillStyle = `rgb(${skyR},${skyG},${skyB})`;
  ctx.fillRect(0, 0, W, H);

  // 2 & 3) Terrains
  for (let ti = 0; ti < 2; ti++) {
    const t = gameData.terrains[ti];
    _blitTerrainIfDirty(t);
    ctx.drawImage(t.offscreen, t.worldX - W / 2, balance.TERRAIN_AREA_TOP_Y, W, balance.TERRAIN_AREA_H);
  }

  // 4) Ground band
  const grR = (color[0] * 0.75) | 0, grG = (color[1] * 0.75) | 0, grB = (color[2] * 0.75) | 0;
  ctx.fillStyle = `rgb(${grR},${grG},${grB})`;
  ctx.fillRect(0, balance.TERRAIN_AREA_TOP_Y + balance.TERRAIN_AREA_H, W, H - (balance.TERRAIN_AREA_TOP_Y + balance.TERRAIN_AREA_H));

  // 5) Tanks
  // Aspect-preserving sprite math derived from source PNG dimensions
  // (tank-body: 256x115, tank-turret: 192x26). Targets a body display width
  // of 144 px and turret display width of 96 px.
  const tankBodySprite = RENDERER.sprites.tankBody;
  const tankTurretSprite = RENDERER.sprites.tankTurret;
  const bodyW = 144;
  const bodyH = bodyW * (tankBodySprite.naturalHeight / tankBodySprite.naturalWidth);
  const turretW = 96;
  const turretH = turretW * (tankTurretSprite.naturalHeight / tankTurretSprite.naturalWidth);
  // Pivot of the turret (in source pixels): roughly (8, 13) for a 192x26 sprite
  // — base at the LEFT, vertical center. Scaled to display dims:
  const turretPivotX = turretW * (8 / tankTurretSprite.naturalWidth);
  const turretPivotY = turretH * (13 / tankTurretSprite.naturalHeight);
  for (let ti = 0; ti < 2; ti++) {
    const tk = gameData.tank[ti];
    if (tk.x < -200 || tk.x > W + 200) continue;
    ctx.save();
    ctx.translate(tk.x, tk.y);
    // Body centered on tank position.
    ctx.drawImage(tankBodySprite, -bodyW / 2, -bodyH / 2, bodyW, bodyH);
    // Turret mounts slightly inside the top of the hull (overlap by 8 px).
    ctx.save();
    ctx.translate(0, -bodyH / 2 + 8);
    ctx.rotate(tk.turretAngleRad);
    // Draw so that the turret's left-center pivot sits at the rotation origin.
    ctx.drawImage(tankTurretSprite, -turretPivotX, -turretPivotY, turretW, turretH);
    ctx.restore();
    ctx.restore();
  }

  // 6) Castles
  // Castle PNGs are 256x256 squares. Display at 200x200 with the bottom
  // aligned to cs.y, then shifted up by 30 px (matches prior offset style).
  const CASTLE_W = 200;
  const CASTLE_H = 200;
  for (let ti = 0; ti < 2; ti++) {
    const cs = gameData.castle[ti];
    if (!cs.alive) continue;
    if (cs.x < -200 || cs.x > W + 200) continue;
    const tier = _castleTierForLevel(gameData.currentLevel);
    const sp = RENDERER.sprites.castle[tier];
    ctx.drawImage(sp, cs.x - CASTLE_W / 2, cs.y - CASTLE_H + 30, CASTLE_W, CASTLE_H);
    if (cs.flagSprite) {
      ctx.drawImage(cs.flagSprite, cs.x - cs.flagSprite.width / 2, cs.y - CASTLE_H - 8);
    }
  }

  // 7) Bullets (bullet.png is 64x64 square; display 28x28)
  const bulletW = 28, bulletH = 28;
  for (let i = 0; i < gameData.bulletAlive.length; i++) {
    if (!gameData.bulletAlive[i]) continue;
    ctx.drawImage(RENDERER.sprites.bullet, gameData.bulletPosX[i] - bulletW / 2, gameData.bulletPosY[i] - bulletH / 2, bulletW, bulletH);
  }

  // 8) Debris (debris-*.png is 128x160, aspect 0.8; display 28 wide)
  const debrisSprite0 = RENDERER.sprites.debris[0];
  const debrisW = 28;
  const debrisH = debrisW * (debrisSprite0.naturalHeight / debrisSprite0.naturalWidth);
  for (let i = 0; i < gameData.debrisAlive.length; i++) {
    if (!gameData.debrisAlive[i]) continue;
    ctx.save();
    ctx.translate(gameData.debrisPosX[i], gameData.debrisPosY[i]);
    ctx.rotate(gameData.debrisRot[i]);
    ctx.drawImage(RENDERER.sprites.debris[i % 4], -debrisW / 2, -debrisH / 2, debrisW, debrisH);
    ctx.restore();
  }

  // 9) Aim line + preview dots (aim-circle / aim-arrow are 256x256 squares)
  if (gameData.aimVisible) {
    const aimCircleW = 56, aimCircleH = 56;
    ctx.drawImage(RENDERER.sprites.aimStart, gameData.pointerDownX - aimCircleW / 2, gameData.pointerDownY - aimCircleH / 2, aimCircleW, aimCircleH);
    if (gameData.previewVisible) {
      for (let i = 0; i < balance.PREVIEW_DOTS; i++) {
        ctx.drawImage(RENDERER.sprites.previewDot, gameData.previewDotsX[i] - 8, gameData.previewDotsY[i] - 8);
      }
      ctx.strokeStyle = 'rgba(26, 46, 46, 0.6)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(gameData.pointerDownX, gameData.pointerDownY);
      ctx.lineTo(gameData.pointerX, gameData.pointerY);
      ctx.stroke();
      const dx = gameData.pointerX - gameData.pointerDownX;
      const dy = gameData.pointerY - gameData.pointerDownY;
      const angle = Math.atan2(dy, dx);
      const aimArrowW = 56, aimArrowH = 56;
      ctx.save();
      ctx.translate(gameData.pointerX, gameData.pointerY);
      ctx.rotate(angle + Math.PI / 2);
      ctx.drawImage(RENDERER.sprites.aimEnd, -aimArrowW / 2, -aimArrowH / 2, aimArrowW, aimArrowH);
      ctx.restore();
    }
  }

  // 10) HUD text
  ctx.fillStyle = '#1A2E2E';
  ctx.textBaseline = 'top';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'left';
  const shotsLines = gameData.shotsHudText.split('\n');
  ctx.fillText(shotsLines[0], 28, 28);
  ctx.fillText(shotsLines[1] || '', 28, 80);

  ctx.textAlign = 'right';
  const avgLines = gameData.avgHudText.split('\n');
  ctx.fillText(avgLines[0], W - 28, 28);
  ctx.fillText(avgLines[1] || '', W - 28, 80);

  ctx.font = '21px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(26, 46, 46, 0.5)';
  ctx.fillText(VERSION, W / 2, H - 32);

  if (gameData.diagOn) {
    ctx.font = '24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`work=${gameData.workMs.toFixed(1)}ms gap=${gameData.gapMs.toFixed(1)}ms`, 28, H - 64);
  }
}
