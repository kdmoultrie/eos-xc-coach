'use client';
// 011-TA.2 Facilities & Scheduling (EOS-TA-011): command center with the next two weeks, facility registry
// and resource hierarchy, reservation requests and recorded dispositions with conflict checks, authority
// notices and disruptions with alternative review, capacity and utilization planners, and access rules.
// EOS prepares and records; the facility authority decides. Fictional facilities only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Building2, CalendarDays, Calculator, Gauge, Lock } from 'lucide-react';
import { RecordError } from '../../lib/operations/errors';
import {
  ACTIVITY_LABEL,
  ALT_CHECKS,
  CLASS_LABEL,
  CONFLICT_LABEL,
  RES_LABEL,
  STATUS_LABEL,
  affected,
  cancelReservation,
  capacity,
  conflicts,
  draftRequests,
  markRequested,
  recordDisposition,
  recordNotice,
  recordUse,
  releaseNotice,
  resourceOf,
  setAlternative,
  statusOn,
  utilization,
  weekUse,
  type Activity,
  type FacilityBook,
  type Notice,
  type Reservation,
} from '../../lib/operations/facilities';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { TRAINING_GROUPS } from '../../lib/planning/practice';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'command' | 'facilities' | 'reservations' | 'disruptions' | 'planners' | 'access';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['facilities', 'Facilities', Building2],
  ['reservations', 'Reservations', CalendarDays],
  ['disruptions', 'Disruptions', AlertTriangle],
  ['planners', 'Planners', Calculator],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
type Act = (f: (b: FacilityBook) => FacilityBook, ok: string) => Promise<boolean>;
function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
const stateTone = (r: Reservation) =>
  r.state === 'confirmed'
    ? 'ob-ok'
    : r.state === 'requested' || r.state === 'waitlisted'
      ? 'ob-review'
      : r.state === 'draft'
        ? 'ob-na'
        : 'ob-open';

export function FacilitiesScheduling() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<FacilityBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => setBook(await repo.facilities()), [repo]);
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
      <OperationsLayout current="facilities">
        <p>Loading facility records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveFacilities(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  return (
    <OperationsLayout current="facilities">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Facilities workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">
            {book.facilities.length} facilities · as of {longDate(TODAY)}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command book={book} />}
        {tab === 'facilities' && <Registry book={book} />}
        {tab === 'reservations' && <Reservations book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'disruptions' && <Disruptions book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'planners' && <Planners book={book} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional facility records kept on this device. EOS prepares requests and records the facility
          authority’s decisions; it does not book, open, close or certify a facility.
        </small>
      </div>
    </OperationsLayout>
  );
}

function ResRow({ b, r, children }: { b: FacilityBook; r: Reservation; children?: React.ReactNode }) {
  const loc = resourceOf(b, r.resourceId)!;
  const cs = ['draft', 'requested', 'confirmed', 'waitlisted'].includes(r.state) ? conflicts(b, r) : [];
  return (
    <li className={r.state === 'cancelled' || r.state === 'declined' ? 'cancelled' : undefined}>
      <span className="ob-head">
        <b>
          {r.start}–{r.end} · {loc.resource.name} · {r.purpose}
        </b>
        <span className={`ob-cell ${stateTone(r)}`}>{RES_LABEL[r.state]}</span>
      </span>
      <span>
        {loc.facility.name} · {ACTIVITY_LABEL[r.activity]} · {r.athletes} athletes
        {r.reference ? ` · ref ${r.reference}` : ''}
        {r.used ? ` · use observed: ${r.used.athletes} athletes` : ''}
      </span>
      {cs.length > 0 && (
        <ul className="conflict-list">
          {cs.map((c, k) => (
            <li key={k}>
              <b>{CONFLICT_LABEL[c.kind]}</b>: {c.detail}
            </li>
          ))}
        </ul>
      )}
      {children}
    </li>
  );
}

