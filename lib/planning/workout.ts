// EEF-008.1 Level 1 workout model, deterministic dosage and validation (Package 06, UX-005).
// Pure functions, no UI, no storage. Working names only; reconcile with EIP before any schema work.
// Level 2/3 builders and advanced mileage intelligence are out of scope (CTP-002).
import type { Recovery } from '../domain/dosage';

export type { Recovery };

/** Pace is seconds per kilometre. Arithmetic only: no training-zone or equivalence method is applied. */
export type Pace = number;

/** A run defined by any two of distance, duration and pace; the third is derived. */
export interface Run {
  readonly meters?: number;
  readonly seconds?: number;
  readonly pace?: Pace;
}

/** A repetition: distance and/or target time. */
export interface Rep {
  readonly meters?: number;
  readonly seconds?: number;
}

export type WorkoutBody =
  | { readonly type: 'continuous'; readonly run: Run }
  | { readonly type: 'interval'; readonly reps: number; readonly rep: Rep; readonly recovery: Recovery }
  | {
      readonly type: 'multiSet';
      readonly sets: number;
      readonly reps: number;
      readonly rep: Rep;
      readonly recovery: Recovery;
      readonly setRecovery: Recovery;
    }
  | {
      /** One effort split into parts with short breaks, e.g. 1600 m as 4 × 400 m with 15 s. */
      readonly type: 'broken';
      readonly parts: readonly Rep[];
      readonly recovery: Recovery;
    }
  | { readonly type: 'progression'; readonly stages: readonly Run[] }
  | { readonly type: 'mixed'; readonly blocks: readonly MixedBlock[] };

/** A mixed workout is an ordered list of L1 blocks with recovery between them. */
export interface MixedBlock {
  readonly body: Exclude<WorkoutBody, { type: 'mixed' }>;
  /** Recovery after this block, before the next one. Ignored on the last block. */
  readonly after: Recovery;
}

export type WorkoutType = WorkoutBody['type'];

export const WORKOUT_TYPES: readonly WorkoutType[] = [
  'continuous',
  'interval',
  'multiSet',
  'broken',
  'progression',
  'mixed',
];

/** Header items are descriptive only (Package 06: warm-up and cool-down are header-only). */
export interface WorkoutHeader {
  readonly warmUp?: string;
  readonly coolDown?: string;
  /** Strides are planned by count; actual time and RPE are recorded at execution, not here. */
  readonly strides?: { readonly count: number; readonly meters?: number };
}

export interface Workout {
  readonly title: string;
  readonly header: WorkoutHeader;
  readonly body: WorkoutBody;
}

// ---------- Pace arithmetic ----------

/** Completes a run from any two of distance, duration and pace. Missing values stay undefined. */
export function resolveRun(run: Run): Run {
  const { meters, seconds, pace } = run;
  if (meters !== undefined && seconds !== undefined)
    return { meters, seconds, pace: (seconds / meters) * 1000 };
  if (meters !== undefined && pace !== undefined) return { meters, pace, seconds: (pace * meters) / 1000 };
  if (seconds !== undefined && pace !== undefined) return { seconds, pace, meters: (seconds / pace) * 1000 };
  return { ...run };
}

