'use strict';
// EEF-011-TA.2 gate: Facilities & Scheduling (TA-011). Hierarchical conflicts (whole space vs its parts),
// transition allowance, notices that close or limit a facility, unknown status flagged; requests are
// prepared, never sent by EOS; dispositions and releases need the authority's reference; a reservation is
// not proof of use; capacity takes the most restrictive limit.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fa = require('../../lib/operations/facilities.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const kinds = (b, r) => fa.conflicts(b, r).map((c) => c.kind);
const get = (b, id) => b.reservations.find((r) => r.id === id);

test('related spaces: a whole space conflicts with its parts, siblings do not conflict', () => {
  const b = fa.sampleFacilities();
  const track = b.facilities.find((f) => f.id === 'FAC-TRACK');
  assert.deepEqual([...fa.related(track, 'R-TRACK')].sort(), ['R-TRACK', 'R-TRACK-IN', 'R-TRACK-OUT']);
  assert.deepEqual([...fa.related(track, 'R-TRACK-IN')].sort(), ['R-TRACK', 'R-TRACK-IN']);
  const base = { date: '2027-07-22', start: '16:00', end: '17:00', activity: 'drills', athletes: 10 };
  const x = fa.draftRequests(
    b,
    { ...base, resourceId: 'R-TRACK-IN', groups: [], purpose: 'a' },
    { from: '2027-07-22', to: '2027-07-22', weekdays: [4] },
    H,
  );
  assert.deepEqual(kinds(x, { ...base, resourceId: 'R-TRACK-OUT' }), []);
  assert.deepEqual(kinds(x, { ...base, resourceId: 'R-TRACK' }), ['hierarchical']);
  assert.deepEqual(kinds(x, { ...base, resourceId: 'R-TRACK-IN' }), ['temporal']);
  assert.deepEqual(kinds(x, { ...base, resourceId: 'R-TRACK-IN', start: '17:10', end: '18:00' }), [
    'transition',
  ]);
  assert.deepEqual(kinds(x, { ...base, resourceId: 'R-TRACK-IN', start: '17:15', end: '18:00' }), []);
});

test('notices, unknown status, suitability and capacity are flagged; cancelled reservations do not conflict', () => {
  const b = fa.sampleFacilities();
  assert.deepEqual(kinds(b, get(b, 'RES-6')), ['closure']);
  assert.deepEqual(kinds(b, get(b, 'RES-7')), ['status', 'suitability', 'capacity']);
  assert.deepEqual(
    fa.affected(b).map((r) => r.id),
    ['RES-6'],
  );
  const c = fa.cancelReservation(b, 'RES-5', 'Moved', A);
  assert.deepEqual(kinds(c, get(c, 'RES-4')), []);
  assert.throws(() => fa.cancelReservation(b, 'RES-5', ' ', A), /reason/);
});

test('requests: drafts for a weekly series, recorded as sent, dispositions only with a reference by the head coach', () => {
  let b = fa.sampleFacilities();
  const d = {
    resourceId: 'R-PARK-1K',
    start: '15:30',
    end: '17:00',
    activity: 'intervals',
    groups: ['Girls G3'],
    athletes: 7,
    purpose: 'Hills',
  };
  assert.throws(
    () =>
      fa.draftRequests(
        b,
        { ...d, purpose: '' },
        { from: '2027-07-19', to: '2027-07-30', weekdays: [1, 3] },
        A,
      ),
    /purpose/,
  );
  assert.throws(
    () =>
      fa.draftRequests(b, { ...d, end: '15:00' }, { from: '2027-07-19', to: '2027-07-30', weekdays: [1] }, A),
    /after the start/,
  );
  assert.throws(
    () => fa.draftRequests(b, d, { from: '2027-07-19', to: '2027-07-30', weekdays: [] }, A),
    /weekday/,
  );
  b = fa.draftRequests(b, d, { from: '2027-07-19', to: '2027-07-30', weekdays: [1, 3] }, A);
  const series = b.reservations.filter((r) => r.series);
  assert.deepEqual(
    series.map((r) => r.date),
    ['2027-07-19', '2027-07-21', '2027-07-26', '2027-07-28'],
  );
  assert.ok(series.every((r) => r.state === 'draft'));
  const id = series[0].id;
  assert.throws(() => fa.recordDisposition(b, id, 'confirmed', 'X', 'head', H), /sent request/);
  b = fa.markRequested(b, id, A);
  assert.throws(() => fa.recordDisposition(b, id, 'confirmed', 'P-1', 'assistant', A), /head coach/);
  assert.throws(() => fa.recordDisposition(b, id, 'confirmed', ' ', 'head', H), /reference/);
  b = fa.recordDisposition(b, id, 'confirmed', 'PERMIT-900', 'head', H);
  assert.equal(get(b, id).state, 'confirmed');
  assert.equal(get(b, id).history.length, 3);
});

