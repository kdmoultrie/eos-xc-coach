// 011-TA.5 Volunteers & Family Support (EOS-TA-009), coach and staff side only (founder ruling): family
// actions appear as recorded placeholders. A volunteer is a person identity kept apart from family
// relationship, volunteer status and qualifications; a parent is not automatically an authorized volunteer
// and a volunteer gets no access to athlete records. Assignment, acceptance, attendance, completion and
// verification are distinct; EOS never clears anyone for regulated work. No family leaderboard, commitment
// rating or athlete penalty. Contributions: pledged is not received; money is routed to Team Finance.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}

export type Requirement = 'orientation' | 'foodHandling' | 'safeguarding' | 'driver' | 'equipment';
export const REQ_LABEL: Readonly<Record<Requirement, string>> = {
  orientation: 'General volunteer orientation',
  foodHandling: 'Food handling requirement',
  safeguarding: 'Safeguarding and screening (restricted)',
  driver: 'Authorized driver and vehicle',
  equipment: 'Equipment-specific instruction',
};
export type QualState = 'verified' | 'pending' | 'expired' | 'notOnFile';

export interface Volunteer {
  readonly id: string;
  readonly name: string;
  /** Authorized family relationship, if any (athlete id). Independent of volunteer status. */
  readonly family: string | null;
  readonly status: 'interested' | 'active' | 'inactive';
  readonly organization: 'team' | 'booster';
  readonly interests: readonly string[];
  readonly availability: readonly string[];
  readonly qualifications: Readonly<Record<Requirement, QualState>>;
}

export type Category =
  'meal' | 'hospitality' | 'hostedEvent' | 'equipment' | 'travel' | 'fundraising' | 'recognition' | 'admin';
export const CATEGORY_LABEL: Readonly<Record<Category, string>> = {
  meal: 'Team meals',
  hospitality: 'Meet hospitality',
  hostedEvent: 'Hosted event',
  equipment: 'Equipment distribution',
  travel: 'Travel support',
  fundraising: 'Fundraising',
  recognition: 'Athlete recognition',
  admin: 'Administrative support',
};
export type OppState =
  | 'draft'
  | 'reviewed'
  | 'authorized'
  | 'published'
  | 'accepting'
  | 'coordinating'
  | 'underway'
  | 'completed'
  | 'reconciled'
  | 'archived'
  | 'cancelled'
  | 'postponed';
export const OPP_FLOW: readonly OppState[] = [
  'draft',
  'reviewed',
  'authorized',
  'published',
  'accepting',
  'coordinating',
  'underway',
  'completed',
  'reconciled',
  'archived',
];
export const OPP_LABEL: Readonly<Record<OppState, string>> = {
  draft: 'Draft',
  reviewed: 'Requirements reviewed',
  authorized: 'Authorized for publication',
  published: 'Published (recorded)',
  accepting: 'Accepting requests',
  coordinating: 'Assignment coordination',
  underway: 'Activity underway',
  completed: 'Activity completed',
  reconciled: 'Service reconciled',
  archived: 'Archived',
  cancelled: 'Cancelled',
  postponed: 'Postponed',
};

export type AsgState =
  | 'requested'
  | 'underReview'
  | 'proposed'
  | 'assigned'
  | 'accepted'
  | 'checkedIn'
  | 'completed'
  | 'verified'
  | 'withdrawn'
  | 'exception';
export const ASG_LABEL: Readonly<Record<AsgState, string>> = {
  requested: 'Requested by family (recorded)',
  underReview: 'Under review',
  proposed: 'Proposed',
  assigned: 'Assigned',
  accepted: 'Accepted (recorded)',
  checkedIn: 'Checked in',
  completed: 'Completion reported',
  verified: 'Service verified',
  withdrawn: 'Withdrawn',
  exception: 'Exception: review required',
};
export interface Assignment {
  readonly id: string;
  readonly volunteerId: string;
  readonly state: AsgState;
  readonly service?: { readonly minutes: number; readonly breakMinutes: number };
  readonly history: readonly Event[];
}

export interface Opportunity {
  readonly id: string;
  readonly name: string;
  readonly category: Category;
  readonly date: string;
  readonly start: string;
  readonly end: string;
  readonly location: string;
  readonly coordinator: string;
  readonly slots: number;
  readonly requirements: readonly Requirement[];
  readonly source: string | null;
  readonly state: OppState;
  readonly assignments: readonly Assignment[];
  readonly history: readonly Event[];
}

