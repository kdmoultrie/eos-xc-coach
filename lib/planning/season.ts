// EEF-008.4 season plan (06.02 Season Planner, VR-022) and training blocks (06.03 Phase & Block
// Builder, VR-079). A season is a run of phases on whole Monday-to-Sunday weeks; a block is a
// mesocycle inside one phase. Week numbers count from the season's first Monday.
// Season fixture (founder ruling, 10 Dec 2026): the 2026 pattern placed on 2027 weeks.
import { isIsoDate } from './practice';
import { addDays, isMonday } from './week';
import type { Issue } from './workout';

/** Planned emphasis of a training quality: primary, secondary, maintenance, or not emphasized. */
export type Emphasis = 'P' | 'S' | 'M' | '-';
export const EMPHASES: readonly Emphasis[] = ['P', 'S', 'M', '-'];
export const EMPHASIS_LABELS: Record<Emphasis, string> = {
  P: 'Primary',
  S: 'Secondary',
  M: 'Maintenance',
  '-': 'Not emphasized',
};

/** Training qualities named in the Package 06 references (VR-022, VR-079). */
export const TRAINING_QUALITIES: readonly string[] = [
  'Aerobic capacity',
  'Threshold (LT)',
  'Critical velocity (CV)',
  'Race endurance',
  'Speed reserve',
  'Strength',
  'Running economy',
  'Restoration',
];

export interface Adaptations {
  readonly primary: string;
  readonly secondary: string;
  readonly maintenance: string;
  readonly methods: string;
}

export interface Phase extends Adaptations {
  readonly id: string;
  readonly name: string;
  /** Monday. */
  readonly start: string;
  /** Sunday. */
  readonly end: string;
  /** Emphasis per training quality (TRAINING_QUALITIES order). */
  readonly emphasis: readonly Emphasis[];
}

export type Priority = 'A' | 'B' | 'C';
export interface Competition {
  readonly id: string;
  readonly name: string;
  /** Null while the date is to be confirmed. */
  readonly date: string | null;
  readonly priority: Priority;
  /** The meet's developmental purpose (UX-008.02), if recorded. */
  readonly purpose?: string;
}

export interface SeasonPlan {
  readonly title: string;
  readonly start: string;
  readonly end: string;
  readonly phases: readonly Phase[];
  readonly competitions: readonly Competition[];
  readonly objectives: readonly string[];
  /** How many weeks ahead (counting the current week) may be published. Default 2. */
  readonly publicationHorizonWeeks?: number;
}

export interface Block extends Adaptations {
  /** The season record and phase this block belongs to. */
  readonly seasonId: string;
  readonly phaseId: string;
  readonly name: string;
  readonly objective: string;
  /** Monday. */
  readonly start: string;
  /** Sunday. */
  readonly end: string;
  /** One focus line per week of the block. */
  readonly weeklyFocus: readonly string[];
  /** Emphasis per training quality, per week: [quality][week]. */
  readonly stimulus: readonly (readonly Emphasis[])[];
}

const parse = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
const DAY = 86_400_000;
export const isSunday = (d: string) => isIsoDate(d) && new Date(parse(d)).getUTCDay() === 0;
/** Whole days from a to b. */
export const daysBetween = (a: string, b: string) => Math.round((parse(b) - parse(a)) / DAY);
/** Number of weeks in a Monday-to-Sunday span. */
export const weeksIn = (start: string, end: string) => Math.round((daysBetween(start, end) + 1) / 7);
/** Season week number (1-based) of a date; null outside the season. */
export function seasonWeek(season: Pick<SeasonPlan, 'start' | 'end'>, date: string): number | null {
  if (!isIsoDate(date) || date < season.start || date > season.end) return null;
  return Math.floor(daysBetween(season.start, date) / 7) + 1;
}
export const phaseOn = (season: SeasonPlan, date: string) =>
  season.phases.find((p) => p.start <= date && date <= p.end);
export const phaseCode = (season: SeasonPlan, phaseId: string) =>
  `P${season.phases.findIndex((p) => p.id === phaseId) + 1}`;
/** Mondays of every week in a span. */
export const weekStarts = (start: string, end: string) =>
  Array.from({ length: Math.max(0, weeksIn(start, end)) }, (_, i) => addDays(start, i * 7));

const issue = (level: Issue['level'], code: string, message: string, path: string): Issue => ({
  level,
  code,
  message,
  path,
});

function checkSpan(out: Issue[], label: string, start: string, end: string, path: string) {
  if (!isMonday(start)) out.push(issue('error', 'span.start', `${label} must start on a Monday.`, path));
  if (!isSunday(end)) out.push(issue('error', 'span.end', `${label} must end on a Sunday.`, path));
  if (isIsoDate(start) && isIsoDate(end) && end < start)
    out.push(issue('error', 'span.order', `${label} ends before it starts.`, path));
}

