// EEF-008.1 planning record versions and lifecycle (UX-001, UX-005, CTP-006). Generalized in 008.3 so
// workouts, practices and weekly plans share one set of rules.
// Draft → validated → in review → authorized → scheduled → published. Saving a draft is not
// publication. Authorized and later versions are immutable; editing one creates a new draft version.
// Authorization here is REVIEW-ONLY: the app is a static site, so roles cannot be enforced on a
// server (CTP-006). Real authorization arrives with the authenticated store in release 012.
import type { TrainingGroup } from '../domain/types';
import { validateLineup, validateMeetPrep, type Lineup, type MeetPrep } from '../competition/competition';
import { validateCourse, validateStrategy, type CourseNotes, type RaceStrategy } from '../competition/race';
import { validateRaceReport, type RaceReport } from '../competition/postrace';
import {
  validateDecision,
  validateOutcome,
  type Decision,
  type DecisionOutcome,
} from '../intelligence/decisions';
import { repository } from '../repository';
import { validatePractice, type Practice } from './practice';
import { validateAdjustment, validatePods, type Adjustment, type PodPlan } from './programming';
import { validateBlock, validateSeason, type Block, type SeasonPlan } from './season';
import { validateTemplate, type Template } from './templates';
import { validateWeek, type WeekPlan } from './week';
import { hasErrors, validateWorkout, type Issue, type Workout } from './workout';

export type RecordKind =
  | 'workout'
  | 'practice'
  | 'week'
  | 'season'
  | 'block'
  | 'pods'
  | 'adjustment'
  | 'template'
  | 'meetPrep'
  | 'lineup'
  | 'raceStrategy'
  | 'course'
  | 'decision'
  | 'outcome'
  | 'raceReport';
export interface ContentOf {
  workout: Workout;
  practice: Practice;
  week: WeekPlan;
  season: SeasonPlan;
  block: Block;
  pods: PodPlan;
  adjustment: Adjustment;
  template: Template;
  meetPrep: MeetPrep;
  lineup: Lineup;
  raceStrategy: RaceStrategy;
  course: CourseNotes;
  decision: Decision;
  outcome: DecisionOutcome;
  raceReport: RaceReport;
}

export type VersionState = 'draft' | 'validated' | 'inReview' | 'authorized' | 'scheduled' | 'published';

export const STATE_ORDER: readonly VersionState[] = [
  'draft',
  'validated',
  'inReview',
  'authorized',
  'scheduled',
  'published',
];

export type Role = 'head' | 'assistant';
export interface Actor {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
  /** Training groups an assistant coach is responsible for (008.5 role rule). */
  readonly groups?: readonly TrainingGroup[];
}

export interface HistoryEntry {
  readonly action: Action;
  readonly from: VersionState | null;
  readonly to: VersionState;
  readonly at: string;
  readonly by: string;
  readonly note?: string;
}

export interface PlanVersion<K extends RecordKind = RecordKind> {
  readonly kind: K;
  readonly recordId: string;
  readonly version: number;
  /** The version this one was revised from, if any. */
  readonly basedOn: number | null;
  readonly content: ContentOf[K];
  readonly state: VersionState;
  readonly scheduledFor: string | null;
  readonly history: readonly HistoryEntry[];
}

export type WorkoutVersion = PlanVersion<'workout'>;
export type PracticeVersion = PlanVersion<'practice'>;
export type WeekVersion = PlanVersion<'week'>;
export type SeasonVersion = PlanVersion<'season'>;
export type BlockVersion = PlanVersion<'block'>;
export type PodsVersion = PlanVersion<'pods'>;
export type AdjustmentVersion = PlanVersion<'adjustment'>;
export type TemplateVersion = PlanVersion<'template'>;
export type MeetPrepVersion = PlanVersion<'meetPrep'>;
export type LineupVersion = PlanVersion<'lineup'>;

/**
 * Default rules per kind. Screens check weeks and blocks again with the records they depend on
 * (linked practices; the season and the other blocks).
 */
export function rulesFor<K extends RecordKind>(kind: K, content: ContentOf[K]): Issue[] {
  if (kind === 'practice') return validatePractice(content as Practice);
  if (kind === 'week') return validateWeek(content as WeekPlan);
  if (kind === 'season') return validateSeason(content as SeasonPlan);
  if (kind === 'block') return validateBlock(content as Block);
  if (kind === 'pods') return validatePods(content as PodPlan);
  if (kind === 'adjustment') return validateAdjustment(content as Adjustment);
  if (kind === 'template') return validateTemplate(content as Template, rulesFor);
  if (kind === 'meetPrep') return validateMeetPrep(content as MeetPrep);
  if (kind === 'lineup') return validateLineup(content as Lineup, repository.list());
  if (kind === 'raceStrategy') return validateStrategy(content as RaceStrategy);
  if (kind === 'course') return validateCourse(content as CourseNotes);
  if (kind === 'decision') return validateDecision(content as Decision);
  if (kind === 'outcome') return validateOutcome(content as DecisionOutcome);
  if (kind === 'raceReport') return validateRaceReport(content as RaceReport);
  return validateWorkout(content as Workout);
}

export type Action =
  'create' | 'edit' | 'validate' | 'submit' | 'return' | 'authorize' | 'schedule' | 'publish' | 'revise';

/** Who may take each action. Provisional (review-only) until Package 06 role rules are supplied. */
export interface AuthorizationPolicy {
  readonly label: string;
  allows(action: Action, actor: Actor): boolean;
}

