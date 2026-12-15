// EEF-009.1 practice execution (UX-006, CTP-006). A practice session opens from a published practice
// and holds attendance, each athlete's execution of the primary workout (effort results and live
// adjustments) and supplemental execution. Pure functions returning new frozen records; storage is in
// the execution repository. Original, effective and actual stay separate; missing is never zero;
// completed efforts are never rewritten; corrections keep their history.
import type { TrainingGroup } from '../domain/types';
import { percent } from '../domain/metrics';
import type { Actor, AuthorizationPolicy } from '../planning/lifecycle';
import type { ComponentKind, Practice } from '../planning/practice';
import { primaryOf } from '../planning/practice';
import { effortTotals, plannedEfforts, type PlannedEffort } from './efforts';
import type { Timer } from './timer';

export type AttendanceStatus = 'unrecorded' | 'present' | 'late' | 'absent' | 'excused' | 'modified';
export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  'present',
  'late',
  'absent',
  'excused',
  'modified',
  'unrecorded',
];
/** Statuses that mean the athlete is at practice and can have execution records. */
export const ATTENDING: ReadonlySet<AttendanceStatus> = new Set(['present', 'late', 'modified']);

/** How a time was obtained. Phone timing is manual and never official (UX-006.06). */
export type TimingSource = 'coachEntry' | 'manualStopwatch' | 'finishOrder';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export interface AttendanceEntry extends Stamp {
  readonly status: AttendanceStatus;
  readonly note: string;
  /** Earlier statuses, oldest first. */
  readonly history: readonly (Stamp & { status: AttendanceStatus; note: string })[];
}

export interface EffortValues {
  readonly status: 'completed' | 'notCompleted';
  readonly seconds?: number;
  readonly meters?: number;
  readonly rpe?: number;
  readonly recoverySeconds?: number;
  readonly source: TimingSource;
}

export interface EffortResult extends EffortValues, Stamp {
  /** Index in the effective plan this effort was run under. */
  readonly index: number;
  /** Earlier values of this result, oldest first (corrections keep history). */
  readonly corrections: readonly (EffortValues & Stamp)[];
}

export type AdjustmentScope = 'nextRecovery' | 'nextEffort' | 'remaining';

/** A live change to the efforts not yet run. Efforts before `fromIndex` keep their earlier version. */
export interface LiveAdjustment extends Stamp {
  readonly id: string;
  readonly scope: AdjustmentScope;
  readonly fromIndex: number;
  /** The efforts that replace everything from `fromIndex` on. */
  readonly efforts: readonly PlannedEffort[];
  readonly reason: string;
  /** Who it was applied to (one athlete, a pod or a group), for the record. */
  readonly appliedTo: string;
  /** How the athlete recovers (standing, walking, jogging), when the adjustment changes recovery. */
  readonly recoveryMethod?: RecoveryMethod;
}

export type RecoveryMethod = 'standing' | 'walking' | 'jogging';

export interface AthleteExecution {
  readonly athleteId: string;
  readonly group: TrainingGroup;
  readonly results: readonly EffortResult[];
  readonly adjustments: readonly LiveAdjustment[];
}

export type SupplementalStatus = 'completed' | 'partial' | 'notCompleted';
export interface SupplementalResult extends Stamp {
  readonly componentId: string;
  readonly kind: ComponentKind;
  readonly status: SupplementalStatus;
  readonly minutes?: number;
  readonly events?: number;
  readonly note: string;
}

export interface PracticeSession {
  readonly id: string;
  readonly practiceId: string;
  readonly practiceVersion: number;
  readonly date: string;
  /** Snapshot of the published practice the session runs (later revisions never change it). */
  readonly practice: Practice;
  readonly roster: readonly { athleteId: string; group: TrainingGroup }[];
  readonly status: 'open' | 'closed';
  readonly openedAt: string;
  readonly closedAt?: string;
  readonly closedBy?: string;
  /** Timers for this session (session clock, per-group repetition and recovery timers). */
  readonly timers: Readonly<Record<string, Timer>>;
  readonly attendance: Readonly<Record<string, AttendanceEntry>>;
  readonly executions: Readonly<Record<string, AthleteExecution>>;
  /** athleteId → componentId → result. */
  readonly supplemental: Readonly<Record<string, Readonly<Record<string, SupplementalResult>>>>;
  /** Unresolved items carried forward at closeout. */
  readonly carriedForward: readonly string[];
}

export class ExecutionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ExecutionError';
  }
}

function freeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) freeze(v);
  }
  return o;
}

const stamp = (actor: Actor, at: string): Stamp => ({ by: actor.id, at });

function requireOpen(s: PracticeSession) {
  if (s.status !== 'open') throw new ExecutionError('session.closed', 'This practice session is closed.');
}

/** Opens a session for a published practice. Every rostered athlete starts unrecorded. */
export function openSession(
  id: string,
  practice: { recordId: string; version: number; content: Practice; state: string },
  roster: readonly { athleteId: string; group: TrainingGroup }[],
  at: string,
): PracticeSession {
  if (practice.state !== 'published')
    throw new ExecutionError('practice.unpublished', 'Only a published practice can be run live.');
  const groups = new Set(practice.content.groups.filter((g) => g.included).map((g) => g.group));
  return freeze({
    id,
    practiceId: practice.recordId,
    practiceVersion: practice.version,
    date: practice.content.date,
    practice: JSON.parse(JSON.stringify(practice.content)) as Practice,
    roster: roster.filter((r) => groups.has(r.group)),
    status: 'open',
    openedAt: at,
    attendance: {},
    executions: {},
    supplemental: {},
    carriedForward: [],
    timers: {},
  });
}

export const attendanceOf = (s: PracticeSession, athleteId: string): AttendanceStatus =>
  s.attendance[athleteId]?.status ?? 'unrecorded';

export function setAttendance(
  s: PracticeSession,
  athleteId: string,
  status: AttendanceStatus,
  actor: Actor,
  at: string,
  note = '',
): PracticeSession {
  requireOpen(s);
  if (!s.roster.some((r) => r.athleteId === athleteId))
    throw new ExecutionError('athlete.notRostered', 'The athlete is not on this practice’s roster.');
  const prev = s.attendance[athleteId];
  const history = prev
    ? [...prev.history, { status: prev.status, note: prev.note, by: prev.by, at: prev.at }]
    : [];
  return freeze({
    ...s,
    attendance: { ...s.attendance, [athleteId]: { status, note, history, ...stamp(actor, at) } },
  });
}

/** Bulk entry: marks every unrecorded athlete (of the given ones) present and keeps every recorded status. */
export function markUnrecordedPresent(
  s: PracticeSession,
  athleteIds: readonly string[],
  actor: Actor,
  at: string,
): PracticeSession {
  let next = s;
  for (const id of athleteIds)
    if (attendanceOf(next, id) === 'unrecorded') next = setAttendance(next, id, 'present', actor, at);
  return next;
}

export function attendanceCounts(s: PracticeSession, athleteIds = s.roster.map((r) => r.athleteId)) {
  const c: Record<AttendanceStatus, number> = {
    unrecorded: 0,
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
    modified: 0,
  };
  for (const id of athleteIds) c[attendanceOf(s, id)]++;
  return {
    ...c,
    attending: c.present + c.late + c.modified,
    notAttending: c.absent + c.excused,
    scheduled: athleteIds.length,
  };
}

/** The primary workout's original planned efforts. */
export function originalEfforts(s: PracticeSession): PlannedEffort[] {
  const w = primaryOf(s.practice)?.workout?.copy;
  return w ? plannedEfforts(w.body) : [];
}

function groupOf(s: PracticeSession, athleteId: string): TrainingGroup {
  const r = s.roster.find((x) => x.athleteId === athleteId);
  if (!r) throw new ExecutionError('athlete.notRostered', 'The athlete is not on this practice’s roster.');
  return r.group;
}

export function executionOf(s: PracticeSession, athleteId: string): AthleteExecution {
  return s.executions[athleteId] ?? { athleteId, group: groupOf(s, athleteId), results: [], adjustments: [] };
}

/** The effective plan for an athlete: the original with each live adjustment applied in order. */
export function effectiveEfforts(s: PracticeSession, athleteId: string): PlannedEffort[] {
  let plan = originalEfforts(s);
  for (const a of executionOf(s, athleteId).adjustments) plan = [...plan.slice(0, a.fromIndex), ...a.efforts];
  return plan;
}

/** Index of the first effort without a result: where the athlete is now. */
export function nextEffortIndex(s: PracticeSession, athleteId: string): number {
  const done = new Set(executionOf(s, athleteId).results.map((r) => r.index));
  const plan = effectiveEfforts(s, athleteId);
  for (let i = 0; i < plan.length; i++) if (!done.has(i)) return i;
  return plan.length;
}

