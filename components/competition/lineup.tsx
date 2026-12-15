'use client';
// 011-C.1 Lineup Builder (UX-008.04, UX-008-A §3). The coach proposes varsity and JV entries for one
// competition and division while reading each athlete's evidence (races, trend, training execution).
// Nothing is entered by default; the coach decides. A lineup is a planning record: saved as a draft,
// validated against its rules, reviewed and authorized (review-only roles until release 012).
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Users } from 'lucide-react';
import { formatSeconds } from '../../lib/execution/timer';
import {
  DIVISIONS,
  DIVISION_LABEL,
  ENTRY_LABEL,
  divisionOf,
  entryOf,
  lineupCounts,
  lineupId,
  newLineup,
  selectionEvidence,
  setEntry,
  validateLineup,
  type EntryStatus,
  type Lineup,
} from '../../lib/competition/competition';
import { LifecycleError, createDraft, editDraft, type PlanVersion } from '../../lib/planning/lifecycle';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import {
  LifecycleActions,
  MessageBanner,
  RulesPanel,
  STORE_BLOCKED,
  StateChip,
  VersionHistory,
  now,
  type Message,
} from '../planning/records';
import { CompetitionTabs, STORE_LOADING, useCompetition } from './shared';

type Sort = 'best' | 'group' | 'name';
const STATUSES: EntryStatus[] = ['varsity', 'jv', 'notEntered'];
const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .join('');
const time = (s: number | null) => (s === null ? '—' : formatSeconds(s));
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

