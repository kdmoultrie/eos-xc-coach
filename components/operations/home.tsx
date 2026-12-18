'use client';
// 011-O.1 Operations Home (EOS-TA-001): team context, independent readiness dimensions, the operations
// priority board (acknowledgment changes nothing), daily and weekly briefs, staff area responsibilities,
// the operations calendar and the preseason checklist. Fictional records on this device only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ClipboardList, Gauge, ListChecks, Newspaper, Users } from 'lucide-react';
import { repository } from '../../lib/repository';
import {
  AREA_LABEL,
  LEVELS,
  LEVEL_LABEL,
  PRESEASON,
  TEAM_LABEL,
  accept,
  acknowledge,
  assign,
  brief,
  calculate,
  normalizeHome,
  completion,
  operationsCalendar,
  opsPriorities,
  readiness,
  tick,
  type Area,
  type HomeBook,
  type HomeInput,
  type Level,
  type LineupState,
  type TeamContext,
} from '../../lib/operations/home';
import type { ClearanceBook } from '../../lib/operations/clearance';
import type { EquipmentBook } from '../../lib/operations/equipment';
import type { FinanceBook } from '../../lib/operations/finance';
import type { StaffBook } from '../../lib/operations/staff';
import type { FacilityBook } from '../../lib/operations/facilities';
import type { MeetOpsBook } from '../../lib/competition/meetops';
import type { HostedEvent } from '../../lib/operations/hosting';
import type { VolunteerBook } from '../../lib/operations/volunteers';
import type { DocumentBook } from '../../lib/operations/documents';
import type { CommunicationBook } from '../../lib/operations/communications';
import type { RegistrationBook } from '../../lib/operations/registration';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import type { Trip } from '../../lib/operations/travel';
import type { SeasonPlan } from '../../lib/planning/season';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { STORE_BLOCKED, usePlanningStore } from '../planning/records';
import { OperationsLayout } from './shared';
import { notifyDelegationChanged, useOpsActor } from './delegation';
import { StateNote } from './states';
import { withReturn } from '../../lib/operations/links';
import { DIM_AREA, areaOfHref, delegatedAreas, scoped } from '../../lib/operations/delegation';
import { useOpsTeam } from './context';

const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;

