'use strict';
// EEF-011-TA.7 gate: Team Communication (TA-012), coach and staff side; nothing is sent. Audiences resolve
// from relationships with reasons for every exclusion; approval binds version, audience and channels and
// lapses on material change; publication is not delivery; scheduled dispatch revalidates (expired approval,
// superseded source); evidence moves in order and retries are bounded; acknowledgments bind versions;
// corrections cancel queued dispatches without recalling delivered ones; private adult-to-minor messaging is
// restricted; joining a conversation grants no history; promotional needs its own consent; no score.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../../lib/operations/communications.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const m = (b, id) => b.messages.find((x) => x.id === id);
const ALL = { groups: 'all', athletes: true, families: true, staff: true, individuals: [] };

test('audience: relationships not contact lists; a sibling guardian is one person; exclusions keep reasons', () => {
  const b = c.sampleCommunications();
  const r = c.resolveAudience(b, { audience: ALL, category: 'team' });
  assert.equal(r.references, 58);
  assert.equal(r.unique, 57);
  assert.equal(r.recipients.length, 56);
  assert.deepEqual(r.exclusions, [{ id: 'G-sydney', reason: 'Family relationship not verified' }]);
  const b2 = c.setPersonFlag(b, 'demo-9', 'active', false);
  assert.ok(
    c
      .resolveAudience(b2, { audience: ALL, category: 'team' })
      .exclusions.some((e) => e.id === 'demo-9' && /active/.test(e.reason)),
  );
  const promo = c.resolveAudience(b, {
    audience: { ...ALL, athletes: false, staff: false },
    category: 'fundraising',
  });
  assert.deepEqual(
    promo.recipients.map((x) => x.id),
    ['G-avery'],
  );
  assert.ok(promo.exclusions.every((e) => /promotional|not verified/.test(e.reason)));
});

test('drafts: subject, body and channels needed; an empty audience cannot go to review', () => {
  let b = c.sampleCommunications();
  const d = {
    subject: 'x',
    body: 'y',
    category: 'team',
    audience: { ...ALL, athletes: false, families: false, staff: false },
    channels: ['inApp'],
    ackRequired: false,
  };
  assert.throws(() => c.createMessage(b, { ...d, subject: '' }, A), /subject/);
  assert.throws(() => c.createMessage(b, { ...d, channels: [] }, A), /channel/);
  b = c.createMessage(b, d, A);
  assert.throws(() => c.submitForReview(b, 'MSG-6', A), /nobody/);
});

test('approval binds version, audience and channels; material changes lapse it; head coach only; sensitive needs a reference', () => {
  let b = c.sampleCommunications();
  assert.throws(() => c.approve(b, 'MSG-1', '', 'assistant', A), /head coach/);
  b = c.approve(b, 'MSG-1', '', 'head', H);
  assert.equal(m(b, 'MSG-1').approval.version, 1);
  assert.throws(() => c.publish(b, 'MSG-1', 'assistant', TODAY, A), /head coach/);
  const one = m(b, 'MSG-1');
  b = c.editMessage(
    b,
    'MSG-1',
    { subject: one.subject, body: one.body, audience: one.audience, channels: one.channels },
    A,
  );
  assert.equal(m(b, 'MSG-1').state, 'approved', 'no material change keeps approval');
  b = c.editMessage(
    b,
    'MSG-1',
    { subject: one.subject, body: one.body, audience: one.audience, channels: ['inApp'] },
    A,
  );
  assert.equal(m(b, 'MSG-1').state, 'draft');
  assert.equal(m(b, 'MSG-1').approval, null);
  assert.equal(m(b, 'MSG-1').versions.length, 2);
  b = c.createMessage(
    b,
    {
      subject: 'Fee notice',
      body: 'b',
      category: 'finance',
      audience: { ...ALL, staff: false },
      channels: ['inApp'],
      ackRequired: false,
    },
    A,
  );
  b = c.submitForReview(b, 'MSG-6', A);
  assert.throws(() => c.approve(b, 'MSG-6', '', 'head', H), /restricted review/);
  b = c.createMessage(
    b,
    {
      subject: 'Storm',
      body: 'b',
      category: 'emergency',
      audience: ALL,
      channels: ['inApp'],
      ackRequired: false,
    },
    A,
  );
  b = c.submitForReview(b, 'MSG-7', A);
  assert.throws(() => c.approve(b, 'MSG-7', '', 'head', H), /not an emergency authority/);
});

