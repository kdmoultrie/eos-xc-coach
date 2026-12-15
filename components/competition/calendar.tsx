'use client';
// 011-C.1 Competition Calendar (UX-008.02). The calendar is the season plan's competitions (one record,
// edited in the Season Planner), shown with week, phase, priority and developmental purpose.
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, Flag } from 'lucide-react';
import {
  DIVISIONS,
  DIVISION_LABEL,
  PRIORITY_PURPOSE,
  competitionWeek,
  lineupCounts,
  prepProgress,
  priorityCounts,
} from '../../lib/competition/competition';
import type { Priority } from '../../lib/planning/season';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { STORE_BLOCKED, StateChip } from '../planning/records';
import { CompetitionTabs, STORE_LOADING, useCompetition } from './shared';

const PRIORITIES: readonly Priority[] = ['A', 'B', 'C'];
const month = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
const day = (d: string) => Number(d.slice(8, 10));

export function CompetitionCalendar() {
  const c = useCompetition();
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data) return STORE_LOADING;
  const { season, meet, meets } = c;
  if (!season || !meet) return <p className="muted-note">No dated competitions are in the season plan.</p>;
  const counts = priorityCounts(season);
  const tbd = season.competitions.filter((x) => !x.date);
  const sel = competitionWeek(season, meet.date!);
  const prep = prepProgress(c.prepOf(meet.id)?.content ?? null);
  const q = `?meet=${meet.id}`;
  return (
    <div className="comp-page">
      <CompetitionTabs current="calendar" meet={meet.id} />
      <div className="comp-grid wide-left">
        <Panel
          title={`${season.title.replace(/ XC season$/, '')} competition calendar`}
          icon={<CalendarDays size={18} />}
          detail={`${meets.length} competitions`}
        >
          <dl className="priority-counts">
            {PRIORITIES.map((p) => (
              <div key={p} className={`priority-${p}`}>
                <dt>Priority {p}</dt>
                <dd>{counts[p]}</dd>
              </div>
            ))}
          </dl>
          <ol className="meet-list">
            {meets.map((m) => {
              const w = competitionWeek(season, m.date!);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`meet-row priority-${m.priority}`}
                    aria-pressed={m.id === meet.id}
                    onClick={() => c.select({ meet: m.id })}
                  >
                    <span className="meet-date">
                      <b>{day(m.date!)}</b>
                      <small>{month(m.date!)}</small>
                    </span>
                    <span className="meet-name">
                      <b>{m.name}</b>
                      <small>
                        Week {w.week}
                        {w.phase ? ` · ${w.phase}` : ''}
                      </small>
                    </span>
                    <b className="priority-chip" aria-label={`Priority ${m.priority}`}>
                      {m.priority}
                    </b>
                  </button>
                </li>
              );
            })}
          </ol>
          {tbd.length > 0 && (
            <p className="muted-note">
              Competitions to be dated: {tbd.map((x) => `${x.name} (${x.priority})`).join(', ')}
            </p>
          )}
          <small className="panel-detail">
            Illustrative 2027 schedule from the season plan. Dates and competition requirements are not
            officially verified.{' '}
            <Link href="/planning/season-planner/">Edit competitions in the Season Planner</Link>
          </small>
        </Panel>

        <Panel
          title="Selected competition"
          icon={<Flag size={18} />}
          detail={`Priority ${meet.priority}`}
          className="selected-meet"
        >
          <h3 className="live-title">{meet.name}</h3>
          <p className="muted-note">
            {longDate(meet.date!)} · Week {sel.week}
            {sel.phase ? ` · ${sel.phase}` : ''}
          </p>
          <dl className="dosage">
            <div>
              <dt>Developmental purpose</dt>
              <dd>{meet.purpose ?? 'Not recorded yet'}</dd>
            </div>
            <div>
              <dt>Priority {meet.priority}</dt>
              <dd>{PRIORITY_PURPOSE[meet.priority]}</dd>
            </div>
            <div>
              <dt>Meet preparation</dt>
              <dd>
                {prep.done} of {prep.total} tasks
              </dd>
            </div>
            {DIVISIONS.map((d) => {
              const l = c.lineupOf(meet.id, d);
              const n = lineupCounts(l?.content ?? null, repository.list());
              return (
                <div key={d}>
                  <dt>{DIVISION_LABEL[d]} lineup</dt>
                  <dd>
                    {l ? (
                      <>
                        {n.varsity} varsity · {n.jv} JV <StateChip state={l.state} />
                      </>
                    ) : (
                      'Not started'
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <div className="comp-links">
            <Link className="primary" href={`/competition/meet-preparation/${q}`}>
              Open meet preparation <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <Link className="secondary" href={`/competition/lineup-builder/${q}`}>
              Lineup Builder <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title="Competition prioritization" icon={<Flag size={18} />}>
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Priority</th>
              <th scope="col">Coaching purpose</th>
            </tr>
          </thead>
          <tbody>
            {PRIORITIES.map((p) => (
              <tr key={p}>
                <td>{p}</td>
                <td>{PRIORITY_PURPOSE[p]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small className="panel-detail">
          Priority informs preparation and programming. It does not trigger a taper or mileage reduction on
          its own.
        </small>
      </Panel>
    </div>
  );
}
