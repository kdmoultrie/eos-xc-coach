// 011-C.2 Race Intelligence & Strategy (UX-008.05–.10, UX-008-B). Everything here is arithmetic on
// recorded data or on what the coach enters. Projections, opponent data and course measurements come
// from the Intelligence platform later; until then they are shown as "Not loaded", never invented.
import type { Athlete } from '../domain/types';
import type { Issue } from '../planning/workout';
import type { Division } from './competition';

const issue = (level: Issue['level'], code: string, message: string, path = ''): Issue => ({
  level,
  code,
  message,
  path,
});

export const RACE_METERS = 5000;
export const KM = 5;
const MILE = 1609.344;

// ---------- Race history (Race Performance Intelligence) ----------

export interface RaceHistory {
  readonly races: readonly number[];
  readonly best: number | null;
  readonly first: number | null;
  readonly latest: number | null;
  /** First recorded race minus best (positive = faster since), null with fewer than two races. */
  readonly improvement: number | null;
}

export function raceHistory(a: Athlete): RaceHistory {
  const r = a.races;
  return {
    races: r,
    best: r.length ? Math.min(...r) : null,
    first: r.length ? r[0] : null,
    latest: r.length ? r[r.length - 1] : null,
    improvement: r.length > 1 ? r[0] - Math.min(...r) : null,
  };
}

// ---------- Race strategy ----------

export type PacingProfile = 'even' | 'progressive' | 'controlledStart';
export const PROFILE_LABEL: Readonly<Record<PacingProfile, string>> = {
  even: 'Even pace',
  progressive: 'Progressive',
  controlledStart: 'Controlled start',
};
/** Offsets per kilometer in steps; each sums to zero so the total stays the target. */
const OFFSETS: Readonly<Record<PacingProfile, readonly number[]>> = {
  even: [0, 0, 0, 0, 0],
  progressive: [2, 1, 0, -1, -2],
  controlledStart: [2, 0, 0, -1, -1],
};
export const DEFAULT_CUES = [
  'Establish position',
  'Settle into rhythm',
  'Maintain focus',
  'Compete through fatigue',
  'Finish competitively',
];

export type ObjectiveKind = 'time' | 'execution';

export interface RaceStrategy {
  readonly competitionId: string;
  readonly competitionName: string;
  readonly athleteId: string;
  readonly athleteName: string;
  readonly division: Division;
  /** 'execution' races have no finishing time (UX-008.06: developmental races). */
  readonly objective: ObjectiveKind;
  readonly targetSeconds: number | null;
  readonly profile: PacingProfile;
  /** Seconds per kilometer; null for execution objectives. */
  readonly splits: readonly (number | null)[];
  readonly cues: readonly string[];
  readonly instructions: string;
}

export const strategyId = (competitionId: string, athleteId: string) => `rs-${competitionId}-${athleteId}`;

/** Whole-second kilometer splits for a target and profile; the last kilometer absorbs rounding. */
export function pacingSplits(targetSeconds: number, profile: PacingProfile): number[] {
  const avg = targetSeconds / KM;
  const step = Math.max(1, Math.round(avg * 0.0172));
  const out = OFFSETS[profile].map((o) => Math.round(avg) + o * step);
  out[KM - 1] += targetSeconds - out.reduce((a, b) => a + b, 0);
  return out;
}

export function newStrategy(
  c: { id: string; name: string },
  a: Athlete,
  division: Division,
  targetSeconds: number | null,
): RaceStrategy {
  const target = targetSeconds ?? null;
  return {
    competitionId: c.id,
    competitionName: c.name,
    athleteId: a.id,
    athleteName: a.name,
    division,
    objective: target === null ? 'execution' : 'time',
    targetSeconds: target,
    profile: 'even',
    splits: target === null ? Array(KM).fill(null) : pacingSplits(target, 'even'),
    cues: DEFAULT_CUES,
    instructions: '',
  };
}

export function withTarget(s: RaceStrategy, target: number | null, profile = s.profile): RaceStrategy {
  if (target === null)
    return { ...s, objective: 'execution', targetSeconds: null, profile, splits: Array(KM).fill(null) };
  return { ...s, objective: 'time', targetSeconds: target, profile, splits: pacingSplits(target, profile) };
}

export function withSplit(s: RaceStrategy, km: number, seconds: number | null): RaceStrategy {
  const splits = s.splits.map((x, i) => (i === km ? seconds : x));
  const total = splits.every((x) => x !== null) ? (splits as number[]).reduce((a, b) => a + b, 0) : null;
  return { ...s, splits, targetSeconds: s.objective === 'time' ? total : null };
}

/** Running elapsed time per kilometer; null from the first missing split on. */
export function elapsed(splits: readonly (number | null)[]): (number | null)[] {
  const out: (number | null)[] = [];
  let t: number | null = 0;
  for (const x of splits) {
    t = t === null || x === null ? null : t + x;
    out.push(t);
  }
  return out;
}

export const perMile = (secPerKm: number) => Math.round((secPerKm * MILE) / 1000);

