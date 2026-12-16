'use client';
// 009.2 Live Practice Command (UX-006.01–.05, .09): the coach's field workspace on a phone. One screen
// holds the session clock, attendance, the group switcher and workout entry (athlete, group, matrix,
// continuous). Everything is saved on this device after each action (fictional records, browser only
// until release 012). Timing tools, live adjustments and closeout arrive in 009.3.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCheck,
  ClipboardCheck,
  Clock3,
  Dumbbell,
  Grid3x3,
  ListChecks,
  Play,
  Save,
  SlidersHorizontal,
  Timer as TimerIcon,
  User,
  Users,
} from 'lucide-react';
import { LiveAdjust } from './adjust';
import { PracticeSummary } from './summary';
import { Supplemental } from './supplemental';
import { Timing } from './timing';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import type { PlannedEffort } from '../../lib/execution/efforts';
import { BrowserExecutionRepository } from '../../lib/execution/repository';
import {
  ATTENDING,
  ExecutionError,
  athleteCompletion,
  attendanceCounts,
  attendanceOf,
  effectiveEfforts,
  markUnrecordedPresent,
  nextEffortIndex,
  openSession,
  putTimer,
  recordEffort,
  recordGroupEffort,
  setAttendance,
  type AttendanceStatus,
  type EffortValues,
  type PracticeSession,
} from '../../lib/execution/session';
import { elapsed, formatMs, formatSeconds, newTimer, start } from '../../lib/execution/timer';
import { TRAINING_GROUPS, primaryOf } from '../../lib/planning/practice';
import {
  inScope,
  participation,
  participationNote,
  PARTICIPATION_LABEL,
  type Participation,
} from '../../lib/operations/clearance';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { longDate, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { describeBody } from '../planning/describe';
import { ClockInput, NumberInput } from '../planning/fields';
import { usePublishedPractices } from '../planning/published';
import { formatClock, fromMiles, toMiles } from '../planning/units';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
  modified: 'Modified participation',
  unrecorded: 'Not recorded',
};
type Mode =
  | 'attendance'
  | 'athlete'
  | 'group'
  | 'matrix'
  | 'continuous'
  | 'timing'
  | 'adjust'
  | 'components'
  | 'summary';
const SESSION_CLOCK = 'session-clock';
const name = (id: string) => repository.get(id)?.name ?? id;
const initials = (id: string) =>
  name(id)
    .split(' ')
    .map((p) => p[0])
    .join('');