export type ContributionKind = 'food' | 'supplies' | 'equipmentLoan';
export interface Contribution {
  readonly id: string;
  readonly opportunityId: string;
  readonly volunteerId: string;
  readonly kind: ContributionKind;
  readonly description: string;
  readonly servings: number;
  readonly state: 'pledged' | 'received' | 'declined';
}

export interface VolunteerBook {
  readonly id: 'volunteers';
  readonly volunteers: readonly Volunteer[];
  readonly opportunities: readonly Opportunity[];
  readonly contributions: readonly Contribution[];
  readonly transitionMinutes: number;
  readonly season: Readonly<Record<string, Stamp | null>>;
}

export const SEASON_SUPPORT: readonly string[] = [
  'Preseason family orientation',
  'Uniform and equipment distribution',
  'Early-season team meals',
  'Meet hospitality rota',
  'Hosted invitational crews',
  'Championship travel support',
  'Senior recognition',
  'Postseason appreciation',
];

// ---------- Derived ----------

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
const FILLED: readonly AsgState[] = ['assigned', 'accepted', 'checkedIn', 'completed', 'verified'];

export function slotsFilled(o: Opportunity) {
  return o.assignments.filter((a) => FILLED.includes(a.state)).length;
}

/** Workforce distinctions (TA-009 §9.2): one person on three shifts is one volunteer and three assignments. */
export function workforce(b: VolunteerBook, from: string, to: string) {
  const ops = b.opportunities.filter(
    (o) => o.date >= from && o.date <= to && !['cancelled', 'archived'].includes(o.state),
  );
  const asg = ops.flatMap((o) => o.assignments);
  const count = (s: AsgState[]) => asg.filter((a) => s.includes(a.state)).length;
  return {
    activities: ops.length,
    requiredSlots: ops.reduce((n, o) => n + o.slots, 0),
    filledSlots: ops.reduce((n, o) => n + Math.min(o.slots, slotsFilled(o)), 0),
    uniqueVolunteers: new Set(asg.filter((a) => FILLED.includes(a.state)).map((a) => a.volunteerId)).size,
    accepted: count(['accepted', 'checkedIn', 'completed', 'verified']),
    attended: count(['checkedIn', 'completed', 'verified']),
    verified: count(['verified']),
    requests: count(['requested', 'underReview']),
    exceptions: count(['exception']),
  };
}

export function serviceHours(a: Assignment) {
  return a.service ? Math.max(0, a.service.minutes - a.service.breakMinutes) / 60 : 0;
}

/** Private per-person service totals: verified service only, never ranked or published. */
export function serviceOf(b: VolunteerBook, volunteerId: string) {
  const rows = b.opportunities.flatMap((o) =>
    o.assignments
      .filter((a) => a.volunteerId === volunteerId && a.state === 'verified')
      .map((a) => ({ o, a })),
  );
  return { activities: rows.length, hours: rows.reduce((n, r) => n + serviceHours(r.a), 0) };
}

export function qualificationGaps(b: VolunteerBook, o: Opportunity, volunteerId: string) {
  const v = b.volunteers.find((x) => x.id === volunteerId);
  if (!v) return o.requirements;
  return o.requirements.filter((r) => v.qualifications[r] !== 'verified');
}

/** Same-day overlap or insufficient transition against the volunteer's other filled assignments. */
export function scheduleConflict(b: VolunteerBook, o: Opportunity, volunteerId: string) {
  const s = mins(o.start);
  const e = mins(o.end);
  for (const x of b.opportunities) {
    if (x.id === o.id || x.date !== o.date || ['cancelled', 'archived'].includes(x.state)) continue;
    if (!x.assignments.some((a) => a.volunteerId === volunteerId && FILLED.includes(a.state))) continue;
    const xs = mins(x.start);
    const xe = mins(x.end);
    if (s < xe && e > xs) return `Overlaps ${x.name} ${x.start}–${x.end}`;
    if (Math.min(Math.abs(s - xe), Math.abs(xs - e)) < b.transitionMinutes)
      return `Less than ${b.transitionMinutes} min after ${x.name}`;
  }
  return null;
}

