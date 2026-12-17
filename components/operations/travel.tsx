'use client';
// 011-O.4 Travel & Team Logistics (EOS-TA-006): trips from the season's competitions (travelers proposed
// from the meet's lineup), with roster, transport, approvals, itinerary, lodging, meals, budget,
// equipment from the equipment records, travel-day checkpoints and exceptions. Planning and recording
// only: nothing is booked, paid, tracked live or authorized outside this review build.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Bus,
  CalendarClock,
  ClipboardCheck,
  DollarSign,
  Luggage,
  MapPin,
  Package,
  Users,
} from 'lucide-react';

import { availability, dollars, type EquipmentBook } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  ACCOUNT_LABEL,
  APPROVAL_DOMAINS,
  CHECKPOINTS,
  DISRUPTION_CATEGORIES,
  PERMISSION_LABEL,
  TRIP_FLOW,
  TRIP_STATE_LABEL,
  VEHICLE_TYPE_LABEL,
  addDisruption,
  addTripEquipment,
  addVehicle,
  advance,
  approvalSummary,
  assignVehicle,
  autoAssign,
  cancelTrip,
  capacity,
  checkpointSummary,
  departurePlan,
  lodging,
  newTrip,
  packEquipment,
  recordCheckpoint,
  resolveDisruption,
  returnEquipment,
  rosterCounts,
  setApproval,
  setPlan,
  setTraveler,
  setVehicleStatus,
  travelling,
  tripBudget,
  tripId,
  type Accountability,
  type ApprovalStatus,
  type Permission,
  type Selection,
  type Trip,
  type Vehicle,
} from '../../lib/operations/travel';
import type { PlanVersion } from '../../lib/planning/lifecycle';
import type { SeasonPlan } from '../../lib/planning/season';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { STORE_BLOCKED, usePlanningStore } from '../planning/records';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'overview' | 'roster' | 'transport' | 'itinerary' | 'budget' | 'equipment' | 'day' | 'exceptions';
const TABS: [Tab, string, typeof Bus][] = [
  ['overview', 'Overview', ClipboardCheck],
  ['roster', 'Roster', Users],
  ['transport', 'Transport', Bus],
  ['itinerary', 'Itinerary & lodging', CalendarClock],
  ['budget', 'Budget', DollarSign],
  ['equipment', 'Equipment', Package],
  ['day', 'Travel day', MapPin],
  ['exceptions', 'Exceptions', AlertTriangle],
];
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const cents = (v: string) => Math.max(0, Math.round(Number(v || 0) * 100));
const asDollars = (c: number) => (c / 100).toString();
type Msg = { tone: 'ok' | 'error'; text: string } | null;
type Act = (f: (t: Trip, s: { by: string; at: string }) => Trip, ok: string) => Promise<boolean>;

