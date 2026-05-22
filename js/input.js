let _canvasRect = null;
let _canvasScaleX = 1, _canvasScaleY = 1;
const _scratchPointer = { x: 0, y: 0 };

function initInput(canvas, gameData, balance) {
  function refreshRect() {
    _canvasRect = canvas.getBoundingClientRect();
    _canvasScaleX = canvas.width / _canvasRect.width;
    _canvasScaleY = canvas.height / _canvasRect.height;
  }
  refreshRect();
  window.addEventListener('resize', refreshRect);

  function screenToCanvas(clientX, clientY) {
    _scratchPointer.x = (clientX - _canvasRect.left) * _canvasScaleX;
    _scratchPointer.y = (clientY - _canvasRect.top)  * _canvasScaleY;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (gameData.state !== 'READY_FOR_INPUT') return;
    if (gameData.pointerId !== -1) return;
    gameData.pointerId = e.pointerId;
    screenToCanvas(e.clientX, e.clientY);
    gameData.pointerDown = true;
    gameData.pointerDownX = _scratchPointer.x;
    gameData.pointerDownY = _scratchPointer.y;
    gameData.pointerX = _scratchPointer.x;
    gameData.pointerY = _scratchPointer.y;
    gameData.aimVisible = true;
    gameData.previewVisible = false;
    initAudio();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== gameData.pointerId) return;
    if (!gameData.pointerDown) return;
    screenToCanvas(e.clientX, e.clientY);
    gameData.pointerX = _scratchPointer.x;
    gameData.pointerY = _scratchPointer.y;
    _updateAim(gameData, balance);
  });

  function endPointer(e, fired) {
    if (e.pointerId !== gameData.pointerId) return;
    gameData.pointerId = -1;
    gameData.pointerDown = false;
    gameData.aimVisible = false;
    gameData.previewVisible = false;
    if (fired) {
      _attemptFire(gameData, balance);
    }
  }
  canvas.addEventListener('pointerup',     (e) => endPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
}

function _updateAim(gameData, balance) {
  const dx = gameData.pointerDownX - gameData.pointerX;
  const dy = gameData.pointerDownY - gameData.pointerY;
  const mag = Math.hypot(dx, dy);
  if (mag < balance.MIN_DRAG_PX) {
    gameData.previewVisible = false;
    return;
  }
  const clampedMag = Math.min(mag, balance.MAX_DRAG_PX);
  const ux = dx / mag, uy = dy / mag;
  const tk = gameData.tank[gameData.activeTerrainIdx];
  tk.turretAngleRad = Math.atan2(-uy, -ux);
  const previewVx = -ux * clampedMag * balance.AIM_POWER_SCALE;
  const previewVy = -uy * clampedMag * balance.AIM_POWER_SCALE;
  // Start preview at the cannon tip (rotated CANNON_TIP_LEN from the turret pivot).
  const pivotY = tk.y - balance.TURRET_PIVOT_DY;
  const tipX = tk.x   + balance.CANNON_TIP_LEN * Math.cos(tk.turretAngleRad);
  const tipY = pivotY + balance.CANNON_TIP_LEN * Math.sin(tk.turretAngleRad);
  previewTrajectory(gameData, balance, tipX, tipY, previewVx, previewVy);
  gameData.previewVisible = true;
}

function _attemptFire(gameData, balance) {
  const dx = gameData.pointerDownX - gameData.pointerX;
  const dy = gameData.pointerDownY - gameData.pointerY;
  const mag = Math.hypot(dx, dy);
  if (mag < balance.MIN_DRAG_PX) return;
  const clampedMag = Math.min(mag, balance.MAX_DRAG_PX);
  const ux = dx / mag, uy = dy / mag;
  const tk = gameData.tank[gameData.activeTerrainIdx];
  const vx = -ux * clampedMag * balance.AIM_POWER_SCALE;
  let vy = -uy * clampedMag * balance.AIM_POWER_SCALE;
  if (vy > 0) vy = 0;
  // Spawn the bullet at the cannon tip, matching the preview origin.
  const angle = Math.atan2(-uy, -ux);
  const pivotY = tk.y - balance.TURRET_PIVOT_DY;
  const tipX = tk.x   + balance.CANNON_TIP_LEN * Math.cos(angle);
  const tipY = pivotY + balance.CANNON_TIP_LEN * Math.sin(angle);
  const slot = spawnBullet(gameData, tipX, tipY, vx, vy);
  if (slot === -1) return;
  gameData.shotsThisLevel++;
  _updateHudText(gameData);
  sfxFire();
  gameData.state = 'FIRING';
}

function _updateHudText(gameData) {
  const extra = gameData.shotsThisLevel > 0 ? ` +${gameData.shotsThisLevel}` : '';
  gameData.shotsHudText = `Shots:\n${gameData.currentShots}${extra}`;
  if (gameData.currentLevel > 0) {
    const avg = (gameData.currentShots / gameData.currentLevel).toFixed(2);
    gameData.avgHudText = `Avg:\n${avg}`;
  } else {
    gameData.avgHudText = 'Avg:\n';
  }
}
