'use client';
// 011-TA.3 Meet Operations (EOS-TA-007), a Competition workspace: meet registration and entry submission
// (distinct), participation dependencies from existing records, scratches and substitutions, official
// result versions reconciled with race-day finishes, competition costs and closeout. Organizer actions are
// recorded with references; EOS submits nothing. Cross country only; fictional records.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ClipboardList, FileCheck2, Flag, ListChecks, Repeat, Wallet } from 'lucide-react';
import { DIVISIONS, divisionOf } from '../../lib/competition/competition';
import {
  CLOSEOUT,
  ENTRY_STATE_LABEL,
  MATCH_LABEL,
  MeetOpsError,
  OFFICIAL_LABEL,
  REG_LABEL,
  RESULT_CLASS_LABEL,
  SCRATCH_LABEL,
  addResult,
  approveScratch,
  cancelScratch,
  closeMeet,
  dependencies,
  entryCost,
  newMeetOps,
  officialOf,
  prepareEntries,
  reconcile,
  recordEntryDisposition,
  recordScratchDisposition,
  requestScratch,
  setRegistration,
  submitEntries,
  submitScratch,
  syncEntries,
  tickCloseout,
  type DepState,
  type MeetOps,
  type MeetOpsBook,
  type OfficialStatus,
  type RegState,
  type ResultClass,
} from '../../lib/competition/meetops';
import { resultRows } from '../../lib/competition/postrace';
import {
  BrowserRaceDayRepository,
  parseRaceTime,
  raceDayId,
  type RaceDay,
} from '../../lib/competition/raceday';
import { participation, participationNote, type ClearanceBook } from '../../lib/operations/clearance';
import { dollars } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import { importEstimates, type FinanceBook } from '../../lib/operations/finance';
import { domains, type RegistrationBook } from '../../lib/operations/registration';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import type { Trip } from '../../lib/operations/travel';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { formatSeconds } from '../../lib/execution/timer';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { STORE_BLOCKED } from '../planning/records';
import { ActingAs, CompetitionTabs, MeetPicker, STORE_LOADING, useCompetition } from './shared';
import { useOpsActor } from '../operations/delegation';

type Section = 'entries' | 'participation' | 'scratches' | 'results' | 'closeout';
const SECTIONS: [Section, string, typeof Flag][] = [
  ['entries', 'Registration & entries', ClipboardList],
  ['participation', 'Participation review', ListChecks],
  ['scratches', 'Scratches & substitutions', Repeat],
  ['results', 'Results reconciliation', FileCheck2],
  ['closeout', 'Costs & closeout', Wallet],
];
const name = (id: string) => repository.get(id)?.name ?? id;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const AUTHORIZED = ['authorized', 'scheduled', 'published'];
const depTone = (s: DepState) =>
  s === 'satisfied' ? 'ob-ok' : s === 'blocked' ? 'ob-open' : s === 'notApplicable' ? 'ob-na' : 'ob-review';
const DEP_LABEL: Readonly<Record<DepState, string>> = {
  satisfied: 'Satisfied',
  pending: 'Pending',
  blocked: 'Blocked',
  notApplicable: 'Not applicable',
};