/** Seconds per kilometre → m:ss per km, or per mile when asked. */
export const formatPace = (pace: Pace, per: 'km' | 'mi' = 'km') => {
  const s = Math.round(per === 'mi' ? pace * 1.609344 : pace);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}/${per}`;
};

// ---------- Dosage ----------

/**
 * Deterministic dosage. Any unknown work or recovery duration makes the corresponding total null:
 * unknown stays unknown, never 0 (CTP-006). Distances that are unknown likewise make totals null.
 */
export interface WorkoutDosage {
  readonly workMeters: number | null;
  readonly workSeconds: number | null;
  readonly recoveryMeters: number;
  readonly recoverySeconds: number | null;
  readonly totalSeconds: number | null;
  /** Count of work efforts (reps, parts, stages, or 1 for a continuous run). */
  readonly efforts: number;
}

const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
const times = (n: number, v: number | null) => (v === null ? null : n * v);

function recoveryOf(r: Recovery): { meters: number; seconds: number | null } {
  if (r.kind === 'none') return { meters: 0, seconds: 0 };
  if (r.kind === 'time') return { meters: 0, seconds: r.seconds };
  return { meters: r.meters, seconds: r.seconds ?? null };
}

function repWork(rep: Rep) {
  return { meters: rep.meters ?? null, seconds: rep.seconds ?? null };
}

function repeated(count: number, rep: Rep, recovery: Recovery): WorkoutDosage {
  const w = repWork(rep);
  const r = recoveryOf(recovery);
  const gaps = Math.max(0, count - 1); // between efforts only, no final rest
  const recoverySeconds = gaps === 0 ? 0 : times(gaps, r.seconds);
  const workSeconds = times(count, w.seconds);
  return {
    workMeters: times(count, w.meters),
    workSeconds,
    recoveryMeters: gaps * r.meters,
    recoverySeconds,
    totalSeconds: add(workSeconds, recoverySeconds),
    efforts: count,
  };
}

function combine(parts: readonly WorkoutDosage[], between: readonly Recovery[]): WorkoutDosage {
  let workMeters: number | null = 0;
  let workSeconds: number | null = 0;
  let recoveryMeters = 0;
  let recoverySeconds: number | null = 0;
  let efforts = 0;
  parts.forEach((p, i) => {
    workMeters = add(workMeters, p.workMeters);
    workSeconds = add(workSeconds, p.workSeconds);
    recoveryMeters += p.recoveryMeters;
    recoverySeconds = add(recoverySeconds, p.recoverySeconds);
    efforts += p.efforts;
    if (i < parts.length - 1) {
      const r = recoveryOf(between[i]);
      recoveryMeters += r.meters;
      recoverySeconds = add(recoverySeconds, r.seconds);
    }
  });
  return {
    workMeters,
    workSeconds,
    recoveryMeters,
    recoverySeconds,
    totalSeconds: add(workSeconds, recoverySeconds),
    efforts,
  };
}

export function workoutDosage(body: WorkoutBody): WorkoutDosage {
  switch (body.type) {
    case 'continuous': {
      const r = resolveRun(body.run);
      const workSeconds = r.seconds ?? null;
      return {
        workMeters: r.meters ?? null,
        workSeconds,
        recoveryMeters: 0,
        recoverySeconds: 0,
        totalSeconds: workSeconds,
        efforts: 1,
      };
    }
    case 'interval':
      return repeated(body.reps, body.rep, body.recovery);
    case 'multiSet': {
      const set = repeated(body.reps, body.rep, body.recovery);
      return combine(
        Array.from({ length: body.sets }, () => set),
        Array.from({ length: Math.max(0, body.sets - 1) }, () => body.setRecovery),
      );
    }
    case 'broken':
      return combine(
        body.parts.map((p) => repeated(1, p, { kind: 'none' })),
        Array.from({ length: Math.max(0, body.parts.length - 1) }, () => body.recovery),
      );
    case 'progression':
      return combine(
        body.stages.map((s) => workoutDosage({ type: 'continuous', run: s })),
        Array.from({ length: Math.max(0, body.stages.length - 1) }, () => ({ kind: 'none' }) as const),
      );
    case 'mixed':
      return combine(
        body.blocks.map((b) => workoutDosage(b.body)),
        body.blocks.slice(0, -1).map((b) => b.after),
      );
  }
}

// ---------- Validation ----------

export interface Issue {
  readonly level: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
  readonly path: string;
}

const positive = (v: number | undefined) => v === undefined || (Number.isFinite(v) && v > 0);

function checkRecovery(r: Recovery, path: string, out: Issue[]) {
  if (r.kind === 'time' && !(Number.isFinite(r.seconds) && r.seconds >= 0))
    out.push({
      level: 'error',
      code: 'recovery.invalid',
      message: 'Recovery time must be zero or more seconds.',
      path,
    });
  if (r.kind === 'distance') {
    if (!(Number.isFinite(r.meters) && r.meters > 0))
      out.push({
        level: 'error',
        code: 'recovery.invalid',
        message: 'Recovery distance must be more than 0 m.',
        path,
      });
    if (r.seconds === undefined)
      out.push({
        level: 'warning',
        code: 'recovery.durationUnknown',
        message: 'Distance recovery has no duration, so total time stays unknown.',
        path,
      });
  }
}

function checkRep(rep: Rep, path: string, out: Issue[]) {
  if (rep.meters === undefined && rep.seconds === undefined)
    out.push({
      level: 'error',
      code: 'rep.empty',
      message: 'Each repetition needs a distance or a time.',
      path,
    });
  if (!positive(rep.meters) || !positive(rep.seconds))
    out.push({
      level: 'error',
      code: 'rep.invalid',
      message: 'Distances and times must be more than 0.',
      path,
    });
  if (rep.seconds === undefined && rep.meters !== undefined)
    out.push({
      level: 'warning',
      code: 'rep.timeUnknown',
      message: 'No target time, so total time stays unknown.',
      path,
    });
}

function checkRun(run: Run, path: string, out: Issue[]) {
  const known = [run.meters, run.seconds, run.pace].filter((v) => v !== undefined).length;
  if (!positive(run.meters) || !positive(run.seconds) || !positive(run.pace))
    out.push({
      level: 'error',
      code: 'run.invalid',
      message: 'Distance, duration and pace must be more than 0.',
      path,
    });
  if (known === 0)
    out.push({ level: 'error', code: 'run.empty', message: 'Give a distance, a duration or a pace.', path });
  else if (known === 1)
    out.push({
      level: 'warning',
      code: 'run.underdetermined',
      message: 'Give two of distance, duration and pace so the third can be shown.',
      path,
    });
  if (known === 3) {
    const r = resolveRun({ meters: run.meters, seconds: run.seconds });
    if (Math.abs((r.pace ?? 0) - (run.pace ?? 0)) > 1)
      out.push({
        level: 'error',
        code: 'run.inconsistent',
        message: 'Distance, duration and pace disagree.',
        path,
      });
  }
}

function checkBody(body: WorkoutBody, path: string, out: Issue[]) {
  switch (body.type) {
    case 'continuous':
      checkRun(body.run, `${path}.run`, out);
      break;
    case 'interval':
    case 'multiSet':
      // Package 06: no 1× single rep.
      if (!Number.isInteger(body.reps) || body.reps < 2)
        out.push({
          level: 'error',
          code: 'reps.single',
          message: 'Repetitions must be 2 or more (no 1× single rep). Use a continuous run instead.',
          path: `${path}.reps`,
        });
      checkRep(body.rep, `${path}.rep`, out);
      checkRecovery(body.recovery, `${path}.recovery`, out);
      if (body.type === 'multiSet') {
        if (!Number.isInteger(body.sets) || body.sets < 2)
          out.push({
            level: 'error',
            code: 'sets.single',
            message: 'A multi-set workout needs 2 or more sets. Use an interval workout instead.',
            path: `${path}.sets`,
          });
        checkRecovery(body.setRecovery, `${path}.setRecovery`, out);
      }
      break;
    case 'broken':
      if (body.parts.length < 2)
        out.push({
          level: 'error',
          code: 'broken.parts',
          message: 'A broken effort needs 2 or more parts.',
          path: `${path}.parts`,
        });
      body.parts.forEach((p, i) => checkRep(p, `${path}.parts[${i}]`, out));
      checkRecovery(body.recovery, `${path}.recovery`, out);
      break;
    case 'progression':
      if (body.stages.length < 2)
        out.push({
          level: 'error',
          code: 'progression.stages',
          message: 'A progression needs 2 or more stages.',
          path: `${path}.stages`,
        });
      body.stages.forEach((s, i) => checkRun(s, `${path}.stages[${i}]`, out));
      break;
    case 'mixed':
      if (body.blocks.length < 2)
        out.push({
          level: 'error',
          code: 'mixed.blocks',
          message: 'A mixed workout needs 2 or more blocks.',
          path: `${path}.blocks`,
        });
      body.blocks.forEach((b, i) => {
        checkBody(b.body, `${path}.blocks[${i}]`, out);
        if (i < body.blocks.length - 1) checkRecovery(b.after, `${path}.blocks[${i}].after`, out);
      });
      break;
  }
}

/** All rule violations. Errors block validation; warnings are shown but do not block. */
export function validateWorkout(w: Workout): Issue[] {
  const out: Issue[] = [];
  if (!w.title.trim())
    out.push({ level: 'error', code: 'title.empty', message: 'Give the workout a title.', path: 'title' });
  if (w.header.strides && !(Number.isInteger(w.header.strides.count) && w.header.strides.count >= 1))
    out.push({
      level: 'error',
      code: 'strides.count',
      message: 'Strides need a count of 1 or more.',
      path: 'header.strides',
    });
  checkBody(w.body, 'body', out);
  return out;
}

export const hasErrors = (issues: readonly Issue[]) => issues.some((i) => i.level === 'error');