/** Single-day conflict explorer (TA-009 §10.1). */
export function shiftConflict(
  existing: [number, number],
  start: number,
  duration: number,
  transition: number,
) {
  const end = start + duration;
  const overlap = start < existing[1] && end > existing[0];
  const tight = !overlap && Math.min(Math.abs(start - existing[1]), Math.abs(existing[0] - end)) < transition;
  return { end, ok: !overlap && !tight, overlap, tight };
}

export function mealPlan(
  athletes: number,
  additional: number,
  reservePct: number,
  mealCostCents: number,
  contributed: number,
) {
  const planned = Math.ceil((athletes + additional) * (1 + reservePct / 100));
  const source = Math.max(0, planned - contributed);
  return { planned, source, budgetCents: source * mealCostCents, excess: Math.max(0, contributed - planned) };
}

export function demandForecast(
  activities: number,
  slots: number,
  hoursPerSlot: number,
  volunteers: number,
  hoursPerVolunteer: number,
) {
  const demand = activities * slots * hoursPerSlot;
  const capacity = volunteers * hoursPerVolunteer;
  const short = Math.max(0, demand - capacity);
  return {
    demand,
    capacity,
    short,
    more: hoursPerVolunteer > 0 ? Math.ceil(short / hoursPerVolunteer) : null,
  };
}

export function hoursScenario(people: number, minutesEach: number, breakEach: number) {
  const each = Math.max(0, minutesEach - breakEach) / 60;
  return { total: Math.round(people * each * 100) / 100, each: Math.round(each * 100) / 100 };
}

export function volunteerDims(b: VolunteerBook, from: string, to: string) {
  const w = workforce(b, from, to);
  const ops = b.opportunities.filter(
    (o) => o.date >= from && o.date <= to && !['cancelled', 'archived'].includes(o.state),
  );
  const filled = ops.flatMap((o) =>
    o.assignments.filter((a) => FILLED.includes(a.state)).map((a) => ({ o, a })),
  );
  const qualified = filled.filter(({ o, a }) => qualificationGaps(b, o, a.volunteerId).length === 0).length;
  const contribs = b.contributions.filter((c) => ops.some((o) => o.id === c.opportunityId));
  const safe = filled.filter(({ o }) => o.requirements.includes('safeguarding'));
  return [
    {
      id: 'availability',
      label: 'Volunteer availability',
      v: b.volunteers.filter((x) => x.status === 'active' && x.availability.length).length,
      n: null,
      unit: 'active volunteers with availability on file',
    },
    {
      id: 'demand',
      label: 'Workforce demand',
      v: w.requiredSlots,
      n: null,
      unit: 'required slots in the window',
    },
    {
      id: 'coverage',
      label: 'Assignment coverage',
      v: w.filledSlots,
      n: w.requiredSlots,
      unit: 'slots with an authorized assignment',
    },
    {
      id: 'qualification',
      label: 'Qualification coverage',
      v: qualified,
      n: filled.length,
      unit: 'assignments meeting their requirements',
    },
    {
      id: 'acceptance',
      label: 'Acceptance',
      v: w.accepted,
      n: filled.length,
      unit: 'assignments accepted (recorded)',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      v: w.attended,
      n: filled.length,
      unit: 'assignments with recorded check-in',
    },
    {
      id: 'completion',
      label: 'Service completion',
      v: w.verified,
      n: w.attended,
      unit: 'attended assignments with verified service',
    },
    {
      id: 'engagement',
      label: 'Family engagement',
      v: new Set(b.volunteers.filter((x) => x.family && x.status === 'active').map((x) => x.family)).size,
      n: null,
      unit: 'athlete families with an active volunteer (not a commitment measure)',
    },
    {
      id: 'contributions',
      label: 'Contribution fulfillment',
      v: contribs.filter((c) => c.state === 'received').length,
      n: contribs.filter((c) => c.state !== 'declined').length,
      unit: 'pledged contributions received',
    },
    {
      id: 'exceptions',
      label: 'Operational exceptions',
      v: w.exceptions,
      n: null,
      unit: 'assignments needing review',
    },
    {
      id: 'safeguarding',
      label: 'Safeguarding',
      v: safe.filter(
        ({ a }) =>
          b.volunteers.find((x) => x.id === a.volunteerId)?.qualifications.safeguarding === 'verified',
      ).length,
      n: safe.length,
      unit: 'assignments needing safeguarding with a recorded disposition',
    },
    {
      id: 'reconciliation',
      label: 'Reconciliation',
      v: ops.filter((o) => o.state === 'reconciled').length,
      n: ops.filter((o) => ['completed', 'reconciled'].includes(o.state)).length,
      unit: 'completed activities with service reconciled',
    },
  ];
}

