'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Copy,
  FilePlus2,
  History,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Undo2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  LifecycleError,
  REVIEW_ONLY_POLICY,
  authorize,
  createDraft,
  editDraft,
  publish,
  returnToDraft,
  revise,
  schedule,
  submitForReview,
  validate,
  type Actor,
  type PrescriptionVersion,
  type VersionState,
} from '../../lib/planning/lifecycle';
import { BrowserPlanningRepository } from '../../lib/planning/browser-repository';
import { SAMPLE_COACHES, sampleVersions } from '../../lib/planning/seed';
import {
  WORKOUT_TYPES,
  validateWorkout,
  workoutDosage,
  type Issue,
  type Workout,
  type WorkoutType,
} from '../../lib/planning/workout';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { BodyEditor, TYPE_HINTS, TYPE_LABELS, defaultBody } from './body-editor';
import { NumberInput } from './fields';
import { formatClock, formatDistance, pacePerMile } from './units';

export const STATE_LABELS: Record<VersionState, string> = {
  draft: 'Draft',
  validated: 'Validated',
  inReview: 'In review',
  authorized: 'Authorized',
  scheduled: 'Scheduled',
  published: 'Published',
};

const now = () => new Date().toISOString();
const sameWorkout = (a: Workout, b: Workout) => JSON.stringify(a) === JSON.stringify(b);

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

function StateChip({ state }: { state: VersionState }) {
  return <span className={`state-chip state-${state}`}>{STATE_LABELS[state]}</span>;
}

