'use client';
// 011-O.4 Equipment & Inventory (EOS-TA-005): overview and priorities, asset registry with independent
// state dimensions, check-out and return, inspection and safety holds, uniforms and size planning,
// reservations with conflict detection, physical counts and replacement planning. Fictional records,
// saved on this device; nothing here certifies safety, assigns liability, buys or disposes of anything.
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Boxes, CalendarClock, ClipboardList, PackageCheck, Shirt, TrendingUp } from 'lucide-react';
import {
  CATEGORY_LABEL,
  CONDITION_LABEL,
  CUSTODY_LABEL,
  INSPECTION_LABEL,
  MAINTENANCE_LABEL,
  applyCount,
  availability,
  bookCounts,
  cancelReservation,
  checkOut,
  conflicts,
  countSummary,
  dollars,
  hhmm,
  issueUniform,
  placeHold,
  priorities,
  recordInspection,
  releaseHold,
  replacementForecast,
  reserve,
  returnItem,
  returnUniform,
  setCount,
  setMaintenance,
  startCount,
  uniformOrder,
  usableStock,
  windowOf,
  type Category,
  type Condition,
  type EquipmentBook,
  type Item,
  type Maintenance,
} from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'overview' | 'registry' | 'uniforms' | 'reservations' | 'count' | 'replacement';
const TABS: [Tab, string, typeof Boxes][] = [
  ['overview', 'Overview', ClipboardList],
  ['registry', 'Asset registry', Boxes],
  ['uniforms', 'Uniforms', Shirt],
  ['reservations', 'Reservations', CalendarClock],
  ['count', 'Physical count', PackageCheck],
  ['replacement', 'Replacement', TrendingUp],
];
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const when = (iso: string) => iso.slice(0, 10);
const CONDITIONS = Object.keys(CONDITION_LABEL) as Condition[];
type Msg = { tone: 'ok' | 'error'; text: string } | null;

export function EquipmentInventory() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<EquipmentBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<Msg>(null);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'overview') as Tab;
  const itemId = params.get('item');

  useEffect(() => {
    void repo.equipment().then(setBook);
  }, [repo]);

  const go = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  const act = async (f: (b: EquipmentBook, s: { by: string; at: string }) => EquipmentBook, ok: string) => {
    if (!book) return false;
    try {
      const next = f(book, { by: actor.id, at: new Date().toISOString() });
      await repo.saveEquipment(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };

  return (
    <OperationsLayout current="equipment">
      {!book ? (
        <p>Loading equipment records…</p>
      ) : (
        <div className="comp-page ops">
          <div className="live-modes">
            <div className="mode-tabs" role="tablist" aria-label="Equipment workspaces">
              {TABS.map(([t, label, Icon]) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => go({ tab: t })}
                >
                  <Icon size={16} aria-hidden="true" /> {label}
                </button>
              ))}
            </div>
            <ActingAs actorId={actorId} onChange={setActorId} />
          </div>
          {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
          {tab === 'overview' && <Overview book={book} open={(id) => go({ tab: 'registry', item: id })} />}
          {tab === 'registry' && (
            <Registry
              book={book}
              itemId={itemId}
              select={(id) => go({ item: id })}
              act={act}
              role={actor.role}
            />
          )}
          {tab === 'uniforms' && <Uniforms book={book} act={act} />}
          {tab === 'reservations' && <Reservations book={book} act={act} />}
          {tab === 'count' && <Count book={book} act={act} role={actor.role} />}
          {tab === 'replacement' && <Replacement book={book} />}
          <small className="review-only">
            Fictional equipment records kept on this device. Availability is derived from recorded states and
            is not a safety certification.
          </small>
        </div>
      )}
    </OperationsLayout>
  );
}

type Act = (
  f: (b: EquipmentBook, s: { by: string; at: string }) => EquipmentBook,
  ok: string,
) => Promise<boolean>;

// ---------- Overview ----------

