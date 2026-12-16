// 011-TA.1 Staff & Credential Management (EOS-TA-010). Seven independent dimensions of professional
// authority (identity, relationship, engagement, qualifications, responsibilities, delegated authority,
// permissions) are never combined into a suitability or readiness score. Credentials keep evidence,
// verification and temporal validity separate (no expiration is "Unknown", not permanent); screening is a
// restricted disposition only; delegation is time-limited, never exceeds the delegator and cannot carry
// reserved authority. Fictional staff only.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export type Role =
  | 'headCoach'
  | 'assistantCoach'
  | 'volunteerCoach'
  | 'strengthCoach'
  | 'athleticTrainer'
  | 'teamAdmin'
  | 'driver';
export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  headCoach: 'Head coach',
  assistantCoach: 'Assistant coach',
  volunteerCoach: 'Volunteer coach',
  strengthCoach: 'Strength coach',
  athleticTrainer: 'Athletic trainer',
  teamAdmin: 'Team administrator',
  driver: 'Driver',
};
export type Engagement = 'employee' | 'contract' | 'volunteer' | 'external';
export const ENGAGEMENT_LABEL: Readonly<Record<Engagement, string>> = {
  employee: 'Employee',
  contract: 'Contractor',
  volunteer: 'Volunteer',
  external: 'External provider',
};

export type CredCategory =
  'orientation' | 'safeguarding' | 'coaching' | 'emergency' | 'strength' | 'clinical' | 'driver';
export const CRED_LABEL: Readonly<Record<CredCategory, string>> = {
  orientation: 'Role orientation',
  safeguarding: 'Safeguarding education',
  coaching: 'Coaching education',
  emergency: 'Emergency preparation (CPR/AED/first aid)',
  strength: 'Strength qualification',
  clinical: 'Clinical licensing',
  driver: 'Driver qualification',
};
/** Fictional configurable requirement matrix (TA-010 §15): not universal or legal mandates. */
export const REQUIREMENTS: Readonly<Record<Role, readonly CredCategory[]>> = {
  headCoach: ['orientation', 'safeguarding', 'coaching', 'emergency'],
  assistantCoach: ['orientation', 'safeguarding', 'coaching', 'emergency'],
  volunteerCoach: ['orientation', 'safeguarding', 'emergency'],
  strengthCoach: ['orientation', 'safeguarding', 'strength', 'emergency'],
  athleticTrainer: ['orientation', 'clinical', 'emergency'],
  teamAdmin: ['orientation', 'safeguarding'],
  driver: ['orientation', 'driver'],
};

export type Evidence = 'missing' | 'submitted' | 'incomplete';
export type Verification = 'unreviewed' | 'verified' | 'unableToVerify' | 'disputed';
export const VERIFICATION_LABEL: Readonly<Record<Verification, string>> = {
  unreviewed: 'Unreviewed',
  verified: 'Verified',
  unableToVerify: 'Unable to verify',
  disputed: 'Disputed',
};
export interface Credential {
  readonly id: string;
  readonly category: CredCategory;
  readonly name: string;
  readonly issuer: string;
  readonly identifier: string;
  readonly issued: string;
  /** Null: no expiration recorded. Treated as Unknown, never permanent. */
  readonly expires: string | null;
  /** The issuer's or program's recorded rule that this credential does not expire, with its reference. */
  readonly noExpiry?: string;
  readonly evidence: Evidence;
  readonly verification: Verification;
  readonly verifiedBy?: Stamp & { readonly reference: string };
  readonly renewal: 'notDue' | 'planned' | 'submitted' | 'confirmed';
  readonly history: readonly {
    readonly action: string;
    readonly by: string;
    readonly at: string;
    readonly note?: string;
  }[];
}
export type Validity = 'current' | 'approaching' | 'expired' | 'unknown';
export const VALIDITY_LABEL: Readonly<Record<Validity, string>> = {
  current: 'Current',
  approaching: 'Approaching expiration',
  expired: 'Expired',
  unknown: 'Unknown',
};

export type Screening = 'notOnFile' | 'pending' | 'completed' | 'reviewDue' | 'restricted';
export const SCREENING_LABEL: Readonly<Record<Screening, string>> = {
  notOnFile: 'Not on file',
  pending: 'Pending with provider',
  completed: 'Completed (provider disposition recorded)',
  reviewDue: 'Review due',
  restricted: 'Restriction recorded by authority',
};

