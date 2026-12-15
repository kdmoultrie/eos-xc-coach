'use strict';
// EEF-009.1 gate: practice execution (UX-006, CTP-006). Original 5 / effective 4 / actual 4 gives 80% and
// 100%; missing is never zero; completed efforts are never rewritten; corrections keep history;
// attendance bulk entry keeps recorded statuses; timers rebuild from timestamps and flag gaps.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('../../lib/execution/session.ts');
const ef = require('../../lib/execution/efforts.ts');
const tm = require('../../lib/execution/timer.ts');
const { MemoryExecutionRepository, ClosedSessionError } = require('../../lib/execution/repository.ts');
const seed = require('../../lib/planning/seed.ts');
const pr = require('../../lib/planning/programming.ts');
const { repository } = require('../../lib/repository.ts');

const T = '2027-07-13T15:30:00Z';
const [head, asst] = seed.SAMPLE_COACHES;
const tuesday = () => seed.sampleVersions().find((v) => v.recordId === seed.SAMPLE_IDS.thresholdPractice);
const roster = () => repository.list().map((a) => ({ athleteId: a.id, group: a.group }));
const idOf = (name) => repository.list().find((a) => a.name === name).id;
const avery = () => idOf('Avery Carter');
const open = () => ex.openSession('ps-1', tuesday(), roster(), T);
const present = (s, id = avery()) => ex.setAttendance(s, id, 'present', asst, T);
const rep = (seconds, rpe) => ({ status: 'completed', seconds, rpe, source: 'coachEntry' });

test('flattening: 5 × 1000 has five efforts, 90 s after each but the last (no final rest)', () => {
  const list = ef.plannedEfforts({
    type: 'interval',
    reps: 5,
    rep: { meters: 1000, seconds: 255 },
    recovery: { kind: 'time', seconds: 90 },
  });
  assert.equal(list.length, 5);
  assert.deepEqual(
    list.map((e) => e.recoveryAfter.kind),
    ['time', 'time', 'time', 'time', 'none'],
  );
  assert.deepEqual(ef.effortTotals(list), {
    efforts: 5,
    meters: 5000,
    workSeconds: 1275,
    recoverySeconds: 360,
  });
  const ms = ef.plannedEfforts({
    type: 'multiSet',
    sets: 2,
    reps: 4,
    rep: { meters: 200 },
    recovery: { kind: 'time', seconds: 60 },
    setRecovery: { kind: 'time', seconds: 240 },
  });
  assert.equal(ms.length, 8);
  assert.deepEqual(ms[3].recoveryAfter, { kind: 'time', seconds: 240 });
  assert.equal(ms[7].recoveryAfter.kind, 'none');
  const dist = ef.effortTotals(
    ef.plannedEfforts({
      type: 'interval',
      reps: 3,
      rep: { meters: 400 },
      recovery: { kind: 'distance', meters: 200 },
    }),
  );
  assert.equal(dist.recoverySeconds, null); // unknown stays unknown
});

test('a session opens only from a published practice, with the included groups’ athletes unrecorded', () => {
  const s = open();
  assert.equal(s.roster.length, 48);
  assert.equal(ex.attendanceCounts(s).unrecorded, 48);
  assert.equal(ex.originalEfforts(s).length, 5);
  assert.throws(() => ex.openSession('x', { ...tuesday(), state: 'authorized' }, roster(), T), {
    code: 'practice.unpublished',
  });
  assert.ok(Object.isFrozen(s.practice));
});

test('attendance: six statuses, bulk “mark unrecorded present” keeps recorded ones, history kept', () => {
  let s = open();
  const g3 = s.roster.filter((r) => r.group === 'Girls G3').map((r) => r.athleteId);
  s = ex.setAttendance(s, g3[1], 'late', asst, T);
  s = ex.setAttendance(s, g3[2], 'absent', asst, T);
  s = ex.setAttendance(s, g3[3], 'excused', asst, T, 'Family');
  s = ex.markUnrecordedPresent(s, g3, asst, T);
  const c = ex.attendanceCounts(s, g3);
  assert.deepEqual(
    [c.present, c.late, c.absent, c.excused, c.unrecorded, c.attending, c.notAttending],
    [4, 1, 1, 1, 0, 5, 2],
  );
  s = ex.setAttendance(s, g3[2], 'present', asst, T);
  assert.equal(s.attendance[g3[2]].history[0].status, 'absent');
});

