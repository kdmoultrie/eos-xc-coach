'use client';
// 011-C.1 Meet Preparation (UX-008.03): one workspace per competition. The checklist records that a
// coach confirmed each item and who did; it does not establish eligibility, submit entries or publish
// communications. Operational work belongs to Team Administration (a later release), so those tasks
// say where the work will be done rather than keep a second copy of it here.
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ClipboardList } from 'lucide-react';
import {
  DIVISIONS,
  DIVISION_LABEL,
  PREP_TASKS,
  lineupCounts,
  meetPrepId,
  newMeetPrep,
  prepProgress,
  toggleTask,
  type PrepTaskDef,
} from '../../lib/competition/competition';
import { createDraft, editDraft } from '../../lib/planning/lifecycle';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { MessageBanner, STORE_BLOCKED, StateChip, now, type Message } from '../planning/records';
import { CompetitionTabs, STORE_LOADING, useCompetition } from './shared';

const WHERE: Record<PrepTaskDef['workspace'], string> = {
  lineup: 'Lineup Builder',
  operations: 'Team Administration (Operations, later release)',
  raceStrategy: 'Race Strategy',
  course: 'Course Intelligence',
};
const HREF: Partial<Record<PrepTaskDef['workspace'], string>> = {
  lineup: '/competition/lineup-builder/',
  raceStrategy: '/competition/race-strategy/',
  course: '/competition/course/',
};
const who = (id?: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id ?? '';

export function MeetPreparation() {
  const c = useCompetition();
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data) return STORE_LOADING;
  const { meet, meets } = c;
  if (!meet) return <p className="muted-note">No dated competitions are in the season plan.</p>;
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const record = c.prepOf(meet.id);
  const content = record?.content ?? null;
  const progress = prepProgress(content);
  const q = `?meet=${meet.id}`;

  const toggle = async (id: string, done: boolean) => {
    if (busy || !c.repo.current) return;
    setBusy(true);
    try {
      const at = now();
      const base = content ?? newMeetPrep(meet);
      const next = toggleTask(base, id, done, actor.id, at);
      const v = record
        ? editDraft(record, next, actor, at)
        : createDraft(meetPrepId(meet.id), next, actor, at, 'meetPrep');
      await c.repo.current.save(v);
      await c.reload();
      const label = PREP_TASKS.find((t) => t.id === id)!.label;
      setMessage({
        tone: 'ok',
        text: `${label}: ${done ? 'marked complete' : 'reopened'} by ${actor.name}.`,
      });
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="comp-page">
      <CompetitionTabs current="meet" meet={meet.id} />
      <div className="comp-controls">
        <label className="field inline">
          <span>Competition</span>
          <select value={meet.id} onChange={(e) => c.select({ meet: e.target.value })}>
            {meets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {longDate(m.date!)}
              </option>
            ))}
          </select>
        </label>
        <label className="field inline">
          <span>Acting as</span>
          <select value={actorId} onChange={(e) => setActorId(e.target.value)}>
            {SAMPLE_COACHES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MessageBanner message={message} />

      <Panel
        title={`Meet preparation — ${meet.name}`}
        icon={<ClipboardList size={18} />}
        detail={`${longDate(meet.date!)} · Priority ${meet.priority}`}
        className="meet-prep"
      >
        <div className="prep-progress">
          <b>{progress.percent}%</b>
          <span>
            {progress.done}/{progress.total} tasks marked complete
          </span>
          <span className="recon-bar" role="img" aria-label={`${progress.done} of ${progress.total} tasks`}>
            <span style={{ width: `${progress.percent}%` }} />
          </span>
        </div>
        <ul className="prep-list">
          {PREP_TASKS.map((t) => {
            const st = content?.tasks[t.id];
            return (
              <li key={t.id} className={st?.done ? 'done' : undefined}>
                <label className="prep-check">
                  <input
                    type="checkbox"
                    checked={!!st?.done}
                    disabled={busy}
                    onChange={(e) => void toggle(t.id, e.target.checked)}
                  />
                  <span>
                    <b>{t.label}</b>
                    <small>{t.detail}</small>
                    {st?.at && (
                      <small className="prep-who">
                        {st.done ? 'Marked complete' : 'Reopened'} by {who(st.by)} ·{' '}
                        {longDate(st.at.slice(0, 10))}
                      </small>
                    )}
                  </span>
                </label>
                {HREF[t.workspace] ? (
                  <Link className="text-action" href={`${HREF[t.workspace]}${q}`}>
                    {WHERE[t.workspace]} <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ) : (
                  <small className="prep-where">Done in {WHERE[t.workspace]}</small>
                )}
              </li>
            );
          })}
        </ul>
        <small className="panel-detail">
          Checking an item records that a coach confirmed it. It does not establish eligibility, submit
          entries or publish communications.
        </small>
      </Panel>

      <Panel title="Entries" detail="From the Lineup Builder">
        <dl className="dosage">
          {DIVISIONS.map((d) => {
            const l = c.lineupOf(meet.id, d);
            const n = lineupCounts(l?.content ?? null, repository.list());
            return (
              <div key={d}>
                <dt>
                  <Link href={`/competition/lineup-builder/${q}&division=${d}`}>{DIVISION_LABEL[d]}</Link>
                </dt>
                <dd>
                  {l ? (
                    <>
                      {n.varsity} varsity · {n.jv} JV · {n.notEntered} not entered{' '}
                      <StateChip state={l.state} />
                    </>
                  ) : (
                    'No lineup yet'
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </Panel>
    </div>
  );
}
