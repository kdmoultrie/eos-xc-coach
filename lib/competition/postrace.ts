// 011-I Post-Race Review (UX-008-D §1–4, §13). Results come from the race day's finish captures: they
// are coach-reported manual times, reviewed or not, and never official until official results are
// recorded (a later release). A faster time than the recorded best is a "reported" personal best only.
// Missing finishes stay missing; a checked-in athlete with no finish is "no finish recorded", not a DNF.
import type { Athlete } from '../domain/types';
import type { Issue } from '../planning/workout';
import { raceHistory } from './race';
import { CHECKPOINTS, FINISH, checkInOf, splitOf, type Race, type RaceDay } from './raceday';

export type ResultStatus = 'finished' | 'noFinish' | 'dns';

export interface ResultRow {
  readonly athleteId: string;
  readonly status: ResultStatus;
  /** Finish time in seconds (tenths kept); null when not recorded. */
  readonly seconds: number | null;
  readonly review: 'manual' | 'reviewed' | null;
  readonly corrected: boolean;
  readonly previousBest: number | null;
  /** seconds − previous best; negative = faster. */
  readonly vsBest: number | null;
  readonly reportedBest: boolean;
  readonly splitsRecorded: number;
}

export function resultRows(r: Race, roster: readonly Athlete[]): ResultRow[] {
  return r.entered
    .map((id) => {
      const a = roster.find((x) => x.id === id);
      const st = checkInOf(r, id);
      const fin = splitOf(r, id, FINISH);
      const seconds = fin?.ms != null ? Math.round(fin.ms / 100) / 10 : null;
      const best = a ? raceHistory(a).best : null;
      const vs = seconds !== null && best !== null ? Math.round((seconds - best) * 10) / 10 : null;
      return {
        athleteId: id,
        status: (st === 'withdrawn' || st === 'absent'
          ? 'dns'
          : seconds !== null
            ? 'finished'
            : 'noFinish') as ResultStatus,
        seconds,
        review: fin?.ms != null ? fin.review : null,
        corrected: !!fin?.corrections.length,
        previousBest: best,
        vsBest: vs,
        reportedBest: vs !== null && vs < 0,
        splitsRecorded: CHECKPOINTS.filter((_, i) => splitOf(r, id, i)?.ms != null).length,
      };
    })
    .sort((a, b) => (a.seconds ?? Infinity) - (b.seconds ?? Infinity));
}

export function postRaceSummary(day: RaceDay, roster: readonly Athlete[]) {
  let started = 0;
  let finished = 0;
  let bests = 0;
  let reviewed = 0;
  let open = 0;
  for (const k of day.order) {
    const r = day.races[k];
    const rows = resultRows(r, roster);
    started += rows.filter((x) => x.status !== 'dns').length;
    finished += rows.filter((x) => x.status === 'finished').length;
    bests += rows.filter((x) => x.reportedBest).length;
    reviewed += rows.filter((x) => x.review === 'reviewed').length;
    if (r.status !== 'closed') open += 1;
  }
  return { started, finished, reportedBests: bests, reviewed, verified: 0, openRaces: open };
}

export interface RaceReport {
  readonly competitionId: string;
  readonly competitionName: string;
  readonly text: string;
}
export const raceReportId = (competitionId: string) => `rr-${competitionId}`;

export function validateRaceReport(r: RaceReport): Issue[] {
  return r.text.trim()
    ? []
    : [{ level: 'error', code: 'report.text', message: 'The report is empty.', path: 'text' }];
}

const t = (s: number) => {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  const whole = Math.floor(rest);
  const tenth = Math.round((rest - whole) * 10);
  return `${m}:${String(whole).padStart(2, '0')}${tenth ? `.${tenth}` : ''}`;
};

/** A plain draft from the records, for the coach to edit. It states what is and is not verified. */
export function draftReport(day: RaceDay, roster: readonly Athlete[], name: (id: string) => string): string {
  const lines = [
    `${day.competitionName} — ${day.date}`,
    'Coach-reported results; official results pending.',
    '',
  ];
  for (const k of day.order) {
    const r = day.races[k];
    const rows = resultRows(r, roster);
    lines.push(`${r.label}`);
    for (const x of rows) {
      if (x.status === 'dns') lines.push(`- ${name(x.athleteId)}: did not start`);
      else if (x.seconds === null) lines.push(`- ${name(x.athleteId)}: no finish time recorded`);
      else
        lines.push(
          `- ${name(x.athleteId)}: ${t(x.seconds)}${x.reportedBest ? ' (reported personal best)' : ''}`,
        );
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
