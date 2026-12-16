// 011-O.2 Registration & Compliance (EOS-TA-002). Configurable requirements with applicability rules,
// per-athlete obligations in independent states (never collapsed into one compliance label), a document
// review queue with dispositions (no real documents), exceptions that never delete the requirement, and
// independent authorization domains. EOS does not determine eligibility. Fictional records only.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export type Family =
  'identity' | 'membership' | 'administrative' | 'academic' | 'consent' | 'safety' | 'teamPolicy' | 'travel';
export const FAMILY_LABEL: Readonly<Record<Family, string>> = {
  identity: 'Identity',
  membership: 'Membership',
  administrative: 'Administrative',
  academic: 'Academic',
  consent: 'Consent',
  safety: 'Safety',
  teamPolicy: 'Team policy',
  travel: 'Travel',
};

export type AthleteContext = 'new' | 'returning' | 'transfer';
export const CONTEXT_LABEL: Readonly<Record<AthleteContext, string>> = {
  new: 'New',
  returning: 'Returning',
  transfer: 'Transfer',
};

export interface Applicability {
  readonly contexts: readonly AthleteContext[];
  /** Applies only when the policy flag is on (guardian authorization, team trip). */
  readonly when?: 'guardianPolicy' | 'teamTrip';
}

export interface Requirement {
  readonly id: string;
  readonly short: string;
  readonly name: string;
  readonly version: number;
  readonly family: Family;
  readonly source: string;
  readonly applicability: Applicability;
  readonly evidence: string;
  readonly authority: string;
  readonly deadline: string;
  /** Months evidence stays current after verification; null = the season. */
  readonly validMonths: number | null;
  readonly consequence: string;
  readonly status: 'draft' | 'published' | 'retired';
}

export type ObState =
  | 'notStarted'
  | 'inProgress'
  | 'submitted'
  | 'underReview'
  | 'verified'
  | 'returned'
  | 'expired'
  | 'waived'
  | 'notApplicable'
  | 'conflicting'
  | 'unknown';
export const OB_LABEL: Readonly<Record<ObState, string>> = {
  notStarted: 'Not started',
  inProgress: 'In progress',
  submitted: 'Submitted',
  underReview: 'Under review',
  verified: 'Verified complete',
  returned: 'Returned for correction',
  expired: 'Expired',
  waived: 'Waived',
  notApplicable: 'Not applicable',
  conflicting: 'Conflicting',
  unknown: 'Unknown',
};
/** States a coach records for evidence in progress. Verification, return and waiver are dispositions. */
export const PROGRESS_STATES: readonly ObState[] = ['notStarted', 'inProgress', 'submitted', 'unknown'];

export interface ObEvent extends Stamp {
  readonly action: string;
  readonly note?: string;
}
export interface ExceptionRequest extends Stamp {
  readonly reason: string;
  readonly decision?: Stamp & { readonly approved: boolean; readonly note: string };
}
export interface Obligation {
  readonly athleteId: string;
  readonly requirementId: string;
  readonly state: ObState;
  readonly verifiedOn?: string;
  readonly validUntil?: string;
  readonly reviewer?: string;
  readonly exception?: ExceptionRequest;
  readonly history: readonly ObEvent[];
}

export interface RegistrationBook {
  readonly id: 'registration';
  readonly season: string;
  readonly deadline: string;
  readonly guardianPolicy: boolean;
  readonly requirements: readonly Requirement[];
  readonly contexts: Readonly<Record<string, AthleteContext>>;
  readonly obligations: readonly Obligation[];
}

// ---------- Applicability ----------

export function applies(
  r: Requirement,
  ctx: AthleteContext,
  flags: { guardianPolicy: boolean; teamTrip: boolean },
) {
  if (r.status !== 'published') return false;
  if (!r.applicability.contexts.includes(ctx)) return false;
  if (r.applicability.when === 'guardianPolicy' && !flags.guardianPolicy) return false;
  if (r.applicability.when === 'teamTrip' && !flags.teamTrip) return false;
  return true;
}

/** Applicable requirements for an athlete context (the TA-002 §10.3 explorer uses the same rule). */
export function applicable(b: RegistrationBook, ctx: AthleteContext, teamTrip = false) {
  return b.requirements.filter((r) => applies(r, ctx, { guardianPolicy: b.guardianPolicy, teamTrip }));
}

// ---------- State ----------

/** The effective state: verified evidence past its validity reads Expired. Nothing else is inferred. */
export function effective(o: Obligation, today: string): ObState {
  if (o.state === 'verified' && o.validUntil && o.validUntil < today) return 'expired';
  return o.state;
}

