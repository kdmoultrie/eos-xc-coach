'use strict';
// EEF-008.4 gate: season fixture (founder ruling 10 Dec 2026), phase continuity, week numbering,
// competitions, and block rules.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const lc = require('../../lib/planning/lifecycle.ts');
const s = require('../../lib/planning/season.ts');
const seed = require('../../lib/planning/seed.ts');

const T = '2027-07-12T12:00:00Z';
const head = { id: 'c1', name: 'Head Coach', role: 'head' };
const sample = (id) =>
  JSON.parse(JSON.stringify(seed.sampleVersions().find((v) => v.recordId === id).content));
const season = () => sample(seed.SAMPLE_IDS.season);
const block = () => sample(seed.SAMPLE_IDS.developmentBlock);
const codes = (issues) => issues.map((i) => `${i.level}:${i.code}`);

test('season fixture: four phases on whole weeks, 23 weeks, May 31 – Nov 7 2027', () => {
  const ss = season();
  assert.equal(ss.start, '2027-05-31');
  assert.equal(ss.end, '2027-11-07');
  assert.equal(s.weeksIn(ss.start, ss.end), 23);
  assert.deepEqual(
    ss.phases.map((p) => [p.name, p.start, p.end, s.weeksIn(p.start, p.end)]),
    [
      ['Summer base', '2027-05-31', '2027-08-01', 9],
      ['Pre-competition', '2027-08-02', '2027-08-29', 4],
      ['Competition', '2027-08-30', '2027-10-24', 8],
      ['Championship', '2027-10-25', '2027-11-07', 2],
    ],
  );
  assert.deepEqual(codes(s.validateSeason(ss)), []);
});

test('the review snapshot (Tue Jul 13 2027) is week 7 of summer base', () => {
  const ss = season();
  assert.equal(s.seasonWeek(ss, '2027-07-13'), 7);
  assert.equal(s.phaseOn(ss, '2027-07-13').name, 'Summer base');
  assert.equal(s.seasonWeek(ss, '2027-08-02'), 10);
  assert.equal(s.seasonWeek(ss, '2027-11-07'), 23);
  assert.equal(s.seasonWeek(ss, '2027-11-08'), null);
  assert.equal(s.phaseCode(ss, 'competition'), 'P3');
});

test('season rules: phases must be contiguous whole weeks covering the season', () => {
  const ss = season();
  const gap = { ...ss, phases: ss.phases.map((p, i) => (i === 1 ? { ...p, start: '2027-08-09' } : p)) };
  assert.ok(codes(s.validateSeason(gap)).includes('error:phase.contiguous'));
  const midweek = { ...ss, phases: ss.phases.map((p, i) => (i === 0 ? { ...p, end: '2027-07-29' } : p)) };
  assert.ok(codes(s.validateSeason(midweek)).includes('error:span.end'));
  const short = { ...ss, end: '2027-11-14' };
  assert.ok(codes(s.validateSeason(short)).includes('error:phase.last'));
  assert.ok(codes(s.validateSeason({ ...ss, start: '2027-06-01' })).includes('error:span.start'));
  assert.ok(codes(s.validateSeason({ ...ss, phases: [] })).includes('error:phases.empty'));
});

test('competitions: TBD dates allowed, outside the season warned, A priority expected', () => {
  const ss = season();
  // 011-C.1: the UX-008 calendar has every competition dated; TBD dates stay allowed.
  assert.equal(ss.competitions.filter((c) => c.date === null).length, 0);
  assert.deepEqual(
    codes(
      s.validateSeason({
        ...ss,
        competitions: [...ss.competitions, { id: 't', name: 'TBD meet', date: null, priority: 'C' }],
      }),
    ).filter((c) => c.startsWith('error')),
    [],
  );
  const outside = {
    ...ss,
    competitions: [...ss.competitions, { id: 'x', name: 'Winter meet', date: '2027-12-04', priority: 'C' }],
  };
  assert.ok(codes(s.validateSeason(outside)).includes('warning:competition.outside'));
  const noA = { ...ss, competitions: ss.competitions.map((c) => ({ ...c, priority: 'B' })) };
  assert.ok(codes(s.validateSeason(noA)).includes('warning:competition.noA'));
  const bad = { ...ss, competitions: [{ id: 'y', name: '', date: '2027-13-01', priority: 'A' }] };
  assert.ok(codes(s.validateSeason(bad)).includes('error:competition.name'));
  assert.ok(codes(s.validateSeason(bad)).includes('error:competition.date'));
});

test('block rules: inside its phase, whole weeks, no overlap, a focus per week', () => {
  const ss = season();
  const b = block();
  assert.equal(s.weeksIn(b.start, b.end), 5);
  assert.deepEqual(codes(s.validateBlock(b, ss)), []);
  const outside = { ...b, end: '2027-08-08' };
  assert.ok(codes(s.validateBlock(outside, ss)).includes('error:block.outside'));
  const other = { id: 'f', block: sample(seed.SAMPLE_IDS.foundationBlock) };
  assert.deepEqual(codes(s.validateBlock(b, ss, [other])), []);
  const overlapping = { ...b, start: '2027-06-21' };
  assert.ok(codes(s.validateBlock(overlapping, ss, [other])).includes('error:block.overlap'));
  assert.ok(codes(s.validateBlock({ ...b, phaseId: 'gone' }, ss)).includes('error:block.phase'));
  assert.ok(codes(s.validateBlock({ ...b, weeklyFocus: ['One'] }, ss)).includes('warning:block.weeklyFocus'));
  assert.ok(codes(s.validateBlock({ ...b, start: '2027-06-29' })).includes('error:span.start'));
});

test('seasons and blocks follow the shared lifecycle and lock when authorized', () => {
  let v = lc.createDraft('ss-x', season(), head, T, 'season');
  v = lc.authorize(lc.submitForReview(lc.validate(v, head, T), head, T), head, T);
  assert.ok(Object.isFrozen(v.content.phases[0]));
  assert.throws(() => lc.editDraft(v, season(), head, T), { code: 'transition.invalid' });
  const bad = lc.createDraft('bk-x', { ...block(), name: '' }, head, T, 'block');
  assert.throws(() => lc.validate(bad, head, T), { code: 'validation.failed' });
  // the screen's issues (with the season and other blocks) decide validation when given
  const ok = lc.createDraft('bk-y', block(), head, T, 'block');
  const blocking = s.validateBlock({ ...block(), end: '2027-08-08' }, season());
  assert.throws(() => lc.validate(ok, head, T, undefined, blocking), { code: 'validation.failed' });
});

test('week starts of a span', () => {
  assert.deepEqual(s.weekStarts('2027-06-28', '2027-08-01'), [
    '2027-06-28',
    '2027-07-05',
    '2027-07-12',
    '2027-07-19',
    '2027-07-26',
  ]);
});
