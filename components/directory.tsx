'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, Search } from 'lucide-react';
import { repository } from '../lib/repository';
import { bestTime, clock, percent } from '../lib/domain/metrics';
import { Ring } from './design';

type View = 'Cards' | 'Roster';

/** Athlete directory. Search, group and view live in the URL so Back, refresh and links keep them. */
export function Directory() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(params.get('q') ?? '');
  const group = params.get('group') ?? 'All';
  const view: View = params.get('view') === 'roster' ? 'Roster' : 'Cards';

  const update = (next: { q?: string; group?: string; view?: View }) => {
    const p = new URLSearchParams(params.toString());
    const set = (k: string, v: string | undefined, dflt: string) => {
      if (v === undefined) return;
      if (v && v !== dflt) p.set(k, v);
      else p.delete(k);
    };
    set('q', next.q, '');
    set('group', next.group, 'All');
    set('view', next.view?.toLowerCase(), 'cards');
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const rows = repository
    .list()
    .filter((a) => (group === 'All' || a.group === group) && a.name.toLowerCase().includes(q.toLowerCase()));
  const returnTo = encodeURIComponent(`/athletes/${params.toString() ? '?' + params.toString() : ''}`);

  return (
    <>
      <div className="filterbar">
        <Search size={18} />
        <input
          aria-label="Search athletes"
          placeholder="Search athletes"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            update({ q: e.target.value });
          }}
        />
        <select aria-label="Training group" value={group} onChange={(e) => update({ group: e.target.value })}>
          {['All', ...repository.groups()].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <span>{rows.length} athletes</span>
        {(['Cards', 'Roster'] as const).map((v) => (
          <button key={v} className={view === v ? 'chosen' : ''} onClick={() => update({ view: v })}>
            {v}
          </button>
        ))}
      </div>
      {!rows.length && <p>No matching athletes.</p>}
      <div className={view === 'Roster' ? 'roster list-mode' : 'roster'}>
        {rows.map((a) => {
          const best = bestTime(a);
          return (
            <Link className="athlete-card" key={a.id} href={`/athletes/${a.id}/?from=${returnTo}`}>
              {a.id === 'avery' ? (
                <img src="/assets/avery.webp" alt="Synthetic athlete" />
              ) : (
                <div className="initials">
                  {a.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')}
                </div>
              )}
              <div>
                <small>{a.group}</small>
                <h3>{a.name}</h3>
                <strong>{best === null ? '—' : clock(best)}</strong>
                <small>5K best</small>
              </div>
              <div>
                <Ring value={percent(a.sessions)} label="Completion" />
              </div>
              <ArrowUpRight size={16} />
            </Link>
          );
        })}
      </div>
    </>
  );
}