function Command({ book }: { book: FacilityBook }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i));
  const upcoming = book.reservations.filter(
    (r) => r.date >= TODAY && r.date <= days[13] && r.state !== 'cancelled' && r.state !== 'declined',
  );
  const withConflicts = upcoming.filter((r) => conflicts(book, r).length);
  const dims = [
    {
      label: 'Reservation coverage',
      v: upcoming.filter((r) => r.state === 'confirmed').length,
      n: upcoming.length,
      unit: 'sessions in the next 14 days confirmed by the facility authority',
    },
    {
      label: 'Conflicts',
      v: upcoming.length - withConflicts.length,
      n: upcoming.length,
      unit: 'upcoming sessions without a recorded conflict',
    },
    {
      label: 'Operating status',
      v: book.facilities.filter((f) => statusOn(f, TODAY).status === 'open').length,
      n: book.facilities.length,
      unit: 'facilities published open today',
    },
    {
      label: 'Disruptions',
      v: affected(book).length,
      n: null,
      unit: 'sessions affected by an authority notice',
    },
  ];
  return (
    <>
      <Panel title="Facility readiness" icon={<Gauge size={18} />} detail="Independent dimensions">
        <ul className="readiness-grid">
          {dims.map((d) => (
            <li key={d.label}>
              <b>{d.label}</b>
              <span className="readiness-value">
                {d.n === null ? d.v : d.n ? `${d.v}/${d.n}` : 'Not applicable'}
              </span>
              <small>{d.unit}</small>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          A confirmed reservation does not make a facility open, safe or suitable; these are never combined
          into one score.
        </small>
      </Panel>
      <Panel title="Next 14 days" icon={<CalendarDays size={18} />} detail={`${upcoming.length} sessions`}>
        {days.map((d) => {
          const xs = upcoming.filter((r) => r.date === d).sort((a, b) => a.start.localeCompare(b.start));
          if (!xs.length) return null;
          return (
            <div key={d}>
              <h4 className="practice-subhead">{longDate(d)}</h4>
              <ul className="obs-log">
                {xs.map((r) => (
                  <ResRow key={r.id} b={book} r={r} />
                ))}
              </ul>
            </div>
          );
        })}
        <small className="panel-detail">
          The team schedule never overwrites the facility authority’s own calendar.
        </small>
      </Panel>
    </>
  );
}

function Registry({ book }: { book: FacilityBook }) {
  return (
    <div className="ops-areas">
      {book.facilities.map((f) => {
        const st = statusOn(f, TODAY);
        return (
          <Panel
            key={f.id}
            title={f.name}
            icon={<Building2 size={18} />}
            detail={CLASS_LABEL[f.classification]}
          >
            <p className={`avail-banner ${st.status === 'open' ? 'yes' : 'no'}`} role="status">
              Today: {STATUS_LABEL[st.status]}
              {st.notice
                ? ` · ${st.notice.description}`
                : st.status === 'unknown'
                  ? ' · not published by the facility authority'
                  : ''}
            </p>
            <dl className="dosage">
              <div>
                <dt>Owner</dt>
                <dd>{f.owner}</dd>
              </div>
              <div>
                <dt>Approving authority</dt>
                <dd>{f.authority}</dd>
              </div>
              <div>
                <dt>Operating hours</dt>
                <dd>{f.hours}</dd>
              </div>
              <div>
                <dt>Access</dt>
                <dd>{f.access}</dd>
              </div>
              <div>
                <dt>Accessibility</dt>
                <dd>{f.accessibility}</dd>
              </div>
            </dl>
            <h4 className="practice-subhead">Spaces</h4>
            <ul className="supp-rows">
              {f.resources.map((r) => (
                <li key={r.id}>
                  <span>
                    <b>
                      {r.parent ? '↳ ' : ''}
                      {r.name}
                    </b>
                    <small>{r.activities.map((a) => ACTIVITY_LABEL[a]).join(', ')}</small>
                  </span>
                  <span>{r.authorityLimit === null ? 'No limit recorded' : `Limit ${r.authorityLimit}`}</span>
                </li>
              ))}
            </ul>
            {f.notices.length > 0 && (
              <>
                <h4 className="practice-subhead">Authority notices</h4>
                <ul className="obs-log">
                  {f.notices.map((n) => (
                    <li key={n.id} className={n.released ? 'cancelled' : undefined}>
                      <b>{n.description}</b>
                      <span>
                        {n.from} to {n.to} · {n.authority}
                        {n.released ? ` · released by ${n.released.authority} (${n.released.reference})` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        );
      })}
      <small className="panel-detail">
        Profiles reference the facility authority’s information; EOS does not certify measurements, condition
        or safety. Whole-space reservations conflict with their parts (↳).
      </small>
    </div>
  );
}

const WEEKDAYS: [number, string][] = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
];

function Reservations({
  book,
  act,
  role,
  stamp,
}: {
  book: FacilityBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const resources = book.facilities.flatMap((f) => f.resources.map((r) => ({ f, r })));
  const [resourceId, setResourceId] = useState('R-PARK-1K');
  const [from, setFrom] = useState('2027-07-16');
  const [to, setTo] = useState('2027-07-16');
  const [days, setDays] = useState<number[]>([5]);
  const [start, setStart] = useState('15:30');
  const [end, setEnd] = useState('17:00');
  const [activity, setActivity] = useState<Activity>('intervals');
  const [groups, setGroups] = useState<string[]>(['Girls G3', 'Girls G4']);
  const [purpose, setPurpose] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});
  const roster = repository.list();
  const athletes = roster.filter((a) => groups.includes(a.group)).length;
  const preview = conflicts(book, { resourceId, date: from, start, end, activity, athletes });
  const list = [...book.reservations].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <Panel title="Reservations" icon={<CalendarDays size={18} />} detail={`${list.length} records`}>
        <ul className="obs-log">
          {list.map((r) => (
            <ResRow key={r.id} b={book} r={r}>
              {['draft', 'requested', 'waitlisted', 'confirmed'].includes(r.state) && (
                <span className="exception-entry">
                  <label className="field">
                    <span>
                      {r.id} {longDate(r.date)} reference or note
                    </span>
                    <input
                      value={refs[r.id] ?? ''}
                      onChange={(e) => setRefs({ ...refs, [r.id]: e.target.value })}
                    />
                  </label>
                  {r.state === 'draft' && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act(
                          (b) => markRequested(b, r.id, stamp()),
                          'Recorded as sent to the facility authority.',
                        )
                      }
                    >
                      Mark sent to authority
                    </button>
                  )}
                  {(r.state === 'requested' || r.state === 'waitlisted') && (
                    <>
                      <button
                        type="button"
                        className="primary"
                        disabled={!head}
                        onClick={() =>
                          act(
                            (b) => recordDisposition(b, r.id, 'confirmed', refs[r.id] ?? '', role, stamp()),
                            'Confirmation recorded.',
                          )
                        }
                      >
                        Record confirmation
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={!head}
                        onClick={() =>
                          act(
                            (b) => recordDisposition(b, r.id, 'declined', refs[r.id] ?? '', role, stamp()),
                            'Decline recorded.',
                          )
                        }
                      >
                        Record decline
                      </button>
                    </>
                  )}
                  {r.state === 'confirmed' && r.date <= TODAY && !r.used && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act(
                          (b) => recordUse(b, r.id, Number(refs[r.id] || 0), stamp()),
                          'Observed use recorded.',
                        )
                      }
                    >
                      Record observed athletes
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      act(
                        (b) => cancelReservation(b, r.id, refs[r.id] ?? '', stamp()),
                        'Cancelled; the record is kept.',
                      )
                    }
                  >
                    Cancel
                  </button>
                </span>
              )}
            </ResRow>
          ))}
        </ul>
        <small className="panel-detail">
          EOS never submits a request: mark it sent once you have contacted the facility authority.
          Confirmation is recorded with the authority’s reference and does not clear a conflict.
        </small>
      </Panel>
      <Panel title="Prepare a request">
        <div className="checkout-form">
          <label className="field">
            <span>Space</span>
            <select value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
              {resources.map(({ f, r }) => (
                <option key={r.id} value={r.id}>
                  {f.name}: {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Activity</span>
            <select value={activity} onChange={(e) => setActivity(e.target.value as Activity)}>
              {(Object.keys(ACTIVITY_LABEL) as Activity[]).map((a) => (
                <option key={a} value={a}>
                  {ACTIVITY_LABEL[a]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>First date</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>Last date (same date for one session)</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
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
            <span>Training purpose</span>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </label>
        </div>
        <fieldset className="group-picks">
          <legend>Weekdays</legend>
          {WEEKDAYS.map(([d, l]) => (
            <label key={d} className="ack">
              <input
                type="checkbox"
                checked={days.includes(d)}
                onChange={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
              />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="group-picks">
          <legend>Training groups ({athletes} athletes)</legend>
          {TRAINING_GROUPS.map((g) => (
            <label key={g} className="ack">
              <input
                type="checkbox"
                checked={groups.includes(g)}
                onChange={() =>
                  setGroups(groups.includes(g) ? groups.filter((x) => x !== g) : [...groups, g])
                }
              />
              <span>{g}</span>
            </label>
          ))}
        </fieldset>
        <p className={`avail-banner ${preview.length ? 'no' : 'yes'}`} role="status">
          {from}:{' '}
          {preview.length ? preview.map((c) => CONFLICT_LABEL[c.kind]).join('; ') : 'No recorded conflict'}
        </p>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) =>
                  draftRequests(
                    b,
                    { resourceId, start, end, activity, groups, athletes, purpose },
                    { from, to, weekdays: days },
                    stamp(),
                  ),
                'Draft request(s) prepared; nothing has been sent.',
              )
            )
              setPurpose('');
          }}
        >
          Prepare draft request
        </button>
        <small className="panel-detail">
          A series makes one draft per matching weekday, so exceptions can be cancelled individually.
        </small>
      </Panel>
    </div>
  );
}

function Disruptions({
  book,
  act,
  role,
  stamp,
}: {
  book: FacilityBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [facilityId, setFacilityId] = useState('FAC-TRACK');
  const [kind, setKind] = useState<Notice['kind']>('weather');
  const [description, setDescription] = useState('');
  const [authority, setAuthority] = useState('');
  const [from, setFrom] = useState(TODAY);
  const [to, setTo] = useState(TODAY);
  const [rel, setRel] = useState<Record<string, { authority: string; reference: string }>>({});
  const hit = affected(book);
  const active = book.facilities.flatMap((f) => f.notices.filter((n) => !n.released).map((n) => ({ f, n })));
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel
          title="Affected sessions"
          icon={<AlertTriangle size={18} />}
          detail={`${hit.length} session${hit.length === 1 ? '' : 's'}`}
        >
          {hit.length === 0 ? (
            <p className="rule-ok">No session is affected by an active notice.</p>
          ) : (
            <ul className="obs-log">
              {hit.map((r) => {
                const done = ALT_CHECKS.filter((c) => r.alternatives?.[c]).length;
                return (
                  <ResRow key={r.id} b={book} r={r}>
                    <fieldset className="alt-review">
                      <legend>
                        Alternative review · {done}/{ALT_CHECKS.length} items reviewed
                      </legend>
                      {ALT_CHECKS.map((c) => (
                        <label key={c} className="ack">
                          <input
                            type="checkbox"
                            checked={!!r.alternatives?.[c]}
                            onChange={(e) => act((b) => setAlternative(b, r.id, c, e.target.checked), '')}
                          />
                          <span>{c}</span>
                        </label>
                      ))}
                    </fieldset>
                  </ResRow>
                );
              })}
            </ul>
          )}
          <small className="panel-detail">
            A checklist is not proof of suitability, availability or safety. A change that alters the workout
            goes to the coach; EOS never substitutes workouts or shortens sessions.
          </small>
        </Panel>
        <Panel title="Active notices" detail={`${active.length}`}>
          <ul className="obs-log">
            {active.map(({ f, n }) => (
              <li key={n.id}>
                <b>
                  {f.name}: {n.description}
                </b>
                <span>
                  {n.from} to {n.to} · {n.authority}
                </span>
                <span className="exception-entry">
                  <label className="field">
                    <span>{n.id} releasing authority</span>
                    <input
                      value={rel[n.id]?.authority ?? ''}
                      onChange={(e) =>
                        setRel({
                          ...rel,
                          [n.id]: { reference: rel[n.id]?.reference ?? '', authority: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>{n.id} release reference</span>
                    <input
                      value={rel[n.id]?.reference ?? ''}
                      onChange={(e) =>
                        setRel({
                          ...rel,
                          [n.id]: { authority: rel[n.id]?.authority ?? '', reference: e.target.value },
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    disabled={role !== 'head'}
                    onClick={() =>
                      act(
                        (b) =>
                          releaseNotice(
                            b,
                            f.id,
                            n.id,
                            rel[n.id]?.authority ?? '',
                            rel[n.id]?.reference ?? '',
                            role,
                            stamp(),
                          ),
                        'Release recorded from the authority.',
                      )
                    }
                  >
                    Record release
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            EOS never declares an all-clear. A completed repair or inspection does not release a facility.
          </small>
        </Panel>
      </div>
      <Panel title="Record an authority notice">
        <div className="checkout-form">
          <label className="field">
            <span>Facility</span>
            <select value={facilityId} onChange={(e) => setFacilityId(e.target.value)}>
              {book.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Kind</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as Notice['kind'])}>
              <option value="weather">Weather</option>
              <option value="closure">Closure</option>
              <option value="limited">Limited operation</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </label>
          <label className="field">
            <span>Notice as issued</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="field">
            <span>Issuing authority</span>
            <input value={authority} onChange={(e) => setAuthority(e.target.value)} />
          </label>
          <label className="field">
            <span>From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>To</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) => recordNotice(b, facilityId, { kind, description, authority, from, to }, stamp()),
                'Notice recorded; affected sessions are listed.',
              )
            )
              setDescription('');
          }}
        >
          Record notice
        </button>
        <small className="panel-detail">
          Record what the facility or weather authority issued; EOS makes no safety decision.
        </small>
      </Panel>
    </div>
  );
}

function Planners({ book }: { book: FacilityBook }) {
  const [lim, setLim] = useState({ activity: 40, equipment: 30, staff: 36, authority: 50 });
  const [demand, setDemand] = useState(48);
  const c = capacity(lim, demand);
  const w = weekUse(book, 'R-TRACK', TODAY);
  const [avail, setAvail] = useState(25);
  const u = utilization(avail, w.confirmed, w.observed, w.requested);
  const field = (k: keyof typeof lim, label: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        value={lim[k]}
        onChange={(e) => setLim({ ...lim, [k]: Math.max(0, Math.round(Number(e.target.value))) })}
      />
    </label>
  );
  return (
    <div className="comp-grid">
      <Panel title="Training capacity scenario" icon={<Calculator size={18} />}>
        <div className="checkout-form">
          {field('activity', 'Activity capacity')}
          {field('equipment', 'Equipment-supported capacity')}
          {field('staff', 'Staff-supported capacity')}
          {field('authority', 'Recorded authority limit')}
          <label className="field">
            <span>Proposed athlete demand</span>
            <input
              type="number"
              min={0}
              value={demand}
              onChange={(e) => setDemand(Math.max(0, Math.round(Number(e.target.value))))}
            />
          </label>
        </div>
        <p className="calc-result" role="status">
          Most restrictive limit {c.limit} · demand above limit {c.above} · minimum waves {c.waves ?? '—'}
        </p>
        <small className="panel-detail">
          Arithmetic only; it cannot certify safe capacity or authorize enrollment.
        </small>
      </Panel>
      <Panel title="Track utilization this week" detail={`${longDate(TODAY)} + 6 days`}>
        <label className="field inline">
          <span>Available resource hours</span>
          <input
            type="number"
            min={0}
            value={avail}
            onChange={(e) => setAvail(Math.max(0, Number(e.target.value)))}
          />
        </label>
        <dl className="dosage">
          <div>
            <dt>Confirmed hours</dt>
            <dd>
              {w.confirmed} h · {u.scheduled === null ? '—' : `${u.scheduled}%`}
            </dd>
          </div>
          <div>
            <dt>Observed use</dt>
            <dd>
              {w.observed} h · {u.observed === null ? '—' : `${u.observed}%`}
            </dd>
          </div>
          <div>
            <dt>Requested (all active)</dt>
            <dd>
              {w.requested} h · {u.requested === null ? '—' : `${u.requested}%`}
            </dd>
          </div>
        </dl>
        <small className="panel-detail">
          Full track only. A reservation is not proof of use; observed use is recorded separately.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Facility profiles and team schedule', 'Shown', 'Shown'],
  ['Prepare and cancel requests', 'Yes', 'Yes'],
  ['Record the authority’s disposition', 'Yes, with reference', 'No'],
  ['Record notices', 'Yes', 'Yes'],
  ['Record a release', 'Yes, with reference', 'No'],
  ['Keys, door codes, security information', 'Never held', 'Never held'],
];
function Access() {
  return (
    <Panel title="Facility information access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Facility access">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Information or action</th>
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
        A reservation never issues physical access rights. Production needs the facility authority’s own
        systems (release 012).
      </small>
    </Panel>
  );
}
