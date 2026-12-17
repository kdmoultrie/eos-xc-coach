// 011-TA.4 Meet Hosting & Event Operations (EOS-TA-008), cross country only: the team hosts a fictional
// invitational. Sixteen readiness dimensions stay independent; hosting authority, permits and sanctions are
// recorded from their authorities; team registrations are received and dispositioned (TA-007 is the
// participant side); officials' qualification and volunteer availability stay separate; race states advance
// only on recorded evidence (a scheduled time never starts a race); suspension and resumption come from the
// designated authority; results move provisional → official with an authorizing reference and corrections
// supersede; awards reference official results. Organizer actions are recorded; EOS publishes nothing.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}

export type Phase =
  | 'concept'
  | 'feasibility'
  | 'authorization'
  | 'configuration'
  | 'registration'
  | 'entries'
  | 'preparation'
  | 'openingReview'
  | 'execution'
  | 'results'
  | 'closeout'
  | 'learning';
export const PHASES: readonly Phase[] = [
  'concept',
  'feasibility',
  'authorization',
  'configuration',
  'registration',
  'entries',
  'preparation',
  'openingReview',
  'execution',
  'results',
  'closeout',
  'learning',
];
export const PHASE_LABEL: Readonly<Record<Phase, string>> = {
  concept: 'Concept',
  feasibility: 'Feasibility',
  authorization: 'Hosting authorization',
  configuration: 'Configuration',
  registration: 'Registration',
  entries: 'Entry administration',
  preparation: 'Preparation',
  openingReview: 'Opening review',
  execution: 'Execution',
  results: 'Results publication',
  closeout: 'Closeout',
  learning: 'Organizational learning',
};
export type Interruption = null | 'postponed' | 'suspended' | 'cancelled';

export type ApprovalKind = 'hosting' | 'sanction' | 'permit' | 'eap' | 'medical' | 'timing';
export const APPROVAL_LABEL: Readonly<Record<ApprovalKind, string>> = {
  hosting: 'Institutional hosting approval',
  sanction: 'Governing-body sanction',
  permit: 'Venue permit',
  eap: 'Emergency action plan reference',
  medical: 'Medical coverage arrangement',
  timing: 'Timing provider agreement',
};
export interface Approval {
  readonly kind: ApprovalKind;
  readonly authority: string;
  readonly reference: string | null;
  readonly recorded?: Stamp;
}

export type RaceState =
  | 'scheduled'
  | 'called'
  | 'reporting'
  | 'authorizedToStart'
  | 'inProgress'
  | 'completed'
  | 'provisional'
  | 'official'
  | 'suspended'
  | 'cancelled';
export const RACE_LABEL: Readonly<Record<RaceState, string>> = {
  scheduled: 'Scheduled',
  called: 'Called',
  reporting: 'Reporting',
  authorizedToStart: 'Authorized to start',
  inProgress: 'In progress',
  completed: 'Completed',
  provisional: 'Provisional result',
  official: 'Official result',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
};
const RACE_FLOW: readonly RaceState[] = [
  'scheduled',
  'called',
  'reporting',
  'authorizedToStart',
  'inProgress',
  'completed',
];

export interface Finisher {
  readonly bib: number;
  readonly name: string;
  readonly team: string;
  readonly seconds: number;
}
export interface ResultVersion extends Stamp {
  readonly kind: 'provisional' | 'official' | 'correction';
  readonly finishers: readonly Finisher[];
  readonly source: string;
  readonly reference: string | null;
}

export interface Race {
  readonly id: string;
  readonly name: string;
  readonly distanceM: number;
  readonly start: string;
  /** Planning estimate of course occupancy (minutes) before the next start. */
  readonly durationMin: number;
  readonly entryCapacity: number;
  readonly state: RaceState;
  readonly actualStart: string | null;
  readonly results: readonly ResultVersion[];
  readonly history: readonly Event[];
}

export type TeamState = 'submitted' | 'underReview' | 'accepted' | 'waitlisted' | 'rejected' | 'withdrawn';
export const TEAM_LABEL: Readonly<Record<TeamState, string>> = {
  submitted: 'Submitted',
  underReview: 'Under review',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};
