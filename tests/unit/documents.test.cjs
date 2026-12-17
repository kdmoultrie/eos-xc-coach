'use strict';
// EEF-011-TA.6 gate: Documents & Agreements (TA-013), coach and staff side. A requirement exists apart from
// its evidence; submission, completeness, verification and acceptance are separate; clinical and issuer
// evidence needs the authorized source's reference; renewal never extends validity; signatures complete is
// not effective; consent is purpose-specific and needs verified authority; family relationship grants no
// capability; hidden form fields keep no responses; legal hold overrides disposition; no composite score.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../../lib/operations/documents.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const inst = (b, id) => b.instances.find((i) => i.id === id);

test('registry: persistent identity survives renaming; published versions are immutable; publishing supersedes', () => {
  let b = d.sampleDocuments();
  b = d.renameDefinition(b, 'EOS-DOC-000184', 'Season commitment agreement (2027)', A);
  const def = b.definitions.find((x) => x.id === 'EOS-DOC-000184');
  assert.equal(def.name, 'Season commitment agreement (2027)');
  assert.match(def.history.at(-1).note, /→/);
  assert.throws(() => d.draftVersion(b, 'EOS-DOC-000184', '2.0', '', A), /already exists/);
  assert.throws(() => d.draftVersion(b, 'EOS-DOC-000184', '3.0', '', A), /open revision/);
  b = d.advanceVersion(b, 'EOS-DOC-000184', '2.1', 'assistant', A);
  assert.throws(() => d.advanceVersion(b, 'EOS-DOC-000184', '2.1', 'assistant', A), /head coach/);
  b = d.advanceVersion(b, 'EOS-DOC-000184', '2.1', 'head', H);
  b = d.advanceVersion(b, 'EOS-DOC-000184', '2.1', 'head', H);
  const vs = b.definitions.find((x) => x.id === 'EOS-DOC-000184').versions;
  assert.deepEqual(
    vs.map((v) => v.state),
    ['superseded', 'superseded', 'published'],
  );
  b = d.createDefinition(
    b,
    { name: 'Media notice', classification: 'organizational', owner: 'TA-012', custodian: '' },
    A,
  );
  assert.equal(b.definitions.at(-1).id, 'EOS-DOC-000200');
  assert.throws(() => d.classify(b, 'EOS-DOC-000200', 'clinical', 'assistant', A), /head coach/);
  assert.equal(d.SENSITIVITY.clinical, 'confidential');
});

test('requirements: draft distributes nothing; publishing resolves subjects; missing is never accepted', () => {
  let b = d.sampleDocuments();
  assert.equal(b.instances.filter((i) => i.requirementId === 'REQ-5').length, 0);
  b = d.publishRequirement(b, 'REQ-5', 'head', H);
  assert.equal(b.instances.filter((i) => i.requirementId === 'REQ-5').length, 12);
  assert.ok(b.instances.filter((i) => i.requirementId === 'REQ-5').every((i) => i.state === 'requested'));
  assert.throws(() => d.publishRequirement(b, 'REQ-5', 'head', H), /draft/);
  assert.throws(
    () =>
      d.createRequirement(
        b,
        {
          name: 'x',
          definitionId: 'EOS-DOC-000184',
          source: 'TA-002',
          applies: [],
          contributor: 'guardian',
          verifier: 'coach',
          due: TODAY,
          validity: null,
          dependency: '',
        },
        A,
      ),
    /applies/,
  );
  const p = d.portfolio(d.sampleDocuments(), TODAY);
  assert.equal(p.applicable, 32);
  assert.equal(p.accepted, 11);
  assert.ok(p.awaitingSubmission > 0);
});