test('a reservation is not proof of use; observed use recorded separately', () => {
  let b = fa.sampleFacilities();
  assert.throws(() => fa.recordUse(b, 'RES-4', 10, H), /confirmed/);
  b = fa.recordUse(b, 'RES-2', 20, H);
  assert.equal(get(b, 'RES-2').used.athletes, 20);
  const w = fa.weekUse(fa.sampleFacilities(), 'R-TRACK', TODAY);
  assert.deepEqual(w, { confirmed: 2, requested: 3.5, observed: 2 });
});

test('notices: recorded from an authority; release only with authority and reference', () => {
  let b = fa.sampleFacilities();
  assert.throws(
    () =>
      fa.recordNotice(
        b,
        'FAC-TRACK',
        { kind: 'weather', description: 'Lightning', authority: '', from: TODAY, to: TODAY },
        A,
      ),
    /authority/,
  );
  b = fa.recordNotice(
    b,
    'FAC-TRACK',
    { kind: 'weather', description: 'Lightning hold', authority: 'Campus safety', from: TODAY, to: TODAY },
    A,
  );
  assert.equal(fa.statusOn(b.facilities[0], TODAY).status, 'closed');
  assert.ok(fa.affected(b).some((r) => r.id === 'RES-1'));
  const n = b.facilities[0].notices[0].id;
  assert.throws(
    () => fa.releaseNotice(b, 'FAC-TRACK', n, 'Campus safety', 'CS-1', 'assistant', A),
    /head coach/,
  );
  assert.throws(() => fa.releaseNotice(b, 'FAC-TRACK', n, 'Campus safety', '', 'head', H), /reference/);
  b = fa.releaseNotice(b, 'FAC-TRACK', n, 'Campus safety', 'CS-1', 'head', H);
  assert.equal(fa.statusOn(b.facilities[0], TODAY).status, 'open');
  assert.equal(b.facilities[0].notices.length, 1, 'released notice is kept');
  const limited = fa.recordNotice(
    fa.sampleFacilities(),
    'FAC-TRACK',
    { kind: 'limited', description: 'Lanes 1–2 only', authority: 'Facilities', from: TODAY, to: TODAY },
    A,
  );
  assert.equal(fa.statusOn(limited.facilities[0], TODAY).status, 'limited');
});

test('alternative review is a checklist only; planners are arithmetic', () => {
  let b = fa.sampleFacilities();
  b = fa.setAlternative(b, 'RES-6', 'Activity suitability', true);
  assert.equal(get(b, 'RES-6').alternatives['Activity suitability'], true);
  assert.equal(get(b, 'RES-6').state, 'confirmed', 'a checklist changes nothing about the reservation');
  assert.deepEqual(fa.capacity({ activity: 40, equipment: 30, staff: 36, authority: 50 }, 48), {
    limit: 30,
    above: 18,
    waves: 2,
  });
  assert.equal(fa.capacity({ activity: 0, equipment: 0, staff: 0, authority: 0 }, 10).waves, null);
  assert.deepEqual(fa.utilization(25, 20, 16.25, 28.125), {
    scheduled: 80,
    observed: 65,
    requested: 112.5,
    aboveAvailable: 3.125,
  });
  assert.equal(fa.utilization(0, 1, 1, 1).scheduled, null);
});

test('Operations Home: Facility preparation connected; facility priorities from the rules', () => {
  const b = fa.sampleFacilities();
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster: repository.list(),
    today: TODAY,
    team: 'all',
    facilities: b,
  };
  const d = home.readiness(x).find((z) => z.id === 'facilities');
  assert.ok(!d.planned);
  assert.deepEqual([d.verified, d.applicable], [4, 7]);
  const by = Object.fromEntries(
    home.opsPriorities(x, home.normalizeHome(home.sampleHome())).map((p) => [p.id, p]),
  );
  assert.equal(by['fac-affected'].level, 'immediate');
  assert.equal(by['fac-conflicts'].level, 'dueSoon');
  assert.match(by['fac-conflicts'].title, /^3 sessions/);
  assert.equal(by['fac-pending'].level, 'verification');
  assert.equal(by['fac-drafts'].level, 'upcoming');
});