test('publication resolves the audience again, queues dispatches per eligible channel and is not delivery', () => {
  let b = c.sampleCommunications();
  b = c.publish(b, 'MSG-2', 'head', TODAY, H);
  const p = m(b, 'MSG-2');
  assert.equal(p.state, 'published');
  assert.ok(p.dispatches.every((d) => d.state === 'queued'));
  assert.ok(p.snapshot.exclusions.some((e) => /SMS/.test(e.reason)));
  assert.equal(new Set(p.dispatches.map((d) => d.id)).size, p.dispatches.length, 'unique dispatch ids');
  assert.throws(() => c.publish(b, 'MSG-2', 'head', TODAY, H), /approved/);
  const late = c.sampleCommunications();
  assert.throws(() => c.publish(late, 'MSG-2', 'head', '2027-07-17', H), /expired/);
});

test('scheduled dispatch revalidates: expired approval and superseded source block it; valid ones publish', () => {
  let b = c.sampleCommunications();
  let r = c.runSchedule(b, '2027-07-14T08:00', H);
  assert.equal(m(r.book, 'MSG-4').state, 'blocked');
  assert.match(r.results.find((x) => x.id === 'MSG-4').result, /expired/);
  assert.equal(m(r.book, 'MSG-3').state, 'published');
  b = c.markSourceSuperseded(c.sampleCommunications(), 'MSG-2', H);
  assert.throws(() => c.publish(b, 'MSG-2', 'head', TODAY, H), /superseded/);
  assert.equal(c.runSchedule(c.sampleCommunications(), '2027-07-12T00:00', H).results.length, 0);
});

test('evidence in order; read only after delivery; bounded retries on the same dispatch', () => {
  let b = c.sampleCommunications();
  const id = 'MSG-5-v1-jordan-email';
  assert.throws(() => c.recordEvidence(b, 'MSG-5', 'MSG-5-v1-jordan-inApp', 'read', H), /cannot become/);
  b = c.retry(b, 'MSG-5', id, H);
  b = c.recordEvidence(b, 'MSG-5', id, 'failed', H);
  b = c.retry(b, 'MSG-5', id, H);
  b = c.recordEvidence(b, 'MSG-5', id, 'failed', H);
  assert.throws(() => c.retry(b, 'MSG-5', id, H), /limit/);
  assert.equal(
    m(b, 'MSG-5').dispatches.filter((d) => d.personId === 'jordan' && d.channel === 'email').length,
    1,
  );
});

test('acknowledgments bind recipients and version, duplicates reconciled; nonresponse is just pending', () => {
  let b = c.sampleCommunications();
  assert.deepEqual(c.ackStatus(m(b, 'MSG-5')), { required: 7, received: 2, pending: 5 });
  assert.throws(() => c.recordAck(b, 'MSG-5', 'avery', H), /Already/);
  assert.throws(() => c.recordAck(b, 'MSG-5', 'demo-20', H), /recipient/);
  b = c.recordAck(b, 'MSG-5', 'jordan', H);
  assert.equal(c.ackStatus(m(b, 'MSG-5')).received, 3);
});

test('correction: linked new draft; queued dispatches cancelled; delivered ones not recalled; prior acks kept', () => {
  let b = c.sampleCommunications();
  assert.throws(() => c.correct(b, 'MSG-5', '', H), /correction/);
  b = c.correct(b, 'MSG-5', 'Pickup moved to 5 p.m.', H);
  const o = m(b, 'MSG-5');
  const n = b.messages.find((x) => x.correctionOf === 'MSG-5');
  assert.equal(o.state, 'corrected');
  assert.ok(o.dispatches.some((d) => d.state === 'cancelled'));
  assert.ok(
    o.dispatches.some((d) => d.state === 'delivered'),
    'delivered stays delivered',
  );
  assert.equal(o.acks.length, 2);
  assert.equal(n.state, 'draft');
  assert.match(n.subject, /^Correction: /);
  assert.throws(() => c.cancel(b, 'MSG-5', 'x', H), /corrected, not cancelled/);
});