const key = (o: Pick<Obligation, 'athleteId' | 'requirementId'>) => `${o.athleteId}|${o.requirementId}`;
function find(b: RegistrationBook, athleteId: string, requirementId: string) {
  const o = b.obligations.find((x) => x.athleteId === athleteId && x.requirementId === requirementId);
  if (!o) throw new RecordError('ob.none', 'That requirement does not apply to this athlete.');
  return o;
}
function put(b: RegistrationBook, o: Obligation): RegistrationBook {
  return { ...b, obligations: b.obligations.map((x) => (key(x) === key(o) ? o : x)) };
}

export function obligationsFor(b: RegistrationBook, athleteId: string) {
  return b.obligations.filter((o) => o.athleteId === athleteId);
}

export function athleteSummary(b: RegistrationBook, athleteId: string, today: string) {
  const obs = obligationsFor(b, athleteId).filter((o) => o.state !== 'notApplicable');
  const states = obs.map((o) => effective(o, today));
  return {
    applicable: obs.length,
    verified: states.filter((s) => s === 'verified').length,
    waived: states.filter((s) => s === 'waived').length,
    review: states.filter((s) => s === 'submitted' || s === 'underReview').length,
    outstanding: states.filter((s) => !['verified', 'waived'].includes(s)).length,
  };
}

// ---------- Actions ----------

/** Progress recorded by any coach: not started, in progress, submitted, unknown. */
export function recordProgress(
  b: RegistrationBook,
  athleteId: string,
  reqId: string,
  state: ObState,
  s: Stamp,
) {
  if (!PROGRESS_STATES.includes(state))
    throw new RecordError(
      'ob.progress',
      'Verification, return and waiver are recorded as review dispositions.',
    );
  const o = find(b, athleteId, reqId);
  if (['verified', 'waived'].includes(o.state))
    throw new RecordError('ob.closed', 'Verified or waived obligations change only through a new review.');
  return put(b, {
    ...o,
    state,
    history: [...o.history, { action: OB_LABEL[state], ...s }],
  });
}

export function startReview(b: RegistrationBook, athleteId: string, reqId: string, s: Stamp) {
  const o = find(b, athleteId, reqId);
  if (o.state !== 'submitted') throw new RecordError('ob.review', 'Only submitted evidence can be reviewed.');
  return put(b, {
    ...o,
    state: 'underReview',
    reviewer: s.by,
    history: [...o.history, { action: 'Review started', ...s }],
  });
}

export type Disposition = 'verify' | 'return' | 'conflict' | 'escalate';
/**
 * Review disposition. Only the head coach records one in this review build (a stand-in for the
 * requirement's verification authority). Return and conflict need a note; verification sets validity.
 */
export function dispose(
  b: RegistrationBook,
  athleteId: string,
  reqId: string,
  d: Disposition,
  note: string,
  role: string,
  s: Stamp,
  today: string,
) {
  if (role !== 'head')
    throw new RecordError(
      'ob.authority',
      'Only the verification authority (head coach here) records a disposition.',
    );
  const o = find(b, athleteId, reqId);
  if (!['submitted', 'underReview', 'conflicting'].includes(o.state))
    throw new RecordError('ob.notReady', 'There is no submitted evidence to review.');
  if (d !== 'verify' && !note.trim()) throw new RecordError('ob.note', 'Say what needs correcting or why.');
  const r = b.requirements.find((x) => x.id === reqId)!;
  if (d === 'verify') {
    const until =
      r.validMonths === null ? b.deadline.slice(0, 4) + '-12-31' : addMonths(today, r.validMonths);
    return put(b, {
      ...o,
      state: 'verified',
      verifiedOn: today,
      validUntil: until,
      history: [...o.history, { action: 'Verified complete', note: note || undefined, ...s }],
    });
  }
  const state: ObState = d === 'return' ? 'returned' : d === 'conflict' ? 'conflicting' : 'underReview';
  const action =
    d === 'return'
      ? 'Returned for correction'
      : d === 'conflict'
        ? 'Marked conflicting'
        : 'Escalated for authorized review';
  return put(b, { ...o, state, history: [...o.history, { action, note, ...s }] });
}

export function requestException(
  b: RegistrationBook,
  athleteId: string,
  reqId: string,
  reason: string,
  s: Stamp,
) {
  if (!reason.trim()) throw new RecordError('ex.reason', 'Give the reason for the exception request.');
  const o = find(b, athleteId, reqId);
  if (o.exception && !o.exception.decision)
    throw new RecordError('ex.open', 'An exception request is already awaiting a decision.');
  return put(b, {
    ...o,
    exception: { reason, ...s },
    history: [...o.history, { action: 'Exception requested', note: reason, ...s }],
  });
}