export interface TeamReg {
  readonly id: string;
  readonly name: string;
  readonly entries: Readonly<Record<string, number>>;
  readonly state: TeamState;
  readonly checkIn: 'expected' | 'reported' | 'reviewRequired';
  readonly history: readonly Event[];
}

export type OfficialState = 'proposed' | 'assigned' | 'accepted' | 'checkedIn' | 'withdrawn';
export interface Official {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly qualification: 'verified' | 'unverified' | 'notRequired';
  readonly state: OfficialState;
}
export interface Crew {
  readonly id: string;
  readonly name: string;
  readonly required: number;
  readonly assigned: number;
}

export interface Course {
  readonly version: number;
  readonly description: string;
  readonly measuredM: number | null;
  readonly measurementEvidence: string | null;
  readonly approved: (Stamp & { readonly authority: string; readonly reference: string }) | null;
  readonly superseded: readonly { readonly version: number; readonly description: string }[];
}

export interface Budget {
  readonly teamFeeCents: number;
  readonly admissions: number;
  readonly ticketCents: number;
  readonly concessionsCents: number;
  readonly sponsorshipCents: number;
  readonly venueCents: number;
  readonly timingCents: number;
  readonly officialsCents: number;
  readonly suppliesCents: number;
  readonly awardsCents: number;
  readonly otherCents: number;
}

export interface HostedEvent {
  readonly id: 'hosting';
  readonly name: string;
  readonly date: string;
  readonly venue: string;
  readonly facilityResource: string;
  readonly phase: Phase;
  readonly interruption: Interruption;
  readonly interruptionNote: (Stamp & { readonly authority: string; readonly reference: string }) | null;
  readonly approvals: readonly Approval[];
  readonly course: Course;
  readonly races: readonly Race[];
  readonly resetMin: number;
  readonly teams: readonly TeamReg[];
  readonly officials: readonly Official[];
  readonly crews: readonly Crew[];
  readonly setup: Readonly<Record<string, Stamp | null>>;
  readonly budget: Budget;
  readonly awardsPerRace: number;
  readonly history: readonly Event[];
}

export const SETUP: readonly string[] = [
  'Start line and boxes',
  'Course marking and flags',
  'Finish chute and funnel',
  'Timing mats and backup',
  'Team camp area',
  'Medical tent location',
  'Spectator viewing and accessibility',
  'Parking and drop-off',
  'Awards area',
  'Restoration plan',
];

// ---------- Readiness ----------

export interface HostDim {
  readonly id: string;
  readonly label: string;
  readonly verified: number | null;
  readonly applicable: number | null;
  readonly note: string;
}