function requireAttending(s: PracticeSession, athleteId: string) {
  if (!ATTENDING.has(attendanceOf(s, athleteId)))
    throw new ExecutionError(
      'athlete.notAttending',
      'Record attendance before entering results for this athlete.',
    );
}

function previousValues(r: EffortResult): EffortValues & Stamp {
  const { status, seconds, meters, rpe, recoverySeconds, source, by, at } = r;
  return { status, seconds, meters, rpe, recoverySeconds, source, by, at };
}

/** Saves a timer's new state in the session. */
export function putTimer(s: PracticeSession, t: Timer): PracticeSession {
  return freeze({ ...s, timers: { ...s.timers, [t.id]: t } });
}

/**
 * Records or corrects one effort. A new result for an index that already has one is a correction: the
 * earlier values move to its history. RPE is 1–10; times are positive seconds.
 */
export function recordEffort(
  s: PracticeSession,
  athleteId: string,
  index: number,
  values: EffortValues,
  actor: Actor,
  at: string,
): PracticeSession {
  requireOpen(s);
  requireAttending(s, athleteId);
  const plan = effectiveEfforts(s, athleteId);
  if (!(Number.isInteger(index) && index >= 0 && index < plan.length))
    throw new ExecutionError('effort.index', 'That effort is not in the athlete’s current plan.');
  if (values.seconds !== undefined && !(values.seconds > 0))
    throw new ExecutionError('effort.seconds', 'Times must be positive.');
  if (values.rpe !== undefined && !(Number.isInteger(values.rpe) && values.rpe >= 1 && values.rpe <= 10))
    throw new ExecutionError('effort.rpe', 'RPE is a whole number from 1 to 10.');
  if (values.recoverySeconds !== undefined && !(values.recoverySeconds >= 0))
    throw new ExecutionError('effort.recovery', 'Recovery can’t be negative.');
  if (
    values.status === 'completed' &&
    values.seconds === undefined &&
    plan[index].meters !== undefined &&
    values.meters === undefined
  )
    throw new ExecutionError('effort.missingTime', 'A completed effort needs its time.');
  const ex = executionOf(s, athleteId);
  const prev = ex.results.find((r) => r.index === index);
  const clean = Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as unknown as EffortValues;
  const result: EffortResult = {
    ...clean,
    index,
    ...stamp(actor, at),
    corrections: prev ? [...prev.corrections, previousValues(prev)] : [],
  };
  const results = [...ex.results.filter((r) => r.index !== index), result].sort((a, b) => a.index - b.index);
  return freeze({ ...s, executions: { ...s.executions, [athleteId]: { ...ex, results } } });
}

/** Records the same effort for several athletes (group entry). Athletes without a time are skipped, not zeroed. */
export function recordGroupEffort(
  s: PracticeSession,
  index: number,
  entries: readonly { athleteId: string; values: EffortValues }[],
  actor: Actor,
  at: string,
): PracticeSession {
  let next = s;
  for (const e of entries) next = recordEffort(next, e.athleteId, index, e.values, actor, at);
  return next;
}

/**
 * Applies a live adjustment to the efforts not yet run. It can't start before the athlete's next
 * effort, so completed work is never rewritten. Who may adjust follows the 008.5 rule (policy).
 */
export function adjustLive(
  s: PracticeSession,
  athleteIds: readonly string[],
  adjustment: {
    id: string;
    scope: AdjustmentScope;
    efforts: (current: readonly PlannedEffort[], from: number) => PlannedEffort[];
    reason: string;
    appliedTo: string;
    recoveryMethod?: RecoveryMethod;
  },
  actor: Actor,
  at: string,
  policy: (group: TrainingGroup) => AuthorizationPolicy,
): PracticeSession {
  requireOpen(s);
  if (!adjustment.reason.trim())
    throw new ExecutionError('adjust.reason', 'Give a reason for the adjustment.');
  let next = s;
  for (const athleteId of athleteIds) {
    const group = groupOf(next, athleteId);
    if (!policy(group).allows('edit', actor))
      throw new ExecutionError('role.denied', `${actor.name} may not adjust training for ${group}.`);
    const from = nextEffortIndex(next, athleteId);
    const current = effectiveEfforts(next, athleteId);
    const efforts = adjustment.efforts(current, from);
    const ex = executionOf(next, athleteId);
    const a: LiveAdjustment = {
      id: adjustment.id,
      scope: adjustment.scope,
      fromIndex: from,
      efforts,
      reason: adjustment.reason,
      appliedTo: adjustment.appliedTo,
      ...(adjustment.recoveryMethod ? { recoveryMethod: adjustment.recoveryMethod } : {}),
      ...stamp(actor, at),
    };
    next = freeze({
      ...next,
      executions: { ...next.executions, [athleteId]: { ...ex, adjustments: [...ex.adjustments, a] } },
    });
  }
  return next;
}

