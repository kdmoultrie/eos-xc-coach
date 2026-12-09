'use client';
import { useState } from 'react';
import { Activity, CalendarDays, Users, ArrowUpRight, Search } from 'lucide-react';
import { athletes, percent, clock } from '../lib/data';
import { Chart } from './chart';
import { Panel, Ring, Meter } from './design';
const total = (
  key: 'sessions' | 'pace' | 'attendance' | 'miles' | 'strength' | 'recovery',
  rows = athletes,
) => rows.reduce((p, a) => [p[0] + a[key][0], p[1] + a[key][1]], [0, 0]);
export function Directory({
  open,
  q,
  Q,
  g,
  G,
  mode,
  Mode,
}: {
  open: (id: string) => void;
  q: string;
  Q: (v: string) => void;
  g: string;
  G: (v: string) => void;
  mode: string;
  Mode: (v: string) => void;
}) {
  const rows = athletes.filter(
    (a) => (g === 'All' || a.group === g) && a.name.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="filterbar">
        <Search size={18} />
        <input
          aria-label="Search athletes"
          placeholder="Search athletes"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select aria-label="Training group" value={g} onChange={(e) => G(e.target.value)}>
          {['All', ...Array.from(new Set(athletes.map((a) => a.group))).sort()].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <span>{rows.length} athletes</span>
        <button className={mode === 'Cards' ? 'chosen' : ''} onClick={() => Mode('Cards')}>
          Cards
        </button>
        <button className={mode === 'Roster' ? 'chosen' : ''} onClick={() => Mode('Roster')}>
          Roster
        </button>
      </div>
      {!rows.length && <p>No matching athletes.</p>}
      <div className={mode === 'Roster' ? 'roster list-mode' : 'roster'}>
        {rows.map((a) => (
          <button className="athlete-card" key={a.id} onClick={() => open(a.id)}>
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
              <strong>{clock(Math.min(...a.races))}</strong>
              <small>5K best</small>
            </div>
            <div>
              <Ring value={percent(a.sessions)} label="Completion" />
            </div>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
    </>
  );
}
export function Dashboard({
  dark,
  open,
  directory,
  practice,
}: {
  dark: boolean;
  open: (id: string) => void;
  directory: () => void;
  practice: () => void;
}) {
  const [sex, S] = useState('Boys'),
    [metric, M] = useState('5K');
  const ink = dark ? '#9caabd' : '#526477',
    line = dark ? '#28333f' : '#dce3ea';
  const groups = [1, 2, 3, 4].map((i) => `${sex} G${i}`);
  const keys = ['sessions', 'pace', 'attendance', 'miles', 'strength', 'recovery'] as const;
  const labels = ['Sessions', 'Pace execution', 'Attendance', 'Mileage', 'Strength', 'Recovery'];
  const series = ['Boys', 'Girls'].map((g, i) => {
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
        <button className="hero-action" onClick={practice}>
          Open today’s practice <ArrowUpRight size={16} />
        </button>
      </section>
      <div className="scorestrip">
        {[
          ['Roster', athletes.length],
          ['Completion', `${percent(total('sessions'))}%`],
          ['Avg. mileage', `${(total('miles')[0] / athletes.length).toFixed(1)} mi`],
          ['Attendance', `${percent(total('attendance'))}%`],
          ['Review queue', athletes.filter((a) => (percent(a.sessions) ?? 0) < 85).length],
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
            {['5K', 'Mileage'].map((m) => (
              <button className={metric === m ? 'chosen' : ''} onClick={() => M(m)} key={m}>
                {m}
              </button>
            ))}
          </div>
          <Chart
            label="Team trend by sex"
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
          <Ring value={percent(total('sessions'))} label="Completion" />
          {keys.slice(3).map((k, i) => (
            <Meter
              key={k}
              label={labels[i + 3]}
              value={percent(total(k))}
              detail={total(k)
                .map((x) => x.toFixed(0))
                .join(' / ')}
            />
          ))}
        </Panel>
        <Panel title="Evidence coverage" detail="No readiness inference">
          <div className="big-number">{athletes.length}</div>
          <p>{athletes.length} fictional athlete summaries available.</p>
          <p>Readiness not established.</p>
          <button onClick={directory}>
            Review roster <ArrowUpRight size={14} />
          </button>
        </Panel>
      </div>
      <div className="dashboard-grid lower">
        <Panel title="Athlete groups">
          <div className="switches">
            {['Boys', 'Girls'].map((g) => (
              <button key={g} className={sex === g ? 'chosen' : ''} onClick={() => S(g)}>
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
                    <td>{percent(total('sessions', r))}%</td>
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
          {athletes
            .filter((a) => (percent(a.sessions) ?? 0) < 85)
            .slice(0, 4)
            .map((a) => (
              <button className="review" key={a.id} onClick={() => open(a.id)}>
                {a.name}
                <span>{percent(a.sessions)}%</span>
              </button>
            ))}
        </Panel>
      </div>
      <Panel title="Training monitoring" detail="Girls G3 · illustrative week 7 plan · not observed history">
        <div className="heatmap">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <div
              key={i}
              title={`Week ${Math.floor(i / 7) + 1}, day ${(i % 7) + 1}: ${[5, 6, 5, 6, 4, 8, 0][i % 7]} planned miles`}
              style={{
                background: ['#24546a', '#087e79', '#24546a', '#087e79', '#345268', '#21a99b', '#263341'][
                  i % 7
                ],
              }}
            >
              {[5, 6, 5, 6, 4, 8, 0][i % 7]}
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