/** Approval waives the obligation; the requirement and the obligation's history stay. */
export function decideException(
  b: RegistrationBook,
  athleteId: string,
  reqId: string,
  approved: boolean,
  note: string,
  role: string,
  s: Stamp,
) {
  if (role !== 'head')
    throw new RecordError('ex.authority', 'Only the exception authority (head coach here) decides.');
  if (!note.trim()) throw new RecordError('ex.note', 'Record the basis for the decision.');
  const o = find(b, athleteId, reqId);
  if (!o.exception || o.exception.decision)
    throw new RecordError('ex.none', 'There is no open exception request.');
  return put(b, {
    ...o,
    state: approved ? 'waived' : o.state,
    exception: { ...o.exception, decision: { approved, note, ...s } },
    history: [
      ...o.history,
      { action: approved ? 'Exception approved (waived)' : 'Exception declined', note, ...s },
    ],
  });
}

function addMonths(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCMonth(t.getUTCMonth() + n);
  return t.toISOString().slice(0, 10);
}

// ---------- Queues ----------

export function reviewQueue(b: RegistrationBook) {
  return b.obligations.filter(
    (o) => o.state === 'submitted' || o.state === 'underReview' || o.state === 'conflicting',
  );
}
export function exceptionQueue(b: RegistrationBook) {
  return b.obligations.filter((o) => o.exception && !o.exception.decision);
}

// ---------- Eligibility domains ----------

export type DomainState = 'verified' | 'unresolved' | 'notConnected';
export interface Domain {
  readonly id: string;
  readonly label: string;
  readonly state: DomainState;
  readonly detail: string;
}

/**
 * The TA-002 §14 authorization domains, each judged on its own. The review never issues an eligibility
 * determination: at best it says the recorded evidence is complete for the domains EOS holds.
 */
export function domains(
  b: RegistrationBook,
  athleteId: string,
  today: string,
  clearance: { state: DomainState; detail: string },
): Domain[] {
  const obs = obligationsFor(b, athleteId).filter((o) => o.state !== 'notApplicable');
  const admin = obs.filter(
    (o) => b.requirements.find((r) => r.id === o.requirementId)!.family !== 'academic',
  );
  const academic = obs.filter(
    (o) => b.requirements.find((r) => r.id === o.requirementId)!.family === 'academic',
  );
  const done = (xs: readonly Obligation[]) =>
    xs.every((o) => ['verified', 'waived'].includes(effective(o, today)));
  const open = (xs: readonly Obligation[]) =>
    xs.filter((o) => !['verified', 'waived'].includes(effective(o, today))).length;
  return [
    {
      id: 'registration',
      label: 'Registration status',
      state: done(admin) ? 'verified' : 'unresolved',
      detail: done(admin)
        ? 'All applicable registration requirements verified or waived'
        : `${open(admin)} requirement(s) not verified`,
    },
    { id: 'roster', label: 'Roster membership', state: 'verified', detail: 'On the season roster' },
    {
      id: 'academic',
      label: 'Academic eligibility',
      state: academic.length && done(academic) ? 'verified' : 'unresolved',
      detail: academic.length
        ? OB_LABEL[effective(academic[0], today)]
        : 'No academic evidence requirement applies',
    },
    { id: 'medical', label: 'Medical clearance', state: clearance.state, detail: clearance.detail },
    {
      id: 'competition',
      label: 'Competition eligibility',
      state: 'notConnected',
      detail: 'Association determinations are not held in EOS',
    },
    {
      id: 'event',
      label: 'Event authorization',
      state: 'notConnected',
      detail: 'Recorded per trip in Travel & Logistics',
    },
  ];
}

// ---------- Fictional seed ----------

