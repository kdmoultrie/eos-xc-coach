'use strict';
// EEF-008.1 release gate (CTP-008): L1 dosage, version and authorization tests.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const w = require('../../lib/planning/workout.ts');
const lc = require('../../lib/planning/lifecycle.ts');
const { MemoryPlanningRepository, ImmutableVersionError } = require('../../lib/planning/repository.ts');
const { clock } = require('../../lib/domain/metrics.ts');

const head = { id: 'c1', name: 'Head Coach', role: 'head' };
const assistant = { id: 'c2', name: 'Assistant Coach', role: 'assistant' };
const T = '2027-07-13T12:00:00Z';
const fiveByK = (seconds) => ({
  type: 'interval',
  reps: 5,
  rep: { meters: 1000, seconds: 255 },
  recovery: { kind: 'time', seconds },
});
const workout = (body, title = 'Threshold 5 × 1000') => ({
  title,
  header: { warmUp: '½ mile + mobility', coolDown: '2 miles' },
  body,
});

// ---------- L1 dosage ----------

test('interval: CTP-006 fixture 5×1000 at 255 s, 90 s between → 5000 m, 1275 s work, 360 s recovery, 27:15', () => {
  const d = w.workoutDosage(fiveByK(90));
  assert.deepEqual(
    {
      m: d.workMeters,
      work: d.workSeconds,
      rec: d.recoverySeconds,
      total: d.totalSeconds,
      efforts: d.efforts,
    },
    { m: 5000, work: 1275, rec: 360, total: 1635, efforts: 5 },
  );
  assert.equal(clock(d.totalSeconds), '27:15');
  for (const [s, t] of [
    [60, '25:15'],
    [120, '29:15'],
    [180, '33:15'],
  ])
    assert.equal(clock(w.workoutDosage(fiveByK(s)).totalSeconds), t);
});

test('continuous: any two of distance, duration and pace give the third', () => {
  assert.deepEqual(w.resolveRun({ meters: 8000, seconds: 2400 }), { meters: 8000, seconds: 2400, pace: 300 });
  assert.deepEqual(w.resolveRun({ meters: 8000, pace: 300 }), { meters: 8000, pace: 300, seconds: 2400 });
  assert.deepEqual(w.resolveRun({ seconds: 2400, pace: 300 }), { seconds: 2400, pace: 300, meters: 8000 });
  const d = w.workoutDosage({ type: 'continuous', run: { meters: 8000, pace: 300 } });
  assert.equal(d.totalSeconds, 2400);
  assert.equal(w.formatPace(300), '5:00/km');
  assert.equal(w.formatPace(300, 'mi'), '8:03/mi');
});

test('continuous with only a distance: time stays unknown, not 0', () => {
  const d = w.workoutDosage({ type: 'continuous', run: { meters: 8000 } });
  assert.equal(d.workMeters, 8000);
  assert.equal(d.workSeconds, null);
  assert.equal(d.totalSeconds, null);
});

test('multi-set: 2 × (4 × 400 at 80 s, 60 s) with 180 s between sets', () => {
  const d = w.workoutDosage({
    type: 'multiSet',
    sets: 2,
    reps: 4,
    rep: { meters: 400, seconds: 80 },
    recovery: { kind: 'time', seconds: 60 },
    setRecovery: { kind: 'time', seconds: 180 },
  });
  // per set: 320 s work + 3 × 60 s; two sets + one set break of 180 s
  assert.equal(d.workMeters, 3200);
  assert.equal(d.workSeconds, 640);
  assert.equal(d.recoverySeconds, 2 * 180 + 180);
  assert.equal(d.totalSeconds, 640 + 540);
  assert.equal(d.efforts, 8);
});

test('broken: 1600 m as 4 × 400 at 75 s with 15 s breaks', () => {
  const parts = Array.from({ length: 4 }, () => ({ meters: 400, seconds: 75 }));
  const d = w.workoutDosage({ type: 'broken', parts, recovery: { kind: 'time', seconds: 15 } });
  assert.deepEqual([d.workMeters, d.workSeconds, d.recoverySeconds, d.totalSeconds], [1600, 300, 45, 345]);
});

test('progression: stages run back to back with no recovery', () => {
  const d = w.workoutDosage({
    type: 'progression',
    stages: [
      { meters: 3000, pace: 330 },
      { meters: 2000, pace: 310 },
      { meters: 1000, pace: 290 },
    ],
  });
  assert.equal(d.workMeters, 6000);
  assert.equal(d.recoverySeconds, 0);
  assert.equal(d.totalSeconds, 990 + 620 + 290);
});

