// 011-O.3 Team Finance & Budget (EOS-TA-004). Season budget with preserved versions and amendments,
// revenue in distinct states (a pledge is not received money), fee schedule and athlete receivables
// (assessments, payments, credits, confidential assistance), expenses whose actual and committed amounts
// never double-count, purchasing with approval routing and separation of duties, forecasting and the
// required calculations. Whole cents throughout. EOS moves no money and is not the system of record.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

// ---------- Budget ----------

export type Category =
  'uniforms' | 'equipment' | 'entries' | 'transport' | 'lodging' | 'facilities' | 'awards' | 'admin';
export const CATEGORIES: readonly Category[] = [
  'uniforms',
  'equipment',
  'entries',
  'transport',
  'lodging',
  'facilities',
  'awards',
  'admin',
];
export const CATEGORY_LABEL: Readonly<Record<Category, string>> = {
  uniforms: 'Uniforms & apparel',
  equipment: 'Equipment & supplies',
  entries: 'Competition entry fees',
  transport: 'Transportation',
  lodging: 'Lodging & meals',
  facilities: 'Facilities & training',
  awards: 'Awards & team events',
  admin: 'Administrative expenses',
};

export type BudgetState = 'draft' | 'submitted' | 'approved' | 'superseded';
export interface BudgetVersion {
  readonly version: number;
  readonly state: BudgetState;
  readonly lines: Readonly<Record<Category, number>>;
  readonly contingencyPct: number;
  readonly justification: string;
  readonly created: Stamp;
  readonly approved?: Stamp & { readonly authority: string; readonly reference: string };
}

export const budgetSubtotal = (v: Pick<BudgetVersion, 'lines'>) =>
  CATEGORIES.reduce((n, c) => n + v.lines[c], 0);
/** Contingency in whole cents, rounded half up. */
export const contingency = (v: Pick<BudgetVersion, 'lines' | 'contingencyPct'>) =>
  Math.round((budgetSubtotal(v) * v.contingencyPct) / 100);
export const budgetTotal = (v: Pick<BudgetVersion, 'lines' | 'contingencyPct'>) =>
  budgetSubtotal(v) + contingency(v);

// ---------- Revenue ----------

export type RevenueSource = 'institutional' | 'fees' | 'fundraising' | 'booster' | 'donation' | 'other';
export const SOURCE_LABEL: Readonly<Record<RevenueSource, string>> = {
  institutional: 'Institutional funding',
  fees: 'Athlete fees',
  fundraising: 'Fundraising',
  booster: 'Booster contribution',
  donation: 'Donation',
  other: 'Other revenue',
};
export type RevenueState =
  'expected' | 'pledged' | 'received' | 'reconciled' | 'refunded' | 'disputed' | 'writtenOff';
export const REVENUE_LABEL: Readonly<Record<RevenueState, string>> = {
  expected: 'Expected',
  pledged: 'Pledged',
  received: 'Received',
  reconciled: 'Reconciled',
  refunded: 'Refunded',
  disputed: 'Disputed',
  writtenOff: 'Written off',
};
export interface Revenue {
  readonly id: string;
  readonly source: RevenueSource;
  readonly description: string;
  readonly cents: number;
  readonly state: RevenueState;
  readonly restricted: string | null;
}

// ---------- Fees and accounts ----------

export interface Fee {
  readonly id: string;
  readonly name: string;
  readonly cents: number;
  readonly due: string;
}
export type EntryKind = 'payment' | 'credit' | 'assistance' | 'refund';
export interface AccountEntry extends Stamp {
  readonly id: string;
  readonly athleteId: string;
  readonly feeId: string;
  readonly kind: EntryKind;
  readonly cents: number;
  /** Source reference (receipt or accounting reference). Assistance keeps only a decision reference. */
  readonly reference: string;
}

// ---------- Expenses ----------

export type ExpenseState =
  | 'estimated'
  | 'requested'
  | 'directorReview'
  | 'approved'
  | 'committed'
  | 'incurred'
  | 'paid'
  | 'reconciled'
  | 'cancelled';
