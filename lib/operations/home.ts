// 011-O.1 Operations Home (EOS-TA-001): independent readiness dimensions (verified ÷ applicable, never
// averaged), an operations priority board calculated from documented rules over the records that exist
// (equipment, travel, competitions and lineups), staff area responsibilities, acknowledgment that changes
// nothing, an operations calendar and daily/weekly briefs drawn from the same priorities.
import type { Division } from '../competition/competition';
import { officialOf, type MeetOpsBook } from '../competition/meetops';
import { activeRestrictions, docState, renewal, type ClearanceBook } from './clearance';
import type { EquipmentBook } from './equipment';
import { affected, conflicts as facilityConflicts, type FacilityBook } from './facilities';
import { CATEGORIES, CATEGORY_LABEL, account, position, type FinanceBook } from './finance';
import { APPROVAL_LABEL, scheduleIssues, type HostedEvent } from './hosting';
import { effective, exceptionQueue, reviewQueue, type RegistrationBook } from './registration';
import { REQUIREMENTS, coverage, qualification, validity, type StaffBook } from './staff';
import { slotsFilled, workforce, type VolunteerBook } from './volunteers';
import { applicable as docApplicable, instState, type DocumentBook } from './documents';
import { ackStatus, exceptions as commExceptions, type CommunicationBook } from './communications';
import { TRAINING_GROUPS } from '../planning/practice';
import { RecordError } from './errors';
import { capacity, type Trip } from './travel';

// ---------- Context ----------

const HEAD = 'coach-head';

export type TeamContext = 'all' | Division;
export const TEAM_LABEL: Readonly<Record<TeamContext, string>> = {
  all: 'All teams',
  girls: 'Girls XC',
  boys: 'Boys XC',
};

export interface Athleteish {
  readonly id: string;
  readonly name: string;
  readonly group: string;
}
export interface Meet {
  readonly id: string;
  readonly name: string;
  readonly date: string | null;
  readonly priority: string;
}
export interface LineupState {
  readonly competitionId: string;
  readonly division: Division;
  readonly state: string;
  readonly entries: number;
}

const inTeam = (team: TeamContext, group: string) =>
  team === 'all' || (team === 'girls' ? group.startsWith('Girls') : group.startsWith('Boys'));
const AUTHORIZED = ['authorized', 'scheduled', 'published'];

function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

// ---------- Readiness ----------

export interface Dimension {
  readonly id: string;
  readonly label: string;
  /** Package that owns the obligations, when the area is not built yet. */
  readonly planned?: string;
  readonly verified: number;
  readonly applicable: number;
  readonly unit: string;
  readonly rule: string;
}

/** Verified ÷ applicable as a whole percent, or null when nothing applies ("Not applicable"). */
export function completion(d: Pick<Dimension, 'verified' | 'applicable'>): number | null {
  if (d.applicable <= 0) return null;
  return Math.round((d.verified / d.applicable) * 1000) / 10;
}

/**
 * The completion calculator of TA-001 §8.2: verified exemptions leave the applicable count; missing
 * information is never treated as an exemption.
 */
export function calculate(total: number, exempt: number, complete: number) {
  const t = Math.max(0, Math.round(total));
  const e = Math.min(t, Math.max(0, Math.round(exempt)));
  const applicable = t - e;
  const c = Math.min(applicable, Math.max(0, Math.round(complete)));
  return {
    applicable,
    complete: c,
    notComplete: applicable - c,
    percent: completion({ verified: c, applicable }),
  };
}

export interface HomeInput {
  readonly book: EquipmentBook;
  readonly trips: readonly Trip[];
  readonly meets: readonly Meet[];
  readonly lineups: readonly LineupState[];
  readonly roster: readonly Athleteish[];
  readonly today: string;
  readonly team: TeamContext;
  readonly registration?: RegistrationBook;
  readonly clearance?: ClearanceBook;
  readonly finance?: FinanceBook;
  readonly staff?: StaffBook;
  readonly facilities?: FacilityBook;
  readonly meetops?: MeetOpsBook;
  readonly hosting?: HostedEvent;
  readonly volunteers?: VolunteerBook;
  readonly documents?: DocumentBook;
  readonly communications?: CommunicationBook;
}

const PLANNED_DIMENSIONS: readonly [string, string, string][] = [
  ['closeout', 'Season closeout preparation', 'TA-001'],
];

const upcomingMeets = (meets: readonly Meet[], today: string) =>
  meets.filter((m): m is Meet & { date: string } => !!m.date && m.date >= today);

