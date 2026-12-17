'use client';
// 011-TA.1 Staff & Credential Management (EOS-TA-010): command center with independent readiness
// dimensions, staff registry and professional profile (seven dimensions kept apart), credential
// verification and renewals, the role qualification matrix, practice coverage with a conflict checker,
// delegated authority and the access rules. Screening shows a restricted disposition only, to the head
// coach. Fictional staff only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BadgeCheck, CalendarClock, Gauge, KeyRound, Lock, UserRound, Users } from 'lucide-react';
import { repository } from '../../lib/repository';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  CRED_LABEL,
  ENGAGEMENT_LABEL,
  ONBOARDING,
  REQUIREMENTS,
  RESERVED,
  ROLE_LABEL,
  SCOPE_LABEL,
  SCREENING_LABEL,
  VALIDITY_LABEL,
  VERIFICATION_LABEL,
  activeDelegations,
  addCredential,
  assignGroups,
  conflict,
  coverage,
  delegate,
  load,
  qualification,
  readinessDims,
  revoke,
  setRenewal,
  setScreening,
  tickOnboarding,
  validity,
  verifyCredential,
  type CredCategory,
  type Credential,
  type Scope,
  type Screening,
  type StaffBook,
} from '../../lib/operations/staff';
import { TRAINING_GROUPS } from '../../lib/planning/practice';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';

