const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 2 });
  // Use domcontentloaded — the game runs a rAF loop so networkidle0 never settles.
  await page.goto('http://localhost:8094?screenshot=1', { waitUntil: 'domcontentloaded', timeout: 8000 });
  await new Promise(r => setTimeout(r, 2000));

  // Force a render to make sure the canvas is painted (headless throttles rAF).
  await page.evaluate(() => {
    if (typeof render === 'function' && window.gameData && window.balance) {
      render(window.gameData, window.balance);
    }
  });

  const dataURL = await page.evaluate(() => {
    const src = document.getElementById('c');
    const out = document.createElement('canvas');
    out.width = 512; out.height = 512;
    const cx = out.getContext('2d');
    // Source is 1080×1920; crop the square slice containing tank + castle + terrain.
    // Tank+castle live around y=900..1500 — crop a 1080×1080 square covering them
    // with extra headroom above so the title doesn't overlap the castle.
    cx.drawImage(src, 0, 650, 1080, 1080, 0, 0, 512, 512);
    // Title banner — dark band with TANKFINITY in white near the bottom (terrain area).
    cx.fillStyle = 'rgba(26, 46, 46, 0.88)';
    cx.fillRect(0, 410, 512, 90);
    cx.fillStyle = '#FFFFFF';
    cx.font = 'bold 60px sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText('TANKFINITY', 256, 455);
    return out.toDataURL('image/png');
  });

  const base64 = dataURL.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync('thumbnail.png', Buffer.from(base64, 'base64'));
  await browser.close();
  console.log('thumbnail.png written');
})();