test('submission, completeness, verification and acceptance are separate; acceptance needs verified evidence', () => {
  let b = d.sampleDocuments();
  const id = 'DI-REQ-1-demo-6';
  assert.throws(() => d.accept(b, id, 'ref', 'head', H), /verified/);
  b = d.recordSubmission(b, id, 'Registration form (scan)', A);
  assert.equal(inst(b, id).state, 'submitted');
  assert.throws(
    () => d.verify(b, id, { method: 'Review', scope: 'All', limitation: '', reference: '' }, 'head', H),
    /awaiting verification/,
  );
  assert.throws(() => d.reviewCompleteness(b, id, false, '', H), /missing/);
  b = d.reviewCompleteness(b, id, false, 'Emergency contact missing', H);
  assert.equal(inst(b, id).state, 'incomplete');
  b = d.recordSubmission(b, id, 'Registration form (corrected)', A);
  assert.equal(inst(b, id).files.length, 2, 'prior evidence kept');
  b = d.reviewCompleteness(b, id, true, '', H);
  assert.equal(inst(b, id).state, 'awaitingReview');
  assert.throws(
    () => d.verify(b, id, { method: 'Review', scope: 'All', limitation: '', reference: '' }, 'assistant', A),
    /head coach/,
  );
  assert.throws(
    () => d.verify(b, id, { method: '', scope: 'All', limitation: '', reference: '' }, 'head', H),
    /method/,
  );
  b = d.verify(
    b,
    id,
    { method: 'Head coach review', scope: 'Fields and signer', limitation: 'Not eligibility', reference: '' },
    'head',
    H,
  );
  assert.equal(inst(b, id).verification.limitation, 'Not eligibility');
  assert.throws(() => d.accept(b, id, '', 'head', H), /reference/);
  b = d.accept(b, id, 'TA-002 disposition', 'head', H);
  assert.equal(inst(b, id).state, 'accepted');
  assert.equal(inst(b, id).expires, null, 'registration has no expiry');
  assert.equal(d.validityOf(b, inst(b, id), TODAY), 'noExpiry');
});

test('the submitter does not verify; clinical and issuer evidence needs the authorized source reference', () => {
  let b = d.sampleDocuments();
  b = d.recordSubmission(b, 'DI-REQ-1-demo-7', 'Form', H);
  b = d.reviewCompleteness(b, 'DI-REQ-1-demo-7', true, '', H);
  assert.throws(
    () =>
      d.verify(
        b,
        'DI-REQ-1-demo-7',
        { method: 'Review', scope: 'All', limitation: '', reference: '' },
        'head',
        H,
      ),
    /does not verify/,
  );
  const clin = 'DI-REQ-2-sydney';
  assert.equal(inst(b, clin).state, 'verificationPending');
  assert.throws(
    () =>
      d.verify(b, clin, { method: 'Review', scope: 'Exam date', limitation: '', reference: '' }, 'head', H),
    /authorized professional/,
  );
  b = d.verify(
    b,
    clin,
    {
      method: 'Clinical authority confirmation',
      scope: 'Exam date',
      limitation: 'Not clearance',
      reference: 'CLIN-22',
    },
    'head',
    H,
  );
  b = d.accept(b, clin, 'TA-003 record', 'head', H);
  assert.equal(inst(b, clin).expires, '2028-07-12');
  assert.throws(
    () =>
      d.verify(
        b,
        'DI-REQ-4-coach-asst',
        { method: 'Look', scope: 'Card', limitation: '', reference: ' ' },
        'head',
        H,
      ),
    /issuer/,
  );
});

test('correction, dispute and rejection keep history; exemption is a separate authorized disposition', () => {
  let b = d.sampleDocuments();
  const id = 'DI-REQ-1-demo-2';
  assert.equal(inst(b, id).state, 'awaitingReview');
  b = d.requestCorrection(b, id, 'Wrong season', H);
  assert.equal(inst(b, id).state, 'correction');
  assert.ok(inst(b, id).history.length >= 2);
  b = d.dispute(d.sampleDocuments(), 'DI-REQ-3-jordan', 'Signer disputes trip date', A);
  assert.equal(inst(b, 'DI-REQ-3-jordan').state, 'disputed');
  assert.throws(() => d.returnToReview(b, 'DI-REQ-3-jordan', 'assistant', A), /head coach/);
  b = d.returnToReview(b, 'DI-REQ-3-jordan', 'head', H);
  assert.equal(inst(b, 'DI-REQ-3-jordan').verification, null);
  b = d.sampleDocuments();
  assert.throws(() => d.grantExemption(b, 'DI-REQ-1-demo-6', 'x', 'head', H), /No exemption/);
  const before = d.portfolio(b, TODAY).applicable;
  b = d.grantExemption(b, 'DI-REQ-1-demo-8', 'Policy EX-1', 'head', H);
  assert.equal(inst(b, 'DI-REQ-1-demo-8').state, 'incomplete', 'exemption is not acceptance');
  assert.equal(d.portfolio(b, TODAY).applicable, before - 1);
});

test('renewal starts a new instance and never extends the existing validity; unknown validity is not current', () => {
  let b = d.sampleDocuments();
  const id = 'DI-REQ-2-avery';
  assert.equal(inst(b, id).expires, '2027-08-05');
  const p0 = d.portfolio(b, TODAY);
  assert.equal(p0.renewals, 2);
  b = d.startRenewal(b, id, H);
  assert.throws(() => d.startRenewal(b, id, H), /already open/);
  const r = b.instances.find((i) => i.renewalOf === id);
  assert.equal(r.state, 'requested');
  assert.equal(inst(b, id).expires, '2027-08-05', 'existing validity unchanged');
  assert.equal(d.portfolio(b, TODAY).renewals, 1);
  assert.equal(d.instState(inst(b, id), '2027-08-06'), 'expired');
  assert.equal(d.validityOf(b, inst(b, 'DI-REQ-3-avery'), TODAY), 'unknown');
});