function Overview({ book, open }: { book: EquipmentBook; open: (id: string) => void }) {
  const c = bookCounts(book);
  const p = priorities(book, SNAPSHOT_DATE);
  const byCat = (Object.keys(CATEGORY_LABEL) as Category[]).map((cat) => {
    const items = book.items.filter((i) => i.category === cat && i.lifecycle === 'active');
    return { cat, items: items.length, available: items.filter((i) => availability(i).available).length };
  });
  const issued = book.issues.filter((x) => !x.returned).length;
  return (
    <>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Tracked items</dt>
          <dd>{c.tracked}</dd>
        </div>
        <div>
          <dt>Available</dt>
          <dd>{c.available}</dd>
        </div>
        <div>
          <dt>Checked out</dt>
          <dd>{c.out}</dd>
        </div>
        <div>
          <dt>Unavailable</dt>
          <dd>{c.unavailable}</dd>
        </div>
      </dl>
      <div className="comp-grid wide-left">
        <Panel
          title="Equipment priorities"
          icon={<ClipboardList size={18} />}
          detail={`${p.length} open · as of ${SNAPSHOT_DATE}`}
        >
          {p.length === 0 ? (
            <p className="rule-ok">Nothing needs attention.</p>
          ) : (
            <ul className="comp-priorities">
              {p.map((x, k) => (
                <li key={k}>
                  <button
                    type="button"
                    className={`priority-row kind-${x.kind}`}
                    onClick={() => open(x.itemId)}
                  >
                    <span className="class-chip">
                      {x.kind === 'hold'
                        ? 'Safety hold'
                        : x.kind === 'overdue'
                          ? 'Overdue return'
                          : x.kind === 'inspection'
                            ? 'Inspection'
                            : 'Maintenance'}
                    </span>
                    <span>{x.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <small className="panel-detail">
            An overdue return is an administrative exception, not a charge or a finding of fault.
          </small>
        </Panel>
        <div className="lineup-side">
          <Panel title="By category">
            <dl className="dosage">
              {byCat
                .filter((x) => x.items)
                .map((x) => (
                  <div key={x.cat}>
                    <dt>{CATEGORY_LABEL[x.cat]}</dt>
                    <dd>
                      {x.available} of {x.items} available
                    </dd>
                  </div>
                ))}
              <div>
                <dt>Uniform pieces issued</dt>
                <dd>{issued}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}

// ---------- Registry and profile ----------

function Registry({
  book,
  itemId,
  select,
  act,
  role,
}: {
  book: EquipmentBook;
  itemId: string | null;
  select: (id: string) => void;
  act: Act;
  role: 'head' | 'assistant';
}) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | ''>('');
  const list = book.items.filter(
    (i) =>
      (!cat || i.category === cat) &&
      (!q || `${i.name} ${i.id} ${i.location}`.toLowerCase().includes(q.toLowerCase())),
  );
  const item = book.items.find((i) => i.id === itemId) ?? list[0] ?? book.items[0];
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Asset registry"
        icon={<Boxes size={18} />}
        detail={`${list.length} of ${book.items.length}`}
      >
        <div className="lineup-tools">
          <label className="field inline">
            <span>Search</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, ID or location" />
          </label>
          <label className="field inline">
            <span>Category</span>
            <select value={cat} onChange={(e) => setCat(e.target.value as Category | '')}>
              <option value="">All categories</option>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ul className="ri-list asset-list">
          {list.map((i) => {
            const a = availability(i);
            return (
              <li key={i.id}>
                <button
                  type="button"
                  className="lineup-athlete"
                  aria-pressed={i.id === item.id}
                  onClick={() => select(i.id)}
                >
                  <span className="ri-name">
                    <b>{i.name}</b>
                    <small>
                      {i.id} · {i.tracking === 'quantity' ? `${i.total} units` : 'Serialized'} · {i.location}
                    </small>
                  </span>
                  <span className={`avail ${a.available ? 'yes' : 'no'}`}>
                    {a.available
                      ? i.tracking === 'quantity'
                        ? `${a.units} available`
                        : 'Available'
                      : 'Unavailable'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
      {item && <Profile key={item.id} item={item} act={act} role={role} />}
    </div>
  );
}

function Profile({ item, act, role }: { item: Item; act: Act; role: 'head' | 'assistant' }) {
  const a = availability(item);
  const roster = repository.list();
  const [holder, setHolder] = useState('');
  const [qty, setQty] = useState(1);
  const [due, setDue] = useState('2027-07-20');
  const [purpose, setPurpose] = useState('');
  const [ret, setRet] = useState<{ k: number; cond: Condition; note: string } | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [inspNote, setInspNote] = useState('');
  const holders = [
    ...SAMPLE_COACHES.map((c) => ({ id: c.id, name: c.name })),
    ...roster.map((x) => ({ id: x.id, name: x.name })),
  ];
  return (
    <div className="lineup-side">
      <Panel
        title={item.name}
        detail={`${item.id} · ${CATEGORY_LABEL[item.category]}`}
        className="asset-profile"
      >
        <p className={`avail-banner ${a.available ? 'yes' : 'no'}`} role="status">
          {a.available
            ? `Available for authorized use${item.tracking === 'quantity' ? ` · ${a.units} units in storage` : ''}`
            : `Unavailable: ${a.reasons.join('; ')}`}
        </p>
        <dl className="dosage">
          <div>
            <dt>Owner · program</dt>
            <dd>
              {item.owner} · {item.program}
            </dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{item.location}</dd>
          </div>
          <div>
            <dt>Custody</dt>
            <dd>{CUSTODY_LABEL[item.custody]}</dd>
          </div>
          <div>
            <dt>Condition</dt>
            <dd>
              {CONDITION_LABEL[item.condition]}
              {item.tracking === 'quantity' && item.unusable ? ` · ${item.unusable} unusable` : ''}
            </dd>
          </div>
          <div>
            <dt>Inspection</dt>
            <dd>
              {INSPECTION_LABEL[item.inspection]}
              {item.lastInspection ? ` · last ${item.lastInspection}` : ''}
            </dd>
          </div>
          <div>
            <dt>Safety hold</dt>
            <dd>
              {item.hold
                ? `${item.hold.reason} (${coach(item.hold.by)}, ${when(item.hold.at)})`
                : 'None recorded'}
            </dd>
          </div>
          <div>
            <dt>Maintenance</dt>
            <dd>{MAINTENANCE_LABEL[item.maintenance]}</dd>
          </div>
          <div>
            <dt>Replacement estimate</dt>
            <dd>{dollars(item.replacementCents ?? item.unitCostCents)}</dd>
          </div>
        </dl>

        {item.checkouts.length > 0 && (
          <>
            <h4 className="practice-subhead">Checked out</h4>
            <ul className="obs-log">
              {item.checkouts.map((c, k) => (
                <li key={k}>
                  <b>
                    {c.quantity} × {c.holderName}
                  </b>
                  <span>
                    Due {c.due}
                    {c.due < SNAPSHOT_DATE ? ' · overdue' : ''} · {c.purpose || 'No purpose recorded'}
                  </span>
                  {ret?.k === k ? (
                    <div className="outcome-form">
                      <label className="field">
                        <span>Condition observed</span>
                        <select
                          value={ret.cond}
                          onChange={(e) => setRet({ ...ret, cond: e.target.value as Condition })}
                        >
                          {CONDITIONS.map((x) => (
                            <option key={x} value={x}>
                              {CONDITION_LABEL[x]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Return note</span>
                        <input value={ret.note} onChange={(e) => setRet({ ...ret, note: e.target.value })} />
                      </label>
                      <button
                        type="button"
                        className="primary"
                        onClick={async () => {
                          if (
                            await act(
                              (b, s) => returnItem(b, item.id, k, ret.cond, ret.note, s),
                              `Return recorded${item.inspectionRequired ? '; inspection is now due' : ''}. Holds are unchanged.`,
                            )
                          )
                            setRet(null);
                        }}
                      >
                        Record return
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        setRet({
                          k,
                          cond: item.condition === 'unassessed' ? 'serviceable' : item.condition,
                          note: '',
                        })
                      }
                    >
                      Return
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <h4 className="practice-subhead">Check out</h4>
        <div className="checkout-form">
          <label className="field">
            <span>Recipient</span>
            <select value={holder} onChange={(e) => setHolder(e.target.value)}>
              <option value="">Choose a coach or athlete</option>
              {holders.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          {item.tracking === 'quantity' && (
            <label className="field">
              <span>Quantity</span>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            </label>
          )}
          <label className="field">
            <span>Expected return</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="field">
            <span>Purpose</span>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </label>
          <button
            type="button"
            className="primary"
            disabled={!holder || !a.available}
            onClick={async () => {
              const h = holders.find((x) => x.id === holder)!;
              if (
                await act(
                  (b, s) =>
                    checkOut(
                      b,
                      item.id,
                      {
                        holder: h.id,
                        holderName: h.name,
                        quantity: item.tracking === 'quantity' ? qty : 1,
                        due,
                        purpose,
                      },
                      s,
                    ),
                  `Checked out to ${h.name}.`,
                )
              ) {
                setHolder('');
                setPurpose('');
              }
            }}
          >
            Check out
          </button>
        </div>

        <h4 className="practice-subhead">Inspection, safety and maintenance</h4>
        <div className="checkout-form">
          {item.inspectionRequired && (
            <>
              <label className="field">
                <span>Inspection note</span>
                <input value={inspNote} onChange={(e) => setInspNote(e.target.value)} />
              </label>
              <div className="timer-secondary">
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    act(
                      (b, s) => recordInspection(b, item.id, true, inspNote, s),
                      'Inspection recorded as passed. It does not lift a safety hold.',
                    )
                  }
                >
                  Record inspection passed
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    act(
                      (b, s) => recordInspection(b, item.id, false, inspNote, s),
                      'Inspection recorded as failed.',
                    )
                  }
                >
                  Record inspection failed
                </button>
              </div>
            </>
          )}
          <label className="field">
            <span>{item.hold ? 'Release evidence' : 'Hold reason'}</span>
            <input value={holdReason} onChange={(e) => setHoldReason(e.target.value)} />
          </label>
          {item.hold ? (
            <button
              type="button"
              className="secondary"
              disabled={role !== 'head'}
              onClick={async () => {
                if (
                  await act(
                    (b, s) => releaseHold(b, item.id, holdReason, s, role),
                    'Safety hold released; the release is on the record.',
                  )
                )
                  setHoldReason('');
              }}
            >
              Release safety hold{role !== 'head' ? ' (head coach)' : ''}
            </button>
          ) : (
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                if (
                  await act(
                    (b, s) => placeHold(b, item.id, holdReason, s),
                    'Safety hold placed. The item is unavailable until an authorized release.',
                  )
                )
                  setHoldReason('');
              }}
            >
              Place safety hold
            </button>
          )}
          <label className="field">
            <span>Maintenance</span>
            <select
              value={item.maintenance}
              onChange={(e) =>
                act(
                  (b, s) => setMaintenance(b, item.id, e.target.value as Maintenance, s),
                  'Maintenance status recorded.',
                )
              }
            >
              {(Object.keys(MAINTENANCE_LABEL) as Maintenance[]).map((m) => (
                <option key={m} value={m}>
                  {MAINTENANCE_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h4 className="practice-subhead">History</h4>
        <ol className="obs-log asset-history" tabIndex={0} aria-label="History entries">
          {[...item.history].reverse().map((h, k) => (
            <li key={k}>
              <b>{h.action}</b>
              <span>{h.detail}</span>
              <small>
                {coach(h.by)} · {when(h.at)}
              </small>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

// ---------- Uniforms ----------

function Uniforms({ book, act }: { book: EquipmentBook; act: Act }) {
  const [garment, setGarment] = useState(book.uniformGarments[0].garment);
  const g = book.uniformGarments.find((x) => x.garment === garment)!;
  const roster = repository.list();
  const [athlete, setAthlete] = useState('');
  const [size, setSize] = useState(g.sizes[1]?.size ?? 'S');
  const [demand, setDemand] = useState<Record<string, number>>({});
  const [allowance, setAllowance] = useState(10);
  const [unit, setUnit] = useState(65);
  const order = uniformOrder(
    g.sizes.map((s) => ({
      size: s.size,
      demand: demand[`${garment}:${s.size}`] ?? 0,
      usable: usableStock(s),
    })),
    allowance,
    Math.round(unit * 100),
  );
  const issues = book.issues.filter((x) => x.garment === garment && !x.returned);
  const name = (id: string) => repository.get(id)?.name ?? id;
  return (
    <>
      <div className="chip-row" role="group" aria-label="Garment">
        {book.uniformGarments.map((x) => (
          <button
            key={x.garment}
            type="button"
            aria-pressed={x.garment === garment}
            onClick={() => setGarment(x.garment)}
          >
            {x.garment}
          </button>
        ))}
      </div>
      <div className="comp-grid">
        <Panel title={`${garment} stock`} icon={<Shirt size={18} />}>
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Size</th>
                <th scope="col">On hand</th>
                <th scope="col">Reserved</th>
                <th scope="col">Unusable</th>
                <th scope="col">Usable</th>
              </tr>
            </thead>
            <tbody>
              {g.sizes.map((s) => (
                <tr key={s.size}>
                  <th scope="row">{s.size}</th>
                  <td>{s.onHand}</td>
                  <td>{s.reserved}</td>
                  <td>{s.unusable}</td>
                  <td>{usableStock(s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4 className="practice-subhead">Issue to an athlete</h4>
          <div className="checkout-form">
            <label className="field">
              <span>Athlete</span>
              <select value={athlete} onChange={(e) => setAthlete(e.target.value)}>
                <option value="">Choose an athlete</option>
                {roster.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Size</span>
              <select value={size} onChange={(e) => setSize(e.target.value)}>
                {g.sizes.map((s) => (
                  <option key={s.size} value={s.size}>
                    {s.size} ({usableStock(s)} usable)
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="primary"
              disabled={!athlete}
              onClick={async () => {
                if (
                  await act(
                    (b, s) =>
                      issueUniform(
                        b,
                        {
                          athleteId: athlete,
                          garment,
                          size,
                          tag: `UN-${String(b.issues.length + 200).padStart(4, '0')}`,
                          returnRequired: true,
                        },
                        s,
                      ),
                    `${garment} (${size}) issued to ${name(athlete)}; return required.`,
                  )
                )
                  setAthlete('');
              }}
            >
              Issue
            </button>
          </div>
        </Panel>
        <Panel title="Issued and awaiting return" detail={`${issues.length} pieces`}>
          {issues.length === 0 ? (
            <p className="muted-note">None issued.</p>
          ) : (
            <ul className="obs-log">
              {issues.map((u) => (
                <li key={u.id}>
                  <b>
                    {name(u.athleteId)} · {u.size}
                  </b>
                  <span>
                    {u.tag} · issued {when(u.at)} by {coach(u.by)}
                  </span>
                  <div className="timer-secondary">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act((b, s) => returnUniform(b, u.id, 'serviceable', s), 'Return recorded.')
                      }
                    >
                      Returned serviceable
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act(
                          (b, s) => returnUniform(b, u.id, 'damaged', s),
                          'Return recorded as damaged; the piece is unusable stock.',
                        )
                      }
                    >
                      Returned damaged
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <small className="panel-detail">
            Uniform obligations are separate from clearance and from any fees.
          </small>
        </Panel>
      </div>
      <Panel title="Order planner" detail="Planning estimate only">
        <div className="lineup-tools">
          <label className="field inline">
            <span>Extra stock allowance (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={allowance}
              onChange={(e) => setAllowance(Number(e.target.value))}
            />
          </label>
          <label className="field inline">
            <span>Estimated unit cost ($)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={unit}
              onChange={(e) => setUnit(Number(e.target.value))}
            />
          </label>
        </div>
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Size</th>
              <th scope="col">Expected demand</th>
              <th scope="col">Usable stock</th>
              <th scope="col">Order</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l) => (
              <tr key={l.size}>
                <th scope="row">{l.size}</th>
                <td>
                  <input
                    type="number"
                    min={0}
                    aria-label={`${l.size} demand`}
                    value={demand[`${garment}:${l.size}`] ?? 0}
                    onChange={(e) =>
                      setDemand({
                        ...demand,
                        [`${garment}:${l.size}`]: Math.max(0, Math.round(Number(e.target.value))),
                      })
                    }
                  />
                </td>
                <td>{l.usable}</td>
                <td>{l.order}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="km-total">
          Proposed order{' '}
          <b>
            {order.units} pieces · {dollars(order.costCents)}
          </b>
        </p>
        <small className="panel-detail">
          The allowance is rounded up for each size. Taxes and shipping are not included. A purchase goes
          through Team Finance (TA-004, planned); nothing is ordered from here.
        </small>
      </Panel>
    </>
  );
}

// ---------- Reservations ----------

function Reservations({ book, act }: { book: EquipmentBook; act: Act }) {
  const reservable = book.items.filter((i) => i.lifecycle === 'active');
  const [itemId, setItemId] = useState('EQ-000101');
  const [date, setDate] = useState('2027-07-15');
  const [start, setStart] = useState('15:00');
  const [end, setEnd] = useState('16:30');
  const [setup, setSetup] = useState(15);
  const [purpose, setPurpose] = useState('');
  const [qty, setQty] = useState(1);
  const item = reservable.find((i) => i.id === itemId) ?? reservable[0];
  const c = conflicts(item, { date, start, end, setupMinutes: setup, quantity: qty });
  const w = windowOf({ start, end, setupMinutes: setup });
  const a = availability(item);
  const day = item.reservations.filter((r) => r.date === date).sort((x, y) => x.start.localeCompare(y.start));
  return (
    <div className="comp-grid">
      <Panel title="Reserve equipment" icon={<CalendarClock size={18} />}>
        <div className="checkout-form">
          <label className="field">
            <span>Equipment</span>
            <select value={item.id} onChange={(e) => setItemId(e.target.value)}>
              {reservable.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Start</span>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span>End</span>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="field">
            <span>Setup and breakdown, each (min)</span>
            <input
              type="number"
              min={0}
              max={120}
              value={setup}
              onChange={(e) => setSetup(Number(e.target.value))}
            />
          </label>
          {item.tracking === 'quantity' && (
            <label className="field">
              <span>Quantity</span>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            </label>
          )}
          <label className="field">
            <span>Purpose</span>
            <input
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Speed camp testing"
            />
          </label>
        </div>
        <p className={`avail-banner ${c.fits ? 'yes' : 'no'}`} role="status">
          Needed {hhmm(w.from)}–{hhmm(w.to)} ·{' '}
          {c.fits
            ? 'No conflicting reservation'
            : `Conflicts with ${c.overlapping.map((x) => `${x.purpose} ${x.start}–${x.end}`).join(', ')}`}
        </p>
        {!a.available && (
          <p className="timer-warn">
            Currently unavailable: {a.reasons.join('; ')}. A reservation does not override this.
          </p>
        )}
        <button
          type="button"
          className="primary"
          disabled={!c.fits}
          onClick={() =>
            act(
              (b, s) =>
                reserve(
                  b,
                  item.id,
                  {
                    date,
                    start,
                    end,
                    setupMinutes: setup,
                    purpose,
                    quantity: item.tracking === 'quantity' ? qty : 1,
                  },
                  s,
                ),
              `Reserved ${item.name} ${date} ${start}–${end}.`,
            )
          }
        >
          Reserve
        </button>
      </Panel>
      <Panel title={`${item.name} · ${date}`} detail={`${day.length} reservations`}>
        {day.length === 0 ? (
          <p className="muted-note">No reservations on this date.</p>
        ) : (
          <ul className="obs-log">
            {day.map((r) => (
              <li key={r.id} className={r.status === 'cancelled' ? 'cancelled' : undefined}>
                <b>
                  {r.start}–{r.end} · {r.purpose}
                </b>
                <span>
                  {r.status === 'cancelled'
                    ? 'Cancelled'
                    : `Confirmed · needed ${hhmm(windowOf(r).from)}–${hhmm(windowOf(r).to)}`}{' '}
                  · {coach(r.by)}
                </span>
                {r.status === 'confirmed' && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      act(
                        (b, s) => cancelReservation(b, item.id, r.id, s),
                        'Reservation cancelled; it stays in the history.',
                      )
                    }
                  >
                    Cancel
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <small className="panel-detail">
          Availability on the day still depends on location, custody, inspection and holds.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Physical count ----------

function Count({ book, act, role }: { book: EquipmentBook; act: Act; role: 'head' | 'assistant' }) {
  const quantityItems = book.items.filter((i) => i.tracking === 'quantity' && i.lifecycle === 'active');
  const open = book.counts.find((c) => c.status === 'open');
  const last = [...book.counts].reverse().find((c) => c.status === 'applied');
  const name = (id: string) => book.items.find((i) => i.id === id)?.name ?? id;
  if (!open)
    return (
      <Panel title="Physical inventory count" icon={<PackageCheck size={18} />}>
        <p>
          Count the quantity items in storage. Counts are compared with the records; nothing changes until the
          head coach applies the adjustments.
        </p>
        <button
          type="button"
          className="primary"
          onClick={() =>
            act(
              (b, s) =>
                startCount(
                  b,
                  quantityItems.map((i) => i.id),
                  s,
                  `pc-${b.counts.length + 1}`,
                ),
              `Count started for ${quantityItems.length} items.`,
            )
          }
        >
          Start count ({quantityItems.length} items)
        </button>
        {last && (
          <p className="muted-note">
            Last count applied {when(last.applied!.at)} by {coach(last.applied!.by)}.
          </p>
        )}
      </Panel>
    );
  const sum = countSummary(open);
  return (
    <Panel
      title="Physical inventory count"
      icon={<PackageCheck size={18} />}
      detail={`Started ${when(open.at)} by ${coach(open.by)}`}
    >
      <table className="prescriptions count-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Expected in storage</th>
            <th scope="col">Counted</th>
            <th scope="col">Difference</th>
          </tr>
        </thead>
        <tbody>
          {open.lines.map((l) => (
            <tr key={l.itemId}>
              <th scope="row">{name(l.itemId)}</th>
              <td>{l.expected}</td>
              <td>
                <input
                  type="number"
                  min={0}
                  aria-label={`${name(l.itemId)} counted`}
                  value={l.counted ?? ''}
                  onChange={(e) =>
                    act(
                      (b) =>
                        setCount(
                          b,
                          open.id,
                          l.itemId,
                          e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))),
                        ),
                      '',
                    )
                  }
                />
              </td>
              <td>
                {l.counted === null
                  ? 'Pending'
                  : l.counted - l.expected === 0
                    ? '0'
                    : `${l.counted - l.expected > 0 ? '+' : ''}${l.counted - l.expected}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="lineup-counts">
        <div>
          <dt>Counted</dt>
          <dd>
            {sum.counted}/{sum.total}
          </dd>
        </div>
        <div>
          <dt>Discrepancies</dt>
          <dd>{sum.discrepancies}</dd>
        </div>
        <div>
          <dt>Missing units</dt>
          <dd>{sum.missing}</dd>
        </div>
        <div>
          <dt>Excess units</dt>
          <dd>{sum.excess}</dd>
        </div>
      </dl>
      <button
        type="button"
        className="primary"
        disabled={role !== 'head' || sum.counted === 0}
        onClick={() =>
          act(
            (b, s) => applyCount(b, open.id, s, role),
            'Count applied; each adjustment is in the item history.',
          )
        }
      >
        Apply counted quantities{role !== 'head' ? ' (head coach)' : ''}
      </button>
      <small className="panel-detail">
        Uncounted items stay pending and are not treated as missing. A shortfall is not a finding of loss or
        theft.
      </small>
    </Panel>
  );
}

// ---------- Replacement ----------

function Replacement({ book }: { book: EquipmentBook }) {
  const priced = book.items.filter(
    (i) => i.lifecycle === 'active' && (i.replacementCents ?? i.unitCostCents) !== null,
  );
  const [chosen, setChosen] = useState<Record<string, boolean>>({ 'EQ-000101': true, 'EQ-000124': true });
  const [years, setYears] = useState(2);
  const [esc, setEsc] = useState(3);
  const [funded, setFunded] = useState(2000);
  const current = priced
    .filter((i) => chosen[i.id])
    .reduce((n, i) => n + (i.replacementCents ?? i.unitCostCents!), 0);
  const f = replacementForecast(current, years, esc, Math.round(funded * 100));
  return (
    <div className="comp-grid wide-left">
      <Panel title="Replacement planning" icon={<TrendingUp size={18} />} detail="Planning estimate">
        <ul className="prep-list">
          {priced.map((i) => (
            <li key={i.id} className={chosen[i.id] ? 'done' : undefined}>
              <label className="prep-check">
                <input
                  type="checkbox"
                  checked={!!chosen[i.id]}
                  onChange={(e) => setChosen({ ...chosen, [i.id]: e.target.checked })}
                />
                <span>
                  <b>{i.name}</b>
                  <small>
                    {dollars(i.replacementCents ?? i.unitCostCents)}{' '}
                    {i.tracking === 'quantity' ? 'per unit' : ''} · {CONDITION_LABEL[i.condition]} ·{' '}
                    {INSPECTION_LABEL[i.inspection]}
                  </small>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="lineup-side">
        <Panel title="Forecast">
          <div className="checkout-form">
            <label className="field">
              <span>Planning horizon (years)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={years}
                onChange={(e) => setYears(Math.max(1, Math.round(Number(e.target.value))))}
              />
            </label>
            <label className="field">
              <span>Annual cost escalation (%)</span>
              <input
                type="number"
                min={0}
                max={20}
                step="0.5"
                value={esc}
                onChange={(e) => setEsc(Number(e.target.value))}
              />
            </label>
            <label className="field">
              <span>Designated replacement funding ($)</span>
              <input
                type="number"
                min={0}
                value={funded}
                onChange={(e) => setFunded(Number(e.target.value))}
              />
            </label>
          </div>
          <dl className="dosage">
            <div>
              <dt>Current replacement estimate</dt>
              <dd>{dollars(f.currentCents)}</dd>
            </div>
            <div>
              <dt>Estimated cost in {years} years</dt>
              <dd>{dollars(f.futureCents)}</dd>
            </div>
            <div>
              <dt>Funding gap</dt>
              <dd>{dollars(f.gapCents)}</dd>
            </div>
            <div className="dosage-total">
              <dt>Annual funding target</dt>
              <dd>{dollars(f.annualCents)}</dd>
            </div>
          </dl>
          <small className="panel-detail">
            Assumes one replacement unit per selected line at the horizon. Age alone does not establish that
            equipment needs replacing; no fund availability or price is asserted.
          </small>
        </Panel>
      </div>
    </div>
  );
}
