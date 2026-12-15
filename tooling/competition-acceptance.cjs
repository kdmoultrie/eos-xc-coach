// EEF-011-C.1 browser checks: Competition Command, Competition Calendar, Meet Preparation and the
// Lineup Builder (UX-008.01–.04, UX-008-A; UX-008 §21 usability targets).
// Usage: node competition-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const settle = () => page.waitForTimeout(400);
  const msg = () => page.locator('.builder-message').innerText();
  const main = () => page.locator('main').innerText();
  const action = (name) => page.locator('.builder-actions button', { hasText: name });
  const resetStore = async () => {
    await page.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.deleteDatabase('eos-xc-planning');
          r.onsuccess = r.onerror = r.onblocked = () => res();
        }),
    );
  };

  // Clean start
  await page.goto(base, { waitUntil: 'networkidle' });
  await resetStore();

  // ---------- Competition Command ----------
  await page.locator('aside nav a', { hasText: /^\s*Competition\s*$/ }).first().click();
  await page.waitForSelector('.comp-hero');
  await settle();
  const hero = await page.locator('.comp-hero').innerText();
  check('CC1', 'Competition opens on Competition Command with the next competition: Season Opener, Priority C, Week 13, 46 days', page.url().endsWith('/competition/') && /NEXT COMPETITION · PRIORITY C/i.test(hero) && hero.includes('Season Opener') && hero.includes('Week 13') && hero.includes('46 days'), hero.replace(/\n/g, ' | '));
  check('CC2', 'The meet’s developmental purpose is shown', hero.includes('Establish initial competitive benchmarks.'));
  const kpis = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  check('CC3', 'Preparation KPIs: no lineups yet (—), race plans with 011-C.2, 8 open tasks', /Proposed entries —/.test(kpis) && /Race plans drafted With Race Strategy \(011-C\.2\)/.test(kpis) && /Open preparation tasks 8/.test(kpis), kpis);
  const ws = await page.locator('.workspaces li').allInnerTexts();
  check('CC4', 'Ten connected workspaces: 4 available, 6 planned with their release', ws.length === 10 && ws.filter((w) => /Available/.test(w)).length === 4 && ws.filter((w) => /Planned for 011-/.test(w)).length === 6, ws.length);
  check('CC5', 'Indicators are labeled operational, not race readiness', (await main()).includes('do not represent physiological race readiness'));
  const pri = await page.locator('.comp-priorities li').allInnerTexts();
  check('CC6', 'Coaching priorities name the lineups and open tasks', pri[0].includes('Prepare the Girls XC lineup') && pri.some((p) => p.includes('Confirm competition information')), pri.join(' | '));
  await page.locator('.comp-controls select').selectOption('c6');
  await settle();
  const hero6 = await page.locator('.comp-hero').innerText();
  check('CC7', 'Switching competition: State Championship, Priority A, Week 23 (meet kept in the URL)', /PRIORITY A/i.test(hero6) && hero6.includes('Week 23') && page.url().includes('meet=c6'), hero6.split('\n').slice(0, 3).join(' | '));
  await page.locator('.comp-controls select').selectOption('c1');
  await settle();
  // One action to open meet preparation
  await page.getByRole('link', { name: 'Prepare meet' }).click();
  await page.waitForSelector('.prep-list');
  await settle();
  check('MP1', 'Prepare meet opens Meet Preparation for that meet in one action: 0%, 8 tasks', page.url().includes('/competition/meet-preparation/') && page.url().includes('meet=c1') && (await page.locator('.prep-list li').count()) === 8 && (await page.locator('.prep-progress').innerText()).includes('0%'));

  // ---------- Meet Preparation ----------
  await page.getByRole('checkbox', { name: /Confirm competition information/ }).click();
  await settle();
  const pp = await page.locator('.prep-progress').innerText();
  check('MP2', 'Checking a task records progress (13%, 1/8) and who confirmed it', pp.includes('13%') && pp.includes('1/8') && (await page.locator('.prep-list li.done').innerText()).includes('Marked complete by Assistant Coach'), pp.replace(/\n/g, ' '));
  check('MP3', 'Checking says what it does not do (no eligibility, entries or communications)', (await page.locator('.meet-prep').innerText()).includes('does not establish eligibility, submit entries or publish communications'));
  const where = await page.locator('.prep-list li').nth(1).innerText();
  check('MP4', 'Operational tasks point to where the work is done instead of copying it', where.includes('Done in Team Administration'), where.replace(/\n/g, ' '));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.prep-list');
  await settle();
  check('MP5', 'Preparation is saved (still 1/8 after reload)', (await page.locator('.prep-progress').innerText()).includes('1/8'));
  await page.getByRole('checkbox', { name: /Review course and conditions/ }).click();
  await settle();
  await page.getByRole('checkbox', { name: /Review course and conditions/ }).click();
  await settle();
  check('MP6', 'Reopening a task keeps who reopened it', (await page.locator('.prep-list li').nth(4).innerText()).includes('Reopened by Assistant Coach') && (await page.locator('.prep-progress').innerText()).includes('1/8'));
  if (shots) await page.screenshot({ path: path.join(shots, 'meet-prep-1440.png'), fullPage: true });

  // ---------- Competition Calendar ----------
  await page.getByRole('link', { name: 'Competition Calendar' }).click();
  await page.waitForSelector('.meet-list');
  await settle();
  const rows = (await page.locator('.meet-row').allInnerTexts()).map((r) => r.replace(/\n/g, ' '));
  const expected = [
    ['28 Aug', 'Season Opener', 'Week 13', 'C'],
    ['11 Sep', 'Developmental Invitational', 'Week 15', 'C'],
    ['29 Sep', 'APS Championship', 'Week 18', 'B'],
    ['16 Oct', 'Preparatory Invitational', 'Week 20', 'B'],
    ['30 Oct', 'Sectional Championship', 'Week 22', 'B'],
    ['7 Nov', 'State Championship', 'Week 23', 'A'],
  ];
  check('CAL1', 'Calendar: the six UX-008 meets in date order with weeks and priorities', rows.length === 6 && expected.every((e, i) => e.every((x) => rows[i].includes(x))), rows.join(' | '));
  const pc = (await page.locator('.priority-counts').innerText()).replace(/\n/g, ' ');
  check('CAL2', 'Priority counts A 1, B 3, C 2', /Priority A 1 Priority B 3 Priority C 2/.test(pc), pc);
  check('CAL3', 'Calendar keeps the meet chosen elsewhere selected (Season Opener)', (await page.locator('.meet-row[aria-pressed=true]').innerText()).includes('Season Opener') && (await page.locator('.selected-meet').innerText()).includes('1 of 8 tasks'));
  await page.locator('.meet-row', { hasText: 'State Championship' }).click();
  await settle();
  const selm = await page.locator('.selected-meet').innerText();
  check('CAL4', 'Selecting a meet shows week, priority meaning and an unrecorded purpose as such', selm.includes('Week 23 · Championship') && selm.includes('Primary competitive objective') && selm.includes('Not recorded yet') && page.url().includes('meet=c6'), selm.replace(/\n/g, ' | ').slice(0, 200));
  check('CAL5', 'Priority does not trigger a taper on its own', (await main()).includes('does not trigger a taper or mileage reduction'));
  if (shots) await page.screenshot({ path: path.join(shots, 'calendar-1440.png'), fullPage: true });

  // ---------- Lineup Builder ----------
  await page.goto(base + 'competition/lineup-builder/?meet=c1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lineup-list');
  await settle();
  const head = (await page.locator('.lineup-counts').innerText()).replace(/\n/g, ' ');
  check('LU1', 'Girls XC: 26 athletes, nothing entered by default (Varsity 0/7, JV 0, Not entered 26)', (await page.locator('.lineup-list li').count()) === 26 && /Varsity 0\/7 JV 0 Not entered 26/.test(head), head);
  const ev = await page.locator('.lineup-athlete-panel').innerText();
  await page.locator('.lineup-athlete', { hasText: 'Avery Carter' }).click();
  await settle();
  const av = await page.locator('.lineup-athlete-panel').innerText();
  check('LU2', 'Selected athlete evidence: best 19:24, latest with trend, training execution, eligibility not verified', av.includes('Avery Carter') && /Best recorded 5K\s*19:24/.test(av) && /Latest 5K\s*19:24 \(−16 s vs previous\)/.test(av) && /Sessions completed\s*96%/.test(av) && /Eligibility\s*Not verified/.test(av), av.replace(/\n/g, ' | ').slice(0, 300));
  check('LU3', 'Personal best alone is said not to decide the lineup', av.includes('A personal best alone should not decide the lineup') && ev.length > 0);
  const names = await page.locator('.lineup-athlete b').allInnerTexts();
  for (const n of names.slice(0, 8)) await page.getByLabel(`${n} entry`).selectOption('varsity');
  await page.getByLabel(`${names[8]} entry`).selectOption('jv');
  await settle();
  const over = (await page.locator('.lineup-counts').innerText()).replace(/\n/g, ' ');
  check('LU4', 'Over the limit shows 8/7 and a rule error before saving', /Varsity 8\/7 JV 1/.test(over) && (await page.locator('.lineup-counts .over').count()) === 1 && (await main()).includes('Varsity has 8 athletes; the limit is 7.'), over);
  await action('Save draft').click();
  await settle();
  check('LU5', 'A draft saves without submitting anything to the meet', (await msg()).includes('Nothing is submitted to the meet'), await msg());
  await action('Validate').click();
  await settle();
  check('LU6', 'Validation refuses a lineup over the limit', (await msg()).includes('breaks one or more rules') && (await msg()).includes('the limit is 7'), await msg());
  await page.getByLabel(`${names[7]} entry`).selectOption('jv');
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await action('Authorize').click();
  await settle();
  check('LU7', 'An assistant coach cannot authorize a lineup (review-only role rule)', (await msg()).includes('may not authorize'), await msg());
  await page.locator('.comp-controls label', { hasText: 'Acting as' }).locator('select').selectOption({ label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  const locked = await page.locator('.lineup-head').innerText();
  check('LU8', 'The head coach authorizes; the lineup is locked (no entry selectors)', locked.includes('Authorized') && (await page.locator('.lineup-list select').count()) === 0 && (await page.locator('.entry-chip.varsity').count()) === 7, locked.replace(/\n/g, ' '));
  // Division switch keeps the meet
  await page.getByRole('button', { name: 'Boys XC' }).click();
  await settle();
  check('LU9', 'Switching to Boys XC keeps the meet and loads its own lineup (22 athletes, not saved)', page.url().includes('meet=c1') && page.url().includes('division=boys') && (await page.locator('.lineup-list li').count()) === 22 && (await page.locator('.lineup-head').innerText()).includes('Not saved yet'));
  await page.getByRole('button', { name: 'Girls XC' }).click();
  await settle();
  check('LU10', 'Back on Girls XC the authorized lineup is there', (await page.locator('.lineup-head').innerText()).includes('Authorized'));
  if (shots) await page.screenshot({ path: path.join(shots, 'lineup-1440.png'), fullPage: true });

  // Command reflects lineups and tasks
  await page.getByRole('link', { name: 'Competition Command' }).click();
  await page.waitForSelector('.comp-hero');
  await settle();
  const k2 = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  check('CC8', 'Command shows 9 proposed and 9 reviewed entries, 7 open tasks', /Proposed entries 9 of 48/.test(k2) && /Entries reviewed 9/.test(k2) && /Open preparation tasks 7/.test(k2), k2);
  await page.getByRole('button', { name: 'Boys', exact: true }).click();
  await settle();
  const k3 = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  check('CC9', 'Filtering to Boys: no boys lineup yet', /Proposed entries —/.test(k3), k3);
  if (shots) await page.screenshot({ path: path.join(shots, 'command-1440.png'), fullPage: true });

  // Revise
  await page.goto(base + 'competition/lineup-builder/?meet=c1&division=girls', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lineup-list');
  await settle();
  await action('Revise as new version').click();
  await settle();
  check('LU11', 'Revising creates a new draft version; the authorized one is kept', (await page.locator('.lineup-head').innerText()).includes('Draft') && (await page.locator('.versions > li').count()) === 2);

  // Season Planner records a purpose
  await page.goto(base + 'planning/season-planner/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check('SP1', 'The Season Planner lists the UX-008 meets', (await main()).includes('APS Championship') && (await main()).includes('State Championship'));

  // ---------- Accessibility and layout ----------
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const p = await ctx.newPage();
      await p.setViewportSize({ width: w, height: 900 });
      await p.emulateMedia({ colorScheme: theme });
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [u, n] of [
        ['competition/?meet=c1', 'command'],
        ['competition/calendar/?meet=c1', 'calendar'],
        ['competition/meet-preparation/?meet=c1', 'meet-prep'],
        ['competition/lineup-builder/?meet=c1&division=girls', 'lineup'],
      ]) {
        await p.goto(base + u, { waitUntil: 'networkidle' });
        await p.waitForSelector('.comp-page');
        await p.waitForTimeout(400);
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
        check(`X-${n}-${w}-${theme}`, `WCAG AA, no sideways scroll, 44 px controls: ${n} ${w}px ${theme}`, v.length === 0 && ov <= 0 && small.length === 0, `${v.join(', ')} ov=${ov} small=${small.join('|')}`);
        if (shots) await p.screenshot({ path: path.join(shots, `${n}-${w}-${theme}.png`), fullPage: true });
      }
      await p.close();
    }
  }

  // Leave the device clean
  await resetStore();
  check('E1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x.pass).length;
  console.log('\nSUMMARY', JSON.stringify({ total: results.length, passed: results.length - failed, failed }));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
})();
