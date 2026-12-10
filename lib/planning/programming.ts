// EEF-008.5 06.07 Athlete & Group Programming (VR-081, VR-083).
// Pace pods group athletes inside a training group; an adjustment changes one athlete's week without
// touching the group's plan (overrides never change the original). Who may adjust (founder ruling,
// 10 Dec 2026): the head coach for any group, an assistant coach for their own groups.
import type { TrainingGroup } from '../domain/types';
import type { Actor, AuthorizationPolicy } from './lifecycle';
import { TRAINING_GROUPS } from './practice';
import type { WeekPlan } from './week';
import type { Issue } from './workout';

export interface Pod {
  readonly id: string;
  readonly name: string;
  /** Coach-entered target text, e.g. “< 19:00”. */
  readonly fiveKTarget: string;
  readonly thresholdPace: string;
}

export interface PodPlan {
  readonly title: string;
  readonly pods: Readonly<Record<TrainingGroup, readonly Pod[]>>;
  /** athleteId → pod id within the athlete's group. */
  readonly assignments: Readonly<Record<string, string>>;
}

export type AdjustmentKind = 'modify' | 'restrict';
export interface DayAdjustment {
  /** 0 = Monday. */
  readonly day: number;
  readonly kind: AdjustmentKind;
  /** Modify: the athlete's miles for the day. Restrict: null (no running). */
  readonly miles: number | null;
  readonly note: string;
}

export interface Adjustment {
  readonly athleteId: string;
  readonly group: TrainingGroup;
  /** The week plan this adjusts (record id) and its Monday. */
  readonly weekId: string;
  readonly weekStart: string;
  readonly reason: string;
  readonly days: readonly DayAdjustment[];
}

/** The ruling as a lifecycle policy for one group's adjustments. */
export function adjustmentPolicy(group: TrainingGroup): AuthorizationPolicy {
  return {
    label: 'Review only: head coach for any group, assistant coaches for their own groups',
    allows: (_action, actor: Actor) => actor.role === 'head' || (actor.groups ?? []).includes(group),
  };
}

export type DayStatus = 'aligned' | 'modified' | 'restricted';
export interface EffectiveDay {
  readonly day: number;
  readonly planned: number | null;
  readonly effective: number | null;
  readonly status: DayStatus;
  readonly note: string;
}

/** An athlete's week: the group plan with the athlete's approved adjustment applied. */
export function effectiveWeek(week: WeekPlan, group: TrainingGroup, adjustment?: Adjustment): EffectiveDay[] {
  return week.days.map((_, i) => {
    const planned = week.mileage[group]?.[i] ?? null;
    const a = adjustment?.days.find((d) => d.day === i);
    if (!a) return { day: i, planned, effective: planned, status: 'aligned' as const, note: '' };
    return a.kind === 'restrict'
      ? { day: i, planned, effective: null, status: 'restricted' as const, note: a.note }
      : { day: i, planned, effective: a.miles, status: 'modified' as const, note: a.note };
  });
}

export interface Alignment {
  readonly aligned: number;
  readonly modified: number;
  readonly restricted: number;
  readonly athleteDays: number;
}

/** Share of athlete-days in a group that follow the group plan, are modified, or are restricted. */
export function groupAlignment(
  week: WeekPlan,
  group: TrainingGroup,
  athleteIds: readonly string[],
  adjustments: ReadonlyMap<string, Adjustment>,
): Alignment {
  let aligned = 0;
  let modified = 0;
  let restricted = 0;
  for (const id of athleteIds)
    for (const d of effectiveWeek(week, group, adjustments.get(id)))
      if (d.status === 'aligned') aligned++;
      else if (d.status === 'modified') modified++;
      else restricted++;
  const n = aligned + modified + restricted;
  return {
    aligned: n ? aligned / n : 1,
    modified: n ? modified / n : 0,
    restricted: n ? restricted / n : 0,
    athleteDays: n,
  };
}

const issue = (level: Issue['level'], code: string, message: string, path: string): Issue => ({
  level,
  code,
  message,
  path,
});

