'use client';
// 008.3: Coach Home and Practice show the practice published for the snapshot date, read from the
// planning store. Drafts and unpublished versions never appear here.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Footprints,
  HeartPulse,
  Rabbit,
  Timer,
  Zap,
} from 'lucide-react';
import type { PracticeVersion } from '../../lib/planning/lifecycle';
import { BrowserPlanningRepository } from '../../lib/planning/browser-repository';
import { paceSlots, primaryOf, type ComponentKind } from '../../lib/planning/practice';
import { ensureSamples } from '../../lib/planning/seed';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { describeBody } from './describe';
import { formatClock, toMiles } from './units';

export type Published =
  { status: 'loading' } | { status: 'blocked' } | { status: 'ready'; practices: readonly PracticeVersion[] };

export function usePublishedPractices(date: string): Published {
  const [state, setState] = useState<Published>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const repo = new BrowserPlanningRepository();
        await ensureSamples(repo);
        // Most recently published first: Coach Home shows the latest one for the day.
        const publishedAt = (v: PracticeVersion) => v.history.at(-1)?.at ?? '';
        const practices = [...(await repo.publishedOn(date, 'practice'))].sort((a, b) =>
          publishedAt(b).localeCompare(publishedAt(a)),
        );
        if (live) setState({ status: 'ready', practices });
      } catch {
        if (live) setState({ status: 'blocked' });
      }
    })();
    return () => {
      live = false;
    };
  }, [date]);
  return state;
}

const ICONS: Record<ComponentKind, typeof Timer> = {
  warmUp: Footprints,
  plyometrics: Rabbit,
  primary: Timer,
  secondary: Zap,
  coolDown: Footprints,
  strength: Dumbbell,
  recovery: HeartPulse,
};

/** Coach Home card. */
export function TodaysPracticeCard({ date }: { date: string }) {
  const state = usePublishedPractices(date);
  const p = state.status === 'ready' ? state.practices[0] : undefined;
  return (
    <Panel
      title="Today’s practice"
      icon={<ClipboardList size={18} />}
      action={<small>{longDate(date)} · Demo</small>}
    >
      {state.status === 'loading' && <p className="muted-note">Loading the published practice…</p>}
      {state.status === 'blocked' && <p className="muted-note">This browser can’t read planning records.</p>}
      {state.status === 'ready' && !p && (
        <p className="muted-note">No practice is published for today. Drafts aren’t shown here.</p>
      )}
      {p && (
        <>
          <h4 className="practice-title">{p.content.title}</h4>
          <ul className="practice-list">
            {p.content.components
              .filter((c) => c.kind !== 'secondary' && c.kind !== 'coolDown' && c.kind !== 'plyometrics')
              .map((c) => {
                const Icon = ICONS[c.kind];
                return (
                  <li key={c.id} className={c.kind === 'primary' ? 'current' : undefined}>
                    <Icon size={16} aria-hidden="true" />
                    {c.text || c.workout?.copy.title}
                    {c.minutes ? ` · ${c.minutes} min` : ''}
                  </li>
                );
              })}
          </ul>
          {state.status === 'ready' && state.practices.length > 1 && (
            <p className="muted-note">
              {state.practices.length - 1} more practice published for today. Open Practice to see all.
            </p>
          )}
        </>
      )}
      <Link className="text-action" href={p ? '/practice/' : '/planning/practice-builder/'}>
        {p ? 'Open practice' : 'Open Practice Builder'} <ChevronRight size={14} />
      </Link>
    </Panel>
  );
}

const COMPONENT_LABELS: Record<ComponentKind, string> = {
  warmUp: 'Warm-up',
  plyometrics: 'Plyometrics',
  primary: 'Primary workout',
  secondary: 'Secondary',
  coolDown: 'Cool-down',
  strength: 'Strength',
  recovery: 'Recovery',
};

/** Practice destination: the published practice in full, read only. */
export function TodaysPractice({ date }: { date: string }) {
  const state = usePublishedPractices(date);
  if (state.status === 'loading') return <p className="muted-note">Loading the published practice…</p>;
  if (state.status === 'blocked')
    return <p className="muted-note">This browser can’t read planning records.</p>;
  if (!state.practices.length)
    return (
      <Panel title="Today’s Practice" icon={<ClipboardList size={18} />} detail={longDate(date)}>
        <p>No practice is published for {longDate(date)}.</p>
        <Link className="text-action" href="/planning/practice-builder/">
          Open Practice Builder <ChevronRight size={14} />
        </Link>
      </Panel>
    );
  return (
    <>
      {state.practices.map((v) => {
        const p = v.content;
        const primary = primaryOf(p);
        const slots = paceSlots(primary?.workout?.copy);
        return (
          <Panel
            key={v.recordId}
            title={`Today’s Practice · ${p.title}`}
            icon={<ClipboardList size={18} />}
            detail={`${longDate(p.date)} · Published v${v.version} · read only`}
            className="todays-practice"
          >
            <p className="practice-focus">
              <b>{p.focus.primary}</b>
              {p.focus.secondary && <> · Secondary: {p.focus.secondary}</>}
            </p>
            <ol className="practice-list practice-steps">
              {p.components.map((c) => {
                const Icon = ICONS[c.kind];
                return (
                  <li key={c.id} className={c.kind === 'primary' ? 'current' : undefined}>
                    <Icon size={16} aria-hidden="true" />
                    <span>
                      <b>{COMPONENT_LABELS[c.kind]}</b> · {c.text}
                      {c.workout && <> · {describeBody(c.workout.copy.body)}</>}
                      {c.meters ? <> · {toMiles(c.meters).toFixed(1)} mi</> : null}
                      {c.minutes ? <> · {c.minutes} min</> : null}
                      {c.optionalMinutes ? <> (+{c.optionalMinutes} optional)</> : null}
                      {c.events ? <> · {c.events} events</> : null}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="table-scroll" role="region" aria-label="Group prescriptions table" tabIndex={0}>
              <table className="prescriptions">
                <caption className="visually-hidden">Group prescriptions</caption>
                <thead>
                  <tr>
                    <th scope="col">Group</th>
                    {slots.map((s) => (
                      <th scope="col" key={s}>
                        {s} (/mi)
                      </th>
                    ))}
                    <th scope="col">Total</th>
                    <th scope="col">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {p.groups
                    .filter((g) => g.included)
                    .map((g) => (
                      <tr key={g.group}>
                        <th scope="row">{g.group}</th>
                        {slots.map((s, k) => (
                          <td key={s}>{formatClock(g.paces[k]) || '—'}</td>
                        ))}
                        <td>{g.totalMeters === null ? '—' : `${toMiles(g.totalMeters).toFixed(1)} mi`}</td>
                        <td>{g.note}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {p.objectives.filter((o) => o.trim()).length > 0 && (
              <>
                <h4 className="practice-subhead">Objectives</h4>
                <ul className="objective-list">
                  {p.objectives
                    .filter((o) => o.trim())
                    .map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                </ul>
              </>
            )}
            {p.coachingNotes && (
              <>
                <h4 className="practice-subhead">Coaching notes</h4>
                <p>{p.coachingNotes}</p>
              </>
            )}
          </Panel>
        );
      })}
    </>
  );
}
