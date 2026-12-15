'use strict';
// EEF-011-C.3 gate: race day (UX-008-C). Entries come from the lineups and are snapshotted; check-in
// is separate from eligibility; captures are one per athlete per checkpoint and never overwritten;
// corrections keep the original; missing is never estimated; closing needs the checklist.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const rd = require('../../lib/competition/raceday.ts');
const tm = require('../../lib/execution/timer.ts');

const T = '2027-08-28T13:00:00Z';
const meet = { id: 'c1', name: 'Season Opener', date: '2027-08-28' };
const girls = {
  content: {
    competitionId: 'c1',
    competitionName: 'Season Opener',
    division: 'girls',
    varsityLimit: 7,
    notes: '',
    entries: { a1: 'varsity', a2: 'varsity', a3: 'varsity', a4: 'varsity', a5: 'varsity', a6: 'jv' },
  },
  version: 2,
};
const KEY = 'girls-varsity';
const opened = () => rd.openRaceDay(meet, [girls], 'coach-asst', T);
const running = (d, at = 1_000) =>
  rd.setClock(d, KEY, tm.start(d.races[KEY].clock, at), { by: 'coach-asst', at: T });

test('race day opens one race per division and level with entries, snapshotting the lineup', () => {
  const d = opened();
  assert.deepEqual(d.order, ['girls-varsity', 'girls-jv']);
  assert.equal(d.races[KEY].label, 'Girls Varsity 5K');
  assert.deepEqual(d.races[KEY].entered, ['a1', 'a2', 'a3', 'a4', 'a5']);
  assert.equal(d.races[KEY].lineupVersion, 2);
  assert.throws(() => rd.openRaceDay(meet, [], 'coach-asst', T), /build a lineup/);
});

test('check-in: bulk checks in pending only; exceptions stay; history kept', () => {
  let d = rd.setCheckIn(opened(), KEY, 'a5', 'withdrawn', 'coach-asst', T);
  d = rd.checkInAllPending(d, KEY, 'coach-head', T);
  assert.deepEqual(rd.checkInCounts(d.races[KEY]), {
    pending: 0,
    checkedIn: 4,
    withdrawn: 1,
    absent: 0,
    entered: 5,
  });
  d = rd.setCheckIn(d, KEY, 'a5', 'checkedIn', 'coach-head', T);
  assert.equal(d.races[KEY].checkin.a5.history.length, 2);
  assert.throws(() => rd.setCheckIn(d, KEY, 'zz', 'checkedIn', 'coach-head', T), /not entered/);
});

test('capture: needs a started clock, one per checkpoint, refuses withdrawn, keeps source and coach', () => {
  let d = rd.setCheckIn(opened(), KEY, 'a5', 'withdrawn', 'coach-asst', T);
  assert.throws(() => rd.capture(d, KEY, 'a1', 0, 1_000, 'coach-asst'), /Start the race clock/);
  d = running(d, 230_000); // a heartbeat a few seconds before the capture: no gap
  d = rd.capture(d, KEY, 'a1', 238_456, 239_456, 'coach-asst');
  const s = rd.splitOf(d.races[KEY], 'a1', 0);
  assert.deepEqual(
    [s.ms, s.originalMs, s.source, s.review, s.by, s.afterGap],
    [238_460, 238_460, 'manualPhone', 'manual', 'coach-asst', false],
  );
  assert.throws(() => rd.capture(d, KEY, 'a1', 240_000, 241_000, 'coach-asst'), /correct it instead/);
  assert.throws(() => rd.capture(d, KEY, 'a5', 240_000, 241_000, 'coach-asst'), /withdrawn/);
  d = rd.setCheckpoint(d, KEY, 1);
  d = rd.capture(d, KEY, 'a1', 480_000, 481_000, 'coach-asst');
  assert.equal(rd.capturedCount(d.races[KEY], 0), 1);
  assert.equal(rd.capturedCount(d.races[KEY], 1), 1);
  assert.throws(() => rd.setCheckpoint(d, KEY, 5));
});

test('a capture right after the phone was away is flagged for review', () => {
  let d = running(opened(), 1_000);
  d = rd.setClock(d, KEY, tm.heartbeat(d.races[KEY].clock, 2_000));
  d = rd.capture(d, KEY, 'a1', 60_000, 60_000, 'coach-asst');
  assert.equal(rd.splitOf(d.races[KEY], 'a1', 0).afterGap, true);
});

test('corrections keep the original and the reason; voiding leaves the record', () => {
  let d = rd.capture(running(opened()), KEY, 'a1', 238_400, 239_400, 'coach-asst');
  assert.throws(() => rd.correctSplit(d, KEY, 'a1', 0, 240_000, ' ', 'coach-head', T), /reason/);
  d = rd.correctSplit(d, KEY, 'a1', 0, 240_000, 'Tapped late', 'coach-head', T);
  let s = rd.splitOf(d.races[KEY], 'a1', 0);
  assert.deepEqual(
    [s.ms, s.originalMs, s.corrections[0].fromMs, s.corrections[0].by],
    [240_000, 238_400, 238_400, 'coach-head'],
  );
  d = rd.correctSplit(d, KEY, 'a1', 0, null, 'Wrong athlete', 'coach-head', T);
  s = rd.splitOf(d.races[KEY], 'a1', 0);
  assert.equal(s.ms, null);
  assert.equal(s.corrections.length, 2);
  assert.equal(rd.capturedCount(d.races[KEY], 0), 0);
  d = rd.capture(rd.setCheckpoint(d, KEY, 1), KEY, 'a2', 400_000, 401_000, 'coach-asst');
  d = rd.markReviewed(d, KEY, 1);
  assert.equal(rd.splitOf(d.races[KEY], 'a2', 1).review, 'reviewed');
});

