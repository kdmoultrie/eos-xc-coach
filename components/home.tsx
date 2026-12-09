'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { repository } from '../lib/repository';
import { clock, formatPercent, needsReview, percent, total } from '../lib/domain/metrics';
import type { MetricKey } from '../lib/domain/types';
import { Chart } from './chart';
import { Meter, Panel, Ring } from './design';
import { useChartColors } from './theme';

const EXECUTION_METERS: readonly { key: MetricKey; label: string }[] = [
  { key: 'miles', label: 'Mileage' },
  { key: 'strength', label: 'Strength' },
  { key: 'recovery', label: 'Recovery' },
];

// Illustrative Girls G3 week-7 plan (planned miles per day), not observed history.
const WEEK_PLAN = [5, 6, 5, 6, 4, 8, 0];
const WEEK_COLORS = ['#24546a', '#087e79', '#24546a', '#087e79', '#345268', '#21a99b', '#263341'];

export function CoachHome() {
  const athletes = repository.list();
  const [sex, setSex] = useState<'Boys' | 'Girls'>('Boys');
  const [metric, setMetric] = useState<'5K' | 'Mileage'>('5K');
  const { ink, line } = useChartColors();
  const groups = [1, 2, 3, 4].map((i) => `${sex} G${i}`);
  // Unavailable completion is not treated as low (CTP-006: missing is not zero).
  const review = athletes.filter(needsReview);

  const series = (['Boys', 'Girls'] as const).map((g, i) => {
    const rows = athletes.filter((a) => a.group.startsWith(g));
    return {
      type: 'line' as const,
      name: g,
      data:
        metric === '5K'
          ? [0, 1, 2, 3].map((j) => {
              const available = rows.filter((a) => a.races.length > j);
              return available.length
                ? Math.round(available.reduce((s, a) => s + a.races[j], 0) / available.length)
                : null;
            })
          : [
              Math.round((rows.reduce((s, a) => s + a.miles[0], 0) / rows.length) * 10) / 10,
              Math.round((rows.reduce((s, a) => s + a.miles[1], 0) / rows.length) * 10) / 10,
            ],
      itemStyle: { color: i ? '#a99af5' : '#36c8dd' },
      areaStyle: { opacity: 0.08 },
      symbolSize: 6,
    };
  });

  return (
    <>
      <section className="coach-hero">
        <div>
          <small>NORTH ATLANTA XC / WARRIORS</small>
          <h2>Coach Command Center</h2>
          <p>Team performance · Training execution · Athlete development</p>
        </div>
        <Link className="hero-action" href="/practice/">
          Open today’s practice <ArrowUpRight size={16} />
        </Link>
      </section>
      <div className="scorestrip">
        {[
          ['Roster', athletes.length],
          ['Completion', formatPercent(percent(total('sessions', athletes)))],
          ['Avg. mileage', `${(total('miles', athletes)[0] / athletes.length).toFixed(1)} mi`],
          ['Attendance', formatPercent(percent(total('attendance', athletes)))],
          ['Review queue', review.length],
        ].map(([n, v]) => (
          <div key={n}>
            <small>{n}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <Panel title="Team performance trend" detail="Fictional records · race ordinal, not calendar time">
          <div className="switches">
            {(['5K', 'Mileage'] as const).map((m) => (
              <button className={metric === m ? 'chosen' : ''} onClick={() => setMetric(m)} key={m}>
                {m}
              </button>
            ))}
          </div>
          <Chart
            label="Team trend by sex"
            table={{
              caption:
                metric === '5K'
                  ? 'Team average 5K time by race ordinal'
                  : 'Team average weekly mileage, recorded and target',
              head: ['', 'Boys', 'Girls'],
              rows: (metric === '5K' ? ['Race 1', 'Race 2', 'Race 3', 'Race 4'] : ['Recorded', 'Target']).map(
                (x, j) => [
                  x,
                  ...series.map(({ data }) =>
                    data[j] === null ? '—' : metric === '5K' ? clock(data[j] as number) : `${data[j]} mi`,
                  ),
                ],
              ),
            }}
            option={{
              tooltip: {
                trigger: 'axis',
                valueFormatter: (v) => (metric === '5K' ? clock(Number(v)) : String(v) + ' mi'),
              },
              legend: { textStyle: { color: ink }, bottom: 0 },
              grid: { left: 48, right: 15, top: 15, bottom: 55 },
              xAxis: {
                type: 'category',
                data: metric === '5K' ? ['Race 1', 'Race 2', 'Race 3', 'Race 4'] : ['Recorded', 'Target'],
                axisLabel: { color: ink },
              },
              yAxis: {
                type: 'value',
                scale: true,
                inverse: metric === '5K',
                axisLabel: { color: ink, formatter: (v) => (metric === '5K' ? clock(Number(v)) : String(v)) },
                splitLine: { lineStyle: { color: line } },
              },
              series,
            }}
          />
        </Panel>
        <Panel title="Training execution" detail="Recorded totals">
          <Ring value={percent(total('sessions', athletes))} label="Completion" />
          {EXECUTION_METERS.map(({ key, label }) => (
            <Meter
              key={key}
              label={label}
              value={percent(total(key, athletes))}
              detail={total(key, athletes)
                .map((x) => x.toFixed(0))
                .join(' / ')}
            />
          ))}
        </Panel>
        <Panel title="Evidence coverage" detail="No readiness inference">
          <div className="big-number">{athletes.length}</div>
          <p>{athletes.length} fictional athlete summaries available.</p>
          <p>Readiness not established.</p>
          <Link className="text-action" href="/athletes/">
            Review roster <ArrowUpRight size={14} />
          </Link>
        </Panel>
      </div>
      <div className="dashboard-grid lower">
        <Panel title="Athlete groups">
          <div className="switches">
            {(['Boys', 'Girls'] as const).map((g) => (
              <button key={g} className={sex === g ? 'chosen' : ''} onClick={() => setSex(g)}>
                {g}
              </button>
            ))}
          </div>
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>Roster</th>
                <th>Completion</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const r = athletes.filter((a) => a.group === g);
                return (
                  <tr key={g}>
                    <td>{g}</td>
                    <td>{r.length}</td>
                    <td>{formatPercent(percent(total('sessions', r)))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title="Today's practice" detail="Demo · July 13">
          <h3>Threshold development</h3>
          <p>Warm up ½ mile + mobility</p>
          <p>Group-specific threshold session</p>
          <p>Strength A · 30 min</p>
          <p>Post-quality restoration · 12 min</p>
        </Panel>
        <Panel title="Upcoming schedule" detail="Illustrative">
          <p>Jul 15 · Aerobic progression</p>
          <p>Jul 17 · Long run</p>
          <p>Aug 28 · Season opener</p>
        </Panel>
        <Panel title="Coaching review" detail="Demo filter: completion below 85% · not a clinical finding">
          {review.slice(0, 4).map((a) => (
            <Link className="review" key={a.id} href={`/athletes/${a.id}/?from=${encodeURIComponent('/')}`}>
              {a.name}
              <span>{formatPercent(percent(a.sessions))}</span>
            </Link>
          ))}
        </Panel>
      </div>
      <Panel title="Training monitoring" detail="Girls G3 · illustrative week 7 plan · not observed history">
        <div className="heatmap">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {WEEK_PLAN.map((miles, i) => (
            <div
              key={i}
              title={`Week ${Math.floor(i / 7) + 1}, day ${(i % 7) + 1}: ${miles} planned miles`}
              style={{ background: WEEK_COLORS[i] }}
            >
              {miles}
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