test('results need attendance; RPE 1–10; times positive', () => {
  let s = open();
  assert.throws(() => ex.recordEffort(s, avery(), 0, rep(254, 5), asst, T), { code: 'athlete.notAttending' });
  s = present(s);
  assert.throws(() => ex.recordEffort(s, avery(), 0, rep(254, 11), asst, T), { code: 'effort.rpe' });
  assert.throws(() => ex.recordEffort(s, avery(), 0, rep(0, 5), asst, T), { code: 'effort.seconds' });
  assert.throws(() => ex.recordEffort(s, avery(), 5, rep(254, 5), asst, T), { code: 'effort.index' });
  assert.throws(
    () => ex.recordEffort(s, avery(), 0, { status: 'completed', source: 'coachEntry' }, asst, T),
    { code: 'effort.missingTime' },
  );
});

test('CTP-006: original 5, effective 4, actual 4 → 80% original, 100% effective', () => {
  let s = present(open());
  for (const [i, t] of [254, 256].entries()) s = ex.recordEffort(s, avery(), i, rep(t, 5 + i), asst, T);
  s = ex.adjustLive(
    s,
    [avery()],
    {
      id: 'a1',
      scope: 'remaining',
      efforts: ex.ADJUST.remainingCount(2),
      reason: 'Reduce to four reps',
      appliedTo: 'Avery Carter',
    },
    asst,
    T,
    pr.adjustmentPolicy,
  );
  for (const [i, t] of [
    [2, 255],
    [3, 258],
  ])
    s = ex.recordEffort(s, avery(), i, rep(t, 7), asst, T);
  const c = ex.athleteCompletion(s, avery());
  assert.deepEqual(
    [c.originalCount, c.effectiveCount, c.completed, c.missing, c.original, c.effective],
    [5, 4, 4, 0, 80, 100],
  );
  assert.equal(ex.effectiveEfforts(s, avery())[3].recoveryAfter.kind, 'none');
});

test('a live adjustment never rewrites completed efforts; it starts at the next effort', () => {
  let s = present(open());
  s = ex.recordEffort(s, avery(), 0, rep(254, 5), asst, T);
  s = ex.recordEffort(s, avery(), 1, rep(256, 6), asst, T);
  s = ex.adjustLive(
    s,
    [avery()],
    {
      id: 'a1',
      scope: 'remaining',
      efforts: ex.ADJUST.remainingRecovery(120),
      reason: 'Extra recovery',
      appliedTo: 'Avery Carter',
    },
    asst,
    T,
    pr.adjustmentPolicy,
  );
  const plan = ex.effectiveEfforts(s, avery());
  assert.equal(s.executions[avery()].adjustments[0].fromIndex, 2);
  assert.deepEqual(
    plan.map((e) => (e.recoveryAfter.kind === 'time' ? e.recoveryAfter.seconds : 0)),
    [90, 90, 120, 120, 0],
  );
  assert.equal(s.executions[avery()].results.length, 2);
  // the original plan is untouched
  assert.deepEqual(
    ex.originalEfforts(s).map((e) => (e.recoveryAfter.kind === 'time' ? e.recoveryAfter.seconds : 0)),
    [90, 90, 90, 90, 0],
  );
});

test('next recovery only changes one recovery', () => {
  let s = present(open());
  s = ex.recordEffort(s, avery(), 0, rep(254, 5), asst, T);
  s = ex.adjustLive(
    s,
    [avery()],
    {
      id: 'a1',
      scope: 'nextRecovery',
      efforts: ex.ADJUST.nextRecovery(120),
      reason: 'Needs more recovery',
      appliedTo: 'Avery Carter',
    },
    asst,
    T,
    pr.adjustmentPolicy,
  );
  assert.deepEqual(
    ex
      .effectiveEfforts(s, avery())
      .map((e) => (e.recoveryAfter.kind === 'time' ? e.recoveryAfter.seconds : 0)),
    [90, 120, 90, 90, 0],
  );
});

test('live adjustments follow the 008.5 role rule and need a reason', () => {
  let s = open();
  const boy = s.roster.find((r) => r.group === 'Boys G1').athleteId;
  s = ex.setAttendance(s, boy, 'present', head, T);
  const adj = {
    id: 'a',
    scope: 'remaining',
    efforts: ex.ADJUST.remainingCount(3),
    reason: 'Shorter session',
    appliedTo: 'Boys G1',
  };
  assert.throws(() => ex.adjustLive(s, [boy], adj, asst, T, pr.adjustmentPolicy), { code: 'role.denied' });
  assert.ok(ex.adjustLive(s, [boy], adj, head, T, pr.adjustmentPolicy));
  assert.throws(() => ex.adjustLive(s, [boy], { ...adj, reason: ' ' }, head, T, pr.adjustmentPolicy), {
    code: 'adjust.reason',
  });
});

