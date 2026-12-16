'use strict';
// EEF-011-TA.1 gate: Staff & Credential Management (TA-010). Seven dimensions stay independent; evidence,
// verification and validity are separate (no expiration is Unknown unless a no-expiry rule is recorded);
// nobody verifies their own credential; renewals never extend validity; screening is a head-coach
// disposition only; delegation is time-limited, qualified and never carries reserved authority.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const st = require('../../lib/operations/staff.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { TRAINING_GROUPS } = require('../../lib/planning/practice.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const roster = repository.list();
const get = (b, id) => b.members.find((m) => m.id === id);

test('validity: current, approaching (60 days), expired, and Unknown without a recorded no-expiry rule', () => {
  const c = { expires: '2027-12-31' };
  assert.equal(st.validity(c, TODAY), 'current');
  assert.equal(st.validity({ expires: '2027-08-01' }, TODAY), 'approaching');
  assert.equal(st.validity({ expires: '2027-07-01' }, TODAY), 'expired');
  assert.equal(st.validity({ expires: null }, TODAY), 'unknown');
  assert.equal(st.validity({ expires: null, noExpiry: 'Program policy' }, TODAY), 'current');
});

test('qualification: only a verified, current credential satisfies a role requirement', () => {
  const b = st.sampleStaff();
  const q = (id) => Object.fromEntries(st.qualification(get(b, id), TODAY).map((r) => [r.category, r]));
  assert.ok(Object.values(q('coach-head')).every((r) => r.ok));
  assert.equal(q('coach-asst').emergency.ok, false);
  assert.match(q('coach-asst').emergency.reason, /expired/);
  assert.match(q('st-ortiz').safeguarding.reason, /Not verified/);
  assert.match(q('st-bell').strength.reason, /unknown/);
  assert.equal(q('st-fox').safeguarding.reason, 'No credential on file');
  assert.equal(q('st-shah').coaching, undefined, 'athletic trainer has no coaching requirement');
});

test('credentials: evidence then verification with a source; nobody verifies their own; only the head coach', () => {
  let b = st.sampleStaff();
  assert.throws(
    () =>
      st.addCredential(
        b,
        'st-fox',
        {
          category: 'safeguarding',
          name: '',
          issuer: 'x',
          identifier: '',
          issued: '2027-07-01',
          expires: null,
        },
        A,
      ),
    /name and issuer/,
  );
  assert.throws(
    () =>
      st.addCredential(
        b,
        'st-fox',
        {
          category: 'safeguarding',
          name: 'YP',
          issuer: 'x',
          identifier: '',
          issued: '2027-07-01',
          expires: '2027-06-01',
        },
        A,
      ),
    /after the issue date/,
  );
  b = st.addCredential(
    b,
    'st-fox',
    {
      category: 'safeguarding',
      name: 'Youth protection',
      issuer: 'Provider',
      identifier: '',
      issued: '2027-07-01',
      expires: '2028-07-01',
    },
    A,
  );
  const c = get(b, 'st-fox').credentials.at(-1);
  assert.deepEqual([c.evidence, c.verification], ['submitted', 'unreviewed']);
  assert.equal(
    st.qualification(get(b, 'st-fox'), TODAY).find((r) => r.category === 'safeguarding').ok,
    false,
  );
  assert.throws(
    () => st.verifyCredential(b, 'st-fox', c.id, 'verified', 'lookup', 'assistant', A),
    /head coach/,
  );
  assert.throws(() => st.verifyCredential(b, 'st-fox', c.id, 'verified', ' ', 'head', H), /source/);
  assert.throws(
    () => st.verifyCredential(b, 'coach-head', 'CR-coach-head-2', 'verified', 'lookup', 'head', H),
    /own credential/,
  );
  b = st.verifyCredential(b, 'st-fox', c.id, 'verified', 'Provider registry', 'head', H);
  assert.equal(st.qualification(get(b, 'st-fox'), TODAY).find((r) => r.category === 'safeguarding').ok, true);
  assert.throws(
    () => st.verifyCredential(b, 'st-hart', 'CR-st-hart-1', 'verified', 'x', 'head', H),
    /Evidence must be submitted/,
  );
});

test('renewal steps never extend validity', () => {
  let b = st.sampleStaff();
  b = st.setRenewal(b, 'coach-asst', 'CR-coach-asst-4', 'confirmed', H);
  const c = get(b, 'coach-asst').credentials.find((x) => x.id === 'CR-coach-asst-4');
  assert.equal(c.renewal, 'confirmed');
  assert.equal(st.validity(c, TODAY), 'expired');
});