test('execution: cumulative plan against observed; missing is not estimated; no plan compares nothing', () => {
  let d = rd.capture(running(opened()), KEY, 'a1', 243_000, 244_000, 'coach-asst');
  d = rd.capture(rd.setCheckpoint(d, KEY, 1), KEY, 'a1', 477_000, 478_000, 'coach-asst');
  const rows = rd.executionRows(d.races[KEY], 'a1', [240, 236, 232, 228, 224]);
  assert.deepEqual(
    rows.map((x) => x.diff),
    [3, 1, null, null, null],
  );
  assert.equal(rows[4].plannedMs, 1_160_000);
  const none = rd.executionRows(d.races[KEY], 'a1', null);
  assert.deepEqual(
    none.map((x) => x.plannedMs),
    [null, null, null, null, null],
  );
  assert.equal(none[0].observedMs, 243_000);
});

test('observations need a tag or note and keep coach and time', () => {
  const d0 = opened();
  assert.throws(
    () =>
      rd.addObservation(d0, KEY, { athleteId: 'a1', checkpoint: 2, tags: [], note: ' ' }, 'coach-asst', T),
    /tag or write a note/,
  );
  const d = rd.addObservation(
    d0,
    KEY,
    { athleteId: 'a1', checkpoint: 2, tags: ['Strong uphill effort'], note: '' },
    'coach-asst',
    T,
  );
  assert.deepEqual(d.races[KEY].observations[0], {
    athleteId: 'a1',
    checkpoint: 2,
    tags: ['Strong uphill effort'],
    note: '',
    id: 'ob-1',
    by: 'coach-asst',
    at: T,
  });
});

test('team positions: provisional points from five observed places; 1–5 gap from captures', () => {
  let d = running(opened());
  [2, 5, 9, 14, 21].forEach((p, i) => (d = rd.setPosition(d, KEY, 2, `a${i + 1}`, p)));
  [660_000, 672_000, 683_000, 694_000, 706_000].forEach(
    (ms, i) => (d = rd.capture(rd.setCheckpoint(d, KEY, 2), KEY, `a${i + 1}`, ms, ms, 'coach-asst')),
  );
  assert.deepEqual(rd.teamAtCheckpoint(d.races[KEY], 2), { observedPlaces: 5, points: 51, gapMs: 46_000 });
  assert.deepEqual(rd.teamAtCheckpoint(d.races[KEY], 0), { observedPlaces: 0, points: null, gapMs: null });
  assert.throws(() => rd.setPosition(d, KEY, 2, 'a1', 0));
});

test('reconcile and close: checklist required, clock stopped; closed races refuse changes', () => {
  let d = rd.checkInAllPending(running(opened()), KEY, 'coach-asst', T);
  d = rd.capture(rd.setCheckpoint(d, KEY, rd.FINISH), KEY, 'a1', 1_160_000, 1_161_000, 'coach-asst');
  const s = rd.reconcileSummary(d.races[KEY]);
  assert.deepEqual([s.started, s.finished, s.missingFinish.length, s.unreviewed.length], [5, 1, 4, 1]);
  assert.throws(() => rd.closeRace(d, KEY, 'coach-head', T), /checklist/);
  for (const t of rd.RECONCILE_TASKS) d = rd.toggleReconcile(d, KEY, t.id, true, 'coach-head', T);
  assert.throws(() => rd.closeRace(d, KEY, 'coach-head', T), /Stop the race clock/);
  d = rd.setClock(d, KEY, tm.pause(d.races[KEY].clock, 2_000_000));
  d = rd.closeRace(d, KEY, 'coach-head', T);
  assert.equal(d.races[KEY].status, 'closed');
  assert.throws(() => rd.capture(d, KEY, 'a2', 1, 1, 'coach-asst'), /closed/);
  assert.throws(() => rd.setCheckIn(d, KEY, 'a2', 'absent', 'coach-asst', T), /closed/);
  assert.equal(d.races['girls-jv'].status, 'open');
});

test('race time parsing: m:ss, m:ss.t, m:ss.tt', () => {
  assert.equal(rd.parseRaceTime('7:52.4'), 472_400);
  assert.equal(rd.parseRaceTime('7:52'), 472_000);
  assert.equal(rd.parseRaceTime('19:20.45'), 1_160_450);
  assert.equal(rd.parseRaceTime('7:60'), undefined);
  assert.equal(rd.parseRaceTime('abc'), undefined);
});
