// 011-TA.6 Documents & Agreements (EOS-TA-013), coach and staff side only (founder ruling): family
// submissions, signatures and consents appear as recorded placeholders; nothing is uploaded, signed, sent or
// verified outside the app. A document requirement exists apart from the evidence that satisfies it, and
// submission, completeness, verification and acceptance are separate steps. Signatures complete is not an
// effective agreement; consent is purpose-specific; a family relationship grants no authority by itself.
// TA-013 keeps the shared document lifecycle; acceptance belongs to the originating authority (the head
// coach stands in and records the reference). No composite document readiness score. Fictional records.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}

// ---------- Registry ----------

export type Classification =
  | 'organizational'
  | 'registration'
  | 'agreement'
  | 'medicalAdmin'
  | 'clinical'
  | 'financial'
  | 'equipment'
  | 'travel'
  | 'competition'
  | 'staff'
  | 'facility'
  | 'safeguarding';
export const CLASS_LABEL: Readonly<Record<Classification, string>> = {
  organizational: 'Organizational',
  registration: 'Registration',
  agreement: 'Agreement',
  medicalAdmin: 'Medical administrative',
  clinical: 'Clinical',
  financial: 'Financial',
  equipment: 'Equipment',
  travel: 'Travel',
  competition: 'Competition',
  staff: 'Staff',
  facility: 'Facility',
  safeguarding: 'Safeguarding',
};
export type Sensitivity = 'standard' | 'restricted' | 'confidential';
export const SENSITIVITY: Readonly<Record<Classification, Sensitivity>> = {
  organizational: 'standard',
  registration: 'standard',
  agreement: 'standard',
  medicalAdmin: 'restricted',
  clinical: 'confidential',
  financial: 'restricted',
  equipment: 'standard',
  travel: 'standard',
  competition: 'standard',
  staff: 'restricted',
  facility: 'standard',
  safeguarding: 'confidential',
};

export type VersionState = 'draft' | 'review' | 'authorized' | 'published' | 'superseded';
export const VERSION_LABEL: Readonly<Record<VersionState, string>> = {
  draft: 'Draft',
  review: 'Under review',
  authorized: 'Authorized',
  published: 'Published',
  superseded: 'Superseded',
};
export interface DocVersion {
  readonly v: string;
  readonly state: VersionState;
  readonly note: string;
  readonly history: readonly Event[];
}
export type RecordState = 'active' | 'inactive' | 'archived' | 'dispositionReview' | 'disposed';
export const RECORD_LABEL: Readonly<Record<RecordState, string>> = {
  active: 'Active',
  inactive: 'Inactive',
  archived: 'Archived',
  dispositionReview: 'Disposition review',
  disposed: 'Authorized disposition recorded',
};
export interface DocDefinition {
  readonly id: string;
  readonly name: string;
  readonly classification: Classification;
  /** Authority that owns the operational decision (TA-013 keeps the lifecycle only). */
  readonly owner: string;
  readonly custodian: string;
  readonly versions: readonly DocVersion[];
  /** Retention policy reference; null = not verified (never hard-coded). */
  readonly retention: string | null;
  readonly hold: boolean;
  readonly record: RecordState;
  readonly history: readonly Event[];
}

// ---------- Requirements and instances ----------

export type Contributor = 'guardian' | 'athlete' | 'staff';
export const CONTRIBUTOR_LABEL: Readonly<Record<Contributor, string>> = {
  guardian: 'Authorized guardian',
  athlete: 'Athlete',
  staff: 'Staff member',
};
export type Verifier = 'coach' | 'clinical' | 'issuer';
export const VERIFIER_LABEL: Readonly<Record<Verifier, string>> = {
  coach: 'Head coach review',
  clinical: 'Restricted professional review',
  issuer: 'Issuer confirmation',
};
/** Days of validity; 'none' = no expiry under the source policy; null = validity not established. */
export type Validity = number | 'none' | null;

export interface DocRequirement {
  readonly id: string;
  readonly name: string;
  readonly definitionId: string;
  readonly version: string;
  readonly source: string;
  readonly applies: readonly string[];
  readonly contributor: Contributor;
  readonly verifier: Verifier;
  readonly due: string;
  readonly validity: Validity;
  readonly dependency: string;
  readonly state: 'draft' | 'published' | 'cancelled';
  readonly history: readonly Event[];
}

export type InstState =
  | 'requested'
  | 'submitted'
  | 'incomplete'
  | 'awaitingReview'
  | 'verificationPending'
  | 'verified'
  | 'correction'
  | 'accepted'
  | 'rejected'
  | 'disputed'
  | 'expired';
export const INST_LABEL: Readonly<Record<InstState, string>> = {
  requested: 'Requested',
  submitted: 'Submitted (recorded)',
  incomplete: 'Incomplete',
  awaitingReview: 'Awaiting review',
  verificationPending: 'Verification pending',
  verified: 'Verified evidence',
  correction: 'Correction required',
  accepted: 'Accepted',
  rejected: 'Rejected',
  disputed: 'Disputed',
  expired: 'Expired',
};
export interface Verification extends Stamp {
  readonly method: string;
  readonly scope: string;
  readonly limitation: string;
  readonly reference: string | null;
}
export interface DocInstance {
  readonly id: string;
  readonly requirementId: string;
  readonly subject: string;
  readonly version: string;
  readonly state: InstState;
  readonly files: readonly { readonly name: string; readonly at: string }[];
  readonly verification: Verification | null;
  readonly acceptance: (Stamp & { readonly reference: string }) | null;
  readonly effective: string | null;
  readonly expires: string | null;
  readonly exemption: 'requested' | 'granted' | null;
  readonly renewalOf: string | null;
  readonly history: readonly Event[];
}

// ---------- Agreements ----------

export type AgrState =
  | 'draft'
  | 'review'
  | 'presented'
  | 'awaiting'
  | 'partial'
  | 'signaturesComplete'
  | 'effective'
  | 'amended'
  | 'expired'
  | 'terminated'
  | 'disputed';
export const AGR_LABEL: Readonly<Record<AgrState, string>> = {
  draft: 'Draft',
  review: 'Under review',
  presented: 'Approved for presentation',
  awaiting: 'Awaiting signatures',
  partial: 'Partially signed',
  signaturesComplete: 'Signature evidence complete',
  effective: 'Effective (recorded)',
  amended: 'Amended',
  expired: 'Expired',
  terminated: 'Terminated',
  disputed: 'Disputed',
};
export type SigMethod = 'typed' | 'drawn' | 'provider' | 'uploaded' | 'wetInk';
export const SIG_LABEL: Readonly<Record<SigMethod, string>> = {
  typed: 'Typed signature (placeholder)',
  drawn: 'Drawn signature (placeholder)',
  provider: 'Electronic signing provider (not integrated)',
  uploaded: 'Uploaded signed document (source review required)',
  wetInk: 'Wet-ink signature reference',
};
export type Authority = 'verified' | 'pending' | 'notEstablished';
export const AUTHORITY_LABEL: Readonly<Record<Authority, string>> = {
  verified: 'Authority verified',
  pending: 'Authority pending verification',
  notEstablished: 'Authority not established',
};
export interface Party {
  readonly id: string;
  readonly role: 'athlete' | 'guardian' | 'organization' | 'additional';
  readonly name: string;
  readonly authority: Authority;
  readonly authorityRef: string | null;
  readonly signature: (Stamp & { readonly method: SigMethod; readonly version: string }) | null;
}
export interface Agreement {
  readonly id: string;
  readonly ref: string;
  readonly name: string;
  readonly definitionId: string;
  readonly version: string;
  readonly sequence: 'sequential' | 'parallel';
  readonly parties: readonly Party[];
  readonly conditions: readonly { readonly id: string; readonly text: string; readonly met: Stamp | null }[];
  readonly state: AgrState;
  readonly disposition: (Stamp & { readonly reference: string }) | null;
  readonly supersedes: string | null;
  readonly history: readonly Event[];
}

// ---------- Consent and family authority ----------

