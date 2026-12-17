'use client';
// 011-TA.5 Volunteers & Family Support (EOS-TA-009), coach and staff side: command center with twelve
// independent dimensions, the volunteer registry (family relationship and volunteer status kept apart; no
// athlete records), opportunities with lifecycle and assignment states, team meals and contributions,
// planners (coverage, shift conflicts, service hours, demand), season support and access rules. Family
// actions are recorded placeholders until the family experience exists. No leaderboards. Fictional.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Calculator, ClipboardList, Gauge, HandHeart, Lock, Users, UtensilsCrossed } from 'lucide-react';
import { dollars } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  ASG_LABEL,
  CATEGORY_LABEL,
  OPP_FLOW,
  OPP_LABEL,
  REQ_LABEL,
  SEASON_SUPPORT,
  advanceOpportunity,
  assign,
  createOpportunity,
  demandForecast,
  hoursScenario,
  importCrews,
  interruptOpportunity,
  mealPlan,
  qualificationGaps,
  recordRequest,
  serviceHours,
  serviceOf,
  setContribution,
  shiftConflict,
  slotsFilled,
  stepAssignment,
  tickSeason,
  verifyService,
  volunteerDims,
  withdraw,
  type Category,
  type Opportunity,
  type Requirement,
  type VolunteerBook,
} from '../../lib/operations/volunteers';
import type { HostedEvent } from '../../lib/operations/hosting';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'command' | 'volunteers' | 'opportunities' | 'meals' | 'planners' | 'access';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['volunteers', 'Volunteers', Users],
  ['opportunities', 'Opportunities', ClipboardList],
  ['meals', 'Meals & contributions', UtensilsCrossed],
  ['planners', 'Planners', Calculator],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const WINDOW_END = '2027-08-12';
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
type Act = (f: (b: VolunteerBook) => VolunteerBook, ok: string) => Promise<boolean>;