// ---------- Actions ----------

function opp(b: VolunteerBook, id: string) {
  const o = b.opportunities.find((x) => x.id === id);
  if (!o) throw new RecordError('opp.none', 'No such opportunity.');
  return o;
}
function putOpp(b: VolunteerBook, o: Opportunity): VolunteerBook {
  return { ...b, opportunities: b.opportunities.map((x) => (x.id === o.id ? o : x)) };
}
const head = (role: string, what: string) => {
  if (role !== 'head') throw new RecordError('vol.role', `Only the head coach ${what} in this review build.`);
};

export function createOpportunity(
  b: VolunteerBook,
  d: {
    name: string;
    category: Category;
    date: string;
    start: string;
    end: string;
    location: string;
    slots: number;
    requirements: readonly Requirement[];
    source?: string | null;
  },
  s: Stamp,
): VolunteerBook {
  if (!d.name.trim() || !d.location.trim())
    throw new RecordError('opp.text', 'Name the opportunity and its location.');
  if (!Number.isInteger(d.slots) || d.slots < 1) throw new RecordError('opp.slots', 'At least one slot.');
  if (mins(d.end) <= mins(d.start)) throw new RecordError('opp.time', 'The end must be after the start.');
  const req = d.requirements.includes('orientation')
    ? d.requirements
    : ['orientation' as Requirement, ...d.requirements];
  const o: Opportunity = {
    ...d,
    id: `OPP-${b.opportunities.length + 1}`,
    requirements: req,
    coordinator: s.by,
    source: d.source ?? null,
    state: 'draft',
    assignments: [],
    history: [{ action: 'Draft created', ...s }],
  };
  return { ...b, opportunities: [...b.opportunities, o] };
}

/** Lifecycle in order; authorizing publication is the head coach's; nothing is published by EOS. */
export function advanceOpportunity(b: VolunteerBook, id: string, role: string, s: Stamp): VolunteerBook {
  const o = opp(b, id);
  const i = OPP_FLOW.indexOf(o.state);
  if (i < 0 || i === OPP_FLOW.length - 1)
    throw new RecordError('opp.flow', 'This opportunity cannot move further.');
  const next = OPP_FLOW[i + 1];
  if (next === 'authorized') head(role, 'authorizes publication');
  if (next === 'reconciled' && o.assignments.some((a) => ['checkedIn', 'completed'].includes(a.state)))
    throw new RecordError('opp.reconcile', 'Verify or correct reported service before reconciling.');
  return putOpp(b, { ...o, state: next, history: [...o.history, { action: OPP_LABEL[next], ...s }] });
}

export function interruptOpportunity(
  b: VolunteerBook,
  id: string,
  kind: 'cancelled' | 'postponed',
  reason: string,
  s: Stamp,
): VolunteerBook {
  if (!reason.trim()) throw new RecordError('opp.reason', 'Give the reason.');
  const o = opp(b, id);
  return putOpp(b, {
    ...o,
    state: kind,
    history: [...o.history, { action: OPP_LABEL[kind], note: reason, ...s }],
  });
}

/** A family request as received (family-facing app planned): recorded, it reserves nothing. */
export function recordRequest(b: VolunteerBook, oppId: string, volunteerId: string, s: Stamp): VolunteerBook {
  const o = opp(b, oppId);
  if (!['published', 'accepting', 'coordinating'].includes(o.state))
    throw new RecordError('asg.state', 'Requests are recorded while the opportunity is published.');
  if (o.assignments.some((a) => a.volunteerId === volunteerId && a.state !== 'withdrawn'))
    throw new RecordError('asg.dup', 'This volunteer already has a record for this opportunity.');
  const a: Assignment = {
    id: `ASG-${oppId}-${o.assignments.length + 1}`,
    volunteerId,
    state: 'requested',
    history: [{ action: ASG_LABEL.requested, ...s }],
  };
  return putOpp(b, { ...o, assignments: [...o.assignments, a] });
}

/**
 * Assigns a requested volunteer. Missing qualifications or a schedule conflict make it an exception for
 * review, never an assignment; capacity is respected. EOS never clears regulated work.
 */
