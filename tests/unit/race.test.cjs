'use strict';
// EEF-011-C.2 gate: race history, race strategy arithmetic, course notes, own-team pack and simplified
// scoring (UX-008.05–.10). Nothing is projected or invented: missing stays null.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const rc = require('../../lib/competition/race.ts');
const lc = require('../../lib/planning/lifecycle.ts');
const seed = require('../../lib/planning/seed.ts');
const { repository } = require('../../lib/repository.ts');

const T = '2027-07-13T15:30:00Z';
const [head, asst] = seed.SAMPLE_COACHES;
const meet = { id: 'c1', name: 'Season Opener' };
const avery = () => repository.get('avery');
const codes = (issues) => issues.map((i) => `${i.level}:${i.code}`);

test('race history: best, first, latest and improvement; none recorded stays null', () => {
  const h = rc.raceHistory(avery());
  assert.equal(h.best, 1164);
  assert.equal(h.latest, 1164);
  assert.equal(h.improvement, h.first - 1164);
  const none = rc.raceHistory({ ...avery(), races: [] });
  assert.deepEqual([none.best, none.latest, none.improvement], [null, null, null]);
});

test('pacing: 19:20 even = 3:52 × 5; progressive = 4:00 3:56 3:52 3:48 3:44 (UX-008.06); totals exact', () => {
  assert.deepEqual(rc.pacingSplits(1160, 'even'), [232, 232, 232, 232, 232]);
  assert.deepEqual(rc.pacingSplits(1160, 'progressive'), [240, 236, 232, 228, 224]);
  assert.deepEqual(rc.pacingSplits(1160, 'controlledStart'), [240, 232, 232, 228, 228]);
  for (const t of [1137, 1159, 1201])
    for (const p of ['even', 'progressive', 'controlledStart'])
      assert.equal(
        rc.pacingSplits(t, p).reduce((a, b) => a + b, 0),
        t,
      );
  assert.equal(rc.perMile(232), 373); // 6:13 per mile
  assert.deepEqual(rc.elapsed([240, 236, 232, 228, 224]), [240, 476, 708, 936, 1160]);
  assert.deepEqual(rc.elapsed([240, null, 232]), [240, null, null]);
});

test('strategy: starts at the recorded best, editing a split moves the total, execution has no time', () => {
  let s = rc.newStrategy(meet, avery(), 'girls', 1164);
  assert.equal(s.objective, 'time');
  assert.equal(rc.versusBest(s, 1164), 0);
  s = rc.withTarget(s, 1154, 'progressive');
  assert.equal(rc.versusBest(s, 1164), -10);
  s = rc.withSplit(s, 0, s.splits[0] + 6);
  assert.equal(s.targetSeconds, 1160);
  assert.ok(codes(rc.validateStrategy(s)).includes('warning:strategy.instructions'));
  assert.ok(!codes(rc.validateStrategy(s)).some((c) => c.startsWith('error')));
  const bad = rc.withSplit(s, 2, null);
  assert.equal(bad.targetSeconds, null);
  assert.ok(codes(rc.validateStrategy(bad)).includes('error:strategy.split'));
  const ex = rc.withTarget(s, null);
  assert.equal(ex.objective, 'execution');
  assert.deepEqual(ex.splits, [null, null, null, null, null]);
  assert.equal(rc.versusBest(ex, 1164), null);
  assert.ok(!codes(rc.validateStrategy(ex)).some((c) => c.startsWith('error')));
  assert.ok(
    codes(rc.validateStrategy({ ...ex, cues: ['', '', '', '', ''] })).includes('error:strategy.execution'),
  );
  assert.equal(rc.newStrategy(meet, { ...avery(), races: [] }, 'girls', null).objective, 'execution');
});

test('a race plan goes through the shared lifecycle; only the head coach authorizes', () => {
  const s = {
    ...rc.newStrategy(meet, avery(), 'girls', 1164),
    instructions: 'Compete over the final kilometer.',
  };
  let v = lc.createDraft(rc.strategyId('c1', 'avery'), s, asst, T, 'raceStrategy');
  assert.equal(v.recordId, 'rs-c1-avery');
  v = lc.submitForReview(lc.validate(v, asst, T), asst, T);
  assert.throws(() => lc.authorize(v, asst, T), /may not authorize/);
  assert.equal(lc.authorize(v, head, T).state, 'authorized');
});

test('course notes: segments must be named and run forward within 5 km', () => {
  const c = rc.newCourse(meet);
  assert.equal(c.surface, 'unknown');
  assert.deepEqual(rc.validateCourse(c), []);
  const seg = { id: 's', name: 'Primary climb', fromKm: 2, toKm: 3, note: 'Manage effort' };
  assert.deepEqual(rc.validateCourse({ ...c, segments: [seg] }), []);
  assert.ok(
    codes(rc.validateCourse({ ...c, segments: [{ ...seg, name: '' }] })).includes('error:course.segmentName'),
  );
  assert.ok(
    codes(rc.validateCourse({ ...c, segments: [{ ...seg, fromKm: 3, toKm: 2 }] })).includes(
      'error:course.segmentRange',
    ),
  );
  assert.ok(
    codes(rc.validateCourse({ ...c, segments: [{ ...seg, toKm: 6 }] })).includes('error:course.segmentRange'),
  );
});

test('pack: top five by recorded best, average, fifth runner and spread; fewer than five gives null', () => {
  const girls = repository.list().filter((a) => a.group.startsWith('Girls'));
  const p = rc.packSummary(girls, 'fastest');
  const bests = girls.map((a) => Math.min(...a.races)).sort((a, b) => a - b);
  assert.equal(p.runners.length, 7);
  assert.equal(p.fifth, bests[4]);
  assert.equal(p.spread, bests[4] - bests[0]);
  assert.equal(p.average, Math.round(bests.slice(0, 5).reduce((a, b) => a + b, 0) / 5));
  const small = rc.packSummary(girls.slice(0, 3), 'lineup');
  assert.deepEqual([small.average, small.fifth, small.spread], [null, null, null]);
});

test('scoring: five places sum (UX-008-B: 2 5 9 14 21 = 51; 21→15 improves by 6); incomplete is null', () => {
  assert.equal(rc.teamScore([2, 5, 9, 14, 21]), 51);
  assert.equal(rc.teamScore([2, 5, 9, 14, 15]), 45);
  assert.equal(rc.teamScore([2, 7, 9, 14, 21]), 53);
  assert.equal(rc.teamScore([2, 5, null, 14, 21]), null);
  assert.equal(rc.teamScore([2, 5, 0, 14, 21]), null);
  assert.deepEqual(rc.duplicatePlaces([2, 5, 5, null, null]), [5]);
});