/** The sixteen TA-008 §5.1 dimensions, each with its own measure. Never combined. */
export function hostDims(e: HostedEvent): HostDim[] {
  const ap = (k: ApprovalKind[]) => {
    const xs = e.approvals.filter((a) => k.includes(a.kind));
    return { verified: xs.filter((a) => a.recorded).length, applicable: xs.length };
  };
  const accepted = e.teams.filter((t) => t.state === 'accepted');
  const decided = e.teams.filter((t) =>
    ['accepted', 'waitlisted', 'rejected', 'withdrawn'].includes(t.state),
  );
  const load = raceLoad(e);
  const offReq = e.officials.filter((o) => o.state !== 'withdrawn');
  const crewReq = e.crews.reduce((n, c) => n + c.required, 0);
  const crewAs = e.crews.reduce((n, c) => n + Math.min(c.assigned, c.required), 0);
  const schedule = scheduleIssues(e);
  const timingOfficial = e.officials.filter((o) => /timing/i.test(o.role) && o.state !== 'withdrawn');
  const b = hostBudget(e.budget, accepted.length);
  return [
    {
      id: 'governance',
      label: 'Event governance',
      ...ap(['hosting', 'sanction']),
      note: 'Hosting approval and sanction recorded with references',
    },
    {
      id: 'configuration',
      label: 'Competition configuration',
      verified: e.course.approved ? 1 : 0,
      applicable: 1,
      note: 'Course version approved by the course authority',
    },
    {
      id: 'registration',
      label: 'Registration',
      verified: decided.length,
      applicable: e.teams.length,
      note: 'Team registrations with an organizer disposition',
    },
    {
      id: 'entries',
      label: 'Entries',
      verified: load.filter((r) => r.entries <= r.capacity).length,
      applicable: load.length,
      note: 'Races within planned entry capacity',
    },
    {
      id: 'scheduling',
      label: 'Scheduling',
      verified: e.races.length - schedule.length,
      applicable: e.races.length,
      note: 'Race starts clear of the previous race plus reset',
    },
    {
      id: 'venue',
      label: 'Venue',
      verified: SETUP.filter((k) => e.setup[k]).length + ap(['permit']).verified,
      applicable: SETUP.length + ap(['permit']).applicable,
      note: 'Permit recorded and setup reviews marked',
    },
    {
      id: 'equipment',
      label: 'Equipment',
      verified: null,
      applicable: null,
      note: 'Uses Equipment & Inventory reservations (TA-005)',
    },
    {
      id: 'officials',
      label: 'Officials',
      verified: offReq
        .filter((o) => o.state === 'accepted' || o.state === 'checkedIn')
        .filter((o) => o.qualification !== 'unverified').length,
      applicable: offReq.length,
      note: 'Qualified officials who accepted their assignment',
    },
    {
      id: 'staff',
      label: 'Event staff',
      verified: null,
      applicable: null,
      note: 'Uses Staff & Credentials (TA-010)',
    },
    {
      id: 'volunteers',
      label: 'Volunteers',
      verified: crewAs,
      applicable: crewReq,
      note: 'Volunteer slots assigned (slot planning only)',
    },
    {
      id: 'timing',
      label: 'Timing',
      verified:
        ap(['timing']).verified +
        timingOfficial.filter((o) => o.state === 'accepted' || o.state === 'checkedIn').length,
      applicable: ap(['timing']).applicable + timingOfficial.length,
      note: 'Timing agreement and timing lead',
    },
    {
      id: 'scoring',
      label: 'Scoring',
      verified: null,
      applicable: null,
      note: 'Simplified five-runner convention; governing rules decide',
    },
    {
      id: 'safety',
      label: 'Safety',
      ...ap(['eap', 'medical']),
      note: 'Emergency plan and medical coverage references recorded (not a safety finding)',
    },
    {
      id: 'spectators',
      label: 'Spectator services',
      verified: ['Spectator viewing and accessibility', 'Parking and drop-off'].filter((k) => e.setup[k])
        .length,
      applicable: 2,
      note: 'Viewing, accessibility and parking reviews',
    },
    {
      id: 'financial',
      label: 'Financial',
      verified: b.balanceCents >= 0 ? 1 : 0,
      applicable: 1,
      note: 'Scenario balance not negative (planning only; Team Finance governs)',
    },
    {
      id: 'communications',
      label: 'Communications',
      verified: null,
      applicable: null,
      note: 'Team Communication (TA-012) planned',
    },
  ];
}

// ---------- Scheduling and capacity ----------

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Races whose start comes before the previous race (in start order) plus its duration and course reset. */
export function scheduleIssues(e: HostedEvent) {
  const rs = [...e.races]
    .filter((r) => r.state !== 'cancelled')
    .sort((a, b) => mins(a.start) - mins(b.start));
  const out: { race: string; gap: number; needed: number }[] = [];
  for (let i = 1; i < rs.length; i++) {
    const gap = mins(rs[i].start) - mins(rs[i - 1].start);
    const needed = rs[i - 1].durationMin + e.resetMin;
    if (gap < needed) out.push({ race: rs[i].id, gap, needed });
  }
  return out;
}

export function raceLoad(e: HostedEvent) {
  return e.races.map((r) => ({
    race: r.id,
    capacity: r.entryCapacity,
    entries: e.teams.filter((t) => t.state === 'accepted').reduce((n, t) => n + (t.entries[r.id] ?? 0), 0),
    pending: e.teams
      .filter((t) => ['submitted', 'underReview', 'waitlisted'].includes(t.state))
      .reduce((n, t) => n + (t.entries[r.id] ?? 0), 0),
  }));
}

// ---------- Finance ----------

export function hostBudget(b: Budget, acceptedTeams: number) {
  const revenueCents =
    acceptedTeams * b.teamFeeCents + b.admissions * b.ticketCents + b.concessionsCents + b.sponsorshipCents;
  const expensesCents =
    b.venueCents + b.timingCents + b.officialsCents + b.suppliesCents + b.awardsCents + b.otherCents;
  const balanceCents = revenueCents - expensesCents;
  return {
    revenueCents,
    expensesCents,
    balanceCents,
    marginPct: revenueCents > 0 ? Math.round((balanceCents / revenueCents) * 1000) / 10 : null,
  };
}

