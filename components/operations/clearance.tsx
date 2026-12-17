'use client';
// 011-O.2 Physicals & Athletic Clearance (EOS-TA-003): team clearance matrix (physical, practice, meet),
// the coach-facing clearance profile, renewals, published restrictions and the access rules. Published
// participation status only: no diagnosis, clinical finding or document is held. Assistant coaches see
// only their delegated groups. Fictional records only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CalendarClock, Grid3x3, Lock, ShieldAlert, UserRound } from 'lucide-react';
import { repository } from '../../lib/repository';
import {
  DETERMINATION_LABEL,
  DIMENSION_LABEL,
  DOC_LABEL,
  PARTICIPATION_LABEL,
  QUALITY_LABEL,
  SCOPE_LABEL,
  activeRestrictions,
  addRestriction,
  docState,
  inScope,
  liftRestriction,
  participation,
  recordDetermination,
  recordSubmitted,
  renewal,
  returnPhysical,
  verifyPhysical,
  type Clearance,
  type ClearanceBook,
  type Determination,
  type Participation,
  type RestrictionDimension,
  type Scope,
} from '../../lib/operations/clearance';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'matrix' | 'athlete' | 'renewals' | 'restrictions' | 'access';
const TABS: [Tab, string, typeof Grid3x3][] = [
  ['matrix', 'Team clearance', Grid3x3],
  ['athlete', 'Clearance profile', UserRound],
  ['renewals', 'Renewals', CalendarClock],
  ['restrictions', 'Restrictions', ShieldAlert],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const ptone = (p: Participation) => (p === 'clear' ? 'ok' : p === 'restricted' ? 'review' : 'open');
type Act = (f: (b: ClearanceBook) => ClearanceBook, ok: string) => Promise<boolean>;

export function PhysicalsClearance() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<ClearanceBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'matrix') as Tab;
  const roster = repository.list();
  const visible = roster.filter((a) => inScope(actor, a.group));
  const athleteId = params.get('athlete') ?? visible[0]?.id ?? roster[0].id;

  const reload = useCallback(async () => setBook(await repo.clearance()), [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) q.set(k, v);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (!book)
    return (
      <OperationsLayout current="clearance">
        <p>Loading clearance records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveClearance(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const recOf = (id: string) => book.records.find((c) => c.athleteId === id);
  const name = (id: string) => roster.find((a) => a.id === id)?.name ?? id;

  return (
    <OperationsLayout current="clearance">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Clearance workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => go({ tab: t })}
              >
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">
            {actor.role === 'head'
              ? `All ${roster.length} athletes`
              : `Delegated scope: ${(actor.groups ?? []).join(', ')} (${visible.length} athletes)`}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'matrix' && (
          <Matrix roster={visible} recOf={recOf} open={(id) => go({ tab: 'athlete', athlete: id })} />
        )}
        {tab === 'athlete' &&
          (inScope(actor, roster.find((a) => a.id === athleteId)?.group ?? '') ? (
            <Profile
              key={athleteId}
              athleteId={athleteId}
              roster={visible}
              c={recOf(athleteId)!}
              select={(id) => go({ athlete: id })}
              act={act}
              role={actor.role}
              stamp={stamp}
            />
          ) : (
            <p className="avail-banner no" role="status">
              {name(athleteId)} is outside your delegated scope. Clearance is shown only for athletes you are
              assigned to.
            </p>
          ))}
        {tab === 'renewals' && (
          <Renewals roster={visible} recOf={recOf} open={(id) => go({ tab: 'athlete', athlete: id })} />
        )}
        {tab === 'restrictions' && (
          <Panel title="Published participation restrictions" icon={<ShieldAlert size={18} />}>
            <ul className="restriction-cards">
              {visible.flatMap((a) =>
                activeRestrictions(recOf(a.id)!).map((r) => (
                  <li key={r.id}>
                    <small>Active participation restriction</small>
                    <b>{a.name}</b>
                    <p>
                      Published limitation: <strong>{r.limitation}</strong>
                    </p>
                    <dl className="dosage">
                      <div>
                        <dt>Dimension</dt>
                        <dd>{DIMENSION_LABEL[r.dimension]}</dd>
                      </div>
                      <div>
                        <dt>Effective</dt>
                        <dd>{longDate(r.effective)}</dd>
                      </div>
                      <div>
                        <dt>Review scheduled</dt>
                        <dd>{r.reviewOn ? longDate(r.reviewOn) : '—'}</dd>
                      </div>
                      <div>
                        <dt>Authority</dt>
                        <dd>{r.authority}</dd>
                      </div>
                    </dl>
                  </li>
                )),
              )}
            </ul>
            <small className="panel-detail">
              Review dates do not lift restrictions; only the authority does. Other activity needs explicit
              authorization from the responsible professional. Live Practice shows these on attendance.
            </small>
          </Panel>
        )}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional clearance records kept on this device. EOS shows published participation status only; it
          issues no medical clearance.
        </small>
      </div>
    </OperationsLayout>
  );
}

