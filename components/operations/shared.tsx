'use client';
// 011-O.4 Operations frame: the 15 areas as a grouped menu beside the page on desktop and as a menu
// at the top on phones (the global mobile bar stays, per the founder's 16 Dec decision).
// 011-TA15.D: on phones the area menu is replaced by the five TA-015 tabs (founder ruling, 17 Dec 2026).
// 011-TA15.A: areas not delegated to the acting assistant coach show "Not delegated" and are not links;
// opening one directly shows the Not delegated state instead of the page (TA15-D092, D020).
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CalendarDays,
  GitPullRequest,
  Home,
  Inbox,
  ListTodo,
  Menu,
  Search,
  Users,
} from 'lucide-react';
import { OPERATIONS_GROUPS } from '../../lib/operations/areas';
import { NAV_AREA, allowed } from '../../lib/operations/delegation';
import { returnTarget } from '../../lib/operations/links';
import { onExternalChange } from '../../lib/operations/sync';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { contextLabel, useOpsSeason, useOpsTeam } from './context';
import { DelegationGate, useDelegation } from './delegation';
import { StateNote } from './states';

// TA15-D014/D016: quick access to the shared tools from every Operations page.
const TOOLS: [string, string, string, typeof Search][] = [
  ['tools-actions', 'Action Center', '/operations/actions/', ListTodo],
  ['tools-calendar', 'Calendar', '/operations/calendar/', CalendarDays],
  ['tools-inbox', 'Inbox', '/operations/inbox/', Inbox],
  ['tools-workflows', 'Workflows', '/operations/workflows/', GitPullRequest],
  ['tools-search', 'Search', '/operations/search/', Search],
];

// TA15-D015: on phones and tablets Operations has five tabs; More holds every area and tool.
const TABS: [string, string, string, typeof Search][] = [
  ['home', 'Home', '/operations/', Home],
  ['teams', 'Teams', '/operations/teams/', Users],
  ['calendar', 'Calendar', '/operations/calendar/', CalendarDays],
  ['tasks', 'Tasks', '/operations/actions/', ListTodo],
  ['more', 'More', '/operations/more/', Menu],
];
const tabOf = (current: string) =>
  current === 'home' || current === 'teams'
    ? current
    : current === 'tools-calendar'
      ? 'calendar'
      : current === 'tools-actions'
        ? 'tasks'
        : 'more';

export function OperationsLayout({ current, children }: { current: string; children: ReactNode }) {
  const [team] = useOpsTeam();
  const [season] = useOpsSeason();
  const { actorId, delegation } = useDelegation();
  const open = (id: string) => delegation === null || allowed(delegation, NAV_AREA[id]);
  const assistant = SAMPLE_COACHES.find((c) => c.id === actorId)?.role !== 'head';
  const [stale, setStale] = useState(false);
  useEffect(() => onExternalChange(() => setStale(true)), []);
  return (
    <div className="ops-layout">
      <nav className="ops-nav" aria-label="Operations areas">
        {OPERATIONS_GROUPS.map((g) => (
          <div key={g.name} className="ops-nav-group">
            <h3>{g.name}</h3>
            <ul>
              {g.areas.map((a) => (
                <li key={a.id}>
                  {a.href && open(a.id) ? (
                    <Link href={a.href} aria-current={a.id === current ? 'page' : undefined}>
                      {a.name}
                      {a.note && <small> · {a.note}</small>}
                    </Link>
                  ) : a.href ? (
                    <span
                      className="ops-planned ops-denied"
                      aria-current={a.id === current ? 'page' : undefined}
                    >
                      {a.name}
                      <small>Not delegated</small>
                    </span>
                  ) : (
                    <span className="ops-planned">
                      {a.name}
                      <small>Planned · {a.pkg}</small>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <nav className="ops-tabs" aria-label="Operations sections">
        {TABS.map(([id, label, href, Icon]) => (
          <Link key={id} href={href} aria-current={tabOf(current) === id ? 'page' : undefined}>
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <div className="ops-main">
        <Link className="ops-context-chip" href="/operations/teams/">
          <Users size={16} aria-hidden="true" /> {contextLabel(team, season)}
        </Link>
        <nav className="ops-tools" aria-label="Shared tools">
          {TOOLS.map(([id, label, href, Icon]) => (
            <Link key={id} href={href} aria-current={current === id ? 'page' : undefined}>
              <Icon size={16} aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
        <Suspense fallback={null}>
          <BackLink />
        </Suspense>
        {stale && (
          <StateNote
            kind="stale"
            action={
              <button type="button" className="secondary" onClick={() => window.location.reload()}>
                Refresh
              </button>
            }
          >
            Operations records were changed in another tab or window. Refresh to see the current records.
          </StateNote>
        )}
        {assistant && open(current) && (
          <p className="ops-context role-note">
            Acting as an assistant coach: actions reserved for the head coach are shown but cannot be used.
          </p>
        )}
        <DelegationGate area={NAV_AREA[current] ?? null}>{children}</DelegationGate>
      </div>
    </div>
  );
}

/** "Back to …" when the page was opened from a link that carried its return route (TA15-D018). */
function BackLink() {
  const back = returnTarget(useSearchParams().get('from'));
  return back ? (
    <Link className="back-link" href={back.href}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to {back.label}
    </Link>
  ) : null;
}

export const ops = (n: number) => (n === 1 ? '' : 's');
