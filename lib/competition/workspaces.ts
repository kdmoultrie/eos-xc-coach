// The Competition destination's connected workspaces (UX-008-A §2), released one slice at a time.
export interface CompetitionWorkspace {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly href?: string;
  /** The release that brings a planned workspace. */
  readonly release?: string;
}

export const COMPETITION_WORKSPACES: readonly CompetitionWorkspace[] = [
  {
    id: 'command',
    name: 'Competition Command',
    note: 'Executive competition overview',
    href: '/competition/',
  },
  {
    id: 'calendar',
    name: 'Competition Calendar',
    note: 'Season schedule and objectives',
    href: '/competition/calendar/',
  },
  {
    id: 'meet',
    name: 'Meet Preparation',
    note: 'Entries, logistics and preparation',
    href: '/competition/meet-preparation/',
  },
  {
    id: 'lineup',
    name: 'Lineup Builder',
    note: 'Varsity and JV selection',
    href: '/competition/lineup-builder/',
  },
  {
    id: 'intelligence',
    name: 'Race Intelligence',
    note: 'Recorded performance and race history',
    href: '/competition/race-intelligence/',
  },
  {
    id: 'strategy',
    name: 'Race Strategy',
    note: 'Individual race plans',
    href: '/competition/race-strategy/',
  },
  {
    id: 'course',
    name: 'Course Intelligence',
    note: 'Course segments and conditions',
    href: '/competition/course/',
  },
  {
    id: 'benchmarks',
    name: 'Competitive Benchmarks',
    note: 'Team depth and pack',
    href: '/competition/benchmarks/',
  },
  { id: 'scoring', name: 'Team Scoring', note: 'Scoring scenarios', href: '/competition/team-scoring/' },
  {
    id: 'championship',
    name: 'Championship Intelligence',
    note: 'Championship preparation',
    href: '/competition/championship/',
  },
  {
    id: 'meetops',
    name: 'Meet Operations',
    note: 'Registration, entries, scratches, results and closeout',
    href: '/competition/meet-operations/',
  },
  {
    id: 'live',
    name: 'Live Competition',
    note: 'Race-day check-in, timing and reconciliation',
    href: '/competition/live/',
  },
  {
    id: 'review',
    name: 'Post-Race Review',
    note: 'Results, evidence and decisions',
    href: '/competition/post-race/',
  },
];
