'use strict';
// EEF-011-TA.4 gate: Meet Hosting (TA-008), cross country. Sixteen independent dimensions; approvals with
// references; the lifecycle gates authorization, configuration and opening review; capacity refuses
// over-acceptance; qualifications are not replaced by availability; race states need recorded evidence and
// stop while suspended; official results need an authorizing reference and corrections supersede; team
// scoring follows the simplified five-runner convention; awards need an official result.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const ho = require('../../lib/operations/hosting.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const toExecution = (e) => {
  for (const k of ['eap', 'medical', 'timing']) e = ho.recordApproval(e, k, `REF-${k}`, 'head', H);
  while (e.phase !== 'execution') e = ho.advancePhase(e, 'head', H);
  return e;
};

test('sixteen dimensions, never combined; external ones point elsewhere', () => {
  const d = ho.hostDims(ho.sampleHosting());
  assert.equal(d.length, 16);
  const by = Object.fromEntries(d.map((x) => [x.id, x]));
  assert.deepEqual([by.governance.verified, by.governance.applicable], [2, 2]);
  assert.deepEqual([by.scheduling.verified, by.scheduling.applicable], [3, 4]);
  assert.deepEqual([by.safety.verified, by.safety.applicable], [0, 2]);
  assert.equal(by.communications.applicable, null);
});

test('schedule: a start must clear the previous race plus reset; capacity counts accepted entries only', () => {
  const e = ho.sampleHosting();
  assert.deepEqual(ho.scheduleIssues(e), [{ race: 'boys-jv', gap: 40, needed: 45 }]);
  const fixed = { ...e, races: e.races.map((r) => (r.id === 'boys-jv' ? { ...r, start: '10:05' } : r)) };
  assert.deepEqual(ho.scheduleIssues(fixed), []);
  const load = Object.fromEntries(ho.raceLoad(e).map((l) => [l.race, l]));
  assert.deepEqual([load['girls-varsity'].entries, load['girls-varsity'].pending], [28, 20]);
});

test('approvals and lifecycle gates; only the head coach; suspension stops progress', () => {
  let e = ho.sampleHosting();
  assert.throws(() => ho.recordApproval(e, 'eap', 'X', 'assistant', A), /head coach/);
  assert.throws(() => ho.recordApproval(e, 'eap', ' ', 'head', H), /reference/);
  e = {
    ...e,
    phase: 'authorization',
    approvals: e.approvals.map((a) => (a.kind === 'permit' ? { ...a, recorded: undefined } : a)),
  };
  assert.throws(() => ho.advancePhase(e, 'head', H), /Venue permit/);
  e = ho.recordApproval(e, 'permit', 'P-1', 'head', H);
  e = ho.advancePhase(e, 'head', H);
  assert.equal(e.phase, 'configuration');
  e = { ...e, phase: 'openingReview' };
  assert.throws(() => ho.advancePhase(e, 'head', H), /Opening review needs/);
  assert.throws(() => ho.interrupt(e, 'suspended', 'Weather', '', 'head', H), /reference/);
  e = ho.interrupt(e, 'suspended', 'Weather authority', 'WX-1', 'head', H);
  assert.throws(() => ho.advancePhase(e, 'head', H), /resumption/);
  e = ho.interrupt(e, 'resume', 'Weather authority', 'WX-2', 'head', H);
  assert.equal(e.interruption, null);
  assert.throws(() => ho.interrupt(e, 'resume', 'x', 'y', 'head', H), /Nothing to resume/);
});

test('course versions need measurement evidence and approval', () => {
  let e = ho.sampleHosting();
  e = ho.setCourse(
    e,
    { description: 'Reroute around bridge repair', measuredM: null, measurementEvidence: null },
    A,
  );
  assert.equal(e.course.version, 2);
  assert.equal(e.course.approved, null);
  assert.equal(e.course.superseded.length, 1);
  assert.throws(() => ho.approveCourse(e, 'Referee', 'C-2', 'head', H), /measured distance/);
  e = { ...e, phase: 'configuration' };
  assert.throws(() => ho.advancePhase(e, 'head', H), /course approval/);
  e = ho.setCourse(
    e,
    { description: 'Reroute, measured', measuredM: 5005, measurementEvidence: 'Wheel 2027-07-20' },
    A,
  );
  e = ho.approveCourse(e, 'Referee', 'C-3', 'head', H);
  assert.equal(e.course.approved.reference, 'C-3');
});

test('team dispositions respect planned capacity; officials need verified qualifications', () => {
  let e = ho.sampleHosting();
  const tight = {
    ...e,
    races: e.races.map((r) => ({ ...r, entryCapacity: r.id === 'girls-jv' ? 35 : r.entryCapacity })),
  };
  assert.throws(() => ho.teamDisposition(tight, 'T3', 'accepted', 'head', H), /JV girls 5K/);
  assert.throws(() => ho.teamDisposition(e, 'T3', 'accepted', 'assistant', A), /head coach/);
  e = ho.teamDisposition(e, 'T3', 'accepted', 'head', H);
  assert.equal(e.teams.find((t) => t.id === 'T3').state, 'accepted');
  assert.throws(() => ho.setOfficial(e, 'O3', 'accepted', 'head'), /verified qualification/);
  assert.throws(() => ho.setOfficial(e, 'O5', 'assigned', 'assistant'), /head coach/);
  assert.equal(
    ho.setOfficial(e, 'O4', 'accepted', 'assistant').officials.find((o) => o.id === 'O4').state,
    'accepted',
  );
});

