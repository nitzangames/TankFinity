// Integration test: drive a full fire sequence in headless Chrome via Puppeteer,
// verifying the state machine cycles FIRING → EXPLOSION → DROP_SAND → READY/SCROLL.
//
// Approach: rather than synthesizing pointer events (which depend on canvas
// CSS scaling and headless Chrome rAF throttling), we drive the game directly
// by setting `gameData.pointerDownX/Y` + `pointerX/Y` and calling
// `_attemptFire(gameData, balance)` via page.evaluate. We then poll
// `gameData.state` until it returns to READY_FOR_INPUT or SCROLL, with a
// hard timeout, while letting rAF run naturally in headless mode.

const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
const fs = require('fs');

const URL = 'http://localhost:8094';
const PREFIRE = '/tmp/tankfinity-prefire.png';
const POSTFIRE = '/tmp/tankfinity-postfire.png';
const POLL_TIMEOUT_MS = 8000;
const POLL_INTERVAL_MS = 100;

async function snapshotCanvas(page, outPath) {
  // Force a render so headless Chrome paints the latest frame.
  await page.evaluate(() => {
    if (typeof render === 'function' && window.gameData && window.balance) {
      render(window.gameData, window.balance);
    }
  });
  const dataUrl = await page.evaluate(() => document.getElementById('c').toDataURL('image/png'));
  if (dataUrl) {
    fs.writeFileSync(outPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
}

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 2 });

  const errors = [];
  page.on('pageerror', (err) => errors.push('PAGE ERROR: ' + err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Ignore favicon 404 — index.html doesn't ship one, and the resource error
    // is harmless boot noise unrelated to the game.
    if (text.includes('favicon.ico')) return;
    if (text.includes('status of 404')) return;
    errors.push('CONSOLE: ' + text);
  });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 8000 });
  // Wait for boot + initial state machine.
  await new Promise(r => setTimeout(r, 1500));

  // Confirm initial state.
  const initial = await page.evaluate(() => ({
    state: window.gameData.state,
    currentLevel: window.gameData.currentLevel,
    currentShots: window.gameData.currentShots,
    shotsThisLevel: window.gameData.shotsThisLevel,
    tankX: window.gameData.tank[window.gameData.activeTerrainIdx].x,
    tankY: window.gameData.tank[window.gameData.activeTerrainIdx].y,
    castleX: window.gameData.castle[window.gameData.activeTerrainIdx].x,
    castleY: window.gameData.castle[window.gameData.activeTerrainIdx].y,
  }));
  console.log('Initial:', JSON.stringify(initial));

  await snapshotCanvas(page, PREFIRE);

  // Drive a fire. Tankfinity uses "pull-back" convention: velocity = (-dx, -dy)
  // where (dx, dy) = (pointerDownX - pointerX, pointerDownY - pointerY) — so the
  // bullet flies in the same direction as the *drag*, not opposite. To send a
  // shot up-and-to-the-right toward the castle, the pointer must move from the
  // tank toward upper-right.
  await page.evaluate(() => {
    const g = window.gameData;
    const tk = g.tank[g.activeTerrainIdx];
    g.pointerDownX = tk.x;
    g.pointerDownY = tk.y - 38;
    g.pointerX = tk.x + 400;
    g.pointerY = tk.y - 38 - 400;
    g.pointerDown = true;
    g.aimVisible = true;
    _updateAim(g, window.balance);
    _attemptFire(g, window.balance);
    g.pointerDown = false;
    g.aimVisible = false;
    g.previewVisible = false;
  });

  // Capture the initial terrain pixel state so we can detect terrain
  // destruction unambiguously (state machine alone can pass without ever
  // touching terrain — e.g. if the bullet flies offscreen).
  const initialTerrainHash = await page.evaluate(() => {
    const t = window.gameData.terrains[window.gameData.activeTerrainIdx];
    let hash = 0;
    // Sample every 4th pixel's alpha across the whole terrain.
    for (let i = 3; i < t.pixels.length; i += 16) {
      hash = ((hash * 31) + t.pixels[i]) | 0;
    }
    return hash;
  });

  // Poll for state to return to READY_FOR_INPUT or SCROLL.
  const seenStates = new Set();
  const stateLog = [];
  const startMs = Date.now();
  let finalState = null;
  while (Date.now() - startMs < POLL_TIMEOUT_MS) {
    const snapshot = await page.evaluate(() => {
      const g = window.gameData;
      let live = 0;
      let aliveIdx = -1;
      for (let i = 0; i < g.bulletAlive.length; i++) {
        if (g.bulletAlive[i]) { live++; aliveIdx = i; }
      }
      return {
        state: g.state,
        liveBulletCount: live,
        bulletX: aliveIdx >= 0 ? g.bulletPosX[aliveIdx] : null,
        bulletY: aliveIdx >= 0 ? g.bulletPosY[aliveIdx] : null,
        tickedMs: performance.now(),
      };
    });
    if (!seenStates.has(snapshot.state)) {
      seenStates.add(snapshot.state);
      stateLog.push({ t: Date.now() - startMs, ...snapshot });
    }
    if (snapshot.state === 'READY_FOR_INPUT' || snapshot.state === 'SCROLL') {
      finalState = snapshot.state;
      // If SCROLL, wait a bit longer to let scroll complete then return to READY.
      if (snapshot.state === 'SCROLL') {
        await new Promise(r => setTimeout(r, 2500));
      }
      break;
    }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }

  console.log('State transitions seen:', stateLog);

  // Did terrain actually change?
  const finalTerrainHash = await page.evaluate(() => {
    const t = window.gameData.terrains[window.gameData.activeTerrainIdx];
    let hash = 0;
    for (let i = 3; i < t.pixels.length; i += 16) {
      hash = ((hash * 31) + t.pixels[i]) | 0;
    }
    return hash;
  });
  const terrainChanged = initialTerrainHash !== finalTerrainHash;
  console.log('Terrain hash changed:', terrainChanged, '(initial:', initialTerrainHash, 'final:', finalTerrainHash, ')');

  await snapshotCanvas(page, POSTFIRE);

  const finalData = await page.evaluate(() => {
    const g = window.gameData;
    let live = 0;
    for (let i = 0; i < g.bulletAlive.length; i++) if (g.bulletAlive[i]) live++;
    return {
      state: g.state,
      currentLevel: g.currentLevel,
      currentShots: g.currentShots,
      shotsThisLevel: g.shotsThisLevel,
      liveBulletCount: live,
      shotsHudText: g.shotsHudText,
    };
  });
  console.log('Final:', JSON.stringify(finalData));
  console.log('Errors:', errors);
  console.log('Prefire png:', PREFIRE);
  console.log('Postfire png:', POSTFIRE);

  await browser.close();

  // Exit code: 0 if state cycled cleanly, terrain visibly changed, no errors.
  const ok = (finalState === 'READY_FOR_INPUT' || finalState === 'SCROLL')
    && terrainChanged
    && errors.length === 0;
  process.exit(ok ? 0 : 1);
})();
