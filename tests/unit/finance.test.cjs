'use strict';
// EEF-011-O.3 gate: Team Finance & Budget (TA-004). Whole-cent arithmetic; actual and committed never
// double-count; amendments preserve the original; approval routing with separation of duties; a pledge is
// not received money; receivables and collection rate handle zero; assistance stays confidential on Home.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fin = require('../../lib/operations/finance.ts');
const home = require('../../lib/operations/home.ts');
const { repository } = require('../../lib/repository.ts');
const { sampleEquipment } = require('../../lib/operations/seed.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const roster = repository.list();
const ids = roster.map((a) => a.id);
const seed = () => fin.sampleFinance(roster);

test('budget arithmetic in whole cents: subtotal, contingency, total', () => {
  const v = fin.approvedBudget(seed());
  assert.equal(fin.budgetSubtotal(v), 1450000);
  assert.equal(fin.contingency(v), 145000);
  assert.equal(fin.budgetTotal(v), 1595000);
  assert.equal(fin.contingency({ lines: { ...v.lines, admin: 50001 }, contingencyPct: 10 }), 145000);
  assert.equal(fin.contingency({ lines: { ...v.lines, admin: 50005 }, contingencyPct: 10 }), 145001);
});

test('consumption = actual + committed, counted once as a commitment becomes actual', () => {
  let b = seed();
  const before = fin.position(b);
  assert.equal(before.actual, 345500);
  assert.equal(before.committed, 132500);
  assert.equal(before.consumed, 478000);
  assert.equal(before.uncommitted, 1595000 - 478000);
  assert.equal(before.utilization, 30);
  b = fin.advanceExpense(b, 'EXP-0103', '', H);
  const after = fin.position(b);
  assert.equal(after.consumed, before.consumed);
  assert.equal(after.actual, before.actual + 22500);
  assert.equal(after.committed, before.committed - 22500);
  const none = { ...b, budgets: [] };
  assert.equal(fin.position(none).utilization, null);
});

test('amendments keep the original; approval needs authority and reference; old version superseded', () => {
  let b = seed();
  assert.throws(() => fin.editDraft(b, { lines: { equipment: 1 } }), /amendment/);
  b = fin.draftAmendment(b, H);
  assert.throws(() => fin.draftAmendment(b, H), /already exists/);
  assert.throws(() => fin.editDraft(b, { lines: { equipment: -5 } }), /never negative/);
  assert.throws(() => fin.editDraft(b, { lines: { equipment: 10.5 } }), /whole cents/);
  b = fin.editDraft(b, { lines: { equipment: 300000 } });
  assert.throws(() => fin.submitDraft(b), /justification/);
  b = fin.editDraft(b, { justification: 'Second timing system' });
  b = fin.submitDraft(b);
  assert.throws(() => fin.recordApproval(b, 'AD', 'AD-1', 'assistant', A), /head coach/);
  assert.throws(() => fin.recordApproval(b, 'AD', '', 'head', H), /reference/);
  b = fin.recordApproval(b, 'Athletic director', 'AD-2027-044', 'head', H);
  assert.deepEqual(
    b.budgets.map((v) => v.state),
    ['superseded', 'approved'],
  );
  assert.equal(b.budgets[0].lines.equipment, 240000);
  assert.equal(fin.budgetTotal(fin.approvedBudget(b)), 1595000 + 66000);
});

test('routing by limits; self-approval refused; director decisions recorded with a reference', () => {
  let b = seed();
  assert.equal(fin.route(b, 50000), 'coach');
  assert.equal(fin.route(b, 50001), 'director');
  assert.equal(fin.route(b, 500001), 'finance');
  assert.equal(fin.route(b, 100, true), 'finance');
  assert.throws(
    () =>
      fin.requestExpense(
        b,
        { category: 'equipment', description: 'x', cents: 0, justification: 'y', reimbursement: false },
        H,
      ),
    /amount/,
  );
  b = fin.requestExpense(
    b,
    {
      category: 'equipment',
      description: 'Stopwatches',
      cents: 12000,
      justification: 'Timing',
      reimbursement: false,
    },
    H,
  );
  const mine = b.expenses[b.expenses.length - 1];
  assert.equal(mine.state, 'requested');
  assert.throws(() => fin.approveExpense(b, mine.id, 'head', H), /Self-approval/);
  assert.throws(() => fin.approveExpense(b, 'EXP-0105', 'assistant', A), /head coach/);
  b = fin.approveExpense(b, 'EXP-0105', 'head', H);
  assert.equal(b.expenses.find((e) => e.id === 'EXP-0105').state, 'approved');
  assert.throws(() => fin.approveExpense(b, 'EXP-0106', 'head', H), /director/);
  assert.throws(() => fin.recordDecision(b, 'EXP-0106', true, '', 'head', H), /reference/);
  b = fin.recordDecision(b, 'EXP-0106', true, 'AD-55', 'head', H);
  assert.equal(b.expenses.find((e) => e.id === 'EXP-0106').state, 'approved');
});

test('expense flow: paid and reconciled need references; incurred cannot be cancelled', () => {
  let b = seed();
  b = fin.advanceExpense(b, 'EXP-0107', '', H);
  b = fin.advanceExpense(b, 'EXP-0107', '', H);
  assert.throws(() => fin.cancelExpense(b, 'EXP-0107', 'no', H), /reversed through accounting/);
  assert.throws(() => fin.advanceExpense(b, 'EXP-0107', ' ', H), /reference/);
  b = fin.advanceExpense(b, 'EXP-0107', 'CHK-12', H);
  assert.equal(b.expenses.find((e) => e.id === 'EXP-0107').state, 'paid');
  assert.throws(() => fin.cancelExpense(b, 'EXP-0104', '', H), /reason/);
  b = fin.cancelExpense(b, 'EXP-0104', 'Bus not needed', H);
  assert.equal(fin.position(b).committed, 132500 - 85000 - 25000);
  assert.ok(
    b.expenses.some((e) => e.id === 'EXP-0104'),
    'cancelled stays on record',
  );
});

test('estimates are imported, replaced per source and never consumed', () => {
  let b = seed();
  const items = [{ source: 'trip:t1', category: 'transport', description: 'bus', cents: 40000 }];
  b = fin.importEstimates(b, items, H);
  b = fin.importEstimates(b, [{ ...items[0], cents: 45000 }], H);
  const est = b.expenses.filter((e) => e.state === 'estimated');
  assert.equal(est.length, 1);
  assert.equal(est[0].cents, 45000);
  assert.equal(fin.position(b).consumed, 478000);
  assert.equal(fin.consumption(b).estimated, 45000);
});

test('revenue states stay distinct: a pledge is not received; restricted funds tracked', () => {
  const r = fin.revenueBy(seed());
  assert.deepEqual(r, { received: 802500, pledged: 200000, expected: 40000, disputed: 0, restricted: 50000 });
});

test('accounts and receivables: assistance reduces net, entries need references, no overpayment', () => {
  let b = seed();
  const r = fin.receivables(b, ids);
  assert.equal(r.assessed, 48 * 35000);
  assert.equal(r.net, r.assessed - r.assistance);
  assert.equal(r.outstanding, r.net - r.applied);
  assert.equal(r.settled + r.withBalance, 48);
  assert.equal(fin.receivables(b, []).collectionRate, null);
  const aided = ids.find((id) => fin.account(b, id).adjusted);
  assert.equal(fin.account(b, aided).outstanding, 0);
  const owing = ids.find((id) => fin.account(b, id).outstanding > 0);
  const line = fin.account(b, owing).lines.find((l) => l.outstanding > 0);
  assert.throws(
    () =>
      fin.recordEntry(
        b,
        { athleteId: owing, feeId: line.fee.id, kind: 'payment', cents: line.outstanding, reference: 'R' },
        'assistant',
        A,
      ),
    /restricted/,
  );
  assert.throws(
    () =>
      fin.recordEntry(
        b,
        { athleteId: owing, feeId: line.fee.id, kind: 'payment', cents: line.outstanding, reference: '' },
        'head',
        H,
      ),
    /reference/,
  );
  assert.throws(
    () =>
      fin.recordEntry(
        b,
        {
          athleteId: owing,
          feeId: line.fee.id,
          kind: 'payment',
          cents: line.outstanding + 1,
          reference: 'R',
        },
        'head',
        H,
      ),
    /more than the outstanding/,
  );
  b = fin.recordEntry(
    b,
    { athleteId: owing, feeId: line.fee.id, kind: 'payment', cents: line.outstanding, reference: 'RCPT-9' },
    'head',
    H,
  );
  assert.equal(fin.account(b, owing).lines.find((l) => l.fee.id === line.fee.id).outstanding, 0);
  assert.throws(
    () =>
      fin.recordEntry(
        b,
        { athleteId: 'avery', feeId: 'FEE-DUES', kind: 'refund', cents: 20001, reference: 'R' },
        'head',
        H,
      ),
    /exceed payments/,
  );
});

test('forecast: commitments become expenses, realization and overrun applied in whole cents', () => {
  const f = fin.forecast({
    receivedCents: 4500000,
    actualCents: 3105000,
    committedCents: 700000,
    additionalRevenueCents: 600000,
    realizationPct: 80,
    additionalExpenseCents: 900000,
    overrunPct: 5,
    budgetCents: 5000000,
  });
  assert.deepEqual(f, { revenue: 4980000, expenses: 4750000, result: 230000, variance: 250000 });
  const s = fin.scenarios({
    receivedCents: 100,
    actualCents: 0,
    committedCents: 0,
    additionalRevenueCents: 1000,
    realizationPct: 80,
    additionalExpenseCents: 0,
    overrunPct: 0,
    budgetCents: 0,
  });
  assert.ok(s.conservative.result < s.base.result && s.base.result < s.optimistic.result);
});

test('Operations Home: Financial obligations dimension and count-only finance priorities', () => {
  const b = seed();
  const x = {
    book: sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster,
    today: TODAY,
    team: 'all',
    finance: b,
  };
  const d = home.readiness(x).find((z) => z.id === 'finance');
  assert.ok(!d.planned);
  const r = fin.receivables(b, ids);
  assert.equal(d.applicable, 48 - ids.filter((id) => fin.account(b, id).net === 0).length);
  assert.equal(
    d.verified,
    ids.filter((id) => fin.account(b, id).net > 0 && fin.account(b, id).outstanding === 0).length,
  );
  assert.ok(d.verified <= r.settled);
  const ps = home.opsPriorities(x, home.normalizeHome(home.sampleHome()));
  const by = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(by['fin-requests'].level, 'dueSoon');
  assert.equal(by['fin-director'].level, 'verification');
  assert.equal(by['fin-fee-FEE-DUES'].level, 'upcoming');
  for (const p of ps.filter((z) => z.area === 'finance'))
    assert.ok(!roster.some((a) => p.title.includes(a.name) || p.detail.includes(a.name)));
  let over = fin.requestExpense(
    b,
    {
      category: 'awards',
      description: 'Banquet hall',
      cents: 60000,
      justification: 'Season end',
      reimbursement: false,
    },
    A,
  );
  over = fin.recordDecision(over, over.expenses[over.expenses.length - 1].id, true, 'AD-9', 'head', H);
  const ps2 = home.opsPriorities({ ...x, finance: over }, home.normalizeHome(home.sampleHome()));
  assert.ok(ps2.some((p) => p.id === 'fin-over-awards' && p.level === 'immediate'));
  assert.ok(home.normalizeHome(home.sampleHome()).assignments.some((a) => a.area === 'finance'));
});
