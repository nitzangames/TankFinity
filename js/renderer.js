const RENDERER = {
  ctx: null,
  sprites: {
    tankBody: null,
    tankTurret: null,
    castle: [],
    aimStart: null,
    aimEnd: null,
    previewDot: null,
  },
};

function initRenderer(canvas, gameData, balance) {
  RENDERER.ctx = canvas.getContext('2d');

  // Build each terrain's offscreen + ImageData wrapping its existing pixel buffer
  for (const t of gameData.terrains) {
    t.offscreen = document.createElement('canvas');
    t.offscreen.width = balance.TERRAIN_RES;
    t.offscreen.height = balance.TERRAIN_RES;
    t.offscreenCtx = t.offscreen.getContext('2d');
    t.imageData = new ImageData(t.pixels, balance.TERRAIN_RES, balance.TERRAIN_RES);
  }

  _buildTankSprites();
  _buildCastleSprites();
  _buildAimSprites();
}

function _newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function _buildTankSprites() {
  const body = _newCanvas(144, 84);
  const bx = body.getContext('2d');
  bx.fillStyle = '#1A2E2E';
  bx.fillRect(0, 56, 144, 24);
  bx.beginPath();
  for (let i = 0; i < 5; i++) bx.arc(20 + i * 26, 72, 10, 0, Math.PI * 2);
  bx.fill();
  bx.beginPath();
  bx.moveTo(16, 56);
  bx.lineTo(128, 56);
  bx.lineTo(110, 32);
  bx.lineTo(34, 32);
  bx.closePath();
  bx.fill();
  RENDERER.sprites.tankBody = body;

  const tur = _newCanvas(80, 32);
  const tx = tur.getContext('2d');
  tx.fillStyle = '#1A2E2E';
  tx.beginPath();
  tx.arc(8, 16, 14, 0, Math.PI * 2);
  tx.fill();
  tx.fillRect(8, 11, 60, 10);
  RENDERER.sprites.tankTurret = tur;
}

function _buildCastleSprites() {
  RENDERER.sprites.castle = [];
  for (let tier = 0; tier < 5; tier++) {
    const w = 240, h = 280;
    const c = _newCanvas(w, h);
    const cx = c.getContext('2d');
    cx.fillStyle = '#1A2E2E';
    if (tier === 0) {
      cx.fillRect(80, 200, 80, 60);
      cx.fillRect(116, 100, 8, 100);
    } else if (tier === 1) {
      cx.fillRect(60, 160, 120, 100);
      cx.fillRect(72, 130, 24, 30);
      cx.fillRect(108, 130, 24, 30);
      cx.fillRect(144, 130, 24, 30);
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(108, 200, 24, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 90, 8, 50);
    } else if (tier === 2) {
      cx.fillRect(40, 140, 160, 120);
      for (let i = 0; i < 6; i++) cx.fillRect(40 + i * 28, 110, 18, 30);
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(102, 200, 36, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 70, 8, 50);
    } else if (tier === 3) {
      cx.fillRect(60, 160, 120, 100);
      cx.fillRect(20, 100, 50, 160);
      cx.fillRect(170, 100, 50, 160);
      cx.beginPath(); cx.moveTo(20, 100); cx.lineTo(45, 70); cx.lineTo(70, 100); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(170, 100); cx.lineTo(195, 70); cx.lineTo(220, 100); cx.closePath(); cx.fill();
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(102, 200, 36, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(116, 50, 8, 50);
    } else {
      cx.fillRect(40, 140, 160, 120);
      cx.fillRect(10, 90, 60, 170);
      cx.fillRect(170, 90, 60, 170);
      cx.fillRect(95, 60, 50, 200);
      cx.beginPath(); cx.moveTo(10, 90); cx.lineTo(40, 50); cx.lineTo(70, 90); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(170, 90); cx.lineTo(200, 50); cx.lineTo(230, 90); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(95, 60); cx.lineTo(120, 20); cx.lineTo(145, 60); cx.closePath(); cx.fill();
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(110, 200, 20, 60);
      cx.fillStyle = '#1A2E2E';
      cx.fillRect(118, 0, 4, 30);
    }
    RENDERER.sprites.castle.push(c);
  }
}

function _buildAimSprites() {
  const start = _newCanvas(48, 48);
  const sx = start.getContext('2d');
  sx.fillStyle = '#1A2E2E';
  sx.beginPath(); sx.arc(24, 24, 12, 0, Math.PI * 2); sx.fill();
  RENDERER.sprites.aimStart = start;

  const end = _newCanvas(48, 48);
  const ex = end.getContext('2d');
  ex.fillStyle = '#1A2E2E';
  ex.beginPath(); ex.moveTo(24, 4); ex.lineTo(40, 32); ex.lineTo(8, 32); ex.closePath(); ex.fill();
  RENDERER.sprites.aimEnd = end;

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
  if (level <  9) return 0;
  if (level < 24) return 1;
  if (level < 49) return 2;
  if (level < 99) return 3;
  return 4;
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
    ctx.drawImage(t.offscreen, t.worldX - W / 2, 0, W, H);
  }

  // 4) Ground band
  const grR = (color[0] * 0.75) | 0, grG = (color[1] * 0.75) | 0, grB = (color[2] * 0.75) | 0;
  ctx.fillStyle = `rgb(${grR},${grG},${grB})`;
  ctx.fillRect(0, H - 200, W, 200);

  // 5) Tanks
  for (let ti = 0; ti < 2; ti++) {
    const tk = gameData.tank[ti];
    if (tk.x < -200 || tk.x > W + 200) continue;
    ctx.save();
    ctx.translate(tk.x, tk.y);
    ctx.drawImage(RENDERER.sprites.tankBody, -72, -42);
    ctx.save();
    ctx.translate(0, -38);
    ctx.rotate(tk.turretAngleRad);
    ctx.drawImage(RENDERER.sprites.tankTurret, -8, -16);
    ctx.restore();
    ctx.restore();
  }

  // 6) Castles
  for (let ti = 0; ti < 2; ti++) {
    const cs = gameData.castle[ti];
    if (!cs.alive) continue;
    if (cs.x < -200 || cs.x > W + 200) continue;
    const tier = _castleTierForLevel(gameData.currentLevel);
    const sp = RENDERER.sprites.castle[tier];
    ctx.drawImage(sp, cs.x - sp.width / 2, cs.y - sp.height + 30);
    if (cs.flagSprite) {
      ctx.drawImage(cs.flagSprite, cs.x - cs.flagSprite.width / 2, cs.y - sp.height - 8);
    }
  }

  // 7) Bullets
  ctx.fillStyle = '#1A2E2E';
  for (let i = 0; i < gameData.bulletAlive.length; i++) {
    if (!gameData.bulletAlive[i]) continue;
    ctx.beginPath();
    ctx.arc(gameData.bulletPosX[i], gameData.bulletPosY[i], 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8) Debris
  for (let i = 0; i < gameData.debrisAlive.length; i++) {
    if (!gameData.debrisAlive[i]) continue;
    ctx.save();
    ctx.translate(gameData.debrisPosX[i], gameData.debrisPosY[i]);
    ctx.rotate(gameData.debrisRot[i]);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }

  // 9) Aim line + preview dots
  if (gameData.aimVisible) {
    ctx.drawImage(RENDERER.sprites.aimStart, gameData.pointerDownX - 24, gameData.pointerDownY - 24);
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
      ctx.drawImage(RENDERER.sprites.aimEnd, gameData.pointerX - 24, gameData.pointerY - 24);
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