test('screening: head coach only, provider required, disposition only', () => {
  let b = st.sampleStaff();
  assert.throws(() => st.setScreening(b, 'st-fox', 'completed', 'District', null, 'assistant'), /head coach/);
  assert.throws(() => st.setScreening(b, 'st-fox', 'pending', '', null, 'head'), /provider/);
  b = st.setScreening(b, 'st-fox', 'pending', 'District office', null, 'head');
  assert.deepEqual(Object.keys(get(b, 'st-fox').screening).sort(), ['provider', 'reviewOn', 'state']);
});

test('delegation: head coach only, not to self, active staff, ≤30 days, qualified for supervision; revocation kept', () => {
  let b = st.sampleStaff();
  const d = {
    to: 'st-ortiz',
    scope: 'practiceSupervision',
    start: '2027-07-14',
    end: '2027-07-18',
    purpose: 'Cover',
  };
  assert.throws(() => st.delegate(b, d, 'assistant', A), /head coach/);
  assert.throws(() => st.delegate(b, { ...d, to: 'coach-head' }, 'head', H), /someone else/);
  assert.throws(() => st.delegate(b, { ...d, to: 'st-hart' }, 'head', H), /active staff/);
  assert.throws(() => st.delegate(b, { ...d, end: '2027-09-01' }, 'head', H), /30 days/);
  assert.throws(() => st.delegate(b, { ...d, purpose: '' }, 'head', H), /purpose/);
  assert.throws(() => st.delegate(b, { ...d, to: 'coach-asst' }, 'head', H), /emergency preparation/);
  b = st.delegate(b, d, 'head', H);
  assert.equal(st.activeDelegations(b, '2027-07-15').length, 2);
  assert.equal(st.activeDelegations(b, TODAY).length, 1, 'scheduled delegations are not yet in effect');
  assert.throws(() => st.revoke(b, 'DEL-2', '', 'head', H), /reason/);
  b = st.revoke(b, 'DEL-2', 'Head coach back', 'head', H);
  assert.equal(st.activeDelegations(b, '2027-07-15').length, 1);
  assert.equal(b.delegations.length, 2);
  assert.ok(
    st.RESERVED.includes('Trip authorization') && st.RESERVED.includes('Clinical or medical decisions'),
  );
});

test('coverage, concurrent load and the conflict checker', () => {
  const b = st.sampleStaff();
  const cov = st.coverage(b, roster, TRAINING_GROUPS, 15);
  assert.equal(cov.length, 8);
  assert.equal(
    cov.reduce((n, c) => n + c.athletes, 0),
    48,
  );
  assert.ok(cov.every((c) => c.coaches.length >= 1));
  assert.equal(cov.filter((c) => !c.backups.length).length, 2);
  assert.equal(st.coverage(b, roster, TRAINING_GROUPS, 3).find((c) => c.group === 'Girls G2').extraSlots, 2);
  const head = st.load(b, roster).find((l) => l.id === 'coach-head');
  assert.equal(head.athletes, 24);
  assert.deepEqual(st.conflict([900, 1020], 960, 90, 30), {
    end: 1050,
    overlap: true,
    tooClose: false,
    ok: false,
  });
  assert.equal(st.conflict([900, 1020], 1035, 60, 30).tooClose, true);
  assert.equal(st.conflict([900, 1020], 1050, 60, 30).ok, true);
  const c2 = st.assignGroups(b, 'st-bell', [], ['Boys G1'], 'head');
  assert.throws(() => st.assignGroups(b, 'st-fox', ['Boys G1'], [], 'head'), /does not supervise/);
  assert.throws(() => st.assignGroups(b, 'st-bell', [], [], 'assistant'), /head coach/);
  assert.equal(st.coverage(c2, roster, TRAINING_GROUPS, 15).filter((c) => !c.backups.length).length, 3);
});

test('readiness dimensions stay separate; Home connects Staff credentials with no screening names', () => {
  const b = st.sampleStaff();
  const dims = st.readinessDims(b, roster, TRAINING_GROUPS, TODAY);
  assert.deepEqual(
    dims.map((d) => d.id),
    [
      'evidence',
      'verification',
      'qualification',
      'screening',
      'onboarding',
      'responsibility',
      'continuity',
      'delegation',
    ],
  );
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster,
    today: TODAY,
    team: 'all',
    staff: b,
  };
  const d = home.readiness(x).find((z) => z.id === 'credentials');
  assert.ok(!d.planned);
  assert.equal(d.applicable, dims.find((z) => z.id === 'qualification').applicable);
  const ps = home.opsPriorities(x, home.normalizeHome(home.sampleHome()));
  const by = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(by['staff-exp-CR-coach-asst-4'].level, 'immediate');
  assert.equal(by['staff-soon-CR-coach-asst-2'].level, 'dueSoon');
  assert.equal(by['staff-verify'].level, 'verification');
  assert.equal(by['staff-screening'].level, 'verification');
  assert.ok(!/Ortiz|Fox|Bell/.test(by['staff-screening'].title + by['staff-screening'].detail));
  assert.equal(by['staff-continuity'].level, 'recommended');
});
