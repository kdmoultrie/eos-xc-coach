// EEF-009.1 planned efforts. A workout body is flattened into the ordered list of efforts an athlete
// runs (each repetition, part or stage), each with the recovery that follows it. Live Practice records
// one result per effort; live adjustments replace the not-yet-run efforts (UX-006.08, CTP-006).
import type { Recovery, WorkoutBody } from '../planning/workout';

export interface PlannedEffort {
  /** Label shown to the coach, e.g. “Rep 3”, “Set 2 · Rep 1”, “Stage 2”. */
  readonly label: string;
  readonly meters?: number;
  /** Target seconds for the effort, when the prescription gives one. */
  readonly seconds?: number;
  /** Pace target in seconds per km, for continuous runs and stages. */
  readonly pace?: number;
  /** Recovery after this effort; the last effort of a workout has none. */
  readonly recoveryAfter: Recovery;
}

const NONE: Recovery = { kind: 'none' };

function flatten(b: Exclude<WorkoutBody, { type: 'mixed' }>, prefix = ''): PlannedEffort[] {
  switch (b.type) {
    case 'continuous':
      return [
        {
          label: `${prefix}Run`,
          meters: b.run.meters,
          seconds: b.run.seconds,
          pace: b.run.pace,
          recoveryAfter: NONE,
        },
      ];
    case 'interval':
      return Array.from({ length: b.reps }, (_, i) => ({
        label: `${prefix}Rep ${i + 1}`,
        meters: b.rep.meters,
        seconds: b.rep.seconds,
        recoveryAfter: i < b.reps - 1 ? b.recovery : NONE,
      }));
    case 'multiSet': {
      const out: PlannedEffort[] = [];
      for (let s = 0; s < b.sets; s++)
        for (let r = 0; r < b.reps; r++)
          out.push({
            label: `${prefix}Set ${s + 1} · Rep ${r + 1}`,
            meters: b.rep.meters,
            seconds: b.rep.seconds,
            recoveryAfter: r < b.reps - 1 ? b.recovery : s < b.sets - 1 ? b.setRecovery : NONE,
          });
      return out;
    }
    case 'broken':
      return b.parts.map((p, i) => ({
        label: `${prefix}Part ${i + 1}`,
        meters: p.meters,
        seconds: p.seconds,
        recoveryAfter: i < b.parts.length - 1 ? b.recovery : NONE,
      }));
    case 'progression':
      return b.stages.map((s, i) => ({
        label: `${prefix}Stage ${i + 1}`,
        meters: s.meters,
        seconds: s.seconds,
        pace: s.pace,
        recoveryAfter: NONE,
      }));
  }
}

/** Every effort of a workout, in order. */
export function plannedEfforts(body: WorkoutBody): PlannedEffort[] {
  if (body.type !== 'mixed') return flatten(body);
  const out: PlannedEffort[] = [];
  body.blocks.forEach((blk, i) => {
    const part = flatten(blk.body, `Block ${i + 1} · `);
    if (part.length && i < body.blocks.length - 1)
      part[part.length - 1] = { ...part[part.length - 1], recoveryAfter: blk.after };
    out.push(...part);
  });
  return out;
}

/** Known recovery seconds, or null when unknown (a distance recovery with no time). */
export const recoverySeconds = (r: Recovery): number | null =>
  r.kind === 'none' ? 0 : r.kind === 'time' ? r.seconds : (r.seconds ?? null);

export interface EffortTotals {
  readonly efforts: number;
  readonly meters: number | null;
  readonly workSeconds: number | null;
  readonly recoverySeconds: number | null;
}

/** Totals of a list of efforts; unknown stays unknown (CTP-006). */
export function effortTotals(list: readonly PlannedEffort[]): EffortTotals {
  let meters: number | null = 0;
  let work: number | null = 0;
  let rec: number | null = 0;
  for (const e of list) {
    meters = meters === null || e.meters === undefined ? null : meters + e.meters;
    work = work === null || e.seconds === undefined ? null : work + e.seconds;
    const r = recoverySeconds(e.recoveryAfter);
    rec = rec === null || r === null ? null : rec + r;
  }
  return { efforts: list.length, meters, workSeconds: work, recoverySeconds: rec };
}