test('race states need evidence: authorization by the head coach, an actual start time; none while suspended', () => {
  let e = ho.sampleHosting();
  assert.throws(() => ho.advanceRace(e, 'girls-varsity', null, 'head', H), /execution/);
  e = toExecution(e);
  e = ho.advanceRace(e, 'girls-varsity', null, 'assistant', A);
  e = ho.advanceRace(e, 'girls-varsity', null, 'assistant', A);
  assert.throws(() => ho.advanceRace(e, 'girls-varsity', null, 'assistant', A), /start authorization/);
  e = ho.advanceRace(e, 'girls-varsity', null, 'head', H);
  assert.throws(() => ho.advanceRace(e, 'girls-varsity', null, 'head', H), /actual start/);
  const sus = ho.interrupt(e, 'suspended', 'Weather', 'WX', 'head', H);
  assert.throws(() => ho.advanceRace(sus, 'girls-varsity', '08:02', 'head', H), /suspended/);
  e = ho.advanceRace(e, 'girls-varsity', '08:02', 'head', H);
  assert.equal(e.races[0].actualStart, '08:02');
  e = ho.advanceRace(e, 'girls-varsity', null, 'head', H);
  assert.equal(e.races[0].state, 'completed');
});

test('results: provisional → official with a reference → correction kept; duplicate bibs refused; awards need official', () => {
  let e = toExecution(ho.sampleHosting());
  for (let k = 0; k < 4; k++) e = ho.advanceRace(e, 'girls-varsity', k === 3 ? '08:01' : null, 'head', H);
  e = ho.advanceRace(e, 'girls-varsity', null, 'head', H);
  const fin = ho.sampleFinishers(e, 'girls-varsity');
  assert.throws(
    () => ho.addResults(e, 'girls-varsity', 'official', fin, 'Timer', 'R', 'head', H),
    /follows the provisional/,
  );
  assert.throws(
    () => ho.addResults(e, 'girls-varsity', 'provisional', [fin[0], fin[0]], 'Timer', null, 'head', H),
    /appears twice/,
  );
  e = ho.addResults(e, 'girls-varsity', 'provisional', fin, 'Timing company', null, 'assistant', A);
  assert.equal(ho.awards(e.races[0], 10), null);
  assert.throws(
    () => ho.addResults(e, 'girls-varsity', 'official', fin, 'Referee', '', 'head', H),
    /authorizing reference/,
  );
  assert.throws(
    () => ho.addResults(e, 'girls-varsity', 'official', fin, 'Referee', 'OFF-1', 'assistant', A),
    /head coach/,
  );
  e = ho.addResults(e, 'girls-varsity', 'official', fin, 'Referee', 'OFF-1', 'head', H);
  const aw = ho.awards(e.races[0], 10);
  assert.equal(aw.individuals.length, 10);
  assert.equal(aw.teams[0].team, 'North Atlanta XC');
  e = ho.addResults(e, 'girls-varsity', 'correction', fin.slice(1), 'Referee', 'OFF-2', 'head', H);
  assert.equal(e.races[0].results.length, 3);
  assert.equal(ho.currentResult(e.races[0]).finishers.length, fin.length - 1);
});

test('XC team scoring: five score, sixth and seventh displace, incomplete teams unscored, sixth breaks ties', () => {
  const f = (team, s, bib) => ({ team, seconds: s, bib, name: `${team}${bib}` });
  const fin = [
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => f('A', k * 10, k)),
    ...[1, 2, 3, 4, 5, 6].map((k) => f('B', k * 10 + 5, 20 + k)),
    ...[1, 2, 3].map((k) => f('C', k * 10 + 1, 40 + k)),
  ];
  const s = ho.xcTeamScores(fin);
  assert.deepEqual(
    s.map((t) => t.team),
    ['A', 'B', 'C'],
  );
  assert.deepEqual(s[0].scorers, [1, 3, 5, 7, 9]);
  assert.deepEqual(s[0].displacers, [11, 13]);
  assert.equal(s[0].score, 25);
  assert.equal(s[1].score, 30);
  assert.equal(s[2].score, null);
  const tie = ho.xcTeamScores([
    ...[1, 2, 5, 9, 11, 12].map((p, k) => f('X', p, k)),
    ...[3, 4, 6, 7, 8, 10].map((p, k) => f('Y', p, 10 + k)),
  ]);
  assert.equal(tie[0].score, tie[1].score);
  assert.equal(tie[0].team, 'Y', 'sixth runner breaks the tie');
});

test('finance scenario and break-even in whole cents', () => {
  const e = ho.sampleHosting();
  assert.deepEqual(ho.hostBudget(e.budget, 4), {
    revenueCents: 420000,
    expensesCents: 315000,
    balanceCents: 105000,
    marginPct: 25,
  });
  assert.equal(
    ho.hostBudget(
      { ...e.budget, teamFeeCents: 0, admissions: 0, concessionsCents: 0, sponsorshipCents: 0 },
      0,
    ).marginPct,
    null,
  );
  assert.deepEqual(ho.breakEven(300000, 170000, 500, 50), { perCents: 450, admissions: 289 });
  assert.equal(ho.breakEven(1000, 0, 100, 100).admissions, null);
  assert.throws(() => ho.setBudget(e, { venueCents: -1 }), /non-negative/);
});

test('Operations Home: hosting priorities', () => {
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster: repository.list(),
    today: '2027-07-13',
    team: 'all',
    hosting: ho.sampleHosting(),
  };
  const by = Object.fromEntries(
    home.opsPriorities(x, home.normalizeHome(home.sampleHome())).map((p) => [p.id, p]),
  );
  assert.equal(by['host-approvals'].level, 'upcoming');
  assert.match(by['host-approvals'].detail, /Emergency action plan/);
  assert.equal(by['host-teams'].level, 'verification');
  assert.equal(by['host-schedule'].level, 'dueSoon');
  assert.equal(by['host-officials'].level, 'verification');
  assert.match(by['host-volunteers'].title, /11 volunteer slots/);
});
