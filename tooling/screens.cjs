// Capture the screenshot matrix (Home, Directory, Profile × widths × themes).
// Usage: node screens.cjs <baseUrl> <outDir> [legacy]
// "legacy" navigates by clicking (EEF-007R before routing); otherwise by URL.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const base = process.argv[2].replace(/\/$/, '') + '/';
const out = process.argv[3];
const legacy = process.argv[4] === 'legacy';
fs.mkdirSync(out, { recursive: true });
const widths = [320, 390, 768, 1024, 1440];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  for (const theme of ['light', 'dark']) {
    for (const w of widths) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      for (const name of ['home', 'directory', 'profile']) {
        if (legacy) {
          await page.goto(base, { waitUntil: 'networkidle' });
          if (name !== 'home') {
            if (w < 768) await page.locator('.mobile-bottom button', { hasText: 'Athletes' }).click();
            else await page.locator('aside nav button', { hasText: 'Athletes' }).click();
            if (name === 'profile') await page.locator('.athlete-card').first().click();
          }
        } else {
          await page.goto(base + { home: '', directory: 'athletes/', profile: 'athletes/avery/' }[name], { waitUntil: 'networkidle' });
        }
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(out, `${name}-${w}-${theme}.png`), fullPage: true, animations: 'disabled' });
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log('captured', fs.readdirSync(out).length, 'screenshots in', out);
})();
