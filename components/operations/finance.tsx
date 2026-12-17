'use client';
// 011-O.3 Team Finance & Budget (EOS-TA-004): overview with the required calculations, the season budget
// with preserved versions, fees and athlete receivables (individual records for the head coach only,
// assistance confidential), expenses and purchasing with approval routing, revenue in distinct states,
// the forecast laboratory and reconciliation explorer, and the access rules. Whole cents; EOS moves no
// money and is not the system of record. Fictional records only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Calculator, DollarSign, FileText, Landmark, Lock, Receipt, Users, Wallet } from 'lucide-react';
import { repository } from '../../lib/repository';
import { dollars } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import {
  CATEGORIES,
  CATEGORY_LABEL,
  EXPENSE_LABEL,
  REVENUE_LABEL,
  ROUTE_LABEL,
  SOURCE_LABEL,
  account,
  advanceExpense,
  approveExpense,
  approvedBudget,
  budgetSubtotal,
  budgetTotal,
  cancelExpense,
  consumption,
  contingency,
  draftAmendment,
  editDraft,
  forecast,
  importEstimates,
  position,
  receivables,
  recordApproval,
  recordDecision,
  recordEntry,
  requestExpense,
  revenueBy,
  route,
  scenarios,
  submitDraft,
  type Category,
  type EntryKind,
  type Expense,
  type FinanceBook,
} from '../../lib/operations/finance';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { tripBudget, type Trip } from '../../lib/operations/travel';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'overview' | 'budget' | 'fees' | 'expenses' | 'revenue' | 'forecast' | 'access';
const TABS: [Tab, string, typeof Wallet][] = [
  ['overview', 'Overview', Wallet],
  ['budget', 'Season budget', FileText],
  ['fees', 'Fees & accounts', Users],
  ['expenses', 'Expenses & purchasing', Receipt],
  ['revenue', 'Revenue', Landmark],
  ['forecast', 'Forecast', Calculator],
  ['access', 'Access', Lock],
];
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const toCents = (v: string) => Math.round(Number(v || 0) * 100);
type Act = (f: (b: FinanceBook) => FinanceBook, ok: string) => Promise<boolean>;
const NEXT_STEP: Readonly<Record<string, string>> = {
  approved: 'committed',
  committed: 'incurred',
  incurred: 'paid',
  paid: 'reconciled',
};