export const REVIEW_ONLY_POLICY: AuthorizationPolicy = {
  label: 'Review only: roles are not enforced on a server',
  // Provisional: head coach authority for authorize and publish (CTP-004 states head coach authority
  // with assistant scope; exact planning rules are a listed gap).
  allows: (action, actor) => (action === 'authorize' || action === 'publish' ? actor.role === 'head' : true),
};

export class LifecycleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly issues: readonly Issue[] = [],
  ) {
    super(message);
    this.name = 'LifecycleError';
  }
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

function clone<T>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T;
}

function entry(
  action: Action,
  from: VersionState | null,
  to: VersionState,
  actor: Actor,
  at: string,
  note?: string,
) {
  return { action, from, to, at, by: actor.id, ...(note ? { note } : {}) };
}

function guard(
  v: PlanVersion,
  action: Action,
  actor: Actor,
  policy: AuthorizationPolicy,
  from: VersionState[],
) {
  if (!from.includes(v.state))
    throw new LifecycleError('transition.invalid', `Cannot ${action} a version that is ${v.state}.`);
  if (!policy.allows(action, actor))
    throw new LifecycleError('role.denied', `${actor.name} (${actor.role}) may not ${action}.`);
}

/** Creates version 1 of a record as a draft. Drafts are never visible to athletes. */
export function createDraft(recordId: string, workout: Workout, actor: Actor, at: string): WorkoutVersion;
export function createDraft<K extends RecordKind>(
  recordId: string,
  content: ContentOf[K],
  actor: Actor,
  at: string,
  kind: K,
): PlanVersion<K>;
export function createDraft(
  recordId: string,
  content: ContentOf[RecordKind],
  actor: Actor,
  at: string,
  kind: RecordKind = 'workout',
): PlanVersion {
  return deepFreeze({
    kind,
    recordId,
    version: 1,
    basedOn: null,
    content: clone(content),
    state: 'draft',
    scheduledFor: null,
    history: [entry('create', null, 'draft', actor, at)],
  });
}

/** Edits are allowed only on drafts. Anything later must be revised into a new version. */
export function editDraft<K extends RecordKind>(
  v: PlanVersion<K>,
  content: ContentOf[K],
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
): PlanVersion<K> {
  guard(v, 'edit', actor, policy, ['draft']);
  return deepFreeze({
    ...v,
    content: clone(content),
    history: [...v.history, entry('edit', 'draft', 'draft', actor, at)],
  });
}

/**
 * Runs the record's rules (or the issues the caller already computed with more context, such as a
 * week's linked practices). Errors keep the version a draft and are returned with the failure.
 */
export function validate<K extends RecordKind>(
  v: PlanVersion<K>,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
  issues: readonly Issue[] = rulesFor(v.kind, v.content),
): PlanVersion<K> {
  guard(v, 'validate', actor, policy, ['draft']);
  if (hasErrors(issues))
    throw new LifecycleError('validation.failed', `The ${v.kind} breaks one or more rules.`, issues);
  return deepFreeze({
    ...v,
    state: 'validated' as const,
    history: [...v.history, entry('validate', 'draft', 'validated', actor, at)],
  });
}

export function submitForReview<K extends RecordKind>(
  v: PlanVersion<K>,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'submit', actor, policy, ['validated']);
  return deepFreeze({
    ...v,
    state: 'inReview' as const,
    history: [...v.history, entry('submit', 'validated', 'inReview', actor, at)],
  });
}

/** A reviewer can send a version back to draft with a note. */
export function returnToDraft<K extends RecordKind>(
  v: PlanVersion<K>,
  actor: Actor,
  at: string,
  note: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'return', actor, policy, ['validated', 'inReview']);
  return deepFreeze({
    ...v,
    state: 'draft' as const,
    history: [...v.history, entry('return', v.state, 'draft', actor, at, note)],
  });
}

export function authorize<K extends RecordKind>(
  v: PlanVersion<K>,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'authorize', actor, policy, ['inReview']);
  return deepFreeze({
    ...v,
    state: 'authorized' as const,
    history: [...v.history, entry('authorize', 'inReview', 'authorized', actor, at, policy.label)],
  });
}

export function schedule<K extends RecordKind>(
  v: PlanVersion<K>,
  date: string,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'schedule', actor, policy, ['authorized', 'scheduled']);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new LifecycleError('schedule.date', 'Schedule needs a date (YYYY-MM-DD).');
  return deepFreeze({
    ...v,
    state: 'scheduled' as const,
    scheduledFor: date,
    history: [...v.history, entry('schedule', v.state, 'scheduled', actor, at, date)],
  });
}

export function publish<K extends RecordKind>(
  v: PlanVersion<K>,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'publish', actor, policy, ['scheduled']);
  return deepFreeze({
    ...v,
    state: 'published' as const,
    history: [...v.history, entry('publish', 'scheduled', 'published', actor, at)],
  });
}

/**
 * Starts a new draft from any version past draft. The source version is left exactly as it was;
 * the new draft carries the next version number and records what it was based on.
 */
export function revise<K extends RecordKind>(
  v: PlanVersion<K>,
  nextVersion: number,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
): PlanVersion<K> {
  guard(v, 'revise', actor, policy, ['validated', 'inReview', 'authorized', 'scheduled', 'published']);
  if (nextVersion <= v.version)
    throw new LifecycleError('version.order', 'A revision needs a higher version number.');
  return deepFreeze({
    kind: v.kind,
    recordId: v.recordId,
    version: nextVersion,
    basedOn: v.version,
    content: clone(v.content),
    state: 'draft' as const,
    scheduledFor: null,
    history: [entry('revise', null, 'draft', actor, at, `from v${v.version}`)],
  });
}

/** Athletes and Coach Home see only published versions. */
export const isVisibleToAthletes = (v: PlanVersion) => v.state === 'published';
