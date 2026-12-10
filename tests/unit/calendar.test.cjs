'use strict';
// EEF-008.4 06.14 Programming Calendar: domain rules behind the 18 approved acceptance tests
// (founder, 10 Dec 2026). Browser checks for the same tests are in tooling/calendar-acceptance.cjs.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const cal = require('../../lib/planning/calendar.ts');
const seed = require('../../lib/planning/seed.ts');

const versions = () => seed.sampleVersions();
const content = (id) => JSON.parse(JSON.stringify(versions().find((v) => v.recordId === id).content));
const week = () => content(seed.SAMPLE_IDS.week);
const season = () => content(seed.SAMPLE_IDS.season);
const practices = () =>
  new Map(
    versions()
      .filter((v) => v.kind === 'practice')
      .map((v) => [v.recordId, JSON.parse(JSON.stringify(v.content))]),
  );
const blocks = () =>
  versions()
    .filter((v) => v.kind === 'block')
    .map((v) => v.content);
const days = (w = week(), g = 'Girls G3', p = practices()) =>
  w.days.map((_, i) => cal.dayProgram(w, i, g, p));

test('T2–T6: Week 7 Girls G3 totals match the locked design: 34 mi, 60 min, 100 events, 70 + 4 min, 1 rest day', () => {
  const t = cal.weekTotals(days());
  assert.equal(t.miles, 34);
  assert.equal(t.strengthMinutes, 60);
  assert.deepEqual(t.strengthSessions, [30, 30]);
  assert.equal(t.plyoEvents, 100);
  assert.deepEqual(t.plyoSessions, [50, 50]);
  assert.equal(t.recoveryPrescribed, 70);
  assert.equal(t.recoveryOptional, 4);
  assert.equal(t.restDays, 1);
  assert.equal(t.trainingDays, 6);
});

test('T2: running per day comes from the week plan for the group', () => {
  assert.deepEqual(
    days().map((d) => d.running?.miles ?? null),
    [5, 6, 5, 6, 4, 8, null],
  );
  assert.deepEqual(
    days().map((d) => d.focus),
    [
      'Aerobic development',
      'Threshold development',
      'Aerobic endurance',
      'Aerobic progression',
      'Aerobic restoration',
      'Long run',
      'Rest',
    ],
  );
});

test('T3–T5: strength and plyometrics come from the practices; recovery from practices or the week plan', () => {
  const d = days();
  assert.deepEqual(
    d.map((x) => x.strength?.minutes ?? null),
    [null, 30, null, 30, null, null, null],
  );
  assert.equal(d[1].strength.name, 'Foundational Strength A');
  assert.deepEqual(
    d.map((x) => x.plyometrics?.events ?? null),
    [null, 50, null, 50, null, null, null],
  );
  assert.equal(d[1].plyometrics.name, 'Elastic Foundation A');
  assert.deepEqual(
    d.map((x) => (x.recovery ? x.recovery.minutes + x.recovery.optional : null)),
    [10, 12, 10, 12, 15, 15, null],
  );
  assert.equal(d[4].recovery.optional, 4);
});

test('T6: the rest day has nothing in any domain', () => {
  const sun = days()[6];
  assert.ok(sun.rest);
  assert.equal(sun.running, null);
  assert.equal(sun.strength, null);
  assert.equal(sun.plyometrics, null);
  assert.equal(sun.recovery, null);
});

test('T8: another population recalculates (Boys G4: 55 mi; strength unchanged)', () => {
  const t = cal.weekTotals(days(week(), 'Boys G4'));
  assert.equal(t.miles, 55);
  assert.equal(t.strengthMinutes, 60);
});

test('T9: Tuesday detail lists sessions in practice order with amounts', () => {
  const items = days()[1].items.map((i) => `${i.label}|${i.amount}`);
  assert.deepEqual(items, [
    '½ mile easy + mobility|0.5 mi',
    'Elastic Foundation A|50 events',
    'Threshold development|6 mi',
    '4 × 100 m strides|0.2 mi',
    '2 miles easy|2 mi',
    'Foundational Strength A|30 min',
    'Post-quality restoration|12 min',
  ]);
});

test('T11: plans only — no actual fields anywhere in the calendar output', () => {
  assert.equal(JSON.stringify(days()).toLowerCase().includes('actual'), false);
});

test('T12: publication queue counts days by the week plan state (sample 7 / 0 / 0)', () => {
  assert.deepEqual(cal.publicationQueue([{ state: 'draft' }]), { draft: 7, authorized: 0, published: 0 });
  assert.deepEqual(
    cal.publicationQueue([{ state: 'inReview' }, { state: 'authorized' }, { state: 'published' }]),
    { draft: 7, authorized: 7, published: 7 },
  );
  assert.deepEqual(cal.publicationQueue([]), { draft: 0, authorized: 0, published: 0 });
});

test('T13: moving a day swaps everything planned on the two days and is reflected in totals', () => {
  const w = cal.swapDays(week(), 1, 2);
  assert.equal(w.days[2].focus, 'Threshold development');
  assert.equal(w.mileage['Girls G3'][2], 6);
  assert.equal(w.mileage['Boys G4'][1], 8);
  assert.equal(cal.weekTotals(days(w)).miles, 34);
  // the original is untouched
  assert.equal(week().days[1].focus, 'Threshold development');
});

test('T14: conflict checks are deterministic: none in the sample; each check fires on its case', () => {
  const ss = season();
  const bl = blocks();
  assert.deepEqual(cal.weekConflicts(week(), 'Girls G3', practices(), ss, bl), []);
  const codes = (w, g = 'Girls G3') => cal.weekConflicts(w, g, practices(), ss, bl).map((c) => c.code);
  // back-to-back quality, and the moved practice is now on the wrong date
  const moved = cal.swapDays(week(), 1, 2);
  assert.ok(codes(moved).includes('quality.backToBack'));
  assert.ok(codes(moved).includes('day.practiceDate'));
  // work on a rest day
  const w = week();
  const rest = { ...w, mileage: { ...w.mileage, 'Girls G3': [5, 6, 5, 6, 4, 8, 3] } };
  assert.ok(codes(rest).includes('rest.work'));
  // practice and week miles disagree
  const dis = { ...w, mileage: { ...w.mileage, 'Girls G3': [5, 7, 5, 6, 4, 8, null] } };
  assert.ok(codes(dis).includes('miles.disagree'));
  // outside every phase
  const late = { ...w, weekStart: '2027-11-08' };
  assert.ok(codes(late).includes('outside.phase'));
  // a competition day with hard training
  const meet = {
    ...ss,
    competitions: [...ss.competitions, { id: 'm', name: 'Time trial', date: '2027-07-13', priority: 'C' }],
  };
  assert.ok(
    cal.weekConflicts(w, 'Girls G3', practices(), meet, bl).some((c) => c.code === 'competition.day'),
  );
  // a week no block covers
  const gap = { ...w, weekStart: '2027-08-02', days: w.days.map((d) => ({ ...d, practiceId: null })) };
  assert.ok(codes(gap).includes('outside.block'));
});

test('T15: publication horizon is the current week plus the following weeks up to the horizon', () => {
  assert.deepEqual(cal.horizonWeeks('2027-07-13', 2), ['2027-07-12', '2027-07-19']);
  assert.equal(cal.insideHorizon('2027-07-12', '2027-07-13', 2), true);
  assert.equal(cal.insideHorizon('2027-07-26', '2027-07-13', 2), false);
  assert.equal(cal.insideHorizon('2027-07-05', '2027-07-13', 2), false);
  assert.equal(season().publicationHorizonWeeks, 2);
});
