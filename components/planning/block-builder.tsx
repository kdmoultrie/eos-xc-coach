'use client';
// 06.03 Phase & Block Builder (VR-079): training blocks (mesocycles) inside a season phase: objective,
// adaptations, a focus per week, weekly stimulus emphasis, and the planned mileage the Weekly Planner
// holds for those weeks.
import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarRange, Layers, Plus, Target } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { createDraft, editDraft, type BlockVersion, type WeekVersion } from '../../lib/planning/lifecycle';
import { TRAINING_GROUPS } from '../../lib/planning/practice';
import {
  TRAINING_QUALITIES,
  phaseCode,
  seasonWeek,
  validateBlock,
  weekStarts,
  weeksIn,
  type Block,
  type Emphasis,
} from '../../lib/planning/season';
import { addDays, weekSummary } from '../../lib/planning/week';
import { monthDay } from '../../lib/snapshot';
import { Panel } from '../design';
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
import { EmphasisGrid, PhaseStrip, useLatestSeason } from './season-parts';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Fits the weekly arrays to the block's length, keeping what's there. */
function fitWeeks(b: Block): Block {
  const n = Math.max(0, weeksIn(b.start, b.end));
  if (!Number.isFinite(n) || n > 26) return b;
  function pad<T>(a: readonly T[], fill: T): T[] {
    return [...a.slice(0, n), ...Array<T>(Math.max(0, n - a.length)).fill(fill)];
  }
  return {
    ...b,
    weeklyFocus: pad(b.weeklyFocus, ''),
    stimulus: TRAINING_QUALITIES.map((_, qi) => pad(b.stimulus[qi] ?? [], '-' as Emphasis)),
  };
}

function useAll<K extends 'block' | 'week'>(
  kind: K,
  repo: ReturnType<typeof useRecords>['repo'],
  ready: boolean,
  key: unknown,
) {
  const [list, setList] = useState<K extends 'block' ? BlockVersion[] : WeekVersion[]>(
    [] as unknown as K extends 'block' ? BlockVersion[] : WeekVersion[],
  );
  useEffect(() => {
    if (!ready || !repo.current) return;
    void repo.current.latest(kind).then((l) => setList([...l] as never));
  }, [ready, repo, kind, key]);
  return list;
}