/** Paid admissions to break even (TA-008 §30.2): a ceiling, null when each admission contributes nothing. */
export function breakEven(
  fixedCents: number,
  otherNetCents: number,
  ticketCents: number,
  variableCents: number,
) {
  const per = ticketCents - variableCents;
  if (per <= 0) return { perCents: per, admissions: null };
  return { perCents: per, admissions: Math.max(0, Math.ceil((fixedCents - otherNetCents) / per)) };
}

// ---------- XC team scoring ----------

export interface TeamScore {
  readonly team: string;
  readonly score: number | null;
  readonly scorers: readonly number[];
  readonly displacers: readonly number[];
  readonly sixth: number | null;
}
/**
 * Simplified cross country convention: only teams with five finishers place; their top seven take team
 * places; the top five places sum; ties break on the sixth runner. Incomplete teams are listed unscored.
 */
export function xcTeamScores(finishers: readonly Finisher[]): TeamScore[] {
  const order = [...finishers].sort((a, b) => a.seconds - b.seconds);
  const counts = new Map<string, number>();
  for (const f of order) counts.set(f.team, (counts.get(f.team) ?? 0) + 1);
  const scoring = new Set([...counts].filter(([, n]) => n >= 5).map(([t]) => t));
  const taken = new Map<string, number>();
  const placesBy = new Map<string, number[]>();
  let place = 0;
  for (const f of order) {
    if (!scoring.has(f.team)) continue;
    const n = (taken.get(f.team) ?? 0) + 1;
    taken.set(f.team, n);
    if (n > 7) continue;
    place++;
    placesBy.set(f.team, [...(placesBy.get(f.team) ?? []), place]);
  }
  const out: TeamScore[] = [...counts.keys()].map((team) => {
    const ps = placesBy.get(team) ?? [];
    return {
      team,
      score: ps.length >= 5 ? ps.slice(0, 5).reduce((a, b) => a + b, 0) : null,
      scorers: ps.slice(0, 5),
      displacers: ps.slice(5, 7),
      sixth: ps[5] ?? null,
    };
  });
  return out.sort((a, b) => {
    if (a.score === null || b.score === null)
      return a.score === null ? (b.score === null ? a.team.localeCompare(b.team) : 1) : -1;
    return a.score - b.score || (a.sixth ?? 1e9) - (b.sixth ?? 1e9);
  });
}

// ---------- Actions ----------

function log(e: HostedEvent, action: string, s: Stamp, note?: string): HostedEvent {
  return { ...e, history: [...e.history, { action, note, ...s }] };
}
const head = (role: string, what: string) => {
  if (role !== 'head')
    throw new RecordError('host.role', `Only the head coach (event director here) ${what}.`);
};

export function recordApproval(
  e: HostedEvent,
  kind: ApprovalKind,
  reference: string,
  role: string,
  s: Stamp,
): HostedEvent {
  head(role, 'records approvals');
  if (!reference.trim()) throw new RecordError('host.ref', 'Record the authority’s reference.');
  return log(
    { ...e, approvals: e.approvals.map((a) => (a.kind === kind ? { ...a, reference, recorded: s } : a)) },
    `${APPROVAL_LABEL[kind]} recorded`,
    s,
    reference,
  );
}

/** Phases advance in order; authorization and opening review need their recorded approvals. */
export function advancePhase(e: HostedEvent, role: string, s: Stamp): HostedEvent {
  head(role, 'advances the event');
  if (e.interruption === 'cancelled') throw new RecordError('host.cancelled', 'The event is cancelled.');
  if (e.interruption === 'suspended')
    throw new RecordError('host.suspended', 'Record the resumption from the designated authority first.');
  const i = PHASES.indexOf(e.phase);
  const next = PHASES[i + 1];
  if (!next) throw new RecordError('host.end', 'The lifecycle is complete.');
  const need = (ks: ApprovalKind[]) =>
    ks.filter((k) => !e.approvals.find((a) => a.kind === k)?.recorded).map((k) => APPROVAL_LABEL[k]);
  if (e.phase === 'authorization') {
    const missing = need(['hosting', 'sanction', 'permit']);
    if (missing.length) throw new RecordError('host.auth', `Not recorded: ${missing.join(', ')}.`);
  }
  if (e.phase === 'configuration' && !e.course.approved)
    throw new RecordError('host.course', 'Record the course approval first.');
  if (e.phase === 'openingReview') {
    const missing = need(['eap', 'medical', 'timing']);
    if (missing.length) throw new RecordError('host.opening', `Opening review needs: ${missing.join(', ')}.`);
  }
  return log({ ...e, phase: next }, `Moved to ${PHASE_LABEL[next]}`, s);
}

