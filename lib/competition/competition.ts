// 011-C.1 Competition Command, Competition Calendar, Meet Preparation and Lineup Builder (UX-008,
// UX-008-A). Competitions come from the season record (one calendar, not a copy). Meet preparation
// and lineups are planning records with the shared lifecycle: a lineup is a coach decision, so it is
// validated, reviewed and authorized like any other plan. Nothing here submits entries, establishes
// eligibility or publishes communications (UX-008.03).
import type { Athlete, TrainingGroup } from '../domain/types';
import type { Competition, Priority, SeasonPlan } from '../planning/season';
import type { Issue } from '../planning/workout';

const issue = (level: Issue['level'], code: string, message: string, path = ''): Issue => ({
  level,
  code,
  message,
  path,
});

export type Division = 'girls' | 'boys';
export const DIVISIONS: readonly Division[] = ['girls', 'boys'];
export const DIVISION_LABEL: Readonly<Record<Division, string>> = { girls: 'Girls XC', boys: 'Boys XC' };
export const divisionOf = (g: TrainingGroup): Division => (g.startsWith('Girls') ? 'girls' : 'boys');

export const PRIORITY_PURPOSE: Readonly<Record<Priority, string>> = {
  A: 'Primary competitive objective',
  B: 'Important competitive assessment or qualification',
  C: 'Developmental competition and training evaluation',
};

const DAY = 86_400_000;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);

/** Dated competitions in date order (TBD ones are listed separately by the calendar). */
export function datedCompetitions(season: SeasonPlan): Competition[] {
  return season.competitions.filter((c) => c.date).sort((a, b) => a.date!.localeCompare(b.date!));
}

/** The first competition on or after today, else null. */
export function nextCompetition(season: SeasonPlan, today: string): Competition | null {
  return datedCompetitions(season).find((c) => c.date! >= today) ?? null;
}

export const daysUntil = (date: string, today: string) => Math.round((t(date) - t(today)) / DAY);

/** Season week (1 = the week the season starts) and the phase a date falls in. */
export function competitionWeek(season: SeasonPlan, date: string) {
  const week = Math.floor((t(date) - t(season.start)) / (7 * DAY)) + 1;
  const phase = season.phases.find((p) => p.start <= date && date <= p.end) ?? null;
  return { week, phase: phase?.name ?? null };
}

export function priorityCounts(season: SeasonPlan): Record<Priority, number> {
  const out: Record<Priority, number> = { A: 0, B: 0, C: 0 };
  for (const c of season.competitions) out[c.priority] += 1;
  return out;
}

// ---------- Meet preparation ----------

export interface PrepTaskDef {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  /** Where the work itself is done. Operations (Team Administration) arrives in a later release. */
  readonly workspace: 'lineup' | 'operations' | 'raceStrategy' | 'course';
}

/** UX-008.03 preparation checklist. */
export const PREP_TASKS: readonly PrepTaskDef[] = [
  {
    id: 'info',
    label: 'Confirm competition information',
    detail: 'Location, schedule, divisions and meet instructions',
    workspace: 'operations',
  },
  {
    id: 'eligibility',
    label: 'Review athlete eligibility',
    detail: 'Applicable clearance and participation restrictions',
    workspace: 'operations',
  },
  {
    id: 'entries',
    label: 'Prepare competition entries',
    detail: 'Varsity, JV and other eligible divisions',
    workspace: 'lineup',
  },
  {
    id: 'objectives',
    label: 'Review athlete race objectives',
    detail: 'Individual performance and execution goals',
    workspace: 'raceStrategy',
  },
  {
    id: 'course',
    label: 'Review course and conditions',
    detail: 'Course characteristics and environmental context',
    workspace: 'course',
  },
  {
    id: 'transport',
    label: 'Confirm transportation',
    detail: 'Departure, arrival and return arrangements',
    workspace: 'operations',
  },
  {
    id: 'equipment',
    label: 'Confirm equipment',
    detail: 'Uniforms, timing chips and race-day supplies',
    workspace: 'operations',
  },
  {
    id: 'instructions',
    label: 'Publish authorized meet instructions',
    detail: 'Athlete and parent communication',
    workspace: 'operations',
  },
];

export interface PrepTaskState {
  readonly done: boolean;
  readonly by?: string;
  readonly at?: string;
}

export interface MeetPrep {
  readonly competitionId: string;
  readonly competitionName: string;
  readonly tasks: Readonly<Record<string, PrepTaskState>>;
}

export const meetPrepId = (competitionId: string) => `mp-${competitionId}`;

export function newMeetPrep(c: Competition): MeetPrep {
  return { competitionId: c.id, competitionName: c.name, tasks: {} };
}

export function prepProgress(p: MeetPrep | null) {
  const done = PREP_TASKS.filter((d) => p?.tasks[d.id]?.done).length;
  return { done, total: PREP_TASKS.length, percent: Math.round((done / PREP_TASKS.length) * 100) };
}

export function toggleTask(p: MeetPrep, id: string, done: boolean, by: string, at: string): MeetPrep {
  if (!PREP_TASKS.some((d) => d.id === id)) throw new Error(`Unknown preparation task: ${id}`);
  return { ...p, tasks: { ...p.tasks, [id]: done ? { done, by, at } : { done: false, by, at } } };
}