test('agreements: authority, sequence and version binding; signatures complete is not effective; amendments re-sign', () => {
  let b = d.sampleDocuments();
  assert.throws(() => d.recordSignature(b, 'AGR-1', 'P3', 'typed', H), /authority|sequential/i);
  assert.throws(() => d.recordSignature(b, 'AGR-1', 'P2', 'typed', H), /authority is not verified/);
  assert.throws(
    () => d.verifyAuthority(b, 'AGR-1', 'P2', 'Guardianship record', 'assistant', A),
    /head coach/,
  );
  b = d.verifyAuthority(b, 'AGR-1', 'P2', 'Guardianship record', 'head', H);
  assert.throws(() => d.recordSignature(b, 'AGR-1', 'P3', 'typed', H), /earlier signers/);
  b = d.recordSignature(b, 'AGR-1', 'P2', 'drawn', H);
  assert.throws(() => d.recordSignature(b, 'AGR-1', 'P2', 'drawn', H), /already signed/);
  b = d.recordSignature(b, 'AGR-1', 'P3', 'typed', H);
  const g = b.agreements.find((x) => x.id === 'AGR-1');
  assert.equal(g.state, 'signaturesComplete');
  assert.ok(g.parties.every((p) => p.signature.version === '2.0'));
  assert.throws(() => d.recordEffective(b, 'AGR-2', 'Ref', 'head', H), /Conditions outstanding/);
  b = d.setCondition(b, 'AGR-2', 'C2', true, H);
  assert.throws(() => d.recordEffective(b, 'AGR-2', '', 'head', H), /reference/);
  b = d.recordEffective(b, 'AGR-2', 'Org disposition 7', 'head', H);
  assert.equal(b.agreements.find((x) => x.id === 'AGR-2').state, 'effective');
  b = d.amend(b, 'AGR-2', '2.1', 'Travel clarification', H);
  const old = b.agreements.find((x) => x.id === 'AGR-2');
  const neu = b.agreements.find((x) => x.supersedes === 'AGR-2');
  assert.equal(old.state, 'amended');
  assert.ok(
    old.parties.every((p) => p.signature),
    'original signatures kept',
  );
  assert.ok(neu.parties.every((p) => !p.signature));
  assert.equal(neu.version, '2.1');
  assert.throws(
    () =>
      d.advanceAgreement(b, neu.id, 'head', H) &&
      d.advanceAgreement(d.advanceAgreement(b, neu.id, 'head', H), neu.id, 'assistant', A),
    /head coach/,
  );
});

test('consent: purpose-specific, needs verified authority, withdrawal is recorded and its dependencies reviewed', () => {
  let b = d.sampleDocuments();
  assert.equal(d.consentCovers(b, 'jordan', 'participation', TODAY), true);
  assert.equal(d.consentCovers(b, 'jordan', 'media', TODAY), false, 'participation does not cover media');
  assert.equal(d.consentCovers(b, 'jordan', 'nil', TODAY), false);
  assert.throws(() => d.recordConsent(b, 'CON-1', 'granted', H), /not verified/);
  b = d.recordConsent(b, 'CON-1', 'declined', H);
  assert.equal(b.consents.find((c) => c.id === 'CON-1').state, 'declined');
  b = d.withdrawConsent(b, 'CON-2', 'Family withdrawal', H);
  assert.equal(d.consentCovers(b, 'jordan', 'participation', TODAY), false);
  assert.throws(() => d.reviewWithdrawal(b, 'CON-4', 'assistant', A), /head coach/);
  b = d.reviewWithdrawal(b, 'CON-4', 'head', H);
  assert.ok(b.consents.find((c) => c.id === 'CON-4').withdrawal.reviewed);
  assert.equal(d.consentCovers(b, 'jordan', 'participation', '2028-01-02'), false);
});

