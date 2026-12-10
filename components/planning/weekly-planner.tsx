'use client';
// 06.04 Weekly Planner (VR-080): the training week for every group: each day's focus, intensity and
// practice, each group's planned miles, a workload view for one group, and the week's rules.
import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarRange, Dumbbell, Gauge, Plus, Route, Target, Timer } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { createDraft, editDraft, type PracticeVersion } from '../../lib/planning/lifecycle';
import { TRAINING_GROUPS, type Practice } from '../../lib/planning/practice';
import {
  INTENSITIES,
  addDays,
  mondayOf,
  validateWeek,
  weekDates,
  weekSummary,
  type Intensity,
  type WeekDay,
  type WeekPlan,
} from '../../lib/planning/week';
import { dayLabel, monthDay, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { NumberInput } from './fields';
import {
  LifecycleActions,
  MessageBanner,
  RecordPicker,
  RulesPanel,
  StateChip,
  STATE_LABELS,
  VersionHistory,
  now,
  useRecords,
} from './records';

export const INTENSITY_LABELS: Record<Intensity, string> = {
  easy: 'Easy',
  quality: 'Quality',
  endurance: 'Endurance',
  recovery: 'Recovery',
  rest: 'Rest',
};
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const titleOf = (w: WeekPlan) => `${w.weekStart} · ${w.title}`;

function newWeek(start: string): WeekPlan {
  const blank: WeekDay = {
    focus: '',
    intensity: 'easy',
    strength: false,
    supplemental: '',
    practiceId: null,
  };
  return {
    title: 'New training week',
    weekStart: start,
    objectives: { primary: '', secondary: '', maintenance: '' },
    days: Array.from({ length: 7 }, (_, i) =>
      i === 6 ? { ...blank, intensity: 'rest' as const, focus: 'Rest' } : blank,
    ),
    mileage: Object.fromEntries(
      TRAINING_GROUPS.map((g) => [g, Array(7).fill(null)]),
    ) as unknown as WeekPlan['mileage'],
  };
}

/** Newest version of every practice, for linking days and reconciling mileage. */
function usePractices(repo: ReturnType<typeof useRecords>['repo'], ready: boolean) {
  const [list, setList] = useState<PracticeVersion[]>([]);
  useEffect(() => {
    if (!ready || !repo.current) return;
    void repo.current.latest('practice').then((l) => setList([...l]));
  }, [ready, repo]);
  return list;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function WeeklyPlanner() {
  const records = useRecords('week', 'wk', titleOf);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run, repo } = records;
  const practices = usePractices(repo, ready);
  const [group, setGroup] = useState<TrainingGroup>('Girls G3');

  const practiceMap = useMemo(
    () => new Map<string, Practice>(practices.map((p) => [p.recordId, p.content])),
    [practices],
  );
  const issues = useMemo(() => (draft ? validateWeek(draft, practiceMap) : []), [draft, practiceMap]);
  const summary = useMemo(() => (draft ? weekSummary(draft, group) : null), [draft, group]);

  if (!ready) return <p>Loading planning records…</p>;

  const set = (patch: Partial<WeekPlan>) => draft && setDraft({ ...draft, ...patch });
  const setDay = (i: number, patch: Partial<WeekDay>) =>
    draft && set({ days: draft.days.map((d, k) => (k === i ? { ...d, ...patch } : d)) });
  const setMiles = (g: TrainingGroup, i: number, mi: number | undefined) =>
    draft &&
    set({
      mileage: { ...draft.mileage, [g]: draft.mileage[g].map((m, k) => (k === i ? (mi ?? null) : m)) },
    });

  const dates = draft ? weekDates(draft.weekStart) : [];
  const groupMiles = draft?.mileage[group] ?? [];
  const maxMiles = Math.max(1, ...groupMiles.map((m) => m ?? 0));

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`wk-${draft!.weekStart}-${Date.now().toString(36)}`, draft!, actor, now(), 'week'),
      'Draft saved. Drafts are not visible to athletes.',
    );

  const nextMonday = () => {
    const starts = list.map((w) => w.content.weekStart).sort();
    return starts.length ? addDays(starts[starts.length - 1], 7) : mondayOf(SNAPSHOT_DATE);
  };

  return (
    <div className="builder weekly-planner">
      <RecordPicker
        label="Week"
        newLabel="Unsaved new week"
        list={list}
        current={current}
        titleOf={titleOf}
        onSelect={records.select}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      >
        <label className="field">
          <span>Training group</span>
          <select value={group} onChange={(e) => setGroup(e.target.value as TrainingGroup)}>
            {TRAINING_GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <button type="button" className="icon-text" onClick={() => records.startNew(newWeek(nextMonday()))}>
          <Plus size={16} aria-hidden="true" /> New week
        </button>
      </RecordPicker>

      {draft && summary && (
        <dl className="plan-kpis" aria-label={`Week summary for ${group}`}>
          <div>
            <dt>
              <Route size={16} aria-hidden="true" /> Planned mileage
            </dt>
            <dd>{fmt(summary.totalMiles)} mi</dd>
          </div>
          <div>
            <dt>
              <Gauge size={16} aria-hidden="true" /> Quality sessions
            </dt>
            <dd>{summary.qualitySessions}</dd>
          </div>
          <div>
            <dt>
              <Dumbbell size={16} aria-hidden="true" /> Strength sessions
            </dt>
            <dd>{summary.strengthSessions}</dd>
          </div>
          <div>
            <dt>
              <Timer size={16} aria-hidden="true" /> Long run
            </dt>
            <dd>
              {summary.longRun
                ? `${fmt(summary.longRun.miles)} mi (${dayLabel(dates[summary.longRun.day])})`
                : '—'}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{current ? <StateChip state={current.state} /> : 'Not saved'}</dd>
          </div>
        </dl>
      )}

      {!draft ? (
        <p>Choose a week or start a new one.</p>
      ) : (
        <fieldset disabled={!editable} className="builder-form week-form">
          {!editable && current && (
            <p className="locked-note">
              Version {current.version} is locked. Use “Revise as new version” to change it.
            </p>
          )}
          <div className="practice-grid">
            <Panel title="Weekly developmental objectives" icon={<Target size={18} />}>
              <div className="field-row">
                <label className="field">
                  <span>Title</span>
                  <input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
                </label>
                <label className="field">
                  <span>Week starts (Monday)</span>
                  <input
                    type="date"
                    value={draft.weekStart}
                    onChange={(e) => set({ weekStart: e.target.value })}
                  />
                </label>
              </div>
              <div className="field-row">
                {(['primary', 'secondary', 'maintenance'] as const).map((k) => (
                  <label className="field" key={k}>
                    <span>{k[0].toUpperCase() + k.slice(1)}</span>
                    <input
                      value={draft.objectives[k]}
                      onChange={(e) => set({ objectives: { ...draft.objectives, [k]: e.target.value } })}
                    />
                  </label>
                ))}
              </div>
            </Panel>

            <Panel
              title="Weekly workload overview"
              icon={<BarChart3 size={18} />}
              detail={group}
              className="workload"
            >
              <div className="workload-bars" role="img" aria-label={`${group} planned miles by day`}>
                {groupMiles.map((m, i) => (
                  <div key={i} className={`wl-bar intensity-${draft.days[i]?.intensity}`}>
                    <span className="wl-value">{m === null ? '—' : fmt(m)}</span>
                    <span className="wl-fill" style={{ height: `${((m ?? 0) / maxMiles) * 100}%` }} />
                    <span className="wl-day">{dates[i] ? dayLabel(dates[i]) : ''}</span>
                  </div>
                ))}
              </div>
              {summary && (
                <dl className="dosage">
                  <div className="dosage-total">
                    <dt>Weekly total</dt>
                    <dd>{fmt(summary.totalMiles)} mi</dd>
                  </div>
                  <div>
                    <dt>Long run contribution</dt>
                    <dd>
                      {summary.longRunShare === null ? '—' : `${(summary.longRunShare * 100).toFixed(1)}%`}
                    </dd>
                  </div>
                  <div>
                    <dt>Running days</dt>
                    <dd>{summary.runningDays} of 7</dd>
                  </div>
                </dl>
              )}
            </Panel>
          </div>

          <Panel
            title={`Weekly training schedule — ${group}`}
            icon={<CalendarRange size={18} />}
            className="week-schedule"
          >
            <ol className="week-days">
              {draft.days.map((d, i) => {
                const options = practices.filter((p) => p.content.date === dates[i]);
                const linked = d.practiceId ? practices.find((p) => p.recordId === d.practiceId) : undefined;
                return (
                  <li key={i} className={`week-day intensity-${d.intensity}`}>
                    <h4>
                      {dayLabel(dates[i] ?? SNAPSHOT_DATE)}{' '}
                      <small>{dates[i] ? monthDay(dates[i]) : ''}</small>
                    </h4>
                    <label className="field">
                      <span>Focus</span>
                      <input
                        value={d.focus}
                        aria-label={`${DAY_NAMES[i]} focus`}
                        onChange={(e) => setDay(i, { focus: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>Intensity</span>
                      <select
                        value={d.intensity}
                        aria-label={`${DAY_NAMES[i]} intensity`}
                        onChange={(e) => setDay(i, { intensity: e.target.value as Intensity })}
                      >
                        {INTENSITIES.map((x) => (
                          <option key={x} value={x}>
                            {INTENSITY_LABELS[x]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Supplemental</span>
                      <input
                        value={d.supplemental}
                        aria-label={`${DAY_NAMES[i]} supplemental`}
                        onChange={(e) => setDay(i, { supplemental: e.target.value })}
                      />
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={d.strength}
                        onChange={(e) => setDay(i, { strength: e.target.checked })}
                      />{' '}
                      Strength
                    </label>
                    <label className="field">
                      <span>Practice</span>
                      <select
                        value={d.practiceId ?? ''}
                        aria-label={`${DAY_NAMES[i]} practice`}
                        onChange={(e) => setDay(i, { practiceId: e.target.value || null })}
                      >
                        <option value="">None</option>
                        {d.practiceId && !options.some((p) => p.recordId === d.practiceId) && (
                          <option value={d.practiceId}>
                            {linked ? linked.content.title : 'Missing practice'}
                          </option>
                        )}
                        {options.map((p) => (
                          <option key={p.recordId} value={p.recordId}>
                            {p.content.title} · {STATE_LABELS[p.state]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="day-miles">
                      <span aria-hidden="true">Miles · {group}</span>
                      <NumberInput
                        hideLabel
                        label={`${DAY_NAMES[i]} miles, ${group}`}
                        unit="mi"
                        value={draft.mileage[group][i] ?? undefined}
                        onChange={(mi) => setMiles(group, i, mi)}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </fieldset>
      )}

      {draft && (
        // Outside the fieldset: when the week is locked the matrix shows plain numbers and the
        // scroll region must stay focusable for keyboard users.
        <Panel
          title="Weekly group programming matrix"
          icon={<Route size={18} />}
          detail="Planned daily mileage"
          className="group-matrix"
        >
          <div className="table-scroll" role="region" aria-label="Group mileage matrix" tabIndex={0}>
            <table className="matrix">
              <thead>
                <tr>
                  <th scope="col">Group</th>
                  {dates.map((d) => (
                    <th scope="col" key={d}>
                      {dayLabel(d)}
                    </th>
                  ))}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {TRAINING_GROUPS.map((g) => (
                  <tr key={g} className={g === group ? 'selected' : undefined}>
                    <th scope="row">{g}</th>
                    {draft.mileage[g].map((m, i) => (
                      <td key={i}>
                        {editable ? (
                          <NumberInput
                            hideLabel
                            label={`${g} ${DAY_NAMES[i]}`}
                            unit="mi"
                            value={m ?? undefined}
                            onChange={(mi) => setMiles(g, i, mi)}
                          />
                        ) : m === null ? (
                          '—'
                        ) : (
                          fmt(m)
                        )}
                      </td>
                    ))}
                    <td className="matrix-total">{fmt(weekSummary(draft, g).totalMiles)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <RulesPanel issues={issues} title="Weekly programming review" />

      <MessageBanner message={records.message} />

      <LifecycleActions
        label="Week"
        records={records}
        onSaveDraft={saveDraft}
        issues={issues}
        fixedDate={draft?.weekStart}
        publishNote="Published. The week is now the authorized plan."
      />

      <VersionHistory versions={versions} />
    </div>
  );
}