test('mixed: blocks with recovery between, none after the last', () => {
  const d = w.workoutDosage({
    type: 'mixed',
    blocks: [
      {
        body: { type: 'continuous', run: { seconds: 1200, pace: 300 } },
        after: { kind: 'time', seconds: 120 },
      },
      { body: fiveByK(90), after: { kind: 'time', seconds: 999 } },
    ],
  });
  assert.equal(d.workSeconds, 1200 + 1275);
  assert.equal(d.recoverySeconds, 120 + 360);
  assert.equal(d.workMeters, 4000 + 5000);
});

test('distance recovery without a duration: recovery distance counted, total time unknown', () => {
  const d = w.workoutDosage({
    type: 'interval',
    reps: 5,
    rep: { meters: 1000, seconds: 255 },
    recovery: { kind: 'distance', meters: 200 },
  });
  assert.equal(d.recoveryMeters, 800);
  assert.equal(d.recoverySeconds, null);
  assert.equal(d.totalSeconds, null);
  assert.equal(d.workSeconds, 1275);
});

// ---------- Validation rules ----------

const codes = (wk) => w.validateWorkout(wk).map((i) => `${i.level}:${i.code}`);

test('no 1× single rep (Package 06)', () => {
  assert.ok(codes(workout({ ...fiveByK(90), reps: 1 })).includes('error:reps.single'));
  assert.ok(
    codes(
      workout({
        type: 'multiSet',
        sets: 1,
        reps: 4,
        rep: { meters: 400, seconds: 80 },
        recovery: { kind: 'time', seconds: 60 },
        setRecovery: { kind: 'none' },
      }),
    ).includes('error:sets.single'),
  );
});

test('a valid interval workout has no issues', () => {
  assert.deepEqual(w.validateWorkout(workout(fiveByK(90))), []);
});

test('unknown recovery duration is a warning, not an error', () => {
  const issues = w.validateWorkout(
    workout({
      type: 'interval',
      reps: 5,
      rep: { meters: 1000, seconds: 255 },
      recovery: { kind: 'distance', meters: 200 },
    }),
  );
  assert.ok(issues.some((i) => i.level === 'warning' && i.code === 'recovery.durationUnknown'));
  assert.equal(w.hasErrors(issues), false);
});

test('continuous rules: empty, underdetermined and inconsistent', () => {
  assert.ok(codes(workout({ type: 'continuous', run: {} })).includes('error:run.empty'));
  assert.ok(
    codes(workout({ type: 'continuous', run: { meters: 8000 } })).includes('warning:run.underdetermined'),
  );
  assert.ok(
    codes(workout({ type: 'continuous', run: { meters: 8000, seconds: 2400, pace: 280 } })).includes(
      'error:run.inconsistent',
    ),
  );
  assert.deepEqual(
    codes(workout({ type: 'continuous', run: { meters: 8000, seconds: 2400, pace: 300 } })),
    [],
  );
});

test('structure rules: broken, progression and mixed need 2 or more parts; title and strides', () => {
  assert.ok(
    codes(
      workout({ type: 'broken', parts: [{ meters: 400, seconds: 75 }], recovery: { kind: 'none' } }),
    ).includes('error:broken.parts'),
  );
  assert.ok(
    codes(workout({ type: 'progression', stages: [{ meters: 3000, pace: 330 }] })).includes(
      'error:progression.stages',
    ),
  );
  assert.ok(
    codes(workout({ type: 'mixed', blocks: [{ body: fiveByK(90), after: { kind: 'none' } }] })).includes(
      'error:mixed.blocks',
    ),
  );
  assert.ok(codes({ ...workout(fiveByK(90)), title: ' ' }).includes('error:title.empty'));
  assert.ok(
    codes({ ...workout(fiveByK(90)), header: { strides: { count: 0 } } }).includes('error:strides.count'),
  );
  assert.ok(
    codes(
      workout({
        type: 'interval',
        reps: 5,
        rep: { meters: -1000, seconds: 255 },
        recovery: { kind: 'none' },
      }),
    ).includes('error:rep.invalid'),
  );
});

// ---------- Lifecycle and authorization ----------

function toPublished(actorForAuthorize = head) {
  let v = lc.createDraft('p1', workout(fiveByK(90)), assistant, T);
  v = lc.validate(v, assistant, T);
  v = lc.submitForReview(v, assistant, T);
  v = lc.authorize(v, actorForAuthorize, T);
  v = lc.schedule(v, '2027-07-13', head, T);
  return lc.publish(v, head, T);
}

test('draft → validated → in review → authorized → scheduled → published, each step recorded', () => {
  const v = toPublished();
  assert.equal(v.state, 'published');
  assert.deepEqual(
    v.history.map((h) => h.to),
    ['draft', 'validated', 'inReview', 'authorized', 'scheduled', 'published'],
  );
  assert.ok(v.history.every((h) => h.by && h.at));
  assert.match(v.history[3].note, /Review only/);
  assert.equal(lc.isVisibleToAthletes(v), true);
});

