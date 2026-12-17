'use client';
// 011-TA.4 Meet Hosting (EOS-TA-008), cross country only: command center with sixteen independent
// dimensions, lifecycle and recorded approvals, course versions and race schedule, team registration
// review and capacity, officials and volunteer slots, venue setup and safety references with interruption
// records, the race-day board, results publication with team scoring and awards, and event finance
// scenarios. Organizer decisions are recorded with references; EOS publishes or notifies no one. Fictional.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Award,
  CalendarClock,
  ClipboardCheck,
  DollarSign,
  Flag,
  Gauge,
  MapPinned,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { formatSeconds } from '../../lib/execution/timer';
import { dollars } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import {
  APPROVAL_LABEL,
  PHASES,
  PHASE_LABEL,
  RACE_LABEL,
  SETUP,
  TEAM_LABEL,
  addResults,
  advancePhase,
  advanceRace,
  approveCourse,
  awards,
  breakEven,
  cancelRace,
  currentResult,
  hostBudget,
  hostDims,
  interrupt,
  raceLoad,
  recordApproval,
  sampleFinishers,
  scheduleIssues,
  setBudget,
  setCourse,
  setCrew,
  setOfficial,
  teamCheckIn,
  teamDisposition,
  tickSetup,
  xcTeamScores,
  type ApprovalKind,
  type Budget,
  type HostedEvent,
  type OfficialState,
  type TeamState,
} from '../../lib/operations/hosting';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'command' | 'configuration' | 'teams' | 'workforce' | 'venue' | 'eventDay' | 'results' | 'finance';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['configuration', 'Configuration', CalendarClock],
  ['teams', 'Teams & entries', Users],
  ['workforce', 'Officials & volunteers', ClipboardCheck],
  ['venue', 'Venue & safety', MapPinned],
  ['eventDay', 'Event day', Flag],
  ['results', 'Results & awards', Award],
  ['finance', 'Event finance', DollarSign],
];
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
type Act = (f: (e: HostedEvent) => HostedEvent, ok: string) => Promise<boolean>;
const OFFICIAL_LABEL: Readonly<Record<OfficialState, string>> = {
  proposed: 'Proposed',
  assigned: 'Assigned',
  accepted: 'Accepted',
  checkedIn: 'Checked in',
  withdrawn: 'Withdrawn',
};

