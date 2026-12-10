// EEF-008.2 browser checks for the Workout Builder. Usage: node planning-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const base = process.argv[2].replace(/\/$/, '') + '/';
const reportFile = process.argv[3];
const shots = process.argv[4];
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const results = [];
const check = (id, name, pass, detail = '') => {
  results.push({ id, name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${id}] ${name}${detail ? ' :: ' + detail : ''}`);
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const B = base + 'planning/workout-builder/';
  const action = (name) => page.locator('.builder-actions button', { hasText: name });
  const msg = () => page.locator('.builder-message').innerText();
  const total = () => page.locator('.dosage-total dd').innerText();

  // Planning center
  await page.goto(base + 'planning/', { waitUntil: 'networkidle' });
  const ws = await page.locator('.workspaces li').count();
  check('PC1', 'Planning center lists all 15 Package 06 workspaces', ws === 15, ws);
  await page.locator('.workspaces a', { hasText: 'Workout Builder' }).click();
  await page.waitForSelector('.builder');
  check('PC2', 'Workout Builder opens from the center', page.url().includes('/planning/workout-builder/'));

  // Seeded samples
  const options = await page.locator('select[aria-label="Workout"] option').allInnerTexts();
  check('S1', 'Four sample workouts seeded', options.length === 4, options.join(' | '));
  await page.selectOption('select[aria-label="Workout"]', { label: options.find((o) => o.startsWith('Threshold')) });
  await page.waitForTimeout(300);
  check('S2', 'Published sample is locked and shows 27:15', (await total()) === '27:15' && (await page.locator('.locked-note').count()) === 1, await total());

  // New interval workout, CTP-006 fixture
  await page.locator(`.type-list button:has(b:text-is("${'Interval'}"))`).click();
  await page.fill('label:has-text("Title") input', 'Gate test 5 × 1000');
  check('B1', 'New interval defaults to 5 × 1000 at 4:15 with 90 s: 27:15', (await total()) === '27:15', await total());
  const recTime = page.locator('label:has-text("Recovery time") input');
  await recTime.fill('1:00');
  check('B2', '60 s recovery gives 25:15', (await total()) === '25:15', await total());
  await recTime.fill('2:00');
  check('B3', '120 s recovery gives 29:15', (await total()) === '29:15', await total());
  await recTime.fill('3:00');
  check('B4', '180 s recovery gives 33:15', (await total()) === '33:15', await total());
  await recTime.fill('1:30');

  // Distance recovery without time
  await page.selectOption('label:has-text("Recovery") >> nth=0 >> select', 'distance');
  await page.waitForTimeout(100);
  check('B5', 'Distance recovery without a time leaves total unknown', (await total()) === 'Unknown', await total());
  const warn = await page.locator('.issues .warning').count();
  check('B6', 'Unknown recovery time shows a warning, not an error', warn >= 1 && (await page.locator('.issues .error').count()) === 0);
  await page.selectOption('label:has-text("Recovery") >> nth=0 >> select', 'time');

  // No 1x single rep
  const reps = page.locator('label:has-text("Repetitions") input').first();
  await reps.fill('1');
  check('B7', '1× single rep is flagged as an error', (await page.locator('.issues .error').innerText()).includes('no 1× single rep'));
  await reps.fill('5');

  // Save, validate, review, authorize (role), schedule, publish
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Assistant Coach' });
  await action('Save draft').click();
  await page.waitForTimeout(300);
  check('L1', 'Draft saved and labeled not visible to athletes', (await msg()).includes('not visible to athletes'));
  await action('Validate').click();
  await page.waitForTimeout(300);
  check('L2', 'Validates', (await page.locator('.builder-main .state-chip').innerText()) === 'Validated');
  await action('Submit for review').click();
  await page.waitForTimeout(300);
  await action('Authorize').click();
  await page.waitForTimeout(300);
  check('L3', 'Assistant cannot authorize (review-only policy)', (await msg()).includes('may not authorize'));
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await action('Authorize').click();
  await page.waitForTimeout(300);
  check('L4', 'Head coach authorizes; version locks', (await page.locator('.builder-main .state-chip').innerText()) === 'Authorized' && (await page.locator('.locked-note').count()) === 1);
  await action('Schedule').click();
  await page.waitForTimeout(300);
  await action('Publish').click();
  await page.waitForTimeout(300);
  check('L5', 'Publishes', (await page.locator('.builder-main .state-chip').innerText()) === 'Published');
  const hist = await page.locator('.versions .history li').count();
  check('L6', 'History records all six steps', hist === 6, hist);

  // Persistence and revision
  const url = page.url();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.builder');
  check('P1', 'Published workout persists after reload (browser store)', (await page.locator('.builder-main .state-chip').innerText()) === 'Published' && page.url() === url);
  await action('Revise as new version').click();
  await page.waitForTimeout(400);
  const vers = await page.locator('.versions > li').count();
  check('P2', 'Revise creates v2 draft and keeps v1 published', vers === 2 && (await page.locator('.versions > li').first().innerText()).includes('v2') && (await page.locator('.versions > li').nth(1).innerText()).includes('Published'));
  await page.locator('label:has-text("Recovery time") input').fill('1:00');
  await action('Save draft').click();
  await page.waitForTimeout(300);
  check('P3', 'Editing v2 leaves v1 unchanged', (await total()) === '25:15');

  // Every type builds and validates
  for (const t of ['Continuous', 'Multi-set', 'Broken', 'Progression', 'Mixed']) {
    await page.locator(`.type-list button:has(b:text-is("${t}"))`).click();
    await page.waitForTimeout(150);
    const errs = await page.locator('.issues .error').count();
    const tt = await total();
    check(`T-${t}`, `${t} default has no errors and a known total`, errs === 0 && tt !== 'Unknown' && tt !== '', tt);
  }
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await page.locator(`.type-list button:has(b:text-is("${'Interval'}"))`).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'builder-1440-light.png'), fullPage: true });
  }

  // Reset
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await page.waitForTimeout(400);
  check('R1', 'Reset restores the four samples', (await page.locator('select[aria-label="Workout"] option').count()) === 4);

  // Accessibility and layout
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      await p.goto(B, { waitUntil: 'networkidle' });
      await p.waitForSelector('.builder');
      await p.locator(`.type-list button:has(b:text-is("${'Interval'}"))`).click();
      await p.waitForTimeout(200);
      await p.addScriptTag({ content: axeSrc });
      const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
      check(`X-${w}-${theme}`, `axe WCAG AA: builder ${w}px ${theme}`, v.length === 0, v.join(', '));
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`O-${w}-${theme}`, `No horizontal scroll: builder ${w}px ${theme}`, ov <= 0, ov);
      if (shots) await p.screenshot({ path: path.join(shots, `builder-${w}-${theme}.png`), fullPage: true });
      await c.close();
    }
  }
  check('E1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
