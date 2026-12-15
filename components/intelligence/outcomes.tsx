'use client';
// 011-I Decision Outcomes (UX-007.12–.13, UX-008-D §11): what happened after an authorized decision,
// kept as observation → decision → intervention → outcome, with an explicit attribution certainty.
import { useState } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import {
  ATTRIBUTION_LABEL,
  DISPOSITIONS,
  outcomeId,
  validateOutcome,
  type Attribution,
  type DecisionOutcome,
} from '../../lib/intelligence/decisions';
import { createDraft, editDraft, type PlanVersion } from '../../lib/planning/lifecycle';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { MessageBanner, RulesPanel, STORE_BLOCKED, StateChip, now, type Message } from '../planning/records';
import { INTEL_LOADING, IntelligenceTabs, PlaceholderNote, useIntelligence } from './shared';

const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const LOCKED = new Set(['authorized', 'scheduled', 'published']);

export function DecisionOutcomes() {
  const i = useIntelligence();
  const [actorId] = useState(SAMPLE_COACHES[0].id);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const [edit, setEdit] = useState<DecisionOutcome | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  if (i.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!i.ready) return INTEL_LOADING;
  const authorized = i.decisions.filter(
    (d) => LOCKED.has(d.state) && (!i.athlete || d.content.athleteIds.includes(i.athlete)),
  );
  const outcomeOf = (d: PlanVersion<'decision'>) =>
    i.outcomes.find((o) => o.content.decisionId === d.recordId) ?? null;
  const decidedAt = (d: PlanVersion<'decision'>) => d.history.find((h) => h.to === 'authorized');

  const save = async (o: DecisionOutcome) => {
    try {
      const cur = i.outcomes.find((x) => x.content.decisionId === o.decisionId) ?? null;
      const v = cur
        ? editDraft(cur, o, actor, now())
        : createDraft(outcomeId(o.decisionId), o, actor, now(), 'outcome');
      await i.repo.current!.save(v);
      await i.reload();
      setEdit(null);
      setMessage({ tone: 'ok', text: 'Outcome review saved.' });
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message });
    }
  };

  return (
    <div className="comp-page intel">
      <IntelligenceTabs current="outcomes" athlete={i.athlete} />
      <PlaceholderNote />
      <div className="comp-controls">
        <label className="field inline">
          <span>Athlete</span>
          <select value={i.athlete ?? ''} onChange={(e) => i.select({ athlete: e.target.value || null })}>
            <option value="">All athletes</option>
            {repository.list().map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MessageBanner message={message} />
      <Panel
        title="Coaching intervention history"
        icon={<History size={18} />}
        detail={`${authorized.length} authorized decisions`}
      >
        {authorized.length === 0 ? (
          <p className="muted-note">
            No authorized decisions{i.athlete ? ' for this athlete' : ''} yet. Decisions are authorized in the{' '}
            <Link href="/intelligence/decisions/">Decision Center</Link>.
          </p>
        ) : (
          <ul className="outcome-list">
            {authorized.map((d) => {
              const o = outcomeOf(d);
              const at = decidedAt(d);
              const editing = edit?.decisionId === d.recordId ? edit : null;
              return (
                <li key={d.recordId}>
                  <ol className="intervention">
                    <li>
                      <small>Observation</small>
                      <b>{d.content.source.title}</b>
                      <span>
                        {d.content.evidence.map((e) => `${e.label}: ${e.value}`).join(' · ') ||
                          'Coach observation'}
                      </span>
                    </li>
                    <li>
                      <small>Coaching decision</small>
                      <b>{DISPOSITIONS.find((x) => x.id === d.content.disposition)?.label}</b>
                      <span>
                        {d.content.rationale}{' '}
                        {at && `· authorized by ${coach(at.by)} ${longDate(at.at.slice(0, 10))}`}{' '}
                        <StateChip state={d.state} />
                      </span>
                    </li>
                    <li>
                      <small>Intervention executed</small>
                      <span>{o?.content.executed || 'Not recorded'}</span>
                    </li>
                    <li>
                      <small>Outcome review</small>
                      {o ? (
                        <span>
                          {o.content.observed}{' '}
                          <b className="attribution">{ATTRIBUTION_LABEL[o.content.attribution]}</b>
                          <small> · reviewed {longDate(o.content.reviewedOn)}</small>
                        </span>
                      ) : (
                        <span>Pending · checkpoint: {d.content.reviewCheckpoint || 'not set'}</span>
                      )}
                    </li>
                  </ol>
                  {!editing ? (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        setEdit(
                          o?.content ?? {
                            decisionId: d.recordId,
                            decisionVersion: d.version,
                            executed: '',
                            observed: '',
                            attribution: 'uncertain',
                            reviewedOn: SNAPSHOT_DATE,
                          },
                        )
                      }
                    >
                      {o ? 'Edit outcome review' : 'Record outcome review'}
                    </button>
                  ) : (
                    <div className="outcome-form">
                      <label className="field">
                        <span>Intervention executed</span>
                        <input
                          value={editing.executed}
                          onChange={(e) => setEdit({ ...editing, executed: e.target.value })}
                          placeholder="e.g. Five repetitions with 120 s recovery"
                        />
                      </label>
                      <label className="field">
                        <span>What was observed afterwards</span>
                        <textarea
                          rows={2}
                          value={editing.observed}
                          onChange={(e) => setEdit({ ...editing, observed: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>Attribution</span>
                        <select
                          value={editing.attribution}
                          onChange={(e) =>
                            setEdit({ ...editing, attribution: e.target.value as Attribution })
                          }
                        >
                          {(Object.keys(ATTRIBUTION_LABEL) as Attribution[]).map((a) => (
                            <option key={a} value={a}>
                              {ATTRIBUTION_LABEL[a]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <RulesPanel issues={validateOutcome(editing)} title="Outcome rules" />
                      <div className="timer-secondary">
                        <button
                          type="button"
                          className="primary"
                          disabled={validateOutcome(editing).some((x) => x.level === 'error')}
                          onClick={() => void save(editing)}
                        >
                          Save outcome review
                        </button>
                        <button type="button" className="secondary" onClick={() => setEdit(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <small className="panel-detail">
          Improved execution after a decision does not establish a causal training adaptation. Attribution
          starts as uncertain.
        </small>
      </Panel>
    </div>
  );
}
