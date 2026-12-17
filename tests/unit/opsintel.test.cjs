'use strict';
// EEF-011-TA.8 gate: Administrative & Operational Intelligence (TA-014), rules and placeholders only.
// Sixteen readiness dimensions from their authorities, never combined; unknown is not confirmed; findings keep
// source, rule and authority; acknowledgment resolves nothing; dependencies read the originating records and
// cycles are refused; recommendations: acceptance ≠ execution ≠ resolution; risk routing has no
// probabilities; scenarios stay apart from records; indicators keep populations; labs validate inputs.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const i = require('../../lib/operations/opsintel.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const roster = repository.list();
const input = (over = {}) => ({
  book: require('../../lib/operations/seed.ts').sampleEquipment(),
  trips: [],
  meets: require('../../lib/planning/seed.ts').SEASON_2027_COMPETITIONS,
  lineups: [],
  roster,
  today: TODAY,
  team: 'all',
  registration: require('../../lib/operations/registration.ts').sampleRegistration(roster),
  clearance: require('../../lib/operations/clearance.ts').sampleClearance(roster),
  finance: require('../../lib/operations/finance.ts').sampleFinance(roster),
  staff: require('../../lib/operations/staff.ts').sampleStaff(),
  facilities: require('../../lib/operations/facilities.ts').sampleFacilities(),
  hosting: require('../../lib/operations/hosting.ts').sampleHosting(),
  volunteers: require('../../lib/operations/volunteers.ts').sampleVolunteers(),
  documents: require('../../lib/operations/documents.ts').sampleDocuments(),
  communications: require('../../lib/operations/communications.ts').sampleCommunications(),
  meetops: require('../../lib/competition/meetops.ts').emptyBook(),
  home: home.normalizeHome(home.sampleHome()),
  ...over,
});

test('readiness: sixteen independent dimensions from their authorities; unknown and restricted kept; never a score', () => {
  const r = i.readiness16(input());
  assert.equal(r.length, 16);
  assert.ok(r.every((d) => d.authority && d.rule));
  const by = Object.fromEntries(r.map((d) => [d.id, d]));
  assert.equal(by.continuity.status, 'unknown');
  assert.equal(by.clearance.status, 'restricted');
  assert.equal(by.travel.status, 'notApplicable');
  assert.equal(by.hosting.status, 'unresolved');
  assert.deepEqual(i.statusCounts(r), { confirmed: 0, open: 14, restricted: 1, notApplicable: 1 });
  const bare = i.readiness16(input({ documents: undefined, communications: undefined, hosting: undefined }));
  const b2 = Object.fromEntries(bare.map((d) => [d.id, d]));
  assert.equal(b2.documents.status, 'unknown');
  assert.equal(b2.communications.status, 'unknown', 'a planned dimension is unknown, not confirmed');
  assert.equal(b2.hosting.status, 'unknown', 'no finding is not confirmation');
});

test('findings keep source, rationale, authority and uncertainty; duplicates collapse; acknowledgment resolves nothing', () => {
  const x = input();
  const f = i.findings(x);
  assert.equal(f.length, 48);
  assert.ok(f.every((z) => z.source && z.rationale && z.authority && z.uncertainty));
  assert.equal(f[0].classification, 'critical');
  const dup = [...home.opsPriorities(x, x.home), home.opsPriorities(x, x.home)[0]];
  assert.equal(i.findings(x, dup).length, 48);
  let b = i.sampleIntel();
  b = i.acknowledgeFinding(b, f[0].id, H);
  assert.equal(i.findings(x).length, 48);
  assert.ok(b.acks[f[0].id]);
});