export const EXPENSE_LABEL: Readonly<Record<ExpenseState, string>> = {
  estimated: 'Estimated',
  requested: 'Requested',
  directorReview: 'Director review',
  approved: 'Approved',
  committed: 'Committed',
  incurred: 'Incurred',
  paid: 'Paid',
  reconciled: 'Reconciled',
  cancelled: 'Cancelled',
};
/** States counted as actual expense. */
export const ACTUAL: readonly ExpenseState[] = ['incurred', 'paid', 'reconciled'];
/** States counted as open commitment (approved and committed obligations not yet incurred). */
export const COMMITTED: readonly ExpenseState[] = ['approved', 'committed'];

export interface ExpenseEvent extends Stamp {
  readonly action: string;
  readonly note?: string;
}
export interface Expense {
  readonly id: string;
  readonly category: Category;
  readonly description: string;
  readonly cents: number;
  readonly state: ExpenseState;
  readonly requestedBy: string;
  readonly reimbursement: boolean;
  readonly justification: string;
  readonly source: string | null;
  readonly reference: string | null;
  readonly history: readonly ExpenseEvent[];
}

export interface FinanceBook {
  readonly id: 'finance';
  readonly season: string;
  readonly coachLimitCents: number;
  readonly directorLimitCents: number;
  readonly budgets: readonly BudgetVersion[];
  readonly revenue: readonly Revenue[];
  readonly fees: readonly Fee[];
  readonly entries: readonly AccountEntry[];
  readonly expenses: readonly Expense[];
}

// ---------- Calculations (TA-004 §20.2) ----------

export function approvedBudget(b: FinanceBook): BudgetVersion | null {
  return b.budgets.find((v) => v.state === 'approved') ?? null;
}

const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);

export function consumption(b: FinanceBook, category?: Category) {
  const xs = b.expenses.filter((e) => !category || e.category === category);
  const actual = sum(xs.filter((e) => ACTUAL.includes(e.state)).map((e) => e.cents));
  const committed = sum(xs.filter((e) => COMMITTED.includes(e.state)).map((e) => e.cents));
  const pending = sum(
    xs.filter((e) => e.state === 'requested' || e.state === 'directorReview').map((e) => e.cents),
  );
  const estimated = sum(xs.filter((e) => e.state === 'estimated').map((e) => e.cents));
  return { actual, committed, consumed: actual + committed, pending, estimated };
}

/** Budget position overall or for one category. Utilization is null when nothing is approved. */
export function position(b: FinanceBook, category?: Category) {
  const v = approvedBudget(b);
  const allocation = v ? (category ? v.lines[category] : budgetTotal(v)) : 0;
  const c = consumption(b, category);
  return {
    allocation,
    ...c,
    uncommitted: allocation - c.consumed,
    utilization: allocation > 0 ? Math.round((c.consumed / allocation) * 1000) / 10 : null,
  };
}

export function revenueBy(b: FinanceBook) {
  const by = (s: RevenueState[]) => sum(b.revenue.filter((r) => s.includes(r.state)).map((r) => r.cents));
  return {
    received: by(['received', 'reconciled']),
    pledged: by(['pledged']),
    expected: by(['expected']),
    disputed: by(['disputed']),
    restricted: sum(
      b.revenue
        .filter((r) => r.restricted && ['received', 'reconciled'].includes(r.state))
        .map((r) => r.cents),
    ),
  };
}

export function account(b: FinanceBook, athleteId: string) {
  const lines = b.fees.map((f) => {
    const es = b.entries.filter((e) => e.athleteId === athleteId && e.feeId === f.id);
    const paid =
      sum(es.filter((e) => e.kind === 'payment').map((e) => e.cents)) -
      sum(es.filter((e) => e.kind === 'refund').map((e) => e.cents));
    const credits = sum(es.filter((e) => e.kind === 'credit').map((e) => e.cents));
    const assistance = sum(es.filter((e) => e.kind === 'assistance').map((e) => e.cents));
    const net = f.cents - assistance;
    return {
      fee: f,
      assessed: f.cents,
      assistance,
      net,
      paid,
      credits,
      outstanding: Math.max(0, net - paid - credits),
    };
  });
  return {
    lines,
    assessed: sum(lines.map((l) => l.assessed)),
    net: sum(lines.map((l) => l.net)),
    applied: sum(lines.map((l) => l.paid + l.credits)),
    outstanding: sum(lines.map((l) => l.outstanding)),
    adjusted: lines.some((l) => l.assistance > 0),
  };
}

