'use client';
// 011-C.1 shared competition state: the season's competitions, meet preparation records and lineups
// from the planning store, with the selected meet and division kept in the URL so every workspace
// resumes where the coach left off (UX-008 §21).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  DIVISIONS,
  DIVISION_LABEL,
  nextCompetition,
  datedCompetitions,
  type Division,
} from '../../lib/competition/competition';
import { COMPETITION_WORKSPACES } from '../../lib/competition/workspaces';
import {
  LifecycleError,
  createDraft,
  editDraft,
  type Actor,
  type PlanVersion,
  type ContentOf,
  type RecordKind,
} from '../../lib/planning/lifecycle';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import type { Competition, SeasonPlan } from '../../lib/planning/season';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { now, usePlanningStore, type Message } from '../planning/records';

export interface CompetitionData {
  season: SeasonPlan | null;
  preps: readonly PlanVersion<'meetPrep'>[];
  lineups: readonly PlanVersion<'lineup'>[];
  strategies: readonly PlanVersion<'raceStrategy'>[];
  courses: readonly PlanVersion<'course'>[];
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
    const [seasons, preps, lineups, strategies, courses] = await Promise.all([
      r.latest('season'),
      r.latest('meetPrep'),
      r.latest('lineup'),
      r.latest('raceStrategy'),
      r.latest('course'),
    ]);
    setData({ season: seasons[0]?.content ?? null, preps, lineups, strategies, courses });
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

  const select = (patch: { meet?: string; division?: Division; athlete?: string }) => {
    const q = new URLSearchParams(params.toString());
    if (patch.meet) q.set('meet', patch.meet);
    if (patch.division) {
      q.set('division', patch.division);
      q.delete('athlete');
    }
    if (patch.athlete) q.set('athlete', patch.athlete);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  const prepOf = (id: string) => data?.preps.find((p) => p.content.competitionId === id) ?? null;
  const lineupOf = (id: string, div: Division) =>
    data?.lineups.find((l) => l.content.competitionId === id && l.content.division === div) ?? null;

  const strategiesFor = (id: string) => data?.strategies.filter((v) => v.content.competitionId === id) ?? [];
  const courseOf = (id: string) => data?.courses.find((v) => v.content.competitionId === id) ?? null;
  const a = params.get('athlete');

  return {
    repo,
    state,
    data,
    season,
    meets,
    meet,
    division,
    athlete: a,
    select,
    reload,
    prepOf,
    lineupOf,
    strategiesFor,
    courseOf,
  };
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
    <nav className="planning-tabs comp-tabs" aria-label="Competition workspaces">
      {COMPETITION_WORKSPACES.filter((w) => w.href).map((w) => (
        <Link key={w.id} href={`${w.href}${suffix}`} aria-current={w.id === current ? 'page' : undefined}>
          {w.name}
        </Link>
      ))}
    </nav>
  );
}

export const STORE_LOADING = <p>Loading competition records…</p>;

/** Versions of one competition record (lineup, race strategy, course notes) with a local draft. */
export function useVersioned<K extends RecordKind>(
  c: ReturnType<typeof useCompetition>,
  kind: K,
  id: string | null,
  fresh: () => ContentOf[K] | null,
) {
  const [versions, setVersions] = useState<readonly PlanVersion<K>[]>([]);
  const [draft, setDraft] = useState<ContentOf[K] | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !c.repo.current || c.state !== 'ready') return;
    let live = true;
    void c.repo.current.versions<K>(id).then((vs) => {
      if (!live) return;
      setVersions(vs);
      setDraft(vs.at(-1)?.content ?? fresh());
      setMessage(null);
      setLoadedFor(id);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, c.state]);

  const current = versions.at(-1) ?? null;
  const editable = !current || current.state === 'draft';
  const unsaved = !!draft && (!current || JSON.stringify(current.content) !== JSON.stringify(draft));
  const run = async (step: () => PlanVersion<K> | Promise<PlanVersion<K>>, ok: string) => {
    try {
      const v = await step();
      await c.repo.current!.save(v);
      const vs = await c.repo.current!.versions<K>(v.recordId);
      setVersions(vs);
      setDraft(vs.at(-1)!.content);
      await c.reload();
      setMessage({ tone: 'ok', text: ok });
    } catch (e) {
      if (e instanceof LifecycleError) setMessage({ tone: 'error', text: e.message, issues: e.issues });
      else setMessage({ tone: 'error', text: (e as Error).message });
    }
  };
  const saveDraft = (actor: Actor, ok: string) =>
    run(
      () =>
        current ? editDraft(current, draft!, actor, now()) : createDraft(id!, draft!, actor, now(), kind),
      ok,
    );
  return {
    versions,
    current,
    draft: loadedFor === id ? draft : null,
    setDraft,
    editable,
    unsaved,
    run,
    saveDraft,
    message,
    setMessage,
  };
}

export function MeetPicker({ c }: { c: ReturnType<typeof useCompetition> }) {
  return (
    <label className="field inline">
      <span>Competition</span>
      <select value={c.meet?.id ?? ''} onChange={(e) => c.select({ meet: e.target.value })}>
        {c.meets.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} · {longDate(m.date!)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DivisionChips({ c }: { c: ReturnType<typeof useCompetition> }) {
  return (
    <div className="chip-row" role="group" aria-label="Division">
      {DIVISIONS.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={d === c.division}
          onClick={() => c.select({ division: d })}
        >
          {DIVISION_LABEL[d]}
        </button>
      ))}
    </div>
  );
}

export function ActingAs({ actorId, onChange }: { actorId: string; onChange: (id: string) => void }) {
  return (
    <label className="field inline">
      <span>Acting as</span>
      <select value={actorId} onChange={(e) => onChange(e.target.value)}>
        {SAMPLE_COACHES.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A value the Intelligence platform will supply later. */
export function NotLoaded({ what }: { what: string }) {
  return <span className="not-loaded">Not loaded{what ? ` · ${what}` : ''}</span>;
}
