'use client';
// 011-O.4 Operations frame: the 15 areas as a grouped menu beside the page on desktop and as a menu
// at the top on phones (the global mobile bar stays, per the founder's 16 Dec decision).
// 011-TA15.A: areas not delegated to the acting assistant coach show "Not delegated" and are not links;
// opening one directly shows the Not delegated state instead of the page (TA15-D092, D020).
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ALL_AREAS, OPERATIONS_GROUPS } from '../../lib/operations/areas';
import { NAV_AREA, allowed } from '../../lib/operations/delegation';
import { DelegationGate, useDelegation } from './delegation';

export function OperationsLayout({ current, children }: { current: string; children: ReactNode }) {
  const router = useRouter();
  const { delegation } = useDelegation();
  const open = (id: string) => delegation === null || allowed(delegation, NAV_AREA[id]);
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
        <DelegationGate area={NAV_AREA[current] ?? null}>{children}</DelegationGate>
      </div>
    </div>
  );
}

export const ops = (n: number) => (n === 1 ? '' : 's');
