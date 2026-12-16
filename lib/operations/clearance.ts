// 011-O.2 Physicals & Athletic Clearance (EOS-TA-003). Coach-facing published participation status only:
// no diagnosis, clinical finding or treatment is held. Independent domains (physical documentation,
// medical determination, evidence quality, practice and competition scope, restrictions). Determinations,
// expirations and restriction lifts are recorded from the responsible authority, never set by a coach;
// a coach cannot extend a physical by editing a date. Fictional records only.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export type DocState = 'notReceived' | 'submitted' | 'underReview' | 'verified' | 'returned' | 'expired';
export const DOC_LABEL: Readonly<Record<DocState, string>> = {
  notReceived: 'Not received',
  submitted: 'Submitted',
  underReview: 'Under review',
  verified: 'Verified',
  returned: 'Returned',
  expired: 'Expired',
};
export type Determination =
  'unrestricted' | 'restricted' | 'notAuthorized' | 'pending' | 'withdrawn' | 'unknown';
export const DETERMINATION_LABEL: Readonly<Record<Determination, string>> = {
  unrestricted: 'Unrestricted',
  restricted: 'Restricted',
  notAuthorized: 'Not authorized',
  pending: 'Pending professional review',
  withdrawn: 'Withdrawn',
  unknown: 'Unknown',
};
export type Scope = 'unrestricted' | 'restricted' | 'prohibited' | 'unresolved';
export const SCOPE_LABEL: Readonly<Record<Scope, string>> = {
  unrestricted: 'Unrestricted',
  restricted: 'Restricted',
  prohibited: 'Not authorized',
  unresolved: 'Unresolved',
};
export type Quality = 'current' | 'stale' | 'conflicting' | 'incomplete' | 'unverified';
export const QUALITY_LABEL: Readonly<Record<Quality, string>> = {
  current: 'Current',
  stale: 'Stale',
  conflicting: 'Conflicting',
  incomplete: 'Incomplete',
  unverified: 'Unverified',
};

export type RestrictionDimension =
  | 'activity'
  | 'intensity'
  | 'duration'
  | 'volume'
  | 'competition'
  | 'environment'
  | 'supervision'
  | 'equipment'
  | 'review';
export const DIMENSION_LABEL: Readonly<Record<RestrictionDimension, string>> = {
  activity: 'Activity',
  intensity: 'Intensity',
  duration: 'Duration',
  volume: 'Volume',
  competition: 'Competition',
  environment: 'Environment',
  supervision: 'Supervision',
  equipment: 'Equipment',
  review: 'Review',
};

export interface Restriction extends Stamp {
  readonly id: string;
  readonly dimension: RestrictionDimension;
  /** The published limitation as the authority wrote it. Never a diagnosis. */
  readonly limitation: string;
  /** Running prohibited: Live Practice flags the athlete before any running prescription. */
  readonly noRunning: boolean;
  readonly effective: string;
  readonly reviewOn: string | null;
  readonly authority: string;
  readonly lifted?: Stamp & { readonly authority: string; readonly reference: string };
}

export interface Physical {
  readonly examDate: string;
  /** As recorded by the authority. Never edited; a new physical supersedes it. */
  readonly expires: string;
  readonly authority: string;
  readonly reference: string;
}

export interface ClearanceEvent extends Stamp {
  readonly action: string;
  readonly note?: string;
}

export interface Clearance {
  readonly athleteId: string;
  readonly doc: DocState;
  readonly physical: Physical | null;
  readonly superseded: readonly Physical[];
  readonly determination: Determination;
  readonly determinationAuthority: string | null;
  readonly practice: Scope;
  readonly competition: Scope;
  readonly quality: Quality;
  readonly restrictions: readonly Restriction[];
  readonly history: readonly ClearanceEvent[];
}

export interface ClearanceBook {
  readonly id: 'clearance';
  readonly reminderDays: readonly number[];
  readonly records: readonly Clearance[];
}

export const REMINDER_DAYS: readonly number[] = [90, 60, 45, 30, 14, 7];

