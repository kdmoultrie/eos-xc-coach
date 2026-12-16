'use client';
// 011-O.4 Operations frame: the 15 areas as a grouped menu beside the page on desktop and as a menu
// at the top on phones (the global mobile bar stays, per the founder's 16 Dec decision).
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ALL_AREAS, OPERATIONS_GROUPS } from '../../lib/operations/areas';

export function OperationsLayout({ current, children }: { current: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <div className="ops-layout">
      <nav className="ops-nav" aria-label="Operations areas">
        {OPERATIONS_GROUPS.map((g) => (
          <div key={g.name} className="ops-nav-group">
            <h3>{g.name}</h3>
            <ul>
              {g.areas.map((a) => (
                <li key={a.id}>
                  {a.href ? (
                    <Link href={a.href} aria-current={a.id === current ? 'page' : undefined}>
                      {a.name}
                      {a.note && <small> · {a.note}</small>}
                    </Link>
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
                <option key={a.id} value={a.href ?? ''} disabled={!a.href}>
                  {a.name}
                  {a.href ? '' : ` (planned, ${a.pkg})`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="ops-main">{children}</div>
    </div>
  );
}

export const ops = (n: number) => (n === 1 ? '' : 's');
