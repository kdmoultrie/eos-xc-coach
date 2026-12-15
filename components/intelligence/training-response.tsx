'use client';
// 011-I Training Response (UX-007.03): original, effective and actual training side by side from Live
// Practice records, each response dimension kept separate (no composite score), and the athlete's
// findings with their evidence. "Prepare coaching decision" carries the athlete and finding along.
import { useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight } from 'lucide-react';
import { effortTotals } from '../../lib/execution/efforts';
import {
  ATTENDING,
  athleteCompletion,
  attendanceOf,
  effectiveEfforts,
  executionOf,
  originalEfforts,
  type PracticeSession,
} from '../../lib/execution/session';
import { formatSeconds } from '../../lib/execution/timer';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import { STORE_BLOCKED } from '../planning/records';
import { FindingCard } from './command';
import { INTEL_LOADING, IntelligenceTabs, PlaceholderNote, useIntelligence } from './shared';

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
const meters = (m: number | null) => (m === null ? 'Unknown' : `${m.toLocaleString()} m`);

function dimensions(s: PracticeSession, id: string) {
  const ex = executionOf(s, id);
  const done = ex.results.filter((r) => r.status === 'completed');
  const times = done.map((r) => r.seconds).filter((x): x is number => typeof x === 'number');
  const rpes = done.map((r) => r.rpe).filter((x): x is number => typeof x === 'number');
  const rec = done.filter((r) => typeof r.recoverySeconds === 'number').length;
  const supp = Object.keys(s.supplemental[id] ?? {}).length;
  const att = attendanceOf(s, id);
  return [
    ['Volume execution', `${done.length} of ${effectiveEfforts(s, id).length} efforts recorded completed`],
    [
      'Intensity execution',
      times.length
        ? `${formatSeconds(Math.min(...times))}–${formatSeconds(Math.max(...times))} recorded`
        : 'No times recorded',
    ],
    ['Recovery execution', rec ? `${rec} recoveries recorded` : 'Not recorded'],
    [
      'Perceived exertion',
      rpes.length
        ? `RPE ${Math.min(...rpes)}–${Math.max(...rpes)} (${rpes.length} reported)`
        : 'Not reported',
    ],
    [
      'Repetition consistency',
      times.length > 1
        ? `${Math.round((Math.max(...times) - Math.min(...times)) * 10) / 10} s range`
        : 'Needs two or more times',
    ],
    ['Supplemental execution', supp ? `${supp} components recorded` : 'Not recorded'],
    ['Participation', att === 'unrecorded' ? 'Not recorded' : att[0].toUpperCase() + att.slice(1)],
    ['Longitudinal response', 'Not loaded · XC Intelligence platform'],
  ] as const;
}

export function TrainingResponse() {
  const i = useIntelligence();
  const [open, setOpen] = useState<string | null>(i.finding);
  if (i.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!i.ready) return INTEL_LOADING;
  const roster = repository.list();
  const id = roster.some((a) => a.id === i.athlete) ? i.athlete! : (i.findings[0]?.athleteId ?? roster[0].id);
  const a = repository.get(id)!;
  const mine = i.findings.filter((f) => f.athleteId === id);
  const sessions = i.sessions.filter(
    (s) => s.roster.some((r) => r.athleteId === id) && ATTENDING.has(attendanceOf(s, id)),
  );
  const q = `?athlete=${id}${i.finding && mine.some((f) => f.id === i.finding) ? `&finding=${i.finding}` : ''}`;
  return (
    <div className="comp-page intel">
      <IntelligenceTabs current="response" athlete={id} />
      <PlaceholderNote />
      <div className="comp-controls">
        <label className="field inline">
          <span>Athlete</span>
          <select value={id} onChange={(e) => i.select({ athlete: e.target.value, finding: null })}>
            {roster.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.group}
              </option>
            ))}
          </select>
        </label>
        <Link className="primary link-primary" href={`/intelligence/decisions/${q}&new=1`}>
          Prepare coaching decision
        </Link>
      </div>
      <div className="comp-grid wide-left">
        <div className="lineup-side">
          <Panel title={`Training response — ${a.name}`} icon={<Activity size={18} />} detail={a.group}>
            {sessions.length === 0 ? (
              <p className="muted-note">
                No Live Practice records for {a.name} on this device. Record a practice in{' '}
                <Link href="/practice/live/">Live Practice</Link> to compare original, effective and actual
                training.
              </p>
            ) : (
              sessions.slice(0, 3).map((s) => {
                const c = athleteCompletion(s, id);
                const o = effortTotals(originalEfforts(s));
                const e = effortTotals(effectiveEfforts(s, id));
                const adjusted = executionOf(s, id).adjustments.length > 0;
                return (
                  <section key={s.id} className="response-session">
                    <h4 className="practice-subhead">
                      {s.practice.title} · {s.date} · {s.status === 'closed' ? 'completed' : 'in progress'}
                    </h4>
                    <div className="oea">
                      <div>
                        <small>Original</small>
                        <b>{c.originalCount} efforts</b>
                        <span>{meters(o.meters)} · initial authorized</span>
                      </div>
                      <div>
                        <small>Effective</small>
                        <b>{c.effectiveCount} efforts</b>
                        <span>
                          {meters(e.meters)} · {adjusted ? 'adjusted live' : 'unchanged'}
                        </span>
                      </div>
                      <div>
                        <small>Actual</small>
                        <b>{c.completed} completed</b>
                        <span>
                          {c.notCompleted} not completed · {c.missing} missing
                        </span>
                      </div>
                    </div>
                    <dl className="lineup-counts">
                      <div>
                        <dt>Original completion</dt>
                        <dd>{pct(c.original)}</dd>
                      </div>
                      <div>
                        <dt>Effective completion</dt>
                        <dd>{pct(c.effective)}</dd>
                      </div>
                    </dl>
                    <table className="prescriptions">
                      <thead>
                        <tr>
                          <th scope="col">Dimension</th>
                          <th scope="col">Recorded</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dimensions(s, id).map(([d, v]) => (
                          <tr key={d}>
                            <th scope="row">{d}</th>
                            <td>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                );
              })
            )}
            <small className="panel-detail">
              Each dimension keeps its own meaning; they are not combined into a readiness or fitness score.
              Missing records are never counted as missed training.
            </small>
          </Panel>
        </div>
        <Panel title="Findings" detail={`${mine.length} for ${a.name}`}>
          {mine.length ? (
            <ul className="findings">
              {mine.map((f) => (
                <FindingCard
                  key={f.id}
                  f={f}
                  open={open === f.id}
                  onToggle={() => setOpen(open === f.id ? null : f.id)}
                  actions={false}
                />
              ))}
            </ul>
          ) : (
            <p className="muted-note">No findings for {a.name} under the current review rules.</p>
          )}
          <Link className="text-action" href={`/intelligence/outcomes/?athlete=${id}`}>
            Decision history <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </Panel>
      </div>
    </div>
  );
}