/** Saves every change to the device and keeps the screen in step. */
function useSession(date: string) {
  const published = usePublishedPractices(date);
  const [repo] = useState(() => new BrowserExecutionRepository());
  const [session, setSession] = useState<PracticeSession | null | undefined>(undefined);
  const [saved, setSaved] = useState<'saved' | 'error' | null>(null);
  const practice = published.status === 'ready' ? published.practices[0] : undefined;
  const id = practice ? `ps-${date}-${practice.recordId}-v${practice.version}` : null;

  useEffect(() => {
    if (published.status === 'loading') return;
    if (!id) {
      setSession(null);
      return;
    }
    void repo.get(id).then((s) => setSession(s ?? null));
    // Another tab on this device may have saved since: reload the newest record when the page is shown again.
    const onShow = () => {
      if (document.visibilityState === 'visible') void repo.get(id).then((s) => setSession(s ?? null));
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [published.status, id, repo]);

  const commit = useCallback(
    async (next: PracticeSession) => {
      try {
        await repo.save(next);
        setSession(next);
        setSaved('saved');
      } catch {
        setSaved('error');
      }
    },
    [repo],
  );
  return { published, practice, session, commit, saved, repo };
}

function SessionClock({ session }: { session: PracticeSession }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const t = session.timers[SESSION_CLOCK];
  return (
    <div className="live-clock" aria-live="off">
      <small>Session elapsed time</small>
      <b>{t ? formatMs(elapsed(t, now)).replace(/\.\d$/, '') : '—'}</b>
    </div>
  );
}

/** Per-rep target for a group: the group's prescribed pace over the effort's distance, else the workout's. */
function targetSeconds(e: PlannedEffort, pace: number | null | undefined): number | undefined {
  if (pace && e.meters) return Math.round((pace * e.meters) / 1609.344);
  return e.seconds;
}

interface ParticipationFlag {
  readonly p: Participation;
  readonly text: string;
}
const UNRESOLVED: ParticipationFlag = { p: 'unresolved', text: PARTICIPATION_LABEL.unresolved };

export function LivePractice() {
  const { published, practice, session, commit, saved, repo } = useSession(SNAPSHOT_DATE);
  const [group, setGroup] = useState<TrainingGroup>('Girls G3');
  const [mode, setMode] = useState<Mode>('attendance');
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  /** Unsaved group entries and the active effort, kept per group while switching (UX-006.09). */
  const [groupState, setGroupState] = useState<Partial<Record<TrainingGroup, GroupDraft>>>({});
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const now = () => new Date().toISOString();
  // TA-003 §12 pre-practice participation review: published status from Physicals & Clearance.
  const [clearance, setClearance] = useState<Record<string, ParticipationFlag> | null>(null);
  useEffect(() => {
    let live = true;
    new BrowserOperationsRepository()
      .clearance()
      .then((b) => {
        if (!live) return;
        const m: Record<string, ParticipationFlag> = {};
        for (const c of b.records) {
          m[c.athleteId] = {
            p: participation(c, 'practice', SNAPSHOT_DATE),
            text: participationNote(c, 'practice', SNAPSHOT_DATE),
          };
        }
        setClearance(m);
      })
      .catch(() => setClearance(null));
    return () => {
      live = false;
    };
  }, []);

  const act = async (step: () => PracticeSession, ok: string) => {
    if (!session) return;
    try {
      await commit(step());
      setMessage({ tone: 'ok', text: ok });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof ExecutionError ? e.message : (e as Error).message });
    }
  };

  const save = useCallback(
    async (next: PracticeSession, ok: string) => {
      await commit(next);
      if (ok) setMessage({ tone: 'ok', text: ok });
    },
    [commit],
  );

  const groupIds = useMemo(
    () => (session ? session.roster.filter((r) => r.group === group).map((r) => r.athleteId) : []),
    [session, group],
  );

  if (published.status === 'loading' || session === undefined) return <p>Loading today’s practice…</p>;
  if (published.status === 'blocked')
    return <p className="muted-note">This browser can’t store practice records.</p>;
  if (!practice)
    return (
      <Panel title="Live Practice" icon={<Play size={18} />}>
        <p>
          No practice is published for {longDate(SNAPSHOT_DATE)}. Publish one in the Practice Builder to run
          it live.
        </p>
        <Link className="text-action" href="/planning/practice-builder/">
          Open Practice Builder
        </Link>
      </Panel>
    );

  if (!session)
    return (
      <Panel
        title="Live Practice"
        icon={<Play size={18} />}
        detail={longDate(SNAPSHOT_DATE)}
        className="live-start"
      >
        <h3 className="live-title">{practice.content.title}</h3>
        <p className="muted-note">
          {practice.content.groups.filter((g) => g.included).length} training groups ·{' '}
          {primaryOf(practice.content)?.workout
            ? describeBody(primaryOf(practice.content)!.workout!.copy.body)
            : 'No primary workout'}
        </p>
        <button
          type="button"
          className="primary big"
          onClick={async () => {
            const at = now();
            let s = openSession(
              `ps-${SNAPSHOT_DATE}-${practice.recordId}-v${practice.version}`,
              practice,
              repository.list().map((a) => ({ athleteId: a.id, group: a.group })),
              at,
            );
            s = putTimer(s, start(newTimer(SESSION_CLOCK, 'session', 'practice'), Date.now()));
            await commit(s);
          }}
        >
          <Play size={20} aria-hidden="true" /> Start Live Practice
        </button>
        <small className="review-only">
          Records are saved on this device only (fictional, review build).
        </small>
      </Panel>
    );

  const counts = attendanceCounts(session);
  const efforts = (id: string) => effectiveEfforts(session, id);
  const primary = primaryOf(session.practice);
  const presc = session.practice.groups.find((g) => g.group === group);
  const pace = presc?.paces[0] ?? null;
  const attendingInGroup = groupIds.filter((id) => ATTENDING.has(attendanceOf(session, id)));
  const continuous = primary?.workout?.copy.body.type === 'continuous';
  const plan = primary?.workout ? efforts(attendingInGroup[0] ?? groupIds[0]) : [];
  const groupProgress = (g: TrainingGroup) => {
    const ids = session.roster
      .filter((r) => r.group === g && ATTENDING.has(attendanceOf(session, r.athleteId)))
      .map((r) => r.athleteId);
    const total = ids.reduce((n, id) => n + efforts(id).length, 0);
    const done = ids.reduce((n, id) => n + (session.executions[id]?.results.length ?? 0), 0);
    return { done, total, ids: ids.length };
  };
  const selected = athleteId && groupIds.includes(athleteId) ? athleteId : (attendingInGroup[0] ?? null);
  const locked = session.status === 'closed';

  return (
    <div className="live">
      <section className="live-hero" aria-label="Live practice status">
        <div>
          <span className="live-badge">Live practice mode</span>
          <h3 className="live-title">{session.practice.title}</h3>
          <small>
            {longDate(session.date)} ·{' '}
            {primary?.workout ? describeBody(primary.workout.copy.body) : 'No primary workout'}
          </small>
        </div>
        <SessionClock session={session} />
        <dl className="live-counts">
          <div>
            <dt>Scheduled</dt>
            <dd>{counts.scheduled}</dd>
          </div>
          <div>
            <dt>Present</dt>
            <dd>{counts.attending}</dd>
          </div>
          <div>
            <dt>Not present</dt>
            <dd>{counts.notAttending}</dd>
          </div>
          <div>
            <dt>Not recorded</dt>
            <dd>{counts.unrecorded}</dd>
          </div>
        </dl>
        <p className={`save-status ${saved ?? ''}`} role="status">
          {saved === 'error'
            ? 'Not saved — storage refused the change'
            : saved
              ? 'Saved on this device'
              : 'Nothing entered yet'}
          {locked && ' · Session closed'}
        </p>
      </section>

      <nav className="group-switcher" aria-label="Training groups">
        {TRAINING_GROUPS.map((g) => {
          const p = groupProgress(g);
          return (
            <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)}>
              <b>{g}</b>
              <small>{p.total ? `${p.done}/${p.total} reps` : `${p.ids} present`}</small>
            </button>
          );
        })}
      </nav>

      <section className="live-group" aria-label={`${group} main set`}>
        <div>
          <small>Active training group</small>
          <b>{group}</b>
        </div>
        <div>
          <small>Main set</small>
          <b>{primary?.workout ? describeBody(primary.workout.copy.body) : '—'}</b>
          {plan[0] && (
            <span>
              Target {formatClock(targetSeconds(plan[0], pace))} per{' '}
              {plan[0].meters ? `${plan[0].meters} m` : 'effort'}
              {pace ? ` (${formatClock(pace)}/mi)` : ''}
            </span>
          )}
        </div>
        <div>
          <small>Present in group</small>
          <b>
            {attendingInGroup.length} of {groupIds.length}
          </b>
        </div>
      </section>

      <div className="live-modes">
        <div className="mode-tabs" role="tablist" aria-label="Entry mode">
          {(
            [
              ['attendance', 'Attendance', ListChecks],
              ...(continuous
                ? ([['continuous', 'Continuous run', Clock3]] as const)
                : ([
                    ['athlete', 'Athlete entry', User],
                    ['group', 'Group entry', Users],
                    ['matrix', 'Matrix', Grid3x3],
                    ['timing', 'Timing', TimerIcon],
                  ] as const)),
              ['adjust', 'Adjust', SlidersHorizontal],
              ['components', 'Strength & recovery', Dumbbell],
              ['summary', 'Summary', ClipboardCheck],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={m === 'matrix' ? 'desktop-only' : undefined}
              onClick={() => setMode(m as Mode)}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <label className="field inline acting">
          <span>Acting as</span>
          <select aria-label="Acting as" value={actorId} onChange={(e) => setActorId(e.target.value)}>
            {SAMPLE_COACHES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {message && (
        <div
          className={`builder-message ${message.tone}`}
          role={message.tone === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </div>
      )}

      {mode === 'attendance' && (
        <Attendance
          session={session}
          ids={groupIds}
          group={group}
          review={clearance && inScope(actor, group) ? (id: string) => clearance[id] ?? UNRESOLVED : null}
          onSet={(id, st) =>
            act(() => setAttendance(session, id, st, actor, now()), `${name(id)}: ${STATUS_LABELS[st]}.`)
          }
          onBulk={() =>
            act(
              () => markUnrecordedPresent(session, groupIds, actor, now()),
              `Unrecorded ${group} athletes marked present.`,
            )
          }
        />
      )}

      {mode === 'athlete' && (
        <AthleteEntry
          session={session}
          ids={attendingInGroup}
          selected={selected}
          onSelect={setAthleteId}
          pace={pace}
          onSave={(id, index, values) =>
            act(
              () => recordEffort(session, id, index, values, actor, now()),
              `${name(id)} · ${efforts(id)[index].label} saved.`,
            )
          }
        />
      )}

      {mode === 'group' && (
        <GroupEntry
          key={group}
          session={session}
          ids={attendingInGroup}
          pace={pace}
          group={group}
          state={groupState[group]}
          onState={(st) => setGroupState((all) => ({ ...all, [group]: st }))}
          onSave={(index, entries) =>
            act(
              () => recordGroupEffort(session, index, entries, actor, now()),
              `${entries.length} ${entries.length === 1 ? 'result' : 'results'} saved for ${plan[index]?.label ?? 'this effort'}.`,
            )
          }
        />
      )}

      {mode === 'matrix' && (
        <MatrixEntry
          session={session}
          ids={attendingInGroup}
          pace={pace}
          onSave={(cells) =>
            act(() => {
              let s = session;
              for (const c of cells) s = recordEffort(s, c.athleteId, c.index, c.values, actor, now());
              return s;
            }, `${cells.length} results saved from the matrix.`)
          }
        />
      )}

      {mode === 'continuous' && (
        <ContinuousEntry
          session={session}
          ids={attendingInGroup}
          onSave={(id, values) =>
            act(() => recordEffort(session, id, 0, values, actor, now()), `${name(id)}: run saved.`)
          }
        />
      )}

      {mode === 'timing' && !locked && (
        <Timing
          key={group}
          session={session}
          group={group}
          ids={attendingInGroup}
          actor={actor}
          commit={save}
          onAdjust={() => setMode('adjust')}
        />
      )}

      {mode === 'adjust' && !locked && (
        <LiveAdjust
          key={group}
          session={session}
          group={group}
          ids={attendingInGroup}
          actor={actor}
          commit={save}
          onError={(text) => setMessage({ tone: 'error', text })}
        />
      )}

      {mode === 'components' && !locked && (
        <Supplemental
          key={group}
          session={session}
          group={group}
          ids={attendingInGroup}
          actor={actor}
          commit={save}
        />
      )}

      {mode === 'summary' && <PracticeSummary session={session} actor={actor} commit={save} />}

      {locked && mode !== 'summary' && (
        <p className="locked-note">This practice is complete. Entries are closed; see the Summary.</p>
      )}

      <div className="live-foot">
        <button
          type="button"
          className="secondary"
          onClick={async () => {
            await repo.clear();
            window.location.reload();
          }}
        >
          Discard session (review only)
        </button>
        <small className="review-only">
          Self-entry by athletes and shared entry by several coaches arrive with later releases.
        </small>
      </div>
    </div>
  );
}

function Attendance({
  session,
  ids,
  group,
  onSet,
  onBulk,
  review,
}: {
  session: PracticeSession;
  ids: string[];
  group: TrainingGroup;
  onSet: (id: string, s: AttendanceStatus) => void;
  onBulk: () => void;
  review: ((id: string) => ParticipationFlag) | null;
}) {
  const c = attendanceCounts(session, ids);
  const flagged = review ? ids.filter((id) => review(id).p !== 'clear') : [];
  return (
    <Panel
      title={`${group} — Attendance`}
      icon={<ListChecks size={18} />}
      detail={`${ids.length} athletes`}
      className="attendance"
    >
      <dl className="live-counts small">
        <div>
          <dt>Present / late / modified</dt>
          <dd>{c.attending}</dd>
        </div>
        <div>
          <dt>Absent / excused</dt>
          <dd>{c.notAttending}</dd>
        </div>
        <div>
          <dt>Not recorded</dt>
          <dd>{c.unrecorded}</dd>
        </div>
      </dl>
      <p className="participation-review" role="note">
        {review === null
          ? 'Participation review: clearance for this group is outside your delegated scope.'
          : flagged.length
            ? `Participation review: ${flagged.length} athlete${flagged.length === 1 ? '' : 's'} with a published limitation or unresolved clearance. Check before any affected prescription.`
            : 'Participation review: no recorded restriction for this group.'}{' '}
        <Link href="/operations/clearance/">Physicals &amp; Clearance</Link>
      </p>
      <button type="button" className="primary" onClick={onBulk} disabled={c.unrecorded === 0}>
        <CheckCheck size={18} aria-hidden="true" /> Mark unrecorded athletes present
      </button>
      <ul className="attendance-list">
        {ids.map((id) => {
          const st = attendanceOf(session, id);
          return (
            <li key={id} className={`att-${st}`}>
              <span className="avatar" aria-hidden="true">
                {initials(id)}
              </span>
              <b>{name(id)}</b>
              <select
                aria-label={`${name(id)} attendance`}
                value={st}
                onChange={(e) => onSet(id, e.target.value as AttendanceStatus)}
              >
                {(Object.keys(STATUS_LABELS) as AttendanceStatus[])
                  .filter((s) => s !== 'unrecorded' || st === 'unrecorded')
                  .map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
              </select>
              {review && review(id).p !== 'clear' && (
                <small className={`participation-flag ${review(id).p}`}>{review(id).text}</small>
              )}
            </li>
          );
        })}
      </ul>
      <small className="panel-detail">
        Modified participation does not authorize training or override medical restrictions.
      </small>
    </Panel>
  );
}

function RpePicker({
  value,
  onChange,
  label,
}: {
  value?: number;
  onChange: (n: number | undefined) => void;
  label: string;
}) {
  return (
    <fieldset className="rpe">
      <legend>{label}</legend>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          onClick={() => onChange(value === n ? undefined : n)}
        >
          {n}
        </button>
      ))}
    </fieldset>
  );
}

function AthleteEntry({
  session,
  ids,
  selected,
  onSelect,
  pace,
  onSave,
}: {
  session: PracticeSession;
  ids: string[];
  selected: string | null;
  onSelect: (id: string) => void;
  pace: number | null;
  onSave: (id: string, index: number, values: EffortValues) => Promise<void>;
}) {
  const plan = selected ? effectiveEfforts(session, selected) : [];
  const results = selected ? (session.executions[selected]?.results ?? []) : [];
  const next = selected ? nextEffortIndex(session, selected) : 0;
  const [index, setIndex] = useState(next);
  const existing = results.find((r) => r.index === index);
  const [status, setStatus] = useState<'completed' | 'notCompleted'>('completed');
  const [seconds, setSeconds] = useState<number | undefined>(undefined);
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  const [recovery, setRecovery] = useState<number | undefined>(undefined);

  useEffect(() => {
    setIndex(selected ? nextEffortIndex(session, selected) : 0);
    // Jump to the athlete's next effort when the athlete changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  useEffect(() => {
    setStatus(existing?.status ?? 'completed');
    setSeconds(existing?.seconds);
    setRpe(existing?.rpe);
    setRecovery(existing?.recoverySeconds);
  }, [index, selected, existing]);

  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const e = plan[index];
  const c = selected ? athleteCompletion(session, selected) : null;
  const prescribedRec = e?.recoveryAfter.kind === 'time' ? e.recoveryAfter.seconds : undefined;

  return (
    <Panel
      title="Athlete entry"
      icon={<User size={18} />}
      detail="Repetition by repetition"
      className="athlete-entry"
    >
      <label className="field">
        <span>Athlete</span>
        <select value={selected ?? ''} onChange={(ev) => onSelect(ev.target.value)}>
          {ids.map((id) => (
            <option key={id} value={id}>
              {name(id)} · {session.executions[id]?.results.length ?? 0}/
              {effectiveEfforts(session, id).length}
            </option>
          ))}
        </select>
      </label>
      <div className="effort-tabs" role="tablist" aria-label="Efforts">
        {plan.map((p, i) => {
          const r = results.find((x) => x.index === i);
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={r ? (r.status === 'completed' ? 'done' : 'not-done') : undefined}
              onClick={() => setIndex(i)}
            >
              {i + 1}
              <span className="visually-hidden">
                {' '}
                {p.label}
                {r ? ' recorded' : ''}
              </span>
            </button>
          );
        })}
      </div>
      {e ? (
        <form
          className="effort-form"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (!selected) return;
            await onSave(selected, index, {
              status,
              seconds: status === 'completed' ? seconds : undefined,
              rpe,
              recoverySeconds: recovery,
              source: 'coachEntry',
            });
            if (index < plan.length - 1) setIndex(Math.max(index + 1, 0));
          }}
        >
          <h4>
            {e.label}
            <small>
              {e.meters ? `${e.meters} m · ` : ''}target {formatClock(targetSeconds(e, pace)) || '—'}
              {existing ? ' · editing a saved result' : ''}
            </small>
          </h4>
          <div className="seg" role="group" aria-label="Repetition status">
            <button
              type="button"
              aria-pressed={status === 'completed'}
              onClick={() => setStatus('completed')}
            >
              Completed
            </button>
            <button
              type="button"
              aria-pressed={status === 'notCompleted'}
              onClick={() => setStatus('notCompleted')}
            >
              Not completed
            </button>
          </div>
          {status === 'completed' && (
            <ClockInput label="Actual time (m:ss)" value={seconds} onChange={setSeconds} />
          )}
          <RpePicker label="Athlete-reported RPE (1–10)" value={rpe} onChange={setRpe} />
          {e.recoveryAfter.kind !== 'none' && (
            <NumberInput
              label={`Actual recovery, optional · prescribed ${prescribedRec ?? '—'}`}
              unit="s"
              integer
              value={recovery}
              onChange={setRecovery}
            />
          )}
          <button type="submit" className="primary big" disabled={status === 'completed' && !seconds}>
            <Save size={18} aria-hidden="true" /> Save {e.label.toLowerCase()}
            {index < plan.length - 1 ? ' & continue' : ''}
          </button>
        </form>
      ) : (
        <p className="rule-ok">All efforts recorded.</p>
      )}
      {c && (
        <p className="muted-note">
          {c.completed} of {c.effectiveCount} completed · {c.missing} still to record
        </p>
      )}
      <div className="table-scroll" role="region" aria-label="Recorded results" tabIndex={0}>
        <table className="prescriptions results">
          <thead>
            <tr>
              <th scope="col">Effort</th>
              <th scope="col">Target</th>
              <th scope="col">Actual</th>
              <th scope="col">RPE</th>
              <th scope="col">Recovery</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((p, i) => {
              const r = results.find((x) => x.index === i);
              return (
                <tr key={i}>
                  <th scope="row">{p.label}</th>
                  <td>{formatClock(targetSeconds(p, pace)) || '—'}</td>
                  <td>
                    {r
                      ? r.status === 'notCompleted'
                        ? 'Not completed'
                        : formatSeconds(r.seconds ?? 0)
                      : '—'}
                  </td>
                  <td>{r?.rpe ?? '—'}</td>
                  <td>
                    {p.recoveryAfter.kind === 'none'
                      ? 'N/A'
                      : r?.recoverySeconds !== undefined
                        ? `${r.recoverySeconds}s`
                        : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

interface GroupDraft {
  index: number;
  /** Entries per effort tab, kept while switching tabs and groups. */
  draft: Record<number, Record<string, number | undefined>>;
}

function GroupEntry({
  session,
  ids,
  pace,
  group,
  state,
  onState,
  onSave,
}: {
  session: PracticeSession;
  ids: string[];
  pace: number | null;
  group: TrainingGroup;
  state?: GroupDraft;
  onState: (s: GroupDraft) => void;
  onSave: (index: number, entries: { athleteId: string; values: EffortValues }[]) => Promise<void>;
}) {
  const plan = ids.length ? effectiveEfforts(session, ids[0]) : [];
  const firstOpen = ids.length ? Math.min(...ids.map((id) => nextEffortIndex(session, id))) : 0;
  const index = state?.index ?? Math.min(firstOpen, Math.max(0, plan.length - 1));
  const draft = state?.draft ?? {};
  const setIndex = (i: number) => onState({ index: i, draft });
  const setDraft = (d: GroupDraft['draft']) => onState({ index, draft: d });
  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const tab = draft[index] ?? {};
  const valid = ids.filter((id) => tab[id] !== undefined);
  return (
    <Panel
      title={`Group workout entry — ${group}`}
      icon={<Users size={18} />}
      detail="One effort at a time"
      className="group-entry"
    >
      <div className="effort-tabs" role="tablist" aria-label="Efforts">
        {plan.map((p, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === index} onClick={() => setIndex(i)}>
            {p.label}
          </button>
        ))}
      </div>
      <p className="muted-note">
        {valid.length}/{ids.length} valid times · athletes left blank are not saved (missing, never zero)
      </p>
      <ul className="group-rows">
        {ids.map((id) => {
          const e = effectiveEfforts(session, id)[index];
          const saved = session.executions[id]?.results.find((r) => r.index === index);
          return (
            <li key={id}>
              <span>
                <b>{name(id)}</b>
                <small>
                  Target {e ? formatClock(targetSeconds(e, pace)) || '—' : 'not in plan'}
                  {saved?.seconds ? ` · saved ${formatSeconds(saved.seconds)}` : ''}
                </small>
              </span>
              <ClockInput
                hideLabel
                label={`${name(id)} actual time`}
                value={tab[id] ?? saved?.seconds}
                onChange={(s) => setDraft({ ...draft, [index]: { ...tab, [id]: s } })}
              />
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="primary big"
        disabled={!valid.length}
        onClick={async () => {
          await onSave(
            index,
            valid.map((id) => ({
              athleteId: id,
              values: { status: 'completed', seconds: tab[id], source: 'coachEntry' },
            })),
          );
          onState({ index: index < plan.length - 1 ? index + 1 : index, draft: { ...draft, [index]: {} } });
        }}
      >
        <Save size={18} aria-hidden="true" /> Save {plan[index]?.label.toLowerCase()} results
      </button>
    </Panel>
  );
}

function MatrixEntry({
  session,
  ids,
  pace,
  onSave,
}: {
  session: PracticeSession;
  ids: string[];
  pace: number | null;
  onSave: (cells: { athleteId: string; index: number; values: EffortValues }[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, number | undefined>>({});
  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const plan = effectiveEfforts(session, ids[0]);
  const changed = Object.entries(draft).filter(([, v]) => v !== undefined);
  return (
    <Panel
      title="Matrix entry"
      icon={<Grid3x3 size={18} />}
      detail="Athletes × efforts (desktop)"
      className="matrix-entry"
    >
      <div className="table-scroll" role="region" aria-label="Results matrix" tabIndex={0}>
        <table className="matrix results-matrix">
          <thead>
            <tr>
              <th scope="col">Athlete</th>
              {plan.map((p, i) => (
                <th scope="col" key={i}>
                  {p.label}
                  <small> {formatClock(targetSeconds(p, pace))}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => (
              <tr key={id}>
                <th scope="row">{name(id)}</th>
                {effectiveEfforts(session, id).map((p, i) => {
                  const saved = session.executions[id]?.results.find((r) => r.index === i);
                  const key = `${id}|${i}`;
                  return (
                    <td key={i}>
                      <ClockInput
                        hideLabel
                        label={`${name(id)} ${p.label}`}
                        value={draft[key] ?? saved?.seconds}
                        onChange={(s) => setDraft({ ...draft, [key]: s })}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="primary"
        disabled={!changed.length}
        onClick={async () => {
          await onSave(
            changed.map(([k, v]) => {
              const [athleteId, i] = k.split('|');
              return {
                athleteId,
                index: Number(i),
                values: { status: 'completed', seconds: v, source: 'coachEntry' },
              };
            }),
          );
          setDraft({});
        }}
      >
        <Save size={18} aria-hidden="true" /> Save {changed.length}{' '}
        {changed.length === 1 ? 'entry' : 'entries'}
      </button>
    </Panel>
  );
}

function ContinuousEntry({
  session,
  ids,
  onSave,
}: {
  session: PracticeSession;
  ids: string[];
  onSave: (id: string, values: EffortValues) => Promise<void>;
}) {
  const [id, setId] = useState(ids[0] ?? '');
  const [miles, setMiles] = useState<number | undefined>(undefined);
  const [seconds, setSeconds] = useState<number | undefined>(undefined);
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const saved = session.executions[id]?.results[0];
  return (
    <Panel
      title="Continuous run entry"
      icon={<Clock3 size={18} />}
      detail="Distance, duration and RPE"
      className="continuous-entry"
    >
      <label className="field">
        <span>Athlete</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {ids.map((x) => (
            <option key={x} value={x}>
              {name(x)}
            </option>
          ))}
        </select>
      </label>
      {saved && (
        <p className="muted-note">
          Saved: {saved.meters ? `${toMiles(saved.meters).toFixed(2)} mi` : ''}{' '}
          {saved.seconds ? formatSeconds(saved.seconds) : ''}
          {saved.rpe ? ` · RPE ${saved.rpe}` : ''}
        </p>
      )}
      <div className="field-row">
        <NumberInput label="Distance" unit="mi" value={miles} onChange={setMiles} />
        <ClockInput label="Duration" value={seconds} onChange={setSeconds} hint="h:mm:ss" />
      </div>
      <RpePicker label="Athlete-reported RPE (1–10)" value={rpe} onChange={setRpe} />
      <button
        type="button"
        className="primary big"
        disabled={!miles && !seconds}
        onClick={() =>
          onSave(id, {
            status: 'completed',
            meters: miles ? Math.round(fromMiles(miles)) : undefined,
            seconds,
            rpe,
            source: 'coachEntry',
          })
        }
      >
        <Save size={18} aria-hidden="true" /> Save run
      </button>
    </Panel>
  );
}
