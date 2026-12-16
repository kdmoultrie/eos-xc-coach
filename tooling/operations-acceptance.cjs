// EEF-011-O.1/O.4 browser checks: Operations frame, Operations Home (EOS-TA-001), Equipment & Inventory (EOS-TA-005) and Travel & Team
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
const DBS = ['eos-xc-planning', 'eos-xc-operations'];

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
      .locator('.ops-main label.field', { has: page.locator('span', { hasText: label }) })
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
    'Operations Home, Equipment and Travel are built; Competition Management points to Competition',
    (await page.locator('.ops-nav a').count()) === 4 && /In Competition/.test(t),
  );
  check(
    'F3',
    'Planned areas carry their package number and are not links',
    (await page.locator('.ops-nav .ops-planned').count()) === 11 &&
      /Planned · TA-014/.test(t) &&
      /Planned · TA-002/.test(t),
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
    (await page.locator('.readiness-grid > li.planned').count()) === 9 &&
      /Planned · TA-004/.test(await dim('Financial obligations').innerText()),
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
  ];
  const tripUrl = new URL(page.url());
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
              '.ops-main button, .ops-main select, .ops-main input:not([type=checkbox]), .ops-menu select',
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
        const menuShown = await p.locator('.ops-menu select').isVisible();
        const navHidden = !(await p.locator('.ops-nav').isVisible());
        await p
          .locator('.ops-menu select')
          .selectOption({ label: 'Travel & Logistics' })
          .catch(() => {});
        await p.waitForTimeout(800);
        check(
          `M-${theme}`,
          'At 390 px the area list collapses to an Operations area menu that navigates',
          menuShown && navHidden && /operations\/travel/.test(p.url()),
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
