// 011-TA.8 Administrative & Operational Intelligence (EOS-TA-014): rules and placeholders over the records of
// TA-001 to TA-013, with no connection to XC Intelligence or any model (founder ruling). Every finding is
// derived from an originating record and keeps its rule, source and responsible authority; no composite
// readiness score, no risk probability and no participation authorization is produced. Unknown is never
// confirmed, and the absence of a recorded problem is not readiness. Recommendations are decision-support
// records: acceptance is not execution and execution is not resolution. Scenarios stay apart from records.
import { RecordError } from './errors';
import {
  AREA_LABEL,
  PRESEASON,
  opsPriorities,
  readiness,
  type Area,
  type HomeBook,
  type HomeInput,
  type OpsPriority,
} from './home';
import { capacity as tripCapacity } from './travel';
import { position } from './finance';
import { slotsFilled } from './volunteers';
import { portfolio } from './documents';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
export type IntelInput = HomeInput & { readonly home: HomeBook };

export const AREA_PKG: Readonly<Record<Area, string>> = {
  registration: 'TA-002',
  clearance: 'TA-003',
  finance: 'TA-004',
  documents: 'TA-013',
  communication: 'TA-012',
  staff: 'TA-010',
  volunteers: 'TA-009',
  facilities: 'TA-011',
  hosting: 'TA-008',
  equipment: 'TA-005',
  travel: 'TA-006',
  competition: 'TA-007',
};

