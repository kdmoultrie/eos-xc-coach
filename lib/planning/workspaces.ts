// Package 06 Planning & Programming workspaces (CTP-004, Architecture §4) and their 008 status.
export type WorkspaceStatus = 'available' | 'planned' | 'held';

export interface Workspace {
  readonly code: string;
  readonly name: string;
  readonly href?: string;
  readonly status: WorkspaceStatus;
  /** Why a workspace is held, or which slice brings it. */
  readonly note: string;
}

export const PLANNING_WORKSPACES: readonly Workspace[] = [
  {
    code: '06.01',
    name: 'Planning & Programming Dashboard',
    href: '/planning/dashboard/',
    status: 'available',
    note: 'Program overview',
  },
  {
    code: '06.02',
    name: 'Season Planner',
    href: '/planning/season-planner/',
    status: 'available',
    note: 'Phases and priorities',
  },
  {
    code: '06.03',
    name: 'Phase & Block Builder',
    href: '/planning/phase-block-builder/',
    status: 'available',
    note: 'Training blocks',
  },
  {
    code: '06.04',
    name: 'Weekly Planner',
    href: '/planning/weekly-planner/',
    status: 'available',
    note: 'Week by group',
  },
  {
    code: '06.05',
    name: 'Practice Builder',
    href: '/planning/practice-builder/',
    status: 'available',
    note: 'Daily practice',
  },
  {
    code: '06.06',
    name: 'Workout Builder',
    href: '/planning/workout-builder/',
    status: 'available',
    note: 'Level 1',
  },
  {
    code: '06.07',
    name: 'Athlete & Group Programming',
    href: '/planning/athlete-group-programming/',
    status: 'available',
    note: 'Groups, pods, adjustments',
  },
  {
    code: '06.08',
    name: 'Adaptation Planner',
    status: 'held',
    note: 'Needs Intelligence data (release 011)',
  },
  { code: '06.09', name: 'Strength Programming', status: 'held', note: 'Needs approved exercise content' },
  { code: '06.10', name: 'Plyometric Programming', status: 'held', note: 'Needs approved exercise content' },
  { code: '06.11', name: 'Recovery Programming', status: 'held', note: 'Needs approved protocol content' },
  {
    code: '06.12',
    name: 'Competition Planning',
    status: 'held',
    note: 'Needs Competition data (release 011)',
  },
  {
    code: '06.13',
    name: 'Program Templates',
    href: '/planning/program-templates/',
    status: 'available',
    note: 'Governed templates',
  },
  {
    code: '06.14',
    name: 'Programming Calendar',
    href: '/planning/programming-calendar/',
    status: 'available',
    note: 'Integrated calendar',
  },
  {
    code: '06.15',
    name: 'Program Library',
    href: '/planning/program-library/',
    status: 'available',
    note: 'All programs',
  },
];
