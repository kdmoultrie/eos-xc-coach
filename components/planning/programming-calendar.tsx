'use client';
// 06.14 Programming Calendar (VR-102, VR-103; 18 acceptance tests approved 10 Dec 2026): running,
// strength, plyometrics and recovery for a population across season, month, week and day views, with
// the conflict center, publication queue and horizon, and rescheduling with an impact review.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Footprints,
  HeartPulse,
  Moon,
  Rabbit,
  Send,
  Timer,
  Trophy,
} from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import {
  DEFAULT_HORIZON_WEEKS,
  DOMAINS,
  dayProgram,
  horizonWeeks,
  insideHorizon,
  publicationQueue,
  swapDays,
  weekConflicts,
  weekTotals,
  withAdjustment,
  type DayProgram,
  type Domain,
} from '../../lib/planning/calendar';
import {
  LifecycleError,
  REVIEW_ONLY_POLICY,
  editDraft,
  publish,
  revise,
  schedule,
  type PlanVersion,
} from '../../lib/planning/lifecycle';
import { TRAINING_GROUPS, type Practice } from '../../lib/planning/practice';
import {
  phaseCode,
  phaseOn,
  seasonWeek,
  weekStarts,
  weeksIn,
  type Block,
  type SeasonPlan,
} from '../../lib/planning/season';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { addDays, mondayOf, weekDates, type WeekPlan } from '../../lib/planning/week';
import { dayLabel, longDate, monthDay, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import {
  MessageBanner,
  STATE_LABELS,
  StateChip,
  STORE_BLOCKED,
  now,
  usePlanningStore,
  type Message,
} from './records';
import { PhaseStrip } from './season-parts';

type View = 'season' | 'month' | 'week' | 'day';
const VIEWS: readonly View[] = ['season', 'month', 'week', 'day'];
const VIEW_LABELS: Record<View, string> = { season: 'Season', month: 'Month', week: 'Week', day: 'Day' };
const DOMAIN_LABELS: Record<Domain, string> = {
  running: 'Running',
  strength: 'Strength',
  plyometrics: 'Plyometrics',
  recovery: 'Recovery',
};
const DOMAIN_ICONS: Record<Domain, typeof Timer> = {
  running: Footprints,
  strength: Dumbbell,
  plyometrics: Rabbit,
  recovery: HeartPulse,
};
const ITEM_ICONS: Record<string, typeof Timer> = {
  run: Footprints,
  warmUp: Footprints,
  primary: Timer,
  secondary: Footprints,
  coolDown: Footprints,
  strength: Dumbbell,
  plyometrics: Rabbit,
  recovery: HeartPulse,
};
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

interface Data {
  adjustments: PlanVersion<'adjustment'>[];
  season: PlanVersion<'season'> | null;
  blocks: PlanVersion<'block'>[];
  weeks: PlanVersion<'week'>[];
  practices: PlanVersion<'practice'>[];
}

type Population = { kind: 'group'; group: TrainingGroup } | { kind: 'athlete'; id: string };

function populationGroup(p: Population): TrainingGroup {
  if (p.kind === 'group') return p.group;
  return repository.get(p.id)?.group ?? 'Girls G3';
}

function DayCell({ d, domain }: { d: DayProgram; domain: Domain }) {
  if (d.rest && domain === 'running')
    return (
      <span className="cal-cell rest">
        <Moon size={14} aria-hidden="true" /> <b>Rest</b>
        <small>Full rest</small>
      </span>
    );
  if (domain === 'running')
    return d.running?.miles ? (
      <span className="cal-cell">
        <b>{fmt(d.running.miles)} mi</b>
        <small>{d.focus}</small>
      </span>
    ) : (
      <span className="cal-cell empty">—</span>
    );
  if (domain === 'strength')
    return d.strength ? (
      <span className="cal-cell">
        <b>{d.strength.minutes} min</b>
        <small>{d.strength.name}</small>
      </span>
    ) : (
      <span className="cal-cell empty">—</span>
    );
  if (domain === 'plyometrics')
    return d.plyometrics ? (
      <span className="cal-cell">
        <b>{d.plyometrics.events} events</b>
        <small>{d.plyometrics.name}</small>
      </span>
    ) : (
      <span className="cal-cell empty">—</span>
    );
  return d.recovery ? (
    <span className="cal-cell">
      <b>{d.recovery.minutes + d.recovery.optional} min</b>
      <small>
        {d.recovery.name}
        {d.recovery.optional ? ` (${d.recovery.optional} optional)` : ''}
      </small>
    </span>
  ) : (
    <span className="cal-cell empty">—</span>
  );
}

export function ProgrammingCalendar() {
  const { repo, state } = usePlanningStore();
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<View>('week');
  const [weekStart, setWeekStart] = useState(mondayOf(SNAPSHOT_DATE));
  const [dayIndex, setDayIndex] = useState(weekDates(mondayOf(SNAPSHOT_DATE)).indexOf(SNAPSHOT_DATE));
  const [population, setPopulation] = useState<Population>({ kind: 'group', group: 'Girls G3' });
  const [shown, setShown] = useState<ReadonlySet<Domain>>(new Set(DOMAINS));
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [message, setMessage] = useState<Message | null>(null);
  const [moveFrom, setMoveFrom] = useState(1);
  const [moveTo, setMoveTo] = useState(2);
  const [preview, setPreview] = useState<WeekPlan | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;

  const load = useCallback(async () => {
    const r = repo.current!;
    const all = await r.latest();
    const seasons = all.filter((v): v is PlanVersion<'season'> => v.kind === 'season');
    setData({
      adjustments: all.filter(
        (v): v is PlanVersion<'adjustment'> =>
          v.kind === 'adjustment' && ['authorized', 'scheduled', 'published'].includes(v.state),
      ),
      season: [...seasons].sort((a, b) => b.content.start.localeCompare(a.content.start))[0] ?? null,
      blocks: all.filter((v): v is PlanVersion<'block'> => v.kind === 'block'),
      weeks: all.filter((v): v is PlanVersion<'week'> => v.kind === 'week'),
      practices: all.filter((v): v is PlanVersion<'practice'> => v.kind === 'practice'),
    });
  }, [repo]);

  useEffect(() => {
    if (state === 'ready') void load();
  }, [state, load]);

  const group = populationGroup(population);
  const practiceMap = useMemo(
    () => new Map<string, Practice>((data?.practices ?? []).map((p) => [p.recordId, p.content])),
    [data],
  );
  const weekV = data?.weeks.find((w) => w.content.weekStart === weekStart);
  const week = preview ?? weekV?.content;
  const adjustment =
    population.kind === 'athlete' && week
      ? data?.adjustments.find(
          (a) => a.content.athleteId === population.id && a.content.weekStart === week.weekStart,
        )?.content
      : undefined;
  const days = useMemo(
    () =>
      week
        ? withAdjustment(
            week.days.map((_, i) => dayProgram(week, i, group, practiceMap)),
            adjustment,
          )
        : [],
    [week, group, practiceMap, adjustment],
  );
  const totals = useMemo(() => weekTotals(days), [days]);
  const season: SeasonPlan | undefined = data?.season?.content;
  const blocks: Block[] = useMemo(
    () =>
      (data?.blocks ?? []).filter((b) => b.content.seasonId === data?.season?.recordId).map((b) => b.content),
    [data],
  );
  const conflicts = useMemo(
    () => (week ? weekConflicts(week, group, practiceMap, season, blocks) : []),
    [week, group, practiceMap, season, blocks],
  );

  if (state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!data) return <p>Loading planning records…</p>;
  if (!season)
    return <p className="muted-note">No season is planned yet. Start one in the Season Planner.</p>;

  const horizon = season.publicationHorizonWeeks ?? DEFAULT_HORIZON_WEEKS;
  const dates = weekDates(weekStart);
  const n = seasonWeek(season, weekStart);
  const phase = phaseOn(season, weekStart);
  const competitionsOn = (d: string) => season.competitions.filter((c) => c.date === d);
  const queue = publicationQueue(weekV ? [weekV] : []);
  const toggle = (d: Domain) => {
    const next = new Set(shown);
    if (next.has(d)) next.delete(d);
    else next.add(d);
    setShown(next);
  };
  const goWeek = (start: string) => {
    setWeekStart(start);
    setPreview(null);
  };
  const pick = (date: string) => {
    goWeek(mondayOf(date));
    setDayIndex(weekDates(mondayOf(date)).indexOf(date));
  };

  async function act(step: () => Promise<string>) {
    try {
      setMessage({ tone: 'ok', text: await step() });
      await load();
    } catch (e) {
      setMessage({
        tone: 'error',
        text: (e as Error).message,
        issues: e instanceof LifecycleError ? e.issues : undefined,
      });
    }
  }

  const saveReschedule = () =>
    act(async () => {
      if (!weekV || !preview) throw new Error('Preview a move first.');
      const r = repo.current!;
      let base = weekV;
      let note = 'Draft updated.';
      if (weekV.state !== 'draft') {
        base = revise(weekV, await r.nextVersion(weekV.recordId), actor, now());
        await r.save(base);
        note = `Saved as draft v${base.version}. v${weekV.version} is unchanged.`;
      }
      await r.save(editDraft(base, preview, actor, now()));
      setPreview(null);
      return `Rescheduled ${DAY_NAMES[moveFrom]} to ${DAY_NAMES[moveTo]}. ${note}`;
    });

  const publishWeek = () =>
    act(async () => {
      if (!weekV) throw new Error('This week has no plan.');
      if (!insideHorizon(weekStart, SNAPSHOT_DATE, horizon))
        throw new Error(`This week is outside the ${horizon}-week publication horizon.`);
      if (!['authorized', 'scheduled'].includes(weekV.state))
        throw new Error('Only an authorized week can be published.');
      const r = repo.current!;
      let v = weekV;
      if (v.state === 'authorized') {
        v = schedule(v, weekStart, actor, now());
        await r.save(v);
      }
      await r.save(publish(v, actor, now()));
      return 'Week published.';
    });

  const before = weekV
    ? weekTotals(weekV.content.days.map((_, i) => dayProgram(weekV.content, i, group, practiceMap)))
    : null;
  const beforeConflicts = weekV ? weekConflicts(weekV.content, group, practiceMap, season, blocks) : [];
  const newConflicts = preview
    ? conflicts.filter((c) => !beforeConflicts.some((b) => b.message === c.message))
    : [];
  const selected = days[dayIndex];

  // Month shown: the month of the selected day.
  const focusDate = dates[dayIndex] ?? weekStart;
  const monthFirst = `${focusDate.slice(0, 8)}01`;
  const monthLast = new Date(Date.UTC(+focusDate.slice(0, 4), +focusDate.slice(5, 7), 0))
    .toISOString()
    .slice(0, 10);
  const monthWeeks: string[] = [];
  for (let m = mondayOf(monthFirst); m <= monthLast; m = addDays(m, 7)) monthWeeks.push(m);
  const monthName = new Date(`${monthFirst}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div className="calendar">
      <dl className="plan-kpis" aria-label="Programming week summary">
        <div>
          <dt>Programming week</dt>
          <dd>Week {n ?? '—'}</dd>
          <dd className="kpi-note">
            {monthDay(dates[0])} – {monthDay(dates[6])}
          </dd>
        </div>
        <div>
          <dt>Running volume</dt>
          <dd>{week ? `${fmt(totals.miles)} mi` : '—'}</dd>
          <dd className="kpi-note">{group}</dd>
        </div>
        <div>
          <dt>Training days</dt>
          <dd>{week ? totals.trainingDays : '—'}</dd>
        </div>
        <div>
          <dt>Programming status</dt>
          <dd>{weekV ? <StateChip state={weekV.state} /> : 'Not planned'}</dd>
          {phase && (
            <dd className="kpi-note">
              {phaseCode(season, phase.id)} {phase.name}
            </dd>
          )}
        </div>
      </dl>

      <nav className="planning-tabs cal-views" aria-label="Calendar views">
        {VIEWS.map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
            {VIEW_LABELS[v]}
          </button>
        ))}
      </nav>

      <div className="cal-layout">
        <div className="cal-side">
          <Panel title="Calendar navigator" icon={<CalendarDays size={18} />}>
            <div className="mini-month-head">
              <button
                type="button"
                className="icon-button"
                aria-label="Previous week"
                onClick={() => goWeek(addDays(weekStart, -7))}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <b>{monthName}</b>
              <button
                type="button"
                className="icon-button"
                aria-label="Next week"
                onClick={() => goWeek(addDays(weekStart, 7))}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
            <table className="mini-month">
              <caption className="visually-hidden">Month navigator</caption>
              <thead>
                <tr>
                  {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                    <th scope="col" key={d}>
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthWeeks.map((m) => (
                  <tr key={m} className={m === weekStart ? 'selected-week' : undefined}>
                    {weekDates(m).map((d) => (
                      <td key={d}>
                        <button
                          type="button"
                          className={`${d === SNAPSHOT_DATE ? 'today ' : ''}${d.slice(5, 7) !== focusDate.slice(5, 7) ? 'other' : ''}`}
                          aria-label={`${longDate(d)}${d === SNAPSHOT_DATE ? ' (today)' : ''}`}
                          aria-current={d === SNAPSHOT_DATE ? 'date' : undefined}
                          onClick={() => pick(d)}
                        >
                          {Number(d.slice(8))}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Population">
            <label className="field">
              <span>Group or athlete</span>
              <select
                aria-label="Population"
                value={population.kind === 'group' ? `g:${population.group}` : `a:${population.id}`}
                onChange={(e) => {
                  const [k, v] = [e.target.value.slice(0, 1), e.target.value.slice(2)];
                  setPopulation(
                    k === 'g' ? { kind: 'group', group: v as TrainingGroup } : { kind: 'athlete', id: v },
                  );
                }}
              >
                <optgroup label="Training groups">
                  {TRAINING_GROUPS.map((g) => (
                    <option key={g} value={`g:${g}`}>
                      {g}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Athletes">
                  {repository.list().map((a) => (
                    <option key={a.id} value={`a:${a.id}`}>
                      {a.name} ({a.group})
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            {population.kind === 'athlete' && (
              <small className="panel-detail">
                Shows {group}’s programme with this athlete’s approved adjustments
                {adjustment ? ` (${adjustment.reason})` : ' (none this week)'}.
              </small>
            )}
          </Panel>
          <Panel title="Training domain filters">
            <ul className="domain-filters">
              {DOMAINS.map((d) => {
                const Icon = DOMAIN_ICONS[d];
                return (
                  <li key={d}>
                    <label className="check">
                      <input type="checkbox" checked={shown.has(d)} onChange={() => toggle(d)} />
                      <Icon size={16} aria-hidden="true" /> {DOMAIN_LABELS[d]}
                    </label>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="cal-main">
          {view === 'season' && (
            <Panel
              title={`${season.title} · ${weeksIn(season.start, season.end)} weeks`}
              icon={<CalendarDays size={18} />}
            >
              <PhaseStrip season={season} current={SNAPSHOT_DATE} />
              <div className="table-scroll" role="region" aria-label="Season weeks" tabIndex={0}>
                <table className="prescriptions season-weeks">
                  <thead>
                    <tr>
                      <th scope="col">Week</th>
                      <th scope="col">Dates</th>
                      <th scope="col">Phase</th>
                      <th scope="col">Block</th>
                      <th scope="col">Plan</th>
                      <th scope="col">Miles ({group})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekStarts(season.start, season.end).map((m) => {
                      const w = data.weeks.find((x) => x.content.weekStart === m);
                      const ph = phaseOn(season, m);
                      const bl = blocks.find((b) => b.start <= m && m <= b.end);
                      const mi = w
                        ? w.content.days.reduce(
                            (s, _, i) =>
                              s + (dayProgram(w.content, i, group, practiceMap).running?.miles ?? 0),
                            0,
                          )
                        : null;
                      return (
                        <tr key={m} className={m === weekStart ? 'selected' : undefined}>
                          <th scope="row">
                            <button
                              type="button"
                              className="link-button"
                              onClick={() => {
                                goWeek(m);
                                setView('week');
                              }}
                            >
                              Week {seasonWeek(season, m)}
                            </button>
                          </th>
                          <td>
                            {monthDay(m)} – {monthDay(addDays(m, 6))}
                          </td>
                          <td>{ph ? `${phaseCode(season, ph.id)} ${ph.name}` : '—'}</td>
                          <td>{bl?.name ?? '—'}</td>
                          <td>{w ? STATE_LABELS[w.state] : 'Not planned'}</td>
                          <td>{mi === null ? '—' : fmt(mi)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {view === 'month' && (
            <Panel title={monthName} icon={<CalendarDays size={18} />} detail={`Planned miles · ${group}`}>
              <div className="table-scroll" role="region" aria-label="Month view" tabIndex={0}>
                <table className="month-grid">
                  <thead>
                    <tr>
                      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                        <th scope="col" key={d}>
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthWeeks.map((m) => {
                      const w = data.weeks.find((x) => x.content.weekStart === m);
                      return (
                        <tr key={m} className={m === weekStart ? 'selected-week' : undefined}>
                          {weekDates(m).map((d, i) => {
                            const p = w ? dayProgram(w.content, i, group, practiceMap) : null;
                            return (
                              <td key={d} className={d === SNAPSHOT_DATE ? 'today' : undefined}>
                                <button
                                  type="button"
                                  className="month-day"
                                  onClick={() => {
                                    pick(d);
                                    setView('day');
                                  }}
                                >
                                  <b>{Number(d.slice(8))}</b>
                                  {p && (
                                    <small>
                                      {p.rest ? 'Rest' : p.running?.miles ? `${fmt(p.running.miles)} mi` : ''}
                                    </small>
                                  )}
                                  {competitionsOn(d).map((c) => (
                                    <small key={c.id} className="meet">
                                      {c.name} ({c.priority})
                                    </small>
                                  ))}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {(view === 'week' || view === 'day') && (
            <Panel
              title={`Week ${n ?? '—'} — Integrated programming`}
              icon={<CalendarDays size={18} />}
              detail={`${monthDay(dates[0])} – ${monthDay(dates[6])} · ${group}${phase ? ` · ${phaseCode(season, phase.id)} ${phase.name}` : ''}${preview ? ' · previewing a move' : ''}`}
              className="cal-week"
            >
              {!week ? (
                <p className="muted-note">
                  This week isn’t planned yet.{' '}
                  <Link href="/planning/weekly-planner/">Open Weekly Planner</Link>
                </p>
              ) : view === 'week' ? (
                <div className="table-scroll" role="region" aria-label="Week programming" tabIndex={0}>
                  <table className="cal-grid">
                    <thead>
                      <tr>
                        <th scope="col">Domain</th>
                        {dates.map((d, i) => (
                          <th scope="col" key={d} className={i === dayIndex ? 'selected-day' : undefined}>
                            <button
                              type="button"
                              aria-pressed={i === dayIndex}
                              onClick={() => setDayIndex(i)}
                            >
                              {dayLabel(d)} <small>{monthDay(d)}</small>
                            </button>
                            {competitionsOn(d).map((c) => (
                              <span key={c.id} className="meet">
                                <Trophy size={12} aria-hidden="true" /> {c.name} ({c.priority})
                              </span>
                            ))}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DOMAINS.filter((d) => shown.has(d)).map((domain) => {
                        const Icon = DOMAIN_ICONS[domain];
                        return (
                          <tr key={domain} data-domain={domain}>
                            <th scope="row">
                              <Icon size={16} aria-hidden="true" /> {DOMAIN_LABELS[domain]}
                            </th>
                            {days.map((d, i) => (
                              <td key={i} className={i === dayIndex ? 'selected-day' : undefined}>
                                <DayCell d={d} domain={domain} />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="day-pick">
                  {dates.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={i === dayIndex}
                      onClick={() => setDayIndex(i)}
                    >
                      {dayLabel(d)} {monthDay(d)}
                    </button>
                  ))}
                </div>
              )}
              {week && (
                <dl className="cal-totals" aria-label="Weekly totals">
                  {shown.has('running') && (
                    <div data-total="running">
                      <dt>Running volume</dt>
                      <dd>{fmt(totals.miles)} mi</dd>
                    </div>
                  )}
                  {shown.has('strength') && (
                    <div data-total="strength">
                      <dt>Strength</dt>
                      <dd>{totals.strengthMinutes} min</dd>
                      <dd className="kpi-note">({totals.strengthSessions.join(' + ') || '0'})</dd>
                    </div>
                  )}
                  {shown.has('plyometrics') && (
                    <div data-total="plyometrics">
                      <dt>Plyometrics</dt>
                      <dd>{totals.plyoEvents} events</dd>
                      <dd className="kpi-note">({totals.plyoSessions.join(' + ') || '0'})</dd>
                    </div>
                  )}
                  {shown.has('recovery') && (
                    <div data-total="recovery">
                      <dt>Recovery</dt>
                      <dd>{totals.recoveryPrescribed + totals.recoveryOptional} min</dd>
                      <dd className="kpi-note">
                        ({totals.recoveryPrescribed} prescribed + {totals.recoveryOptional} optional)
                      </dd>
                    </div>
                  )}
                  <div data-total="rest">
                    <dt>Full rest days</dt>
                    <dd>{totals.restDays}</dd>
                  </div>
                </dl>
              )}
            </Panel>
          )}
        </div>

        <div className="cal-side cal-right">
          {selected && (
            <Panel
              title={longDate(selected.date)}
              icon={<CalendarDays size={18} />}
              detail={selected.focus}
              className="day-detail"
            >
              {selected.rest ? (
                <p>
                  <Moon size={16} aria-hidden="true" /> Full rest
                </p>
              ) : (
                <ol className="practice-list day-items">
                  {selected.items.map((it, k) => {
                    const Icon = ITEM_ICONS[it.kind] ?? Timer;
                    return (
                      <li key={k} className={it.kind === 'primary' ? 'current' : undefined}>
                        <Icon size={16} aria-hidden="true" />
                        <span>{it.label}</span>
                        {it.amount && <b>{it.amount}</b>}
                      </li>
                    );
                  })}
                </ol>
              )}
              {selected.practiceId && (
                <Link className="text-action" href={`/planning/practice-builder/?px=${selected.practiceId}`}>
                  Open practice <ChevronRight size={14} />
                </Link>
              )}
            </Panel>
          )}

          <Panel title="Publication queue" icon={<Send size={18} />} detail={`Horizon ${horizon} weeks`}>
            <dl className="dosage queue">
              <div>
                <dt>Draft days</dt>
                <dd>{queue.draft}</dd>
              </div>
              <div>
                <dt>Authorized</dt>
                <dd>{queue.authorized}</dd>
              </div>
              <div>
                <dt>Published</dt>
                <dd>{queue.published}</dd>
              </div>
            </dl>
            <small className="panel-detail">
              Publishable now:{' '}
              {horizonWeeks(SNAPSHOT_DATE, horizon)
                .map((m) => `Week ${seasonWeek(season, m) ?? '—'}`)
                .join(', ')}
              . Set the horizon in the Season Planner.
            </small>
            <label className="field">
              <span>Acting as (review only)</span>
              <select aria-label="Acting as" value={actorId} onChange={(e) => setActorId(e.target.value)}>
                {SAMPLE_COACHES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="primary" onClick={publishWeek} disabled={!weekV}>
              <Send size={18} aria-hidden="true" /> Publish week
            </button>
            {weekV && (
              <Link className="text-action" href={`/planning/weekly-planner/?wk=${weekV.recordId}`}>
                Review and authorize in the Weekly Planner <ChevronRight size={14} />
              </Link>
            )}
            <small className="review-only">{REVIEW_ONLY_POLICY.label}.</small>
          </Panel>
        </div>
      </div>

      <MessageBanner message={message} />

      <div className="practice-grid">
        <Panel
          title="Conflicts & alerts"
          icon={<AlertTriangle size={18} />}
          detail={conflicts.length ? `${conflicts.length} found` : 'No conflicts'}
          className="conflicts"
        >
          {conflicts.length === 0 ? (
            <p className="rule-ok">No conflicts for {group} this week.</p>
          ) : (
            <ul className="issues">
              {conflicts.map((c, k) => (
                <li key={k} className="warning">
                  <AlertTriangle size={16} aria-hidden="true" />
                  {c.message}
                </li>
              ))}
            </ul>
          )}
          {season.competitions.some((c) => c.date === null) && (
            <p className="muted-note">
              Competitions to be dated:{' '}
              {season.competitions
                .filter((c) => c.date === null)
                .map((c) => `${c.name} (${c.priority})`)
                .join(', ')}
            </p>
          )}
        </Panel>

        <Panel
          title="Reschedule"
          icon={<ArrowRightLeft size={18} />}
          detail="Impact review before saving"
          className="reschedule"
        >
          {!weekV ? (
            <p className="muted-note">Plan the week first.</p>
          ) : (
            <>
              <div className="field-row">
                <label className="field">
                  <span>Move</span>
                  <select
                    value={moveFrom}
                    onChange={(e) => {
                      setMoveFrom(Number(e.target.value));
                      setPreview(null);
                    }}
                  >
                    {DAY_NAMES.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>To</span>
                  <select
                    value={moveTo}
                    onChange={(e) => {
                      setMoveTo(Number(e.target.value));
                      setPreview(null);
                    }}
                  >
                    {DAY_NAMES.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="add-component">
                <button
                  type="button"
                  className="secondary"
                  disabled={moveFrom === moveTo}
                  onClick={() => setPreview(swapDays(weekV.content, moveFrom, moveTo))}
                >
                  <ArrowRightLeft size={18} aria-hidden="true" /> Preview impact
                </button>
                {preview && (
                  <>
                    <button type="button" className="primary" onClick={saveReschedule}>
                      Save as draft
                    </button>
                    <button type="button" className="secondary" onClick={() => setPreview(null)}>
                      Cancel
                    </button>
                  </>
                )}
              </div>
              {preview && before && (
                <div className="impact" aria-live="polite">
                  <table className="prescriptions impact-table">
                    <caption>Impact review</caption>
                    <thead>
                      <tr>
                        <th scope="col">Weekly total</th>
                        <th scope="col">Before</th>
                        <th scope="col">After</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">Running</th>
                        <td>{fmt(before.miles)} mi</td>
                        <td>{fmt(totals.miles)} mi</td>
                      </tr>
                      <tr>
                        <th scope="row">Strength</th>
                        <td>{before.strengthMinutes} min</td>
                        <td>{totals.strengthMinutes} min</td>
                      </tr>
                      <tr>
                        <th scope="row">Plyometrics</th>
                        <td>{before.plyoEvents}</td>
                        <td>{totals.plyoEvents}</td>
                      </tr>
                      <tr>
                        <th scope="row">Recovery</th>
                        <td>{before.recoveryPrescribed + before.recoveryOptional} min</td>
                        <td>{totals.recoveryPrescribed + totals.recoveryOptional} min</td>
                      </tr>
                      <tr>
                        <th scope="row">Conflicts</th>
                        <td>{beforeConflicts.length}</td>
                        <td>{conflicts.length}</td>
                      </tr>
                    </tbody>
                  </table>
                  {newConflicts.length > 0 && (
                    <ul className="issues new-conflicts">
                      {newConflicts.map((c, k) => (
                        <li key={k} className="warning">
                          <AlertTriangle size={16} aria-hidden="true" /> New: {c.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  <small className="panel-detail">
                    {weekV.state === 'draft'
                      ? 'Saving updates this draft.'
                      : `Saving creates a new draft version; v${weekV.version} (${STATE_LABELS[weekV.state].toLowerCase()}) stays unchanged.`}
                  </small>
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
