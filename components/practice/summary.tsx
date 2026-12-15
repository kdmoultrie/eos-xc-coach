'use client';
// 009.3 post-practice reconciliation and closeout (UX-006.13). Shows what was recorded in each training
// domain for attending athletes and what is still missing; closing keeps missing records for follow-up
// and never turns them into completed training.
import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { repository } from '../../lib/repository';
import { closeSession, reconcile, type PracticeSession } from '../../lib/execution/session';
import type { Actor } from '../../lib/planning/lifecycle';
import { Panel } from '../design';

const name = (id: string) => repository.get(id)?.name ?? id;
const LABEL = {
  running: 'Running records',
  plyometrics: 'Plyometric records',
  strength: 'Strength records',
  recovery: 'Recovery records',
} as const;

export function PracticeSummary({
  session,
  actor,
  commit,
}: {
  session: PracticeSession;
  actor: Actor;
  commit: (s: PracticeSession, ok: string) => Promise<void>;
}) {
  const r = reconcile(session);
  const [confirm, setConfirm] = useState(false);
  const domains = (['running', 'plyometrics', 'strength', 'recovery'] as const).filter(
    (d) => r.domains[d].expected > 0,
  );
  return (
    <Panel
      title="Post-practice summary"
      icon={<ClipboardCheck size={18} />}
      detail={session.practice.title}
      className="practice-summary"
    >
      <dl className="live-counts small summary-counts">
        <div>
          <dt>Scheduled athletes</dt>
          <dd>{r.scheduled}</dd>
        </div>
        <div>
          <dt>Present</dt>
          <dd>{r.attending}</dd>
        </div>
        <div>
          <dt>Execution reconciled</dt>
          <dd>{r.reconciled}</dd>
        </div>
        <div>
          <dt>Pending reconciliation</dt>
          <dd>{r.pending}</dd>
        </div>
      </dl>
      <h4 className="practice-subhead">Execution reconciliation</h4>
      <ul className="recon-list">
        {domains.map((d) => {
          const v = r.domains[d];
          return (
            <li key={d}>
              <span>{LABEL[d]}</span>
              <span className="recon-bar" role="img" aria-label={`${v.recorded} of ${v.expected}`}>
                <span style={{ width: `${v.expected ? (v.recorded / v.expected) * 100 : 0}%` }} />
              </span>
              <b>
                {v.recorded}/{v.expected}
              </b>
            </li>
          );
        })}
      </ul>
      {r.unrecordedAttendance > 0 && (
        <p className="timer-warn">
          {r.unrecordedAttendance} {r.unrecordedAttendance === 1 ? 'athlete has' : 'athletes have'} no
          attendance recorded.
        </p>
      )}
      <h4 className="practice-subhead">Outstanding actions</h4>
      {domains.every((d) => r.domains[d].missing.length === 0) ? (
        <p className="rule-ok">Every attending athlete has a record in every component.</p>
      ) : (
        <ul className="issues">
          {domains
            .filter((d) => r.domains[d].missing.length)
            .map((d) => (
              <li key={d} className="warning">
                Missing {LABEL[d].toLowerCase()}: {r.domains[d].missing.length}
                <small>
                  {' '}
                  ({r.domains[d].missing.slice(0, 4).map(name).join(', ')}
                  {r.domains[d].missing.length > 4 ? ', …' : ''})
                </small>
              </li>
            ))}
        </ul>
      )}
      {r.modifiedAthletes > 0 && (
        <p className="muted-note">
          {r.modifiedAthletes} {r.modifiedAthletes === 1 ? 'athlete' : 'athletes'} trained under a live
          adjustment.
        </p>
      )}
      {session.status === 'closed' ? (
        <div className="closed-note">
          <b>Practice completed</b>
          <span>
            Carried forward for follow-up:{' '}
            {session.carriedForward.length ? session.carriedForward.join('; ') : 'nothing'}
          </span>
        </div>
      ) : !confirm ? (
        <button type="button" className="primary big" onClick={() => setConfirm(true)}>
          Review and complete practice
        </button>
      ) : (
        <div className="adjust-confirm">
          <p>
            Complete practice with {r.pending} athletes pending? Missing records stay missing and are carried
            forward; the session then takes no more entries.
          </p>
          <button
            type="button"
            className="primary big"
            onClick={() =>
              commit(
                closeSession(session, actor, new Date().toISOString()),
                'Practice completed. Missing records carried forward.',
              )
            }
          >
            Complete practice
          </button>
          <button type="button" className="secondary" onClick={() => setConfirm(false)}>
            Back
          </button>
        </div>
      )}
      <small className="panel-detail">
        Counts include only athletes marked present, late or modified. Missing records are never counted as
        completed.
      </small>
    </Panel>
  );
}
