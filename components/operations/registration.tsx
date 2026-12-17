'use client';
// 011-O.2 Registration & Compliance (EOS-TA-002): team compliance matrix, athlete profile with independent
// requirement states and authorization domains, the review queue, exceptions and the requirement library
// with its applicability explorer. Fictional records only; no documents are held.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, ClipboardCheck, FileSearch, Grid3x3, ShieldQuestion, UserRound } from 'lucide-react';
import { repository } from '../../lib/repository';
import { participation, participationNote, type ClearanceBook } from '../../lib/operations/clearance';
import { RecordError } from '../../lib/operations/errors';
import {
  CONTEXT_LABEL,
  FAMILY_LABEL,
  OB_LABEL,
  PROGRESS_STATES,
  applicable,
  athleteSummary,
  decideException,
  dispose,
  domains,
  effective,
  exceptionQueue,
  obligationsFor,
  recordProgress,
  requestException,
  reviewQueue,
  startReview,
  type AthleteContext,
  type Disposition,
  type ObState,
  type Obligation,
  type RegistrationBook,
} from '../../lib/operations/registration';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'matrix' | 'athlete' | 'review' | 'exceptions' | 'requirements';
const TABS: [Tab, string, typeof Grid3x3][] = [
  ['matrix', 'Team compliance', Grid3x3],
  ['athlete', 'Athlete profile', UserRound],
  ['review', 'Review queue', FileSearch],
  ['exceptions', 'Exceptions', ShieldQuestion],
  ['requirements', 'Requirements', BookOpen],
];
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const TODAY = SNAPSHOT_DATE;
const tone = (s: ObState) =>
  s === 'verified' || s === 'waived'
    ? 'ok'
    : s === 'notApplicable'
      ? 'na'
      : s === 'submitted' || s === 'underReview'
        ? 'review'
        : 'open';
type Act = (f: (b: RegistrationBook) => RegistrationBook, ok: string) => Promise<boolean>;