export function assign(
  b: VolunteerBook,
  oppId: string,
  asgId: string,
  role: string,
  s: Stamp,
): VolunteerBook {
  head(role, 'authorizes assignments');
  const o = opp(b, oppId);
  const a = o.assignments.find((x) => x.id === asgId);
  if (!a || !['requested', 'underReview', 'proposed', 'exception'].includes(a.state))
    throw new RecordError('asg.state', 'Only a request or proposal can be assigned.');
  if (slotsFilled(o) >= o.slots)
    throw new RecordError('asg.capacity', 'All slots are filled; the request stays on record.');
  const v = b.volunteers.find((x) => x.id === a.volunteerId)!;
  if (v.status !== 'active')
    throw new RecordError(
      'asg.status',
      `${v.name} is not an active volunteer; a family relationship alone does not authorize volunteering.`,
    );
  const gaps = qualificationGaps(b, o, a.volunteerId);
  const clash = scheduleConflict(b, o, a.volunteerId);
  if (gaps.length || clash) {
    const note = [gaps.length ? `Missing: ${gaps.map((g) => REQ_LABEL[g]).join(', ')}` : '', clash ?? '']
      .filter(Boolean)
      .join('; ');
    return putOpp(b, {
      ...o,
      assignments: o.assignments.map((x) =>
        x.id === asgId
          ? { ...x, state: 'exception', history: [...x.history, { action: ASG_LABEL.exception, note, ...s }] }
          : x,
      ),
    });
  }
  return putOpp(b, {
    ...o,
    assignments: o.assignments.map((x) =>
      x.id === asgId ? { ...x, state: 'assigned', history: [...x.history, { action: 'Assigned', ...s }] } : x,
    ),
  });
}

const STEP: Partial<Record<AsgState, AsgState>> = {
  assigned: 'accepted',
  accepted: 'checkedIn',
  checkedIn: 'completed',
};
/** Acceptance, check-in and completion are separate recorded steps. */
export function stepAssignment(
  b: VolunteerBook,
  oppId: string,
  asgId: string,
  s: Stamp,
  service?: { minutes: number; breakMinutes: number },
): VolunteerBook {
  const o = opp(b, oppId);
  const a = o.assignments.find((x) => x.id === asgId);
  const next = a ? STEP[a.state] : undefined;
  if (!a || !next) throw new RecordError('asg.flow', 'No further step for this assignment.');
  if (next === 'completed') {
    if (
      !service ||
      !Number.isInteger(service.minutes) ||
      service.minutes <= 0 ||
      service.breakMinutes < 0 ||
      service.breakMinutes >= service.minutes
    )
      throw new RecordError('asg.service', 'Report attended minutes and excluded break minutes.');
  }
  return putOpp(b, {
    ...o,
    assignments: o.assignments.map((x) =>
      x.id === asgId
        ? {
            ...x,
            state: next,
            service: next === 'completed' ? service : x.service,
            history: [...x.history, { action: ASG_LABEL[next], ...s }],
          }
        : x,
    ),
  });
}

/** Service verification by the coordinating head coach; nobody verifies their own service. */
export function verifyService(
  b: VolunteerBook,
  oppId: string,
  asgId: string,
  role: string,
  s: Stamp,
): VolunteerBook {
  head(role, 'verifies service');
  const o = opp(b, oppId);
  const a = o.assignments.find((x) => x.id === asgId);
  if (!a || a.state !== 'completed')
    throw new RecordError('asg.verify', 'Only reported completion can be verified.');
  if (a.volunteerId === s.by) throw new RecordError('asg.self', 'Nobody verifies their own service.');
  return putOpp(b, {
    ...o,
    assignments: o.assignments.map((x) =>
      x.id === asgId
        ? {
            ...x,
            state: 'verified',
            history: [
              ...x.history,
              { action: ASG_LABEL.verified, note: `${serviceHours(x).toFixed(2)} h`, ...s },
            ],
          }
        : x,
    ),
  });
}

export function withdraw(
  b: VolunteerBook,
  oppId: string,
  asgId: string,
  reason: string,
  s: Stamp,
): VolunteerBook {
  if (!reason.trim()) throw new RecordError('asg.reason', 'Give the reason.');
  const o = opp(b, oppId);
  return putOpp(b, {
    ...o,
    assignments: o.assignments.map((x) =>
      x.id === asgId
        ? { ...x, state: 'withdrawn', history: [...x.history, { action: 'Withdrawn', note: reason, ...s }] }
        : x,
    ),
  });
}

