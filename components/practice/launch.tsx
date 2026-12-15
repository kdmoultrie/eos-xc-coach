'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { BrowserExecutionRepository } from '../../lib/execution/repository';
import { reconcile, type PracticeSession } from '../../lib/execution/session';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';

/** Practice destination: the way into Live Practice Command, with today's session status (009.3). */
export function LiveLaunch() {
  const [session, setSession] = useState<PracticeSession | null | undefined>(undefined);
  useEffect(() => {
    void new BrowserExecutionRepository()
      .forDate(SNAPSHOT_DATE)
      .then((l) => setSession(l[l.length - 1] ?? null))
      .catch(() => setSession(null));
  }, []);
  const r = session ? reconcile(session) : null;
  const status = !session
    ? 'Not started'
    : session.status === 'closed'
      ? `Completed · ${session.carriedForward.length ? session.carriedForward.join('; ') : 'nothing carried forward'}`
      : `In progress · ${r!.attending} present · ${r!.pending} pending reconciliation`;
  return (
    <Panel
      title="Live Practice"
      icon={<Play size={18} />}
      detail="Attendance, workout entry and timing"
      className="live-launch"
    >
      <p>
        Run today’s published practice from your phone: attendance, results, timing, live adjustments and the
        post-practice summary.
      </p>
      <p className="live-status" role="status">
        <b>Today:</b> {session === undefined ? 'Checking…' : status}
      </p>
      <Link className="primary big link-primary" href="/practice/live/">
        <Play size={18} aria-hidden="true" />{' '}
        {session && session.status === 'open' ? 'Resume Live Practice' : 'Open Live Practice'}
      </Link>
    </Panel>
  );
}
