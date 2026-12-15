// EEF-011-C.3 browser checks: Live Competition (UX-008-C §1–11 and the §13 usability targets).
// Usage: node live-competition-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
const toMs = (t) => {
  const m = /(\d+):(\d\d)\.(\d)/.exec(t);
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 1000 + Number(m[3]) * 100 : NaN;
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const settle = () => page.waitForTimeout(400);
  const msg = () => page.locator('.builder-message').innerText().catch(() => '');
  const tab = (n) => page.getByRole('tab', { name: n });
  const wipe = (db) =>
    page.evaluate(
      (name) =>
        new Promise((res) => {
          const r = indexedDB.deleteDatabase(name);
          r.onsuccess = r.onerror = r.onblocked = () => res();
        }),
      db,
    );

  await page.goto(base, { waitUntil: 'networkidle' });
  await wipe('eos-xc-planning');
  await wipe('eos-xc-raceday');

  // A girls lineup: seven varsity, two JV (the fastest nine by recorded 5K)
  await page.goto(base + 'competition/lineup-builder/?meet=c1&division=girls', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lineup-list');
  await settle();
  const names = await page.locator('.lineup-athlete b').allInnerTexts();
  for (let i = 0; i < 9; i++) await page.getByLabel(`${names[i]} entry`).selectOption(i < 7 ? 'varsity' : 'jv');
  await page.locator('.builder-actions button', { hasText: 'Save draft' }).click();
  await settle();
  const varsity = names.slice(0, 7);

  // ---------- Open race day in one action from Competition Command ----------
  await page.goto(base + 'competition/?meet=c1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.comp-hero');
  await page.getByRole('link', { name: 'Live Competition' }).first().click();
  await page.waitForSelector('.live-launch');
  await settle();
  check('LC1', 'Live Competition opens from Competition Command in one action; shows the lineups it will use', page.url().includes('/competition/live/') && (await page.locator('.live-launch').innerText()).includes('7 varsity · 2 JV'));
  await page.getByRole('button', { name: 'Open race day' }).click();
  await page.waitForSelector('.race-hero');
  await settle();
  const races = await page.locator('.race-switcher button').allInnerTexts();
  const counts = (await page.locator('.race-counts').innerText()).replace(/\n/g, ' ');
  check('LC2', 'One race per division and level with entries: Girls Varsity 5K and Girls JV 5K; 7 entered, 7 pending', races.length === 2 && races[0].includes('Girls Varsity 5K') && races[1].includes('Girls JV 5K') && /Entered 7 Checked in 0 Pending 7/.test(counts), counts);

  // ---------- Check-in ----------
  await page.getByLabel(`${varsity[6]} check-in`).selectOption('withdrawn');
  await settle();
  await page.getByRole('button', { name: 'Check in all pending athletes' }).click();
  await settle();
  const cc = (await page.locator('.checkin-counts').innerText()).replace(/\n/g, ' ');
  check('LC3', 'One exception (withdrawn) plus one bulk check-in: 6 checked in, 1 withdrawn, 0 pending', /Checked in 6 Pending arrival 0 Withdrawn 1 Absent 0/.test(cc), cc);
  check('LC4', 'Arrival is kept separate from eligibility and clearance', (await page.locator('main').innerText()).includes('does not establish eligibility or medical clearance'));

  // ---------- Timing ----------
  await tab('Timing').click();
  await settle();
  check('T1', 'Capture is not possible before the race clock starts', await page.getByRole('button', { name: `Capture ${varsity[0]} at 1 km` }).isDisabled());
  await page.getByRole('button', { name: 'Start race clock' }).click();
  await page.waitForTimeout(1200);
  for (const n of varsity.slice(0, 3)) {
    await page.getByRole('button', { name: `Capture ${n} at 1 km` }).click();
    await page.waitForTimeout(250);
  }
  await settle();
  const chip1 = await page.locator('.checkpoint-tabs button').first().innerText();
  const t0 = await page.getByRole('button', { name: new RegExp(`^${varsity[0]} 1 km \\d`) }).innerText();
  check('T2', 'One tap per athlete: 3 captured at 1 km while the clock runs; last capture shown', chip1.includes('3/7') && /\d:\d\d\.\d/.test(t0) && (await page.locator('.last-action').innerText()).includes(varsity[2]), chip1.replace(/\n/g, ' '));
  check('T3', 'A captured athlete cannot be captured twice at the same checkpoint', (await page.getByRole('button', { name: `Capture ${varsity[0]} at 1 km` }).count()) === 0);
  check('T4', 'A withdrawn athlete cannot be timed', await page.getByRole('button', { name: `Capture ${varsity[6]} at 1 km` }).isDisabled());
  const before = toMs(await page.locator('.race-face b').innerText());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.race-hero');
  await tab('Timing').click();
  await settle();
  const after = toMs(await page.locator('.race-face b').innerText());
  check('T5', 'The race clock and captures survive a reload (clock still running, 3 captures)', after > before && (await page.locator('.checkpoint-tabs button').first().innerText()).includes('3/7') && (await page.locator('.race-face').innerText()) && (await page.locator('.race-hero').innerText()).includes('Race clock running'), `${before} → ${after}`);
  await page.locator('.checkpoint-tabs button').nth(1).click();
  await settle();
  const row = await page.locator('.capture-list li', { hasText: varsity[0] }).innerText();
  check('T6', 'Switching checkpoint is one tap; the previous split stays visible in timing mode', (await page.locator('.checkpoint-tabs button[aria-pressed=true]').innerText()).includes('2K') && /1 km \d:\d\d\.\d/.test(row), row.replace(/\n/g, ' '));
  await page.getByRole('button', { name: `Capture ${varsity[0]} at 2 km` }).click();
  await settle();
  // Correction keeps the original
  await page.getByRole('button', { name: new RegExp(`^${varsity[0]} 2 km \\d`) }).click();
  await page.getByLabel('Corrected time (m:ss.t)').fill('7:52.4');
  await page.getByLabel('Reason').fill('Tapped late');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await settle();
  const corrected = await page.locator('.capture-list li', { hasText: varsity[0] }).innerText();
  check('T7', 'A correction needs a reason, keeps the original and marks the capture corrected', (await msg()).includes('original time is kept') && corrected.includes('7:52.4') && corrected.includes('corrected'), corrected.replace(/\n/g, ' '));
  await page.getByRole('button', { name: new RegExp(`^${varsity[0]} 2 km 7:52`) }).click();
  check('T8', 'The correction history shows the first capture and who corrected it', /First captured \d:\d\d\.\d by Assistant Coach · 7:52\.4 by Assistant Coach \(Tapped late\)/.test(await page.locator('.correct-form').innerText()));
  await page.getByRole('button', { name: new RegExp(`^${varsity[0]} 2 km 7:52`) }).click();
  if (shots) await page.screenshot({ path: path.join(shots, 'timing-390.png'), fullPage: true });

  // ---------- Briefing in two actions ----------
  await page.getByRole('button', { name: `${varsity[1]} race plan` }).click();
  await settle();
  const brief = await page.locator('main').innerText();
  check('B1', 'Tapping a name opens the athlete briefing (no race plan yet → link to Race Strategy)', (await tab('Briefing').getAttribute('aria-selected')) === 'true' && brief.includes(varsity[1]) && brief.includes('No race plan for this athlete'));
  // ---------- Execution ----------
  await tab('Execution').click();
  await page.locator('.live-comp label', { hasText: 'Athlete' }).locator('select').selectOption({ label: varsity[0] });
  await settle();
  const ex = await page.locator('.exec-table').innerText();
  check('X1', 'Execution shows observed splits; with no plan nothing is compared or estimated', /1 km\s+—\s+\d:\d\d\.\d\s+—/.test(ex) && /2 km\s+—\s+7:52\.4/.test(ex) && /3 km\s+—\s+—\s+—/.test(ex), ex.replace(/\n/g, ' | '));

  // ---------- Observation in three actions ----------
  await tab('Observations').click();
  await settle();
  await page.getByRole('button', { name: 'Strong uphill effort' }).click();
  await page.getByRole('button', { name: 'Save observation' }).click();
  await settle();
  const log = await page.locator('.obs-log').innerText();
  check('O1', 'A quick observation takes three actions and keeps coach and time', /Observation log \(1\)/.test(await page.locator('main').innerText()) && log.includes('Strong uphill effort') && log.includes('Assistant Coach'), log.replace(/\n/g, ' | '));

  // ---------- Team positions ----------
  await tab('Team').click();
  await settle();
  const places = [2, 5, 9, 14, 21];
  for (let i = 0; i < 5; i++) await page.getByLabel(`${varsity[i]} observed place`).fill(String(places[i]));
  await settle();
  check('P1', 'Observed places at 1 km give provisional points 51, with the limitation stated', (await page.locator('.lineup-counts').innerText()).replace(/\n/g, ' ').includes('Provisional points 51') && (await page.locator('main').innerText()).includes('team rank cannot be established'));

  // ---------- Staff ----------
  await tab('Staff').click();
  await settle();
  await page.locator('.staff-rows li').nth(1).getByLabel('Responsibility').selectOption('Split capture');
  await page.locator('.staff-rows li').nth(1).getByLabel('Location').fill('1 km checkpoint');
  await page.getByRole('button', { name: 'Save assignments' }).click();
  await settle();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.race-hero');
  await tab('Staff').click();
  await settle();
  check('S1', 'Staff assignments are saved; sync is stated as this device only', (await page.locator('.staff-rows li').nth(1).getByLabel('Location').inputValue()) === '1 km checkpoint' && (await page.locator('main').innerText()).includes('This device only'));

  // ---------- Reconciliation ----------
  await tab('Reconcile').click();
  await settle();
  const rec = await page.locator('.race-reconcile').innerText();
  check('R1', 'Reconcile lists starters and missing finish times; missing stays missing', /Started\s*6/.test(rec) && /Finish missing\s*6/.test(rec) && rec.includes('Missing times stay missing'), rec.replace(/\n/g, ' ').slice(0, 160));
  check('R2', 'The race record cannot be closed before the checklist is complete', await page.getByRole('button', { name: 'Review and close race record' }).isDisabled());
  for (const t of ['Reconcile athlete participation', 'Review captured finish times', 'Review missing checkpoint observations', 'Confirm athlete post-race status', 'Review coaching observations', 'Confirm results availability']) {
    await page.getByRole('checkbox', { name: new RegExp(t) }).click();
    await page.waitForTimeout(150);
  }
  await settle();
  await page.getByRole('button', { name: 'Review and close race record' }).click();
  await page.getByRole('button', { name: 'Close race record' }).click();
  await settle();
  check('R3', 'Closing with the clock still running is refused', (await msg()).includes('Stop the race clock before closing'), await msg());
  await tab('Timing').click();
  await page.getByRole('button', { name: 'Stop race clock' }).click();
  await settle();
  check('R4', 'Stopping the race clock takes a second tap (no accidental stop)', (await page.locator('.race-hero').innerText()).includes('Race clock running'));
  await page.getByRole('button', { name: 'Tap again to stop the race clock' }).click();
  await settle();
  await tab('Reconcile').click();
  await page.getByRole('button', { name: 'Review and close race record' }).click();
  await page.getByRole('button', { name: 'Close race record' }).click();
  await settle();
  check('R5', 'The race closes; official results stay pending; records kept for Post-Race Review', (await page.locator('.race-reconcile').innerText()).includes('Race closed') && (await page.locator('main').innerText()).includes('Official results: pending'));
  await tab('Timing').click();
  await settle();
  check('R6', 'After closing, timing is locked', (await page.locator('.capture-btn:not([disabled])').count()) === 0 && (await page.locator('.save-status').innerText()).includes('Race closed'));
  // Switch race
  await page.locator('.race-switcher button', { hasText: 'Girls JV 5K' }).click();
  await settle();
  check('R7', 'Switching race is one selection; each race keeps its own clock and records', (await page.locator('.race-hero').innerText()).includes('Race clock not started') && (await page.locator('.race-face b').innerText()) === '0:00.0');
  await page.locator('.race-switcher button', { hasText: 'Girls Varsity 5K' }).click();

  // ---------- Accessibility and layout ----------
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const p = await ctx.newPage();
      await p.setViewportSize({ width: w, height: 900 });
      await p.emulateMedia({ colorScheme: theme });
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(base + 'competition/live/?meet=c1', { waitUntil: 'networkidle' });
      await p.waitForSelector('.race-hero');
      await p.locator('.race-switcher button', { hasText: 'Girls JV 5K' }).click();
      for (const t of ['Check-in', 'Timing', 'Briefing', 'Execution', 'Observations', 'Team', 'Staff', 'Reconcile']) {
        await p.getByRole('tab', { name: t }).click();
        await p.waitForTimeout(300);
        if (t === 'Timing' && theme === 'light' && w === 390) {
          // A running clock with captures, for the screenshot and checks.
          await p.getByRole('button', { name: 'Check-in' }).count();
        }
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const small = await p.evaluate(() =>
          [...document.querySelectorAll('.comp-page button, .comp-page select, .comp-page input:not([type=checkbox]), .comp-page .prep-check')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.height < 44;
            })
            .map((e) => e.textContent || e.getAttribute('aria-label'))
            .slice(0, 3),
        );
        const n = t.toLowerCase().replace(/[^a-z]+/g, '-');
        check(`A-${n}-${w}-${theme}`, `WCAG AA, no sideways scroll, 44 px controls: ${t} ${w}px ${theme}`, v.length === 0 && ov <= 0 && small.length === 0, `${v.join(', ')} ov=${ov} small=${small.join('|')}`);
        if (shots) await p.screenshot({ path: path.join(shots, `live-${n}-${w}-${theme}.png`), fullPage: true });
      }
      await p.close();
    }
  }

  await wipe('eos-xc-raceday');
  await wipe('eos-xc-planning');
  check('E1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
})();