export function WorkoutBuilder() {
  const repo = useRef<BrowserPlanningRepository | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get('rx');

  const [list, setList] = useState<readonly PrescriptionVersion[]>([]);
  const [versions, setVersions] = useState<readonly PrescriptionVersion[]>([]);
  const [current, setCurrent] = useState<PrescriptionVersion | null>(null);
  const [draft, setDraft] = useState<Workout | null>(null);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [date, setDate] = useState(SNAPSHOT_DATE);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{
    tone: 'ok' | 'error';
    text: string;
    issues?: readonly Issue[];
  } | null>(null);
  const [ready, setReady] = useState(false);
  const actor: Actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;

  const refresh = useCallback(async (id: string | null) => {
    const r = repo.current!;
    const latest = [...(await r.latest())].sort((a, b) => a.workout.title.localeCompare(b.workout.title));
    setList(latest);
    const target = id ?? latest[0]?.prescriptionId ?? null;
    if (!target) {
      setVersions([]);
      setCurrent(null);
      setDraft(null);
      return;
    }
    const vs = await r.versions(target);
    setVersions(vs);
    const last = vs.at(-1) ?? null;
    setCurrent(last);
    setDraft(last ? last.workout : null);
  }, []);

  useEffect(() => {
    (async () => {
      const r = new BrowserPlanningRepository();
      repo.current = r;
      try {
        if (await r.isEmpty()) for (const v of sampleVersions()) await r.save(v);
        await refresh(selectedId);
      } catch {
        setMessage({
          tone: 'error',
          text: 'This browser cannot store planning records (storage is blocked or private).',
        });
      }
      setReady(true);
    })();
    // Load once; later selections call refresh directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const select = (id: string) => {
    setMessage(null);
    router.replace(`${pathname}?rx=${encodeURIComponent(id)}`, { scroll: false });
    void refresh(id);
  };

  const issues = useMemo(() => (draft ? validateWorkout(draft) : []), [draft]);
  const dosage = useMemo(() => (draft ? workoutDosage(draft.body) : null), [draft]);
  const editable = !current || current.state === 'draft';
  const unsaved = !!draft && (!current || !sameWorkout(draft, current.workout));

  async function run(step: () => PrescriptionVersion | Promise<PrescriptionVersion>, ok: string) {
    try {
      const v = await step();
      await repo.current!.save(v);
      setMessage({ tone: 'ok', text: ok });
      if (v.prescriptionId !== selectedId)
        router.replace(`${pathname}?rx=${encodeURIComponent(v.prescriptionId)}`, { scroll: false });
      await refresh(v.prescriptionId);
    } catch (e) {
      if (e instanceof LifecycleError) setMessage({ tone: 'error', text: e.message, issues: e.issues });
      else setMessage({ tone: 'error', text: (e as Error).message });
    }
  }

  const newWorkout = (type: WorkoutType) => {
    setMessage(null);
    setCurrent(null);
    setVersions([]);
    setDraft({
      title: `New ${TYPE_LABELS[type].toLowerCase()} workout`,
      header: {},
      body: defaultBody(type),
    });
  };

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`rx-${Date.now().toString(36)}`, draft!, actor, now()),
      'Draft saved. Drafts are not visible to athletes.',
    );

  const resetSamples = async () => {
    if (!repo.current) return;
    await repo.current.clear();
    for (const v of sampleVersions()) await repo.current.save(v);
    setMessage({ tone: 'ok', text: 'Sample data restored.' });
    router.replace(pathname, { scroll: false });
    await refresh(null);
  };

  if (!ready) return <p>Loading planning records…</p>;

  return (
    <div className="builder">
      <section className="builder-bar" aria-label="Workout and reviewer">
        <label className="field">
          <span>Workout</span>
          <select
            value={current?.prescriptionId ?? ''}
            onChange={(e) => select(e.target.value)}
            aria-label="Workout"
          >
            {!current && <option value="">Unsaved new workout</option>}
            {list.map((v) => (
              <option key={v.prescriptionId} value={v.prescriptionId}>
                {v.workout.title} · v{v.version} · {STATE_LABELS[v.state]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Acting as (review only)</span>
          <select value={actorId} onChange={(e) => setActorId(e.target.value)} aria-label="Acting as">
            {SAMPLE_COACHES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="icon-text" onClick={resetSamples}>
          <RotateCcw size={16} aria-hidden="true" /> Reset sample data
        </button>
      </section>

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

          <Panel
            title="Rules"
            icon={<AlertTriangle size={18} />}
            detail={issues.length ? `${issues.length} to review` : 'All rules met'}
          >
            {issues.length === 0 ? (
              <p className="rule-ok">
                <CheckCircle2 size={16} aria-hidden="true" /> Ready to validate
              </p>
            ) : (
              <ul className="issues">
                {issues.map((i, k) => (
                  <li key={k} className={i.level}>
                    {i.level === 'error' ? (
                      <XCircle size={16} aria-hidden="true" />
                    ) : (
                      <AlertTriangle size={16} aria-hidden="true" />
                    )}
                    {i.message}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      {message && (
        <div
          className={`builder-message ${message.tone}`}
          role={message.tone === 'error' ? 'alert' : 'status'}
        >
          {message.text}
          {message.issues && message.issues.length > 0 && (
            <ul>
              {message.issues
                .filter((i) => i.level === 'error')
                .map((i, k) => (
                  <li key={k}>{i.message}</li>
                ))}
            </ul>
          )}
        </div>
      )}

      <section className="builder-actions" aria-label="Workout actions">
        {draft && editable && (
          <button type="button" className="primary" onClick={saveDraft} disabled={!unsaved}>
            <Save size={18} aria-hidden="true" /> Save draft
          </button>
        )}
        {current?.state === 'draft' && (
          <button
            type="button"
            className="secondary"
            disabled={unsaved}
            onClick={() => run(() => validate(current, actor, now()), 'Validated: all rules met.')}
          >
            <CheckCircle2 size={18} aria-hidden="true" /> Validate
          </button>
        )}
        {current?.state === 'validated' && (
          <button
            type="button"
            className="primary"
            onClick={() => run(() => submitForReview(current, actor, now()), 'Submitted for review.')}
          >
            <Send size={18} aria-hidden="true" /> Submit for review
          </button>
        )}
        {current?.state === 'inReview' && (
          <button
            type="button"
            className="primary"
            onClick={() =>
              run(
                () => authorize(current, actor, now()),
                'Authorized (review only). This version is now locked.',
              )
            }
          >
            <ShieldCheck size={18} aria-hidden="true" /> Authorize
          </button>
        )}
        {(current?.state === 'validated' || current?.state === 'inReview') && (
          <>
            <label className="field inline">
              <span>Return note</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What should change"
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                run(
                  () => returnToDraft(current, actor, now(), note || 'Returned to draft'),
                  'Returned to draft.',
                )
              }
            >
              <Undo2 size={18} aria-hidden="true" /> Return to draft
            </button>
          </>
        )}
        {(current?.state === 'authorized' || current?.state === 'scheduled') && (
          <>
            <label className="field inline">
              <span>Practice date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => run(() => schedule(current, date, actor, now()), `Scheduled for ${date}.`)}
            >
              <CalendarCheck size={18} aria-hidden="true" />{' '}
              {current.state === 'scheduled' ? 'Reschedule' : 'Schedule'}
            </button>
          </>
        )}
        {current?.state === 'scheduled' && (
          <button
            type="button"
            className="primary"
            onClick={() =>
              run(() => publish(current, actor, now()), 'Published. Athletes and Coach Home can now see it.')
            }
          >
            <Upload size={18} aria-hidden="true" /> Publish
          </button>
        )}
        {current && current.state !== 'draft' && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              run(
                async () =>
                  revise(current, await repo.current!.nextVersion(current.prescriptionId), actor, now()),
                'New draft version created. The previous version is unchanged.',
              )
            }
          >
            <Copy size={18} aria-hidden="true" /> Revise as new version
          </button>
        )}
        <small className="review-only">
          {REVIEW_ONLY_POLICY.label}. Fictional records saved in this browser only.
        </small>
      </section>

      {versions.length > 0 && (
        <Panel
          title="Version history"
          icon={<History size={18} />}
          detail={`${versions.length} version${versions.length > 1 ? 's' : ''}`}
        >
          <ol className="versions">
            {[...versions].reverse().map((v) => (
              <li key={v.version}>
                <div className="version-head">
                  <b>v{v.version}</b> <StateChip state={v.state} />
                  {v.basedOn && <small>revised from v{v.basedOn}</small>}
                  {v.scheduledFor && <small>for {v.scheduledFor}</small>}
                </div>
                <ul className="history">
                  {v.history.map((h, i) => (
                    <li key={i}>
                      {STATE_LABELS[h.to]} · {SAMPLE_COACHES.find((c) => c.id === h.by)?.name ?? h.by} ·{' '}
                      {new Date(h.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                      {h.note && <em> — {h.note}</em>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}
