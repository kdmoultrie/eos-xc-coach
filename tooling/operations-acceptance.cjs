// EEF-011-O.1/O.2/O.4 browser checks: Operations frame, Operations Home (EOS-TA-001), Registration & Compliance
// (EOS-TA-002), Physicals & Clearance (EOS-TA-003) with the Live Practice participation review, Team Finance (EOS-TA-004), Staff Management (EOS-TA-010), Facilities & Scheduling (EOS-TA-011), Meet Operations (EOS-TA-007), Meet Hosting (EOS-TA-008), Volunteers & Family Support (EOS-TA-009), Documents & Agreements (EOS-TA-013), Team Communication (EOS-TA-012), Operational Intelligence (EOS-TA-014), Equipment & Inventory (EOS-TA-005) and Travel & Team
// Logistics (EOS-TA-006). Fictional records only.
// Usage: node operations-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
const DBS = ['eos-xc-planning', 'eos-xc-operations', 'eos-xc-execution'];

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const settle = () => page.waitForTimeout(450);
  const msg = () =>
    page
      .locator('.builder-message')
      .first()
      .innerText()
      .catch(() => '');
  const main = () => page.locator('main').innerText();
  const btn = (n) => page.getByRole('button', { name: n, exact: true });
  const field = (label) =>
    page
      .locator('.ops-main label.field, .comp-page label.field', {
        has: page.locator('span', { hasText: label }),
      })
      .locator('input, select')
      .first();
  const actAs = (n) =>
    page.locator('label.field', { hasText: 'Acting as' }).locator('select').selectOption({ label: n });
  const wipe = (db) =>
    page.evaluate(
      (n) =>
        new Promise((res) => {
          const r = indexedDB.deleteDatabase(n);
          r.onsuccess = r.onerror = r.onblocked = () => res();
        }),
      db,
    );
  const go = async (u) => {
    await page.goto(base + u, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
  };
  await page.goto(base, { waitUntil: 'networkidle' });
  for (const db of DBS) await wipe(db);

  // ---------- Operations frame ----------
  await go('operations/');
  let t = await main();
  check(
    'F1',
    'Operations shows all 15 areas in 6 groups',
    (await page.locator('.ops-nav li').count()) === 15 && (await page.locator('.ops-nav h3').count()) === 6,
  );
  check(
    'F2',
    'Fourteen areas are built; Competition Management points to Competition',
    (await page.locator('.ops-nav a').count()) === 14 && /In Competition/.test(t),
  );
  check(
    'F3',
    'Planned areas carry their package number and are not links',
    (await page.locator('.ops-nav .ops-planned').count()) === 1 &&
      !/Planned · TA-014/.test(t) &&
      /Planned · TA-001/.test(t),
  );
  check('F4', 'No "later cumulative release" placeholder remains', !/later cumulative release/.test(t));
  check(
    'F6',
    'Operations Home is the current area',
    (await page.locator('.ops-nav a[aria-current="page"]').innerText()).includes('Operations Home'),
  );

  // ---------- Operations Home (TA-001) ----------
  const dim = (label) => page.locator('.readiness-grid > li', { has: page.locator('b', { hasText: label }) });
  check(
    'H1',
    'Readiness: equipment assignments 2/48 from uniform issues',
    /2\/48/.test(await dim('Equipment assignments').innerText()),
  );
  check(
    'H2',
    'Readiness: no upcoming trips is Not applicable, not zero',
    /Not applicable/.test(await dim('Travel preparation').innerText()),
  );
  check(
    'H3',
    'Readiness: areas not built show Not connected with their package',
    (await page.locator('.readiness-grid > li.planned').count()) === 1 &&
      /Planned · TA-001/.test(await dim('Season closeout preparation').innerText()),
  );
  check(
    'H4',
    'Readiness is never averaged into a score',
    /never averaged/.test(t) && !/overall readiness|readiness score:/i.test(t),
  );
  await dim('Equipment assignments').locator('summary').click();
  check(
    'H5',
    'Each dimension explains how it is counted',
    /unreturned uniform issue/.test(await dim('Equipment assignments').innerText()),
  );
  await page
    .locator('.ops-main label.field', { has: page.locator('span', { hasText: /^Team$/ }) })
    .locator('select')
    .selectOption('boys');
  await page.waitForTimeout(300);
  check(
    'H6',
    'Team context changes roster-based measures (Boys: 0/22)',
    /0\/22/.test(await dim('Equipment assignments').innerText()),
  );
  await page
    .locator('.ops-main label.field', { has: page.locator('span', { hasText: /^Team$/ }) })
    .locator('select')
    .selectOption('all');
  await page.locator('.ops-calc summary').click();
  check(
    'H7',
    'Completion calculator: 84 total, 4 exempt, 72 complete = 90%',
    /90% · 80 applicable · 8 not verified complete/.test(await page.locator('.calc-result').innerText()),
  );
  const board = page.locator('.ops-board > li');
  const nBoard = await board.count();
  check(
    'H8',
    'Priority board lists record-derived priorities with their rule and owner',
    nBoard >= 5 &&
      /Rule: A safety hold blocks issue/.test(await page.locator('.ops-board').innerText()) &&
      /Owner: Head Coach/.test(await page.locator('.ops-board').innerText()),
  );
  check(
    'H9',
    'Immediate attention items come first',
    /Immediate attention/.test(await board.first().innerText()),
  );
  await page.getByRole('button', { name: /^Due soon/ }).click();
  await page.waitForTimeout(200);
  check('H10', 'Filter by level', (await board.count()) >= 1 && (await board.count()) < nBoard);
  await page.getByRole('button', { name: /^All \(/ }).click();
  await board.first().locator('input[type=checkbox]').click();
  await settle();
  check(
    'H11',
    'Acknowledging is review only: the priority stays',
    (await board.count()) === nBoard && /1 of \d+ acknowledged by Head Coach/.test(await main()),
  );
  await actAs('Assistant Coach');
  await page.waitForTimeout(200);
  check('H12', 'Acknowledgment is per coach', /0 of \d+ acknowledged by Assistant Coach/.test(await main()));
  check(
    'H13',
    'An assistant coach cannot assign areas',
    await page.getByLabel('Travel & Logistics owner').isDisabled(),
  );
  await actAs('Head Coach');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check(
    'H14',
    'Acknowledgment persists across reload',
    /1 of \d+ acknowledged by Head Coach/.test(await main()),
  );
  await page.getByLabel('Travel & Logistics owner').selectOption({ label: 'Assistant Coach' });
  await settle();
  check(
    'H15',
    'Head coach assigns an area; it awaits acceptance',
    /Assigned, not yet accepted/.test(
      await page.locator('.supp-rows li', { hasText: 'Travel & Logistics' }).first().innerText(),
    ),
  );
  await actAs('Assistant Coach');
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await settle();
  check('H16', 'The assigned coach accepts', /Travel & Logistics accepted/.test(await msg()));
  await page.getByRole('button', { name: 'Weekly brief' }).click();
  await page.waitForTimeout(200);
  const weekly = await page.locator('.ops-brief li').count();
  await page.getByRole('button', { name: 'Daily brief' }).click();
  await page.waitForTimeout(200);
  check(
    'H17',
    'Daily and weekly briefs come from the same priorities',
    (await page.locator('.ops-brief li').count()) <= weekly && weekly <= nBoard,
  );
  t = await page.locator('.ops-calendar').innerText();
  check(
    'H18',
    'Operations calendar shows reservations and expected returns from the records',
    /reserved/.test(t) && /due back/.test(t),
  );
  await page.locator('label.ack', { hasText: 'Prepare uniforms and equipment' }).locator('input').click();
  await settle();
  check(
    'H19',
    'Season planner tick records who ticked it',
    /Assistant Coach/.test(
      await page.locator('.supp-rows li', { hasText: 'Prepare uniforms and equipment' }).innerText(),
    ) && /Preseason · 1\/6/.test(await main()),
  );
  await actAs('Head Coach');
  await page.getByLabel('Travel & Logistics owner').selectOption({ label: 'Head Coach' });
  await settle();

  // ---------- Delegation and role scope (TA-015 D092) ----------
  const actor = () =>
    page.locator('label.field', { hasText: 'Acting as' }).locator('select').first().inputValue();
  await actAs('Assistant Coach');
  await settle();
  check(
    'DG1',
    'The assistant sees areas not assigned to them as Not delegated; Equipment stays open',
    (await page.locator('.ops-nav .ops-denied').count()) === 10 &&
      (await page.locator('.ops-nav a', { hasText: 'Equipment & Inventory' }).count()) === 1 &&
      /not delegated to you are not shown/.test(await main()),
  );
  await go('operations/finance/');
  t = await main();
  check(
    'DG2',
    'Opening a non-delegated area directly shows Not delegated, not its records',
    /Not delegated/.test(t) &&
      /has not been assigned to Assistant Coach/.test(t) &&
      (await page.locator('.ops-main .readiness-grid, .ops-main table').count()) === 0,
  );
  check('DG3', 'Acting as carries across Operations pages', (await actor()) === 'coach-asst');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(300);
  await page.addScriptTag({ content: axeSrc });
  const dgAxe = await page.evaluate(async () =>
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
      (x) => `${x.id}×${x.nodes.length}`,
    ),
  );
  const dgOv = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  const dgTabs = await page.locator('.ops-tabs a').count();
  await go('operations/more/');
  const dgMenu = await page.locator('.more-off', { hasText: 'Not delegated' }).count();
  check(
    'DG3b',
    'Not delegated state at 390 px: WCAG AA, no sideways scroll; More marks areas not delegated',
    dgAxe.length === 0 && dgOv <= 0 && dgTabs === 5 && dgMenu === 10,
    `${dgAxe.join(', ')} ov=${dgOv} tabs=${dgTabs} more=${dgMenu}`,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await go('competition/meet-operations/');
  check(
    'DG4',
    'Meet Operations follows the Competition preparation assignment',
    /Not delegated/.test(await main()) && /Competition preparation/.test(await main()),
  );
  await go('competition/lineup-builder/');
  check('DG5', 'Standard coaching is not gated', !/has not been assigned to/.test(await main()));
  await go('operations/intelligence/');
  check(
    'DG6',
    'Operational Intelligence counts withheld items instead of showing them',
    /from areas not delegated to you are not shown/.test(await main()),
  );
  await go('operations/');
  await actAs('Head Coach');
  await settle();
  check('DG7', 'The head coach sees every area', (await page.locator('.ops-nav .ops-denied').count()) === 0);
  await page.getByLabel('Team Finance owner').selectOption({ label: 'Assistant Coach' });
  await settle();
  await actAs('Assistant Coach');
  await go('operations/finance/');
  check(
    'DG8',
    'Assigning an area delegates it to the assistant',
    !/has not been assigned to/.test(await main()) &&
      (await page.locator('.ops-nav a', { hasText: 'Team Finance' }).count()) === 1,
  );
  // Delegate the remaining areas so the area checks below keep testing head-coach-only actions.
  await go('operations/');
  await actAs('Head Coach');
  for (const area of [
    'Registration & Compliance',
    'Physicals & Clearance',
    'Documents & Agreements',
    'Staff Management',
    'Facilities & Scheduling',
    'Travel & Logistics',
    'Meet Hosting',
    'Volunteers & Family Support',
    'Team Communication',
    'Competition preparation',
  ]) {
    await page.getByLabel(`${area} owner`).selectOption({ label: 'Assistant Coach' });
    await page.waitForTimeout(250);
  }
  await actAs('Assistant Coach');
  await settle();
  check(
    'DG9',
    'With every area assigned the assistant has no Not delegated area',
    (await page.locator('.ops-nav .ops-denied').count()) === 0,
  );
  await actAs('Head Coach');
  await settle();

  // ---------- Labels and states (TA-015 D012, D018, D020, D106) ----------
  t = await page.locator('.ops-nav').innerText();
  check(
    'LS1',
    'Navigation uses “Staff Management”',
    /Staff Management/.test(t) && !/Staff & Credentials/.test(t),
  );
  await page.locator('.ops-nav a', { hasText: 'Staff Management' }).click();
  await page.waitForURL(/operations\/staff\//);
  await page.waitForTimeout(600);
  check(
    'LS2',
    'Staff Management keeps its address',
    /Staff Management/.test(await main()) && /\/operations\/staff\/$/.test(page.url()),
  );
  await go('operations/');
  const firstPriority = page.locator('.ops-board li a, .priority-row a').first();
  await firstPriority.click();
  await page.waitForTimeout(800);
  check(
    'LS3',
    'A priority opened from Operations Home offers the way back',
    /from=%2Foperations%2F/.test(page.url()) &&
      (await page.locator('.back-link', { hasText: 'Back to Operations Home' }).count()) === 1,
  );
  await page.locator('.back-link').click();
  await page.waitForURL(/\/operations\/$/);
  check('LS4', 'Back returns to Operations Home', /\/operations\/$/.test(page.url()));
  await go('operations/intelligence/?tab=findings');
  await field('Classification').selectOption({ label: 'Time-sensitive' });
  await settle();
  await page.locator('.doc-queue button').nth(1).click();
  await settle();
  const pickedFinding = await page.locator('.ops-main .panel h2, .ops-main .panel h3').nth(1).innerText();
  await page.locator('.ops-main a.button-link', { hasText: /^Open in / }).click();
  await page.waitForTimeout(900);
  check(
    'LS5',
    'Opening a finding’s source offers Back to Operational Intelligence',
    (await page.locator('.back-link', { hasText: 'Back to Operational Intelligence' }).count()) === 1,
  );
  await page.locator('.back-link').click();
  await page.waitForURL(/operations\/intelligence\//);
  await page.waitForTimeout(800);
  check(
    'LS6',
    'Back restores the filtered view and the chosen finding',
    (await field('Classification').inputValue()) === 'timeSensitive' &&
      /class=timeSensitive/.test(page.url()) &&
      /finding=/.test(page.url()) &&
      (await page.locator('.ops-main .panel h2, .ops-main .panel h3').nth(1).innerText()) === pickedFinding,
  );
  await go('operations/documents/?tab=review');
  await field('Status').selectOption({ label: 'Expired' });
  await settle();
  check(
    'LS7',
    'Filters live in the address; an empty view says why and what to do',
    /status=expired/.test(page.url()) &&
      (await page.locator('.state-empty', { hasText: 'No documents in this view' }).count()) === 1,
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  check('LS8', 'The filter survives a reload', (await field('Status').inputValue()) === 'expired');
  const other = await ctx.newPage();
  await other.goto(`${base}operations/intelligence/?tab=findings`, { waitUntil: 'networkidle' });
  await other.waitForTimeout(800);
  await other.getByRole('button', { name: 'Acknowledge' }).click();
  await other.waitForTimeout(600);
  await page.waitForTimeout(400);
  check(
    'LS9',
    'A change in another tab marks this view out of date',
    (await page.locator('.state-stale', { hasText: 'changed in another tab or window' }).count()) === 1,
  );
  await other.close();
  await page.locator('.state-stale').getByRole('button', { name: 'Refresh' }).click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(700);
  check('LS10', 'Refresh clears the notice', (await page.locator('.state-stale').count()) === 0);
  await go('operations/documents/?tab=review&status=expired&from=%2Foperations%2F');
  const other2 = await ctx.newPage();
  await other2.goto(`${base}operations/intelligence/?tab=findings`, { waitUntil: 'networkidle' });
  await other2.waitForTimeout(700);
  await other2.getByRole('button', { name: 'Acknowledge' }).click();
  await other2.waitForTimeout(500);
  await other2.close();
  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(400);
  await page.addScriptTag({ content: axeSrc });
  const lsAxe = await page.evaluate(async () =>
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
      (x) => `${x.id}×${x.nodes.length}`,
    ),
  );
  const lsOv = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  const lsShown = await page.locator('.back-link, .state-stale, .state-empty').count();
  check(
    'LS10b',
    'Back link, out-of-date and empty states at 390 px: WCAG AA, no sideways scroll',
    lsAxe.length === 0 && lsOv <= 0 && lsShown === 3,
    `${lsAxe.join(', ')} ov=${lsOv} shown=${lsShown}`,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await go('operations/finance/?from=https%3A%2F%2Fexample.com%2F');
  check(
    'LS11',
    'A return route to another site is ignored',
    (await page.locator('.back-link').count()) === 0,
  );
  await actAs('Assistant Coach');
  await settle();
  check(
    'LS12',
    'Acting as the assistant explains why head-coach actions cannot be used',
    /actions reserved for the head coach are shown but cannot be used/.test(await main()),
  );
  await actAs('Head Coach');
  await go('operations/');
  await page.locator('.ops-nav a', { hasText: 'Equipment & Inventory' }).click();
  await page.waitForURL(/operations\/equipment/);
  await page.waitForTimeout(700);
  check(
    'F5',
    'Equipment opens from the Operations navigation, marked current',
    (await page.locator('.ops-nav a[aria-current="page"]').innerText()).includes('Equipment'),
  );

  // ---------- Equipment: overview ----------
  t = await main();
  check(
    'E1',
    'Overview shows tracked items and priorities from fictional records',
    /Safety hold/.test(t) && /Overdue return/.test(t) && /Inspection/.test(t),
  );
  check(
    'E2',
    'Overdue return is administrative, not a charge or fault',
    /not a charge or a finding of fault/.test(t),
  );

  // ---------- Registry: safety hold ----------
  await go('operations/equipment/?tab=registry&item=EQ-000124');
  t = await main();
  check(
    'E3',
    'Held sled is unavailable with the hold reason shown',
    /Unavailable: Safety hold: Reported frayed harness strap/.test(t),
  );
  check('E4', 'Check out is blocked while held', await btn('Check out').isDisabled());
  await actAs('Assistant Coach');
  await field('Release evidence').fill('Strap replaced');
  check(
    'E5',
    'An assistant coach cannot release a safety hold',
    await page.getByRole('button', { name: /Release safety hold/ }).isDisabled(),
  );
  await field('Inspection note').fill('Strap checked');
  await btn('Record inspection passed').click();
  await settle();
  check(
    'E6',
    'A passed inspection does not lift a safety hold',
    /does not lift a safety hold/.test(await msg()) &&
      /Safety hold/.test(await page.locator('.avail-banner').innerText()),
  );
  await actAs('Head Coach');
  await field('Release evidence').fill('Strap replaced by vendor');
  await page.getByRole('button', { name: /Release safety hold/ }).click();
  await settle();
  check(
    'E7',
    'Head coach releases the hold with evidence; sled becomes available',
    /^Available/.test(await page.locator('.avail-banner').innerText()),
  );
  check(
    'E8',
    'Release is in the item history',
    /Strap replaced by vendor/.test(await page.locator('.asset-history').innerText()),
  );

  // ---------- Registry: check out and return ----------
  await go('operations/equipment/?tab=registry&item=EQ-000123');
  await field('Recipient').selectOption({ index: 1 });
  await field('Purpose').fill('Hill session');
  await btn('Check out').click();
  await settle();
  t = await main();
  check(
    'E9',
    'Serialized sled checks out and becomes unavailable',
    /Checked out to/.test(await msg()) && /Unavailable/.test(await page.locator('.avail-banner').innerText()),
  );
  await page.getByRole('button', { name: 'Return', exact: true }).first().click();
  await field('Condition')
    .selectOption('damaged')
    .catch(() => {});
  await btn('Record return').click();
  await settle();
  check(
    'E10',
    'Return is recorded; holds are unchanged by a return',
    /Return recorded/.test(await msg()) && /Holds are unchanged/.test(await msg()),
  );

  // ---------- Quantity item: availability arithmetic ----------
  await go('operations/equipment/?tab=registry&item=EQ-000160');
  check(
    'E11',
    'Cones show 50 available of 60 (10 with the Assistant Coach)',
    /50 available/.test(await page.locator('.asset-list').innerText()),
  );
  await go('operations/equipment/?tab=registry&item=EQ-000130');
  t = await main();
  check('E12', 'GPS watch checkout to Avery is shown overdue', /Avery/.test(t) && /[Oo]verdue/.test(t));

  // ---------- Uniforms ----------
  await go('operations/equipment/?tab=uniforms');
  t = await main();
  check(
    'U1',
    'Uniform stock and issued pieces are shown',
    /Avery/.test(t) && /Sydney/.test(t) && (await page.locator('table.prescriptions').count()) >= 1,
  );
  const issued = await page.locator('.obs-log li').count();
  await page.getByRole('button', { name: 'Returned damaged' }).first().click();
  await settle();
  check(
    'U2',
    'A damaged uniform return becomes unusable stock',
    /unusable stock/.test(await msg()) && (await page.locator('.obs-log li').count()) === issued - 1,
  );
  check('U3', 'Order planner is a planning estimate', /Planning estimate only/.test(await main()));

  // ---------- Reservations ----------
  await go('operations/equipment/?tab=reservations');
  check(
    'R1',
    'Overlapping request (15:00–16:30 + setup) conflicts with the 16:00 reservation',
    /Conflicts with/.test(await page.locator('.avail-banner').innerText()),
  );
  check(
    'R2',
    'Conflicting reservation cannot be saved',
    await page.getByRole('button', { name: /^Reserve/ }).isDisabled(),
  );
  await field('Start').fill('13:00');
  await field('End').fill('14:00');
  await page.waitForTimeout(200);
  check(
    'R3',
    'A non-overlapping window fits',
    /No conflicting reservation/.test(await page.locator('.avail-banner').innerText()),
  );
  await field('Purpose').fill('Time trial');
  await page.getByRole('button', { name: /^Reserve/ }).click();
  await settle();
  const r4 = await msg();
  check('R4', 'Reservation is recorded', /Reserved Electronic timing system A 2027-07-15 13:00/.test(r4), r4);

  // ---------- Physical count ----------
  await go('operations/equipment/?tab=count');
  await page.getByRole('button', { name: /Start count/ }).click();
  await settle();
  await page.getByLabel('Cones counted').fill('48');
  await page.waitForTimeout(400);
  t = await main();
  check(
    'C1',
    'Count compares with records; uncounted items stay pending',
    /-2/.test(t) && /Pending/.test(t) && /not treated as missing/.test(t),
  );
  await actAs('Assistant Coach');
  check(
    'C2',
    'Only the head coach applies a count',
    await page.getByRole('button', { name: /Apply counted quantities/ }).isDisabled(),
  );
  await actAs('Head Coach');
  await page.getByRole('button', { name: /Apply counted quantities/ }).click();
  await settle();
  check('C3', 'Applied count is logged in the item history', /Count applied/.test(await msg()));
  await go('operations/equipment/?tab=registry&item=EQ-000160');
  check(
    'C4',
    'Item history shows Expected 50, counted 48',
    /Expected 50, counted 48/.test(await page.locator('.asset-history').innerText()),
  );

  // ---------- Replacement ----------
  await go('operations/equipment/?tab=replacement');
  t = await main();
  check('P1', 'Replacement planning shows whole-dollar estimates', /\$[\d,]+/.test(t));

  // ---------- Travel ----------
  await go('operations/travel/');
  t = await main();
  check(
    'T1',
    'Travel portfolio lists the season competitions with no trips yet',
    /Season travel portfolio/.test(t) && /No trip/.test(t),
  );
  check('T2', 'Lifecycle explains head-coach authorization', /head coach authorizes/i.test(t));
  await page.locator('.priority-row').first().click();
  await page.waitForURL(/trip=/);
  await page.waitForTimeout(800);
  check(
    'T3',
    'Creating a trip opens it in Draft with staff travelers',
    /Trip created/.test(await msg()) && /Draft/.test(await page.locator('.lineup-head').innerText()),
  );
  check(
    'T4',
    'Six approval dependencies start Pending; nothing is combined into a score',
    (await page.locator('.supp-rows select').count()) === 6 &&
      /not combined into a readiness or safety score/.test(await main()),
  );
  await btn('Move to Planning').click();
  await settle();
  await btn('Move to Approval review').click();
  await settle();
  check(
    'T5',
    'Approval review needs at least one selected athlete',
    /athlete/i.test(await msg()) && /Planning/.test(await page.locator('.lineup-head').innerText()),
  );

  // Roster
  await page.getByRole('tab', { name: /Roster/ }).click();
  await settle();
  const pick = page.locator('label.field', { hasText: 'Add an athlete' }).locator('select');
  for (const id of ['avery', 'sydney', 'jordan']) {
    await pick.selectOption(id);
    await btn('Add').click();
    await settle();
  }
  await btn('Select all proposed athletes').click();
  await settle();
  check(
    'T6',
    'Athletes added and selected; permission stays outstanding',
    /All proposed athletes selected/.test(await msg()) &&
      (await page.getByLabel('Avery Carter permission').inputValue()) === 'outstanding',
  );
  await page.getByLabel('Avery Carter permission').selectOption('recorded');
  await settle();
  check(
    'T7',
    'Permission recorded separately from selection',
    (await page.getByLabel('Avery Carter selection').inputValue()) === 'selected',
  );

  // Transport
  await page.getByRole('tab', { name: /Transport/ }).click();
  await settle();
  await field('Label').fill('Van 1');
  await field('Passenger seats').fill('3');
  await field('Unavailable seats').fill('0');
  await btn('Request vehicle').click();
  await settle();
  await btn('Assign open seats').click();
  await settle();
  t = await main();
  check(
    'T8',
    'Capacity counts seats against travelers (5 travelers, 3 seats)',
    /Remaining seats\s*-2/.test(t),
  );
  check(
    'T9',
    'Auto-assign fills seats athletes first, leaving the rest unassigned',
    (await page.getByLabel('Avery Carter vehicle').inputValue()) !== '' && /Van 1/.test(t),
  );

  // Itinerary
  await page.getByRole('tab', { name: /Itinerary/ }).click();
  await settle();
  t = await main();
  check(
    'T10',
    'Departure planner works back from the arrival target',
    /Proposed departure/.test(t) && /Team assembly/.test(t) && /no live route/i.test(t),
  );
  check('T11', 'Room assignments are not kept or shared', /Room assignments are not kept here/.test(t));

  // Budget
  await page.getByRole('tab', { name: /Budget/ }).click();
  await settle();
  await field('Entry fee per athlete ($)').fill('12.50');
  await field('Transportation total ($)').click();
  await settle();
  t = await main();
  check(
    'T12',
    'Entry fees compute in whole cents ($37.50 for 3 athletes)',
    /\$37\.50/.test(t) && /Team Finance/.test(t),
  );

  // Equipment
  await page.getByRole('tab', { name: /Equipment/ }).click();
  await settle();
  const eq = page
    .locator('.ops-main label.field', { has: page.locator('span', { hasText: /^Equipment$/ }) })
    .locator('select');
  await eq.selectOption('EQ-000102');
  await btn('Add').click();
  await settle();
  await btn('Mark packed').first().click();
  await settle();
  check(
    'T13',
    'Unavailable equipment (inspection overdue) cannot be packed',
    /unavailable|overdue|inspection/i.test(await msg()) && (await btn('Mark packed').count()) === 1,
  );
  await eq.selectOption('EQ-000110');
  await btn('Add').click();
  await settle();
  await page
    .locator('.supp-rows li', { hasText: 'Team tents' })
    .getByRole('button', { name: 'Mark packed' })
    .click();
  await settle();
  check('T14', 'Available equipment is packed', /Team tents packed/.test(await msg()));

  // Travel day
  await page.getByRole('tab', { name: /Travel day/ }).click();
  await settle();
  t = await main();
  check(
    'T15',
    'No checkpoint record counts as expected, never absent',
    /No record \(expected\)/.test(t) && /never absent/.test(t),
  );
  await page.getByLabel('Avery Carter at Assembly').selectOption('present');
  await settle();
  check(
    'T16',
    'Checkpoint record is attributed',
    /Present · /.test(await page.locator('.supp-rows li', { hasText: 'Avery Carter' }).innerText()),
  );
  await page.getByLabel('Sydney Reed at Assembly').selectOption('exception');
  await settle();
  check(
    'T17',
    'An exception needs a note before it is recorded',
    (await page.locator('.exception-entry').count()) === 1,
  );

  // Exceptions
  await page.getByRole('tab', { name: /Exceptions/ }).click();
  await settle();
  await field('What happened').fill('Bus 20 minutes late');
  await btn('Record exception').click();
  await settle();
  check('T18', 'Exception recorded and shown open', /1 open/.test(await main()));

  // Lifecycle: authorize with conditions; assistant cannot cancel
  await page.getByRole('tab', { name: /Overview/ }).click();
  await settle();
  await btn('Move to Approval review').click();
  await settle();
  await actAs('Assistant Coach');
  await btn('Authorize trip').click();
  await settle();
  check(
    'T19',
    'Only the head coach authorizes a trip',
    /head coach/i.test(await msg()) && /Approval review/.test(await page.locator('.lineup-head').innerText()),
  );
  await actAs('Head Coach');
  await btn('Authorize trip').click();
  await settle();
  t = await main();
  check(
    'T20',
    'Authorized with outstanding approvals listed as conditions',
    /Authorized/.test(await page.locator('.lineup-head').innerText()) && /conditions outstanding/.test(t),
  );
  await actAs('Assistant Coach');
  await field('Cancellation reason').fill('Weather');
  await page.getByRole('button', { name: /Cancel trip/ }).click();
  await settle();
  check('T21', 'An assistant coach cannot cancel a trip', /head coach/i.test(await msg()));
  for (const s of ['Preparation', 'Active travel', 'Returned', 'Reconciliation']) {
    await btn(`Move to ${s}`).click();
    await settle();
  }
  await btn('Move to Closed').click();
  await settle();
  check(
    'T22',
    'Closing is blocked while packed equipment is out or exceptions are open',
    !/Closed/.test(await page.locator('.lineup-head .state-chip').innerText()) && (await msg()).length > 0,
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check(
    'T23',
    'Trip persists across reload',
    /Reconciliation/.test(await page.locator('.lineup-head').innerText()) &&
      (await page.locator('.trip-flow li.now').innerText()) === 'Reconciliation',
  );
  check(
    'T24',
    'Review-only disclaimer present',
    /Nothing is booked, paid, tracked or sent/.test(await main()),
  );
  const tripHref = page.url();

  // ---------- Live Practice participation review (TA-003 §12) ----------
  await go('practice/live/');
  await page.getByRole('button', { name: 'Start Live Practice' }).click();
  await page.waitForTimeout(900);
  t = await page.locator('.attendance').innerText();
  check(
    'LP1',
    'Attendance shows the participation review for the group in scope',
    /Participation review: 2 athletes with a published limitation or unresolved clearance/.test(t),
  );
  check(
    'LP2',
    'Flags give the reason without clinical detail',
    /Unresolved: physical expired/.test(t) && /Unresolved: physical not received/.test(t),
  );
  await page.getByRole('button', { name: /^Boys G4/ }).click();
  await page.waitForTimeout(400);
  check(
    'LP3',
    'Outside delegated scope the assistant coach sees no clearance',
    /outside your delegated scope/.test(await page.locator('.attendance').innerText()),
  );
  await actAs('Head Coach');
  await page.waitForTimeout(300);
  t = await page.locator('.attendance').innerText();
  check(
    'LP4',
    'Head coach sees the published limitation on attendance',
    /Not authorized: No running or competition/.test(t),
  );

  // ---------- Registration & Compliance (TA-002) ----------
  await go('operations/registration/');
  const rows = page.locator('.compliance-matrix tbody tr');
  const outstanding = await rows.count();
  check('RG1', 'Matrix opens on athletes with outstanding requirements', outstanding > 0 && outstanding < 48);
  await page.getByRole('button', { name: 'All athletes' }).click();
  await page.waitForTimeout(200);
  check(
    'RG2',
    'All athletes: 48 rows, one cell per obligation, "—" where a requirement does not apply',
    (await rows.count()) === 48 && /—/.test(await page.locator('.compliance-matrix').innerText()),
  );
  check('RG3', 'No overall compliance label', /there is no overall compliance label/.test(await main()));
  await go('operations/registration/?tab=athlete&athlete=avery');
  t = await main();
  check(
    'RG4',
    'Athlete profile: requirement states shown individually (Avery 3/5 verified)',
    /Verified\s*3\/5/.test(t) && /Academic eligibility evidence/.test(t),
  );
  check(
    'RG5',
    'Six authorization domains judged separately; never an eligibility determination',
    (await page.locator('.supp-rows li').count()) === 6 &&
      /does not determine eligibility/.test(t) &&
      /Participation evidence remains unresolved/.test(t),
  );
  await field('Athlete information confirmation exception reason').fill('Records held by previous school');
  await page
    .locator('.ob-list li', { hasText: 'Athlete information confirmation' })
    .getByRole('button', { name: 'Request exception' })
    .click();
  await settle();
  check(
    'RG6',
    'Exception requested; the requirement stays',
    /Exception requested/.test(await msg()) && /Exception requested: Records held/.test(await main()),
  );
  await go('operations/registration/?tab=exceptions');
  await actAs('Assistant Coach');
  check(
    'RG7',
    'Only the head coach decides exceptions',
    await page.getByRole('button', { name: 'Approve (waive)' }).isDisabled(),
  );
  await actAs('Head Coach');
  await page.getByRole('button', { name: 'Approve (waive)' }).click();
  await settle();
  check('RG8', 'A decision needs a recorded basis', /basis/.test(await msg()));
  await page.locator('.obs-log input').first().fill('Policy 4.2 transfer allowance');
  await page.getByRole('button', { name: 'Approve (waive)' }).click();
  await settle();
  check('RG9', 'Approved exception waives the obligation', /obligation waived/.test(await msg()));
  await go('operations/registration/?tab=athlete&athlete=avery');
  check(
    'RG10',
    'Waived obligation keeps its requirement and decision',
    /Waived\s*1/.test(await main()) && /Exception approved by Head Coach: Policy 4.2/.test(await main()),
  );
  await go('operations/registration/?tab=review');
  const q0 = await page.locator('.obs-log > li').count();
  await actAs('Assistant Coach');
  check(
    'RG11',
    'Only the verification authority records a disposition',
    await page.getByRole('button', { name: 'Verify', exact: true }).first().isDisabled(),
  );
  await actAs('Head Coach');
  await page.getByRole('button', { name: 'Return for correction' }).first().click();
  await settle();
  check('RG12', 'Return for correction needs a note', /correcting/.test(await msg()));
  await page.getByRole('button', { name: 'Start review' }).first().click();
  await settle();
  await page.getByRole('button', { name: 'Verify', exact: true }).first().click();
  await settle();
  check(
    'RG13',
    'Verified item leaves the queue',
    /Verified complete/.test(await msg()) && (await page.locator('.obs-log > li').count()) === q0 - 1,
  );
  check(
    'RG14',
    'No bulk verification; no documents held',
    /Bulk verification is not offered/.test(await main()) &&
      /Medical documents never come through this queue/.test(await main()),
  );
  await go('operations/registration/?tab=requirements');
  const ruleCount = () => page.locator('.calc-result').innerText();
  check(
    'RG15',
    'Applicability explorer: a new athlete has 6 applicable requirements',
    /^6 applicable/.test(await ruleCount()),
  );
  await page.getByRole('button', { name: 'Transfer', exact: true }).click();
  await page.locator('label.ack', { hasText: 'team trip' }).locator('input').click();
  await page.waitForTimeout(200);
  check(
    'RG16',
    'Transfer with a team trip: 7 applicable requirements',
    /^7 applicable/.test(await ruleCount()),
  );
  check(
    'RG17',
    'Requirements are labeled fictional and configurable',
    /not official school, association or legal requirements/.test(await main()),
  );

  // ---------- Physicals & Clearance (TA-003) ----------
  await go('operations/clearance/');
  const crow = page.locator('.compliance-matrix tbody tr');
  check(
    'CL1',
    'Head coach matrix: 12 athletes need attention, practice and meet shown separately',
    (await crow.count()) === 12 &&
      /Practice/.test(await page.locator('.compliance-matrix thead').innerText()) &&
      /Meet/.test(await page.locator('.compliance-matrix thead').innerText()),
  );
  check(
    'CL2',
    'Missing or expired evidence is Unresolved, never clear',
    /Unresolved/.test(await page.locator('.compliance-matrix').innerText()) &&
      /never clear/.test(await main()),
  );
  await actAs('Assistant Coach');
  await page.getByRole('button', { name: 'All athletes' }).click();
  await page.waitForTimeout(200);
  t = await page.locator('.compliance-matrix').innerText();
  check(
    'CL3',
    'Assistant coach sees only delegated groups',
    /Delegated scope: Girls G3, Girls G4/.test(await main()) && !/Boys G/.test(t) && (await crow.count()) > 0,
  );
  await go('operations/clearance/?tab=athlete&athlete=demo-8');
  await actAs('Assistant Coach');
  await page.waitForTimeout(200);
  check(
    'CL4',
    'A profile outside the delegated scope is not shown',
    /outside your delegated scope/.test(await main()),
  );
  await actAs('Head Coach');
  await page.waitForTimeout(300);
  t = await main();
  check(
    'CL5',
    'Profile shows published status and limitation only, no clinical detail',
    /Published medical participation status: Restricted/.test(t) &&
      /No running or competition/.test(t) &&
      /never held here/.test(t),
  );
  const restr = page.locator('.obs-log li', { hasText: 'No running or competition' });
  await restr
    .locator('label.field', { hasText: 'Lifting authority' })
    .locator('input')
    .fill('Sports medicine (fictional)');
  await restr.getByRole('button', { name: 'Record lift' }).click();
  await settle();
  check('CL6', 'A lift needs the authority and its reference', /reference/.test(await msg()));
  await restr.locator('label.field', { hasText: 'Lift reference' }).locator('input').fill('SM-2027-114');
  await restr.getByRole('button', { name: 'Record lift' }).click();
  await settle();
  check(
    'CL7',
    'Lift recorded; the restriction is kept in history; scope stays until a new determination',
    /lifted by the authority/.test(await msg()) &&
      /Restriction lifted/.test(await page.locator('.asset-history').innerText()) &&
      /Not authorized/.test(await page.locator('.dosage').innerText()),
  );
  await go('operations/clearance/?tab=athlete&athlete=demo-3');
  await page.getByRole('button', { name: 'Record documentation submitted' }).click();
  await settle();
  await field('Examining authority').fill('Northside clinic (fictional)');
  await page.getByRole('button', { name: /Verify physical/ }).click();
  await settle();
  check('CL8', 'Verification needs the authority and its reference', /reference/.test(await msg()));
  await field('Authority reference').fill('PE-7781');
  await actAs('Assistant Coach');
  await page.waitForTimeout(200);
  await actAs('Head Coach');
  await field('Examining authority').fill('Northside clinic (fictional)');
  await field('Authority reference').fill('PE-7781');
  await page.getByRole('button', { name: /Verify physical/ }).click();
  await settle();
  t = await main();
  check(
    'CL9',
    'Physical verified with the authority’s expiration; previous one superseded',
    /superseded/.test(await msg()) && /Physical verified \(expires 2028-07-12\)/.test(t),
  );
  check(
    'CL10',
    'The expiration cannot be edited after verification',
    (await page.getByLabel('Expiration as recorded by the authority').count()) === 0,
  );
  await go('operations/clearance/?tab=renewals');
  check(
    'CL11',
    'Renewal calculator: 19 days, 45-day reminder on 2027-06-17',
    /19 days until expiration · reminder on 2027-06-17/.test(await page.locator('.calc-result').innerText()),
  );
  check(
    'CL12',
    'Renewals list expired and expiring physicals',
    /expired \d+ days ago/.test(await main()) &&
      /30-day window/.test(await main()) &&
      /does not renew a physical/.test(await main()),
  );
  await go('operations/clearance/?tab=restrictions');
  check(
    'CL13',
    'Restriction cards: review dates do not lift restrictions',
    (await page.locator('.restriction-cards > li').count()) === 3 &&
      /Review dates do not lift restrictions/.test(await main()),
  );
  await go('operations/clearance/?tab=access');
  check(
    'CL14',
    'Access: clinical diagnosis and documents are not held; no clearance issuance',
    /Clinical diagnosis\s*Not held/.test(await main()) &&
      /Medical clearance issuance\s*No/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'CL15',
    'Operations Home now counts registration and clearance, without athlete names',
    /physicals? expired|physical expired/.test(t) &&
      /registration records? awaiting review/.test(t) &&
      !/Riley Hayes|Ava Ellis/.test(await page.locator('.ops-board').innerText()),
  );

  // ---------- Team Finance (TA-004) ----------
  const kpi = async (label) =>
    (
      await page
        .locator('.plan-kpis div', { has: page.locator('dt', { hasText: label }) })
        .locator('dd')
        .innerText()
    ).trim();
  await go('operations/finance/');
  check(
    'FN1',
    'Overview: approved budget, consumption, utilization and collection rate from the records',
    (await kpi('Approved budget')) === '$15,950' &&
      (await kpi('Budget consumption')) === '$4,780' &&
      (await kpi('Utilization')) === '30%' &&
      (await kpi('Collection rate')) === '72.2%',
  );
  check(
    'FN2',
    'Funding keeps pledged money separate from received',
    /Pledged \(not received\)\s*\$2,000/.test(await main()) &&
      /A pledge is not received money/.test(await main()),
  );
  const consumed0 = await kpi('Budget consumption');
  await go('operations/finance/?tab=expenses');
  const exRow = (id) => page.locator('.obs-log li', { hasText: id });
  await exRow('EXP-0103').getByRole('button', { name: 'Mark incurred' }).click();
  await settle();
  check(
    'FN3',
    'Incurred expenses cannot be cancelled',
    (await exRow('EXP-0103').getByRole('button', { name: 'Cancel' }).count()) === 0,
  );
  await actAs('Assistant Coach');
  check(
    'FN4',
    'Only the head coach approves within the limit',
    await exRow('EXP-0105').getByRole('button', { name: 'Approve' }).isDisabled(),
  );
  await field('Requested purchase').fill('Stopwatches');
  await field('Proposed cost ($)').fill('720');
  await field('Operational justification').fill('Timing at practice');
  check(
    'FN5',
    'Routing follows the fictional limits ($720 → director review)',
    /route: Athletic director review/.test(await page.locator('.avail-banner').innerText()),
  );
  await field('Proposed cost ($)').fill('120');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await settle();
  check(
    'FN6',
    'Request recorded for head coach approval',
    /Request recorded for head coach approval/.test(await msg()),
  );
  await actAs('Head Coach');
  await exRow('EXP-0105').getByRole('button', { name: 'Approve' }).click();
  await settle();
  check('FN7', 'Head coach approves another coach’s request', /Expense approved/.test(await msg()));
  await field('Requested purchase').fill('Tent weights');
  await field('Proposed cost ($)').fill('80');
  await field('Operational justification').fill('Wind at meets');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await settle();
  await exRow('Tent weights').getByRole('button', { name: 'Approve' }).click();
  await settle();
  check('FN8', 'Self-approval is refused', /Self-approval is not allowed/.test(await msg()));
  await exRow('EXP-0106').getByRole('button', { name: 'Record director approval' }).click();
  await settle();
  check('FN9', 'A director decision needs its reference', /reference/.test(await msg()));
  await page.getByRole('button', { name: /Bring in trip estimates \(1 trip\)/ }).click();
  await settle();
  check(
    'FN10',
    'Trip estimates come in from Travel & Logistics as estimates',
    /Trip estimates brought in/.test(await msg()) && /estimates · \$/i.test(await main()),
  );
  await go('operations/finance/');
  check(
    'FN11',
    'Consumption counts a commitment once when it is incurred; estimates and requests are not consumed',
    (await kpi('Budget consumption')) === '$4,969' && consumed0 === '$4,780',
  );
  await go('operations/finance/?tab=budget');
  await page.getByRole('button', { name: 'Start an amendment' }).click();
  await settle();
  const eqAmt = page.getByLabel('Equipment & supplies amount');
  await eqAmt.fill('3000');
  await eqAmt.blur();
  await settle();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await settle();
  check('FN12', 'A version needs a justification before review', /justification/.test(await msg()));
  const just = field('Amendment justification');
  await just.fill('Second timing system');
  await just.blur();
  await settle();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await settle();
  await actAs('Assistant Coach');
  check(
    'FN13',
    'Only the head coach records an approval',
    await page.getByRole('button', { name: /Record approval/ }).isDisabled(),
  );
  await actAs('Head Coach');
  await field('Approving authority').fill('Athletic director (fictional)');
  await page.getByRole('button', { name: /Record approval/ }).click();
  await settle();
  check('FN14', 'Approval needs the authority’s reference', /reference/.test(await msg()));
  await field('Approval reference').fill('AD-2027-044');
  await page.getByRole('button', { name: /Record approval/ }).click();
  await settle();
  t = await main();
  check(
    'FN15',
    'Approved amendment supersedes, and keeps, the original',
    /Version 1 · Superseded/.test(t) && /Version 2 · Approved/.test(t) && /\$16,610/.test(t),
  );
  await go('operations/finance/?tab=fees');
  check(
    'FN16',
    'Team fee totals with assistance shown in aggregate',
    /Approved assistance\s*\$1,050/.test(await main()) && /never shown on\s+rosters/.test(await main()),
  );
  const acctSel = page
    .locator('.ops-main label.field', { has: page.locator('span', { hasText: /^Athlete$/ }) })
    .locator('select');
  await acctSel.selectOption({ index: 3 });
  await page.waitForTimeout(200);
  await field('Amount ($)').fill('500');
  await field('Source reference').fill('RCPT-77');
  await page.getByRole('button', { name: 'Record entry' }).click();
  await settle();
  check(
    'FN17',
    'A payment cannot exceed the outstanding balance',
    /more than the outstanding balance/.test(await msg()),
  );
  await actAs('Assistant Coach');
  check(
    'FN18',
    'Assistant coaches see no individual fee records',
    /not part of an assistant coach’s default access/.test(await main()) &&
      (await page.getByRole('button', { name: 'Record entry' }).count()) === 0,
  );
  await actAs('Head Coach');
  await go('operations/finance/?tab=forecast');
  t = await main();
  check(
    'FN19',
    'Forecast shows projected revenue, expenses, result and scenarios',
    /Projected total revenue/.test(t) && /Conservative/.test(t) && /not an income statement/.test(t),
  );
  check(
    'FN20',
    'Reconciliation: a $50 difference needs review',
    /Recorded difference \$50 · Discrepancy requires review/.test(
      await page.locator('.avail-banner').innerText(),
    ),
  );
  await field('Authoritative accounting record ($)').fill('850.00');
  await page.waitForTimeout(150);
  check(
    'FN21',
    'Equal amounts are not identity until it is reviewed',
    /identity not yet reviewed/.test(await page.locator('.avail-banner').innerText()),
  );
  await page.locator('label.ack', { hasText: 'Transaction identity' }).locator('input').click();
  check(
    'FN22',
    'Reviewed identity and equal amounts agree',
    /Amounts agree and identity was reviewed/.test(await page.locator('.avail-banner').innerText()),
  );
  await go('operations/finance/?tab=access');
  check(
    'FN23',
    'Access: payment credentials never stored; assistance evidence not held',
    /Card, bank or payment credentials\s*Never stored\s*Never stored/.test(await main()) &&
      /Assistance evidence\s*Not held/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'FN24',
    'Operations Home: Financial obligations connected; finance priorities are totals, not names',
    !/Financial obligations\s*Not connected/.test(t) &&
      /athletes? with a balance/.test(t) &&
      /Team Finance/.test(await page.locator('.supp-rows').first().innerText()),
  );

  // ---------- Staff Management (TA-010) ----------
  await go('operations/staff/');
  t = await main();
  check(
    'ST1',
    'Command center: independent dimensions, no suitability score',
    (await page.locator('.readiness-grid > li').count()) === 8 && /Never combined into a suitability/.test(t),
  );
  check(
    'ST2',
    'Qualification gaps name the record, not a judgment',
    /Validity expired/.test(t) && /not a judgment of the person/.test(t),
  );
  await go('operations/staff/?tab=registry&staff=st-ortiz');
  t = await main();
  check(
    'ST3',
    'Profile keeps the seven dimensions apart',
    [
      'Professional identity',
      'Organizational relationship',
      'Engagement',
      'Qualifications',
      'Assigned responsibility',
      'Delegated authority',
      'System permissions',
    ].every((k) => t.includes(k)),
  );
  check('ST4', 'Unreviewed evidence is not verified', /Unreviewed · Current/.test(t));
  await actAs('Assistant Coach');
  check(
    'ST5',
    'Screening is restricted to the head coach',
    /restricted to the head coach/.test(await main()) &&
      (await page.getByRole('button', { name: 'Record disposition' }).count()) === 0,
  );
  check(
    'ST6',
    'Only the head coach assigns responsibilities',
    await page.getByRole('button', { name: /Save responsibilities/ }).isDisabled(),
  );
  await actAs('Head Coach');
  await page
    .locator('fieldset', { hasText: 'Backup for' })
    .locator('label.ack', { hasText: 'Boys G1' })
    .locator('input')
    .click();
  await page.getByRole('button', { name: 'Save responsibilities' }).click();
  await settle();
  check(
    'ST7',
    'Backup assignment saved',
    /Responsibilities saved/.test(await msg()) && /Backup for\s*Boys G1/.test(await main()),
  );
  await go('operations/staff/?tab=credentials');
  const vq = page.locator('.obs-log li', { hasText: 'Youth protection course — Jamie Ortiz' });
  await vq.getByRole('button', { name: 'Verify', exact: true }).click();
  await settle();
  check('ST8', 'Verification needs the source checked', /source/.test(await msg()));
  await vq.locator('input').fill('Provider registry lookup (fictional)');
  await vq.getByRole('button', { name: 'Verify', exact: true }).click();
  await settle();
  check(
    'ST9',
    'Verification recorded and leaves the queue',
    /Verification recorded/.test(await msg()) && (await vq.count()) === 0,
  );
  await page.getByLabel('CPR/AED and first aid — Assistant Coach renewal').selectOption('confirmed');
  await settle();
  check(
    'ST10',
    'A renewal step does not extend validity',
    /validity is unchanged/.test(await msg()) &&
      /Expired/.test(
        await page
          .locator('.supp-rows li', { hasText: 'CPR/AED and first aid — Assistant Coach' })
          .innerText(),
      ),
  );
  check(
    'ST11',
    'No expiration and no recorded rule reads Unknown',
    /No expiration and no recorded no-expiry rule/.test(await main()),
  );
  await field('Staff member').selectOption('st-fox');
  await field('Category').selectOption('safeguarding');
  await field('Credential name').fill('Youth protection course');
  await field('Issuer').fill('Safeguarding provider (fictional)');
  await page.getByRole('button', { name: 'Record evidence' }).click();
  await settle();
  check(
    'ST12',
    'New evidence is submitted and awaits verification',
    /awaits verification/.test(await msg()) &&
      (await page.locator('.obs-log li', { hasText: 'Lena Fox' }).count()) === 1,
  );
  await go('operations/staff/?tab=qualifications');
  t = await page.locator('.compliance-matrix').innerText();
  check(
    'ST13',
    'Qualification matrix: Ortiz now satisfied; Assistant Coach emergency still expired',
    /Jamie Ortiz[\s\S]*?Satisfied\s*—\s*Satisfied/.test(t) && /Validity expired/.test(t),
  );
  await go('operations/staff/?tab=coverage');
  t = await main();
  check(
    'ST14',
    'Coverage: 48 athletes across 8 groups; ratio is a planning scenario',
    (await page.locator('.ops-main table tbody tr').count()) === 8 &&
      /not a verified safe supervision standard/.test(t),
  );
  check(
    'ST15',
    'Concurrent load: head coach supervises 24 athletes at once',
    /Head Coach[\s\S]*?24 athletes · above 15/.test(t),
  );
  check(
    'ST16',
    'Conflict checker: 16:00 for 90 minutes overlaps 15:00–17:00',
    /Proposed 16:00–17:30 · Conflict/.test(await page.locator('.avail-banner').innerText()),
  );
  await field('Proposed start').fill('17:15');
  await field('Duration (min)').fill('60');
  await page.waitForTimeout(150);
  check(
    'ST17',
    'Less than the transition allowance is flagged',
    /Insufficient transition time/.test(await page.locator('.avail-banner').innerText()),
  );
  await go('operations/staff/?tab=delegations');
  await page.getByRole('button', { name: 'Record delegation' }).click();
  await settle();
  check('ST18', 'A delegation needs a purpose', /purpose/.test(await msg()));
  await field('Recipient').selectOption('coach-asst');
  await field('Purpose').fill('Practice cover while at clinic');
  await page.getByRole('button', { name: 'Record delegation' }).click();
  await settle();
  check(
    'ST19',
    'Practice supervision needs a current emergency credential',
    /emergency preparation credential/.test(await msg()),
  );
  await field('Recipient').selectOption('st-ortiz');
  await page.getByRole('button', { name: 'Record delegation' }).click();
  await settle();
  check(
    'ST20',
    'Delegation recorded and scheduled',
    /Delegation recorded/.test(await msg()) &&
      /Practice supervision → Jamie Ortiz[\s\S]*scheduled/.test(await main()),
  );
  check(
    'ST21',
    'Reserved authority is never delegable',
    /Never delegable through EOS: Trip authorization/.test(await main()),
  );
  const dl = page.locator('.obs-log li', { hasText: 'Race-day timing' });
  await dl.getByRole('button', { name: 'Revoke' }).click();
  await settle();
  check('ST22', 'Revoking needs a reason', /reason/.test(await msg()));
  await dl.locator('input').fill('Time trials finished');
  await dl.getByRole('button', { name: 'Revoke' }).click();
  await settle();
  check('ST23', 'Revoked delegation stays in history', /revoked: Time trials finished/.test(await main()));
  await go('operations/staff/?tab=access');
  check(
    'ST24',
    'Access: screening reports never held',
    /Screening reports and criminal-history details\s*Never held/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'ST25',
    'Operations Home: Staff credentials connected; screening as a count only',
    !/Staff credentials\s*Not connected/.test(t) &&
      /screening dispositions? not current/.test(t) &&
      !/Jamie Ortiz|Lena Fox/.test(await page.locator('.ops-board li', { hasText: 'screening' }).innerText()),
  );

  // ---------- Facilities & Scheduling (TA-011) ----------
  await go('operations/facilities/');
  t = await main();
  check(
    'FC1',
    'Command center: independent dimensions; confirmation is not safety',
    (await page.locator('.readiness-grid > li').count()) === 4 &&
      /does not make a facility open, safe or suitable/.test(t),
  );
  check(
    'FC2',
    'Next 14 days lists sessions with their conflicts',
    /Overlaps a parent or part of this space/.test(t) &&
      /Facility closed or limited by notice/.test(t) &&
      /Operating status unknown/.test(t),
  );
  await go('operations/facilities/?tab=facilities');
  t = await main();
  check(
    'FC3',
    'Registry: authority, spaces and hierarchy; unknown status stated',
    /Approving authority/.test(t) &&
      /↳ Track lanes 1–4/.test(t) &&
      /not published by the facility authority/.test(t),
  );
  await go('operations/facilities/?tab=reservations');
  const rRow = (txt) => page.locator('.ops-main .obs-log > li', { hasText: txt });
  await field('Training purpose').fill('Hill repeats');
  await page
    .locator('fieldset', { hasText: 'Weekdays' })
    .locator('label.ack', { hasText: 'Mon' })
    .locator('input')
    .click();
  await field('Last date (same date for one session)').fill('2027-07-30');
  await page.getByRole('button', { name: 'Prepare draft request' }).click();
  await settle();
  check(
    'FC4',
    'A weekly series prepares one draft per matching day; nothing is sent',
    /Draft request\(s\) prepared; nothing has been sent/.test(await msg()) &&
      (await rRow('Hill repeats').count()) === 5,
  );
  const first = rRow('Hill repeats').first();
  await first.getByRole('button', { name: 'Mark sent to authority' }).click();
  await settle();
  check(
    'FC5',
    'The coach records that the request was sent',
    /Recorded as sent/.test(await msg()) && /Requested/.test(await rRow('Hill repeats').first().innerText()),
  );
  await actAs('Assistant Coach');
  check(
    'FC6',
    'Only the head coach records the authority’s disposition',
    await rRow('Hill repeats').first().getByRole('button', { name: 'Record confirmation' }).isDisabled(),
  );
  await actAs('Head Coach');
  await rRow('Hill repeats').first().getByRole('button', { name: 'Record confirmation' }).click();
  await settle();
  check('FC7', 'A confirmation needs the authority’s reference', /reference/.test(await msg()));
  await rRow('Hill repeats').first().locator('input').fill('PERMIT-901');
  await rRow('Hill repeats').first().getByRole('button', { name: 'Record confirmation' }).click();
  await settle();
  check(
    'FC8',
    'Confirmation recorded with its reference',
    /Confirmation recorded/.test(await msg()) &&
      /ref PERMIT-901/.test(await rRow('Hill repeats').first().innerText()),
  );
  await rRow('Hill repeats').nth(1).getByRole('button', { name: 'Cancel' }).click();
  await settle();
  check('FC9', 'Cancelling needs a reason', /reason/.test(await msg()));
  await rRow('Hill repeats').nth(1).locator('input').fill('Meet that day');
  await rRow('Hill repeats').nth(1).getByRole('button', { name: 'Cancel' }).click();
  await settle();
  check(
    'FC10',
    'A single date in a series can be cancelled and stays on record',
    /Cancelled; the record is kept/.test(await msg()) && (await rRow('Hill repeats').count()) === 5,
  );
  await field('Space').selectOption('R-TRACK');
  await field('First date').fill('2027-07-15');
  await field('Last date (same date for one session)').fill('2027-07-15');
  await field('Start').fill('16:30');
  await page.waitForTimeout(200);
  check(
    'FC11',
    'Preview shows a conflict before preparing the request',
    /Overlapping reservation|Overlaps a parent/.test(
      await page.locator('.ops-main .avail-banner').innerText(),
    ),
  );
  await rRow('Threshold 5 × 1000').locator('input').fill('40');
  check(
    'FC12',
    'Observed use is recorded separately from the reservation',
    /use observed: 44 athletes/.test(await rRow('Threshold 5 × 1000').innerText()),
  );
  await go('operations/facilities/?tab=disruptions');
  await field('Notice as issued').fill('Lightning hold until further notice');
  await page.getByRole('button', { name: 'Record notice' }).click();
  await settle();
  check('FC13', 'A notice needs its issuing authority', /authority/.test(await msg()));
  await field('Issuing authority').fill('Campus safety (fictional)');
  await page.getByRole('button', { name: 'Record notice' }).click();
  await settle();
  check(
    'FC14',
    'Notice recorded; today’s track session is listed as affected',
    /affected sessions are listed/.test(await msg()) && /Threshold 5 × 1000/.test(await main()),
  );
  await rRow('Threshold 5 × 1000')
    .locator('label.ack', { hasText: 'Activity suitability' })
    .locator('input')
    .click();
  await settle();
  check(
    'FC15',
    'Alternative review is a checklist, not proof',
    /1\/7 items reviewed/.test(await main()) && /not proof of suitability/.test(await main()),
  );
  const nt = page.locator('.obs-log li', { hasText: 'Lightning hold' });
  await nt.getByRole('button', { name: 'Record release' }).click();
  await settle();
  check('FC16', 'A release needs the authority and reference', /reference/.test(await msg()));
  await nt
    .locator('label.field', { hasText: 'releasing authority' })
    .locator('input')
    .fill('Campus safety (fictional)');
  await nt.locator('label.field', { hasText: 'release reference' }).locator('input').fill('CS-2027-55');
  await nt.getByRole('button', { name: 'Record release' }).click();
  await settle();
  check(
    'FC17',
    'Release recorded; EOS never declares an all-clear',
    /Release recorded from the authority/.test(await msg()) &&
      /never declares an all-clear/.test(await main()) &&
      !/Threshold 5 × 1000/.test(await page.locator('.ops-main .panel').first().innerText()),
  );
  await go('operations/facilities/?tab=planners');
  check(
    'FC18',
    'Capacity: most restrictive limit 30, 18 above, 2 waves',
    /Most restrictive limit 30 · demand above limit 18 · minimum waves 2/.test(
      await page.locator('.calc-result').innerText(),
    ),
  );
  check(
    'FC19',
    'Utilization separates confirmed, observed and requested hours',
    /Confirmed hours\s*2 h/.test(await main()) &&
      /Observed use\s*2 h/.test(await main()) &&
      /not proof of use/.test(await main()),
  );
  await go('operations/facilities/?tab=access');
  check(
    'FC20',
    'Access: keys and door codes never held; no access rights from a reservation',
    /Keys, door codes, security information\s*Never held/.test(await main()) &&
      /never issues physical access rights/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'FC21',
    'Operations Home: Facility preparation connected with facility priorities',
    !/Facility preparation\s*Not connected/.test(t) &&
      /sessions? affected by a facility notice|sessions? with a scheduling conflict/.test(t),
  );

  // ---------- Meet Operations (TA-007, Competition) ----------
  await go('competition/meet-operations/?meet=c1');
  t = await main();
  check(
    'MO1',
    'Meet Operations is a Competition workspace; registration not started; planning deadline shown',
    (await page.locator('.comp-tabs a', { hasText: 'Meet Operations' }).getAttribute('aria-current')) ===
      'page' &&
      /Season Opener: Not started/.test(t) &&
      /2027-08-18/.test(t),
  );
  await go('competition/lineup-builder/?meet=c1&division=girls');
  await page.waitForSelector('.lineup-list');
  const lact = (n) => page.locator('.builder-actions button', { hasText: n });
  for (const [n, lv] of [
    ['Avery Carter', 'varsity'],
    ['Sydney Reed', 'varsity'],
    ['Emma Hayes', 'varsity'],
    ['Riley Hayes', 'jv'],
  ])
    await page.getByLabel(`${n} entry`).selectOption(lv);
  await lact('Save draft').click();
  await settle();
  await lact('Validate').click();
  await settle();
  await lact('Submit for review').click();
  await settle();
  await page
    .locator('.comp-controls label', { hasText: 'Acting as' })
    .locator('select')
    .selectOption({ label: 'Head Coach' });
  await lact('Authorize').click();
  await settle();
  await go('competition/meet-operations/?meet=c1');
  await page.waitForTimeout(500);
  const eRow = (n) => page.locator('.entry-list li', { hasText: n });
  check(
    'MO2',
    'Entries follow the lineup as drafts',
    (await page.locator('.entry-list li').count()) === 4 &&
      /Draft/.test(await eRow('Avery Carter').innerText()),
  );
  await page.getByRole('button', { name: 'Prepare drafts' }).click();
  await settle();
  check('MO3', 'Entries wait for the meet registration', /Start the meet registration/.test(await msg()));
  await page.getByRole('button', { name: 'Start registration' }).click();
  await settle();
  await page.getByRole('button', { name: 'Record registration submitted' }).click();
  await settle();
  check('MO4', 'Registration submission needs its evidence', /submission evidence/.test(await msg()));
  await page.getByLabel('Submission evidence', { exact: true }).fill('REG-2027-77');
  await page.getByRole('button', { name: 'Record registration submitted' }).click();
  await settle();
  check(
    'MO5',
    'Registration recorded as submitted with its reference',
    /Submitted \(recorded\) · ref REG-2027-77/.test(await page.locator('.avail-banner').innerText()),
  );
  await page.getByRole('button', { name: 'Prepare drafts' }).click();
  await settle();
  await page.getByRole('button', { name: 'Record submission' }).click();
  await settle();
  check('MO6', 'Entry submission needs evidence', /evidence/.test(await msg()));
  await page.getByLabel('Entry submission evidence').fill('ENTRY-2027-12');
  await page.getByRole('button', { name: 'Record submission' }).click();
  await settle();
  check(
    'MO7',
    'Submitted entries are not accepted',
    /not accepted until the organizer/.test(await msg()) &&
      /Submitted/.test(await eRow('Avery Carter').innerText()) &&
      !/Accepted/.test(await page.locator('.entry-list').innerText()),
  );
  await actAs('Assistant Coach');
  check(
    'MO8',
    'Only the head coach records organizer dispositions',
    await page.getByRole('button', { name: /Record accepted/ }).isDisabled(),
  );
  await actAs('Head Coach');
  await page.getByRole('button', { name: 'Select submitted' }).click();
  await page.getByRole('button', { name: /Record accepted \(4\)/ }).click();
  await settle();
  check('MO9', 'An organizer disposition needs its reference', /reference/.test(await msg()));
  await page.getByLabel('Organizer reference (entry list or message)').fill('Opener entry list v1');
  await page.getByRole('button', { name: /Record accepted \(4\)/ }).click();
  await settle();
  check(
    'MO10',
    'Organizer acceptance recorded for 4 entries',
    /4 entries recorded as accepted/.test(await msg()) &&
      (await page.locator('.entry-list li', { hasText: 'Accepted by organizer' }).count()) === 4,
  );
  await page.getByRole('tab', { name: /Participation review/ }).click();
  await settle();
  const depRow = (n) => page.locator('.compliance-matrix tbody tr', { hasText: n });
  t = await depRow('Avery Carter').innerText();
  check(
    'MO11',
    'Participation dependencies stay separate (Avery: entry, travel and lineup satisfied)',
    (await page.locator('.compliance-matrix tbody tr').count()) === 4 &&
      (await depRow('Avery Carter').locator('td').count()) === 5 &&
      (t.match(/Satisfied/g) ?? []).length >= 3,
  );
  check(
    'MO12',
    'The review grants no eligibility or clearance; fees are never a dependency',
    /does not grant competition eligibility or medical clearance/.test(await main()) &&
      /a fee balance is never a\s+dependency/.test(await main()),
  );
  await page.getByRole('tab', { name: /Scratches/ }).click();
  await settle();
  await field('Reason').fill('Illness');
  const subSel = page.locator('label.field', { hasText: 'Substitute (optional)' }).locator('select');
  await subSel.selectOption({ index: 1 });
  const subName = (await subSel.locator('option:checked').innerText()).trim();
  await page.getByRole('button', { name: 'Propose scratch' }).click();
  await settle();
  const sRow = page.locator('.obs-log li', { hasText: 'Avery Carter' });
  check(
    'MO13',
    'Scratch proposed with a substitute',
    /Scratch proposed/.test(await msg()) && /Proposed · Illness/.test(await sRow.innerText()),
  );
  await actAs('Assistant Coach');
  check(
    'MO14',
    'Only the head coach approves a scratch',
    await sRow.getByRole('button', { name: 'Approve' }).isDisabled(),
  );
  await actAs('Head Coach');
  await sRow.getByRole('button', { name: 'Approve' }).click();
  await settle();
  await sRow.getByRole('button', { name: 'Record submitted' }).click();
  await settle();
  check('MO15', 'A scratch submission needs evidence', /evidence/.test(await msg()));
  await sRow.locator('input').fill('Scratch email 14:02');
  await sRow.getByRole('button', { name: 'Record submitted' }).click();
  await settle();
  await sRow.locator('input').fill('Organizer reply 14:30');
  await sRow.getByRole('button', { name: 'Record acknowledged' }).click();
  await settle();
  check(
    'MO16',
    'Organizer acknowledgment: original kept as scratched, substitute accepted',
    /original entry is kept as scratched/.test(await msg()),
  );
  await page.getByRole('tab', { name: /Registration & entries/ }).click();
  await settle();
  check(
    'MO17',
    'Entry list shows the scratched original and the accepted substitute',
    /Scratched/.test(await eRow('Avery Carter').innerText()) &&
      /Accepted by organizer/.test(await eRow(subName).innerText()),
  );
  await page.getByRole('tab', { name: /Results reconciliation/ }).click();
  await settle();
  t = await main();
  check(
    'MO18',
    'Without official results everything is pending, never DNS',
    /No race-day records/.test(t) &&
      (await page
        .locator('.ops-main, main')
        .locator('.ob-cell', { hasText: 'Official result pending' })
        .count()) === 4 &&
      !/DNS\s*$/m.test(await page.locator('table').innerText()),
  );
  await field('Athlete').selectOption({ label: 'Sydney Reed' });
  await field('Time (m:ss)').fill('19:40');
  await field('Place').fill('3');
  await page.getByRole('button', { name: /Record result version/ }).click();
  await settle();
  check('MO19', 'A result version needs its source', /source/.test(await msg()));
  await field('Source').fill('Organizer results PDF (fictional)');
  await page.getByRole('button', { name: /Record result version/ }).click();
  await settle();
  check(
    'MO20',
    'Published result with no coach record shows as such',
    /19:40 · place 3 · Organizer published/.test(await page.locator('table').innerText()) &&
      /No coach record/.test(await page.locator('table').innerText()),
  );
  await field('Result class').selectOption('disputed');
  await field('Time (m:ss)').fill('19:38');
  await field('Source').fill('Team protest (fictional)');
  await page.getByRole('button', { name: /Record result version/ }).click();
  await settle();
  check(
    'MO21',
    'A dispute holds the result; versions are kept',
    /Disputed/.test(await page.locator('tr', { hasText: 'Sydney Reed' }).innerText()) &&
      /\b2\b/.test(await page.locator('tr', { hasText: 'Sydney Reed' }).innerText()),
  );
  await page.getByRole('tab', { name: /Costs & closeout/ }).click();
  await settle();
  t = await main();
  check(
    'MO22',
    'Costs: 4 entries × $15 + $50 team = $110; trip entry fees not counted twice',
    /Estimated registration and entries\s*\$110/.test(t) && /would count them twice/.test(t),
  );
  await page.getByRole('button', { name: /Record closeout/ }).click();
  await settle();
  check(
    'MO23',
    'Closeout can be recorded with open items, which stay listed',
    /closeout recorded/.test(await msg()) && /still open: .*Official results reviewed/.test(await main()),
  );

  // ---------- Meet Hosting (TA-008) ----------
  await go('operations/meet-hosting/');
  t = await main();
  check(
    'HS1',
    'Command center: sixteen independent dimensions, no overall score',
    (await page.locator('.readiness-grid > li').count()) === 16 && /No overall score/.test(t),
  );
  await go('operations/meet-hosting/?tab=configuration');
  check(
    'HS2',
    'Schedule flags a start too close to the previous race plus reset',
    /Too close: 40 of 45 min/.test(await main()),
  );
  await actAs('Assistant Coach');
  check(
    'HS3',
    'Only the head coach records approvals',
    await page
      .locator('.obs-log li', { hasText: 'Emergency action plan' })
      .getByRole('button', { name: 'Record' })
      .isDisabled(),
  );
  await actAs('Head Coach');
  const apRow = (n) => page.locator('.obs-log li', { hasText: n });
  await apRow('Emergency action plan').getByRole('button', { name: 'Record' }).click();
  await settle();
  check('HS4', 'An approval needs its reference', /reference/.test(await msg()));
  for (const [n, r] of [
    ['Emergency action plan', 'EAP-2027-3'],
    ['Medical coverage', 'MED-2027-9'],
    ['Timing provider', 'TIME-2027-12'],
  ]) {
    await apRow(n).locator('input').fill(r);
    await apRow(n).getByRole('button', { name: 'Record' }).click();
    await settle();
  }
  check(
    'HS5',
    'References recorded',
    /recorded \(EAP-2027-3\)/.test(await main()) && /recorded \(TIME-2027-12\)/.test(await main()),
  );
  await field('New course description').fill('Reroute around bridge repair');
  await page.getByRole('button', { name: 'Record new version' }).click();
  await settle();
  check(
    'HS6',
    'A course change creates a new version needing approval',
    /needs approval/.test(await msg()) && /Course · version 2/.test(await main()),
  );
  await field('Approving authority').fill('Meet referee (fictional)');
  await field('Approval reference').fill('COURSE-2027-2');
  await page.getByRole('button', { name: 'Record course approval' }).click();
  await settle();
  check('HS7', 'Approval needs a measured distance and its evidence', /measured distance/.test(await msg()));
  await field('New course description').fill('Reroute around bridge repair, measured');
  await field('Measured distance (m)').fill('5010');
  await field('Measurement evidence').fill('Wheel measurement 2027-07-20 (fictional)');
  await page.getByRole('button', { name: 'Record new version' }).click();
  await settle();
  await field('Approving authority').fill('Meet referee (fictional)');
  await field('Approval reference').fill('COURSE-2027-3');
  await page.getByRole('button', { name: 'Record course approval' }).click();
  await settle();
  check(
    'HS8',
    'Course version 3 approved; earlier versions kept',
    /Course approval recorded/.test(await msg()) && /Course · version 3/.test(await main()),
  );
  await go('operations/meet-hosting/?tab=teams');
  await page.getByLabel('Lakeview High (fictional) disposition').selectOption('accepted');
  await settle();
  check(
    'HS9',
    'Head coach accepts a team within planned capacity',
    /Lakeview High \(fictional\): Accepted/.test(await msg()),
  );
  await actAs('Assistant Coach');
  check(
    'HS10',
    'Assistant coaches cannot record dispositions',
    await page.getByLabel('Pine Ridge School (fictional) disposition').isDisabled(),
  );
  await actAs('Head Coach');
  t = await page.locator('.ops-main table').innerText();
  check(
    'HS11',
    'Entry capacity counts accepted entries separately from pending',
    /Varsity girls 5K\s*35\s*13\s*70/.test(t),
  );
  await go('operations/meet-hosting/?tab=workforce');
  await page.getByLabel('Head finish judge state').selectOption('accepted');
  await settle();
  check(
    'HS12',
    'An official without a verified qualification cannot accept',
    /verified qualification/.test(await msg()),
  );
  await page.getByLabel('Course marshals assigned').fill('12');
  await settle();
  check('HS13', 'Volunteer slots update coverage', /34\/42 assigned · 8 uncovered/.test(await main()));
  await go('operations/meet-hosting/?tab=configuration');
  for (let k = 0; k < 4; k++) {
    await page.getByRole('button', { name: /^Move to / }).click();
    await settle();
  }
  check(
    'HS14',
    'With approvals and references recorded, the event reaches Execution',
    /Moved to Execution/.test(await msg()),
  );
  await go('operations/meet-hosting/?tab=venue');
  await page.locator('label.ack', { hasText: 'Finish chute and funnel' }).locator('input').click();
  await settle();
  await page.getByRole('button', { name: 'Record decision' }).click();
  await settle();
  check(
    'HS15',
    'An event decision needs the designated authority and reference',
    /designated authority/.test(await msg()),
  );
  await field('Designated authority').fill('Weather authority (fictional)');
  await field('Decision reference').fill('WX-0915');
  await page.getByRole('button', { name: 'Record decision' }).click();
  await settle();
  check(
    'HS16',
    'Suspension recorded and shown',
    /Event suspended · Weather authority \(fictional\) \(WX-0915\)/.test(await main()),
  );
  await go('operations/meet-hosting/?tab=eventDay');
  const rc = (n) => page.locator('.obs-log li', { hasText: n });
  await rc('Varsity girls 5K').getByRole('button', { name: 'Call race' }).click();
  await settle();
  check('HS17', 'Races do not advance while the event is suspended', /suspended/.test(await msg()));
  await go('operations/meet-hosting/?tab=venue');
  await field('Decision').selectOption('resume');
  await field('Designated authority').fill('Weather authority (fictional)');
  await field('Decision reference').fill('WX-0940');
  await page.getByRole('button', { name: 'Record decision' }).click();
  await settle();
  await go('operations/meet-hosting/?tab=eventDay');
  await rc('Varsity girls 5K').getByRole('button', { name: 'Call race' }).click();
  await settle();
  await rc('Varsity girls 5K').getByRole('button', { name: 'Open reporting' }).click();
  await settle();
  await actAs('Assistant Coach');
  await rc('Varsity girls 5K').getByRole('button', { name: 'Authorize start' }).click();
  await settle();
  check('HS18', 'Only the head coach records start authorization', /start authorization/.test(await msg()));
  await actAs('Head Coach');
  await rc('Varsity girls 5K').getByRole('button', { name: 'Authorize start' }).click();
  await settle();
  await rc('Varsity girls 5K').getByRole('button', { name: 'Record actual start' }).click();
  await settle();
  check(
    'HS19',
    'A scheduled time never starts a race: the actual start is required',
    /actual start time/.test(await msg()),
  );
  await page.getByLabel('Varsity girls 5K actual start').fill('08:04');
  await rc('Varsity girls 5K').getByRole('button', { name: 'Record actual start' }).click();
  await settle();
  await rc('Varsity girls 5K').getByRole('button', { name: 'Record completed' }).click();
  await settle();
  check(
    'HS20',
    'Race completed with its actual start recorded',
    /Actual start 08:04/.test(await rc('Varsity girls 5K').innerText()) &&
      /Completed/.test(await rc('Varsity girls 5K').innerText()),
  );
  await go('operations/meet-hosting/?tab=results');
  await page.getByRole('button', { name: 'Load sample provisional result' }).click();
  await settle();
  check('HS21', 'A provisional result needs its source', /source/.test(await msg()));
  await field('Result source').fill('Timing company export (fictional)');
  await page.getByRole('button', { name: 'Load sample provisional result' }).click();
  await settle();
  check(
    'HS22',
    'Provisional result: no awards yet',
    /Provisional result recorded/.test(await msg()) &&
      /Awards reference the official result only/.test(await main()),
  );
  await page.getByRole('button', { name: 'Authorize official result' }).click();
  await settle();
  check('HS23', 'Official result needs the authorizing reference', /authorizing reference/.test(await msg()));
  await field('Authorizing reference').fill('REF-OFFICIAL-1');
  await page.getByRole('button', { name: 'Authorize official result' }).click();
  await settle();
  t = await main();
  check(
    'HS24',
    'Official result authorized; awards and team scores follow',
    /Official result authorized/.test(await msg()) &&
      (await page.locator('.lineup-side .obs-log li').count()) === 10 &&
      /1\. North Atlanta XC/.test(t) &&
      /displacers/.test(t),
  );
  await go('operations/meet-hosting/?tab=finance');
  t = await main();
  check(
    'HS25',
    'Finance scenario and break-even (289 admissions at $4.50)',
    /Projected operating balance/.test(t) &&
      /289 paid admissions needed · \$4\.50 each/.test(t) &&
      /never overrides venue capacity/.test(t),
  );
  await go('operations/');
  check(
    'HS26',
    'Operations Home shows hosting priorities',
    /North Atlanta XC Invitational \(fictional\): .*(team registration|volunteer slot|race start)/.test(
      await main(),
    ),
  );

  // ---------- Volunteers & Family Support (TA-009) ----------
  await go('operations/volunteers/');
  t = await main();
  check(
    'VO1',
    'Command center: twelve dimensions, no composite or commitment score; no leaderboard',
    (await page.locator('.readiness-grid > li').count()) === 12 &&
      /No composite volunteer readiness or family commitment score/.test(t) &&
      /No family leaderboard/.test(t),
  );
  await go('operations/volunteers/?tab=volunteers');
  t = await main();
  check(
    'VO2',
    'Registry keeps family relationship, status and qualifications apart; no athlete records',
    /Family of Avery Carter/.test(t) &&
      /a parent is not automatically a\s+volunteer/.test(t) &&
      /Expired/.test(t),
  );
  await go('operations/volunteers/?tab=opportunities');
  const op = (txt) => page.locator('.ops-main .obs-log > li', { hasText: txt });
  const ar = (o, n) => op(o).locator('.asg-list li', { hasText: n });
  await actAs('Assistant Coach');
  check(
    'VO3',
    'Only the head coach authorizes assignments',
    await ar('Uniform and equipment distribution', 'Volunteer G')
      .getByRole('button', { name: 'Assign' })
      .isDisabled(),
  );
  await actAs('Head Coach');
  await ar('Jul 17', 'Volunteer E').getByRole('button', { name: 'Assign' }).click();
  await settle();
  check(
    'VO4',
    'An interested family member is not automatically an authorized volunteer',
    /not an active volunteer/.test(await msg()),
  );
  await ar('Uniform and equipment distribution', 'Volunteer C')
    .getByRole('button', { name: 'Assign' })
    .click();
  await settle();
  check(
    'VO5',
    'Missing requirements make an exception, never an assignment',
    /Exception: review required · Missing: Equipment-specific instruction/.test(
      await ar('Uniform and equipment distribution', 'Volunteer C').innerText(),
    ),
  );
  await ar('Uniform and equipment distribution', 'Volunteer G')
    .getByRole('button', { name: 'Assign' })
    .click();
  await settle();
  check(
    'VO6',
    'A qualified, active volunteer is assigned',
    /Assigned/.test(await ar('Uniform and equipment distribution', 'Volunteer G').innerText()),
  );
  const vA = () => ar('Jul 17', 'Volunteer A');
  await vA().getByRole('button', { name: 'Record acceptance' }).click();
  await settle();
  await vA().getByRole('button', { name: 'Record check-in' }).click();
  await settle();
  await vA().getByRole('button', { name: 'Report completion' }).click();
  await settle();
  check(
    'VO7',
    'Check-in is not completed service: minutes are required',
    /attended minutes/.test(await msg()),
  );
  await vA().locator('label.field', { hasText: 'attended minutes' }).locator('input').fill('150');
  await vA().locator('label.field', { hasText: 'break minutes' }).locator('input').fill('15');
  await vA().getByRole('button', { name: 'Report completion' }).click();
  await settle();
  await actAs('Assistant Coach');
  check(
    'VO8',
    'Only the head coach verifies service',
    await vA().getByRole('button', { name: 'Verify service' }).isDisabled(),
  );
  await actAs('Head Coach');
  await vA().getByRole('button', { name: 'Verify service' }).click();
  await settle();
  check(
    'VO9',
    'Verified service: 2.25 hours after the excluded break',
    /Service verified · 2\.25 h reported/.test(await vA().innerText()),
  );
  await op('Jul 10').getByRole('button', { name: 'Move to Service reconciled' }).click();
  await settle();
  check(
    'VO10',
    'Reconciliation waits for reported service to be verified',
    /Verify or correct/.test(await msg()),
  );
  await ar('Jul 10', 'Volunteer F').getByRole('button', { name: 'Verify service' }).click();
  await settle();
  await op('Jul 10').getByRole('button', { name: 'Move to Service reconciled' }).click();
  await settle();
  check(
    'VO11',
    'Activity reconciled after verification',
    /Service reconciled/.test(await op('Jul 10').innerText()),
  );
  await page.getByLabel('Season Opener meet hospitality Sat, Aug 28 family request from').selectOption('V6');
  await op('Season Opener meet hospitality').getByRole('button', { name: 'Record request' }).click();
  await settle();
  check(
    'VO12',
    'A family request is recorded and reserves no slot',
    /reserves no slot/.test(await msg()) &&
      /0\/4 slots/.test(await op('Season Opener meet hospitality').innerText()),
  );
  await page.getByRole('button', { name: 'Bring in hosted-event crew gaps' }).click();
  await settle();
  check(
    'VO13',
    'Hosted-event crew gaps come in as draft opportunities',
    (await page.locator('.ops-main .obs-log > li', { hasText: 'North Atlanta XC Invitational' }).count()) >=
      4,
  );
  await field('Opportunity name').fill('Pasta dinner');
  await field('Location').fill('Cafeteria (fictional)');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await settle();
  check(
    'VO14',
    'A draft opportunity is created; nothing is published',
    /nothing is published/.test(await msg()),
  );
  await go('operations/volunteers/?tab=meals');
  t = await main();
  check(
    'VO15',
    'Meal planner: 60 planned, 6 to source with 54 pledged servings, $48 budget',
    /Planned servings\s*60/.test(t) &&
      /Additional servings to source\s*6/.test(t) &&
      /\$48/.test(t) &&
      /Expected contributions are not confirmed deliveries/.test(t),
  );
  await page.getByLabel('Fruit trays state').selectOption('received');
  await settle();
  check(
    'VO16',
    'Contributions: pledged and received kept distinct; money routed to Team Finance',
    (await page.getByLabel('Fruit trays state').inputValue()) === 'received' &&
      /Money goes through\s+Team Finance/.test(await main()),
  );
  await go('operations/volunteers/?tab=planners');
  t = await main();
  check(
    'VO17',
    'Planners: demand 216 h vs 180 h; conflict; 18.00 service hours',
    /Demand 216\.0 h · capacity 180\.0 h · short 36\.0 h/.test(t) &&
      /Scheduling conflict or insufficient transition time/.test(t) &&
      /18\.00 hours total · 2\.25 per volunteer/.test(t),
  );
  await go('operations/volunteers/?tab=access');
  check(
    'VO18',
    'Access: athlete records never shown to volunteers; family sign-up planned',
    /Not shown to volunteers/.test(await main()) && /Planned \(Parent Experience\)/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'VO19',
    'Operations Home: Volunteer coverage connected; volunteer priorities',
    !/Volunteer coverage\s*Not connected/.test(t) && /volunteer (request|slot|assignment)/.test(t),
  );

  // ---------- Documents & Agreements (TA-013) ----------
  await go('operations/documents/');
  t = await main();
  check(
    'DO1',
    'Command center: fourteen independent dimensions, portfolio counts, no readiness score',
    (await page.locator('.readiness-grid > li').count()) === 14 &&
      /32\s*Applicable requirements/.test(t) &&
      /11\s*Accepted requirements/.test(t) &&
      /no document readiness score/.test(t) &&
      /does not establish participation\s+readiness/.test(t),
  );
  await go('operations/documents/?tab=documents');
  await page.getByRole('button', { name: 'Season commitment agreement', exact: true }).click();
  await settle();
  await field('Rename document').fill('Season commitment agreement (2027)');
  await btn('Rename').click();
  await settle();
  check(
    'DO2',
    'Renaming keeps the persistent identity',
    /EOS-DOC-000184 is unchanged/.test(await msg()) &&
      /Season commitment agreement \(2027\)/.test(await main()),
  );
  await actAs('Assistant Coach');
  await btn('Review 2.1').click();
  await settle();
  check('DO3', 'Only the head coach authorizes a version', await btn('Authorize 2.1').isDisabled());
  await actAs('Head Coach');
  await btn('Authorize 2.1').click();
  await settle();
  check(
    'DO4',
    'Publishing shows its effect on existing instances first',
    /keep their\s+version/.test(await main()),
  );
  await btn('Publish 2.1').click();
  await settle();
  t = await main();
  check(
    'DO5',
    'Publishing supersedes the earlier version; published versions are kept',
    (t.match(/Superseded/g) || []).length === 2 && /Version 2\.1\s*Published/.test(t),
  );
  await go('operations/documents/?tab=requirements');
  const rq = (txt) => page.locator('.ops-main .obs-log > li', { hasText: txt });
  check(
    'DO6',
    'A draft requirement requests nothing',
    /Draft: nothing requested/.test(await rq('Equipment assignment agreement').innerText()),
  );
  await actAs('Assistant Coach');
  check('DO7', 'Only the head coach publishes a requirement', await btn('Publish requirement').isDisabled());
  await actAs('Head Coach');
  await btn('Publish requirement').click();
  await settle();
  check(
    'DO8',
    'Publishing resolves 12 people; notices go through Team Communication',
    /published for 12 people/.test(await msg()) &&
      /0\/12 accepted/.test(await rq('Equipment assignment agreement').innerText()),
  );
  check(
    'DO9',
    'Collection planner: 240 instances, 24 awaiting, 75.0% coverage, 60 unresolved',
    /240 requirement instances · 24 awaiting submission · accepted coverage 75\.0% · 60 unresolved/.test(
      await main(),
    ),
  );
  await btn('Create draft requirement').click();
  await settle();
  check('DO10', 'A requirement needs a name and source', /Name the requirement/.test(await msg()));

  await go('operations/documents/?tab=review');
  await field('Status').selectOption({ label: 'Submitted (recorded)' });
  await field('Requirement').selectOption({ label: 'Season registration form' });
  await settle();
  await page.locator('.doc-queue button').first().click();
  await btn('Mark incomplete').click();
  await settle();
  check('DO11', 'Incomplete needs a note of what is missing', /what is missing/.test(await msg()));
  await field('what is missing').fill('Emergency contact missing');
  await btn('Mark incomplete').click();
  await settle();
  await actAs('Assistant Coach');
  await field('evidence received').fill('Registration form (corrected scan)');
  await btn('Record submission').click();
  await settle();
  await btn('Mark complete').click();
  await settle();
  t = await main();
  check(
    'DO12',
    'Completeness is reviewed apart from verification; prior evidence kept',
    /Awaiting review/.test(t) && /Registration form \(corrected scan\)/.test(t),
  );
  check('DO13', 'Only the head coach records verification', await btn('Record verification').isDisabled());
  await actAs('Head Coach');
  await btn('Record verification').click();
  await settle();
  check('DO14', 'Verification records what it covered', /verification covered/.test(await msg()));
  await field('Verification scope').fill('Fields and guardian signer present');
  await btn('Record verification').click();
  await settle();
  await btn('Record acceptance').click();
  await settle();
  check(
    'DO15',
    'Acceptance needs the originating authority reference',
    /originating authority/.test(await msg()),
  );
  await field('Originating authority reference').fill('TA-002 record 44');
  await btn('Record acceptance').click();
  await settle();
  check(
    'DO16',
    'Accepted, and acceptance clears no one to participate',
    /clears no one to participate/.test(await msg()) && /TA-002 record 44 · no expiry/.test(await main()),
  );
  await field('Status').selectOption({ label: 'Verification pending' });
  await field('Requirement').selectOption({ label: 'Current physical examination evidence' });
  await settle();
  await page.locator('.doc-queue button', { hasText: 'Sydney Reed' }).click();
  await settle();
  check(
    'DO17',
    'Restricted evidence: count and status only, contents not shown',
    /restricted item\(s\): contents not shown/.test(await main()),
  );
  await field('Verification method').fill('Reviewed copy');
  await field('Verification scope').fill('Exam date');
  await btn('Record verification').click();
  await settle();
  check(
    'DO18',
    'A coach never verifies clinical evidence: the professional reference is required',
    /authorized professional/.test(await msg()),
  );

  await go('operations/documents/?tab=agreements');
  const ag = (ref) => page.locator('.ops-main .obs-log > li', { hasText: `${ref} ·` });
  const pt = (ref, n) => ag(ref).locator('.asg-list li', { hasText: n });
  await pt('AGR-2027-001', 'Guardian A').getByRole('button', { name: 'Record signature' }).click();
  await settle();
  check('DO19', 'An unverified signer is refused', /authority is not verified/.test(await msg()));
  await pt('AGR-2027-001', 'Organization representative')
    .getByRole('button', { name: 'Record signature' })
    .click();
  await settle();
  check('DO20', 'Sequential signing keeps order', /earlier signers/.test(await msg()));
  await field('AGR-2027-001 reference').fill('Guardianship record G-1');
  await pt('AGR-2027-001', 'Guardian A').getByRole('button', { name: 'Verify authority' }).click();
  await settle();
  await pt('AGR-2027-001', 'Guardian A').getByRole('button', { name: 'Record signature' }).click();
  await settle();
  await pt('AGR-2027-001', 'Organization representative')
    .getByRole('button', { name: 'Record signature' })
    .click();
  await settle();
  check(
    'DO21',
    'All signatures bound to v2.0: evidence complete, not effective',
    /Signature evidence complete/.test(await ag('AGR-2027-001').innerText()) &&
      (await ag('AGR-2027-001').innerText()).match(/signed v2\.0/g).length === 3,
  );
  await field('AGR-2027-002 reference').fill('Org disposition 7');
  await ag('AGR-2027-002').getByRole('button', { name: 'Record effective disposition' }).click();
  await settle();
  check('DO22', 'Effectiveness waits for every condition', /Conditions outstanding/.test(await msg()));
  await ag('AGR-2027-002').getByLabel('Condition: Commitment fee arrangement recorded (TA-004)').click();
  await settle();
  await ag('AGR-2027-002').getByRole('button', { name: 'Record effective disposition' }).click();
  await settle();
  await field('AGR-2027-002 amended version').fill('2.1');
  await ag('AGR-2027-002').getByRole('button', { name: 'Draft amendment' }).click();
  await settle();
  t = await main();
  check(
    'DO23',
    'Amendment: a new draft to re-sign; the original keeps its signatures',
    /AGR-2027-002-A1 · /.test(t) &&
      /amends AGR-2/.test(t) &&
      /Amended/.test(await ag('AGR-2027-002').innerText()) &&
      /original keeps its signatures/.test(await msg()),
  );

  await go('operations/documents/?tab=consent');
  const cn = (txt) => page.locator('.ops-main .obs-log > li', { hasText: txt });
  await cn('Avery Carter · Media use').getByRole('button', { name: 'Record grant' }).click();
  await settle();
  check(
    'DO24',
    'Consent needs verified grantor authority',
    /consent authority is not verified/.test(await msg()),
  );
  await actAs('Assistant Coach');
  check(
    'DO25',
    'A withdrawal lists its dependencies; only the head coach records their review',
    /Affects Season Opener travel \(TA-006\)/.test(await cn('Sydney Reed · Travel').innerText()) &&
      (await cn('Sydney Reed · Travel')
        .getByRole('button', { name: 'Record dependency review' })
        .isDisabled()),
  );
  await actAs('Head Coach');
  await cn('Sydney Reed · Travel').getByRole('button', { name: 'Record dependency review' }).click();
  await settle();
  t = await main();
  check(
    'DO26',
    'Consent is purpose-specific; dependency review recorded',
    /dependencies reviewed/.test(await cn('Sydney Reed · Travel').innerText()) &&
      /participation does not authorize media/.test(t),
  );
  await page.getByLabel('Guardian S (fictional) Document access').selectOption('authorized');
  await settle();
  check(
    'DO27',
    'A family relationship grants nothing by itself; capabilities are separate',
    /Verify the relationship/.test(await msg()) &&
      (await page.getByLabel('Relative J2 (fictional) Signing authority').inputValue()) === 'none',
  );
  check(
    'DO28',
    'Age transitions are reviewed; nothing transfers automatically',
    /Avery Carter\s*Reaches review age Thu, Sep 2/.test(t) && /Nothing transfers automatically/.test(t),
  );

  await go('operations/documents/?tab=forms');
  const fd = () => page.locator('.panel', { hasText: 'Conditional preview' });
  t = await fd().innerText();
  check(
    'DO29',
    'Conditional form: 8 of 10 fields apply; required gaps listed',
    /8 of 10 fields apply/.test(t) &&
      /Required and unanswered: Trip, Emergency contact, Guardian authorization/.test(t),
  );
  await field('Transportation arrangement').selectOption('Independent transportation');
  await page.getByLabel('Participant is a minor', { exact: true }).click();
  await settle();
  t = await fd().innerText();
  check(
    'DO30',
    'Changing answers swaps the applicable sections',
    /Independent transportation details/.test(t) &&
      !/Team transportation information/.test(t) &&
      !/Guardian authorization/.test(t) &&
      /7 of 10 fields apply/.test(t),
  );
  await page.getByRole('button', { name: 'Remove Transportation arrangement' }).click();
  await settle();
  check('DO31', 'A field other fields depend on cannot be removed', /depend on this one/.test(await msg()));
  await field('Field label').fill('Medication note');
  await btn('Add field').click();
  await settle();
  await page.getByRole('button', { name: 'Inspect draft definition' }).click();
  check(
    'DO32',
    'Fields are added to a draft definition that can be inspected',
    /"label": "Medication note"/.test(await page.locator('.doc-json').innerText()) &&
      /"state": "draft"/.test(await page.locator('.doc-json').innerText()),
  );

  await go('operations/documents/?tab=lifecycle');
  t = await main();
  check(
    'DO33',
    'Planners: 23 days inside the window; 25 need action; 15.5 h vs 6 h, 258%',
    /23 days until expiration · prepare from Tue, Jul 6 · Inside the preparation window/.test(t) &&
      /25 instances need action · 35 with no additional action assumed/.test(t) &&
      /Demand 15\.5 h · capacity 6 h · shortfall 9\.5 h · demand 258% of capacity/.test(t),
  );
  const ex = page.locator('.ops-main .supp-rows > li', { hasText: 'Avery Carter · Current physical' });
  await ex.getByRole('button', { name: 'Start renewal' }).click();
  await settle();
  check(
    'DO34',
    'Renewal starts a new request and never extends the current validity',
    /current validity is unchanged/.test(await msg()) &&
      /Expires Thu, Aug 5.*renewal requested/s.test(await ex.innerText()),
  );
  const rec = page.locator('.ops-main .supp-rows > li', { hasText: 'Team policy acknowledgment' });
  await rec.getByRole('button', { name: 'Place hold' }).click();
  await settle();
  check('DO35', 'A legal hold needs its reference', /hold reference/.test(await msg()));
  await field('Policy, hold or disposition reference').fill('LH-1');
  await rec.getByRole('button', { name: 'Place hold' }).click();
  await settle();
  await rec.getByRole('button', { name: 'Mark inactive' }).click();
  await settle();
  await rec.getByRole('button', { name: 'Archive' }).click();
  await settle();
  check('DO36', 'A legal hold overrides archive and disposition', /legal hold overrides/.test(await msg()));
  await go('operations/documents/?tab=access');
  check(
    'DO37',
    'Access: clinical records not shown; restricted evidence count and status only',
    /Not shown \(restricted custodian\)/.test(await main()) && /Count and status only/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'DO38',
    'Operations Home: Administrative compliance connected; document priorities',
    !/Administrative compliance\s*Not connected/.test(t) &&
      /(awaiting review or verification|needing correction|outstanding)/.test(t),
  );

  // ---------- Team Communication (TA-012) ----------
  await go('operations/communication/');
  t = await main();
  check(
    'CM1',
    'Command center: twelve dimensions with counting units; tiles; no composite score',
    (await page.locator('.readiness-grid > li').count()) === 12 &&
      /1\s*Awaiting approval/.test(t) &&
      /2\s*Scheduled messages/.test(t) &&
      /5\s*Acknowledgments pending/.test(t) &&
      /3\s*Delivery exceptions/.test(t) &&
      /No composite score/.test(t) &&
      /dispatch records \(not people\)/.test(t),
  );
  await go('operations/communication/?tab=inbox');
  await actAs('Assistant Coach');
  await settle();
  check(
    'CM2',
    'Inbox shows only member conversations (assistant: not the restricted one)',
    (await page.locator('.doc-queue > li').count()) === 3 &&
      !/Athletic trainer coordination/.test(await page.locator('.doc-queue').innerText()),
  );
  await actAs('Head Coach');
  await settle();
  await page.locator('.doc-queue button', { hasText: 'Athletic trainer coordination' }).click();
  await field('Add member').selectOption({ label: 'Assistant Coach' });
  await btn('Add member').click();
  await settle();
  await actAs('Assistant Coach');
  await settle();
  await page.locator('.doc-queue button', { hasText: 'Athletic trainer coordination' }).click();
  await settle();
  check(
    'CM3',
    'Joining a conversation grants no earlier history',
    /Earlier posts from before you joined are not shown/.test(await main()),
  );
  await actAs('Head Coach');
  await settle();
  await field('Conversation subject').fill('Workout check-in');
  await btn('Start conversation').click();
  await settle();
  check(
    'CM4',
    'Private adult-to-minor messaging is restricted by default',
    /restricted until/.test(await msg()),
  );
  await page.locator('.doc-queue button', { hasText: 'Will practice move indoors' }).click();
  await page
    .locator('label.field', { hasText: 'Reply to Will practice' })
    .locator('textarea')
    .fill('Yes if there is lightning; the schedule will show it.');
  await btn('Reply').click();
  await settle();
  check(
    'CM5',
    'A staff reply is recorded in EOS and nothing is sent',
    /nothing sent/.test(await msg()) &&
      /Open/.test(
        await page.locator('.doc-queue button', { hasText: 'Will practice move indoors' }).innerText(),
      ),
  );

  await go('operations/communication/?tab=audiences');
  t = await main();
  check(
    'CM6',
    'Audience resolves from relationships: 58 references, 57 people, 56 eligible; reason kept',
    /58 relationship references · 57 unique people · 56 eligible · 1 excluded/.test(t) &&
      /Excluded: Family relationship not verified/.test(t),
  );
  await field('Purpose category').selectOption({ label: 'Fundraising' });
  await settle();
  check(
    'CM7',
    'Promotional purpose needs its own consent; planner 118 → 113 → 109',
    / · 1 eligible · /.test(await main()) &&
      /118 references · 113 unique people · 109 eligible audience/.test(await main()),
  );

  await go('operations/communication/?tab=compose');
  const mc = (txt) => page.locator('.ops-main .obs-log > li', { hasText: txt });
  await actAs('Assistant Coach');
  check(
    'CM8',
    'Only the head coach approves',
    await mc('Thursday practice moves').getByRole('button', { name: 'Approve' }).isDisabled(),
  );
  await actAs('Head Coach');
  await mc('Thursday practice moves').getByRole('button', { name: 'Approve' }).click();
  await settle();
  await mc('Thursday practice moves').getByRole('button', { name: 'Publish now' }).click();
  await settle();
  check(
    'CM9',
    'Publication queues dispatches and is not delivery',
    /dispatches queued/.test(await msg()) &&
      /Published in EOS · v1/.test(await mc('Thursday practice moves').innerText()),
  );
  await btn('Edit Season Opener itinerary').click();
  await page
    .locator('fieldset', { hasText: 'Proposed channels' })
    .getByLabel('SMS', { exact: true })
    .uncheck();
  await btn('Save changes').click();
  await settle();
  check(
    'CM10',
    'A material change makes a new version and the approval lapses',
    /approval lapses/.test(await msg()) && /Draft · v2/.test(await mc('Season Opener itinerary').innerText()),
  );
  await btn('Save draft').click();
  await settle();
  check('CM11', 'A message needs a subject', /subject/.test(await msg()));
  await field('Communication type').selectOption({ label: 'Financial notice' });
  await field('Subject').fill('Travel fee reminder');
  await page
    .locator('label.field', { hasText: /^Message$/ })
    .locator('textarea')
    .fill('Your travel fee arrangement is in Team Finance.');
  await btn('Save draft').click();
  await settle();
  await mc('Travel fee reminder').getByRole('button', { name: 'Submit for approval' }).click();
  await settle();
  await mc('Travel fee reminder').getByRole('button', { name: 'Approve' }).click();
  await settle();
  check(
    'CM12',
    'Sensitive content needs a restricted review reference',
    /restricted review/.test(await msg()),
  );

  await go('operations/communication/?tab=calendar');
  await btn('Run scheduled dispatch').click();
  await settle();
  t = await msg();
  check(
    'CM13',
    'Scheduled dispatch revalidates: expired approval blocked; valid one published',
    /Weekly team brief: Published/.test(t) && /Uniform distribution reminder: Approval expired/.test(t),
  );
  check(
    'CM14',
    'Recurring planner: 8 occurrences, 640 recipient-message instances',
    /8 message occurrences · 640 recipient-message instances/.test(await main()),
  );

  await go('operations/communication/?tab=delivery');
  await field('Published message').selectOption({
    label: 'Equipment pickup confirmation (Published in EOS)',
  });
  await settle();
  t = await main();
  check(
    'CM15',
    'Delivery evidence kept apart: accepted, delivered, read, failed, unknown; exclusions with reasons',
    /Provider accepted|Delivered \(simulated evidence\)/.test(t) &&
      /Read evidence \(simulated\)/.test(t) &&
      /Failed \(simulated evidence\)/.test(t) &&
      /Unknown/.test(t) &&
      /No SMS consent/.test(t),
  );
  await page.getByRole('button', { name: 'Retry Jordan Mitchell Email' }).click();
  await settle();
  check('CM16', 'Retry reuses the same dispatch record', /same dispatch record/.test(await msg()));
  await page.getByRole('button', { name: 'Record acknowledgment from Jordan Mitchell' }).click();
  await settle();
  t = await main();
  check(
    'CM17',
    'Acknowledgments bind the version; nonresponse is not refusal',
    /3 of 7 · v1/.test(t) && /Pending: not a refusal/.test(t),
  );
  await btn('Prepare correction').click();
  await settle();
  check('CM18', 'A correction needs a note', /correction/.test(await msg()));
  await field('Correction note').fill('Pickup moved to 5 p.m.');
  await btn('Prepare correction').click();
  await settle();
  check(
    'CM19',
    'Correction: queued dispatches cancelled; delivered cannot be recalled',
    /cannot be recalled/.test(await msg()),
  );
  t = await main();
  check(
    'CM20',
    'Planners: 90/3.3/6.7% of dispatches; 24 pending, 76.0%; 480 segments, $7.20',
    /120 dispatches · delivered 90% · failed 3\.3% · unknown 6\.7%/.test(t) &&
      /24 pending · coverage 76\.0%/.test(t) &&
      /480 billable segments · \$7\.20 estimated/.test(t),
  );
  await go('operations/communication/?tab=compose');
  check(
    'CM21',
    'The correction is a linked draft in Compose',
    /corrects MSG-5/.test(await mc('Correction: Equipment pickup confirmation').innerText()),
  );

  await go('operations/communication/?tab=campaigns');
  await page.getByRole('button', { name: 'Prepare draft for Fundraiser announcement' }).click();
  await settle();
  check(
    'CM22',
    'Campaign drafts keep their own approval; promotional needs separate consent',
    /own audience and approval/.test(await msg()) && /Promotional: separate consent/.test(await main()),
  );

  await go('operations/communication/?tab=safety');
  await actAs('Assistant Coach');
  check(
    'CM23',
    'Only the head coach records the safeguarding policy',
    await field('Adult-to-minor private messaging policy').isDisabled(),
  );
  await actAs('Head Coach');
  await field('Adult-to-minor private messaging policy').selectOption('guardianIncluded');
  await settle();
  await page.getByLabel('Guardian A (fictional) Team announcement Email').click();
  await settle();
  check(
    'CM24',
    'Preferences recorded for future dispatches; emergency coordination issues nothing',
    !(await page.getByLabel('Guardian A (fictional) Team announcement Email').isChecked()) &&
      /No emergency alert has been issued/.test(await main()),
  );
  await go('operations/communication/?tab=inbox');
  await field('Conversation subject').fill('Workout check-in');
  await field('Include guardian').selectOption({ label: 'Guardian A (fictional)' });
  await btn('Start conversation').click();
  await settle();
  check(
    'CM25',
    'With the verified policy, a conversation with a minor includes a verified guardian',
    /verified guardian included/.test(await msg()),
  );
  await go('operations/communication/?tab=access');
  check(
    'CM26',
    'Access: providers not connected; family inboxes planned',
    /Not connected/.test(await main()) && /Planned \(Parent and Athlete Experiences\)/.test(await main()),
  );
  await go('operations/');
  t = await main();
  check(
    'CM27',
    'Operations Home: Required communications connected; communication priorities',
    !/Required communications\s*Not connected/.test(t) &&
      /(awaiting approval|blocked or no longer valid|delivery exception|needing a response)/.test(t),
  );

  // ---------- Operational Intelligence (TA-014) ----------
  await go('operations/intelligence/');
  t = await main();
  check(
    'IN1',
    'Command brief: five counts, next competition, not a readiness score',
    (await page.locator('.doc-tiles > li').count()) === 5 &&
      /Next competition: Season Opener/.test(t) &&
      /not a readiness score/.test(t),
  );
  await page
    .locator('.obs-log > li')
    .first()
    .getByRole('button', { name: /^Explain / })
    .click();
  await settle();
  t = await main();
  check(
    'IN2',
    'A finding explains its rule, source, responsible authority and uncertainty',
    /Rule/.test(t) &&
      /Source/.test(t) &&
      /Responsible authority/.test(t) &&
      /Uncertainty/.test(t) &&
      /Open in /.test(t),
  );
  await btn('Acknowledge').click();
  await settle();
  check(
    'IN3',
    'Acknowledging a finding resolves nothing',
    /stays open/.test(await msg()) && /acknowledgment resolves nothing/.test(await main()),
  );
  await go('operations/intelligence/?tab=readiness');
  t = await main();
  check(
    'IN4',
    'Sixteen independent dimensions with authorities; unknown and restricted shown; no composite score',
    (await page.locator('.ops-main table tbody tr').count()) === 16 &&
      /Operational continuity[\s\S]*?Unknown/.test(t) &&
      /Athletic clearance[\s\S]*?Restricted/.test(t) &&
      /not a composite score/.test(t),
  );
  await field('Team context').selectOption('boys');
  await settle();
  check(
    'IN5',
    'Readiness follows the team context',
    /Boys/.test(await page.locator('.ops-main .panel').first().innerText()),
  );
  await field('Team context').selectOption('all');
  await settle();
  await go('operations/intelligence/?tab=findings');
  await field('Risk title').fill('Charter bus breakdown reported');
  await btn('Record risk').click();
  await settle();
  check('IN6', 'A risk needs supporting evidence', /evidence/.test(await msg()));
  await field('Potential consequence').selectOption('major');
  await field('Evidence basis').selectOption('unverified');
  await field('Supporting evidence').fill('Parent text message (unverified)');
  await settle();
  check(
    'IN7',
    'Routing is a rule with its reason, never a probability',
    /Critical review: Major consequence reported but unverified/.test(await main()),
  );
  await btn('Record risk').click();
  await settle();
  await actAs('Assistant Coach');
  check(
    'IN8',
    'Only the head coach closes a risk',
    await page
      .locator('.ops-main .obs-log > li', { hasText: 'Charter bus breakdown' })
      .getByRole('button', { name: 'Close risk' })
      .isDisabled(),
  );
  await actAs('Head Coach');
  await go('operations/intelligence/?tab=dependencies');
  t = await main();
  check(
    'IN9',
    'Season Opener dependencies read the trip created in Travel and the other records',
    (await page.locator('.ops-main .obs-log > li').count()) === 9 &&
      /Trip (draft|planning|approvalReview|authorized|preparation|active)/.test(t) &&
      /\d+ travelers · \d+ usable seats/.test(t) &&
      /Trip permissions accepted/.test(t),
  );
  await field('Dependency').selectOption({ label: 'Transport budget available' });
  await field('Depends on').selectOption({ label: 'Itinerary communication published' });
  await btn('Add dependency').click();
  await settle();
  check('IN10', 'A circular dependency is refused', /circular/.test(await msg()));
  await field('Dependency').selectOption({ label: 'Itinerary communication published' });
  await field('Depends on').selectOption({ label: 'Qualified staff coverage' });
  await btn('Add dependency').click();
  await settle();
  t = await main();
  check(
    'IN11',
    'Dependencies added; deadlines keep their kind',
    /Depends on: Trip authorized, Qualified staff coverage/.test(t) &&
      /Submission deadline/.test(t) &&
      /Expiration date/.test(t) &&
      /Published schedule/.test(t),
  );
  await go('operations/intelligence/?tab=decisions');
  const nba = () => page.locator('.ops-main .obs-log > li').first();
  await actAs('Assistant Coach');
  check(
    'IN12',
    'Only the head coach records dispositions',
    await nba()
      .getByRole('button', { name: /^Accept / })
      .isDisabled(),
  );
  await actAs('Head Coach');
  await nba()
    .getByRole('button', { name: /^Defer / })
    .click();
  await settle();
  check('IN13', 'Deferring needs a reason', /reason/.test(await msg()));
  await nba()
    .getByRole('button', { name: /^Accept / })
    .click();
  await settle();
  await nba()
    .getByRole('button', { name: /^Record execution/ })
    .click();
  await settle();
  check('IN14', 'Execution needs the workflow reference', /workflow reference/.test(await msg()));
  await nba()
    .locator('label.field', { hasText: 'workflow reference' })
    .locator('input')
    .fill('Reviewed in source area');
  await nba()
    .getByRole('button', { name: /^Record execution/ })
    .click();
  await settle();
  await nba()
    .getByRole('button', { name: /^Verify outcome/ })
    .click();
  await settle();
  check(
    'IN15',
    'Accepted is not executed, and executed is not resolved while the condition is still observed',
    /still observed/.test(await msg()) && /Executed: outcome not verified/.test(await nba().innerText()),
  );
  await page.getByLabel(/^Review unresolved participation dependencies$/).click();
  await settle();
  check('IN16', 'Agenda ticks record acknowledgment only', /1\/7 reviewed/.test(await main()));
  await go('operations/intelligence/?tab=forecasting');
  t = await main();
  check(
    'IN17',
    'Laboratories reproduce the package examples',
    /Critical path 8 days · planning margin 2 days/.test(t) &&
      /Projected \$17,200 · budget margin \$800/.test(t) &&
      /32 units remaining · shortfall 4/.test(t) &&
      /Planning capacity 36\.0 h · shortfall 12\.0 h/.test(t) &&
      /90 minutes of overlap/.test(t) &&
      /Demand 50 · capacity 48 · 2 more seats needed · 0 spare/.test(t) &&
      /100 athletes · 500 requirement instances · 50\.0 h review · uniform shortfall 5/.test(t) &&
      /A: margin \$300 · 2 seats short · \$44 per traveler/.test(t) &&
      /B: margin −\$200 · 0 seats short · \$54 per traveler/.test(t),
  );
  await btn('Save transportation demand scenario').click();
  await settle();
  await actAs('Assistant Coach');
  check(
    'IN18',
    'Only the head coach adopts a scenario',
    await page.getByRole('button', { name: 'Adopt SCN-1' }).isDisabled(),
  );
  await actAs('Head Coach');
  await page.getByRole('button', { name: 'Adopt SCN-1' }).click();
  await settle();
  check('IN19', 'Adoption needs a reference', /reference/.test(await msg()));
  await field('Adoption or rejection reference').fill('Travel decision T-4');
  await page.getByRole('button', { name: 'Adopt SCN-1' }).click();
  await settle();
  check(
    'IN20',
    'An adopted scenario changes no source record',
    /source records unchanged/.test(await msg()) && /Adopted \(Travel decision T-4\)/.test(await main()),
  );
  await go('operations/intelligence/?tab=performance');
  t = await main();
  check(
    'IN21',
    'Indicators name population and period; throughput is not staff performance',
    /Population/.test(t) &&
      /A: 5\.00 reviews\/h · B: 4\.00 reviews\/h/.test(t) &&
      /not staff performance/.test(t),
  );
  await field('Program B reviewer hours').fill('0');
  await settle();
  check('IN22', 'A zero denominator is Not applicable', /B: not applicable/.test(await main()));
  await go('operations/intelligence/?tab=access');
  check(
    'IN23',
    'Access: XC Intelligence not connected; clearance minimum necessary',
    /Not connected/.test(await main()) && /Minimum-necessary projection only/.test(await main()),
  );

  // ---------- Shared tools (TA-015 D014, D031–D064) ----------
  await go('operations/registration/');
  check(
    'TL1',
    'Every Operations page offers the five shared tools',
    (await page.locator('.ops-tools a').count()) === 5 &&
      /Action Center[\s\S]*Calendar[\s\S]*Inbox[\s\S]*Workflows[\s\S]*Search/.test(
        await page.locator('.ops-tools').innerText(),
      ),
  );
  await page.locator('.ops-tools a', { hasText: 'Action Center' }).click();
  await page.waitForURL(/operations\/actions\//);
  await page.waitForTimeout(900);
  const nActions = await page.locator('.doc-queue > li').count();
  check(
    'TL2',
    'Action Center lists one action per source condition, each with its rule and source',
    nActions > 0 && /Condition still observed in its area/.test(await main()) && /Rule/.test(await main()),
  );
  await btn('Start').click();
  await settle();
  check(
    'TL3',
    'Starting an action records it',
    /Action started/.test(await msg()) && /In progress/.test(await main()),
  );
  await btn('Complete').click();
  await settle();
  check('TL4', 'Completion needs evidence', /completion evidence/.test(await msg()));
  await field('Note or completion evidence').fill('Followed up in the source area');
  await btn('Complete').click();
  await settle();
  check(
    'TL5',
    'Completing an action verifies nothing in the area',
    /source is not verified/.test(await msg()) &&
      (await page.locator('.ops-main .doc-queue > li').count()) === nActions - 1,
  );
  await field('Action state').selectOption({ label: 'Completed' });
  await settle();
  check(
    'TL6',
    'Completed actions stay visible with their evidence; the filter is in the address',
    /state=completed/.test(page.url()) &&
      /Completed, not verified/.test(await main()) &&
      /Followed up in the source area/.test(await main()),
  );
  await field('Action state').selectOption({ value: 'active' });
  await settle();
  await field('Review by').selectOption({ label: 'Assistant Coach' });
  await btn('Request review').click();
  await settle();
  check('TL7', 'A review request goes to the reviewer’s inbox', /Review requested/.test(await msg()));
  await actAs('Assistant Coach');
  await settle();
  check(
    'TL8',
    'The assistant cannot assign or cancel actions',
    (await field('Assign to').isDisabled()) && (await btn('Cancel action').isDisabled()),
  );
  await page.locator('.ops-tools a', { hasText: 'Inbox' }).click();
  await page.waitForURL(/operations\/inbox\//);
  await page.waitForTimeout(900);
  await field('Category').selectOption({ label: 'Workflow activity' });
  await field('Owner').selectOption({ label: 'Mine' });
  await settle();
  const reviewItem = page.locator('.inbox-list li', { hasText: 'Review requested' }).first();
  check(
    'TL9',
    'The review request is in the assistant’s inbox, unread',
    /Unread · Review requested/.test(await reviewItem.innerText()),
  );
  await reviewItem.locator('button').click();
  await settle();
  check(
    'TL10',
    'Opening an item marks it read',
    !/Unread ·/.test(
      await page.locator('.inbox-list li', { hasText: 'Review requested' }).first().innerText(),
    ),
  );
  await btn('Acknowledge').click();
  await settle();
  t = await main();
  check(
    'TL11',
    'Read, acknowledged and resolved stay separate',
    /Acknowledged\s*Acknowledged/.test(t) && /Resolved\s*Open in its area/.test(t),
  );
  await actAs('Head Coach');
  await page.locator('.ops-tools a', { hasText: 'Calendar' }).click();
  await page.waitForURL(/operations\/calendar\//);
  await page.waitForTimeout(900);
  t = await main();
  check(
    'TL12',
    'The calendar shows source records with status and time zone',
    /Season Opener[\s\S]*?Confirmed/.test(t) && /Eastern/.test(t) && /Facilities \(TA-011\)/.test(t),
  );
  await field('Calendar view').selectOption({ label: 'Week' });
  await settle();
  const wk = await page.locator('.exception-entry .ops-context', { hasText: 'Week of' }).innerText();
  await btn('Next week').click();
  await settle();
  check(
    'TL13',
    'Week view shows seven days and moves by week; view and week are in the address',
    (await page.locator('.cal-week > li').count()) === 7 &&
      /view=week/.test(page.url()) &&
      /week=2027-07-19/.test(page.url()) &&
      (await page.locator('.exception-entry .ops-context', { hasText: 'Week of' }).innerText()) !== wk,
  );
  check(
    'TL14',
    'Collisions are shown for review and never cancel anything',
    /nothing is cancelled automatically/.test(await main()),
  );
  await page.locator('.ops-tools a', { hasText: 'Workflows' }).click();
  await page.waitForURL(/operations\/workflows\//);
  await page.waitForTimeout(900);
  t = await main();
  check(
    'TL15',
    'Rollover preview: what carries forward and what never does',
    /Athlete memberships to re-confirm\s*48/.test(t) &&
      /Never carried forward/i.test(t) &&
      /Accepted documents/.test(t),
  );
  await actAs('Assistant Coach');
  check('TL16', 'Only the head coach starts a rollover', await btn('Start draft rollover').isDisabled());
  await actAs('Head Coach');
  await btn('Start draft rollover').click();
  await settle();
  check('TL17', 'The rollover is a draft that changes no record', /No record changes/.test(await msg()));
  await btn('Start draft rollover').click();
  await settle();
  check('TL18', 'A workflow starts only once per source', /already running/.test(await msg()));
  const startRenewal = page.getByRole('button', { name: /^Start renewal exception for / }).first();
  const hasCandidate = (await startRenewal.count()) === 1;
  await startRenewal.click();
  await settle();
  await btn('Complete current step').click();
  await settle();
  await btn('Complete current step').click();
  await settle();
  t = await main();
  check(
    'TL19',
    'A renewal exception starts from its source event; an unmet prerequisite needs manual intervention',
    hasCandidate && /Needs manual intervention: No renewal has been started/.test(t) && /Exception/.test(t),
  );
  await page.locator('.ops-tools a', { hasText: 'Search' }).click();
  await page.waitForURL(/operations\/search\//);
  await page.waitForTimeout(700);
  await field('Search for').fill('Avery');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await settle();
  check(
    'TL20',
    'Search groups results by source, and the query is in the address',
    /q=Avery/.test(page.url()) &&
      (await page.locator('.search-group h4', { hasText: 'Athletes' }).count()) === 1,
  );
  await page.locator('.search-group a', { hasText: 'Avery Carter' }).first().click();
  await page.waitForTimeout(900);
  check(
    'TL21',
    'A search result keeps the way back to the search',
    /from=%2Foperations%2Fsearch%2F%3Fq%3DAvery/.test(page.url()),
  );
  await go('operations/search/?q=zzzz');
  check(
    'TL22',
    'No results says what search covers',
    /No results/.test(await main()) && /never searched/.test(await main()),
  );

  // ---------- Mobile Operations tabs and shared context (TA-015 D015, D021–D024) ----------
  await go('operations/');
  check(
    'TB1',
    'On desktop the tabs are hidden and the area menu and tools bar show',
    !(await page.locator('.ops-tabs').isVisible()) &&
      (await page.locator('.ops-nav').isVisible()) &&
      (await page.locator('.ops-tools').isVisible()),
  );
  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(400);
  const tab = (n) => page.locator('.ops-tabs a', { hasText: n });
  check(
    'TB2',
    'At 390 px: Home, Teams, Calendar, Tasks and More; Home is current',
    (await page.locator('.ops-tabs a').allInnerTexts()).map((x) => x.trim()).join('|') ===
      'Home|Teams|Calendar|Tasks|More' &&
      (await tab('Home').getAttribute('aria-current')) === 'page' &&
      (await page.locator('.mobile-bottom').isVisible()),
  );
  await tab('Tasks').click();
  await page.waitForURL(/operations\/actions\//);
  await page.waitForTimeout(700);
  check('TB3', 'Tasks opens the Action Center', (await tab('Tasks').getAttribute('aria-current')) === 'page');
  await tab('Calendar').click();
  await page.waitForURL(/operations\/calendar\//);
  await page.waitForTimeout(700);
  check(
    'TB4',
    'Calendar opens the Operational Calendar',
    (await tab('Calendar').getAttribute('aria-current')) === 'page',
  );
  await tab('Teams').click();
  await page.waitForURL(/operations\/teams\//);
  await page.waitForTimeout(700);
  await page.locator('.team-cards button', { hasText: 'Girls XC' }).click();
  await page.waitForTimeout(300);
  check(
    'TB5',
    'Teams sets an explicit team and season context, shown on the page',
    (await page.locator('.team-cards button[aria-pressed="true"]').innerText()).includes('Girls XC') &&
      /Girls XC · 2027 season/.test(await page.locator('.ops-context-chip').innerText()),
  );
  await tab('Home').click();
  await page.waitForURL(/\/operations\/$/);
  await page.waitForTimeout(700);
  check(
    'TB6',
    'The context carries to Operations Home and stays visible',
    /Girls XC · 2027 season/.test(await page.locator('.ops-context-chip').innerText()) &&
      (await page
        .locator('.ops-main label.field', { has: page.locator('span', { hasText: /^Team$/ }) })
        .locator('select')
        .inputValue()) === 'girls',
  );
  await go('operations/intelligence/?tab=readiness');
  check(
    'TB7',
    'Operational Intelligence follows the same context',
    (await field('Team context').inputValue()) === 'girls',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  check(
    'TB8',
    'The context survives a reload',
    /Girls XC/.test(await page.locator('.ops-context-chip').innerText()),
  );
  await tab('More').click();
  await page.waitForURL(/operations\/more\//);
  await page.waitForTimeout(700);
  check(
    'TB9',
    'More lists every area and shared tool, with planned areas marked',
    (await page.locator('.more-list a', { hasText: 'Workflow Center' }).count()) === 1 &&
      (await page.locator('.more-off', { hasText: 'Planned · TA-001' }).count()) === 1 &&
      (await tab('More').getAttribute('aria-current')) === 'page',
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await go('operations/teams/');
  await page.locator('.team-cards button', { hasText: 'All teams' }).click();
  await page.waitForTimeout(300);

  // ---------- Responsive, theme and accessibility sweep ----------
  const pages = [
    ['operations/', 'operations-home', '.ops-board'],
    ['operations/equipment/', 'eq-overview', '.comp-priorities'],
    ['operations/equipment/?tab=registry&item=EQ-000130', 'eq-registry', '.asset-list'],
    ['operations/equipment/?tab=uniforms', 'eq-uniforms', 'table.prescriptions'],
    ['operations/equipment/?tab=reservations', 'eq-reservations', '.avail-banner'],
    ['operations/equipment/?tab=count', 'eq-count', '.ops-main .panel'],
    ['operations/equipment/?tab=replacement', 'eq-replacement', '.panel'],
    ['operations/travel/', 'travel', '.priority-row'],
    ['operations/registration/', 'reg-matrix', '.compliance-matrix'],
    ['operations/registration/?tab=athlete&athlete=avery', 'reg-athlete', '.ob-list'],
    ['operations/registration/?tab=review', 'reg-review', '.ops-main .panel'],
    ['operations/registration/?tab=exceptions', 'reg-exceptions', '.ops-main .panel'],
    ['operations/registration/?tab=requirements', 'reg-requirements', '.calc-result'],
    ['operations/clearance/', 'cl-matrix', '.compliance-matrix'],
    ['operations/clearance/?tab=athlete&athlete=demo-8', 'cl-athlete', '.asset-history'],
    ['operations/clearance/?tab=renewals', 'cl-renewals', '.calc-result'],
    ['operations/clearance/?tab=restrictions', 'cl-restrictions', '.ops-main .panel'],
    ['operations/clearance/?tab=access', 'cl-access', '.ops-main .panel'],
    ['operations/finance/', 'fin-overview', '.money-table'],
    ['operations/finance/?tab=budget', 'fin-budget', '.money-table'],
    ['operations/finance/?tab=fees', 'fin-fees', '.ops-main .panel'],
    ['operations/finance/?tab=expenses', 'fin-expenses', '.obs-log'],
    ['operations/finance/?tab=revenue', 'fin-revenue', '.money-table'],
    ['operations/finance/?tab=forecast', 'fin-forecast', '.forecast-result'],
    ['operations/finance/?tab=access', 'fin-access', '.ops-main .panel'],
    ['operations/staff/', 'st-command', '.readiness-grid'],
    ['operations/staff/?tab=registry&staff=st-ortiz', 'st-registry', '.group-picks'],
    ['operations/staff/?tab=credentials', 'st-credentials', '.ops-main .panel'],
    ['operations/staff/?tab=qualifications', 'st-qualifications', '.compliance-matrix'],
    ['operations/staff/?tab=coverage', 'st-coverage', '.avail-banner'],
    ['operations/staff/?tab=delegations', 'st-delegations', '.obs-log'],
    ['operations/staff/?tab=access', 'st-access', '.ops-main .panel'],
    ['operations/facilities/', 'fac-command', '.readiness-grid'],
    ['operations/facilities/?tab=facilities', 'fac-registry', '.ops-areas'],
    ['operations/facilities/?tab=reservations', 'fac-reservations', '.group-picks'],
    ['operations/facilities/?tab=disruptions', 'fac-disruptions', '.ops-main .panel'],
    ['operations/facilities/?tab=planners', 'fac-planners', '.calc-result'],
    ['operations/facilities/?tab=access', 'fac-access', '.ops-main .panel'],
    ['competition/meet-operations/?meet=c1', 'meet-ops', '.entry-list'],
    ['operations/meet-hosting/', 'host-command', '.readiness-grid'],
    ['operations/meet-hosting/?tab=configuration', 'host-config', '.trip-flow'],
    ['operations/meet-hosting/?tab=teams', 'host-teams', '.ops-main table'],
    ['operations/meet-hosting/?tab=workforce', 'host-workforce', '.supp-rows'],
    ['operations/meet-hosting/?tab=venue', 'host-venue', '.brief-plan'],
    ['operations/meet-hosting/?tab=eventDay', 'host-eventday', '.obs-log'],
    ['operations/meet-hosting/?tab=results', 'host-results', '.ops-main table'],
    ['operations/meet-hosting/?tab=finance', 'host-finance', '.calc-result'],
    ['operations/volunteers/', 'vol-command', '.readiness-grid'],
    ['operations/volunteers/?tab=volunteers', 'vol-registry', '.compliance-matrix'],
    ['operations/volunteers/?tab=opportunities', 'vol-opportunities', '.asg-list'],
    ['operations/volunteers/?tab=meals', 'vol-meals', '.dosage'],
    ['operations/volunteers/?tab=planners', 'vol-planners', '.calc-result'],
    ['operations/volunteers/?tab=access', 'vol-access', '.ops-main .panel'],
    ['operations/documents/', 'doc-command', '.readiness-grid'],
    ['operations/documents/?tab=documents', 'doc-registry', '.dosage'],
    ['operations/documents/?tab=requirements', 'doc-requirements', '.doc-bar'],
    ['operations/documents/?tab=review', 'doc-review', '.doc-queue'],
    ['operations/documents/?tab=agreements', 'doc-agreements', '.asg-list'],
    ['operations/documents/?tab=consent', 'doc-consent', '.compliance-matrix'],
    ['operations/documents/?tab=forms', 'doc-forms', '.avail-banner'],
    ['operations/documents/?tab=lifecycle', 'doc-lifecycle', '.calc-result'],
    ['operations/documents/?tab=access', 'doc-access', '.ops-main .panel'],
    ['operations/communication/', 'com-command', '.readiness-grid'],
    ['operations/communication/?tab=inbox', 'com-inbox', '.conv-posts'],
    ['operations/communication/?tab=audiences', 'com-audiences', '.calc-result'],
    ['operations/communication/?tab=compose', 'com-compose', '.msg-preview'],
    ['operations/communication/?tab=calendar', 'com-calendar', '.calc-result'],
    ['operations/communication/?tab=delivery', 'com-delivery', '.calc-result'],
    ['operations/communication/?tab=campaigns', 'com-campaigns', '.asg-list'],
    ['operations/communication/?tab=safety', 'com-safety', '.compliance-matrix'],
    ['operations/communication/?tab=access', 'com-access', '.ops-main .panel'],
    ['operations/intelligence/', 'int-command', '.doc-tiles'],
    ['operations/intelligence/?tab=readiness', 'int-readiness', '.calc-result'],
    ['operations/intelligence/?tab=findings', 'int-findings', '.doc-queue'],
    ['operations/intelligence/?tab=dependencies', 'int-dependencies', '.obs-log'],
    ['operations/intelligence/?tab=decisions', 'int-decisions', '.obs-log'],
    ['operations/intelligence/?tab=forecasting', 'int-forecasting', '.calc-result'],
    ['operations/intelligence/?tab=performance', 'int-performance', '.calc-result'],
    ['operations/intelligence/?tab=access', 'int-access', '.ops-main .panel'],
    ['operations/actions/', 'tool-actions', '.doc-queue'],
    ['operations/calendar/', 'tool-calendar', '.cal-list'],
    ['operations/calendar/?view=week', 'tool-calendar-week', '.cal-week'],
    ['operations/inbox/', 'tool-inbox', '.inbox-list'],
    ['operations/workflows/', 'tool-workflows', '.supp-rows'],
    ['operations/search/?q=Avery', 'tool-search', '.search-group'],
    ['operations/teams/', 'ops-teams', '.team-cards'],
    ['operations/more/', 'ops-more', '.more-list'],
  ];
  const tripUrl = new URL(tripHref);
  tripUrl.searchParams.delete('tab');
  const tripPath = tripUrl.pathname.replace(/^\//, '') + tripUrl.search;
  for (const tab of [
    'overview',
    'roster',
    'transport',
    'itinerary',
    'budget',
    'equipment',
    'day',
    'exceptions',
  ])
    pages.push([`${tripPath}&tab=${tab}`, `trip-${tab}`, '.lineup-head']);
  // OPS_SWEEP=0 skips the responsive sweep while iterating on functional checks; release runs keep it.
  for (const theme of process.env.OPS_SWEEP === '0' ? [] : ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const p = await ctx.newPage();
      await p.setViewportSize({ width: w, height: 900 });
      await p.emulateMedia({ colorScheme: theme });
      p.on('pageerror', (e) => errors.push(e.message));
      for (const [u, n, sel] of pages) {
        await p.goto(base + u, { waitUntil: 'networkidle' });
        await p.waitForSelector(sel);
        await p.waitForTimeout(400);
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () =>
          (
            await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })
          ).violations.map((x) => `${x.id}×${x.nodes.length}`),
        );
        const ov = await p.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        const small = await p.evaluate(() =>
          [
            ...document.querySelectorAll(
              '.ops-main button, .ops-main select, .ops-main input:not([type=checkbox]), .ops-tabs a',
            ),
          ]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.height < 44;
            })
            .map((e) => e.textContent || e.getAttribute('aria-label'))
            .slice(0, 3),
        );
        check(
          `X-${n}-${w}-${theme}`,
          `WCAG AA, no sideways scroll, 44 px controls: ${n} ${w}px ${theme}`,
          v.length === 0 && ov <= 0 && small.length === 0,
          `${v.join(', ')} ov=${ov} small=${small.join('|')}`,
        );
        if (shots) await p.screenshot({ path: path.join(shots, `${n}-${w}-${theme}.png`), fullPage: true });
      }
      if (w === 390) {
        await p.goto(base + 'operations/', { waitUntil: 'networkidle' });
        await p.waitForTimeout(400);
        const tabsShown =
          (await p.locator('.ops-tabs a').count()) === 5 && (await p.locator('.ops-tabs').isVisible());
        const navHidden = !(await p.locator('.ops-nav').isVisible());
        const toolsHidden = !(await p.locator('.ops-tools').isVisible());
        await p.locator('.ops-tabs a', { hasText: 'More' }).click();
        await p.waitForURL(/operations\/more\//).catch(() => {});
        await p.waitForTimeout(600);
        await p
          .locator('.more-list a', { hasText: 'Travel & Logistics' })
          .click()
          .catch(() => {});
        await p.waitForTimeout(800);
        check(
          `M-${theme}`,
          'At 390 px Operations shows the five tabs; More opens every area and navigates',
          tabsShown && navHidden && toolsHidden && /operations\/travel/.test(p.url()),
        );
      }
      await p.close();
    }
  }
  for (const db of DBS) await wipe(db);
  check('Z1', 'No script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x.pass).length;
  console.log(
    '\nSUMMARY',
    JSON.stringify({ total: results.length, passed: results.length - failed, failed }),
  );
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
})();
