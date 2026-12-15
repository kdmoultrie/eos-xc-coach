'use client';
// 011-I shared Intelligence state: findings from the placeholder review rules (roster fixture and Live
// Practice sessions on this device), coaching decisions and outcomes from the planning store. The
// selected athlete travels in the URL so the coach returns to the same investigation (UX-007 §21).
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BrowserExecutionRepository } from '../../lib/execution/repository';
import type { PracticeSession } from '../../lib/execution/session';
import {
  athleteFindings,
  practiceGapFindings,
  sortFindings,
  type Finding,
} from '../../lib/intelligence/findings';
import type { PlanVersion } from '../../lib/planning/lifecycle';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { usePlanningStore } from '../planning/records';

export const INTELLIGENCE_TABS = [
  { id: 'command', name: 'Coaching Intelligence', href: '/intelligence/' },
  { id: 'response', name: 'Training Response', href: '/intelligence/training-response/' },
  { id: 'decisions', name: 'Decision Center', href: '/intelligence/decisions/' },
  { id: 'outcomes', name: 'Decision Outcomes', href: '/intelligence/outcomes/' },
] as const;

/** Workspaces that arrive with the XC Intelligence platform integration (placeholders until then). */
export const INTELLIGENCE_PLACEHOLDERS = [
  { name: 'Adaptation Review', note: '14-day and longitudinal comparisons' },
  { name: 'Capacity Intelligence', note: 'Performance capacity evidence' },
  { name: 'Performance Discrepancies', note: 'Unexpected training or race performances' },
];

export function useIntelligence() {
  const { repo, state } = usePlanningStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [sessions, setSessions] = useState<PracticeSession[] | null>(null);
  const [decisions, setDecisions] = useState<readonly PlanVersion<'decision'>[] | null>(null);
  const [outcomes, setOutcomes] = useState<readonly PlanVersion<'outcome'>[]>([]);

  useEffect(() => {
    void new BrowserExecutionRepository()
      .all()
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);
  const reload = useCallback(async () => {
    const r = repo.current;
    if (!r) return;
    const [d, o] = await Promise.all([r.latest('decision'), r.latest('outcome')]);
    setDecisions(d);
    setOutcomes(o);
  }, [repo]);
  useEffect(() => {
    if (state === 'ready') void reload();
  }, [state, reload]);

  const findings: Finding[] = useMemo(() => {
    if (!sessions) return [];
    return sortFindings([
      ...repository.list().flatMap((a) => athleteFindings(a, SNAPSHOT_DATE)),
      ...practiceGapFindings(sessions, SNAPSHOT_DATE),
    ]);
  }, [sessions]);

  const select = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  return {
    repo,
    state,
    ready: state === 'ready' && sessions !== null && decisions !== null,
    sessions: sessions ?? [],
    decisions: decisions ?? [],
    outcomes,
    findings,
    athlete: params.get('athlete'),
    finding: params.get('finding'),
    decision: params.get('decision'),
    isNew: params.get('new') === '1',
    race: params.get('race'),
    select,
    reload,
  };
}

export type Intel = ReturnType<typeof useIntelligence>;

export function IntelligenceTabs({ current, athlete }: { current: string; athlete?: string | null }) {
  const q = athlete ? `?athlete=${athlete}` : '';
  return (
    <nav className="planning-tabs comp-tabs" aria-label="Intelligence workspaces">
      {INTELLIGENCE_TABS.map((t) => (
        <Link key={t.id} href={`${t.href}${q}`} aria-current={t.id === current ? 'page' : undefined}>
          {t.name}
        </Link>
      ))}
    </nav>
  );
}

export const INTEL_LOADING = <p>Loading intelligence records…</p>;

export function PlaceholderNote() {
  return (
    <p className="intel-note" role="note">
      The XC Intelligence platform is not connected. Findings here come from a few stated review rules applied
      to recorded data, each with its evidence and limitations. No scores, diagnoses or causes are produced.
    </p>
  );
}