test('family authority: relationship grants nothing by itself; age transition is reviewed, never automatic', () => {
  let b = d.sampleDocuments();
  const fl3 = b.family.find((x) => x.id === 'FL-3');
  assert.equal(fl3.relationship, 'verified');
  assert.equal(fl3.caps.sign, 'none');
  assert.throws(() => d.setCapability(b, 'FL-4', 'access', 'authorized', 'head'), /Verify the relationship/);
  assert.throws(() => d.setCapability(b, 'FL-3', 'sign', 'authorized', 'assistant'), /head coach/);
  b = d.verifyRelationship(b, 'FL-4', 'head');
  b = d.setCapability(b, 'FL-4', 'access', 'authorized', 'head');
  assert.equal(b.family.find((x) => x.id === 'FL-4').caps.consent, 'none');
  const t = d.ageTransitions(b, TODAY);
  assert.deepEqual(
    t.map((x) => x.athlete),
    ['avery', 'sydney'],
  );
  assert.equal(t[0].date, '2027-09-02');
  b = d.recordAgeReview(b, 'avery', 'head', H);
  assert.ok(d.ageTransitions(b, TODAY)[0].reviewed);
  assert.equal(
    b.family.find((x) => x.id === 'FL-1').caps.access,
    'authorized',
    'nothing transfers automatically',
  );
  assert.deepEqual(d.ageTransitions({ ...b, reviewAge: null }, TODAY), []);
});

test('forms: conditional logic is resolved in order, hidden answers are pruned, required visible fields checked', () => {
  let b = d.sampleDocuments();
  const f = b.forms[0];
  const ans = { f2: 'Season Opener', f3: 'Contact', f4: 'Team transportation', f6: 'stale', f9: 'yes' };
  const vis = d.visibleFields(f, ans).map((x) => x.id);
  assert.ok(vis.includes('f5') && !vis.includes('f6') && vis.includes('f10') && !vis.includes('f8'));
  assert.equal(d.pruneAnswers(f, ans).f6, undefined);
  assert.deepEqual(
    d.missingFields(f, ans).map((x) => x.id),
    ['f10'],
  );
  assert.throws(() => d.removeField(b, 'FORM-1', 'f4'), /depend/);
  b = d.addField(b, 'FORM-1', { label: 'Dietary note', type: 'longText', required: false });
  assert.equal(b.forms[0].fields.at(-1).id, 'f11');
  b = d.moveField(b, 'FORM-1', 'f11', -1);
  assert.equal(b.forms[0].fields.at(-2).id, 'f11');
  b = d.removeField(b, 'FORM-1', 'f11');
  assert.equal(d.formDefinition(b.forms[0]).state, 'draft');
});

test('records: legal hold overrides archive and disposition; disposition needs a verified policy and authorization', () => {
  let b = d.sampleDocuments();
  const id = 'EOS-DOC-000184';
  b = d.setHold(b, id, true, 'Hold LH-1', 'head', H);
  b = d.advanceRecord(b, id, 'head', H);
  assert.throws(() => d.advanceRecord(b, id, 'head', H), /legal hold/);
  b = d.setHold(b, id, false, '', 'head', H);
  b = d.advanceRecord(b, id, 'head', H);
  assert.throws(() => d.advanceRecord(b, id, 'assistant', A), /head coach/);
  b = d.advanceRecord(b, id, 'head', H);
  assert.throws(() => d.recordDisposition(b, id, 'Auth', 'head', H), /retention policy/);
  b = d.setRetention(b, id, 'Policy R-9', 'head', H);
  b = d.recordDisposition(b, id, 'Auth D-2', 'head', H);
  assert.equal(b.definitions.find((x) => x.id === id).record, 'disposed');
});

test('planners and dimensions: assumptions bounded, fourteen independent dimensions, no composite', () => {
  assert.deepEqual(d.collectionPlan(48, 5, 180, 24, 12), {
    total: 240,
    accepted: 180,
    review: 24,
    correction: 12,
    missing: 24,
    coverage: 75,
    unresolved: 60,
  });
  assert.deepEqual(d.versionImpactPlan(60, 15, 10), { action: 25, none: 35, review: 15, resign: 10 });
  assert.deepEqual(d.reviewCapacity(35, 120, 6, 2, 3), {
    demand: 15.5,
    capacity: 6,
    shortfall: 9.5,
    ratio: 258,
  });
  assert.deepEqual(d.renewalPlan('2026-12-16', '2027-02-15', 30), {
    days: 61,
    prep: '2027-01-16',
    inWindow: false,
    expired: false,
  });
  const dims = d.documentDims(d.sampleDocuments(), TODAY);
  assert.equal(dims.length, 14);
  assert.ok(!dims.some((x) => /score|readiness/i.test(x.label)));
  const vi = d.versionImpact(d.sampleDocuments(), 'EOS-DOC-000184', '2.1');
  assert.equal(vi.existing, 0);
});