export type Purpose = 'participation' | 'travel' | 'media' | 'dataSharing' | 'wearable' | 'research' | 'nil';
export const PURPOSE_LABEL: Readonly<Record<Purpose, string>> = {
  participation: 'Participation',
  travel: 'Travel',
  media: 'Media use',
  dataSharing: 'Data sharing',
  wearable: 'Wearable integration',
  research: 'Research participation',
  nil: 'Commercial NIL use',
};
export type ConsentState = 'requested' | 'granted' | 'declined' | 'withdrawn';
export interface Consent {
  readonly id: string;
  readonly subject: string;
  readonly grantor: string;
  readonly authority: Authority;
  readonly purpose: Purpose;
  readonly scope: string;
  readonly notice: string;
  readonly expires: string | null;
  readonly state: ConsentState;
  readonly dependencies: readonly string[];
  readonly withdrawal: (Stamp & { readonly reason: string; readonly reviewed: Stamp | null }) | null;
  readonly history: readonly Event[];
}
export type Capability = 'access' | 'sign' | 'consent' | 'contribute';
export const CAP_LABEL: Readonly<Record<Capability, string>> = {
  access: 'Document access',
  sign: 'Signing authority',
  consent: 'Consent authority',
  contribute: 'Information contribution',
};
export type CapState = 'authorized' | 'pending' | 'none';
export interface FamilyLink {
  readonly id: string;
  readonly athlete: string;
  readonly person: string;
  readonly relationship: 'verified' | 'pending';
  readonly caps: Readonly<Record<Capability, CapState>>;
}

// ---------- Forms ----------

export type FieldType =
  | 'shortText'
  | 'longText'
  | 'number'
  | 'date'
  | 'single'
  | 'multi'
  | 'checkbox'
  | 'fileRef'
  | 'identityRef'
  | 'address'
  | 'info'
  | 'signature'
  | 'consent'
  | 'readOnly';
export const FIELD_LABEL: Readonly<Record<FieldType, string>> = {
  shortText: 'Short text',
  longText: 'Long text',
  number: 'Number',
  date: 'Date and time',
  single: 'Single selection',
  multi: 'Multiple selection',
  checkbox: 'Checkbox',
  fileRef: 'File reference',
  identityRef: 'Identity reference',
  address: 'Address',
  info: 'Information section',
  signature: 'Signature request (governed workflow)',
  consent: 'Consent request (governed workflow)',
  readOnly: 'Read-only source field',
};
export interface FormField {
  readonly id: string;
  readonly label: string;
  readonly type: FieldType;
  readonly required: boolean;
  readonly options?: readonly string[];
  readonly when: { readonly field: string; readonly equals: string } | null;
}
export interface FormDraft {
  readonly id: string;
  readonly name: string;
  readonly definitionId: string;
  readonly fields: readonly FormField[];
}

export interface DocumentBook {
  readonly id: 'documents';
  readonly definitions: readonly DocDefinition[];
  readonly requirements: readonly DocRequirement[];
  readonly instances: readonly DocInstance[];
  readonly agreements: readonly Agreement[];
  readonly consents: readonly Consent[];
  readonly family: readonly FamilyLink[];
  readonly forms: readonly FormDraft[];
  /** Fictional birth dates for age-transition review. */
  readonly births: Readonly<Record<string, string>>;
  /** Organization-configured review age; null = not configured. Never a universal threshold. */
  readonly reviewAge: number | null;
  readonly ageReviews: Readonly<Record<string, Stamp>>;
}

// ---------- Helpers ----------

const day = (iso: string) => iso.slice(0, 10);
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}
const head = (role: string, what: string) => {
  if (role !== 'head') throw new RecordError('doc.role', `Only the head coach ${what} in this review build.`);
};
const need = (v: string, code: string, msg: string) => {
  if (!v.trim()) throw new RecordError(code, msg);
};

export function definition(b: DocumentBook, id: string) {
  const d = b.definitions.find((x) => x.id === id);
  if (!d) throw new RecordError('doc.none', 'No such document.');
  return d;
}
export function publishedVersion(d: DocDefinition) {
  return d.versions.find((v) => v.state === 'published')?.v ?? null;
}
export function requirementOf(b: DocumentBook, i: DocInstance) {
  return b.requirements.find((r) => r.id === i.requirementId);
}

/** Effective state on a date: accepted evidence past its expiry is expired (the record is unchanged). */
export function instState(i: DocInstance, today: string): InstState {
  if (i.state === 'accepted' && i.expires && i.expires < today) return 'expired';
  return i.state;
}
/** Validity of an accepted instance: current, expired, unknown (never treated as permanent) or no expiry. */
export function validityOf(b: DocumentBook, i: DocInstance, today: string) {
  if (i.state !== 'accepted') return 'notAccepted' as const;
  const r = requirementOf(b, i);
  if (r?.validity === 'none') return 'noExpiry' as const;
  if (!i.expires) return 'unknown' as const;
  return i.expires < today ? ('expired' as const) : ('current' as const);
}

const SUBMITTED: readonly InstState[] = [
  'submitted',
  'incomplete',
  'awaitingReview',
  'verificationPending',
  'verified',
  'correction',
  'accepted',
  'rejected',
  'disputed',
];
const live = (b: DocumentBook) =>
  b.instances.filter(
    (i) => b.requirements.find((r) => r.id === i.requirementId)?.state === 'published' && !i.renewalOf,
  );
/** Instances that count against a requirement: published, not exempted, the latest renewal for a subject. */
export function applicable(b: DocumentBook) {
  const latest = new Map<string, DocInstance>();
  for (const i of b.instances) {
    if (b.requirements.find((r) => r.id === i.requirementId)?.state !== 'published') continue;
    const k = `${i.requirementId}:${i.subject}`;
    if (!latest.has(k) || i.renewalOf) latest.set(k, i);
  }
  return [...latest.values()].filter((i) => i.exemption !== 'granted');
}

/** Document portfolio counts (TA-013 §6). Renewals may overlap accepted requirements. */
export function portfolio(b: DocumentBook, today: string) {
  const a = applicable(b);
  const st = (i: DocInstance) => instState(i, today);
  return {
    applicable: a.length,
    accepted: a.filter((i) => st(i) === 'accepted').length,
    awaitingSubmission: a.filter((i) => st(i) === 'requested').length,
    awaitingVerification: a.filter((i) =>
      ['submitted', 'awaitingReview', 'verificationPending', 'verified'].includes(st(i)),
    ).length,
    correction: a.filter((i) => ['correction', 'incomplete'].includes(st(i))).length,
    renewals: live(b).filter(
      (i) =>
        st(i) === 'accepted' &&
        i.expires !== null &&
        daysBetween(today, i.expires) <= 30 &&
        !b.instances.some((x) => x.renewalOf === i.id),
    ).length,
    exempt: b.instances.filter((i) => i.exemption === 'granted').length,
  };
}

/** Fourteen independent document dimensions (TA-013 §6.1). Never combined into one score. */
export function documentDims(b: DocumentBook, today: string) {
  const a = applicable(b);
  const st = (i: DocInstance) => instState(i, today);
  const submitted = a.filter((i) => SUBMITTED.includes(st(i)) || st(i) === 'expired');
  const reviewed = submitted.filter((i) => !['submitted'].includes(st(i)));
  const current = (i: DocInstance) => {
    const d = b.definitions.find(
      (x) => x.id === b.requirements.find((r) => r.id === i.requirementId)?.definitionId,
    );
    return d ? publishedVersion(d) === i.version : false;
  };
  const agrOpen = b.agreements.filter((g) => !['draft', 'review', 'amended', 'terminated'].includes(g.state));
  const accepted = a.filter((i) => i.state === 'accepted');
  return [
    {
      id: 'identity',
      label: 'Identity',
      v: b.definitions.length,
      n: null,
      unit: 'documents with a persistent identity',
    },
    {
      id: 'applicability',
      label: 'Applicability',
      v: a.length,
      n: null,
      unit: `requirement instances across ${b.requirements.filter((r) => r.state === 'published').length} published requirements`,
    },
    {
      id: 'ownership',
      label: 'Ownership',
      v: b.definitions.filter((d) => d.owner && d.custodian).length,
      n: b.definitions.length,
      unit: 'documents with an owner and custodian recorded',
    },
    {
      id: 'classification',
      label: 'Classification',
      v: b.definitions.filter((d) => SENSITIVITY[d.classification] !== 'standard').length,
      n: null,
      unit: 'restricted or confidential document types',
    },
    {
      id: 'version',
      label: 'Version',
      v: submitted.filter(current).length,
      n: submitted.length,
      unit: 'submissions on the current published version',
    },
    {
      id: 'submission',
      label: 'Submission',
      v: submitted.length,
      n: a.length,
      unit: 'requirements with something received',
    },
    {
      id: 'completeness',
      label: 'Completeness',
      v: reviewed.filter((i) => st(i) !== 'incomplete').length,
      n: reviewed.length,
      unit: 'reviewed submissions with required information present',
    },
    {
      id: 'authenticity',
      label: 'Authenticity',
      v: submitted.filter((i) => i.verification?.method).length,
      n: submitted.length,
      unit: 'submissions with a recorded verification method',
    },
    {
      id: 'verification',
      label: 'Verification',
      v: submitted.filter((i) => ['verified', 'accepted', 'expired'].includes(st(i))).length,
      n: submitted.length,
      unit: 'submissions with verified evidence',
    },
    {
      id: 'signature',
      label: 'Signature',
      v: agrOpen.filter((g) => ['signaturesComplete', 'effective', 'expired'].includes(g.state)).length,
      n: agrOpen.length,
      unit: 'agreements with signature evidence complete',
    },
    {
      id: 'consent',
      label: 'Consent',
      v: b.consents.filter((c) => consentCurrent(c, today)).length,
      n: b.consents.length,
      unit: 'purpose-specific consents currently granted',
    },
    {
      id: 'acceptance',
      label: 'Acceptance',
      v: a.filter((i) => st(i) === 'accepted').length,
      n: a.length,
      unit: 'requirements accepted by the originating authority',
    },
    {
      id: 'validity',
      label: 'Validity',
      v: accepted.filter((i) => ['current', 'noExpiry'].includes(validityOf(b, i, today))).length,
      n: accepted.length,
      unit: 'accepted evidence with an established, current validity',
    },
    {
      id: 'retention',
      label: 'Retention',
      v: b.definitions.filter((d) => d.retention).length,
      n: b.definitions.length,
      unit: 'document types with a verified retention policy',
    },
  ];
}