/** Suspension, postponement, cancellation and resumption are recorded from the designated authority. */
export function interrupt(
  e: HostedEvent,
  kind: Exclude<Interruption, null> | 'resume',
  authority: string,
  reference: string,
  role: string,
  s: Stamp,
): HostedEvent {
  head(role, 'records event decisions');
  if (!authority.trim() || !reference.trim())
    throw new RecordError('host.ref', 'Record the designated authority and its reference.');
  if (kind === 'resume') {
    if (e.interruption !== 'suspended' && e.interruption !== 'postponed')
      throw new RecordError('host.resume', 'Nothing to resume.');
    return log(
      { ...e, interruption: null, interruptionNote: { ...s, authority, reference } },
      'Resumed (recorded)',
      s,
      `${authority} · ${reference}`,
    );
  }
  if (e.interruption === 'cancelled') throw new RecordError('host.cancelled', 'The event is cancelled.');
  const races =
    kind === 'suspended'
      ? e.races.map((r) =>
          r.state === 'inProgress' || r.state === 'authorizedToStart'
            ? { ...r, history: [...r.history, { action: 'Event suspended', ...s }] }
            : r,
        )
      : e.races;
  return log(
    { ...e, races, interruption: kind, interruptionNote: { ...s, authority, reference } },
    `${kind[0].toUpperCase()}${kind.slice(1)} (recorded)`,
    s,
    `${authority} · ${reference}`,
  );
}

export function setCourse(
  e: HostedEvent,
  c: { description: string; measuredM: number | null; measurementEvidence: string | null },
  s: Stamp,
): HostedEvent {
  if (!c.description.trim()) throw new RecordError('course.text', 'Describe the course version.');
  const course: Course = {
    version: e.course.version + 1,
    description: c.description,
    measuredM: c.measuredM,
    measurementEvidence: c.measurementEvidence,
    approved: null,
    superseded: [...e.course.superseded, { version: e.course.version, description: e.course.description }],
  };
  return log(
    { ...e, course },
    `Course version ${course.version} (needs approval; published course information and result comparability to be reviewed)`,
    s,
  );
}

export function approveCourse(
  e: HostedEvent,
  authority: string,
  reference: string,
  role: string,
  s: Stamp,
): HostedEvent {
  head(role, 'records the course approval');
  if (!authority.trim() || !reference.trim())
    throw new RecordError('course.ref', 'Record the approving authority and reference.');
  if (!e.course.measuredM || !e.course.measurementEvidence)
    throw new RecordError('course.measure', 'Record the measured distance and its evidence first.');
  return log(
    { ...e, course: { ...e.course, approved: { ...s, authority, reference } } },
    `Course version ${e.course.version} approved`,
    s,
    reference,
  );
}

export function teamDisposition(
  e: HostedEvent,
  id: string,
  state: TeamState,
  role: string,
  s: Stamp,
): HostedEvent {
  head(role, 'records team registration dispositions');
  const t = e.teams.find((x) => x.id === id);
  if (!t) throw new RecordError('team.none', 'No such team.');
  if (state === 'accepted') {
    const load = raceLoad(e);
    const over = e.races.filter(
      (r) => (t.entries[r.id] ?? 0) + (load.find((l) => l.race === r.id)?.entries ?? 0) > r.entryCapacity,
    );
    if (over.length)
      throw new RecordError(
        'team.capacity',
        `Accepting would exceed planned entry capacity in ${over.map((r) => r.name).join(', ')}; waitlist instead or revise capacity.`,
      );
  }
  return {
    ...e,
    teams: e.teams.map((x) =>
      x.id === id ? { ...x, state, history: [...x.history, { action: TEAM_LABEL[state], ...s }] } : x,
    ),
  };
}

