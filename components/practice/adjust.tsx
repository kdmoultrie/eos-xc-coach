'use client';
// 009.3 live workout adjustment (UX-006.08): change the recovery or the remaining repetitions for one
// athlete, a pace pod or the whole group without leaving Live Practice. Completed repetitions are never
// rewritten; a review shows the proposed effective prescription before it is applied. Who may adjust
// follows the 008.5 rule (head coach any group, assistant coaches their own groups).
import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import { recoverySeconds, type PlannedEffort } from '../../lib/execution/efforts';
import {
  ADJUST,
  adjustLive,
  athleteCompletion,
  effectiveEfforts,
  nextEffortIndex,
  previewAdjustment,
  type AdjustmentScope,
  type PracticeSession,
  type RecoveryMethod,
} from '../../lib/execution/session';
import type { Actor } from '../../lib/planning/lifecycle';
import { adjustmentPolicy } from '../../lib/planning/programming';
import { BrowserPlanningRepository } from '../../lib/planning/browser-repository';
import { Panel } from '../design';
import { formatClock } from '../planning/units';

const name = (id: string) => repository.get(id)?.name ?? id;
const RECOVERIES = [60, 90, 120, 180];
const METHODS: RecoveryMethod[] = ['standing', 'walking', 'jogging'];
type Who = { kind: 'athlete'; id: string } | { kind: 'pod'; pod: string } | { kind: 'group' };

/** Pace pod assignments (008.5) from the newest pods record, for pod-level adjustments. */
function usePods() {
  const [pods, setPods] = useState<Record<string, string>>({});
  useEffect(() => {
    void new BrowserPlanningRepository()
      .latest('pods')
      .then((l) => setPods(l[0]?.content.assignments ?? {}))
      .catch(() => setPods({}));
  }, []);
  return pods;
}