test('conversations: adult-to-minor private messaging restricted; guardian needed; history before joining hidden', () => {
  let b = c.sampleCommunications();
  assert.throws(() => c.startDirect(b, 'coach-asst', ['avery'], 'Workout'), /restricted/);
  assert.throws(() => c.setMinorPolicy(b, 'guardianIncluded', 'assistant'), /head coach/);
  b = c.setMinorPolicy(b, 'guardianIncluded', 'head');
  assert.throws(() => c.startDirect(b, 'coach-asst', ['sydney', 'G-sydney'], 'Plan'), /verified guardian/);
  b = c.startDirect(b, 'coach-asst', ['avery', 'G-avery'], 'Plan');
  assert.equal(b.conversations.at(-1).kind, 'family');
  const staff = b.conversations.find((x) => x.id === 'CONV-3');
  assert.equal(c.visiblePosts(staff, 'staff-trainer').length, 1);
  assert.equal(c.visiblePosts(staff, 'coach-head').length, 2);
  assert.throws(() => c.reply(b, 'CONV-2', 'G-avery', 'hi', H), /members/);
  assert.throws(() => c.addMember(b, 'CONV-4', 'coach-asst', 'assistant'), /head coach/);
  const joined = c.addMember(b, 'CONV-4', 'coach-asst', 'head');
  assert.equal(
    c.visiblePosts(
      joined.conversations.find((x) => x.id === 'CONV-4'),
      'coach-asst',
    ).length,
    0,
  );
  assert.throws(() => c.addMember(joined, 'CONV-4', 'coach-asst', 'head'), /Already/);
  b = c.reply(b, 'CONV-1', 'coach-asst', 'Yes if lightning; we will post it in the schedule.', A);
  assert.equal(b.conversations.find((x) => x.id === 'CONV-1').state, 'open');
  assert.throws(() => c.assignConversation(b, 'CONV-1', 'staff-trainer', 'head'), /member/);
});

test('preferences are not consent and apply to future dispatches; emergency follows policy', () => {
  let b = c.sampleCommunications();
  b = c.setPreference(b, 'G-avery', 'team', 'email', false);
  const p = c.person(b, 'G-avery');
  assert.match(c.channelEligibility(p, 'email', 'team'), /Prefers not/);
  assert.equal(c.channelEligibility(p, 'email', 'practice'), null);
  assert.equal(c.channelEligibility(c.person(b, 'G-demo3'), 'sms', 'practice'), 'No SMS consent');
  assert.throws(() => c.setPreference(b, 'G-avery', 'emergency', 'sms', false), /institutional policy/);
  assert.equal(
    m(b, 'MSG-5').dispatches.filter((d) => d.personId === 'G-avery').length,
    3,
    'past dispatches unchanged',
  );
});

test('planners and dimensions: counting units disclosed; twelve dimensions; no composite score', () => {
  assert.deepEqual(c.audiencePlan(48, 62, 8, 5, 4), { raw: 118, unique: 113, excluded: 4, eligible: 109 });
  assert.deepEqual(c.recurringPlan(4, 2, 80), { occurrences: 8, instances: 640 });
  assert.deepEqual(c.smsCost(100, 8, 60, 1, 0.015), { segments: 480, cents: 720 });
  assert.deepEqual(c.deliveryPlan(108, 4, 8), { total: 120, delivered: 90, failed: 3.3, unknown: 6.7 });
  assert.deepEqual(c.ackPlan(100, 76), { pending: 24, coverage: 76 });
  const d = c.commDims(c.sampleCommunications(), TODAY);
  assert.equal(d.length, 12);
  assert.ok(!d.some((x) => /score|engagement/i.test(x.label)));
  assert.equal(c.exceptions(c.sampleCommunications(), TODAY).length, 3);
});
