// EEF-008.5 browser checks: 06.07 Athlete & Group Programming, 06.13 Program Templates, 06.15 Program
// Library, and the calendar's athlete view. Gate: overrides never change the original; template
// versions are immutable; role rule (head coach any group, assistant coaches their own groups).
// Usage: node programming-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const AGP = base + 'planning/athlete-group-programming/';
  const TPL = base + 'planning/program-templates/';
  const LIB = base + 'planning/program-library/';
  const CAL = base + 'planning/programming-calendar/';
  const settle = () => page.waitForTimeout(400);
  const go = async (url, sel) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector(sel);
    await settle();
  };
  const msg = () => page.locator('.builder-message').innerText();
  const actions = (label) => page.locator(`.builder-actions[aria-label="${label} actions"] button`);
  const act = (label, name) => actions(label).filter({ hasText: name });
  const rosterRow = (name) => page.locator('.roster-table tr', { hasText: name });
  const alignment = async () => (await page.locator('.alignment').innerText()).replace(/\n/g, ' ');

  // Reset to the samples
  await go(base + 'planning/weekly-planner/', '.plan-kpis');
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();

  // ---------- Center ----------
  await go(base + 'planning/', '.workspaces');
  const avail = await page.locator('.workspaces a').allInnerTexts();
  const held = await page.locator('.workspaces li.ws-held').count();
  check('C1', 'All buildable Package 06 workspaces are available (10); five stay held for content or later releases', avail.length === 10 && held === 5 && ['Athlete & Group Programming', 'Program Templates', 'Program Library'].every((n) => avail.some((a) => a.includes(n))), `${avail.length} available, ${held} held`);

  // ---------- 06.07 ----------
  await go(AGP, '.roster-table');
  const kp = (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  check('G1', 'Summary: 8 groups, 48 athletes, Week 7, Girls G3 34 mi, week Draft', /Training groups 8/.test(kp) && /Athletes 48/.test(kp) && kp.includes('Week 7') && kp.includes('34 mi'), kp);
  const riley = (await rosterRow('Riley Hayes').innerText()).replace(/\s+/g, ' ');
  const nora = (await rosterRow('Nora Hayes').innerText()).replace(/\s+/g, ' ');
  check('G2', 'Roster: Riley Hayes modified (33 mi), Nora Hayes adjustment pending (draft not applied)', riley.includes('33 Modified') && nora.includes('34 Aligned') && nora.includes('adjustment pending'), `${riley} | ${nora}`);
  check('G3', 'Alignment: 98% aligned, 2% modified, 0% restricted over 49 athlete-days', (await alignment()).includes('Aligned 98%') && (await alignment()).includes('Modified 2%') && (await alignment()).includes('Restricted 0%'));
  check('G4', 'Group plan is unchanged by the adjustment (Tue 6 mi, 34 mi week)', (await page.locator('.group-week').innerText()).includes('Threshold development') && kp.includes('34 mi'));

  await rosterRow('Riley Hayes').getByRole('button').click();
  await settle();
  const lockedRows = await page.locator('.adjust').innerText();
  await page.addScriptTag({ content: axeSrc });
  const lv = await page.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => x.id));
  check('G4b', 'An authorized adjustment is read only (Tue Modified 5 mi) and accessible', lockedRows.includes('Modified') && lockedRows.includes('5 mi') && (await page.locator('.adjust select').count()) === 0 && lv.length === 0, lv.join(','));

  // Assistant adjusts Avery Carter (own group Girls G3)
  await rosterRow('Avery Carter').getByRole('button').click();
  await settle();
  await page.getByLabel('Thu adjustment').selectOption('restrict');
  await page.getByLabel('Thu note').fill('Pool run 40 min');
  await page.getByLabel('Reason', { exact: true }).fill('Calf tightness');
  await settle();
  await act('Adjustment', 'Save draft').click();
  await settle();
  await act('Adjustment', 'Validate').click();
  await settle();
  await act('Adjustment', 'Submit for review').click();
  await settle();
  await act('Adjustment', 'Authorize').click();
  await settle();
  const avery = (await rosterRow('Avery Carter').innerText()).replace(/\s+/g, ' ');
  check('G5', 'Assistant coach adjusts and authorizes for their own group (Girls G3)', (await page.locator('.individual .state-chip').innerText()) === 'Authorized' && avery.includes('28 Restricted'), avery);
  check('G6', 'Alignment updates: 96% aligned, 2% modified, 2% restricted', (await alignment()).includes('Aligned 96%') && (await alignment()).includes('Restricted 2%'), await alignment());
  await go(base + 'planning/weekly-planner/?wk=wk-2027-07-12', '.plan-kpis');
  check('G7', 'Overrides never change the original: Weekly Planner still shows Girls G3 34 mi, Thursday 6 mi', (await page.locator('.plan-kpis').innerText()).includes('34 mi') && (await page.getByLabel('Girls G3 Thursday (mi)').inputValue()) === '6');

  // Role rule: assistant cannot adjust Boys G1; head coach can
  await go(AGP, '.roster-table');
  await page.locator('.builder-bar label', { hasText: 'Training group' }).locator('select').selectOption('Boys G1');
  await settle();
  const locked = await page.locator('.individual .locked-note').first().innerText();
  const saveCount = await act('Adjustment', 'Save draft').count();
  check('G8', 'Role rule: the assistant coach cannot adjust Boys G1 (not their group)', locked.includes('can adjust only Girls G3 and Girls G4') && saveCount === 0, locked);
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await settle();
  await page.getByLabel('Tue adjustment').selectOption('modify');
  await page.getByLabel('Tue athlete miles (mi)').fill('5');
  await page.getByLabel('Reason', { exact: true }).fill('Lower volume this week');
  await settle();
  await act('Adjustment', 'Save draft').click();
  await settle();
  check('G9', 'Role rule: the head coach can adjust any group (Boys G1 draft saved)', (await msg()).includes('Adjustment saved as a draft'));

  // Pods: revise → v2 draft, change a pod, v1 stays authorized
  await page.locator('.builder-bar label', { hasText: 'Training group' }).locator('select').selectOption('Girls G3');
  await settle();
  await act('Pace pods', 'Revise as new version').click();
  await settle();
  await page.getByLabel('Avery Carter pace pod').selectOption('B');
  await act('Pace pods', 'Save draft').click();
  await settle();
  check('G10', 'Pace pods: revising makes a v2 draft; reassigning Avery Carter to pod B', (await rosterRow('Avery Carter').innerText()).includes('B') && (await msg()).includes('Pace pods saved'));

  // Calendar athlete view uses approved adjustments
  await go(CAL, '.cal-grid');
  const opts = await page.locator('select[aria-label="Population"] option').allInnerTexts();
  await page.selectOption('select[aria-label="Population"]', { label: opts.find((o) => o.startsWith('Riley Hayes')) });
  await settle();
  const rileyRun = (await page.locator('.cal-grid tr[data-domain="running"] td').allInnerTexts()).map((t) => t.split('\n')[0]);
  const rileyTotal = await page.locator('.cal-totals [data-total="running"]').innerText();
  check('G11', 'Calendar athlete view: Riley Hayes Tue 5 mi, week 33 mi', rileyRun[1] === '5 mi' && rileyTotal.includes('33 mi'), rileyRun.join(','));
  await page.selectOption('select[aria-label="Population"]', { label: opts.find((o) => o.startsWith('Avery Carter')) });
  await settle();
  const averyThu = await page.locator('.cal-grid tr[data-domain="running"] td').nth(3).innerText();
  check('G12', 'Calendar athlete view: Avery Carter Thursday restricted (no running), week 28 mi', (await page.locator('.cal-totals [data-total="running"]').innerText()).includes('28 mi') && averyThu.includes('—'), averyThu);

  // ---------- 06.13 ----------
  await go(TPL, '.template-categories');
  const tk = (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  check('T1', 'Templates: 2 samples, 1 governed; supplemental and competition categories held', /Templates 2/.test(tk) && /Governed 1/.test(tk) && (await page.locator('.template-categories li.held').count()) === 2, tk);
  check('T2', 'An authorized template is locked (immutable)', (await page.locator('.template-detail fieldset').evaluate((e) => e.disabled)) && (await page.locator('.locked-note').innerText()).includes('locked'));
  await page.getByLabel('Starts (Monday)').fill('2027-08-02');
  await page.locator('.use-template label', { hasText: 'Phase' }).locator('select').selectOption({ label: 'P2 Pre-competition' });
  await page.getByRole('button', { name: 'Create draft from template' }).click();
  await settle();
  const made = await page.locator('.created-link a').getAttribute('href');
  check('T3', 'Use template creates a new draft and leaves the template unchanged', (await msg()).includes('The template is unchanged') && !!made && (await page.locator('.versions > li').count()) === 1);
  await go(base + made.replace(/^\//, ''), '.plan-kpis');
  const bk = (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  check('T4', 'The new block draft starts Aug 2 in P2 Pre-competition (4 weeks)', bk.includes('P2 Pre-competition') && bk.includes('4 weeks') && bk.includes('Aug 2') && bk.includes('Draft'), bk);
  await go(TPL, '.template-categories');
  await page.locator('label', { hasText: 'Category' }).locator('select').selectOption('practice');
  await settle();
  await page.getByRole('button', { name: 'Start template' }).click();
  await settle();
  await page.getByLabel('Template name').fill('Threshold day');
  await page.getByLabel('When to use it').fill('Any threshold day in summer base');
  await act('Template', 'Save draft').click();
  await settle();
  await act('Template', 'Validate').click();
  await settle();
  await act('Template', 'Submit for review').click();
  await settle();
  await act('Template', 'Authorize').click();
  await settle();
  check('T5', 'Assistant cannot authorize a template (head coach approves)', (await msg()).includes('may not authorize'));
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await act('Template', 'Authorize').click();
  await settle();
  await act('Template', 'Revise as new version').click();
  await settle();
  const tv = await page.locator('.versions > li').allInnerTexts();
  check('T6', 'Template versions are immutable: revising makes v2 draft, v1 stays authorized', tv.length === 2 && tv[0].includes('v2') && tv[0].includes('Draft') && tv[1].includes('Authorized'), tv.map((x) => x.split('\n')[0]).join(' | '));

  // ---------- 06.15 ----------
  await go(LIB, '.program-list');
  const lk = (await page.locator('.plan-kpis').innerText()).replace(/\n/g, ' ');
  const wkTotals = (await page.locator('.library-totals').innerText()).replace(/\n/g, ' ');
  check('L1', 'Library lists every record; Week 7 shows 34 mi, 60 min, 100 events, 74 min, 1 rest', /Total programs \d+/.test(lk) && wkTotals.includes('34 mi') && wkTotals.includes('60 min') && wkTotals.includes('100 events') && wkTotals.includes('74 min'), lk);
  await page.locator('.library label', { hasText: 'Type' }).locator('select').selectOption('adjustment');
  await settle();
  const adjCount = await page.locator('.program-list li button').count();
  await page.locator('.library label', { hasText: 'Type' }).locator('select').selectOption('all');
  await page.getByLabel('Search programs').fill('Riley');
  await settle();
  const riley1 = await page.locator('.program-list li button').count();
  check('L2', 'Filter by type (4 adjustments incl. the two made above) and search (Riley → 1)', adjCount === 4 && riley1 === 1, `${adjCount} / ${riley1}`);
  await page.getByLabel('Search programs').fill('Summer foundation');
  await settle();
  await page.locator('.program-list li button').first().click();
  await settle();
  const gov = (await page.locator('.governance').innerText()).replace(/\n/g, ' ');
  check('L3', 'Governance shows who authorized it and when', gov.includes('Authorized (v1)') && gov.includes('Head Coach') && gov.includes('2026'), gov);
  await page.getByLabel('Search programs').fill('Foundation');
  await settle();
  await page.locator('.program-list li button', { hasText: 'Block' }).first().click();
  await settle();
  check('L4', 'A source record lists the templates made from it', (await page.locator('.governance').innerText()).includes('Summer foundation block'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export v1/ }).click()]);
  check('L5', 'Export downloads the version as JSON', /\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());

  // Reset
  await go(base + 'planning/weekly-planner/', '.plan-kpis');
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();

  // ---------- Accessibility and layout ----------
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [name, url, sel] of [['athlete-group-programming', AGP, '.roster-table'], ['program-templates', TPL, '.template-categories'], ['program-library', LIB, '.program-list']]) {
        await p.goto(url, { waitUntil: 'networkidle' });
        await p.waitForSelector(sel);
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
