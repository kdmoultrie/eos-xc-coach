'use client';
// 011-C.1 Competition Command (UX-008.01, UX-008-A §1 and §4): the next competition, its preparation
// status and the decisions waiting for the coach. Indicators measure operational progress only; they
// say nothing about race readiness.
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Flag, ListChecks, Trophy, Users } from 'lucide-react';
import {
  DIVISIONS,
  DIVISION_LABEL,
  PREP_TASKS,
  competitionWeek,
  daysUntil,
  lineupCounts,
  prepProgress,
  type Division,
} from '../../lib/competition/competition';
import { COMPETITION_WORKSPACES } from '../../lib/competition/workspaces';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { Meter, Panel } from '../design';
import { STORE_BLOCKED, StateChip } from '../planning/records';
import { CompetitionTabs, STORE_LOADING, useCompetition } from './shared';

type Filter = 'all' | Division;
const FILTERS: { v: Filter; label: string }[] = [
  { v: 'all', label: 'All athletes' },
  { v: 'boys', label: 'Boys' },
  { v: 'girls', label: 'Girls' },
];

export function CompetitionCommand() {
  const c = useCompetition();
  const [filter, setFilter] = useState<Filter>('all');
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data) return STORE_LOADING;
  const { season, meet, meets } = c;
  if (!season || !meet)
    return (
      <Panel title="Competition Command" icon={<Trophy size={18} />}>
        <p>No dated competitions are in the season plan. Add them in the Season Planner.</p>
        <Link className="text-action" href="/planning/season-planner/">
          Open Season Planner
        </Link>
      </Panel>
    );

  const roster = repository.list();
  const divisions = filter === 'all' ? DIVISIONS : [filter];
  const lineups = divisions.map((d) => ({ d, v: c.lineupOf(meet.id, d) }));
  const inFilter = roster.filter(
    (a) => filter === 'all' || (filter === 'girls') === a.group.startsWith('Girls'),
  );
  const entered = lineups.reduce((n, l) => n + lineupCounts(l.v?.content ?? null, roster).entered, 0);
  const reviewed = lineups.reduce(
    (n, l) =>
      n +
      (l.v && l.v.state !== 'draft' && l.v.state !== 'validated' && l.v.state !== 'inReview'
        ? lineupCounts(l.v.content, roster).entered
        : 0),
    0,
  );
  const prep = c.prepOf(meet.id);
  const plans = c.strategiesFor(meet.id).filter((v) => divisions.includes(v.content.division));
  const progress = prepProgress(prep?.content ?? null);
  const { week, phase } = competitionWeek(season, meet.date!);
  const days = daysUntil(meet.date!, SNAPSHOT_DATE);
  const q = `?meet=${meet.id}`;
  const openTasks = PREP_TASKS.filter((t) => !prep?.content.tasks[t.id]?.done);
  const priorities = [
    ...lineups
      .filter((l) => !l.v || l.v.state === 'draft' || l.v.state === 'validated' || l.v.state === 'inReview')
      .map((l) => ({
        key: `lu-${l.d}`,
        text: !l.v
          ? `Prepare the ${DIVISION_LABEL[l.d]} lineup`
          : l.v.state === 'inReview'
            ? `Review the ${DIVISION_LABEL[l.d]} lineup`
            : `Finish the ${DIVISION_LABEL[l.d]} lineup and submit it for review`,
        href: `/competition/lineup-builder/${q}&division=${l.d}`,
      })),
    ...openTasks
      .filter((t) => t.id !== 'entries')
      .slice(0, 4)
      .map((t) => ({ key: t.id, text: t.label, href: `/competition/meet-preparation/${q}` })),
  ];

  return (
    <div className="comp-page">
      <CompetitionTabs current="command" meet={meet.id} />
      <section className="comp-hero" aria-label="Selected competition">
        <div>
          <span className="live-badge">
            {meet.date! >= SNAPSHOT_DATE && meet.id === c.meets.find((m) => m.date! >= SNAPSHOT_DATE)?.id
              ? 'Next competition'
              : 'Competition'}{' '}
            · Priority {meet.priority}
          </span>
          <h3 className="live-title">{meet.name}</h3>
          <small>
            {longDate(meet.date!)} · Week {week}
            {phase ? ` · ${phase}` : ''}
          </small>
          {meet.purpose && <p className="comp-purpose">{meet.purpose}</p>}
        </div>
        <div className="comp-countdown">
          <b>{days < 0 ? 'Past' : days === 0 ? 'Today' : `${days} days`}</b>
          <small>from the review snapshot date ({longDate(SNAPSHOT_DATE)})</small>
        </div>
        <div className="hero-actions">
          <Link className="primary big link-primary" href={`/competition/meet-preparation/${q}`}>
            <ListChecks size={18} aria-hidden="true" /> Prepare meet
          </Link>
          <Link className="secondary big link-secondary" href={`/competition/live/${q}`}>
            <Flag size={18} aria-hidden="true" /> Live Competition
          </Link>
        </div>
      </section>

      <div className="comp-controls">
        <label className="field inline">
          <span>Competition</span>
          <select value={meet.id} onChange={(e) => c.select({ meet: e.target.value })}>
            {meets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {longDate(m.date!)}
              </option>
            ))}
          </select>
        </label>
        <div className="chip-row" role="group" aria-label="Athletes">
          {FILTERS.map((f) => (
            <button key={f.v} type="button" aria-pressed={filter === f.v} onClick={() => setFilter(f.v)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Proposed entries</dt>
          <dd>
            {lineups.some((l) => l.v) ? (
              <>
                {entered}
                <small> of {inFilter.length}</small>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Entries reviewed</dt>
          <dd>{lineups.some((l) => l.v) ? reviewed : '—'}</dd>
        </div>
        <div>
          <dt>Race plans drafted</dt>
          <dd>{plans.length}</dd>
        </div>
        <div>
          <dt>Open preparation tasks</dt>
          <dd>{openTasks.length}</dd>
        </div>
      </dl>

      <div className="comp-grid">
        <Panel title="Preparation progress" icon={<Flag size={18} />} detail="Operational progress only">
          {lineups.map((l) => {
            const n = lineupCounts(l.v?.content ?? null, roster);
            return (
              <div className="comp-lineup-row" key={l.d}>
                <Meter
                  label={`${DIVISION_LABEL[l.d]} entries`}
                  value={l.v ? Math.round((n.entered / n.roster) * 100) : null}
                  detail={l.v ? `${n.varsity} varsity · ${n.jv} JV of ${n.roster}` : 'No lineup yet'}
                />
                {l.v && <StateChip state={l.v.state} />}
              </div>
            );
          })}
          <Meter
            label="Individual race plans"
            value={entered ? Math.min(100, Math.round((plans.length / entered) * 100)) : null}
            detail={
              entered
                ? `${plans.length} for ${entered} entered athletes`
                : `${plans.length} drafted · no entries yet`
            }
          />
          <Meter
            label="Meet preparation tasks"
            value={progress.percent}
            detail={`${progress.done} of ${progress.total} marked complete`}
          />
          <small className="panel-detail">
            These indicators measure preparation work. They do not represent physiological race readiness or
            predict how an athlete will race.
          </small>
        </Panel>

        <Panel title="Coaching priorities" icon={<Users size={18} />} detail={`${priorities.length} open`}>
          {priorities.length ? (
            <ul className="comp-priorities">
              {priorities.map((p) => (
                <li key={p.key}>
                  <Link href={p.href}>
                    {p.text} <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rule-ok">Nothing outstanding for this competition.</p>
          )}
        </Panel>
      </div>

      <Panel title="Competition workspaces" icon={<Trophy size={18} />} detail="Release 011 in progress">
        <ul className="workspaces">
          {COMPETITION_WORKSPACES.map((w, i) => (
            <li key={w.id} className={w.href ? 'ws-available' : 'ws-planned'}>
              <span className="ws-code">{String(i + 1).padStart(2, '0')}</span>
              {w.href ? (
                <Link href={`${w.href}${q}`}>
                  {w.name} <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              ) : (
                <span>{w.name}</span>
              )}
              <small>{w.href ? `Available · ${w.note}` : `Planned for ${w.release} · ${w.note}`}</small>
            </li>
          ))}
        </ul>
      </Panel>
      <small className="review-only">
        Fictional athletes and illustrative competitions; dates and meet requirements are not officially
        verified.
      </small>
    </div>
  );
}
