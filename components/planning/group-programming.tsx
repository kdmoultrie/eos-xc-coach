'use client';
// 06.07 Athlete & Group Programming (VR-081, VR-083): each group's week, the roster with pace pods,
// and individual adjustments that never change the group's plan. Role rule (founder, 10 Dec 2026):
// the head coach adjusts any group; an assistant coach adjusts their own groups.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gauge, Layers, Target, User, Users } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import { clock } from '../../lib/domain/metrics';
import {
  createDraft,
  editDraft,
  type AdjustmentVersion,
  type PlanVersion,
  type PodsVersion,
  type WeekVersion,
} from '../../lib/planning/lifecycle';
import { TRAINING_GROUPS } from '../../lib/planning/practice';
import {
  adjustmentPolicy,
  effectiveWeek,
  groupAlignment,
  validateAdjustment,
  validatePods,
  type Adjustment,
  type AdjustmentKind,
  type PodPlan,
} from '../../lib/planning/programming';
import { phaseOn, seasonWeek, type SeasonPlan } from '../../lib/planning/season';
import { SAMPLE_COACHES, adjustmentId } from '../../lib/planning/seed';
import { mondayOf, weekDates, weekSummary } from '../../lib/planning/week';
import { dayLabel, monthDay, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { NumberInput } from './fields';
import {
  LifecycleActions,
  MessageBanner,
  RulesPanel,
  StateChip,
  STATE_LABELS,
  STORE_BLOCKED,
  now,
  usePlanningStore,
  type Message,
} from './records';
import { LifecycleError } from '../../lib/planning/lifecycle';
import { INTENSITY_LABELS } from './weekly-planner';

const APPROVED = new Set(['authorized', 'scheduled', 'published']);
const fmt = (n: number | null) => (n === null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1));

interface Data {
  weeks: WeekVersion[];
  pods: PodsVersion | null;
  adjustments: AdjustmentVersion[];
  season: SeasonPlan | null;
}