function days(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}
function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** Documentation past its recorded expiration reads Expired. That is not a medical decision. */
export function docState(c: Clearance, today: string): DocState {
  if (c.physical && c.doc === 'verified' && c.physical.expires < today) return 'expired';
  return c.doc;
}

export function activeRestrictions(c: Clearance) {
  return c.restrictions.filter((r) => !r.lifted);
}

/** Days until the recorded expiration and the reminder windows already reached. Calendar arithmetic only. */
export function renewal(c: Clearance, today: string, windows: readonly number[] = REMINDER_DAYS) {
  if (!c.physical) return null;
  const left = days(today, c.physical.expires);
  const reached = windows.filter((w) => left <= w);
  return {
    expires: c.physical.expires,
    daysLeft: left,
    window: reached.length ? Math.min(...reached) : null,
    reminders: windows.map((w) => ({ days: w, date: addDays(c.physical!.expires, -w) })),
  };
}

export type Participation = 'clear' | 'restricted' | 'prohibited' | 'unresolved';
export const PARTICIPATION_LABEL: Readonly<Record<Participation, string>> = {
  clear: 'No recorded restriction',
  restricted: 'Restricted: see published limitation',
  prohibited: 'Not authorized',
  unresolved: 'Unresolved',
};

/**
 * What the coach may act on for an activity. Every domain must agree; anything missing, stale, expired or
 * pending is Unresolved, never assumed clear. This is decision support, not a clearance.
 */
export function participation(
  c: Clearance | undefined,
  activity: 'practice' | 'competition',
  today: string,
): Participation {
  if (!c) return 'unresolved';
  const scope = activity === 'practice' ? c.practice : c.competition;
  if (scope === 'prohibited' || c.determination === 'notAuthorized') return 'prohibited';
  if (
    activeRestrictions(c).some(
      (r) => r.noRunning || (activity === 'competition' && r.dimension === 'competition'),
    )
  )
    return 'prohibited';
  if (docState(c, today) !== 'verified' || c.quality !== 'current') return 'unresolved';
  if (['pending', 'unknown', 'withdrawn'].includes(c.determination) || scope === 'unresolved')
    return 'unresolved';
  if (scope === 'restricted' || c.determination === 'restricted' || activeRestrictions(c).length)
    return 'restricted';
  return 'clear';
}

/** A short coach-facing reason for the participation result, without clinical detail. */
export function participationNote(
  c: Clearance | undefined,
  activity: 'practice' | 'competition',
  today: string,
): string {
  const p = participation(c, activity, today);
  if (!c) return 'Unresolved: no clearance record';
  const lims = activeRestrictions(c).map((r) => r.limitation);
  if (lims.length) return `${PARTICIPATION_LABEL[p]}: ${lims.join('; ')}`;
  if (p !== 'unresolved') return PARTICIPATION_LABEL[p];
  const d = docState(c, today);
  if (d !== 'verified') return `Unresolved: physical ${DOC_LABEL[d].toLowerCase()}`;
  if (c.quality !== 'current') return `Unresolved: evidence ${QUALITY_LABEL[c.quality].toLowerCase()}`;
  return `Unresolved: determination ${DETERMINATION_LABEL[c.determination].toLowerCase()}`;
}

// ---------- Access ----------

/** Assistant coaches see clearance only for their delegated groups (TA-003 §19, necessary scope). */
export function inScope(actor: { role: string; groups?: readonly string[] }, group: string) {
  return actor.role === 'head' || (actor.groups ?? []).includes(group);
}

// ---------- Actions ----------

function rec(b: ClearanceBook, athleteId: string) {
  const c = b.records.find((x) => x.athleteId === athleteId);
  if (!c) throw new RecordError('cl.none', 'No clearance record for this athlete.');
  return c;
}
function put(b: ClearanceBook, c: Clearance): ClearanceBook {
  return { ...b, records: b.records.map((x) => (x.athleteId === c.athleteId ? c : x)) };
}
const head = (role: string, what: string) => {
  if (role !== 'head')
    throw new RecordError('cl.authority', `Only the head coach records ${what} in this review build.`);
};