export function VolunteersFamily() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<VolunteerBook | null>(null);
  const [host, setHost] = useState<HostedEvent | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => {
    setBook(await repo.volunteers());
    setHost(await repo.hosting());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (t: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.set('tab', t);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (!book || !host)
    return (
      <OperationsLayout current="volunteers">
        <p>Loading volunteer records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveVolunteers(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const p = { book, act, role: actor.role, stamp };
  return (
    <OperationsLayout current="volunteers">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Volunteer workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">Coach and staff side · family actions are recorded placeholders</p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command book={book} />}
        {tab === 'volunteers' && <Registry book={book} />}
        {tab === 'opportunities' && <Opportunities {...p} host={host} />}
        {tab === 'meals' && <Meals {...p} />}
        {tab === 'planners' && <Planners book={book} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional volunteers kept on this device. EOS records requests, assignments and service; it sends
          nothing, clears no one for regulated work and ranks no family.
        </small>
      </div>
    </OperationsLayout>
  );
}

interface P {
  book: VolunteerBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}

function Command({ book }: { book: VolunteerBook }) {
  const dims = volunteerDims(book, TODAY, WINDOW_END);
  const verified = book.opportunities.flatMap((o) => o.assignments.filter((a) => a.state === 'verified'));
  return (
    <>
      <Panel
        title="Volunteer and family support"
        icon={<Gauge size={18} />}
        detail={`${longDate(TODAY)} to ${longDate(WINDOW_END)}`}
      >
        <ul className="readiness-grid">
          {dims.map((d) => (
            <li key={d.id}>
              <b>{d.label}</b>
              <span className="readiness-value">
                {d.n === null ? d.v : d.n === 0 ? 'Not applicable' : `${d.v}/${d.n}`}
              </span>
              <small>{d.unit}</small>
            </li>
          ))}
        </ul>
        <small className="panel-detail">No composite volunteer readiness or family commitment score.</small>
      </Panel>
      <Panel title="Team appreciation" icon={<HandHeart size={18} />} detail="Collective, private by default">
        <dl className="dosage">
          <div>
            <dt>Verified service this season</dt>
            <dd>{verified.reduce((n, a) => n + serviceHours(a), 0).toFixed(2)} h</dd>
          </div>
          <div>
            <dt>Activities supported</dt>
            <dd>
              {book.opportunities.filter((o) => o.assignments.some((a) => a.state === 'verified')).length}
            </dd>
          </div>
        </dl>
        <small className="panel-detail">
          No family leaderboard, commitment rating or athlete penalty. Public recognition needs consent.
        </small>
      </Panel>
    </>
  );
}

function Registry({ book }: { book: VolunteerBook }) {
  return (
    <Panel title="Volunteers" icon={<Users size={18} />} detail={`${book.volunteers.length} people`}>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Volunteer registry">
        <table className="prescriptions compliance-matrix">
          <thead>
            <tr>
              <th scope="col">Volunteer</th>
              <th scope="col">Status</th>
              <th scope="col">Family relationship</th>
              <th scope="col">Orientation</th>
              <th scope="col">Food handling</th>
              <th scope="col">Driver</th>
              <th scope="col">Safeguarding</th>
              <th scope="col">Verified service</th>
            </tr>
          </thead>
          <tbody>
            {book.volunteers.map((v) => {
              const svc = serviceOf(book, v.id);
              const cell = (r: Requirement) => {
                const st = v.qualifications[r];
                return (
                  <span
                    className={`ob-cell ${st === 'verified' ? 'ob-ok' : st === 'notOnFile' ? 'ob-na' : 'ob-review'}`}
                  >
                    {st === 'notOnFile' ? 'Not on file' : st[0].toUpperCase() + st.slice(1)}
                  </span>
                );
              };
              return (
                <tr key={v.id}>
                  <th scope="row">
                    {v.name}
                    <small>
                      {v.organization === 'booster' ? 'Booster' : 'Team'} · {v.interests.join(', ')}
                    </small>
                  </th>
                  <td>{v.status[0].toUpperCase() + v.status.slice(1)}</td>
                  <td>{v.family ? `Family of ${repository.get(v.family)?.name ?? 'athlete'}` : 'None'}</td>
                  <td>{cell('orientation')}</td>
                  <td>{cell('foodHandling')}</td>
                  <td>{cell('driver')}</td>
                  <td>{cell('safeguarding')}</td>
                  <td>
                    {svc.hours.toFixed(2)} h · {svc.activities}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Family relationship, volunteer status and qualifications are independent: a parent is not
        automatically a volunteer, and a volunteer sees no athlete records. Screening shows only a
        disposition. Service history is private.
      </small>
    </Panel>
  );
}

function OppCard({ o, book, act, role, stamp }: P & { o: Opportunity }) {
  const [vid, setVid] = useState('');
  const [svc, setSvc] = useState<Record<string, { m: string; b: string }>>({});
  const [reason, setReason] = useState('');
  const i = OPP_FLOW.indexOf(o.state);
  const next = i >= 0 ? OPP_FLOW[i + 1] : undefined;
  const filled = slotsFilled(o);
  const head = role === 'head';
  const name = (id: string) => book.volunteers.find((v) => v.id === id)?.name ?? id;
  return (
    <li>
      <span className="ob-head">
        <b>
          {longDate(o.date)} {o.start}–{o.end} · {o.name}
        </b>
        <span
          className={`ob-cell ${['cancelled', 'postponed'].includes(o.state) ? 'ob-open' : filled >= o.slots ? 'ob-ok' : 'ob-review'}`}
        >
          {OPP_LABEL[o.state]} · {filled}/{o.slots} slots
        </span>
      </span>
      <span>
        {CATEGORY_LABEL[o.category]} · {o.location} · coordinator {coach(o.coordinator)} · requires{' '}
        {o.requirements.map((r) => REQ_LABEL[r]).join(', ')}
      </span>
      {o.assignments.length > 0 && (
        <ul className="supp-rows asg-list">
          {o.assignments.map((a) => {
            const gaps = qualificationGaps(book, o, a.volunteerId);
            const last = a.history[a.history.length - 1];
            return (
              <li key={a.id}>
                <span>
                  <b>{name(a.volunteerId)}</b>
                  <small>
                    {ASG_LABEL[a.state]}
                    {a.state === 'exception' && last?.note ? ` · ${last.note}` : ''}
                    {a.service ? ` · ${serviceHours(a).toFixed(2)} h reported` : ''}
                    {gaps.length && !['exception', 'withdrawn'].includes(a.state)
                      ? ` · missing ${gaps.length} requirement(s)`
                      : ''}
                  </small>
                </span>
                <span className="asg-actions">
                  {['requested', 'underReview', 'proposed', 'exception'].includes(a.state) && (
                    <button
                      type="button"
                      className="primary"
                      disabled={!head}
                      onClick={() =>
                        act(
                          (b) => assign(b, o.id, a.id, role, stamp()),
                          `Assignment reviewed for ${name(a.volunteerId)}.`,
                        )
                      }
                    >
                      Assign
                    </button>
                  )}
                  {a.state === 'assigned' && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act((b) => stepAssignment(b, o.id, a.id, stamp()), 'Acceptance recorded.')
                      }
                    >
                      Record acceptance
                    </button>
                  )}
                  {a.state === 'accepted' && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => act((b) => stepAssignment(b, o.id, a.id, stamp()), 'Check-in recorded.')}
                    >
                      Record check-in
                    </button>
                  )}
                  {a.state === 'checkedIn' && (
                    <>
                      <label className="field">
                        <span>{name(a.volunteerId)} attended minutes</span>
                        <input
                          type="number"
                          min={0}
                          value={svc[a.id]?.m ?? ''}
                          onChange={(e) =>
                            setSvc({ ...svc, [a.id]: { b: svc[a.id]?.b ?? '0', m: e.target.value } })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>{name(a.volunteerId)} break minutes</span>
                        <input
                          type="number"
                          min={0}
                          value={svc[a.id]?.b ?? '0'}
                          onChange={(e) =>
                            setSvc({ ...svc, [a.id]: { m: svc[a.id]?.m ?? '', b: e.target.value } })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          act(
                            (b) =>
                              stepAssignment(b, o.id, a.id, stamp(), {
                                minutes: Math.round(Number(svc[a.id]?.m || 0)),
                                breakMinutes: Math.round(Number(svc[a.id]?.b || 0)),
                              }),
                            'Completion reported.',
                          )
                        }
                      >
                        Report completion
                      </button>
                    </>
                  )}
                  {a.state === 'completed' && (
                    <button
                      type="button"
                      className="primary"
                      disabled={!head}
                      onClick={() =>
                        act((b) => verifyService(b, o.id, a.id, role, stamp()), 'Service verified.')
                      }
                    >
                      Verify service
                    </button>
                  )}
                  {!['withdrawn', 'verified'].includes(a.state) && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act(
                          (b) => withdraw(b, o.id, a.id, 'Withdrawn by coordinator', stamp()),
                          'Withdrawn; the record is kept.',
                        )
                      }
                    >
                      Withdraw
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <span className="exception-entry">
        {['published', 'accepting', 'coordinating'].includes(o.state) && (
          <>
            <label className="field">
              <span>
                {o.name} {longDate(o.date)} family request from
              </span>
              <select value={vid} onChange={(e) => setVid(e.target.value)}>
                <option value="">Choose volunteer</option>
                {book.volunteers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!vid}
              onClick={() =>
                act((b) => recordRequest(b, o.id, vid, stamp()), 'Request recorded; it reserves no slot.')
              }
            >
              Record request
            </button>
          </>
        )}
        {next && !['cancelled', 'postponed'].includes(o.state) && (
          <button
            type="button"
            className="secondary"
            disabled={next === 'authorized' && !head}
            onClick={() =>
              act((b) => advanceOpportunity(b, o.id, role, stamp()), `${o.name}: ${OPP_LABEL[next]}.`)
            }
          >
            Move to {OPP_LABEL[next]}
          </button>
        )}
        {!['cancelled', 'postponed', 'archived', 'reconciled'].includes(o.state) && (
          <>
            <label className="field">
              <span>
                {o.name} {longDate(o.date)} cancellation reason
              </span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => interruptOpportunity(b, o.id, 'cancelled', reason, stamp()),
                  'Cancelled; records are kept.',
                )
              }
            >
              Cancel
            </button>
          </>
        )}
      </span>
    </li>
  );
}

function Opportunities(props: P & { host: HostedEvent }) {
  const { book, act, stamp, host } = props;
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('meal');
  const [date, setDate] = useState('2027-07-24');
  const [start, setStart] = useState('07:00');
  const [end, setEnd] = useState('09:30');
  const [location, setLocation] = useState('');
  const [slots, setSlots] = useState(3);
  const [reqs, setReqs] = useState<Requirement[]>(['foodHandling']);
  const list = [...book.opportunities].sort((a, b) => a.date.localeCompare(b.date));
  const hours =
    slots *
    Math.max(
      0,
      (Number(end.split(':')[0]) * 60 +
        Number(end.split(':')[1]) -
        (Number(start.split(':')[0]) * 60 + Number(start.split(':')[1]))) /
        60,
    );
  return (
    <div className="comp-grid wide-left">
      <Panel title="Opportunities" icon={<ClipboardList size={18} />} detail={`${list.length} records`}>
        <ul className="obs-log">
          {list.map((o) => (
            <OppCard key={o.id} o={o} {...props} />
          ))}
        </ul>
        <button
          type="button"
          className="secondary"
          onClick={() =>
            act(
              (b) =>
                importCrews(b, { name: host.name, date: host.date, venue: host.venue }, host.crews, stamp()),
              'Uncovered hosted-event crew slots brought in as draft opportunities.',
            )
          }
        >
          Bring in hosted-event crew gaps
        </button>
        <small className="panel-detail">
          A request reserves nothing. Assignment checks requirements and the volunteer’s other shifts: gaps
          become an exception for review, never an assignment. Accepted is not attendance; check-in is not
          completed service.
        </small>
      </Panel>
      <Panel title="Opportunity builder">
        <div className="checkout-form">
          <label className="field">
            <span>Opportunity name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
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
            <span>Location</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
          <label className="field">
            <span>Required slots</span>
            <input
              type="number"
              min={1}
              value={slots}
              onChange={(e) => setSlots(Math.max(1, Math.round(Number(e.target.value))))}
            />
          </label>
        </div>
        <fieldset className="group-picks">
          <legend>Requirements (orientation always applies)</legend>
          {(['foodHandling', 'equipment', 'driver', 'safeguarding'] as Requirement[]).map((r) => (
            <label key={r} className="ack">
              <input
                type="checkbox"
                checked={reqs.includes(r)}
                onChange={() => setReqs(reqs.includes(r) ? reqs.filter((x) => x !== r) : [...reqs, r])}
              />
              <span>{REQ_LABEL[r]}</span>
            </label>
          ))}
        </fieldset>
        <p className="calc-result" role="status">
          Estimated workforce demand {hours.toFixed(1)} person-hours
        </p>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) =>
                  createOpportunity(
                    b,
                    { name, category, date, start, end, location, slots, requirements: reqs },
                    stamp(),
                  ),
                'Draft opportunity created; nothing is published.',
              )
            )
              setName('');
          }}
        >
          Create draft
        </button>
      </Panel>
    </div>
  );
}

function Meals({ book, act, stamp }: P) {
  const [athletes, setAthletes] = useState(48);
  const [extra, setExtra] = useState(0);
  const [reserve, setReserve] = useState(25);
  const [cost, setCost] = useState(8);
  const nextMeal = book.opportunities.find(
    (o) => o.category === 'meal' && o.date >= TODAY && !['cancelled'].includes(o.state),
  );
  const pledged = book.contributions.filter(
    (c) => c.opportunityId === nextMeal?.id && c.kind === 'food' && c.state !== 'declined',
  );
  const [contrib, setContrib] = useState(pledged.reduce((n, c) => n + c.servings, 0));
  const m = mealPlan(athletes, extra, reserve, Math.round(cost * 100), contrib);
  const name = (id: string) => book.volunteers.find((v) => v.id === id)?.name ?? id;
  const opName = (id: string) => book.opportunities.find((o) => o.id === id);
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel
          title="Team meal planner"
          icon={<UtensilsCrossed size={18} />}
          detail={nextMeal ? `${nextMeal.name} · ${longDate(nextMeal.date)}` : 'No upcoming meal'}
        >
          <div className="checkout-form">
            <label className="field">
              <span>Expected athletes</span>
              <input
                type="number"
                min={0}
                value={athletes}
                onChange={(e) => setAthletes(Math.max(0, Math.round(Number(e.target.value))))}
              />
            </label>
            <label className="field">
              <span>Additional participants</span>
              <input
                type="number"
                min={0}
                value={extra}
                onChange={(e) => setExtra(Math.max(0, Math.round(Number(e.target.value))))}
              />
            </label>
            <label className="field">
              <span>Planning reserve (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={reserve}
                onChange={(e) => setReserve(Math.max(0, Math.round(Number(e.target.value))))}
              />
            </label>
            <label className="field">
              <span>Purchased meal cost ($)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={cost}
                onChange={(e) => setCost(Math.max(0, Number(e.target.value)))}
              />
            </label>
            <label className="field">
              <span>Expected contributed servings</span>
              <input
                type="number"
                min={0}
                value={contrib}
                onChange={(e) => setContrib(Math.max(0, Math.round(Number(e.target.value))))}
              />
            </label>
          </div>
          <dl className="dosage">
            <div>
              <dt>Planned servings</dt>
              <dd>{m.planned}</dd>
            </div>
            <div>
              <dt>Additional servings to source</dt>
              <dd>{m.source}</dd>
            </div>
            <div>
              <dt>Estimated purchasing budget</dt>
              <dd>{dollars(m.budgetCents)}</dd>
            </div>
            <div>
              <dt>Potential excess servings</dt>
              <dd>{m.excess}</dd>
            </div>
          </dl>
          <small className="panel-detail">
            Quantity planning only. Expected contributions are not confirmed deliveries. Dietary
            accommodations go only to authorized staff; athlete health, body composition and calorie
            information never reach meal volunteers.
          </small>
        </Panel>
      </div>
      <Panel
        title="Contributions"
        icon={<HandHeart size={18} />}
        detail={`${book.contributions.length} records`}
      >
        <ul className="supp-rows">
          {book.contributions.map((c) => (
            <li key={c.id}>
              <span>
                <b>{c.description}</b>
                <small>
                  {name(c.volunteerId)} · {opName(c.opportunityId)?.name}{' '}
                  {opName(c.opportunityId) ? longDate(opName(c.opportunityId)!.date) : ''}
                  {c.servings ? ` · ${c.servings} servings` : ''}
                </small>
              </span>
              <select
                aria-label={`${c.description} state`}
                value={c.state}
                onChange={(e) => act((b) => setContribution(b, c.id, e.target.value as 'pledged'), '')}
              >
                <option value="pledged">Pledged</option>
                <option value="received">Received</option>
                <option value="declined">Declined</option>
              </select>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          A pledge is not received, and a received item is not accepted inventory or a recognized donation.
          Money goes through Team Finance; equipment loans through Equipment &amp; Inventory.
        </small>
        <h4 className="practice-subhead">Season support planner</h4>
        <ul className="supp-rows">
          {SEASON_SUPPORT.map((k) => (
            <li key={k}>
              <label className="ack">
                <input
                  type="checkbox"
                  checked={!!book.season[k]}
                  onChange={(e) => act((b) => tickSeason(b, k, e.target.checked, stamp()), '')}
                />
                <span>{k}</span>
              </label>
              <small>{book.season[k] ? coach(book.season[k]!.by) : 'Open'}</small>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Planners({ book }: { book: VolunteerBook }) {
  const [act, setAct] = useState(12);
  const [slots, setSlots] = useState(6);
  const [hrs, setHrs] = useState(3);
  const [vols, setVols] = useState(20);
  const [avail, setAvail] = useState(9);
  const d = demandForecast(act, slots, hrs, vols, avail);
  const [start, setStart] = useState('09:00');
  const [dur, setDur] = useState(120);
  const [trans, setTrans] = useState(30);
  const [h, m] = start.split(':').map(Number);
  const c = shiftConflict([480, 600], h * 60 + (m || 0), dur, trans);
  const clock = (n: number) =>
    `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  const [people, setPeople] = useState(8);
  const [minutes, setMinutes] = useState(150);
  const [brk, setBrk] = useState(15);
  const hs = hoursScenario(people, minutes, brk);
  const n = (v: number, set: (x: number) => void, label: string, min = 0) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={min} value={v} onChange={(e) => set(Math.max(min, Number(e.target.value)))} />
    </label>
  );
  return (
    <div className="comp-grid">
      <Panel title="Season workforce demand" icon={<Calculator size={18} />}>
        <div className="checkout-form">
          {n(act, setAct, 'Upcoming activities')}
          {n(slots, setSlots, 'Average slots per activity')}
          {n(hrs, setHrs, 'Average hours per slot')}
          {n(vols, setVols, 'Available volunteers assumed')}
          {n(avail, setAvail, 'Available hours per volunteer')}
        </div>
        <p className="calc-result" role="status">
          Demand {d.demand.toFixed(1)} h · capacity {d.capacity.toFixed(1)} h · short {d.short.toFixed(1)} h
          {d.more !== null ? ` · ${d.more} more volunteers at assumed availability` : ''}
        </p>
        <small className="panel-detail">
          Aggregate estimate; availability, qualifications and willingness need individual review.
        </small>
      </Panel>
      <Panel title="Shift conflict checker">
        <p className="ops-context">Existing assignment: 08:00–10:00</p>
        <div className="checkout-form">
          <label className="field">
            <span>Proposed start</span>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          {n(dur, setDur, 'Proposed duration (min)', 15)}
          {n(trans, setTrans, 'Transition allowance (min)')}
        </div>
        <p className={`avail-banner ${c.ok ? 'yes' : 'no'}`} role="status">
          Proposed {start}–{clock(c.end)} ·{' '}
          {c.ok ? 'No conflict' : 'Scheduling conflict or insufficient transition time'}
        </p>
      </Panel>
      <Panel title="Service-hours scenario">
        <div className="checkout-form">
          {n(people, setPeople, 'Volunteers represented')}
          {n(minutes, setMinutes, 'Attendance minutes per person')}
          {n(brk, setBrk, 'Excluded break minutes')}
        </div>
        <p className="calc-result" role="status">
          {hs.total.toFixed(2)} hours total · {hs.each.toFixed(2)} per volunteer
        </p>
        <small className="panel-detail">
          Actual service needs individual attendance and verification. Service is not academic credit, pay or
          a tax value.
        </small>
      </Panel>
      <Panel title="Season coverage">
        <p className="ops-context">
          {book.opportunities.filter((o) => o.date >= TODAY).length} upcoming opportunities ·{' '}
          {book.opportunities.filter((o) => o.date >= TODAY).reduce((s, o) => s + o.slots, 0)} slots ·{' '}
          {book.opportunities
            .filter((o) => o.date >= TODAY)
            .reduce((s, o) => s + Math.min(o.slots, slotsFilled(o)), 0)}{' '}
          filled
        </p>
        <small className="panel-detail">
          One volunteer on three shifts is one person and three assignments.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Volunteer registry and assignments', 'Shown', 'Shown'],
  ['Authorize assignments and verify service', 'Yes', 'No'],
  ['Record family requests, acceptance and check-in', 'Yes', 'Yes'],
  ['Screening dispositions', 'Disposition only', 'Disposition only'],
  ['Athlete medical, financial or academic records', 'Not shown to volunteers', 'Not shown to volunteers'],
  ['Dietary accommodation details', 'Authorized staff only', 'Authorized staff only'],
  ['Family-facing sign-up', 'Planned (Parent Experience)', 'Planned'],
];
function Access() {
  return (
    <Panel title="Volunteer information access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Volunteer access">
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
        Coach and staff side only, per the founder ruling. QR check-in identifiers will carry no athlete or
        family information.
      </small>
    </Panel>
  );
}
