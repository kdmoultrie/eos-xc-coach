'use client';
import { useState, useEffect } from 'react';
import {
  Activity,
  Users,
  Layers,
  SunMoon,
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Menu,
  House,
  ClipboardList,
  Flag,
  Settings,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import * as Tabs from '@radix-ui/react-tabs';
import { athletes, percent, clock } from '../lib/data';
import { Chart } from '../components/chart';
import { Dashboard, Directory } from '../components/experience';
import { Panel, Meter, Ring } from '../components/design';
export default function Home() {
  const [id, setId] = useState('avery'),
    [theme, setTheme] = useState('system'),
    [dark, setDark] = useState(false),
    [page, setPage] = useState('home'),
    [menu, setMenu] = useState(false),
    [compare, setCompare] = useState(true);
  const reduced = useReducedMotion();
  useEffect(() => {
    setTheme(localStorage.getItem('eef-theme') || 'system');
  }, []);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const d = theme === 'dark' || (theme === 'system' && media.matches);
      setDark(d);
      document.documentElement.dataset.theme = d ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  const a = athletes.find((x) => x.id === id)!;
  const metrics = [
    ['Completion', a.sessions],
    ['Pace execution', a.pace],
    ['Attendance', a.attendance],
    ['Mileage', a.miles],
    ['Strength', a.strength],
    ['Recovery', a.recovery],
  ] as const;
  const ink = dark ? '#9caabd' : '#526477',
    line = dark ? '#28333f' : '#dce3ea',
    accent = dark ? '#47d5bd' : '#087e79';
  const best = Math.min(...a.races);
  const nav = [
    { id: 'home', label: 'Home', Icon: House },
    { id: 'practice', label: 'Practice', Icon: ClipboardList },
    { id: 'directory', label: 'Athletes', Icon: Users },
    { id: 'planning', label: 'Planning', Icon: CalendarDays },
    { id: 'intelligence', label: 'Intelligence', Icon: Activity },
    { id: 'competition', label: 'Competition', Icon: Flag },
    { id: 'operations', label: 'Operations', Icon: Settings },
  ];
  const [query, setQuery] = useState(''),
    [group, setGroup] = useState('All'),
    [rosterMode, setRosterMode] = useState('Cards');
  const destinations: Record<string, string[]> = {
    practice: ["Today's Practice", 'Live Practice', 'Group Workout Entry', 'Adjustments', 'Practice Summary'],
    planning: ['Season Planner', 'Weekly Programming', 'Practice Builder', 'Workout Builder Level 1'],
    intelligence: [
      'Training Response',
      'Adaptation Review',
      'Evidence Validation',
      'Coaching Decision Center',
    ],
    competition: ['Competition Calendar', 'Race Intelligence', 'Race Strategy'],
    operations: [
      'Team Operations',
      'Registration & Compliance',
      'Physicals & Clearance',
      'Team Finance',
      'Equipment & Inventory',
      'Meet Host & Volunteers',
    ],
  };

  const radar = metrics.some(([, p]) => percent(p) === null) ? (
    <p>Execution radar unavailable: incomplete source totals.</p>
  ) : (
    <>
      <div className="chart-controls">
        <span>
          <i className="legend-current" /> Recorded execution
        </span>
        <label>
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Show 100%
          target
        </label>
      </div>
      <Chart
        label={metrics.map(([n, p]) => `${n}: ${percent(p)}%`).join(', ')}
        option={{
          tooltip: {},
          radar: {
            indicator: metrics.map(([name]) => ({ name, max: 100 })),
            axisName: { color: ink, fontSize: 11 },
            radius: '65%',
            splitArea: { show: false },
            splitLine: { lineStyle: { color: line } },
            axisLine: { lineStyle: { color: line } },
          },
          series: [
            {
              type: 'radar',
              data: [
                ...(compare
                  ? [
                      {
                        value: metrics.map(() => 100),
                        name: 'Target (100%)',
                        symbol: 'none',
                        lineStyle: { color: ink, type: 'dashed' as const, width: 1 },
                        itemStyle: { color: ink },
                      },
                    ]
                  : []),
                {
                  value: metrics.map(([, p]) => percent(p) ?? NaN),
                  name: 'Execution',
                  areaStyle: { color: accent, opacity: 0.16 },
                  lineStyle: { color: accent, width: 2 },
                  itemStyle: { color: accent },
                },
              ],
            },
          ],
        }}
      />
    </>
  );
  const trend = (
    <Chart
      label={a.races.map(clock).join(', ')}
      option={{
        tooltip: { trigger: 'axis', valueFormatter: (v) => clock(Number(v)) },
        grid: { left: 52, right: 20, top: 22, bottom: 35 },
        xAxis: {
          type: 'category',
          data: a.races.map((_, i) => `Race ${i + 1}`),
          axisLabel: { color: ink },
          axisLine: { lineStyle: { color: line } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          scale: true,
          inverse: true,
          axisLabel: { color: ink, formatter: (v: number) => clock(v) },
          splitLine: { lineStyle: { color: line, type: 'dashed' } },
        },
        series: [
          {
            type: 'line',
            data: a.races,
            itemStyle: { color: accent },
            lineStyle: { width: 3 },
            symbolSize: 7,
          },
        ],
      }}
    />
  );
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <b>
            EMPOWER<span> /</span>
          </b>
          <small>EXPERIENCE FRAMEWORK</small>
        </div>
        <button className="mobile-menu" aria-label="Toggle navigation" onClick={() => setMenu(!menu)}>
          <Menu />
        </button>
        <nav className={menu ? 'open' : ''}>
          <small>WORKSPACE</small>
          {nav.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={page === id || (page === 'profile' && id === 'directory') ? 'active' : ''}
              onClick={() => {
                setPage(id);
                setMenu(false);
              }}
            >
              <Icon size={17} />
              {label}
              <ChevronRight size={14} />
            </button>
          ))}
        </nav>
        <div className="side-program">
          <b>NAXC</b>
          <small>WARRIORS · CROSS COUNTRY</small>
          <p>
            More Than Miles.
            <br />
            Championship Standards.
            <br />
            Character for Life.
          </p>
        </div>
        <div className="side-foot">
          <span className="dot" /> EEF-007R / LOCAL REVIEW
        </div>
      </aside>
      <main>
        <header>
          <div className="crumb">
            North Atlanta XC <ChevronRight size={13} />{' '}
            {page === 'profile'
              ? 'Athletes / ' + a.name
              : nav.find((n) => n.id === page)?.label || 'Development tools'}
          </div>
          <label>
            <SunMoon size={17} />
            <select
              aria-label="Appearance"
              value={theme}
              onChange={(e) => {
                setTheme(e.target.value);
                localStorage.setItem('eef-theme', e.target.value);
              }}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </header>
        <section className="intro">
          <div>
            <small className="eyebrow">EOS CROSS COUNTRY / COMMERCIAL EXPERIENCE</small>
            <h1>
              {page === 'home'
                ? 'Coaching dashboard'
                : page === 'directory'
                  ? 'Athlete directory'
                  : page === 'profile'
                    ? 'Athlete performance'
                    : page === 'foundation'
                      ? 'Design foundation'
                      : page === 'visual'
                        ? 'Visualization system'
                        : nav.find((n) => n.id === page)?.label}
            </h1>
            <p>2027 season · Week 7 · July 13 · Fictional review snapshot</p>
          </div>
          <select aria-label="Athlete" value={id} onChange={(e) => setId(e.target.value)}>
            {athletes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </section>
        {page === 'home' ? (
          <Dashboard
            dark={dark}
            open={(id) => {
              setId(id);
              setPage('profile');
            }}
            directory={() => setPage('directory')}
            practice={() => setPage('practice')}
          />
        ) : page === 'directory' ? (
          <Directory
            q={query}
            Q={setQuery}
            g={group}
            G={setGroup}
            mode={rosterMode}
            Mode={setRosterMode}
            open={(id) => {
              setId(id);
              setPage('profile');
            }}
          />
        ) : page === 'foundation' ? (
          <>
            <Panel title="Surface & color system" detail="Theme-aware tokens">
              <div className="swatches">
                {['--bg', '--surface', '--ink', '--accent', '--line'].map((t) => (
                  <div key={t}>
                    <div style={{ background: `var(${t})` }} />
                    <small>{t}</small>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Typography & controls">
              <h1>Performance intelligence</h1>
              <div className="big-number">19:24</div>
              <p>Tabular performance figures · compact labels · accessible controls</p>
              <button className="primary" onClick={() => setPage('profile')}>
                Open athlete laboratory <ArrowUpRight size={16} />
              </button>
            </Panel>
          </>
        ) : page === 'visual' ? (
          <>
            <div className="panels">
              <Panel title="Execution radar">{radar}</Panel>
              <Panel title="Race development">{trend}</Panel>
            </div>
            <Panel title="Target components">
              <Ring value={percent(a.sessions)} label="Completion" />
              {metrics.map(([n, p]) => (
                <Meter key={n} label={n} value={percent(p)} detail={p.join(' / ')} />
              ))}
            </Panel>
          </>
        ) : page !== 'profile' ? (
          <>
            <Panel title={nav.find((n) => n.id === page)?.label || 'Workspace'} detail="Release scope">
              <p>
                Full workflow is scheduled for a later cumulative release. No live records or authorization
                actions are available here.
              </p>
              {page === 'practice' && (
                <div className="practice-preview">
                  <h2>Threshold development · Girls G3</h2>
                  <p>½ mile warm-up · 5 × 1000m at 4:10–4:20 · 90s recovery · 2 mile cool-down</p>
                  <p>Strength A · 30 min · Restoration · 12 min</p>
                </div>
              )}
              {(destinations[page] || []).map((w) => (
                <div className="evidence" key={w}>
                  <span>{w}</span>
                  <small>Planned</small>
                </div>
              ))}
            </Panel>
            <button className="primary" onClick={() => setPage('home')}>
              Return to Coach Home
            </button>
          </>
        ) : (
          <>
            <button className="back-link" onClick={() => setPage('directory')}>
              ← Athlete directory
            </button>
            <motion.section
              key={id}
              initial={reduced ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="identity"
            >
              <div className="portrait-slot">
                {id === 'avery' ? (
                  <img src="/assets/avery.webp" alt="Synthetic demonstration athlete" />
                ) : (
                  <>
                    <Users size={48} strokeWidth={1} />
                    <small>PORTRAIT PENDING</small>
                  </>
                )}
              </div>
              <div className="identity-copy">
                <small>ATHLETE / {a.group.toUpperCase()}</small>
                <h2>{a.name}</h2>
                <p>
                  <CalendarDays size={14} /> Development season · Demo
                </p>
                <div className="identity-stats">
                  <div>
                    <small>5K PERSONAL BEST</small>
                    <strong>{clock(best)}</strong>
                  </div>
                  <div>
                    <small>IMPROVEMENT</small>
                    <strong className="positive">
                      {a.races[0] - best}s <ArrowUpRight size={18} />
                    </strong>
                  </div>
                  <div>
                    <small>RACE RECORDS</small>
                    <strong>{a.races.length}</strong>
                  </div>
                </div>
              </div>
              <div className="hero-gauges">
                {metrics.slice(0, 4).map(([n, p], i) => (
                  <div key={n} style={{ color: ['#47d5bd', '#61a8ff', '#b29aff', '#69dca0'][i] }}>
                    <Ring value={percent(p)} label={n} />
                    <small>{p.join(' / ')}</small>
                  </div>
                ))}
              </div>
            </motion.section>
            <Tabs.Root defaultValue="overview">
              <Tabs.List className="tabs" aria-label="Profile views">
                <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
                {['Performance', 'Training', 'Development', 'Programming', 'Decisions', 'Evidence'].map(
                  (t) => (
                    <Tabs.Trigger key={t} value={t.toLowerCase()}>
                      {t}
                    </Tabs.Trigger>
                  ),
                )}
              </Tabs.List>
              <Tabs.Content value="overview">
                <div className="panels">
                  <Panel title="Execution profile" detail="Recorded / prescribed">
                    {radar}
                  </Panel>
                  <Panel title="Race development" detail="5K · elapsed time">
                    {trend}
                  </Panel>
                </div>
                <Panel title="Training execution" detail="Recorded totals · not percentiles">
                  <div className="execution">
                    <Ring value={percent(a.sessions)} label="Completion" />
                    <div>
                      {metrics.map(([n, p]) => (
                        <Meter key={n} label={n} value={percent(p)} detail={p.join(' / ')} />
                      ))}
                    </div>
                  </div>
                </Panel>
              </Tabs.Content>
              <Tabs.Content value="performance">
                <Panel title="Race progression" detail="Fictional race records">
                  {trend}
                  {a.races.map((r, i) => (
                    <div className="evidence" key={i}>
                      Race {i + 1}
                      <strong>{clock(r)}</strong>
                    </div>
                  ))}
                </Panel>
              </Tabs.Content>
              <Tabs.Content value="training">
                <Panel title="Training execution" detail="Aggregate sample records">
                  {metrics.map(([n, p]) => (
                    <Meter key={n} label={n} value={percent(p)} detail={p.join(' / ')} />
                  ))}
                </Panel>
              </Tabs.Content>
              {['development', 'programming', 'decisions'].map((t) => (
                <Tabs.Content key={t} value={t}>
                  <Panel title={t[0].toUpperCase() + t.slice(1)} detail="Planned capability">
                    <p>
                      Detailed records and authorized workflows are not implemented in EEF-007R. No
                      conclusions or prescriptions are inferred from summary data.
                    </p>
                  </Panel>
                </Tabs.Content>
              ))}
              <Tabs.Content value="evidence">
                <Panel title="Calculation evidence" detail="Fictional source records">
                  <p>
                    Actual divided by target or eligible count, multiplied by 100 and rounded. No readiness or
                    capacity score is inferred.
                  </p>
                  {metrics.map(([n, p]) => (
                    <div className="evidence" key={n}>
                      <span>{n}</span>
                      <strong>
                        {p[0]} ÷ {p[1]} = {percent(p)}%
                      </strong>
                    </div>
                  ))}
                </Panel>
              </Tabs.Content>
            </Tabs.Root>
          </>
        )}
        <div className="mobile-bottom" aria-label="Mobile navigation">
          {[
            ['home', 'Home'],
            ['directory', 'Athletes'],
            ['practice', 'Live'],
            ['planning', 'Plan'],
          ].map(([key, label]) => (
            <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => setPage(key)}>
              {label}
            </button>
          ))}
          <button
            onClick={() => {
              setMenu((v) => !v);
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          >
            More
          </button>
        </div>
        <footer>
          <button onClick={() => setPage('foundation')}>Design reference</button>
          <button onClick={() => setPage('visual')}>Chart reference</button>
          <CheckCircle2 size={14} /> EEF-007R · Engineering candidate · No live athlete records
        </footer>
      </main>
    </div>
  );
}