export function TravelLogistics() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const store = usePlanningStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [season, setSeason] = useState<SeasonPlan | null | undefined>(undefined);
  const [lineups, setLineups] = useState<readonly PlanVersion<'lineup'>[]>([]);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [book, setBook] = useState<EquipmentBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<Msg>(null);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'overview') as Tab;
  const selected = params.get('trip');

  const reload = useCallback(async () => {
    setTrips(await repo.trips());
    setBook(await repo.equipment());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (store.state !== 'ready' || !store.repo.current) return;
    void Promise.all([store.repo.current.latest('season'), store.repo.current.latest('lineup')]).then(
      ([s, l]) => {
        setSeason(s[0]?.content ?? null);
        setLineups(l);
      },
    );
  }, [store.state, store.repo]);

  const go = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  if (store.state === 'blocked')
    return (
      <OperationsLayout current="travel">
        <p className="muted-note">{STORE_BLOCKED}</p>
      </OperationsLayout>
    );
  if (!trips || !book || season === undefined)
    return (
      <OperationsLayout current="travel">
        <p>Loading travel records…</p>
      </OperationsLayout>
    );

  const trip = trips.find((t) => t.id === selected) ?? null;
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    if (!trip) return false;
    try {
      const next = f(trip, stamp());
      await repo.saveTrip(next);
      setTrips((ts) => (ts ?? []).map((x) => (x.id === next.id ? next : x)));
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const meets = (season?.competitions ?? [])
    .filter((c) => c.date)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  const create = async (meetId: string) => {
    const m = meets.find((x) => x.id === meetId)!;
    const roster = repository.list();
    const entered = lineups
      .filter((l) => l.content.competitionId === m.id)
      .flatMap((l) => Object.keys(l.content.entries))
      .map((id) => roster.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => !!a);
    const t = newTrip(
      { key: m.id, competitionId: m.id, name: m.name, date: m.date! },
      entered.map((a) => ({ id: a.id, name: a.name })),
      SAMPLE_COACHES.map((c) => ({ id: c.id, name: c.name })),
      stamp(),
    );
    await repo.saveTrip(t);
    await reload();
    setMsg({
      tone: 'ok',
      text: `Trip created for ${m.name} with ${entered.length} proposed athletes from the meet’s lineup.`,
    });
    go({ trip: t.id, tab: 'overview' });
  };

  return (
    <OperationsLayout current="travel">
      <div className="comp-page ops">
        <div className="comp-controls">
          <label className="field inline">
            <span>Trip</span>
            <select
              value={trip?.id ?? ''}
              onChange={(e) => go({ trip: e.target.value || null, tab: 'overview' })}
            >
              <option value="">Season travel portfolio</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {longDate(t.date)} · {TRIP_STATE_LABEL[t.state]}
                </option>
              ))}
            </select>
          </label>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {!trip ? (
          <Portfolio
            trips={trips}
            meets={meets}
            lineups={lineups}
            open={(id) => go({ trip: id, tab: 'overview' })}
            create={create}
          />
        ) : (
          <>
            <section className="lineup-head" aria-label="Trip">
              <div>
                <small>
                  {longDate(trip.date)}
                  {trip.nights ? ` · ${trip.nights} night${trip.nights === 1 ? '' : 's'}` : ' · same day'}
                  {trip.destination ? ` · ${trip.destination}` : ''}
                </small>
                <h3 className="live-title">{trip.name}</h3>
                <span className={`state-chip state-${trip.state}`}>{TRIP_STATE_LABEL[trip.state]}</span>
              </div>
              <dl className="lineup-counts">
                <div>
                  <dt>Athletes</dt>
                  <dd>{rosterCounts(trip).athletes}</dd>
                </div>
                <div>
                  <dt>Seats</dt>
                  <dd>
                    {capacity(trip).seats ? `${capacity(trip).travelers}/${capacity(trip).seats}` : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Estimate</dt>
                  <dd>{dollars(tripBudget(trip).totalCents)}</dd>
                </div>
              </dl>
            </section>
            <div className="live-modes">
              <div className="mode-tabs" role="tablist" aria-label="Trip workspaces">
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
            </div>
            {tab === 'overview' && <TripOverview trip={trip} act={act} role={actor.role} />}
            {tab === 'roster' && <Roster trip={trip} act={act} />}
            {tab === 'transport' && <Transport trip={trip} act={act} />}
            {tab === 'itinerary' && <Itinerary trip={trip} act={act} />}
            {tab === 'budget' && <BudgetView trip={trip} act={act} />}
            {tab === 'equipment' && <TripEquipmentView trip={trip} book={book} act={act} />}
            {tab === 'day' && <TravelDay trip={trip} act={act} />}
            {tab === 'exceptions' && <Exceptions trip={trip} act={act} />}
          </>
        )}
        <small className="review-only">
          Fictional trip records kept on this device. Nothing is booked, paid, tracked or sent; approvals are
          recorded, not issued.
        </small>
      </div>
    </OperationsLayout>
  );
}

// ---------- Portfolio ----------

