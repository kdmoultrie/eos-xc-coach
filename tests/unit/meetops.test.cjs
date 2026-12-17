'use strict';
// EEF-011-TA.3 gate: Competition & Meet Operations (TA-007). Registration and entries stay distinct;
// submitted is never accepted; entries follow the lineup but submitted ones are kept (revision pending);
// dependencies stay separate and a fee balance is never one; scratches keep the original entry and cannot
// override a prohibition; results are versioned, a missing result is never DNS, and reconciliation is
// not validation.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const mo = require('../../lib/competition/meetops.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const meet = { id: 'c1', name: 'Season Opener', date: '2027-08-28' };
const lineup = { avery: 'varsity', sydney: 'varsity', mia: 'jv', jordan: 'notEntered' };

function submitted() {
  let m = mo.syncEntries(mo.newMeetOps(meet), lineup, H);
  m = mo.setRegistration(m, 'preparing', '', 'assistant', A);
  m = mo.setRegistration(m, 'submitted', 'REG-77', 'assistant', A);
  m = mo.prepareEntries(m, A);
  return mo.submitEntries(m, 'ENTRY-12', A);
}

test('new meet defaults and entries from the lineup', () => {
  const m0 = mo.newMeetOps(meet);
  assert.equal(m0.registration.deadline, '2027-08-18');
  assert.equal(m0.registration.state, 'notStarted');
  const m = mo.syncEntries(m0, lineup, H);
  assert.deepEqual(Object.keys(m.entries).sort(), ['avery', 'mia', 'sydney']);
  assert.equal(m.entries.mia.level, 'jv');
  assert.ok(Object.values(m.entries).every((e) => e.state === 'draft'));
  assert.equal(mo.syncEntries(m, lineup, H), m, 'no change returns the same record');
});

test('registration and entry submission are distinct and need evidence', () => {
  let m = mo.syncEntries(mo.newMeetOps(meet), lineup, H);
  assert.throws(() => mo.prepareEntries(m, A), /registration/);
  m = mo.setRegistration(m, 'preparing', '', 'assistant', A);
  assert.throws(() => mo.setRegistration(m, 'submitted', ' ', 'assistant', A), /submission evidence/);
  assert.throws(() => mo.setRegistration(m, 'confirmed', 'X', 'head', H), /submission before/);
  m = mo.prepareEntries(m, A);
  assert.throws(() => mo.submitEntries(m, 'E', A), /registration as submitted/);
  m = mo.setRegistration(m, 'submitted', 'REG-77', 'assistant', A);
  assert.throws(() => mo.setRegistration(m, 'confirmed', 'ORG-1', 'assistant', A), /head coach/);
  assert.throws(() => mo.submitEntries(m, '', A), /evidence/);
  m = mo.submitEntries(m, 'ENTRY-12', A);
  assert.ok(
    Object.values(m.entries).every((e) => e.state === 'submitted'),
    'submitted, not accepted',
  );
  m = mo.setRegistration(m, 'confirmed', 'ORG-1', 'head', H);
  assert.equal(m.registration.state, 'confirmed');
  assert.equal(m.registration.history.length, 3);
});

test('organizer dispositions: head coach with a reference; only submitted entries change', () => {
  let m = submitted();
  assert.throws(
    () => mo.recordEntryDisposition(m, ['avery'], 'accepted', 'LIST', 'assistant', A),
    /head coach/,
  );
  assert.throws(() => mo.recordEntryDisposition(m, ['avery'], 'accepted', '', 'head', H), /reference/);
  m = mo.recordEntryDisposition(m, ['avery', 'sydney'], 'accepted', 'LIST-1', 'head', H);
  m = mo.recordEntryDisposition(m, ['mia'], 'waitlisted', 'LIST-1', 'head', H);
  assert.deepEqual([m.entries.avery.state, m.entries.mia.state], ['accepted', 'waitlisted']);
  assert.throws(() => mo.recordEntryDisposition(m, ['avery'], 'accepted', 'L', 'head', H), /No submitted/);
});