/** Common adjustments, as functions of the current plan and the next effort index. */
export const ADJUST = {
  /** Change the recovery after the effort about to be run (or the last completed one, while recovering). */
  nextRecovery:
    (seconds: number) =>
    (current: readonly PlannedEffort[], from: number): PlannedEffort[] =>
      current
        .slice(from)
        .map((e, i) =>
          i === 0 && e.recoveryAfter.kind !== 'none' ? { ...e, recoveryAfter: { kind: 'time', seconds } } : e,
        ),
  /** Change every remaining recovery. */
  remainingRecovery:
    (seconds: number) =>
    (current: readonly PlannedEffort[], from: number): PlannedEffort[] =>
      current
        .slice(from)
        .map((e, i, arr) =>
          i < arr.length - 1 || e.recoveryAfter.kind !== 'none'
            ? { ...e, recoveryAfter: { kind: 'time', seconds } }
            : e,
        ),
  /** Keep this many of the remaining efforts. */
  remainingCount:
    (count: number) =>
    (current: readonly PlannedEffort[], from: number): PlannedEffort[] => {
      const rest = current.slice(from, from + Math.max(0, count));
      return rest.map((e, i) => (i === rest.length - 1 ? { ...e, recoveryAfter: { kind: 'none' } } : e));
    },
} as const;

export interface Completion {
  readonly completed: number;
  readonly notCompleted: number;
  readonly missing: number;
  readonly originalCount: number;
  readonly effectiveCount: number;
  /** Completed ÷ original efforts, % (null when there is nothing to complete). */
  readonly original: number | null;
  /** Completed ÷ effective efforts, %. */
  readonly effective: number | null;
}

/** Original and effective completion for an athlete (CTP-006: original 5, effective 4, actual 4 → 80 / 100). */
export function athleteCompletion(s: PracticeSession, athleteId: string): Completion {
  const plan = effectiveEfforts(s, athleteId);
  const results = executionOf(s, athleteId).results.filter((r) => r.index < plan.length);
  const completed = results.filter((r) => r.status === 'completed').length;
  const notCompleted = results.filter((r) => r.status === 'notCompleted').length;
  const originalCount = originalEfforts(s).length;
  return {
    completed,
    notCompleted,
    missing: plan.length - results.length,
    originalCount,
    effectiveCount: plan.length,
    original: percent([completed, originalCount]),
    effective: percent([completed, plan.length]),
  };
}

export const effectiveTotals = (s: PracticeSession, athleteId: string) =>
  effortTotals(effectiveEfforts(s, athleteId));

export function recordSupplemental(
  s: PracticeSession,
  athleteId: string,
  componentId: string,
  values: { status: SupplementalStatus; minutes?: number; events?: number; note?: string },
  actor: Actor,
  at: string,
): PracticeSession {
  requireOpen(s);
  requireAttending(s, athleteId);
  const c = s.practice.components.find((x) => x.id === componentId);
  if (!c || !['strength', 'plyometrics', 'recovery'].includes(c.kind))
    throw new ExecutionError(
      'supplemental.component',
      'That is not a strength, plyometric or recovery component.',
    );
  for (const v of [values.minutes, values.events])
    if (v !== undefined && !(v >= 0))
      throw new ExecutionError('supplemental.amount', 'Amounts can’t be negative.');
  const mine = { ...(s.supplemental[athleteId] ?? {}) };
  mine[componentId] = {
    componentId,
    kind: c.kind,
    status: values.status,
    minutes: values.minutes,
    events: values.events,
    note: values.note ?? '',
    ...stamp(actor, at),
  };
  return freeze({ ...s, supplemental: { ...s.supplemental, [athleteId]: mine } });
}

export type Domain = 'running' | 'strength' | 'plyometrics' | 'recovery';

export interface Reconciliation {
  readonly scheduled: number;
  readonly attending: number;
  readonly unrecordedAttendance: number;
  /** Per domain: athletes with a complete record / athletes expected to have one. */
  readonly domains: Readonly<
    Record<Domain, { recorded: number; expected: number; missing: readonly string[] }>
  >;
  readonly modifiedAthletes: number;
  readonly reconciled: number;
  readonly pending: number;
}

