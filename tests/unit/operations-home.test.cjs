'use strict';
// EEF-011-O.1 gate: Operations Home (TA-001). Readiness dimensions are verified ÷ applicable, never averaged,
// "Not applicable" at zero and "Not connected" for areas not built; priorities come from stated rules;
// acknowledgment changes no record; only the head coach assigns areas and the assignee accepts.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const home = require('../../lib/operations/home.ts');
const tv = require('../../lib/operations/travel.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const roster = [
  { id: 'avery', name: 'Avery', group: 'Girls G3' },
  { id: 'sydney', name: 'Sydney', group: 'Girls G2' },
  { id: 'jordan', name: 'Jordan', group: 'Boys G4' },
];
const meets = [
  { id: 'c1', name: 'Opener', date: '2027-07-20', priority: 'C' },
  { id: 'c2', name: 'Invite', date: '2027-09-10', priority: 'B' },
  { id: 'c3', name: 'TBC Meet', date: null, priority: 'C' },
];
const input = (over = {}) => ({
  book: sampleEquipment(),
  trips: [],
  meets,
  lineups: [],
  roster,
  today: TODAY,
  team: 'all',
  ...over,
});

test('completion: verified ÷ applicable, Not applicable at zero; calculator removes verified exemptions only', () => {
  assert.equal(home.completion({ verified: 72, applicable: 80 }), 90);
  assert.equal(home.completion({ verified: 0, applicable: 0 }), null);
  assert.deepEqual(home.calculate(84, 4, 72), { applicable: 80, complete: 72, notComplete: 8, percent: 90 });
  assert.equal(home.calculate(5, 9, 3).percent, null);
  assert.equal(home.calculate(10, 0, 99).complete, 10);
});

test('readiness: built dimensions from records, planned ones Not connected, team context filters the roster', () => {
  const d = home.readiness(input());
  const by = Object.fromEntries(d.map((x) => [x.id, x]));
  assert.equal(d.length, 13);
  assert.deepEqual([by.equipment.verified, by.equipment.applicable], [2, 3]);
  assert.ok(by.inspections.verified < by.inspections.applicable);
  assert.deepEqual([by.competition.verified, by.competition.applicable], [0, 4]);
  assert.equal(home.completion(by.travel), null);
  for (const id of ['registration', 'clearance', 'finance', 'volunteers']) {
    assert.ok(by[id].planned);
    assert.equal(home.completion(by[id]), null);
  }
  const boys = Object.fromEntries(home.readiness(input({ team: 'boys' })).map((x) => [x.id, x]));
  assert.deepEqual([boys.equipment.verified, boys.equipment.applicable], [0, 1]);
  assert.equal(boys.competition.applicable, 2);
  const lu = [{ competitionId: 'c1', division: 'girls', state: 'authorized', entries: 7 }];
  const g = Object.fromEntries(home.readiness(input({ team: 'girls', lineups: lu })).map((x) => [x.id, x]));
  assert.deepEqual([g.competition.verified, g.competition.applicable], [1, 2]);
});

test('priorities follow the stated rules and carry them; owners follow area assignment except head-coach authority', () => {
  const h = home.sampleHome();
  const ps = home.opsPriorities(input(), h);
  const by = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(by['hold-EQ-000124'].level, 'immediate');
  assert.equal(by['hold-EQ-000124'].owner, 'coach-head');
  assert.equal(by['insp-EQ-000102'].level, 'immediate');
  assert.equal(by['insp-EQ-000102'].owner, 'coach-asst');
  assert.equal(by['insp-EQ-000113'].level, 'dueSoon');
  assert.equal(by['maint-EQ-000140'].level, 'informational');
  assert.ok(ps.some((p) => p.id.startsWith('overdue-EQ-000130') && p.level === 'immediate'));
  assert.equal(by['meet-lineup-c1-girls'].level, 'dueSoon');
  assert.equal(by['meet-trip-c1'].level, 'recommended');
  assert.equal(by['meet-date-c3'].level, 'verification');
  assert.ok(!ps.some((p) => p.id.includes('c2')), 'meets beyond 30 days are not prioritised');
  assert.ok(ps.every((p) => p.rule.length > 10));
  const order = ps.map((p) => home.LEVELS.indexOf(p.level));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
});

