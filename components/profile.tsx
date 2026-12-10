'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import * as Tabs from '@radix-ui/react-tabs';
import { Activity, CheckCircle2, ListChecks, Target, TrendingUp, Trophy, Users } from 'lucide-react';
import type { Athlete } from '../lib/domain/types';
import { bestTime, clock, improvement, metricRows, percent } from '../lib/domain/metrics';
import { safeReturnPath } from '../lib/navigation';
import { ExecutionRadar, RaceTrend } from './athlete-charts';
import { Meter, Panel, Ring } from './design';

const TABS = ['Performance', 'Training', 'Development', 'Programming', 'Decisions', 'Evidence'];

/** Returns to where the profile was opened from (Home or a filtered directory). */
function BackLinkInner() {
  const to = safeReturnPath(useSearchParams().get('from'));
  return (
    <Link className="back-link" href={to}>
      ← {to === '/' ? 'Coach Home' : 'Athlete directory'}
    </Link>
  );
}
function BackLink() {
  return (
    <Suspense
      fallback={
        <Link className="back-link" href="/athletes/">
          ← Athlete directory
        </Link>
      }
    >
      <BackLinkInner />
    </Suspense>
  );
}

export function AthleteProfile({ athlete: a }: { athlete: Athlete }) {
  const reduced = useReducedMotion();
  const metrics = metricRows(a);
  const best = bestTime(a);
  const gain = improvement(a);
  const bestIndex = best === null ? -1 : a.races.indexOf(best);
  return (
    <>
      <BackLink />
      <motion.section
        key={a.id}
        initial={reduced ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        className="identity"
      >
        <div className="portrait-slot">
          {a.id === 'avery' ? (
            <img src="/assets/avery.webp" alt="Synthetic demonstration athlete" width={285} height={273} />
          ) : (
            <>
              <Users size={48} strokeWidth={1} />
              <small>PORTRAIT PENDING</small>
            </>
          )}
        </div>
        <div className="identity-copy">
          <small>{a.group.toUpperCase()} · NORTH ATLANTA XC</small>
          <h2>{a.name}</h2>
          <span className="identity-rule" aria-hidden="true" />
          <div className="identity-pb">
            <div>
              <small>5K PERSONAL BEST</small>
              <strong>{best === null ? '—' : clock(best)}</strong>
            </div>
            <div className="positive">
              <strong>{gain === null ? '—' : `▼ ${gain}s`}</strong>
              <small>since first race</small>
            </div>
          </div>
          <div className="identity-stats">
            <div>
              <small>RACE RECORDS</small>
              <strong>{a.races.length}</strong>
            </div>
            <div>
              <small>FIRST RACE</small>
              <strong>{a.races.length ? clock(a.races[0]) : '—'}</strong>
            </div>
            <div>
              <small>IMPROVEMENT</small>
              <strong>{gain === null ? '—' : `${gain}s`}</strong>
            </div>
          </div>
        </div>
        <div className="hero-gauges" aria-label="Performance overview">
          <h3>
            <Activity size={16} aria-hidden="true" /> Performance overview
          </h3>
          {metrics.slice(0, 4).map(({ key, label, ratio }, i) => (
            <div key={key}>
              <Ring value={percent(ratio)} label={label} tone={(i + 1) as 1 | 2 | 3 | 4} />
              <span>{label}</span>
              <small>
                {ratio.join(' / ')}
                {key === 'miles' ? ' mi' : ''}
              </small>
            </div>
          ))}
        </div>
      </motion.section>
      <Tabs.Root defaultValue="overview">
        <Tabs.List className="tabs" aria-label="Profile views">
          <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
          {TABS.map((t) => (
            <Tabs.Trigger key={t} value={t.toLowerCase()}>
              {t}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="overview">
          <div className="profile-grid">
            <Panel title="Execution profile" icon={<Activity size={18} />} detail="Recorded / prescribed">
              <ExecutionRadar athlete={a} />
            </Panel>
            <Panel title="Race development" icon={<TrendingUp size={18} />} detail="5K · elapsed time">
              <RaceTrend athlete={a} />
            </Panel>
            <Panel title="Training execution" icon={<Target size={18} />} detail="Recorded totals">
              <Ring value={percent(a.sessions)} label="Completion" size="lg" />
              <ul className="checklist">
                {metrics.map(({ key, label, ratio }) => (
                  <li key={key}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{label}</span>
                    <b>
                      {ratio.join(' / ')}
                      {key === 'miles' ? ' mi' : ''}
                    </b>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
          <div className="profile-grid lower">
            <Panel
              title="Execution detail"
              icon={<ListChecks size={18} />}
              detail="Recorded totals · not percentiles"
            >
              {metrics.map(({ key, label, ratio }) => (
                <Meter key={key} label={label} value={percent(ratio)} detail={ratio.join(' / ')} />
              ))}
            </Panel>
            <Panel title="Race results" icon={<Trophy size={18} />} detail="Fictional records · newest first">
              <ul className="results">
                {a.races
                  .map((r, i) => ({ r, i }))
                  .reverse()
                  .map(({ r, i }) => (
                    <li key={i}>
                      <span>Race {i + 1}</span>
                      <b>{clock(r)}</b>
                      {i === bestIndex ? <em className="pr-badge">PR</em> : <em />}
                    </li>
                  ))}
              </ul>
            </Panel>
          </div>
        </Tabs.Content>
        <Tabs.Content value="performance">
          <Panel title="Race progression" detail="Fictional race records">
            <RaceTrend athlete={a} />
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
            {metrics.map(({ key, label, ratio }) => (
              <Meter key={key} label={label} value={percent(ratio)} detail={ratio.join(' / ')} />
            ))}
          </Panel>
        </Tabs.Content>
        {['development', 'programming', 'decisions'].map((t) => (
          <Tabs.Content key={t} value={t}>
            <Panel title={t[0].toUpperCase() + t.slice(1)} detail="Planned capability">
              <p>
                Detailed records and authorized workflows are not implemented in EEF-007R. No conclusions or
                prescriptions are inferred from summary data.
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
            {metrics.map(({ key, label, ratio }) => (
              <div className="evidence" key={key}>
                <span>{label}</span>
                <strong>
                  {ratio[0]} ÷ {ratio[1]} = {percent(ratio) === null ? 'unavailable' : `${percent(ratio)}%`}
                </strong>
              </div>
            ))}
          </Panel>
        </Tabs.Content>
      </Tabs.Root>
    </>
  );
}
