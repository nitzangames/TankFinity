// Generates thumbnail.png from the "C — Minimal" design in thumb-mockups.html.
// Rendering lives in that page (drawC) so the shipped thumbnail always matches
// the chosen mockup — this script just loads it and exports the canvas.
const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8094/thumb-mockups.html', { waitUntil: 'domcontentloaded', timeout: 8000 });
  await page.evaluate(() => window.__drawn);   // wait for fonts + assets + draw
  await new Promise(r => setTimeout(r, 200));

  const dataURL = await page.evaluate(() => document.getElementById('mock-c').toDataURL('image/png'));
  fs.writeFileSync('thumbnail.png', Buffer.from(dataURL.replace(/^data:image\/png;base64,/, ''), 'base64'));

  await browser.close();
  if (errs.length) { console.error('page errors:', errs); process.exit(1); }
  console.log('thumbnail.png written (design C — Minimal)');
})();
