'use client';
// 06.05 Practice Builder (VR-076): one chronological practice for the team, its primary workout taken
// from authorized Workout Builder workouts, and each training group's paces and planned distance.
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardList, Layers, ListChecks, Plus, Trash2, Users } from 'lucide-react';
import { createDraft, editDraft, type WorkoutVersion } from '../../lib/planning/lifecycle';
import {
  COMPONENT_KINDS,
  RUNNING_KINDS,
  TRAINING_GROUPS,
  paceSlots,
  primaryOf,
  structureMeters,
  validatePractice,
  type ComponentKind,
  type GroupPrescription,
  type Practice,
  type PracticeComponent,
} from '../../lib/planning/practice';
import { longDate, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { describeBody } from './describe';
import { ClockInput, NumberInput } from './fields';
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
import { fromMiles, toMiles } from './units';

export const COMPONENT_LABELS: Record<ComponentKind, string> = {
  warmUp: 'Warm-up',
  plyometrics: 'Plyometrics',
  primary: 'Primary workout',
  secondary: 'Secondary / strides',
  coolDown: 'Cool-down',
  strength: 'Strength',
  recovery: 'Recovery',
};

const titleOf = (p: Practice) => `${p.date} · ${p.title}`;
const LOCKED_STATES = new Set(['authorized', 'scheduled', 'published']);
const miles = (m: number | null | undefined) =>
  m === null || m === undefined ? undefined : Math.round(toMiles(m) * 100) / 100;
const meters = (mi: number | undefined) => (mi === undefined ? undefined : Math.round(fromMiles(mi)));

function newPractice(): Practice {
  return {
    title: 'New practice',
    date: SNAPSHOT_DATE,
    focus: { primary: '', secondary: '' },
    objectives: [],
    components: [
      { id: 'c1', kind: 'warmUp', text: '', meters: undefined },
      { id: 'c2', kind: 'primary', text: '' },
      { id: 'c3', kind: 'coolDown', text: '', meters: undefined },
    ],
    groups: TRAINING_GROUPS.map((group) => ({
      group,
      included: true,
      paces: [],
      totalMeters: null,
      note: '',
    })),
    coachingNotes: '',
  };
}

/** Newest authorized-or-later version of each workout: the only ones a practice may use. */
function useAuthorizedWorkouts(repo: ReturnType<typeof useRecords>['repo'], ready: boolean) {
  const [list, setList] = useState<WorkoutVersion[]>([]);
  useEffect(() => {
    if (!ready || !repo.current) return;
    (async () => {
      const r = repo.current!;
      const out: WorkoutVersion[] = [];
      for (const w of await r.latest('workout')) {
        const ok = (await r.versions<'workout'>(w.recordId)).filter((v) => LOCKED_STATES.has(v.state));
        if (ok.length) out.push(ok[ok.length - 1]);
      }
      setList(out.sort((a, b) => a.content.title.localeCompare(b.content.title)));
    })();
  }, [ready, repo]);
  return list;
}

export function PracticeBuilder() {
  const records = useRecords('practice', 'px', titleOf);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run, repo } = records;
  const workouts = useAuthorizedWorkouts(repo, ready);
  const [addKind, setAddKind] = useState<ComponentKind>('secondary');

  const issues = useMemo(() => (draft ? validatePractice(draft) : []), [draft]);
  const structure = useMemo(() => (draft ? structureMeters(draft) : null), [draft]);

  if (!ready) return <p>Loading planning records…</p>;

  const set = (patch: Partial<Practice>) => draft && setDraft({ ...draft, ...patch });
  const setComponent = (i: number, patch: Partial<PracticeComponent>) =>
    draft && set({ components: draft.components.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const move = (i: number, by: -1 | 1) => {
    if (!draft) return;
    const next = [...draft.components];
    const [c] = next.splice(i, 1);
    next.splice(i + by, 0, c);
    set({ components: next });
  };
  const remove = (i: number) => draft && set({ components: draft.components.filter((_, k) => k !== i) });
  const add = () => {
    if (!draft) return;
    const n = Math.max(0, ...draft.components.map((c) => Number(c.id.replace(/\D/g, '')) || 0)) + 1;
    set({ components: [...draft.components, { id: `c${n}`, kind: addKind, text: '' }] });
  };
  const setGroup = (i: number, patch: Partial<GroupPrescription>) =>
    draft && set({ groups: draft.groups.map((g, k) => (k === i ? { ...g, ...patch } : g)) });

  const primary = draft ? primaryOf(draft) : undefined;
  const slots = paceSlots(primary?.workout?.copy);
  const included = draft?.groups.filter((g) => g.included) ?? [];
  const totals = included.map((g) => g.totalMeters).filter((m): m is number => m !== null);
  const range =
    totals.length === 0
      ? '—'
      : `${miles(Math.min(...totals))?.toFixed(1)}–${miles(Math.max(...totals))?.toFixed(1)} mi`;

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`px-${Date.now().toString(36)}`, draft!, actor, now(), 'practice'),
      'Draft saved. Drafts are not visible to athletes or Coach Home.',
    );

  return (
    <div className="builder practice-builder">
      <RecordPicker
        label="Practice"
        newLabel="Unsaved new practice"
        list={list}
        current={current}
        titleOf={titleOf}
        onSelect={records.select}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      >
        <button type="button" className="icon-text" onClick={() => records.startNew(newPractice())}>
          <Plus size={16} aria-hidden="true" /> New practice
        </button>
      </RecordPicker>

      {draft && (
        <dl className="plan-kpis" aria-label="Practice summary">
          <div>
            <dt>Day</dt>
            <dd>{longDate(draft.date)}</dd>
          </div>
          <div>
            <dt>Session focus</dt>
            <dd>{draft.focus.primary || '—'}</dd>
          </div>
          <div>
            <dt>Training groups</dt>
            <dd>{included.length} of 8</dd>
          </div>
          <div>
            <dt>Total run distance</dt>
            <dd>{range}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{current ? <StateChip state={current.state} /> : 'Not saved'}</dd>
          </div>
        </dl>
      )}

      {!draft ? (
        <p>Choose a practice or start a new one.</p>
      ) : (
        <fieldset disabled={!editable} className="builder-form practice-form">
          {!editable && current && (
            <p className="locked-note">
              Version {current.version} is locked. Use “Revise as new version” to change it.
            </p>
          )}
          <div className="practice-grid">
            <Panel title="Session builder" icon={<Layers size={18} />} detail="Design">
              <label className="field">
                <span>Title</span>
                <input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Date</span>
                  <input type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
                </label>
                <label className="field">
                  <span>Primary focus</span>
                  <input
                    value={draft.focus.primary}
                    placeholder="e.g. Aerobic progression"
                    onChange={(e) => set({ focus: { ...draft.focus, primary: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span>Secondary focus</span>
                  <input
                    value={draft.focus.secondary}
                    onChange={(e) => set({ focus: { ...draft.focus, secondary: e.target.value } })}
                  />
                </label>
              </div>
              <div className="add-component">
                <label className="field">
                  <span>Add component</span>
                  <select value={addKind} onChange={(e) => setAddKind(e.target.value as ComponentKind)}>
                    {COMPONENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {COMPONENT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="secondary" onClick={add}>
                  <Plus size={18} aria-hidden="true" /> Add
                </button>
              </div>
            </Panel>

            <Panel title="Session objectives" icon={<ListChecks size={18} />} detail="One per line">
              <label className="field">
                <span className="visually-hidden">Session objectives</span>
                <textarea
                  rows={4}
                  value={draft.objectives.join('\n')}
                  onChange={(e) => set({ objectives: e.target.value.split('\n') })}
                />
              </label>
              <label className="field">
                <span>Coaching notes</span>
                <textarea
                  rows={3}
                  value={draft.coachingNotes}
                  onChange={(e) => set({ coachingNotes: e.target.value })}
                />
              </label>
            </Panel>
          </div>

          <Panel
            title="Practice structure"
            icon={<ClipboardList size={18} />}
            detail={`Structure distance ${structure === null ? 'unknown' : `${miles(structure)?.toFixed(2)} mi`}`}
            className="practice-structure"
          >
            <ol className="structure">
              {draft.components.map((c, i) => (
                <li key={c.id} className={`structure-row kind-${c.kind}`}>
                  <span className="structure-kind">
                    <b>{i + 1}</b> {COMPONENT_LABELS[c.kind]}
                  </span>
                  <div className="structure-fields">
                    {c.kind === 'primary' ? (
                      <>
                        <label className="field">
                          <span>Workout (authorized)</span>
                          <select
                            value={c.workout ? `${c.workout.ref.recordId}@${c.workout.ref.version}` : ''}
                            onChange={(e) => {
                              const w = workouts.find((x) => `${x.recordId}@${x.version}` === e.target.value);
                              setComponent(i, {
                                workout: w
                                  ? { ref: { recordId: w.recordId, version: w.version }, copy: w.content }
                                  : undefined,
                                text: w && !c.text ? w.content.title : c.text,
                              });
                            }}
                          >
                            <option value="">Choose a workout</option>
                            {c.workout &&
                              !workouts.some(
                                (x) =>
                                  x.recordId === c.workout!.ref.recordId &&
                                  x.version === c.workout!.ref.version,
                              ) && (
                                <option value={`${c.workout.ref.recordId}@${c.workout.ref.version}`}>
                                  {c.workout.copy.title} · v{c.workout.ref.version} (copy kept)
                                </option>
                              )}
                            {workouts.map((w) => (
                              <option key={w.recordId} value={`${w.recordId}@${w.version}`}>
                                {w.content.title} · v{w.version}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Note</span>
                          <input value={c.text} onChange={(e) => setComponent(i, { text: e.target.value })} />
                        </label>
                        {c.workout && <p className="structure-detail">{describeBody(c.workout.copy.body)}</p>}
                      </>
                    ) : (
                      <>
                        <label className="field">
                          <span>Description</span>
                          <input value={c.text} onChange={(e) => setComponent(i, { text: e.target.value })} />
                        </label>
                        {RUNNING_KINDS.has(c.kind) && (
                          <NumberInput
                            label="Distance"
                            unit="mi"
                            value={miles(c.meters)}
                            onChange={(mi) => setComponent(i, { meters: meters(mi) })}
                          />
                        )}
                        {(c.kind === 'strength' || c.kind === 'recovery') && (
                          <NumberInput
                            label="Minutes"
                            integer
                            value={c.minutes}
                            onChange={(n) => setComponent(i, { minutes: n })}
                          />
                        )}
                        {c.kind === 'recovery' && (
                          <NumberInput
                            label="Optional minutes"
                            integer
                            value={c.optionalMinutes}
                            onChange={(n) => setComponent(i, { optionalMinutes: n })}
                          />
                        )}
                        {c.kind === 'plyometrics' && (
                          <NumberInput
                            label="Events"
                            integer
                            value={c.events}
                            onChange={(n) => setComponent(i, { events: n })}
                          />
                        )}
                      </>
                    )}
                  </div>
                  <div className="structure-tools">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${COMPONENT_LABELS[c.kind]} earlier`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${COMPONENT_LABELS[c.kind]} later`}
                      disabled={i === draft.components.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove ${COMPONENT_LABELS[c.kind]}`}
                      onClick={() => remove(i)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel
            title="Group prescriptions"
            icon={<Users size={18} />}
            detail={primary?.workout ? primary.workout.copy.title : 'Choose a primary workout for paces'}
            className="group-prescriptions"
          >
            <div className="table-scroll" role="region" aria-label="Group prescriptions table" tabIndex={0}>
              <table className="prescriptions">
                <thead>
                  <tr>
                    <th scope="col">Group</th>
                    <th scope="col">Included</th>
                    {slots.map((s) => (
                      <th scope="col" key={s}>
                        {s} (/mi)
                      </th>
                    ))}
                    <th scope="col">Total (mi)</th>
                    <th scope="col">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.groups.map((g, i) => (
                    <tr key={g.group} className={g.included ? undefined : 'excluded'}>
                      <th scope="row">{g.group}</th>
                      <td className="included-cell">
                        <input
                          type="checkbox"
                          aria-label={`${g.group} included`}
                          checked={g.included}
                          onChange={(e) => setGroup(i, { included: e.target.checked })}
                        />
                      </td>
                      {slots.map((s, k) => (
                        <td key={s} data-label={`${s} (/mi)`}>
                          <ClockInput
                            hideLabel
                            label={`${g.group} ${s} per mile`}
                            value={g.paces[k] ?? undefined}
                            onChange={(sec) => {
                              const paces = [...g.paces];
                              while (paces.length < slots.length) paces.push(null);
                              paces[k] = sec ?? null;
                              setGroup(i, { paces: paces.slice(0, slots.length) });
                            }}
                          />
                        </td>
                      ))}
                      <td data-label="Total (mi)">
                        <NumberInput
                          hideLabel
                          label={`${g.group} total`}
                          unit="mi"
                          value={miles(g.totalMeters)}
                          onChange={(mi) => setGroup(i, { totalMeters: meters(mi) ?? null })}
                        />
                      </td>
                      <td data-label="Notes">
                        <label className="field">
                          <span className="visually-hidden">{g.group} notes</span>
                          <input value={g.note} onChange={(e) => setGroup(i, { note: e.target.value })} />
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </fieldset>
      )}

      <RulesPanel issues={issues} title="Session validation" />

      <MessageBanner message={records.message} />

      <LifecycleActions
        label="Practice"
        records={records}
        onSaveDraft={saveDraft}
        fixedDate={draft?.date}
        publishNote="Published. Coach Home and Practice now show it on its date."
      />

      <VersionHistory versions={versions} />
    </div>
  );
}