/** Team receivables: outstanding = net assessments − applied payments and credits; collection rate null at zero. */
export function receivables(b: FinanceBook, athleteIds: readonly string[]) {
  const accts = athleteIds.map((id) => ({ id, ...account(b, id) }));
  const net = sum(accts.map((a) => a.net));
  const applied = sum(accts.map((a) => a.applied));
  const outstanding = sum(accts.map((a) => a.outstanding));
  return {
    assessed: sum(accts.map((a) => a.assessed)),
    assistance: sum(accts.map((a) => a.assessed - a.net)),
    net,
    applied,
    outstanding,
    collectionRate: net > 0 ? Math.round((Math.min(applied, net) / net) * 1000) / 10 : null,
    settled: accts.filter((a) => a.outstanding === 0).length,
    withBalance: accts.filter((a) => a.outstanding > 0).length,
  };
}

// ---------- Actions ----------

const pct = (n: number) => Math.round(n);
function centsOk(n: number) {
  if (!Number.isInteger(n) || n < 0)
    throw new RecordError('fin.cents', 'Amounts are whole cents and never negative.');
}

/** A new draft from the approved (or latest) version; the original stays as it was. */
export function draftAmendment(b: FinanceBook, s: Stamp): FinanceBook {
  if (b.budgets.some((v) => v.state === 'draft' || v.state === 'submitted'))
    throw new RecordError('budget.open', 'A draft or submitted version already exists.');
  const base = approvedBudget(b) ?? b.budgets[b.budgets.length - 1];
  const next: BudgetVersion = {
    version: Math.max(...b.budgets.map((v) => v.version)) + 1,
    state: 'draft',
    lines: { ...base.lines },
    contingencyPct: base.contingencyPct,
    justification: '',
    created: s,
  };
  return { ...b, budgets: [...b.budgets, next] };
}

export function editDraft(
  b: FinanceBook,
  patch: { lines?: Partial<Record<Category, number>>; contingencyPct?: number; justification?: string },
) {
  const d = b.budgets.find((v) => v.state === 'draft');
  if (!d) throw new RecordError('budget.noDraft', 'Start an amendment to change the budget.');
  const lines = { ...d.lines, ...(patch.lines ?? {}) } as Record<Category, number>;
  for (const c of CATEGORIES) centsOk(lines[c]);
  const contingencyPct = patch.contingencyPct === undefined ? d.contingencyPct : pct(patch.contingencyPct);
  if (contingencyPct < 0 || contingencyPct > 50)
    throw new RecordError('budget.contingency', 'Contingency is 0 to 50 percent.');
  return {
    ...b,
    budgets: b.budgets.map((v) =>
      v === d ? { ...v, lines, contingencyPct, justification: patch.justification ?? v.justification } : v,
    ),
  };
}

export function submitDraft(b: FinanceBook) {
  const d = b.budgets.find((v) => v.state === 'draft');
  if (!d) throw new RecordError('budget.noDraft', 'There is no draft to submit.');
  if (!d.justification.trim())
    throw new RecordError('budget.justify', 'Give the justification for this version.');
  return { ...b, budgets: b.budgets.map((v) => (v === d ? { ...v, state: 'submitted' as const } : v)) };
}

/**
 * Records the financial authority's approval (the head coach transcribes it with a reference). The earlier
 * approved version becomes superseded and is kept.
 */
export function recordApproval(b: FinanceBook, authority: string, reference: string, role: string, s: Stamp) {
  if (role !== 'head')
    throw new RecordError('budget.role', 'Only the head coach records a budget approval here.');
  if (!authority.trim() || !reference.trim())
    throw new RecordError('budget.ref', 'Record the approving authority and its reference.');
  const d = b.budgets.find((v) => v.state === 'submitted');
  if (!d) throw new RecordError('budget.notSubmitted', 'Submit the version for review first.');
  return {
    ...b,
    budgets: b.budgets.map((v) =>
      v === d
        ? { ...v, state: 'approved' as const, approved: { ...s, authority, reference } }
        : v.state === 'approved'
          ? { ...v, state: 'superseded' as const }
          : v,
    ),
  };
}

// Expenses

export type Route = 'coach' | 'director' | 'finance';
export const ROUTE_LABEL: Readonly<Record<Route, string>> = {
  coach: 'Head coach approval',
  director: 'Athletic director review',
  finance: 'Finance officer review',
};
/** Approval routing by fictional limits (TA-004 §22). Not purchasing authorization. */
export function route(b: FinanceBook, cents: number, restricted = false): Route {
  if (restricted || cents > b.directorLimitCents) return 'finance';
  if (cents > b.coachLimitCents) return 'director';
  return 'coach';
}