/** Adjustment rules. Pass the week it adjusts and the athlete's group to check they agree. */
export function validateAdjustment(a: Adjustment, week?: WeekPlan, athleteGroup?: TrainingGroup): Issue[] {
  const out: Issue[] = [];
  if (!a.reason.trim())
    out.push(issue('error', 'title.empty', 'Give a reason for the adjustment.', 'reason'));
  if (!a.days.length) out.push(issue('error', 'adjustment.empty', 'Adjust at least one day.', 'days'));
  if (athleteGroup && athleteGroup !== a.group)
    out.push(
      issue('error', 'adjustment.group', `The athlete trains in ${athleteGroup}, not ${a.group}.`, 'group'),
    );
  if (week && week.weekStart !== a.weekStart)
    out.push(issue('error', 'adjustment.week', 'The adjustment is for a different week.', 'weekStart'));
  const seen = new Set<number>();
  a.days.forEach((d, i) => {
    const path = `days.${i}`;
    if (!(Number.isInteger(d.day) && d.day >= 0 && d.day <= 6))
      out.push(issue('error', 'adjustment.day', 'Days run Monday (0) to Sunday (6).', path));
    if (seen.has(d.day))
      out.push(issue('error', 'adjustment.duplicate', 'Each day can be adjusted once.', path));
    seen.add(d.day);
    if (d.kind === 'modify' && (d.miles === null || !(d.miles >= 0)))
      out.push(issue('error', 'adjustment.miles', 'A modified day needs the athlete’s miles.', path));
    if (d.kind === 'restrict' && !d.note.trim())
      out.push(
        issue('error', 'adjustment.note', 'Say what the athlete does instead on a restricted day.', path),
      );
    if (week && week.days[d.day]?.intensity === 'rest' && d.kind === 'modify' && (d.miles ?? 0) > 0)
      out.push(issue('warning', 'adjustment.rest', 'Miles are added on the group’s rest day.', path));
    if (week && d.kind === 'modify' && d.miles === (week.mileage[a.group]?.[d.day] ?? null))
      out.push(issue('warning', 'adjustment.same', 'A modified day matches the group plan.', path));
  });
  return out;
}

/** Pod rules. Pass each athlete's group to check assignments. */
export function validatePods(p: PodPlan, athleteGroups?: ReadonlyMap<string, TrainingGroup>): Issue[] {
  const out: Issue[] = [];
  if (!p.title.trim()) out.push(issue('error', 'title.empty', 'Give the pod plan a title.', 'title'));
  for (const g of TRAINING_GROUPS) {
    const ids = new Set<string>();
    (p.pods[g] ?? []).forEach((pod, i) => {
      const path = `pods.${g}.${i}`;
      if (!pod.id.trim() || !pod.name.trim())
        out.push(issue('error', 'pod.name', `${g}: every pod needs a letter and a name.`, path));
      if (ids.has(pod.id))
        out.push(issue('error', 'pod.duplicate', `${g}: pod ${pod.id} appears twice.`, path));
      ids.add(pod.id);
    });
  }
  for (const [athleteId, podId] of Object.entries(p.assignments)) {
    const g = athleteGroups?.get(athleteId);
    if (athleteGroups && !g)
      out.push(issue('error', 'pod.athlete', 'An assigned athlete is not on the roster.', athleteId));
    else if (g && !(p.pods[g] ?? []).some((x) => x.id === podId))
      out.push(
        issue(
          'error',
          'pod.assignment',
          `An athlete in ${g} is assigned to a pod that ${g} doesn’t have.`,
          athleteId,
        ),
      );
  }
  if (athleteGroups) {
    const missing = new Set<TrainingGroup>();
    for (const [id, g] of athleteGroups) if (!p.assignments[id] && (p.pods[g] ?? []).length) missing.add(g);
    for (const g of missing)
      out.push(issue('warning', 'pod.unassigned', `${g} has athletes without a pod.`, `pods.${g}`));
  }
  return out;
}