const DEADLINE = '2027-08-01';
export const SAMPLE_REQUIREMENTS: readonly Requirement[] = [
  {
    id: 'REQ-INFO',
    short: 'Info',
    name: 'Athlete information confirmation',
    version: 2,
    family: 'identity',
    source: 'Program registration policy (fictional)',
    applicability: { contexts: ['new', 'returning', 'transfer'] },
    evidence: 'Confirmed athlete details',
    authority: 'Team administrator',
    deadline: DEADLINE,
    validMonths: null,
    consequence: 'Registration incomplete until verified',
    status: 'published',
  },
  {
    id: 'REQ-GUARD',
    short: 'Consent',
    name: 'Guardian authorization',
    version: 1,
    family: 'consent',
    source: 'Program consent policy (fictional)',
    applicability: { contexts: ['new', 'returning', 'transfer'], when: 'guardianPolicy' },
    evidence: 'Signed guardian authorization',
    authority: 'Team administrator',
    deadline: DEADLINE,
    validMonths: 12,
    consequence: 'Participation authorization unresolved',
    status: 'published',
  },
  {
    id: 'REQ-POLICY',
    short: 'Policy',
    name: 'Team commitment agreement',
    version: 3,
    family: 'teamPolicy',
    source: 'Team handbook 2027 (fictional)',
    applicability: { contexts: ['new', 'returning', 'transfer'] },
    evidence: 'Acknowledged agreement',
    authority: 'Head coach',
    deadline: DEADLINE,
    validMonths: null,
    consequence: 'None on eligibility; follow-up only',
    status: 'published',
  },
  {
    id: 'REQ-EMERG',
    short: 'Emergency',
    name: 'Emergency contact confirmation',
    version: 1,
    family: 'administrative',
    source: 'Program safety policy (fictional)',
    applicability: { contexts: ['new', 'returning', 'transfer'] },
    evidence: 'Confirmed emergency contacts',
    authority: 'Team administrator',
    deadline: DEADLINE,
    validMonths: 12,
    consequence: 'Registration incomplete until verified',
    status: 'published',
  },
  {
    id: 'REQ-ACAD',
    short: 'Academic',
    name: 'Academic eligibility evidence',
    version: 1,
    family: 'academic',
    source: 'School determination (fictional reference)',
    applicability: { contexts: ['new', 'returning', 'transfer'] },
    evidence: 'Reference to the school’s determination',
    authority: 'School eligibility office',
    deadline: DEADLINE,
    validMonths: 6,
    consequence: 'Determined by the school, not EOS',
    status: 'published',
  },
  {
    id: 'REQ-INTAKE',
    short: 'Intake',
    name: 'Initial athlete intake',
    version: 1,
    family: 'membership',
    source: 'Program registration policy (fictional)',
    applicability: { contexts: ['new'] },
    evidence: 'Completed intake',
    authority: 'Head coach',
    deadline: DEADLINE,
    validMonths: null,
    consequence: 'Roster membership pending',
    status: 'published',
  },
  {
    id: 'REQ-XFER',
    short: 'Transfer',
    name: 'Transfer documentation review',
    version: 1,
    family: 'administrative',
    source: 'Association transfer guidance (fictional reference)',
    applicability: { contexts: ['transfer'] },
    evidence: 'Transfer documentation reference',
    authority: 'Athletic director',
    deadline: DEADLINE,
    validMonths: null,
    consequence: 'Determined by the applicable authority',
    status: 'published',
  },
  {
    id: 'REQ-TRIP',
    short: 'Trip',
    name: 'Trip-specific authorization',
    version: 1,
    family: 'travel',
    source: 'Travel policy (fictional)',
    applicability: { contexts: ['new', 'returning', 'transfer'], when: 'teamTrip' },
    evidence: 'Trip permission',
    authority: 'Head coach',
    deadline: DEADLINE,
    validMonths: null,
    consequence: 'Recorded per trip in Travel & Logistics',
    status: 'published',
  },
];

/** Fictional seed: a stable mix of states over the accepted roster. */
export function sampleRegistration(roster: readonly { id: string }[]): RegistrationBook {
  const at = '2027-06-20T16:00:00.000Z';
  const by = 'coach-head';
  const contexts: Record<string, AthleteContext> = {};
  roster.forEach((a, i) => (contexts[a.id] = i % 9 === 4 ? 'new' : i % 17 === 8 ? 'transfer' : 'returning'));
  const base: RegistrationBook = {
    id: 'registration',
    season: '2027 XC season',
    deadline: DEADLINE,
    guardianPolicy: true,
    requirements: SAMPLE_REQUIREMENTS,
    contexts,
    obligations: [],
  };
  const obligations: Obligation[] = [];
  roster.forEach((a, i) => {
    for (const r of applicable(base, contexts[a.id])) {
      const n = (i * 7 + r.id.length * 3) % 23;
      let state: ObState = 'verified';
      if (n === 0) state = 'notStarted';
      else if (n === 1) state = 'submitted';
      else if (n === 3) state = 'returned';
      else if (n === 4 && r.family === 'academic') state = 'underReview';
      else if (n === 5) state = 'inProgress';
      const verified = state === 'verified';
      obligations.push({
        athleteId: a.id,
        requirementId: r.id,
        state,
        verifiedOn: verified ? '2027-06-20' : undefined,
        validUntil: verified
          ? r.validMonths === null
            ? '2027-12-31'
            : r.id === 'REQ-ACAD' && i % 11 === 3
              ? '2027-07-01'
              : addMonths('2027-06-20', r.validMonths)
          : undefined,
        history: [
          { action: 'Obligation created', by, at },
          ...(state === 'notStarted' ? [] : [{ action: OB_LABEL[state], by, at }]),
        ],
      });
    }
  });
  return { ...base, obligations };
}
