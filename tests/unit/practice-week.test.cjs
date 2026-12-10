'use strict';
// EEF-008.3 gate: practices and weekly plans follow the shared lifecycle; group prescriptions,
// structure distance, week summary and mileage reconciliation.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const lc = require('../../lib/planning/lifecycle.ts');
const p = require('../../lib/planning/practice.ts');
const wk = require('../../lib/planning/week.ts');
const seed = require('../../lib/planning/seed.ts');
const { MemoryPlanningRepository, ImmutableVersionError } = require('../../lib/planning/repository.ts');

const head = { id: 'c1', name: 'Head Coach', role: 'head' };
const assistant = { id: 'c2', name: 'Assistant Coach', role: 'assistant' };
const T = '2027-07-12T12:00:00Z';
const samples = () => seed.sampleVersions();
const sample = (id) => samples().find((v) => v.recordId === id);
const tuesday = () => JSON.parse(JSON.stringify(sample(seed.SAMPLE_IDS.thresholdPractice).content));
const week = () => JSON.parse(JSON.stringify(sample(seed.SAMPLE_IDS.week).content));
const prim = (t) => t.components.find((c) => c.kind === 'primary');
const codes = (issues) => issues.map((i) => `${i.level}:${i.code}`);

test('every sample record is valid for its kind (no errors)', () => {
  for (const v of samples()) {
    const errors = lc.rulesFor(v.kind, v.content).filter((i) => i.level === 'error');
    assert.deepEqual(errors, [], `${v.recordId}`);
  }
});

test('practice structure distance: running components plus the workout’s work and distance recovery', () => {
  // ½ mi (805) + 5 × 1000 (time recovery, no distance) + 400 strides + 2 mi (3219); strength/recovery excluded
  assert.equal(p.structureMeters(tuesday()), 805 + 5000 + 400 + 3219);
  const t = tuesday();
  prim(t).workout.copy.body.rep = { seconds: 255 }; // time-only reps: distance unknown
  assert.equal(p.structureMeters(t), null);
});

test('pace slots: one rep pace for repeats, one per progression stage', () => {
  assert.deepEqual(p.paceSlots(prim(tuesday()).workout.copy), ['Rep pace']);
  const thu = sample(seed.SAMPLE_IDS.progressionPractice).content;
  assert.deepEqual(p.paceSlots(p.primaryOf(thu).workout.copy), ['Stage 1', 'Stage 2', 'Stage 3']);
});

test('practice rules: primary workout required, one primary, a group, totals and paces', () => {
  const t = tuesday();
  assert.deepEqual(codes(p.validatePractice(t)), []);
  const noWorkout = {
    ...t,
    components: t.components.map((c) => (c.kind === 'primary' ? { ...c, workout: undefined } : c)),
  };
  assert.ok(codes(p.validatePractice(noWorkout)).includes('error:primary.workout'));
  const two = { ...t, components: [...t.components, { ...prim(t), id: 'x' }] };
  assert.ok(codes(p.validatePractice(two)).includes('error:primary.multiple'));
  const none = { ...t, groups: t.groups.map((g) => ({ ...g, included: false })) };
  assert.ok(codes(p.validatePractice(none)).includes('error:groups.none'));
  const low = { ...t, groups: t.groups.map((g, i) => (i === 0 ? { ...g, totalMeters: 5000 } : g)) };
  assert.ok(codes(p.validatePractice(low)).includes('warning:group.belowStructure'));
  const noPace = { ...t, groups: t.groups.map((g, i) => (i === 0 ? { ...g, paces: [null] } : g)) };
  assert.ok(codes(p.validatePractice(noPace)).includes('warning:group.pace'));
  assert.ok(
    codes(p.validatePractice({ ...t, title: ' ', date: '2027-13-40' })).includes('error:date.invalid'),
  );
  // an excluded group is not checked
  const excluded = {
    ...t,
    groups: t.groups.map((g, i) => (i === 0 ? { ...g, included: false, paces: [], totalMeters: null } : g)),
  };
  assert.deepEqual(codes(p.validatePractice(excluded)), []);
});

test('practice lifecycle: drafts are hidden, authorized practices are locked, published shows on its date', async () => {
  const repo = new MemoryPlanningRepository();
  let v = lc.createDraft('px-1', tuesday(), assistant, T, 'practice');
  assert.equal(v.kind, 'practice');
  assert.equal(lc.isVisibleToAthletes(v), false);
  v = lc.submitForReview(lc.validate(v, assistant, T), assistant, T);
  assert.throws(() => lc.authorize(v, assistant, T), { code: 'role.denied' });
  v = lc.authorize(v, head, T);
  await repo.save(v);
  const changed = { ...v, content: { ...v.content, title: 'Changed' } };
  await assert.rejects(() => repo.save(changed), ImmutableVersionError);
  v = lc.publish(lc.schedule(v, v.content.date, head, T), head, T);
  await repo.save(v);
  assert.equal((await repo.publishedOn('2027-07-13', 'practice')).length, 1);
  assert.equal((await repo.publishedOn('2027-07-13', 'workout')).length, 0);
  // a published v2 replaces v1 on Home; v1 stays unchanged in history
  const v2 = lc.publish(
    lc.schedule(
      lc.authorize(lc.submitForReview(lc.validate(lc.revise(v, 2, head, T), head, T), head, T), head, T),
      '2027-07-13',
      head,
      T,
    ),
    head,
    T,
  );
  await repo.save(v2);
  const shown = await repo.publishedOn('2027-07-13', 'practice');
  assert.deepEqual(
    shown.map((x) => x.version),
    [2],
  );
  assert.equal((await repo.versions('px-1'))[0].state, 'published');
});

