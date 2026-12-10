'use client';
import { useState } from 'react';
import Link from 'next/link';
import * as echarts from 'echarts/core';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Flag,
  Footprints,
  Gauge,
  HeartPulse,
  ListChecks,
  Route,
  Settings,
  Timer,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { repository } from '../lib/repository';
import { clock, formatPercent, needsReview, percent, total, REVIEW_THRESHOLD } from '../lib/domain/metrics';
import type { MetricKey, TrainingGroup } from '../lib/domain/types';
import {
  SCHEDULE,
  SNAPSHOT_DATE,
  SNAPSHOT_SEASON,
  TODAYS_PRACTICE,
  dayLabel,
  daysUntil,
  longDate,
  monthDay,
  nextCompetition,
} from '../lib/snapshot';
import { Chart } from './chart';
import { Bar, HalfGauge, Panel, Ring } from './design';
import { useChartColors } from './theme';

const EXECUTION: readonly { key: MetricKey; label: string; Icon: typeof Timer }[] = [
  { key: 'pace', label: 'Pace execution', Icon: Timer },
  { key: 'strength', label: 'Strength', Icon: Dumbbell },
  { key: 'recovery', label: 'Recovery', Icon: HeartPulse },
  { key: 'miles', label: 'Mileage', Icon: Route },
];

const PRACTICE_ICONS = { warmup: Footprints, main: Timer, strength: Dumbbell, recovery: HeartPulse } as const;

const QUICK_ACTIONS = [
  { href: '/practice/', label: 'Today’s practice', Icon: ClipboardList, planned: false },
  { href: '/athletes/', label: 'Athlete directory', Icon: Users, planned: false },
  { href: '/planning/', label: 'Season planner', Icon: CalendarDays, planned: true },
  { href: '/intelligence/', label: 'Training response', Icon: Activity, planned: true },
  { href: '/competition/', label: 'Competition calendar', Icon: Flag, planned: true },
  { href: '/operations/', label: 'Team operations', Icon: Settings, planned: true },
] as const;

/** Team average of each athlete's n-th recorded race (race ordinal), or null when none has one. */
function raceAverage(rows: readonly { races: readonly number[] }[], n: number): number | null {
  const with_ = rows.filter((a) => a.races.length > n);
  return with_.length ? Math.round(with_.reduce((s, a) => s + a.races[n], 0) / with_.length) : null;
}