// ---------- Registry actions ----------

function putDef(b: DocumentBook, d: DocDefinition): DocumentBook {
  return { ...b, definitions: b.definitions.map((x) => (x.id === d.id ? d : x)) };
}

export function createDefinition(
  b: DocumentBook,
  f: { name: string; classification: Classification; owner: string; custodian: string },
  s: Stamp,
): DocumentBook {
  need(f.name, 'doc.name', 'Name the document.');
  need(f.owner, 'doc.owner', 'Record the owning authority.');
  const n = Math.max(0, ...b.definitions.map((d) => Number(d.id.slice(-6)) || 0)) + 1;
  const id = `EOS-DOC-${String(n).padStart(6, '0')}`;
  const ev = { action: 'Document identity created', ...s };
  return {
    ...b,
    definitions: [
      ...b.definitions,
      {
        id,
        name: f.name.trim(),
        classification: f.classification,
        owner: f.owner.trim(),
        custodian: f.custodian.trim() || 'Head coach (custodian)',
        versions: [{ v: '1.0', state: 'draft', note: 'Initial draft', history: [ev] }],
        retention: null,
        hold: false,
        record: 'active',
        history: [ev],
      },
    ],
  };
}

/** Rename keeps the identity: the id never changes with the name or file. */
export function renameDefinition(b: DocumentBook, id: string, name: string, s: Stamp): DocumentBook {
  need(name, 'doc.name', 'Name the document.');
  const d = definition(b, id);
  return putDef(b, {
    ...d,
    name: name.trim(),
    history: [...d.history, { action: 'Renamed', note: `${d.name} → ${name.trim()}`, ...s }],
  });
}

export function classify(
  b: DocumentBook,
  id: string,
  c: Classification,
  role: string,
  s: Stamp,
): DocumentBook {
  head(role, 'changes a classification');
  const d = definition(b, id);
  return putDef(b, {
    ...d,
    classification: c,
    history: [
      ...d.history,
      {
        action: 'Classification changed',
        note: `${CLASS_LABEL[d.classification]} → ${CLASS_LABEL[c]}`,
        ...s,
      },
    ],
  });
}

export function draftVersion(b: DocumentBook, id: string, v: string, note: string, s: Stamp): DocumentBook {
  need(v, 'ver.v', 'Give the version label.');
  const d = definition(b, id);
  if (d.versions.some((x) => x.v === v.trim()))
    throw new RecordError('ver.dup', 'That version already exists; published versions never change.');
  if (d.versions.some((x) => ['draft', 'review', 'authorized'].includes(x.state)))
    throw new RecordError('ver.open', 'Finish or publish the open revision first.');
  return putDef(b, {
    ...d,
    versions: [
      ...d.versions,
      { v: v.trim(), state: 'draft', note: note.trim(), history: [{ action: 'Draft revision', ...s }] },
    ],
  });
}

const VERSION_STEP: Partial<Record<VersionState, VersionState>> = {
  draft: 'review',
  review: 'authorized',
  authorized: 'published',
};
/** Authorization needs the head coach; publishing supersedes the previous published version. */
export function advanceVersion(b: DocumentBook, id: string, v: string, role: string, s: Stamp): DocumentBook {
  const d = definition(b, id);
  const ver = d.versions.find((x) => x.v === v);
  const next = ver ? VERSION_STEP[ver.state] : undefined;
  if (!ver || !next) throw new RecordError('ver.step', 'This version cannot move forward.');
  if (next === 'authorized' || next === 'published') head(role, 'authorizes and publishes versions');
  return putDef(b, {
    ...d,
    versions: d.versions.map((x) =>
      x.v === v
        ? { ...x, state: next, history: [...x.history, { action: VERSION_LABEL[next], ...s }] }
        : next === 'published' && x.state === 'published'
          ? {
              ...x,
              state: 'superseded',
              history: [...x.history, { action: `Superseded by ${v}`, ...s }],
            }
          : x,
    ),
  });
}

/** Instances on an older version keep it; a new version never silently alters them (TA13-AT030). */
export function versionImpact(b: DocumentBook, id: string, v: string) {
  const reqs = b.requirements.filter((r) => r.definitionId === id).map((r) => r.id);
  const inst = b.instances.filter((i) => reqs.includes(i.requirementId) && i.version !== v);
  return {
    existing: inst.length,
    review: inst.filter((i) => ['submitted', 'awaitingReview', 'verificationPending'].includes(i.state))
      .length,
    completed: inst.filter((i) => ['verified', 'accepted'].includes(i.state)).length,
  };
}

const RECORD_STEP: Partial<Record<RecordState, RecordState>> = {
  active: 'inactive',
  inactive: 'archived',
  archived: 'dispositionReview',
};
export function setRetention(b: DocumentBook, id: string, ref: string, role: string, s: Stamp): DocumentBook {
  head(role, 'records retention policy references');
  need(ref, 'ret.ref', 'Record the verified policy reference.');
  const d = definition(b, id);
  return putDef(b, {
    ...d,
    retention: ref.trim(),
    history: [...d.history, { action: 'Retention policy reference recorded', note: ref.trim(), ...s }],
  });
}
export function setHold(b: DocumentBook, id: string, on: boolean, reason: string, role: string, s: Stamp) {
  head(role, 'places or releases legal holds');
  if (on) need(reason, 'hold.reason', 'Give the authorized hold reference.');
  const d = definition(b, id);
  return putDef(b, {
    ...d,
    hold: on,
    history: [...d.history, { action: on ? 'Legal hold placed' : 'Legal hold released', note: reason, ...s }],
  });
}
export function advanceRecord(b: DocumentBook, id: string, role: string, s: Stamp): DocumentBook {
  const d = definition(b, id);
  const next = RECORD_STEP[d.record];
  if (!next) throw new RecordError('rec.step', 'No further records step.');
  if (d.hold && next !== 'inactive')
    throw new RecordError('rec.hold', 'A legal hold overrides ordinary archive and disposition.');
  if (next === 'dispositionReview') head(role, 'opens disposition review');
  return putDef(b, {
    ...d,
    record: next,
    history: [...d.history, { action: RECORD_LABEL[next], ...s }],
  });
}
/** Disposition: verified policy, no hold, head coach, and a recorded authorization. Nothing is deleted here. */
export function recordDisposition(b: DocumentBook, id: string, ref: string, role: string, s: Stamp) {
  head(role, 'records an authorized disposition');
  const d = definition(b, id);
  if (d.record !== 'dispositionReview') throw new RecordError('disp.state', 'Open disposition review first.');
  if (d.hold) throw new RecordError('rec.hold', 'A legal hold overrides ordinary archive and disposition.');
  if (!d.retention)
    throw new RecordError('disp.policy', 'No verified retention policy: disposition cannot be recorded.');
  need(ref, 'disp.ref', 'Record the disposition authorization reference.');
  return putDef(b, {
    ...d,
    record: 'disposed',
    history: [...d.history, { action: 'Authorized disposition recorded', note: ref.trim(), ...s }],
  });
}