export function readiness(x: HomeInput): Dimension[] {
  const roster = x.roster.filter((a) => inTeam(x.team, a.group));
  const ids = new Set(roster.map((a) => a.id));
  const issued = new Set(
    x.book.issues.filter((u) => !u.returned && ids.has(u.athleteId)).map((u) => u.athleteId),
  );
  const divisions: Division[] = x.team === 'all' ? ['girls', 'boys'] : [x.team];
  const meets = upcomingMeets(x.meets, x.today);
  const meetSlots = meets.flatMap((m) => divisions.map((d) => ({ m, d })));
  const authorizedSlots = meetSlots.filter(({ m, d }) =>
    x.lineups.some((l) => l.competitionId === m.id && l.division === d && AUTHORIZED.includes(l.state)),
  );
  const trips = x.trips.filter((t) => t.state !== 'cancelled' && t.date >= x.today);
  const tripsAuthorized = trips.filter((t) =>
    ['authorized', 'preparation', 'active', 'returned', 'reconciliation', 'closed'].includes(t.state),
  );
  const required = x.book.items.filter((i) => i.lifecycle === 'active' && i.inspectionRequired);
  const regObs = x.registration
    ? x.registration.obligations.filter(
        (o) =>
          ids.has(o.athleteId) &&
          o.state !== 'notApplicable' &&
          x.registration!.requirements.find((r) => r.id === o.requirementId)?.family !== 'travel',
      )
    : [];
  const cleared = x.clearance
    ? x.clearance.records.filter(
        (c) =>
          ids.has(c.athleteId) &&
          docState(c, x.today) === 'verified' &&
          !['pending', 'unknown', 'withdrawn'].includes(c.determination),
      )
    : [];
  const linked: Dimension[] = [
    x.registration
      ? {
          id: 'registration',
          label: 'Registration',
          verified: regObs.filter((o) => ['verified', 'waived'].includes(effective(o, x.today))).length,
          applicable: regObs.length,
          unit: 'obligations verified or waived',
          rule: 'Applicable registration obligations for rostered athletes in this team context that are verified complete or waived by authorized exception. Expired evidence is not verified.',
        }
      : {
          id: 'registration',
          label: 'Registration',
          planned: 'TA-002',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No registration records.',
        },
    x.clearance
      ? {
          id: 'clearance',
          label: 'Athletic clearance',
          verified: cleared.length,
          applicable: roster.length,
          unit: 'athletes with a verified physical and published status',
          rule: 'Rostered athletes with verified, unexpired physical documentation and a published determination (restricted counts: it is published). Not a clearance decision.',
        }
      : {
          id: 'clearance',
          label: 'Athletic clearance',
          planned: 'TA-003',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No clearance records.',
        },
  ];
  const owing = x.finance ? roster.map((a) => account(x.finance!, a.id)).filter((a) => a.net > 0) : [];
  linked.push(
    x.finance
      ? {
          id: 'finance',
          label: 'Financial obligations',
          verified: owing.filter((a) => a.outstanding === 0).length,
          applicable: owing.length,
          unit: 'athletes with fees settled',
          rule: 'Rostered athletes in this team context with a net fee assessment after approved assistance, whose payments and credits cover it. Fees carry no eligibility consequence unless an authorized policy says so.',
        }
      : {
          id: 'finance',
          label: 'Financial obligations',
          planned: 'TA-004',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No finance records.',
        },
  );
  const staffReqs = x.staff
    ? x.staff.members.filter((m) => m.relationship === 'active').flatMap((m) => qualification(m, x.today))
    : [];
  linked.push(
    x.staff
      ? {
          id: 'credentials',
          label: 'Staff credentials',
          verified: staffReqs.filter((r) => r.ok).length,
          applicable: staffReqs.length,
          unit: 'role requirements satisfied',
          rule: 'For each active staff member, each requirement of their role met by a verified credential that is current. Unknown validity is not current. Not a judgment of the person.',
        }
      : {
          id: 'credentials',
          label: 'Staff credentials',
          planned: 'TA-010',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No staff records.',
        },
  );
  const soon = x.facilities ? upcomingSessions(x.facilities, x.today) : [];
  linked.push(
    x.facilities
      ? {
          id: 'facilities',
          label: 'Facility preparation',
          verified: soon.filter((r) => r.state === 'confirmed').length,
          applicable: soon.length,
          unit: 'sessions in the next 14 days confirmed',
          rule: 'Facility reservations in the next 14 days (not cancelled or declined) whose confirmation by the facility authority is recorded. Confirmation does not make a facility open, safe or suitable.',
        }
      : {
          id: 'facilities',
          label: 'Facility preparation',
          planned: 'TA-011',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No facility records.',
        },
  );
  const vw = x.volunteers ? workforce(x.volunteers, x.today, addDays(x.today, 30)) : null;
  linked.push(
    vw
      ? {
          id: 'volunteers',
          label: 'Volunteer coverage',
          verified: vw.filledSlots,
          applicable: vw.requiredSlots,
          unit: 'volunteer slots in the next 30 days with an authorized assignment',
          rule: 'Required volunteer slots in the next 30 days (not cancelled) against assigned, accepted, attended or verified assignments. Requests reserve nothing; no family commitment measure.',
        }
      : {
          id: 'volunteers',
          label: 'Volunteer coverage',
          planned: 'TA-009',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No volunteer records.',
        },
  );
  const docs = x.documents
    ? docApplicable(x.documents).filter(
        (i) => ids.has(i.subject) && x.documents!.requirements.some((r) => r.id === i.requirementId),
      )
    : [];
  linked.push(
    x.documents
      ? {
          id: 'compliance',
          label: 'Administrative compliance',
          verified: docs.filter((i) => instState(i, x.today) === 'accepted').length,
          applicable: docs.length,
          unit: 'athlete document requirements accepted',
          rule: 'Published document requirements for rostered athletes in this team context (exemptions excluded; the latest renewal counts), against those accepted by the originating authority and not expired. Acceptance does not clear anyone to participate.',
        }
      : {
          id: 'compliance',
          label: 'Administrative compliance',
          planned: 'TA-013',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No document records.',
        },
  );
  const acks = x.communications
    ? x.communications.messages.filter((m) => m.state === 'published' && m.ackRequired).map(ackStatus)
    : [];
  linked.push(
    x.communications
      ? {
          id: 'communications',
          label: 'Required communications',
          verified: acks.reduce((n, a) => n + a.received, 0),
          applicable: acks.reduce((n, a) => n + a.required, 0),
          unit: 'required acknowledgments received on published messages',
          rule: 'Recipients of published messages that ask for acknowledgment, against acknowledgments recorded for the current version. Delivery and reading are not acknowledgment; nonresponse is not refusal.',
        }
      : {
          id: 'communications',
          label: 'Required communications',
          planned: 'TA-012',
          verified: 0,
          applicable: 0,
          unit: '',
          rule: 'No communication records.',
        },
  );
  const built: Dimension[] = [
    ...linked,

    {
      id: 'equipment',
      label: 'Equipment assignments',
      verified: issued.size,
      applicable: roster.length,
      unit: 'athletes with a uniform issued',
      rule: 'Rostered athletes in this team context with an unreturned uniform issue recorded in Equipment & Inventory.',
    },
    {
      id: 'inspections',
      label: 'Equipment inspections',
      verified: required.filter((i) => i.inspection === 'current').length,
      applicable: required.length,
      unit: 'inspection-required items current',
      rule: 'Active items that require inspection and whose inspection is recorded as current. Unknown is not current.',
    },
    {
      id: 'competition',
      label: 'Competition preparation',
      verified: authorizedSlots.length,
      applicable: meetSlots.length,
      unit: 'upcoming meet lineups authorized',
      rule: 'For each dated meet from today and each team in context, whether its lineup is authorized by the head coach.',
    },
    {
      id: 'travel',
      label: 'Travel preparation',
      verified: tripsAuthorized.length,
      applicable: trips.length,
      unit: 'upcoming trips authorized',
      rule: 'Trips from today that are not cancelled and have reached Authorized or later. Meets without a trip are not counted.',
    },
  ];
  const planned: Dimension[] = PLANNED_DIMENSIONS.map(([id, label, pkg]) => ({
    id,
    label,
    planned: pkg,
    verified: 0,
    applicable: 0,
    unit: '',
    rule: `No records yet: ${label} comes from ${pkg}, which is not built.`,
  }));
  return [...built, ...planned];
}

// ---------- Responsibilities ----------

export type Area =
  | 'registration'
  | 'clearance'
  | 'finance'
  | 'documents'
  | 'communication'
  | 'staff'
  | 'volunteers'
  | 'facilities'
  | 'hosting'
  | 'equipment'
  | 'travel'
  | 'competition';
export const AREAS: readonly Area[] = [
  'registration',
  'clearance',
  'finance',
  'documents',
  'staff',
  'volunteers',
  'communication',
  'facilities',
  'hosting',
  'equipment',
  'travel',
  'competition',
];
export const AREA_LABEL: Readonly<Record<Area, string>> = {
  registration: 'Registration & Compliance',
  clearance: 'Physicals & Clearance',
  finance: 'Team Finance',
  documents: 'Documents & Agreements',
  communication: 'Team Communication',
  staff: 'Staff & Credentials',
  volunteers: 'Volunteers & Family Support',
  facilities: 'Facilities & Scheduling',
  hosting: 'Meet Hosting',
  equipment: 'Equipment & Inventory',
  travel: 'Travel & Logistics',
  competition: 'Competition preparation',
};
export interface Assignment {
  readonly area: Area;
  readonly owner: string;
  readonly status: 'assigned' | 'accepted';
  readonly by: string;
  readonly at: string;
}
export interface HomeBook {
  readonly id: 'home';
  readonly assignments: readonly Assignment[];
  /** Per coach: priority ids they acknowledged. Acknowledging changes no record. */
  readonly acks: Readonly<Record<string, readonly string[]>>;
  readonly checklist: Readonly<Record<string, Stamp>>;
}
interface Stamp {
  readonly by: string;
  readonly at: string;
}