test('corrections keep history; group entry skips athletes without a time (missing is not zero)', () => {
  let s = open();
  const g3 = s.roster.filter((r) => r.group === 'Girls G3').map((r) => r.athleteId);
  s = ex.markUnrecordedPresent(s, g3, asst, T);
  s = ex.recordGroupEffort(
    s,
    0,
    [
      { athleteId: g3[0], values: rep(254) },
      { athleteId: g3[1], values: rep(259) },
    ],
    asst,
    T,
  );
  s = ex.recordEffort(s, g3[0], 0, { ...rep(252), source: 'manualStopwatch' }, head, T);
  const r = s.executions[g3[0]].results[0];
  assert.equal(r.seconds, 252);
  assert.equal(r.corrections[0].seconds, 254);
  assert.equal(r.corrections[0].by, asst.id);
  assert.equal(s.executions[g3[2]], undefined);
  assert.equal(ex.athleteCompletion(s, g3[2]).completed, 0);
  assert.equal(ex.athleteCompletion(s, g3[2]).missing, 5);
  // a not-completed rep is different from a missing one
  s = ex.recordEffort(s, g3[1], 1, { status: 'notCompleted', source: 'coachEntry' }, asst, T);
  const c = ex.athleteCompletion(s, g3[1]);
  assert.deepEqual([c.completed, c.notCompleted, c.missing], [1, 1, 3]);
});

test('reconciliation counts records per domain for attending athletes; closeout carries missing forward', async () => {
  let s = open();
  const g3 = s.roster.filter((r) => r.group === 'Girls G3').map((r) => r.athleteId);
  const others = s.roster.filter((r) => r.group !== 'Girls G3').map((r) => r.athleteId);
  s = ex.markUnrecordedPresent(s, g3, asst, T);
  s = ex.markUnrecordedPresent(s, others, head, T);
  s = ex.setAttendance(s, others[0], 'absent', head, T);
  for (let i = 0; i < 5; i++) s = ex.recordEffort(s, g3[0], i, rep(255), asst, T);
  const strength = s.practice.components.find((c) => c.kind === 'strength').id;
  s = ex.recordSupplemental(s, g3[0], strength, { status: 'completed', minutes: 30 }, asst, T);
  const r = ex.reconcile(s);
  assert.equal(r.scheduled, 48);
  assert.equal(r.attending, 47);
  assert.deepEqual([r.domains.running.recorded, r.domains.running.expected], [1, 47]);
  assert.deepEqual(
    [r.domains.strength.recorded, r.domains.plyometrics.recorded, r.domains.recovery.recorded],
    [1, 0, 0],
  );
  assert.equal(r.reconciled, 0);
  assert.equal(r.pending, 47);
  const closed = ex.closeSession(s, head, T);
  assert.equal(closed.status, 'closed');
  assert.ok(closed.carriedForward.includes('46 missing running records'));
  assert.throws(() => ex.recordEffort(closed, g3[1], 0, rep(255), asst, T), { code: 'session.closed' });
  // completing a component never fabricates other athletes' results
  assert.equal(ex.athleteCompletion(closed, g3[1]).completed, 0);
  const repo = new MemoryExecutionRepository();
  await repo.save(s);
  await repo.save(closed);
  await assert.rejects(() => repo.save(s), ClosedSessionError);
  assert.equal((await repo.forDate('2027-07-13')).length, 1);
});

test('supplemental entry only for strength, plyometrics and recovery; amounts not negative', () => {
  let s = present(open());
  const primary = s.practice.components.find((c) => c.kind === 'primary').id;
  const plyo = s.practice.components.find((c) => c.kind === 'plyometrics').id;
  assert.throws(() => ex.recordSupplemental(s, avery(), primary, { status: 'completed' }, asst, T), {
    code: 'supplemental.component',
  });
  assert.throws(() => ex.recordSupplemental(s, avery(), plyo, { status: 'partial', events: -1 }, asst, T), {
    code: 'supplemental.amount',
  });
  s = ex.recordSupplemental(
    s,
    avery(),
    plyo,
    { status: 'partial', events: 40, note: 'Stopped early' },
    asst,
    T,
  );
  assert.equal(s.supplemental[avery()][plyo].events, 40);
});