// ---------- Requirement and instance actions ----------

function putInst(b: DocumentBook, i: DocInstance): DocumentBook {
  return { ...b, instances: b.instances.map((x) => (x.id === i.id ? i : x)) };
}
function inst(b: DocumentBook, id: string) {
  const i = b.instances.find((x) => x.id === id);
  if (!i) throw new RecordError('inst.none', 'No such document requirement.');
  return i;
}
const step = (i: DocInstance, state: InstState, action: string, s: Stamp, note?: string): DocInstance => ({
  ...i,
  state,
  history: [...i.history, { action, note, ...s }],
});

export function createRequirement(
  b: DocumentBook,
  f: {
    name: string;
    definitionId: string;
    source: string;
    applies: readonly string[];
    contributor: Contributor;
    verifier: Verifier;
    due: string;
    validity: Validity;
    dependency: string;
  },
  s: Stamp,
): DocumentBook {
  need(f.name, 'req.name', 'Name the requirement.');
  need(f.source, 'req.source', 'Record the source authority.');
  if (!f.applies.length) throw new RecordError('req.applies', 'Choose who the requirement applies to.');
  const d = definition(b, f.definitionId);
  const v = publishedVersion(d);
  if (!v) throw new RecordError('req.version', 'The document has no published version to require.');
  const id = `REQ-${b.requirements.length + 1}`;
  return {
    ...b,
    requirements: [
      ...b.requirements,
      {
        id,
        ...f,
        name: f.name.trim(),
        version: v,
        state: 'draft',
        history: [{ action: 'Draft requirement', ...s }],
      },
    ],
  };
}

/** Publishing resolves the named subjects into instances. Draft requests distribute nothing (TA13-AT038). */
export function publishRequirement(b: DocumentBook, id: string, role: string, s: Stamp): DocumentBook {
  head(role, 'publishes requirements');
  const r = b.requirements.find((x) => x.id === id);
  if (!r || r.state !== 'draft')
    throw new RecordError('req.state', 'Only a draft requirement can be published.');
  const made: DocInstance[] = r.applies.map((subject) => ({
    id: `DI-${r.id}-${subject}`,
    requirementId: r.id,
    subject,
    version: r.version,
    state: 'requested',
    files: [],
    verification: null,
    acceptance: null,
    effective: null,
    expires: null,
    exemption: null,
    renewalOf: null,
    history: [{ action: 'Requested (recorded; TA-012 sends notices)', ...s }],
  }));
  return {
    ...b,
    requirements: b.requirements.map((x) =>
      x.id === id ? { ...x, state: 'published', history: [...x.history, { action: 'Published', ...s }] } : x,
    ),
    instances: [...b.instances, ...made],
  };
}
export function cancelRequirement(b: DocumentBook, id: string, reason: string, role: string, s: Stamp) {
  head(role, 'cancels requirements');
  need(reason, 'req.reason', 'Give the reason.');
  return {
    ...b,
    requirements: b.requirements.map((x) =>
      x.id === id
        ? {
            ...x,
            state: 'cancelled' as const,
            history: [...x.history, { action: 'Cancelled', note: reason, ...s }],
          }
        : x,
    ),
  };
}

/** Records a submission received on behalf of the contributor. Prior files are kept (TA13-AT046). */
export function recordSubmission(b: DocumentBook, id: string, file: string, s: Stamp): DocumentBook {
  need(file, 'sub.file', 'Name the evidence received.');
  const i = inst(b, id);
  if (!['requested', 'incomplete', 'correction', 'rejected'].includes(i.state))
    throw new RecordError('sub.state', 'This requirement is not open for a submission.');
  const r = requirementOf(b, i);
  return putInst(b, {
    ...step(i, 'submitted', 'Submission recorded', s, file.trim()),
    version: r?.version ?? i.version,
    files: [...i.files, { name: file.trim(), at: s.at }],
  });
}

/** Completeness review: required information present or not. Not authenticity. */
export function reviewCompleteness(
  b: DocumentBook,
  id: string,
  complete: boolean,
  note: string,
  s: Stamp,
): DocumentBook {
  const i = inst(b, id);
  if (i.state !== 'submitted')
    throw new RecordError('comp.state', 'Only a new submission is reviewed for completeness.');
  if (!complete) need(note, 'comp.note', 'Say what is missing.');
  const r = requirementOf(b, i);
  const next: InstState = !complete
    ? 'incomplete'
    : r?.verifier === 'coach'
      ? 'awaitingReview'
      : 'verificationPending';
  return putInst(b, step(i, next, complete ? 'Complete: routed for review' : 'Incomplete', s, note));
}

/**
 * Verification records method, scope and limitations. Clinical and issuer verification is recorded from the
 * authorized source with a reference: a coach never verifies clinical evidence (TA13-AT050).
 */
export function verify(
  b: DocumentBook,
  id: string,
  f: { method: string; scope: string; limitation: string; reference: string },
  role: string,
  s: Stamp,
): DocumentBook {
  head(role, 'records verification');
  const i = inst(b, id);
  if (!['awaitingReview', 'verificationPending'].includes(i.state))
    throw new RecordError('ver.state', 'Nothing is awaiting verification.');
  need(f.method, 'ver.method', 'Record the verification method.');
  need(f.scope, 'ver.scope', 'Record what the verification covered.');
  const r = requirementOf(b, i);
  if (r?.verifier !== 'coach' && !f.reference.trim())
    throw new RecordError(
      'ver.reference',
      r?.verifier === 'clinical'
        ? 'Clinical evidence is verified by the authorized professional: record their reference.'
        : 'Record the issuer confirmation reference.',
    );
  if (i.history.some((h) => h.action === 'Submission recorded' && h.by === s.by) && r?.verifier === 'coach')
    throw new RecordError('ver.self', 'The person who recorded the submission does not verify it.');
  return putInst(b, {
    ...step(i, 'verified', 'Evidence verified', s, f.method),
    verification: {
      method: f.method.trim(),
      scope: f.scope.trim(),
      limitation: f.limitation.trim(),
      reference: f.reference.trim() || null,
      ...s,
    },
  });
}

export function requestCorrection(b: DocumentBook, id: string, reason: string, s: Stamp): DocumentBook {
  need(reason, 'corr.reason', 'Say what needs correcting.');
  const i = inst(b, id);
  if (!['submitted', 'awaitingReview', 'verificationPending', 'verified', 'disputed'].includes(i.state))
    throw new RecordError('corr.state', 'Nothing to correct.');
  return putInst(b, step(i, 'correction', 'Correction required', s, reason));
}
export function dispute(b: DocumentBook, id: string, reason: string, s: Stamp): DocumentBook {
  need(reason, 'disp.reason', 'Record the dispute.');
  const i = inst(b, id);
  if (!['verified', 'accepted', 'rejected', 'awaitingReview', 'verificationPending'].includes(i.state))
    throw new RecordError('disp.state', 'Nothing to dispute.');
  return putInst(b, step(i, 'disputed', 'Disputed: routed to authorized review', s, reason));
}
export function returnToReview(b: DocumentBook, id: string, role: string, s: Stamp): DocumentBook {
  head(role, 'resolves disputes');
  const i = inst(b, id);
  if (i.state !== 'disputed') throw new RecordError('disp.state', 'Not disputed.');
  return putInst(b, { ...step(i, 'awaitingReview', 'Returned to review', s), verification: null });
}
export function reject(b: DocumentBook, id: string, reason: string, role: string, s: Stamp): DocumentBook {
  head(role, 'records rejection');
  need(reason, 'rej.reason', 'Give the reason.');
  const i = inst(b, id);
  if (['requested', 'accepted', 'rejected'].includes(i.state))
    throw new RecordError('rej.state', 'Nothing to reject.');
  return putInst(b, step(i, 'rejected', 'Rejected', s, reason));
}

/**
 * Acceptance belongs to the originating authority (TA-002, TA-003, TA-006…); the head coach stands in and
 * records its reference. Only verified evidence is accepted, and acceptance clears no one to participate.
 */
export function accept(b: DocumentBook, id: string, ref: string, role: string, s: Stamp): DocumentBook {
  head(role, 'records acceptance');
  need(ref, 'acc.ref', 'Record the originating authority reference.');
  const i = inst(b, id);
  if (i.state !== 'verified') throw new RecordError('acc.state', 'Only verified evidence can be accepted.');
  const r = requirementOf(b, i);
  const effective = day(s.at);
  const expires = typeof r?.validity === 'number' ? addDays(effective, r.validity) : null;
  return putInst(b, {
    ...step(i, 'accepted', 'Accepted (originating authority)', s, ref),
    acceptance: { reference: ref.trim(), ...s },
    effective,
    expires,
  });
}

