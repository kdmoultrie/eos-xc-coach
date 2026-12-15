'use client';
// 06.02 Season Planner (VR-022): the season's phases on whole weeks, each phase's adaptations and
// emphasis, the competition priorities and the season objectives.
import { useMemo, useState } from 'react';
import { CalendarRange, Flag, Layers, ListChecks, Plus, Trash2, Trophy } from 'lucide-react';
import { createDraft, editDraft } from '../../lib/planning/lifecycle';
import {
  TRAINING_QUALITIES,
  phaseOn,
  seasonWeek,
  validateSeason,
  weeksIn,
  type Competition,
  type Phase,
  type Priority,
  type SeasonPlan,
} from '../../lib/planning/season';
import { addDays } from '../../lib/planning/week';
import { monthDay, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { NumberInput } from './fields';
import {
  LifecycleActions,
  MessageBanner,
  RecordPicker,
  RulesPanel,
  StateChip,
  VersionHistory,
  now,
  useRecords,
} from './records';
import { EmphasisGrid, PhaseStrip } from './season-parts';

const titleOf = (s: SeasonPlan) => s.title;
const PRIORITIES: readonly Priority[] = ['A', 'B', 'C'];

function newSeason(): SeasonPlan {
  const start = '2028-05-29';
  return {
    title: 'New season',
    start,
    end: addDays(start, 6),
    phases: [
      {
        id: 'p1',
        name: 'Phase 1',
        start,
        end: addDays(start, 6),
        primary: '',
        secondary: '',
        maintenance: '',
        methods: '',
        emphasis: TRAINING_QUALITIES.map(() => '-' as const),
      },
    ],
    competitions: [],
    objectives: [],
  };
}

export function SeasonPlanner() {
  const records = useRecords('season', 'ss', titleOf);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run } = records;
  const [selected, setSelected] = useState<string | null>(null);
  const issues = useMemo(() => (draft ? validateSeason(draft) : []), [draft]);

  if (!ready) return <p>Loading planning records…</p>;

  const set = (patch: Partial<SeasonPlan>) => draft && setDraft({ ...draft, ...patch });
  const phaseId =
    draft &&
    (draft.phases.some((p) => p.id === selected)
      ? selected
      : (phaseOn(draft, SNAPSHOT_DATE)?.id ?? draft.phases[0]?.id));
  const pi = draft ? draft.phases.findIndex((p) => p.id === phaseId) : -1;
  const phase = draft && pi >= 0 ? draft.phases[pi] : undefined;
  const setPhase = (patch: Partial<Phase>) =>
    draft && set({ phases: draft.phases.map((p, i) => (i === pi ? { ...p, ...patch } : p)) });
  const setComp = (i: number, patch: Partial<Competition>) =>
    draft && set({ competitions: draft.competitions.map((c, k) => (k === i ? { ...c, ...patch } : c)) });

  const addPhase = () => {
    if (!draft) return;
    const last = draft.phases[draft.phases.length - 1];
    const start = last ? addDays(last.end, 1) : draft.start;
    const n = Math.max(0, ...draft.phases.map((p) => Number(p.id.replace(/\D/g, '')) || 0)) + 1;
    const p: Phase = {
      id: `p${n}`,
      name: `Phase ${draft.phases.length + 1}`,
      start,
      end: addDays(start, 6),
      primary: '',
      secondary: '',
      maintenance: '',
      methods: '',
      emphasis: TRAINING_QUALITIES.map(() => '-' as const),
    };
    set({ phases: [...draft.phases, p], end: p.end });
    setSelected(p.id);
  };
  const removePhase = () => draft && pi >= 0 && set({ phases: draft.phases.filter((_, i) => i !== pi) });

  const weeks = draft ? weeksIn(draft.start, draft.end) : 0;
  const nowPhase = draft ? phaseOn(draft, SNAPSHOT_DATE) : undefined;
  const counts = draft
    ? PRIORITIES.map((p) => `${draft.competitions.filter((c) => c.priority === p).length} ${p}`).join(' · ')
    : '';

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`ss-${Date.now().toString(36)}`, draft!, actor, now(), 'season'),
      'Draft saved.',
    );

  return (
    <div className="builder season-planner">
      <RecordPicker
        label="Season"
        newLabel="Unsaved new season"
        list={list}
        current={current}
        titleOf={titleOf}
        onSelect={records.select}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      >
        <button type="button" className="icon-text" onClick={() => records.startNew(newSeason())}>
          <Plus size={16} aria-hidden="true" /> New season
        </button>
      </RecordPicker>

      {draft && (
        <dl className="plan-kpis" aria-label="Season summary">
          <div>
            <dt>Season horizon</dt>
            <dd>
              {monthDay(draft.start)} – {monthDay(draft.end)}
            </dd>
            <dd className="kpi-note">
              {weeks} weeks ({weeks * 7} days)
            </dd>
          </div>
          <div>
            <dt>Training phases</dt>
            <dd>{draft.phases.length}</dd>
          </div>
          <div>
            <dt>Current phase</dt>
            <dd>{nowPhase ? nowPhase.name : '—'}</dd>
            {nowPhase && <dd className="kpi-note">Week {seasonWeek(draft, SNAPSHOT_DATE)} of the season</dd>}
          </div>
          <div>
            <dt>Key competitions</dt>
            <dd>{draft.competitions.length}</dd>
            <dd className="kpi-note">{counts}</dd>
          </div>
          <div>
            <dt>Plan status</dt>
            <dd>{current ? <StateChip state={current.state} /> : 'Not saved'}</dd>
          </div>
        </dl>
      )}

      {!draft ? (
        <p>Choose a season or start a new one.</p>
      ) : (
        <>
          <Panel
            title={`${draft.title} architecture`}
            icon={<Layers size={18} />}
            detail="Select a phase to view and edit it"
            className="season-architecture"
          >
            <PhaseStrip
              season={draft}
              selected={phaseId ?? undefined}
              onSelect={setSelected}
              current={SNAPSHOT_DATE}
            />
          </Panel>

          <fieldset disabled={!editable} className="builder-form season-form">
            {!editable && current && (
              <p className="locked-note">
                Version {current.version} is locked. Use “Revise as new version” to change it.
              </p>
            )}
            <div className="practice-grid">
              <Panel
                title={phase ? `Selected phase: P${pi + 1} ${phase.name}` : 'No phase selected'}
                icon={<CalendarRange size={18} />}
                detail={phase ? `${weeksIn(phase.start, phase.end)} weeks` : undefined}
              >
                {phase && (
                  <>
                    <div className="field-row">
                      <label className="field">
                        <span>Phase name</span>
                        <input value={phase.name} onChange={(e) => setPhase({ name: e.target.value })} />
                      </label>
                      <label className="field">
                        <span>Starts (Monday)</span>
                        <input
                          type="date"
                          value={phase.start}
                          onChange={(e) => setPhase({ start: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>Ends (Sunday)</span>
                        <input
                          type="date"
                          value={phase.end}
                          onChange={(e) => setPhase({ end: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="field-row">
                      {(
                        [
                          ['primary', 'Primary adaptation'],
                          ['secondary', 'Secondary adaptation'],
                          ['maintenance', 'Maintenance qualities'],
                          ['methods', 'Primary methods'],
                        ] as const
                      ).map(([k, label]) => (
                        <label className="field" key={k}>
                          <span>{label}</span>
                          <input value={phase[k]} onChange={(e) => setPhase({ [k]: e.target.value })} />
                        </label>
                      ))}
                    </div>
                  </>
                )}
                <div className="add-component">
                  <button type="button" className="secondary" onClick={addPhase}>
                    <Plus size={18} aria-hidden="true" /> Add phase after the last
                  </button>
                  {phase && draft.phases.length > 1 && (
                    <button type="button" className="secondary" onClick={removePhase}>
                      <Trash2 size={18} aria-hidden="true" /> Remove this phase
                    </button>
                  )}
                </div>
              </Panel>

              <Panel title="Season dates and objectives" icon={<ListChecks size={18} />}>
                <div className="field-row">
                  <label className="field">
                    <span>Title</span>
                    <input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Season starts (Monday)</span>
                    <input type="date" value={draft.start} onChange={(e) => set({ start: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Season ends (Sunday)</span>
                    <input type="date" value={draft.end} onChange={(e) => set({ end: e.target.value })} />
                  </label>
                </div>
                <NumberInput
                  label="Publication horizon"
                  unit="weeks"
                  integer
                  value={draft.publicationHorizonWeeks ?? 2}
                  onChange={(n) => set({ publicationHorizonWeeks: n })}
                />
                <label className="field">
                  <span>Season objectives and milestones (one per line)</span>
                  <textarea
                    rows={4}
                    value={draft.objectives.join('\n')}
                    onChange={(e) => set({ objectives: e.target.value.split('\n') })}
                  />
                </label>
              </Panel>
            </div>
          </fieldset>

          <div className="practice-grid">
            <Panel title="Adaptation distribution matrix" icon={<Layers size={18} />} detail="By phase">
              <EmphasisGrid
                caption="Adaptation emphasis by phase"
                columns={draft.phases.map((_, i) => `P${i + 1}`)}
                values={TRAINING_QUALITIES.map((_, qi) => draft.phases.map((p) => p.emphasis[qi] ?? '-'))}
                onChange={
                  editable
                    ? (qi, ci, v) =>
                        set({
                          phases: draft.phases.map((p, i) =>
                            i === ci ? { ...p, emphasis: p.emphasis.map((x, k) => (k === qi ? v : x)) } : p,
                          ),
                        })
                    : undefined
                }
              />
            </Panel>

            <Panel title="Competition priority matrix" icon={<Trophy size={18} />} detail="A / B / C">
              <ul className="competitions">
                {draft.competitions.map((c, i) => (
                  <li key={c.id} className={`competition priority-${c.priority}`}>
                    {editable ? (
                      <>
                        <label className="field">
                          <span>Competition</span>
                          <input value={c.name} onChange={(e) => setComp(i, { name: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Date (blank = TBD)</span>
                          <input
                            type="date"
                            value={c.date ?? ''}
                            onChange={(e) => setComp(i, { date: e.target.value || null })}
                          />
                        </label>
                        <label className="field">
                          <span>Priority</span>
                          <select
                            value={c.priority}
                            onChange={(e) => setComp(i, { priority: e.target.value as Priority })}
                          >
                            {PRIORITIES.map((p) => (
                              <option key={p}>{p}</option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Remove ${c.name || 'competition'}`}
                          onClick={() => set({ competitions: draft.competitions.filter((_, k) => k !== i) })}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                        <label className="field competition-purpose">
                          <span>Developmental purpose (optional)</span>
                          <input
                            value={c.purpose ?? ''}
                            onChange={(e) => setComp(i, { purpose: e.target.value || undefined })}
                            placeholder="e.g. Establish initial competitive benchmarks"
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <Flag size={16} aria-hidden="true" />
                        <span className="competition-name">{c.name}</span>
                        <span>{c.date ? monthDay(c.date) : 'TBD'}</span>
                        <b className="priority-chip">{c.priority}</b>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {editable && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    set({
                      competitions: [
                        ...draft.competitions,
                        { id: `c${Date.now().toString(36)}`, name: '', date: null, priority: 'C' },
                      ],
                    })
                  }
                >
                  <Plus size={18} aria-hidden="true" /> Add competition
                </button>
              )}
              <small className="panel-detail">
                Illustrative competitions; dates and meet requirements are not officially verified. Meet
                preparation and lineups are in Competition.
              </small>
            </Panel>
          </div>
        </>
      )}

      <RulesPanel issues={issues} title="Season validation" />
      <MessageBanner message={records.message} />
      <LifecycleActions
        label="Season"
        records={records}
        onSaveDraft={saveDraft}
        fixedDate={draft?.start}
        publishNote="Published. The season plan is now the authorized plan."
      />
      <VersionHistory versions={versions} />
    </div>
  );
}