test('timers rebuild from timestamps, keep independent contexts, flag gaps and keep corrections', () => {
  let rep1 = tm.newTimer('t1', 'repetition', 'Girls G3');
  rep1 = tm.start(rep1, 1_000);
  assert.equal(tm.elapsed(rep1, 255_000), 254_000);
  rep1 = tm.pause(rep1, 61_000);
  assert.equal(tm.elapsed(rep1, 999_999), 60_000);
  rep1 = tm.start(rep1, 100_000);
  assert.equal(tm.elapsed(rep1, 110_000), 70_000);
  // a 40 s gap (phone locked) is flagged, and a split right after it is marked
  rep1 = tm.heartbeat(rep1, 112_000);
  rep1 = tm.split(rep1, 152_000, undefined, 'finish 1');
  assert.equal(rep1.gaps.length, 1);
  assert.equal(rep1.splits[0].afterGap, true);
  assert.equal(rep1.splits[0].ms, 112_000);
  rep1 = tm.split(rep1, 154_400);
  rep1 = tm.assign(rep1, 1, 'athlete-x');
  assert.equal(rep1.splits[1].athleteId, 'athlete-x');
  rep1 = tm.correct(rep1, 1, 114_000, head.id, 160_000);
  assert.deepEqual(
    [rep1.splits[1].ms, rep1.corrections[0].from, rep1.corrections[0].to],
    [114_000, 114_400, 114_000],
  );
  // recovery countdown
  let rec = tm.start(tm.newTimer('r1', 'recovery', 'Girls G3', 90_000), 0);
  assert.equal(tm.remaining(rec, 30_000), 60_000);
  assert.equal(tm.formatMs(tm.remaining(rec, 95_000)), '−0:05.0');
  // another group's timer is independent
  const other = tm.start(tm.newTimer('t2', 'repetition', 'Boys G4'), 50_000);
  assert.equal(tm.elapsed(other, 60_000), 10_000);
  // timers survive a save/load round trip (plain data)
  const back = JSON.parse(JSON.stringify(rec));
  assert.equal(tm.elapsed(back, 30_000), 30_000);
});

test('009.3 preview: 2 of 5 × 1000 done, keep 1 more → 3000 m, −40%; preview changes nothing', () => {
  let s = present(open());
  s = ex.recordEffort(s, avery(), 0, rep(254, 5), asst, T);
  s = ex.recordEffort(s, avery(), 1, rep(256, 6), asst, T);
  const fn = (cur, from) => ex.ADJUST.remainingRecovery(180)(ex.ADJUST.remainingCount(1)(cur, from), 0);
  const p = ex.previewAdjustment(s, avery(), fn);
  assert.equal(p.completedMeters, 2000);
  assert.equal(p.remainingEfforts, 1);
  assert.equal(p.originalMeters, 5000);
  assert.equal(p.revisedMeters, 3000);
  assert.equal(p.volumeChange, -40);
  assert.equal(p.proposed[0].recoveryAfter.kind, 'none');
  assert.equal(ex.effectiveEfforts(s, avery()).length, 5);
  const q = ex.previewAdjustment(s, avery(), ex.ADJUST.nextRecovery(120));
  assert.equal(q.volumeChange, 0);
  assert.deepEqual(q.proposed[0].recoveryAfter, { kind: 'time', seconds: 120 });
});

test('009.3 the recovery method is kept on the adjustment; finish-order times keep tenths', () => {
  let s = present(open());
  s = ex.adjustLive(
    s,
    [avery()],
    {
      id: 'a2',
      scope: 'nextRecovery',
      efforts: ex.ADJUST.nextRecovery(120),
      reason: 'Needs more recovery',
      appliedTo: 'Avery Carter',
      recoveryMethod: 'walking',
    },
    asst,
    T,
    pr.adjustmentPolicy,
  );
  assert.equal(s.executions[avery()].adjustments[0].recoveryMethod, 'walking');
  s = ex.recordEffort(s, avery(), 0, { status: 'completed', seconds: 214.3, source: 'finishOrder' }, asst, T);
  assert.equal(s.executions[avery()].results[0].seconds, 214.3);
  assert.equal(s.executions[avery()].results[0].source, 'finishOrder');
});

test('009.3 saved times show tenths only when they have them', () => {
  assert.equal(tm.formatSeconds(214.3), '3:34.3');
  assert.equal(tm.formatSeconds(254), '4:14');
  assert.equal(tm.formatSeconds(59.96), '1:00');
});