export function sampleHome(): HomeBook {
  const at = '2027-06-01T09:00:00.000Z';
  return {
    id: 'home',
    assignments: [
      { area: 'registration', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'clearance', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'finance', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'documents', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'staff', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'volunteers', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'communication', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'facilities', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'hosting', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'equipment', owner: 'coach-asst', status: 'accepted', by: 'coach-head', at },
      { area: 'travel', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'competition', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
    ],
    acks: {},
    checklist: {},
  };
}

/** Adds any area missing from a home book saved before that area existed (owner: head coach). */
export function normalizeHome(h: HomeBook): HomeBook {
  const missing = AREAS.filter((a) => !h.assignments.some((x) => x.area === a));
  if (!missing.length) return h;
  const at = '2027-06-01T09:00:00.000Z';
  const add = missing.map((area) => ({ area, owner: HEAD, status: 'accepted' as const, by: HEAD, at }));
  return {
    ...h,
    assignments: [...add, ...h.assignments].sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area)),
  };
}

export function assign(h: HomeBook, area: Area, owner: string, role: string, s: Stamp): HomeBook {
  if (role !== 'head') throw new RecordError('assign.role', 'Only the head coach assigns operational areas.');
  return {
    ...h,
    assignments: h.assignments.map((a) =>
      a.area === area
        ? { area, owner, status: owner === s.by ? 'accepted' : 'assigned', by: s.by, at: s.at }
        : a,
    ),
  };
}

export function accept(h: HomeBook, area: Area, s: Stamp): HomeBook {
  const a = h.assignments.find((x) => x.area === area);
  if (!a || a.owner !== s.by)
    throw new RecordError('accept.owner', 'Only the assigned coach can accept this area.');
  return {
    ...h,
    assignments: h.assignments.map((x) => (x.area === area ? { ...x, status: 'accepted', at: s.at } : x)),
  };
}

export function acknowledge(h: HomeBook, coachId: string, priorityId: string, on: boolean): HomeBook {
  const cur = new Set(h.acks[coachId] ?? []);
  if (on) cur.add(priorityId);
  else cur.delete(priorityId);
  return { ...h, acks: { ...h.acks, [coachId]: [...cur] } };
}

export const PRESEASON: readonly string[] = [
  'Verify registration requirements',
  'Review applicable clearance status',
  'Confirm coaching staff assignments',
  'Prepare uniforms and equipment',
  'Confirm practice and competition schedules',
  'Publish family orientation information',
];
export function tick(h: HomeBook, item: string, on: boolean, s: Stamp): HomeBook {
  const c = { ...h.checklist };
  if (on) c[item] = s;
  else delete c[item];
  return { ...h, checklist: c };
}

// ---------- Priorities ----------

export type Level = 'immediate' | 'dueSoon' | 'upcoming' | 'recommended' | 'informational' | 'verification';
export const LEVELS: readonly Level[] = [
  'immediate',
  'dueSoon',
  'upcoming',
  'recommended',
  'informational',
  'verification',
];
export const LEVEL_LABEL: Readonly<Record<Level, string>> = {
  immediate: 'Immediate attention',
  dueSoon: 'Due soon',
  upcoming: 'Upcoming',
  recommended: 'Recommended',
  informational: 'Informational',
  verification: 'Verification needed',
};

export interface OpsPriority {
  readonly id: string;
  readonly level: Level;
  readonly area: Area;
  readonly title: string;
  readonly detail: string;
  /** Coach responsible: the area owner, or the head coach where only the head coach has the authority. */
  readonly owner: string;
  readonly due: string | null;
  /** The documented rule that produced this priority. */
  readonly rule: string;
  readonly href: string;
}