export function teamCheckIn(e: HostedEvent, id: string, c: TeamReg['checkIn']): HostedEvent {
  return { ...e, teams: e.teams.map((x) => (x.id === id ? { ...x, checkIn: c } : x)) };
}

export function setOfficial(e: HostedEvent, id: string, state: OfficialState, role: string): HostedEvent {
  const o = e.officials.find((x) => x.id === id);
  if (!o) throw new RecordError('off.none', 'No such official.');
  if (state === 'assigned' && role !== 'head')
    throw new RecordError('off.role', 'Only the head coach (event director here) assigns officials.');
  if ((state === 'accepted' || state === 'checkedIn') && o.qualification === 'unverified')
    throw new RecordError(
      'off.qual',
      `${o.role} needs a verified qualification; availability cannot substitute for it.`,
    );
  return { ...e, officials: e.officials.map((x) => (x.id === id ? { ...x, state } : x)) };
}

export function setCrew(e: HostedEvent, id: string, assigned: number): HostedEvent {
  if (!Number.isInteger(assigned) || assigned < 0) throw new RecordError('crew.n', 'Whole numbers only.');
  return { ...e, crews: e.crews.map((c) => (c.id === id ? { ...c, assigned } : c)) };
}

export function tickSetup(e: HostedEvent, item: string, on: boolean, s: Stamp): HostedEvent {
  return { ...e, setup: { ...e.setup, [item]: on ? s : null } };
}

export function setBudget(e: HostedEvent, patch: Partial<Budget>): HostedEvent {
  for (const v of Object.values(patch))
    if (!Number.isInteger(v) || (v as number) < 0)
      throw new RecordError('budget.n', 'Whole, non-negative amounts only.');
  return { ...e, budget: { ...e.budget, ...patch } };
}

/**
 * Race-day states advance one step on recorded evidence. Starting needs the authorization step and an
 * actual start time; a scheduled time never starts a race. Races do not advance while the event is suspended.
 */
export function advanceRace(
  e: HostedEvent,
  raceId: string,
  actualStart: string | null,
  role: string,
  s: Stamp,
): HostedEvent {
  if (e.phase !== 'execution')
    throw new RecordError('race.phase', 'Race-day states are recorded during event execution.');
  if (e.interruption)
    throw new RecordError('race.interrupted', `The event is ${e.interruption}; record the resumption first.`);
  const r = e.races.find((x) => x.id === raceId);
  if (!r) throw new RecordError('race.none', 'No such race.');
  const i = RACE_FLOW.indexOf(r.state);
  if (i < 0 || i === RACE_FLOW.length - 1)
    throw new RecordError('race.flow', 'This race has no further race-day step.');
  const next = RACE_FLOW[i + 1];
  if (next === 'authorizedToStart' && role !== 'head')
    throw new RecordError('race.role', 'Only the head coach (referee stand-in) records start authorization.');
  if (next === 'inProgress' && !/^\d{1,2}:\d{2}$/.test(actualStart ?? ''))
    throw new RecordError('race.start', 'Record the actual start time (hh:mm).');
  return {
    ...e,
    races: e.races.map((x) =>
      x.id === raceId
        ? {
            ...x,
            state: next,
            actualStart: next === 'inProgress' ? actualStart : x.actualStart,
            history: [
              ...x.history,
              {
                action: RACE_LABEL[next],
                note: next === 'inProgress' ? `Actual start ${actualStart}` : undefined,
                ...s,
              },
            ],
          }
        : x,
    ),
  };
}

export function cancelRace(
  e: HostedEvent,
  raceId: string,
  authority: string,
  reference: string,
  role: string,
  s: Stamp,
): HostedEvent {
  head(role, 'records race cancellations');
  if (!authority.trim() || !reference.trim())
    throw new RecordError('race.ref', 'Record the authority and its reference.');
  return {
    ...e,
    races: e.races.map((x) =>
      x.id === raceId
        ? {
            ...x,
            state: 'cancelled',
            history: [
              ...x.history,
              { action: 'Cancelled (recorded)', note: `${authority} · ${reference}`, ...s },
            ],
          }
        : x,
    ),
  };
}