function addDays(date: string, n: number) {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round(
    (Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86400000,
  );
}
const head = (role: string, what: string) => {
  if (role !== 'head')
    throw new RecordError('intel.role', `Only the head coach ${what} in this review build.`);
};
const need = (v: string, code: string, msg: string) => {
  if (!v.trim()) throw new RecordError(code, msg);
};

// ---------- Readiness (TA-014 §9) ----------

export type Status = 'confirmed' | 'partial' | 'unresolved' | 'restricted' | 'unknown' | 'notApplicable';
export const STATUS_LABEL: Readonly<Record<Status, string>> = {
  confirmed: 'Confirmed',
  partial: 'Partially resolved',
  unresolved: 'Unresolved',
  restricted: 'Restricted',
  unknown: 'Unknown',
  notApplicable: 'Not applicable',
};
export interface ReadinessDim {
  readonly id: string;
  readonly label: string;
  readonly authority: string;
  readonly status: Status;
  readonly evidence: string;
  readonly rule: string;
}
const statusOf = (v: number, n: number, planned?: string): Status =>
  planned ? 'unknown' : n <= 0 ? 'notApplicable' : v >= n ? 'confirmed' : v > 0 ? 'partial' : 'unresolved';

/**
 * Sixteen independent readiness dimensions (TA-014 §9.1), each from its originating authority. Counts of
 * statuses are shown; they are never combined, and all confirmed would still authorize nobody.
 */
export function readiness16(
  x: IntelInput,
  ps: readonly OpsPriority[] = opsPriorities(x, x.home),
): ReadinessDim[] {
  const dims = new Map(readiness(x).map((d) => [d.id, d]));
  const from = (id: string, label: string, authority: string): ReadinessDim => {
    const d = dims.get(id);
    if (!d)
      return {
        id,
        label,
        authority,
        status: 'unknown',
        evidence: 'No connected record.',
        rule: 'No source.',
      };
    return {
      id,
      label,
      authority,
      status: statusOf(d.verified, d.applicable, d.planned),
      evidence: d.planned
        ? `Not built (${d.planned})`
        : d.applicable
          ? `${d.verified}/${d.applicable} ${d.unit}`
          : 'Nothing applies in this context',
      rule: d.rule,
    };
  };
  const ticks = PRESEASON.filter((k) => x.home.checklist[k]).length;
  const hosting = ps.filter((p) => p.area === 'hosting').length;
  const docs = x.documents ? portfolio(x.documents, x.today) : null;
  const ids = new Set(x.roster.map((r) => r.id));
  const restricted = x.clearance
    ? x.clearance.records.filter((r) => ids.has(r.athleteId) && r.determination === 'restricted').length
    : 0;
  const clearance = from('clearance', 'Athletic clearance', 'TA-003 and designated professionals');
  return [
    {
      id: 'organizational',
      label: 'Organizational preparation',
      authority: 'TA-001',
      status: statusOf(ticks, PRESEASON.length),
      evidence: `${ticks}/${PRESEASON.length} preseason checklist items recorded`,
      rule: 'Operations Home preseason checklist items recorded by staff.',
    },
    from('registration', 'Registration', 'TA-002'),
    {
      ...from('compliance', 'Administrative compliance', 'TA-002 requirements, evidence in TA-013'),
      id: 'adminCompliance',
    },
    restricted
      ? {
          ...clearance,
          status: 'restricted',
          evidence: `${clearance.evidence} · ${restricted} with an authorized restriction`,
        }
      : clearance,
    from('finance', 'Financial authorization', 'TA-004'),
    from('equipment', 'Equipment availability', 'TA-005'),
    from('inspections', 'Equipment serviceability', 'TA-005'),
    from('travel', 'Travel arrangements', 'TA-006'),
    from('competition', 'Competition administration', 'TA-007'),
    {
      id: 'hosting',
      label: 'Hosted event preparation',
      authority: 'TA-008',
      status: hosting ? 'unresolved' : 'unknown',
      evidence: hosting ? `${hosting} open hosting finding(s)` : 'No connected measure',
      rule: 'No dimension measure exists for hosting; open findings make it unresolved, and no finding is not confirmation.',
    },
    from('volunteers', 'Volunteer coverage', 'TA-009'),
    from('credentials', 'Staff qualifications and coverage', 'TA-010'),
    from('facilities', 'Facility availability', 'TA-011 and Facility Operations'),
    from('communications', 'Communication preparation', 'TA-012'),
    docs
      ? {
          id: 'documents',
          label: 'Document requirements',
          authority: 'TA-013',
          status: statusOf(docs.accepted, docs.applicable),
          evidence: `${docs.accepted}/${docs.applicable} applicable requirements accepted (athletes and staff)`,
          rule: 'All published document requirements, exemptions excluded, against accepted and not expired.',
        }
      : {
          id: 'documents',
          label: 'Document requirements',
          authority: 'TA-013',
          status: 'unknown',
          evidence: 'No connected record.',
          rule: 'No source.',
        },
    {
      id: 'continuity',
      label: 'Operational continuity',
      authority: 'Authorized organizational leadership',
      status: 'unknown',
      evidence: 'No source record',
      rule: 'No continuity record exists; the absence of a problem is not readiness.',
    },
  ];
}
export function statusCounts(ds: readonly ReadinessDim[]) {
  const c = (s: Status[]) => ds.filter((d) => s.includes(d.status)).length;
  return {
    confirmed: c(['confirmed']),
    open: c(['partial', 'unresolved', 'unknown']),
    restricted: c(['restricted']),
    notApplicable: c(['notApplicable']),
  };
}

// ---------- Findings and priority (TA-014 §10) ----------

export type Classification = 'critical' | 'timeSensitive' | 'planned' | 'monitoring' | 'info';
export const CLASS_LABEL: Readonly<Record<Classification, string>> = {
  critical: 'Critical review',
  timeSensitive: 'Time-sensitive',
  planned: 'Planned attention',
  monitoring: 'Awaiting a decision',
  info: 'Information only',
};
export const CLASSES: readonly Classification[] = [
  'critical',
  'timeSensitive',
  'planned',
  'monitoring',
  'info',
];
const LEVEL_CLASS: Readonly<Record<OpsPriority['level'], Classification>> = {
  immediate: 'critical',
  dueSoon: 'timeSensitive',
  upcoming: 'planned',
  recommended: 'planned',
  verification: 'monitoring',
  informational: 'info',
};
const UNCERTAINTY: Readonly<Record<Area, string>> = {
  registration: 'Counts reflect recorded obligations only; unrecorded requirements are not seen.',
  clearance: 'A minimum-necessary projection; clinical detail stays with the designated professional.',
  finance: 'Totals and counts only; budget margin is not cash or spending authority.',
  documents: 'Submission is not verification, and acceptance is not eligibility.',
  communication: 'Delivery evidence is simulated in this build; reading is not acknowledgment.',
  staff: 'Credential evidence as recorded; issuer confirmation may be pending.',
  volunteers: 'Requests reserve nothing; availability is not acceptance.',
  facilities: 'Availability is not safety; facility authorities decide restrictions.',
  hosting: 'Organizer and event authorities hold the decisions.',
  equipment: 'Inventory as recorded; inspection and fit are governed separately.',
  travel: 'Demand is not a reservation; capacity is not suitability or safety.',
  competition: 'Lineups and entries are governed by the coach and the organizer.',
};
export interface Finding {
  readonly id: string;
  readonly classification: Classification;
  readonly area: Area;
  readonly source: string;
  readonly title: string;
  readonly detail: string;
  readonly rationale: string;
  readonly authority: string;
  readonly due: string | null;
  readonly uncertainty: string;
  readonly href: string;
}
/** Findings derived from the originating areas' rules; duplicates collapse by id (TA14-AT098). */
export function findings(x: IntelInput, ps: readonly OpsPriority[] = opsPriorities(x, x.home)): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const p of ps) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({
      id: p.id,
      classification: LEVEL_CLASS[p.level],
      area: p.area,
      source: `${AREA_LABEL[p.area]} (${AREA_PKG[p.area]})`,
      title: p.title,
      detail: p.detail,
      rationale: p.rule,
      authority: p.owner,
      due: p.due,
      uncertainty: UNCERTAINTY[p.area],
      href: p.href,
    });
  }
  return out.sort(
    (a, b) =>
      CLASSES.indexOf(a.classification) - CLASSES.indexOf(b.classification) ||
      (a.due ?? '9').localeCompare(b.due ?? '9'),
  );
}

