'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { repository } from '../lib/repository';
import { metricRows, percent } from '../lib/domain/metrics';
import { ExecutionRadar, RaceTrend } from './athlete-charts';
import { Meter, Panel, Ring } from './design';
import { useCoachContext } from './shell';

// Development reference views (footer links). Not coach destinations.

export function DesignReference() {
  const { athleteId } = useCoachContext();
  return (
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
        <Link className="primary" href={`/athletes/${athleteId}/`}>
          Open athlete laboratory <ArrowUpRight size={16} />
        </Link>
      </Panel>
    </>
  );
}

export function ChartReference() {
  const { athleteId } = useCoachContext();
  const a = repository.get(athleteId) ?? repository.list()[0];
  return (
    <>
      <div className="panels">
        <Panel title="Execution radar">
          <ExecutionRadar athlete={a} />
        </Panel>
        <Panel title="Race development">
          <RaceTrend athlete={a} />
        </Panel>
      </div>
      <Panel title="Target components">
        <Ring value={percent(a.sessions)} label="Completion" />
        {metricRows(a).map(({ key, label, ratio }) => (
          <Meter key={key} label={label} value={percent(ratio)} detail={ratio.join(' / ')} />
        ))}
      </Panel>
    </>
  );
}