test('a practice keeps its own copy of the workout: revising the workout does not change it', () => {
  const t = tuesday();
  const v = lc.createDraft('px-1', t, head, T, 'practice');
  prim(t).workout.copy.body.reps = 8; // the source object changes later
  assert.equal(prim(v.content).workout.copy.body.reps, 5);
  assert.ok(Object.isFrozen(prim(v.content).workout.copy.body));
});

test('a record cannot change kind on save', async () => {
  const repo = new MemoryPlanningRepository();
  const v = lc.createDraft('same', tuesday(), head, T, 'practice');
  await repo.save(v);
  await assert.rejects(() => repo.save({ ...v, kind: 'week' }), ImmutableVersionError);
});

test('week dates: Monday start, seven days, Monday of any date', () => {
  assert.equal(wk.isMonday('2027-07-12'), true);
  assert.equal(wk.isMonday('2027-07-13'), false);
  assert.deepEqual(wk.weekDates('2027-07-12'), [
    '2027-07-12',
    '2027-07-13',
    '2027-07-14',
    '2027-07-15',
    '2027-07-16',
    '2027-07-17',
    '2027-07-18',
  ]);
  assert.equal(wk.mondayOf('2027-07-18'), '2027-07-12');
  assert.equal(wk.mondayOf('2027-07-12'), '2027-07-12');
  assert.equal(wk.addDays('2027-12-29', 7), '2028-01-05');
});

test('week summary for Girls G3: 34 mi (locked 06.14 week), 2 quality, 2 strength, long run 8 mi on Saturday, 6 running days', () => {
  const s = wk.weekSummary(week(), 'Girls G3');
  assert.equal(s.totalMiles, 34);
  assert.equal(s.qualitySessions, 2);
  assert.equal(s.strengthSessions, 2);
  assert.deepEqual(s.longRun, { day: 5, miles: 8 });
  assert.equal(Math.round(s.longRunShare * 1000) / 10, 23.5);
  assert.equal(s.runningDays, 6);
});

test('week rules: Monday start, focus, rest-day miles, missing miles, quality day without a practice', () => {
  const w = week();
  assert.deepEqual(codes(wk.validateWeek(w)), []);
  const unlinked = { ...w, days: w.days.map((d, i) => (i === 3 ? { ...d, practiceId: null } : d)) };
  assert.deepEqual(codes(wk.validateWeek(unlinked)), ['warning:day.practice']);
  assert.ok(codes(wk.validateWeek({ ...w, weekStart: '2027-07-13' })).includes('error:week.start'));
  const days = w.days.map((d, i) => (i === 0 ? { ...d, focus: '' } : d));
  assert.ok(codes(wk.validateWeek({ ...w, days })).includes('error:day.focus'));
  const mileage = { ...w.mileage, 'Girls G1': [3, 6, 3, 4, 2, 5, 4] };
  assert.ok(codes(wk.validateWeek({ ...w, mileage })).includes('warning:rest.miles'));
  const missing = { ...w.mileage, 'Boys G4': [8, 9, null, 10, 7, 13, null] };
  assert.ok(codes(wk.validateWeek({ ...w, mileage: missing })).includes('warning:miles.missing'));
  const neg = { ...w.mileage, 'Boys G4': [-1, 9, 8, 10, 7, 13, null] };
  assert.ok(codes(wk.validateWeek({ ...w, mileage: neg })).includes('error:miles.invalid'));
});

test('week reconciles each group’s day miles with the linked practice', () => {
  const w = week();
  const practices = new Map([
    [seed.SAMPLE_IDS.thresholdPractice, tuesday()],
    [seed.SAMPLE_IDS.progressionPractice, sample(seed.SAMPLE_IDS.progressionPractice).content],
  ]);
  assert.deepEqual(codes(wk.validateWeek(w, practices)), []);
  const mileage = { ...w.mileage, 'Girls G3': [5, 7, 5, 6, 4, 8, null] }; // practice prescribes 6 mi
  const out = wk.validateWeek({ ...w, mileage }, practices);
  assert.ok(codes(out).includes('warning:miles.reconcile'));
  assert.match(
    out.find((i) => i.code === 'miles.reconcile').message,
    /Girls G3 Tuesday: 7 mi planned, the practice prescribes 6.0 mi/,
  );
  const wrongDay = {
    ...w,
    days: w.days.map((d, i) => (i === 2 ? { ...d, practiceId: seed.SAMPLE_IDS.thresholdPractice } : d)),
  };
  assert.ok(codes(wk.validateWeek(wrongDay, practices)).includes('error:day.practiceDate'));
  const gone = { ...w, days: w.days.map((d, i) => (i === 1 ? { ...d, practiceId: 'px-missing' } : d)) };
  assert.ok(codes(wk.validateWeek(gone, practices)).includes('error:day.practiceMissing'));
});

test('validate uses the screen’s issues when given (a week checked with its practices)', () => {
  const v = lc.createDraft('wk-1', week(), head, T, 'week');
  const blocking = [{ level: 'error', code: 'day.practiceDate', message: 'x', path: 'days.2' }];
  assert.throws(() => lc.validate(v, head, T, undefined, blocking), { code: 'validation.failed' });
  assert.equal(lc.validate(v, head, T).state, 'validated');
});

test('ensureSamples adds missing samples only and leaves existing records alone', async () => {
  const repo = new MemoryPlanningRepository();
  const mine = lc.createDraft(
    'rx-threshold',
    { ...sample('rx-threshold').content, title: 'My edit' },
    head,
    T,
  );
  await repo.save(mine);
  await seed.ensureSamples(repo);
  assert.equal((await repo.versions('rx-threshold'))[0].content.title, 'My edit');
  assert.equal((await repo.latest()).length, samples().length);
  await seed.ensureSamples(repo);
  assert.equal((await repo.latest()).length, samples().length);
});
