'use strict';
// EEF-011-TA.5 gate: Volunteers & Family Support (TA-009), coach and staff side. Family relationship and
// volunteer status stay apart; requests reserve nothing; assignment checks requirements and other shifts
// (gaps become exceptions, never assignments); acceptance, check-in, completion and verification are
// distinct; nobody verifies their own service; pledged is not received; workforce counts people and
// assignments separately; no ranking.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const vo = require('../../lib/operations/volunteers.ts');
const ho = require('../../lib/operations/hosting.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const opp = (b, id) => b.opportunities.find((o) => o.id === id);
const asg = (b, o, v) => opp(b, o).assignments.find((a) => a.volunteerId === v);

test('opportunities: drafts, orientation always required, lifecycle in order, head coach authorizes publication', () => {
  let b = vo.sampleVolunteers();
  assert.throws(
    () =>
      vo.createOpportunity(
        b,
        {
          name: '',
          category: 'meal',
          date: '2027-07-24',
          start: '07:00',
          end: '09:00',
          location: 'x',
          slots: 2,
          requirements: [],
        },
        A,
      ),
    /Name/,
  );
  assert.throws(
    () =>
      vo.createOpportunity(
        b,
        {
          name: 'B',
          category: 'meal',
          date: '2027-07-24',
          start: '09:00',
          end: '08:00',
          location: 'x',
          slots: 2,
          requirements: [],
        },
        A,
      ),
    /after the start/,
  );
  b = vo.createOpportunity(
    b,
    {
      name: 'Breakfast',
      category: 'meal',
      date: '2027-07-24',
      start: '07:00',
      end: '09:00',
      location: 'Pavilion',
      slots: 2,
      requirements: ['foodHandling'],
    },
    A,
  );
  const o = b.opportunities.at(-1);
  assert.deepEqual(o.requirements, ['orientation', 'foodHandling']);
  assert.equal(o.state, 'draft');
  b = vo.advanceOpportunity(b, o.id, 'assistant', A);
  assert.throws(() => vo.advanceOpportunity(b, o.id, 'assistant', A), /head coach/);
  b = vo.advanceOpportunity(b, o.id, 'head', H);
  assert.equal(opp(b, o.id).state, 'authorized');
  assert.throws(() => vo.recordRequest(b, o.id, 'V1', A), /published/);
  assert.throws(() => vo.interruptOpportunity(b, o.id, 'cancelled', ' ', A), /reason/);
  b = vo.interruptOpportunity(b, o.id, 'postponed', 'Storm', A);
  assert.equal(opp(b, o.id).history.length, 4);
});

test('requests reserve nothing; assignment checks status, requirements and other shifts', () => {
  let b = vo.sampleVolunteers();
  assert.throws(() => vo.recordRequest(b, 'OPP-3', 'V1', A), /already has a record/);
  b = vo.recordRequest(b, 'OPP-3', 'V3', A);
  assert.equal(vo.slotsFilled(opp(b, 'OPP-3')), 1, 'a request fills no slot');
  assert.throws(() => vo.assign(b, 'OPP-3', asg(b, 'OPP-3', 'V5').id, 'head', H), /not an active volunteer/);
  assert.throws(() => vo.assign(b, 'OPP-3', asg(b, 'OPP-3', 'V3').id, 'assistant', A), /head coach/);
  b = vo.assign(b, 'OPP-3', asg(b, 'OPP-3', 'V3').id, 'head', H);
  const ex = asg(b, 'OPP-3', 'V3');
  assert.equal(ex.state, 'exception');
  assert.match(ex.history.at(-1).note, /Food handling/);
  b = vo.assign(b, 'OPP-2', asg(b, 'OPP-2', 'V7').id, 'head', H);
  assert.equal(asg(b, 'OPP-2', 'V7').state, 'assigned');
  b = vo.createOpportunity(
    b,
    {
      name: 'Overlap',
      category: 'equipment',
      date: '2027-07-20',
      start: '17:00',
      end: '19:00',
      location: 'Room',
      slots: 2,
      requirements: ['equipment'],
    },
    A,
  );
  const id = b.opportunities.at(-1).id;
  b = { ...b, opportunities: b.opportunities.map((o) => (o.id === id ? { ...o, state: 'published' } : o)) };
  b = vo.recordRequest(b, id, 'V2', A);
  b = vo.assign(b, id, asg(b, id, 'V2').id, 'head', H);
  assert.match(asg(b, id, 'V2').history.at(-1).note, /Overlaps Uniform and equipment distribution/);
});

test('capacity: a full opportunity refuses further assignment; the request stays on record', () => {
  let b = vo.sampleVolunteers();
  b = { ...b, opportunities: b.opportunities.map((o) => (o.id === 'OPP-2' ? { ...o, slots: 1 } : o)) };
  assert.throws(() => vo.assign(b, 'OPP-2', asg(b, 'OPP-2', 'V7').id, 'head', H), /slots are filled/);
  assert.equal(asg(b, 'OPP-2', 'V7').state, 'requested');
});

test('acceptance, check-in, completion and verification are separate; nobody verifies own service', () => {
  let b = vo.sampleVolunteers();
  const a = asg(b, 'OPP-3', 'V1').id;
  b = vo.stepAssignment(b, 'OPP-3', a, A);
  assert.equal(asg(b, 'OPP-3', 'V1').state, 'accepted');
  b = vo.stepAssignment(b, 'OPP-3', a, A);
  assert.equal(asg(b, 'OPP-3', 'V1').state, 'checkedIn');
  assert.throws(() => vo.stepAssignment(b, 'OPP-3', a, A), /attended minutes/);
  assert.throws(
    () => vo.stepAssignment(b, 'OPP-3', a, A, { minutes: 60, breakMinutes: 60 }),
    /attended minutes/,
  );
  b = vo.stepAssignment(b, 'OPP-3', a, A, { minutes: 150, breakMinutes: 15 });
  assert.throws(() => vo.verifyService(b, 'OPP-3', a, 'assistant', A), /head coach/);
  assert.throws(
    () =>
      vo.verifyService(
        {
          ...b,
          opportunities: b.opportunities.map((o) =>
            o.id === 'OPP-3'
              ? {
                  ...o,
                  assignments: o.assignments.map((x) =>
                    x.id === a ? { ...x, volunteerId: 'coach-head' } : x,
                  ),
                }
              : o,
          ),
        },
        'OPP-3',
        a,
        'head',
        H,
      ),
    /own service/,
  );
  b = vo.verifyService(b, 'OPP-3', a, 'head', H);
  assert.equal(vo.serviceHours(asg(b, 'OPP-3', 'V1')), 2.25);
  assert.deepEqual(vo.serviceOf(b, 'V1'), { activities: 2, hours: 4.5 });
});

test('reconciliation waits for reported service to be verified', () => {
  let b = vo.sampleVolunteers();
  assert.throws(() => vo.advanceOpportunity(b, 'OPP-1', 'head', H), /Verify or correct/);
  b = vo.verifyService(b, 'OPP-1', asg(b, 'OPP-1', 'V6').id, 'head', H);
  b = vo.advanceOpportunity(b, 'OPP-1', 'head', H);
  assert.equal(opp(b, 'OPP-1').state, 'reconciled');
});

test('workforce distinctions and dimensions; no commitment ranking', () => {
  const b = vo.sampleVolunteers();
  const w = vo.workforce(b, TODAY, '2027-08-12');
  assert.deepEqual(
    [w.activities, w.requiredSlots, w.filledSlots, w.uniqueVolunteers, w.requests],
    [2, 7, 2, 2, 3],
  );
  const d = vo.volunteerDims(b, TODAY, '2027-08-12');
  assert.equal(d.length, 12);
  assert.ok(!d.some((x) => /score|rank|commitment rating/i.test(x.label)));
});

test('planners: meals, demand, hours, shift conflict', () => {
  assert.deepEqual(vo.mealPlan(48, 0, 25, 800, 24), {
    planned: 60,
    source: 36,
    budgetCents: 28800,
    excess: 0,
  });
  assert.equal(vo.mealPlan(10, 0, 0, 800, 15).excess, 5);
  assert.deepEqual(vo.demandForecast(12, 6, 3, 20, 9), { demand: 216, capacity: 180, short: 36, more: 4 });
  assert.equal(vo.demandForecast(1, 1, 1, 0, 0).more, null);
  assert.deepEqual(vo.hoursScenario(8, 150, 15), { total: 18, each: 2.25 });
  assert.equal(vo.shiftConflict([480, 600], 540, 120, 30).overlap, true);
  assert.equal(vo.shiftConflict([480, 600], 615, 60, 30).tight, true);
  assert.equal(vo.shiftConflict([480, 600], 630, 60, 30).ok, true);
});

test('hosted-event crew gaps become draft opportunities once', () => {
  const h = ho.sampleHosting();
  let b = vo.importCrews(vo.sampleVolunteers(), { name: h.name, date: h.date, venue: h.venue }, h.crews, H);
  const imported = b.opportunities.filter((o) => o.source?.startsWith('hosting:'));
  assert.equal(imported.length, 5);
  assert.equal(
    imported.reduce((n, o) => n + o.slots, 0),
    11,
  );
  b = vo.importCrews(b, { name: h.name, date: h.date, venue: h.venue }, h.crews, H);
  assert.equal(b.opportunities.filter((o) => o.source?.startsWith('hosting:')).length, 5);
});

test('Operations Home: Volunteer coverage connected; volunteer priorities', () => {
  const b = vo.sampleVolunteers();
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster: repository.list(),
    today: TODAY,
    team: 'all',
    volunteers: b,
  };
  const d = home.readiness(x).find((z) => z.id === 'volunteers');
  assert.ok(!d.planned);
  assert.deepEqual([d.verified, d.applicable], [2, 7]);
  const by = Object.fromEntries(
    home.opsPriorities(x, home.normalizeHome(home.sampleHome())).map((p) => [p.id, p]),
  );
  assert.equal(by['vol-gap-OPP-3'].level, 'dueSoon');
  assert.equal(by['vol-requests'].level, 'verification');
  assert.equal(by['vol-verify'].level, 'recommended');
  assert.ok(!Object.values(by).some((p) => /Volunteer [A-H] \(fictional\)/.test(p.title)));
});
