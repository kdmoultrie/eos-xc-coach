// EEF-008.3 daily practice (06.05 Practice Builder, VR-076).
// A practice is one chronological session for the whole team. Its primary component carries a frozen
// copy of an authorized Workout Builder workout, so every training group runs the same structure;
// group prescriptions add each group's paces and planned total distance (CTP-006: one practice,
// group-specific prescriptions). Distances are meters; paces are seconds per mile, as coaches enter them.
import type { TrainingGroup } from '../domain/types';
import { hasErrors, validateWorkout, workoutDosage, type Issue, type Workout } from './workout';

export const TRAINING_GROUPS: readonly TrainingGroup[] = [
  'Girls G1',
  'Girls G2',
  'Girls G3',
  'Girls G4',
  'Boys G1',
  'Boys G2',
  'Boys G3',
  'Boys G4',
];

export type ComponentKind =
  'warmUp' | 'plyometrics' | 'primary' | 'secondary' | 'coolDown' | 'strength' | 'recovery';

export const COMPONENT_KINDS: readonly ComponentKind[] = [
  'warmUp',
  'plyometrics',
  'primary',
  'secondary',
  'coolDown',
  'strength',
  'recovery',
];

/** Running components count toward distance; strength and recovery don't. */
export const RUNNING_KINDS: ReadonlySet<ComponentKind> = new Set([
  'warmUp',
  'primary',
  'secondary',
  'coolDown',
]);

export interface WorkoutRef {
  readonly recordId: string;
  readonly version: number;
}

export interface PracticeComponent {
  readonly id: string;
  readonly kind: ComponentKind;
  /** What the coach writes for the component, e.g. “½ mile + mobility”. */
  readonly text: string;
  /** Planned running distance for warm-up, secondary and cool-down. */
  readonly meters?: number;
  /** Strength and recovery: planned minutes (founder ruling 10 Dec 2026: coach-entered, no exercise content). */
  readonly minutes?: number;
  /** Plyometrics: planned foot contacts / events. */
  readonly events?: number;
  /** Recovery: extra minutes an athlete may add if they need more than what's prescribed. */
  readonly optionalMinutes?: number;
  /** Primary only: the authorized workout it uses, copied so later revisions never change this practice. */
  readonly workout?: { readonly ref: WorkoutRef; readonly copy: Workout };
}

export interface GroupPrescription {
  readonly group: TrainingGroup;
  readonly included: boolean;
  /** One target pace (s/mi) per pace slot of the primary workout (see paceSlots). */
  readonly paces: readonly (number | null)[];
  /** The group's planned total running distance for the practice. */
  readonly totalMeters: number | null;
  readonly note: string;
}

export interface Practice {
  readonly title: string;
  /** YYYY-MM-DD. Scheduling uses this date. */
  readonly date: string;
  readonly focus: { readonly primary: string; readonly secondary: string };
  readonly objectives: readonly string[];
  readonly components: readonly PracticeComponent[];
  readonly groups: readonly GroupPrescription[];
  readonly coachingNotes: string;
}

/** Labels for the pace slots of a workout: one rep pace for repeats, one per stage or block otherwise. */
export function paceSlots(w: Workout | undefined): string[] {
  if (!w) return [];
  const b = w.body;
  switch (b.type) {
    case 'continuous':
      return ['Run pace'];
    case 'interval':
    case 'multiSet':
    case 'broken':
      return ['Rep pace'];
    case 'progression':
      return b.stages.map((_, i) => `Stage ${i + 1}`);
    case 'mixed':
      return b.blocks.map((_, i) => `Block ${i + 1}`);
  }
}

export const primaryOf = (p: Practice) => p.components.find((c) => c.kind === 'primary');

/**
 * Distance the practice structure itself prescribes: running components plus the primary workout's
 * work and recovery distance. Null when the primary workout's distance is unknown (time-only reps).
 */
export function structureMeters(p: Practice): number | null {
  let total = 0;
  for (const c of p.components) {
    if (!RUNNING_KINDS.has(c.kind)) continue;
    if (c.kind === 'primary') {
      if (!c.workout) continue;
      const d = workoutDosage(c.workout.copy.body);
      if (d.workMeters === null) return null;
      total += d.workMeters + d.recoveryMeters;
    } else total += c.meters ?? 0;
  }
  return total;
}

export const isIsoDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(`${d}T12:00:00Z`).getTime());

const issue = (level: Issue['level'], code: string, message: string, path: string): Issue => ({
  level,
  code,
  message,
  path,
});

const TOLERANCE_M = 80; // ~0.05 mi: rounding in coach-entered miles

export function validatePractice(p: Practice): Issue[] {
  const out: Issue[] = [];
  if (!p.title.trim()) out.push(issue('error', 'title.empty', 'Give the practice a title.', 'title'));
  if (!isIsoDate(p.date)) out.push(issue('error', 'date.invalid', 'The practice needs a date.', 'date'));
  if (!p.components.length)
    out.push(issue('error', 'components.empty', 'Add at least one session component.', 'components'));
  const primaries = p.components.filter((c) => c.kind === 'primary');
  if (primaries.length > 1)
    out.push(issue('error', 'primary.multiple', 'A practice has one primary workout.', 'components'));
  p.components.forEach((c, i) => {
    const path = `components.${i}`;
    if (c.kind === 'primary') {
      if (!c.workout)
        out.push(
          issue('error', 'primary.workout', 'Choose an authorized workout for the primary session.', path),
        );
      else if (hasErrors(validateWorkout(c.workout.copy)))
        out.push(issue('error', 'primary.invalid', 'The primary workout breaks its own rules.', path));
    } else if (!c.text.trim())
      out.push(issue('error', 'component.empty', 'Describe every session component.', path));
    if (c.meters !== undefined && !(c.meters >= 0))
      out.push(issue('error', 'component.meters', 'Distances can’t be negative.', path));
    for (const k of ['minutes', 'events', 'optionalMinutes'] as const)
      if (c[k] !== undefined && !(c[k]! >= 0))
        out.push(issue('error', 'component.amount', 'Minutes and events can’t be negative.', path));
  });

  const included = p.groups.filter((g) => g.included);
  if (!included.length)
    out.push(
      issue('error', 'groups.none', 'Prescribe the practice for at least one training group.', 'groups'),
    );
  const slots = paceSlots(primaries[0]?.workout?.copy).length;
  const structure = structureMeters(p);
  p.groups.forEach((g, i) => {
    if (!g.included) return;
    const path = `groups.${i}`;
    if (slots && (g.paces.length < slots || g.paces.slice(0, slots).some((x) => x === null || !(x > 0))))
      out.push(
        issue('warning', 'group.pace', `${g.group} has no target pace for every part of the workout.`, path),
      );
    if (g.totalMeters === null)
      out.push(issue('warning', 'group.total', `${g.group} has no planned total distance.`, path));
    else if (!(g.totalMeters >= 0))
      out.push(issue('error', 'group.totalInvalid', `${g.group}’s total distance can’t be negative.`, path));
    else if (structure !== null && g.totalMeters + TOLERANCE_M < structure)
      out.push(
        issue(
          'warning',
          'group.belowStructure',
          `${g.group}’s total is less than the practice structure.`,
          path,
        ),
      );
  });
  return out;
}