function Portfolio({
  trips,
  meets,
  lineups,
  open,
  create,
}: {
  trips: Trip[];
  meets: readonly { id: string; name: string; date: string | null; priority: string }[];
  lineups: readonly PlanVersion<'lineup'>[];
  open: (id: string) => void;
  create: (id: string) => Promise<void>;
}) {
  const total = trips
    .filter((t) => t.state !== 'cancelled')
    .reduce((n, t) => n + tripBudget(t).totalCents, 0);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Season travel portfolio"
        icon={<Luggage size={18} />}
        detail={`${trips.length} trips · ${dollars(total)} planning estimate`}
      >
        <ul className="comp-priorities">
          {meets.map((m) => {
            const t = trips.find((x) => x.id === tripId(m.id));
            const entered = lineups
              .filter((l) => l.content.competitionId === m.id)
              .reduce((n, l) => n + Object.keys(l.content.entries).length, 0);
            return (
              <li key={m.id}>
                {t ? (
                  <button type="button" className="priority-row" onClick={() => open(t.id)}>
                    <span className={`state-chip state-${t.state}`}>{TRIP_STATE_LABEL[t.state]}</span>
                    <span>
                      <b>{m.name}</b> · {longDate(m.date!)} · {rosterCounts(t).athletes} athletes ·{' '}
                      {dollars(tripBudget(t).totalCents)}
                    </span>
                  </button>
                ) : (
                  <button type="button" className="priority-row" onClick={() => void create(m.id)}>
                    <span className="class-chip">No trip</span>
                    <span>
                      <b>{m.name}</b> · {longDate(m.date!)} · Priority {m.priority} · create trip (
                      {entered ? `${entered} entered athletes proposed` : 'no lineup yet'})
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <small className="panel-detail">
          Trips come from the season plan’s competitions; travelers are proposed from the meet’s lineup.
        </small>
      </Panel>
      <Panel title="How a trip runs">
        <ol className="trip-flow">
          {TRIP_FLOW.map((s) => (
            <li key={s}>{TRIP_STATE_LABEL[s]}</li>
          ))}
        </ol>
        <small className="panel-detail">
          The head coach authorizes (a review-only stand-in for the organization’s travel authority).
        </small>
      </Panel>
    </div>
  );
}

// ---------- Overview ----------

function TripOverview({ trip, act, role }: { trip: Trip; act: Act; role: 'head' | 'assistant' }) {
  const r = rosterCounts(trip);
  const ap = approvalSummary(trip);
  const cap = capacity(trip);
  const packed = trip.equipment.filter((e) => e.packed).length;
  const [reason, setReason] = useState('');
  const i = TRIP_FLOW.indexOf(trip.state);
  const next = TRIP_FLOW[i + 1];
  const done = trip.state === 'closed' || trip.state === 'cancelled';
  return (
    <div className="comp-grid wide-left">
      <Panel title="Trip preparation" icon={<ClipboardCheck size={18} />} detail="Independent dimensions">
        <dl className="dosage">
          <div>
            <dt>Selected athletes</dt>
            <dd>
              {r.athletes} · {r.proposed} still proposed
            </dd>
          </div>
          <div>
            <dt>Travel permissions recorded</dt>
            <dd>
              {r.permissionsRecorded}/{r.athletes}
            </dd>
          </div>
          <div>
            <dt>Seats assigned</dt>
            <dd>
              {cap.travelers - r.unassigned}/{cap.travelers} · {cap.seats} usable seats
            </dd>
          </div>
          <div>
            <dt>Approval dependencies</dt>
            <dd>
              {ap.satisfied}/{ap.total}
            </dd>
          </div>
          <div>
            <dt>Equipment packed</dt>
            <dd>
              {packed}/{trip.equipment.length}
            </dd>
          </div>
        </dl>
        <small className="panel-detail">These are not combined into a readiness or safety score.</small>
        <h4 className="practice-subhead">Approval dependencies</h4>
        <ul className="supp-rows">
          {APPROVAL_DOMAINS.map((d) => {
            const a = trip.approvals[d.id];
            return (
              <li key={d.id}>
                <span>
                  <b>{d.label}</b>
                  <small>{a?.by ? `${coach(a.by)} · ${a.at?.slice(0, 10)}` : 'Not recorded'}</small>
                </span>
                <select
                  aria-label={`${d.label} status`}
                  value={a?.status ?? 'pending'}
                  disabled={done}
                  onChange={(e) =>
                    act(
                      (t, s) => setApproval(t, d.id, e.target.value as ApprovalStatus, s),
                      `${d.label}: recorded.`,
                    )
                  }
                >
                  <option value="pending">Pending</option>
                  <option value="recorded">Recorded</option>
                  <option value="notRequired">Not required</option>
                </select>
              </li>
            );
          })}
        </ul>
        <small className="panel-detail">
          Recording an approval here notes that it exists; EOS does not issue it.
        </small>
      </Panel>
      <div className="lineup-side">
        <Panel title="Trip lifecycle" detail={TRIP_STATE_LABEL[trip.state]}>
          <ol className="trip-flow">
            {TRIP_FLOW.map((s, k) => (
              <li key={s} className={k < i ? 'past' : s === trip.state ? 'now' : undefined}>
                {TRIP_STATE_LABEL[s]}
              </li>
            ))}
          </ol>
          {trip.conditions.length > 0 && (
            <p className="timer-warn">
              Authorized with conditions outstanding: {trip.conditions.join('; ')}.
            </p>
          )}
          {!done && next && (
            <button
              type="button"
              className="primary big"
              onClick={() => act((t, s) => advance(t, role, s), `Trip moved to ${TRIP_STATE_LABEL[next]}.`)}
            >
              {next === 'authorized' ? 'Authorize trip' : `Move to ${TRIP_STATE_LABEL[next]}`}
            </button>
          )}
          {!done && (
            <div className="outcome-form">
              <label className="field">
                <span>Cancellation reason</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  act((t, s) => cancelTrip(t, reason, role, s), 'Trip cancelled; its records are kept.')
                }
              >
                Cancel trip{role !== 'head' ? ' (head coach)' : ''}
              </button>
            </div>
          )}
        </Panel>
        <Panel
          title="Trip history"
          detail={`${trip.history.length} ${trip.history.length === 1 ? 'entry' : 'entries'}`}
        >
          <ol className="obs-log asset-history" tabIndex={0} aria-label="History entries">
            {[...trip.history]
              .reverse()
              .slice(0, 12)
              .map((h, k) => (
                <li key={k}>
                  <span>{h.action}</span>
                  <small>
                    {coach(h.by)} · {h.at.slice(0, 10)}
                  </small>
                </li>
              ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}

// ---------- Roster ----------

function Roster({ trip, act }: { trip: Trip; act: Act }) {
  const roster = repository.list();
  const [add, setAdd] = useState('');
  const missing = roster.filter((a) => !trip.travelers.some((t) => t.id === a.id));
  return (
    <Panel
      title="Travel roster"
      icon={<Users size={18} />}
      detail={`${travelling(trip).length} selected travelers`}
    >
      <div className="lineup-tools">
        <button
          type="button"
          className="secondary"
          disabled={!trip.travelers.some((x) => x.selection === 'proposed')}
          onClick={() =>
            act(
              (t, s) =>
                t.travelers
                  .filter((x) => x.selection === 'proposed')
                  .reduce((x, tr) => setTraveler(x, tr.id, { selection: 'selected' }, s), t),
              'All proposed athletes selected.',
            )
          }
        >
          Select all proposed athletes
        </button>
        <label className="field inline">
          <span>Add an athlete</span>
          <select value={add} onChange={(e) => setAdd(e.target.value)}>
            <option value="">Choose</option>
            {missing.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.group}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          disabled={!add}
          onClick={async () => {
            const a = roster.find((x) => x.id === add)!;
            await act(
              (t, s) => ({
                ...t,
                travelers: [
                  ...t.travelers,
                  {
                    id: a.id,
                    name: a.name,
                    kind: 'athlete',
                    selection: 'proposed',
                    permission: 'outstanding',
                    vehicle: null,
                  },
                ],
                history: [...t.history, { action: `Proposed: ${a.name}`, ...s }],
              }),
              `${a.name} proposed.`,
            );
            setAdd('');
          }}
        >
          Add
        </button>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Travel roster table">
        <table className="prescriptions roster-table">
          <thead>
            <tr>
              <th scope="col">Traveler</th>
              <th scope="col">Selection</th>
              <th scope="col">Travel permission</th>
              <th scope="col">Vehicle</th>
            </tr>
          </thead>
          <tbody>
            {trip.travelers.map((t) => (
              <tr key={t.id}>
                <th scope="row">
                  {t.name}
                  <small> {t.kind === 'staff' ? 'Staff' : (repository.get(t.id)?.group ?? 'Athlete')}</small>
                </th>
                <td>
                  <select
                    aria-label={`${t.name} selection`}
                    value={t.selection}
                    onChange={(e) =>
                      act((x, s) => setTraveler(x, t.id, { selection: e.target.value as Selection }, s), '')
                    }
                  >
                    {(['proposed', 'selected', 'declined', 'removed'] as Selection[]).map((v) => (
                      <option key={v} value={v}>
                        {v[0].toUpperCase() + v.slice(1)}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    aria-label={`${t.name} permission`}
                    value={t.permission}
                    onChange={(e) =>
                      act((x, s) => setTraveler(x, t.id, { permission: e.target.value as Permission }, s), '')
                    }
                  >
                    {(Object.keys(PERMISSION_LABEL) as Permission[]).map((v) => (
                      <option key={v} value={v}>
                        {PERMISSION_LABEL[v]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{t.vehicle ? (trip.vehicles.find((v) => v.id === t.vehicle)?.label ?? '—') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Selection, permission, clearance and boarding stay separate: a recorded permission does not authorize
        boarding, and a competition restriction is not a travel prohibition.
      </small>
    </Panel>
  );
}

// ---------- Transport ----------

function Transport({ trip, act }: { trip: Trip; act: Act }) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<Vehicle['type']>('van');
  const [seats, setSeats] = useState(12);
  const [unavailable, setUnavailable] = useState(1);
  const cap = capacity(trip);
  const per = Math.max(1, seats - unavailable);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Transportation"
        icon={<Bus size={18} />}
        detail={`${cap.travelers} travelers · ${cap.seats} usable seats`}
      >
        <dl className="lineup-counts">
          <div className={cap.remaining < 0 ? 'over' : undefined}>
            <dt>Remaining seats</dt>
            <dd>{cap.remaining}</dd>
          </div>
          <div>
            <dt>Vehicles like this needed</dt>
            <dd>{Math.ceil(cap.travelers / per)}</dd>
          </div>
        </dl>
        <ul className="obs-log">
          {trip.vehicles.map((v) => {
            const on = trip.travelers.filter((t) => t.vehicle === v.id);
            return (
              <li key={v.id}>
                <b>
                  {v.label} · {VEHICLE_TYPE_LABEL[v.type]}
                </b>
                <span>
                  {on.length}/{v.seats - v.unavailableSeats} seats used · {v.status}
                  {on.length ? ` · ${on.map((t) => t.name).join(', ')}` : ''}
                </span>
                <select
                  aria-label={`${v.label} status`}
                  value={v.status}
                  onChange={(e) =>
                    act(
                      (t, s) => setVehicleStatus(t, v.id, e.target.value as Vehicle['status'], s),
                      `${v.label}: ${e.target.value}.`,
                    )
                  }
                >
                  <option value="requested">Requested</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="primary"
          disabled={!trip.vehicles.length}
          onClick={() => act((t, s) => autoAssign(t, s), 'Seats assigned in vehicle order, athletes first.')}
        >
          Assign open seats
        </button>
        <h4 className="practice-subhead">Seat assignments</h4>
        <ul className="supp-rows">
          {travelling(trip).map((t) => (
            <li key={t.id}>
              <span>
                <b>{t.name}</b>
                <small>{t.kind === 'staff' ? 'Staff' : 'Athlete'}</small>
              </span>
              <select
                aria-label={`${t.name} vehicle`}
                value={t.vehicle ?? ''}
                onChange={(e) => act((x, s) => assignVehicle(x, t.id, e.target.value || null, s), '')}
              >
                <option value="">Unassigned</option>
                {trip.vehicles
                  .filter((v) => v.status !== 'cancelled')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
              </select>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Request a vehicle">
        <div className="checkout-form">
          <label className="field">
            <span>Label</span>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Van 1" />
          </label>
          <label className="field">
            <span>Type</span>
            <select value={type} onChange={(e) => setType(e.target.value as Vehicle['type'])}>
              {(Object.keys(VEHICLE_TYPE_LABEL) as Vehicle['type'][]).map((v) => (
                <option key={v} value={v}>
                  {VEHICLE_TYPE_LABEL[v]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Passenger seats</span>
            <input
              type="number"
              min={1}
              value={seats}
              onChange={(e) => setSeats(Math.round(Number(e.target.value)))}
            />
          </label>
          <label className="field">
            <span>Unavailable seats</span>
            <input
              type="number"
              min={0}
              value={unavailable}
              onChange={(e) => setUnavailable(Math.round(Number(e.target.value)))}
            />
          </label>
          <button
            type="button"
            className="primary"
            disabled={!label.trim()}
            onClick={async () => {
              if (
                await act(
                  (t, s) => addVehicle(t, { label, type, seats, unavailableSeats: unavailable }, s),
                  `${label} requested.`,
                )
              )
                setLabel('');
            }}
          >
            Request vehicle
          </button>
        </div>
        <small className="panel-detail">
          Seats exclude drivers. Roadworthiness, insurance and driver qualification are not assessed here.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Itinerary and lodging ----------

function Itinerary({ trip, act }: { trip: Trip; act: Act }) {
  const d = departurePlan(trip.arrival, trip.plan);
  const l = lodging(trip);
  const setP = (k: keyof Trip['plan'], v: number) =>
    act((t) => setPlan(t, { plan: { ...t.plan, [k]: Math.max(0, Math.round(v)) } }), '');
  return (
    <div className="comp-grid">
      <Panel title="Departure planner" icon={<CalendarClock size={18} />}>
        <div className="checkout-form">
          <label className="field">
            <span>Venue arrival target</span>
            <input
              type="time"
              value={trip.arrival}
              onChange={(e) => act((t) => setPlan(t, { arrival: e.target.value }), '')}
            />
          </label>
          <label className="field">
            <span>Estimated travel (min)</span>
            <input
              type="number"
              min={0}
              value={trip.plan.travelMinutes}
              onChange={(e) => setP('travelMinutes', Number(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Planned stops (min)</span>
            <input
              type="number"
              min={0}
              value={trip.plan.stopMinutes}
              onChange={(e) => setP('stopMinutes', Number(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Contingency (min)</span>
            <input
              type="number"
              min={0}
              value={trip.plan.contingencyMinutes}
              onChange={(e) => setP('contingencyMinutes', Number(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Assembly before departure (min)</span>
            <input
              type="number"
              min={0}
              value={trip.plan.assemblyMinutes}
              onChange={(e) => setP('assemblyMinutes', Number(e.target.value))}
            />
          </label>
        </div>
        <ol className="brief-plan">
          <li>
            <b>{d.assembly}</b>
            <span>
              Team assembly<small>Attendance and equipment loading</small>
            </span>
            <span />
          </li>
          <li>
            <b>{d.departure}</b>
            <span>
              Proposed departure<small>{d.allowance} minutes travel allowance</small>
            </span>
            <span />
          </li>
          <li>
            <b>{trip.arrival}</b>
            <span>
              Venue arrival target<small>The meet’s own schedule governs</small>
            </span>
            <span />
          </li>
        </ol>
        {d.previousDay && <p className="timer-warn">Assembly falls on the previous day; check the plan.</p>}
        <small className="panel-detail">
          Manual estimates: no live route, traffic, weather or driver-hours check.
        </small>
      </Panel>
      <Panel
        title="Lodging"
        icon={<Luggage size={18} />}
        detail={trip.nights ? `${trip.nights} nights` : 'Same-day trip'}
      >
        <div className="checkout-form">
          <label className="field">
            <span>Nights</span>
            <input
              type="number"
              min={0}
              max={14}
              value={trip.nights}
              onChange={(e) =>
                act((t) => setPlan(t, { nights: Math.max(0, Math.round(Number(e.target.value))) }), '')
              }
            />
          </label>
          <label className="field">
            <span>Athletes per room (assumption)</span>
            <input
              type="number"
              min={1}
              max={6}
              value={trip.athletesPerRoom}
              onChange={(e) =>
                act(
                  (t) => setPlan(t, { athletesPerRoom: Math.max(1, Math.round(Number(e.target.value))) }),
                  '',
                )
              }
            />
          </label>
          <label className="field">
            <span>Destination</span>
            <input
              value={trip.destination}
              onChange={(e) => act((t) => setPlan(t, { destination: e.target.value }), '')}
            />
          </label>
        </div>
        <dl className="dosage">
          <div>
            <dt>Athlete rooms (minimum)</dt>
            <dd>{l.athleteRooms}</dd>
          </div>
          <div>
            <dt>Staff rooms</dt>
            <dd>{l.staffRooms}</dd>
          </div>
          <div className="dosage-total">
            <dt>Room nights</dt>
            <dd>{l.roomNights}</dd>
          </div>
        </dl>
        <small className="panel-detail">
          Arithmetic minimum only; safeguarding, supervision and accessibility can need more. Room assignments
          are not kept here and never appear in shared itineraries.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Budget ----------

function BudgetView({ trip, act }: { trip: Trip; act: Act }) {
  const b = tripBudget(trip);
  const set = (k: keyof Trip['budget'], v: string) =>
    act((t) => setPlan(t, { budget: { ...t.budget, [k]: cents(v) } }), '');
  const rows: [keyof Trip['budget'], string][] = [
    ['entryFeeCents', 'Entry fee per athlete ($)'],
    ['transportCents', 'Transportation total ($)'],
    ['roomRateCents', 'Room rate per night ($)'],
    ['mealPerDayCents', 'Meals per traveler per day ($)'],
    ['otherCents', 'Other costs ($)'],
  ];
  return (
    <div className="comp-grid">
      <Panel title="Trip budget inputs" icon={<DollarSign size={18} />}>
        <div className="checkout-form">
          {rows.map(([k, label]) => (
            <label key={k} className="field">
              <span>{label}</span>
              <input
                type="number"
                min={0}
                step="0.01"
                defaultValue={asDollars(trip.budget[k])}
                onBlur={(e) => set(k, e.target.value)}
              />
            </label>
          ))}
        </div>
        <small className="panel-detail">
          Amounts are entered when you leave a field. Taxes and fees not entered are excluded.
        </small>
      </Panel>
      <Panel title="Trip estimate" detail="Planning only">
        <dl className="dosage">
          <div>
            <dt>Entry fees</dt>
            <dd>{dollars(b.lines.entries)}</dd>
          </div>
          <div>
            <dt>Transportation</dt>
            <dd>{dollars(b.lines.transport)}</dd>
          </div>
          <div>
            <dt>Lodging ({lodging(trip).roomNights} room nights)</dt>
            <dd>{dollars(b.lines.lodging)}</dd>
          </div>
          <div>
            <dt>Meals</dt>
            <dd>{dollars(b.lines.meals)}</dd>
          </div>
          <div>
            <dt>Other</dt>
            <dd>{dollars(b.lines.other)}</dd>
          </div>
          <div className="dosage-total">
            <dt>Estimated trip cost</dt>
            <dd>{dollars(b.totalCents)}</dd>
          </div>
          <div>
            <dt>Per athlete</dt>
            <dd>{b.perAthleteCents === null ? '—' : dollars(b.perAthleteCents)}</dd>
          </div>
        </dl>
        <small className="panel-detail">
          Commitments, approvals and payments belong to Team Finance (TA-004, planned). A meal budget is not a
          nutrition target.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Equipment ----------

function TripEquipmentView({ trip, book, act }: { trip: Trip; book: EquipmentBook; act: Act }) {
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(1);
  const choices = book.items.filter(
    (i) => i.lifecycle === 'active' && !trip.equipment.some((e) => e.itemId === i.id),
  );
  return (
    <Panel
      title="Trip equipment"
      icon={<Package size={18} />}
      detail={`${trip.equipment.filter((e) => e.packed).length}/${trip.equipment.length} packed`}
    >
      <div className="lineup-tools">
        <label className="field inline">
          <span>Equipment</span>
          <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">Choose</option>
            {choices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
                {availability(i).available ? '' : ' (unavailable)'}
              </option>
            ))}
          </select>
        </label>
        <label className="field inline">
          <span>Quantity</span>
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Math.round(Number(e.target.value)))}
          />
        </label>
        <button
          type="button"
          className="secondary"
          disabled={!itemId}
          onClick={async () => {
            if (
              await act(
                (t, s) => addTripEquipment(t, book, itemId, qty, s),
                'Added to the trip equipment plan.',
              )
            )
              setItemId('');
          }}
        >
          Add
        </button>
      </div>
      <ul className="supp-rows">
        {trip.equipment.map((e) => {
          const item = book.items.find((i) => i.id === e.itemId);
          const a = item ? availability(item) : null;
          return (
            <li key={e.itemId}>
              <span>
                <b>
                  {e.quantity} × {e.name}
                </b>
                <small>
                  {e.returned
                    ? `Returned (${coach(e.returned.by)})`
                    : e.packed
                      ? `Packed (${coach(e.packed.by)})`
                      : a?.available
                        ? 'Planned'
                        : `Unavailable: ${a?.reasons.join('; ')}`}
                </small>
              </span>
              {!e.packed ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => act((t, s) => packEquipment(t, book, e.itemId, s), `${e.name} packed.`)}
                >
                  Mark packed
                </button>
              ) : !e.returned ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => act((t, s) => returnEquipment(t, e.itemId, s), `${e.name} returned.`)}
                >
                  Mark returned
                </button>
              ) : (
                <span className="rule-ok">Reconciled</span>
              )}
            </li>
          );
        })}
      </ul>
      <small className="panel-detail">
        Equipment comes from Equipment &amp; Inventory and keeps its holds; packing is not a safety check.
        Condition on return is recorded in Equipment &amp; Inventory.
      </small>
    </Panel>
  );
}

// ---------- Travel day ----------

function TravelDay({ trip, act }: { trip: Trip; act: Act }) {
  const [cp, setCp] = useState<string>(CHECKPOINTS[0]);
  const [note, setNote] = useState<Record<string, string>>({});
  const sum = checkpointSummary(trip, cp);
  const rec = trip.checkpoints[cp] ?? {};
  return (
    <Panel title="Travel-day checkpoints" icon={<MapPin size={18} />} detail={`${sum.total} travelers`}>
      <div className="chip-row" role="group" aria-label="Checkpoint">
        {CHECKPOINTS.map((c) => (
          <button key={c} type="button" aria-pressed={c === cp} onClick={() => setCp(c)}>
            {c}
          </button>
        ))}
      </div>
      <dl className="lineup-counts">
        {(['expected', 'present', 'boarded', 'arrived', 'released', 'exception'] as Accountability[]).map(
          (k) => (
            <div key={k}>
              <dt>{ACCOUNT_LABEL[k]}</dt>
              <dd>{sum[k]}</dd>
            </div>
          ),
        )}
      </dl>
      <ul className="supp-rows">
        {travelling(trip).map((t) => {
          const r = rec[t.id];
          return (
            <li key={t.id}>
              <span>
                <b>{t.name}</b>
                <small>
                  {r
                    ? `${ACCOUNT_LABEL[r.state]} · ${coach(r.by)} ${r.at.slice(11, 16)}${r.note ? ` · ${r.note}` : ''}`
                    : 'No record (expected)'}
                </small>
              </span>
              <select
                aria-label={`${t.name} at ${cp}`}
                value={r?.state ?? 'expected'}
                onChange={(e) => {
                  const v = e.target.value as Accountability;
                  if (v === 'exception' && !note[t.id]?.trim()) {
                    setNote({ ...note, [t.id]: note[t.id] ?? '' });
                    return;
                  }
                  void act(
                    (x, s) => recordCheckpoint(x, cp, t.id, v, s, v === 'exception' ? note[t.id] : undefined),
                    '',
                  );
                }}
              >
                {(Object.keys(ACCOUNT_LABEL) as Accountability[]).map((k) => (
                  <option key={k} value={k}>
                    {ACCOUNT_LABEL[k]}
                  </option>
                ))}
              </select>
              {note[t.id] !== undefined && (
                <span className="exception-entry">
                  <label className="field">
                    <span>{t.name} exception</span>
                    <input
                      value={note[t.id]}
                      onChange={(e) => setNote({ ...note, [t.id]: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    onClick={async () => {
                      if (
                        await act(
                          (x, s) => recordCheckpoint(x, cp, t.id, 'exception', s, note[t.id]),
                          'Exception recorded.',
                        )
                      ) {
                        const n = { ...note };
                        delete n[t.id];
                        setNote(n);
                      }
                    }}
                  >
                    Record exception
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <small className="panel-detail">
        Records are made by staff at each checkpoint; there is no live tracking. No record means expected,
        never absent. Presence is not boarding authority.
      </small>
    </Panel>
  );
}

// ---------- Exceptions ----------

function Exceptions({ trip, act }: { trip: Trip; act: Act }) {
  const [category, setCategory] = useState(DISRUPTION_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState('Head Coach');
  const [res, setRes] = useState<Record<string, string>>({});
  return (
    <div className="comp-grid">
      <Panel title="Record a travel exception" icon={<AlertTriangle size={18} />}>
        <div className="checkout-form">
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {DISRUPTION_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>What happened</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="field">
            <span>Responsible</span>
            <input value={owner} onChange={(e) => setOwner(e.target.value)} />
          </label>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (
                await act(
                  (t, s) => addDisruption(t, { category, description, owner }, s),
                  'Exception recorded.',
                )
              )
                setDescription('');
            }}
          >
            Record exception
          </button>
        </div>
        <small className="panel-detail">
          EOS records exceptions; it does not resolve emergencies, reroute travelers or make safety decisions.
        </small>
      </Panel>
      <Panel title="Exceptions" detail={`${trip.disruptions.filter((d) => !d.resolved).length} open`}>
        {trip.disruptions.length === 0 ? (
          <p className="muted-note">None recorded.</p>
        ) : (
          <ul className="obs-log">
            {trip.disruptions.map((d) => (
              <li key={d.id}>
                <b>
                  {d.category} · {d.description}
                </b>
                <span>
                  {d.owner} · {coach(d.by)} {d.at.slice(0, 10)}
                  {d.resolved ? ` · resolved: ${d.resolved.note}` : ' · open'}
                </span>
                {!d.resolved && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>Resolution</span>
                      <input
                        value={res[d.id] ?? ''}
                        onChange={(e) => setRes({ ...res, [d.id]: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act((t, s) => resolveDisruption(t, d.id, res[d.id] ?? '', s), 'Exception resolved.')
                      }
                    >
                      Resolve
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