export function requestExpense(
  b: FinanceBook,
  e: {
    category: Category;
    description: string;
    cents: number;
    justification: string;
    reimbursement: boolean;
    source?: string | null;
  },
  s: Stamp,
) {
  centsOk(e.cents);
  if (e.cents === 0) throw new RecordError('exp.zero', 'Enter the proposed amount.');
  if (!e.description.trim() || !e.justification.trim())
    throw new RecordError('exp.text', 'Describe the purchase and its operational justification.');
  const id = `EXP-${String(b.expenses.length + 101).padStart(4, '0')}`;
  const r = route(b, e.cents);
  const state: ExpenseState = r === 'coach' ? 'requested' : 'directorReview';
  const x: Expense = {
    id,
    category: e.category,
    description: e.description,
    cents: e.cents,
    state,
    requestedBy: s.by,
    reimbursement: e.reimbursement,
    justification: e.justification,
    source: e.source ?? null,
    reference: null,
    history: [{ action: `Requested (${ROUTE_LABEL[r].toLowerCase()})`, ...s }],
  };
  return { ...b, expenses: [...b.expenses, x] };
}

function exp(b: FinanceBook, id: string) {
  const e = b.expenses.find((x) => x.id === id);
  if (!e) throw new RecordError('exp.none', 'No such expense.');
  return e;
}
function putExp(b: FinanceBook, e: Expense): FinanceBook {
  return { ...b, expenses: b.expenses.map((x) => (x.id === e.id ? e : x)) };
}

/** Head-coach approval within the coach limit. Self-approval is refused (separation of duties). */
export function approveExpense(b: FinanceBook, id: string, role: string, s: Stamp) {
  const e = exp(b, id);
  if (role !== 'head')
    throw new RecordError('exp.role', 'Only the head coach approves within the coach limit.');
  if (e.requestedBy === s.by)
    throw new RecordError(
      'exp.self',
      'Self-approval is not allowed: another authority must approve your own request.',
    );
  if (e.state === 'directorReview')
    throw new RecordError('exp.route', 'Above the coach limit: record the director’s decision instead.');
  if (e.state !== 'requested')
    throw new RecordError('exp.state', 'Only a requested expense can be approved.');
  return putExp(b, {
    ...e,
    state: 'approved',
    history: [...e.history, { action: 'Approved (head coach)', ...s }],
  });
}

/** Records an outside authority's decision (director or finance) with a reference. */
export function recordDecision(
  b: FinanceBook,
  id: string,
  approved: boolean,
  reference: string,
  role: string,
  s: Stamp,
) {
  const e = exp(b, id);
  if (role !== 'head')
    throw new RecordError('exp.role', 'Only the head coach records another authority’s decision here.');
  if (e.state !== 'directorReview')
    throw new RecordError('exp.state', 'This expense is not awaiting another authority.');
  if (!reference.trim()) throw new RecordError('exp.ref', 'Record the decision reference.');
  return putExp(b, {
    ...e,
    state: approved ? 'approved' : 'cancelled',
    reference,
    history: [
      ...e.history,
      {
        action: approved ? 'Approved by director (recorded)' : 'Declined by director (recorded)',
        note: reference,
        ...s,
      },
    ],
  });
}

const FLOW: Partial<Record<ExpenseState, ExpenseState>> = {
  approved: 'committed',
  committed: 'incurred',
  incurred: 'paid',
  paid: 'reconciled',
};
/** Moves an approved expense along committed → incurred → paid → reconciled. Paid and reconciled need a reference. */
export function advanceExpense(b: FinanceBook, id: string, reference: string, s: Stamp) {
  const e = exp(b, id);
  const next = FLOW[e.state];
  if (!next) throw new RecordError('exp.flow', 'This expense cannot move further.');
  if ((next === 'paid' || next === 'reconciled') && !reference.trim())
    throw new RecordError('exp.ref', 'Payment and reconciliation need the authoritative reference.');
  return putExp(b, {
    ...e,
    state: next,
    reference: reference.trim() || e.reference,
    history: [...e.history, { action: EXPENSE_LABEL[next], note: reference || undefined, ...s }],
  });
}

