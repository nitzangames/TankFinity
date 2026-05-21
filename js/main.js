(async function main() {
  const canvas = document.getElementById('c');
  const gameData = allocGameData(balance);

  // Dev-only debug hook so Puppeteer / browser console can poke at game state.
  // Only exposed on localhost to avoid shipping debug surface to production.
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    window.gameData = gameData;
    window.balance = balance;
  }

  // Wait for PlaySDK if present (it's loaded by a script tag before this file).
  // SDK exposes `onReady(cb)`; wrap in a Promise so we can await it.
  if (window.PlaySDK && typeof window.PlaySDK.onReady === 'function') {
    try {
      await new Promise((resolve) => window.PlaySDK.onReady(resolve));
    } catch (e) { /* ignore */ }
  }

  // Wait for our custom font so canvas text uses BlackOpsTwo from the first paint.
  if (document.fonts && document.fonts.load) {
    try { await document.fonts.load('48px BlackOpsTwo'); } catch (e) { /* ignore */ }
  }

  // Load saved progress
  const saved = await loadProgress();
  gameData.currentLevel = saved.currentLevel;
  gameData.currentShots = saved.currentShots;

  await initRenderer(canvas, gameData, balance);
  initInput(canvas, gameData, balance);
  startLevel(gameData, balance);
  _updateHudInit(gameData);

  // Pause/resume via PlaySDK
  if (window.PlaySDK) {
    if (PlaySDK.onPause) PlaySDK.onPause(() => {
      cancelAnimationFrame(rafId);
      suspendAudio();
    });
    if (PlaySDK.onResume) PlaySDK.onResume(() => {
      resumeAudio();
      lastT = performance.now();
      rafId = requestAnimationFrame(frame);
    });
  }

  // Screenshot mode
  if (window.PlaySDK && PlaySDK.screenshotMode) {
    gameData.currentLevel = 9;
    startLevel(gameData, balance);
    const tk = gameData.tank[gameData.activeTerrainIdx];
    gameData.pointerDownX = tk.x;
    gameData.pointerDownY = tk.y - 38;
    gameData.pointerX = tk.x - 400;
    gameData.pointerY = tk.y - 38 - 400;
    gameData.aimVisible = true;
    gameData.previewVisible = true;
    _updateAim(gameData, balance);
  }

  let lastT = performance.now();
  let rafId;
  function frame(t) {
    if (window.PlaySDK && PlaySDK.isPaused) return;
    const rawDt = (t - lastT) / 1000;
    gameData.gapMs = rawDt * 1000;
    const dt = Math.min(rawDt, 1 / 30);
    lastT = t;

    const workStart = performance.now();
    tick(gameData, balance, dt);
    render(gameData, balance);
    gameData.workMs = performance.now() - workStart;

    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);
})();

function _updateHudInit(gameData) {
  const extra = gameData.shotsThisLevel > 0 ? ` +${gameData.shotsThisLevel}` : '';
  gameData.shotsHudText = `Shots:\n${gameData.currentShots}${extra}`;
  gameData.avgHudText = gameData.currentLevel > 0
    ? `Avg:\n${(gameData.currentShots / gameData.currentLevel).toFixed(2)}`
    : 'Avg:\n';
}