test('risk routing is explainable rules, not probabilities; restrictions stay in effect', () => {
  assert.equal(
    i.routeRisk({ consequence: 'limited', days: 40, basis: 'observation', restriction: true }).classification,
    'critical',
  );
  assert.equal(
    i.routeRisk({ consequence: 'major', days: 30, basis: 'unverified', restriction: false }).classification,
    'critical',
  );
  assert.equal(
    i.routeRisk({ consequence: 'material', days: 5, basis: 'observation', restriction: false })
      .classification,
    'timeSensitive',
  );
  assert.equal(
    i.routeRisk({ consequence: 'material', days: 20, basis: 'forecast', restriction: false }).classification,
    'planned',
  );
  assert.equal(
    i.routeRisk({ consequence: 'limited', days: null, basis: 'forecast', restriction: false }).classification,
    'monitoring',
  );
  let b = i.sampleIntel();
  assert.throws(
    () =>
      i.addRisk(
        b,
        {
          title: 'x',
          family: 'logistics',
          consequence: 'limited',
          basis: 'forecast',
          evidence: ' ',
          dependencyDate: null,
          restriction: false,
          mitigation: '',
        },
        A,
      ),
    /evidence/,
  );
  b = i.addRisk(
    b,
    {
      title: 'Bus vendor',
      family: 'logistics',
      consequence: 'major',
      basis: 'observation',
      evidence: 'Vendor email',
      dependencyDate: '2027-08-20',
      restriction: false,
      mitigation: '',
    },
    A,
  );
  assert.throws(() => i.setRiskState(b, 'RISK-2', 'closed', 'done', 'assistant', A), /head coach/);
  b = i.setRiskState(b, 'RISK-2', 'mitigating', 'Second quote requested', 'assistant', A);
  b = i.setRiskState(b, 'RISK-2', 'closed', 'Second vendor confirmed', 'head', H);
  assert.equal(b.risks[1].history.length, 3, 'history kept');
});

test('dependencies read the originating records for the next meet; cycles are refused', () => {
  const x = input();
  const { meet, deps } = i.meetDependencies(x);
  assert.equal(meet.name, 'Season Opener');
  const by = Object.fromEntries(deps.map((d) => [d.id, d]));
  assert.equal(by.trip.status, 'unresolved');
  assert.equal(by.seats.status, 'unknown');
  assert.equal(by.permissions.status, 'partial');
  assert.equal(by.budget.status, 'confirmed');
  assert.equal(by.itinerary.status, 'unresolved');
  assert.deepEqual(by.permissions.dependsOn, ['trip']);
  assert.equal(i.wouldCycle(deps, 'lineup', 'trip'), true, 'trip already depends on lineup');
  assert.equal(i.wouldCycle(deps, 'staff', 'budget'), false);
  let b = i.sampleIntel();
  assert.throws(() => i.addLink(b, deps, 'budget', 'itinerary'), /circular/);
  b = i.addLink(b, deps, 'itinerary', 'staff');
  const again = i.meetDependencies(x, b.links).deps;
  assert.ok(again.find((d) => d.id === 'itinerary').dependsOn.includes('staff'));
  assert.throws(() => i.addLink(b, again, 'itinerary', 'staff'), /already/);
  assert.deepEqual(i.meetDependencies(input({ meets: [] })), { meet: null, deps: [] });
});

test('deadlines keep their kind and source; expiration and submission stay distinct', () => {
  const d = i.deadlines(input());
  assert.ok(d.some((z) => z.kind === 'submission' && z.source === 'Documents (TA-013)'));
  assert.ok(d.some((z) => z.kind === 'expiration'));
  assert.ok(d.some((z) => z.kind === 'schedule' && z.title === 'Season Opener'));
  assert.deepEqual(
    d.map((z) => z.date),
    [...d.map((z) => z.date)].sort(),
  );
});