export function RegistrationCompliance() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<RegistrationBook | null>(null);
  const [clearance, setClearance] = useState<ClearanceBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'matrix') as Tab;
  const roster = repository.list();
  const athleteId = params.get('athlete') ?? roster[0].id;

  const reload = useCallback(async () => {
    setBook(await repo.registration());
    setClearance(await repo.clearance());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) q.set(k, v);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  if (!book || !clearance)
    return (
      <OperationsLayout current="registration">
        <p>Loading registration records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveRegistration(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const name = (id: string) => roster.find((a) => a.id === id)?.name ?? id;
  const req = (id: string) => book.requirements.find((r) => r.id === id)!;
  const queue = reviewQueue(book);
  const excs = exceptionQueue(book);

  return (
    <OperationsLayout current="registration">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Registration workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => go({ tab: t })}
              >
                <Icon size={16} aria-hidden="true" /> {label}
                {t === 'review' && queue.length ? ` (${queue.length})` : ''}
                {t === 'exceptions' && excs.length ? ` (${excs.length})` : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">
            {book.season} · registration deadline {book.deadline}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'matrix' && <Matrix book={book} open={(id) => go({ tab: 'athlete', athlete: id })} />}
        {tab === 'athlete' && (
          <Profile
            book={book}
            clearance={clearance}
            athleteId={athleteId}
            select={(id) => go({ athlete: id })}
            act={act}
            role={actor.role}
            stamp={stamp}
          />
        )}
        {tab === 'review' && (
          <Panel
            title="Document review queue"
            icon={<FileSearch size={18} />}
            detail={`${queue.length} awaiting review`}
          >
            {queue.length === 0 ? (
              <p className="rule-ok">Nothing awaiting review.</p>
            ) : (
              <ul className="obs-log">
                {queue.map((o) => (
                  <ReviewRow
                    key={`${o.athleteId}|${o.requirementId}`}
                    o={o}
                    title={`${req(o.requirementId).name} — ${name(o.athleteId)}`}
                    authority={req(o.requirementId).authority}
                    act={act}
                    role={actor.role}
                    stamp={stamp}
                  />
                ))}
              </ul>
            )}
            <small className="panel-detail">
              No document is attached in this review build. Medical documents never come through this queue;
              they belong to Physicals &amp; Clearance. Bulk verification is not offered: each record is
              reviewed on its own.
            </small>
          </Panel>
        )}
        {tab === 'exceptions' && (
          <Panel
            title="Exception requests"
            icon={<ShieldQuestion size={18} />}
            detail={`${excs.length} awaiting a decision`}
          >
            {excs.length === 0 ? (
              <p className="rule-ok">No exception requests awaiting a decision.</p>
            ) : (
              <ul className="obs-log">
                {excs.map((o) => (
                  <ExceptionRow
                    key={`${o.athleteId}|${o.requirementId}`}
                    o={o}
                    title={`${req(o.requirementId).name} — ${name(o.athleteId)}`}
                    act={act}
                    role={actor.role}
                    stamp={stamp}
                  />
                ))}
              </ul>
            )}
            <small className="panel-detail">
              An approved exception waives the obligation; the requirement and its history stay. Missing
              information is never an exemption.
            </small>
          </Panel>
        )}
        {tab === 'requirements' && <Requirements book={book} />}
        <small className="review-only">
          Fictional registration records kept on this device. EOS records evidence states; it does not
          determine eligibility.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Cell({ s }: { s: ObState | null }) {
  if (!s) return <span className="ob-cell ob-na">—</span>;
  return <span className={`ob-cell ob-${tone(s)}`}>{OB_LABEL[s]}</span>;
}

function Matrix({ book, open }: { book: RegistrationBook; open: (id: string) => void }) {
  const roster = repository.list();
  const [filter, setFilter] = useState<'all' | 'outstanding' | 'review'>('outstanding');
  const reqs = book.requirements.filter(
    (r) => r.status === 'published' && r.applicability.when !== 'teamTrip',
  );
  const rows = roster.filter((a) => {
    const s = athleteSummary(book, a.id, TODAY);
    return filter === 'all' || (filter === 'review' ? s.review > 0 : s.outstanding > 0);
  });
  const total = roster.reduce(
    (n, a) => {
      const s = athleteSummary(book, a.id, TODAY);
      return { verified: n.verified + s.verified + s.waived, applicable: n.applicable + s.applicable };
    },
    { verified: 0, applicable: 0 },
  );
  return (
    <Panel
      title="Team compliance matrix"
      icon={<Grid3x3 size={18} />}
      detail={`${total.verified}/${total.applicable} obligations verified or waived`}
    >
      <div className="chip-row" role="group" aria-label="Matrix filter">
        {(
          [
            ['outstanding', 'Athletes with outstanding requirements'],
            ['review', 'Awaiting review'],
            ['all', 'All athletes'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Team compliance matrix">
        <table className="prescriptions compliance-matrix">
          <thead>
            <tr>
              <th scope="col">Athlete</th>
              {reqs.map((r) => (
                <th key={r.id} scope="col" title={r.name}>
                  {r.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const obs = obligationsFor(book, a.id);
              return (
                <tr key={a.id}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => open(a.id)}>
                      {a.name}
                    </button>
                    <small>
                      {a.group} · {CONTEXT_LABEL[book.contexts[a.id]]}
                    </small>
                  </th>
                  {reqs.map((r) => {
                    const o = obs.find((x) => x.requirementId === r.id);
                    return (
                      <td key={r.id}>
                        <Cell s={o ? effective(o, TODAY) : null} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        {rows.length} athletes shown. Each cell is one obligation’s own state; there is no overall compliance
        label. “—” means the requirement does not apply to that athlete’s context.
      </small>
    </Panel>
  );
}

function Profile({
  book,
  clearance,
  athleteId,
  select,
  act,
  role,
  stamp,
}: {
  book: RegistrationBook;
  clearance: ClearanceBook;
  athleteId: string;
  select: (id: string) => void;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const roster = repository.list();
  const a = roster.find((x) => x.id === athleteId) ?? roster[0];
  const obs = obligationsFor(book, a.id);
  const sum = athleteSummary(book, a.id, TODAY);
  const cl = clearance.records.find((c) => c.athleteId === a.id);
  const p = participation(cl, 'practice', TODAY);
  const doms = domains(book, a.id, TODAY, {
    state: p === 'clear' ? 'verified' : 'unresolved',
    detail: `Practice: ${participationNote(cl, 'practice', TODAY)} (Physicals & Clearance)`,
  });
  const [reason, setReason] = useState<Record<string, string>>({});
  return (
    <div className="comp-grid wide-left">
      <Panel
        title={a.name}
        icon={<UserRound size={18} />}
        detail={`${a.group} · ${CONTEXT_LABEL[book.contexts[a.id]]}`}
      >
        <label className="field">
          <span>Athlete</span>
          <select value={a.id} onChange={(e) => select(e.target.value)}>
            {roster.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <dl className="lineup-counts">
          <div>
            <dt>Verified</dt>
            <dd>
              {sum.verified}/{sum.applicable}
            </dd>
          </div>
          <div>
            <dt>Waived</dt>
            <dd>{sum.waived}</dd>
          </div>
          <div>
            <dt>Awaiting review</dt>
            <dd>{sum.review}</dd>
          </div>
        </dl>
        <ul className="obs-log ob-list">
          {obs.map((o) => {
            const r = book.requirements.find((x) => x.id === o.requirementId)!;
            const s = effective(o, TODAY);
            const k = o.requirementId;
            return (
              <li key={k}>
                <span className="ob-head">
                  <b>{r.name}</b>
                  <Cell s={s} />
                </span>
                <small>
                  {FAMILY_LABEL[r.family]} · verified by {r.authority}
                  {o.validUntil ? ` · valid until ${o.validUntil}` : ''} · consequence: {r.consequence}
                </small>
                {!['verified', 'waived', 'expired'].includes(s) && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>{r.name} progress</span>
                      <select
                        value={PROGRESS_STATES.includes(o.state) ? o.state : ''}
                        onChange={(e) =>
                          act(
                            (b) => recordProgress(b, a.id, k, e.target.value as ObState, stamp()),
                            `${r.name}: ${OB_LABEL[e.target.value as ObState]}.`,
                          )
                        }
                      >
                        {!PROGRESS_STATES.includes(o.state) && <option value="">{OB_LABEL[o.state]}</option>}
                        {PROGRESS_STATES.map((x) => (
                          <option key={x} value={x}>
                            {OB_LABEL[x]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </span>
                )}
                {!o.exception || o.exception.decision ? (
                  s !== 'verified' &&
                  s !== 'waived' && (
                    <span className="exception-entry">
                      <label className="field">
                        <span>{r.name} exception reason</span>
                        <input
                          value={reason[k] ?? ''}
                          onChange={(e) => setReason({ ...reason, [k]: e.target.value })}
                        />
                      </label>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          act(
                            (b) => requestException(b, a.id, k, reason[k] ?? '', stamp()),
                            'Exception requested.',
                          )
                        }
                      >
                        Request exception
                      </button>
                    </span>
                  )
                ) : (
                  <small>Exception requested: {o.exception.reason}</small>
                )}
                {o.exception?.decision && (
                  <small>
                    Exception {o.exception.decision.approved ? 'approved' : 'declined'} by{' '}
                    {coach(o.exception.decision.by)}: {o.exception.decision.note}
                  </small>
                )}
              </li>
            );
          })}
        </ul>
        <small className="panel-detail">
          Medical clearance, financial status and official participation determinations are kept separately.
          {role !== 'head' ? ' Verification is recorded by the head coach in this review build.' : ''}
        </small>
      </Panel>
      <Panel
        title="Authorization domains"
        icon={<ClipboardCheck size={18} />}
        detail="Each judged on its own"
      >
        <ul className="supp-rows">
          {doms.map((d) => (
            <li key={d.id}>
              <span>
                <b>{d.label}</b>
                <small>{d.detail}</small>
              </span>
              <span
                className={`ob-cell ${d.state === 'verified' ? 'ob-ok' : d.state === 'notConnected' ? 'ob-na' : 'ob-open'}`}
              >
                {d.state === 'verified'
                  ? 'Verified'
                  : d.state === 'notConnected'
                    ? 'Not held in EOS'
                    : 'Unresolved'}
              </span>
            </li>
          ))}
        </ul>
        <p className="avail-banner no" role="status">
          {doms.some((d) => d.state === 'unresolved')
            ? 'Participation evidence remains unresolved. Obtain the missing evidence before the applicable participation determination.'
            : 'Recorded evidence is complete for the domains EOS holds. The participation determination stays with the applicable authority.'}
        </p>
        <small className="panel-detail">
          This review does not determine eligibility or medical clearance.
        </small>
      </Panel>
    </div>
  );
}

function ReviewRow({
  o,
  title,
  authority,
  act,
  role,
  stamp,
}: {
  o: Obligation;
  title: string;
  authority: string;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [note, setNote] = useState('');
  const k = o.requirementId;
  const d = (x: Disposition, ok: string) =>
    act((b) => dispose(b, o.athleteId, k, x, note, role, stamp(), TODAY), ok);
  return (
    <li>
      <b>{title}</b>
      <span>
        {OB_LABEL[o.state]} · verification authority: {authority}
        {o.reviewer ? ` · reviewer ${coach(o.reviewer)}` : ''}
      </span>
      <span className="exception-entry">
        <label className="field">
          <span>{title} review note</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {o.state === 'submitted' && (
          <button
            type="button"
            className="secondary"
            onClick={() => act((b) => startReview(b, o.athleteId, k, stamp()), 'Review started.')}
          >
            Start review
          </button>
        )}
        <button
          type="button"
          className="primary"
          disabled={role !== 'head'}
          onClick={() => d('verify', 'Verified complete.')}
        >
          Verify
        </button>
        <button
          type="button"
          className="secondary"
          disabled={role !== 'head'}
          onClick={() => d('return', 'Returned for correction.')}
        >
          Return for correction
        </button>
        <button
          type="button"
          className="secondary"
          disabled={role !== 'head'}
          onClick={() => d('conflict', 'Marked conflicting.')}
        >
          Mark conflicting
        </button>
      </span>
    </li>
  );
}

function ExceptionRow({
  o,
  title,
  act,
  role,
  stamp,
}: {
  o: Obligation;
  title: string;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [note, setNote] = useState('');
  const k = o.requirementId;
  return (
    <li>
      <b>{title}</b>
      <span>
        Requested by {coach(o.exception!.by)}: {o.exception!.reason} · state stays {OB_LABEL[o.state]}
      </span>
      <span className="exception-entry">
        <label className="field">
          <span>{title} decision basis</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button
          type="button"
          className="primary"
          disabled={role !== 'head'}
          onClick={() =>
            act(
              (b) => decideException(b, o.athleteId, k, true, note, role, stamp()),
              'Exception approved; obligation waived.',
            )
          }
        >
          Approve (waive)
        </button>
        <button
          type="button"
          className="secondary"
          disabled={role !== 'head'}
          onClick={() =>
            act((b) => decideException(b, o.athleteId, k, false, note, role, stamp()), 'Exception declined.')
          }
        >
          Decline
        </button>
      </span>
    </li>
  );
}

function Requirements({ book }: { book: RegistrationBook }) {
  const [ctx, setCtx] = useState<AthleteContext>('new');
  const [trip, setTrip] = useState(false);
  const list = applicable(book, ctx, trip);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Requirement library"
        icon={<BookOpen size={18} />}
        detail={`${book.requirements.length} requirements`}
      >
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Requirement library">
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Requirement</th>
                <th scope="col">Family</th>
                <th scope="col">Verified by</th>
                <th scope="col">Validity</th>
                <th scope="col">Consequence</th>
              </tr>
            </thead>
            <tbody>
              {book.requirements.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    {r.name}
                    <small>
                      {r.id} · v{r.version} · {r.source}
                    </small>
                  </th>
                  <td>{FAMILY_LABEL[r.family]}</td>
                  <td>{r.authority}</td>
                  <td>{r.validMonths === null ? 'Season' : `${r.validMonths} months`}</td>
                  <td>{r.consequence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          Fictional, configurable requirements, not official school, association or legal requirements. A team
          policy or financial item never becomes an eligibility restriction unless an authorized policy says
          so.
        </small>
      </Panel>
      <Panel title="Applicability explorer">
        <div className="chip-row" role="group" aria-label="Athlete context">
          {(Object.keys(CONTEXT_LABEL) as AthleteContext[]).map((c) => (
            <button key={c} type="button" aria-pressed={ctx === c} onClick={() => setCtx(c)}>
              {CONTEXT_LABEL[c]}
            </button>
          ))}
        </div>
        <label className="ack">
          <input type="checkbox" checked={trip} onChange={(e) => setTrip(e.target.checked)} />
          <span>Registering for a team trip</span>
        </label>
        <ul className="supp-rows">
          {book.requirements.map((r) => (
            <li key={r.id}>
              <span>{r.name}</span>
              <span className={`ob-cell ${list.includes(r) ? 'ob-ok' : 'ob-na'}`}>
                {list.includes(r) ? 'Applicable' : 'Not applicable'}
              </span>
            </li>
          ))}
        </ul>
        <p className="calc-result" role="status">
          {list.length} applicable requirements
        </p>
        <small className="panel-detail">
          Guardian authorization applies under the program’s guardian policy. Age or transfer status alone
          never produces an eligibility determination.
        </small>
      </Panel>
    </div>
  );
}
