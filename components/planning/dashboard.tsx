'use client';
// 06.01 Planning & Programming Dashboard (VR-072): a read-only overview of the season, the current
// phase and block, the week's plan and what is waiting for review. Every figure comes from the
// planning records; nothing here is edited.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ClipboardCheck, Layers, LayoutDashboard, Target } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import type { PlanVersion } from '../../lib/planning/lifecycle';
import { TRAINING_GROUPS } from '../../lib/planning/practice';
import {
  phaseCode,
  phaseOn,
  seasonWeek,
  weekStarts,
  weeksIn,
  type Block,
  type SeasonPlan,
} from '../../lib/planning/season';
import { addDays, mondayOf, weekDates } from '../../lib/planning/week';
import { dayLabel, longDate, monthDay, SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { STATE_LABELS, StateChip, STORE_BLOCKED, usePlanningStore } from './records';
import { PhaseStrip } from './season-parts';
import { INTENSITY_LABELS } from './weekly-planner';

interface Loaded {
  season: PlanVersion<'season'> | null;
  blocks: PlanVersion<'block'>[];
  weeks: PlanVersion<'week'>[];
  practices: PlanVersion<'practice'>[];
  inReview: PlanVersion[];
}

export const KIND_LABELS: Record<PlanVersion['kind'], string> = {
  workout: 'Workout',
  practice: 'Practice',
  week: 'Week',
  season: 'Season',
  block: 'Block',
  pods: 'Pace pods',
  adjustment: 'Adjustment',
  template: 'Template',
  meetPrep: 'Meet preparation',
  lineup: 'Lineup',
  raceStrategy: 'Race strategy',
  course: 'Course notes',
  decision: 'Coaching decision',
  outcome: 'Decision outcome',
  raceReport: 'Race report',
};

function titleOf(v: PlanVersion): string {
  const c = v.content as {
    title?: string;
    name?: string;
    competitionName?: string;
    division?: string;
    athleteName?: string;
  };
  if (c.athleteName) return `${c.competitionName} · ${c.athleteName}`;
  const src = (v.content as { source?: { title?: string } }).source;
  if (src?.title) return `Decision · ${src.title}`;
  if (c.competitionName)
    return c.division
      ? `${c.competitionName} · ${c.division === 'girls' ? 'Girls' : 'Boys'} XC`
      : c.competitionName;
  return c.title ?? c.name ?? v.recordId;
}

export function PlanningDashboard() {
  const { repo, state } = usePlanningStore();
  const [data, setData] = useState<Loaded | null>(null);
  const [weekStart, setWeekStart] = useState(mondayOf(SNAPSHOT_DATE));
  const [group, setGroup] = useState<TrainingGroup>('Girls G3');

  useEffect(() => {
    if (state !== 'ready' || !repo.current) return;
    (async () => {
      const r = repo.current!;
      const all = await r.latest();
      const seasons = all.filter((v): v is PlanVersion<'season'> => v.kind === 'season');
      setData({
        season: [...seasons].sort((a, b) => b.content.start.localeCompare(a.content.start))[0] ?? null,
        blocks: all.filter((v): v is PlanVersion<'block'> => v.kind === 'block'),
        weeks: all.filter((v): v is PlanVersion<'week'> => v.kind === 'week'),
        practices: all.filter((v): v is PlanVersion<'practice'> => v.kind === 'practice'),
        inReview: all.filter((v) => v.state === 'inReview'),
      });
    })();
  }, [state, repo]);

  if (state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!data) return <p>Loading planning records…</p>;
  const season: SeasonPlan | undefined = data.season?.content;
  if (!season)
    return <p className="muted-note">No season is planned yet. Start one in the Season Planner.</p>;

  const seasonBlocks = data.blocks
    .filter((b) => b.content.seasonId === data.season!.recordId)
    .sort((a, b) => a.content.start.localeCompare(b.content.start));
  const totalWeeks = weeksIn(season.start, season.end);
  const seasonWeekStarts = weekStarts(season.start, season.end);
  const publishedWeeks = data.weeks.filter(
    (w) => w.state === 'published' && seasonWeekStarts.includes(w.content.weekStart),
  ).length;
  const plannedWeeks = data.weeks.filter((w) => seasonWeekStarts.includes(w.content.weekStart)).length;

  const n = seasonWeek(season, weekStart);
  const phase = phaseOn(season, weekStart);
  const blockV = seasonBlocks.find((b) => b.content.start <= weekStart && weekStart <= b.content.end);
  const block: Block | undefined = blockV?.content;
  const weekInBlock = block ? weekStarts(block.start, block.end).indexOf(weekStart) : -1;
  const weekV = data.weeks.find((w) => w.content.weekStart === weekStart);
  const dates = weekDates(weekStart);
  const nowPhase = phaseOn(season, SNAPSHOT_DATE);

  return (
    <div className="dashboard">
      <dl className="plan-kpis" aria-label="Program summary">
        <div>
          <dt>Program window</dt>
          <dd>
            {monthDay(season.start)} – {monthDay(season.end)}
          </dd>
          <dd className="kpi-note">{season.title}</dd>
        </div>
        <div>
          <dt>Total program length</dt>
          <dd>{totalWeeks} weeks</dd>
          <dd className="kpi-note">{season.phases.length} phases</dd>
        </div>
        <div>
          <dt>Structured training blocks</dt>
          <dd>{seasonBlocks.length}</dd>
          <dd className="kpi-note">
            {seasonBlocks.filter((b) => ['authorized', 'scheduled', 'published'].includes(b.state)).length}{' '}
            authorized
          </dd>
        </div>
        <div>
          <dt>Under review</dt>
          <dd>{data.inReview.length}</dd>
          <dd className="kpi-note">Records waiting for a reviewer</dd>
        </div>
        <div>
          <dt>Weeks published</dt>
          <dd>
            {publishedWeeks} / {totalWeeks}
          </dd>
          <dd className="kpi-note">{plannedWeeks} planned</dd>
        </div>
      </dl>

      <Panel
        title="Training phase timeline"
        icon={<Layers size={18} />}
        detail={
          data.season
            ? `Season plan ${STATE_LABELS[data.season.state].toLowerCase()} · v${data.season.version}`
            : ''
        }
      >
        <PhaseStrip season={season} current={SNAPSHOT_DATE} />
      </Panel>

      <div className="practice-grid">
        <Panel
          title={n ? `Week ${n} plan` : 'Week plan'}
          icon={<LayoutDashboard size={18} />}
          action={
            <div className="week-nav">
              <button
                type="button"
                className="icon-button"
                aria-label="Previous week"
                disabled={weekStart <= season.start}
                onClick={() => setWeekStart(addDays(weekStart, -7))}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span>
                Week {n ?? '—'} of {totalWeeks}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label="Next week"
                disabled={addDays(weekStart, 7) > season.end}
                onClick={() => setWeekStart(addDays(weekStart, 7))}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          }
        >
          <p className="week-context">
            {monthDay(dates[0])} – {monthDay(dates[6])}
            {phase && ` · ${phaseCode(season, phase.id)} ${phase.name}`}
            {block &&
              weekInBlock >= 0 &&
              ` · ${block.name} block, week ${weekInBlock + 1} of ${weekStarts(block.start, block.end).length}`}
          </p>
          {!weekV ? (
            <p className="muted-note">
              This week isn’t planned yet.{' '}
              <Link className="text-action" href="/planning/weekly-planner/">
                Open Weekly Planner <ChevronRight size={14} />
              </Link>
            </p>
          ) : (
            <>
              <label className="field inline">
                <span>Training group</span>
                <select value={group} onChange={(e) => setGroup(e.target.value as TrainingGroup)}>
                  {TRAINING_GROUPS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <div className="table-scroll" role="region" aria-label="Week plan" tabIndex={0}>
                <table className="prescriptions week-table">
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Training focus</th>
                      <th scope="col">Intensity</th>
                      <th scope="col">Practice</th>
                      <th scope="col">Miles</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekV.content.days.map((d, i) => {
                      const p = d.practiceId
                        ? data.practices.find((x) => x.recordId === d.practiceId)
                        : undefined;
                      const m = weekV.content.mileage[group]?.[i];
                      return (
                        <tr key={i}>
                          <th scope="row">{dayLabel(dates[i])}</th>
                          <td>{d.focus}</td>
                          <td>{INTENSITY_LABELS[d.intensity]}</td>
                          <td>{p ? `${p.content.title} · ${STATE_LABELS[p.state]}` : '—'}</td>
                          <td>{m === null || m === undefined ? '—' : m}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>

        <div className="builder-side">
          <Panel title="Developmental objectives" icon={<Target size={18} />} detail={phase?.name}>
            {phase ? (
              <ul className="objective-list">
                <li>Primary: {phase.primary || '—'}</li>
                <li>Secondary: {phase.secondary || '—'}</li>
                <li>Maintenance: {phase.maintenance || '—'}</li>
                {block?.objective && <li>Block: {block.objective}</li>}
                {block && weekInBlock >= 0 && block.weeklyFocus[weekInBlock] && (
                  <li>This week: {block.weeklyFocus[weekInBlock]}</li>
                )}
              </ul>
            ) : (
              <p className="muted-note">This week is outside the season.</p>
            )}
          </Panel>

          <Panel title="Programming review" icon={<ClipboardCheck size={18} />}>
            <dl className="dosage">
              <div>
                <dt>Current focus</dt>
                <dd>{nowPhase ? nowPhase.primary || nowPhase.name : '—'}</dd>
              </div>
              <div>
                <dt>Week status</dt>
                <dd>{weekV ? <StateChip state={weekV.state} /> : 'Not planned'}</dd>
              </div>
              <div>
                <dt>Block status</dt>
                <dd>{blockV ? <StateChip state={blockV.state} /> : 'No block'}</dd>
              </div>
              <div>
                <dt>Today</dt>
                <dd>{longDate(SNAPSHOT_DATE)}</dd>
              </div>
            </dl>
            {data.inReview.length > 0 && (
              <>
                <h4 className="practice-subhead">Waiting for review</h4>
                <ul className="objective-list">
                  {data.inReview.map((v) => (
                    <li key={v.recordId}>
                      {KIND_LABELS[v.kind]}: {titleOf(v)}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <small className="panel-detail">Fictional review records saved in this browser.</small>
          </Panel>
        </div>
      </div>

      <Panel title="Quick actions" icon={<ChevronRight size={18} />} className="quick-links">
        <nav className="planning-tabs" aria-label="Planning quick actions">
          <Link href={weekV ? `/planning/weekly-planner/?wk=${weekV.recordId}` : '/planning/weekly-planner/'}>
            Edit week
          </Link>
          <Link
            href={
              blockV
                ? `/planning/phase-block-builder/?bk=${blockV.recordId}`
                : '/planning/phase-block-builder/'
            }
          >
            Review block
          </Link>
          <Link href="/planning/season-planner/">Season plan</Link>
          <Link href="/planning/practice-builder/">Build a practice</Link>
        </nav>
      </Panel>
    </div>
  );
}