/** Results: provisional from the timing provider; official only with the authorizing reference; corrections supersede. */
export function addResults(
  e: HostedEvent,
  raceId: string,
  kind: ResultVersion['kind'],
  finishers: readonly Finisher[],
  source: string,
  reference: string | null,
  role: string,
  s: Stamp,
): HostedEvent {
  const r = e.races.find((x) => x.id === raceId);
  if (!r) throw new RecordError('race.none', 'No such race.');
  if (!source.trim()) throw new RecordError('res.source', 'Record the result source.');
  if (kind === 'provisional' && r.state !== 'completed' && r.state !== 'provisional')
    throw new RecordError('res.state', 'Provisional results follow a completed race.');
  if (kind !== 'provisional') {
    head(role, 'authorizes official results');
    if (!reference?.trim()) throw new RecordError('res.ref', 'Record the authorizing reference.');
    if (kind === 'official' && r.state !== 'provisional')
      throw new RecordError('res.state', 'An official result follows the provisional result.');
    if (kind === 'correction' && r.state !== 'official')
      throw new RecordError('res.state', 'A correction supersedes an official result.');
  }
  const bibs = new Set<number>();
  for (const f of finishers) {
    if (bibs.has(f.bib)) throw new RecordError('res.dup', `Bib ${f.bib} appears twice.`);
    bibs.add(f.bib);
  }
  return {
    ...e,
    races: e.races.map((x) =>
      x.id === raceId
        ? {
            ...x,
            state: kind === 'provisional' ? 'provisional' : 'official',
            results: [...x.results, { kind, finishers, source, reference, ...s }],
            history: [
              ...x.history,
              {
                action:
                  kind === 'provisional'
                    ? 'Provisional result'
                    : kind === 'official'
                      ? 'Official result authorized'
                      : 'Official correction',
                note: reference ?? source,
                ...s,
              },
            ],
          }
        : x,
    ),
  };
}

export function currentResult(r: Race) {
  return r.results.length ? r.results[r.results.length - 1] : null;
}

/** Awards reference the official result only; a provisional result awards nothing. */
export function awards(r: Race, perRace: number) {
  const cur = currentResult(r);
  if (!cur || cur.kind === 'provisional') return null;
  const order = [...cur.finishers].sort((a, b) => a.seconds - b.seconds);
  return {
    individuals: order.slice(0, perRace),
    teams: xcTeamScores(cur.finishers)
      .filter((t) => t.score !== null)
      .slice(0, 3),
  };
}

// ---------- Fictional seed ----------

const SCHOOLS = [
  'North Atlanta XC',
  'Riverside Prep (fictional)',
  'Oak Hill Academy (fictional)',
  'Lakeview High (fictional)',
  'Pine Ridge School (fictional)',
  'Westbrook Christian (fictional)',
  'Cedar Valley (fictional)',
];

/** Fictional finishers for a race: seven runners from each accepted team, deterministic times. */
export function sampleFinishers(e: HostedEvent, raceId: string): Finisher[] {
  const base = raceId.includes('girls') ? 1180 : 1010;
  const out: Finisher[] = [];
  e.teams
    .filter((t) => t.state === 'accepted')
    .forEach((t, ti) => {
      const n = Math.min(7, t.entries[raceId] ?? 0);
      for (let k = 0; k < n; k++) {
        const sec = base + ti * 9 + k * 23 + ((ti * 7 + k * 13) % 17);
        out.push({
          bib: 100 * (ti + 1) + k + (raceId.includes('girls') ? 50 : 0),
          name: `${t.name.split(' ')[0]} runner ${k + 1}`,
          team: t.name,
          seconds: sec,
        });
      }
    });
  return out;
}

