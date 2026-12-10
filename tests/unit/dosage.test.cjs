// CTP-006 calculation fixtures (B-15). Run: node --test "tests/unit/*.test.cjs"
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../../lib/domain/dosage.ts');
const { clock, percent } = require('../../lib/domain/metrics.ts');

const fiveByK = (seconds) => ({
  reps: 5,
  repMeters: 1000,
  repSeconds: 255,
  recovery: { kind: 'time', seconds },
});

test('5×1000 at 255 s with 90 s between reps: 5000 m, 1275 s work, 360 s recovery, 27:15, no final rest', () => {
  const r = d.dosage(fiveByK(90));
  assert.equal(r.workMeters, 5000);
  assert.equal(r.workSeconds, 1275);
  assert.equal(r.recoveries, 4);
  assert.equal(r.recoverySeconds, 360);
  assert.equal(r.totalSeconds, 1635);
  assert.equal(clock(r.totalSeconds), '27:15');
});

test('recovery variants: 60 s → 25:15, 120 s → 29:15, 180 s → 33:15', () => {
  assert.equal(clock(d.dosage(fiveByK(60)).totalSeconds), '25:15');
  assert.equal(clock(d.dosage(fiveByK(120)).totalSeconds), '29:15');
  assert.equal(clock(d.dosage(fiveByK(180)).totalSeconds), '33:15');
});

test('unknown distance-recovery duration stays unknown, never 0', () => {
  const r = d.dosage({
    reps: 5,
    repMeters: 1000,
    repSeconds: 255,
    recovery: { kind: 'distance', meters: 200 },
  });
  assert.equal(r.recoveryMeters, 800);
  assert.equal(r.recoverySeconds, null);
  assert.equal(r.totalSeconds, null);
  assert.equal(r.workSeconds, 1275); // known parts are still known
  const timed = d.dosage({
    reps: 5,
    repMeters: 1000,
    repSeconds: 255,
    recovery: { kind: 'distance', meters: 200, seconds: 75 },
  });
  assert.equal(timed.recoverySeconds, 300);
});

test('original 5, effective 4, actual 4: original 80%, effective 100%; actuals preserved', () => {
  let s = d.startSession(fiveByK(90));
  for (const t of [254, 256, 255, 258]) s = d.recordRep(s, t); // 4:14, 4:16, 4:15, 4:18
  s = d.adjustEffective(s, { reps: 4 });
  assert.deepEqual(d.completion(s), { original: 80, effective: 100 });
  assert.equal(s.original.reps, 5); // original version untouched
  assert.equal(s.effective.reps, 4);
  assert.deepEqual(s.actualSeconds.map(clock), ['4:14', '4:16', '4:15', '4:18']);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.effective));
});

test('effective change cannot erase completed work', () => {
  let s = d.startSession(fiveByK(90));
  for (const t of [254, 256, 255]) s = d.recordRep(s, t);
  assert.throws(() => d.adjustEffective(s, { reps: 2 }), RangeError);
});

test('0 denominator is unavailable; 32.6 of 34 miles rounds to 96%', () => {
  assert.equal(percent([0, 0]), null);
  assert.equal(percent([32.6, 34]), 96);
});

test('single repetition has no recovery', () => {
  const r = d.dosage({ reps: 1, repMeters: 1600, repSeconds: 420, recovery: { kind: 'time', seconds: 90 } });
  assert.equal(r.recoverySeconds, 0);
  assert.equal(r.totalSeconds, 420);
});
