const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (err) => errors.push('PAGE ERROR: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('CONSOLE: ' + msg.text()); });
  // domcontentloaded — networkidle0 never settles because the game runs a rAF
  // loop that headless treats as ongoing activity; analytics/save POSTs also
  // keep network non-idle.
  await page.goto('http://localhost:8094', { waitUntil: 'domcontentloaded', timeout: 8000 });
  await new Promise(r => setTimeout(r, 1500));
  // Headless Chrome throttles rAF for non-visible pages, so the game's frame
  // loop may not have painted yet. Force one render before capturing so we
  // verify what a real browser would paint on first frame.
  await page.evaluate(() => {
    if (typeof render === 'function' && window.gameData && window.balance) {
      render(window.gameData, window.balance);
    }
  });
  // Capture the canvas directly (page.screenshot stalls on this page in
  // headless because rAF activity blocks Page.captureScreenshot).
  const dataUrl = await page.evaluate(() => document.getElementById('c').toDataURL('image/png'));
  if (dataUrl) {
    const fs = require('fs');
    fs.writeFileSync('/tmp/tankfinity-boot.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  console.log('Errors:', errors);
  await browser.close();
})();