export function LineupBuilder() {
  const c = useCompetition();
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [draft, setDraft] = useState<Lineup | null>(null);
  const [versions, setVersions] = useState<readonly PlanVersion<'lineup'>[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('best');
  const [message, setMessage] = useState<Message | null>(null);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const { meet, division } = c;
  const id = meet ? lineupId(meet.id, division) : null;
  const current = versions.at(-1) ?? null;

  // Load this competition and division's versions whenever the selection changes.
  useEffect(() => {
    if (!id || !c.repo.current || c.state !== 'ready') return;
    let live = true;
    void c.repo.current.versions<'lineup'>(id).then((vs) => {
      if (!live) return;
      setVersions(vs);
      setDraft(vs.at(-1)?.content ?? (meet ? newLineup(meet, division) : null));
      setSelected(null);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, c.state]);

  const roster = useMemo(() => repository.list().filter((a) => divisionOf(a.group) === division), [division]);
  const sorted = useMemo(() => {
    const ev = new Map(roster.map((a) => [a.id, selectionEvidence(a)]));
    return [...roster].sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'group'
          ? b.group.localeCompare(a.group) || a.name.localeCompare(b.name)
          : (ev.get(a.id)!.best ?? Infinity) - (ev.get(b.id)!.best ?? Infinity),
    );
  }, [roster, sort]);

  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !draft) return STORE_LOADING;
  if (!meet) return <p className="muted-note">No dated competitions are in the season plan.</p>;

  const editable = !current || current.state === 'draft';
  const unsaved = !current || JSON.stringify(current.content) !== JSON.stringify(draft);
  const counts = lineupCounts(draft, roster);
  const issues = validateLineup(draft, repository.list());
  const focus = roster.find((a) => a.id === selected) ?? sorted[0];
  const ev = selectionEvidence(focus);

  const run = async (step: () => PlanVersion<'lineup'> | Promise<PlanVersion<'lineup'>>, ok: string) => {
    try {
      const v = await step();
      await c.repo.current!.save(v);
      const vs = await c.repo.current!.versions<'lineup'>(v.recordId);
      setVersions(vs);
      setDraft(vs.at(-1)!.content);
      await c.reload();
      setMessage({ tone: 'ok', text: ok });
    } catch (e) {
      if (e instanceof LifecycleError) setMessage({ tone: 'error', text: e.message, issues: e.issues });
      else setMessage({ tone: 'error', text: (e as Error).message });
    }
  };
  const saveDraft = () =>
    run(
      () =>
        current ? editDraft(current, draft, actor, now()) : createDraft(id!, draft, actor, now(), 'lineup'),
      'Lineup draft saved. Nothing is submitted to the meet.',
    );
  const set = (athleteId: string, s: EntryStatus) => {
    setDraft(setEntry(draft, athleteId, s));
    setSelected(athleteId);
    setMessage(null);
  };

  return (
    <div className="comp-page">
      <CompetitionTabs current="lineup" meet={meet.id} division={division} />
      <div className="comp-controls">
        <label className="field inline">
          <span>Competition</span>
          <select value={meet.id} onChange={(e) => c.select({ meet: e.target.value })}>
            {c.meets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {longDate(m.date!)}
              </option>
            ))}
          </select>
        </label>
        <div className="chip-row" role="group" aria-label="Division">
          {DIVISIONS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === division}
              onClick={() => c.select({ division: d })}
            >
              {DIVISION_LABEL[d]}
            </button>
          ))}
        </div>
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

      <section className="lineup-head" aria-label="Lineup summary">
        <div>
          <small>{meet.name} · Proposed lineup</small>
          <h3 className="live-title">{DIVISION_LABEL[division]}</h3>
          {current ? <StateChip state={current.state} /> : <span className="muted-note">Not saved yet</span>}
        </div>
        <dl className="lineup-counts">
          <div className={counts.varsity > draft.varsityLimit ? 'over' : undefined}>
            <dt>Varsity</dt>
            <dd>
              {counts.varsity}/{draft.varsityLimit}
            </dd>
          </div>
          <div>
            <dt>JV</dt>
            <dd>{counts.jv}</dd>
          </div>
          <div>
            <dt>Not entered</dt>
            <dd>{counts.notEntered}</dd>
          </div>
        </dl>
      </section>

      <div className="comp-grid wide-left">
        <Panel
          title="Athletes"
          icon={<Users size={18} />}
          detail={`${roster.length} in ${DIVISION_LABEL[division]}`}
        >
          <div className="lineup-tools">
            <label className="field inline">
              <span>Sort by</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="best">Best 5K</option>
                <option value="group">Training group</option>
                <option value="name">Name</option>
              </select>
            </label>
            {editable && (
              <label className="field inline">
                <span>Varsity limit</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  inputMode="numeric"
                  value={draft.varsityLimit}
                  onChange={(e) => setDraft({ ...draft, varsityLimit: Number(e.target.value) })}
                />
              </label>
            )}
          </div>
          <ul className="lineup-list">
            {sorted.map((a) => {
              const e = selectionEvidence(a);
              const st = entryOf(draft, a.id);
              return (
                <li key={a.id} className={`${st} ${focus.id === a.id ? 'focused' : ''}`}>
                  <button
                    type="button"
                    className="lineup-athlete"
                    aria-pressed={focus.id === a.id}
                    onClick={() => setSelected(a.id)}
                  >
                    <span className="avatar" aria-hidden="true">
                      {initials(a.name)}
                    </span>
                    <span>
                      <b>{a.name}</b>
                      <small>
                        {a.group.replace(/^(Girls|Boys) /, '')} · best 5K {time(e.best)}
                      </small>
                    </span>
                  </button>
                  {editable ? (
                    <select
                      aria-label={`${a.name} entry`}
                      value={st}
                      onChange={(ev2) => set(a.id, ev2.target.value as EntryStatus)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {ENTRY_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className={`entry-chip ${st}`}>{ENTRY_LABEL[st]}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            Fictional athlete records. The varsity limit is illustrative; actual entry limits, qualification
            and eligibility come from the meet rules.
          </small>
        </Panel>

        <div className="lineup-side">
          <Panel title="Selected athlete" detail={focus.group} className="lineup-athlete-panel">
            <div className="lineup-focus">
              <span className="avatar big" aria-hidden="true">
                {initials(focus.name)}
              </span>
              <div>
                <h3 className="live-title">{focus.name}</h3>
                <Link className="text-action" href={`/athletes/${focus.id}/`}>
                  Athlete profile <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
            <dl className="dosage">
              <div>
                <dt>Best recorded 5K</dt>
                <dd>{time(ev.best)}</dd>
              </div>
              <div>
                <dt>Latest 5K</dt>
                <dd>
                  {time(ev.latest)}
                  {ev.trend !== null && (
                    <small>
                      {' '}
                      (
                      {ev.trend === 0
                        ? 'same as previous'
                        : `${ev.trend < 0 ? '−' : '+'}${Math.abs(ev.trend)} s vs previous`}
                      )
                    </small>
                  )}
                </dd>
              </div>
              <div>
                <dt>Races recorded</dt>
                <dd>{ev.races}</dd>
              </div>
              <div>
                <dt>Sessions completed</dt>
                <dd>{pct(ev.sessions)}</dd>
              </div>
              <div>
                <dt>Pace adherence</dt>
                <dd>{pct(ev.pace)}</dd>
              </div>
              <div>
                <dt>Attendance</dt>
                <dd>{pct(ev.attendance)}</dd>
              </div>
              <div>
                <dt>Proposed division</dt>
                <dd>{ENTRY_LABEL[entryOf(draft, focus.id)]}</dd>
              </div>
              <div>
                <dt>Eligibility</dt>
                <dd>Not verified</dd>
              </div>
            </dl>
            <small className="panel-detail">
              A personal best alone should not decide the lineup. Race projections and course experience
              arrive with Race Intelligence (011-C.2).
            </small>
          </Panel>

          <Panel title="Selection notes" detail="Saved with the lineup">
            <label className="field">
              <span>Coach rationale (optional)</span>
              <textarea
                rows={3}
                value={draft.notes}
                disabled={!editable}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </label>
          </Panel>
          <RulesPanel issues={issues} title="Lineup rules" />
        </div>
      </div>

      <LifecycleActions
        label="Lineup"
        records={{ current, draft, editable, unsaved, actor, run, repo: c.repo }}
        onSaveDraft={saveDraft}
        issues={issues}
        noPublish
      />
      <VersionHistory versions={versions} />
    </div>
  );
}
