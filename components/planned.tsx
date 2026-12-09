import Link from 'next/link';
import { DESTINATIONS, PLANNED_WORKSPACES, type PlannedDestinationId } from '../lib/navigation';
import { Panel } from './design';

/** Later-release destination: lists its workspaces as Planned. No records or authorization actions. */
export function PlannedDestination({ id }: { id: PlannedDestinationId }) {
  const label = DESTINATIONS.find((d) => d.id === id)!.label;
  return (
    <>
      <Panel title={label} detail="Release scope">
        <p>
          Full workflow is scheduled for a later cumulative release. No live records or authorization actions
          are available here.
        </p>
        {id === 'practice' && (
          <div className="practice-preview">
            <h2>Threshold development · Girls G3</h2>
            <p>½ mile warm-up · 5 × 1000m at 4:10–4:20 · 90s recovery · 2 mile cool-down</p>
            <p>Strength A · 30 min · Restoration · 12 min</p>
          </div>
        )}
        {PLANNED_WORKSPACES[id].map((w) => (
          <div className="evidence" key={w}>
            <span>{w}</span>
            <small>Planned</small>
          </div>
        ))}
      </Panel>
      <Link className="primary" href="/">
        Return to Coach Home
      </Link>
    </>
  );
}