export function setContribution(b: VolunteerBook, id: string, state: Contribution['state']): VolunteerBook {
  return { ...b, contributions: b.contributions.map((c) => (c.id === id ? { ...c, state } : c)) };
}

/** Opportunities from a hosted event's uncovered crew slots (TA-008); existing ones from the same source are kept. */
export function importCrews(
  b: VolunteerBook,
  event: { name: string; date: string; venue: string },
  crews: readonly { id: string; name: string; required: number; assigned: number }[],
  s: Stamp,
): VolunteerBook {
  let next = b;
  for (const c of crews) {
    const gap = c.required - c.assigned;
    const source = `hosting:${c.id}`;
    if (gap <= 0 || next.opportunities.some((o) => o.source === source)) continue;
    next = createOpportunity(
      next,
      {
        name: `${event.name}: ${c.name}`,
        category: 'hostedEvent',
        date: event.date,
        start: '06:30',
        end: '12:30',
        location: event.venue,
        slots: gap,
        requirements: /parking/i.test(c.name) ? [] : ['equipment'],
        source,
      },
      s,
    );
  }
  return next;
}

export function tickSeason(b: VolunteerBook, item: string, on: boolean, s: Stamp): VolunteerBook {
  return { ...b, season: { ...b.season, [item]: on ? s : null } };
}

// ---------- Fictional seed ----------

