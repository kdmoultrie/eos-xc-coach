// EEF-011-I browser checks: Coaching Intelligence (placeholder findings), Training Response, Decision
// Center with impact preview, Decision Outcomes and Post-Race Review (UX-007 §21, UX-008-D).
// Usage: node intelligence-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const settle = () => page.waitForTimeout(450);
  const msg = () => page.locator('.builder-message').first().innerText().catch(() => '');
  const main = () => page.locator('main').innerText();
  const action = (n) => page.locator('.builder-actions button', { hasText: n });
  const wipe = (db) =>
    page.evaluate(
      (n) =>
        new Promise((res) => {
          const r = indexedDB.deleteDatabase(n);
          r.onsuccess = r.onerror = r.onblocked = () => res();
        }),
      db,
    );
  await page.goto(base, { waitUntil: 'networkidle' });
  for (const db of ['eos-xc-planning', 'eos-xc-raceday', 'eos-xc-execution']) await wipe(db);

  // ---------- Coaching Intelligence ----------
  await page.locator('aside nav a', { hasText: /^\s*Intelligence\s*$/ }).first().click();
  await page.waitForSelector('.findings');
  await settle();
  const k = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  check('I1', 'Intelligence opens on the priority queue: 1 positive, 2 review, 0 open decisions, 0 gaps', page.url().endsWith('/intelligence/') && /Positive patterns 1 Review required 2 Open decisions 0 Evidence gaps 0/.test(k), k);
  check('I2', 'It says plainly the Intelligence platform is not connected and no scores are produced', (await main()).includes('The XC Intelligence platform is not connected') && (await main()).includes('No scores, diagnoses or causes'));
  const first = page.locator('.finding').first();
  check('I3', 'Highest priority first: Sydney Reed, Investigate, training completion', (await first.innerText()).includes('Investigate') && (await first.innerText()).includes('Sydney Reed'));
  await first.getByRole('button', { name: 'Evidence and limitations' }).click();
  await settle();
  const ev = await first.locator('.evidence').innerText();
  check('I4', 'Evidence in one action: rule, 76% (19 of 25), source and limitations', ev.includes('below 80%') && ev.includes('76% (19 of 25)') && ev.includes('fictional review fixture') && ev.includes('Cause not established.'), ev.replace(/\n/g, ' | ').slice(0, 220));
  check('I5', 'Three Intelligence workspaces are labeled as connecting to the XC Intelligence platform', (await page.locator('.workspaces li').allInnerTexts()).filter((x) => x.includes('Connects to the XC Intelligence platform')).length === 3);

  // ---------- Training Response, one action from the queue ----------
  await first.getByRole('link', { name: 'Investigate' }).click();
  await page.waitForSelector('.oea, .response-session, .muted-note');
  await settle();
  check('TR1', 'Investigate opens Training Response for that athlete and finding', page.url().includes('/intelligence/training-response/') && page.url().includes('athlete=sydney') && (await main()).includes('Training response — Sydney Reed') && (await page.locator('.finding').count()) === 3);
  check('TR2', 'With no Live Practice records the comparison says so (nothing invented)', (await main()).includes('No Live Practice records for Sydney Reed'));

  // ---------- Decision Center ----------
  await page.getByRole('link', { name: 'Prepare coaching decision' }).click();
  await page.waitForSelector('.decision-editor');
  await settle();
  const de = await page.locator('.decision-editor').innerText();
  check('D1', 'The decision starts from the finding with its evidence kept', de.includes('Sydney Reed · Training completion below prescribed volume') && de.includes('76% (19 of 25)') && de.includes('Cause not established'), de.slice(0, 160).replace(/\n/g, ' | '));
  await page.getByRole('button', { name: /Prepare prescription adjustment/ }).click();
  await page.locator('.impact fieldset', { hasText: 'Repetitions' }).getByRole('button', { name: '4', exact: true }).click();
  await page.locator('.impact fieldset', { hasText: 'Recovery duration' }).getByRole('button', { name: '60s' }).click();
  await settle();
  const im = (await page.locator('.impact table').innerText()).replace(/\s+/g, ' ');
  check('D2', 'Impact preview before authorization: 5,000→4,000 m, 21:15→17:00, 6:00→3:00, 27:15→20:00, −20%', im.includes('Main-set volume 5,000 m 4,000 m') && im.includes('Work duration 21:15 17:00') && im.includes('Total recovery 6:00 3:00') && im.includes('Main-set duration 27:15 20:00') && im.includes('Volume change Baseline -20%'), im);
  check('D3', 'Deterministic preview: no physiological response or improvement implied', (await main()).includes('No physiological response'));
  await page.getByLabel('Coaching rationale').fill('Reduce volume for the next comparable session and review completion.');
  await action('Save draft').click();
  await settle();
  check('D4', 'Saving a decision changes no prescription', (await msg()).includes('No prescription has changed') && page.url().includes('decision=dc-'), await msg());
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await action('Authorize').click();
  await settle();
  check('D5', 'An assistant coach cannot authorize a coaching decision', (await msg()).includes('may not authorize'), await msg());
  await page.locator('.comp-controls label', { hasText: 'Acting as' }).locator('select').selectOption({ label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  const dh = await page.locator('.decision-head').innerText();
  check('D6', 'The head coach authorizes; the decision is listed and locked', dh.includes('Authorized') && (await page.locator('.disposition button').first().isDisabled()) && (await page.locator('.lineup-side .comp-priorities li').count()) === 1, dh.replace(/\n/g, ' | ') + ' ' + (await msg()));
  check('D7', 'Prescription changes are routed to Athlete & Group Programming', (await main()).includes('It does not change any prescription'));

  // ---------- Decision Outcomes ----------
  await page.locator('.lineup-side').getByRole('link', { name: 'Decision outcomes' }).click();
  await page.waitForSelector('.outcome-list');
  await settle();
  const ol = await page.locator('.outcome-list').innerText();
  check('O1', 'Intervention history: observation → decision → intervention → outcome pending', /observation/i.test(ol) && ol.includes('Prepare prescription adjustment') && ol.includes('authorized by Head Coach') && ol.includes('Pending · checkpoint: Next comparable workout'), ol.replace(/\n/g, ' | ').slice(0, 260));
  await page.getByRole('button', { name: 'Record outcome review' }).click();
  await page.getByLabel('Intervention executed').fill('Four repetitions with 60 s recovery');
  await page.getByLabel('What was observed afterwards').fill('All four repetitions completed.');
  await page.getByRole('button', { name: 'Save outcome review' }).click();
  await settle();
  const ol2 = await page.locator('.outcome-list').innerText();
  check('O2', 'Outcome recorded with attribution uncertain by default', ol2.includes('All four repetitions completed.') && ol2.includes('Attribution uncertain') && ol2.includes('Four repetitions with 60 s recovery'));
  await page.goto(base + 'intelligence/?', { waitUntil: 'networkidle' });
  await page.waitForSelector('.findings');
  await settle();
  check('O3', 'Back on Intelligence: open decisions 0 (the decision is authorized)', /Open decisions 0/.test((await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ')));

  // ---------- Post-race review: lineup, race day, two finishes ----------
  await page.goto(base + 'competition/lineup-builder/?meet=c1&division=girls', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lineup-list');
  await settle();
  for (const n of ['Avery Carter', 'Mia Hayes', 'Taylor Hayes']) await page.getByLabel(`${n} entry`).selectOption('varsity');
  await action('Save draft').click();
  await settle();
  await page.goto(base + 'competition/live/?meet=c1', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open race day' }).click();
  await page.waitForSelector('.race-hero');
  await page.getByLabel('Taylor Hayes check-in').selectOption('withdrawn');
  await page.getByRole('button', { name: 'Check in all pending athletes' }).click();
  await page.getByRole('tab', { name: 'Timing' }).click();
  await page.getByRole('button', { name: 'Start race clock' }).click();
  await page.locator('.checkpoint-tabs button').nth(4).click();
  await settle();
  for (const [n, t] of [
    ['Avery Carter', '19:18.0'],
    ['Mia Hayes', '19:40.2'],
  ]) {
    await page.getByRole('button', { name: `Capture ${n} at Finish` }).click();
    await settle();
    await page.getByRole('button', { name: new RegExp(`^${n} Finish \\d`) }).click();
    await page.getByLabel('Corrected time (m:ss.t)').fill(t);
    await page.getByLabel('Reason').fill('Entered from the finish-line watch');
    await page.getByRole('button', { name: 'Save correction' }).click();
    await settle();
  }
  await page.goto(base + 'competition/?meet=c1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.workspaces');
  await page.locator('.workspaces a', { hasText: 'Post-Race Review' }).click();
  await page.waitForSelector('.results-table');
  await settle();
  const pk = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  check('P1', 'Post-Race Review: 2 finishers of 2 starters, 1 reported PB, 0 verified; official verification pending', /Race finishers 2 of 2 starters Reported personal bests 1 Finish times reviewed 0 Verified results 0/.test(pk) && (await page.locator('.comp-hero').innerText()).includes('Pending'), pk);
  const res = (await page.locator('.results-table').innerText()).replace(/\t/g, ' ');
  check('P2', 'Results: Avery 19:18 manual-corrected, 6 s faster · reported PB; Mia 19:40.2 slower; Taylor did not start', /Avery Carter 19:18 Manual, corrected 19:24 6 s faster · reported PB/.test(res) && /Mia Hayes 19:40\.2 Manual, corrected 19:13 27\.2 s slower/.test(res) && /Taylor Hayes Did not start/.test(res), res.replace(/\n/g, ' | '));
  await page.getByRole('button', { name: 'Fill from race records' }).click();
  await settle();
  const txt = await page.getByLabel('Report').inputValue();
  check('P3', 'Report draft from the records states results are coach-reported and official results pending', txt.includes('official results pending') && txt.includes('Avery Carter: 19:18 (reported personal best)') && txt.includes('Taylor Hayes: did not start'), txt.split('\n').slice(0, 4).join(' | '));
  await page.getByRole('button', { name: 'Save report draft' }).click();
  await settle();
  check('P4', 'The report draft is saved and not sent to anyone', (await page.locator('main').innerText()).includes('It is not sent to anyone'));
  await page.locator('.results-table tr', { hasText: 'Mia Hayes' }).getByRole('link', { name: 'Decision' }).click();
  await page.waitForSelector('.decision-editor');
  await settle();
  check('P5', 'A result row opens a new decision for that athlete in one action', (await page.locator('.decision-editor').innerText()).includes('Mia Hayes · race review'));

  // ---------- Accessibility and layout ----------
  const pages = [
    ['intelligence/', 'intelligence', '.findings'],
    ['intelligence/training-response/?athlete=sydney', 'training-response', '.findings'],
    ['intelligence/decisions/?new=1&athlete=sydney&finding=f-sydney-completion', 'decisions', '.decision-editor'],
    ['intelligence/outcomes/', 'outcomes', '.outcome-list'],
    ['competition/post-race/?meet=c1', 'post-race', '.results-table'],
  ];
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const p = await ctx.newPage();
      await p.setViewportSize({ width: w, height: 900 });
      await p.emulateMedia({ colorScheme: theme });
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [u, n, sel] of pages) {
        await p.goto(base + u, { waitUntil: 'networkidle' });
        await p.waitForSelector(sel);
        await p.waitForTimeout(400);
        if (n === 'decisions') await p.getByRole('button', { name: /Prepare prescription adjustment/ }).click();
        if (n === 'intelligence') await p.locator('.finding').first().getByRole('button', { name: 'Evidence and limitations' }).click();
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const small = await p.evaluate(() =>
          [...document.querySelectorAll('.comp-page button, .comp-page select, .comp-page input:not([type=checkbox])')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.height < 44;
            })
            .map((e) => e.textContent || e.getAttribute('aria-label'))
            .slice(0, 3),
        );
        check(`X-${n}-${w}-${theme}`, `WCAG AA, no sideways scroll, 44 px controls: ${n} ${w}px ${theme}`, v.length === 0 && ov <= 0 && small.length === 0, `${v.join(', ')} ov=${ov} small=${small.join('|')}`);
        if (shots) await p.screenshot({ path: path.join(shots, `${n}-${w}-${theme}.png`), fullPage: true });
      }
      await p.close();
    }
  }
  for (const db of ['eos-xc-planning', 'eos-xc-raceday', 'eos-xc-execution']) await wipe(db);
  check('E1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
})();
