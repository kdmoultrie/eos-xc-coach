// 011-TA15.A Delegation and role scope (TA15-D091–D094, D020). The head coach holds team-level
// administration; an assistant coach remains a standard coach and works in an Operations area only when the
// head coach has assigned it on Operations Home. Operations Home and Operational Intelligence stay open to
// coaches but show only delegated areas; standard coaching (lineups, practice) is never gated here. This is
// a browser review build: the gate is enforced in the app, not by a server (TA15-D096 stays not executed).
import type { Area, HomeBook } from './home';

export type Delegation = 'all' | ReadonlySet<Area>;

/** Areas the actor may use: every area for the head coach, otherwise those assigned to them. */
export function delegatedAreas(h: HomeBook, actor: { id: string; role: string }): Delegation {
  if (actor.role === 'head') return 'all';
  return new Set(h.assignments.filter((a) => a.owner === actor.id).map((a) => a.area));
}
/** null = not an administrative area (always allowed). */
export function allowed(d: Delegation, area: Area | null | undefined) {
  return !area || d === 'all' || d.has(area);
}

/** Operations navigation id → administrative area (null: open to every coach). */
export const NAV_AREA: Readonly<Record<string, Area | null>> = {
  home: null,
  intelligence: null,
  settings: null,
  competition: null,
  registration: 'registration',
  clearance: 'clearance',
  finance: 'finance',
  documents: 'documents',
  equipment: 'equipment',
  staff: 'staff',
  facilities: 'facilities',
  travel: 'travel',
  hosting: 'hosting',
  volunteers: 'volunteers',
  communication: 'communication',
};

/** Readiness dimension id (Operations Home and Operational Intelligence) → area. */
export const DIM_AREA: Readonly<Record<string, Area | null>> = {
  organizational: null,
  continuity: null,
  closeout: null,
  competition: null,
  registration: 'registration',
  clearance: 'clearance',
  finance: 'finance',
  credentials: 'staff',
  facilities: 'facilities',
  volunteers: 'volunteers',
  compliance: 'documents',
  adminCompliance: 'documents',
  documents: 'documents',
  communications: 'communication',
  equipment: 'equipment',
  inspections: 'equipment',
  travel: 'travel',
  hosting: 'hosting',
};

/** Next-meet dependency id → area (the lineup is standard coaching). */
export const DEP_AREA: Readonly<Record<string, Area | null>> = {
  lineup: null,
  entry: 'competition',
  trip: 'travel',
  seats: 'travel',
  permissions: 'documents',
  budget: 'finance',
  staff: 'staff',
  itinerary: 'communication',
  hospitality: 'volunteers',
};

export const INDICATOR_AREA: Readonly<Record<string, Area | null>> = {
  coverage: 'documents',
  rework: 'documents',
  delivery: 'communication',
  facilities: 'facilities',
  volunteers: 'volunteers',
};

/** Area of an in-app link, or null for pages open to every coach. */
export function areaOfHref(href: string): Area | null {
  if (/^\/competition\/meet-operations\//.test(href)) return 'competition';
  const m = href.match(/^\/operations\/([a-z-]+)\//);
  if (!m) return null;
  const seg = m[1] === 'meet-hosting' ? 'hosting' : m[1];
  return NAV_AREA[seg] ?? null;
}
/** Area of a deadline's source label. */
export function areaOfSource(source: string): Area | null {
  if (/TA-007/.test(source)) return 'competition';
  if (/TA-013/.test(source)) return 'documents';
  if (/TA-012/.test(source)) return 'communication';
  if (/TA-009/.test(source)) return 'volunteers';
  if (/TA-006/.test(source)) return 'travel';
  if (/TA-004/.test(source)) return 'finance';
  return null;
}

/** Splits a list into what the actor may see and how many items are withheld (shown as a count). */
export function scoped<T>(d: Delegation, items: readonly T[], areaOf: (t: T) => Area | null | undefined) {
  const shown = items.filter((t) => allowed(d, areaOf(t)));
  return { shown, withheld: items.length - shown.length };
}
