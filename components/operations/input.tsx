'use client';
// 011-TA15.C Loads every Operations record plus the season and lineups, for the shared tools. Same sources as
// Operations Home and Operational Intelligence; nothing is copied or stored here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeHome, type LineupState } from '../../lib/operations/home';
import type { IntelInput } from '../../lib/operations/opsintel';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import type { SeasonPlan } from '../../lib/planning/season';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { usePlanningStore } from '../planning/records';

export function useOpsInput(): { input: IntelInput | null; blocked: boolean; reload: () => Promise<void> } {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const store = usePlanningStore();
  const [x, setX] = useState<Omit<IntelInput, 'meets' | 'lineups' | 'team'> | null>(null);
  const [season, setSeason] = useState<SeasonPlan | null | undefined>(undefined);
  const [lineups, setLineups] = useState<LineupState[]>([]);
  const reload = useCallback(async () => {
    setX({
      book: await repo.equipment(),
      trips: await repo.trips(),
      home: normalizeHome(await repo.home()),
      registration: await repo.registration(),
      clearance: await repo.clearance(),
      finance: await repo.finance(),
      staff: await repo.staff(),
      facilities: await repo.facilities(),
      meetops: await repo.meetops(),
      hosting: await repo.hosting(),
      volunteers: await repo.volunteers(),
      documents: await repo.documents(),
      communications: await repo.communications(),
      roster: repository.list(),
      today: SNAPSHOT_DATE,
    });
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (store.state !== 'ready' || !store.repo.current) return;
    void Promise.all([store.repo.current.latest('season'), store.repo.current.latest('lineup')]).then(
      ([s, l]) => {
        setSeason(s[0]?.content ?? null);
        setLineups(
          l.map((v) => ({
            competitionId: v.content.competitionId,
            division: v.content.division,
            state: v.state,
            entries: Object.keys(v.content.entries).length,
          })),
        );
      },
    );
  }, [store.state, store.repo]);
  const input =
    x && season !== undefined
      ? { ...x, meets: season?.competitions ?? [], lineups, team: 'all' as const }
      : null;
  return { input, blocked: store.state === 'blocked', reload };
}
