// EEF-008.3 weekly plan (06.04 Weekly Planner, VR-080).
// One plan per training week (Monday to Sunday) for the whole team: each day's focus and intensity,
// an optional link to that day's practice, and each training group's planned miles. Weekly mileage
// is planned in miles, as coaches plan it; practices keep meters and are converted when compared.
import type { TrainingGroup } from '../domain/types';
import { isIsoDate, TRAINING_GROUPS, type Practice } from './practice';
import type { Issue } from './workout';

export type Intensity = 'easy' | 'quality' | 'endurance' | 'recovery' | 'rest';
export const INTENSITIES: readonly Intensity[] = ['easy', 'quality', 'endurance', 'recovery', 'rest'];

/** A strength, plyometric or recovery session planned on a day without a practice (coach-entered). */
export interface DaySession {
  readonly name: string;
  readonly minutes?: number;
  readonly events?: number;
  readonly optionalMinutes?: number;
}
export interface DaySessions {
  readonly strength?: DaySession;
  readonly plyometrics?: DaySession;
  readonly recovery?: DaySession;
}

export interface WeekDay {
  readonly focus: string;
  readonly intensity: Intensity;
  /** Strength work is planned this day. */
  readonly strength: boolean;
  /** Supplemental notes, e.g. “Strides · mobility”. */
  readonly supplemental: string;
  /** Practice record planned for this day, if any. */
  readonly practiceId: string | null;
  /** Sessions for days without a practice; a linked practice's components take their place. */
  readonly sessions?: DaySessions;
}

export interface WeekPlan {
  readonly title: string;
  /** Monday, YYYY-MM-DD. */
  readonly weekStart: string;
  readonly objectives: { readonly primary: string; readonly secondary: string; readonly maintenance: string };
  /** Monday to Sunday. */
  readonly days: readonly WeekDay[];
  /** Planned miles per group, Monday to Sunday. Null = not planned yet. */
  readonly mileage: Readonly<Record<TrainingGroup, readonly (number | null)[]>>;
}

export const METERS_PER_MILE = 1609.344;

const parse = (d: string) => new Date(`${d}T12:00:00Z`);
export const isMonday = (d: string) => isIsoDate(d) && parse(d).getUTCDay() === 1;
export function addDays(d: string, n: number) {
  const t = parse(d);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const weekDates = (weekStart: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
/** The Monday of the week containing a date. */
export function mondayOf(d: string) {
  const day = parse(d).getUTCDay(); // 0 Sunday
  return addDays(d, day === 0 ? -6 : 1 - day);
}

export interface WeekSummary {
  readonly totalMiles: number;
  readonly qualitySessions: number;
  readonly strengthSessions: number;
  readonly runningDays: number;
  /** The endurance day with the most miles for this group, if any. */
  readonly longRun: { readonly day: number; readonly miles: number } | null;
  /** Long run as a share of the week's miles, 0–1; null when there is no long run or no miles. */
  readonly longRunShare: number | null;
}

export function weekSummary(w: WeekPlan, group: TrainingGroup): WeekSummary {
  const miles = w.mileage[group] ?? [];
  const totalMiles = Math.round(miles.reduce<number>((s, m) => s + (m ?? 0), 0) * 10) / 10;
  let longRun: WeekSummary['longRun'] = null;
  w.days.forEach((d, i) => {
    const m = miles[i] ?? 0;
    if (d.intensity === 'endurance' && m > 0 && (!longRun || m > longRun.miles))
      longRun = { day: i, miles: m };
  });
  const lr = longRun as WeekSummary['longRun'];
  return {
    totalMiles,
    qualitySessions: w.days.filter((d) => d.intensity === 'quality').length,
    strengthSessions: w.days.filter((d) => d.strength).length,
    runningDays: miles.filter((m) => (m ?? 0) > 0).length,
    longRun: lr,
    longRunShare: lr && totalMiles > 0 ? lr.miles / totalMiles : null,
  };
}

const issue = (level: Issue['level'], code: string, message: string, path: string): Issue => ({
  level,
  code,
  message,
  path,
});
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TOLERANCE_MI = 0.05;

/**
 * Week rules. Pass the practices the week links to so day mileage can be reconciled with each
 * group's practice total; without them, linked-practice checks are skipped.
 */
export function validateWeek(w: WeekPlan, practices?: ReadonlyMap<string, Practice>): Issue[] {
  const out: Issue[] = [];
  if (!w.title.trim()) out.push(issue('error', 'title.empty', 'Give the week a title.', 'title'));
  if (!isMonday(w.weekStart))
    out.push(issue('error', 'week.start', 'A training week starts on a Monday.', 'weekStart'));
  if (w.days.length !== 7) {
    out.push(issue('error', 'week.days', 'A week has seven days.', 'days'));
    return out;
  }
  const dates = isIsoDate(w.weekStart) ? weekDates(w.weekStart) : [];
  w.days.forEach((d, i) => {
    const path = `days.${i}`;
    const name = DAY_NAMES[i];
    if (d.intensity !== 'rest' && !d.focus.trim())
      out.push(issue('error', 'day.focus', `${name} needs a session focus.`, path));
    for (const [k, x] of Object.entries(d.sessions ?? {}))
      for (const v of [x?.minutes, x?.events, x?.optionalMinutes])
        if (v !== undefined && !(v >= 0))
          out.push(issue('error', 'session.amount', `${name} ${k}: amounts can’t be negative.`, path));
    if (d.intensity === 'quality' && !d.practiceId)
      out.push(issue('warning', 'day.practice', `${name} is a quality day with no practice planned.`, path));
    for (const g of TRAINING_GROUPS) {
      const m = w.mileage[g]?.[i];
      if (m !== null && m !== undefined && !(m >= 0))
        out.push(
          issue('error', 'miles.invalid', `${g} ${name}: miles can’t be negative.`, `mileage.${g}.${i}`),
        );
      else if (d.intensity === 'rest' && (m ?? 0) > 0)
        out.push(
          issue(
            'warning',
            'rest.miles',
            `${g} has miles planned on ${name}, a rest day.`,
            `mileage.${g}.${i}`,
          ),
        );
      else if (d.intensity !== 'rest' && (m === null || m === undefined))
        out.push(
          issue('warning', 'miles.missing', `${g} has no miles planned for ${name}.`, `mileage.${g}.${i}`),
        );
    }
    if (d.practiceId && practices) {
      const p = practices.get(d.practiceId);
      if (!p) out.push(issue('error', 'day.practiceMissing', `${name}’s practice no longer exists.`, path));
      else {
        if (dates[i] && p.date !== dates[i])
          out.push(issue('error', 'day.practiceDate', `${name}’s practice is dated ${p.date}.`, path));
        for (const gp of p.groups) {
          if (!gp.included || gp.totalMeters === null) continue;
          const planned = w.mileage[gp.group]?.[i];
          const practiceMiles = gp.totalMeters / METERS_PER_MILE;
          if (planned !== null && planned !== undefined && Math.abs(planned - practiceMiles) > TOLERANCE_MI)
            out.push(
              issue(
                'warning',
                'miles.reconcile',
                `${gp.group} ${name}: ${planned} mi planned, the practice prescribes ${practiceMiles.toFixed(1)} mi.`,
                `mileage.${gp.group}.${i}`,
              ),
            );
        }
      }
    }
  });
  return out;
}
