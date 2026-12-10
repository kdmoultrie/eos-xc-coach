import Link from 'next/link';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { PLANNING_WORKSPACES } from '../../lib/planning/workspaces';
import { Panel } from '../design';

/** Planning & Programming Center: Package 06 workspaces, live ones linked, the rest labeled. */
export function PlanningCenter() {
  return (
    <Panel
      title="Planning & Programming Center"
      icon={<CalendarDays size={18} />}
      detail="Package 06 · Release 008 in progress"
    >
      <p>Workspaces are released one slice at a time. Planned and held workspaces are not built yet.</p>
      <ul className="workspaces">
        {PLANNING_WORKSPACES.map((w) => (
          <li key={w.code} className={`ws-${w.status}`}>
            <span className="ws-code">{w.code}</span>
            {w.href ? (
              <Link href={w.href}>
                {w.name} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <span>{w.name}</span>
            )}
            <small>
              {w.status === 'available'
                ? `Available · ${w.note}`
                : w.status === 'held'
                  ? `Held · ${w.note}`
                  : `Planned · ${w.note}`}
            </small>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
