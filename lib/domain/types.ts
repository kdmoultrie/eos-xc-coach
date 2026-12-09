// Domain types for the EEF-007R fictional review records.
// Working names only (CTP-006); to be reconciled with EIP before any schema work.

/** A recorded value over its target or eligible count, e.g. 24 of 25 sessions. */
export type Ratio = readonly [recorded: number, target: number];

/** Aggregate execution metrics held per athlete in the fictional fixtures. */
export type MetricKey = 'sessions' | 'pace' | 'attendance' | 'miles' | 'strength' | 'recovery';

export type TrainingGroup =
  'Girls G1' | 'Girls G2' | 'Girls G3' | 'Girls G4' | 'Boys G1' | 'Boys G2' | 'Boys G3' | 'Boys G4';

export interface Athlete {
  readonly id: string;
  readonly name: string;
  readonly group: TrainingGroup;
  /** 5K race times in seconds, in recorded order (race ordinal, not calendar date). */
  readonly races: readonly number[];
  readonly sessions: Ratio;
  readonly pace: Ratio;
  readonly attendance: Ratio;
  readonly miles: Ratio;
  readonly strength: Ratio;
  readonly recovery: Ratio;
}

/** A metric row as shown on the profile: label plus its source ratio. */
export interface MetricRow {
  readonly key: MetricKey;
  readonly label: string;
  readonly ratio: Ratio;
}