/** Target compared with the recorded best: negative = faster than best. */
export function versusBest(s: RaceStrategy, best: number | null): number | null {
  return s.targetSeconds === null || best === null ? null : s.targetSeconds - best;
}

export function validateStrategy(s: RaceStrategy): Issue[] {
  const out: Issue[] = [];
  if (!s.competitionId || !s.athleteId)
    out.push(issue('error', 'strategy.subject', 'Choose a competition and athlete.'));
  if (s.splits.length !== KM || s.cues.length !== KM)
    out.push(issue('error', 'strategy.shape', `A 5K plan has ${KM} kilometers.`, 'splits'));
  if (s.objective === 'time') {
    if (s.targetSeconds === null || !Number.isFinite(s.targetSeconds))
      out.push(
        issue(
          'error',
          'strategy.target',
          'Enter a target time, or choose an execution objective.',
          'targetSeconds',
        ),
      );
    s.splits.forEach((x, i) => {
      if (x === null || !Number.isInteger(x) || x < 120 || x > 600)
        out.push(
          issue(
            'error',
            'strategy.split',
            `Kilometer ${i + 1} needs a split between 2:00 and 10:00.`,
            `splits.${i}`,
          ),
        );
    });
  }
  if (s.objective === 'execution' && !s.instructions.trim() && s.cues.every((c) => !c.trim()))
    out.push(
      issue(
        'error',
        'strategy.execution',
        'An execution objective needs cues or instructions.',
        'instructions',
      ),
    );
  if (!s.instructions.trim())
    out.push(issue('warning', 'strategy.instructions', 'No coaching instructions yet.', 'instructions'));
  return out;
}

// ---------- Course ----------

export type Surface = 'grass' | 'trail' | 'mixed' | 'paved' | 'unknown';
export const SURFACE_LABEL: Readonly<Record<Surface, string>> = {
  grass: 'Grass',
  trail: 'Trail',
  mixed: 'Mixed',
  paved: 'Paved',
  unknown: 'Not recorded',
};

export interface CourseSegment {
  readonly id: string;
  readonly name: string;
  readonly fromKm: number;
  readonly toKm: number;
  readonly note: string;
}

export interface CourseNotes {
  readonly competitionId: string;
  readonly competitionName: string;
  readonly venue: string;
  readonly surface: Surface;
  readonly segments: readonly CourseSegment[];
  readonly observations: string;
}

export const courseId = (competitionId: string) => `co-${competitionId}`;

export function newCourse(c: { id: string; name: string }): CourseNotes {
  return {
    competitionId: c.id,
    competitionName: c.name,
    venue: '',
    surface: 'unknown',
    segments: [],
    observations: '',
  };
}

export function validateCourse(c: CourseNotes): Issue[] {
  const out: Issue[] = [];
  c.segments.forEach((s, i) => {
    if (!s.name.trim())
      out.push(issue('error', 'course.segmentName', `Segment ${i + 1} needs a name.`, `segments.${i}`));
    if (!(s.fromKm >= 0 && s.toKm <= KM && s.fromKm < s.toKm))
      out.push(
        issue(
          'error',
          'course.segmentRange',
          `Segment ${i + 1} must run forward within 0–${KM} km.`,
          `segments.${i}`,
        ),
      );
  });
  return out;
}

// ---------- Team benchmarks (own team only; opponent data is not loaded) ----------

export interface PackSummary {
  readonly runners: readonly { id: string; name: string; best: number }[];
  readonly average: number | null;
  readonly fifth: number | null;
  /** First-to-fifth spread in seconds. */
  readonly spread: number | null;
  readonly source: 'lineup' | 'fastest';
}

/** Top five by recorded best among the given athletes (varsity lineup when the coach has one). */
export function packSummary(athletes: readonly Athlete[], source: PackSummary['source']): PackSummary {
  const runners = athletes
    .map((a) => ({ id: a.id, name: a.name, best: raceHistory(a).best }))
    .filter((r): r is { id: string; name: string; best: number } => r.best !== null)
    .sort((a, b) => a.best - b.best)
    .slice(0, 7);
  const five = runners.slice(0, 5);
  return {
    runners,
    average: five.length === 5 ? Math.round(five.reduce((n, r) => n + r.best, 0) / 5) : null,
    fifth: five.length === 5 ? five[4].best : null,
    spread: five.length === 5 ? five[4].best - five[0].best : null,
    source,
  };
}

// ---------- Team scoring (simplified five-runner arithmetic) ----------

/** Sum of five scoring places; null until all five are entered as positive whole numbers. */
export function teamScore(places: readonly (number | null)[]): number | null {
  const five = places.slice(0, 5);
  if (five.length < 5 || five.some((p) => p === null || !Number.isInteger(p) || p < 1)) return null;
  return (five as number[]).reduce((a, b) => a + b, 0);
}

export function duplicatePlaces(places: readonly (number | null)[]): number[] {
  const seen = new Set<number>();
  const dup = new Set<number>();
  for (const p of places) if (p !== null) (seen.has(p) ? dup : seen).add(p);
  return [...dup];
}
