'use strict';
// EEF-011-I gate: placeholder findings carry rule, evidence, source and limitations (no scores);
// decisions follow the lifecycle and preview dosage deterministically; outcomes default to uncertain
// attribution; post-race results stay coach-reported with reported personal bests only.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fi = require('../../lib/intelligence/findings.ts');
const dc = require('../../lib/intelligence/decisions.ts');
const pr = require('../../lib/competition/postrace.ts');
const rd = require('../../lib/competition/raceday.ts');
const tm = require('../../lib/execution/timer.ts');
const lc = require('../../lib/planning/lifecycle.ts');
const seed = require('../../lib/planning/seed.ts');
const { repository } = require('../../lib/repository.ts');

const T = '2027-07-13T15:30:00Z';
const [head, asst] = seed.SAMPLE_COACHES;
const all = () => fi.sortFindings(repository.list().flatMap((a) => fi.athleteFindings(a, '2027-07-13')));

test('findings: Sydney Reed 76% completion → investigate, 68% pace → monitor, and her improving 5K → positive', () => {
  const f = all();
  const sydney = f.filter((x) => x.athleteId === 'sydney');
  assert.deepEqual(sydney.map((x) => x.classification).sort(), ['investigate', 'monitor', 'positive']);
  const inv = sydney.find((x) => x.classification === 'investigate');
  assert.equal(inv.evidence[0].value, '76% (19 of 25)');
  assert.ok(inv.limitations.includes('Cause not established.'));
  assert.ok(inv.rule.includes('80%'));
  assert.equal(f.filter((x) => x.classification === 'positive').length, 1);
  assert.equal(f[0].classification, 'investigate');
  for (const x of f) {
    assert.ok(x.evidence.length && x.evidence.every((e) => e.source));
    assert.ok(x.limitations.length);
    assert.equal(Object.keys(x).includes('score'), false);
  }
  const c = fi.classCounts(f);
  assert.deepEqual([c.investigate, c.monitor, c.positive, c.restriction], [1, 1, 1, 0]);
  const none = fi.athleteFindings(
    { ...repository.get('sydney'), sessions: [0, 0], pace: [0, 0], races: [] },
    '2027-07-13',
  );
  assert.deepEqual(
    none.map((x) => x.classification),
    ['evidenceGap'],
  );
});

test('decision impact preview: 5×1000 @4:15 90 s → 4×1000 @4:15 60 s (UX-007.11)', () => {
  const o = { reps: 5, meters: 1000, repSeconds: 255, recoverySeconds: 90 };
  const p = { ...o, reps: 4, recoverySeconds: 60 };
  const im = dc.impact(o, p);
  assert.deepEqual(im.original, { volume: 5000, work: 1275, rest: 360, mainSet: 1635, workToRest: 3.54 });
  assert.deepEqual(im.proposed, { volume: 4000, work: 1020, rest: 180, mainSet: 1200, workToRest: 5.67 });
  assert.equal(im.volumeChange, -20);
  assert.equal(dc.dosage({ ...o, reps: 1 }).workToRest, null);
});

test('decisions: disposition, rationale and adjustment preview required; head coach authorizes', () => {
  const base = {
    athleteIds: ['sydney'],
    source: { kind: 'finding', id: 'f-sydney-completion', title: 'Sydney Reed · Training completion' },
    evidence: [],
    disposition: null,
    rationale: '',
    reviewCheckpoint: '',
    proposal: null,
  };
  const codes = (d) => dc.validateDecision(d).map((i) => `${i.level}:${i.code}`);
  assert.deepEqual(codes(base), [
    'error:decision.disposition',
    'error:decision.rationale',
    'warning:decision.checkpoint',
  ]);
  assert.ok(codes({ ...base, disposition: 'adjust', rationale: 'x' }).includes('error:decision.proposal'));
  const ok = {
    ...base,
    disposition: 'monitor',
    rationale: 'Collect another week of evidence.',
    reviewCheckpoint: 'Next comparable workout',
  };
  assert.deepEqual(dc.validateDecision(ok), []);
  let v = lc.createDraft(dc.decisionId('a'), ok, asst, T, 'decision');
  v = lc.submitForReview(lc.validate(v, asst, T), asst, T);
  assert.throws(() => lc.authorize(v, asst, T), /may not authorize/);
  assert.equal(lc.authorize(v, head, T).state, 'authorized');
});

test('outcomes: observation required; "supported" attribution is a warning to check', () => {
  const o = {
    decisionId: 'dc-a',
    decisionVersion: 1,
    executed: '',
    observed: '',
    attribution: 'uncertain',
    reviewedOn: '2027-07-21',
  };
  assert.deepEqual(
    dc.validateOutcome(o).map((i) => i.code),
    ['outcome.observed'],
  );
  assert.deepEqual(
    dc
      .validateOutcome({ ...o, observed: 'Rep range narrowed', attribution: 'supported' })
      .map((i) => i.level),
    ['warning'],
  );
});

test('post-race: finish captures become coach-reported results; reported PB only when faster; DNS and no finish kept', () => {
  const lineup = {
    content: {
      competitionId: 'c1',
      competitionName: 'Season Opener',
      division: 'girls',
      varsityLimit: 7,
      notes: '',
      entries: { avery: 'varsity', sydney: 'varsity', 'demo-4': 'varsity' },
    },
    version: 1,
  };
  let d = rd.openRaceDay({ id: 'c1', name: 'Season Opener', date: '2027-08-28' }, [lineup], 'coach-asst', T);
  const K = 'girls-varsity';
  d = rd.setCheckIn(d, K, 'demo-4', 'withdrawn', 'coach-asst', T);
  d = rd.checkInAllPending(d, K, 'coach-asst', T);
  d = rd.setClock(d, K, tm.start(d.races[K].clock, 1_000));
  d = rd.setCheckpoint(d, K, rd.FINISH);
  d = rd.capture(d, K, 'avery', 1_158_000, 1_159_000, 'coach-asst');
  d = rd.markReviewed(d, K, rd.FINISH);
  const rows = pr.resultRows(d.races[K], repository.list());
  const av = rows.find((r) => r.athleteId === 'avery');
  assert.deepEqual(
    [av.status, av.seconds, av.previousBest, av.vsBest, av.reportedBest, av.review],
    ['finished', 1158, 1164, -6, true, 'reviewed'],
  );
  assert.equal(rows.find((r) => r.athleteId === 'sydney').status, 'noFinish');
  assert.equal(rows.find((r) => r.athleteId === 'demo-4').status, 'dns');
  assert.deepEqual(pr.postRaceSummary(d, repository.list()), {
    started: 2,
    finished: 1,
    reportedBests: 1,
    reviewed: 1,
    verified: 0,
    openRaces: 1,
  });
  const text = pr.draftReport(d, repository.list(), (id) => repository.get(id).name);
  assert.ok(text.includes('official results pending'));
  assert.ok(text.includes('Avery Carter: 19:18 (reported personal best)'));
  assert.ok(text.includes('Sydney Reed: no finish time recorded'));
  assert.ok(text.includes('did not start'));
  assert.deepEqual(
    pr.validateRaceReport({ competitionId: 'c1', competitionName: 'x', text: ' ' }).map((i) => i.code),
    ['report.text'],
  );
});
