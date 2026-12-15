import Link from 'next/link';
import { Play } from 'lucide-react';
import { Panel } from '../design';

/** Practice destination: the way into Live Practice Command. */
export function LiveLaunch() {
  return (
    <Panel
      title="Live Practice"
      icon={<Play size={18} />}
      detail="Attendance, workout entry and timing"
      className="live-launch"
    >
      <p>Run today’s published practice from your phone: record attendance and enter each group’s results.</p>
      <Link className="primary big link-primary" href="/practice/live/">
        <Play size={18} aria-hidden="true" /> Open Live Practice
      </Link>
    </Panel>
  );
}