/**
 * Explainable routing for a reported risk (TA-014 §11.2): rules, not probabilities. An authorized restriction
 * already in effect stays in effect; an unverified report may still need urgent escalation.
 */
export function routeRisk(r: {
  consequence: 'limited' | 'material' | 'major';
  days: number | null;
  basis: 'observation' | 'forecast' | 'unverified';
  restriction: boolean;
}): { classification: Classification; reason: string } {
  if (r.restriction)
    return {
      classification: 'critical',
      reason: 'An authorized restriction is in effect: it stays in force; review with its authority.',
    };
  const soon = r.days !== null && r.days <= 7;
  if (r.consequence === 'major' && (soon || r.basis === 'unverified'))
    return {
      classification: 'critical',
      reason:
        r.basis === 'unverified'
          ? 'Major consequence reported but unverified: escalate and verify.'
          : 'Major consequence within 7 days.',
    };
  if (soon || r.consequence === 'major')
    return {
      classification: 'timeSensitive',
      reason: soon ? 'Dependency within 7 days.' : 'Major consequence; time remains to plan.',
    };
  if (r.consequence === 'material' || (r.days !== null && r.days <= 30))
    return { classification: 'planned', reason: 'Material consequence or dependency within 30 days.' };
  return { classification: 'monitoring', reason: 'Limited consequence with no near dependency.' };
}

// ---------- Dependencies (TA-014 §12) ----------

export type DepType =
  | 'authorization'
  | 'evidence'
  | 'resource'
  | 'capacity'
  | 'financial'
  | 'personnel'
  | 'communication'
  | 'external';
export interface Dependency {
  readonly id: string;
  readonly label: string;
  readonly type: DepType;
  readonly authority: string;
  readonly status: Status;
  readonly evidence: string;
  /** Ids this dependency itself depends on (direction: this ← prerequisite). */
  readonly dependsOn: readonly string[];
}

/** The next dated competition from today, or null. */
export function nextMeet(x: HomeInput) {
  return (
    [...x.meets]
      .filter((m) => m.date && m.date >= x.today)
      .sort((a, b) => a.date!.localeCompare(b.date!))[0] ?? null
  );
}

