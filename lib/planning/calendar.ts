// EEF-008.4 06.14 Programming Calendar (VR-102, VR-103; acceptance tests approved 10 Dec 2026).
// Pure functions: what each day holds in each training domain for a population, weekly totals, the
// deterministic conflict checks, the publication queue and the publication horizon.
// Sources: running comes from the week plan (miles and focus per group); strength, plyometrics and
// recovery come from the day's linked practice, or from the week plan's own day sessions when no
// practice is linked. Plans only: nothing here reads or writes recorded actuals.
import type { TrainingGroup } from '../domain/types';
import type { VersionState } from './lifecycle';
import type { ComponentKind, Practice } from './practice';
import type { Adjustment } from './programming';
import { phaseOn, type Block, type SeasonPlan } from './season';
import { addDays, METERS_PER_MILE, mondayOf, validateWeek, weekDates, type WeekPlan } from './week';

export type Domain = 'running' | 'strength' | 'plyometrics' | 'recovery';
export const DOMAINS: readonly Domain[] = ['running', 'strength', 'plyometrics', 'recovery'];

export interface DayItem {
  readonly kind: ComponentKind | 'run';
  readonly label: string;
  readonly amount: string;
}

export interface DayProgram {
  readonly date: string;
  readonly focus: string;
  readonly rest: boolean;
  readonly quality: boolean;
  readonly running: { readonly miles: number | null } | null;
  readonly strength: { readonly name: string; readonly minutes: number } | null;
  readonly plyometrics: { readonly name: string; readonly events: number } | null;
  readonly recovery: { readonly name: string; readonly minutes: number; readonly optional: number } | null;
  /** The day's sessions in practice order (warm-up first), with amounts. */
  readonly items: readonly DayItem[];
  readonly practiceId: string | null;
}

const fmtMi = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));

/** One day of a week plan for a group. */
export function dayProgram(
  week: WeekPlan,
  i: number,
  group: TrainingGroup,
  practices: ReadonlyMap<string, Practice>,
): DayProgram {
  const d = week.days[i];
  const date = weekDates(week.weekStart)[i];
  const rest = d.intensity === 'rest';
  const miles = week.mileage[group]?.[i] ?? null;
  const p = d.practiceId ? practices.get(d.practiceId) : undefined;
  let strength: DayProgram['strength'] = null;
  let plyometrics: DayProgram['plyometrics'] = null;
  let recovery: DayProgram['recovery'] = null;
  const items: DayItem[] = [];
  if (p) {
    const included = p.groups.some((g) => g.group === group && g.included);
    for (const c of p.components) {
      if (c.kind === 'strength' && c.minutes) strength = { name: c.text, minutes: c.minutes };
      if (c.kind === 'plyometrics' && c.events) plyometrics = { name: c.text, events: c.events };
      if (c.kind === 'recovery' && (c.minutes || c.optionalMinutes))
        recovery = { name: c.text, minutes: c.minutes ?? 0, optional: c.optionalMinutes ?? 0 };
      if (!included) continue;
      const amount =
        c.kind === 'primary'
          ? miles !== null
            ? `${fmtMi(miles)} mi`
            : ''
          : c.kind === 'strength' || c.kind === 'recovery'
            ? c.minutes
              ? `${c.minutes} min`
              : ''
            : c.kind === 'plyometrics'
              ? c.events
                ? `${c.events} events`
                : ''
              : c.meters
                ? `${fmtMi(Math.round((c.meters / METERS_PER_MILE) * 10) / 10)} mi`
                : '';
      items.push({ kind: c.kind, label: c.kind === 'primary' ? d.focus || c.text : c.text, amount });
    }
  } else {
    const s = d.sessions ?? {};
    if (s.strength?.minutes) strength = { name: s.strength.name, minutes: s.strength.minutes };
    if (s.plyometrics?.events) plyometrics = { name: s.plyometrics.name, events: s.plyometrics.events };
    if (s.recovery && (s.recovery.minutes || s.recovery.optionalMinutes))
      recovery = {
        name: s.recovery.name,
        minutes: s.recovery.minutes ?? 0,
        optional: s.recovery.optionalMinutes ?? 0,
      };
    if (!rest && miles) items.push({ kind: 'run', label: d.focus, amount: `${fmtMi(miles)} mi` });
    if (plyometrics)
      items.push({ kind: 'plyometrics', label: plyometrics.name, amount: `${plyometrics.events} events` });
    if (strength) items.push({ kind: 'strength', label: strength.name, amount: `${strength.minutes} min` });
    if (recovery) items.push({ kind: 'recovery', label: recovery.name, amount: `${recovery.minutes} min` });
  }
  return {
    date,
    focus: d.focus,
    rest,
    quality: d.intensity === 'quality',
    running: rest && !miles ? null : { miles },
    strength,
    plyometrics,
    recovery,
    items,
    practiceId: p ? d.practiceId : null,
  };
}

/**
 * An athlete's days: the group's days with the athlete's approved adjustment applied (008.5). The
 * group's plan is not changed; restricted days have no running.
 */
export function withAdjustment(days: readonly DayProgram[], adjustment?: Adjustment): DayProgram[] {
  if (!adjustment) return [...days];
  return days.map((d, i) => {
    const a = adjustment.days.find((x) => x.day === i);
    if (!a) return d;
    if (a.kind === 'restrict')
      return {
        ...d,
        focus: `Restricted: ${a.note}`,
        running: null,
        items: [
          { kind: 'run', label: `Restricted: ${a.note}`, amount: '' },
          ...d.items.filter((it) => it.kind !== 'primary' && it.kind !== 'run'),
        ],
      };
    return {
      ...d,
      focus: `${d.focus} (adjusted)`,
      running: { miles: a.miles },
      items: d.items.map((it) =>
        it.kind === 'primary' || it.kind === 'run'
          ? { ...it, amount: a.miles === null ? '' : `${fmtMi(a.miles)} mi` }
          : it,
      ),
    };
  });
}