test('recommendations: authority, alternatives, validity; acceptance is not execution; execution is not resolution', () => {
  const x = input();
  const f = i.findings(x);
  const recs = i.recommendations(f, TODAY);
  assert.ok(recs.length > 0 && recs.every((r) => r.alternatives.length === 2 && r.validUntil >= TODAY));
  const r = recs[0];
  let b = i.sampleIntel();
  assert.throws(() => i.disposeRecommendation(b, r.id, 'accepted', '', 'assistant', A), /head coach/);
  assert.throws(() => i.disposeRecommendation(b, r.id, 'deferred', '', 'head', H), /reason/);
  assert.throws(() => i.recordExecution(b, r.id, 'X', H), /accepted/);
  b = i.disposeRecommendation(b, r.id, 'accepted', '', 'head', H);
  assert.throws(
    () =>
      i.recordOutcome(
        b,
        r.id,
        f.map((z) => z.id),
        H,
      ),
    /execution first/,
  );
  b = i.recordExecution(b, r.id, 'Documents review queue session', H);
  assert.throws(
    () =>
      i.recordOutcome(
        b,
        r.id,
        f.map((z) => z.id),
        H,
      ),
    /still observed/,
  );
  b = i.recordOutcome(b, r.id, [], H);
  assert.ok(b.recs[r.id].outcome);
  assert.throws(() => i.disposeRecommendation(b, r.id, 'rejected', 'x', 'head', H), /stands/);
});

test('scenarios stay apart from records; adoption needs the head coach and a reference; inputs validated', () => {
  let b = i.sampleIntel();
  assert.throws(() => i.saveScenario(b, 'Transport', { seats: -1 }, 'x', A), /zero or more/);
  b = i.saveScenario(b, 'Transport', { athletes: 42, staff: 5 }, '2 seats short', A);
  assert.throws(() => i.disposeScenario(b, 'SCN-1', 'adopted', 'ref', 'assistant', A), /head coach/);
  assert.throws(() => i.disposeScenario(b, 'SCN-1', 'adopted', ' ', 'head', H), /reference/);
  b = i.disposeScenario(b, 'SCN-1', 'adopted', 'Travel decision T-4', 'head', H);
  assert.equal(b.scenarios[0].state, 'adopted');
  assert.throws(() => i.disposeScenario(b, 'SCN-1', 'rejected', 'x', 'head', H), /draft/);
});

test('war room and agenda: owners keep authority; agenda ticks are acknowledgment only', () => {
  const x = input();
  const ws = i.workstreams(x, i.findings(x));
  assert.equal(ws.find((w) => w.area === 'equipment').owner, 'coach-asst');
  let b = i.tickAgenda(i.sampleIntel(), i.AGENDA[0], true, H);
  assert.ok(b.agenda[i.AGENDA[0]]);
  b = i.tickAgenda(b, i.AGENDA[0], false, H);
  assert.equal(Object.keys(b.agenda).length, 0);
});

test('indicators keep population and period; labs match the package examples and validate inputs', () => {
  const ind = i.indicators(input());
  assert.ok(ind.every((z) => z.population && z.period));
  assert.deepEqual(ind.find((z) => z.id === 'coverage') && [ind[0].v, ind[0].n], [11, 32]);
  assert.deepEqual(i.criticalPath(3, 2, 4, 1, 10), { duration: 8, margin: 2 });
  assert.deepEqual(i.financeForecast(1800000, 950000, 350000, 420000), { projected: 1720000, margin: 80000 });
  assert.deepEqual(i.equipmentCapacity(36, 42, 4, 6), { remaining: 32, shortfall: 4 });
  assert.deepEqual(i.workforceCapacity(48, 8, 5, 10), { capacity: 36, shortfall: 12 });
  assert.equal(i.overlapMinutes('16:00', 120, '16:30', '18:00'), 90);
  assert.deepEqual(i.transport(42, 5, 3, 2, 24), { demand: 50, capacity: 48, need: 2, spare: 0 });
  assert.deepEqual(i.growth(80, 25, 5, 6, 95), {
    projected: 100,
    instances: 500,
    hours: 50,
    uniformShortfall: 5,
  });
  assert.deepEqual(
    i.alternatives(250000, 50, [
      { cost: 220000, seats: 48 },
      { cost: 270000, seats: 56 },
    ]),
    [
      { margin: 30000, shortfall: 2, perTraveler: 4400 },
      { margin: -20000, shortfall: 0, perTraveler: 5400 },
    ],
  );
  assert.equal(i.throughput(120, 24), 5);
  assert.equal(i.throughput(10, 0), null, 'zero denominator handled');
  assert.deepEqual(i.transport(-5, NaN, 0, 1, 10), { demand: 0, capacity: 10, need: 0, spare: 10 });
});
