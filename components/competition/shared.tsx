'use client';
// 011-C.1 shared competition state: the season's competitions, meet preparation records and lineups
// from the planning store, with the selected meet and division kept in the URL so every workspace
// resumes where the coach left off (UX-008 §21).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  DIVISIONS,
  nextCompetition,
  datedCompetitions,
  type Division,
} from '../../lib/competition/competition';
import { COMPETITION_WORKSPACES } from '../../lib/competition/workspaces';
import type { PlanVersion } from '../../lib/planning/lifecycle';
import type { Competition, SeasonPlan } from '../../lib/planning/season';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { usePlanningStore } from '../planning/records';

export interface CompetitionData {
  season: SeasonPlan | null;
  preps: readonly PlanVersion<'meetPrep'>[];
  lineups: readonly PlanVersion<'lineup'>[];
}

export function useCompetition() {
  const { repo, state } = usePlanningStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<CompetitionData | null>(null);

  const reload = useCallback(async () => {
    const r = repo.current;
    if (!r) return;
    const [seasons, preps, lineups] = await Promise.all([
      r.latest('season'),
      r.latest('meetPrep'),
      r.latest('lineup'),
    ]);
    setData({ season: seasons[0]?.content ?? null, preps, lineups });
  }, [repo]);

  useEffect(() => {
    if (state === 'ready') void reload();
  }, [state, reload]);

  const season = data?.season ?? null;
  const meets = season ? datedCompetitions(season) : [];
  const fallback = season ? (nextCompetition(season, SNAPSHOT_DATE) ?? meets[0] ?? null) : null;
  const meet: Competition | null = meets.find((c) => c.id === params.get('meet')) ?? fallback;
  const d = params.get('division');
  const division: Division = DIVISIONS.includes(d as Division) ? (d as Division) : 'girls';

  const select = (patch: { meet?: string; division?: Division }) => {
    const q = new URLSearchParams(params.toString());
    if (patch.meet) q.set('meet', patch.meet);
    if (patch.division) q.set('division', patch.division);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  const prepOf = (id: string) => data?.preps.find((p) => p.content.competitionId === id) ?? null;
  const lineupOf = (id: string, div: Division) =>
    data?.lineups.find((l) => l.content.competitionId === id && l.content.division === div) ?? null;

  return { repo, state, data, season, meets, meet, division, select, reload, prepOf, lineupOf };
}

/** Links between the available Competition workspaces, carrying the selected meet and division. */
export function CompetitionTabs({
  current,
  meet,
  division,
}: {
  current: string;
  meet?: string;
  division?: Division;
}) {
  const q = new URLSearchParams();
  if (meet) q.set('meet', meet);
  if (division) q.set('division', division);
  const suffix = q.toString() ? `?${q}` : '';
  return (
    <nav className="planning-tabs" aria-label="Competition workspaces">
      {COMPETITION_WORKSPACES.filter((w) => w.href).map((w) => (
        <Link key={w.id} href={`${w.href}${suffix}`} aria-current={w.id === current ? 'page' : undefined}>
          {w.name}
        </Link>
      ))}
    </nav>
  );
}

export const STORE_LOADING = <p>Loading competition records…</p>;