export function LiveAdjust({
  session,
  group,
  ids,
  actor,
  commit,
  onError,
}: {
  session: PracticeSession;
  group: TrainingGroup;
  ids: string[];
  actor: Actor;
  commit: (s: PracticeSession, ok: string) => Promise<void>;
  onError: (text: string) => void;
}) {
  const pods = usePods();
  // Start on the first athlete who still has efforts to run.
  const [who, setWho] = useState<Who>(() => ({
    kind: 'athlete',
    id: ids.find((id) => nextEffortIndex(session, id) < effectiveEfforts(session, id).length) ?? ids[0] ?? '',
  }));
  const [scope, setScope] = useState<AdjustmentScope>('nextRecovery');
  const [recovery, setRecovery] = useState(120);
  const [method, setMethod] = useState<RecoveryMethod>('standing');
  const [count, setCount] = useState(3);
  const [reason, setReason] = useState('');
  const [reviewing, setReviewing] = useState(false);

  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const podOf = (id: string) => pods[id];
  const podNames = [...new Set(ids.map(podOf).filter(Boolean))].sort();
  const targets =
    who.kind === 'athlete' ? [who.id] : who.kind === 'pod' ? ids.filter((id) => podOf(id) === who.pod) : ids;
  const sample = targets[0];
  const current = sample ? effectiveEfforts(session, sample) : [];
  const remainingNow = sample ? current.length - nextEffortIndex(session, sample) : 0;
  const efforts = (cur: readonly PlannedEffort[], from: number): PlannedEffort[] =>
    scope === 'nextRecovery'
      ? ADJUST.nextRecovery(recovery)(cur, from)
      : scope === 'remaining'
        ? ADJUST.remainingRecovery(recovery)(
            ADJUST.remainingCount(Math.min(count, remainingNow))(cur, from),
            0,
          )
        : ADJUST.remainingRecovery(recovery)(cur, from);
  const preview = sample ? previewAdjustment(session, sample, efforts) : null;
  const c = sample ? athleteCompletion(session, sample) : null;
  const allowed = adjustmentPolicy(group).allows('edit', actor);
  const label =
    who.kind === 'athlete' ? name(who.id) : who.kind === 'pod' ? `${group} · Pod ${who.pod}` : group;
  const rec = preview?.proposed[0] ? recoverySeconds(preview.proposed[0].recoveryAfter) : null;

  return (
    <Panel
      title="Live workout adjustment"
      icon={<SlidersHorizontal size={18} />}
      detail={label}
      className="live-adjust"
    >
      {!allowed && (
        <p className="locked-note">
          {actor.name} can adjust only {actor.groups?.join(' and ') ?? 'their own groups'}. The head coach
          adjusts any group.
        </p>
      )}
      <div className="field-row">
        <label className="field">
          <span>Apply to</span>
          <select
            value={who.kind === 'athlete' ? `a:${who.id}` : who.kind === 'pod' ? `p:${who.pod}` : 'g'}
            onChange={(e) => {
              const v = e.target.value;
              setWho(
                v === 'g'
                  ? { kind: 'group' }
                  : v.startsWith('p:')
                    ? { kind: 'pod', pod: v.slice(2) }
                    : { kind: 'athlete', id: v.slice(2) },
              );
              setReviewing(false);
            }}
          >
            <optgroup label="Athlete">
              {ids.map((id) => (
                <option key={id} value={`a:${id}`}>
                  {name(id)}
                </option>
              ))}
            </optgroup>
            {podNames.length > 0 && (
              <optgroup label="Pace pod">
                {podNames.map((p) => (
                  <option key={p} value={`p:${p}`}>
                    Pod {p} ({ids.filter((id) => podOf(id) === p).length})
                  </option>
                ))}
              </optgroup>
            )}
            <option value="g">Entire group ({ids.length})</option>
          </select>
        </label>
        <label className="field">
          <span>Adjustment scope</span>
          <select
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as AdjustmentScope);
              setReviewing(false);
            }}
          >
            <option value="nextRecovery">Next recovery only</option>
            <option value="nextEffort">All remaining recoveries</option>
            <option value="remaining">Remaining repetitions and recoveries</option>
          </select>
        </label>
      </div>

      {c && (
        <p className="muted-note">
          {name(sample!)}: {c.completed} of {c.effectiveCount} completed · original {c.originalCount} efforts
          {c.effectiveCount !== c.originalCount ? ' (already adjusted)' : ''}
        </p>
      )}

      {scope === 'remaining' && (
        <label className="field">
          <span>Remaining repetitions</span>
          <select value={Math.min(count, remainingNow)} onChange={(e) => setCount(Number(e.target.value))}>
            {Array.from({ length: remainingNow + 1 }, (_, i) => i).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset className="chip-row">
        <legend>Recovery duration</legend>
        {RECOVERIES.map((r) => (
          <button key={r} type="button" aria-pressed={recovery === r} onClick={() => setRecovery(r)}>
            {r}s
          </button>
        ))}
      </fieldset>
      <fieldset className="chip-row">
        <legend>Recovery method</legend>
        {METHODS.map((m) => (
          <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>
            {m[0].toUpperCase() + m.slice(1)}
          </button>
        ))}
      </fieldset>

      {preview && remainingNow === 0 && (
        <p className="muted-note">
          {name(sample!)} has finished every effort: there is nothing left to adjust.
        </p>
      )}
      {preview && remainingNow > 0 && (
        <div className="adjust-preview">
          <small>Proposed effective prescription</small>
          <b>
            {preview.remainingEfforts} {preview.remainingEfforts === 1 ? 'effort' : 'efforts'} remaining
            {preview.proposed[0]?.meters ? ` × ${preview.proposed[0].meters} m` : ''}
          </b>
          <span>
            {rec ? `${formatClock(rec)} ${method}` : 'No recovery'}{' '}
            {scope === 'nextRecovery' ? 'for the next recovery only' : 'for remaining recoveries'}
          </span>
          <dl className="dosage">
            <div>
              <dt>Completed running volume</dt>
              <dd>{preview.completedMeters.toLocaleString()} m</dd>
            </div>
            <div>
              <dt>Revised total work</dt>
              <dd>
                {preview.revisedMeters === null ? 'Unknown' : `${preview.revisedMeters.toLocaleString()} m`}
              </dd>
            </div>
            <div className="dosage-total">
              <dt>Volume change</dt>
              <dd>
                {preview.volumeChange === null
                  ? '—'
                  : `${preview.volumeChange > 0 ? '+' : ''}${preview.volumeChange}%`}
              </dd>
            </div>
          </dl>
          {targets.length > 1 && (
            <small>
              Shown for {name(sample!)}; each of the {targets.length} athletes keeps their own completed work.
            </small>
          )}
        </div>
      )}

      <label className="field">
        <span>Reason for adjustment</span>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Needs more recovery"
        />
      </label>

      {!reviewing ? (
        <button
          type="button"
          className="primary big"
          disabled={!reason.trim() || !allowed || !targets.length || remainingNow === 0}
          onClick={() => setReviewing(true)}
        >
          Review live adjustment
        </button>
      ) : (
        <div className="adjust-confirm">
          <p>
            Apply to {targets.length} {targets.length === 1 ? 'athlete' : 'athletes'} ({label})? Completed
            repetitions stay as recorded.
          </p>
          <button
            type="button"
            className="primary big"
            onClick={async () => {
              try {
                const s = adjustLive(
                  session,
                  targets,
                  {
                    id: `adj-${Date.now().toString(36)}`,
                    scope: scope === 'nextEffort' ? 'remaining' : scope,
                    efforts,
                    reason,
                    appliedTo: label,
                    recoveryMethod: method,
                  },
                  actor,
                  new Date().toISOString(),
                  adjustmentPolicy,
                );
                await commit(s, `Adjustment applied to ${label}. Completed repetitions unchanged.`);
                setReviewing(false);
                setReason('');
              } catch (e) {
                onError((e as Error).message);
              }
            }}
          >
            Apply adjustment
          </button>
          <button type="button" className="secondary" onClick={() => setReviewing(false)}>
            Back
          </button>
        </div>
      )}
    </Panel>
  );
}