/** Preparation dependencies for the next competition, each read from its originating record. */
export function meetDependencies(
  x: IntelInput,
  links: readonly Link[] = [],
): { meet: { id: string; name: string; date: string } | null; deps: Dependency[] } {
  const m = nextMeet(x);
  if (!m) return { meet: null, deps: [] };
  const lineups = x.lineups.filter((l) => l.competitionId === m.id);
  const auth = lineups.filter((l) => l.state === 'authorized').length;
  const trip = x.trips.find((t) => t.competitionId === m.id && t.state !== 'cancelled');
  const tripAuth = trip && !['draft', 'planning', 'approvalReview'].includes(trip.state);
  const cap = trip ? tripCapacity(trip) : null;
  const reg = x.meetops?.meets[m.id]?.registration.state;
  const tripReqs =
    x.documents?.requirements.filter((r) => r.state === 'published' && /TA-006/.test(r.source)) ?? [];
  const tripInst =
    x.documents?.instances.filter(
      (i) => tripReqs.some((r) => r.id === i.requirementId) && !i.renewalOf && i.exemption !== 'granted',
    ) ?? [];
  const tripAcc = tripInst.filter((i) => i.state === 'accepted').length;
  const msgs = x.communications?.messages.filter((g) => g.source?.pkg === 'TA-006') ?? [];
  const fin = x.finance ? position(x.finance, 'transport') : null;
  const opps =
    x.volunteers?.opportunities.filter((o) => o.date === m.date && !['cancelled'].includes(o.state)) ?? [];
  const cred = readiness(x).find((d) => d.id === 'credentials');
  const base: Dependency[] = [
    {
      id: 'lineup',
      label: 'Lineup authorized',
      type: 'authorization',
      authority: 'Head coach (TA-007)',
      status: !lineups.length ? 'unresolved' : statusOf(auth, lineups.length),
      evidence: lineups.length
        ? `${auth}/${lineups.length} division lineups authorized`
        : 'No lineup recorded',
      dependsOn: [],
    },
    {
      id: 'entry',
      label: 'Competition entry confirmed by the organizer',
      type: 'external',
      authority: 'Meet organizer (recorded in TA-007)',
      status:
        reg === 'confirmed'
          ? 'confirmed'
          : reg === 'notAttending'
            ? 'notApplicable'
            : reg
              ? 'unresolved'
              : 'unknown',
      evidence: reg ? `Registration ${reg}` : 'No meet operations record',
      dependsOn: ['lineup'],
    },
    {
      id: 'trip',
      label: 'Trip authorized',
      type: 'authorization',
      authority: 'Travel authority (TA-006)',
      status: trip ? (tripAuth ? 'confirmed' : 'unresolved') : 'unresolved',
      evidence: trip ? `Trip ${trip.state}` : 'No trip record',
      dependsOn: ['lineup', 'budget'],
    },
    {
      id: 'seats',
      label: 'Transportation capacity',
      type: 'capacity',
      authority: 'Travel authority (TA-006)',
      status: !cap
        ? 'unknown'
        : cap.seats === 0
          ? 'unresolved'
          : cap.remaining >= 0
            ? 'confirmed'
            : 'unresolved',
      evidence: cap ? `${cap.travelers} travelers · ${cap.seats} usable seats` : 'No trip record',
      dependsOn: ['trip'],
    },
    {
      id: 'permissions',
      label: 'Trip permissions accepted',
      type: 'evidence',
      authority: 'TA-006 via Documents (TA-013)',
      status: tripInst.length ? statusOf(tripAcc, tripInst.length) : 'unknown',
      evidence: tripInst.length
        ? `${tripAcc}/${tripInst.length} trip permission requirements accepted`
        : 'No trip permission requirement',
      dependsOn: ['trip'],
    },
    {
      id: 'budget',
      label: 'Transport budget available',
      type: 'financial',
      authority: 'Team Finance (TA-004)',
      status: !fin || fin.allocation <= 0 ? 'unknown' : fin.uncommitted >= 0 ? 'confirmed' : 'unresolved',
      evidence: fin
        ? `Allocation ${(fin.allocation / 100).toFixed(2)} · uncommitted ${(fin.uncommitted / 100).toFixed(2)} (budget, not cash)`
        : 'No finance record',
      dependsOn: [],
    },
    {
      id: 'staff',
      label: 'Qualified staff coverage',
      type: 'personnel',
      authority: 'Staff & Credentials (TA-010)',
      status: cred && !cred.planned ? statusOf(cred.verified, cred.applicable) : 'unknown',
      evidence:
        cred && !cred.planned
          ? `${cred.verified}/${cred.applicable} role requirements satisfied`
          : 'No staff record',
      dependsOn: [],
    },
    {
      id: 'itinerary',
      label: 'Itinerary communication published',
      type: 'communication',
      authority: 'Team Communication (TA-012)',
      status: msgs.some((g) => g.state === 'published')
        ? 'confirmed'
        : msgs.length
          ? 'unresolved'
          : 'unknown',
      evidence: msgs.length ? msgs.map((g) => `${g.subject}: ${g.state}`).join('; ') : 'No itinerary message',
      dependsOn: ['trip'],
    },
    {
      id: 'hospitality',
      label: 'Meet-day volunteer coverage',
      type: 'resource',
      authority: 'Volunteers (TA-009)',
      status: opps.length
        ? statusOf(
            opps.reduce((n, o) => n + Math.min(o.slots, slotsFilled(o)), 0),
            opps.reduce((n, o) => n + o.slots, 0),
          )
        : 'notApplicable',
      evidence: opps.length
        ? opps.map((o) => `${o.name}: ${slotsFilled(o)}/${o.slots}`).join('; ')
        : 'No meet-day volunteer opportunity',
      dependsOn: [],
    },
  ];
  const deps = base.map((d) => ({
    ...d,
    dependsOn: [...d.dependsOn, ...links.filter((l) => l.from === d.id).map((l) => l.to)],
  }));
  return { meet: { id: m.id, name: m.name, date: m.date! }, deps };
}
export const DEP_IDS: readonly string[] = [
  'lineup',
  'entry',
  'trip',
  'seats',
  'permissions',
  'budget',
  'staff',
  'itinerary',
  'hospitality',
];

/** True if adding from → to (from depends on to) would make a cycle (TA14-AT034). */
export function wouldCycle(
  deps: readonly { id: string; dependsOn: readonly string[] }[],
  from: string,
  to: string,
) {
  if (from === to) return true;
  const graph = new Map(deps.map((d) => [d.id, d.dependsOn]));
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(graph.get(n) ?? []));
  }
  return false;
}

