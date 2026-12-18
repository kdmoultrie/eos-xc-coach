'use client';
// 011-O.4 Operations frame: the 15 areas as a grouped menu beside the page on desktop and as a menu
// at the top on phones (the global mobile bar stays, per the founder's 16 Dec decision).
// 011-TA15.A: areas not delegated to the acting assistant coach show "Not delegated" and are not links;
// opening one directly shows the Not delegated state instead of the page (TA15-D092, D020).
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CalendarDays, GitPullRequest, Inbox, ListTodo, Search } from 'lucide-react';
import { ALL_AREAS, OPERATIONS_GROUPS } from '../../lib/operations/areas';
import { NAV_AREA, allowed } from '../../lib/operations/delegation';
import { returnTarget } from '../../lib/operations/links';
import { onExternalChange } from '../../lib/operations/sync';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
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

export function OperationsLayout({ current, children }: { current: string; children: ReactNode }) {
  const router = useRouter();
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
      <label className="field ops-menu">
        <span>Operations area</span>
        <select
          value={ALL_AREAS.find((a) => a.id === current)?.href ?? ''}
          onChange={(e) => e.target.value && router.push(e.target.value)}
        >
          <option value="">Choose an area</option>
          {OPERATIONS_GROUPS.map((g) => (
            <optgroup key={g.name} label={g.name}>
              {g.areas.map((a) => (
                <option key={a.id} value={a.href ?? ''} disabled={!a.href || !open(a.id)}>
                  {a.name}
                  {!a.href ? ` (planned, ${a.pkg})` : open(a.id) ? '' : ' (not delegated)'}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="ops-main">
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