const DOMAIN_KIND: Record<Exclude<Domain, 'running'>, ComponentKind> = {
  strength: 'strength',
  plyometrics: 'plyometrics',
  recovery: 'recovery',
};

/**
 * Post-practice reconciliation (UX-006.13). Only attending athletes are expected to have records;
 * a running record is complete when every effective effort has a result. Missing stays missing.
 */
export function reconcile(s: PracticeSession): Reconciliation {
  const attending = s.roster
    .filter((r) => ATTENDING.has(attendanceOf(s, r.athleteId)))
    .map((r) => r.athleteId);
  const hasRunning = originalEfforts(s).length > 0;
  const domains = {} as Record<Domain, { recorded: number; expected: number; missing: string[] }>;
  domains.running = { recorded: 0, expected: hasRunning ? attending.length : 0, missing: [] };
  if (hasRunning)
    for (const id of attending)
      if (athleteCompletion(s, id).missing === 0) domains.running.recorded++;
      else domains.running.missing.push(id);
  for (const d of ['strength', 'plyometrics', 'recovery'] as const) {
    const comps = s.practice.components.filter((c) => c.kind === DOMAIN_KIND[d]);
    domains[d] = { recorded: 0, expected: comps.length ? attending.length : 0, missing: [] };
    if (!comps.length) continue;
    for (const id of attending)
      if (comps.every((c) => s.supplemental[id]?.[c.id])) domains[d].recorded++;
      else domains[d].missing.push(id);
  }
  const pendingIds = new Set(Object.values(domains).flatMap((d) => d.missing));
  const modifiedAthletes = attending.filter((id) => (s.executions[id]?.adjustments.length ?? 0) > 0).length;
  return {
    scheduled: s.roster.length,
    attending: attending.length,
    unrecordedAttendance: s.roster.filter((r) => attendanceOf(s, r.athleteId) === 'unrecorded').length,
    domains,
    modifiedAthletes,
    reconciled: attending.length - pendingIds.size,
    pending: pendingIds.size,
  };
}

/**
 * Closes the session. Missing records are carried forward for follow-up, never converted to completed
 * training (UX-006.13). A closed session accepts no more entries.
 */
export function closeSession(s: PracticeSession, actor: Actor, at: string): PracticeSession {
  requireOpen(s);
  const r = reconcile(s);
  const carried: string[] = [];
  if (r.unrecordedAttendance) carried.push(`${r.unrecordedAttendance} athletes with no attendance recorded`);
  for (const [d, v] of Object.entries(r.domains))
    if (v.missing.length) carried.push(`${v.missing.length} missing ${d} records`);
  return freeze({ ...s, status: 'closed', closedAt: at, closedBy: actor.id, carriedForward: carried });
}

export interface AdjustmentPreview {
  /** Distance already run (completed efforts with a known distance). */
  readonly completedMeters: number;
  readonly remainingEfforts: number;
  readonly originalMeters: number | null;
  /** Completed plus remaining planned distance under the proposed change. */
  readonly revisedMeters: number | null;
  /** Revised vs original planned distance, % (null when unknown). */
  readonly volumeChange: number | null;
  readonly proposed: readonly PlannedEffort[];
}

/** What a live adjustment would do for one athlete, before it is applied (UX-006.08 review). */
export function previewAdjustment(
  s: PracticeSession,
  athleteId: string,
  efforts: (current: readonly PlannedEffort[], from: number) => PlannedEffort[],
): AdjustmentPreview {
  const from = nextEffortIndex(s, athleteId);
  const current = effectiveEfforts(s, athleteId);
  const proposed = efforts(current, from);
  const results = executionOf(s, athleteId).results;
  const completedMeters = results
    .filter((r) => r.status === 'completed' && r.index < from)
    .reduce((m, r) => m + (r.meters ?? current[r.index]?.meters ?? 0), 0);
  const originalMeters = effortTotals(originalEfforts(s)).meters;
  const rest = effortTotals(proposed).meters;
  const revisedMeters = rest === null ? null : completedMeters + rest;
  return {
    completedMeters,
    remainingEfforts: proposed.length,
    originalMeters,
    revisedMeters,
    volumeChange:
      originalMeters && revisedMeters !== null
        ? Math.round(((revisedMeters - originalMeters) / originalMeters) * 100)
        : null,
    proposed,
  };
}