test('trip priorities: authorization, conditions, seats, exceptions and reconciliation', () => {
  let t = tv.newTrip(
    { key: 'c1', competitionId: 'c1', name: 'Opener', date: '2027-07-20' },
    [{ id: 'avery', name: 'Avery' }],
    [{ id: 'coach-head', name: 'Head Coach' }],
    H,
  );
  t = tv.setTraveler(t, 'avery', { selection: 'selected' }, H);
  t = tv.addVehicle(t, { label: 'Car', type: 'family', seats: 1, unavailableSeats: 0 }, H);
  t = tv.addDisruption(t, { category: 'Delay', description: 'Late', owner: 'HC' }, H);
  const ps = home.opsPriorities(input({ trips: [t] }), home.sampleHome());
  const by = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(by[`trip-auth-${t.id}`].level, 'dueSoon');
  assert.equal(by[`trip-auth-${t.id}`].owner, 'coach-head');
  assert.equal(by[`trip-seats-${t.id}`].level, 'dueSoon');
  assert.equal(by[`trip-exc-${t.id}`].level, 'immediate');
  assert.ok(!by['meet-trip-c1']);
  const past = home.opsPriorities(input({ trips: [{ ...t, date: '2027-07-01' }] }), home.sampleHome());
  assert.ok(past.some((p) => p.id === `trip-recon-${t.id}` && p.level === 'recommended'));
});

test('acknowledgment is per coach and changes no record or priority', () => {
  const h0 = home.sampleHome();
  const before = home.opsPriorities(input(), h0);
  const h1 = home.acknowledge(h0, 'coach-asst', before[0].id, true);
  assert.deepEqual(h1.acks['coach-asst'], [before[0].id]);
  assert.equal(h1.acks['coach-head'], undefined);
  assert.deepEqual(home.opsPriorities(input(), h1), before);
  assert.deepEqual(home.acknowledge(h1, 'coach-asst', before[0].id, false).acks['coach-asst'], []);
});

test('only the head coach assigns; only the assignee accepts; ownership moves priorities', () => {
  const h = home.sampleHome();
  assert.throws(() => home.assign(h, 'travel', 'coach-asst', 'assistant', A), /head coach/);
  const h1 = home.assign(h, 'travel', 'coach-asst', 'head', H);
  assert.equal(h1.assignments.find((a) => a.area === 'travel').status, 'assigned');
  assert.throws(() => home.accept(h1, 'travel', H), /assigned coach/);
  const h2 = home.accept(h1, 'travel', A);
  assert.equal(h2.assignments.find((a) => a.area === 'travel').status, 'accepted');
  const ps = home.opsPriorities(input(), h2);
  assert.equal(ps.find((p) => p.id === 'meet-trip-c1').owner, 'coach-asst');
});

test('calendar and briefs come from the same records', () => {
  const x = input();
  const cal = home.operationsCalendar(x);
  assert.ok(cal.some((c) => c.kind === 'meet' && c.date === '2027-07-20'));
  assert.ok(cal.some((c) => c.kind === 'reservation' && c.date === '2027-07-15'));
  assert.ok(cal.some((c) => c.kind === 'return' && c.date === '2027-07-24'));
  assert.ok(!cal.some((c) => c.date < TODAY));
  assert.deepEqual(
    cal.map((c) => c.date),
    [...cal.map((c) => c.date)].sort(),
  );
  const ps = home.opsPriorities(x, home.sampleHome());
  const daily = home.brief(ps, TODAY, 'daily');
  const weekly = home.brief(ps, TODAY, 'weekly');
  assert.ok(daily.every((p) => ps.includes(p)));
  assert.ok(daily.every((p) => weekly.includes(p)));
  assert.ok(weekly.some((p) => p.id === 'meet-lineup-c1-girls'));
  assert.ok(!daily.some((p) => p.id === 'meet-lineup-c1-girls'));
  assert.ok(!weekly.some((p) => p.level === 'informational'));
});

test('preseason checklist records who ticked an item and can be unticked', () => {
  let h = home.tick(home.sampleHome(), home.PRESEASON[0], true, A);
  assert.equal(h.checklist[home.PRESEASON[0]].by, 'coach-asst');
  h = home.tick(h, home.PRESEASON[0], false, A);
  assert.equal(h.checklist[home.PRESEASON[0]], undefined);
});