export function MeetHosting() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [ev, setEv] = useState<HostedEvent | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => setEv(await repo.hosting()), [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (t: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.set('tab', t);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (!ev)
    return (
      <OperationsLayout current="hosting">
        <p>Loading the hosted event…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(ev);
      await repo.saveHosting(next);
      setEv(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const p = { ev, act, role: actor.role, stamp };
  return (
    <OperationsLayout current="hosting">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Meet hosting workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">
            {ev.name} · {longDate(ev.date)} · {ev.venue}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {ev.interruption && (
          <p className="avail-banner no" role="status">
            Event {ev.interruption}
            {ev.interruptionNote
              ? ` · ${ev.interruptionNote.authority} (${ev.interruptionNote.reference})`
              : ''}
          </p>
        )}
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command ev={ev} />}
        {tab === 'configuration' && <Configuration {...p} />}
        {tab === 'teams' && <Teams {...p} />}
        {tab === 'workforce' && <Workforce {...p} />}
        {tab === 'venue' && <Venue {...p} />}
        {tab === 'eventDay' && <EventDay {...p} />}
        {tab === 'results' && <Results {...p} />}
        {tab === 'finance' && <Finance {...p} />}
        <small className="review-only">
          Fictional hosted event kept on this device. EOS records the organizer’s decisions; it does not
          publish, notify, contract, open or certify anything.
        </small>
      </div>
    </OperationsLayout>
  );
}

interface P {
  ev: HostedEvent;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}

function Command({ ev }: { ev: HostedEvent }) {
  const dims = hostDims(ev);
  const load = raceLoad(ev);
  return (
    <>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Phase</dt>
          <dd>{PHASE_LABEL[ev.phase]}</dd>
        </div>
        <div>
          <dt>Teams accepted</dt>
          <dd>
            {ev.teams.filter((t) => t.state === 'accepted').length}/{ev.teams.length}
          </dd>
        </div>
        <div>
          <dt>Accepted entries</dt>
          <dd>{load.reduce((n, l) => n + l.entries, 0)}</dd>
        </div>
        <div>
          <dt>Races</dt>
          <dd>{ev.races.length}</dd>
        </div>
      </dl>
      <Panel title="Independent preparation dimensions" icon={<Gauge size={18} />} detail="16 dimensions">
        <ul className="readiness-grid">
          {dims.map((d) => (
            <li key={d.id} className={d.applicable === null ? 'planned' : undefined}>
              <b>{d.label}</b>
              <span className="readiness-value">
                {d.applicable === null
                  ? 'Elsewhere'
                  : d.applicable === 0
                    ? 'Not applicable'
                    : `${d.verified}/${d.applicable}`}
              </span>
              <small>{d.note}</small>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          No overall score: review completion does not establish event safety or authorization. The event
          opening stays with the designated authorities.
        </small>
      </Panel>
    </>
  );
}

function Configuration({ ev, act, role, stamp }: P) {
  const [desc, setDesc] = useState('');
  const [meas, setMeas] = useState('');
  const [evid, setEvid] = useState('');
  const [cAuth, setCAuth] = useState('');
  const [cRef, setCRef] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});
  const issues = scheduleIssues(ev);
  const i = PHASES.indexOf(ev.phase);
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel title="Event lifecycle" icon={<CalendarClock size={18} />} detail={PHASE_LABEL[ev.phase]}>
          <ol className="trip-flow">
            {PHASES.map((ph, k) => (
              <li key={ph} className={k < i ? 'past' : ph === ev.phase ? 'now' : undefined}>
                {PHASE_LABEL[ph]}
              </li>
            ))}
          </ol>
          {PHASES[i + 1] && (
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act((e) => advancePhase(e, role, stamp()), `Moved to ${PHASE_LABEL[PHASES[i + 1]]}.`)
              }
            >
              Move to {PHASE_LABEL[PHASES[i + 1]]}
              {head ? '' : ' (head coach)'}
            </button>
          )}
          <small className="panel-detail">
            Phases are not always linear: postponement, suspension and cancellation are recorded in Venue
            &amp; safety.
          </small>
        </Panel>
        <Panel title="Race schedule" detail={`${ev.races.length} races · ${ev.resetMin} min course reset`}>
          <ul className="supp-rows">
            {ev.races.map((r) => {
              const iss = issues.find((x) => x.race === r.id);
              return (
                <li key={r.id}>
                  <span>
                    <b>
                      {r.start} · {r.name}
                    </b>
                    <small>
                      {r.distanceM / 1000} km · planned occupancy {r.durationMin} min · capacity{' '}
                      {r.entryCapacity}
                    </small>
                  </span>
                  <span className={`ob-cell ${iss ? 'ob-open' : 'ob-ok'}`}>
                    {iss ? `Too close: ${iss.gap} of ${iss.needed} min` : 'Clear'}
                  </span>
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">Planning estimates; a scheduled time never starts a race.</small>
        </Panel>
      </div>
      <div className="lineup-side">
        <Panel title="Approvals and references">
          <ul className="obs-log">
            {ev.approvals.map((a) => (
              <li key={a.kind}>
                <b>{APPROVAL_LABEL[a.kind]}</b>
                <span>
                  {a.authority} · {a.recorded ? `recorded (${a.reference})` : 'not recorded'}
                </span>
                {!a.recorded && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>{APPROVAL_LABEL[a.kind].replace(/ reference$/, '')} reference</span>
                      <input
                        value={refs[a.kind] ?? ''}
                        onChange={(e) => setRefs({ ...refs, [a.kind]: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      disabled={!head}
                      onClick={() =>
                        act(
                          (e) => recordApproval(e, a.kind as ApprovalKind, refs[a.kind] ?? '', role, stamp()),
                          `${APPROVAL_LABEL[a.kind]} recorded.`,
                        )
                      }
                    >
                      Record
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            EOS records the authority’s decision; it does not seek, grant or certify approvals.
          </small>
        </Panel>
        <Panel
          title={`Course · version ${ev.course.version}`}
          icon={<MapPinned size={18} />}
          detail={ev.course.approved ? 'Approved' : 'Approval needed'}
        >
          <p>{ev.course.description}</p>
          <dl className="dosage">
            <div>
              <dt>Measured distance</dt>
              <dd>{ev.course.measuredM ? `${ev.course.measuredM} m` : 'Not measured'}</dd>
            </div>
            <div>
              <dt>Measurement evidence</dt>
              <dd>{ev.course.measurementEvidence ?? '—'}</dd>
            </div>
            <div>
              <dt>Approval</dt>
              <dd>
                {ev.course.approved
                  ? `${ev.course.approved.authority} (${ev.course.approved.reference})`
                  : '—'}
              </dd>
            </div>
          </dl>
          {!ev.course.approved && (
            <div className="checkout-form">
              <label className="field">
                <span>Approving authority</span>
                <input value={cAuth} onChange={(e) => setCAuth(e.target.value)} />
              </label>
              <label className="field">
                <span>Approval reference</span>
                <input value={cRef} onChange={(e) => setCRef(e.target.value)} />
              </label>
              <button
                type="button"
                className="primary"
                disabled={!head}
                onClick={() =>
                  act((e) => approveCourse(e, cAuth, cRef, role, stamp()), 'Course approval recorded.')
                }
              >
                Record course approval
              </button>
            </div>
          )}
          <h4 className="practice-subhead">Revise the course</h4>
          <div className="checkout-form">
            <label className="field">
              <span>New course description</span>
              <input value={desc} onChange={(e) => setDesc(e.target.value)} />
            </label>
            <label className="field">
              <span>Measured distance (m)</span>
              <input type="number" min={0} value={meas} onChange={(e) => setMeas(e.target.value)} />
            </label>
            <label className="field">
              <span>Measurement evidence</span>
              <input value={evid} onChange={(e) => setEvid(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                if (
                  await act(
                    (e) =>
                      setCourse(
                        e,
                        {
                          description: desc,
                          measuredM: meas ? Number(meas) : null,
                          measurementEvidence: evid || null,
                        },
                        stamp(),
                      ),
                    'New course version recorded; it needs approval.',
                  )
                )
                  setDesc('');
              }}
            >
              Record new version
            </button>
          </div>
          <small className="panel-detail">
            A change creates a new version needing approval and a review of published course information and
            result comparability. Not a measured route or emergency-access plan.
          </small>
        </Panel>
      </div>
    </div>
  );
}

function Teams({ ev, act, role, stamp }: P) {
  const load = raceLoad(ev);
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Participating teams"
        icon={<Users size={18} />}
        detail={`${ev.teams.length} registrations`}
      >
        <ul className="obs-log">
          {ev.teams.map((t) => (
            <li key={t.id}>
              <span className="ob-head">
                <b>{t.name}</b>
                <span
                  className={`ob-cell ${t.state === 'accepted' ? 'ob-ok' : t.state === 'rejected' || t.state === 'withdrawn' ? 'ob-open' : 'ob-review'}`}
                >
                  {TEAM_LABEL[t.state]}
                </span>
              </span>
              <span>
                Entries:{' '}
                {ev.races.map((r) => `${r.name.replace(' 5K', '')} ${t.entries[r.id] ?? 0}`).join(' · ')}
              </span>
              <span className="exception-entry">
                <label className="field">
                  <span>{t.name} disposition</span>
                  <select
                    value={t.state}
                    disabled={!head}
                    onChange={(e) =>
                      act(
                        (x) => teamDisposition(x, t.id, e.target.value as TeamState, role, stamp()),
                        `${t.name}: ${TEAM_LABEL[e.target.value as TeamState]}.`,
                      )
                    }
                  >
                    {(Object.keys(TEAM_LABEL) as TeamState[]).map((s) => (
                      <option key={s} value={s}>
                        {TEAM_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t.name} check-in</span>
                  <select
                    value={t.checkIn}
                    disabled={t.state !== 'accepted'}
                    onChange={(e) => act((x) => teamCheckIn(x, t.id, e.target.value as 'expected'), '')}
                  >
                    <option value="expected">Expected</option>
                    <option value="reported">Reported</option>
                    <option value="reviewRequired">Review required</option>
                  </select>
                </label>
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Fictional organizations. The organizer sees team entries only, never a team’s coaching, medical or
          financial records. Team check-in does not establish eligibility or a start.
        </small>
      </Panel>
      <Panel title="Entry capacity" detail="Planned, not a safety limit">
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Entry capacity">
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Race</th>
                <th scope="col">Accepted</th>
                <th scope="col">Pending</th>
                <th scope="col">Capacity</th>
              </tr>
            </thead>
            <tbody>
              {load.map((l) => (
                <tr key={l.race} className={l.entries > l.capacity ? 'over' : undefined}>
                  <th scope="row">{ev.races.find((r) => r.id === l.race)!.name}</th>
                  <td>{l.entries}</td>
                  <td>{l.pending}</td>
                  <td>{l.capacity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          Accepting a team that would exceed planned capacity is refused; waitlist it instead.
        </small>
      </Panel>
    </div>
  );
}

function Workforce({ ev, act, role }: P) {
  const req = ev.crews.reduce((n, c) => n + c.required, 0);
  const as = ev.crews.reduce((n, c) => n + Math.min(c.assigned, c.required), 0);
  return (
    <div className="comp-grid">
      <Panel title="Officials" icon={<ClipboardCheck size={18} />} detail={`${ev.officials.length} roles`}>
        <ul className="supp-rows">
          {ev.officials.map((o) => (
            <li key={o.id}>
              <span>
                <b>{o.role}</b>
                <small>
                  {o.name} · qualification{' '}
                  {o.qualification === 'notRequired' ? 'not required' : o.qualification}
                </small>
              </span>
              <select
                aria-label={`${o.role} state`}
                value={o.state}
                onChange={(e) =>
                  act(
                    (x) => setOfficial(x, o.id, e.target.value as OfficialState, role),
                    `${o.role}: ${OFFICIAL_LABEL[e.target.value as OfficialState]}.`,
                  )
                }
              >
                {(Object.keys(OFFICIAL_LABEL) as OfficialState[]).map((s) => (
                  <option key={s} value={s}>
                    {OFFICIAL_LABEL[s]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Credential, availability, assignment, acceptance and presence are separate. Volunteer availability
          never substitutes for a required qualification.
        </small>
      </Panel>
      <Panel
        title="Volunteer slots"
        icon={<Users size={18} />}
        detail={`${as}/${req} assigned · ${req - as} uncovered`}
      >
        <ul className="supp-rows">
          {ev.crews.map((c) => (
            <li key={c.id}>
              <span>
                <b>{c.name}</b>
                <small>
                  {c.assigned}/{c.required} slots
                </small>
              </span>
              <input
                type="number"
                min={0}
                aria-label={`${c.name} assigned`}
                value={c.assigned}
                onChange={(e) => act((x) => setCrew(x, c.id, Math.round(Number(e.target.value))), '')}
              />
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Slot planning only: identities, shift overlap, training and attendance belong to Volunteers (TA-009,
          planned). No family is assigned a shift because an athlete competes.
        </small>
      </Panel>
    </div>
  );
}

function Venue({ ev, act, role, stamp }: P) {
  const [kind, setKind] = useState<'suspended' | 'postponed' | 'cancelled' | 'resume'>('suspended');
  const [auth, setAuth] = useState('');
  const [ref, setRef] = useState('');
  const [scenario, setScenario] = useState('delay');
  const steps: Record<string, string[]> = {
    delay: [
      'Verify the revised start list',
      'Review affected officials and volunteer shifts',
      'Review dependent races and course reset',
      'Prepare the authorized schedule notice (Team Communication)',
    ],
    weather: [
      'Follow the designated weather authority',
      'Record suspension and resumption decisions with references',
      'Review athlete shelter and spectator areas',
      'Hold races until resumption is recorded',
    ],
    course: [
      'Record the authority’s course change as a new version',
      'Review published course information',
      'Note result comparability',
      'Re-brief course marshals',
    ],
  };
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel
          title="Venue setup reviews"
          icon={<MapPinned size={18} />}
          detail={`${SETUP.filter((k) => ev.setup[k]).length}/${SETUP.length} marked`}
        >
          <ul className="supp-rows">
            {SETUP.map((k) => (
              <li key={k}>
                <label className="ack">
                  <input
                    type="checkbox"
                    checked={!!ev.setup[k]}
                    onChange={(e) => act((x) => tickSetup(x, k, e.target.checked, stamp()), '')}
                  />
                  <span>{k}</span>
                </label>
                <small>
                  {ev.setup[k] ? `${coach(ev.setup[k]!.by)} · ${ev.setup[k]!.at.slice(0, 10)}` : 'Open'}
                </small>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            A marked review is a local note, not an inspection or safety certification. Facility restrictions
            stay with the facility authority.
          </small>
        </Panel>
        <Panel title="Disruption impact explorer" icon={<ShieldAlert size={18} />}>
          <div className="chip-row" role="group" aria-label="Disruption scenario">
            {[
              ['delay', 'Schedule delay'],
              ['weather', 'Weather hold'],
              ['course', 'Course change'],
            ].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={scenario === k} onClick={() => setScenario(k)}>
                {l}
              </button>
            ))}
          </div>
          <ol className="brief-plan">
            {steps[scenario].map((s) => (
              <li key={s}>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <small className="panel-detail">
            Decision support only. Safety, competition and emergency decisions stay with authorized personnel.
          </small>
        </Panel>
      </div>
      <Panel
        title="Event decisions"
        icon={<ShieldAlert size={18} />}
        detail={ev.interruption ? `Currently ${ev.interruption}` : 'None in force'}
      >
        <div className="checkout-form">
          <label className="field">
            <span>Decision</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="suspended">Suspend</option>
              <option value="postponed">Postpone</option>
              <option value="cancelled">Cancel</option>
              <option value="resume">Resume</option>
            </select>
          </label>
          <label className="field">
            <span>Designated authority</span>
            <input value={auth} onChange={(e) => setAuth(e.target.value)} />
          </label>
          <label className="field">
            <span>Decision reference</span>
            <input value={ref} onChange={(e) => setRef(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="primary"
          disabled={role !== 'head'}
          onClick={() => act((x) => interrupt(x, kind, auth, ref, role, stamp()), 'Decision recorded.')}
        >
          Record decision{role !== 'head' ? ' (head coach)' : ''}
        </button>
        <small className="panel-detail">
          EOS never decides weather is safe, issues an all-clear or resumes an event by itself.
        </small>
        <h4 className="practice-subhead">Safety references</h4>
        <ul className="supp-rows">
          {ev.approvals
            .filter((a) => a.kind === 'eap' || a.kind === 'medical')
            .map((a) => (
              <li key={a.kind}>
                <span>
                  <b>{APPROVAL_LABEL[a.kind]}</b>
                  <small>{a.authority}</small>
                </span>
                <span className={`ob-cell ${a.recorded ? 'ob-ok' : 'ob-review'}`}>
                  {a.recorded ? `Recorded (${a.reference})` : 'Not recorded'}
                </span>
              </li>
            ))}
        </ul>
      </Panel>
    </div>
  );
}

function EventDay({ ev, act, role, stamp }: P) {
  const [starts, setStarts] = useState<Record<string, string>>({});
  const [cr, setCr] = useState<Record<string, { a: string; r: string }>>({});
  const next = (s: string) =>
    ({
      scheduled: 'Call race',
      called: 'Open reporting',
      reporting: 'Authorize start',
      authorizedToStart: 'Record actual start',
      inProgress: 'Record completed',
    })[s];
  return (
    <Panel
      title="Race-day board"
      icon={<Flag size={18} />}
      detail={
        ev.phase === 'execution' ? 'Execution' : `Available in Execution (now ${PHASE_LABEL[ev.phase]})`
      }
    >
      <ul className="obs-log">
        {ev.races.map((r) => (
          <li key={r.id} className={r.state === 'cancelled' ? 'cancelled' : undefined}>
            <span className="ob-head">
              <b>
                {r.start} · {r.name}
              </b>
              <span
                className={`ob-cell ${['official', 'completed', 'provisional'].includes(r.state) ? 'ob-ok' : r.state === 'cancelled' || r.state === 'suspended' ? 'ob-open' : 'ob-review'}`}
              >
                {RACE_LABEL[r.state]}
              </span>
            </span>
            <span>{r.actualStart ? `Actual start ${r.actualStart}` : 'No actual start recorded'}</span>
            {next(r.state) && (
              <span className="exception-entry">
                {r.state === 'authorizedToStart' && (
                  <label className="field">
                    <span>{r.name} actual start</span>
                    <input
                      type="time"
                      value={starts[r.id] ?? ''}
                      onChange={(e) => setStarts({ ...starts, [r.id]: e.target.value })}
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    act(
                      (x) => advanceRace(x, r.id, starts[r.id] ?? null, role, stamp()),
                      `${r.name}: ${next(r.state)} recorded.`,
                    )
                  }
                >
                  {next(r.state)}
                </button>
                <label className="field">
                  <span>{r.name} cancellation authority</span>
                  <input
                    value={cr[r.id]?.a ?? ''}
                    onChange={(e) => setCr({ ...cr, [r.id]: { r: cr[r.id]?.r ?? '', a: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span>{r.name} cancellation reference</span>
                  <input
                    value={cr[r.id]?.r ?? ''}
                    onChange={(e) => setCr({ ...cr, [r.id]: { a: cr[r.id]?.a ?? '', r: e.target.value } })}
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={role !== 'head'}
                  onClick={() =>
                    act(
                      (x) => cancelRace(x, r.id, cr[r.id]?.a ?? '', cr[r.id]?.r ?? '', role, stamp()),
                      `${r.name} cancelled.`,
                    )
                  }
                >
                  Cancel race
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <small className="panel-detail">
        States advance only on recorded evidence. A predicted start time never marks a race started, and
        nothing advances while the event is suspended.
      </small>
    </Panel>
  );
}

function Results({ ev, act, role, stamp }: P) {
  const [raceId, setRaceId] = useState(ev.races[0].id);
  const [src, setSrc] = useState('');
  const [ref, setRef] = useState('');
  const r = ev.races.find((x) => x.id === raceId)!;
  const cur = currentResult(r);
  const order = cur ? [...cur.finishers].sort((a, b) => a.seconds - b.seconds) : [];
  const scores = cur ? xcTeamScores(cur.finishers) : [];
  const aw = awards(r, ev.awardsPerRace);
  return (
    <div className="comp-grid wide-left">
      <Panel title="Results publication" icon={<Award size={18} />} detail={RACE_LABEL[r.state]}>
        <label className="field inline">
          <span>Race</span>
          <select value={raceId} onChange={(e) => setRaceId(e.target.value)}>
            {ev.races.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {RACE_LABEL[x.state]}
              </option>
            ))}
          </select>
        </label>
        <div className="checkout-form">
          <label className="field">
            <span>Result source</span>
            <input value={src} onChange={(e) => setSrc(e.target.value)} />
          </label>
          <label className="field">
            <span>Authorizing reference</span>
            <input value={ref} onChange={(e) => setRef(e.target.value)} />
          </label>
        </div>
        <div className="timer-secondary">
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act(
                (x) => addResults(x, r.id, 'provisional', sampleFinishers(x, r.id), src, null, role, stamp()),
                'Provisional result recorded from the timing source.',
              )
            }
          >
            Load sample provisional result
          </button>
          <button
            type="button"
            className="primary"
            disabled={role !== 'head' || !cur}
            onClick={() =>
              act(
                (x) =>
                  addResults(
                    x,
                    r.id,
                    r.state === 'official' ? 'correction' : 'official',
                    cur!.finishers,
                    src,
                    ref,
                    role,
                    stamp(),
                  ),
                r.state === 'official'
                  ? 'Correction recorded; the earlier version is kept.'
                  : 'Official result authorized.',
              )
            }
          >
            {r.state === 'official' ? 'Record correction' : 'Authorize official result'}
          </button>
        </div>
        {cur && (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Race results">
            <table className="prescriptions">
              <thead>
                <tr>
                  <th scope="col">Place</th>
                  <th scope="col">Bib</th>
                  <th scope="col">Athlete</th>
                  <th scope="col">Team</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {order.slice(0, 15).map((f, k) => (
                  <tr key={f.bib}>
                    <th scope="row">{k + 1}</th>
                    <td>{f.bib}</td>
                    <td>{f.name}</td>
                    <td>{f.team}</td>
                    <td>{formatSeconds(f.seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <small className="panel-detail">
          {cur
            ? `${cur.kind === 'provisional' ? 'Provisional' : cur.kind === 'official' ? 'Official' : 'Corrected official'} · ${cur.source}${cur.reference ? ` · ${cur.reference}` : ''} · ${r.results.length} version(s) kept. `
            : ''}
          Fictional athletes. Official results need the authorizing reference; publication to teams is Team
          Communication (TA-012, planned).
        </small>
      </Panel>
      <div className="lineup-side">
        <Panel title="Team scores" detail="Simplified convention">
          <ul className="supp-rows">
            {scores.map((t, k) => (
              <li key={t.team}>
                <span>
                  <b>
                    {t.score === null ? '—' : k + 1}. {t.team}
                  </b>
                  <small>
                    {t.score === null
                      ? 'Fewer than five finishers: not scored'
                      : `Scorers ${t.scorers.join(', ')} · displacers ${t.displacers.join(', ') || '—'}`}
                  </small>
                </span>
                <span>{t.score ?? '—'}</span>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            Top five places sum; sixth and seventh displace; ties break on the sixth runner. The governing
            rules decide.
          </small>
        </Panel>
        <Panel
          title="Awards"
          icon={<Award size={18} />}
          detail={aw ? `Top ${ev.awardsPerRace} + 3 teams` : 'Needs an official result'}
        >
          {aw ? (
            <ol className="obs-log">
              {aw.individuals.map((f, k) => (
                <li key={f.bib}>
                  <span>
                    {k + 1}. {f.name}
                  </span>
                  <small>{f.team}</small>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted-note">Awards reference the official result only.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Finance({ ev, act }: P) {
  const accepted = ev.teams.filter((t) => t.state === 'accepted').length;
  const b = hostBudget(ev.budget, accepted);
  const [fixed, setFixed] = useState(3000);
  const [other, setOther] = useState(1700);
  const [ticket, setTicket] = useState(5);
  const [variable, setVariable] = useState(0.5);
  const be = breakEven(
    Math.round(fixed * 100),
    Math.round(other * 100),
    Math.round(ticket * 100),
    Math.round(variable * 100),
  );
  const fields: [keyof Budget, string, boolean][] = [
    ['teamFeeCents', 'Team registration fee ($)', true],
    ['admissions', 'Paid admissions (count)', false],
    ['ticketCents', 'Average ticket ($)', true],
    ['concessionsCents', 'Concessions sales ($)', true],
    ['sponsorshipCents', 'Sponsorship ($)', true],
    ['venueCents', 'Venue ($)', true],
    ['timingCents', 'Timing services ($)', true],
    ['officialsCents', 'Officials ($)', true],
    ['suppliesCents', 'Equipment & supplies ($)', true],
    ['awardsCents', 'Awards ($)', true],
    ['otherCents', 'Other expenses ($)', true],
  ];
  return (
    <div className="comp-grid">
      <Panel title="Hosted event budget scenario" icon={<DollarSign size={18} />}>
        <div className="checkout-form">
          {fields.map(([k, l, money]) => (
            <label key={k} className="field">
              <span>{l}</span>
              <input
                type="number"
                min={0}
                step={money ? '0.01' : '1'}
                defaultValue={money ? (ev.budget[k] / 100).toString() : ev.budget[k]}
                onBlur={(e) =>
                  act(
                    (x) =>
                      setBudget(x, {
                        [k]: money
                          ? Math.round(Number(e.target.value || 0) * 100)
                          : Math.round(Number(e.target.value || 0)),
                      }),
                    '',
                  )
                }
              />
            </label>
          ))}
        </div>
        <dl className="dosage">
          <div>
            <dt>Estimated revenue ({accepted} accepted teams)</dt>
            <dd>{dollars(b.revenueCents)}</dd>
          </div>
          <div>
            <dt>Estimated expenses</dt>
            <dd>{dollars(b.expensesCents)}</dd>
          </div>
          <div className="dosage-total">
            <dt>Projected operating balance</dt>
            <dd>
              {b.balanceCents < 0 ? '−' : ''}
              {dollars(Math.abs(b.balanceCents))}
            </dd>
          </div>
          <div>
            <dt>Operating margin</dt>
            <dd>{b.marginPct === null ? 'Not applicable' : `${b.marginPct}%`}</dd>
          </div>
        </dl>
        <small className="panel-detail">
          Planning scenario, not an approved budget. Approvals and payments belong to Team Finance (TA-004);
          revenue is never counted twice there.
        </small>
      </Panel>
      <Panel title="Break-even attendance">
        <div className="checkout-form">
          <label className="field">
            <span>Fixed and other expenses ($)</span>
            <input
              type="number"
              min={0}
              value={fixed}
              onChange={(e) => setFixed(Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label className="field">
            <span>Other net revenue ($)</span>
            <input
              type="number"
              min={0}
              value={other}
              onChange={(e) => setOther(Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label className="field">
            <span>Average ticket ($)</span>
            <input
              type="number"
              min={0}
              step="0.5"
              value={ticket}
              onChange={(e) => setTicket(Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label className="field">
            <span>Variable cost per admission ($)</span>
            <input
              type="number"
              min={0}
              step="0.25"
              value={variable}
              onChange={(e) => setVariable(Math.max(0, Number(e.target.value)))}
            />
          </label>
        </div>
        <p className="calc-result" role="status">
          {be.admissions === null
            ? 'Each admission contributes nothing: no break-even'
            : `${be.admissions} paid admissions needed · ${dollars(be.perCents)} each`}
        </p>
        <small className="panel-detail">
          A financial target never overrides venue capacity or safety restrictions.
        </small>
      </Panel>
    </div>
  );
}