export function cancelExpense(b: FinanceBook, id: string, reason: string, s: Stamp) {
  const e = exp(b, id);
  if (ACTUAL.includes(e.state))
    throw new RecordError('exp.actual', 'An incurred expense is reversed through accounting, not cancelled.');
  if (e.state === 'cancelled') throw new RecordError('exp.cancelled', 'Already cancelled.');
  if (!reason.trim()) throw new RecordError('exp.reason', 'Give the reason for cancelling.');
  return putExp(b, {
    ...e,
    state: 'cancelled',
    history: [...e.history, { action: 'Cancelled', note: reason, ...s }],
  });
}

/** Adds planning estimates (from trips or equipment replacement); replaces earlier estimates from the same source. */
export function importEstimates(
  b: FinanceBook,
  items: readonly { source: string; category: Category; description: string; cents: number }[],
  s: Stamp,
) {
  const sources = new Set(items.map((i) => i.source));
  const kept = b.expenses.filter((e) => !(e.state === 'estimated' && e.source && sources.has(e.source)));
  let n = b.expenses.length;
  const added: Expense[] = items
    .filter((i) => i.cents > 0)
    .map((i) => ({
      id: `EXP-${String(++n + 100).padStart(4, '0')}`,
      category: i.category,
      description: i.description,
      cents: i.cents,
      state: 'estimated' as const,
      requestedBy: s.by,
      reimbursement: false,
      justification: 'Planning estimate',
      source: i.source,
      reference: null,
      history: [{ action: 'Estimate imported', note: i.source, ...s }],
    }));
  return { ...b, expenses: [...kept, ...added] };
}

// Accounts

export function recordEntry(
  b: FinanceBook,
  e: { athleteId: string; feeId: string; kind: EntryKind; cents: number; reference: string },
  role: string,
  s: Stamp,
) {
  if (role !== 'head')
    throw new RecordError('acct.role', 'Individual fee records are restricted to the head coach here.');
  centsOk(e.cents);
  if (e.cents === 0) throw new RecordError('acct.zero', 'Enter the amount.');
  if (!e.reference.trim())
    throw new RecordError(
      'acct.ref',
      'Record the source reference (receipt, accounting or decision reference).',
    );
  const line = account(b, e.athleteId).lines.find((l) => l.fee.id === e.feeId);
  if (!line) throw new RecordError('acct.fee', 'No such fee.');
  if (e.kind !== 'refund' && e.cents > line.outstanding)
    throw new RecordError(
      'acct.over',
      'The amount is more than the outstanding balance; record a credit review instead.',
    );
  if (e.kind === 'refund' && e.cents > line.paid)
    throw new RecordError('acct.refund', 'A refund cannot exceed payments recorded.');
  const id = `AE-${b.entries.length + 1}`;
  return { ...b, entries: [...b.entries, { ...e, id, ...s }] };
}

// ---------- Forecast ----------

export interface ForecastInput {
  readonly receivedCents: number;
  readonly actualCents: number;
  readonly committedCents: number;
  readonly additionalRevenueCents: number;
  readonly realizationPct: number;
  readonly additionalExpenseCents: number;
  readonly overrunPct: number;
  readonly budgetCents: number;
}
/** Simplified operating forecast (TA-004 §20.1): commitments become expenses; additional revenue is new money. */
export function forecast(f: ForecastInput) {
  const revenue = f.receivedCents + Math.round((f.additionalRevenueCents * f.realizationPct) / 100);
  const expenses =
    f.actualCents + f.committedCents + Math.round((f.additionalExpenseCents * (100 + f.overrunPct)) / 100);
  return { revenue, expenses, result: revenue - expenses, variance: f.budgetCents - expenses };
}
export function scenarios(f: ForecastInput) {
  return {
    conservative: forecast({
      ...f,
      realizationPct: Math.max(0, f.realizationPct - 30),
      overrunPct: f.overrunPct + 5,
    }),
    base: forecast(f),
    optimistic: forecast({
      ...f,
      realizationPct: Math.min(100, f.realizationPct + 15),
      overrunPct: Math.max(0, f.overrunPct - 5),
    }),
  };
}

// ---------- Fictional seed ----------