export function BlockBuilder() {
  const records = useRecords('block', 'bk', (b: Block) => `${b.start} · ${b.name}`);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run, repo } = records;
  const seasonV = useLatestSeason(repo, ready);
  const season = seasonV?.content;
  const blocks = useAll('block', repo, ready, versions);
  const weeks = useAll('week', repo, ready, null);
  const [group, setGroup] = useState<TrainingGroup>('Girls G3');

  const others = useMemo(
    () =>
      blocks
        .filter((v) => v.recordId !== current?.recordId)
        .map((v) => ({ id: v.recordId, block: v.content as Block })),
    [blocks, current],
  );
  const issues = useMemo(() => (draft ? validateBlock(draft, season, others) : []), [draft, season, others]);

  if (!ready) return <p>Loading planning records…</p>;

  const set = (patch: Partial<Block>) => draft && setDraft(fitWeeks({ ...draft, ...patch }));
  const phase = draft && season ? season.phases.find((p) => p.id === draft.phaseId) : undefined;
  const starts = draft ? weekStarts(draft.start, draft.end) : [];
  const labels = starts.map((d) =>
    season && seasonWeek(season, d) ? `W${seasonWeek(season, d)}` : monthDay(d),
  );
  const code =
    draft && season && phase
      ? `${phaseCode(season, phase.id)}-B${String(
          [
            ...blocks
              .map((v) => v.content as Block)
              .filter((b) => b.phaseId === phase.id && b.seasonId === draft.seasonId),
          ]
            .sort((a, b) => a.start.localeCompare(b.start))
            .findIndex((b) => b.start === draft.start) + 1 || '?',
        ).padStart(2, '0')}`
      : '—';

  const weekMiles = starts.map((d) => {
    const w = weeks.find((x) => x.content.weekStart === d);
    return w ? { miles: weekSummary(w.content, group).totalMiles, state: w.state } : null;
  });
  const maxMiles = Math.max(1, ...weekMiles.map((w) => w?.miles ?? 0));

  const newBlock = () => {
    if (!season || !seasonV) return;
    const p = season.phases[0];
    records.startNew(
      fitWeeks({
        seasonId: seasonV.recordId,
        phaseId: p.id,
        name: 'New block',
        objective: '',
        start: p.start,
        end: addDays(p.start, 27) < p.end ? addDays(p.start, 27) : p.end,
        primary: '',
        secondary: '',
        maintenance: '',
        methods: '',
        weeklyFocus: [],
        stimulus: [],
      }),
    );
  };

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`bk-${Date.now().toString(36)}`, draft!, actor, now(), 'block'),
      'Draft saved.',
    );

  return (
    <div className="builder block-builder">
      <RecordPicker
        label="Block"
        newLabel="Unsaved new block"
        list={list}
        current={current}
        titleOf={(b) => `${b.start} · ${b.name}`}
        onSelect={records.select}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      >
        <button type="button" className="icon-text" onClick={newBlock} disabled={!season}>
          <Plus size={16} aria-hidden="true" /> New block
        </button>
      </RecordPicker>

      {draft && (
        <dl className="plan-kpis" aria-label="Block summary">
          <div>
            <dt>Phase</dt>
            <dd>{season && phase ? `${phaseCode(season, phase.id)} ${phase.name}` : '—'}</dd>
          </div>
          <div>
            <dt>Block</dt>
            <dd>{code}</dd>
            <dd className="kpi-note">{draft.name}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{starts.length} weeks</dd>
            <dd className="kpi-note">
              {monthDay(draft.start)} – {monthDay(draft.end)}
            </dd>
          </div>
          <div>
            <dt>Primary adaptation</dt>
            <dd>{draft.primary || '—'}</dd>
          </div>
          <div>
            <dt>Block status</dt>
            <dd>{current ? <StateChip state={current.state} /> : 'Not saved'}</dd>
          </div>
        </dl>
      )}

      {season && (
        <Panel
          title="Season and phase timeline"
          icon={<Layers size={18} />}
          detail={`${season.title} · ${monthDay(season.start)} – ${monthDay(season.end)} (${weeksIn(season.start, season.end)} weeks) · ${seasonV ? STATE_LABELS[seasonV.state] : ''}`}
        >
          <PhaseStrip season={season} selected={draft?.phaseId} />
        </Panel>
      )}
      {!season && <p className="muted-note">Plan a season in the Season Planner first.</p>}

      {!draft ? (
        <p>Choose a block or start a new one.</p>
      ) : (
        <>
          <fieldset disabled={!editable} className="builder-form block-form">
            {!editable && current && (
              <p className="locked-note">
                Version {current.version} is locked. Use “Revise as new version” to change it.
              </p>
            )}
            <div className="practice-grid">
              <Panel title={`Block details — ${code}`} icon={<CalendarRange size={18} />}>
                <div className="field-row">
                  <label className="field">
                    <span>Block name</span>
                    <input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Phase</span>
                    <select value={draft.phaseId} onChange={(e) => set({ phaseId: e.target.value })}>
                      {season?.phases.map((p, i) => (
                        <option key={p.id} value={p.id}>
                          P{i + 1} {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Starts (Monday)</span>
                    <input type="date" value={draft.start} onChange={(e) => set({ start: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Ends (Sunday)</span>
                    <input type="date" value={draft.end} onChange={(e) => set({ end: e.target.value })} />
                  </label>
                </div>
                <label className="field">
                  <span>Block objective</span>
                  <input value={draft.objective} onChange={(e) => set({ objective: e.target.value })} />
                </label>
                <div className="field-row">
                  {(
                    [
                      ['primary', 'Primary adaptation'],
                      ['secondary', 'Secondary adaptation'],
                      ['maintenance', 'Maintenance qualities'],
                      ['methods', 'Training methods'],
                    ] as const
                  ).map(([k, label]) => (
                    <label className="field" key={k}>
                      <span>{label}</span>
                      <input value={draft[k]} onChange={(e) => set({ [k]: e.target.value })} />
                    </label>
                  ))}
                </div>
              </Panel>

              <Panel title="Block focus and weekly emphasis" icon={<Target size={18} />}>
                <ol className="weekly-focus">
                  {draft.weeklyFocus.map((f, i) => (
                    <li key={i}>
                      <span className="week-chip">{labels[i]}</span>
                      <label className="field">
                        <span className="visually-hidden">{labels[i]} focus</span>
                        <input
                          value={f}
                          onChange={(e) =>
                            set({
                              weeklyFocus: draft.weeklyFocus.map((x, k) => (k === i ? e.target.value : x)),
                            })
                          }
                        />
                      </label>
                    </li>
                  ))}
                </ol>
              </Panel>
            </div>
          </fieldset>

          <div className="practice-grid">
            <Panel title="Training stimulus distribution" icon={<Layers size={18} />} detail="By week">
              <EmphasisGrid
                caption="Training stimulus by week"
                columns={labels}
                values={TRAINING_QUALITIES.map((_, qi) => draft.stimulus[qi] ?? [])}
                onChange={
                  editable
                    ? (qi, ci, v) =>
                        set({
                          stimulus: draft.stimulus.map((row, k) =>
                            k === qi ? row.map((x, j) => (j === ci ? v : x)) : row,
                          ),
                        })
                    : undefined
                }
              />
            </Panel>

            <Panel
              title="Workload progression"
              icon={<BarChart3 size={18} />}
              detail="From the Weekly Planner"
            >
              <label className="field">
                <span>Training group</span>
                <select value={group} onChange={(e) => setGroup(e.target.value as TrainingGroup)}>
                  {TRAINING_GROUPS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <div className="workload-bars" role="img" aria-label={`${group} planned miles by block week`}>
                {weekMiles.map((w, i) => (
                  <div key={i} className="wl-bar">
                    <span className="wl-value">{w ? `${fmt(w.miles)} mi` : '—'}</span>
                    <span className="wl-fill" style={{ height: `${((w?.miles ?? 0) / maxMiles) * 100}%` }} />
                    <span className="wl-day">{labels[i]}</span>
                  </div>
                ))}
              </div>
              <small className="panel-detail">
                {weekMiles.filter(Boolean).length} of {weekMiles.length} weeks planned in the Weekly Planner.
                Weeks without a plan show “—”.
              </small>
            </Panel>
          </div>
        </>
      )}

      <RulesPanel issues={issues} title="Block validation" />
      <MessageBanner message={records.message} />
      <LifecycleActions
        label="Block"
        records={records}
        onSaveDraft={saveDraft}
        issues={issues}
        fixedDate={draft?.start}
        publishNote="Published. The block is now the authorized plan."
      />
      <VersionHistory versions={versions} />
    </div>
  );
}