export function requestExemption(b: DocumentBook, id: string, reason: string, s: Stamp): DocumentBook {
  need(reason, 'ex.reason', 'Give the reason.');
  const i = inst(b, id);
  if (i.state === 'accepted') throw new RecordError('ex.state', 'Already accepted.');
  return putInst(b, {
    ...i,
    exemption: 'requested',
    history: [...i.history, { action: 'Exemption requested (recorded)', note: reason, ...s }],
  });
}
/** An exemption needs an authorized disposition; it is never acceptance (TA13-AT034). */
export function grantExemption(b: DocumentBook, id: string, ref: string, role: string, s: Stamp) {
  head(role, 'records exemption dispositions');
  need(ref, 'ex.ref', 'Record the authorizing reference.');
  const i = inst(b, id);
  if (i.exemption !== 'requested') throw new RecordError('ex.none', 'No exemption was requested.');
  return putInst(b, {
    ...i,
    exemption: 'granted',
    history: [...i.history, { action: 'Exemption authorized', note: ref, ...s }],
  });
}

/** Renewal starts a new instance; the existing validity is never extended (TA13-AT082). */
export function startRenewal(b: DocumentBook, id: string, s: Stamp): DocumentBook {
  const i = inst(b, id);
  if (i.state !== 'accepted') throw new RecordError('ren.state', 'Only accepted evidence is renewed.');
  if (b.instances.some((x) => x.renewalOf === id))
    throw new RecordError('ren.dup', 'A renewal is already open.');
  const r = requirementOf(b, i);
  const n = b.instances.filter((x) => x.requirementId === i.requirementId && x.subject === i.subject).length;
  return {
    ...b,
    instances: [
      ...b.instances,
      {
        ...i,
        id: `${i.id}-R${n}`,
        version: r?.version ?? i.version,
        state: 'requested',
        files: [],
        verification: null,
        acceptance: null,
        effective: null,
        expires: null,
        exemption: null,
        renewalOf: i.id,
        history: [
          {
            action: 'Renewal requested',
            note: `Current evidence still expires ${i.expires ?? 'unknown'}`,
            ...s,
          },
        ],
      },
    ],
  };
}

// ---------- Agreement actions ----------

function agr(b: DocumentBook, id: string) {
  const g = b.agreements.find((x) => x.id === id);
  if (!g) throw new RecordError('agr.none', 'No such agreement.');
  return g;
}
function putAgr(b: DocumentBook, g: Agreement): DocumentBook {
  return { ...b, agreements: b.agreements.map((x) => (x.id === g.id ? g : x)) };
}
const AGR_STEP: Partial<Record<AgrState, AgrState>> = {
  draft: 'review',
  review: 'presented',
  presented: 'awaiting',
};
export function advanceAgreement(b: DocumentBook, id: string, role: string, s: Stamp): DocumentBook {
  const g = agr(b, id);
  const next = AGR_STEP[g.state];
  if (!next) throw new RecordError('agr.step', 'Signatures and disposition move this agreement now.');
  if (next === 'presented') head(role, 'approves agreements for presentation');
  return putAgr(b, { ...g, state: next, history: [...g.history, { action: AGR_LABEL[next], ...s }] });
}

/** Party authority is verified separately from relationship; a reference is recorded. */
export function verifyAuthority(
  b: DocumentBook,
  id: string,
  partyId: string,
  ref: string,
  role: string,
  s: Stamp,
): DocumentBook {
  head(role, 'records signing authority verification');
  need(ref, 'auth.ref', 'Record the authority evidence reference.');
  const g = agr(b, id);
  return putAgr(b, {
    ...g,
    parties: g.parties.map((p) =>
      p.id === partyId ? { ...p, authority: 'verified', authorityRef: ref.trim() } : p,
    ),
    history: [...g.history, { action: 'Signing authority verified', note: ref.trim(), ...s }],
  });
}

/**
 * Records signature evidence bound to the agreement version. Refused without verified authority, out of
 * sequence, or twice. All signatures complete is not an effective agreement (TA13-AT059).
 */
export function recordSignature(
  b: DocumentBook,
  id: string,
  partyId: string,
  method: SigMethod,
  s: Stamp,
): DocumentBook {
  const g = agr(b, id);
  if (!['awaiting', 'partial'].includes(g.state))
    throw new RecordError('sig.state', 'The agreement is not awaiting signatures.');
  const idx = g.parties.findIndex((p) => p.id === partyId);
  const p = g.parties[idx];
  if (!p) throw new RecordError('sig.party', 'No such party.');
  if (p.signature) throw new RecordError('sig.dup', 'This party has already signed this version.');
  if (p.authority !== 'verified')
    throw new RecordError(
      'sig.authority',
      `${p.name}: signing authority is not verified; signature refused.`,
    );
  if (g.sequence === 'sequential' && g.parties.slice(0, idx).some((x) => !x.signature))
    throw new RecordError('sig.order', 'Sequential signing: earlier signers come first.');
  const parties = g.parties.map((x) =>
    x.id === partyId ? { ...x, signature: { method, version: g.version, ...s } } : x,
  );
  const done = parties.every((x) => x.signature);
  return putAgr(b, {
    ...g,
    parties,
    state: done ? 'signaturesComplete' : 'partial',
    history: [...g.history, { action: `Signature evidence: ${p.name}`, note: SIG_LABEL[method], ...s }],
  });
}

export function setCondition(
  b: DocumentBook,
  id: string,
  condId: string,
  met: boolean,
  s: Stamp,
): DocumentBook {
  const g = agr(b, id);
  return putAgr(b, {
    ...g,
    conditions: g.conditions.map((c) => (c.id === condId ? { ...c, met: met ? s : null } : c)),
  });
}

/** Effectiveness is a recorded disposition: every signature and every condition, plus a reference. */
export function recordEffective(b: DocumentBook, id: string, ref: string, role: string, s: Stamp) {
  head(role, 'records agreement dispositions');
  need(ref, 'eff.ref', 'Record the authorized disposition reference.');
  const g = agr(b, id);
  if (g.state !== 'signaturesComplete')
    throw new RecordError('eff.sig', 'Signature evidence is not complete.');
  const open = g.conditions.filter((c) => !c.met);
  if (open.length)
    throw new RecordError('eff.cond', `Conditions outstanding: ${open.map((c) => c.text).join('; ')}.`);
  return putAgr(b, {
    ...g,
    state: 'effective',
    disposition: { reference: ref.trim(), ...s },
    history: [...g.history, { action: 'Effective (recorded disposition)', note: ref.trim(), ...s }],
  });
}

/** An amendment is a new version needing new signatures; the original keeps its signatures (TA13-AT058). */
export function amend(b: DocumentBook, id: string, version: string, note: string, s: Stamp): DocumentBook {
  need(version, 'amd.v', 'Give the amended version.');
  need(note, 'amd.note', 'Describe the amendment.');
  const g = agr(b, id);
  if (g.state !== 'effective') throw new RecordError('amd.state', 'Only an effective agreement is amended.');
  if (version.trim() === g.version) throw new RecordError('amd.v', 'Use a new version label.');
  const n = b.agreements.filter((x) => x.ref.startsWith(g.ref)).length;
  const old: Agreement = {
    ...g,
    state: 'amended',
    history: [...g.history, { action: `Amended by ${version.trim()}`, ...s }],
  };
  return {
    ...b,
    agreements: [
      ...b.agreements.map((x) => (x.id === id ? old : x)),
      {
        ...g,
        id: `${g.id}-A${n}`,
        ref: `${g.ref}-A${n}`,
        version: version.trim(),
        state: 'draft',
        parties: g.parties.map((p) => ({ ...p, signature: null })),
        conditions: g.conditions.map((c) => ({ ...c, met: null })),
        disposition: null,
        supersedes: g.id,
        history: [{ action: 'Amendment drafted', note: note.trim(), ...s }],
      },
    ],
  };
}

// ---------- Consent and family authority actions ----------

function putConsent(b: DocumentBook, c: Consent): DocumentBook {
  return { ...b, consents: b.consents.map((x) => (x.id === c.id ? c : x)) };
}
function consent(b: DocumentBook, id: string) {
  const c = b.consents.find((x) => x.id === id);
  if (!c) throw new RecordError('con.none', 'No such consent.');
  return c;
}
export function consentCurrent(c: Consent, today: string) {
  return c.state === 'granted' && (!c.expires || c.expires >= today);
}
/** Purpose-specific: consent for one purpose never covers another (TA13-AT071). */
export function consentCovers(b: DocumentBook, subject: string, purpose: Purpose, today: string) {
  return b.consents.some((c) => c.subject === subject && c.purpose === purpose && consentCurrent(c, today));
}