function PCell({ p }: { p: Participation }) {
  return <span className={`ob-cell ob-${ptone(p)}`}>{PARTICIPATION_LABEL[p]}</span>;
}

function Matrix({
  roster,
  recOf,
  open,
}: {
  roster: readonly { id: string; name: string; group: string }[];
  recOf: (id: string) => Clearance | undefined;
  open: (id: string) => void;
}) {
  const [filter, setFilter] = useState<'attention' | 'all'>('attention');
  const rows = roster.filter((a) => {
    const c = recOf(a.id);
    return (
      filter === 'all' ||
      participation(c, 'practice', TODAY) !== 'clear' ||
      participation(c, 'competition', TODAY) !== 'clear'
    );
  });
  return (
    <Panel
      title="Team clearance matrix"
      icon={<Grid3x3 size={18} />}
      detail={`${rows.length} of ${roster.length} athletes shown`}
    >
      <div className="chip-row" role="group" aria-label="Matrix filter">
        <button type="button" aria-pressed={filter === 'attention'} onClick={() => setFilter('attention')}>
          Needs attention
        </button>
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          All athletes
        </button>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Team clearance matrix">
        <table className="prescriptions compliance-matrix">
          <thead>
            <tr>
              <th scope="col">Athlete</th>
              <th scope="col">Physical</th>
              <th scope="col">Practice</th>
              <th scope="col">Meet</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const c = recOf(a.id);
              const d = c ? docState(c, TODAY) : 'notReceived';
              return (
                <tr key={a.id}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => open(a.id)}>
                      {a.name}
                    </button>
                    <small>{a.group}</small>
                  </th>
                  <td>
                    <span className={`ob-cell ${d === 'verified' ? 'ob-ok' : 'ob-open'}`}>
                      {DOC_LABEL[d]}
                      {c?.physical && d === 'verified' ? ` · to ${c.physical.expires}` : ''}
                    </span>
                  </td>
                  <td>
                    <PCell p={participation(c, 'practice', TODAY)} />
                  </td>
                  <td>
                    <PCell p={participation(c, 'competition', TODAY)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Practice and meet scopes are separate. Missing, expired, stale or pending evidence shows Unresolved,
        never clear. An expired physical is not a medical decision; its effect on participation follows the
        governing policy.
      </small>
    </Panel>
  );
}

function Profile({
  athleteId,
  roster,
  c,
  select,
  act,
  role,
  stamp,
}: {
  athleteId: string;
  roster: readonly { id: string; name: string; group: string }[];
  c: Clearance;
  select: (id: string) => void;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const a = repository.list().find((x) => x.id === athleteId)!;
  const d = docState(c, TODAY);
  const head = role === 'head';
  const [exam, setExam] = useState('2027-07-12');
  const [expires, setExpires] = useState('2028-07-12');
  const [authority, setAuthority] = useState('');
  const [reference, setReference] = useState('');
  const [retNote, setRetNote] = useState('');
  const [det, setDet] = useState<{
    determination: Determination;
    practice: Scope;
    competition: Scope;
    authority: string;
  }>({
    determination: c.determination,
    practice: c.practice,
    competition: c.competition,
    authority: '',
  });
  const [lim, setLim] = useState('');
  const [dim, setDim] = useState<RestrictionDimension>('activity');
  const [noRun, setNoRun] = useState(false);
  const [review, setReview] = useState('');
  const [liftBy, setLiftBy] = useState<Record<string, { authority: string; reference: string }>>({});
  return (
    <div className="comp-grid wide-left">
      <Panel title={a.name} icon={<UserRound size={18} />} detail={a.group}>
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
        <p
          className={`avail-banner ${participation(c, 'practice', TODAY) === 'clear' ? 'yes' : 'no'}`}
          role="status"
        >
          Published medical participation status: {DETERMINATION_LABEL[c.determination]}
          {c.determinationAuthority ? ` · ${c.determinationAuthority}` : ''}
        </p>
        <dl className="dosage">
          <div>
            <dt>Physical examination</dt>
            <dd>{c.physical ? longDate(c.physical.examDate) : '—'}</dd>
          </div>
          <div>
            <dt>Recorded expiration</dt>
            <dd>{c.physical ? longDate(c.physical.expires) : '—'}</dd>
          </div>
          <div>
            <dt>Documentation</dt>
            <dd>{DOC_LABEL[d]}</dd>
          </div>
          <div>
            <dt>Evidence quality</dt>
            <dd>{QUALITY_LABEL[c.quality]}</dd>
          </div>
          <div>
            <dt>Practice scope</dt>
            <dd>
              {SCOPE_LABEL[c.practice]} · {PARTICIPATION_LABEL[participation(c, 'practice', TODAY)]}
            </dd>
          </div>
          <div>
            <dt>Competition scope</dt>
            <dd>
              {SCOPE_LABEL[c.competition]} · {PARTICIPATION_LABEL[participation(c, 'competition', TODAY)]}
            </dd>
          </div>
          <div>
            <dt>Active restrictions</dt>
            <dd>
              {activeRestrictions(c)
                .map((r) => r.limitation)
                .join('; ') || 'None recorded'}
            </dd>
          </div>
          <div>
            <dt>Administrative eligibility</dt>
            <dd>Separate: Registration &amp; Compliance</dd>
          </div>
        </dl>
        <small className="panel-detail">
          Clinical findings and confidential examination details are never held here. The expiration is the
          one the authority recorded; it cannot be edited, only superseded by a new verified physical.
        </small>
        <h4 className="practice-subhead">History</h4>
        <ol className="obs-log asset-history" tabIndex={0} aria-label="Clearance history">
          {[...c.history].reverse().map((h, k) => (
            <li key={k}>
              <span>{h.action}</span>
              <small>
                {coach(h.by)} · {h.at.slice(0, 10)}
                {h.note ? ` · ${h.note}` : ''}
              </small>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="lineup-side">
        <Panel title="Physical documentation">
          {['notReceived', 'returned', 'expired'].includes(d) && (
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => recordSubmitted(b, a.id, stamp(), TODAY),
                  'Physical documentation recorded as submitted.',
                )
              }
            >
              Record documentation submitted
            </button>
          )}
          {(c.doc === 'submitted' || c.doc === 'underReview') && (
            <>
              <div className="checkout-form">
                <label className="field">
                  <span>Examination date</span>
                  <input type="date" value={exam} onChange={(e) => setExam(e.target.value)} />
                </label>
                <label className="field">
                  <span>Expiration as recorded by the authority</span>
                  <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
                </label>
                <label className="field">
                  <span>Examining authority</span>
                  <input value={authority} onChange={(e) => setAuthority(e.target.value)} />
                </label>
                <label className="field">
                  <span>Authority reference</span>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
              </div>
              <div className="timer-secondary">
                <button
                  type="button"
                  className="primary"
                  disabled={!head}
                  onClick={() =>
                    act(
                      (b) =>
                        verifyPhysical(
                          b,
                          a.id,
                          { examDate: exam, expires, authority, reference },
                          role,
                          stamp(),
                        ),
                      'Physical verified; the previous physical is kept as superseded.',
                    )
                  }
                >
                  Verify physical{head ? '' : ' (head coach)'}
                </button>
              </div>
              <label className="field">
                <span>Return note</span>
                <input value={retNote} onChange={(e) => setRetNote(e.target.value)} />
              </label>
              <button
                type="button"
                className="secondary"
                disabled={!head}
                onClick={() =>
                  act((b) => returnPhysical(b, a.id, retNote, role, stamp()), 'Documentation returned.')
                }
              >
                Return documentation
              </button>
            </>
          )}
          {d === 'verified' && (
            <p className="rule-ok">Verified. A renewal starts when new documentation is submitted.</p>
          )}
        </Panel>
        <Panel title="Record a published determination">
          <div className="checkout-form">
            <label className="field">
              <span>Determination</span>
              <select
                value={det.determination}
                onChange={(e) => setDet({ ...det, determination: e.target.value as Determination })}
              >
                {(Object.keys(DETERMINATION_LABEL) as Determination[]).map((x) => (
                  <option key={x} value={x}>
                    {DETERMINATION_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Practice scope</span>
              <select
                value={det.practice}
                onChange={(e) => setDet({ ...det, practice: e.target.value as Scope })}
              >
                {(Object.keys(SCOPE_LABEL) as Scope[]).map((x) => (
                  <option key={x} value={x}>
                    {SCOPE_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Competition scope</span>
              <select
                value={det.competition}
                onChange={(e) => setDet({ ...det, competition: e.target.value as Scope })}
              >
                {(Object.keys(SCOPE_LABEL) as Scope[]).map((x) => (
                  <option key={x} value={x}>
                    {SCOPE_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Publishing authority</span>
              <input value={det.authority} onChange={(e) => setDet({ ...det, authority: e.target.value })} />
            </label>
          </div>
          <button
            type="button"
            className="primary"
            disabled={!head}
            onClick={() =>
              act(
                (b) => recordDetermination(b, a.id, det, role, stamp()),
                'Determination recorded as published.',
              )
            }
          >
            Record determination{head ? '' : ' (head coach)'}
          </button>
          <small className="panel-detail">
            Transcribes the authority’s publication. EOS never issues or changes a medical determination.
          </small>
        </Panel>
        <Panel title="Restrictions">
          <ul className="obs-log">
            {c.restrictions.map((r) => (
              <li key={r.id} className={r.lifted ? 'cancelled' : undefined}>
                <b>{r.limitation}</b>
                <span>
                  {DIMENSION_LABEL[r.dimension]} · effective {r.effective}
                  {r.reviewOn ? ` · review ${r.reviewOn}` : ''} · {r.authority}
                  {r.lifted ? ` · lifted by ${r.lifted.authority} (${r.lifted.reference})` : ''}
                </span>
                {!r.lifted && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>Lifting authority</span>
                      <input
                        value={liftBy[r.id]?.authority ?? ''}
                        onChange={(e) =>
                          setLiftBy({
                            ...liftBy,
                            [r.id]: { reference: liftBy[r.id]?.reference ?? '', authority: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Lift reference</span>
                      <input
                        value={liftBy[r.id]?.reference ?? ''}
                        onChange={(e) =>
                          setLiftBy({
                            ...liftBy,
                            [r.id]: { authority: liftBy[r.id]?.authority ?? '', reference: e.target.value },
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      disabled={!head}
                      onClick={() =>
                        act(
                          (b) =>
                            liftRestriction(
                              b,
                              a.id,
                              r.id,
                              liftBy[r.id] ?? { authority: '', reference: '' },
                              role,
                              stamp(),
                            ),
                          'Restriction recorded as lifted by the authority.',
                        )
                      }
                    >
                      Record lift
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="checkout-form">
            <label className="field">
              <span>Published limitation</span>
              <input value={lim} onChange={(e) => setLim(e.target.value)} />
            </label>
            <label className="field">
              <span>Dimension</span>
              <select value={dim} onChange={(e) => setDim(e.target.value as RestrictionDimension)}>
                {(Object.keys(DIMENSION_LABEL) as RestrictionDimension[]).map((x) => (
                  <option key={x} value={x}>
                    {DIMENSION_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Review date</span>
              <input type="date" value={review} onChange={(e) => setReview(e.target.value)} />
            </label>
            <label className="ack">
              <input type="checkbox" checked={noRun} onChange={(e) => setNoRun(e.target.checked)} />
              <span>Running prohibited</span>
            </label>
          </div>
          <button
            type="button"
            className="primary"
            disabled={!head}
            onClick={async () => {
              if (
                await act(
                  (b) =>
                    addRestriction(
                      b,
                      a.id,
                      {
                        dimension: dim,
                        limitation: lim,
                        noRunning: noRun,
                        effective: TODAY,
                        reviewOn: review || null,
                        authority: det.authority || c.determinationAuthority || '',
                      },
                      role,
                      stamp(),
                    ),
                  'Restriction recorded as published.',
                )
              )
                setLim('');
            }}
          >
            Record restriction{head ? '' : ' (head coach)'}
          </button>
          <small className="panel-detail">
            Uses the publishing authority above, or the one on record. Write the limitation as published,
            never a diagnosis.
          </small>
        </Panel>
      </div>
    </div>
  );
}

function Renewals({
  roster,
  recOf,
  open,
}: {
  roster: readonly { id: string; name: string; group: string }[];
  recOf: (id: string) => Clearance | undefined;
  open: (id: string) => void;
}) {
  const rows = roster
    .map((a) => ({ a, r: renewal(recOf(a.id)!, TODAY) }))
    .filter((x) => x.r && x.r.daysLeft <= 90)
    .sort((x, y) => x.r!.daysLeft - y.r!.daysLeft);
  const [exam, setExam] = useState('2026-08-01');
  const [exp, setExp] = useState('2027-08-01');
  const [win, setWin] = useState(45);
  const days = Math.round((Date.parse(`${exp}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86400000);
  const remind = new Date(Date.parse(`${exp}T00:00:00Z`) - win * 86400000).toISOString().slice(0, 10);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Expiring within 90 days"
        icon={<CalendarClock size={18} />}
        detail={`${rows.length} athletes`}
      >
        <ul className="supp-rows">
          {rows.map(({ a, r }) => (
            <li key={a.id}>
              <span>
                <button type="button" className="link-button" onClick={() => open(a.id)}>
                  {a.name}
                </button>
                <small>
                  Recorded expiration {r!.expires} ·{' '}
                  {r!.daysLeft < 0 ? `expired ${-r!.daysLeft} days ago` : `${r!.daysLeft} days left`}
                </small>
              </span>
              <span className={`ob-cell ${r!.daysLeft < 0 ? 'ob-open' : 'ob-review'}`}>
                {r!.daysLeft < 0 ? 'Expired' : `${r!.window}-day window`}
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Reminder windows: 90, 60, 45, 30, 14 and 7 days. Acknowledging a reminder does not renew a physical.
        </small>
      </Panel>
      <Panel title="Renewal planning calculator">
        <div className="checkout-form">
          <label className="field">
            <span>Examination date</span>
            <input type="date" value={exam} onChange={(e) => setExam(e.target.value)} />
          </label>
          <label className="field">
            <span>Recorded expiration</span>
            <input type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
          </label>
          <label className="field">
            <span>Reminder window (days)</span>
            <select value={win} onChange={(e) => setWin(Number(e.target.value))}>
              {[90, 60, 45, 30, 14, 7].map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="calc-result" role="status">
          {days} days until expiration · reminder on {remind}
        </p>
        <small className="panel-detail">
          Calendar intervals only. Does not establish validity or clearance; expiration-day participation
          depends on the governing policy.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Published participation status', 'Shown', 'Delegated groups'],
  ['Physical expiration', 'Shown', 'Delegated groups'],
  ['Actionable restrictions', 'Necessary scope', 'Delegated groups'],
  ['Administrative document status', 'Shown', 'Delegated groups'],
  ['Complete physical document', 'Not held', 'Not held'],
  ['Clinical diagnosis', 'Not held', 'Not held'],
  ['Treatment notes', 'Not held', 'Not held'],
  ['Clinical plan changes', 'No', 'No'],
  ['Medical clearance issuance', 'No', 'No'],
];
function Access() {
  return (
    <Panel title="Health information access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Access matrix">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Information</th>
              <th scope="col">Head coach</th>
              <th scope="col">Assistant coach</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS.map(([i, h, a]) => (
              <tr key={i}>
                <th scope="row">{i}</th>
                <td>{h}</td>
                <td>{a}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Browser-only enforcement for review; production needs server-side, field-level permissions and access
        logging (release 012). Which privacy law applies depends on the organization and record custodian.
      </small>
    </Panel>
  );
}