function checkAdaptations(out: Issue[], label: string, a: Adaptations, path: string) {
  if (!a.primary.trim())
    out.push(issue('warning', 'adaptation.primary', `${label} has no primary adaptation.`, path));
}

export function validateSeason(s: SeasonPlan): Issue[] {
  const out: Issue[] = [];
  if (!s.title.trim()) out.push(issue('error', 'title.empty', 'Give the season a title.', 'title'));
  checkSpan(out, 'The season', s.start, s.end, 'season');
  if (!s.phases.length)
    out.push(issue('error', 'phases.empty', 'Add at least one training phase.', 'phases'));
  s.phases.forEach((p, i) => {
    const path = `phases.${i}`;
    const label = p.name.trim() || `Phase ${i + 1}`;
    if (!p.name.trim()) out.push(issue('error', 'phase.name', `Phase ${i + 1} needs a name.`, path));
    checkSpan(out, label, p.start, p.end, path);
    checkAdaptations(out, label, p, path);
    const expected = i === 0 ? s.start : addDays(s.phases[i - 1].end, 1);
    if (isIsoDate(expected) && p.start !== expected)
      out.push(
        issue(
          'error',
          i === 0 ? 'phase.first' : 'phase.contiguous',
          i === 0
            ? `${label} must start when the season starts (${s.start}).`
            : `${label} must start the day after the previous phase ends (${expected}).`,
          path,
        ),
      );
  });
  const last = s.phases[s.phases.length - 1];
  if (last && last.end !== s.end)
    out.push(
      issue('error', 'phase.last', `The last phase must end when the season ends (${s.end}).`, 'phases'),
    );
  s.competitions.forEach((c, i) => {
    const path = `competitions.${i}`;
    if (!c.name.trim()) out.push(issue('error', 'competition.name', 'Name every competition.', path));
    if (c.date !== null && !isIsoDate(c.date))
      out.push(issue('error', 'competition.date', `${c.name || 'A competition'} has an invalid date.`, path));
    else if (c.date !== null && (c.date < s.start || c.date > s.end))
      out.push(issue('warning', 'competition.outside', `${c.name} is outside the season.`, path));
  });
  if (
    s.publicationHorizonWeeks !== undefined &&
    !(
      Number.isInteger(s.publicationHorizonWeeks) &&
      s.publicationHorizonWeeks >= 1 &&
      s.publicationHorizonWeeks <= 8
    )
  )
    out.push(
      issue('error', 'season.horizon', 'The publication horizon is 1 to 8 weeks.', 'publicationHorizonWeeks'),
    );
  if (!s.competitions.some((c) => c.priority === 'A'))
    out.push(issue('warning', 'competition.noA', 'No A-priority competition is planned.', 'competitions'));
  return out;
}

/**
 * Block rules. Pass the season the block belongs to (and the other blocks of that season) to check
 * phase fit and overlaps; without them those checks are skipped.
 */
export function validateBlock(
  b: Block,
  season?: SeasonPlan,
  others: readonly { id: string; block: Block }[] = [],
): Issue[] {
  const out: Issue[] = [];
  if (!b.name.trim()) out.push(issue('error', 'title.empty', 'Give the block a name.', 'name'));
  if (!b.objective.trim())
    out.push(issue('warning', 'block.objective', 'The block has no objective.', 'objective'));
  checkSpan(out, 'The block', b.start, b.end, 'block');
  checkAdaptations(out, 'The block', b, 'block');
  const weeks = isMonday(b.start) && isSunday(b.end) && b.end >= b.start ? weeksIn(b.start, b.end) : null;
  if (weeks !== null && b.weeklyFocus.filter((f) => f.trim()).length < weeks)
    out.push(issue('warning', 'block.weeklyFocus', 'Give every week of the block a focus.', 'weeklyFocus'));
  if (season) {
    const phase = season.phases.find((p) => p.id === b.phaseId);
    if (!phase)
      out.push(issue('error', 'block.phase', 'The block’s phase is no longer in the season.', 'phaseId'));
    else if (b.start < phase.start || b.end > phase.end)
      out.push(
        issue(
          'error',
          'block.outside',
          `The block must sit inside ${phase.name} (${phase.start} to ${phase.end}).`,
          'block',
        ),
      );
  }
  for (const o of others)
    if (o.block.seasonId === b.seasonId && b.start <= o.block.end && o.block.start <= b.end)
      out.push(issue('error', 'block.overlap', `The block overlaps ${o.block.name}.`, 'block'));
  return out;
}
