// EEF-008.3 browser checks: Practice Builder (06.05), Weekly Planner (06.04), and Home / Practice reading
// the published practice. Usage: node practice-week-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
const IGNORE = /accounts\.google|ERR_TUNNEL|ERR_PROXY/;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const PB = base + 'planning/practice-builder/';
  const WP = base + 'planning/weekly-planner/';
  const action = (name) => page.locator('.builder-actions button', { hasText: name });
  const msg = () => page.locator('.builder-message').innerText();
  const status = () => page.locator('.plan-kpis .state-chip').innerText();
  const settle = () => page.waitForTimeout(350);
  const homePractice = async () => {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForSelector('.practice-title, .muted-note');
    await settle();
    const card = page.locator('.panel', { has: page.locator('h3', { hasText: 'Today’s practice' }) });
    return card.innerText();
  };

  // ---------- Home and Practice read the published sample ----------
  let home = await homePractice();
  check('H1', 'Home shows the published sample practice for Jul 13', home.includes('Threshold development') && home.includes('Group-specific threshold session'), home.split('\n').slice(0, 3).join(' / '));
  await page.goto(base + 'practice/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.todays-practice');
  const rows = await page.locator('.todays-practice tbody tr').count();
  const ptxt = await page.locator('main').innerText();
  check('H2', 'Practice shows the published practice with 8 group prescriptions, read only', rows === 8 && ptxt.includes('5:45') && ptxt.includes('read only') && (await page.locator('.todays-practice input').count()) === 0, rows);
  check('H3', 'Practice has no Planned workspaces left: Live Practice covers adjustments and the summary (009.3)', !/later cumulative release/.test(ptxt) && /Live Practice/.test(ptxt));

  // ---------- Practice Builder ----------
  await page.goto(base + 'planning/', { waitUntil: 'networkidle' });
  await page.locator('.workspaces a', { hasText: 'Practice Builder' }).click();
  await page.waitForSelector('.practice-builder .plan-kpis');
  check('PB1', 'Practice Builder opens from the Planning center', page.url().includes('/planning/practice-builder/'));
  const kpis = await page.locator('.plan-kpis').innerText();
  check('PB2', 'Sample practice summary: Tue Jul 13, 8 of 8 groups, 6.0–9.0 mi, Published', kpis.includes('Tue, Jul 13') && kpis.includes('8 of 8') && kpis.includes('6.0–9.0 mi') && kpis.includes('Published'), kpis.replace(/\n/g, ' '));
  check('PB3', 'Published practice is locked (fields disabled, revise offered)', (await page.locator('.practice-form').evaluate((e) => e.disabled)) && (await action('Revise as new version').count()) === 1);
  check('PB4', 'Structure distance from components and workout: 5.86 mi', (await page.locator('.practice-structure').innerText()).includes('5.86 mi'));

  await page.locator('button', { hasText: 'New practice' }).click();
  await settle();
  await page.getByLabel('Title', { exact: true }).fill('Acceptance tempo');
  await page.locator('.kind-warmUp').getByLabel('Description').fill('1 mile easy');
  await page.locator('.kind-warmUp').getByLabel('Distance (mi)').fill('1');
  await page.locator('.kind-coolDown').getByLabel('Description').fill('1 mile easy');
  await page.locator('.kind-coolDown').getByLabel('Distance (mi)').fill('1');
  let rules = await page.locator('.issues').innerText();
  check('PR1', 'Rules: a primary component needs an authorized workout', rules.includes('Choose an authorized workout'));
  const opts = await page.locator('.kind-primary select option').allInnerTexts();
  check('PR2', 'Only authorized workouts can be chosen (drafts and in-review are not offered)', opts.some((o) => o.startsWith('Threshold 5 × 1000')) && opts.some((o) => o.startsWith('Aerobic progression')) && !opts.some((o) => o.startsWith('Long run') || o.startsWith('Speed development')), opts.join(' | '));
  await page.locator('.kind-primary select').selectOption({ label: opts.find((o) => o.startsWith('Threshold 5 × 1000')) });
  await settle();
  const detail = await page.locator('.kind-primary .structure-detail').innerText();
  check('PR3', 'Primary row shows the workout main set', detail.includes('5 × 1000 m'), detail);
  await page.getByLabel('Girls G3 Rep pace per mile').fill('5:40');
  await page.getByLabel('Girls G3 total (mi)').fill('4');
  rules = await page.locator('.issues').innerText();
  check('PR4', 'Warnings: missing paces/totals and a total below the structure', rules.includes('Girls G3’s total is less than the practice structure') && rules.includes('Boys G4 has no planned total distance'));
  await page.getByLabel('Girls G3 total (mi)').fill('7');
  for (const g of ['Girls G1', 'Girls G2', 'Girls G4', 'Boys G1', 'Boys G2', 'Boys G3', 'Boys G4'])
    await page.getByLabel(`${g} included`).uncheck();
  check('PR5', 'Excluded groups are not checked; rules met', (await page.locator('.rule-ok').count()) === 1);

  await action('Save draft').click();
  await settle();
  check('PL1', 'Draft saves', (await status()) === 'Draft' && (await msg()).includes('Draft saved'));
  const draftUrl = page.url();
  home = await homePractice();
  check('PL2', 'A draft practice is not shown on Coach Home', !home.includes('Acceptance tempo') && home.includes('Threshold development'));
  await page.goto(draftUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.practice-builder .plan-kpis');
  check('PL3', 'Draft persists after reload', (await page.getByLabel('Title', { exact: true }).inputValue()) === 'Acceptance tempo');
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await action('Authorize').click();
  await settle();
  check('PL4', 'Assistant cannot authorize a practice (review-only policy)', (await msg()).includes('may not authorize') && (await status()) === 'In review');
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  check('PL5', 'Head coach authorizes; practice locks', (await status()) === 'Authorized' && (await page.locator('.practice-form').evaluate((e) => e.disabled)));
  await action('Schedule for 2027-07-13').click();
  await settle();
  await action('Publish').click();
  await settle();
  check('PL6', 'Scheduled on its own date and published', (await status()) === 'Published' && (await page.locator('.versions').innerText()).includes('for 2027-07-13'));
  home = await homePractice();
  check('PL7', 'Coach Home now shows the newly published practice', home.includes('Acceptance tempo'), home.split('\n').slice(0, 3).join(' / '));
  await page.goto(base + 'practice/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.todays-practice');
  check('PL8', 'Practice lists both published practices for the day', (await page.locator('.todays-practice').count()) === 2);
  await page.goto(draftUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.practice-builder .plan-kpis');
  await action('Revise as new version').click();
  await settle();
  await page.getByLabel('Title', { exact: true }).fill('Acceptance tempo (edited)');
  await action('Save draft').click();
  await settle();
  home = await homePractice();
  check('PL9', 'Revising makes a v2 draft; Home keeps the published v1', home.includes('Acceptance tempo') && !home.includes('(edited)'));

  // ---------- Weekly Planner ----------
  await page.goto(WP, { waitUntil: 'networkidle' });
  await page.waitForSelector('.weekly-planner .plan-kpis');
  const kp = async () => (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  let k = await kp();
  check('W1', 'Girls G3 week: 34 mi (locked 06.14 week), 2 quality, 2 strength, long run 8 mi (Sat), Draft', /34 mi/.test(k) && /Quality sessions 2/.test(k) && /Strength sessions 2/.test(k) && /8 mi \(Sat\)/.test(k) && /Draft/.test(k), k);
  const lr = await page.locator('.workload').innerText();
  check('W2', 'Workload: long run 23.5% of the week, 6 of 7 running days', lr.includes('23.5%') && lr.includes('6 of 7'));
  await page.getByLabel('Training group').selectOption('Boys G4');
  await settle();
  k = await kp();
  check('W3', 'Switching group recalculates (Boys G4: 55 mi, 13 mi long run)', /55 mi/.test(k) && /13 mi \(Sat\)/.test(k), k);
  check('W4a', 'The sample week meets every rule (Thursday linked, miles reconciled)', (await page.locator('.rule-ok').count()) === 1);
  await page.getByLabel('Thursday practice').selectOption('');
  await settle();
  rules = await page.locator('.issues').innerText();
  check('W4', 'Review flags a quality day with no practice', rules.includes('Thursday is a quality day with no practice planned'));
  await page.getByLabel('Thursday practice').selectOption({ label: 'Aerobic progression · In review' });
  await settle();
  check('W5', 'Linking Thursday’s practice clears the warning; its miles reconcile', (await page.locator('.rule-ok').count()) === 1);
  await page.getByLabel('Boys G4 Thursday (mi)').fill('9');
  await settle();
  const total = await page.locator('.matrix tr.selected .matrix-total').innerText();
  rules = await page.locator('.issues').innerText();
  check('W6', 'Matrix edit updates the group total and is reconciled against the practice', total === '54' && rules.includes('Boys G4 Thursday: 9 mi planned, the practice prescribes 10.0 mi'), total);
  await page.getByLabel('Boys G4 Thursday (mi)').fill('10');
  await page.getByLabel('Monday focus').fill('');
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  check('W7', 'Validation blocks an error (Monday has no focus) and stays Draft', (await msg()).includes('Monday needs a session focus') && (await status()) === 'Draft');
  await page.getByLabel('Monday focus').fill('Aerobic development');
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  await action('Schedule for 2027-07-12').click();
  await settle();
  await action('Publish').click();
  await settle();
  check('W8', 'Week goes draft → published, scheduled on its Monday', (await status()) === 'Published' && (await page.locator('.versions').innerText()).includes('for 2027-07-12'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.weekly-planner .plan-kpis');
  check('W9', 'Published week persists and is locked', (await status()) === 'Published' && (await page.locator('.week-form').evaluate((e) => e.disabled)));

  await page.setViewportSize({ width: 390, height: 900 });
  await settle();
  await page.addScriptTag({ content: axeSrc });
  const lv = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
  check('X-week-locked-390', 'axe WCAG AA: locked (published) week at 390px', lv.length === 0, lv.join(', '));
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Reset
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();
  home = await homePractice();
  check('R1', 'Reset restores the samples (Home back to the sample practice)', home.includes('Threshold development') && !home.includes('Acceptance tempo'));

  // ---------- Accessibility and layout ----------
  const pages = [
    ['home', base],
    ['practice', base + 'practice/'],
    ['practice-builder', PB],
    ['weekly-planner', WP],
  ];
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [name, url] of pages) {
        await p.goto(url, { waitUntil: 'networkidle' });
        await p.waitForTimeout(500);
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        check(`X-${name}-${w}-${theme}`, `axe WCAG AA: ${name} ${w}px ${theme}`, v.length === 0, v.join(', '));
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        check(`O-${name}-${w}-${theme}`, `No horizontal scroll: ${name} ${w}px ${theme}`, ov <= 0, ov);
        if (shots) await p.screenshot({ path: path.join(shots, `${name}-${w}-${theme}.png`), fullPage: true });
      }
      await c.close();
    }
  }
  check('E1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