export function opsPriorities(x: HomeInput, h: HomeBook): OpsPriority[] {
  const owner = (a: Area) => h.assignments.find((z) => z.area === a)?.owner ?? HEAD;
  const out: OpsPriority[] = [];
  const eq = (item: string) => `/operations/equipment/?tab=registry&item=${item}`;
  for (const i of x.book.items.filter((z) => z.lifecycle === 'active')) {
    if (i.hold)
      out.push({
        id: `hold-${i.id}`,
        level: 'immediate',
        area: 'equipment',
        title: `${i.name}: safety hold`,
        detail: i.hold.reason,
        owner: HEAD,
        due: null,
        rule: 'A safety hold blocks issue until the head coach releases it with evidence.',
        href: eq(i.id),
      });
    for (const c of i.checkouts)
      if (c.due < x.today)
        out.push({
          id: `overdue-${i.id}-${c.holder}`,
          level: 'immediate',
          area: 'equipment',
          title: `${i.name}: return overdue`,
          detail: `${c.quantity > 1 ? `${c.quantity} with ` : 'With '}${c.holderName}, due ${c.due}`,
          owner: owner('equipment'),
          due: c.due,
          rule: 'A checked-out item past its expected return date. Administrative, not a charge or fault.',
          href: eq(i.id),
        });
      else if (daysBetween(x.today, c.due) <= 7)
        out.push({
          id: `return-${i.id}-${c.holder}`,
          level: 'upcoming',
          area: 'equipment',
          title: `${i.name}: return due`,
          detail: `${c.holderName}, due ${c.due}`,
          owner: owner('equipment'),
          due: c.due,
          rule: 'A checked-out item due back within 7 days.',
          href: eq(i.id),
        });
    if (i.inspectionRequired) {
      if (i.inspection === 'overdue' || i.inspection === 'failed')
        out.push({
          id: `insp-${i.id}`,
          level: 'immediate',
          area: 'equipment',
          title: `${i.name}: inspection ${i.inspection}`,
          detail: 'Unavailable until a passing inspection is recorded.',
          owner: owner('equipment'),
          due: null,
          rule: 'An inspection-required item with an overdue or failed inspection is unavailable.',
          href: eq(i.id),
        });
      else if (i.inspection === 'due')
        out.push({
          id: `insp-${i.id}`,
          level: 'dueSoon',
          area: 'equipment',
          title: `${i.name}: inspection due`,
          detail: 'Still available; record the inspection before it becomes overdue.',
          owner: owner('equipment'),
          due: null,
          rule: 'An inspection-required item whose inspection is recorded as due.',
          href: eq(i.id),
        });
      else if (i.inspection === 'unknown')
        out.push({
          id: `insp-${i.id}`,
          level: 'verification',
          area: 'equipment',
          title: `${i.name}: inspection status unknown`,
          detail: 'Unknown is not treated as current.',
          owner: owner('equipment'),
          due: null,
          rule: 'An inspection-required item with no recorded inspection status.',
          href: eq(i.id),
        });
    }
    if (i.maintenance === 'inService')
      out.push({
        id: `maint-${i.id}`,
        level: 'informational',
        area: 'equipment',
        title: `${i.name}: in service`,
        detail: 'Unavailable while in service.',
        owner: owner('equipment'),
        due: null,
        rule: 'Maintenance recorded as in service.',
        href: eq(i.id),
      });
  }
  const openCount = x.book.counts.find((c) => c.status === 'open');
  if (openCount)
    out.push({
      id: `count-${openCount.id}`,
      level: 'recommended',
      area: 'equipment',
      title: 'Physical count not applied',
      detail: 'Counted quantities change nothing until the head coach applies them.',
      owner: HEAD,
      due: null,
      rule: 'A physical count was started and has not been applied.',
      href: '/operations/equipment/?tab=count',
    });

  for (const t of x.trips.filter((z) => z.state !== 'cancelled' && z.state !== 'closed')) {
    const href = `/operations/travel/?trip=${t.id}&tab=overview`;
    const days = daysBetween(x.today, t.date);
    const open = t.disruptions.filter((d) => !d.resolved).length;
    if (open)
      out.push({
        id: `trip-exc-${t.id}`,
        level: 'immediate',
        area: 'travel',
        title: `${t.name}: ${open} open travel exception${open === 1 ? '' : 's'}`,
        detail: 'The trip cannot close until each exception is resolved.',
        owner: owner('travel'),
        due: t.date,
        rule: 'An unresolved exception on a trip.',
        href: `/operations/travel/?trip=${t.id}&tab=exceptions`,
      });
    if (days < 0) {
      out.push({
        id: `trip-recon-${t.id}`,
        level: 'recommended',
        area: 'travel',
        title: `${t.name}: reconcile and close the trip`,
        detail: `Trip date ${t.date} has passed.`,
        owner: owner('travel'),
        due: t.date,
        rule: 'A trip dated before today that is not closed.',
        href,
      });
      continue;
    }
    if (['draft', 'planning', 'approvalReview'].includes(t.state))
      out.push({
        id: `trip-auth-${t.id}`,
        level: days <= 14 ? 'dueSoon' : 'upcoming',
        area: 'travel',
        title: `${t.name}: trip not yet authorized`,
        detail: `Trip on ${t.date}, ${days} day${days === 1 ? '' : 's'} away.`,
        owner: HEAD,
        due: t.date,
        rule: 'A trip before Authorized: due soon within 14 days, otherwise upcoming. Only the head coach authorizes.',
        href,
      });
    if (t.conditions.length)
      out.push({
        id: `trip-cond-${t.id}`,
        level: 'verification',
        area: 'travel',
        title: `${t.name}: authorized with conditions`,
        detail: t.conditions.join('; '),
        owner: owner('travel'),
        due: t.date,
        rule: 'Approvals that were outstanding when the trip was authorized.',
        href,
      });
    const cap = capacity(t);
    if (t.vehicles.length && cap.remaining < 0)
      out.push({
        id: `trip-seats-${t.id}`,
        level: days <= 14 ? 'dueSoon' : 'upcoming',
        area: 'travel',
        title: `${t.name}: ${-cap.remaining} traveler${cap.remaining === -1 ? '' : 's'} without a usable seat`,
        detail: `${cap.travelers} travelers, ${cap.seats} usable seats.`,
        owner: owner('travel'),
        due: t.date,
        rule: 'Selected travelers exceed usable seats in active vehicles.',
        href: `/operations/travel/?trip=${t.id}&tab=transport`,
      });
  }

  const divisions: Division[] = x.team === 'all' ? ['girls', 'boys'] : [x.team];
  for (const m of x.meets) {
    if (!m.date) {
      out.push({
        id: `meet-date-${m.id}`,
        level: 'verification',
        area: 'competition',
        title: `${m.name}: date to be confirmed`,
        detail: 'Undated meets are left out of readiness and the calendar.',
        owner: owner('competition'),
        due: null,
        rule: 'A season competition with no recorded date.',
        href: '/planning/season-planner/',
      });
      continue;
    }
    const days = daysBetween(x.today, m.date);
    if (days < 0 || days > 30) continue;
    for (const d of divisions) {
      const l = x.lineups.find((z) => z.competitionId === m.id && z.division === d);
      if (!l || !AUTHORIZED.includes(l.state))
        out.push({
          id: `meet-lineup-${m.id}-${d}`,
          level: days <= 14 ? 'dueSoon' : 'upcoming',
          area: 'competition',
          title: `${m.name}: ${d === 'girls' ? 'girls' : 'boys'} lineup ${l ? 'not yet authorized' : 'not started'}`,
          detail: `Meet on ${m.date}, ${days} day${days === 1 ? '' : 's'} away.`,
          owner: HEAD,
          due: m.date,
          rule: 'A meet within 30 days whose lineup is not authorized: due soon within 14 days.',
          href: `/competition/lineup-builder/?meet=${m.id}`,
        });
    }
    if (!x.trips.some((t) => t.competitionId === m.id && t.state !== 'cancelled'))
      out.push({
        id: `meet-trip-${m.id}`,
        level: 'recommended',
        area: 'travel',
        title: `${m.name}: no trip record`,
        detail: 'Create a trip if the team travels to this meet.',
        owner: owner('travel'),
        due: m.date,
        rule: 'A meet within 30 days with no trip record. Not every meet needs one.',
        href: '/operations/travel/',
      });
  }
  if (x.registration) out.push(...registrationPriorities(x, x.registration, owner('registration')));
  if (x.clearance) out.push(...clearancePriorities(x, x.clearance, owner('clearance')));
  if (x.finance) out.push(...financePriorities(x, x.finance, owner('finance')));
  if (x.staff) out.push(...staffPriorities(x, x.staff, owner('staff')));
  if (x.facilities) out.push(...facilityPriorities(x, x.facilities, owner('facilities')));
  if (x.meetops) out.push(...meetPriorities(x, x.meetops, owner('competition')));
  if (x.hosting) out.push(...hostingPriorities(x, x.hosting, owner('hosting')));
  if (x.volunteers) out.push(...volunteerPriorities(x, x.volunteers, owner('volunteers')));
  if (x.documents) out.push(...documentPriorities(x, x.documents, owner('documents')));
  if (x.communications) out.push(...communicationPriorities(x, x.communications, owner('communication')));
  return out.sort(
    (a, b) =>
      LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (a.due ?? '9999').localeCompare(b.due ?? '9999'),
  );
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function registrationPriorities(x: HomeInput, b: RegistrationBook, own: string): OpsPriority[] {
  const ids = new Set(x.roster.filter((a) => inTeam(x.team, a.group)).map((a) => a.id));
  const st = b.obligations.filter((o) => ids.has(o.athleteId)).map((o) => effective(o, x.today));
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/registration/?tab=${tab}`;
  const queue = reviewQueue(b).filter((o) => ids.has(o.athleteId)).length;
  if (queue)
    out.push({
      id: 'reg-review',
      level: 'verification',
      area: 'registration',
      title: `${plural(queue, 'registration record')} awaiting review`,
      detail: 'Submitted evidence needs a disposition by the verification authority.',
      owner: own,
      due: null,
      rule: 'Obligations in Submitted, Under review or Conflicting.',
      href: href('review'),
    });
  const exc = exceptionQueue(b).filter((o) => ids.has(o.athleteId)).length;
  if (exc)
    out.push({
      id: 'reg-exceptions',
      level: 'dueSoon',
      area: 'registration',
      title: `${plural(exc, 'exception request')} awaiting a decision`,
      detail: 'The requirement stays in force until decided.',
      owner: HEAD,
      due: null,
      rule: 'An exception request without a decision. Only the head coach decides here.',
      href: href('exceptions'),
    });
  const expired = st.filter((s) => s === 'expired').length;
  if (expired)
    out.push({
      id: 'reg-expired',
      level: 'dueSoon',
      area: 'registration',
      title: `${plural(expired, 'registration record')} expired`,
      detail: 'Previously verified evidence is past its validity.',
      owner: own,
      due: null,
      rule: 'Verified evidence whose validity ended before today reads Expired.',
      href: href('matrix'),
    });
  const returned = st.filter((s) => s === 'returned').length;
  const open =
    st.filter((s) => s === 'notStarted' || s === 'inProgress' || s === 'unknown').length + returned;
  const days = daysBetween(x.today, b.deadline);
  if (open && days >= 0)
    out.push({
      id: 'reg-deadline',
      level: days <= 30 ? 'dueSoon' : 'upcoming',
      area: 'registration',
      title: `${plural(open, 'registration obligation')} not yet submitted`,
      detail: `Registration deadline ${b.deadline}, ${plural(days, 'day')} away${returned ? `; ${returned} returned for correction` : ''}.`,
      owner: own,
      due: b.deadline,
      rule: 'Obligations not started, in progress, unknown or returned before the registration deadline: due soon within 30 days.',
      href: href('matrix'),
    });
  return out;
}

/** Clearance priorities are counts only: athlete names stay inside Physicals & Clearance (delegated scope). */
function clearancePriorities(x: HomeInput, b: ClearanceBook, own: string): OpsPriority[] {
  const ids = new Set(x.roster.filter((a) => inTeam(x.team, a.group)).map((a) => a.id));
  const recs = b.records.filter((c) => ids.has(c.athleteId));
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/clearance/?tab=${tab}`;
  const expired = recs.filter((c) => docState(c, x.today) === 'expired').length;
  if (expired)
    out.push({
      id: 'cl-expired',
      level: 'immediate',
      area: 'clearance',
      title: `${plural(expired, 'physical')} expired`,
      detail:
        'Participation evidence is unresolved; the governing policy decides the effect. Not a medical decision.',
      owner: own,
      due: null,
      rule: 'Verified physical documentation past its recorded expiration.',
      href: href('renewals'),
    });
  const soon = recs.filter((c) => {
    const r = renewal(c, x.today);
    return docState(c, x.today) === 'verified' && r !== null && r.daysLeft >= 0 && r.daysLeft <= 30;
  }).length;
  if (soon)
    out.push({
      id: 'cl-expiring',
      level: 'dueSoon',
      area: 'clearance',
      title: `${plural(soon, 'physical')} expiring within 30 days`,
      detail: 'Renewal reminders do not renew a physical.',
      owner: own,
      due: null,
      rule: 'Verified physicals whose recorded expiration is within 30 days.',
      href: href('renewals'),
    });
  const missing = recs.filter((c) =>
    ['notReceived', 'submitted', 'underReview', 'returned'].includes(c.doc),
  ).length;
  if (missing)
    out.push({
      id: 'cl-docs',
      level: 'verification',
      area: 'clearance',
      title: `${plural(missing, 'athlete')} without verified physical documentation`,
      detail: 'Not received, returned or awaiting verification.',
      owner: own,
      due: null,
      rule: 'Physical documentation not verified. Missing is unresolved, never clear.',
      href: href('matrix'),
    });
  const review = recs.filter((c) =>
    activeRestrictions(c).some((r) => r.reviewOn !== null && r.reviewOn <= x.today),
  ).length;
  if (review)
    out.push({
      id: 'cl-review',
      level: 'verification',
      area: 'clearance',
      title: `${plural(review, 'restriction')} past the scheduled review date`,
      detail: 'Restrictions stay in force until the authority lifts them.',
      owner: own,
      due: null,
      rule: 'Active restriction whose review date has passed. A review date never lifts a restriction.',
      href: href('restrictions'),
    });
  const active = recs.filter((c) => activeRestrictions(c).length).length;
  if (active)
    out.push({
      id: 'cl-restrictions',
      level: 'informational',
      area: 'clearance',
      title: `${plural(active, 'athlete')} with published participation restrictions`,
      detail: 'Shown on Live Practice attendance for coaches in scope.',
      owner: own,
      due: null,
      rule: 'Athletes with at least one active published restriction.',
      href: href('restrictions'),
    });
  return out;
}

// ---------- Calendar and briefs ----------

export interface CalendarEntry {
  readonly date: string;
  readonly kind: 'meet' | 'trip' | 'reservation' | 'return';
  readonly text: string;
  readonly href: string;
}

export function operationsCalendar(x: HomeInput, days = 45): CalendarEntry[] {
  const end = addDays(x.today, days);
  const inRange = (d: string | null): d is string => !!d && d >= x.today && d <= end;
  const out: CalendarEntry[] = [];
  for (const m of x.meets)
    if (inRange(m.date))
      out.push({
        date: m.date,
        kind: 'meet',
        text: `${m.name} (priority ${m.priority})`,
        href: `/competition/meet-preparation/?meet=${m.id}`,
      });
  for (const t of x.trips)
    if (t.state !== 'cancelled' && inRange(t.date))
      out.push({
        date: t.date,
        kind: 'trip',
        text: `Trip: ${t.name}`,
        href: `/operations/travel/?trip=${t.id}&tab=overview`,
      });
  for (const i of x.book.items) {
    for (const r of i.reservations)
      if (r.status !== 'cancelled' && inRange(r.date))
        out.push({
          date: r.date,
          kind: 'reservation',
          text: `${i.name} reserved ${r.start}–${r.end}: ${r.purpose}`,
          href: '/operations/equipment/?tab=reservations',
        });
    for (const c of i.checkouts)
      if (inRange(c.due))
        out.push({
          date: c.due,
          kind: 'return',
          text: `${i.name} due back from ${c.holderName}`,
          href: `/operations/equipment/?tab=registry&item=${i.id}`,
        });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}

/** Daily: immediate items and anything due today or tomorrow. Weekly: everything due within 7 days plus verification. */
export function brief(ps: readonly OpsPriority[], today: string, kind: 'daily' | 'weekly') {
  const within = (d: string | null, n: number) => d !== null && daysBetween(today, d) <= n;
  return kind === 'daily'
    ? ps.filter((p) => p.level === 'immediate' || within(p.due, 1))
    : ps.filter(
        (p) =>
          p.level !== 'informational' &&
          (p.level === 'immediate' || p.level === 'verification' || within(p.due, 7)),
      );
}

/** Finance priorities are counts and totals only: no athlete balances or assistance appear on Home. */
function financePriorities(x: HomeInput, b: FinanceBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/finance/?tab=${tab}`;
  for (const c of CATEGORIES) {
    const p = position(b, c);
    if (p.allocation > 0 && p.uncommitted < 0)
      out.push({
        id: `fin-over-${c}`,
        level: 'immediate',
        area: 'finance',
        title: `${CATEGORY_LABEL[c]}: consumption exceeds the allocation`,
        detail: 'Actual expenses and open commitments are above the approved category amount.',
        owner: own,
        due: null,
        rule: 'Category actual + committed greater than its approved allocation.',
        href: href('overview'),
      });
  }
  const requested = b.expenses.filter((e) => e.state === 'requested').length;
  if (requested)
    out.push({
      id: 'fin-requests',
      level: 'dueSoon',
      area: 'finance',
      title: `${plural(requested, 'purchase request')} awaiting head coach approval`,
      detail: 'Nobody approves their own request.',
      owner: HEAD,
      due: null,
      rule: 'Expense requests within the coach limit not yet approved.',
      href: href('expenses'),
    });
  const director = b.expenses.filter((e) => e.state === 'directorReview').length;
  if (director)
    out.push({
      id: 'fin-director',
      level: 'verification',
      area: 'finance',
      title: `${plural(director, 'request')} awaiting a director decision`,
      detail: 'Above the coach limit; record the decision when it is made.',
      owner: own,
      due: null,
      rule: 'Expense requests routed above the coach approval limit.',
      href: href('expenses'),
    });
  if (b.budgets.some((v) => v.state === 'submitted'))
    out.push({
      id: 'fin-budget',
      level: 'recommended',
      area: 'finance',
      title: 'Budget version submitted, approval not recorded',
      detail: 'The approved version stays in force until the new one is approved.',
      owner: HEAD,
      due: null,
      rule: 'A submitted budget version without a recorded approval.',
      href: href('budget'),
    });
  const ids = x.roster.filter((a) => inTeam(x.team, a.group)).map((a) => a.id);
  for (const f of b.fees) {
    const days = daysBetween(x.today, f.due);
    if (days < -60 || days > 30) continue;
    const n = ids.filter(
      (id) => (account(b, id).lines.find((l) => l.fee.id === f.id)?.outstanding ?? 0) > 0,
    ).length;
    if (n)
      out.push({
        id: `fin-fee-${f.id}`,
        level: days < 0 ? 'verification' : days <= 14 ? 'dueSoon' : 'upcoming',
        area: 'finance',
        title: `${f.name}: ${plural(n, 'athlete')} with a balance`,
        detail: `Due ${f.due}. Team totals only; individual balances stay in Team Finance.`,
        owner: own,
        due: f.due,
        rule: 'A fee due within 30 days (or recently past) with outstanding balances. No eligibility consequence is inferred.',
        href: href('fees'),
      });
  }
  return out;
}

/** Staff priorities. Screening appears as a count only; it is restricted to the head coach. */
function staffPriorities(x: HomeInput, b: StaffBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/staff/?tab=${tab}`;
  const active = b.members.filter((m) => m.relationship === 'active');
  const required = active.flatMap((m) =>
    m.credentials.filter((c) => REQUIREMENTS[m.role].includes(c.category)).map((c) => ({ m, c })),
  );
  for (const { m, c } of required) {
    const v = validity(c, x.today);
    if (v === 'expired')
      out.push({
        id: `staff-exp-${c.id}`,
        level: 'immediate',
        area: 'staff',
        title: `${m.name}: ${c.name} expired`,
        detail: 'A role requirement is no longer met by a current credential.',
        owner: own,
        due: c.expires,
        rule: 'A credential required for the person’s role past its recorded expiration.',
        href: `/operations/staff/?tab=registry&staff=${m.id}`,
      });
    else if (v === 'approaching' && c.expires && daysBetween(x.today, c.expires) <= 30)
      out.push({
        id: `staff-soon-${c.id}`,
        level: 'dueSoon',
        area: 'staff',
        title: `${m.name}: ${c.name} expires ${c.expires}`,
        detail: 'A renewal application does not extend the old credential.',
        owner: own,
        due: c.expires,
        rule: 'A required credential expiring within 30 days.',
        href: href('credentials'),
      });
  }
  const unreviewed = active
    .flatMap((m) => m.credentials)
    .filter((c) => c.verification === 'unreviewed').length;
  if (unreviewed)
    out.push({
      id: 'staff-verify',
      level: 'verification',
      area: 'staff',
      title: `${plural(unreviewed, 'credential')} awaiting verification`,
      detail: 'Submitted evidence is not verified until a source is checked.',
      owner: HEAD,
      due: null,
      rule: 'Credentials with evidence submitted and no verification disposition.',
      href: href('credentials'),
    });
  const screen = active.filter(
    (m) =>
      REQUIREMENTS[m.role].includes('safeguarding') &&
      ['notOnFile', 'pending', 'reviewDue'].includes(m.screening.state),
  ).length;
  if (screen)
    out.push({
      id: 'staff-screening',
      level: 'verification',
      area: 'staff',
      title: `${plural(screen, 'staff screening disposition')} not current`,
      detail: 'Restricted: details are in Staff & Credentials for the head coach.',
      owner: HEAD,
      due: null,
      rule: 'Roles with a safeguarding requirement whose screening is not on file, pending or due for review.',
      href: href('command'),
    });
  const noBackup = coverage(b, x.roster, TRAINING_GROUPS, 15).filter((c) => !c.backups.length).length;
  if (noBackup)
    out.push({
      id: 'staff-continuity',
      level: 'recommended',
      area: 'staff',
      title: `${plural(noBackup, 'training group')} without a named backup coach`,
      detail: 'Continuity planning for absences.',
      owner: own,
      due: null,
      rule: 'Training groups where no active staff member is named as backup.',
      href: href('coverage'),
    });
  return out;
}

function upcomingSessions(b: FacilityBook, today: string) {
  const end = new Date(`${today}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 13);
  const last = end.toISOString().slice(0, 10);
  return b.reservations.filter(
    (r) => r.date >= today && r.date <= last && !['cancelled', 'declined'].includes(r.state),
  );
}

function facilityPriorities(x: HomeInput, b: FacilityBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/facilities/?tab=${tab}`;
  const soon = upcomingSessions(b, x.today);
  const hit = affected(b).filter((r) => r.date >= x.today).length;
  if (hit)
    out.push({
      id: 'fac-affected',
      level: 'immediate',
      area: 'facilities',
      title: `${plural(hit, 'session')} affected by a facility notice`,
      detail: 'Review alternatives; workout changes go to the coach.',
      owner: own,
      due: null,
      rule: 'Active or pending reservations on a date covered by an unreleased closure, limitation, maintenance or weather notice.',
      href: href('disruptions'),
    });
  const clash = soon.filter((r) => facilityConflicts(b, r).some((c) => c.kind !== 'closure')).length;
  if (clash)
    out.push({
      id: 'fac-conflicts',
      level: 'dueSoon',
      area: 'facilities',
      title: `${plural(clash, 'session')} with a scheduling conflict`,
      detail: 'Overlap, transition, unknown status, suitability or capacity.',
      owner: own,
      due: null,
      rule: 'Sessions in the next 14 days with a recorded conflict other than a notice.',
      href: href('reservations'),
    });
  const pending = soon.filter((r) => r.state === 'requested' || r.state === 'waitlisted').length;
  if (pending)
    out.push({
      id: 'fac-pending',
      level: 'verification',
      area: 'facilities',
      title: `${plural(pending, 'request')} awaiting the facility authority`,
      detail: 'Record the disposition with its reference when it arrives.',
      owner: own,
      due: null,
      rule: 'Requests sent to the facility authority with no recorded disposition, in the next 14 days.',
      href: href('reservations'),
    });
  const drafts = soon.filter((r) => r.state === 'draft').length;
  if (drafts)
    out.push({
      id: 'fac-drafts',
      level: 'upcoming',
      area: 'facilities',
      title: `${plural(drafts, 'draft request')} not yet sent`,
      detail: 'EOS never sends requests; contact the facility authority.',
      owner: own,
      due: null,
      rule: 'Draft reservation requests in the next 14 days.',
      href: href('reservations'),
    });
  return out;
}

function meetPriorities(x: HomeInput, b: MeetOpsBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  for (const m of Object.values(b.meets)) {
    const meet = x.meets.find((z) => z.id === m.competitionId);
    if (!meet || m.closed) continue;
    const href = `/competition/meet-operations/?meet=${meet.id}`;
    const r = m.registration;
    if (r.deadline && ['notStarted', 'preparing'].includes(r.state)) {
      const days = daysBetween(x.today, r.deadline);
      if (days <= 14)
        out.push({
          id: `meet-reg-${meet.id}`,
          level: days < 0 ? 'immediate' : 'dueSoon',
          area: 'competition',
          title: `${meet.name}: registration not submitted`,
          detail: `Planning deadline ${r.deadline}${days < 0 ? ' has passed' : `, ${plural(days, 'day')} away`}.`,
          owner: own,
          due: r.deadline,
          rule: 'Meet registration not recorded as submitted within 14 days of the planning deadline.',
          href,
        });
    }
    const waiting = Object.values(m.entries).filter((e) =>
      ['submitted', 'waitlisted', 'revisionPending'].includes(e.state),
    ).length;
    if (waiting)
      out.push({
        id: `meet-entries-${meet.id}`,
        level: 'verification',
        area: 'competition',
        title: `${meet.name}: ${plural(waiting, 'entry', 'entries')} awaiting the organizer`,
        detail: 'Submitted is not accepted; record the organizer’s disposition.',
        owner: HEAD,
        due: meet.date,
        rule: 'Entries submitted, waitlisted or pending revision without an organizer disposition.',
        href,
      });
    const scratches = m.scratches.filter((z) =>
      ['proposed', 'approved', 'submitted'].includes(z.state),
    ).length;
    if (scratches)
      out.push({
        id: `meet-scratch-${meet.id}`,
        level: 'dueSoon',
        area: 'competition',
        title: `${meet.name}: ${plural(scratches, 'scratch', 'scratches')} in progress`,
        detail: 'The original entry stands until the organizer acknowledges.',
        owner: own,
        due: meet.date,
        rule: 'Scratches proposed, approved or submitted without an organizer disposition.',
        href,
      });
    const disputed = Object.values(m.results).filter((v) => officialOf(v).disputed).length;
    if (disputed)
      out.push({
        id: `meet-results-${meet.id}`,
        level: 'verification',
        area: 'competition',
        title: `${meet.name}: ${plural(disputed, 'result')} disputed`,
        detail: 'Held for reconciliation with the organizer.',
        owner: own,
        due: null,
        rule: 'Results whose latest version is disputed.',
        href,
      });
  }
  return out;
}

function hostingPriorities(x: HomeInput, e: HostedEvent, own: string): OpsPriority[] {
  if (e.interruption === 'cancelled' || ['closeout', 'learning'].includes(e.phase)) return [];
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/meet-hosting/?tab=${tab}`;
  const days = daysBetween(x.today, e.date);
  const missing = e.approvals.filter((a) => !a.recorded);
  if (missing.length)
    out.push({
      id: 'host-approvals',
      level: days <= 30 ? 'dueSoon' : 'upcoming',
      area: 'hosting',
      title: `${e.name}: ${plural(missing.length, 'approval or reference', 'approvals or references')} not recorded`,
      detail: missing.map((a) => APPROVAL_LABEL[a.kind]).join(', '),
      owner: HEAD,
      due: e.date,
      rule: 'Hosting approvals and safety, medical and timing references the opening review needs: due soon within 30 days of the event.',
      href: href('configuration'),
    });
  const pending = e.teams.filter((t) => t.state === 'submitted' || t.state === 'underReview').length;
  if (pending)
    out.push({
      id: 'host-teams',
      level: 'verification',
      area: 'hosting',
      title: `${e.name}: ${plural(pending, 'team registration')} awaiting a disposition`,
      detail: 'Accept, waitlist or reject against planned capacity.',
      owner: HEAD,
      due: null,
      rule: 'Team registrations submitted or under review.',
      href: href('teams'),
    });
  const sched = scheduleIssues(e).length;
  if (sched)
    out.push({
      id: 'host-schedule',
      level: 'dueSoon',
      area: 'hosting',
      title: `${e.name}: ${plural(sched, 'race start')} too close to the previous race`,
      detail: 'Starts need the previous race’s planned occupancy plus course reset.',
      owner: own,
      due: null,
      rule: 'Race starts earlier than the previous start plus its planned duration and reset.',
      href: href('configuration'),
    });
  const unq = e.officials.filter((o) => o.state !== 'withdrawn' && o.qualification === 'unverified').length;
  if (unq)
    out.push({
      id: 'host-officials',
      level: 'verification',
      area: 'hosting',
      title: `${e.name}: ${plural(unq, 'official')} without a verified qualification`,
      detail: 'Availability never substitutes for a required qualification.',
      owner: own,
      due: null,
      rule: 'Assigned or proposed officials whose role needs a qualification that is not verified.',
      href: href('workforce'),
    });
  const gap = e.crews.reduce((n, c) => n + Math.max(0, c.required - c.assigned), 0);
  if (gap)
    out.push({
      id: 'host-volunteers',
      level: 'upcoming',
      area: 'hosting',
      title: `${e.name}: ${plural(gap, 'volunteer slot')} uncovered`,
      detail: 'Slot planning only.',
      owner: own,
      due: e.date,
      rule: 'Required volunteer slots minus assigned slots across crews.',
      href: href('workforce'),
    });
  return out;
}

/** Volunteer priorities: counts and opportunities only, never a family ranking. */
function volunteerPriorities(x: HomeInput, b: VolunteerBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = '/operations/volunteers/?tab=opportunities';
  for (const o of b.opportunities) {
    if (['cancelled', 'postponed', 'archived', 'reconciled', 'completed'].includes(o.state)) continue;
    const days = daysBetween(x.today, o.date);
    const gap = o.slots - slotsFilled(o);
    if (days >= 0 && days <= 14 && gap > 0)
      out.push({
        id: `vol-gap-${o.id}`,
        level: 'dueSoon',
        area: 'volunteers',
        title: `${o.name} (${o.date}): ${plural(gap, 'volunteer slot')} open`,
        detail: 'Requests reserve nothing until assigned.',
        owner: own,
        due: o.date,
        rule: 'An opportunity within 14 days with fewer assignments than required slots.',
        href,
      });
  }
  const asg = b.opportunities
    .filter((o) => !['cancelled', 'archived'].includes(o.state))
    .flatMap((o) => o.assignments);
  const requests = asg.filter((a) => a.state === 'requested' || a.state === 'underReview').length;
  if (requests)
    out.push({
      id: 'vol-requests',
      level: 'verification',
      area: 'volunteers',
      title: `${plural(requests, 'volunteer request')} awaiting review`,
      detail: 'Assignment checks requirements and other shifts.',
      owner: HEAD,
      due: null,
      rule: 'Family requests recorded and not yet assigned, declined or withdrawn.',
      href,
    });
  const exceptions = asg.filter((a) => a.state === 'exception').length;
  if (exceptions)
    out.push({
      id: 'vol-exceptions',
      level: 'verification',
      area: 'volunteers',
      title: `${plural(exceptions, 'volunteer assignment')} needing review`,
      detail: 'Missing requirements or a schedule conflict; EOS never clears regulated work.',
      owner: own,
      due: null,
      rule: 'Assignments held as exceptions.',
      href,
    });
  const toVerify = asg.filter((a) => a.state === 'completed').length;
  if (toVerify)
    out.push({
      id: 'vol-verify',
      level: 'recommended',
      area: 'volunteers',
      title: `${plural(toVerify, 'reported service record')} awaiting verification`,
      detail: 'Completion reported is not verified service.',
      owner: HEAD,
      due: null,
      rule: 'Assignments with completion reported and no verification.',
      href,
    });
  return out;
}

/** Document priorities: counts only, no document readiness score; acceptance clears no one. */
function documentPriorities(x: HomeInput, b: DocumentBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/documents/?tab=${tab}`;
  const ids = new Set(x.roster.filter((a) => inTeam(x.team, a.group)).map((a) => a.id));
  const inScope = (subject: string) => ids.has(subject) || !x.roster.some((a) => a.id === subject);
  const a = docApplicable(b).filter((i) => inScope(i.subject));
  const st = (i: (typeof a)[number]) => instState(i, x.today);
  for (const r of b.requirements.filter((z) => z.state === 'published')) {
    const days = daysBetween(x.today, r.due);
    const open = a.filter((i) => i.requirementId === r.id && st(i) === 'requested').length;
    if (open && days <= 14)
      out.push({
        id: `doc-due-${r.id}`,
        level: days < 0 ? 'immediate' : 'dueSoon',
        area: 'documents',
        title: `${r.name}: ${plural(open, 'submission')} outstanding`,
        detail: `${days < 0 ? 'Past due' : `Due ${r.due}`} · supports ${r.dependency}.`,
        owner: own,
        due: r.due,
        rule: 'A published requirement due within 14 days (or past due) with requested instances and nothing received.',
        href: href('requirements'),
      });
  }
  const correction = a.filter((i) => ['correction', 'incomplete'].includes(st(i))).length;
  if (correction)
    out.push({
      id: 'doc-correction',
      level: 'dueSoon',
      area: 'documents',
      title: `${plural(correction, 'document')} needing correction`,
      detail: 'Contributor action is required; prior evidence is kept.',
      owner: own,
      due: null,
      rule: 'Applicable instances recorded as incomplete or correction required.',
      href: href('review'),
    });
  const review = a.filter((i) =>
    ['submitted', 'awaitingReview', 'verificationPending'].includes(st(i)),
  ).length;
  if (review)
    out.push({
      id: 'doc-review',
      level: 'verification',
      area: 'documents',
      title: `${plural(review, 'submission')} awaiting review or verification`,
      detail: 'Submission is not verification; clinical evidence goes to the authorized professional.',
      owner: HEAD,
      due: null,
      rule: 'Applicable instances submitted, awaiting review or pending verification.',
      href: href('review'),
    });
  const renew = b.instances.filter(
    (i) =>
      inScope(i.subject) &&
      i.state === 'accepted' &&
      i.expires !== null &&
      daysBetween(x.today, i.expires) <= 30 &&
      !b.instances.some((z) => z.renewalOf === i.id),
  );
  if (renew.length)
    out.push({
      id: 'doc-renewals',
      level: 'upcoming',
      area: 'documents',
      title: `${plural(renew.length, 'accepted document')} expiring within 30 days`,
      detail: 'Start renewal; submitting a renewal does not extend the current validity.',
      owner: own,
      due: renew.map((i) => i.expires!).sort()[0],
      rule: 'Accepted evidence expiring within 30 days with no renewal started.',
      href: href('lifecycle'),
    });
  const disp = b.agreements.filter((g) => g.state === 'signaturesComplete').length;
  if (disp)
    out.push({
      id: 'doc-agreements',
      level: 'verification',
      area: 'documents',
      title: `${plural(disp, 'agreement')} signed and awaiting disposition`,
      detail: 'Complete signatures do not make an agreement effective.',
      owner: HEAD,
      due: null,
      rule: 'Agreements with signature evidence complete and no recorded disposition.',
      href: href('agreements'),
    });
  const wd = b.consents.filter((c) => c.withdrawal && !c.withdrawal.reviewed && inScope(c.subject)).length;
  if (wd)
    out.push({
      id: 'doc-withdrawals',
      level: 'immediate',
      area: 'documents',
      title: `${plural(wd, 'consent withdrawal')} with dependencies to review`,
      detail: 'Dependent activities are reviewed by their own authority.',
      owner: HEAD,
      due: null,
      rule: 'Consents withdrawn whose dependent activities have not been reviewed.',
      href: href('consent'),
    });
  return out;
}

/** Communication priorities: counts and messages, never a family or engagement score. */
function communicationPriorities(x: HomeInput, b: CommunicationBook, own: string): OpsPriority[] {
  const out: OpsPriority[] = [];
  const href = (tab: string) => `/operations/communication/?tab=${tab}`;
  const review = b.messages.filter((m) => m.state === 'review').length;
  if (review)
    out.push({
      id: 'com-review',
      level: 'verification',
      area: 'communication',
      title: `${plural(review, 'message')} awaiting approval`,
      detail: 'Approval binds the version, audience and channels.',
      owner: HEAD,
      due: null,
      rule: 'Messages submitted for approval.',
      href: href('compose'),
    });
  const ex = commExceptions(b, x.today);
  const blocked = ex.filter((e) => !/delivery|Delivery/.test(e.kind));
  if (blocked.length)
    out.push({
      id: 'com-blocked',
      level: 'immediate',
      area: 'communication',
      title: `${plural(blocked.length, 'scheduled message')} blocked or no longer valid`,
      detail: 'Expired approval or superseded source: nothing stale goes out.',
      owner: own,
      due: null,
      rule: 'Approved or scheduled messages failing dispatch revalidation, or blocked at dispatch.',
      href: href('delivery'),
    });
  const delivery = ex.length - blocked.length;
  if (delivery)
    out.push({
      id: 'com-delivery',
      level: 'recommended',
      area: 'communication',
      title: `${plural(delivery, 'delivery exception')} to review`,
      detail: 'Failed or unknown dispatches; never a penalty for the athlete or family.',
      owner: own,
      due: null,
      rule: 'Dispatches with failed or unknown evidence, or recipients no longer active.',
      href: href('delivery'),
    });
  const convs = b.conversations.filter((c) => c.state === 'needsResponse').length;
  if (convs)
    out.push({
      id: 'com-conversations',
      level: 'dueSoon',
      area: 'communication',
      title: `${plural(convs, 'conversation')} needing a response`,
      detail: 'Assigned staff reply within the conversation.',
      owner: own,
      due: null,
      rule: 'Conversations whose latest post is from a non-staff member.',
      href: href('inbox'),
    });
  return out;
}
