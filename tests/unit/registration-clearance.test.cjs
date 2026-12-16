'use strict';
// EEF-011-O.2 gate: Registration & Compliance (TA-002) and Physicals & Clearance (TA-003).
// Requirement states stay independent and are never collapsed; exceptions never delete a requirement;
// only the authority's stand-in records dispositions; clearance holds published status only, missing or
// expired evidence is unresolved (never clear), a coach cannot extend a physical, review dates never lift
// restrictions, and assistant coaches see only their delegated groups.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const reg = require('../../lib/operations/registration.ts');
const cl = require('../../lib/operations/clearance.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const roster = repository.list();

test('applicability follows context and policy flags; the explorer and the seed use the same rule', () => {
  const b = reg.sampleRegistration(roster);
  const ids = (ctx, trip) => reg.applicable(b, ctx, trip).map((r) => r.id);
  assert.deepEqual(ids('returning', false), ['REQ-INFO', 'REQ-GUARD', 'REQ-POLICY', 'REQ-EMERG', 'REQ-ACAD']);
  assert.ok(ids('new', false).includes('REQ-INTAKE'));
  assert.ok(ids('transfer', false).includes('REQ-XFER') && !ids('transfer', false).includes('REQ-INTAKE'));
  assert.ok(ids('returning', true).includes('REQ-TRIP'));
  assert.ok(!reg.applicable({ ...b, guardianPolicy: false }, 'returning').some((r) => r.id === 'REQ-GUARD'));
  for (const a of roster) {
    const got = reg
      .obligationsFor(b, a.id)
      .map((o) => o.requirementId)
      .sort();
    assert.deepEqual(got, ids(b.contexts[a.id], false).sort());
  }
});

test('obligation states are independent; verified evidence past validity reads Expired', () => {
  const o = { athleteId: 'x', requirementId: 'r', state: 'verified', validUntil: '2027-07-01', history: [] };
  assert.equal(reg.effective(o, TODAY), 'expired');
  assert.equal(reg.effective({ ...o, validUntil: '2027-12-31' }, TODAY), 'verified');
  const b = reg.sampleRegistration(roster);
  const s = reg.athleteSummary(b, 'avery', TODAY);
  assert.equal(s.applicable, reg.obligationsFor(b, 'avery').length);
  assert.equal(s.verified + s.waived + s.outstanding, s.applicable);
});

test('progress vs dispositions: only the head coach verifies, returns need a note, verified is closed to progress', () => {
  let b = reg.sampleRegistration(roster);
  const o = b.obligations.find((x) => x.state === 'submitted');
  assert.throws(
    () => reg.recordProgress(b, o.athleteId, o.requirementId, 'verified', A),
    /review dispositions/,
  );
  assert.throws(
    () => reg.dispose(b, o.athleteId, o.requirementId, 'verify', '', 'assistant', A, TODAY),
    /verification authority/,
  );
  assert.throws(
    () => reg.dispose(b, o.athleteId, o.requirementId, 'return', ' ', 'head', H, TODAY),
    /correcting/,
  );
  b = reg.startReview(b, o.athleteId, o.requirementId, H);
  b = reg.dispose(b, o.athleteId, o.requirementId, 'verify', '', 'head', H, TODAY);
  const v = b.obligations.find((x) => x.athleteId === o.athleteId && x.requirementId === o.requirementId);
  assert.equal(v.state, 'verified');
  assert.equal(v.verifiedOn, TODAY);
  assert.ok(v.validUntil > TODAY);
  assert.throws(() => reg.recordProgress(b, o.athleteId, o.requirementId, 'inProgress', A), /new review/);
  assert.throws(
    () => reg.dispose(b, o.athleteId, o.requirementId, 'verify', '', 'head', H, TODAY),
    /no submitted evidence/,
  );
  assert.ok(v.history.length >= 3);
});

test('exceptions keep the requirement: approval waives, decline leaves the state; head coach decides with a basis', () => {
  let b = reg.sampleRegistration(roster);
  const o = b.obligations.find((x) => x.state === 'notStarted');
  assert.throws(() => reg.requestException(b, o.athleteId, o.requirementId, ' ', A), /reason/);
  b = reg.requestException(b, o.athleteId, o.requirementId, 'Late transfer of records', A);
  assert.equal(reg.exceptionQueue(b).length, 1);
  assert.throws(() => reg.requestException(b, o.athleteId, o.requirementId, 'again', A), /already/);
  assert.throws(
    () => reg.decideException(b, o.athleteId, o.requirementId, true, 'ok', 'assistant', A),
    /exception authority/,
  );
  assert.throws(() => reg.decideException(b, o.athleteId, o.requirementId, true, '', 'head', H), /basis/);
  const declined = reg.decideException(
    b,
    o.athleteId,
    o.requirementId,
    false,
    'Evidence obtainable',
    'head',
    H,
  );
  assert.equal(
    declined.obligations.find(
      (x) => x === o || (x.athleteId === o.athleteId && x.requirementId === o.requirementId),
    ).state,
    'notStarted',
  );
  b = reg.decideException(b, o.athleteId, o.requirementId, true, 'Policy section 4', 'head', H);
  const w = b.obligations.find((x) => x.athleteId === o.athleteId && x.requirementId === o.requirementId);
  assert.equal(w.state, 'waived');
  assert.ok(b.requirements.some((r) => r.id === o.requirementId));
  assert.equal(reg.exceptionQueue(b).length, 0);
});

test('authorization domains stay separate and never declare eligibility', () => {
  const b = reg.sampleRegistration(roster);
  const d = reg.domains(b, 'avery', TODAY, { state: 'verified', detail: 'x' });
  assert.deepEqual(
    d.map((x) => x.id),
    ['registration', 'roster', 'academic', 'medical', 'competition', 'event'],
  );
  assert.equal(d.find((x) => x.id === 'competition').state, 'notConnected');
  assert.ok(!JSON.stringify(d).toLowerCase().includes('eligible'));
});

test('clearance: missing, submitted, expired or pending evidence is unresolved; prohibitions win', () => {
  const b = cl.sampleClearance(roster);
  const by = (i) => b.records[i];
  assert.equal(cl.participation(by(0), 'practice', TODAY), 'clear');
  assert.equal(cl.participation(undefined, 'practice', TODAY), 'unresolved');
  assert.equal(cl.participation(by(7), 'practice', TODAY), 'unresolved');
  assert.equal(cl.participation(by(12), 'practice', TODAY), 'unresolved');
  assert.equal(cl.docState(by(5), TODAY), 'expired');
  assert.equal(cl.participation(by(5), 'practice', TODAY), 'unresolved');
  assert.equal(cl.participation(by(10), 'practice', TODAY), 'prohibited');
  assert.equal(cl.participation(by(16), 'practice', TODAY), 'restricted');
  assert.equal(cl.participation(by(16), 'competition', TODAY), 'restricted');
  assert.equal(cl.participation({ ...by(0), quality: 'stale' }, 'practice', TODAY), 'unresolved');
  assert.equal(cl.participation({ ...by(0), competition: 'prohibited' }, 'competition', TODAY), 'prohibited');
  assert.equal(cl.participation({ ...by(0), competition: 'prohibited' }, 'practice', TODAY), 'clear');
});

test('a coach cannot extend a physical; verification needs submitted documentation, authority and reference', () => {
  let b = cl.sampleClearance(roster);
  const id = roster[5].id; // expired
  const p = { examDate: '2027-07-12', expires: '2028-07-12', authority: 'Clinic', reference: 'PE-9' };
  assert.throws(() => cl.verifyPhysical(b, id, p, 'head', H), /extend a physical/);
  b = cl.recordSubmitted(b, id, H, TODAY);
  assert.throws(() => cl.verifyPhysical(b, id, p, 'assistant', A), /head coach/);
  assert.throws(() => cl.verifyPhysical(b, id, { ...p, reference: '' }, 'head', H), /reference/);
  assert.throws(
    () => cl.verifyPhysical(b, id, { ...p, expires: '2027-07-01' }, 'head', H),
    /after the examination/,
  );
  b = cl.verifyPhysical(b, id, p, 'head', H);
  const c = b.records.find((x) => x.athleteId === id);
  assert.equal(cl.docState(c, TODAY), 'verified');
  assert.equal(c.superseded.length, 1);
  assert.equal(c.physical.expires, '2028-07-12');
  assert.throws(() => cl.recordSubmitted(cl.sampleClearance(roster), roster[0].id, H, TODAY), /already/);
});

test('restrictions: published by the authority, never lifted by a review date, lifted only with authority and reference', () => {
  let b = cl.sampleClearance(roster);
  const id = roster[10].id;
  const c = b.records.find((x) => x.athleteId === id);
  const r = cl.activeRestrictions(c)[0];
  assert.ok(r.reviewOn < '2027-07-20');
  assert.equal(cl.participation(c, 'practice', '2027-08-30'), 'prohibited');
  assert.throws(
    () => cl.liftRestriction(b, id, r.id, { authority: 'SM', reference: '' }, 'head', H),
    /reference/,
  );
  assert.throws(
    () => cl.liftRestriction(b, id, r.id, { authority: 'SM', reference: 'L-1' }, 'assistant', A),
    /head coach/,
  );
  b = cl.liftRestriction(b, id, r.id, { authority: 'SM', reference: 'L-1' }, 'head', H);
  const after = b.records.find((x) => x.athleteId === id);
  assert.equal(cl.activeRestrictions(after).length, 0);
  assert.equal(after.restrictions.length, 1, 'the lifted restriction is kept');
  assert.equal(
    cl.participation(after, 'practice', TODAY),
    'restricted',
    'the restricted scope stays until a new determination',
  );
  assert.throws(
    () =>
      cl.addRestriction(
        b,
        id,
        {
          dimension: 'activity',
          limitation: '',
          noRunning: false,
          effective: TODAY,
          reviewOn: null,
          authority: 'SM',
        },
        'head',
        H,
      ),
    /limitation/,
  );
  assert.throws(
    () =>
      cl.recordDetermination(
        b,
        id,
        {
          determination: 'unrestricted',
          practice: 'restricted',
          competition: 'unrestricted',
          authority: 'SM',
        },
        'head',
        H,
      ),
    /cannot carry a restricted scope/,
  );
  b = cl.recordDetermination(
    b,
    id,
    { determination: 'unrestricted', practice: 'unrestricted', competition: 'unrestricted', authority: 'SM' },
    'head',
    H,
  );
  assert.equal(
    cl.participation(
      b.records.find((x) => x.athleteId === id),
      'practice',
      TODAY,
    ),
    'clear',
  );
});

test('renewal is calendar arithmetic with reminder windows; delegated scope for assistant coaches', () => {
  const b = cl.sampleClearance(roster);
  const r = cl.renewal(b.records[1], TODAY);
  assert.equal(r.expires, '2027-08-01');
  assert.equal(r.daysLeft, 19);
  assert.equal(r.window, 30);
  assert.deepEqual(
    r.reminders.find((x) => x.days === 45),
    { days: 45, date: '2027-06-17' },
  );
  assert.equal(cl.renewal({ ...b.records[0], physical: null }, TODAY), null);
  const asst = { role: 'assistant', groups: ['Girls G3', 'Girls G4'] };
  assert.equal(cl.inScope(asst, 'Girls G3'), true);
  assert.equal(cl.inScope(asst, 'Boys G1'), false);
  assert.equal(cl.inScope({ role: 'head' }, 'Boys G1'), true);
});

test('Operations Home: registration and clearance become connected dimensions and count-only priorities', () => {
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster,
    today: TODAY,
    team: 'all',
    registration: reg.sampleRegistration(roster),
    clearance: cl.sampleClearance(roster),
  };
  const d = Object.fromEntries(home.readiness(x).map((z) => [z.id, z]));
  assert.ok(!d.registration.planned && d.registration.applicable > 200);
  assert.ok(!d.clearance.planned);
  assert.equal(d.clearance.applicable, 48);
  assert.ok(d.clearance.verified < 48);
  assert.equal(d.compliance.planned, 'TA-013');
  const ps = home.opsPriorities(x, home.normalizeHome(home.sampleHome()));
  const by = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(by['cl-expired'].level, 'immediate');
  assert.equal(by['cl-expiring'].level, 'dueSoon');
  assert.equal(by['reg-deadline'].level, 'dueSoon');
  assert.equal(by['reg-review'].level, 'verification');
  for (const p of ps.filter((z) => z.area === 'clearance'))
    assert.ok(
      !roster.some((a) => p.title.includes(a.name) || p.detail.includes(a.name)),
      'no athlete names in clearance priorities',
    );
  const old = {
    ...home.sampleHome(),
    assignments: home.sampleHome().assignments.filter((a) => a.area === 'equipment'),
  };
  assert.deepEqual(
    home.normalizeHome(old).assignments.map((a) => a.area),
    home.AREAS,
  );
});