export function recordSubmitted(b: ClearanceBook, athleteId: string, s: Stamp, today: string) {
  const c = rec(b, athleteId);
  if (!['notReceived', 'returned', 'expired'].includes(docState(c, today)))
    throw new RecordError('cl.submitted', 'Documentation is already submitted or verified.');
  return put(b, {
    ...c,
    doc: 'submitted',
    history: [...c.history, { action: 'Physical documentation submitted', ...s }],
  });
}

/**
 * Administrative verification of a physical as recorded by the authority. The expiration is the authority's
 * recorded date; the previous physical is kept as superseded.
 */
export function verifyPhysical(b: ClearanceBook, athleteId: string, p: Physical, role: string, s: Stamp) {
  head(role, 'physical verification');
  if (!p.authority.trim() || !p.reference.trim())
    throw new RecordError('cl.reference', 'Record the examining authority and its reference.');
  if (!p.examDate || !p.expires || p.expires <= p.examDate)
    throw new RecordError('cl.dates', 'The recorded expiration must come after the examination date.');
  const c = rec(b, athleteId);
  if (c.doc !== 'submitted' && c.doc !== 'underReview')
    throw new RecordError(
      'cl.notSubmitted',
      'Verify only submitted documentation; a coach cannot extend a physical by editing its date.',
    );
  return put(b, {
    ...c,
    doc: 'verified',
    superseded: c.physical ? [...c.superseded, c.physical] : c.superseded,
    physical: p,
    quality: 'current',
    history: [
      ...c.history,
      { action: `Physical verified (expires ${p.expires})`, note: `${p.authority} · ${p.reference}`, ...s },
    ],
  });
}

export function returnPhysical(b: ClearanceBook, athleteId: string, note: string, role: string, s: Stamp) {
  head(role, 'returns');
  if (!note.trim()) throw new RecordError('cl.note', 'Say what needs correcting.');
  const c = rec(b, athleteId);
  if (!['submitted', 'underReview'].includes(c.doc))
    throw new RecordError('cl.notSubmitted', 'Nothing submitted to return.');
  return put(b, {
    ...c,
    doc: 'returned',
    history: [...c.history, { action: 'Physical documentation returned', note, ...s }],
  });
}

/** Records the authority's published determination and scopes. The coach transcribes; EOS decides nothing. */
export function recordDetermination(
  b: ClearanceBook,
  athleteId: string,
  d: { determination: Determination; practice: Scope; competition: Scope; authority: string },
  role: string,
  s: Stamp,
) {
  head(role, 'published determinations');
  if (!d.authority.trim())
    throw new RecordError('cl.authorityName', 'Name the authority that published the determination.');
  if (
    d.determination === 'unrestricted' &&
    (d.practice !== 'unrestricted' || d.competition !== 'unrestricted')
  )
    throw new RecordError(
      'cl.mismatch',
      'An unrestricted determination cannot carry a restricted scope; check the publication.',
    );
  const c = rec(b, athleteId);
  return put(b, {
    ...c,
    determination: d.determination,
    practice: d.practice,
    competition: d.competition,
    determinationAuthority: d.authority,
    history: [
      ...c.history,
      {
        action: `Determination recorded: ${DETERMINATION_LABEL[d.determination]} (practice ${SCOPE_LABEL[d.practice].toLowerCase()}, competition ${SCOPE_LABEL[d.competition].toLowerCase()})`,
        note: d.authority,
        ...s,
      },
    ],
  });
}

export function addRestriction(
  b: ClearanceBook,
  athleteId: string,
  r: Omit<Restriction, 'id' | 'by' | 'at' | 'lifted'>,
  role: string,
  s: Stamp,
) {
  head(role, 'published restrictions');
  if (!r.limitation.trim() || !r.authority.trim())
    throw new RecordError('cl.restriction', 'Record the published limitation and its authority.');
  const c = rec(b, athleteId);
  const id = `R-${athleteId}-${c.restrictions.length + 1}`;
  return put(b, {
    ...c,
    restrictions: [...c.restrictions, { ...r, id, ...s }],
    history: [...c.history, { action: `Restriction published: ${r.limitation}`, note: r.authority, ...s }],
  });
}