export function sampleVolunteers(): VolunteerBook {
  const at = '2027-07-01T15:00:00.000Z';
  const by = 'coach-head';
  const q = (o: Partial<Record<Requirement, QualState>>): Record<Requirement, QualState> => ({
    orientation: 'notOnFile',
    foodHandling: 'notOnFile',
    safeguarding: 'notOnFile',
    driver: 'notOnFile',
    equipment: 'notOnFile',
    ...o,
  });
  const volunteers: Volunteer[] = [
    {
      id: 'V1',
      name: 'Volunteer A (fictional)',
      family: 'avery',
      status: 'active',
      organization: 'team',
      interests: ['Team meals', 'Hospitality'],
      availability: ['Sat mornings', 'Meet days'],
      qualifications: q({ orientation: 'verified', foodHandling: 'verified' }),
    },
    {
      id: 'V2',
      name: 'Volunteer B (fictional)',
      family: 'sydney',
      status: 'active',
      organization: 'team',
      interests: ['Event setup', 'Equipment'],
      availability: ['Weekday evenings', 'Meet days'],
      qualifications: q({ orientation: 'verified', equipment: 'verified' }),
    },
    {
      id: 'V3',
      name: 'Volunteer C (fictional)',
      family: 'jordan',
      status: 'active',
      organization: 'booster',
      interests: ['Concessions', 'Fundraising'],
      availability: ['Meet days'],
      qualifications: q({ orientation: 'verified', foodHandling: 'expired' }),
    },
    {
      id: 'V4',
      name: 'Volunteer D (fictional)',
      family: 'demo-4',
      status: 'active',
      organization: 'team',
      interests: ['Travel support'],
      availability: ['Weekends'],
      qualifications: q({ orientation: 'verified', driver: 'pending', safeguarding: 'pending' }),
    },
    {
      id: 'V5',
      name: 'Volunteer E (fictional)',
      family: 'demo-9',
      status: 'interested',
      organization: 'team',
      interests: ['Team meals'],
      availability: ['Sat mornings'],
      qualifications: q({}),
    },
    {
      id: 'V6',
      name: 'Volunteer F (fictional)',
      family: null,
      status: 'active',
      organization: 'booster',
      interests: ['Hospitality', 'Recognition'],
      availability: ['Meet days'],
      qualifications: q({ orientation: 'verified', foodHandling: 'verified', equipment: 'verified' }),
    },
    {
      id: 'V7',
      name: 'Volunteer G (fictional)',
      family: 'demo-15',
      status: 'active',
      organization: 'team',
      interests: ['Event setup'],
      availability: ['Meet days'],
      qualifications: q({ orientation: 'verified', equipment: 'verified' }),
    },
    {
      id: 'V8',
      name: 'Volunteer H (fictional)',
      family: 'demo-22',
      status: 'inactive',
      organization: 'team',
      interests: ['Administrative'],
      availability: [],
      qualifications: q({ orientation: 'verified' }),
    },
  ];
  const ev = (action: string) => [{ action, by, at }];
  const asg = (
    id: string,
    volunteerId: string,
    state: AsgState,
    service?: { minutes: number; breakMinutes: number },
  ): Assignment => ({ id, volunteerId, state, service, history: ev(ASG_LABEL[state]) });
  const opportunities: Opportunity[] = [
    {
      id: 'OPP-1',
      name: 'Saturday team breakfast',
      category: 'meal',
      date: '2027-07-10',
      start: '07:00',
      end: '09:30',
      location: 'Campus pavilion (fictional)',
      coordinator: by,
      slots: 3,
      requirements: ['orientation', 'foodHandling'],
      source: null,
      state: 'completed',
      assignments: [
        asg('ASG-OPP-1-1', 'V1', 'verified', { minutes: 150, breakMinutes: 15 }),
        asg('ASG-OPP-1-2', 'V6', 'completed', { minutes: 150, breakMinutes: 0 }),
      ],
      history: ev('Completed'),
    },
    {
      id: 'OPP-2',
      name: 'Uniform and equipment distribution',
      category: 'equipment',
      date: '2027-07-20',
      start: '16:00',
      end: '18:00',
      location: 'Equipment room (fictional)',
      coordinator: by,
      slots: 3,
      requirements: ['orientation', 'equipment'],
      source: null,
      state: 'coordinating',
      assignments: [
        asg('ASG-OPP-2-1', 'V2', 'accepted'),
        asg('ASG-OPP-2-2', 'V7', 'requested'),
        asg('ASG-OPP-2-3', 'V3', 'requested'),
      ],
      history: ev('Assignment coordination'),
    },
    {
      id: 'OPP-3',
      name: 'Saturday team breakfast',
      category: 'meal',
      date: '2027-07-17',
      start: '07:00',
      end: '09:30',
      location: 'Campus pavilion (fictional)',
      coordinator: by,
      slots: 4,
      requirements: ['orientation', 'foodHandling'],
      source: null,
      state: 'accepting',
      assignments: [asg('ASG-OPP-3-1', 'V1', 'assigned'), asg('ASG-OPP-3-2', 'V5', 'requested')],
      history: ev('Accepting requests'),
    },
    {
      id: 'OPP-4',
      name: 'Season Opener meet hospitality',
      category: 'hospitality',
      date: '2027-08-28',
      start: '07:00',
      end: '11:00',
      location: 'Season Opener venue (fictional)',
      coordinator: by,
      slots: 4,
      requirements: ['orientation'],
      source: null,
      state: 'published',
      assignments: [],
      history: ev('Published (recorded)'),
    },
    {
      id: 'OPP-5',
      name: 'Championship travel support',
      category: 'travel',
      date: '2027-10-30',
      start: '06:00',
      end: '18:00',
      location: 'Charter departure lot (fictional)',
      coordinator: by,
      slots: 2,
      requirements: ['orientation', 'driver', 'safeguarding'],
      source: null,
      state: 'draft',
      assignments: [],
      history: ev('Draft created'),
    },
  ];
  return {
    id: 'volunteers',
    volunteers,
    opportunities,
    contributions: [
      {
        id: 'CTR-1',
        opportunityId: 'OPP-3',
        volunteerId: 'V1',
        kind: 'food',
        description: 'Fruit trays',
        servings: 30,
        state: 'pledged',
      },
      {
        id: 'CTR-2',
        opportunityId: 'OPP-3',
        volunteerId: 'V6',
        kind: 'food',
        description: 'Bagels',
        servings: 24,
        state: 'pledged',
      },
      {
        id: 'CTR-3',
        opportunityId: 'OPP-1',
        volunteerId: 'V1',
        kind: 'food',
        description: 'Oatmeal bar',
        servings: 40,
        state: 'received',
      },
      {
        id: 'CTR-4',
        opportunityId: 'OPP-2',
        volunteerId: 'V2',
        kind: 'equipmentLoan',
        description: 'Folding tables (loan)',
        servings: 0,
        state: 'pledged',
      },
    ],
    transitionMinutes: 30,
    season: {},
  };
}
