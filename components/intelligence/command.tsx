'use client';
// 011-I Coaching Intelligence Command (UX-007.01): the priority queue, by classification, with the
// evidence and limitations one action away. Findings are placeholders from stated review rules.
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Brain, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CLASS_LABEL,
  CLASS_ORDER,
  REVIEW_RULES,
  classCounts,
  type Finding,
} from '../../lib/intelligence/findings';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import { STORE_BLOCKED } from '../planning/records';
import {
  INTEL_LOADING,
  INTELLIGENCE_PLACEHOLDERS,
  IntelligenceTabs,
  PlaceholderNote,
  useIntelligence,
} from './shared';

const name = (id: string) => repository.get(id)?.name ?? id;
const group = (id: string) => repository.get(id)?.group ?? '';
type Filter = 'all' | 'girls' | 'boys';

export function FindingCard({
  f,
  open,
  onToggle,
  actions = true,
}: {
  f: Finding;
  open: boolean;
  onToggle: () => void;
  actions?: boolean;
}) {
  return (
    <li className={`finding finding-${f.classification}`}>
      <div className="finding-head">
        <span className={`class-chip class-${f.classification}`}>{CLASS_LABEL[f.classification]}</span>
        <span className="finding-title">
          <b>{name(f.athleteId)}</b>
          <small>
            {group(f.athleteId)} · {f.title}
          </small>
        </span>
        {actions && (
          <Link
            className="text-action"
            href={`/intelligence/training-response/?athlete=${f.athleteId}&finding=${f.id}`}
          >
            Investigate <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      <button type="button" className="evidence-toggle" aria-expanded={open} onClick={onToggle}>
        {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}{' '}
        Evidence and limitations
      </button>
      {open && (
        <div className="evidence">
          <p>
            <b>Rule:</b> {f.rule} <small>(placeholder review rule, applied {f.asOf})</small>
          </p>
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Evidence</th>
                <th scope="col">Value</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {f.evidence.map((e) => (
                <tr key={e.label}>
                  <td>{e.label}</td>
                  <td>{e.value}</td>
                  <td>{e.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="limitations">
            {f.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export function IntelligenceCommand() {
  const i = useIntelligence();
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [showAll, setShowAll] = useState(false);
  if (i.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!i.ready) return INTEL_LOADING;
  const list = i.findings.filter(
    (f) => filter === 'all' || (filter === 'girls') === group(f.athleteId).startsWith('Girls'),
  );
  const counts = classCounts(list);
  const openDecisions = i.decisions.filter(
    (d) => d.state !== 'authorized' && d.state !== 'scheduled' && d.state !== 'published',
  ).length;
  const shown = showAll ? list : list.slice(0, 8);
  return (
    <div className="comp-page intel">
      <IntelligenceTabs current="command" />
      <PlaceholderNote />
      <div className="chip-row" role="group" aria-label="Athletes">
        {(
          [
            ['all', 'All athletes'],
            ['girls', 'Girls'],
            ['boys', 'Boys'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}>
            {l}
          </button>
        ))}
      </div>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Positive patterns</dt>
          <dd>{counts.positive}</dd>
        </div>
        <div>
          <dt>Review required</dt>
          <dd>{counts.investigate + counts.monitor}</dd>
        </div>
        <div>
          <dt>Open decisions</dt>
          <dd>{openDecisions}</dd>
        </div>
        <div>
          <dt>Evidence gaps</dt>
          <dd>{counts.evidenceGap}</dd>
        </div>
      </dl>
      <div className="comp-grid wide-left">
        <Panel title="Coaching priorities" icon={<Brain size={18} />} detail={`${list.length} findings`}>
          {list.length === 0 ? (
            <p className="rule-ok">No findings under the current review rules.</p>
          ) : (
            <ul className="findings">
              {shown.map((f) => (
                <FindingCard
                  key={f.id}
                  f={f}
                  open={open === f.id}
                  onToggle={() => setOpen(open === f.id ? null : f.id)}
                />
              ))}
            </ul>
          )}
          {list.length > 8 && (
            <button type="button" className="secondary" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${list.length}`}
            </button>
          )}
          <small className="panel-detail">
            A finding is something to look at. It is not a restriction and not a diagnosis.
          </small>
        </Panel>
        <div className="lineup-side">
          <Panel title="Classifications">
            <dl className="dosage">
              {CLASS_ORDER.map((c) => (
                <div key={c}>
                  <dt>{CLASS_LABEL[c]}</dt>
                  <dd>{c === 'decisionRequired' ? openDecisions : counts[c]}</dd>
                </div>
              ))}
            </dl>
            <small className="panel-detail">No participation restrictions are recorded in this build.</small>
          </Panel>
          <Panel title="Review rules in use" detail="Placeholders">
            <ul className="limitations">
              {Object.values(REVIEW_RULES).map((r) => (
                <li key={r.text}>{r.text}</li>
              ))}
              <li>Attending athletes with no running record in a Live Practice session</li>
            </ul>
          </Panel>
          <Panel title="Intelligence workspaces">
            <ul className="workspaces">
              {INTELLIGENCE_PLACEHOLDERS.map((w, n) => (
                <li key={w.name} className="ws-planned">
                  <span className="ws-code">{String(n + 1).padStart(2, '0')}</span>
                  <span>{w.name}</span>
                  <small>Connects to the XC Intelligence platform · {w.note}</small>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
