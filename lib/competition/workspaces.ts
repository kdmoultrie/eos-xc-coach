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
    note: 'Performance and competitive analysis',
    release: '011-C.2',
  },
  { id: 'strategy', name: 'Race Strategy', note: 'Individual and team race plans', release: '011-C.2' },
  { id: 'scoring', name: 'Team Scoring', note: 'Scoring and lineup scenarios', release: '011-C.2' },
  {
    id: 'championship',
    name: 'Championship Intelligence',
    note: 'Championship preparation',
    release: '011-C.2',
  },
  { id: 'live', name: 'Live Competition', note: 'Race-day execution', release: '011-C.3' },
  { id: 'review', name: 'Post-Race Review', note: 'Performance evaluation and decisions', release: '011-I' },
];
