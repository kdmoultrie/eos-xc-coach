// CTP-006 interval dosage and completion rules (B-15). Pure functions, no UI, no storage.
// Working names only; reconcile with EIP before any schema work. Planning UI is release 008.
import { percent } from './metrics';

/** Recovery between repetitions. A distance recovery has no known duration unless one is recorded. */
export type Recovery =
  | { readonly kind: 'none' }
  | { readonly kind: 'time'; readonly seconds: number }
  | { readonly kind: 'distance'; readonly meters: number; readonly seconds?: number };

export interface IntervalPrescription {
  readonly reps: number;
  readonly repMeters: number;
  /** Target seconds per repetition. */
  readonly repSeconds: number;
  readonly recovery: Recovery;
}

export interface Dosage {
  readonly workMeters: number;
  readonly workSeconds: number;
  /** Recoveries between repetitions only: reps − 1, no final rest. */
  readonly recoveries: number;
  readonly recoveryMeters: number;
  /** null when any recovery duration is unknown (unknown stays unknown, never 0). */
  readonly recoverySeconds: number | null;
  readonly totalSeconds: number | null;
}

export function dosage(p: IntervalPrescription): Dosage {
  if (!Number.isInteger(p.reps) || p.reps < 1) throw new RangeError('reps must be a positive integer');
  const recoveries = p.reps - 1;
  const workMeters = p.reps * p.repMeters;
  const workSeconds = p.reps * p.repSeconds;
  const r = p.recovery;
  const each = r.kind === 'none' ? 0 : r.kind === 'time' ? r.seconds : (r.seconds ?? null);
  const recoverySeconds = recoveries === 0 ? 0 : each === null ? null : recoveries * each;
  return {
    workMeters,
    workSeconds,
    recoveries,
    recoveryMeters: r.kind === 'distance' ? recoveries * r.meters : 0,
    recoverySeconds,
    totalSeconds: recoverySeconds === null ? null : workSeconds + recoverySeconds,
  };
}

/**
 * Original, effective and actual stay separate records (CTP-006). A mid-session change creates an
 * effective version; it never rewrites the original, and actuals never overwrite either.
 */
export interface SessionRecord {
  readonly original: IntervalPrescription;
  readonly effective: IntervalPrescription;
  /** Actual repetition times in seconds, in order. */
  readonly actualSeconds: readonly number[];
}

export function startSession(original: IntervalPrescription): SessionRecord {
  return Object.freeze({ original, effective: original, actualSeconds: Object.freeze([]) });
}

export function adjustEffective(s: SessionRecord, changes: Partial<IntervalPrescription>): SessionRecord {
  if (changes.reps !== undefined && changes.reps < s.actualSeconds.length)
    throw new RangeError('effective reps cannot drop below repetitions already completed');
  return Object.freeze({ ...s, effective: Object.freeze({ ...s.effective, ...changes }) });
}

export function recordRep(s: SessionRecord, seconds: number): SessionRecord {
  return Object.freeze({ ...s, actualSeconds: Object.freeze([...s.actualSeconds, seconds]) });
}

/** Completion against the original and against the effective prescription; 0 denominator is unavailable. */
export function completion(s: SessionRecord) {
  const done = s.actualSeconds.length;
  return { original: percent([done, s.original.reps]), effective: percent([done, s.effective.reps]) };
}
