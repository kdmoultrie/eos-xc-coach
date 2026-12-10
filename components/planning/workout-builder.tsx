'use client';
import { useMemo } from 'react';
import { CheckCircle2, FilePlus2, Save } from 'lucide-react';
import { createDraft, editDraft } from '../../lib/planning/lifecycle';
import {
  WORKOUT_TYPES,
  validateWorkout,
  workoutDosage,
  type Workout,
  type WorkoutType,
} from '../../lib/planning/workout';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { BodyEditor, TYPE_HINTS, TYPE_LABELS, defaultBody } from './body-editor';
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
import { formatClock, formatDistance, pacePerMile } from './units';

export { STATE_LABELS };

/** Visual sequence of efforts and recoveries, as in the reference (first 12 efforts). */
function RepStrip({ workout }: { workout: Workout }) {
  const b = workout.body;
  const rec = (r: { kind: string; seconds?: number; meters?: number }) =>
    r.kind === 'none' ? '' : r.kind === 'time' ? formatClock(r.seconds) : `${r.meters} m`;
  let items: { label: string; gap: string }[] = [];
  if (b.type === 'interval')
    items = Array.from({ length: Math.max(0, b.reps) }, () => ({
      label: b.rep.meters ? `${b.rep.meters} m` : formatClock(b.rep.seconds),
      gap: rec(b.recovery),
    }));
  else if (b.type === 'broken')
    items = b.parts.map((p) => ({
      label: p.meters ? `${p.meters} m` : formatClock(p.seconds),
      gap: rec(b.recovery),
    }));
  else if (b.type === 'multiSet')
    items = Array.from({ length: Math.max(0, b.sets) }).flatMap((_, s) =>
      Array.from({ length: Math.max(0, b.reps) }, (_, i) => ({
        label: b.rep.meters ? `${b.rep.meters} m` : formatClock(b.rep.seconds),
        gap: i === b.reps - 1 ? (s === b.sets - 1 ? '' : `set break ${rec(b.setRecovery)}`) : rec(b.recovery),
      })),
    );
  if (!items.length) return null;
  const shown = items.slice(0, 12);
  return (
    <div className="rep-strip" aria-hidden="true">
      {shown.map((it, i) => (
        <span key={i} className="rep-strip-item">
          <b>{it.label}</b>
          {i < shown.length - 1 && it.gap && <small> {it.gap} </small>}
        </span>
      ))}
      {items.length > 12 && <small>+{items.length - 12} more</small>}
    </div>
  );
}

const titleOf = (w: Workout) => w.title;

