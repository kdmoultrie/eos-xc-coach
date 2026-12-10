// Unit tests for the domain, fixtures, repository and navigation rules. Run: node --test tests/unit/
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { athletes } = require('../../lib/data.ts');
const m = require('../../lib/domain/metrics.ts');
const { repository } = require('../../lib/repository.ts');
const nav = require('../../lib/navigation.ts');
const baseline = require('./baseline-athletes.json');

// B-19 renamed the 45 generated records so first names follow their group; every value is unchanged.
const withoutGeneratedNames = (rows) =>
  rows.map((a) => (a.id.startsWith('demo-') ? { ...a, name: undefined } : a));

test('fixture values are identical to the EEF-007R candidate (generated names excepted, B-19)', () => {
  assert.deepEqual(
    withoutGeneratedNames(JSON.parse(JSON.stringify(athletes))),
    withoutGeneratedNames(baseline),
  );
  assert.deepEqual(
    athletes.slice(0, 3).map((a) => a.name),
    ['Avery Carter', 'Jordan Mitchell', 'Sydney Reed'],
  );
});

test('generated names are unique and match the group', () => {
  assert.equal(new Set(athletes.map((a) => a.name)).size, 48);
  const girls = ['Emma', 'Morgan', 'Riley', 'Taylor', 'Ava', 'Harper', 'Nora', 'Mia', 'Claire'];
  for (const a of athletes.filter((x) => x.id.startsWith('demo-')))
    assert.equal(girls.includes(a.name.split(' ')[0]), a.group.startsWith('Girls'), a.name + ' ' + a.group);
});

test('fixtures cannot be mutated at runtime', () => {
  assert.ok(Object.isFrozen(athletes));
  assert.throws(() => athletes.push({}), TypeError);
});

test('percent: recorded ÷ target, rounded; zero target is unavailable', () => {
  assert.equal(m.percent([24, 25]), 96);
  assert.equal(m.percent([32.6, 34]), 96); // CTP-006 mileage fixture
  assert.equal(m.percent([4, 5]), 80);
  assert.equal(m.percent([4, 4]), 100);
  assert.equal(m.percent([0, 0]), null); // CTP-006: 0 denominator unavailable
  assert.equal(m.percent([0, 25]), 0); // a real zero stays zero
});

test('clock formats seconds as m:ss', () => {
  assert.equal(m.clock(1164), '19:24');
  assert.equal(m.clock(1635), '27:15');
  assert.equal(m.clock(605), '10:05');
});

test('Avery profile figures match the README acceptance values', () => {
  const avery = repository.get('avery');
  assert.equal(m.clock(m.bestTime(avery)), '19:24');
  assert.equal(m.improvement(avery), 42);
  assert.deepEqual(
    m
      .metricRows(avery)
      .slice(0, 4)
      .map((r) => m.percent(r.ratio)),
    [96, 91, 94, 96],
  );
  assert.deepEqual(
    m.metricRows(avery).map((r) => r.label),
    ['Completion', 'Pace execution', 'Attendance', 'Mileage', 'Strength', 'Recovery'],
  );
});

test('no races means no best time and no improvement (not zero)', () => {
  const blank = { ...repository.get('avery'), races: [] };
  assert.equal(m.bestTime(blank), null);
  assert.equal(m.improvement(blank), null);
});

test('team totals match the Home score strip', () => {
  const all = repository.list();
  assert.equal(m.percent(m.total('sessions', all)), 90);
  assert.equal(m.percent(m.total('attendance', all)), 91);
  assert.equal((m.total('miles', all)[0] / all.length).toFixed(1), '33.5');
  assert.equal(all.filter(m.needsReview).length, 17);
});

test('review filter: unavailable completion is not flagged; formatPercent never prints null', () => {
  const unknown = { ...repository.get('avery'), sessions: [0, 0] };
  assert.equal(m.needsReview(unknown), false);
  assert.equal(m.needsReview({ ...unknown, sessions: [19, 25] }), true);
  assert.equal(m.formatPercent(null), '—');
  assert.equal(m.formatPercent(96), '96%');
});

test('repository: 48 athletes, 8 sorted groups, lookup by id', () => {
  assert.equal(repository.list().length, 48);
  assert.deepEqual(repository.groups(), [
    'Boys G1',
    'Boys G2',
    'Boys G3',
    'Boys G4',
    'Girls G1',
    'Girls G2',
    'Girls G3',
    'Girls G4',
  ]);
  assert.equal(repository.get('jordan').name, 'Jordan Mitchell');
  assert.equal(repository.get('nobody'), undefined);
});

test('navigation: seven canonical destinations and the mobile set', () => {
  assert.deepEqual(
    nav.DESTINATIONS.map((d) => d.label),
    ['Home', 'Practice', 'Athletes', 'Planning', 'Intelligence', 'Competition', 'Operations'],
  );
  assert.deepEqual(
    nav.MOBILE_PRIMARY.map((d) => d.label),
    ['Home', 'Athletes', 'Live', 'Plan'],
  );
  assert.equal(nav.destinationFor('/athletes/avery/').id, 'athletes');
  assert.equal(nav.destinationFor('/').id, 'home');
});

test('profile return path accepts only same-site paths', () => {
  assert.equal(nav.safeReturnPath('/'), '/');
  assert.equal(nav.safeReturnPath('/athletes/?q=Avery'), '/athletes/?q=Avery');
  assert.equal(nav.safeReturnPath('//evil.example'), '/athletes/');
  assert.equal(nav.safeReturnPath('https://evil.example'), '/athletes/');
  assert.equal(nav.safeReturnPath(null), '/athletes/');
});
