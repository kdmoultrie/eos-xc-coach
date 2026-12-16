// 011-O.1 Operations Home (EOS-TA-001): independent readiness dimensions (verified ÷ applicable, never
// averaged), an operations priority board calculated from documented rules over the records that exist
// (equipment, travel, competitions and lineups), staff area responsibilities, acknowledgment that changes
// nothing, an operations calendar and daily/weekly briefs drawn from the same priorities.
import type { Division } from '../competition/competition';
import type { EquipmentBook } from './equipment';
import { RecordError } from './errors';
import { capacity, type Trip } from './travel';

// ---------- Context ----------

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
}

const PLANNED_DIMENSIONS: readonly [string, string, string][] = [
  ['registration', 'Registration', 'TA-002'],
  ['clearance', 'Athletic clearance', 'TA-003'],
  ['compliance', 'Administrative compliance', 'TA-002'],
  ['finance', 'Financial obligations', 'TA-004'],
  ['credentials', 'Staff credentials', 'TA-010'],
  ['facilities', 'Facility preparation', 'TA-011'],
  ['volunteers', 'Volunteer coverage', 'TA-009'],
  ['communications', 'Required communications', 'TA-012'],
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
  const built: Dimension[] = [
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

export type Area = 'equipment' | 'travel' | 'competition';
export const AREA_LABEL: Readonly<Record<Area, string>> = {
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
      { area: 'equipment', owner: 'coach-asst', status: 'accepted', by: 'coach-head', at },
      { area: 'travel', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
      { area: 'competition', owner: 'coach-head', status: 'accepted', by: 'coach-head', at },
    ],
    acks: {},
    checklist: {},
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

const HEAD = 'coach-head';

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
  return out.sort(
    (a, b) =>
      LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (a.due ?? '9999').localeCompare(b.due ?? '9999'),
  );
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
