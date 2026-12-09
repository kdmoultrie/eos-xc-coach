// Canonical coach navigation (UX-001): seven destinations, mobile Home/Athletes/Live/Plan/More.
// Workspace names under later-release destinations are labeled Planned; none are implemented here.

export type DestinationId =
  'home' | 'practice' | 'athletes' | 'planning' | 'intelligence' | 'competition' | 'operations';

export interface Destination {
  id: DestinationId;
  label: string;
  href: string;
}

export const DESTINATIONS: readonly Destination[] = [
  { id: 'home', label: 'Home', href: '/' },
  { id: 'practice', label: 'Practice', href: '/practice/' },
  { id: 'athletes', label: 'Athletes', href: '/athletes/' },
  { id: 'planning', label: 'Planning', href: '/planning/' },
  { id: 'intelligence', label: 'Intelligence', href: '/intelligence/' },
  { id: 'competition', label: 'Competition', href: '/competition/' },
  { id: 'operations', label: 'Operations', href: '/operations/' },
];

export const MOBILE_PRIMARY: readonly { id: DestinationId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'athletes', label: 'Athletes' },
  { id: 'practice', label: 'Live' },
  { id: 'planning', label: 'Plan' },
];

export type PlannedDestinationId = Exclude<DestinationId, 'home' | 'athletes'>;

export const PLANNED_WORKSPACES: Readonly<Record<PlannedDestinationId, readonly string[]>> = {
  practice: ["Today's Practice", 'Live Practice', 'Group Workout Entry', 'Adjustments', 'Practice Summary'],
  planning: ['Season Planner', 'Weekly Programming', 'Practice Builder', 'Workout Builder Level 1'],
  intelligence: ['Training Response', 'Adaptation Review', 'Evidence Validation', 'Coaching Decision Center'],
  competition: ['Competition Calendar', 'Race Intelligence', 'Race Strategy'],
  operations: [
    'Team Operations',
    'Registration & Compliance',
    'Physicals & Clearance',
    'Team Finance',
    'Equipment & Inventory',
    'Meet Host & Volunteers',
  ],
};

export const destinationHref = (id: DestinationId) => DESTINATIONS.find((d) => d.id === id)!.href;

/** Which destination a pathname belongs to (profiles belong to Athletes). */
export function destinationFor(pathname: string): Destination | undefined {
  const seg = pathname.split('/').filter(Boolean)[0];
  if (!seg) return DESTINATIONS[0];
  return DESTINATIONS.find((d) => d.href === `/${seg}/`);
}

/** Only same-site paths are accepted as a profile's return target. */
export function safeReturnPath(from: string | null): string {
  if (!from || !from.startsWith('/') || from.startsWith('//')) return '/athletes/';
  return from;
}
