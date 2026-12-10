import Link from 'next/link';
import { PLANNING_WORKSPACES } from '../../lib/planning/workspaces';

/** Links between the available Planning workspaces, as in the Package 06 references. */
export function PlanningTabs({ current }: { current: string }) {
  const available = PLANNING_WORKSPACES.filter((w) => w.href);
  return (
    <nav className="planning-tabs" aria-label="Planning workspaces">
      <Link href="/planning/">Planning center</Link>
      {available.map((w) => (
        <Link key={w.code} href={w.href!} aria-current={w.code === current ? 'page' : undefined}>
          {w.code === '06.01' ? 'Dashboard' : w.name}
        </Link>
      ))}
    </nav>
  );
}