/** Only the authority lifts a restriction; a review date passing never does. */
export function liftRestriction(
  b: ClearanceBook,
  athleteId: string,
  id: string,
  lift: { authority: string; reference: string },
  role: string,
  s: Stamp,
) {
  head(role, 'restriction lifts');
  if (!lift.authority.trim() || !lift.reference.trim())
    throw new RecordError('cl.lift', 'Record the authority that lifted the restriction and its reference.');
  const c = rec(b, athleteId);
  const r = c.restrictions.find((x) => x.id === id);
  if (!r || r.lifted) throw new RecordError('cl.noRestriction', 'That restriction is not active.');
  return put(b, {
    ...c,
    restrictions: c.restrictions.map((x) => (x.id === id ? { ...x, lifted: { ...lift, ...s } } : x)),
    history: [
      ...c.history,
      { action: `Restriction lifted: ${r.limitation}`, note: `${lift.authority} · ${lift.reference}`, ...s },
    ],
  });
}

// ---------- Fictional seed ----------

export function sampleClearance(roster: readonly { id: string }[]): ClearanceBook {
  const at = '2027-06-15T15:00:00.000Z';
  const by = 'coach-head';
  const records: Clearance[] = roster.map((a, i) => {
    const exam = i % 6 === 1 ? '2026-08-01' : '2026-09-10';
    const expires = i % 6 === 1 ? '2027-08-01' : i % 13 === 5 ? '2027-07-05' : '2027-09-10';
    const base: Clearance = {
      athleteId: a.id,
      doc: 'verified',
      physical: {
        examDate: exam,
        expires,
        authority: 'Team physician group (fictional)',
        reference: `PE-${1000 + i}`,
      },
      superseded: [],
      determination: 'unrestricted',
      determinationAuthority: 'Sports medicine reference (fictional)',
      practice: 'unrestricted',
      competition: 'unrestricted',
      quality: 'current',
      restrictions: [],
      history: [{ action: 'Physical verified', by, at }],
    };
    if (i % 19 === 7)
      return {
        ...base,
        doc: 'notReceived',
        physical: null,
        determination: 'unknown',
        practice: 'unresolved',
        competition: 'unresolved',
        quality: 'incomplete',
        determinationAuthority: null,
        history: [],
      };
    if (i % 19 === 12)
      return {
        ...base,
        doc: 'submitted',
        determination: 'pending',
        practice: 'unresolved',
        competition: 'unresolved',
        quality: 'unverified',
      };
    if (i % 23 === 10)
      return {
        ...base,
        determination: 'restricted',
        practice: 'restricted',
        competition: 'prohibited',
        restrictions: [
          {
            id: `R-${a.id}-1`,
            dimension: 'activity',
            limitation: 'No running or competition',
            noRunning: true,
            effective: '2027-07-09',
            reviewOn: '2027-07-16',
            authority: 'Sports medicine reference (fictional)',
            by,
            at: '2027-07-09T18:00:00.000Z',
          },
        ],
      };
    if (i % 23 === 16)
      return {
        ...base,
        determination: 'restricted',
        practice: 'restricted',
        competition: 'unrestricted',
        restrictions: [
          {
            id: `R-${a.id}-1`,
            dimension: 'intensity',
            limitation: 'Easy aerobic running only; no intervals',
            noRunning: false,
            effective: '2027-07-06',
            reviewOn: '2027-07-20',
            authority: 'Sports medicine reference (fictional)',
            by,
            at: '2027-07-06T18:00:00.000Z',
          },
        ],
      };
    return base;
  });
  return { id: 'clearance', reminderDays: REMINDER_DAYS, records };
}