test('removing a submitted athlete from the lineup keeps the entry as revision pending', () => {
  let m = submitted();
  m = mo.syncEntries(m, { ...lineup, mia: 'notEntered' }, H);
  assert.equal(m.entries.mia.state, 'revisionPending');
  let d = mo.syncEntries(mo.newMeetOps(meet), lineup, H);
  d = mo.syncEntries(d, { avery: 'varsity' }, H);
  assert.deepEqual(Object.keys(d.entries), ['avery'], 'drafts simply leave');
});

test('dependencies stay separate; a prohibition blocks; acceptance is not authorization', () => {
  const base = {
    registration: { state: 'verified', detail: 'ok' },
    medical: 'clear',
    medicalNote: 'No recorded restriction',
    entry: { level: 'varsity', state: 'accepted', history: [] },
    travel: { state: 'satisfied', detail: 'ok' },
    lineupAuthorized: false,
  };
  const d = mo.dependencies(base);
  assert.deepEqual(
    d.map((x) => x.id),
    ['registration', 'medical', 'entry', 'travel', 'lineup'],
  );
  assert.equal(d.find((x) => x.id === 'lineup').state, 'pending');
  assert.ok(!d.some((x) => /fee|balance|dues/i.test(x.label)));
  assert.equal(
    mo.dependencies({ ...base, medical: 'prohibited' }).find((x) => x.id === 'medical').state,
    'blocked',
  );
  assert.equal(
    mo.dependencies({ ...base, medical: 'unresolved' }).find((x) => x.id === 'medical').state,
    'pending',
  );
  assert.equal(
    mo.dependencies({ ...base, entry: { ...base.entry, state: 'submitted' } }).find((x) => x.id === 'entry')
      .state,
    'pending',
  );
});

test('scratches: proposed → approved → submitted → acknowledged; original kept; prohibition cannot be overridden', () => {
  let m = mo.recordEntryDisposition(submitted(), ['avery', 'sydney'], 'accepted', 'L', 'head', H);
  assert.throws(() => mo.requestScratch(m, 'jordan', null, 'x', null, A), /submitted or accepted/);
  assert.throws(() => mo.requestScratch(m, 'avery', null, ' ', null, A), /reason/);
  assert.throws(() => mo.requestScratch(m, 'avery', 'emma', 'Ill', 'prohibited', A), /cannot override/);
  assert.throws(() => mo.requestScratch(m, 'avery', 'sydney', 'Ill', 'clear', A), /already has an entry/);
  m = mo.requestScratch(m, 'avery', 'demo-1', 'Ill', 'clear', A);
  const id = m.scratches[0].id;
  assert.throws(() => mo.requestScratch(m, 'avery', null, 'again', null, A), /already in progress/);
  assert.throws(() => mo.submitScratch(m, id, 'S', A), /Approve/);
  assert.throws(() => mo.approveScratch(m, id, 'assistant', A), /head coach/);
  m = mo.approveScratch(m, id, 'head', H);
  m = mo.submitScratch(m, id, 'SCR-REF', A);
  assert.throws(() => mo.cancelScratch(m, id, A), /organizer/);
  assert.equal(m.entries.avery.state, 'accepted', 'the original stands until acknowledged');
  m = mo.recordScratchDisposition(m, id, true, 'ORG-ACK', 'head', H);
  assert.equal(m.entries.avery.state, 'scratched');
  assert.equal(m.entries['demo-1'].state, 'accepted');
  assert.equal(m.entries['demo-1'].level, 'varsity');
  assert.ok(m.entries.avery.history.length >= 3);
  assert.equal(
    mo.syncEntries(m, lineup, H).entries['demo-1'].state,
    'accepted',
    'an acknowledged substitute is not marked for revision',
  );
});