export function validateMeetPrep(p: MeetPrep): Issue[] {
  const out: Issue[] = [];
  if (!p.competitionId) out.push(issue('error', 'meet.competition', 'Choose a competition.'));
  for (const id of Object.keys(p.tasks))
    if (!PREP_TASKS.some((d) => d.id === id))
      out.push(issue('error', 'meet.task', `Unknown task ${id}.`, `tasks.${id}`));
  return out;
}

// ---------- Lineups ----------

export type EntryStatus = 'varsity' | 'jv' | 'notEntered';
export const ENTRY_LABEL: Readonly<Record<EntryStatus, string>> = {
  varsity: 'Varsity',
  jv: 'JV',
  notEntered: 'Not entered',
};

/** Illustrative limit (UX-008.04). Actual limits come from the applicable meet rules. */
export const ILLUSTRATIVE_VARSITY_LIMIT = 7;
export const SCORING_RUNNERS = 5;

export interface Lineup {
  readonly competitionId: string;
  readonly competitionName: string;
  readonly division: Division;
  readonly varsityLimit: number;
  /** Athletes not listed are not entered. */
  readonly entries: Readonly<Record<string, EntryStatus>>;
  readonly notes: string;
}

export const lineupId = (competitionId: string, division: Division) => `lu-${competitionId}-${division}`;

export function newLineup(c: Competition, division: Division): Lineup {
  return {
    competitionId: c.id,
    competitionName: c.name,
    division,
    varsityLimit: ILLUSTRATIVE_VARSITY_LIMIT,
    entries: {},
    notes: '',
  };
}

export const entryOf = (l: Lineup | null, athleteId: string): EntryStatus =>
  l?.entries[athleteId] ?? 'notEntered';

export function setEntry(l: Lineup, athleteId: string, status: EntryStatus): Lineup {
  const entries = { ...l.entries };
  if (status === 'notEntered') delete entries[athleteId];
  else entries[athleteId] = status;
  return { ...l, entries };
}

export function lineupCounts(l: Lineup | null, roster: readonly Athlete[]) {
  const ids = roster.filter((a) => l && divisionOf(a.group) === l.division).map((a) => a.id);
  const v = ids.filter((id) => entryOf(l, id) === 'varsity').length;
  const jv = ids.filter((id) => entryOf(l, id) === 'jv').length;
  return { varsity: v, jv, notEntered: ids.length - v - jv, entered: v + jv, roster: ids.length };
}

/** Lineup rules. The roster is passed so athletes outside the division are caught. */
export function validateLineup(l: Lineup, roster: readonly Athlete[] = []): Issue[] {
  const out: Issue[] = [];
  if (!l.competitionId) out.push(issue('error', 'lineup.competition', 'Choose a competition.'));
  if (!Number.isInteger(l.varsityLimit) || l.varsityLimit < 1)
    out.push(
      issue(
        'error',
        'lineup.limit',
        'The varsity limit must be a whole number of at least 1.',
        'varsityLimit',
      ),
    );
  const byId = new Map(roster.map((a) => [a.id, a]));
  for (const id of Object.keys(l.entries)) {
    const a = byId.get(id);
    if (roster.length && !a)
      out.push(issue('error', 'lineup.unknown', `Unknown athlete ${id}.`, `entries.${id}`));
    else if (a && divisionOf(a.group) !== l.division)
      out.push(
        issue(
          'error',
          'lineup.division',
          `${a.name} is not in ${DIVISION_LABEL[l.division]}.`,
          `entries.${id}`,
        ),
      );
  }
  const v = Object.values(l.entries).filter((s) => s === 'varsity').length;
  if (v > l.varsityLimit)
    out.push(
      issue(
        'error',
        'lineup.overLimit',
        `Varsity has ${v} athletes; the limit is ${l.varsityLimit}.`,
        'entries',
      ),
    );
  if (v < SCORING_RUNNERS)
    out.push(
      issue(
        'warning',
        'lineup.scoring',
        `Varsity has ${v} of the ${SCORING_RUNNERS} runners a team needs to score.`,
        'entries',
      ),
    );
  return out;
}

// ---------- Selection evidence (UX-008.04: personal best alone should not decide) ----------

export interface SelectionEvidence {
  readonly best: number | null;
  readonly latest: number | null;
  /** Latest race minus the one before (negative = faster), null with fewer than two races. */
  readonly trend: number | null;
  readonly races: number;
  readonly sessions: number | null;
  readonly attendance: number | null;
  readonly pace: number | null;
}

const pct = ([a, b]: readonly [number, number]) => (b ? Math.round((a / b) * 100) : null);

export function selectionEvidence(a: Athlete): SelectionEvidence {
  const r = a.races;
  return {
    best: r.length ? Math.min(...r) : null,
    latest: r.length ? r[r.length - 1] : null,
    trend: r.length > 1 ? r[r.length - 1] - r[r.length - 2] : null,
    races: r.length,
    sessions: pct(a.sessions),
    attendance: pct(a.attendance),
    pace: pct(a.pace),
  };
}