export function GroupProgramming() {
  const { repo, state } = usePlanningStore();
  const [data, setData] = useState<Data | null>(null);
  const [weekId, setWeekId] = useState<string | null>(null);
  const [group, setGroup] = useState<TrainingGroup>('Girls G3');
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [podDraft, setPodDraft] = useState<PodPlan | null>(null);
  const [adjDraft, setAdjDraft] = useState<Adjustment | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;

  const load = useCallback(async () => {
    const all = await repo.current!.latest();
    const seasons = all.filter((v): v is PlanVersion<'season'> => v.kind === 'season');
    const next: Data = {
      weeks: all
        .filter((v): v is WeekVersion => v.kind === 'week')
        .sort((a, b) => a.content.weekStart.localeCompare(b.content.weekStart)),
      pods: all.find((v): v is PodsVersion => v.kind === 'pods') ?? null,
      adjustments: all.filter((v): v is AdjustmentVersion => v.kind === 'adjustment'),
      season: [...seasons].sort((a, b) => b.content.start.localeCompare(a.content.start))[0]?.content ?? null,
    };
    setData(next);
    setPodDraft(next.pods?.content ?? null);
    return next;
  }, [repo]);

  useEffect(() => {
    if (state === 'ready') void load();
  }, [state, load]);

  const roster = useMemo(() => repository.list().filter((a) => a.group === group), [group]);
  const weekV =
    data?.weeks.find((w) => w.recordId === weekId) ??
    data?.weeks.find((w) => w.content.weekStart === mondayOf(SNAPSHOT_DATE)) ??
    data?.weeks[0];
  const week = weekV?.content;
  const athlete = roster.find((a) => a.id === athleteId) ?? roster[0];
  const adjRecordId = week && athlete ? adjustmentId(week.weekStart, athlete.id) : '';
  const adjV = data?.adjustments.find((v) => v.recordId === adjRecordId) ?? null;

  useEffect(() => {
    if (!week || !athlete) return;
    setAdjDraft(
      adjV?.content ?? {
        athleteId: athlete.id,
        group,
        weekId: weekV!.recordId,
        weekStart: week.weekStart,
        reason: '',
        days: [],
      },
    );
    // Reset the draft when the athlete, week or stored version changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adjRecordId, adjV?.version, adjV?.state]);

  const approvedByAthlete = useMemo(() => {
    const m = new Map<string, Adjustment>();
    for (const v of data?.adjustments ?? [])
      if (week && v.content.weekStart === week.weekStart && APPROVED.has(v.state))
        m.set(v.content.athleteId, v.content);
    return m;
  }, [data, week]);
  const pendingByAthlete = useMemo(() => {
    const m = new Map<string, AdjustmentVersion>();
    for (const v of data?.adjustments ?? [])
      if (week && v.content.weekStart === week.weekStart && !APPROVED.has(v.state))
        m.set(v.content.athleteId, v);
    return m;
  }, [data, week]);

  const athleteGroups = useMemo(() => new Map(repository.list().map((a) => [a.id, a.group])), []);
  const podIssues = useMemo(
    () => (podDraft ? validatePods(podDraft, athleteGroups) : []),
    [podDraft, athleteGroups],
  );
  const adjIssues = useMemo(
    () => (adjDraft ? validateAdjustment(adjDraft, week, athlete?.group) : []),
    [adjDraft, week, athlete],
  );

  if (state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!data) return <p>Loading planning records…</p>;
  if (!week || !weekV) return <p className="muted-note">Plan a week in the Weekly Planner first.</p>;

  const policy = adjustmentPolicy(group);
  const canAdjust = policy.allows('edit', actor);
  const podsEditable = !data.pods || data.pods.state === 'draft';
  const adjEditable = (!adjV || adjV.state === 'draft') && canAdjust;
  const dates = weekDates(week.weekStart);
  const effective = athlete ? effectiveWeek(week, group, approvedByAthlete.get(athlete.id)) : [];
  const preview = adjDraft && athlete ? effectiveWeek(week, group, adjDraft) : [];
  const alignment = groupAlignment(
    week,
    group,
    roster.map((a) => a.id),
    approvedByAthlete,
  );
  const n = data.season ? seasonWeek(data.season, week.weekStart) : null;
  const phase = data.season ? phaseOn(data.season, week.weekStart) : undefined;
  const podOf = (id: string) => podDraft?.assignments[id] ?? '—';
  const pods = podDraft?.pods[group] ?? [];

  async function run<K extends 'pods' | 'adjustment'>(
    step: () => PlanVersion<K> | Promise<PlanVersion<K>>,
    ok: string,
  ) {
    try {
      const v = await step();
      await repo.current!.save(v);
      setMessage({ tone: 'ok', text: ok });
      await load();
    } catch (e) {
      setMessage({
        tone: 'error',
        text: (e as Error).message,
        issues: e instanceof LifecycleError ? e.issues : undefined,
      });
    }
  }

  const setAdjDay = (day: number, kind: AdjustmentKind | 'none') => {
    if (!adjDraft) return;
    const others = adjDraft.days.filter((d) => d.day !== day);
    const planned = week.mileage[group]?.[day] ?? null;
    setAdjDraft({
      ...adjDraft,
      days:
        kind === 'none'
          ? others
          : [...others, { day, kind, miles: kind === 'modify' ? planned : null, note: '' }].sort(
              (a, b) => a.day - b.day,
            ),
    });
  };
  const patchAdjDay = (day: number, patch: { miles?: number | null; note?: string }) =>
    adjDraft &&
    setAdjDraft({ ...adjDraft, days: adjDraft.days.map((d) => (d.day === day ? { ...d, ...patch } : d)) });

  const adjRecords = {
    current: adjV,
    draft: adjDraft,
    editable: adjEditable,
    unsaved: !!adjDraft && (!adjV || JSON.stringify(adjDraft) !== JSON.stringify(adjV.content)),
    actor,
    run: (step: () => PlanVersion<'adjustment'> | Promise<PlanVersion<'adjustment'>>, ok: string) =>
      run(step, ok),
    repo,
  };
  const podRecords = {
    current: data.pods,
    draft: podDraft,
    editable: podsEditable,
    unsaved: !!podDraft && (!data.pods || JSON.stringify(podDraft) !== JSON.stringify(data.pods.content)),
    actor,
    run: (step: () => PlanVersion<'pods'> | Promise<PlanVersion<'pods'>>, ok: string) => run(step, ok),
    repo,
  };

  return (
    <div className="group-programming">
      <section className="builder-bar" aria-label="Week, group and reviewer">
        <label className="field">
          <span>Week</span>
          <select value={weekV.recordId} onChange={(e) => setWeekId(e.target.value)}>
            {data.weeks.map((w) => (
              <option key={w.recordId} value={w.recordId}>
                {w.content.weekStart} · {w.content.title} · {STATE_LABELS[w.state]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Training group</span>
          <select
            value={group}
            onChange={(e) => {
              setGroup(e.target.value as TrainingGroup);
              setAthleteId(null);
            }}
          >
            {TRAINING_GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Acting as (review only)</span>
          <select aria-label="Acting as" value={actorId} onChange={(e) => setActorId(e.target.value)}>
            {SAMPLE_COACHES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.groups ? ` (${c.groups.join(', ')})` : ''}
              </option>
            ))}
          </select>
        </label>
      </section>

      <dl className="plan-kpis" aria-label="Programming summary">
        <div>
          <dt>Training groups</dt>
          <dd>8</dd>
          <dd className="kpi-note">Girls (4) · Boys (4)</dd>
        </div>
        <div>
          <dt>Athletes</dt>
          <dd>{repository.list().length}</dd>
          <dd className="kpi-note">Fictional roster</dd>
        </div>
        <div>
          <dt>Current programming</dt>
          <dd>Week {n ?? '—'}</dd>
          <dd className="kpi-note">
            {monthDay(dates[0])} – {monthDay(dates[6])}
            {phase ? ` · ${phase.name}` : ''}
          </dd>
        </div>
        <div>
          <dt>Group volume ({group})</dt>
          <dd>{fmt(weekSummary(week, group).totalMiles)} mi</dd>
        </div>
        <div>
          <dt>Programming status</dt>
          <dd>
            <StateChip state={weekV.state} />
          </dd>
        </div>
      </dl>

      <div className="practice-grid">
        <Panel
          title="Training groups & programming"
          icon={<Users size={18} />}
          detail="Weekly miles from the Weekly Planner"
        >
          <div className="table-scroll" role="region" aria-label="Training groups" tabIndex={0}>
            <table className="prescriptions groups-table">
              <thead>
                <tr>
                  <th scope="col">Group</th>
                  <th scope="col">Athletes</th>
                  <th scope="col">Weekly mi</th>
                  <th scope="col">Long run</th>
                </tr>
              </thead>
              <tbody>
                {TRAINING_GROUPS.map((g) => {
                  const s = weekSummary(week, g);
                  return (
                    <tr key={g} className={g === group ? 'selected' : undefined}>
                      <th scope="row">
                        <button
                          type="button"
                          className="link-button"
                          aria-pressed={g === group}
                          onClick={() => {
                            setGroup(g);
                            setAthleteId(null);
                          }}
                        >
                          {g}
                        </button>
                      </th>
                      <td>{repository.list().filter((a) => a.group === g).length}</td>
                      <td>{fmt(s.totalMiles)}</td>
                      <td>{s.longRun ? `${fmt(s.longRun.miles)} mi` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={`Group programming — ${group}`} icon={<Layers size={18} />} detail={week.title}>
          <ol className="group-week">
            {week.days.map((d, i) => (
              <li key={i} className={`intensity-${d.intensity}`}>
                <b>
                  {dayLabel(dates[i])} <small>{monthDay(dates[i])}</small>
                </b>
                <span>{d.focus}</span>
                <small>{INTENSITY_LABELS[d.intensity]}</small>
                <strong>
                  {d.intensity === 'rest' ? '—' : `${fmt(week.mileage[group]?.[i] ?? null)} mi`}
                </strong>
              </li>
            ))}
          </ol>
          <small className="panel-detail">
            The group plan is edited in the Weekly Planner. Adjustments below never change it.
          </small>
        </Panel>
      </div>

      <div className="practice-grid">
        <Panel
          title="Team roster & assignments"
          icon={<User size={18} />}
          detail={`${roster.length} athletes in ${group}`}
        >
          <div className="table-scroll" role="region" aria-label="Roster" tabIndex={0}>
            <table className="prescriptions roster-table">
              <thead>
                <tr>
                  <th scope="col">Athlete</th>
                  <th scope="col">Best 5K</th>
                  <th scope="col">Pace pod</th>
                  <th scope="col">Week {n ?? ''} miles</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((a) => {
                  const eff = effectiveWeek(week, group, approvedByAthlete.get(a.id));
                  const miles = eff.reduce((s, d) => s + (d.effective ?? 0), 0);
                  const st = eff.some((d) => d.status === 'restricted')
                    ? 'Restricted'
                    : eff.some((d) => d.status === 'modified')
                      ? 'Modified'
                      : 'Aligned';
                  return (
                    <tr key={a.id} className={a.id === athlete?.id ? 'selected' : undefined}>
                      <th scope="row">
                        <button
                          type="button"
                          className="link-button"
                          aria-pressed={a.id === athlete?.id}
                          onClick={() => setAthleteId(a.id)}
                        >
                          {a.name}
                        </button>
                      </th>
                      <td>{clock(Math.min(...a.races))}</td>
                      <td>
                        {podsEditable && podDraft ? (
                          <select
                            aria-label={`${a.name} pace pod`}
                            value={podDraft.assignments[a.id] ?? ''}
                            onChange={(e) =>
                              setPodDraft({
                                ...podDraft,
                                assignments: { ...podDraft.assignments, [a.id]: e.target.value },
                              })
                            }
                          >
                            <option value="">—</option>
                            {pods.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.id}
                              </option>
                            ))}
                          </select>
                        ) : (
                          podOf(a.id)
                        )}
                      </td>
                      <td>{fmt(Math.round(miles * 10) / 10)}</td>
                      <td>
                        {st}
                        {pendingByAthlete.has(a.id) && (
                          <small className="pending"> · adjustment pending</small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Pace pod management"
          icon={<Gauge size={18} />}
          action={data.pods ? <StateChip state={data.pods.state} /> : undefined}
        >
          <div className="table-scroll" role="region" aria-label={`${group} pace pods`} tabIndex={0}>
            <table className="prescriptions pods">
              <thead>
                <tr>
                  <th scope="col">Pod</th>
                  <th scope="col">Name</th>
                  <th scope="col">5K target</th>
                  <th scope="col">Threshold pace</th>
                  <th scope="col">Athletes</th>
                </tr>
              </thead>
              <tbody>
                {pods.map((p, i) => {
                  const setPod = (patch: Partial<typeof p>) =>
                    podDraft &&
                    setPodDraft({
                      ...podDraft,
                      pods: {
                        ...podDraft.pods,
                        [group]: pods.map((x, k) => (k === i ? { ...x, ...patch } : x)),
                      },
                    });
                  return (
                    <tr key={p.id}>
                      <th scope="row">{p.id}</th>
                      <td>
                        {podsEditable ? (
                          <label className="field">
                            <span className="visually-hidden">Pod {p.id} name</span>
                            <input value={p.name} onChange={(e) => setPod({ name: e.target.value })} />
                          </label>
                        ) : (
                          p.name || '—'
                        )}
                      </td>
                      <td>
                        {podsEditable ? (
                          <label className="field">
                            <span className="visually-hidden">Pod {p.id} 5K target</span>
                            <input
                              value={p.fiveKTarget}
                              onChange={(e) => setPod({ fiveKTarget: e.target.value })}
                            />
                          </label>
                        ) : (
                          p.fiveKTarget || '—'
                        )}
                      </td>
                      <td>
                        {podsEditable ? (
                          <label className="field">
                            <span className="visually-hidden">Pod {p.id} threshold pace</span>
                            <input
                              value={p.thresholdPace}
                              onChange={(e) => setPod({ thresholdPace: e.target.value })}
                            />
                          </label>
                        ) : (
                          p.thresholdPace || '—'
                        )}
                      </td>
                      <td>{roster.filter((a) => podDraft?.assignments[a.id] === p.id).length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {podIssues.length > 0 && (
            <ul className="issues">
              {podIssues.map((x, k) => (
                <li key={k} className={x.level}>
                  {x.message}
                </li>
              ))}
            </ul>
          )}
          <LifecycleActions
            label="Pace pods"
            records={podRecords}
            noPublish
            onSaveDraft={() =>
              run(
                () =>
                  data.pods
                    ? editDraft(data.pods, podDraft!, actor, now())
                    : createDraft(`pp-${Date.now().toString(36)}`, podDraft!, actor, now(), 'pods'),
                'Pace pods saved.',
              )
            }
            issues={podIssues}
          />
        </Panel>
      </div>

      <div className="practice-grid">
        <Panel
          title="Individual programming"
          icon={<Target size={18} />}
          action={
            adjV ? (
              <StateChip state={adjV.state} />
            ) : (
              <span className="state-chip state-draft">No adjustment</span>
            )
          }
          className="individual"
        >
          {athlete && adjDraft && (
            <>
              <p className="athlete-line">
                <b>{athlete.name}</b> · {athlete.group} · Pod {podOf(athlete.id)} · Best 5K{' '}
                {clock(Math.min(...athlete.races))}
              </p>
              {!canAdjust && (
                <p className="locked-note">
                  {actor.name} can adjust only {actor.groups?.join(' and ') ?? 'their own groups'}. The head
                  coach adjusts any group.
                </p>
              )}
              <div className="builder-form">
                {adjV && adjV.state !== 'draft' && (
                  <p className="locked-note">
                    Version {adjV.version} is {STATE_LABELS[adjV.state].toLowerCase()} and cannot change. Use
                    “Revise as new version”.
                  </p>
                )}
                <div className="table-scroll" role="region" aria-label={`${athlete.name} week`} tabIndex={0}>
                  <table className="prescriptions adjust">
                    <thead>
                      <tr>
                        <th scope="col">Day</th>
                        <th scope="col">Group plan</th>
                        <th scope="col">Adjustment</th>
                        <th scope="col">Athlete miles</th>
                        <th scope="col">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {week.days.map((d, i) => {
                        const a = adjDraft.days.find((x) => x.day === i);
                        return (
                          <tr key={i} className={a ? `adj-${a.kind}` : undefined}>
                            <th scope="row">{dayLabel(dates[i])}</th>
                            <td>
                              {d.focus} ·{' '}
                              {d.intensity === 'rest'
                                ? 'Rest'
                                : `${fmt(week.mileage[group]?.[i] ?? null)} mi`}
                            </td>
                            <td>
                              {!adjEditable ? (
                                a ? (
                                  a.kind === 'modify' ? (
                                    'Modified'
                                  ) : (
                                    'Restricted'
                                  )
                                ) : (
                                  'As planned'
                                )
                              ) : (
                                <select
                                  aria-label={`${dayLabel(dates[i])} adjustment`}
                                  value={a?.kind ?? 'none'}
                                  onChange={(e) => setAdjDay(i, e.target.value as AdjustmentKind | 'none')}
                                >
                                  <option value="none">As planned</option>
                                  <option value="modify">Modify miles</option>
                                  <option value="restrict">Restrict</option>
                                </select>
                              )}
                            </td>
                            <td>
                              {a?.kind === 'modify' && !adjEditable ? (
                                `${fmt(a.miles)} mi`
                              ) : a?.kind === 'modify' ? (
                                <NumberInput
                                  hideLabel
                                  label={`${dayLabel(dates[i])} athlete miles`}
                                  unit="mi"
                                  value={a.miles ?? undefined}
                                  onChange={(m) => patchAdjDay(i, { miles: m ?? null })}
                                />
                              ) : a?.kind === 'restrict' ? (
                                'No running'
                              ) : (
                                fmt(preview[i]?.effective ?? null)
                              )}
                            </td>
                            <td>
                              {a && !adjEditable ? (
                                a.note
                              ) : a ? (
                                <label className="field">
                                  <span className="visually-hidden">{dayLabel(dates[i])} note</span>
                                  <input
                                    value={a.note}
                                    onChange={(e) => patchAdjDay(i, { note: e.target.value })}
                                  />
                                </label>
                              ) : (
                                ''
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <fieldset disabled={!adjEditable} className="builder-form">
                  <label className="field">
                    <span>Reason</span>
                    <input
                      value={adjDraft.reason}
                      onChange={(e) => setAdjDraft({ ...adjDraft, reason: e.target.value })}
                    />
                  </label>
                </fieldset>
              </div>
              <p className="muted-note">
                Approved programme this week:{' '}
                {fmt(Math.round(effective.reduce((s, d) => s + (d.effective ?? 0), 0) * 10) / 10)} mi (group
                plan {fmt(weekSummary(week, group).totalMiles)} mi).
              </p>
            </>
          )}
        </Panel>

        <Panel
          title="Group vs individual alignment"
          icon={<Gauge size={18} />}
          detail={`${group} · approved adjustments`}
        >
          <dl className="dosage alignment">
            <div className="dosage-total">
              <dt>Aligned</dt>
              <dd>{Math.round(alignment.aligned * 100)}%</dd>
            </div>
            <div>
              <dt>Modified</dt>
              <dd>{Math.round(alignment.modified * 100)}%</dd>
            </div>
            <div>
              <dt>Restricted</dt>
              <dd>{Math.round(alignment.restricted * 100)}%</dd>
            </div>
          </dl>
          <small className="panel-detail">Share of {alignment.athleteDays} athlete-days this week.</small>
        </Panel>
      </div>

      <RulesPanel issues={adjIssues} title="Adjustment rules" />
      <MessageBanner message={message} />
      <LifecycleActions
        label="Adjustment"
        records={adjRecords}
        policy={policy}
        noPublish
        issues={adjIssues}
        onSaveDraft={() =>
          run(
            () =>
              adjV
                ? editDraft(adjV, adjDraft!, actor, now(), policy)
                : createDraft(adjRecordId, adjDraft!, actor, now(), 'adjustment'),
            'Adjustment saved as a draft. The group plan is unchanged.',
          )
        }
      />
    </div>
  );
}