test('results: versioned; corrections supersede; disputes hold; missing is pending, never DNS', () => {
  let m = mo.recordEntryDisposition(submitted(), ['avery', 'sydney'], 'accepted', 'L', 'head', H);
  assert.equal(mo.reconcile(m.results.avery, 1201.4), 'pending');
  assert.throws(
    () =>
      mo.addResult(
        m,
        'avery',
        { cls: 'organizerPublished', status: 'finished', seconds: 1200, place: 5, source: 'x' },
        'assistant',
        A,
      ),
    /head coach/,
  );
  assert.throws(
    () =>
      mo.addResult(
        m,
        'avery',
        { cls: 'organizerPublished', status: 'finished', seconds: null, place: 5, source: 'x' },
        'head',
        H,
      ),
    /needs a time/,
  );
  assert.throws(
    () =>
      mo.addResult(
        m,
        'avery',
        { cls: 'organizerPublished', status: 'dns', seconds: 10, place: null, source: 'x' },
        'head',
        H,
      ),
    /Only a finish/,
  );
  assert.throws(
    () =>
      mo.addResult(
        m,
        'avery',
        { cls: 'officialCorrected', status: 'finished', seconds: 1200, place: 5, source: 'x' },
        'head',
        H,
      ),
    /supersedes a published/,
  );
  m = mo.addResult(
    m,
    'avery',
    { cls: 'timingProvisional', status: 'finished', seconds: 1199.0, place: null, source: 'Timer' },
    'head',
    H,
  );
  assert.equal(mo.officialOf(m.results.avery).version, null);
  assert.equal(mo.reconcile(m.results.avery, 1201.4), 'pending');
  m = mo.addResult(
    m,
    'avery',
    { cls: 'organizerPublished', status: 'finished', seconds: 1200.9, place: 5, source: 'Results PDF' },
    'head',
    H,
  );
  assert.equal(mo.reconcile(m.results.avery, 1201.4), 'matched');
  assert.equal(mo.reconcile(m.results.avery, 1210), 'different');
  assert.equal(mo.reconcile(m.results.avery, null), 'noCoachRecord');
  m = mo.addResult(
    m,
    'avery',
    { cls: 'officialCorrected', status: 'finished', seconds: 1205, place: 6, source: 'Correction' },
    'head',
    H,
  );
  assert.equal(mo.officialOf(m.results.avery).version.seconds, 1205);
  m = mo.addResult(
    m,
    'avery',
    { cls: 'disputed', status: 'finished', seconds: 1201, place: 5, source: 'Team protest' },
    'head',
    H,
  );
  assert.equal(mo.reconcile(m.results.avery, 1201.4), 'disputed');
  assert.equal(m.results.avery.length, 4);
});

test('costs and closeout: open items stay listed', () => {
  let m = submitted();
  assert.deepEqual(mo.entryCost(m), { counted: 3, entries: 4500, team: 5000, total: 9500 });
  assert.throws(() => mo.closeMeet(m, {}, 'assistant', A), /head coach/);
  m = mo.tickCloseout(m, 'Coaching handoff', true, H);
  m = mo.closeMeet(m, { 'Entries reconciled': false, 'Travel closed': true }, 'head', H);
  assert.ok(m.closed.open.includes('Entries reconciled'));
  assert.ok(!m.closed.open.includes('Coaching handoff') && !m.closed.open.includes('Travel closed'));
  assert.throws(() => mo.closeMeet(m, {}, 'head', H), /already/);
});

test('Operations Home: meet priorities from the records', () => {
  let m = submitted();
  m = mo.requestScratch(
    mo.recordEntryDisposition(m, ['avery'], 'accepted', 'L', 'head', H),
    'avery',
    null,
    'Ill',
    null,
    A,
  );
  const late = { ...mo.newMeetOps({ id: 'c2', name: 'Invite', date: '2027-07-25' }), competitionId: 'c2' };
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [
      { id: 'c1', name: 'Season Opener', date: '2027-08-28', priority: 'C' },
      { id: 'c2', name: 'Invite', date: '2027-07-25', priority: 'B' },
    ],
    lineups: [],
    roster: repository.list(),
    today: TODAY,
    team: 'all',
    meetops: { id: 'meetops', meets: { c1: m, c2: late } },
  };
  const by = Object.fromEntries(
    home.opsPriorities(x, home.normalizeHome(home.sampleHome())).map((p) => [p.id, p]),
  );
  assert.equal(by['meet-reg-c2'].level, 'dueSoon', 'deadline 2027-07-15 is two days away');
  assert.ok(!by['meet-reg-c1'], 'deadline 2027-08-18 is beyond 14 days');
  assert.equal(by['meet-entries-c1'].level, 'verification');
  assert.match(by['meet-entries-c1'].title, /2 entries/);
  assert.equal(by['meet-scratch-c1'].level, 'dueSoon');
});
