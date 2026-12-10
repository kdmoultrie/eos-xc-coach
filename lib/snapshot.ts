// The fictional review snapshot shown on Coach Home. Dates and sessions are illustrative fixtures,
// not observed history. Day names and countdowns are computed from the dates.

export const SNAPSHOT_DATE = '2027-07-13';
export const SNAPSHOT_SEASON = '2027 season · Week 7';

export interface ScheduleItem {
  readonly date: string;
  readonly title: string;
  readonly kind: 'training' | 'competition';
}

export const SCHEDULE: readonly ScheduleItem[] = [
  { date: '2027-07-15', title: 'Aerobic progression', kind: 'training' },
  { date: '2027-07-17', title: 'Long run', kind: 'training' },
  { date: '2027-08-28', title: 'Season opener', kind: 'competition' },
];

export const TODAYS_PRACTICE = {
  title: 'Threshold development',
  items: [
    { kind: 'warmup', text: 'Warm up ½ mile + mobility' },
    { kind: 'main', text: 'Group-specific threshold session' },
    { kind: 'strength', text: 'Strength A · 30 min' },
    { kind: 'recovery', text: 'Post-quality restoration · 12 min' },
  ],
} as const;

const parse = (d: string) => new Date(`${d}T12:00:00Z`);

export const dayLabel = (d: string) =>
  parse(d).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
export const monthDay = (d: string) =>
  parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const longDate = (d: string) =>
  parse(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Whole days from the snapshot date to the given date. */
export const daysUntil = (d: string, from = SNAPSHOT_DATE) =>
  Math.round((parse(d).getTime() - parse(from).getTime()) / 86_400_000);

export const nextCompetition = () => SCHEDULE.find((s) => s.kind === 'competition' && daysUntil(s.date) >= 0);