test('saving a draft is not publication; only published versions are visible', () => {
  const draft = lc.createDraft('p1', workout(fiveByK(90)), head, T);
  assert.equal(lc.isVisibleToAthletes(draft), false);
});

test('steps cannot be skipped', () => {
  const draft = lc.createDraft('p1', workout(fiveByK(90)), head, T);
  assert.throws(() => lc.authorize(draft, head, T), { code: 'transition.invalid' });
  assert.throws(() => lc.publish(draft, head, T), { code: 'transition.invalid' });
  assert.throws(() => lc.submitForReview(draft, head, T), { code: 'transition.invalid' });
});

test('validation failure keeps the draft and returns every broken rule', () => {
  const bad = lc.createDraft('p1', workout({ ...fiveByK(90), reps: 1 }), head, T);
  assert.throws(
    () => lc.validate(bad, head, T),
    (e) => e.code === 'validation.failed' && e.issues.some((i) => i.code === 'reps.single'),
  );
  assert.equal(bad.state, 'draft');
});

test('authorization (review-only policy): assistants cannot authorize or publish; head coach can', () => {
  let v = lc.submitForReview(
    lc.validate(lc.createDraft('p1', workout(fiveByK(90)), assistant, T), assistant, T),
    assistant,
    T,
  );
  assert.throws(() => lc.authorize(v, assistant, T), { code: 'role.denied' });
  v = lc.authorize(v, head, T);
  v = lc.schedule(v, '2027-07-13', assistant, T);
  assert.throws(() => lc.publish(v, assistant, T), { code: 'role.denied' });
  assert.equal(lc.publish(v, head, T).state, 'published');
});

test('a reviewer can return a version to draft with a note', () => {
  let v = lc.submitForReview(
    lc.validate(lc.createDraft('p1', workout(fiveByK(90)), assistant, T), assistant, T),
    assistant,
    T,
  );
  v = lc.returnToDraft(v, head, T, 'Shorten recovery');
  assert.equal(v.state, 'draft');
  assert.equal(v.history.at(-1).note, 'Shorten recovery');
});

test('schedule needs a real date', () => {
  let v = lc.authorize(
    lc.submitForReview(lc.validate(lc.createDraft('p1', workout(fiveByK(90)), head, T), head, T), head, T),
    head,
    T,
  );
  assert.throws(() => lc.schedule(v, 'next Tuesday', head, T), { code: 'schedule.date' });
});

// ---------- Versions ----------

test('authorized and later versions are immutable objects', () => {
  const v = toPublished();
  assert.ok(Object.isFrozen(v) && Object.isFrozen(v.content) && Object.isFrozen(v.content.body.rep));
  assert.throws(() => {
    v.content.body.reps = 4;
  }, TypeError);
  assert.throws(() => lc.editDraft(v, workout(fiveByK(60)), head, T), { code: 'transition.invalid' });
});

test('revising creates a new draft version and leaves the source unchanged', () => {
  const v1 = toPublished();
  const v2 = lc.revise(v1, 2, head, T);
  assert.equal(v2.version, 2);
  assert.equal(v2.basedOn, 1);
  assert.equal(v2.state, 'draft');
  const edited = lc.editDraft(v2, workout(fiveByK(60)), head, T);
  assert.equal(edited.content.body.recovery.seconds, 60);
  assert.equal(v1.content.body.recovery.seconds, 90);
  assert.equal(v1.state, 'published');
  assert.throws(() => lc.revise(v1, 1, head, T), { code: 'version.order' });
});

test('repository refuses to change a locked version and keeps every version', async () => {
  const repo = new MemoryPlanningRepository();
  const v1 = toPublished();
  await repo.save(v1);
  const tampered = { ...v1, content: workout(fiveByK(60)) };
  await assert.rejects(() => repo.save(tampered), ImmutableVersionError);
  await assert.rejects(() => repo.save({ ...v1, state: 'draft' }), ImmutableVersionError);
  const n = await repo.nextVersion('p1');
  assert.equal(n, 2);
  await repo.save(lc.revise(v1, n, head, T));
  const all = await repo.versions('p1');
  assert.deepEqual(
    all.map((v) => [v.version, v.state]),
    [
      [1, 'published'],
      [2, 'draft'],
    ],
  );
  assert.equal((await repo.latest())[0].version, 2);
  assert.equal((await repo.publishedOn('2027-07-13')).length, 1);
  assert.equal((await repo.publishedOn('2027-07-14')).length, 0);
});

test('plans never copy actuals: a prescription version carries no actual fields', () => {
  const v = toPublished();
  assert.equal(JSON.stringify(v).includes('actual'), false);
});