export function WorkoutBuilder() {
  const records = useRecords('workout', 'rx', titleOf);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run } = records;

  const issues = useMemo(() => (draft ? validateWorkout(draft) : []), [draft]);
  const dosage = useMemo(() => (draft ? workoutDosage(draft.body) : null), [draft]);

  const newWorkout = (type: WorkoutType) =>
    records.startNew({
      title: `New ${TYPE_LABELS[type].toLowerCase()} workout`,
      header: {},
      body: defaultBody(type),
    });

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`rx-${Date.now().toString(36)}`, draft!, actor, now()),
      'Draft saved. Drafts are not visible to athletes.',
    );

  if (!ready) return <p>Loading planning records…</p>;

  return (
    <div className="builder">
      <RecordPicker
        label="Workout"
        newLabel="Unsaved new workout"
        list={list}
        current={current}
        titleOf={titleOf}
        onSelect={records.select}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      />

      <div className="builder-grid">
        <Panel title="Workout components" icon={<FilePlus2 size={18} />} detail="Level 1">
          <ul className="type-list">
            {WORKOUT_TYPES.map((t) => (
              <li key={t}>
                <button type="button" onClick={() => newWorkout(t)}>
                  <b>{TYPE_LABELS[t]}</b>
                  <small>{TYPE_HINTS[t]}</small>
                </button>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            Choosing a type starts a new workout. Levels 2 and 3 are not part of this release.
          </small>
        </Panel>

        <Panel
          title="Workout construction"
          icon={<Save size={18} />}
          action={
            current ? (
              <StateChip state={current.state} />
            ) : (
              <span className="state-chip state-draft">Not saved</span>
            )
          }
          className="builder-main"
        >
          {!draft ? (
            <p>Choose a workout type to start.</p>
          ) : (
            <fieldset disabled={!editable} className="builder-form">
              {!editable && current && (
                <p className="locked-note">
                  Version {current.version} is {STATE_LABELS[current.state].toLowerCase()} and cannot change.
                  Use “Revise as new version” to edit it.
                </p>
              )}
              <label className="field">
                <span>Title</span>
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </label>
              <p className="type-line">
                Type: <b>{TYPE_LABELS[draft.body.type]}</b>
              </p>
              <h4>Header</h4>
              <div className="field-row">
                <label className="field">
                  <span>Warm-up</span>
                  <input
                    value={draft.header.warmUp ?? ''}
                    placeholder="e.g. 1 mile easy + drills"
                    onChange={(e) =>
                      setDraft({ ...draft, header: { ...draft.header, warmUp: e.target.value || undefined } })
                    }
                  />
                </label>
                <label className="field">
                  <span>Cool-down</span>
                  <input
                    value={draft.header.coolDown ?? ''}
                    placeholder="e.g. 1 mile easy"
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header: { ...draft.header, coolDown: e.target.value || undefined },
                      })
                    }
                  />
                </label>
                <NumberInput
                  label="Strides"
                  integer
                  value={draft.header.strides?.count}
                  onChange={(n) =>
                    setDraft({
                      ...draft,
                      header: {
                        ...draft.header,
                        strides: n === undefined ? undefined : { ...draft.header.strides, count: n },
                      },
                    })
                  }
                />
              </div>
              <small className="panel-detail">
                Warm-up and cool-down are header notes and don’t count toward dosage. Stride times and RPE are
                recorded at the session, not planned.
              </small>
              <h4>Main set</h4>
              <BodyEditor body={draft.body} onChange={(body) => setDraft({ ...draft, body })} />
              <RepStrip workout={draft} />
            </fieldset>
          )}
        </Panel>

        <div className="builder-side">
          <Panel title="Dosage" icon={<CheckCircle2 size={18} />} detail="Calculated from the main set">
            {dosage && (
              <dl className="dosage" aria-live="polite">
                <div>
                  <dt>Work distance</dt>
                  <dd>{formatDistance(dosage.workMeters)}</dd>
                </div>
                <div>
                  <dt>Work time</dt>
                  <dd>{dosage.workSeconds === null ? 'Unknown' : formatClock(dosage.workSeconds)}</dd>
                </div>
                <div>
                  <dt>Recovery</dt>
                  <dd>
                    {dosage.recoverySeconds === null ? 'Unknown time' : formatClock(dosage.recoverySeconds)}
                    {dosage.recoveryMeters > 0 && ` · ${Math.round(dosage.recoveryMeters)} m`}
                  </dd>
                </div>
                <div className="dosage-total">
                  <dt>Total time</dt>
                  <dd>{dosage.totalSeconds === null ? 'Unknown' : formatClock(dosage.totalSeconds)}</dd>
                </div>
                <div>
                  <dt>Efforts</dt>
                  <dd>{dosage.efforts}</dd>
                </div>
                {draft?.body.type === 'continuous' && dosage.workMeters && dosage.workSeconds && (
                  <div>
                    <dt>Pace</dt>
                    <dd>{formatClock(pacePerMile((dosage.workSeconds / dosage.workMeters) * 1000))}/mi</dd>
                  </div>
                )}
              </dl>
            )}
            <small className="panel-detail">No final recovery is counted. Unknown times stay unknown.</small>
          </Panel>

          <RulesPanel issues={issues} />
        </div>
      </div>

      <MessageBanner message={records.message} />

      <LifecycleActions
        label="Workout"
        records={records}
        onSaveDraft={saveDraft}
        defaultDate={SNAPSHOT_DATE}
        publishNote="Published. Athletes and Coach Home can now see it."
      />

      <VersionHistory versions={versions} />
    </div>
  );
}
