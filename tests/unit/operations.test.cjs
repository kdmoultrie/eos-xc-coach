'use strict';
// EEF-011-O.4 gate: Equipment & Inventory (TA-005) and Travel & Team Logistics (TA-006).
// Independent state dimensions; availability is derived and never a safety certification; returns never
// lift holds; counts never silently overwrite; trips keep independent traveler states; missing is never
// absence; planning arithmetic is exact (whole cents and minutes).
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const eq = require('../../lib/operations/equipment.ts');
const tv = require('../../lib/operations/travel.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const S = { by: 'coach-asst', at: '2027-07-13T15:00:00.000Z' };
const H = { by: 'coach-head', at: '2027-07-13T15:05:00.000Z' };
const get = (b, id) => b.items.find((i) => i.id === id);

test('availability is derived from independent dimensions; unknown or overdue inspection is not available', () => {
  const b = sampleEquipment();
  assert.equal(eq.availability(get(b, 'EQ-000101')).available, true);
  assert.deepEqual(eq.availability(get(b, 'EQ-000102')).reasons, ['Inspection overdue']);
  assert.ok(eq.availability(get(b, 'EQ-000124')).reasons[0].startsWith('Safety hold'));
  assert.deepEqual(eq.availability(get(b, 'EQ-000140')).reasons, ['In service']);
  assert.equal(eq.availability(get(b, 'EQ-000112')).units, 37);
  assert.equal(eq.availability(get(b, 'EQ-000160')).units, 50);
  assert.equal(eq.availability({ ...get(b, 'EQ-000101'), inspection: 'unknown' }).available, false);
  assert.deepEqual(eq.bookCounts(b), { tracked: 15, available: 12, out: 2, unavailable: 3 });
});

test('priorities: holds first, then overdue returns, inspections and maintenance', () => {
  const p = eq.priorities(sampleEquipment(), '2027-07-13');
  assert.equal(p[0].kind, 'hold');
  assert.ok(p.some((x) => x.kind === 'overdue' && x.text.includes('Avery Carter')));
  assert.ok(!p.some((x) => x.kind === 'overdue' && x.text.includes('Sydney Reed')));
  assert.deepEqual(
    p.filter((x) => x.kind === 'inspection').map((x) => x.itemId),
    ['EQ-000102', 'EQ-000113'],
  );
});

test('check-out refuses unavailable items and too many units; return logs condition and sends to inspection; holds stay', () => {
  let b = sampleEquipment();
  assert.throws(
    () =>
      eq.checkOut(
        b,
        'EQ-000124',
        { holder: 'x', holderName: 'X', quantity: 1, due: '2027-07-20', purpose: '' },
        S,
      ),
    /Safety hold/,
  );
  assert.throws(
    () =>
      eq.checkOut(
        b,
        'EQ-000160',
        { holder: 'x', holderName: 'X', quantity: 51, due: '2027-07-20', purpose: '' },
        S,
      ),
    /Only 50/,
  );
  b = eq.checkOut(
    b,
    'EQ-000101',
    { holder: 'coach-head', holderName: 'Head Coach', quantity: 1, due: '2027-07-14', purpose: 'Testing' },
    S,
  );
  assert.equal(get(b, 'EQ-000101').custody, 'checkedOut');
  assert.throws(
    () =>
      eq.checkOut(
        b,
        'EQ-000101',
        { holder: 'x', holderName: 'X', quantity: 1, due: '2027-07-20', purpose: '' },
        S,
      ),
    /Checked out/,
  );
  b = eq.returnItem(b, 'EQ-000101', 0, 'worn', 'Scuffed case', H);
  const i = get(b, 'EQ-000101');
  assert.deepEqual([i.custody, i.condition, i.inspection], ['storage', 'worn', 'due']);
  assert.equal(i.history.at(-1).detail, '1 from Head Coach, observed worn · Scuffed case');
  b = eq.placeHold(b, 'EQ-000101', 'Display cracked', S);
  b = eq.recordInspection(b, 'EQ-000101', true, 'Self-test passed', S);
  assert.ok(get(b, 'EQ-000101').hold, 'an inspection never lifts a hold');
  assert.throws(() => eq.releaseHold(b, 'EQ-000101', 'Replaced display', S, 'assistant'), /head coach/);
  assert.throws(() => eq.releaseHold(b, 'EQ-000101', ' ', H, 'head'), /evidence/);
  b = eq.releaseHold(b, 'EQ-000101', 'Display replaced, tested', H, 'head');
  assert.equal(eq.availability(get(b, 'EQ-000101')).available, true);
  assert.ok(get(b, 'EQ-000101').history.at(-1).detail.includes('hold was: Display cracked'));
});

test('quantity returns marked damaged become unusable units', () => {
  let b = sampleEquipment();
  b = eq.returnItem(b, 'EQ-000160', 0, 'damaged', '2 crushed', S);
  const c = get(b, 'EQ-000160');
  assert.deepEqual([c.unusable, c.checkouts.length, eq.availability(c).units], [10, 0, 50]);
});

test('reservations: setup allowance widens the window; overlaps refused; restrictions still win', () => {
  const b = sampleEquipment();
  const t = get(b, 'EQ-000101');
  const r = {
    date: '2027-07-15',
    start: '15:00',
    end: '16:30',
    setupMinutes: 15,
    quantity: 1,
    purpose: 'Speed camp',
  };
  assert.deepEqual(eq.windowOf(r), { from: 885, to: 1005 });
  assert.equal(eq.conflicts(t, r).fits, false);
  assert.throws(() => eq.reserve(b, 'EQ-000101', r, S), /Sprint development 16:00–18:00/);
  const ok = eq.reserve(b, 'EQ-000101', { ...r, start: '12:30', end: '15:30' }, S);
  assert.equal(get(ok, 'EQ-000101').reservations.length, 3);
  assert.equal(
    eq.availability(get(b, 'EQ-000102')).available,
    false,
    'reservation does not make an overdue item available',
  );
  const quantity = eq.conflicts(get(b, 'EQ-000122'), {
    date: '2027-07-15',
    start: '09:00',
    end: '10:00',
    setupMinutes: 0,
    quantity: 24,
  });
  assert.equal(quantity.fits, true);
});

test('uniforms: issue from usable stock, no duplicates, damaged returns unusable; order planner rounds per size', () => {
  let b = sampleEquipment();
  assert.throws(
    () =>
      eq.issueUniform(
        b,
        { athleteId: 'avery', garment: 'Competition singlet', size: 'S', tag: 'UN-1', returnRequired: true },
        S,
      ),
    /already holds/,
  );
  assert.throws(
    () =>
      eq.issueUniform(
        b,
        { athleteId: 'mia', garment: 'Team warm-up jacket', size: 'XXL', tag: 'UN-2', returnRequired: true },
        S,
      ),
    /No usable/,
  );
  b = eq.issueUniform(
    b,
    { athleteId: 'mia', garment: 'Competition singlet', size: 'M', tag: 'UN-3', returnRequired: true },
    S,
  );
  assert.equal(b.uniformGarments[0].sizes[2].onHand, 10);
  b = eq.returnUniform(b, b.issues.at(-1).id, 'damaged', H);
  assert.deepEqual([b.uniformGarments[0].sizes[2].onHand, b.uniformGarments[0].sizes[2].unusable], [11, 2]);
  const o = eq.uniformOrder(
    [
      { size: 'S', demand: 12, usable: 8 },
      { size: 'M', demand: 5, usable: 9 },
      { size: 'L', demand: 3, usable: 0 },
    ],
    10,
    6500,
  );
  assert.deepEqual(
    o.lines.map((l) => l.order),
    [6, 0, 4],
  );
  assert.deepEqual([o.units, o.costCents, o.demand], [10, 65000, 20]);
});

test('physical count: uncounted stays pending; adjustments only by the head coach, logged', () => {
  let b = eq.startCount(sampleEquipment(), ['EQ-000121', 'EQ-000150', 'EQ-000160'], S, 'pc-1');
  assert.deepEqual(
    b.counts[0].lines.map((l) => l.expected),
    [20, 24, 50],
  );
  b = eq.setCount(b, 'pc-1', 'EQ-000121', 19);
  b = eq.setCount(b, 'pc-1', 'EQ-000150', 22);
  assert.deepEqual(eq.countSummary(b.counts[0]), {
    counted: 2,
    total: 3,
    discrepancies: 2,
    missing: 3,
    excess: 0,
  });
  assert.throws(() => eq.applyCount(b, 'pc-1', S, 'assistant'), /head coach/);
  assert.throws(() => eq.startCount(b, ['EQ-000122'], S, 'pc-2'), /open count/);
  b = eq.applyCount(b, 'pc-1', H, 'head');
  assert.deepEqual(
    [get(b, 'EQ-000121').total, get(b, 'EQ-000150').total, get(b, 'EQ-000160').total],
    [19, 22, 60],
  );
  assert.equal(get(b, 'EQ-000150').history.at(-1).detail, 'Expected 24, counted 22');
  assert.equal(b.counts[0].status, 'applied');
});

test('replacement forecast compounds escalation; money formats from cents', () => {
  assert.deepEqual(eq.replacementForecast(458000, 2, 3, 200000), {
    currentCents: 458000,
    futureCents: 485892,
    gapCents: 285892,
    annualCents: 142946,
  });
  assert.equal(eq.dollars(485892), '$4,858.92');
  assert.equal(eq.dollars(240000), '$2,400');
  assert.equal(eq.dollars(null), '—');
});

const athletes = [
  { id: 'avery', name: 'Avery Carter' },
  { id: 'mia', name: 'Mia Hayes' },
  { id: 'sydney', name: 'Sydney Reed' },
];
const trip = () =>
  tv.newTrip(
    { key: 'c1', competitionId: 'c1', name: 'Season Opener', date: '2027-08-28' },
    athletes,
    [{ id: 'coach-head', name: 'Head Coach' }],
    S,
  );

test('trip roster: independent selection and permission; staff selected; counts', () => {
  let t = trip();
  assert.deepEqual(tv.rosterCounts(t), {
    athletes: 0,
    staff: 1,
    proposed: 3,
    permissionsRecorded: 0,
    unassigned: 1,
  });
  t = tv.setTraveler(t, 'avery', { selection: 'selected', permission: 'recorded' }, S);
  t = tv.setTraveler(t, 'mia', { selection: 'selected' }, S);
  t = tv.setTraveler(t, 'sydney', { selection: 'declined' }, S);
  assert.deepEqual(tv.rosterCounts(t), {
    athletes: 2,
    staff: 1,
    proposed: 0,
    permissionsRecorded: 1,
    unassigned: 3,
  });
});

test('transport: usable seats, capacity, full vehicles refused, auto-assign athletes first', () => {
  let t = trip();
  for (const id of ['avery', 'mia', 'sydney']) t = tv.setTraveler(t, id, { selection: 'selected' }, S);
  assert.throws(
    () => tv.addVehicle(t, { label: 'Van', type: 'van', seats: 3, unavailableSeats: 3 }, S),
    /fewer than seats/,
  );
  t = tv.addVehicle(t, { label: 'Van 1', type: 'van', seats: 3, unavailableSeats: 1 }, S);
  t = tv.addVehicle(t, { label: 'Van 2', type: 'van', seats: 3, unavailableSeats: 1 }, S);
  assert.deepEqual(tv.capacity(t), { travelers: 4, seats: 4, remaining: 0 });
  t = tv.autoAssign(t, S);
  assert.deepEqual(
    t.travelers.map((x) => x.vehicle),
    ['v-1', 'v-1', 'v-2', 'v-2'],
  );
  assert.throws(() => tv.assignVehicle(t, 'coach-head', 'v-1', S), /no usable seat/);
  t = tv.setVehicleStatus(t, 'v-2', 'cancelled', S);
  assert.equal(tv.rosterCounts(t).unassigned, 2);
});

test('lifecycle: athletes before review; head coach authorizes; outstanding approvals become conditions', () => {
  let t = trip();
  t = tv.advance(t, 'assistant', S);
  assert.throws(() => tv.advance(t, 'assistant', S), /at least one athlete/);
  t = tv.setTraveler(t, 'avery', { selection: 'selected' }, S);
  t = tv.advance(t, 'assistant', S);
  t = tv.setApproval(t, 'trip', 'recorded', H);
  t = tv.setApproval(t, 'finance', 'recorded', H);
  t = tv.setApproval(t, 'staff', 'notRequired', H);
  assert.deepEqual(tv.approvalSummary(t).satisfied, 3);
  assert.throws(() => tv.advance(t, 'assistant', S), /head coach/);
  t = tv.advance(t, 'head', H);
  assert.equal(t.state, 'authorized');
  assert.deepEqual(t.conditions, [
    'Transportation authorization',
    'Required traveler permissions',
    'Safety and emergency planning review',
  ]);
  assert.throws(() => tv.cancelTrip(t, 'Weather', 'assistant', S), /head coach/);
  const c = tv.cancelTrip(t, 'Weather', 'head', H);
  assert.throws(() => tv.setTraveler(c, 'mia', { selection: 'selected' }, S), /cancelled/);
});

test('itinerary, lodging, meals and budget arithmetic', () => {
  assert.deepEqual(
    tv.departurePlan('09:00', {
      travelMinutes: 120,
      stopMinutes: 15,
      contingencyMinutes: 30,
      assemblyMinutes: 30,
    }),
    {
      allowance: 165,
      departure: '06:15',
      assembly: '05:45',
      previousDay: false,
    },
  );
  let t = trip();
  for (const id of ['avery', 'mia', 'sydney']) t = tv.setTraveler(t, id, { selection: 'selected' }, S);
  t = tv.setPlan(t, {
    nights: 2,
    athletesPerRoom: 2,
    budget: {
      entryFeeCents: 2500,
      transportCents: 85000,
      roomRateCents: 14500,
      mealPerDayCents: 5500,
      otherCents: 1500,
    },
  });
  assert.deepEqual(tv.lodging(t), { athleteRooms: 2, staffRooms: 1, rooms: 3, roomNights: 6 });
  const b = tv.tripBudget(t);
  assert.deepEqual(b.lines, { entries: 7500, transport: 85000, lodging: 87000, meals: 66000, other: 1500 });
  assert.equal(b.totalCents, 247000);
  assert.equal(b.perAthleteCents, 82333);
  assert.equal(tv.tripBudget(trip()).perAthleteCents, null);
});

test('trip equipment references the book; held items cannot be packed; closing needs returns and resolved exceptions', () => {
  const book = sampleEquipment();
  let t = tv.setTraveler(trip(), 'avery', { selection: 'selected' }, S);
  t = tv.addTripEquipment(t, book, 'EQ-000110', 2, S);
  t = tv.addTripEquipment(t, book, 'EQ-000124', 1, S);
  assert.throws(() => tv.addTripEquipment(t, book, 'EQ-000110', 1, S), /Already/);
  assert.throws(() => tv.packEquipment(t, book, 'EQ-000124', S), /Safety hold/);
  t = tv.packEquipment(t, book, 'EQ-000110', S);
  t = tv.addDisruption(
    t,
    { category: 'Transportation', description: 'Bus 20 minutes late', owner: 'Head Coach' },
    S,
  );
  for (const st of ['planning', 'approvalReview']) t = tv.advance(t, 'head', H);
  for (const st of ['authorized', 'preparation', 'active', 'returned', 'reconciliation'])
    t = tv.advance(t, 'head', H);
  assert.equal(t.state, 'reconciliation');
  assert.throws(() => tv.advance(t, 'head', H), /1 equipment lines not returned, 1 open exceptions/);
  t = tv.returnEquipment(t, 'EQ-000110', H);
  assert.throws(() => tv.resolveDisruption(t, 'dx-1', ' ', H), /how it was resolved/);
  t = tv.resolveDisruption(t, 'dx-1', 'Arrived 08:40; warm-up shortened', H);
  t = tv.advance(t, 'head', H);
  assert.equal(t.state, 'closed');
});

test('checkpoints: no record stays expected (never absent); exceptions need a note; only selected travelers', () => {
  let t = tv.setTraveler(
    tv.setTraveler(trip(), 'avery', { selection: 'selected' }, S),
    'mia',
    { selection: 'selected' },
    S,
  );
  t = tv.recordCheckpoint(t, 'Assembly', 'avery', 'present', S);
  assert.throws(() => tv.recordCheckpoint(t, 'Assembly', 'mia', 'exception', S), /Describe/);
  assert.throws(() => tv.recordCheckpoint(t, 'Assembly', 'sydney', 'present', S), /selected/);
  t = tv.recordCheckpoint(t, 'Assembly', 'mia', 'exception', S, 'Parent drop-off late');
  assert.deepEqual(tv.checkpointSummary(t, 'Assembly'), {
    expected: 1,
    present: 1,
    boarded: 0,
    arrived: 0,
    released: 0,
    exception: 1,
    total: 3,
  });
  assert.equal(tv.checkpointSummary(t, 'Boarding').expected, 3);
});
