// EEF-008.4 browser checks: Dashboard (06.01), Season Planner (06.02), Phase & Block Builder (06.03).
// 06.14 Programming Calendar is held. Usage: node season-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const DB = base + 'planning/dashboard/';
  const SP = base + 'planning/season-planner/';
  const BB = base + 'planning/phase-block-builder/';
  const action = (name) => page.locator('.builder-actions button', { hasText: name });
  const msg = () => page.locator('.builder-message').innerText();
  const status = () => page.locator('.plan-kpis .state-chip').innerText();
  const kpis = async () => (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  const rules = () => page.locator('.issues, .rule-ok').first().innerText();
  const settle = () => page.waitForTimeout(350);
  const go = async (url, sel = '.plan-kpis') => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector(sel);
    await settle();
  };

  // ---------- Planning center ----------
  await go(base + 'planning/', '.workspaces');
  const ws = await page.locator('.workspaces').innerText();
  const avail = await page.locator('.workspaces a').allInnerTexts();
  check('C1', 'Center: 06.01, 06.02, 06.03 and (from 008.4.1) 06.14 available', ['Planning & Programming Dashboard', 'Season Planner', 'Phase & Block Builder', 'Programming Calendar'].every((n) => avail.some((a) => a.includes(n))) && ws.length > 0, avail.length);

  // ---------- Dashboard ----------
  await go(DB);
  let k = await kpis();
  check('D1', 'Dashboard: May 31 – Nov 7, 23 weeks, 4 phases, 2 blocks, 3 under review, 0 / 23 published', k.includes('May 31 – Nov 7') && k.includes('23 weeks') && k.includes('4 phases') && /blocks 2/.test(k) && /Under review 3/.test(k) && k.includes('0 / 23'), k);
  const strip = await page.locator('.phase-strip').innerText();
  check('D2', 'Phase timeline matches the founder’s season (weeks 1–9, 10–13, 14–21, 22–23)', /Summer base\s+Weeks 1–9 · 9 wk\s+May 31 – Aug 1\s+Current/.test(strip) && /Pre-competition\s+Weeks 10–13/.test(strip) && /Competition\s+Weeks 14–21/.test(strip) && /Championship\s+Weeks 22–23/.test(strip), strip.replace(/\n/g, ' | '));
  const wk = await page.locator('.dashboard').innerText();
  check('D3', 'Week 7 plan: Development block week 3 of 5, Tuesday practice published', wk.includes('Week 7 plan') && wk.includes('Development block, week 3 of 5') && wk.includes('Threshold development · Published'));
  await page.getByRole('button', { name: 'Next week' }).click();
  await settle();
  const w8 = await page.locator('.dashboard').innerText();
  check('D4', 'Week navigation: week 8 is not planned yet', w8.includes('Week 8 plan') && w8.includes('isn’t planned yet'));

  // ---------- Season Planner ----------
  await go(SP);
  k = await kpis();
  check('S1', 'Season: May 31 – Nov 7, 23 weeks (161 days), current phase Summer base week 7, 1 A · 3 B · 2 C (UX-008 calendar), In review', k.includes('23 weeks (161 days)') && k.includes('Summer base') && k.includes('Week 7 of the season') && k.includes('Key competitions 6') && k.includes('1 A · 3 B · 2 C') && k.includes('In review'), k);
  check('S2', 'A season in review is locked for editing', await page.locator('.season-form').evaluate((e) => e.disabled));
  await action('Authorize').click();
  await settle();
  check('S3', 'Assistant cannot authorize the season', (await msg()).includes('may not authorize'));
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  await action('Schedule for 2027-05-31').click();
  await settle();
  await action('Publish').click();
  await settle();
  check('S4', 'Head coach authorizes, schedules on the season start and publishes', (await status()) === 'Published' && (await page.locator('.versions').innerText()).includes('for 2027-05-31'));
  await action('Revise as new version').click();
  await settle();
  check('S5', 'Revise opens v2 as a draft; v1 stays published', (await status()) === 'Draft' && (await page.locator('.versions > li').nth(1).innerText()).includes('Published'));
  await page.locator('.phase', { hasText: 'Pre-competition' }).locator('button').click();
  await page.getByLabel('Starts (Monday)', { exact: true }).fill('2027-08-09');
  await settle();
  let r = await rules();
  check('S6', 'Rules: a gap between phases is an error', r.includes('Pre-competition must start the day after the previous phase ends (2027-08-02)'), r.split('\n')[0]);
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  check('S7', 'Validation is blocked and the season stays a draft', (await msg()).includes('season breaks one or more rules') && (await status()) === 'Draft');
  await page.getByLabel('Starts (Monday)', { exact: true }).fill('2027-08-02');
  await page.getByRole('button', { name: 'Add competition' }).click();
  await page.locator('.competition').last().getByLabel('Competition', { exact: true }).fill('Winter meet');
  await page.locator('.competition').last().getByLabel('Date (blank = TBD)').fill('2027-12-04');
  await settle();
  r = await rules();
  check('S8', 'A competition outside the season is flagged', r.includes('Winter meet is outside the season'));
  await page.getByRole('button', { name: 'Remove Winter meet' }).click();
  await page.getByRole('button', { name: 'Add phase after the last' }).click();
  await settle();
  k = await kpis();
  check('S9', 'Adding a phase extends the season by a week (24 weeks, 5 phases) with no errors', k.includes('24 weeks') && /phases 5/.test(k) && !(await page.locator('.issues .error').count()), k);
  await page.getByRole('button', { name: 'Remove this phase' }).click();
  await page.getByLabel('Season ends (Sunday)').fill('2027-11-07');
  await page.locator('.emphasis select[aria-label="Strength, P2"]').selectOption('P');
  await settle();
  check('S10', 'Emphasis matrix edits are kept on the draft', (await page.locator('.emphasis select[aria-label="Strength, P2"]').inputValue()) === 'P' && (await page.locator('.rule-ok').count()) === 1);
  await action('Save draft').click();
  await settle();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.plan-kpis');
  await settle();
  check('S11', 'The v2 draft persists after reload', (await status()) === 'Draft' && (await page.locator('.emphasis select[aria-label="Strength, P2"]').inputValue()) === 'P');

  // ---------- Phase & Block Builder ----------
  await go(BB + '?bk=bk-2027-p1-b02');
  k = await kpis();
  check('B1', 'Development block: P1 Summer base, P1-B02, 5 weeks Jun 28 – Aug 1, Draft', k.includes('P1 Summer base') && k.includes('P1-B02') && k.includes('5 weeks') && k.includes('Jun 28 – Aug 1') && k.includes('Draft'), k);
  const chips = await page.locator('.weekly-focus .week-chip').allInnerTexts();
  check('B2', 'Weekly focus rows carry season week numbers W5–W9', chips.join(',') === 'W5,W6,W7,W8,W9', chips.join(','));
  const wl = await page.locator('.workload-bars').innerText();
  check('B3', 'Workload reads the Weekly Planner: W7 = 34 mi for Girls G3, other weeks not planned', wl.includes('34 mi') && (await page.locator('.workload').count()) === 0 && (await page.locator('.block-builder').innerText()).includes('1 of 5 weeks planned'), wl.replace(/\n/g, ' '));
  await page.getByLabel('Ends (Sunday)').fill('2027-08-08');
  await settle();
  r = await rules();
  check('B4', 'Rules: a block must sit inside its phase', r.includes('The block must sit inside Summer base'));
  await page.getByLabel('Ends (Sunday)').fill('2027-08-01');
  await page.getByLabel('Starts (Monday)').fill('2027-06-21');
  await settle();
  r = await rules();
  check('B5', 'Rules: blocks cannot overlap (Foundation ends Jun 27)', r.includes('The block overlaps Foundation'));
  await page.getByLabel('Starts (Monday)').fill('2027-06-28');
  await page.locator('.emphasis select[aria-label="Threshold (LT), W9"]').selectOption('P');
  await settle();
  check('B6', 'Stimulus grid edit shows as primary emphasis', (await page.locator('.emphasis td.em-P select[aria-label="Threshold (LT), W9"]').count()) === 1 && (await page.locator('.rule-ok').count()) === 1);
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  check('B7', 'Block goes draft → authorized and locks', (await status()) === 'Authorized' && (await page.locator('.block-form').evaluate((e) => e.disabled)) && (await page.locator('.emphasis select').count()) === 0);
  await go(DB);
  k = await kpis();
  check('D5', 'Dashboard reflects the changes: both blocks authorized; the season left review (2 under review)', k.includes('2 authorized') && /Under review 2/.test(k), k);

  // Reset
  await go(SP);
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();
  check('R1', 'Reset restores the sample season (v1, in review)', (await status()) === 'In review' && (await page.locator('.versions > li').count()) === 1);

  // ---------- Accessibility and layout ----------
  const pages = [
    ['dashboard', DB],
    ['season-planner', SP],
    ['phase-block-builder', BB + '?bk=bk-2027-p1-b02'],
  ];
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [name, url] of pages) {
        await p.goto(url, { waitUntil: 'networkidle' });
        await p.waitForSelector('.plan-kpis');
        await p.waitForTimeout(400);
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
  const failed = results.filter((x) => !x.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