type Tab = 'command' | 'registry' | 'credentials' | 'qualifications' | 'coverage' | 'delegations' | 'access';
const TABS: [Tab, string, typeof Users][] = [
  ['command', 'Command center', Gauge],
  ['registry', 'Staff registry', UserRound],
  ['credentials', 'Credentials', BadgeCheck],
  ['qualifications', 'Qualifications', Users],
  ['coverage', 'Practice coverage', CalendarClock],
  ['delegations', 'Delegations', KeyRound],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const vtone = (c: Credential) => {
  const v = validity(c, TODAY);
  if (c.verification !== 'verified' || v === 'expired' || v === 'unknown') return 'ob-open';
  return v === 'approaching' ? 'ob-review' : 'ob-ok';
};
type Act = (f: (b: StaffBook) => StaffBook, ok: string) => Promise<boolean>;
const hm = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
const clock = (n: number) =>
  `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export function StaffCredentials() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<StaffBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => setBook(await repo.staff()), [repo]);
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
      <OperationsLayout current="staff">
        <p>Loading staff records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveStaff(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const staffId = params.get('staff') ?? book.members[0].id;
  return (
    <OperationsLayout current="staff">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Staff workspaces">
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
            {book.members.filter((m) => m.relationship === 'active').length} active staff · as of{' '}
            {longDate(TODAY)}
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command book={book} open={(id) => go({ tab: 'registry', staff: id })} />}
        {tab === 'registry' && (
          <Registry
            key={staffId}
            book={book}
            staffId={staffId}
            select={(id) => go({ staff: id })}
            act={act}
            role={actor.role}
            stamp={stamp}
          />
        )}
        {tab === 'credentials' && <Credentials book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'qualifications' && <Qualifications book={book} />}
        {tab === 'coverage' && <CoverageView book={book} />}
        {tab === 'delegations' && <Delegations book={book} act={act} role={actor.role} stamp={stamp} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional staff records kept on this device. EOS records evidence and dispositions; it does not
          verify identity, run screenings or decide who may work with athletes.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Command({ book, open }: { book: StaffBook; open: (id: string) => void }) {
  const dims = readinessDims(book, repository.list(), TRAINING_GROUPS, TODAY);
  const attention = book.members.flatMap((m) =>
    qualification(m, TODAY)
      .filter((q) => !q.ok)
      .map((q) => ({ m, q })),
  );
  return (
    <>
      <Panel title="Staff readiness" icon={<Gauge size={18} />} detail="Independent dimensions">
        <ul className="readiness-grid">
          {dims.map((d) => (
            <li key={d.id}>
              <b>{d.label}</b>
              <span className="readiness-value">
                {d.applicable ? `${d.verified}/${d.applicable}` : 'Not applicable'}
              </span>
              <small>{d.unit}</small>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Never combined into a suitability, trustworthiness or staff readiness score. Screening counts are
          dispositions on file, not safety findings.
        </small>
      </Panel>
      <Panel title="Qualification gaps" icon={<BadgeCheck size={18} />} detail={`${attention.length} open`}>
        <ul className="comp-priorities">
          {attention.map(({ m, q }) => (
            <li key={`${m.id}-${q.category}`}>
              <button type="button" className="priority-row" onClick={() => open(m.id)}>
                <span className="class-chip">{CRED_LABEL[q.category].split(' (')[0]}</span>
                <span>
                  <b>{m.name}</b> · {ROLE_LABEL[m.role]} · {q.reason}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          A gap is a missing or unverified record, not a judgment of the person.
        </small>
      </Panel>
    </>
  );
}

function Registry({
  book,
  staffId,
  select,
  act,
  role,
  stamp,
}: {
  book: StaffBook;
  staffId: string;
  select: (id: string) => void;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const m = book.members.find((x) => x.id === staffId) ?? book.members[0];
  const head = role === 'head';
  const [groups, setGroups] = useState<string[]>([...m.groups]);
  const [backups, setBackups] = useState<string[]>([...m.backupFor]);
  const [scr, setScr] = useState<{ state: Screening; provider: string; reviewOn: string }>({
    state: m.screening.state,
    provider: m.screening.provider ?? '',
    reviewOn: m.screening.reviewOn ?? '',
  });
  const supervises = !['driver', 'teamAdmin', 'athleticTrainer'].includes(m.role);
  const toggle = (xs: string[], g: string) => (xs.includes(g) ? xs.filter((x) => x !== g) : [...xs, g]);
  return (
    <div className="comp-grid wide-left">
      <Panel title={m.name} icon={<UserRound size={18} />} detail={ROLE_LABEL[m.role]}>
        <label className="field">
          <span>Staff member</span>
          <select value={m.id} onChange={(e) => select(e.target.value)}>
            {book.members.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {ROLE_LABEL[x.role]}
              </option>
            ))}
          </select>
        </label>
        <dl className="dosage">
          <div>
            <dt>Professional identity</dt>
            <dd>
              {m.name} ({m.id})
            </dd>
          </div>
          <div>
            <dt>Organizational relationship</dt>
            <dd>
              {m.relationship === 'active'
                ? 'Active · NAXC program'
                : m.relationship === 'pending'
                  ? 'Pending'
                  : 'Inactive'}
            </dd>
          </div>
          <div>
            <dt>Engagement</dt>
            <dd>{ENGAGEMENT_LABEL[m.engagement]}</dd>
          </div>
          <div>
            <dt>Qualifications</dt>
            <dd>
              {qualification(m, TODAY).filter((q) => q.ok).length}/{REQUIREMENTS[m.role].length} role
              requirements satisfied
            </dd>
          </div>
          <div>
            <dt>Assigned responsibility</dt>
            <dd>{m.groups.length ? m.groups.join(', ') : 'No training groups'}</dd>
          </div>
          <div>
            <dt>Backup for</dt>
            <dd>{m.backupFor.length ? m.backupFor.join(', ') : '—'}</dd>
          </div>
          <div>
            <dt>Delegated authority</dt>
            <dd>
              {activeDelegations(book, TODAY)
                .filter((d) => d.to === m.id)
                .map((d) => SCOPE_LABEL[d.scope])
                .join(', ') || 'None in effect'}
            </dd>
          </div>
          <div>
            <dt>System permissions</dt>
            <dd>
              {m.id.startsWith('coach-')
                ? 'Coach account (review build roles)'
                : 'No account in this review build'}
            </dd>
          </div>
          <div>
            <dt>Availability</dt>
            <dd>{m.availability.join('; ')}</dd>
          </div>
        </dl>
        <small className="panel-detail">
          Seven dimensions kept apart: a credential does not grant access, and an assignment does not grant
          authority.
        </small>
        <h4 className="practice-subhead">Credentials</h4>
        <ul className="supp-rows">
          {m.credentials.map((c) => (
            <li key={c.id}>
              <span>
                <b>{c.name}</b>
                <small>
                  {CRED_LABEL[c.category]} · {c.issuer} ·{' '}
                  {c.expires ? `expires ${c.expires}` : c.noExpiry ? c.noExpiry : 'no expiration recorded'}
                </small>
              </span>
              <span className={`ob-cell ${vtone(c)}`}>
                {VERIFICATION_LABEL[c.verification]} · {VALIDITY_LABEL[validity(c, TODAY)]}
              </span>
            </li>
          ))}
        </ul>
        <h4 className="practice-subhead">Onboarding</h4>
        <ul className="supp-rows">
          {ONBOARDING.map((k) => (
            <li key={k}>
              <label className="ack">
                <input
                  type="checkbox"
                  checked={!!m.onboarding[k]}
                  onChange={(e) => act((b) => tickOnboarding(b, m.id, k, e.target.checked, stamp()), '')}
                />
                <span>{k}</span>
              </label>
              <small>
                {m.onboarding[k]
                  ? `${coach(m.onboarding[k]!.by)} · ${m.onboarding[k]!.at.slice(0, 10)}`
                  : 'Open'}
              </small>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="lineup-side">
        {supervises && (
          <Panel title="Responsibility assignment">
            <fieldset className="group-picks">
              <legend>Supervises</legend>
              {TRAINING_GROUPS.map((g) => (
                <label key={g} className="ack">
                  <input
                    type="checkbox"
                    checked={groups.includes(g)}
                    disabled={!head}
                    onChange={() => setGroups(toggle(groups, g))}
                  />
                  <span>{g}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="group-picks">
              <legend>Backup for</legend>
              {TRAINING_GROUPS.map((g) => (
                <label key={g} className="ack">
                  <input
                    type="checkbox"
                    checked={backups.includes(g)}
                    disabled={!head || groups.includes(g)}
                    onChange={() => setBackups(toggle(backups, g))}
                  />
                  <span>{g}</span>
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act((b) => assignGroups(b, m.id, groups, backups, role), 'Responsibilities saved.')
              }
            >
              Save responsibilities{head ? '' : ' (head coach)'}
            </button>
            <small className="panel-detail">
              An assignment is responsibility, not permission or delegated authority.
            </small>
          </Panel>
        )}
        <Panel title="Screening" icon={<Lock size={18} />} detail="Restricted">
          {head ? (
            <>
              <p className={`avail-banner ${m.screening.state === 'completed' ? 'yes' : 'no'}`} role="status">
                {SCREENING_LABEL[m.screening.state]}
                {m.screening.reviewOn ? ` · review ${m.screening.reviewOn}` : ''}
              </p>
              <div className="checkout-form">
                <label className="field">
                  <span>Disposition</span>
                  <select
                    value={scr.state}
                    onChange={(e) => setScr({ ...scr, state: e.target.value as Screening })}
                  >
                    {(Object.keys(SCREENING_LABEL) as Screening[]).map((x) => (
                      <option key={x} value={x}>
                        {SCREENING_LABEL[x]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Screening authority</span>
                  <input
                    value={scr.provider}
                    onChange={(e) => setScr({ ...scr, provider: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Next review</span>
                  <input
                    type="date"
                    value={scr.reviewOn}
                    onChange={(e) => setScr({ ...scr, reviewOn: e.target.value })}
                  />
                </label>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  act(
                    (b) => setScreening(b, m.id, scr.state, scr.provider, scr.reviewOn || null, role),
                    'Screening disposition recorded.',
                  )
                }
              >
                Record disposition
              </button>
              <small className="panel-detail">
                Disposition and dates only. Reports, criminal-history details and identifiers are never held.
                EOS does not decide whether someone may work with minors.
              </small>
            </>
          ) : (
            <p className="avail-banner no" role="status">
              Screening dispositions are restricted to the head coach in this review build.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Credentials({
  book,
  act,
  role,
  stamp,
}: {
  book: StaffBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [who, setWho] = useState(book.members[0].id);
  const [cat, setCat] = useState<CredCategory>('emergency');
  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issued, setIssued] = useState('2027-07-12');
  const [expires, setExpires] = useState('2029-07-12');
  const queue = book.members.flatMap((m) =>
    m.credentials.filter((c) => c.verification === 'unreviewed').map((c) => ({ m, c })),
  );
  const renew = book.members
    .flatMap((m) => m.credentials.map((c) => ({ m, c, v: validity(c, TODAY) })))
    .filter((x) => x.v === 'approaching' || x.v === 'expired' || x.v === 'unknown')
    .sort((a, b) => (a.c.expires ?? '9999').localeCompare(b.c.expires ?? '9999'));
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel
          title="Verification queue"
          icon={<BadgeCheck size={18} />}
          detail={`${queue.length} unreviewed`}
        >
          {queue.length === 0 ? (
            <p className="rule-ok">Nothing awaiting verification.</p>
          ) : (
            <ul className="obs-log">
              {queue.map(({ m, c }) => (
                <li key={c.id}>
                  <b>
                    {c.name} — {m.name}
                  </b>
                  <span>
                    {CRED_LABEL[c.category]} · {c.issuer} · evidence {c.evidence}
                  </span>
                  <span className="exception-entry">
                    <label className="field">
                      <span>
                        {c.name} — {m.name} source checked
                      </span>
                      <input
                        value={refs[c.id] ?? ''}
                        onChange={(e) => setRefs({ ...refs, [c.id]: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="primary"
                      disabled={role !== 'head'}
                      onClick={() =>
                        act(
                          (b) => verifyCredential(b, m.id, c.id, 'verified', refs[c.id] ?? '', role, stamp()),
                          'Verification recorded.',
                        )
                      }
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={role !== 'head'}
                      onClick={() =>
                        act(
                          (b) =>
                            verifyCredential(
                              b,
                              m.id,
                              c.id,
                              'unableToVerify',
                              refs[c.id] ?? '',
                              role,
                              stamp(),
                            ),
                          'Recorded as unable to verify.',
                        )
                      }
                    >
                      Unable to verify
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <small className="panel-detail">
            A submitted certificate is never verified by itself; nobody verifies their own credential.
          </small>
        </Panel>
        <Panel
          title="Renewals and unknown validity"
          icon={<CalendarClock size={18} />}
          detail={`${renew.length} credentials`}
        >
          <ul className="supp-rows">
            {renew.map(({ m, c, v }) => (
              <li key={c.id}>
                <span>
                  <b>
                    {c.name} — {m.name}
                  </b>
                  <small>
                    {c.expires
                      ? `Recorded expiration ${c.expires}`
                      : 'No expiration and no recorded no-expiry rule'}{' '}
                    · renewal {c.renewal}
                  </small>
                </span>
                <span className={`ob-cell ${v === 'approaching' ? 'ob-review' : 'ob-open'}`}>
                  {VALIDITY_LABEL[v]}
                </span>
                {c.expires && (
                  <select
                    aria-label={`${c.name} — ${m.name} renewal`}
                    value={c.renewal}
                    onChange={(e) =>
                      act(
                        (b) => setRenewal(b, m.id, c.id, e.target.value as Credential['renewal'], stamp()),
                        'Renewal step recorded; validity is unchanged.',
                      )
                    }
                  >
                    <option value="notDue">Not due</option>
                    <option value="planned">Planned</option>
                    <option value="submitted">Application submitted</option>
                    <option value="confirmed">Issuer confirmed</option>
                  </select>
                )}
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            A renewal application does not extend the old credential: add the new credential and verify it.
          </small>
        </Panel>
      </div>
      <Panel title="Add credential evidence">
        <div className="checkout-form">
          <label className="field">
            <span>Staff member</span>
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              {book.members.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Category</span>
            <select value={cat} onChange={(e) => setCat(e.target.value as CredCategory)}>
              {(Object.keys(CRED_LABEL) as CredCategory[]).map((x) => (
                <option key={x} value={x}>
                  {CRED_LABEL[x]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Credential name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Issuer</span>
            <input value={issuer} onChange={(e) => setIssuer(e.target.value)} />
          </label>
          <label className="field">
            <span>Issued</span>
            <input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} />
          </label>
          <label className="field">
            <span>Expires (leave empty if none recorded)</span>
            <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) =>
                  addCredential(
                    b,
                    who,
                    { category: cat, name, issuer, identifier: '', issued, expires: expires || null },
                    stamp(),
                  ),
                'Evidence recorded as submitted; it awaits verification.',
              )
            )
              setName('');
          }}
        >
          Record evidence
        </button>
        <small className="panel-detail">An empty expiration reads Unknown, never permanent.</small>
      </Panel>
    </div>
  );
}

function Qualifications({ book }: { book: StaffBook }) {
  const cats = Object.keys(CRED_LABEL) as CredCategory[];
  return (
    <Panel
      title="Role qualification matrix"
      icon={<Users size={18} />}
      detail="Fictional configurable requirements"
    >
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Role qualification matrix">
        <table className="prescriptions compliance-matrix">
          <thead>
            <tr>
              <th scope="col">Staff</th>
              {cats.map((c) => (
                <th key={c} scope="col">
                  {CRED_LABEL[c].split(' (')[0]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {book.members.map((m) => {
              const q = qualification(m, TODAY);
              return (
                <tr key={m.id}>
                  <th scope="row">
                    {m.name}
                    <small>{ROLE_LABEL[m.role]}</small>
                  </th>
                  {cats.map((c) => {
                    const r = q.find((x) => x.category === c);
                    return (
                      <td key={c}>
                        {r ? (
                          <span className={`ob-cell ${r.ok ? 'ob-ok' : 'ob-open'}`}>
                            {r.ok ? 'Satisfied' : r.reason}
                          </span>
                        ) : (
                          <span className="ob-cell ob-na">—</span>
                        )}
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
        Requirements by role are examples for configuration, not legal or governing-body mandates. Satisfied
        means a verified credential of that kind that is current. “—” means the role has no such requirement.
      </small>
    </Panel>
  );
}

function CoverageView({ book }: { book: StaffBook }) {
  const roster = repository.list();
  const [target, setTarget] = useState(15);
  const cov = coverage(book, roster, TRAINING_GROUPS, target);
  const loads = load(book, roster);
  const name = (id: string) => book.members.find((m) => m.id === id)?.name ?? id;
  const [start, setStart] = useState('16:00');
  const [dur, setDur] = useState(90);
  const [trans, setTrans] = useState(30);
  const c = conflict([hm('15:00'), hm('17:00')], hm(start), dur, trans);
  return (
    <div className="comp-grid wide-left">
      <Panel title="Practice staff coverage" icon={<Users size={18} />} detail={`${roster.length} athletes`}>
        <label className="field inline">
          <span>Planning target (athletes per coach)</span>
          <input
            type="number"
            min={1}
            max={40}
            value={target}
            onChange={(e) => setTarget(Math.max(1, Math.round(Number(e.target.value))))}
          />
        </label>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Group coverage">
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">Athletes</th>
                <th scope="col">Assigned</th>
                <th scope="col">Backup</th>
                <th scope="col">Ratio</th>
                <th scope="col">Extra slots</th>
              </tr>
            </thead>
            <tbody>
              {cov.map((x) => (
                <tr key={x.group}>
                  <th scope="row">{x.group}</th>
                  <td>{x.athletes}</td>
                  <td>{x.coaches.map(name).join(', ') || 'None'}</td>
                  <td>{x.backups.map(name).join(', ') || 'None'}</td>
                  <td>{x.ratio === null ? '—' : `${x.ratio}:1`}</td>
                  <td>{x.extraSlots}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h4 className="practice-subhead">Concurrent load</h4>
        <ul className="supp-rows">
          {loads.map((l) => (
            <li key={l.id}>
              <span>
                <b>{l.name}</b>
                <small>{l.groups.join(', ')}</small>
              </span>
              <span className={`ob-cell ${l.athletes > target ? 'ob-review' : 'ob-ok'}`}>
                {l.athletes} athletes{l.athletes > target ? ` · above ${target}` : ''}
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          The ratio is a planning scenario, not a verified safe supervision standard. A coach on several
          groups at once carries all of them.
        </small>
      </Panel>
      <Panel title="Assignment conflict checker">
        <p className="ops-context">Existing assignment: 15:00–17:00</p>
        <div className="checkout-form">
          <label className="field">
            <span>Proposed start</span>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span>Duration (min)</span>
            <input
              type="number"
              min={15}
              step={15}
              value={dur}
              onChange={(e) => setDur(Math.max(15, Math.round(Number(e.target.value))))}
            />
          </label>
          <label className="field">
            <span>Transition allowance (min)</span>
            <input
              type="number"
              min={0}
              step={5}
              value={trans}
              onChange={(e) => setTrans(Math.max(0, Math.round(Number(e.target.value))))}
            />
          </label>
        </div>
        <p className={`avail-banner ${c.ok ? 'yes' : 'no'}`} role="status">
          Proposed {start}–{clock(c.end)} ·{' '}
          {c.overlap ? 'Conflict' : c.tooClose ? 'Insufficient transition time' : 'No conflict'}
        </p>
        <small className="panel-detail">
          Single-day planning model; travel and dates are checked separately.
        </small>
      </Panel>
    </div>
  );
}

function Delegations({
  book,
  act,
  role,
  stamp,
}: {
  book: StaffBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}) {
  const [to, setTo] = useState('st-ortiz');
  const [scope, setScope] = useState<Scope>('practiceSupervision');
  const [start, setStart] = useState('2027-07-14');
  const [end, setEnd] = useState('2027-07-18');
  const [purpose, setPurpose] = useState('');
  const [reason, setReason] = useState<Record<string, string>>({});
  const name = (id: string) => book.members.find((m) => m.id === id)?.name ?? id;
  const head = role === 'head';
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Delegations"
        icon={<KeyRound size={18} />}
        detail={`${activeDelegations(book, TODAY).length} in effect`}
      >
        <ul className="obs-log">
          {book.delegations.map((d) => {
            const live = !d.revoked && d.start <= TODAY && d.end >= TODAY;
            return (
              <li key={d.id} className={d.revoked ? 'cancelled' : undefined}>
                <b>
                  {SCOPE_LABEL[d.scope]} → {name(d.to)}
                </b>
                <span>
                  {d.start} to {d.end} · {d.purpose} · from {coach(d.by)} ·{' '}
                  {d.revoked
                    ? `revoked: ${d.revoked.reason}`
                    : live
                      ? 'in effect'
                      : d.end < TODAY
                        ? 'ended'
                        : 'scheduled'}
                </span>
                {!d.revoked && d.end >= TODAY && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>{d.id} revocation reason</span>
                      <input
                        value={reason[d.id] ?? ''}
                        onChange={(e) => setReason({ ...reason, [d.id]: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      disabled={!head}
                      onClick={() =>
                        act(
                          (b) => revoke(b, d.id, reason[d.id] ?? '', role, stamp()),
                          'Delegation revoked; it stays in the history.',
                        )
                      }
                    >
                      Revoke
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <small className="panel-detail">
          Never delegable through EOS: {RESERVED.join(', ')}. A delegation grants no system permission and
          never exceeds the head coach’s own authority.
        </small>
      </Panel>
      <Panel title="Delegate authority">
        <div className="checkout-form">
          <label className="field">
            <span>Recipient</span>
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              {book.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Scope</span>
            <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
              {(Object.keys(SCOPE_LABEL) as Scope[]).map((s) => (
                <option key={s} value={s}>
                  {SCOPE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Effective start</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span>Effective end</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="field">
            <span>Purpose</span>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="primary"
          disabled={!head}
          onClick={async () => {
            if (
              await act(
                (b) => delegate(b, { to, scope, start, end, purpose }, role, stamp()),
                'Delegation recorded.',
              )
            )
              setPurpose('');
          }}
        >
          Record delegation{head ? '' : ' (head coach)'}
        </button>
        <small className="panel-detail">
          At most 30 days. Practice supervision needs a verified, current emergency preparation credential.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Staff registry and roles', 'Shown', 'Shown'],
  ['Credential status', 'Shown; records verification', 'Shown'],
  ['Credential evidence documents', 'Not held', 'Not held'],
  ['Screening disposition and review date', 'Shown', 'No default access'],
  ['Screening reports and criminal-history details', 'Never held', 'Never held'],
  ['Responsibility assignment', 'Assigns', 'Shown'],
  ['Delegated authority', 'Delegates and revokes', 'Shown'],
  ['Staff evaluations', 'Not built (outside this slice)', 'Not built'],
];
function Access() {
  return (
    <Panel title="Staff information access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Staff access">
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
        Browser-only enforcement for review. Production needs server-side permissions, access review and audit
        history (release 012). An active appointment never overrides an explicit restriction.
      </small>
    </Panel>
  );
}
