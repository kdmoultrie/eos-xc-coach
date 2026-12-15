// EEF-009.2 browser checks: Live Practice Command (UX-006.01–.05, .09; section 16 interaction targets).
// Usage: node live-acceptance.cjs <baseUrl> [reportFile] [shotsDir]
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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text()));
  const settle = () => page.waitForTimeout(350);
  const msg = () => page.locator('.builder-message').innerText();
  const counts = async () => (await page.locator('.live-hero .live-counts').innerText()).replace(/\n/g, ' ');

  // One action from mobile navigation
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('.mobile-bottom a', { hasText: 'Live' }).click();
  await page.waitForSelector('.live-start, .live-hero');
  check('L1', 'Live Practice opens in one action from the mobile navigation', page.url().endsWith('/practice/live/'));
  // Clean start (an earlier run may have left a session)
  if (await page.locator('.live-hero').count()) {
    await page.getByRole('button', { name: 'Discard session (review only)' }).click();
    await page.waitForSelector('.live-start');
  }
  const startTxt = await page.locator('.live-start').innerText();
  check('L2', 'Start screen shows today’s published practice and that records stay on this device', startTxt.includes('Threshold development') && startTxt.includes('saved on this device'));
  await page.getByRole('button', { name: 'Start Live Practice' }).click();
  await page.waitForSelector('.live-hero');
  await settle();
  check('L3', 'Landing: session clock running; 48 scheduled, 0 present, 48 not recorded', /Scheduled 48 Present 0 Not present 0 Not recorded 48/.test(await counts()) && /0:0\d/.test(await page.locator('.live-clock b').innerText()), await counts());

  // Attendance: exceptions first, then bulk
  await page.getByLabel('Riley Hayes attendance').selectOption('late');
  await settle();
  await page.getByLabel('Nora Hayes attendance').selectOption('absent');
  await settle();
  await page.getByLabel('Ava Ellis attendance').selectOption('excused');
  await settle();
  await page.getByRole('button', { name: 'Mark unrecorded athletes present' }).click();
  await settle();
  const att = (await page.locator('.attendance .live-counts').innerText()).replace(/\n/g, ' ');
  check('L4', 'Bulk attendance keeps exceptions: Girls G3 5 attending (incl. late), 2 absent/excused, 0 unrecorded', /attending|modified 5/.test(att) && /excused 2/.test(att) && /Not recorded 0/.test(att) && (await page.getByLabel('Riley Hayes attendance').inputValue()) === 'late', att);
  check('L5', 'Team counts update: 5 present, 2 not present, 41 not recorded', /Present 5 Not present 2 Not recorded 41/.test(await counts()), await counts());
  check('L6', 'Saved status is visible', (await page.locator('.save-status').innerText()).includes('Saved on this device'));

  // Athlete entry: prescription preloaded; save advances
  await page.getByRole('tab', { name: 'Athlete entry' }).click();
  await settle();
  const head = await page.locator('.effort-form h4').innerText();
  check('L7', 'Prescribed distance and target are preloaded (Rep 1 · 1000 m · target 3:34)', head.includes('Rep 1') && head.includes('1000 m') && head.includes('3:34'), head.replace(/\n/g, ' '));
  await page.getByLabel('Actual time (m:ss)').fill('4:14');
  await page.locator('.rpe button', { hasText: /^5$/ }).click();
  await page.getByRole('button', { name: /Save rep 1 & continue/ }).click();
  await settle();
  check('L8', 'Saving a repetition advances to the next one', (await page.locator('.effort-form h4').innerText()).startsWith('Rep 2'));
  await page.getByLabel('Actual time (m:ss)').fill('4:16');
  await page.locator('.rpe button', { hasText: /^6$/ }).click();
  await page.getByLabel(/Actual recovery, optional/).fill('90');
  await page.getByRole('button', { name: /Save rep 2 & continue/ }).click();
  await settle();
  await page.getByRole('button', { name: 'Not completed' }).click();
  await page.getByRole('button', { name: /Save rep 3 & continue/ }).click();
  await settle();
  const table = (await page.locator('.results tbody').innerText()).replace(/\t/g, ' ').split('\n');
  check('L9', 'Recorded results: 4:14 RPE 5, 4:16 RPE 6 90s, rep 3 not completed, reps 4–5 still missing', table[0].includes('4:14') && table[1].includes('4:16') && table[1].includes('90s') && table[2].includes('Not completed') && table[3].includes('—'), table.slice(0, 4).join(' | '));
  check('L10', 'Completion separates completed, not completed and missing', (await page.locator('.athlete-entry .muted-note').first().innerText()).includes('2 of 5 completed · 2 still to record'));
  // Correct rep 1: earlier entry stays editable
  await page.locator('.effort-tabs button').nth(0).click();
  await settle();
  check('L11', 'Previous repetitions stay editable', (await page.locator('.effort-form h4').innerText()).includes('editing a saved result') && (await page.getByLabel('Actual time (m:ss)').inputValue()) === '4:14');
  await page.getByLabel('Actual time (m:ss)').fill('4:13');
  await page.getByRole('button', { name: /Save rep 1 & continue/ }).click();
  await settle();
  // Switch athlete: one selection
  const opts = await page.locator('.athlete-entry select').first().locator('option').allInnerTexts();
  await page.locator('.athlete-entry select').first().selectOption({ index: 1 });
  await settle();
  check('L12', 'Switching athletes is one selection and opens their next effort', opts.length === 5 && (await page.locator('.effort-form h4').innerText()).startsWith('Rep 1'), opts.join(', '));

  // Group entry with per-group drafts kept across group switches
  await page.getByRole('tab', { name: 'Group entry' }).click();
  await settle();
  const rows = await page.locator('.group-rows li').count();
  await page.getByLabel('Harper Rivera actual time').fill('4:20');
  await page.locator('.group-switcher button', { hasText: 'Boys G4' }).click();
  await settle();
  const g4 = await page.locator('.live').innerText();
  await page.locator('.group-switcher button', { hasText: 'Girls G3' }).click();
  await settle();
  check('L13', 'Group switching is one selection and keeps the other group’s unsaved entries', rows === 5 && g4.includes('no athletes in this group are present') && (await page.getByLabel('Harper Rivera actual time').inputValue()) === '4:20');
  await page.getByLabel('Morgan Rivera actual time').fill('4:18');
  const valid = await page.locator('.group-entry .muted-note').innerText();
  await page.getByRole('button', { name: /Save rep 1 results/ }).click();
  await settle();
  check('L14', 'Group entry saves only athletes with a time (missing is not zero)', valid.startsWith('2/5 valid') && (await msg()).includes('2 results saved for Rep 1'), valid);
  const g3btn = await page.locator('.group-switcher button', { hasText: 'Girls G3' }).innerText();
  check('L15', 'Group progress comes from individual records', g3btn.includes('5/25 reps'), g3btn.replace(/\n/g, ' '));

  // Persistence
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.live-hero');
  await settle();
  check('L16', 'Everything is still there after a reload (session resumes)', /Present 5/.test(await counts()) && (await page.locator('.group-switcher button', { hasText: 'Girls G3' }).innerText()).includes('5/25'));
  // Entry needs attendance
  await page.getByRole('tab', { name: 'Athlete entry' }).click();
  await settle();
  const athletes = await page.locator('.athlete-entry select').first().locator('option').allInnerTexts();
  check('L17', 'Only attending athletes can have results (absent and excused are not listed)', !athletes.some((a) => a.startsWith('Nora Hayes') || a.startsWith('Ava Ellis')), athletes.join(', '));
  if (shots) await page.screenshot({ path: path.join(shots, 'live-athlete-390.png'), fullPage: true });

  // Desktop matrix
  const d = await ctx.newPage();
  await d.setViewportSize({ width: 1440, height: 1000 });
  d.on('pageerror', (e) => errors.push(e.message));
  await d.goto(base + 'practice/live/', { waitUntil: 'networkidle' });
  await d.waitForSelector('.live-hero');
  await d.getByRole('tab', { name: 'Matrix' }).click();
  await d.waitForTimeout(300);
  check('M1', 'Desktop matrix shows athletes × repetitions with saved values', (await d.locator('.results-matrix tbody tr').count()) === 5 && (await d.getByLabel('Avery Carter Rep 1').inputValue()) === '4:13');
  await d.getByLabel('Avery Carter Rep 4').fill('4:15');
  await d.getByLabel('Emma Ellis Rep 1').fill('4:22');
  await d.getByRole('button', { name: /Save 2 entries/ }).click();
  await d.waitForTimeout(400);
  await d.getByRole('tab', { name: 'Group entry' }).click();
  await d.waitForTimeout(300);
  check('M2', 'Matrix and group entry share the same records', (await d.locator('.group-rows').innerText()).includes('saved 4:22'));
  if (shots) await d.screenshot({ path: path.join(shots, 'live-1440.png'), fullPage: true });
  const p390 = await page.evaluate(() => document.querySelector('.live-modes button.desktop-only') && getComputedStyle(document.querySelector('.live-modes button.desktop-only')).display);
  check('M3', 'On a phone the matrix is not offered (one repetition at a time)', p390 === 'none', p390);

  // Accessibility and layout
  for (const theme of ['light', 'dark']) {
    for (const w of [390, 1440]) {
      // Same browser profile, so the open session is there (records live on this device).
      const p = await ctx.newPage();
      await p.setViewportSize({ width: w, height: 900 });
      await p.emulateMedia({ colorScheme: theme });
      p.on('pageerror', (e) => errors.push(e.message));
      for (const tab of ['Attendance', 'Athlete entry', 'Group entry']) {
        await p.goto(base + 'practice/live/', { waitUntil: 'networkidle' });
        await p.waitForSelector('.live-hero');
        await p.getByRole('tab', { name: tab }).click();
        await p.waitForTimeout(300);
        await p.addScriptTag({ content: axeSrc });
        const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}×${x.nodes.length}`));
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const small = await p.evaluate(() => [...document.querySelectorAll('.live button, .live select, .live input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 44; }).map((e) => e.textContent || e.getAttribute('aria-label')).slice(0, 3));
        check(`X-${tab}-${w}-${theme}`, `WCAG AA, no sideways scroll, 44 px controls: ${tab} ${w}px ${theme}`, v.length === 0 && ov <= 0 && small.length === 0, `${v.join(', ')} ov=${ov} small=${small.join('|')}`);
        if (shots) await p.screenshot({ path: path.join(shots, `live-${tab.toLowerCase().replace(/ /g, '-')}-${w}-${theme}.png`), fullPage: true });
      }
      await p.close();
    }
  }
  // Leave the device clean
  await page.getByRole('button', { name: 'Discard session (review only)' }).click();
  await page.waitForTimeout(500);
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