export interface Delegation extends Stamp {
  readonly id: string;
  readonly to: string;
  readonly scope: Scope;
  readonly start: string;
  readonly end: string;
  readonly purpose: string;
  readonly revoked?: Stamp & { readonly reason: string };
}
export type Scope =
  'practiceSupervision' | 'attendance' | 'equipmentCheckout' | 'travelCheckpoints' | 'raceTiming';
export const SCOPE_LABEL: Readonly<Record<Scope, string>> = {
  practiceSupervision: 'Practice supervision',
  attendance: 'Attendance recording',
  equipmentCheckout: 'Equipment check-out',
  travelCheckpoints: 'Travel-day checkpoints',
  raceTiming: 'Race-day timing',
};
/** Authority that cannot be delegated through an EOS record (TA-010 §18.2). */
export const RESERVED: readonly string[] = [
  'Trip authorization',
  'Lineup authorization',
  'Safety hold release',
  'Financial approval',
  'Clinical or medical decisions',
];

export interface StaffMember {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
  readonly engagement: Engagement;
  readonly relationship: 'active' | 'pending' | 'inactive';
  /** Training groups this person is assigned to supervise (responsibility, not permission). */
  readonly groups: readonly string[];
  /** Backup for these groups (continuity). */
  readonly backupFor: readonly string[];
  readonly credentials: readonly Credential[];
  /** Restricted: disposition and dates only; never reports or details. */
  readonly screening: {
    readonly state: Screening;
    readonly reviewOn: string | null;
    readonly provider: string | null;
  };
  readonly onboarding: Readonly<Record<string, Stamp | null>>;
  /** Weekly availability blocks as "Mon 15:00-18:00". */
  readonly availability: readonly string[];
}

export const ONBOARDING: readonly string[] = [
  'Role charter reviewed',
  'Emergency action plan reviewed',
  'Athlete communication guidelines acknowledged',
  'Empower methodology introduction',
];

export interface StaffBook {
  readonly id: 'staff';
  readonly members: readonly StaffMember[];
  readonly delegations: readonly Delegation[];
}

// ---------- Derived states ----------