export function verifyConsentAuthority(b: DocumentBook, id: string, ref: string, role: string, s: Stamp) {
  head(role, 'records consent authority verification');
  need(ref, 'cauth.ref', 'Record the authority evidence reference.');
  const c = consent(b, id);
  return putConsent(b, {
    ...c,
    authority: 'verified',
    history: [...c.history, { action: 'Grantor authority verified', note: ref.trim(), ...s }],
  });
}
/** Records the grantor's decision (placeholder for the family experience). Granting needs verified authority. */
export function recordConsent(
  b: DocumentBook,
  id: string,
  decision: 'granted' | 'declined',
  s: Stamp,
): DocumentBook {
  const c = consent(b, id);
  if (c.state !== 'requested') throw new RecordError('con.state', 'No consent decision is pending.');
  if (decision === 'granted' && c.authority !== 'verified')
    throw new RecordError('con.authority', `${c.grantor}: consent authority is not verified; grant refused.`);
  return putConsent(b, {
    ...c,
    state: decision,
    history: [
      ...c.history,
      { action: decision === 'granted' ? 'Granted (recorded)' : 'Declined (recorded)', ...s },
    ],
  });
}
export function withdrawConsent(b: DocumentBook, id: string, reason: string, s: Stamp): DocumentBook {
  need(reason, 'wd.reason', 'Record the withdrawal.');
  const c = consent(b, id);
  if (c.state !== 'granted') throw new RecordError('wd.state', 'Only a granted consent is withdrawn.');
  return putConsent(b, {
    ...c,
    state: 'withdrawn',
    withdrawal: { reason: reason.trim(), reviewed: null, ...s },
    history: [...c.history, { action: 'Withdrawn (recorded)', note: reason.trim(), ...s }],
  });
}
/** Dependent activities are reviewed by their own authority; this records that review happened. */
export function reviewWithdrawal(b: DocumentBook, id: string, role: string, s: Stamp): DocumentBook {
  head(role, 'records withdrawal review');
  const c = consent(b, id);
  if (!c.withdrawal || c.withdrawal.reviewed) throw new RecordError('wd.none', 'No withdrawal to review.');
  return putConsent(b, {
    ...c,
    withdrawal: { ...c.withdrawal, reviewed: s },
    history: [...c.history, { action: 'Dependencies reviewed', ...s }],
  });
}

export function setCapability(
  b: DocumentBook,
  linkId: string,
  cap: Capability,
  state: CapState,
  role: string,
): DocumentBook {
  head(role, 'records family authority');
  const l = b.family.find((x) => x.id === linkId);
  if (!l) throw new RecordError('fam.none', 'No such family relationship.');
  if (state === 'authorized' && l.relationship !== 'verified')
    throw new RecordError('fam.rel', 'Verify the relationship before authorizing a capability.');
  return {
    ...b,
    family: b.family.map((x) => (x.id === linkId ? { ...x, caps: { ...x.caps, [cap]: state } } : x)),
  };
}
export function verifyRelationship(b: DocumentBook, linkId: string, role: string): DocumentBook {
  head(role, 'records relationship verification');
  return { ...b, family: b.family.map((x) => (x.id === linkId ? { ...x, relationship: 'verified' } : x)) };
}

/** Athletes reaching the organization's review age within the window. Nothing transfers automatically. */
export function ageTransitions(b: DocumentBook, today: string, days = 180) {
  if (b.reviewAge === null) return [];
  const age = b.reviewAge;
  return Object.entries(b.births)
    .map(([athlete, birth]) => {
      const date = `${Number(birth.slice(0, 4)) + age}${birth.slice(4)}`;
      return { athlete, date, days: daysBetween(today, date), reviewed: b.ageReviews[athlete] ?? null };
    })
    .filter((t) => t.days >= -30 && t.days <= days)
    .sort((x, y) => x.date.localeCompare(y.date));
}
export function recordAgeReview(b: DocumentBook, athlete: string, role: string, s: Stamp): DocumentBook {
  head(role, 'records age-transition reviews');
  return { ...b, ageReviews: { ...b.ageReviews, [athlete]: s } };
}

// ---------- Forms ----------

function putForm(b: DocumentBook, f: FormDraft): DocumentBook {
  return { ...b, forms: b.forms.map((x) => (x.id === f.id ? f : x)) };
}
function form(b: DocumentBook, id: string) {
  const f = b.forms.find((x) => x.id === id);
  if (!f) throw new RecordError('form.none', 'No such form.');
  return f;
}
export function addField(
  b: DocumentBook,
  formId: string,
  f: { label: string; type: FieldType; required: boolean },
): DocumentBook {
  need(f.label, 'field.label', 'Label the field.');
  const fm = form(b, formId);
  const n = Math.max(0, ...fm.fields.map((x) => Number(x.id.replace(/\D/g, '')) || 0)) + 1;
  return putForm(b, {
    ...fm,
    fields: [
      ...fm.fields,
      { id: `f${n}`, label: f.label.trim(), type: f.type, required: f.required, when: null },
    ],
  });
}
export function removeField(b: DocumentBook, formId: string, fieldId: string): DocumentBook {
  const fm = form(b, formId);
  if (fm.fields.some((x) => x.when?.field === fieldId))
    throw new RecordError('field.used', 'Other fields depend on this one; change their conditions first.');
  return putForm(b, { ...fm, fields: fm.fields.filter((x) => x.id !== fieldId) });
}
export function moveField(b: DocumentBook, formId: string, fieldId: string, dir: -1 | 1): DocumentBook {
  const fm = form(b, formId);
  const i = fm.fields.findIndex((x) => x.id === fieldId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= fm.fields.length) return b;
  const fields = [...fm.fields];
  [fields[i], fields[j]] = [fields[j], fields[i]];
  return putForm(b, { ...fm, fields });
}

/** Fields that apply to the answers given, resolved in order (a field hidden by its parent stays hidden). */
export function visibleFields(f: FormDraft, answers: Readonly<Record<string, string>>) {
  const shown = new Set<string>();
  for (const x of f.fields) {
    if (!x.when || (shown.has(x.when.field) && answers[x.when.field] === x.when.equals)) shown.add(x.id);
  }
  return f.fields.filter((x) => shown.has(x.id));
}
/** Hidden fields keep no stale responses (TA13-AT023). */
export function pruneAnswers(f: FormDraft, answers: Readonly<Record<string, string>>) {
  const keep = new Set(visibleFields(f, answers).map((x) => x.id));
  return Object.fromEntries(Object.entries(answers).filter(([k]) => keep.has(k)));
}
/** Required visible fields with no answer. Information and read-only fields need none. */
export function missingFields(f: FormDraft, answers: Readonly<Record<string, string>>) {
  return visibleFields(f, answers).filter(
    (x) => x.required && !['info', 'readOnly'].includes(x.type) && !(answers[x.id] ?? '').trim(),
  );
}
/** The draft definition as data, for inspection. Not a published form. */
export function formDefinition(f: FormDraft) {
  return {
    form: f.id,
    name: f.name,
    document: f.definitionId,
    state: 'draft',
    fields: f.fields.map((x) => ({
      id: x.id,
      type: x.type,
      label: x.label,
      required: x.required,
      ...(x.when ? { showWhen: x.when } : {}),
    })),
  };
}

// ---------- Planners ----------