export function OperationsHome() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const store = usePlanningStore();
  const [book, setBook] = useState<EquipmentBook | null>(null);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [home, setHome] = useState<HomeBook | null>(null);
  const [registration, setRegistration] = useState<RegistrationBook | null>(null);
  const [clearance, setClearance] = useState<ClearanceBook | null>(null);
  const [finance, setFinance] = useState<FinanceBook | null>(null);
  const [staff, setStaff] = useState<StaffBook | null>(null);
  const [facilities, setFacilities] = useState<FacilityBook | null>(null);
  const [meetops, setMeetops] = useState<MeetOpsBook | null>(null);
  const [hosting, setHosting] = useState<HostedEvent | null>(null);
  const [volunteers, setVolunteers] = useState<VolunteerBook | null>(null);
  const [documents, setDocuments] = useState<DocumentBook | null>(null);
  const [communications, setCommunications] = useState<CommunicationBook | null>(null);
  const [season, setSeason] = useState<SeasonPlan | null | undefined>(undefined);
  const [lineups, setLineups] = useState<LineupState[]>([]);
  const [team, setTeam] = useOpsTeam();
  const [actorId, setActorId] = useOpsActor();
  const [filter, setFilter] = useState<Level | 'all'>('all');
  const [briefKind, setBriefKind] = useState<'daily' | 'weekly'>('daily');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;

  const reload = useCallback(async () => {
    setBook(await repo.equipment());
    setTrips(await repo.trips());
    setHome(normalizeHome(await repo.home()));
    setRegistration(await repo.registration());
    setClearance(await repo.clearance());
    setFinance(await repo.finance());
    setStaff(await repo.staff());
    setFacilities(await repo.facilities());
    setMeetops(await repo.meetops());
    setHosting(await repo.hosting());
    setVolunteers(await repo.volunteers());
    setDocuments(await repo.documents());
    setCommunications(await repo.communications());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (store.state !== 'ready' || !store.repo.current) return;
    void Promise.all([store.repo.current.latest('season'), store.repo.current.latest('lineup')]).then(
      ([s, l]) => {
        setSeason(s[0]?.content ?? null);
        setLineups(
          l.map((v) => ({
            competitionId: v.content.competitionId,
            division: v.content.division,
            state: v.state,
            entries: Object.keys(v.content.entries).length,
          })),
        );
      },
    );
  }, [store.state, store.repo]);

  if (store.state === 'blocked')
    return (
      <OperationsLayout current="home">
        <p className="muted-note">{STORE_BLOCKED}</p>
      </OperationsLayout>
    );
  if (
    !book ||
    !trips ||
    !home ||
    !registration ||
    !clearance ||
    !finance ||
    !staff ||
    !facilities ||
    !meetops ||
    !hosting ||
    !volunteers ||
    !documents ||
    !communications ||
    season === undefined
  )
    return (
      <OperationsLayout current="home">
        <p>Loading operations records…</p>
      </OperationsLayout>
    );

  const input: HomeInput = {
    book,
    trips,
    meets: season?.competitions ?? [],
    lineups,
    roster: repository.list(),
    today: SNAPSHOT_DATE,
    team,
    registration,
    clearance,
    finance,
    staff,
    facilities,
    meetops,
    hosting,
    volunteers,
    documents,
    communications,
  };
  // TA15-D092: an assistant sees only the areas assigned to them; the rest is counted, not shown.
  const deleg = delegatedAreas(home, actor);
  const dimScope = scoped(deleg, readiness(input), (d) => DIM_AREA[d.id]);
  const psScope = scoped(deleg, opsPriorities(input, home), (p) => p.area);
  const dims = dimScope.shown;
  const ps = psScope.shown;
  const withheld = dimScope.withheld + psScope.withheld;
  const acks = new Set(home.acks[actor.id] ?? []);
  const shown = filter === 'all' ? ps : ps.filter((p) => p.level === filter);
  const cal = scoped(deleg, operationsCalendar(input), (c) => areaOfHref(c.href)).shown;
  const br = brief(ps, SNAPSHOT_DATE, briefKind);
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const save = async (f: (h: HomeBook) => HomeBook, ok: string) => {
    try {
      const next = f(home);
      await repo.saveHome(next);
      setHome(next);
      notifyDelegationChanged();
      setMsg(ok ? { tone: 'ok', text: ok } : null);
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
    }
  };

  return (
    <OperationsLayout current="home">
      <div className="comp-page ops">
        <div className="comp-controls">
          <label className="field inline">
            <span>Team</span>
            <select value={team} onChange={(e) => setTeam(e.target.value as TeamContext)}>
              {(Object.keys(TEAM_LABEL) as TeamContext[]).map((t) => (
                <option key={t} value={t}>
                  {TEAM_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <p className="ops-context">
            {season?.title ?? 'Season'} · as of {longDate(SNAPSHOT_DATE)}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {withheld > 0 && (
          <StateNote kind="restricted">
            Showing the areas assigned to {actor.name}. {withheld} measures and priorities from areas not
            delegated to you are not shown.
          </StateNote>
        )}

        <div className="comp-grid wide-left">
          <Panel title="Operations brief" icon={<Newspaper size={18} />} detail={`${br.length} items`}>
            <div className="chip-row" role="group" aria-label="Brief">
              {(['daily', 'weekly'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={briefKind === k} onClick={() => setBriefKind(k)}>
                  {k === 'daily' ? 'Daily brief' : 'Weekly brief'}
                </button>
              ))}
            </div>
            {br.length === 0 ? (
              <p className="rule-ok">Nothing in this brief.</p>
            ) : (
              <ul className="obs-log ops-brief">
                {br.map((p) => (
                  <li key={p.id}>
                    <b>{p.title}</b>
                    <span>
                      {LEVEL_LABEL[p.level]} · {coach(p.owner)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <small className="panel-detail">
              {briefKind === 'daily'
                ? 'Immediate items and anything due today or tomorrow.'
                : 'Immediate and verification items, and anything due within 7 days.'}{' '}
              Built from the same records as the priority board.
            </small>
          </Panel>
          <Panel title="Staff responsibilities" icon={<Users size={18} />} detail="By operational area">
            <ul className="supp-rows">
              {home.assignments.map((a) => {
                const open = ps.filter((p) => p.owner === a.owner && p.area === a.area).length;
                return (
                  <li key={a.area}>
                    <span>
                      <b>{AREA_LABEL[a.area]}</b>
                      <small>
                        {a.status === 'accepted' ? 'Accepted' : 'Assigned, not yet accepted'} · {open} open
                        {open === 1 ? ' priority' : ' priorities'}
                      </small>
                    </span>
                    <select
                      aria-label={`${AREA_LABEL[a.area]} owner`}
                      value={a.owner}
                      disabled={actor.role !== 'head'}
                      onChange={(e) =>
                        save(
                          (h) => assign(h, a.area as Area, e.target.value, actor.role, stamp()),
                          `${AREA_LABEL[a.area]} assigned to ${coach(e.target.value)}.`,
                        )
                      }
                    >
                      {SAMPLE_COACHES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {a.status === 'assigned' && a.owner === actor.id && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          save((h) => accept(h, a.area, stamp()), `${AREA_LABEL[a.area]} accepted.`)
                        }
                      >
                        Accept
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <small className="panel-detail">
              Only the head coach assigns areas; the assigned coach accepts. Authorizing trips and lineups and
              releasing safety holds stay with the head coach whoever owns the area. An assistant coach works
              only in areas assigned to them; an assignment grants nothing beyond its area.
            </small>
          </Panel>
        </div>

        <Panel title="Organizational readiness" icon={<Gauge size={18} />} detail={TEAM_LABEL[team]}>
          <ul className="readiness-grid">
            {dims.map((d) => {
              const pct = completion(d);
              return (
                <li key={d.id} className={d.planned ? 'planned' : undefined}>
                  <b>{d.label}</b>
                  {d.planned ? (
                    <span className="readiness-value">Not connected</span>
                  ) : (
                    <span className="readiness-value">
                      {pct === null ? 'Not applicable' : `${d.verified}/${d.applicable}`}
                      {pct !== null && <small> {pct}%</small>}
                    </span>
                  )}
                  {pct !== null && !d.planned && (
                    <span className="readiness-bar" aria-hidden="true">
                      <span style={{ width: `${pct}%` }} />
                    </span>
                  )}
                  <small>{d.planned ? `Planned · ${d.planned}` : d.unit}</small>
                  <details>
                    <summary>How this is counted</summary>
                    <p>{d.rule}</p>
                  </details>
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            Each dimension is verified ÷ applicable with its own units. They are never averaged into a
            readiness, eligibility or safety score. Areas not yet built show Not connected, never zero.
          </small>
          <Calculator />
        </Panel>

        <Panel
          title="Operations priorities"
          icon={<ClipboardList size={18} />}
          detail={`${ps.length} from current records`}
        >
          <div className="chip-row" role="group" aria-label="Priority filter">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              All ({ps.length})
            </button>
            {LEVELS.map((l) => {
              const n = ps.filter((p) => p.level === l).length;
              return n ? (
                <button key={l} type="button" aria-pressed={filter === l} onClick={() => setFilter(l)}>
                  {LEVEL_LABEL[l]} ({n})
                </button>
              ) : null;
            })}
          </div>
          <ul className="ops-board">
            {shown.map((p) => (
              <li key={p.id} className={`level-${p.level}`}>
                <div>
                  <span className="class-chip">{LEVEL_LABEL[p.level]}</span>
                  <Link href={withReturn(p.href, '/operations/')}>{p.title}</Link>
                  <small>
                    {p.detail} · Owner: {coach(p.owner)} · {AREA_LABEL[p.area]}
                  </small>
                  <small className="ops-rule">Rule: {p.rule}</small>
                </div>
                <label className="ack">
                  <input
                    type="checkbox"
                    checked={acks.has(p.id)}
                    onChange={(e) => save((h) => acknowledge(h, actor.id, p.id, e.target.checked), '')}
                  />
                  <span>Acknowledged</span>
                </label>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            {acks.size} of {ps.length} acknowledged by {actor.name}. Acknowledging is review only: the
            underlying record is unchanged and the priority stays until the record changes. Priorities come
            from stated rules, not an urgency score.
          </small>
        </Panel>

        <div className="comp-grid">
          <Panel title="Operations calendar" icon={<CalendarDays size={18} />} detail="Next 45 days">
            {cal.length === 0 ? (
              <p className="muted-note">Nothing scheduled in the next 45 days.</p>
            ) : (
              <ol className="ops-calendar">
                {cal.map((c, k) => (
                  <li key={k}>
                    <b>{longDate(c.date)}</b>
                    <Link href={withReturn(c.href, '/operations/')}>{c.text}</Link>
                  </li>
                ))}
              </ol>
            )}
            <small className="panel-detail">
              From the season plan, trips, reservations and expected returns.
            </small>
          </Panel>
          <Panel
            title="Season readiness planner"
            icon={<ListChecks size={18} />}
            detail={`Preseason · ${PRESEASON.filter((i) => home.checklist[i]).length}/${PRESEASON.length}`}
          >
            <ul className="supp-rows">
              {PRESEASON.map((i) => {
                const s = home.checklist[i];
                return (
                  <li key={i}>
                    <label className="ack">
                      <input
                        type="checkbox"
                        checked={!!s}
                        onChange={(e) => save((h) => tick(h, i, e.target.checked, stamp()), '')}
                      />
                      <span>{i}</span>
                    </label>
                    <small>{s ? `${coach(s.by)} · ${s.at.slice(0, 10)}` : 'Open'}</small>
                  </li>
                );
              })}
            </ul>
            <small className="panel-detail">
              A planning checklist: ticking an item records who ticked it, not that the work was verified.
            </small>
          </Panel>
        </div>
        <small className="review-only">
          Fictional operations records kept on this device. Nothing is sent, assigned outside this review
          build or verified by an outside authority.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Calculator() {
  const [total, setTotal] = useState(84);
  const [exempt, setExempt] = useState(4);
  const [done, setDone] = useState(72);
  const r = calculate(total, exempt, done);
  return (
    <details className="ops-calc">
      <summary>Completion calculator</summary>
      <div className="checkout-form">
        <label className="field">
          <span>Total obligations</span>
          <input type="number" min={0} value={total} onChange={(e) => setTotal(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Verified exempt</span>
          <input type="number" min={0} value={exempt} onChange={(e) => setExempt(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Verified complete</span>
          <input type="number" min={0} value={done} onChange={(e) => setDone(Number(e.target.value))} />
        </label>
      </div>
      <p className="calc-result" role="status">
        {r.percent === null ? 'Not applicable' : `${r.percent}%`} · {r.applicable} applicable ·{' '}
        {r.notComplete} not verified complete
      </p>
      <small className="panel-detail">
        A completion measure, not a prediction. A waiver needs authorized evidence; missing information is
        never an exemption.
      </small>
    </details>
  );
}