export function sampleFinance(roster: readonly { id: string }[]): FinanceBook {
  const at = '2027-05-20T15:00:00.000Z';
  const head = 'coach-head';
  const asst = 'coach-asst';
  const lines: Record<Category, number> = {
    uniforms: 320000,
    equipment: 240000,
    entries: 180000,
    transport: 350000,
    lodging: 160000,
    facilities: 80000,
    awards: 70000,
    admin: 50000,
  };
  const fees: Fee[] = [
    { id: 'FEE-DUES', name: 'Season dues', cents: 20000, due: '2027-08-01' },
    { id: 'FEE-UNIF', name: 'Uniform package', cents: 15000, due: '2027-08-15' },
  ];
  const entries: AccountEntry[] = [];
  let k = 0;
  const add = (athleteId: string, feeId: string, kind: EntryKind, cents: number, reference: string) =>
    entries.push({ id: `AE-${++k}`, athleteId, feeId, kind, cents, reference, by: head, at });
  roster.forEach((a, i) => {
    if (i % 16 === 9) {
      add(a.id, 'FEE-DUES', 'assistance', 20000, 'FA-decision (confidential)');
      add(a.id, 'FEE-UNIF', 'assistance', 15000, 'FA-decision (confidential)');
      return;
    }
    if (i % 7 !== 3) add(a.id, 'FEE-DUES', 'payment', 20000, `RCPT-${1000 + i}`);
    else if (i % 14 === 3) add(a.id, 'FEE-DUES', 'payment', 10000, `RCPT-${1000 + i}`);
    if (i % 3 === 0) add(a.id, 'FEE-UNIF', 'payment', 15000, `RCPT-${2000 + i}`);
    else if (i % 3 === 1) add(a.id, 'FEE-UNIF', 'payment', 7500, `RCPT-${2000 + i}`);
  });
  const ex = (
    id: string,
    category: Category,
    description: string,
    cents: number,
    state: ExpenseState,
    requestedBy: string,
    reference: string | null = null,
  ): Expense => ({
    id,
    category,
    description,
    cents,
    state,
    requestedBy,
    reimbursement: false,
    justification: 'Season plan (fictional)',
    source: null,
    reference,
    history: [{ action: EXPENSE_LABEL[state], by: head, at }],
  });
  return {
    id: 'finance',
    season: '2027 XC season',
    coachLimitCents: 50000,
    directorLimitCents: 500000,
    budgets: [
      {
        version: 1,
        state: 'approved',
        lines,
        contingencyPct: 10,
        justification: 'Season plan 2027 (fictional)',
        created: { by: head, at },
        approved: {
          by: head,
          at: '2027-06-01T15:00:00.000Z',
          authority: 'Athletic director (fictional)',
          reference: 'AD-2027-031',
        },
      },
    ],
    revenue: [
      {
        id: 'REV-1',
        source: 'institutional',
        description: 'School athletic allocation',
        cents: 600000,
        state: 'reconciled',
        restricted: null,
      },
      {
        id: 'REV-2',
        source: 'booster',
        description: 'Booster club pledge',
        cents: 200000,
        state: 'pledged',
        restricted: 'Travel only',
      },
      {
        id: 'REV-3',
        source: 'fundraising',
        description: 'Summer 5K fundraiser',
        cents: 152500,
        state: 'received',
        restricted: null,
      },
      {
        id: 'REV-4',
        source: 'donation',
        description: 'Equipment donation (designated)',
        cents: 50000,
        state: 'received',
        restricted: 'Equipment only',
      },
      {
        id: 'REV-5',
        source: 'other',
        description: 'Invitational concessions estimate',
        cents: 40000,
        state: 'expected',
        restricted: null,
      },
    ],
    fees,
    entries,
    expenses: [
      ex('EXP-0101', 'uniforms', 'Competition singlets and shorts order', 284000, 'paid', head, 'PO-7712'),
      ex(
        'EXP-0102',
        'equipment',
        'Cones, hurdles and timing batteries',
        61500,
        'reconciled',
        head,
        'PO-7690',
      ),
      ex('EXP-0103', 'entries', 'Season Opener entry fees', 22500, 'committed', head),
      ex('EXP-0104', 'transport', 'Charter bus deposit, invitational', 85000, 'committed', head),
      ex('EXP-0105', 'equipment', 'Replacement GPS watch batteries', 18900, 'requested', asst),
      ex('EXP-0106', 'facilities', 'Track rental, summer time trials', 72000, 'directorReview', asst),
      ex('EXP-0107', 'awards', 'Team banquet deposit', 25000, 'approved', head),
    ],
  };
}