export function sampleHosting(): HostedEvent {
  const at = '2027-06-25T15:00:00.000Z';
  const by = 'coach-head';
  const race = (
    id: string,
    name: string,
    start: string,
    durationMin: number,
    entryCapacity: number,
  ): Race => ({
    id,
    name,
    distanceM: 5000,
    start,
    durationMin,
    entryCapacity,
    state: 'scheduled',
    actualStart: null,
    results: [],
    history: [],
  });
  const team = (i: number, state: TeamState, v: number, jv: number): TeamReg => ({
    id: `T${i}`,
    name: SCHOOLS[i],
    entries: { 'girls-varsity': v, 'boys-varsity': v, 'girls-jv': jv, 'boys-jv': jv },
    state,
    checkIn: 'expected',
    history: [{ action: TEAM_LABEL[state], by, at }],
  });
  return {
    id: 'hosting',
    name: 'North Atlanta XC Invitational (fictional)',
    date: '2027-09-18',
    venue: 'Chastain Park trail loops (fictional)',
    facilityResource: 'R-PARK-5K',
    phase: 'registration',
    interruption: null,
    interruptionNote: null,
    approvals: [
      {
        kind: 'hosting',
        authority: 'School athletic director (fictional)',
        reference: 'AD-HOST-2027-04',
        recorded: { by, at },
      },
      {
        kind: 'sanction',
        authority: 'State association (fictional)',
        reference: 'SANC-XC-118',
        recorded: { by, at },
      },
      {
        kind: 'permit',
        authority: 'City parks permits office (fictional)',
        reference: 'PERMIT-EVT-55',
        recorded: { by, at },
      },
      { kind: 'eap', authority: 'School safety office (fictional)', reference: null },
      { kind: 'medical', authority: 'Sports medicine provider (fictional)', reference: null },
      { kind: 'timing', authority: 'Timing company (fictional)', reference: null },
    ],
    course: {
      version: 1,
      description: 'Two-loop 5K: start on the great lawn, 2.4 km loop twice, finish chute on the lawn',
      measuredM: 5000,
      measurementEvidence: 'Wheel measurement 2027-06-10 (fictional)',
      approved: { by, at, authority: 'Meet referee (fictional)', reference: 'COURSE-2027-1' },
      superseded: [],
    },
    races: [
      race('girls-varsity', 'Varsity girls 5K', '08:00', 30, 70),
      race('boys-varsity', 'Varsity boys 5K', '08:45', 25, 70),
      race('girls-jv', 'JV girls 5K', '09:20', 35, 60),
      race('boys-jv', 'JV boys 5K', '10:00', 30, 60),
    ],
    resetMin: 10,
    teams: [
      team(0, 'accepted', 7, 6),
      team(1, 'accepted', 7, 8),
      team(2, 'accepted', 7, 10),
      team(3, 'underReview', 7, 9),
      team(4, 'submitted', 6, 4),
      team(5, 'accepted', 7, 7),
      team(6, 'waitlisted', 7, 12),
    ],
    officials: [
      {
        id: 'O1',
        name: 'Fictional referee',
        role: 'Meet referee',
        qualification: 'verified',
        state: 'accepted',
      },
      { id: 'O2', name: 'Fictional starter', role: 'Starter', qualification: 'verified', state: 'accepted' },
      {
        id: 'O3',
        name: 'Fictional finish judge',
        role: 'Head finish judge',
        qualification: 'unverified',
        state: 'assigned',
      },
      {
        id: 'O4',
        name: 'Fictional timer',
        role: 'Timing lead',
        qualification: 'notRequired',
        state: 'assigned',
      },
      {
        id: 'O5',
        name: 'Fictional course umpire',
        role: 'Course umpire',
        qualification: 'verified',
        state: 'proposed',
      },
    ],
    crews: [
      { id: 'C1', name: 'Course marshals', required: 12, assigned: 9 },
      { id: 'C2', name: 'Finish chute', required: 6, assigned: 6 },
      { id: 'C3', name: 'Timing support', required: 3, assigned: 2 },
      { id: 'C4', name: 'Parking & drop-off', required: 4, assigned: 2 },
      { id: 'C5', name: 'Concessions', required: 6, assigned: 4 },
      { id: 'C6', name: 'Awards', required: 3, assigned: 3 },
      { id: 'C7', name: 'Setup & restoration', required: 8, assigned: 5 },
    ],
    setup: {},
    budget: {
      teamFeeCents: 25000,
      admissions: 300,
      ticketCents: 500,
      concessionsCents: 120000,
      sponsorshipCents: 50000,
      venueCents: 60000,
      timingCents: 120000,
      officialsCents: 40000,
      suppliesCents: 30000,
      awardsCents: 45000,
      otherCents: 20000,
    },
    awardsPerRace: 10,
    history: [{ action: 'Event created (fictional)', by, at }],
  };
}
