// EEF-011-C.1/C.2 browser checks: Competition Command, Calendar, Meet Preparation, Lineup Builder, Race
// Intelligence, Race Strategy, Course, Benchmarks, Team Scoring and Championship (UX-008.01–.10, UX-008-A/B).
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
  check('CC3', 'Preparation KPIs: no lineups yet (—), 0 race plans, 8 open tasks', /Proposed entries —/.test(kpis) && /Race plans drafted 0/.test(kpis) && /Open preparation tasks 8/.test(kpis), kpis);
  const ws = await page.locator('.workspaces li').allInnerTexts();
  check('CC4', 'Twelve connected workspaces: 10 available, 2 planned with their release (011-C.3, 011-I)', ws.length === 12 && ws.filter((w) => /Available/.test(w)).length === 10 && ws.filter((w) => /Planned for 011-/.test(w)).length === 2, ws.length);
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

  // ---------- 011-C.2 Race Intelligence ----------
  await page.goto(base + 'competition/race-intelligence/?meet=c1&division=girls', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ri-list');
  await settle();
  await page.locator('.ri-list button', { hasText: 'Avery Carter' }).click();
  await settle();
  const ri = await page.locator('.ri-athlete').innerText();
  check('RI1', 'Race Intelligence: Avery’s recorded best 19:24 and 5 recorded races; projection and readiness Not loaded', /Best recorded 5K\s*19:24/.test(ri) && (await page.locator('.ri-athlete .race-bars li').count()) === 5 && /Projection and equivalency\s*Not loaded/.test(ri) && /Race readiness\s*Not loaded/.test(ri) && page.url().includes('athlete=avery'), ri.replace(/\n/g, ' | ').slice(0, 220));
  check('RI2', 'No projection range is shown anywhere', !/\d:\d\d\s*[–-]\s*\d+:\d\d/.test(await main()));
  // ---------- Race Strategy ----------
  await page.getByRole('link', { name: 'Create race strategy' }).click();
  await page.waitForSelector('.km-plan');
  await settle();
  const head1 = (await page.locator('.lineup-head').innerText()).replace(/\n/g, ' ');
  check('RS1', 'Race Strategy opens for Avery from Race Intelligence, starting at her recorded best (19:24)', head1.includes('Avery Carter') && /Target 19:24/.test(head1) && head1.includes('Not saved yet'), head1);
  const target = page.getByLabel('Target finishing time (m:ss)');
  await target.fill('19:20');
  await target.blur();
  await page.getByRole('button', { name: 'Progressive' }).click();
  await settle();
  const splits = [];
  for (let i = 1; i <= 5; i++) splits.push(await page.getByLabel(`Kilometer ${i} split`).inputValue());
  const rp = await page.locator('.comp-page').innerText();
  check('RS2', '19:20 progressive: 4:00 3:56 3:52 3:48 3:44, average 3:52/km and 6:13/mi', splits.join(' ') === '4:00 3:56 3:52 3:48 3:44' && /Average km\s*3:52/.test(rp) && /Average mile\s*6:13/.test(rp), splits.join(' '));
  check('RS3', 'The target is compared with the best without treating it as capacity', rp.includes('4 s faster than the best recorded 5K') && rp.includes('does not change the athlete’s training pace baseline'));
  const k1 = page.getByLabel('Kilometer 1 split');
  await k1.fill('4:05');
  await k1.blur();
  await settle();
  check('RS4', 'Editing a split moves the total (19:25) and elapsed times', /Total planned time\s*19:25/.test(await page.locator('.km-total').innerText()) && (await page.locator('.km-elapsed').last().innerText()).includes('19:25'));
  await page.getByLabel('Instructions').fill('Establish rhythm early and compete over the final kilometer.');
  await action('Save draft').click();
  await settle();
  await action('Validate').click();
  await settle();
  await action('Submit for review').click();
  await settle();
  await page.locator('.comp-controls label', { hasText: 'Acting as' }).locator('select').selectOption({ label: 'Head Coach' });
  await action('Authorize').click();
  await settle();
  check('RS5', 'The head coach authorizes the race plan; it is then read-only', (await page.locator('.lineup-head').innerText()).includes('Authorized') && (await page.locator('.km-plan input').count()) === 5 && (await page.locator('.km-plan input:not([disabled])').count()) === 0);
  await page.getByRole('button', { name: 'Execution only' }).isDisabled().then((d) => check('RS6', 'Objective cannot change on an authorized plan', d));
  await page.locator('.comp-controls label', { hasText: 'Athlete' }).locator('select').selectOption({ label: 'Riley Hayes · G3' });
  await settle();
  await page.getByRole('button', { name: 'Execution only' }).click();
  await settle();
  check('RS7', 'An execution objective has no finishing time or splits', (await page.locator('.lineup-head').innerText()).includes('Execution') && (await page.locator('.km-total').count()) === 0 && (await page.getByLabel('Kilometer 1 split').count()) === 0);

  // ---------- Course ----------
  await page.goto(base + 'competition/course/?meet=c1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.course-strip');
  await settle();
  check('CO1', 'Course: environmental information and course profile read Not loaded', (await page.locator('.comp-page').innerText()).match(/Not loaded/g).length >= 5);
  await page.getByLabel('Venue').fill('Fictional park course');
  await page.getByLabel('Surface').selectOption('mixed');
  await page.getByRole('button', { name: 'Add segment' }).click();
  await page.getByLabel('Segment 1 name').fill('Primary climb');
  await page.getByLabel('From km').fill('2');
  await page.getByLabel('To km').fill('3');
  await page.getByLabel('Coaching note').fill('Manage effort rather than forcing flat-course pace.');
  await settle();
  check('CO2', 'A segment shows on the 5 km strip and in the selected-segment panel', (await page.locator('.course-seg').innerText()).includes('Primary climb') && (await page.locator('.lineup-side').innerText()).includes('2–3 km'));
  await page.getByRole('button', { name: 'Save course notes' }).click();
  await settle();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.course-strip');
  await settle();
  check('CO3', 'Course notes are saved (venue, surface and segment after reload)', (await page.getByLabel('Venue').inputValue()) === 'Fictional park course' && (await page.getByLabel('Surface').inputValue()) === 'mixed' && (await page.locator('.course-seg').count()) === 1);
  check('CO4', 'Course difficulty never adjusts performance', (await main()).includes('never adds or subtracts seconds'));

  // ---------- Benchmarks ----------
  await page.goto(base + 'competition/benchmarks/?meet=c1&division=girls', { waitUntil: 'networkidle' });
  await page.waitForSelector('.race-bars');
  await settle();
  const bm = (await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ');
  const packSrc = await page.locator('.comp-grid .panel').first().innerText();
  check('BM1', 'Benchmarks use the authorized varsity lineup (7 runners, scoring five shaded) with five-runner average, fifth runner and spread', /varsity lineup/.test(packSrc) && (await page.locator('.race-bars.pack li').count()) === 7 && (await page.locator('.race-bars.pack li.scoring').count()) === 5 && /Five-runner average \(best 5K\) \d+:\d\d/.test(bm) && /First-to-fifth spread \d+ s/.test(bm), bm);
  check('BM2', 'Opponent field is Not loaded; no team ranking shown', /Opponent field Not loaded/.test(bm) && (await main()).includes('not an official ranking'));

  // ---------- Team scoring ----------
  await page.getByRole('link', { name: 'Team Scoring' }).click();
  await page.waitForSelector('.scoring-table');
  await settle();
  const runners = await page.locator('.scoring-table tbody th').evaluateAll((els) => els.map((e) => e.childNodes[0].textContent.trim()));
  check('TS1', 'Scoring starts blank: nothing predicted', (await page.locator('.scoring-verdict').innerText()).includes('Enter all five baseline places'));
  const base5 = [2, 5, 9, 14, 21];
  for (let i = 0; i < 5; i++) await page.getByLabel(`${runners[i]} baseline place`).fill(String(base5[i]));
  await page.getByLabel('Comparison team score').fill('55');
  await page.getByLabel(`${runners[4]} scenario place`).fill('15');
  await settle();
  const out = (await page.locator('.scoring-outcome').innerText()).replace(/\n/g, ' ');
  check('TS2', 'UX-008-B arithmetic: baseline 51, fifth runner 21→15 gives 45, 6 better, 10 ahead of 55', /Baseline 51/.test(out) && /Scenario 45/.test(out) && out.includes('6 points better than baseline') && out.includes('10 points ahead of the comparison team'), out);
  await page.getByLabel(`${runners[1]} scenario place`).fill('5');
  await page.getByLabel(`${runners[1]} scenario place`).fill('');
  await page.getByLabel(`${runners[0]} scenario place`).fill('5');
  await settle();
  check('TS3', 'Two runners on one place are flagged', (await page.locator('.comp-page').innerText()).includes('Two runners share place 5'));
  await page.getByRole('button', { name: 'Reset scenario' }).click();
  await settle();
  check('TS4', 'Reset returns to baseline; scenarios are not saved', (await page.locator('.scoring-verdict').innerText()).includes('Same as baseline') && (await main()).includes('Scenarios are not saved'));

  // ---------- Championship ----------
  await page.getByRole('link', { name: 'Championship Intelligence' }).first().click();
  await page.waitForSelector('.champ-timeline');
  await settle();
  const tl = (await page.locator('.champ-timeline').innerText()).replace(/\n/g, ' ');
  const ch = await page.locator('.comp-hero').innerText();
  check('CH1', 'Championship: State Championship, Week 23, Priority A, qualification Unconfirmed', ch.includes('State Championship') && ch.includes('Week 23 · Priority A') && ch.includes('Unconfirmed'), ch.replace(/\n/g, ' | '));
  check('CH2', 'Timeline W20–W23: Preparatory Invitational, preparation week, Sectional, State', /W20 Preparatory Invitational/.test(tl) && /W21 Championship preparation/.test(tl) && /W22 Sectional Championship/.test(tl) && /W23 State Championship/.test(tl), tl);
  check('CH3', 'No qualification or championship prediction is made; six connected workspaces', (await main()).includes('no qualification or championship prediction') && (await page.locator('.comp-priorities li').count()) === 6);

  // Command counts race plans
  await page.goto(base + 'competition/?meet=c1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.comp-kpis');
  await settle();
  check('CC10', 'Competition Command counts the saved race plan', /Race plans drafted 1/.test((await page.locator('.comp-kpis').innerText()).replace(/\n/g, ' ')));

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
        ['competition/race-intelligence/?meet=c1&division=girls', 'race-intelligence'],
        ['competition/race-strategy/?meet=c1&division=girls&athlete=avery', 'race-strategy'],
        ['competition/course/?meet=c1', 'course'],
        ['competition/benchmarks/?meet=c1&division=girls', 'benchmarks'],
        ['competition/team-scoring/?meet=c1&division=girls', 'team-scoring'],
        ['competition/championship/', 'championship'],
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
