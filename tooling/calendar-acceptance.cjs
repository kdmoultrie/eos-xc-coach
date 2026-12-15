// EEF-008.4 06.14 Programming Calendar: the 18 acceptance tests approved by the founder on
// 10 Dec 2026 (plan doc, “06.14 Programming Calendar: draft acceptance tests”), one check per test
// (some tests have several). Usage: node calendar-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const CAL = base + 'planning/programming-calendar/';
  const settle = () => page.waitForTimeout(350);
  const row = (d) => page.locator(`.cal-grid tr[data-domain="${d}"] td`).allInnerTexts();
  const total = (d) => page.locator(`.cal-totals [data-total="${d}"]`).innerText().then((t) => t.replace(/\n/g, ' '));
  const msg = () => page.locator('.builder-message').innerText();
  const firstLine = (xs) => xs.map((x) => x.split('\n')[0]);
  const open = async () => {
    await page.goto(CAL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.cal-grid');
    await settle();
  };

  await page.goto(base + 'planning/', { waitUntil: 'networkidle' });
  await page.locator('.workspaces a', { hasText: 'Programming Calendar' }).click();
  await page.waitForSelector('.cal-grid');
  await settle();

  // T1 Week view
  const heads = await page.locator('.cal-grid thead th button').allInnerTexts();
  const domains = await page.locator('.cal-grid tbody th').allInnerTexts();
  check('T1', 'Week view: Week 7 Mon–Sun with Running, Strength, Plyometrics, Recovery for Girls G3', heads.length === 7 && heads[0].startsWith('Mon') && heads[6].startsWith('Sun') && domains.map((d) => d.trim()).join('|') === 'Running|Strength|Plyometrics|Recovery' && (await page.locator('.plan-kpis').innerText()).includes('Week 7'), heads.map((h) => h.replace(/\n/g, ' ')).join(', '));

  // T2 Running from the Weekly Planner
  const run = firstLine(await row('running'));
  check('T2', 'Running miles per day equal the week plan; Girls G3 totals 34 mi', run.join(',') === '5 mi,6 mi,5 mi,6 mi,4 mi,8 mi,Rest' && (await total('running')).includes('34 mi'), run.join(','));

  // T3 Strength
  const str = firstLine(await row('strength'));
  check('T3', 'Strength from the practices: 30 min Tue and Thu; week 60 min (30 + 30)', str.join(',') === '—,30 min,—,30 min,—,—,—' && (await total('strength')).includes('60 min (30 + 30)'), str.join(','));

  // T4 Plyometrics
  const ply = firstLine(await row('plyometrics'));
  check('T4', 'Plyometrics from the practices: 50 events Tue and Thu; week 100 (50 + 50)', ply.join(',') === '—,50 events,—,50 events,—,—,—' && (await total('plyometrics')).includes('100 events (50 + 50)'), ply.join(','));

  // T5 Recovery
  const rec = firstLine(await row('recovery'));
  check('T5', 'Recovery per day; week 74 min shown as 70 prescribed + 4 optional', rec.join(',') === '10 min,12 min,10 min,12 min,15 min,15 min,—' && (await total('recovery')).includes('74 min (70 prescribed + 4 optional)') && (await row('recovery'))[4].includes('4 optional'), rec.join(','));

  // T6 Rest days
  const sun = (await row('running'))[6];
  check('T6', 'Sunday shows Full rest, nothing in other domains, and counts as 1 rest day', sun.includes('Rest') && sun.includes('Full rest') && (await row('strength'))[6] === '—' && (await row('recovery'))[6] === '—' && (await total('rest')).includes('1'), sun.replace(/\n/g, ' '));

  // T7 Domain filters
  await page.getByRole('checkbox', { name: 'Strength' }).uncheck();
  await settle();
  const hidden = (await page.locator('.cal-grid tr[data-domain="strength"]').count()) === 0 && (await page.locator('.cal-totals [data-total="strength"]').count()) === 0;
  await page.getByRole('checkbox', { name: 'Strength' }).check();
  await settle();
  const back = (await page.locator('.cal-grid tr[data-domain="strength"]').count()) === 1 && (await total('strength')).includes('60 min');
  check('T7', 'Turning Strength off hides its row and total; turning it on restores both', hidden && back);

  // T8 Population
  await page.selectOption('select[aria-label="Population"]', 'g:Boys G4');
  await settle();
  const b4 = await total('running');
  const opts = await page.locator('select[aria-label="Population"] option').allInnerTexts();
  const athlete = opts.find((o) => o.includes('(Girls G1)'));
  await page.selectOption('select[aria-label="Population"]', { label: athlete });
  await settle();
  const g1 = await total('running');
  const g1kpi = await page.locator('.plan-kpis').innerText();
  check('T8', 'Population recalculates: Boys G4 55 mi; a Girls G1 athlete 23 mi', b4.includes('55 mi') && g1.includes('23 mi') && g1kpi.includes('Girls G1'), `${b4} / ${g1}`);
  await page.selectOption('select[aria-label="Population"]', 'g:Girls G3');
  await settle();

  // T9 Day detail
  await page.locator('.cal-grid thead th button', { hasText: 'Tue' }).click();
  await settle();
  const items = (await page.locator('.day-detail .day-items li').allInnerTexts()).map((t) => t.replace(/\n/g, ' ').trim());
  check('T9', 'Tuesday lists warm-up, plyometrics 50, threshold 6 mi, strength 30 min, recovery 12 min in practice order', items.length === 7 && items[0].includes('½ mile easy') && items[1].includes('50 events') && /Threshold development\s*6 mi/.test(items[2]) && items[5].includes('30 min') && items[6].includes('12 min'), items.join(' | '));

  // T10 Views
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await settle();
  const month = await page.locator('.cal-main').innerText();
  const selWeek = await page.locator('.month-grid tr.selected-week').innerText();
  const todayCell = await page.locator('.month-grid td.today').innerText();
  const navToday = await page.locator('.mini-month button[aria-current="date"]').innerText();
  await page.getByRole('button', { name: 'Season', exact: true }).click();
  await settle();
  const seasonTxt = await page.locator('.season-weeks tr.selected').innerText();
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await settle();
  const dayTxt = await page.locator('.day-detail').innerText();
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await settle();
  check('T10', 'Season, month, week and day views show the same records; navigator marks the week and today', month.includes('July 2027') && selWeek.includes('6 mi') && todayCell.includes('13') && navToday === '13' && /Week 7.*Summer base.*Development.*Draft.*34/s.test(seasonTxt) && dayTxt.includes('Threshold development'), seasonTxt.replace(/\s+/g, ' '));

  // T11 Plans only
  const all = (await page.locator('.calendar').innerText()).toLowerCase();
  check('T11', 'Plans only: no recorded actuals are shown and nothing records them', !all.includes('actual') && (await page.locator('.cal-grid input').count()) === 0);

  // T12 Publication queue
  const q = (await page.locator('.queue').innerText()).replace(/\n/g, ' ');
  check('T12', 'Publication queue for Week 7: 7 draft days / 0 authorized / 0 published', /Draft days 7 Authorized 0 Published 0/.test(q), q);

  // T14 Conflict center (before T13, which edits the week)
  check('T14a', 'Conflict center: no conflicts for the sample week', (await page.locator('.conflicts').innerText()).includes('No conflicts for Girls G3'));

  // T13 Reschedule with impact review (draft week: updates the draft)
  await page.locator('.reschedule select').first().selectOption('1');
  await page.locator('.reschedule select').nth(1).selectOption('2');
  await page.getByRole('button', { name: 'Preview impact' }).click();
  await settle();
  const impact = (await page.locator('.impact').innerText()).replace(/\n/g, ' ');
  const conf = await page.locator('.conflicts').innerText();
  check('T13a', 'Moving Tuesday to Wednesday shows before/after totals and the new conflicts before saving', impact.includes('Impact review') && /Conflicts\s+0\s+\d/.test(impact) && impact.includes('New:') && conf.includes('back-to-back quality') && conf.includes('practice is dated'), impact.slice(0, 160));
  check('T14b', 'Conflict center flags back-to-back quality days and a practice on the wrong date', conf.includes('Wednesday and Thursday are back-to-back quality days') && conf.includes('Wednesday’s practice is dated 2027-07-13'));
  await page.getByRole('button', { name: 'Cancel' }).click();
  await settle();
  check('T13b', 'Cancelling leaves the week unchanged', firstLine(await row('running')).join(',') === '5 mi,6 mi,5 mi,6 mi,4 mi,8 mi,Rest');

  // T16 Controlled release + T15 horizon: authorize the week in the Weekly Planner first
  await page.getByRole('button', { name: 'Publish week' }).click();
  await settle();
  check('T15a', 'A draft week cannot be published (authorization comes first)', (await msg()).includes('Only an authorized week can be published'));
  await page.goto(base + 'planning/weekly-planner/?wk=wk-2027-07-12', { waitUntil: 'networkidle' });
  await page.waitForSelector('.plan-kpis');
  await settle();
  const act = (n) => page.locator('.builder-actions button', { hasText: n });
  await act('Validate').click();
  await settle();
  await act('Submit for review').click();
  await settle();
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await act('Authorize').click();
  await settle();
  await open();
  await page.getByRole('button', { name: 'Publish week' }).click();
  await settle();
  check('T16', 'Controlled release: the assistant coach cannot publish; the review-only label shows', (await msg()).includes('may not schedule') || (await msg()).includes('may not publish'), await msg());
  check('T16b', 'Review-only label is shown', (await page.locator('.cal-right .review-only').innerText()).includes('Review only'));

  // T13 again on an authorized week: saving creates a new draft version, original unchanged
  await page.selectOption('.cal-right select[aria-label="Acting as"]', { label: 'Head Coach' });
  await page.locator('.reschedule select').first().selectOption('0');
  await page.locator('.reschedule select').nth(1).selectOption('2');
  await page.getByRole('button', { name: 'Preview impact' }).click();
  await settle();
  const note = await page.locator('.impact .panel-detail').innerText();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await settle();
  const saved = await msg();
  await page.goto(base + 'planning/weekly-planner/?wk=wk-2027-07-12', { waitUntil: 'networkidle' });
  await page.waitForSelector('.versions');
  await settle();
  const vers = await page.locator('.versions > li').allInnerTexts();
  check('T13c', 'Saving a move on an authorized week creates draft v2 and leaves v1 authorized', note.includes('creates a new draft version') && saved.includes('Saved as draft v2. v1 is unchanged') && vers.length === 2 && vers[0].includes('v2') && vers[0].includes('Draft') && vers[1].includes('Authorized'), saved);
  await open();
  const runAfter = firstLine(await row('running'));
  check('T13d', 'The calendar shows the new draft (Monday and Wednesday swapped)', runAfter[0] === '5 mi' && (await row('running'))[0].includes('Aerobic endurance'), (await row('running'))[0].replace(/\n/g, ' '));

  // T15 Horizon: publish v1 is no longer the latest; reset and use a week outside the horizon
  await page.locator('.mini-month-head button[aria-label="Next week"]').click();
  await page.locator('.mini-month-head button[aria-label="Next week"]').click();
  await settle();
  await page.getByRole('button', { name: 'Publish week' }).isDisabled();
  check('T15b', 'Week 9 has no plan to publish (publish disabled)', await page.getByRole('button', { name: 'Publish week' }).isDisabled());
  const horizonTxt = await page.locator('.cal-right').innerText();
  check('T15c', 'The horizon is 2 weeks: Weeks 7 and 8 are publishable', horizonTxt.includes('Publishable now: Week 7, Week 8'));

  // Reset samples, authorize the sample week, publish inside the horizon as head coach
  await page.goto(base + 'planning/weekly-planner/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.plan-kpis');
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();
  await page.goto(base + 'planning/weekly-planner/?wk=wk-2027-07-12', { waitUntil: 'networkidle' });
  await page.waitForSelector('.plan-kpis');
  await settle();
  await act('Validate').click();
  await settle();
  await act('Submit for review').click();
  await settle();
  await page.selectOption('select[aria-label="Acting as"]', { label: 'Head Coach' });
  await act('Authorize').click();
  await settle();
  await open();
  await page.selectOption('.cal-right select[aria-label="Acting as"]', { label: 'Head Coach' });
  await page.getByRole('button', { name: 'Publish week' }).click();
  await settle();
  const q2 = (await page.locator('.queue').innerText()).replace(/\n/g, ' ');
  check('T15d', 'An authorized week inside the horizon publishes (queue 0 / 0 / 7)', (await msg()).includes('Week published') && /Draft days 0 Authorized 0 Published 7/.test(q2), q2);

  // T17 Competitions (Season Opener, Aug 28, priority C)
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  for (let i = 0; i < 7; i++) await page.locator('.mini-month-head button[aria-label="Next week"]').click();
  await settle();
  const aug = await page.locator('.month-grid').innerText();
  const tbd = (await page.locator('.conflicts').count()) ? await page.locator('.conflicts').first().innerText() : '';
  check('T17', 'Competitions sit on their dates with priority; every UX-008 meet is dated (011-C.1)', aug.includes('Season Opener (C)') && !tbd.includes('Competitions to be dated'), aug.includes('Season Opener (C)'));

  // Reset again so the sample is clean
  await page.goto(base + 'planning/weekly-planner/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.plan-kpis');
  await page.locator('button', { hasText: 'Reset sample data' }).click();
  await settle();

  // T18 Accessibility and layout
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      for (const v of ['Week', 'Month', 'Season', 'Day']) {
        await p.goto(CAL, { waitUntil: 'networkidle' });
        await p.waitForSelector('.cal-views');
        await p.getByRole('button', { name: v, exact: true }).click();
        await p.waitForTimeout(400);
        await p.addScriptTag({ content: axeSrc });
        const viol = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const small = await p.evaluate(() => [...document.querySelectorAll('.calendar button, .calendar select, .calendar input[type=checkbox]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 24; }).length);
        check(`T18-${v}-${w}-${theme}`, `WCAG AA, no sideways scroll, no tiny targets: ${v} ${w}px ${theme}`, viol.length === 0 && ov <= 0 && small === 0, `${viol.join(', ')} ov=${ov} small=${small}`);
        if (shots) await p.screenshot({ path: path.join(shots, `calendar-${v.toLowerCase()}-${w}-${theme}.png`), fullPage: true });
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