export function TeamFinance() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<FinanceBook | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'overview') as Tab;

  const reload = useCallback(async () => {
    setBook(await repo.finance());
    setTrips(await repo.trips());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (t: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.set('tab', t);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (!book)
    return (
      <OperationsLayout current="finance">
        <p>Loading finance records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveFinance(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  return (
    <OperationsLayout current="finance">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Finance workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">{book.season} · amounts in US dollars, recorded in whole cents</p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'overview' && <Overview book={book} />}
        {tab === 'budget' && <Budget book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'fees' && <Fees book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'expenses' && (
          <Expenses book={book} trips={trips} act={act} role={actor.role} stamp={stamp} />
        )}
        {tab === 'revenue' && <RevenueView book={book} />}
        {tab === 'forecast' && <Forecast book={book} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional finance records kept on this device. EOS records and calculates; it does not move money,
          store payment details or replace the institution’s accounting system.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Overview({ book }: { book: FinanceBook }) {
  const p = position(book);
  const r = revenueBy(book);
  const fees = receivables(
    book,
    repository.list().map((a) => a.id),
  );
  const v = approvedBudget(book);
  return (
    <>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Approved budget</dt>
          <dd>{v ? dollars(p.allocation) : 'None approved'}</dd>
        </div>
        <div>
          <dt>Budget consumption</dt>
          <dd>{dollars(p.consumed)}</dd>
        </div>
        <div>
          <dt>Uncommitted allocation</dt>
          <dd>{dollars(p.uncommitted)}</dd>
        </div>
        <div>
          <dt>Utilization</dt>
          <dd>{p.utilization === null ? 'Not applicable' : `${p.utilization}%`}</dd>
        </div>
        <div>
          <dt>Fees outstanding</dt>
          <dd>{dollars(fees.outstanding)}</dd>
        </div>
        <div>
          <dt>Collection rate</dt>
          <dd>{fees.collectionRate === null ? 'Not applicable' : `${fees.collectionRate}%`}</dd>
        </div>
      </dl>
      <div className="comp-grid wide-left">
        <Panel
          title="Budget by category"
          icon={<DollarSign size={18} />}
          detail={v ? `Version ${v.version}, approved` : 'No approved budget'}
        >
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Budget by category">
            <table className="prescriptions money-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Allocation</th>
                  <th scope="col">Actual</th>
                  <th scope="col">Committed</th>
                  <th scope="col">Uncommitted</th>
                  <th scope="col">Awaiting approval</th>
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((c) => {
                  const x = position(book, c);
                  return (
                    <tr key={c} className={x.uncommitted < 0 ? 'over' : undefined}>
                      <th scope="row">{CATEGORY_LABEL[c]}</th>
                      <td>{dollars(x.allocation)}</td>
                      <td>{dollars(x.actual)}</td>
                      <td>{dollars(x.committed)}</td>
                      <td>{dollars(x.uncommitted)}</td>
                      <td>{x.pending ? dollars(x.pending) : '—'}</td>
                    </tr>
                  );
                })}
                <tr>
                  <th scope="row">Contingency</th>
                  <td>{v ? dollars(contingency(v)) : '—'}</td>
                  <td colSpan={4} />
                </tr>
              </tbody>
            </table>
          </div>
          <small className="panel-detail">
            Consumption = actual expenses + open commitments, counted once: a commitment leaves the committed
            column when it is incurred. Requests awaiting approval and estimates are shown, not consumed.
          </small>
        </Panel>
        <Panel title="Funding" icon={<Landmark size={18} />}>
          <dl className="dosage">
            <div>
              <dt>Revenue received</dt>
              <dd>{dollars(r.received)}</dd>
            </div>
            <div>
              <dt>Fees collected</dt>
              <dd>{dollars(fees.applied)}</dd>
            </div>
            <div>
              <dt>Pledged (not received)</dt>
              <dd>{dollars(r.pledged)}</dd>
            </div>
            <div>
              <dt>Expected</dt>
              <dd>{dollars(r.expected)}</dd>
            </div>
            <div>
              <dt>Restricted (received)</dt>
              <dd>{dollars(r.restricted)}</dd>
            </div>
          </dl>
          <small className="panel-detail">
            A pledge is not received money. Restricted funds keep their designated purpose.
          </small>
        </Panel>
      </div>
    </>
  );
}

function Budget({
  book,
  act,
  role,
  stamp,
}: {
  book: FinanceBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const draft = book.budgets.find((v) => v.state === 'draft');
  const submitted = book.budgets.find((v) => v.state === 'submitted');
  const current = draft ?? submitted ?? approvedBudget(book)!;
  const [authority, setAuthority] = useState('');
  const [reference, setReference] = useState('');
  const [athletes, setAthletes] = useState(repository.list().length);
  const total = budgetTotal(current);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title={`Season budget · version ${current.version}`}
        icon={<FileText size={18} />}
        detail={
          current.state === 'approved'
            ? 'Approved'
            : current.state === 'submitted'
              ? 'Submitted for review'
              : 'Draft amendment'
        }
      >
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Budget lines">
          <table className="prescriptions money-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Amount ($)</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((c) => (
                <tr key={`${current.version}-${c}`}>
                  <th scope="row">{CATEGORY_LABEL[c]}</th>
                  <td>
                    {draft ? (
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        aria-label={`${CATEGORY_LABEL[c]} amount`}
                        defaultValue={(current.lines[c] / 100).toString()}
                        onBlur={(e) =>
                          act((b) => editDraft(b, { lines: { [c]: toCents(e.target.value) } }), '')
                        }
                      />
                    ) : (
                      dollars(current.lines[c])
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="dosage">
          <div>
            <dt>Subtotal</dt>
            <dd>{dollars(budgetSubtotal(current))}</dd>
          </div>
          <div>
            <dt>Contingency ({current.contingencyPct}%)</dt>
            <dd>{dollars(contingency(current))}</dd>
          </div>
          <div className="dosage-total">
            <dt>Planned expenditure</dt>
            <dd>{dollars(total)}</dd>
          </div>
          <div>
            <dt>Planned cost per athlete</dt>
            <dd>{athletes > 0 ? dollars(Math.round(total / athletes)) : 'Not applicable'}</dd>
          </div>
        </dl>
        <label className="field inline">
          <span>Projected athletes</span>
          <input
            type="number"
            min={0}
            value={athletes}
            onChange={(e) => setAthletes(Math.max(0, Math.round(Number(e.target.value))))}
          />
        </label>
        {draft && (
          <div className="checkout-form">
            <label className="field">
              <span>Contingency (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                defaultValue={draft.contingencyPct}
                onBlur={(e) => act((b) => editDraft(b, { contingencyPct: Number(e.target.value) }), '')}
              />
            </label>
            <label className="field">
              <span>Amendment justification</span>
              <input
                defaultValue={draft.justification}
                onBlur={(e) => act((b) => editDraft(b, { justification: e.target.value }), '')}
              />
            </label>
            <button
              type="button"
              className="primary"
              onClick={() => act((b) => submitDraft(b), 'Version submitted for review.')}
            >
              Submit for review
            </button>
          </div>
        )}
        {!draft && !submitted && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act((b) => draftAmendment(b, stamp()), 'Amendment drafted from the approved budget.')
            }
          >
            Start an amendment
          </button>
        )}
        {submitted && (
          <div className="checkout-form">
            <label className="field">
              <span>Approving authority</span>
              <input value={authority} onChange={(e) => setAuthority(e.target.value)} />
            </label>
            <label className="field">
              <span>Approval reference</span>
              <input value={reference} onChange={(e) => setReference(e.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              disabled={role !== 'head'}
              onClick={() =>
                act(
                  (b) => recordApproval(b, authority, reference, role, stamp()),
                  'Approval recorded; the earlier version is kept as superseded.',
                )
              }
            >
              Record approval{role !== 'head' ? ' (head coach)' : ''}
            </button>
          </div>
        )}
        <small className="panel-detail">
          Planning amounts only. Proposed amounts are not approved, collected or guaranteed until the
          financial authority approves them.
        </small>
      </Panel>
      <Panel title="Versions" detail={`${book.budgets.length} kept`}>
        <ol className="obs-log">
          {[...book.budgets].reverse().map((v) => (
            <li key={v.version}>
              <b>
                Version {v.version} ·{' '}
                {v.state === 'superseded' ? 'Superseded' : v.state[0].toUpperCase() + v.state.slice(1)}
              </b>
              <span>
                {dollars(budgetTotal(v))} · {v.justification || 'No justification yet'}
                {v.approved ? ` · approved by ${v.approved.authority} (${v.approved.reference})` : ''}
              </span>
            </li>
          ))}
        </ol>
        <small className="panel-detail">
          Every version is kept with its approval; amendments never overwrite the original.
        </small>
      </Panel>
    </div>
  );
}

function Fees({
  book,
  act,
  role,
  stamp,
}: {
  book: FinanceBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const roster = repository.list();
  const r = receivables(
    book,
    roster.map((a) => a.id),
  );
  const head = role === 'head';
  const [sel, setSel] = useState(roster[0].id);
  const [feeId, setFeeId] = useState(book.fees[0].id);
  const [kind, setKind] = useState<EntryKind>('payment');
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const acct = account(book, sel);
  return (
    <div className="comp-grid wide-left">
      <Panel title="Team dues and fees" icon={<Users size={18} />} detail={`${roster.length} athletes`}>
        <ul className="supp-rows">
          {book.fees.map((f) => (
            <li key={f.id}>
              <span>
                <b>{f.name}</b>
                <small>Due {longDate(f.due)}</small>
              </span>
              <span>{dollars(f.cents)}</span>
            </li>
          ))}
        </ul>
        <dl className="dosage">
          <div>
            <dt>Gross assessment</dt>
            <dd>{dollars(r.assessed)}</dd>
          </div>
          <div>
            <dt>Approved assistance</dt>
            <dd>{dollars(r.assistance)}</dd>
          </div>
          <div>
            <dt>Payments and credits applied</dt>
            <dd>{dollars(r.applied)}</dd>
          </div>
          <div className="dosage-total">
            <dt>Outstanding</dt>
            <dd>{dollars(r.outstanding)}</dd>
          </div>
          <div>
            <dt>Collection rate</dt>
            <dd>{r.collectionRate === null ? 'Not applicable' : `${r.collectionRate}%`}</dd>
          </div>
          <div>
            <dt>Athletes settled · with a balance</dt>
            <dd>
              {r.settled} · {r.withBalance}
            </dd>
          </div>
        </dl>
        <small className="panel-detail">
          Fees have no eligibility consequence unless an authorized policy says so. Balances and assistance
          are never shown on rosters or athlete profiles.
        </small>
      </Panel>
      {head ? (
        <Panel title="Athlete account" detail="Head coach only">
          <label className="field">
            <span>Athlete</span>
            <select value={sel} onChange={(e) => setSel(e.target.value)}>
              {roster.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <ul className="supp-rows">
            {acct.lines.map((l) => (
              <li key={l.fee.id}>
                <span>
                  <b>{l.fee.name}</b>
                  <small>
                    Assessed {dollars(l.assessed)}
                    {l.assistance ? ' · adjusted' : ''} · applied {dollars(l.paid + l.credits)}
                  </small>
                </span>
                <span className={`ob-cell ${l.outstanding ? 'ob-review' : 'ob-ok'}`}>
                  {l.outstanding ? `${dollars(l.outstanding)} outstanding` : 'Settled'}
                </span>
              </li>
            ))}
          </ul>
          <div className="checkout-form">
            <label className="field">
              <span>Fee</span>
              <select value={feeId} onChange={(e) => setFeeId(e.target.value)}>
                {book.fees.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Entry</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as EntryKind)}>
                <option value="payment">Payment recorded</option>
                <option value="credit">Authorized credit</option>
                <option value="assistance">Approved assistance</option>
                <option value="refund">Refund recorded</option>
              </select>
            </label>
            <label className="field">
              <span>Amount ($)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Source reference</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                if (
                  await act(
                    (b) =>
                      recordEntry(
                        b,
                        { athleteId: sel, feeId, kind, cents: toCents(amount), reference: ref },
                        role,
                        stamp(),
                      ),
                    'Entry recorded.',
                  )
                ) {
                  setAmount('');
                  setRef('');
                }
              }}
            >
              Record entry
            </button>
          </div>
          <small className="panel-detail">
            Assistance shows only as “adjusted”: household evidence and reasons are not held here. No card,
            bank or payment details are stored; EOS records references to payments made elsewhere.
          </small>
        </Panel>
      ) : (
        <Panel title="Athlete accounts">
          <p className="avail-banner no" role="status">
            Individual fee obligations and payment history are not part of an assistant coach’s default
            access. Team totals are shown.
          </p>
        </Panel>
      )}
    </div>
  );
}

function Expenses({
  book,
  trips,
  act,
  role,
  stamp,
}: {
  book: FinanceBook;
  trips: Trip[];
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [category, setCategory] = useState<Category>('equipment');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [justification, setJustification] = useState('');
  const [reimb, setReimb] = useState(false);
  const [refs, setRefs] = useState<Record<string, string>>({});
  const cents = toCents(amount);
  const pos = position(book, category);
  const r = route(book, cents);
  const open = trips.filter((t) => t.state !== 'cancelled' && t.state !== 'closed');
  const estimates = open.flatMap((t) => {
    const b = tripBudget(t);
    const src = `trip:${t.id}`;
    return [
      {
        source: src,
        category: 'entries' as const,
        description: `${t.name}: entry fees (trip estimate)`,
        cents: b.lines.entries,
      },
      {
        source: src,
        category: 'transport' as const,
        description: `${t.name}: transportation (trip estimate)`,
        cents: b.lines.transport,
      },
      {
        source: src,
        category: 'lodging' as const,
        description: `${t.name}: lodging and meals (trip estimate)`,
        cents: b.lines.lodging + b.lines.meals,
      },
      {
        source: src,
        category: 'admin' as const,
        description: `${t.name}: other (trip estimate)`,
        cents: b.lines.other,
      },
    ];
  });
  const groups: [string, (e: Expense) => boolean][] = [
    ['Awaiting approval', (e) => e.state === 'requested' || e.state === 'directorReview'],
    ['Approved and committed', (e) => e.state === 'approved' || e.state === 'committed'],
    ['Actual', (e) => ['incurred', 'paid', 'reconciled'].includes(e.state)],
    ['Estimates', (e) => e.state === 'estimated'],
    ['Cancelled', (e) => e.state === 'cancelled'],
  ];
  return (
    <div className="comp-grid wide-left">
      <Panel title="Expenses" icon={<Receipt size={18} />} detail={`${book.expenses.length} records`}>
        {groups.map(([label, f]) => {
          const xs = book.expenses.filter(f);
          if (!xs.length) return null;
          return (
            <div key={label}>
              <h4 className="practice-subhead">
                {label} · {dollars(xs.reduce((n, e) => n + e.cents, 0))}
              </h4>
              <ul className="obs-log">
                {xs.map((e) => (
                  <li key={e.id} className={e.state === 'cancelled' ? 'cancelled' : undefined}>
                    <b>
                      {e.description} · {dollars(e.cents)}
                    </b>
                    <span>
                      {e.id} · {CATEGORY_LABEL[e.category]} · {EXPENSE_LABEL[e.state]} · requested by{' '}
                      {coach(e.requestedBy)}
                      {e.reimbursement ? ' · reimbursement' : ''}
                      {e.reference ? ` · ref ${e.reference}` : ''}
                    </span>
                    {!['cancelled', 'reconciled', 'estimated'].includes(e.state) && (
                      <span className="exception-entry">
                        <label className="field">
                          <span>{e.id} reference or note</span>
                          <input
                            value={refs[e.id] ?? ''}
                            onChange={(x) => setRefs({ ...refs, [e.id]: x.target.value })}
                          />
                        </label>
                        {e.state === 'requested' && (
                          <button
                            type="button"
                            className="primary"
                            disabled={role !== 'head'}
                            onClick={() =>
                              act((b) => approveExpense(b, e.id, role, stamp()), 'Expense approved.')
                            }
                          >
                            Approve
                          </button>
                        )}
                        {e.state === 'directorReview' && (
                          <>
                            <button
                              type="button"
                              className="primary"
                              disabled={role !== 'head'}
                              onClick={() =>
                                act(
                                  (b) => recordDecision(b, e.id, true, refs[e.id] ?? '', role, stamp()),
                                  'Director approval recorded.',
                                )
                              }
                            >
                              Record director approval
                            </button>
                            <button
                              type="button"
                              className="secondary"
                              disabled={role !== 'head'}
                              onClick={() =>
                                act(
                                  (b) => recordDecision(b, e.id, false, refs[e.id] ?? '', role, stamp()),
                                  'Director decline recorded.',
                                )
                              }
                            >
                              Record decline
                            </button>
                          </>
                        )}
                        {['approved', 'committed', 'incurred', 'paid'].includes(e.state) && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              act(
                                (b) => advanceExpense(b, e.id, refs[e.id] ?? '', stamp()),
                                'Expense updated.',
                              )
                            }
                          >
                            Mark {NEXT_STEP[e.state]}
                          </button>
                        )}
                        {!['incurred', 'paid'].includes(e.state) && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              act(
                                (b) => cancelExpense(b, e.id, refs[e.id] ?? '', stamp()),
                                'Expense cancelled; it stays on record.',
                              )
                            }
                          >
                            Cancel
                          </button>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <button
          type="button"
          className="secondary"
          disabled={!estimates.length}
          onClick={() =>
            act(
              (b) => importEstimates(b, estimates, stamp()),
              `Trip estimates brought in from ${open.length} trip(s).`,
            )
          }
        >
          Bring in trip estimates ({open.length} trip{open.length === 1 ? '' : 's'})
        </button>
        <small className="panel-detail">
          Estimates come from Travel &amp; Logistics and are never consumed. Incurred expenses are reversed
          through accounting, not cancelled.
        </small>
      </Panel>
      <Panel title="Purchasing request" icon={<Calculator size={18} />}>
        <div className="checkout-form">
          <label className="field">
            <span>Budget category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Requested purchase</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="field">
            <span>Proposed cost ($)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Operational justification</span>
            <input value={justification} onChange={(e) => setJustification(e.target.value)} />
          </label>
          <label className="ack">
            <input type="checkbox" checked={reimb} onChange={(e) => setReimb(e.target.checked)} />
            <span>Reimbursement claim</span>
          </label>
        </div>
        <p className={`avail-banner ${pos.uncommitted - cents >= 0 ? 'yes' : 'no'}`} role="status">
          Remaining {CATEGORY_LABEL[category].toLowerCase()} allocation if authorized:{' '}
          {dollars(pos.uncommitted - cents)} · route: {ROUTE_LABEL[r]}
        </p>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) =>
                  requestExpense(
                    b,
                    { category, description, cents, justification, reimbursement: reimb },
                    stamp(),
                  ),
                `Request recorded for ${ROUTE_LABEL[r].toLowerCase()}.`,
              )
            ) {
              setDescription('');
              setAmount('');
              setJustification('');
            }
          }}
        >
          Submit request
        </button>
        <small className="panel-detail">
          Fictional limits: head coach up to {dollars(book.coachLimitCents)}, director up to{' '}
          {dollars(book.directorLimitCents)}, then finance. Nobody approves their own request. No purchase
          order is issued.
        </small>
      </Panel>
    </div>
  );
}

function RevenueView({ book }: { book: FinanceBook }) {
  const r = revenueBy(book);
  return (
    <Panel title="Revenue" icon={<Landmark size={18} />} detail={`${dollars(r.received)} received`}>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Revenue">
        <table className="prescriptions money-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Description</th>
              <th scope="col">Amount</th>
              <th scope="col">State</th>
              <th scope="col">Restriction</th>
            </tr>
          </thead>
          <tbody>
            {book.revenue.map((x) => (
              <tr key={x.id}>
                <th scope="row">{SOURCE_LABEL[x.source]}</th>
                <td>{x.description}</td>
                <td>{dollars(x.cents)}</td>
                <td>{REVENUE_LABEL[x.state]}</td>
                <td>{x.restricted ?? 'Unrestricted'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Expected, pledged, received, reconciled, refunded and disputed amounts stay distinct. A processor
        reporting a payment is not proof the funds settled. Athlete fees are tracked in Fees &amp; accounts.
      </small>
    </Panel>
  );
}

function Forecast({ book }: { book: FinanceBook }) {
  const c = consumption(book);
  const fees = receivables(
    book,
    repository.list().map((a) => a.id),
  );
  const received = revenueBy(book).received + fees.applied;
  const budget = approvedBudget(book) ? budgetTotal(approvedBudget(book)!) : 0;
  const [addRev, setAddRev] = useState(2000);
  const [real, setReal] = useState(80);
  const [addExp, setAddExp] = useState(6000);
  const [over, setOver] = useState(5);
  const input = {
    receivedCents: received,
    actualCents: c.actual,
    committedCents: c.committed,
    additionalRevenueCents: addRev * 100,
    realizationPct: real,
    additionalExpenseCents: addExp * 100,
    overrunPct: over,
    budgetCents: budget,
  };
  const f = forecast(input);
  const sc = scenarios(input);
  const [eos, setEos] = useState('850.00');
  const [acct, setAcct] = useState('800.00');
  const [reviewed, setReviewed] = useState(false);
  const diff = toCents(eos) - toCents(acct);
  return (
    <div className="comp-grid wide-left">
      <Panel title="End-of-season forecast" icon={<Calculator size={18} />}>
        <dl className="dosage">
          <div>
            <dt>Revenue and fees received</dt>
            <dd>{dollars(received)}</dd>
          </div>
          <div>
            <dt>Actual expenses</dt>
            <dd>{dollars(c.actual)}</dd>
          </div>
          <div>
            <dt>Open commitments</dt>
            <dd>{dollars(c.committed)}</dd>
          </div>
        </dl>
        <div className="checkout-form">
          <label className="field">
            <span>Additional expected revenue ($)</span>
            <input
              type="number"
              min={0}
              value={addRev}
              onChange={(e) => setAddRev(Math.max(0, Math.round(Number(e.target.value))))}
            />
          </label>
          <label className="field">
            <span>Assumed realization (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={real}
              onChange={(e) => setReal(Math.min(100, Math.max(0, Math.round(Number(e.target.value)))))}
            />
          </label>
          <label className="field">
            <span>Additional uncommitted expenses ($)</span>
            <input
              type="number"
              min={0}
              value={addExp}
              onChange={(e) => setAddExp(Math.max(0, Math.round(Number(e.target.value))))}
            />
          </label>
          <label className="field">
            <span>Expense overrun (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={over}
              onChange={(e) => setOver(Math.min(50, Math.max(0, Math.round(Number(e.target.value)))))}
            />
          </label>
        </div>
        <dl className="dosage forecast-result">
          <div>
            <dt>Projected total revenue</dt>
            <dd>{dollars(f.revenue)}</dd>
          </div>
          <div>
            <dt>Projected total expenses</dt>
            <dd>{dollars(f.expenses)}</dd>
          </div>
          <div className="dosage-total">
            <dt>Projected operating {f.result >= 0 ? 'surplus' : 'shortfall'}</dt>
            <dd>{dollars(Math.abs(f.result))}</dd>
          </div>
          <div>
            <dt>Variance against approved budget</dt>
            <dd>
              {budget ? `${f.variance < 0 ? '−' : ''}${dollars(Math.abs(f.variance))}` : 'No approved budget'}
            </dd>
          </div>
        </dl>
        <ul className="supp-rows scenario-list">
          {(['conservative', 'base', 'optimistic'] as const).map((k) => (
            <li key={k}>
              <span>{k[0].toUpperCase() + k.slice(1)}</span>
              <span>
                {sc[k].result < 0 ? '−' : ''}
                {dollars(Math.abs(sc[k].result))}
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Simplified operating forecast, not an income statement or cash-flow projection. Commitments are
          assumed to become expenses; additional revenue is separate from money already received.
        </small>
      </Panel>
      <Panel title="Reconciliation explorer">
        <div className="checkout-form">
          <label className="field">
            <span>EOS operational record ($)</span>
            <input type="number" step="0.01" value={eos} onChange={(e) => setEos(e.target.value)} />
          </label>
          <label className="field">
            <span>Authoritative accounting record ($)</span>
            <input type="number" step="0.01" value={acct} onChange={(e) => setAcct(e.target.value)} />
          </label>
        </div>
        <label className="ack">
          <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
          <span>Transaction identity, currency, scope and period reviewed</span>
        </label>
        <p className={`avail-banner ${diff === 0 && reviewed ? 'yes' : 'no'}`} role="status">
          Recorded difference {diff < 0 ? '−' : ''}
          {dollars(Math.abs(diff))} ·{' '}
          {diff !== 0
            ? 'Discrepancy requires review'
            : reviewed
              ? 'Amounts agree and identity was reviewed'
              : 'Amounts agree; identity not yet reviewed'}
        </p>
        <small className="panel-detail">
          Agreement of amounts alone does not establish that two records are the same transaction.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Program budget', 'Shown', 'Shown'],
  ['Program expenses and requests', 'Shown; approves within limit', 'Shown; requests'],
  ['Team fee totals', 'Shown', 'Shown'],
  ['Individual fee obligations', 'Shown', 'No default access'],
  ['Individual payment history', 'Shown', 'No default access'],
  ['Financial assistance status', '“Adjusted” only', 'No default access'],
  ['Assistance evidence', 'Not held', 'Not held'],
  ['Card, bank or payment credentials', 'Never stored', 'Never stored'],
];
function Access() {
  return (
    <Panel title="Financial information access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Financial access">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Information</th>
              <th scope="col">Head coach</th>
              <th scope="col">Assistant coach</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS.map(([i, h, a]) => (
              <tr key={i}>
                <th scope="row">{i}</th>
                <td>{h}</td>
                <td>{a}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Browser-only enforcement for review. Approval limits are fictional, not school, district or Empower
        Athletics purchasing policy; production needs server-side permissions and the institution’s own
        authorities (release 012).
      </small>
    </Panel>
  );
}
