// Pure calculation rules. No UI, no data access.
import type { Athlete, MetricKey, MetricRow, Ratio } from './types';

/** Recorded ÷ target × 100, rounded. A zero or negative target is unavailable (null), never 0. */
export const percent = (pair: Ratio | readonly number[]): number | null =>
  pair[1] > 0 ? Math.round((pair[0] / pair[1]) * 100) : null;

/** Seconds → m:ss. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Sums recorded and target values across athletes for one metric. */
export const total = (key: MetricKey, rows: readonly Athlete[]): Ratio =>
  rows.reduce<Ratio>((p, a) => [p[0] + a[key][0], p[1] + a[key][1]], [0, 0]);

/** Best (lowest) 5K time in seconds, or null when no race is recorded. */
export const bestTime = (a: Athlete): number | null => (a.races.length ? Math.min(...a.races) : null);

/** First recorded race minus best, in seconds, or null with no races. */
export const improvement = (a: Athlete): number | null => {
  const best = bestTime(a);
  return best === null ? null : a.races[0] - best;
};

export const METRIC_LABELS: Readonly<Record<MetricKey, string>> = {
  sessions: 'Completion',
  pace: 'Pace execution',
  attendance: 'Attendance',
  miles: 'Mileage',
  strength: 'Strength',
  recovery: 'Recovery',
};

const METRIC_ORDER: readonly MetricKey[] = [
  'sessions',
  'pace',
  'attendance',
  'miles',
  'strength',
  'recovery',
];

/** The six profile metrics in display order. */
export const metricRows = (a: Athlete): MetricRow[] =>
  METRIC_ORDER.map((key) => ({ key, label: METRIC_LABELS[key], ratio: a[key] }));

/** Demo review filter: completion below the threshold. Unavailable completion is not "below" anything. */
export const REVIEW_THRESHOLD = 85;
export const needsReview = (a: Athlete): boolean => {
  const c = percent(a.sessions);
  return c !== null && c < REVIEW_THRESHOLD;
};

/** Display text for a percentage; unavailable shows an em dash, never "null%" or "0%". */
export const formatPercent = (v: number | null): string => (v === null ? '—' : `${v}%`);
