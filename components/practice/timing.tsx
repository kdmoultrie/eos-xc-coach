'use client';
// 009.3 timing (UX-006.06–.07): a repetition timer and a recovery countdown per group, split capture
// without stopping the timer, and finish-order assignment saved as results. Timers are stored as
// timestamps in the session, so they survive a reload or a locked phone; gaps are flagged. Phone
// timing is manual timing and is labeled so.
import { useEffect, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Save, Timer as TimerIcon } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import { recoverySeconds } from '../../lib/execution/efforts';
import {
  effectiveEfforts,
  nextEffortIndex,
  putTimer,
  recordEffort,
  type PracticeSession,
} from '../../lib/execution/session';
import {
  assign,
  elapsed,
  formatMs,
  heartbeat,
  newTimer,
  pause,
  remaining,
  reset,
  split,
  start,
  type Timer,
} from '../../lib/execution/timer';
import type { Actor } from '../../lib/planning/lifecycle';
import { Panel } from '../design';

const name = (id: string) => repository.get(id)?.name ?? id;
export const repTimerId = (g: TrainingGroup) => `rep-${g}`;
export const recTimerId = (g: TrainingGroup) => `rec-${g}`;

export function Timing({
  session,
  group,
  ids,
  actor,
  commit,
  onAdjust,
}: {
  session: PracticeSession;
  group: TrainingGroup;
  ids: string[];
  actor: Actor;
  commit: (s: PracticeSession, ok: string) => Promise<void>;
  onAdjust: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const rep = session.timers[repTimerId(group)] ?? newTimer(repTimerId(group), 'repetition', group);
  const rec = session.timers[recTimerId(group)];

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  // Heartbeat every 5 s while the repetition timer runs, so a locked phone shows up as a gap.
  useEffect(() => {
    if (!rep.running) return;
    const t = setInterval(() => void commit(putTimer(session, heartbeat(rep, Date.now())), ''), 5000);
    return () => clearInterval(t);
  }, [rep, session, commit]);

  const save = (t: Timer, ok: string) => commit(putTimer(session, t), ok);
  const assigned = new Set(rep.splits.map((s) => s.athleteId).filter(Boolean));
  const ready = rep.splits.filter((s) => s.athleteId);
  const afterGap = rep.splits.some((s) => s.afterGap) || rep.gaps.length > 0;

  const saveFinishes = async () => {
    let s = session;
    let recovery: number | null = null;
    for (const sp of ready) {
      const id = sp.athleteId!;
      const index = nextEffortIndex(s, id);
      if (index >= effectiveEfforts(s, id).length) continue;
      s = recordEffort(
        s,
        id,
        index,
        { status: 'completed', seconds: Math.round(sp.ms / 100) / 10, source: 'finishOrder' },
        actor,
        new Date().toISOString(),
      );
      if (!recovery) recovery = recoverySeconds(effectiveEfforts(s, id)[index].recoveryAfter);
    }
    s = putTimer(s, reset(rep));
    // Start the recovery countdown from the effective prescription. An athlete finishing their last
    // repetition, or an unknown recovery, gives no countdown.
    if (recovery)
      s = putTimer(s, start(newTimer(recTimerId(group), 'recovery', group, recovery * 1000), Date.now()));
    await commit(s, `${ready.length} finish ${ready.length === 1 ? 'time' : 'times'} saved (manual timing).`);
  };

  const recLeft = rec ? remaining(rec, now) : null;

  return (
    <Panel
      title={`Timing — ${group}`}
      icon={<TimerIcon size={18} />}
      detail="Manual phone timing, not official"
      className="timing"
    >
      <div className="timer-face" aria-live="off">
        <small>Repetition timer</small>
        <b>{formatMs(elapsed(rep, now))}</b>
        {afterGap && <span className="timer-warn">The phone was away while timing: review these times</span>}
      </div>
      <div className="timer-controls">
        {!rep.running ? (
          <button
            type="button"
            className="primary big"
            onClick={() => save(start(rep, Date.now()), 'Repetition timer started.')}
          >
            <Play size={20} aria-hidden="true" /> {elapsed(rep, now) ? 'Resume' : 'Start repetition'}
          </button>
        ) : (
          <button
            type="button"
            className="primary big split"
            onClick={() => save(split(rep, Date.now()), '')}
          >
            <Flag size={22} aria-hidden="true" /> Split · finish {rep.splits.length + 1}
          </button>
        )}
        <div className="timer-secondary">
          <button
            type="button"
            className="secondary"
            disabled={!rep.running}
            onClick={() => save(pause(rep, Date.now()), 'Timer stopped.')}
          >
            <Pause size={18} aria-hidden="true" /> Stop
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (!confirmReset) return setConfirmReset(true);
              setConfirmReset(false);
              void save(reset(rep), 'Timer reset; captured splits cleared.');
            }}
          >
            <RotateCcw size={18} aria-hidden="true" /> {confirmReset ? 'Tap again to reset' : 'Reset'}
          </button>
        </div>
      </div>

      {rep.splits.length > 0 && (
        <>
          <h4 className="practice-subhead">Assign finish times</h4>
          <ol className="split-list">
            {rep.splits.map((sp, i) => (
              <li key={i} className={sp.athleteId ? 'assigned' : undefined}>
                <b>#{i + 1}</b>
                <span className="split-time">
                  {formatMs(sp.ms)}
                  {sp.afterGap && <small> review</small>}
                </span>
                <select
                  aria-label={`Finish ${i + 1} athlete`}
                  value={sp.athleteId ?? ''}
                  onChange={(e) => save(assign(rep, i, e.target.value || undefined), '')}
                >
                  <option value="">Unassigned</option>
                  {ids
                    .filter((id) => id === sp.athleteId || !assigned.has(id))
                    .map((id) => (
                      <option key={id} value={id}>
                        {name(id)}
                      </option>
                    ))}
                </select>
              </li>
            ))}
          </ol>
          <p className="muted-note">
            {ready.length}/{rep.splits.length} assigned · each time is saved to the athlete’s next repetition
          </p>
          <button type="button" className="primary big" disabled={!ready.length} onClick={saveFinishes}>
            <Save size={18} aria-hidden="true" /> Save {ready.length} finish{' '}
            {ready.length === 1 ? 'time' : 'times'}
          </button>
        </>
      )}

      <div className={`recovery-face ${recLeft !== null && recLeft < 0 ? 'over' : ''}`}>
        <small>Recovery countdown</small>
        <b>{recLeft === null ? '—' : formatMs(recLeft)}</b>
        {rec && (
          <span>
            {rec.running ? 'Running' : 'Stopped'} · prescribed {Math.round((rec.durationMs ?? 0) / 1000)} s
          </span>
        )}
        <div className="timer-secondary">
          {rec && rec.running && (
            <button
              type="button"
              className="secondary"
              onClick={() => save(pause(rec, Date.now()), 'Recovery stopped.')}
            >
              <Pause size={18} aria-hidden="true" /> Stop recovery
            </button>
          )}
          <button type="button" className="secondary" onClick={onAdjust}>
            Extend or change recovery
          </button>
        </div>
      </div>
      <small className="panel-detail">
        Each group keeps its own timers. Times are stored as clock readings, so a reload or locked phone does
        not lose them.
      </small>
    </Panel>
  );
}
