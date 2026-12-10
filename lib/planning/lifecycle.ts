// EEF-008.1 prescription versions and lifecycle (UX-001, UX-005, CTP-006).
// Draft → validated → in review → authorized → scheduled → published. Saving a draft is not
// publication. Authorized and later versions are immutable; editing one creates a new draft version.
// Authorization here is REVIEW-ONLY: the app is a static site, so roles cannot be enforced on a
// server (CTP-006). Real authorization arrives with the authenticated store in release 012.
import { hasErrors, validateWorkout, type Issue, type Workout } from './workout';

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
}

export interface HistoryEntry {
  readonly action: Action;
  readonly from: VersionState | null;
  readonly to: VersionState;
  readonly at: string;
  readonly by: string;
  readonly note?: string;
}

export interface PrescriptionVersion {
  readonly prescriptionId: string;
  readonly version: number;
  /** The version this one was revised from, if any. */
  readonly basedOn: number | null;
  readonly workout: Workout;
  readonly state: VersionState;
  readonly scheduledFor: string | null;
  readonly history: readonly HistoryEntry[];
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
  v: PrescriptionVersion,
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

/** Creates version 1 of a prescription as a draft. Drafts are never visible to athletes. */
export function createDraft(
  prescriptionId: string,
  workout: Workout,
  actor: Actor,
  at: string,
): PrescriptionVersion {
  return deepFreeze({
    prescriptionId,
    version: 1,
    basedOn: null,
    workout: clone(workout),
    state: 'draft',
    scheduledFor: null,
    history: [entry('create', null, 'draft', actor, at)],
  });
}

/** Edits are allowed only on drafts. Anything later must be revised into a new version. */
export function editDraft(
  v: PrescriptionVersion,
  workout: Workout,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'edit', actor, policy, ['draft']);
  return deepFreeze({
    ...v,
    workout: clone(workout),
    history: [...v.history, entry('edit', 'draft', 'draft', actor, at)],
  });
}

/** Runs the workout rules. Errors keep the version a draft and are returned with the failure. */
export function validate(v: PrescriptionVersion, actor: Actor, at: string, policy = REVIEW_ONLY_POLICY) {
  guard(v, 'validate', actor, policy, ['draft']);
  const issues = validateWorkout(v.workout);
  if (hasErrors(issues))
    throw new LifecycleError('validation.failed', 'The workout breaks one or more rules.', issues);
  return deepFreeze({
    ...v,
    state: 'validated' as const,
    history: [...v.history, entry('validate', 'draft', 'validated', actor, at)],
  });
}

export function submitForReview(
  v: PrescriptionVersion,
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
export function returnToDraft(
  v: PrescriptionVersion,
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

export function authorize(v: PrescriptionVersion, actor: Actor, at: string, policy = REVIEW_ONLY_POLICY) {
  guard(v, 'authorize', actor, policy, ['inReview']);
  return deepFreeze({
    ...v,
    state: 'authorized' as const,
    history: [...v.history, entry('authorize', 'inReview', 'authorized', actor, at, policy.label)],
  });
}

export function schedule(
  v: PrescriptionVersion,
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

export function publish(v: PrescriptionVersion, actor: Actor, at: string, policy = REVIEW_ONLY_POLICY) {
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
export function revise(
  v: PrescriptionVersion,
  nextVersion: number,
  actor: Actor,
  at: string,
  policy = REVIEW_ONLY_POLICY,
) {
  guard(v, 'revise', actor, policy, ['validated', 'inReview', 'authorized', 'scheduled', 'published']);
  if (nextVersion <= v.version)
    throw new LifecycleError('version.order', 'A revision needs a higher version number.');
  return deepFreeze({
    prescriptionId: v.prescriptionId,
    version: nextVersion,
    basedOn: v.version,
    workout: clone(v.workout),
    state: 'draft' as const,
    scheduledFor: null,
    history: [entry('revise', null, 'draft', actor, at, `from v${v.version}`)],
  });
}

/** Athletes and Coach Home see only published versions. */
export const isVisibleToAthletes = (v: PrescriptionVersion) => v.state === 'published';