export function collectionPlan(
  participants: number,
  perParticipant: number,
  accepted: number,
  review: number,
  correction: number,
) {
  const total = Math.max(0, participants) * Math.max(0, perParticipant);
  const a = Math.min(total, Math.max(0, accepted));
  const r = Math.min(total - a, Math.max(0, review));
  const c = Math.min(total - a - r, Math.max(0, correction));
  return {
    total,
    accepted: a,
    review: r,
    correction: c,
    missing: total - a - r - c,
    coverage: total ? Math.round((a / total) * 1000) / 10 : null,
    unresolved: total - a,
  };
}
export function versionImpactPlan(existing: number, reviewOnly: number, resign: number) {
  const e = Math.max(0, existing);
  const rv = Math.min(e, Math.max(0, reviewOnly));
  const rs = Math.min(e - rv, Math.max(0, resign));
  return { action: rv + rs, none: e - rv - rs, review: rv, resign: rs };
}
export function reviewCapacity(
  existing: number,
  incoming: number,
  minutes: number,
  reviewers: number,
  hours: number,
) {
  const demand = ((Math.max(0, existing) + Math.max(0, incoming)) * Math.max(0, minutes)) / 60;
  const capacity = Math.max(0, reviewers) * Math.max(0, hours);
  return {
    demand: Math.round(demand * 10) / 10,
    capacity: Math.round(capacity * 10) / 10,
    shortfall: Math.round(Math.max(0, demand - capacity) * 10) / 10,
    ratio: capacity ? Math.round((demand / capacity) * 100) : null,
  };
}
export function renewalPlan(planning: string, expires: string, lead: number) {
  const days = daysBetween(planning, expires);
  const prep = addDays(expires, -Math.max(0, lead));
  return { days, prep, inWindow: days >= 0 && days <= lead, expired: days < 0 };
}

// ---------- Fictional seed ----------

export const DOC_SUBJECTS: readonly string[] = [
  'avery',
  'jordan',
  'sydney',
  'demo-1',
  'demo-2',
  'demo-3',
  'demo-4',
  'demo-5',
  'demo-6',
  'demo-7',
  'demo-8',
  'demo-9',
];