export function CoachHome() {
  const athletes = repository.list();
  const [sex, setSex] = useState<'Boys' | 'Girls'>('Boys');
  const [metric, setMetric] = useState<'5K' | 'Mileage'>('5K');
  const { ink, line, series: seriesColors, dark } = useChartColors();

  const review = athletes.filter(needsReview); // unavailable completion is not "low" (CTP-006)
  const groups = [1, 2, 3, 4].map((i) => `${sex} G${i}` as TrainingGroup);
  const competition = nextCompetition();
  const milesTotal = total('miles', athletes);

  const bySex = (['Boys', 'Girls'] as const).map((g) => ({
    g,
    rows: athletes.filter((a) => a.group.startsWith(g)),
  }));
  const trend = bySex.map(({ g, rows }) => ({
    g,
    data:
      metric === '5K'
        ? [0, 1, 2, 3].map((j) => raceAverage(rows, j))
        : [
            Math.round((rows.reduce((s, a) => s + a.miles[0], 0) / rows.length) * 10) / 10,
            Math.round((rows.reduce((s, a) => s + a.miles[1], 0) / rows.length) * 10) / 10,
          ],
    first: raceAverage(rows, 0),
    latest: raceAverage(rows, 3),
  }));
  const categories = metric === '5K' ? ['Race 1', 'Race 2', 'Race 3', 'Race 4'] : ['Recorded', 'Target'];

  return (
    <>
      <section className="coach-hero">
        <div className="hero-copy">
          <small>NORTH ATLANTA XC</small>
          <h1>Coach Home</h1>
          <p>Team performance · Training execution · Athlete development</p>
          <p className="hero-snapshot">
            {SNAPSHOT_SEASON} · {longDate(SNAPSHOT_DATE)} · Fictional review snapshot
          </p>
        </div>
        <div className="hero-mark" aria-hidden="true">
          <b>NAXC</b>
          <small>WARRIORS</small>
        </div>
      </section>

      <div className="scorestrip">
        <div>
          <Users aria-hidden="true" />
          <small>Roster</small>
          <strong>{athletes.length}</strong>
          <span>{repository.groups().length} training groups</span>
        </div>
        <div>
          <small>Team completion</small>
          <strong>{formatPercent(percent(total('sessions', athletes)))}</strong>
          <span>Sessions completed</span>
        </div>
        <div>
          <small>Avg. weekly mileage</small>
          <strong>{(milesTotal[0] / athletes.length).toFixed(1)} mi</strong>
          <span>Target {(milesTotal[1] / athletes.length).toFixed(1)} mi</span>
        </div>
        <div>
          <small>Attendance</small>
          <strong>{formatPercent(percent(total('attendance', athletes)))}</strong>
          <span>Sessions attended</span>
        </div>
        <div>
          <small>Review queue</small>
          <strong>{review.length}</strong>
          <span>Completion below {REVIEW_THRESHOLD}%</span>
        </div>
        {competition && (
          <div className="countdown">
            <CalendarDays aria-hidden="true" />
            <small>Race countdown</small>
            <strong>{daysUntil(competition.date)} days</strong>
            <span>{competition.title}</span>
          </div>
        )}
      </div>

      <div className="dashboard-grid">
        <Panel
          title="Team performance trend"
          icon={<TrendingUp size={18} />}
          className="trend-panel"
          action={
            <div className="switches" role="group" aria-label="Trend measure">
              {(['5K', 'Mileage'] as const).map((m) => (
                <button
                  className={metric === m ? 'chosen' : ''}
                  aria-pressed={metric === m}
                  onClick={() => setMetric(m)}
                  key={m}
                >
                  {m}
                </button>
              ))}
            </div>
          }
          detail={
            metric === '5K'
              ? 'Average 5K by race ordinal, not calendar time · fictional records'
              : 'Average weekly miles · fictional records'
          }
        >
          <Chart
            label={`Team ${metric === '5K' ? '5K' : 'mileage'} trend by sex`}
            table={{
              caption:
                metric === '5K'
                  ? 'Team average 5K time by race ordinal'
                  : 'Team average weekly mileage, recorded and target',
              head: ['', 'Boys', 'Girls'],
              rows: categories.map((x, j) => [
                x,
                ...trend.map(({ data }) =>
                  data[j] === null ? '—' : metric === '5K' ? clock(data[j] as number) : `${data[j]} mi`,
                ),
              ]),
            }}
            option={{
              tooltip: {
                trigger: 'axis',
                valueFormatter: (v) => (metric === '5K' ? clock(Number(v)) : String(v) + ' mi'),
              },
              grid: { left: 8, right: 16, top: 12, bottom: 8, containLabel: true },
              xAxis: {
                type: 'category',
                data: categories,
                boundaryGap: metric !== '5K',
                axisLabel: { color: ink },
                axisLine: { lineStyle: { color: line } },
                axisTick: { show: false },
              },
              yAxis: {
                type: 'value',
                scale: true,
                inverse: metric === '5K',
                axisLabel: { color: ink, formatter: (v) => (metric === '5K' ? clock(Number(v)) : String(v)) },
                splitLine: { lineStyle: { color: line } },
              },
              series: trend.map(({ g, data }, i) => ({
                type: 'line' as const,
                name: g,
                data,
                symbolSize: 7,
                lineStyle: { width: 2.5, color: seriesColors[i] },
                itemStyle: { color: seriesColors[i] },
                // Fill toward the slower end (bottom) on the inverted 5K axis.
                areaStyle: {
                  origin: metric === '5K' ? ('end' as const) : ('start' as const),
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: seriesColors[i] + (dark ? '55' : '40') },
                    { offset: 1, color: seriesColors[i] + '00' },
                  ]),
                },
              })),
            }}
          />
          <div className="trend-legend">
            {trend.map(({ g, first, latest }, i) => (
              <span key={g}>
                <i style={{ background: seriesColors[i] }} />
                {g} team avg
                {metric === '5K' && latest !== null && (
                  <>
                    {' '}
                    ({clock(latest)})
                    {first !== null && <b className="delta-good"> ▼ {first - latest}s since race 1</b>}
                  </>
                )}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Training execution" icon={<ListChecks size={18} />} detail="Recorded totals">
          <div className="execution-home">
            <Ring value={percent(total('sessions', athletes))} label="Team completion" size="lg" />
            <div>
              {EXECUTION.map(({ key, label, Icon }) => {
                const t = total(key, athletes);
                return (
                  <Bar
                    key={key}
                    icon={<Icon size={16} />}
                    label={label}
                    value={percent(t)}
                    detail={key === 'miles' ? `${t[0].toFixed(0)} / ${t[1].toFixed(0)} mi` : undefined}
                  />
                );
              })}
            </div>
          </div>
        </Panel>

        <Panel title="Team readiness" icon={<Gauge size={18} />}>
          <HalfGauge
            value={null}
            label="Readiness index"
            reason="Not established · no athlete check-ins are recorded, so no readiness is inferred."
          />
        </Panel>
      </div>

      <div className="dashboard-grid lower">
        <Panel
          title="Athlete groups overview"
          icon={<Users size={18} />}
          action={
            <div className="switches" role="group" aria-label="Team">
              {(['Boys', 'Girls'] as const).map((g) => (
                <button
                  key={g}
                  className={sex === g ? 'chosen' : ''}
                  aria-pressed={sex === g}
                  onClick={() => setSex(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          }
        >
          <table className="groups-table">
            <thead>
              <tr>
                <th>Group</th>
                <th>Athletes</th>
                <th>Mileage target</th>
                <th>Completion</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g, i) => {
                const r = athletes.filter((a) => a.group === g);
                const targets = [...new Set(r.map((a) => a.miles[1]))].sort((a, b) => a - b);
                return (
                  <tr key={g}>
                    <td>
                      <span className={`group-chip g${i + 1}`}>G{i + 1}</span>
                      <span className="visually-hidden">{g}</span>
                    </td>
                    <td>{r.length}</td>
                    <td>{targets.length > 1 ? `${targets[0]}–${targets.at(-1)}` : targets[0]} mpw</td>
                    <td>
                      <b>{formatPercent(percent(total('sessions', r)))}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        <Panel
          title="Today’s practice"
          icon={<ClipboardList size={18} />}
          action={<small>{longDate(SNAPSHOT_DATE)} · Demo</small>}
        >
          <h4 className="practice-title">{TODAYS_PRACTICE.title}</h4>
          <ul className="practice-list">
            {TODAYS_PRACTICE.items.map(({ kind, text }) => {
              const Icon = PRACTICE_ICONS[kind];
              return (
                <li key={text} className={kind === 'main' ? 'current' : undefined}>
                  <Icon size={16} aria-hidden="true" />
                  {text}
                </li>
              );
            })}
          </ul>
          <Link className="text-action" href="/practice/">
            Open practice <ChevronRight size={14} />
          </Link>
        </Panel>

        <Panel
          title="Upcoming schedule"
          icon={<CalendarDays size={18} />}
          action={
            <Link className="text-action" href="/competition/">
              View all <ChevronRight size={14} />
            </Link>
          }
        >
          <ul className="schedule">
            {SCHEDULE.map((s) => (
              <li key={s.date}>
                <span className="date-chip">
                  <small>{dayLabel(s.date)}</small>
                  {monthDay(s.date)}
                </span>
                <span>
                  {s.title}
                  <small>{s.kind === 'competition' ? 'Competition' : 'Training'} · illustrative</small>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="Alerts & actions"
          icon={<AlertTriangle size={18} />}
          action={
            <span className="count-badge" aria-label={`${review.length} athletes in review`}>
              {review.length}
            </span>
          }
        >
          <small className="panel-detail">
            Demo filter: completion below {REVIEW_THRESHOLD}% · not a clinical finding
          </small>
          {review.slice(0, 4).map((a) => (
            <Link className="review" key={a.id} href={`/athletes/${a.id}/?from=${encodeURIComponent('/')}`}>
              <span>
                {a.name}
                <small>Completion {formatPercent(percent(a.sessions))}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
          ))}
          <Link className="text-action" href="/athletes/?review=1">
            View all {review.length} in the directory <ChevronRight size={14} />
          </Link>
        </Panel>
      </div>

      <section className="quick-actions" aria-label="Quick actions">
        <h3>
          <Zap size={18} aria-hidden="true" /> Quick actions
        </h3>
        {QUICK_ACTIONS.map(({ href, label, Icon, planned }) => (
          <Link key={href} href={href}>
            <Icon size={20} aria-hidden="true" />
            {label}
            {planned && <small>Planned</small>}
          </Link>
        ))}
      </section>
    </>
  );
}