function days(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export function validity(c: Credential, today: string, window = 60): Validity {
  if (!c.expires) return c.noExpiry ? 'current' : 'unknown';
  const d = days(today, c.expires);
  if (d < 0) return 'expired';
  return d <= window ? 'approaching' : 'current';
}

/** A requirement is satisfied only by a verified credential of that category that is current or approaching. */
export function satisfies(m: StaffMember, cat: CredCategory, today: string) {
  return m.credentials.some(
    (c) =>
      c.category === cat &&
      c.verification === 'verified' &&
      ['current', 'approaching'].includes(validity(c, today)),
  );
}

export function qualification(m: StaffMember, today: string) {
  const req = REQUIREMENTS[m.role];
  return req.map((cat) => {
    const cs = m.credentials.filter((c) => c.category === cat);
    const ok = satisfies(m, cat, today);
    let reason = 'Satisfied';
    if (!ok) {
      if (!cs.length) reason = 'No credential on file';
      else if (cs.every((c) => c.verification !== 'verified'))
        reason = `Not verified (${VERIFICATION_LABEL[cs[0].verification].toLowerCase()})`;
      else reason = `Validity ${VALIDITY_LABEL[validity(cs[0], today)].toLowerCase()}`;
    }
    return { category: cat, ok, reason };
  });
}

/** Athletes each coach supervises at once across their assigned groups (concurrent load). */
export function load(b: StaffBook, roster: readonly { group: string }[]) {
  return b.members
    .filter((m) => m.relationship === 'active' && m.groups.length)
    .map((m) => ({
      id: m.id,
      name: m.name,
      groups: m.groups,
      athletes: roster.filter((a) => m.groups.includes(a.group)).length,
    }));
}

export function activeDelegations(b: StaffBook, today: string) {
  return b.delegations.filter((d) => !d.revoked && d.start <= today && d.end >= today);
}

export interface Coverage {
  readonly group: string;
  readonly athletes: number;
  readonly coaches: readonly string[];
  readonly backups: readonly string[];
  readonly ratio: number | null;
  readonly extraSlots: number;
}
/** Group coverage against a planning ratio (a scenario, not a safe supervision standard). */
export function coverage(
  b: StaffBook,
  roster: readonly { group: string }[],
  groups: readonly string[],
  target: number,
): Coverage[] {
  const active = b.members.filter((m) => m.relationship === 'active');
  return groups.map((g) => {
    const athletes = roster.filter((a) => a.group === g).length;
    const coaches = active.filter((m) => m.groups.includes(g)).map((m) => m.id);
    const backups = active.filter((m) => m.backupFor.includes(g)).map((m) => m.id);
    const needed = target > 0 ? Math.ceil(athletes / target) : 0;
    return {
      group: g,
      athletes,
      coaches,
      backups,
      ratio: coaches.length ? Math.round((athletes / coaches.length) * 10) / 10 : null,
      extraSlots: Math.max(0, needed - coaches.length),
    };
  });
}

/** Single-day conflict check with a transition allowance (TA-010 §20.1). Minutes since midnight. */
export function conflict(existing: [number, number], start: number, duration: number, transition: number) {
  const end = start + duration;
  const overlap = start < existing[1] && end > existing[0];
  const tooClose =
    !overlap && (Math.abs(start - existing[1]) < transition || Math.abs(existing[0] - end) < transition);
  return { end, overlap, tooClose, ok: !overlap && !tooClose };
}

export function readinessDims(
  b: StaffBook,
  roster: readonly { group: string }[],
  groups: readonly string[],
  today: string,
) {
  const active = b.members.filter((m) => m.relationship === 'active');
  const creds = active.flatMap((m) => m.credentials);
  const reqs = active.flatMap((m) => qualification(m, today));
  const needScreen = active.filter((m) => REQUIREMENTS[m.role].includes('safeguarding'));
  const cov = coverage(b, roster, groups, 15);
  return [
    {
      id: 'evidence',
      label: 'Credential evidence',
      verified: creds.filter((c) => c.evidence === 'submitted').length,
      applicable: creds.length,
      unit: 'credentials with evidence submitted',
    },
    {
      id: 'verification',
      label: 'Credential verification',
      verified: creds.filter((c) => c.verification === 'verified').length,
      applicable: creds.length,
      unit: 'credentials verified',
    },
    {
      id: 'qualification',
      label: 'Qualification coverage',
      verified: reqs.filter((r) => r.ok).length,
      applicable: reqs.length,
      unit: 'role requirements satisfied',
    },
    {
      id: 'screening',
      label: 'Screening',
      verified: needScreen.filter((m) => m.screening.state === 'completed').length,
      applicable: needScreen.length,
      unit: 'staff with a completed disposition on file',
    },
    {
      id: 'onboarding',
      label: 'Onboarding',
      verified: active.filter((m) => ONBOARDING.every((k) => m.onboarding[k])).length,
      applicable: active.length,
      unit: 'staff with onboarding complete',
    },
    {
      id: 'responsibility',
      label: 'Responsibility coverage',
      verified: cov.filter((c) => c.coaches.length).length,
      applicable: cov.length,
      unit: 'training groups with an assigned coach',
    },
    {
      id: 'continuity',
      label: 'Continuity',
      verified: cov.filter((c) => c.backups.length).length,
      applicable: cov.length,
      unit: 'training groups with a named backup',
    },
    {
      id: 'delegation',
      label: 'Delegated authority',
      verified: activeDelegations(b, today).length,
      applicable: b.delegations.filter((d) => !d.revoked && d.end >= today).length,
      unit: 'current delegations in effect',
    },
  ];
}

// ---------- Actions ----------

function member(b: StaffBook, id: string) {
  const m = b.members.find((x) => x.id === id);
  if (!m) throw new RecordError('staff.none', 'No such staff member.');
  return m;
}
function putMember(b: StaffBook, m: StaffMember): StaffBook {
  return { ...b, members: b.members.map((x) => (x.id === m.id ? m : x)) };
}
const head = (role: string, what: string) => {
  if (role !== 'head')
    throw new RecordError('staff.role', `Only the head coach ${what} in this review build.`);
};

export function addCredential(
  b: StaffBook,
  staffId: string,
  c: {
    category: CredCategory;
    name: string;
    issuer: string;
    identifier: string;
    issued: string;
    expires: string | null;
    noExpiry?: string;
  },
  s: Stamp,
) {
  if (!c.name.trim() || !c.issuer.trim())
    throw new RecordError('cred.text', 'Record the credential name and issuer.');
  if (c.expires && c.expires <= c.issued)
    throw new RecordError('cred.dates', 'The expiration must come after the issue date.');
  const m = member(b, staffId);
  const id = `CR-${staffId}-${m.credentials.length + 1}`;
  const cred: Credential = {
    ...c,
    id,
    evidence: 'submitted',
    verification: 'unreviewed',
    renewal: 'notDue',
    history: [{ action: 'Evidence submitted', by: s.by, at: s.at }],
  };
  return putMember(b, { ...m, credentials: [...m.credentials, cred] });
}

/** Records a verification disposition; a submitted document is never verified by itself. */
export function verifyCredential(
  b: StaffBook,
  staffId: string,
  credId: string,
  v: Exclude<Verification, 'unreviewed'>,
  reference: string,
  role: string,
  s: Stamp,
) {
  head(role, 'records verification');
  if (!reference.trim())
    throw new RecordError('cred.ref', 'Record how and against what source it was checked.');
  const m = member(b, staffId);
  if (m.id === s.by) throw new RecordError('cred.self', 'Nobody verifies their own credential.');
  const c = m.credentials.find((x) => x.id === credId);
  if (!c) throw new RecordError('cred.none', 'No such credential.');
  if (c.evidence !== 'submitted')
    throw new RecordError('cred.evidence', 'Evidence must be submitted before verification.');
  return putMember(b, {
    ...m,
    credentials: m.credentials.map((x) =>
      x.id === credId
        ? {
            ...x,
            verification: v,
            verifiedBy: { ...s, reference },
            history: [...x.history, { action: VERIFICATION_LABEL[v], by: s.by, at: s.at, note: reference }],
          }
        : x,
    ),
  });
}

/** Renewal steps never extend validity; only a new verified credential does. */
export function setRenewal(
  b: StaffBook,
  staffId: string,
  credId: string,
  renewal: Credential['renewal'],
  s: Stamp,
) {
  const m = member(b, staffId);
  return putMember(b, {
    ...m,
    credentials: m.credentials.map((x) =>
      x.id === credId
        ? { ...x, renewal, history: [...x.history, { action: `Renewal: ${renewal}`, by: s.by, at: s.at }] }
        : x,
    ),
  });
}

export function setScreening(
  b: StaffBook,
  staffId: string,
  state: Screening,
  provider: string,
  reviewOn: string | null,
  role: string,
) {
  head(role, 'records screening dispositions');
  if (state !== 'notOnFile' && !provider.trim())
    throw new RecordError('scr.provider', 'Name the authorized screening provider or authority.');
  const m = member(b, staffId);
  return putMember(b, { ...m, screening: { state, provider: provider || null, reviewOn } });
}

export function tickOnboarding(b: StaffBook, staffId: string, item: string, on: boolean, s: Stamp) {
  const m = member(b, staffId);
  return putMember(b, { ...m, onboarding: { ...m.onboarding, [item]: on ? s : null } });
}

export function assignGroups(
  b: StaffBook,
  staffId: string,
  groups: readonly string[],
  backupFor: readonly string[],
  role: string,
) {
  head(role, 'assigns responsibilities');
  const m = member(b, staffId);
  if (m.role === 'driver' || m.role === 'teamAdmin') {
    if (groups.length) throw new RecordError('assign.role', 'This role does not supervise training groups.');
  }
  return putMember(b, { ...m, groups: [...groups], backupFor: backupFor.filter((g) => !groups.includes(g)) });
}

/**
 * A time-limited delegation from the head coach. Never to oneself, never longer than 30 days, only to
 * active staff, and only for delegable scopes: reserved authority cannot be delegated by an EOS record.
 */
export function delegate(
  b: StaffBook,
  d: { to: string; scope: Scope; start: string; end: string; purpose: string },
  role: string,
  s: Stamp,
) {
  head(role, 'delegates authority');
  if (d.to === s.by) throw new RecordError('del.self', 'A delegation goes to someone else.');
  const m = member(b, d.to);
  if (m.relationship !== 'active') throw new RecordError('del.inactive', 'Delegate only to active staff.');
  if (!d.purpose.trim()) throw new RecordError('del.purpose', 'Give the purpose of the delegation.');
  if (!d.start || !d.end || d.end < d.start)
    throw new RecordError('del.dates', 'The end date must be on or after the start date.');
  if (days(d.start, d.end) > 30)
    throw new RecordError('del.length', 'Delegations last at most 30 days in this review build.');
  if (d.scope === 'practiceSupervision' && !satisfies(m, 'emergency', d.start))
    throw new RecordError(
      'del.qualification',
      `${m.name} has no verified, current emergency preparation credential for practice supervision.`,
    );
  const id = `DEL-${b.delegations.length + 1}`;
  return { ...b, delegations: [...b.delegations, { ...d, id, ...s }] };
}

export function revoke(b: StaffBook, id: string, reason: string, role: string, s: Stamp) {
  head(role, 'revokes delegations');
  if (!reason.trim()) throw new RecordError('del.reason', 'Give the reason for revoking.');
  const d = b.delegations.find((x) => x.id === id);
  if (!d || d.revoked) throw new RecordError('del.none', 'That delegation is not active.');
  return {
    ...b,
    delegations: b.delegations.map((x) => (x.id === id ? { ...x, revoked: { ...s, reason } } : x)),
  };
}

// ---------- Fictional seed ----------

export function sampleStaff(): StaffBook {
  const at = '2027-06-01T15:00:00.000Z';
  const H = 'coach-head';
  const done = { by: H, at };
  const cred = (
    id: string,
    category: CredCategory,
    name: string,
    issuer: string,
    issued: string,
    expires: string | null,
    verification: Verification = 'verified',
    evidence: Evidence = 'submitted',
    noExpiry?: string,
  ): Credential => ({
    noExpiry,
    id,
    category,
    name,
    issuer,
    identifier: `${id}-REF`,
    issued,
    expires,
    evidence,
    verification,
    verifiedBy:
      verification === 'verified' ? { by: H, at, reference: 'Issuer lookup (fictional)' } : undefined,
    renewal: 'notDue',
    history: [{ action: verification === 'verified' ? 'Verified' : 'Evidence submitted', by: H, at }],
  });
  const onboard = (n: number) => Object.fromEntries(ONBOARDING.map((k, i) => [k, i < n ? done : null]));
  return {
    id: 'staff',
    members: [
      {
        id: 'coach-head',
        name: 'Head Coach',
        role: 'headCoach',
        engagement: 'employee',
        relationship: 'active',
        groups: ['Boys G1', 'Boys G2', 'Girls G1', 'Girls G2'],
        backupFor: ['Girls G3', 'Girls G4'],
        credentials: [
          cred(
            'CR-coach-head-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2025-08-01',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
          cred(
            'CR-coach-head-2',
            'safeguarding',
            'Youth protection course',
            'Safeguarding provider (fictional)',
            '2026-08-01',
            '2027-08-01',
          ),
          cred(
            'CR-coach-head-3',
            'coaching',
            'XC coaching certificate L2',
            'Coaching association (fictional)',
            '2024-06-01',
            '2028-06-01',
          ),
          cred(
            'CR-coach-head-4',
            'emergency',
            'CPR/AED and first aid',
            'First-aid provider (fictional)',
            '2025-09-15',
            '2027-09-15',
          ),
        ],
        screening: {
          state: 'completed',
          reviewOn: '2028-08-01',
          provider: 'District screening office (fictional)',
        },
        onboarding: onboard(4),
        availability: ['Mon–Fri 15:00–18:00', 'Sat 07:00–13:00'],
      },
      {
        id: 'coach-asst',
        name: 'Assistant Coach',
        role: 'assistantCoach',
        engagement: 'employee',
        relationship: 'active',
        groups: ['Girls G3', 'Girls G4'],
        backupFor: ['Girls G1', 'Girls G2'],
        credentials: [
          cred(
            'CR-coach-asst-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2026-08-01',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
          cred(
            'CR-coach-asst-2',
            'safeguarding',
            'Youth protection course',
            'Safeguarding provider (fictional)',
            '2026-07-20',
            '2027-07-20',
          ),
          cred(
            'CR-coach-asst-3',
            'coaching',
            'XC coaching certificate L1',
            'Coaching association (fictional)',
            '2026-05-01',
            '2029-05-01',
          ),
          cred(
            'CR-coach-asst-4',
            'emergency',
            'CPR/AED and first aid',
            'First-aid provider (fictional)',
            '2025-07-01',
            '2027-07-01',
          ),
        ],
        screening: {
          state: 'completed',
          reviewOn: '2028-07-01',
          provider: 'District screening office (fictional)',
        },
        onboarding: onboard(4),
        availability: ['Mon–Fri 15:00–18:00'],
      },
      {
        id: 'st-ortiz',
        name: 'Jamie Ortiz',
        role: 'volunteerCoach',
        engagement: 'volunteer',
        relationship: 'active',
        groups: ['Boys G3', 'Boys G4'],
        backupFor: [],
        credentials: [
          cred(
            'CR-st-ortiz-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2027-06-10',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
          cred(
            'CR-st-ortiz-2',
            'safeguarding',
            'Youth protection course',
            'Safeguarding provider (fictional)',
            '2027-06-05',
            '2028-06-05',
            'unreviewed',
          ),
          cred(
            'CR-st-ortiz-3',
            'emergency',
            'CPR/AED and first aid',
            'First-aid provider (fictional)',
            '2027-05-20',
            '2029-05-20',
          ),
        ],
        screening: { state: 'pending', reviewOn: null, provider: 'District screening office (fictional)' },
        onboarding: onboard(2),
        availability: ['Tue/Thu 15:30–18:00', 'Sat 07:00–12:00'],
      },
      {
        id: 'st-bell',
        name: 'Marcus Bell',
        role: 'strengthCoach',
        engagement: 'contract',
        relationship: 'active',
        groups: [],
        backupFor: ['Boys G3', 'Boys G4'],
        credentials: [
          cred(
            'CR-st-bell-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2026-09-01',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
          cred(
            'CR-st-bell-2',
            'safeguarding',
            'Youth protection course',
            'Safeguarding provider (fictional)',
            '2026-09-01',
            '2027-09-01',
          ),
          cred(
            'CR-st-bell-3',
            'strength',
            'Strength and conditioning certification',
            'S&C certifying body (fictional)',
            '2023-01-15',
            null,
          ),
          cred(
            'CR-st-bell-4',
            'emergency',
            'CPR/AED and first aid',
            'First-aid provider (fictional)',
            '2025-08-01',
            '2027-08-01',
          ),
        ],
        screening: {
          state: 'reviewDue',
          reviewOn: '2027-07-01',
          provider: 'District screening office (fictional)',
        },
        onboarding: onboard(4),
        availability: ['Mon/Wed 15:00–17:00'],
      },
      {
        id: 'st-shah',
        name: 'Priya Shah',
        role: 'athleticTrainer',
        engagement: 'external',
        relationship: 'active',
        groups: [],
        backupFor: [],
        credentials: [
          cred(
            'CR-st-shah-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2026-08-15',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
          cred(
            'CR-st-shah-2',
            'clinical',
            'Athletic trainer licence',
            'State licensing board (fictional)',
            '2025-01-01',
            '2027-12-31',
          ),
          cred(
            'CR-st-shah-3',
            'emergency',
            'Emergency cardiac care',
            'First-aid provider (fictional)',
            '2026-03-01',
            '2028-03-01',
          ),
        ],
        screening: {
          state: 'completed',
          reviewOn: '2028-08-15',
          provider: 'Clinic credentialing office (fictional)',
        },
        onboarding: onboard(3),
        availability: ['Tue/Thu 15:00–18:00', 'Meet days'],
      },
      {
        id: 'st-fox',
        name: 'Lena Fox',
        role: 'teamAdmin',
        engagement: 'employee',
        relationship: 'active',
        groups: [],
        backupFor: [],
        credentials: [
          cred(
            'CR-st-fox-1',
            'orientation',
            'Program orientation',
            'Empower Athletics (fictional)',
            '2026-08-01',
            null,
            'verified',
            'submitted',
            'Program policy: no expiry (fictional)',
          ),
        ],
        screening: { state: 'notOnFile', reviewOn: null, provider: null },
        onboarding: onboard(4),
        availability: ['Mon–Fri 09:00–15:00'],
      },
      {
        id: 'st-hart',
        name: 'Sam Hart',
        role: 'driver',
        engagement: 'external',
        relationship: 'pending',
        groups: [],
        backupFor: [],
        credentials: [
          cred(
            'CR-st-hart-1',
            'driver',
            'Commercial driver licence',
            'State motor vehicles (fictional)',
            '2024-02-01',
            '2028-02-01',
            'unreviewed',
            'incomplete',
          ),
        ],
        screening: { state: 'pending', reviewOn: null, provider: 'District transportation (fictional)' },
        onboarding: onboard(0),
        availability: ['Meet days'],
      },
    ],
    delegations: [
      {
        id: 'DEL-1',
        to: 'coach-asst',
        scope: 'raceTiming',
        start: '2027-07-10',
        end: '2027-07-31',
        purpose: 'Time trials while the head coach runs the girls race',
        by: H,
        at: '2027-07-09T15:00:00.000Z',
      },
    ],
  };
}
