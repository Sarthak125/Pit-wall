// Draws profile.svg as pitwall-profile-1080.png (needs Playwright with Chromium). Run from the repository root:
// node instagram/profile/render.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'profile.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await page.screenshot({ path: path.join(__dirname, 'pitwall-profile-1080.png') });
  await browser.close();
})();
