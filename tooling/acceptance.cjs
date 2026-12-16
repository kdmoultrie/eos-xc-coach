// EEF-007R browser acceptance checks (README checklist + audit findings).
// Usage: node acceptance.cjs <baseUrl> <phase 0-3> [reportFile]
// Each check carries the phase from which it must pass. Earlier-phase checks pin existing
// behaviour; later ones record audit defects that the named phase is expected to fix.
const { chromium } = require('playwright-core');
const fs = require('node:fs');

const base = process.argv[2].replace(/\/$/, '') + '/';
const phase = Number(process.argv[3] ?? 0);
const reportFile = process.argv[4];
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const results = [];
function check(id, since, name, pass, detail = '') {
  const required = since <= phase;
  results.push({ id, since, name, pass: !!pass, required, detail: String(detail) });
  const tag = pass ? 'PASS' : required ? 'FAIL' : since === 99 ? 'BLKD' : 'open';
  console.log(`${tag.padEnd(4)} [${id}] (from P${since}) ${name}${detail ? ' :: ' + detail : ''}`);
}

const navItem = (page, label) => page.locator('aside nav').locator('a, button').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first();

async function gotoHome(page) {
  await page.goto(base, { waitUntil: 'networkidle' });
}
async function openDirectory(page) {
  await navItem(page, 'Athletes').click();
  await page.waitForSelector('.athlete-card');
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const consoleErrors = [];
  const external = [];

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  page.on('request', (r) => { const h = new URL(r.url()).hostname; if (!['localhost', '127.0.0.1'].includes(h) && !r.url().startsWith('data:')) external.push(r.url()); });

  await gotoHome(page);

  // ---------- Navigation ----------
  const labels = (await page.locator('aside nav').locator('a, button').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
  check('N1', 0, 'Seven canonical destinations', labels.join('|') === 'Home|Practice|Athletes|Planning|Intelligence|Competition|Operations', labels.join('|'));

  // ---------- Home ----------
  const strip = (await page.locator('.scorestrip').innerText()).replace(/\s+/g, ' ').trim();
  // Phase 4 (VR-005) strip adds labels and a countdown; the figures are unchanged.
  const figures = ['48', '90%', '33.5 mi', '91%', '17'];
  check('H1', 0, 'Home score strip figures 48 / 90% / 33.5 mi / 91% / 17', figures.every((f) => strip.includes(f)), strip);
  await page.locator('.switches button', { hasText: 'Girls' }).click();
  const girls = (await page.locator('.dashboard-grid table:not([data-chart-table]) tbody tr').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim());
  const expected = [['Girls G1', '6', '88%'], ['Girls G2', '7', '90%'], ['Girls G3', '7', '89%'], ['Girls G4', '6', '92%']];
  check('H2', 0, 'Girls group table (roster and completion)', girls.length === 4 && expected.every(([g, n, c], i) => girls[i].includes(g) && girls[i].includes(` ${n} `) && girls[i].endsWith(c)), girls.join(' / '));
  await page.locator('.switches button', { hasText: 'Mileage' }).click();
  check('H3', 0, 'Home 5K/Mileage toggle', (await page.locator('.switches .chosen', { hasText: 'Mileage' }).count()) === 1);
  const heroBg = await page.locator('.coach-hero').evaluate((e) => getComputedStyle(e).backgroundImage);
  check('H4', 0, 'Coach hero uses team photograph', heroBg.includes('team.webp'));
  const reviewNames = (await page.locator('.review').allInnerTexts()).map((s) => s.split('\n')[0].trim());
  check('H5', 0, 'Review queue shows Sydney Reed first', reviewNames[0] === 'Sydney Reed', reviewNames.join(', '));

  // Gauge box (Tailwind .ring utility collision)
  const ringShadow = await page.locator('.dashboard-grid .ring, .dashboard-grid .gauge').first().evaluate((e) => getComputedStyle(e).boxShadow);
  check('D1', 3, 'No box drawn around gauges', !/rgb\([^)]*\) 0px 0px 0px 1px/.test(ringShadow), ringShadow.slice(0, 80));

  // ---------- Directory ----------
  const urlBefore = page.url();
  await openDirectory(page);
  check('R1', 2, 'Athletes destination has its own URL', page.url() !== urlBefore && /\/athletes\/?/.test(page.url()), page.url());
  check('A1', 0, '48 athletes listed', (await page.locator('.athlete-card').count()) === 48);
  await page.fill('input[aria-label="Search athletes"]', 'ha');
  await page.waitForTimeout(150);
  const hCount = await page.locator('.athlete-card').count();
  // 13 before B-19 renamed the generated records; 22 after (Hayes, Harper, Hamilton…).
  check('A2', 0, 'Search "ha" returns 22', hCount === 22, hCount);
  await page.fill('input[aria-label="Search athletes"]', '');
  await page.selectOption('select[aria-label="Training group"]', 'Girls G3');
  await page.waitForTimeout(150);
  const g3 = await page.locator('.athlete-card').count();
  check('A3', 0, 'Girls G3 filter returns 7', g3 === 7, g3);
  await page.selectOption('select[aria-label="Training group"]', 'All');
  await page.fill('input[aria-label="Search athletes"]', 'Avery');
  await page.locator('.filterbar button', { hasText: 'Roster' }).click();
  await page.waitForTimeout(150);
  check('A4', 0, 'Roster mode applies', (await page.locator('.roster.list-mode').count()) === 1);
  if (phase >= 2) check('R2', 2, 'Directory filters are kept in the URL', /q=Avery/.test(page.url()) && /view=roster/i.test(page.url()), page.url());

  // ---------- Profile ----------
  await page.locator('.athlete-card').first().click();
  await page.waitForSelector('.identity');
  const identity = await page.locator('.identity').innerText();
  check('P1', 0, 'Avery 5K best 19:24', identity.includes('19:24'));
  check('P2', 0, 'Avery improvement 42s', identity.includes('42s'));
  const gauges = (await page.locator('.hero-gauges strong').allInnerTexts()).map((s) => s.replace(/\s|%/g, ''));
  check('P3', 0, 'Four hero gauges 96/91/94/96', gauges.join(',') === '96,91,94,96', gauges.join(','));
  const tabs = (await page.locator('[role=tab]').allInnerTexts()).map((s) => s.trim());
  check('P4', 0, 'Seven profile tabs', tabs.join('|') === 'Overview|Performance|Training|Development|Programming|Decisions|Evidence', tabs.join('|'));
  check('R3', 2, 'Profile has a deep-linkable URL', /\/athletes\/avery\/?/.test(page.url()), page.url());
  await page.locator('[role=tab]', { hasText: 'Evidence' }).click();
  const ev = await page.locator('[role=tabpanel][data-state=active]').innerText();
  check('P5', 0, 'Evidence tab shows 24 ÷ 25 = 96%', ev.includes('24 ÷ 25 = 96%'));
  await page.locator('[role=tab]', { hasText: 'Overview' }).click();
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  check('P6', 0, 'Tabs follow arrow keys', (await page.evaluate(() => document.activeElement?.textContent)) === 'Performance');

  // Return to directory keeps filters
  await page.locator('.back-link').click();
  await page.waitForSelector('.filterbar');
  check('A5', 0, 'Return keeps search text', (await page.inputValue('input[aria-label="Search athletes"]')) === 'Avery');
  check('A6', 0, 'Return keeps Roster mode', (await page.locator('.roster.list-mode').count()) === 1);

  // Browser history
  if (phase >= 2) {
    await page.locator('.athlete-card').first().click();
    await page.waitForSelector('.identity');
    await page.goBack();
    await page.waitForTimeout(400);
    check('R4', 2, 'Browser Back returns to the filtered directory', /\/athletes\/?/.test(page.url()) && (await page.locator('.athlete-card').count()) === 1, page.url());
    await page.goto(base + 'athletes/jordan/', { waitUntil: 'networkidle' });
    const jt = await page.locator('.identity').innerText().catch(() => '');
    check('R5', 2, 'Direct load of /athletes/jordan/', jt.includes('Jordan Mitchell'), jt.slice(0, 40));
    await page.reload({ waitUntil: 'networkidle' });
    check('R6', 2, 'Refresh keeps the profile', (await page.locator('.identity').innerText().catch(() => '')).includes('Jordan Mitchell'));
    // Return to origin from Home
    await gotoHome(page);
    await page.locator('.review').first().click();
    await page.waitForSelector('.identity');
    await page.locator('.back-link').click();
    await page.waitForTimeout(300);
    check('R7', 2, 'Profile opened from Home returns to Home', (await page.locator('.coach-hero').count()) === 1, page.url());
    const cur = await page.locator('aside nav [aria-current="page"]').allInnerTexts();
    check('R8', 2, 'Desktop nav marks the current destination', cur.map((s) => s.trim()).join() === 'Home', cur.join());
  } else {
    for (const [id, n] of [['R4', 'Browser Back returns to the filtered directory'], ['R5', 'Direct load of /athletes/jordan/'], ['R6', 'Refresh keeps the profile'], ['R7', 'Profile opened from Home returns to Home'], ['R8', 'Desktop nav marks the current destination']]) check(id, 2, n, false, 'not tested before P2');
  }

  // Planned destinations stay labelled
  // Planning is live from release 008: the center lists Package 06 with the Workout Builder available.
  await gotoHome(page);
  await navItem(page, 'Planning').click();
  await page.waitForTimeout(250);
  check('N3-Planning', 0, 'Planning center lists Package 06 workspaces, later ones labeled', (await page.locator('.workspaces li').count()) === 15 && /Planned/.test(await page.locator('main').innerText()));
  // Practice is fully live from 009.3 (Live Practice covers adjustments and the summary).
  await gotoHome(page);
  await navItem(page, 'Practice').click();
  await page.waitForTimeout(400);
  check('N2-Practice', 0, 'Practice opens Live Practice with no Planned workspaces left (009.3)', /Live Practice/.test(await page.locator('main').innerText()) && !/later cumulative release/.test(await page.locator('main').innerText()));
  // Competition is live from 011-C.1 (Competition Command).
  await gotoHome(page);
  await navItem(page, 'Competition').click();
  await page.waitForTimeout(600);
  check('N2-Competition', 0, 'Competition opens Competition Command (011-C.1)', /Competition Command/.test(await page.locator('main').innerText()) && !/later cumulative release/.test(await page.locator('main').innerText()));
  // Intelligence is live from 011-I (placeholder findings until the XC Intelligence platform is integrated).
  await gotoHome(page);
  await navItem(page, 'Intelligence').click();
  await page.waitForTimeout(800);
  check('N2-Intelligence', 0, 'Intelligence opens Coaching Intelligence (011-I)', /Coaching Intelligence/.test(await page.locator('main').innerText()) && !/later cumulative release/.test(await page.locator('main').innerText()));
  // Operations opens the 15-area Operations frame from 011-O.4 (two areas built, others marked Planned).
  await gotoHome(page);
  await navItem(page, 'Operations').click();
  await page.waitForTimeout(500);
  {
    const txt = await page.locator('main').innerText();
    check('N2-Operations', 0, 'Operations opens the Operations frame (011-O.4)', /Equipment & Inventory/.test(txt) && /Travel & Logistics/.test(txt) && /Planned/.test(txt) && !/later cumulative release/.test(txt));
  }

  // ---------- Theme ----------
  await gotoHome(page);
  await page.selectOption('select[aria-label="Appearance"]', 'dark');
  await page.reload({ waitUntil: 'networkidle' });
  const th = await page.evaluate(() => ({ attr: document.documentElement.dataset.theme, sel: document.querySelector('select[aria-label="Appearance"]').value }));
  check('T1', 0, 'Theme persists after reload', th.attr === 'dark' && th.sel === 'dark', JSON.stringify(th));
  // first paint: theme must be applied before scripts hydrate
  const ctxNoJs = await browser.newContext({ javaScriptEnabled: true, viewport: { width: 800, height: 600 } });
  const p2 = await ctxNoJs.newPage();
  await p2.addInitScript(() => { try { localStorage.setItem('eef-theme', 'dark'); } catch {} });
  let firstPaintTheme = null;
  await p2.route('**/_next/static/**/*.js', (route) => route.abort());
  await p2.goto(base, { waitUntil: 'load' });
  firstPaintTheme = await p2.evaluate(() => document.documentElement.dataset.theme || null);
  check('T2', 2, 'Saved dark theme applies before app scripts load (no light flash)', firstPaintTheme === 'dark', firstPaintTheme);
  await ctxNoJs.close();

  // ---------- Charts ----------
  await gotoHome(page);
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => [...document.querySelectorAll('[_echarts_instance_]')].map((e) => e.getAttribute('_echarts_instance_')).join());
  await page.locator('.switches button', { hasText: 'Girls' }).click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => [...document.querySelectorAll('[_echarts_instance_]')].map((e) => e.getAttribute('_echarts_instance_')).join());
  check('C1', 3, 'Chart instances survive unrelated state changes', before === after, `${before} -> ${after}`);
  const tables = await page.locator('table[data-chart-table]').count();
  check('C2', 3, 'Each chart has a data-table alternative', tables >= 1, tables);

  // ---------- Accessibility (axe) and layout ----------
  const axeTargets = [['home', ''], ['directory', 'athletes/'], ['profile', 'athletes/avery/']];
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme });
      const p = await c.newPage();
      for (const [name, path] of axeTargets) {
        if (phase < 2 && path) {
          await p.goto(base, { waitUntil: 'networkidle' });
          if (w < 768) await p.locator('.mobile-bottom button', { hasText: 'Athletes' }).click();
          else await navItem(p, 'Athletes').click();
          if (name === 'profile') await p.locator('.athlete-card').first().click();
        } else await p.goto(base + path, { waitUntil: 'networkidle' });
        await p.waitForTimeout(300);
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        // Light-mode contrast depends on the accent colour, which awaits a founder ruling (B-09).
        const onlyContrast = v.length > 0 && v.every((x) => x.startsWith('color-contrast'));
        const blocked = onlyContrast && theme === 'light';
        check(`X-${name}-${w}-${theme}`, blocked ? 99 : 3, `axe WCAG AA: ${name} ${w}px ${theme}${blocked ? ' (blocked on B-09 accent ruling)' : ''}`, v.length === 0, v.join(', '));
      }
      await c.close();
    }
  }
  // overflow + touch targets at 320
  {
    const c = await browser.newContext({ viewport: { width: 320, height: 800 } });
    const p = await c.newPage();
    for (const [name, path] of axeTargets) {
      if (phase < 2 && path) {
        await p.goto(base, { waitUntil: 'networkidle' });
        await p.locator('.mobile-bottom button', { hasText: 'Athletes' }).click();
        if (name === 'profile') await p.locator('.athlete-card').first().click();
      } else await p.goto(base + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(300);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`L-${name}-320`, 0, `No horizontal scroll at 320px: ${name}`, ov <= 0, ov);
      const small = await p.evaluate(() => [...document.querySelectorAll('button, select, input, a, [role=tab], label:has(input[type=checkbox])')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]') && e.type !== 'checkbox' && (r.height < 43.5 || r.width < 43.5) && !(e.tagName === 'INPUT' && e.closest('label')); }).map((e) => `${(e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
      check(`TT-${name}-320`, 3, `Touch targets ≥ 44px at 320px: ${name}`, small.length === 0, small.slice(0, 6).join('; '));
      if (name === 'profile') {
        const overlap = await p.evaluate(() => { const els = [...document.querySelectorAll('.identity-stats small')]; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect(); if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) return els[i].textContent + ' / ' + els[j].textContent; } const over = els.find((e) => e.scrollWidth > e.clientWidth + 1); return over ? 'overflows: ' + over.textContent : ''; });
        check('L-hero-320', 3, 'Profile hero labels do not overlap at 320px', overlap === '', overlap);
        const tracks = await p.evaluate(() => [...document.querySelectorAll('.meter-track')].map((t) => Math.round(t.getBoundingClientRect().width)));
        check('L-meter-320', 3, 'Meter tracks are at least 120px wide at 320px', tracks.length > 0 && Math.min(...tracks) >= 120, tracks.join(','));
      }
    }
    // Mobile navigation: single More menu
    await p.goto(base, { waitUntil: 'networkidle' });
    const hamburger = await p.locator('.mobile-menu').isVisible().catch(() => false);
    check('M1', 3, 'Mobile has one menu (no duplicate hamburger)', !hamburger);
    await c.close();
  }

  check('G1', 0, 'No requests leave localhost', external.length === 0, external.slice(0, 3).join(' '));
  const errs = consoleErrors.filter((e) => !(phase < 2 && /404/.test(e)));
  check('G2', 2, 'No console errors (incl. favicon 404)', errs.length === 0, errs.slice(0, 3).join(' | '));

  await browser.close();
  const failedRequired = results.filter((r) => r.required && !r.pass);
  const summary = { phase, total: results.length, requiredFailed: failedRequired.length, open: results.filter((r) => !r.required && !r.pass).length, passed: results.filter((r) => r.pass).length };
  console.log('\nSUMMARY', JSON.stringify(summary));
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify({ summary, results }, null, 2));
  process.exit(failedRequired.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