export interface WeekTotals {
  readonly miles: number;
  readonly strengthMinutes: number;
  readonly strengthSessions: readonly number[];
  readonly plyoEvents: number;
  readonly plyoSessions: readonly number[];
  readonly recoveryPrescribed: number;
  readonly recoveryOptional: number;
  readonly restDays: number;
  readonly trainingDays: number;
}

export function weekTotals(days: readonly DayProgram[]): WeekTotals {
  const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 10) / 10;
  const strengthSessions = days.flatMap((d) => (d.strength ? [d.strength.minutes] : []));
  const plyoSessions = days.flatMap((d) => (d.plyometrics ? [d.plyometrics.events] : []));
  return {
    miles: sum(days.map((d) => d.running?.miles ?? 0)),
    strengthMinutes: sum(strengthSessions),
    strengthSessions,
    plyoEvents: sum(plyoSessions),
    plyoSessions,
    recoveryPrescribed: sum(days.map((d) => d.recovery?.minutes ?? 0)),
    recoveryOptional: sum(days.map((d) => d.recovery?.optional ?? 0)),
    restDays: days.filter((d) => d.rest).length,
    trainingDays: days.filter((d) => !d.rest).length,
  };
}

export interface Conflict {
  readonly code: string;
  readonly day: number | null;
  readonly message: string;
}

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The deterministic checks of the conflict center (approved test 14). */
export function weekConflicts(
  week: WeekPlan,
  group: TrainingGroup,
  practices: ReadonlyMap<string, Practice>,
  season?: SeasonPlan,
  blocks: readonly Block[] = [],
): Conflict[] {
  const out: Conflict[] = [];
  const days = week.days.map((_, i) => dayProgram(week, i, group, practices));
  for (let i = 1; i < days.length; i++)
    if (days[i].quality && days[i - 1].quality)
      out.push({
        code: 'quality.backToBack',
        day: i,
        message: `${NAMES[i - 1]} and ${NAMES[i]} are back-to-back quality days.`,
      });
  days.forEach((d, i) => {
    if (d.rest && ((d.running?.miles ?? 0) > 0 || d.strength || d.plyometrics))
      out.push({ code: 'rest.work', day: i, message: `${NAMES[i]} is a rest day but has training planned.` });
  });
  for (const issue of validateWeek(week, practices))
    if (issue.code === 'miles.reconcile' && issue.path.startsWith(`mileage.${group}.`)) {
      const day = Number(issue.path.split('.').pop());
      out.push({ code: 'miles.disagree', day, message: issue.message });
    } else if (issue.code === 'day.practiceDate' || issue.code === 'day.practiceMissing') {
      out.push({ code: issue.code, day: Number(issue.path.split('.')[1]), message: issue.message });
    }
  if (season) {
    days.forEach((d, i) => {
      if (d.rest) return;
      if (!phaseOn(season, d.date))
        out.push({ code: 'outside.phase', day: i, message: `${NAMES[i]} is outside every season phase.` });
      else if (blocks.length && !blocks.some((b) => b.start <= d.date && d.date <= b.end))
        out.push({ code: 'outside.block', day: i, message: `${NAMES[i]} is not in any training block.` });
      const meet = season.competitions.find((c) => c.date === d.date);
      if (meet && (d.quality || d.strength || d.plyometrics))
        out.push({
          code: 'competition.day',
          day: i,
          message: `${NAMES[i]} has ${meet.name} and other hard training planned.`,
        });
    });
  }
  return out;
}

export interface PublicationQueue {
  readonly draft: number;
  readonly authorized: number;
  readonly published: number;
}

const DRAFTISH: ReadonlySet<VersionState> = new Set(['draft', 'validated', 'inReview']);

/** Days of the given weeks counted by their week plan's state; days with no plan are not counted. */
export function publicationQueue(weeks: readonly { state: VersionState }[]): PublicationQueue {
  let draft = 0;
  let authorized = 0;
  let published = 0;
  for (const w of weeks) {
    if (DRAFTISH.has(w.state)) draft += 7;
    else if (w.state === 'published') published += 7;
    else authorized += 7;
  }
  return { draft, authorized, published };
}

export const DEFAULT_HORIZON_WEEKS = 2;

/** Mondays that may be published: the current week and the following ones up to the horizon. */
export function horizonWeeks(today: string, horizon = DEFAULT_HORIZON_WEEKS): string[] {
  const first = mondayOf(today);
  return Array.from({ length: Math.max(1, horizon) }, (_, i) => addDays(first, i * 7));
}

export const insideHorizon = (weekStart: string, today: string, horizon = DEFAULT_HORIZON_WEEKS) =>
  horizonWeeks(today, horizon).includes(weekStart);

/**
 * Moves a day's programme to another day of the same week (approved test 13). Everything planned on
 * the two days swaps: focus, intensity, sessions, linked practice and every group's miles.
 */
export function swapDays(week: WeekPlan, from: number, to: number): WeekPlan {
  if (from === to) return week;
  const days = [...week.days];
  [days[from], days[to]] = [days[to], days[from]];
  const mileage = Object.fromEntries(
    Object.entries(week.mileage).map(([g, m]) => {
      const x = [...m];
      [x[from], x[to]] = [x[to], x[from]];
      return [g, x];
    }),
  ) as unknown as WeekPlan['mileage'];
  return { ...week, days, mileage };
}