export function sampleDocuments(): DocumentBook {
  const at = '2027-07-01T15:00:00.000Z';
  const by = 'coach-head';
  const ev = (action: string, note?: string) => [{ action, by, at, note }];
  const ver = (v: string, state: VersionState, note: string): DocVersion => ({
    v,
    state,
    note,
    history: ev(VERSION_LABEL[state]),
  });
  const def = (
    id: string,
    name: string,
    classification: Classification,
    owner: string,
    versions: DocVersion[],
    retention: string | null = null,
  ): DocDefinition => ({
    id,
    name,
    classification,
    owner,
    custodian:
      SENSITIVITY[classification] === 'confidential'
        ? 'Authorized clinical custodian (fictional)'
        : 'Head coach (custodian)',
    versions,
    retention,
    hold: false,
    record: 'active',
    history: ev('Document identity created'),
  });
  const definitions: DocDefinition[] = [
    def(
      'EOS-DOC-000101',
      'Season registration form',
      'registration',
      'TA-002 Registration',
      [ver('1.0', 'published', '2027 season')],
      'Sample policy REC-REG-7 (fictional)',
    ),
    def('EOS-DOC-000120', 'Physical examination evidence', 'medicalAdmin', 'TA-003 Clearance authority', [
      ver('1.0', 'published', 'Evidence reference only'),
    ]),
    def('EOS-DOC-000132', 'Trip permission', 'travel', 'TA-006 Travel', [
      ver('1.0', 'published', 'Team transportation'),
    ]),
    def('EOS-DOC-000140', 'Equipment assignment agreement', 'equipment', 'TA-005 Equipment', [
      ver('1.0', 'published', 'Uniform and loaned items'),
    ]),
    def(
      'EOS-DOC-000150',
      'Staff credential evidence',
      'staff',
      'TA-010 Staff',
      [ver('1.0', 'published', 'Issuer evidence')],
      'Sample policy REC-STF-3 (fictional)',
    ),
    def('EOS-DOC-000170', 'Team policy acknowledgment', 'organizational', 'TA-001 Operations', [
      ver('1.0', 'published', 'Coach-established team policies (unchanged)'),
    ]),
    def('EOS-DOC-000184', 'Season commitment agreement', 'agreement', 'Sample athletics organization', [
      ver('1.0', 'superseded', '2026 terms'),
      ver('2.0', 'published', '2027 terms'),
      ver('2.1', 'draft', 'Clarified travel section'),
    ]),
    def('EOS-DOC-000190', 'Facility use agreement', 'facility', 'TA-011 Facility authority', [
      ver('1.0', 'published', 'Fictional venue'),
    ]),
    def('EOS-DOC-000199', 'Sports medicine clinical note', 'clinical', 'Authorized clinical authority', [
      ver('1.0', 'published', 'Restricted environment only'),
    ]),
  ];
  const req = (
    id: string,
    name: string,
    definitionId: string,
    version: string,
    source: string,
    applies: readonly string[],
    contributor: Contributor,
    verifier: Verifier,
    due: string,
    validity: Validity,
    dependency: string,
    state: DocRequirement['state'] = 'published',
  ): DocRequirement => ({
    id,
    name,
    definitionId,
    version,
    source,
    applies,
    contributor,
    verifier,
    due,
    validity,
    dependency,
    state,
    history: ev(state === 'draft' ? 'Draft requirement' : 'Published'),
  });
  const requirements: DocRequirement[] = [
    req(
      'REQ-1',
      'Season registration form',
      'EOS-DOC-000101',
      '1.0',
      'TA-002 Registration',
      DOC_SUBJECTS,
      'guardian',
      'coach',
      '2027-07-20',
      'none',
      'Season registration (TA-002)',
    ),
    req(
      'REQ-2',
      'Current physical examination evidence',
      'EOS-DOC-000120',
      '1.0',
      'TA-003 Clearance authority',
      DOC_SUBJECTS,
      'guardian',
      'clinical',
      '2027-07-25',
      365,
      'Clearance determination (TA-003)',
    ),
    req(
      'REQ-3',
      'Season Opener trip permission',
      'EOS-DOC-000132',
      '1.0',
      'TA-006 Travel',
      DOC_SUBJECTS.slice(0, 6),
      'guardian',
      'coach',
      '2027-07-22',
      null,
      'Season Opener travel (TA-006)',
    ),
    req(
      'REQ-4',
      'Staff credential evidence',
      'EOS-DOC-000150',
      '1.0',
      'TA-010 Staff',
      ['coach-head', 'coach-asst'],
      'staff',
      'issuer',
      '2027-08-01',
      730,
      'Staff appointments (TA-010)',
    ),
    req(
      'REQ-5',
      'Equipment assignment agreement',
      'EOS-DOC-000140',
      '1.0',
      'TA-005 Equipment',
      DOC_SUBJECTS,
      'guardian',
      'coach',
      '2027-08-10',
      'none',
      'Uniform issue (TA-005)',
      'draft',
    ),
  ];
  const plan: Record<string, readonly InstState[]> = {
    'REQ-1': [
      'accepted',
      'accepted',
      'accepted',
      'accepted',
      'awaitingReview',
      'submitted',
      'correction',
      'accepted',
      'requested',
      'requested',
      'incomplete',
      'accepted',
    ],
    'REQ-2': [
      'accepted',
      'accepted',
      'verificationPending',
      'awaitingReview',
      'submitted',
      'requested',
      'requested',
      'accepted',
      'verificationPending',
      'requested',
      'requested',
      'correction',
    ],
    'REQ-3': ['accepted', 'verified', 'requested', 'requested', 'submitted', 'requested'],
    'REQ-4': ['accepted', 'verificationPending'],
  };
  const accepted: Record<string, [string, string | null]> = {
    'REQ-2:avery': ['2026-08-05', '2027-08-05'],
    'REQ-2:jordan': ['2027-06-20', '2028-06-19'],
    'REQ-2:demo-5': ['2026-07-28', '2027-07-28'],
    'REQ-3:avery': ['2027-07-08', null],
    'REQ-4:coach-head': ['2026-07-02', '2028-07-01'],
  };
  const instances: DocInstance[] = [];
  for (const r of requirements.filter((x) => x.state === 'published')) {
    r.applies.forEach((subject, k) => {
      const state = plan[r.id]?.[k] ?? 'requested';
      const has = SUBMITTED.includes(state);
      const verified = ['verified', 'accepted'].includes(state);
      const [effective, expires] = accepted[`${r.id}:${subject}`] ?? ['2027-07-05', null];
      instances.push({
        id: `DI-${r.id}-${subject}`,
        requirementId: r.id,
        subject,
        version: r.version,
        state,
        files: has ? [{ name: `${r.name} (sample evidence)`, at }] : [],
        verification: verified
          ? {
              method: r.verifier === 'coach' ? 'Head coach review' : VERIFIER_LABEL[r.verifier],
              scope: 'Required information and signer present',
              limitation: 'Does not establish clearance, eligibility or enforceability',
              reference: r.verifier === 'coach' ? null : 'REF-SAMPLE (fictional)',
              by,
              at,
            }
          : null,
        acceptance:
          state === 'accepted' ? { reference: `${r.source} disposition (fictional)`, by, at } : null,
        effective: state === 'accepted' ? effective : null,
        expires: state === 'accepted' ? (r.validity === 'none' ? null : expires) : null,
        exemption: r.id === 'REQ-1' && subject === 'demo-8' ? 'requested' : null,
        renewalOf: null,
        history: ev(INST_LABEL[state]),
      });
    });
  }
  const party = (
    id: string,
    role: Party['role'],
    name: string,
    authority: Authority,
    signed: boolean,
    version: string,
  ): Party => ({
    id,
    role,
    name,
    authority,
    authorityRef: authority === 'verified' ? 'Sample authority evidence (fictional)' : null,
    signature: signed ? { method: 'typed', version, by, at } : null,
  });
  const agreements: Agreement[] = [
    {
      id: 'AGR-1',
      ref: 'AGR-2027-001',
      name: 'Season participation agreement',
      definitionId: 'EOS-DOC-000184',
      version: '2.0',
      sequence: 'sequential',
      parties: [
        party('P1', 'athlete', 'Avery Carter', 'verified', true, '2.0'),
        party('P2', 'guardian', 'Guardian A (fictional)', 'pending', false, '2.0'),
        party('P3', 'organization', 'Organization representative (fictional)', 'verified', false, '2.0'),
      ],
      conditions: [{ id: 'C1', text: 'Season registration accepted (TA-002)', met: { by, at } }],
      state: 'partial',
      disposition: null,
      supersedes: null,
      history: ev('Partially signed'),
    },
    {
      id: 'AGR-2',
      ref: 'AGR-2027-002',
      name: 'Season participation agreement',
      definitionId: 'EOS-DOC-000184',
      version: '2.0',
      sequence: 'parallel',
      parties: [
        party('P1', 'athlete', 'Jordan Mitchell', 'verified', true, '2.0'),
        party('P2', 'guardian', 'Guardian J (fictional)', 'verified', true, '2.0'),
        party('P3', 'organization', 'Organization representative (fictional)', 'verified', true, '2.0'),
      ],
      conditions: [
        { id: 'C1', text: 'Season registration accepted (TA-002)', met: { by, at } },
        { id: 'C2', text: 'Commitment fee arrangement recorded (TA-004)', met: null },
      ],
      state: 'signaturesComplete',
      disposition: null,
      supersedes: null,
      history: ev('Signature evidence complete'),
    },
    {
      id: 'AGR-3',
      ref: 'AGR-2027-003',
      name: 'Facility use agreement: Riverside Fields (fictional)',
      definitionId: 'EOS-DOC-000190',
      version: '1.0',
      sequence: 'parallel',
      parties: [
        party('P1', 'organization', 'Organization representative (fictional)', 'verified', true, '1.0'),
        party('P2', 'additional', 'Venue representative (fictional)', 'verified', true, '1.0'),
      ],
      conditions: [{ id: 'C1', text: 'Certificate of insurance on file (fictional)', met: { by, at } }],
      state: 'effective',
      disposition: { reference: 'Facility authority record FA-11 (fictional)', by, at },
      supersedes: null,
      history: ev('Effective (recorded disposition)'),
    },
    {
      id: 'AGR-4',
      ref: 'AGR-2027-004',
      name: 'Season participation agreement',
      definitionId: 'EOS-DOC-000184',
      version: '2.0',
      sequence: 'sequential',
      parties: [
        party('P1', 'athlete', 'Sydney Reed', 'verified', false, '2.0'),
        party('P2', 'guardian', 'Guardian S (fictional)', 'notEstablished', false, '2.0'),
        party('P3', 'organization', 'Organization representative (fictional)', 'verified', false, '2.0'),
      ],
      conditions: [{ id: 'C1', text: 'Season registration accepted (TA-002)', met: null }],
      state: 'draft',
      disposition: null,
      supersedes: null,
      history: ev('Draft'),
    },
  ];
  const con = (
    id: string,
    subject: string,
    grantor: string,
    authority: Authority,
    purpose: Purpose,
    state: ConsentState,
    dependencies: readonly string[] = [],
  ): Consent => ({
    id,
    subject,
    grantor,
    authority,
    purpose,
    scope:
      purpose === 'media'
        ? 'Team-run channels; no commercial use'
        : purpose === 'travel'
          ? 'Team travel to 2027 regular-season meets'
          : purpose === 'wearable'
            ? 'Heart-rate summaries to coaches; no raw data export'
            : 'Practice and competition, 2027 season',
    notice: `${PURPOSE_LABEL[purpose]} notice v1.0`,
    expires: '2027-12-31',
    state,
    dependencies,
    withdrawal:
      state === 'withdrawn'
        ? {
            reason: 'Family recorded withdrawal (fictional)',
            reviewed: null,
            by,
            at: '2027-07-11T18:00:00.000Z',
          }
        : null,
    history: ev(state === 'requested' ? 'Requested' : state[0].toUpperCase() + state.slice(1)),
  });
  const consents: Consent[] = [
    con('CON-1', 'avery', 'Guardian A (fictional)', 'pending', 'media', 'requested'),
    con('CON-2', 'jordan', 'Guardian J (fictional)', 'verified', 'participation', 'granted'),
    con('CON-3', 'jordan', 'Guardian J (fictional)', 'verified', 'media', 'declined'),
    con('CON-4', 'sydney', 'Guardian S (fictional)', 'verified', 'travel', 'withdrawn', [
      'Season Opener travel (TA-006)',
      'Season Opener trip permission (REQ-3)',
    ]),
    con('CON-5', 'sydney', 'Guardian S (fictional)', 'verified', 'participation', 'granted'),
    con('CON-6', 'demo-1', 'Guardian D1 (fictional)', 'verified', 'wearable', 'requested'),
  ];
  const caps = (a: CapState, s: CapState, c: CapState, i: CapState) => ({
    access: a,
    sign: s,
    consent: c,
    contribute: i,
  });
  const family: FamilyLink[] = [
    {
      id: 'FL-1',
      athlete: 'avery',
      person: 'Guardian A (fictional)',
      relationship: 'verified',
      caps: caps('authorized', 'pending', 'pending', 'authorized'),
    },
    {
      id: 'FL-2',
      athlete: 'jordan',
      person: 'Guardian J (fictional)',
      relationship: 'verified',
      caps: caps('authorized', 'authorized', 'authorized', 'authorized'),
    },
    {
      id: 'FL-3',
      athlete: 'jordan',
      person: 'Relative J2 (fictional)',
      relationship: 'verified',
      caps: caps('authorized', 'none', 'none', 'none'),
    },
    {
      id: 'FL-4',
      athlete: 'sydney',
      person: 'Guardian S (fictional)',
      relationship: 'pending',
      caps: caps('pending', 'none', 'none', 'pending'),
    },
  ];
  const forms: FormDraft[] = [
    {
      id: 'FORM-1',
      name: 'Trip permission (draft definition)',
      definitionId: 'EOS-DOC-000132',
      fields: [
        { id: 'f1', label: 'Participant', type: 'readOnly', required: false, when: null },
        { id: 'f2', label: 'Trip', type: 'shortText', required: true, when: null },
        { id: 'f3', label: 'Emergency contact', type: 'identityRef', required: true, when: null },
        {
          id: 'f4',
          label: 'Transportation arrangement',
          type: 'single',
          required: true,
          options: ['Team transportation', 'Independent transportation'],
          when: null,
        },
        {
          id: 'f5',
          label: 'Team transportation information',
          type: 'info',
          required: false,
          when: { field: 'f4', equals: 'Team transportation' },
        },
        {
          id: 'f6',
          label: 'Independent transportation details',
          type: 'longText',
          required: true,
          when: { field: 'f4', equals: 'Independent transportation' },
        },
        { id: 'f7', label: 'Overnight travel', type: 'checkbox', required: false, when: null },
        {
          id: 'f8',
          label: 'Lodging acknowledgment',
          type: 'longText',
          required: true,
          when: { field: 'f7', equals: 'yes' },
        },
        { id: 'f9', label: 'Participant is a minor', type: 'checkbox', required: false, when: null },
        {
          id: 'f10',
          label: 'Guardian authorization',
          type: 'signature',
          required: true,
          when: { field: 'f9', equals: 'yes' },
        },
      ],
    },
  ];
  return {
    id: 'documents',
    definitions,
    requirements,
    instances,
    agreements,
    consents,
    family,
    forms,
    births: { avery: '2009-09-02', jordan: '2010-03-14', sydney: '2009-12-20', 'demo-1': '2010-06-01' },
    reviewAge: 18,
    ageReviews: {},
  };
}