// ---------- Deadlines (TA-014 §13) ----------

export type DeadlineKind = 'submission' | 'review' | 'expiration' | 'schedule' | 'dependency';
export const DEADLINE_LABEL: Readonly<Record<DeadlineKind, string>> = {
  submission: 'Submission deadline',
  review: 'Review deadline',
  expiration: 'Expiration date',
  schedule: 'Published schedule',
  dependency: 'Dependency date',
};
export function deadlines(x: IntelInput, within = 60) {
  const out: { date: string; kind: DeadlineKind; title: string; source: string }[] = [];
  const add = (date: string | null | undefined, kind: DeadlineKind, title: string, source: string) => {
    if (date && daysBetween(x.today, date) >= -7 && daysBetween(x.today, date) <= within)
      out.push({ date: date.slice(0, 10), kind, title, source });
  };
  for (const m of x.meets) add(m.date, 'schedule', m.name, 'Season plan');
  for (const [id, mo] of Object.entries(x.meetops?.meets ?? {}))
    add(
      mo.registration.deadline,
      'submission',
      `${x.meets.find((m) => m.id === id)?.name ?? id}: entry deadline`,
      'Meet operations (TA-007)',
    );
  for (const r of x.documents?.requirements.filter((z) => z.state === 'published') ?? [])
    add(r.due, 'submission', r.name, 'Documents (TA-013)');
  for (const i of x.documents?.instances.filter(
    (z) => z.state === 'accepted' && z.expires && !x.documents!.instances.some((y) => y.renewalOf === z.id),
  ) ?? [])
    add(
      i.expires,
      'expiration',
      `${x.documents!.requirements.find((r) => r.id === i.requirementId)?.name}: accepted evidence`,
      'Documents (TA-013)',
    );
  for (const g of x.communications?.messages.filter(
    (z) => z.approval && ['approved', 'scheduled'].includes(z.state),
  ) ?? [])
    add(g.approval!.expires, 'review', `${g.subject}: approval`, 'Team Communication (TA-012)');
  for (const o of x.volunteers?.opportunities.filter(
    (z) => !['cancelled', 'archived', 'completed', 'reconciled'].includes(z.state),
  ) ?? [])
    add(o.date, 'dependency', `${o.name}: volunteer coverage`, 'Volunteers (TA-009)');
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Intelligence records ----------

export interface Link {
  readonly from: string;
  readonly to: string;
}
export type RecState = 'accepted' | 'amended' | 'deferred' | 'rejected';
export interface RecDisposition extends Stamp {
  readonly state: RecState;
  readonly note: string;
  readonly execution: (Stamp & { readonly reference: string }) | null;
  readonly outcome: Stamp | null;
}
export type RiskFamily =
  | 'compliance'
  | 'participation'
  | 'financial'
  | 'resource'
  | 'logistics'
  | 'scheduling'
  | 'communication'
  | 'documentation'
  | 'continuity'
  | 'information';
export const RISK_FAMILY_LABEL: Readonly<Record<RiskFamily, string>> = {
  compliance: 'Compliance',
  participation: 'Participation',
  financial: 'Financial',
  resource: 'Resource',
  logistics: 'Logistics',
  scheduling: 'Scheduling',
  communication: 'Communication',
  documentation: 'Documentation',
  continuity: 'Continuity',
  information: 'Information',
};
export interface Risk {
  readonly id: string;
  readonly title: string;
  readonly family: RiskFamily;
  readonly consequence: 'limited' | 'material' | 'major';
  readonly basis: 'observation' | 'forecast' | 'unverified';
  readonly evidence: string;
  readonly dependencyDate: string | null;
  readonly restriction: boolean;
  readonly mitigation: string;
  readonly state: 'open' | 'mitigating' | 'closed';
  readonly history: readonly (Stamp & { readonly action: string; readonly note?: string })[];
}
export interface Scenario {
  readonly id: string;
  readonly kind: string;
  readonly inputs: Readonly<Record<string, number>>;
  readonly result: string;
  readonly state: 'draft' | 'adopted' | 'rejected';
  readonly disposition: (Stamp & { readonly reference: string }) | null;
  readonly at: string;
}
export interface IntelBook {
  readonly id: 'intel';
  readonly acks: Readonly<Record<string, Stamp>>;
  readonly recs: Readonly<Record<string, RecDisposition>>;
  readonly risks: readonly Risk[];
  readonly links: readonly Link[];
  readonly agenda: Readonly<Record<string, Stamp>>;
  readonly scenarios: readonly Scenario[];
}
export function sampleIntel(): IntelBook {
  const by = 'coach-head';
  const at = '2027-07-12T15:00:00.000Z';
  return {
    id: 'intel',
    acks: {},
    recs: {},
    risks: [
      {
        id: 'RISK-1',
        title: 'Single charter vendor for championship travel',
        family: 'continuity',
        consequence: 'material',
        basis: 'forecast',
        evidence: 'Only one vendor quote on file for October travel (fictional).',
        dependencyDate: '2027-10-15',
        restriction: false,
        mitigation: 'Request a second quote through Travel (TA-006).',
        state: 'open',
        history: [{ action: 'Recorded', by, at }],
      },
    ],
    links: [],
    agenda: {},
    scenarios: [],
  };
}

/** Acknowledging a finding records that someone saw it; it resolves nothing (TA14-AT024). */
export function acknowledgeFinding(b: IntelBook, id: string, s: Stamp): IntelBook {
  return { ...b, acks: { ...b.acks, [id]: s } };
}

export interface Recommendation {
  readonly id: string;
  readonly finding: Finding;
  readonly action: string;
  readonly alternatives: readonly string[];
  readonly validUntil: string;
}
const ACTION: Readonly<Record<Area, string>> = {
  registration:
    'Review outstanding obligations in Registration & Compliance and prepare an individualized reminder through Team Communication.',
  clearance:
    'Route the open clearance items to the designated professional; coaches see the projection only.',
  finance: 'Review the category position with Team Finance before committing further expenditure.',
  documents:
    'Work the review queue in Documents & Agreements; prepare a reminder for outstanding submissions.',
  communication:
    'Review the message with its approving authority; revalidate audience and source before dispatch.',
  staff:
    'Request current credential evidence in Staff & Credentials; confirm coverage for affected sessions.',
  volunteers: 'Review requests and open slots in Volunteers & Family Support.',
  facilities: 'Confirm the reservation or an alternative with the facility authority.',
  hosting: 'Review the hosting workstream with the event authority.',
  equipment: 'Review allocation and inspection status in Equipment & Inventory.',
  travel: 'Create or review the trip in Travel & Logistics before itinerary publication.',
  competition: 'Review the lineup and entries in Competition.',
};
/** Recommendations for findings that need action; each names its authority, alternatives and validity. */
export function recommendations(fs: readonly Finding[], today: string): Recommendation[] {
  return fs
    .filter((f) => ['critical', 'timeSensitive'].includes(f.classification))
    .map((f) => ({
      id: `REC-${f.id}`,
      finding: f,
      action: ACTION[f.area],
      alternatives: [
        'Defer with a documented reason and review date',
        'Escalate to the responsible authority',
      ],
      validUntil: f.due && f.due >= today ? f.due : addDays(today, 7),
    }));
}

export function disposeRecommendation(
  b: IntelBook,
  id: string,
  state: RecState,
  note: string,
  role: string,
  s: Stamp,
): IntelBook {
  head(role, 'records recommendation dispositions');
  if (state !== 'accepted') need(note, 'rec.note', 'Record the reason.');
  if (b.recs[id]?.execution)
    throw new RecordError('rec.done', 'Execution is recorded; the disposition stands.');
  return {
    ...b,
    recs: { ...b.recs, [id]: { state, note: note.trim(), execution: null, outcome: null, ...s } },
  };
}
/** Execution happens in the originating workflow; this records its reference. Acceptance is not execution. */
export function recordExecution(b: IntelBook, id: string, reference: string, s: Stamp): IntelBook {
  const r = b.recs[id];
  if (!r || !['accepted', 'amended'].includes(r.state))
    throw new RecordError('rec.state', 'Only an accepted or amended recommendation is executed.');
  need(reference, 'rec.ref', 'Record the originating workflow reference.');
  return { ...b, recs: { ...b.recs, [id]: { ...r, execution: { reference: reference.trim(), ...s } } } };
}
/** Resolution is verified only when the originating condition is no longer observed (TA14-AT096). */
export function recordOutcome(
  b: IntelBook,
  id: string,
  currentFindingIds: readonly string[],
  s: Stamp,
): IntelBook {
  const r = b.recs[id];
  if (!r?.execution) throw new RecordError('rec.exec', 'Record the execution first.');
  if (currentFindingIds.includes(id.replace(/^REC-/, '')))
    throw new RecordError(
      'rec.open',
      'The originating condition is still observed: execution has not resolved it.',
    );
  return { ...b, recs: { ...b.recs, [id]: { ...r, outcome: s } } };
}

export function addRisk(b: IntelBook, f: Omit<Risk, 'id' | 'state' | 'history'>, s: Stamp): IntelBook {
  need(f.title, 'risk.title', 'Name the risk.');
  need(f.evidence, 'risk.evidence', 'Record the supporting evidence or the report.');
  return {
    ...b,
    risks: [
      ...b.risks,
      {
        ...f,
        title: f.title.trim(),
        evidence: f.evidence.trim(),
        id: `RISK-${b.risks.length + 1}`,
        state: 'open',
        history: [{ action: 'Recorded', ...s }],
      },
    ],
  };
}
export function setRiskState(
  b: IntelBook,
  id: string,
  state: Risk['state'],
  note: string,
  role: string,
  s: Stamp,
): IntelBook {
  if (state === 'closed') head(role, 'closes risks');
  need(note, 'risk.note', 'Record what changed.');
  return {
    ...b,
    risks: b.risks.map((r) =>
      r.id === id
        ? {
            ...r,
            state,
            history: [
              ...r.history,
              {
                action:
                  state === 'closed'
                    ? 'Closed'
                    : state === 'mitigating'
                      ? 'Mitigation under way'
                      : 'Reopened',
                note,
                ...s,
              },
            ],
          }
        : r,
    ),
  };
}

export function addLink(b: IntelBook, deps: readonly Dependency[], from: string, to: string): IntelBook {
  if (!DEP_IDS.includes(from) || !DEP_IDS.includes(to))
    throw new RecordError('dep.none', 'Choose two dependencies.');
  if (deps.find((d) => d.id === from)?.dependsOn.includes(to))
    throw new RecordError('dep.dup', 'That dependency already exists.');
  if (wouldCycle(deps, from, to))
    throw new RecordError('dep.cycle', 'That would make a circular dependency.');
  return { ...b, links: [...b.links, { from, to }] };
}
export function removeLink(b: IntelBook, from: string, to: string): IntelBook {
  return { ...b, links: b.links.filter((l) => !(l.from === from && l.to === to)) };
}

export const AGENDA: readonly string[] = [
  'Review unresolved participation dependencies',
  'Confirm transportation capacity evidence',
  'Review financial alternatives',
  'Confirm staff and volunteer coverage',
  'Review facility and equipment restrictions',
  'Prepare authorized communication',
  'Schedule next executive review',
];
/** Agenda ticks record planning acknowledgment only (TA14-AT100). */
export function tickAgenda(b: IntelBook, item: string, on: boolean, s: Stamp): IntelBook {
  const agenda = { ...b.agenda };
  if (on) agenda[item] = s;
  else delete agenda[item];
  return { ...b, agenda };
}

export function saveScenario(
  b: IntelBook,
  kind: string,
  inputs: Record<string, number>,
  result: string,
  s: Stamp,
): IntelBook {
  if (Object.values(inputs).some((v) => !Number.isFinite(v) || v < 0))
    throw new RecordError('scn.input', 'Scenario inputs must be zero or more.');
  return {
    ...b,
    scenarios: [
      ...b.scenarios,
      {
        id: `SCN-${b.scenarios.length + 1}`,
        kind,
        inputs,
        result,
        state: 'draft',
        disposition: null,
        at: s.at,
      },
    ],
  };
}
/** Adoption is an authorized disposition; it changes no source record (TA14-AT085, AT088). */
export function disposeScenario(
  b: IntelBook,
  id: string,
  state: 'adopted' | 'rejected',
  reference: string,
  role: string,
  s: Stamp,
) {
  head(role, 'adopts or rejects scenarios');
  need(reference, 'scn.ref', 'Record the authorizing reference.');
  const sc = b.scenarios.find((x) => x.id === id);
  if (!sc || sc.state !== 'draft') throw new RecordError('scn.state', 'Only a draft scenario is disposed.');
  return {
    ...b,
    scenarios: b.scenarios.map((x) =>
      x.id === id ? { ...x, state, disposition: { reference: reference.trim(), ...s } } : x,
    ),
  };
}

// ---------- War room and performance ----------

export function workstreams(x: IntelInput, fs: readonly Finding[]) {
  const areas = [...new Set(fs.map((f) => f.area))];
  return areas
    .map((a) => ({
      area: a,
      label: AREA_LABEL[a],
      owner: x.home.assignments.find((z) => z.area === a)?.owner ?? 'coach-head',
      open: fs.filter((f) => f.area === a).length,
      timeSensitive: fs.filter(
        (f) => f.area === a && ['critical', 'timeSensitive'].includes(f.classification),
      ).length,
      decisions: fs.filter((f) => f.area === a && f.classification === 'monitoring').length,
    }))
    .sort((p, q) => q.timeSensitive - p.timeSensitive || q.open - p.open);
}

/** Indicators with population and period; a zero denominator is Not applicable (TA14-AT103–105). */
export function indicators(x: IntelInput) {
  const out: { id: string; label: string; v: number; n: number; population: string; period: string }[] = [];
  if (x.documents) {
    const p = portfolio(x.documents, x.today);
    const reviewed = x.documents.instances.filter((i) => !['requested', 'submitted'].includes(i.state));
    out.push({
      id: 'coverage',
      label: 'Requirement coverage',
      v: p.accepted,
      n: p.applicable,
      population: 'Published document requirements (athletes and staff)',
      period: `As of ${x.today}`,
    });
    out.push({
      id: 'rework',
      label: 'Rework rate',
      v: reviewed.filter((i) => ['correction', 'incomplete'].includes(i.state)).length,
      n: reviewed.length,
      population: 'Document instances past first review',
      period: `As of ${x.today}`,
    });
  }
  if (x.communications) {
    const d = x.communications.messages.filter((m) => m.snapshot).flatMap((m) => m.dispatches);
    out.push({
      id: 'delivery',
      label: 'Delivery evidence',
      v: d.filter((z) => ['delivered', 'read'].includes(z.state)).length,
      n: d.length,
      population: 'Channel dispatches (not people)',
      period: 'Published messages to date',
    });
  }
  const dims = new Map(readiness(x).map((d) => [d.id, d]));
  for (const [id, label, population] of [
    ['facilities', 'Facility confirmation', 'Reservations in the next 14 days'],
    ['volunteers', 'Volunteer slot coverage', 'Volunteer slots in the next 30 days'],
  ] as const) {
    const d = dims.get(id);
    if (d && !d.planned)
      out.push({ id, label, v: d.verified, n: d.applicable, population, period: `From ${x.today}` });
  }
  return out;
}

// ---------- Planning laboratories (pure, inputs validated by clamping to zero) ----------

const nn = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
export function criticalPath(a: number, b: number, c: number, d: number, window: number) {
  const duration = nn(a) + Math.max(nn(b), nn(c)) + nn(d);
  return { duration, margin: nn(window) - duration };
}
/** Cents in, cents out. Actuals, commitments and forecast are assumed not to overlap. */
export function financeForecast(budget: number, actual: number, committed: number, forecast: number) {
  const projected = nn(actual) + nn(committed) + nn(forecast);
  return { projected, margin: nn(budget) - projected };
}
export function equipmentCapacity(demand: number, inventory: number, restricted: number, other: number) {
  const remaining = Math.max(0, nn(inventory) - nn(restricted) - nn(other));
  return { remaining, shortfall: Math.max(0, nn(demand) - remaining) };
}
export function workforceCapacity(required: number, people: number, hours: number, reservePct: number) {
  const capacity = Math.round(nn(people) * nn(hours) * (1 - Math.min(100, nn(reservePct)) / 100) * 10) / 10;
  return { capacity, shortfall: Math.round(Math.max(0, nn(required) - capacity) * 10) / 10 };
}
export function overlapMinutes(start: string, durationMin: number, existStart: string, existEnd: string) {
  const m = (t: string) => {
    const [h, mi] = t.split(':').map(Number);
    return h * 60 + (mi || 0);
  };
  const s = m(start);
  const e = s + nn(durationMin);
  return Math.max(0, Math.min(e, m(existEnd)) - Math.max(s, m(existStart)));
}
export function transport(athletes: number, staff: number, other: number, vehicles: number, seats: number) {
  const demand = nn(athletes) + nn(staff) + nn(other);
  const cap = nn(vehicles) * nn(seats);
  return { demand, capacity: cap, need: Math.max(0, demand - cap), spare: Math.max(0, cap - demand) };
}
export function growth(enrollment: number, pct: number, reqs: number, minutes: number, uniforms: number) {
  const projected = Math.ceil(nn(enrollment) * (1 + pct / 100));
  const instances = projected * nn(reqs);
  return {
    projected,
    instances,
    hours: Math.round(((instances * nn(minutes)) / 60) * 10) / 10,
    uniformShortfall: Math.max(0, projected - nn(uniforms)),
  };
}
/** Cents. Neither alternative is selected; each keeps its own dimensions (TA14-AT086). */
export function alternatives(
  budget: number,
  demand: number,
  alts: readonly { cost: number; seats: number }[],
) {
  return alts.map((a) => ({
    margin: nn(budget) - nn(a.cost),
    shortfall: Math.max(0, nn(demand) - nn(a.seats)),
    perTraveler: nn(demand) ? Math.round(nn(a.cost) / nn(demand)) : null,
  }));
}
export function throughput(done: number, hours: number) {
  return nn(hours) ? Math.round((nn(done) / nn(hours)) * 100) / 100 : null;
}