export function MeetOperations() {
  const c = useCompetition();
  const ops = useMemo(() => new BrowserOperationsRepository(), []);
  const rd = useMemo(() => new BrowserRaceDayRepository(), []);
  const [book, setBook] = useState<MeetOpsBook | null>(null);
  const [reg, setReg] = useState<RegistrationBook | null>(null);
  const [cl, setCl] = useState<ClearanceBook | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [fin, setFin] = useState<FinanceBook | null>(null);
  const [day, setDay] = useState<RaceDay | null>(null);
  const [section, setSection] = useState<Section>('entries');
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const meetId = c.meet?.id;

  const reload = useCallback(async () => {
    setBook(await ops.meetops());
    setReg(await ops.registration());
    setCl(await ops.clearance());
    setTrips(await ops.trips());
    setFin(await ops.finance());
  }, [ops]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (!meetId) return;
    void rd.get(raceDayId(meetId)).then((d) => setDay(d ?? null));
  }, [meetId, rd]);

  // Keep entries in line with the lineups whenever they are viewed.
  const lineupEntries = useMemo(() => {
    if (!c.meet) return {};
    const out: Record<string, 'varsity' | 'jv' | 'notEntered'> = {};
    for (const d of DIVISIONS) Object.assign(out, c.lineupOf(c.meet.id, d)?.content.entries ?? {});
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.meet?.id, c.data]);
  useEffect(() => {
    if (!book || !c.meet) return;
    const base = book.meets[c.meet.id] ?? newMeetOps(c.meet);
    const synced = syncEntries(base, lineupEntries, { by: 'coach-head', at: new Date().toISOString() });
    if (synced !== book.meets[c.meet.id]) {
      const next = { ...book, meets: { ...book.meets, [c.meet.id]: synced } };
      void ops.saveMeetOps(next).then(() => setBook(next));
    }
  }, [book, c.meet, lineupEntries, ops]);

  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet || !book || !reg || !cl || !fin) return STORE_LOADING;
  const meet = c.meet;
  const m = book.meets[meet.id];
  if (!m) return STORE_LOADING;
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act = async (f: (x: MeetOps) => MeetOps, ok: string) => {
    try {
      const nextMeet = f(m);
      const next = { ...book, meets: { ...book.meets, [meet.id]: nextMeet } };
      await ops.saveMeetOps(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({
        tone: 'error',
        text: e instanceof MeetOpsError || e instanceof RecordError ? e.message : (e as Error).message,
      });
      return false;
    }
  };
  const trip = trips.find((t) => t.competitionId === meet.id && t.state !== 'cancelled') ?? null;
  return (
    <div className="comp-page">
      <CompetitionTabs current="meetops" meet={meet.id} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <ActingAs actorId={actorId} onChange={setActorId} />
      </div>
      <div className="live-modes">
        <div className="mode-tabs" role="tablist" aria-label="Meet operations">
          {SECTIONS.map(([s, label, Icon]) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={section === s}
              onClick={() => setSection(s)}
            >
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
      {section === 'entries' && (
        <Entries m={m} meetName={meet.name} meetDate={meet.date} act={act} role={actor.role} stamp={stamp} />
      )}
      {section === 'participation' && (
        <Participation
          m={m}
          reg={reg}
          cl={cl}
          trip={trip}
          lineupAuthorized={(id) => {
            const a = repository.get(id);
            const l = a ? c.lineupOf(meet.id, divisionOf(a.group)) : null;
            return !!l && AUTHORIZED.includes(l.state);
          }}
        />
      )}
      {section === 'scratches' && <Scratches m={m} cl={cl} act={act} role={actor.role} stamp={stamp} />}
      {section === 'results' && (
        <Results m={m} day={day} act={act} role={actor.role} stamp={stamp} meetId={meet.id} />
      )}
      {section === 'closeout' && (
        <Closeout
          m={m}
          trip={trip}
          fin={fin}
          act={act}
          role={actor.role}
          stamp={stamp}
          meetId={meet.id}
          meetName={meet.name}
          importCosts={async () => {
            try {
              const cost = entryCost(m);
              const next = importEstimates(
                fin,
                [
                  {
                    source: `meet:${meet.id}`,
                    category: 'entries',
                    description: `${meet.name}: registration and entry fees (meet estimate)`,
                    cents: cost.total,
                  },
                ],
                stamp(),
              );
              await ops.saveFinance(next);
              setFin(next);
              setMsg({ tone: 'ok', text: 'Meet cost estimate brought into Team Finance.' });
            } catch (e) {
              setMsg({ tone: 'error', text: (e as Error).message });
            }
          }}
        />
      )}
      <small className="review-only">
        Fictional meet records kept on this device. Entries, scratches and results are recorded from the
        organizer; EOS submits nothing and decides no eligibility.
      </small>
    </div>
  );
}

type ActFn = (f: (x: MeetOps) => MeetOps, ok: string) => Promise<boolean>;

function Entries({
  m,
  meetName,
  meetDate,
  act,
  role,
  stamp,
}: {
  m: MeetOps;
  meetName: string;
  meetDate: string | null;
  act: ActFn;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [regRef, setRegRef] = useState('');
  const [subRef, setSubRef] = useState('');
  const [dispRef, setDispRef] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const r = m.registration;
  const ids = Object.keys(m.entries).sort((a, b) => name(a).localeCompare(name(b)));
  const days = r.deadline
    ? Math.round(
        (Date.parse(`${r.deadline}T00:00:00Z`) - Date.parse(`${SNAPSHOT_DATE}T00:00:00Z`)) / 86400000,
      )
    : null;
  const next: Partial<Record<RegState, RegState>> = {
    notStarted: 'preparing',
    preparing: 'submitted',
    submitted: 'confirmed',
  };
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Athlete entries"
        icon={<ClipboardList size={18} />}
        detail={`${ids.length} from the lineups`}
      >
        {ids.length === 0 ? (
          <p className="muted-note">
            No athletes are entered in this meet’s lineups.{' '}
            <Link href="/competition/lineup-builder/">Open the Lineup Builder</Link>.
          </p>
        ) : (
          <>
            <ul className="supp-rows entry-list" tabIndex={0} aria-label="Athlete entries">
              {ids.map((id) => {
                const e = m.entries[id];
                return (
                  <li key={id}>
                    <label className="ack">
                      <input
                        type="checkbox"
                        checked={picked.includes(id)}
                        onChange={() =>
                          setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
                        }
                      />
                      <span>
                        <b>{name(id)}</b> <small>{e.level === 'varsity' ? 'Varsity' : 'JV'}</small>
                      </span>
                    </label>
                    <span
                      className={`ob-cell ${e.state === 'accepted' ? 'ob-ok' : ['rejected', 'scratched', 'revisionPending'].includes(e.state) ? 'ob-open' : e.state === 'draft' ? 'ob-na' : 'ob-review'}`}
                    >
                      {ENTRY_STATE_LABEL[e.state]}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="timer-secondary">
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setPicked(
                    ids.filter((id) =>
                      ['submitted', 'waitlisted', 'revisionPending'].includes(m.entries[id].state),
                    ),
                  )
                }
              >
                Select submitted
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => act((x) => prepareEntries(x, stamp()), 'Draft entries prepared.')}
              >
                Prepare drafts
              </button>
            </div>
            <div className="checkout-form">
              <label className="field">
                <span>Entry submission evidence</span>
                <input value={subRef} onChange={(e) => setSubRef(e.target.value)} />
              </label>
              <button
                type="button"
                className="primary"
                onClick={() =>
                  act(
                    (x) => submitEntries(x, subRef, stamp()),
                    'Prepared entries recorded as submitted. They are not accepted until the organizer says so.',
                  )
                }
              >
                Record submission
              </button>
            </div>
            <div className="checkout-form">
              <label className="field">
                <span>Organizer reference (entry list or message)</span>
                <input value={dispRef} onChange={(e) => setDispRef(e.target.value)} />
              </label>
              <button
                type="button"
                className="primary"
                disabled={!head}
                onClick={async () => {
                  if (
                    await act(
                      (x) => recordEntryDisposition(x, picked, 'accepted', dispRef, role, stamp()),
                      `${picked.length} entries recorded as accepted.`,
                    )
                  )
                    setPicked([]);
                }}
              >
                Record accepted ({picked.length})
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!head}
                onClick={async () => {
                  if (
                    await act(
                      (x) => recordEntryDisposition(x, picked, 'waitlisted', dispRef, role, stamp()),
                      'Waitlist recorded.',
                    )
                  )
                    setPicked([]);
                }}
              >
                Record waitlisted
              </button>
            </div>
          </>
        )}
        <small className="panel-detail">
          Entries follow the lineups: a draft disappears if the athlete leaves the lineup, but a submitted
          entry stays and is marked revision pending. Submitted is never accepted, and accepted is not
          participation authorization.
        </small>
      </Panel>
      <Panel
        title="Meet registration"
        icon={<Flag size={18} />}
        detail={meetDate ? longDate(meetDate) : 'Date to be confirmed'}
      >
        <p className={`avail-banner ${r.state === 'confirmed' ? 'yes' : 'no'}`} role="status">
          {meetName}: {REG_LABEL[r.state]}
          {r.reference ? ` · ref ${r.reference}` : ''}
        </p>
        <dl className="dosage">
          <div>
            <dt>Organizer</dt>
            <dd>{r.organizer}</dd>
          </div>
          <div>
            <dt>Entry deadline (planning)</dt>
            <dd>
              {r.deadline
                ? `${r.deadline}${days !== null ? ` · ${days < 0 ? `${-days} days ago` : `${days} days`}` : ''}`
                : '—'}
            </dd>
          </div>
          <div>
            <dt>Fees (planning)</dt>
            <dd>
              {dollars(r.entryFeeCents)} per entry · {dollars(r.teamFeeCents)} team
            </dd>
          </div>
        </dl>
        {next[r.state] && (
          <div className="checkout-form">
            {next[r.state] !== 'preparing' && (
              <label className="field">
                <span>
                  {next[r.state] === 'submitted' ? 'Submission evidence' : 'Organizer confirmation reference'}
                </span>
                <input value={regRef} onChange={(e) => setRegRef(e.target.value)} />
              </label>
            )}
            <button
              type="button"
              className="primary"
              disabled={next[r.state] === 'confirmed' && !head}
              onClick={async () => {
                if (
                  await act(
                    (x) => setRegistration(x, next[r.state]!, regRef, role, stamp()),
                    `Registration: ${REG_LABEL[next[r.state]!]}.`,
                  )
                )
                  setRegRef('');
              }}
            >
              {next[r.state] === 'preparing'
                ? 'Start registration'
                : next[r.state] === 'submitted'
                  ? 'Record registration submitted'
                  : 'Record organizer confirmation'}
            </button>
          </div>
        )}
        <ol className="obs-log asset-history" tabIndex={0} aria-label="Registration history">
          {[...r.history].reverse().map((h, k) => (
            <li key={k}>
              <span>{h.action}</span>
              <small>
                {coach(h.by)} · {h.at.slice(0, 10)}
                {h.note ? ` · ${h.note}` : ''}
              </small>
            </li>
          ))}
        </ol>
        <small className="panel-detail">
          Deadline and fees are planning values; the meet’s published information governs.
        </small>
      </Panel>
    </div>
  );
}

function Participation({
  m,
  reg,
  cl,
  trip,
  lineupAuthorized,
}: {
  m: MeetOps;
  reg: RegistrationBook;
  cl: ClearanceBook;
  trip: Trip | null;
  lineupAuthorized: (id: string) => boolean;
}) {
  const ids = Object.keys(m.entries)
    .filter((id) => m.entries[id].state !== 'scratched')
    .sort((a, b) => name(a).localeCompare(name(b)));
  const [sel, setSel] = useState<string | null>(null);
  const deps = (id: string) => {
    const c = cl.records.find((x) => x.athleteId === id);
    const travel = (() => {
      if (!trip)
        return { state: 'pending' as DepState, detail: 'No trip record: confirm whether the team travels' };
      const t = trip.travelers.find((x) => x.id === id);
      if (!t) return { state: 'pending' as DepState, detail: 'Not on the trip roster' };
      if (t.selection === 'declined' || t.selection === 'removed')
        return { state: 'blocked' as DepState, detail: `Trip selection: ${t.selection}` };
      const authorized = [
        'authorized',
        'preparation',
        'active',
        'returned',
        'reconciliation',
        'closed',
      ].includes(trip.state);
      if (t.selection === 'selected' && t.permission === 'recorded' && authorized)
        return { state: 'satisfied' as DepState, detail: 'Selected, permission recorded, trip authorized' };
      return {
        state: 'pending' as DepState,
        detail: `Selection ${t.selection}, permission ${t.permission}, trip ${trip.state}`,
      };
    })();
    return dependencies({
      registration: domains(reg, id, SNAPSHOT_DATE, { state: 'notConnected', detail: '' })[0],
      medical: participation(c, 'competition', SNAPSHOT_DATE),
      medicalNote: participationNote(c, 'competition', SNAPSHOT_DATE),
      entry: m.entries[id],
      travel,
      lineupAuthorized: lineupAuthorized(id),
    });
  };
  const rows = ids.map((id) => ({ id, d: deps(id) }));
  const current =
    sel ?? rows.find((r) => r.d.some((x) => x.state !== 'satisfied'))?.id ?? rows[0]?.id ?? null;
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Participation dependencies"
        icon={<ListChecks size={18} />}
        detail={`${rows.length} entered athletes`}
      >
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Participation dependencies">
          <table className="prescriptions compliance-matrix">
            <thead>
              <tr>
                <th scope="col">Athlete</th>
                <th scope="col">Registration</th>
                <th scope="col">Medical</th>
                <th scope="col">Entry</th>
                <th scope="col">Travel</th>
                <th scope="col">Lineup</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, d }) => (
                <tr key={id}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => setSel(id)}>
                      {name(id)}
                    </button>
                  </th>
                  {d.map((x) => (
                    <td key={x.id}>
                      <span className={`ob-cell ${depTone(x.state)}`}>{DEP_LABEL[x.state]}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          Each dependency comes from its own record and authority. They are never combined, and a fee balance
          is never a dependency.
        </small>
      </Panel>
      {current && (
        <Panel title={name(current)} detail="Outstanding dependencies">
          <ul className="supp-rows">
            {deps(current).map((x) => (
              <li key={x.id}>
                <span>
                  <b>{x.label}</b>
                  <small>
                    {x.detail} · {x.authority}
                  </small>
                </span>
                <span className={`ob-cell ${depTone(x.state)}`}>{DEP_LABEL[x.state]}</span>
              </li>
            ))}
          </ul>
          <p className="avail-banner no" role="status">
            This review does not grant competition eligibility or medical clearance.
          </p>
        </Panel>
      )}
    </div>
  );
}

function Scratches({
  m,
  cl,
  act,
  role,
  stamp,
}: {
  m: MeetOps;
  cl: ClearanceBook;
  act: ActFn;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const scratchable = Object.keys(m.entries).filter((id) =>
    ['submitted', 'accepted', 'waitlisted'].includes(m.entries[id].state),
  );
  const roster = repository.list();
  const [athlete, setAthlete] = useState(scratchable[0] ?? '');
  const [replacement, setReplacement] = useState('');
  const [reason, setReason] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});
  const div = repository.get(athlete) ? divisionOf(repository.get(athlete)!.group) : null;
  const candidates = roster.filter(
    (a) =>
      (!div || divisionOf(a.group) === div) &&
      (!m.entries[a.id] || m.entries[a.id].state === 'scratched') &&
      a.id !== athlete,
  );
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Scratches and substitutions"
        icon={<Repeat size={18} />}
        detail={`${m.scratches.length} recorded`}
      >
        {m.scratches.length === 0 ? (
          <p className="muted-note">None recorded.</p>
        ) : (
          <ul className="obs-log">
            {m.scratches.map((x) => (
              <li
                key={x.id}
                className={['cancelled', 'declined'].includes(x.state) ? 'cancelled' : undefined}
              >
                <b>
                  {name(x.athleteId)}
                  {x.replacement ? ` → ${name(x.replacement)}` : ' (no substitute)'}
                </b>
                <span>
                  {SCRATCH_LABEL[x.state]} · {x.reason}
                  {x.reference ? ` · ref ${x.reference}` : ''}
                </span>
                {['proposed', 'approved', 'submitted'].includes(x.state) && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>{x.id} reference</span>
                      <input
                        value={refs[x.id] ?? ''}
                        onChange={(e) => setRefs({ ...refs, [x.id]: e.target.value })}
                      />
                    </label>
                    {x.state === 'proposed' && (
                      <button
                        type="button"
                        className="primary"
                        disabled={!head}
                        onClick={() =>
                          act((y) => approveScratch(y, x.id, role, stamp()), 'Scratch approved.')
                        }
                      >
                        Approve
                      </button>
                    )}
                    {x.state === 'approved' && (
                      <button
                        type="button"
                        className="primary"
                        onClick={() =>
                          act(
                            (y) => submitScratch(y, x.id, refs[x.id] ?? '', stamp()),
                            'Scratch recorded as submitted.',
                          )
                        }
                      >
                        Record submitted
                      </button>
                    )}
                    {x.state === 'submitted' && (
                      <>
                        <button
                          type="button"
                          className="primary"
                          disabled={!head}
                          onClick={() =>
                            act(
                              (y) => recordScratchDisposition(y, x.id, true, refs[x.id] ?? '', role, stamp()),
                              'Organizer acknowledgment recorded; the original entry is kept as scratched.',
                            )
                          }
                        >
                          Record acknowledged
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={!head}
                          onClick={() =>
                            act(
                              (y) =>
                                recordScratchDisposition(y, x.id, false, refs[x.id] ?? '', role, stamp()),
                              'Organizer decline recorded.',
                            )
                          }
                        >
                          Record declined
                        </button>
                      </>
                    )}
                    {['proposed', 'approved'].includes(x.state) && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => act((y) => cancelScratch(y, x.id, stamp()), 'Scratch cancelled.')}
                      >
                        Cancel
                      </button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <small className="panel-detail">
          Proposed → approved → submitted → organizer disposition. The original entry is always kept, and a
          substitution can never override a published restriction.
        </small>
      </Panel>
      <Panel title="Propose a scratch">
        {scratchable.length === 0 ? (
          <p className="muted-note">Only submitted or accepted entries are scratched.</p>
        ) : (
          <>
            <div className="checkout-form">
              <label className="field">
                <span>Entry</span>
                <select value={athlete} onChange={(e) => setAthlete(e.target.value)}>
                  {scratchable.map((id) => (
                    <option key={id} value={id}>
                      {name(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Substitute (optional)</span>
                <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
                  <option value="">No substitute</option>
                  {candidates.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Reason</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
            </div>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                const status = replacement
                  ? participation(
                      cl.records.find((x) => x.athleteId === replacement),
                      'competition',
                      SNAPSHOT_DATE,
                    )
                  : null;
                if (
                  await act(
                    (y) => requestScratch(y, athlete, replacement || null, reason, status, stamp()),
                    'Scratch proposed.',
                  )
                )
                  setReason('');
              }}
            >
              Propose scratch
            </button>
          </>
        )}
      </Panel>
    </div>
  );
}

function Results({
  m,
  day,
  act,
  role,
  stamp,
  meetId,
}: {
  m: MeetOps;
  day: RaceDay | null;
  act: ActFn;
  role: string;
  stamp: () => { by: string; at: string };
  meetId: string;
}) {
  const roster = repository.list();
  const coachSec: Record<string, number | null> = {};
  if (day)
    for (const k of day.order)
      for (const r of resultRows(day.races[k], roster)) coachSec[r.athleteId] = r.seconds;
  const ids = Object.keys(m.entries)
    .filter((id) => m.entries[id].state === 'accepted')
    .sort((a, b) => name(a).localeCompare(name(b)));
  const [athlete, setAthlete] = useState(ids[0] ?? '');
  const [cls, setCls] = useState<ResultClass>('organizerPublished');
  const [status, setStatus] = useState<OfficialStatus>('finished');
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');
  const [source, setSource] = useState('');
  const counts = ids.map((id) => reconcile(m.results[id], coachSec[id] ?? null));
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Results reconciliation"
        icon={<FileCheck2 size={18} />}
        detail={`${counts.filter((x) => x === 'matched').length}/${ids.length} matched`}
      >
        {!day && (
          <p className="muted-note">
            No race-day records for this meet on this device.{' '}
            <Link href={`/competition/live/?meet=${meetId}`}>Open Live Competition</Link>.
          </p>
        )}
        {ids.length === 0 ? (
          <p className="muted-note">No accepted entries yet.</p>
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Results reconciliation">
            <table className="prescriptions">
              <thead>
                <tr>
                  <th scope="col">Athlete</th>
                  <th scope="col">Coach-recorded finish</th>
                  <th scope="col">Authoritative result</th>
                  <th scope="col">Versions</th>
                  <th scope="col">Reconciliation</th>
                </tr>
              </thead>
              <tbody>
                {ids.map((id, k) => {
                  const o = officialOf(m.results[id]);
                  return (
                    <tr key={id}>
                      <th scope="row">{name(id)}</th>
                      <td>{coachSec[id] != null ? formatSeconds(coachSec[id]!) : '—'}</td>
                      <td>
                        {o.version
                          ? `${o.version.status === 'finished' ? formatSeconds(o.version.seconds!) : OFFICIAL_LABEL[o.version.status]}${o.version.place ? ` · place ${o.version.place}` : ''} · ${RESULT_CLASS_LABEL[o.version.cls]}`
                          : o.provisional
                            ? `Provisional ${o.provisional.seconds ? formatSeconds(o.provisional.seconds) : OFFICIAL_LABEL[o.provisional.status]}`
                            : 'Pending'}
                      </td>
                      <td>{m.results[id]?.length ?? 0}</td>
                      <td>
                        <span
                          className={`ob-cell ${counts[k] === 'matched' ? 'ob-ok' : counts[k] === 'pending' ? 'ob-na' : 'ob-review'}`}
                        >
                          {MATCH_LABEL[counts[k]]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <small className="panel-detail">
          A missing result is never read as DNS, DNF or absence. Matching within a second is not validation.
          Course results are not comparable just because both are labelled 5K.
        </small>
      </Panel>
      <Panel title="Record a result version">
        {ids.length === 0 ? (
          <p className="muted-note">Results are recorded for accepted entries.</p>
        ) : (
          <>
            <div className="checkout-form">
              <label className="field">
                <span>Athlete</span>
                <select value={athlete} onChange={(e) => setAthlete(e.target.value)}>
                  {ids.map((id) => (
                    <option key={id} value={id}>
                      {name(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Result class</span>
                <select value={cls} onChange={(e) => setCls(e.target.value as ResultClass)}>
                  {(Object.keys(RESULT_CLASS_LABEL) as ResultClass[]).map((x) => (
                    <option key={x} value={x}>
                      {RESULT_CLASS_LABEL[x]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as OfficialStatus)}>
                  {(Object.keys(OFFICIAL_LABEL) as OfficialStatus[]).map((x) => (
                    <option key={x} value={x}>
                      {OFFICIAL_LABEL[x]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Time (m:ss)</span>
                <input
                  value={time}
                  disabled={status !== 'finished'}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Place</span>
                <input type="number" min={1} value={place} onChange={(e) => setPlace(e.target.value)} />
              </label>
              <label className="field">
                <span>Source</span>
                <input value={source} onChange={(e) => setSource(e.target.value)} />
              </label>
            </div>
            <button
              type="button"
              className="primary"
              disabled={role !== 'head'}
              onClick={async () => {
                const ms = parseRaceTime(time);
                const ok = await act(
                  (x) =>
                    addResult(
                      x,
                      athlete,
                      {
                        cls,
                        status,
                        seconds: status === 'finished' ? (ms === undefined ? null : ms / 1000) : null,
                        place: place ? Number(place) : null,
                        source,
                      },
                      role,
                      stamp(),
                    ),
                  'Result version recorded; earlier versions are kept.',
                );
                if (ok) {
                  setTime('');
                  setPlace('');
                }
              }}
            >
              Record result version{role !== 'head' ? ' (head coach)' : ''}
            </button>
          </>
        )}
      </Panel>
    </div>
  );
}

function Closeout({
  m,
  trip,
  fin,
  act,
  role,
  stamp,
  meetId,
  meetName,
  importCosts,
}: {
  m: MeetOps;
  trip: Trip | null;
  fin: FinanceBook;
  act: ActFn;
  role: string;
  stamp: () => { by: string; at: string };
  meetId: string;
  meetName: string;
  importCosts: () => Promise<void>;
}) {
  const cost = entryCost(m);
  const tripEntries = trip ? trip.budget.entryFeeCents > 0 : false;
  const inFinance = fin.expenses.some(
    (e) =>
      e.source === `meet:${meetId}` || (trip && e.source === `trip:${trip.id}` && e.category === 'entries'),
  );
  const accepted = Object.values(m.entries).filter((e) => e.state === 'accepted').length;
  const derived: Record<string, boolean> = {
    'Entries reconciled':
      Object.values(m.entries).every(
        (e) => !['draft', 'prepared', 'submitted', 'waitlisted', 'revisionPending'].includes(e.state),
      ) && Object.keys(m.entries).length > 0,
    'Official results reviewed':
      accepted > 0 &&
      Object.entries(m.entries)
        .filter(([, e]) => e.state === 'accepted')
        .every(([id]) => officialOf(m.results[id]).version && !officialOf(m.results[id]).disputed),
    'Travel closed': !trip || trip.state === 'closed',
    'Equipment returned': !trip || trip.equipment.every((e) => !e.packed || e.returned),
    'Expenses referenced in Team Finance': inFinance,
  };
  return (
    <div className="comp-grid wide-left">
      <Panel title="Competition costs" icon={<Wallet size={18} />} detail="Planning estimate">
        <dl className="dosage">
          <div>
            <dt>Entries counted ({cost.counted})</dt>
            <dd>{dollars(cost.entries)}</dd>
          </div>
          <div>
            <dt>Team registration</dt>
            <dd>{dollars(cost.team)}</dd>
          </div>
          <div className="dosage-total">
            <dt>Estimated registration and entries</dt>
            <dd>{dollars(cost.total)}</dd>
          </div>
        </dl>
        {tripEntries ? (
          <p className="avail-banner no" role="status">
            Entry fees are already in the trip budget for this meet; bringing them in again would count them
            twice.
          </p>
        ) : (
          <button
            type="button"
            className="secondary"
            disabled={cost.total === 0}
            onClick={() => void importCosts()}
          >
            Bring estimate into Team Finance
          </button>
        )}
        <small className="panel-detail">
          Team Finance (TA-004) stays authoritative for approvals and payments.
        </small>
      </Panel>
      <Panel title="Closeout" icon={<ListChecks size={18} />} detail={m.closed ? 'Recorded' : 'Open'}>
        <ul className="supp-rows">
          {CLOSEOUT.map((k) => {
            const auto = k in derived;
            const ok = auto ? derived[k] : !!m.closeout[k];
            return (
              <li key={k}>
                {auto ? (
                  <span>
                    <b>{k}</b>
                    <small>From the records</small>
                  </span>
                ) : (
                  <label className="ack">
                    <input
                      type="checkbox"
                      checked={ok}
                      disabled={!!m.closed}
                      onChange={(e) => act((x) => tickCloseout(x, k, e.target.checked, stamp()), '')}
                    />
                    <span>{k}</span>
                  </label>
                )}
                <span className={`ob-cell ${ok ? 'ob-ok' : 'ob-review'}`}>{ok ? 'Done' : 'Open'}</span>
              </li>
            );
          })}
        </ul>
        {m.closed ? (
          <p className="avail-banner yes" role="status">
            Closeout recorded by {coach(m.closed.by)}
            {m.closed.open.length ? `; still open: ${m.closed.open.join(', ')}` : '; nothing open'}.
          </p>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={role !== 'head'}
            onClick={() => act((x) => closeMeet(x, derived, role, stamp()), `${meetName} closeout recorded.`)}
          >
            Record closeout{role !== 'head' ? ' (head coach)' : ''}
          </button>
        )}
        <small className="panel-detail">
          A meet is not closed just because it ended. Closeout can be recorded with open items; they stay
          listed.
        </small>
      </Panel>
    </div>
  );
}
