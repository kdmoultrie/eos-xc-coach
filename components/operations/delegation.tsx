'use client';
// 011-TA15.A Shared acting identity and delegation gate for Operations (TA15-D091–D094, D020). The acting
// coach is one choice across Operations pages (kept on this device), so a gate cannot be side-stepped by
// moving to another page. Areas not assigned to an assistant show a "Not delegated" state, not inert data.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { allowed, delegatedAreas, type Delegation } from '../../lib/operations/delegation';
import { AREA_LABEL, normalizeHome, type Area } from '../../lib/operations/home';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';

const KEY = 'eos-ops-actor';
const ACTOR_EVENT = 'eos-ops-actor';
const DELEGATION_EVENT = 'eos-ops-delegation';
const DEFAULT = SAMPLE_COACHES[0].id;

function readActor() {
  try {
    const v = window.localStorage.getItem(KEY);
    return v && SAMPLE_COACHES.some((c) => c.id === v) ? v : DEFAULT;
  } catch {
    return DEFAULT;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(ACTOR_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(ACTOR_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}
export function setOpsActor(id: string) {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Storage unavailable: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(ACTOR_EVENT));
}
/** The acting coach shared by every Operations page. */
export function useOpsActor(): [string, (id: string) => void] {
  const id = useSyncExternalStore(subscribe, readActor, () => DEFAULT);
  return [id, setOpsActor];
}
/** Call after Operations Home changes an area assignment so open gates re-read it. */
export function notifyDelegationChanged() {
  window.dispatchEvent(new Event(DELEGATION_EVENT));
}

/** Delegation for the acting coach: 'all' for the head coach; null while assignments load. */
export function useDelegation(): { actorId: string; delegation: Delegation | null } {
  const [actorId] = useOpsActor();
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId) ?? SAMPLE_COACHES[0];
  const [delegation, setDelegation] = useState<Delegation | null>(actor.role === 'head' ? 'all' : null);
  const load = useCallback(async () => {
    if (actor.role === 'head') return setDelegation('all');
    setDelegation(delegatedAreas(normalizeHome(await repo.home()), actor));
  }, [actor, repo]);
  useEffect(() => {
    void load();
    window.addEventListener(DELEGATION_EVENT, load);
    return () => window.removeEventListener(DELEGATION_EVENT, load);
  }, [load]);
  return { actorId, delegation: actor.role === 'head' ? 'all' : delegation };
}

/** Renders children only when the acting coach may use the area; otherwise a "Not delegated" state. */
export function DelegationGate({ area, children }: { area: Area | null; children: ReactNode }) {
  const { actorId, delegation } = useDelegation();
  if (!area) return <>{children}</>;
  if (delegation === null) return <p className="ops-context">Checking access…</p>;
  if (allowed(delegation, area)) return <>{children}</>;
  const name = SAMPLE_COACHES.find((c) => c.id === actorId)?.name ?? actorId;
  return (
    <div className="comp-page ops">
      <Panel title="Not delegated" icon={<Lock size={18} />} detail={AREA_LABEL[area]}>
        <p>
          {AREA_LABEL[area]} has not been assigned to {name}. An assistant coach works in an Operations area
          only when the head coach assigns it on Operations Home.
        </p>
        <div className="exception-entry">
          <ActingAs actorId={actorId} onChange={setOpsActor} />
          <Link className="secondary button-link" href="/operations/">
            Go to Operations Home
          </Link>
        </div>
        <small className="panel-detail">
          Standard coaching (practice, athletes, lineups) is unaffected. In this review build the limit is
          applied by the app; server-side authorization comes with a production release.
        </small>
      </Panel>
    </div>
  );
}
