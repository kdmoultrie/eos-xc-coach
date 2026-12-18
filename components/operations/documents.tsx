'use client';
// 011-TA.6 Documents & Agreements (EOS-TA-013), coach and staff side: command center with fourteen
// independent dimensions, the document registry with persistent identities and versions, requirements and
// collection, the review queue (submission, completeness, verification and acceptance kept separate),
// agreements and signature evidence, purpose-specific consent with family authority and age transitions,
// the form builder with conditional logic, lifecycle and records, and access rules. Family submissions,
// signatures and consents are recorded placeholders; nothing is uploaded, signed or sent. Fictional.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  ClipboardCheck,
  FileSignature,
  FileStack,
  FormInput,
  Gauge,
  ListChecks,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  AGR_LABEL,
  AUTHORITY_LABEL,
  CAP_LABEL,
  CLASS_LABEL,
  CONTRIBUTOR_LABEL,
  DOC_SUBJECTS,
  FIELD_LABEL,
  INST_LABEL,
  PURPOSE_LABEL,
  RECORD_LABEL,
  SENSITIVITY,
  SIG_LABEL,
  VERIFIER_LABEL,
  VERSION_LABEL,
  accept,
  addField,
  advanceAgreement,
  advanceRecord,
  advanceVersion,
  ageTransitions,
  amend,
  applicable,
  collectionPlan,
  createDefinition,
  createRequirement,
  documentDims,
  draftVersion,
  dispute,
  formDefinition,
  grantExemption,
  instState,
  missingFields,
  moveField,
  portfolio,
  publishRequirement,
  publishedVersion,
  recordAgeReview,
  recordConsent,
  recordDisposition,
  recordEffective,
  recordSignature,
  recordSubmission,
  removeField,
  renameDefinition,
  renewalPlan,
  requestCorrection,
  requestExemption,
  returnToReview,
  reviewCapacity,
  reviewCompleteness,
  reviewWithdrawal,
  setCapability,
  setCondition,
  setHold,
  setRetention,
  startRenewal,
  validityOf,
  verify,
  verifyAuthority,
  verifyConsentAuthority,
  verifyRelationship,
  versionImpact,
  versionImpactPlan,
  visibleFields,
  withdrawConsent,
  type Agreement,
  type Capability,
  type CapState,
  type Classification,
  type Contributor,
  type DocInstance,
  type DocumentBook,
  type FieldType,
  type InstState,
  type SigMethod,
  type Verifier,
} from '../../lib/operations/documents';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';
import { StateNote, useParam } from './states';

type Tab =
  | 'command'
  | 'documents'
  | 'requirements'
  | 'review'
  | 'agreements'
  | 'consent'
  | 'forms'
  | 'lifecycle'
  | 'access';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['documents', 'Documents', FileStack],
  ['requirements', 'Requirements', ListChecks],
  ['review', 'Review & verification', ClipboardCheck],
  ['agreements', 'Agreements', FileSignature],
  ['consent', 'Consent', ShieldCheck],
  ['forms', 'Forms', FormInput],
  ['lifecycle', 'Lifecycle & records', Archive],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const who = (id: string) => repository.get(id)?.name ?? coach(id);
type Act = (f: (b: DocumentBook) => DocumentBook, ok: string) => Promise<boolean>;
interface P {
  book: DocumentBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}
const tone = (s: InstState) =>
  s === 'accepted'
    ? 'ob-ok'
    : ['correction', 'incomplete', 'rejected', 'disputed', 'expired'].includes(s)
      ? 'ob-open'
      : s === 'requested'
        ? 'ob-na'
        : 'ob-review';

export function DocumentsAgreements() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<DocumentBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => setBook(await repo.documents()), [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const go = (t: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.set('tab', t);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (!book)
    return (
      <OperationsLayout current="documents">
        <p>Loading document records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveDocuments(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const p: P = { book, act, role: actor.role, stamp };
  return (
    <OperationsLayout current="documents">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Document workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">Coach and staff side · family actions are recorded placeholders</p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command book={book} go={go} />}
        {tab === 'documents' && <Registry {...p} />}
        {tab === 'requirements' && <Requirements {...p} />}
        {tab === 'review' && <Review {...p} />}
        {tab === 'agreements' && <Agreements {...p} />}
        {tab === 'consent' && <ConsentTab {...p} />}
        {tab === 'forms' && <Forms {...p} />}
        {tab === 'lifecycle' && <Lifecycle {...p} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional documents kept on this device. EOS records submissions, signatures and consents as
          placeholders; it uploads, signs, sends and verifies nothing outside the app.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Command({ book, go }: { book: DocumentBook; go: (t: Tab) => void }) {
  const dims = documentDims(book, TODAY);
  const pf = portfolio(book, TODAY);
  const tiles: [string, number, Tab][] = [
    ['Applicable requirements', pf.applicable, 'requirements'],
    ['Accepted requirements', pf.accepted, 'review'],
    ['Awaiting submission', pf.awaitingSubmission, 'requirements'],
    ['Awaiting verification', pf.awaitingVerification, 'review'],
    ['Correction required', pf.correction, 'review'],
    ['Renewals within 30 days', pf.renewals, 'lifecycle'],
  ];
  const deps = book.requirements
    .filter((r) => r.state === 'published')
    .map((r) => {
      const open = applicable(book).filter(
        (i) => i.requirementId === r.id && instState(i, TODAY) !== 'accepted',
      ).length;
      return { r, open };
    })
    .filter((x) => x.open);
  return (
    <>
      <Panel title="Document operations" icon={<Gauge size={18} />} detail={longDate(TODAY)}>
        <ul className="doc-tiles">
          {tiles.map(([label, v, t]) => (
            <li key={label}>
              <button type="button" onClick={() => go(t)}>
                <span className="readiness-value">{v}</span>
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Renewals may overlap accepted requirements. Document acceptance does not establish participation
          readiness. {pf.exempt ? `${pf.exempt} authorized exemption(s) excluded.` : ''}
        </small>
      </Panel>
      <div className="comp-grid wide-left">
        <Panel title="Fourteen document dimensions" icon={<ListChecks size={18} />}>
          <ul className="readiness-grid">
            {dims.map((d) => (
              <li key={d.id}>
                <b>{d.label}</b>
                <span className="readiness-value">
                  {d.n === null ? d.v : d.n === 0 ? 'Not applicable' : `${d.v}/${d.n}`}
                </span>
                <small>{d.unit}</small>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            Independent dimensions, never combined: no document readiness score overrides medical, legal,
            eligibility, consent or safeguarding requirements.
          </small>
        </Panel>
        <Panel title="Activities waiting on documents">
          <ul className="supp-rows">
            {deps.map(({ r, open }) => (
              <li key={r.id}>
                <span>
                  <b>{r.dependency}</b>
                  <small>
                    {r.name} · {open} unresolved · due {longDate(r.due)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            The originating authority decides each activity; TA-013 keeps the document evidence.
          </small>
        </Panel>
      </div>
    </>
  );
}

function Registry({ book, act, role, stamp }: P) {
  const [sel, setSel] = useState(book.definitions[0]?.id ?? '');
  const [name, setName] = useState('');
  const [cls, setCls] = useState<Classification>('organizational');
  const [owner, setOwner] = useState('');
  const [rename, setRename] = useState('');
  const [ver, setVer] = useState('');
  const [note, setNote] = useState('');
  const d = book.definitions.find((x) => x.id === sel) ?? book.definitions[0];
  const head = role === 'head';
  const open = d.versions.find((v) => ['draft', 'review', 'authorized'].includes(v.state));
  const impact = open ? versionImpact(book, d.id, open.v) : null;
  const step: Record<string, string> = { draft: 'review', review: 'authorize', authorized: 'publish' };
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Document registry"
        icon={<FileStack size={18} />}
        detail={`${book.definitions.length} documents`}
      >
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Document registry">
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Document</th>
                <th scope="col">Classification</th>
                <th scope="col">Owner</th>
                <th scope="col">Current version</th>
                <th scope="col">Record</th>
              </tr>
            </thead>
            <tbody>
              {book.definitions.map((x) => (
                <tr key={x.id} className={x.id === d.id ? 'selected-row' : undefined}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => setSel(x.id)}>
                      {x.name}
                    </button>
                    <small>{x.id}</small>
                  </th>
                  <td>
                    {CLASS_LABEL[x.classification]}
                    <small>{SENSITIVITY[x.classification]}</small>
                  </td>
                  <td>{x.owner}</td>
                  <td>{publishedVersion(x) ?? 'None published'}</td>
                  <td>
                    {RECORD_LABEL[x.record]}
                    {x.hold ? ' · Legal hold' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          The identity stays with the document through renaming, new versions and new files. A definition is
          not an instance, and a file is not the document record.
        </small>
        <h4 className="practice-subhead">New document identity</h4>
        <div className="checkout-form">
          <label className="field">
            <span>Document name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Classification</span>
            <select value={cls} onChange={(e) => setCls(e.target.value as Classification)}>
              {(Object.keys(CLASS_LABEL) as Classification[]).map((c) => (
                <option key={c} value={c}>
                  {CLASS_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Owning authority</span>
            <input
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="e.g. TA-002 Registration"
            />
          </label>
        </div>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) => createDefinition(b, { name, classification: cls, owner, custodian: '' }, stamp()),
                'Document identity created with a draft 1.0.',
              )
            )
              setName('');
          }}
        >
          Create identity
        </button>
      </Panel>
      <Panel title={d.name} icon={<FileStack size={18} />} detail={d.id}>
        <dl className="dosage">
          <div>
            <dt>Classification</dt>
            <dd>
              {CLASS_LABEL[d.classification]} ({SENSITIVITY[d.classification]})
            </dd>
          </div>
          <div>
            <dt>Owning authority</dt>
            <dd>{d.owner}</dd>
          </div>
          <div>
            <dt>Custodian</dt>
            <dd>{d.custodian}</dd>
          </div>
          <div>
            <dt>Retention policy</dt>
            <dd>{d.retention ?? 'Not verified'}</dd>
          </div>
        </dl>
        <h4 className="practice-subhead">Versions</h4>
        <ul className="supp-rows">
          {d.versions.map((v) => (
            <li key={v.v}>
              <span>
                <b>Version {v.v}</b>
                <small>
                  {VERSION_LABEL[v.state]} · {v.note}
                </small>
              </span>
              {step[v.state] && (
                <button
                  type="button"
                  className="secondary"
                  disabled={v.state !== 'draft' && !head}
                  onClick={() =>
                    act((b) => advanceVersion(b, d.id, v.v, role, stamp()), `Version ${v.v} moved forward.`)
                  }
                >
                  {step[v.state][0].toUpperCase() + step[v.state].slice(1)} {v.v}
                </button>
              )}
            </li>
          ))}
        </ul>
        {impact && (
          <p className="ops-context" role="status">
            Publishing {open!.v}: {impact.existing} existing instance(s) on earlier versions keep their
            version · {impact.review} in review · {impact.completed} verified or accepted
          </p>
        )}
        <div className="checkout-form">
          <label className="field">
            <span>New version label</span>
            <input value={ver} onChange={(e) => setVer(e.target.value)} />
          </label>
          <label className="field">
            <span>Revision note</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => act((b) => draftVersion(b, d.id, ver, note, stamp()), 'Draft revision added.')}
        >
          Draft revision
        </button>
        <div className="checkout-form">
          <label className="field">
            <span>Rename document</span>
            <input value={rename} onChange={(e) => setRename(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() =>
            act(
              (b) => renameDefinition(b, d.id, rename, stamp()),
              `Renamed; the identity ${d.id} is unchanged.`,
            )
          }
        >
          Rename
        </button>
        <small className="panel-detail">
          Published versions never change. A new version does not alter instances already submitted, signed or
          accepted. Only the head coach authorizes and publishes.
        </small>
      </Panel>
    </div>
  );
}
function Requirements({ book, act, role, stamp }: P) {
  const head = role === 'head';
  const defs = book.definitions.filter((d) => publishedVersion(d));
  const [name, setName] = useState('');
  const [def, setDef] = useState(defs[0]?.id ?? '');
  const [source, setSource] = useState('');
  const [due, setDue] = useState('2027-08-15');
  const [contributor, setContributor] = useState<Contributor>('guardian');
  const [verifier, setVerifier] = useState<Verifier>('coach');
  const [validity, setValidity] = useState('none');
  const [dependency, setDependency] = useState('');
  const [who_, setWho] = useState<string[]>([...DOC_SUBJECTS]);
  const [cp, setCp] = useState({ participants: 48, per: 5, accepted: 180, review: 24, correction: 12 });
  const c = collectionPlan(cp.participants, cp.per, cp.accepted, cp.review, cp.correction);
  const all = applicable(book);
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel
          title="Document requirements"
          icon={<ListChecks size={18} />}
          detail={`${book.requirements.length} records`}
        >
          <ul className="obs-log">
            {book.requirements.map((r) => {
              const mine = all.filter((i) => i.requirementId === r.id);
              const acc = mine.filter((i) => instState(i, TODAY) === 'accepted').length;
              const d = book.definitions.find((x) => x.id === r.definitionId);
              return (
                <li key={r.id} className={r.state === 'cancelled' ? 'cancelled' : undefined}>
                  <span className="ob-head">
                    <b>{r.name}</b>
                    <span
                      className={`ob-cell ${r.state === 'published' ? (acc === mine.length ? 'ob-ok' : 'ob-review') : 'ob-na'}`}
                    >
                      {r.state === 'published'
                        ? `${acc}/${mine.length} accepted`
                        : r.state === 'draft'
                          ? 'Draft: nothing requested'
                          : 'Cancelled'}
                    </span>
                  </span>
                  <span>
                    {d?.name} v{r.version} · source {r.source} · {CONTRIBUTOR_LABEL[r.contributor]} submits ·{' '}
                    {VERIFIER_LABEL[r.verifier]} · due {longDate(r.due)} · validity{' '}
                    {r.validity === null
                      ? 'not established'
                      : r.validity === 'none'
                        ? 'no expiry'
                        : `${r.validity} days`}{' '}
                    · supports {r.dependency}
                  </span>
                  {r.state === 'draft' && (
                    <span className="exception-entry">
                      <button
                        type="button"
                        className="primary"
                        disabled={!head}
                        onClick={() =>
                          act(
                            (b) => publishRequirement(b, r.id, role, stamp()),
                            `${r.name} published for ${r.applies.length} people (notices go through TA-012; nothing sent).`,
                          )
                        }
                      >
                        Publish requirement
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            A requirement exists apart from the document that satisfies it. Missing is never accepted, and
            notices and reminders go through Team Communication (TA-012), not a separate channel.
          </small>
        </Panel>
        <Panel title="Season document collection planner">
          <div className="checkout-form">
            {(
              [
                ['participants', 'Applicable participants'],
                ['per', 'Requirements per participant'],
                ['accepted', 'Accepted requirements'],
                ['review', 'Submitted, awaiting review'],
                ['correction', 'Correction required'],
              ] as [keyof typeof cp, string][]
            ).map(([k, label]) => (
              <label key={k} className="field">
                <span>{label}</span>
                <input
                  type="number"
                  min={0}
                  value={cp[k]}
                  onChange={(e) => setCp({ ...cp, [k]: Math.max(0, Math.round(Number(e.target.value))) })}
                />
              </label>
            ))}
          </div>
          <div className="doc-bar" aria-hidden="true">
            <span className="b-ok" style={{ width: pct(c.accepted) }} />
            <span className="b-review" style={{ width: pct(c.review) }} />
            <span className="b-open" style={{ width: pct(c.correction) }} />
          </div>
          <p className="calc-result" role="status">
            {c.total} requirement instances · {c.missing} awaiting submission · accepted coverage{' '}
            {c.coverage === null ? 'not applicable' : `${c.coverage.toFixed(1)}%`} · {c.unresolved} unresolved
          </p>
          <small className="panel-detail">
            Assumes uniform requirements and exclusive dispositions. Applicability, exemptions and evidence
            reuse need individual resolution.
          </small>
        </Panel>
      </div>
      <Panel title="Requirement builder">
        <div className="checkout-form">
          <label className="field">
            <span>Requirement name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Document</span>
            <select value={def} onChange={(e) => setDef(e.target.value)}>
              {defs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} v{publishedVersion(d)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Source authority</span>
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g. TA-006 Travel"
            />
          </label>
          <label className="field">
            <span>Due date</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="field">
            <span>Submitted by</span>
            <select value={contributor} onChange={(e) => setContributor(e.target.value as Contributor)}>
              {(Object.keys(CONTRIBUTOR_LABEL) as Contributor[]).map((k) => (
                <option key={k} value={k}>
                  {CONTRIBUTOR_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Verified by</span>
            <select value={verifier} onChange={(e) => setVerifier(e.target.value as Verifier)}>
              {(Object.keys(VERIFIER_LABEL) as Verifier[]).map((k) => (
                <option key={k} value={k}>
                  {VERIFIER_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Validity</span>
            <select value={validity} onChange={(e) => setValidity(e.target.value)}>
              <option value="none">No expiry under the source policy</option>
              <option value="unknown">Not established</option>
              <option value="365">365 days</option>
              <option value="730">730 days</option>
            </select>
          </label>
          <label className="field">
            <span>Operational dependency</span>
            <input value={dependency} onChange={(e) => setDependency(e.target.value)} />
          </label>
        </div>
        <fieldset className="group-picks">
          <legend>Applies to</legend>
          {DOC_SUBJECTS.map((s) => (
            <label key={s} className="ack">
              <input
                type="checkbox"
                checked={who_.includes(s)}
                onChange={() => setWho(who_.includes(s) ? who_.filter((x) => x !== s) : [...who_, s])}
              />
              <span>{who(s)}</span>
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (
              await act(
                (b) =>
                  createRequirement(
                    b,
                    {
                      name,
                      definitionId: def,
                      source,
                      applies: who_,
                      contributor,
                      verifier,
                      due,
                      validity:
                        validity === 'none' ? 'none' : validity === 'unknown' ? null : Number(validity),
                      dependency: dependency || source,
                    },
                    stamp(),
                  ),
                'Draft requirement created; nothing is requested until published.',
              )
            )
              setName('');
          }}
        >
          Create draft requirement
        </button>
      </Panel>
    </div>
  );
}

function Review({ book, act, role, stamp }: P) {
  // Filters and the open document live in the address so a return link restores them (TA15-D018).
  const [filterRaw, setFilterRaw] = useParam('status', 'open');
  const filter = filterRaw as 'open' | 'all' | InstState;
  const setFilter = (v: string) => setFilterRaw(v);
  const [req, setReq] = useParam('req', 'all');
  const rows = book.instances.filter((i) => {
    const r = book.requirements.find((x) => x.id === i.requirementId);
    if (!r || r.state !== 'published') return false;
    if (req !== 'all' && i.requirementId !== req) return false;
    const s = instState(i, TODAY);
    return filter === 'all'
      ? true
      : filter === 'open'
        ? !['accepted', 'requested'].includes(s)
        : s === filter;
  });
  const [sel, setSel] = useParam('doc', '');
  const cur = book.instances.find((i) => i.id === sel) ?? rows[0] ?? null;
  return (
    <div className="comp-grid wide-left">
      <Panel title="Review queue" icon={<ClipboardCheck size={18} />} detail={`${rows.length} shown`}>
        <div className="comp-controls">
          <label className="field">
            <span>Status</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value as 'open')}>
              <option value="open">Needs action (received, not accepted)</option>
              <option value="all">All</option>
              {(Object.keys(INST_LABEL) as InstState[]).map((s) => (
                <option key={s} value={s}>
                  {INST_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Requirement</span>
            <select value={req} onChange={(e) => setReq(e.target.value)}>
              <option value="all">All requirements</option>
              {book.requirements
                .filter((r) => r.state === 'published')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <ul className="doc-queue">
          {rows.map((i) => {
            const r = book.requirements.find((x) => x.id === i.requirementId)!;
            const s = instState(i, TODAY);
            return (
              <li key={i.id}>
                <button type="button" aria-pressed={cur?.id === i.id} onClick={() => setSel(i.id)}>
                  <span>
                    <b>{who(i.subject)}</b>
                    <small>
                      {r.name}
                      {i.renewalOf ? ' · renewal' : ''}
                      {i.exemption ? ` · exemption ${i.exemption}` : ''}
                    </small>
                  </span>
                  <span className={`ob-cell ${tone(s)}`}>{INST_LABEL[s]}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {!rows.length && (
          <StateNote kind="empty" title="No documents in this view">
            Change the status or requirement filter to see other documents.
          </StateNote>
        )}
      </Panel>
      {cur ? (
        <InstanceDetail key={cur.id} i={cur} book={book} act={act} role={role} stamp={stamp} />
      ) : (
        <Panel title="Document">
          <p className="ops-context">Choose a document.</p>
        </Panel>
      )}
    </div>
  );
}

function InstanceDetail({ i, book, act, role, stamp }: P & { i: DocInstance }) {
  const r = book.requirements.find((x) => x.id === i.requirementId)!;
  const d = book.definitions.find((x) => x.id === r.definitionId)!;
  const s = instState(i, TODAY);
  const head = role === 'head';
  const [file, setFile] = useState('');
  const [note, setNote] = useState('');
  const [method, setMethod] = useState(r.verifier === 'coach' ? 'Head coach review' : '');
  const [scope, setScope] = useState('');
  const [limit, setLimit] = useState('Does not establish clearance, eligibility or enforceability');
  const [ref, setRef] = useState('');
  const sens = SENSITIVITY[d.classification];
  const label = `${who(i.subject)} ${r.name}`;
  const v = validityOf(book, i, TODAY);
  return (
    <Panel title={who(i.subject)} icon={<ClipboardCheck size={18} />} detail={r.name}>
      <dl className="dosage">
        <div>
          <dt>Status</dt>
          <dd>{INST_LABEL[s]}</dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>
            {d.name} v{i.version}
            {publishedVersion(d) !== i.version ? ' (earlier version)' : ''}
          </dd>
        </div>
        <div>
          <dt>Evidence</dt>
          <dd>
            {i.files.length === 0
              ? 'Nothing received'
              : sens === 'standard'
                ? i.files.map((f) => f.name).join('; ')
                : `${i.files.length} restricted item(s): contents not shown`}
          </dd>
        </div>
        <div>
          <dt>Verification</dt>
          <dd>
            {i.verification
              ? `${i.verification.method} · ${i.verification.scope}${i.verification.reference ? ` · ref ${i.verification.reference}` : ''}${i.verification.limitation ? ` · limits: ${i.verification.limitation}` : ''}`
              : `Not verified · ${VERIFIER_LABEL[r.verifier]}`}
          </dd>
        </div>
        <div>
          <dt>Acceptance</dt>
          <dd>
            {i.acceptance
              ? `${i.acceptance.reference} · ${v === 'current' ? `valid to ${longDate(i.expires!)}` : v === 'noExpiry' ? 'no expiry' : v === 'expired' ? `expired ${longDate(i.expires!)}` : 'validity not established'}`
              : 'Not accepted'}
          </dd>
        </div>
      </dl>
      <div className="exception-entry">
        {['requested', 'incomplete', 'correction', 'rejected'].includes(i.state) && (
          <>
            <label className="field">
              <span>{label}: evidence received</span>
              <input
                value={file}
                onChange={(e) => setFile(e.target.value)}
                placeholder="e.g. signed form (scan)"
              />
            </label>
            <button
              type="button"
              className="primary"
              onClick={() =>
                act((b) => recordSubmission(b, i.id, file, stamp()), 'Submission recorded; not yet reviewed.')
              }
            >
              Record submission
            </button>
          </>
        )}
        {i.state === 'submitted' && (
          <>
            <button
              type="button"
              className="primary"
              onClick={() =>
                act((b) => reviewCompleteness(b, i.id, true, '', stamp()), 'Complete; routed for review.')
              }
            >
              Mark complete
            </button>
            <label className="field">
              <span>{label}: what is missing</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act((b) => reviewCompleteness(b, i.id, false, note, stamp()), 'Marked incomplete.')
              }
            >
              Mark incomplete
            </button>
          </>
        )}
        {['awaitingReview', 'verificationPending'].includes(i.state) && (
          <>
            <label className="field">
              <span>Verification method</span>
              <input value={method} onChange={(e) => setMethod(e.target.value)} />
            </label>
            <label className="field">
              <span>Verification scope</span>
              <input value={scope} onChange={(e) => setScope(e.target.value)} />
            </label>
            <label className="field">
              <span>Limitations</span>
              <input value={limit} onChange={(e) => setLimit(e.target.value)} />
            </label>
            {r.verifier !== 'coach' && (
              <label className="field">
                <span>
                  {r.verifier === 'clinical'
                    ? 'Clinical authority reference'
                    : 'Issuer confirmation reference'}
                </span>
                <input value={ref} onChange={(e) => setRef(e.target.value)} />
              </label>
            )}
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => verify(b, i.id, { method, scope, limitation: limit, reference: ref }, role, stamp()),
                  'Verification recorded with its method and scope.',
                )
              }
            >
              Record verification
            </button>
          </>
        )}
        {i.state === 'verified' && (
          <>
            <label className="field">
              <span>Originating authority reference ({r.source})</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => accept(b, i.id, ref, role, stamp()),
                  'Accepted for the requirement; this clears no one to participate.',
                )
              }
            >
              Record acceptance
            </button>
          </>
        )}
        {i.state === 'disputed' && (
          <button
            type="button"
            className="secondary"
            disabled={!head}
            onClick={() => act((b) => returnToReview(b, i.id, role, stamp()), 'Returned to review.')}
          >
            Return to review
          </button>
        )}
        {['submitted', 'awaitingReview', 'verificationPending', 'verified', 'disputed'].includes(i.state) && (
          <>
            <label className="field">
              <span>{label}: correction or dispute note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => act((b) => requestCorrection(b, i.id, note, stamp()), 'Correction requested.')}
            >
              Request correction
            </button>
          </>
        )}
        {['verified', 'accepted', 'awaitingReview', 'verificationPending'].includes(i.state) && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act((b) => dispute(b, i.id, note || 'Disposition challenged', stamp()), 'Dispute recorded.')
            }
          >
            Record dispute
          </button>
        )}
        {i.state !== 'accepted' && !i.exemption && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act(
                (b) => requestExemption(b, i.id, note || 'Family requested an exemption', stamp()),
                'Exemption request recorded.',
              )
            }
          >
            Record exemption request
          </button>
        )}
        {i.exemption === 'requested' && (
          <>
            <label className="field">
              <span>Exemption authorization reference</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => grantExemption(b, i.id, ref, role, stamp()),
                  'Exemption authorized; not an acceptance.',
                )
              }
            >
              Authorize exemption
            </button>
          </>
        )}
      </div>
      <h4 className="practice-subhead">History</h4>
      <ul className="doc-history">
        {i.history.map((h, k) => (
          <li key={k}>
            {h.action}
            {h.note ? `: ${h.note}` : ''} · {coach(h.by)}
          </li>
        ))}
      </ul>
      <small className="panel-detail">
        Submission is not authenticity; verification is not acceptance; acceptance belongs to {r.source} and
        does not clear anyone to participate.
      </small>
    </Panel>
  );
}

function AgreementCard({ g, book, act, role, stamp }: P & { g: Agreement }) {
  const [method, setMethod] = useState<SigMethod>('typed');
  const [ref, setRef] = useState('');
  const [ver, setVer] = useState('');
  const head = role === 'head';
  const step: Partial<Record<string, string>> = {
    draft: 'Send to review',
    review: 'Approve for presentation',
    presented: 'Open for signatures',
  };
  const d = book.definitions.find((x) => x.id === g.definitionId);
  return (
    <li className={['amended', 'terminated'].includes(g.state) ? 'cancelled' : undefined}>
      <span className="ob-head">
        <b>
          {g.ref} · {g.name}
        </b>
        <span
          className={`ob-cell ${g.state === 'effective' ? 'ob-ok' : g.state === 'draft' ? 'ob-na' : 'ob-review'}`}
        >
          {AGR_LABEL[g.state]}
        </span>
      </span>
      <span>
        {d?.name} v{g.version} · {g.sequence === 'sequential' ? 'Sequential' : 'Parallel'} signing
        {g.supersedes ? ` · amends ${g.supersedes}` : ''}
        {g.disposition ? ` · disposition ${g.disposition.reference}` : ''}
      </span>
      <ul className="supp-rows asg-list">
        {g.parties.map((p) => (
          <li key={p.id}>
            <span>
              <b>{p.name}</b>
              <small>
                {p.role[0].toUpperCase() + p.role.slice(1)} · {AUTHORITY_LABEL[p.authority]}
                {p.signature
                  ? ` · signed v${p.signature.version} (${SIG_LABEL[p.signature.method]})`
                  : ' · not signed'}
              </small>
            </span>
            <span className="asg-actions">
              {p.authority !== 'verified' && (
                <button
                  type="button"
                  className="secondary"
                  disabled={!head || !ref.trim()}
                  onClick={() =>
                    act(
                      (b) => verifyAuthority(b, g.id, p.id, ref, role, stamp()),
                      `${p.name}: authority verified.`,
                    )
                  }
                >
                  Verify authority
                </button>
              )}
              {['awaiting', 'partial'].includes(g.state) && !p.signature && (
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    act(
                      (b) => recordSignature(b, g.id, p.id, method, stamp()),
                      `${p.name}: signature evidence recorded for v${g.version}.`,
                    )
                  }
                >
                  Record signature
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <ul className="supp-rows">
        {g.conditions.map((c) => (
          <li key={c.id}>
            <label className="ack">
              <input
                type="checkbox"
                checked={!!c.met}
                disabled={['effective', 'amended'].includes(g.state)}
                onChange={(e) => act((b) => setCondition(b, g.id, c.id, e.target.checked, stamp()), '')}
              />
              <span>Condition: {c.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <span className="exception-entry">
        <label className="field">
          <span>{g.ref} reference</span>
          <input value={ref} onChange={(e) => setRef(e.target.value)} />
        </label>
        {['awaiting', 'partial'].includes(g.state) && (
          <label className="field">
            <span>{g.ref} signing method</span>
            <select value={method} onChange={(e) => setMethod(e.target.value as SigMethod)}>
              {(Object.keys(SIG_LABEL) as SigMethod[]).map((m) => (
                <option key={m} value={m}>
                  {SIG_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        )}
        {step[g.state] && (
          <button
            type="button"
            className="secondary"
            disabled={g.state === 'review' && !head}
            onClick={() =>
              act((b) => advanceAgreement(b, g.id, role, stamp()), `${g.ref}: ${step[g.state]}.`)
            }
          >
            {step[g.state]}
          </button>
        )}
        {g.state === 'signaturesComplete' && (
          <button
            type="button"
            className="primary"
            disabled={!head}
            onClick={() =>
              act(
                (b) => recordEffective(b, g.id, ref, role, stamp()),
                `${g.ref}: effective (recorded disposition).`,
              )
            }
          >
            Record effective disposition
          </button>
        )}
        {g.state === 'effective' && (
          <>
            <label className="field">
              <span>{g.ref} amended version</span>
              <input value={ver} onChange={(e) => setVer(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => amend(b, g.id, ver, ref || 'Amendment', stamp()),
                  'Amendment drafted; it needs new signatures. The original keeps its signatures.',
                )
              }
            >
              Draft amendment
            </button>
          </>
        )}
      </span>
    </li>
  );
}

function Agreements(props: P) {
  const { book } = props;
  return (
    <Panel title="Agreements" icon={<FileSignature size={18} />} detail={`${book.agreements.length} records`}>
      <ul className="obs-log">
        {book.agreements.map((g) => (
          <AgreementCard key={g.id} g={g} {...props} />
        ))}
      </ul>
      <small className="panel-detail">
        Signatures bind the agreement version. A role does not establish signing authority; unverified signers
        are refused. Complete signatures are not an effective agreement: conditions and a recorded disposition
        are required. EOS does not determine legal enforceability. No signature is collected here.
      </small>
    </Panel>
  );
}

function ConsentTab({ book, act, role, stamp }: P) {
  const head = role === 'head';
  const [ref, setRef] = useState('');
  const [reason, setReason] = useState('');
  const trans = ageTransitions(book, TODAY);
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Consent records"
        icon={<ShieldCheck size={18} />}
        detail={`${book.consents.length} records`}
      >
        <div className="checkout-form">
          <label className="field">
            <span>Authority evidence reference</span>
            <input value={ref} onChange={(e) => setRef(e.target.value)} />
          </label>
          <label className="field">
            <span>Withdrawal note</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
        <ul className="obs-log">
          {book.consents.map((c) => (
            <li key={c.id}>
              <span className="ob-head">
                <b>
                  {who(c.subject)} · {PURPOSE_LABEL[c.purpose]}
                </b>
                <span
                  className={`ob-cell ${c.state === 'granted' ? 'ob-ok' : c.state === 'requested' ? 'ob-review' : 'ob-open'}`}
                >
                  {c.state[0].toUpperCase() + c.state.slice(1)}
                </span>
              </span>
              <span>
                Grantor {c.grantor} ({AUTHORITY_LABEL[c.authority]}) · scope: {c.scope} · {c.notice}
                {c.expires ? ` · to ${longDate(c.expires)}` : ''}
              </span>
              {c.withdrawal && (
                <span>
                  Withdrawn: {c.withdrawal.reason}. Affects{' '}
                  {c.dependencies.join('; ') || 'no recorded dependency'} ·{' '}
                  {c.withdrawal.reviewed ? 'dependencies reviewed' : 'dependencies not yet reviewed'}
                </span>
              )}
              <span className="exception-entry">
                {c.authority !== 'verified' && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!head}
                    onClick={() =>
                      act(
                        (b) => verifyConsentAuthority(b, c.id, ref, role, stamp()),
                        'Grantor authority verified.',
                      )
                    }
                  >
                    Verify grantor authority
                  </button>
                )}
                {c.state === 'requested' && (
                  <>
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        act((b) => recordConsent(b, c.id, 'granted', stamp()), 'Consent recorded as granted.')
                      }
                    >
                      Record grant
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act((b) => recordConsent(b, c.id, 'declined', stamp()), 'Recorded as declined.')
                      }
                    >
                      Record decline
                    </button>
                  </>
                )}
                {c.state === 'granted' && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      act((b) => withdrawConsent(b, c.id, reason, stamp()), 'Withdrawal recorded.')
                    }
                  >
                    Record withdrawal
                  </button>
                )}
                {c.withdrawal && !c.withdrawal.reviewed && (
                  <button
                    type="button"
                    className="primary"
                    disabled={!head}
                    onClick={() =>
                      act((b) => reviewWithdrawal(b, c.id, role, stamp()), 'Dependency review recorded.')
                    }
                  >
                    Record dependency review
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Consent is its own record, not a signature or a checkbox. One purpose never covers another:
          participation does not authorize media, research, commercial NIL use or health information sharing.
        </small>
      </Panel>
      <div>
        <Panel title="Family authority" icon={<Lock size={18} />} detail="Four independent capabilities">
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Family authority">
            <table className="prescriptions compliance-matrix">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  {(Object.keys(CAP_LABEL) as Capability[]).map((k) => (
                    <th key={k} scope="col">
                      {CAP_LABEL[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {book.family.map((l) => (
                  <tr key={l.id}>
                    <th scope="row">
                      {l.person}
                      <small>
                        {who(l.athlete)} · relationship {l.relationship}
                      </small>
                      {l.relationship !== 'verified' && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={!head}
                          onClick={() =>
                            act((b) => verifyRelationship(b, l.id, role), 'Relationship verified.')
                          }
                        >
                          Verify relationship
                        </button>
                      )}
                    </th>
                    {(Object.keys(CAP_LABEL) as Capability[]).map((k) => (
                      <td key={k}>
                        <select
                          aria-label={`${l.person} ${CAP_LABEL[k]}`}
                          value={l.caps[k]}
                          disabled={!head}
                          onChange={(e) =>
                            act(
                              (b) => setCapability(b, l.id, k, e.target.value as CapState, role),
                              `${l.person}: ${CAP_LABEL[k]} updated.`,
                            )
                          }
                        >
                          <option value="authorized">Authorized</option>
                          <option value="pending">Pending</option>
                          <option value="none">None</option>
                        </select>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="panel-detail">
            A family relationship grants none of these by itself; each needs its own authorization.
          </small>
        </Panel>
        <Panel
          title="Age transitions"
          detail={
            book.reviewAge === null
              ? 'Review age not configured'
              : `Organization review age ${book.reviewAge} (sample policy)`
          }
        >
          <ul className="supp-rows">
            {trans.map((t) => (
              <li key={t.athlete}>
                <span>
                  <b>{who(t.athlete)}</b>
                  <small>
                    Reaches review age {longDate(t.date)} ·{' '}
                    {t.reviewed
                      ? `reviewed by ${coach(t.reviewed.by)}`
                      : 'access, consent and signing authority to review'}
                  </small>
                </span>
                {!t.reviewed && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!head}
                    onClick={() =>
                      act(
                        (b) => recordAgeReview(b, t.athlete, role, stamp()),
                        'Age-transition review recorded.',
                      )
                    }
                  >
                    Record review
                  </button>
                )}
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            Nothing transfers automatically. Jurisdiction and policy decide; the review age is the
            organization’s setting, not a universal threshold.
          </small>
        </Panel>
      </div>
    </div>
  );
}

function Forms({ book, act }: P) {
  const f = book.forms[0];
  const [answers, setAnswers] = useState<Record<string, string>>({
    f1: 'Avery Carter (from EOS)',
    f4: 'Team transportation',
    f9: 'yes',
  });
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('shortText');
  const [required, setRequired] = useState(false);
  const [showDef, setShowDef] = useState(false);
  const vis = visibleFields(f, answers);
  const missing = missingFields(f, answers);
  const set = (id: string, v: string) => setAnswers({ ...answers, [id]: v });
  return (
    <div className="comp-grid">
      <Panel title="Form builder" icon={<FormInput size={18} />} detail={f.name}>
        <ul className="supp-rows">
          {f.fields.map((x, k) => (
            <li key={x.id}>
              <span>
                <b>{x.label}</b>
                <small>
                  {FIELD_LABEL[x.type]}
                  {x.required ? ' · required' : ''}
                  {x.when
                    ? ` · shown when ${f.fields.find((z) => z.id === x.when!.field)?.label} is ${x.when.equals}`
                    : ''}
                </small>
              </span>
              <span className="asg-actions">
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Move ${x.label} up`}
                  disabled={k === 0}
                  onClick={() => act((b) => moveField(b, f.id, x.id, -1), '')}
                >
                  Up
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Move ${x.label} down`}
                  disabled={k === f.fields.length - 1}
                  onClick={() => act((b) => moveField(b, f.id, x.id, 1), '')}
                >
                  Down
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Remove ${x.label}`}
                  onClick={() => act((b) => removeField(b, f.id, x.id), `${x.label} removed from the draft.`)}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="checkout-form">
          <label className="field">
            <span>Field label</span>
            <input value={label} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <label className="field">
            <span>Field type</span>
            <select value={type} onChange={(e) => setType(e.target.value as FieldType)}>
              {(Object.keys(FIELD_LABEL) as FieldType[]).map((t) => (
                <option key={t} value={t}>
                  {FIELD_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="ack">
            <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
            <span>Required</span>
          </label>
        </div>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (await act((b) => addField(b, f.id, { label, type, required }), 'Field added to the draft.'))
              setLabel('');
          }}
        >
          Add field
        </button>
        <button
          type="button"
          className="secondary"
          aria-expanded={showDef}
          onClick={() => setShowDef(!showDef)}
        >
          {showDef ? 'Hide' : 'Inspect'} draft definition
        </button>
        {showDef && <pre className="doc-json">{JSON.stringify(formDefinition(f), null, 2)}</pre>}
        <small className="panel-detail">
          Signature and consent fields start their governed workflows; they are never ordinary checkboxes.
          This is a draft definition, not a publication engine.
        </small>
      </Panel>
      <Panel title="Conditional preview" detail={`${vis.length} of ${f.fields.length} fields apply`}>
        <div className="checkout-form">
          {vis.map((x) =>
            x.type === 'readOnly' ? (
              <p key={x.id} className="ops-context">
                {x.label}: {answers[x.id] ?? 'from EOS'} (read-only source)
              </p>
            ) : x.type === 'info' ? (
              <p key={x.id} className="ops-context">
                {x.label}: departure times and stops come from Travel (TA-006).
              </p>
            ) : x.type === 'checkbox' ? (
              <label key={x.id} className="ack">
                <input
                  type="checkbox"
                  checked={answers[x.id] === 'yes'}
                  onChange={(e) => set(x.id, e.target.checked ? 'yes' : '')}
                />
                <span>{x.label}</span>
              </label>
            ) : x.type === 'single' ? (
              <label key={x.id} className="field">
                <span>{x.label}</span>
                <select value={answers[x.id] ?? ''} onChange={(e) => set(x.id, e.target.value)}>
                  <option value="">Choose</option>
                  {(x.options ?? []).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            ) : x.type === 'signature' || x.type === 'consent' ? (
              <p key={x.id} className="ops-context">
                {x.label}: governed {x.type} workflow (placeholder; nothing signed)
              </p>
            ) : (
              <label key={x.id} className="field">
                <span>{x.label}</span>
                <input value={answers[x.id] ?? ''} onChange={(e) => set(x.id, e.target.value)} />
              </label>
            ),
          )}
        </div>
        <p className={`avail-banner ${missing.length ? 'no' : 'yes'}`} role="status">
          {missing.length
            ? `Required and unanswered: ${missing.map((x) => x.label).join(', ')}`
            : 'All applicable required fields answered'}
        </p>
        <small className="panel-detail">
          Fields hidden by a changed answer keep no response. Illustrative rules only; actual requirements
          depend on verified policy and law.
        </small>
      </Panel>
    </div>
  );
}

function Lifecycle({ book, act, role, stamp }: P) {
  const head = role === 'head';
  const [ref, setRef] = useState('');
  const expiring = book.instances
    .filter((i) => i.state === 'accepted' && i.expires)
    .sort((a, b) => a.expires!.localeCompare(b.expires!));
  const [rp, setRp] = useState({ planning: TODAY, expires: '2027-08-05', lead: 30 });
  const r = renewalPlan(rp.planning, rp.expires, rp.lead);
  const [vi, setVi] = useState({ existing: 60, review: 15, resign: 10 });
  const v = versionImpactPlan(vi.existing, vi.review, vi.resign);
  const [rc, setRc] = useState({ existing: 35, incoming: 120, minutes: 6, reviewers: 2, hours: 3 });
  const c = reviewCapacity(rc.existing, rc.incoming, rc.minutes, rc.reviewers, rc.hours);
  const num = (value: number, onChange: (n: number) => void, label: string) => (
    <label key={label} className="field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value)))}
      />
    </label>
  );
  return (
    <>
      <div className="comp-grid wide-left">
        <Panel
          title="Expiration and renewal"
          icon={<Archive size={18} />}
          detail={`${expiring.length} accepted with an expiry`}
        >
          <ul className="supp-rows">
            {expiring.map((i) => {
              const req = book.requirements.find((x) => x.id === i.requirementId)!;
              const renewal = book.instances.find((x) => x.renewalOf === i.id);
              const days = Math.round((Date.parse(i.expires!) - Date.parse(TODAY)) / 86400000);
              return (
                <li key={i.id}>
                  <span>
                    <b>
                      {who(i.subject)} · {req.name}
                    </b>
                    <small>
                      Expires {longDate(i.expires!)} ({days < 0 ? 'expired' : `${days} days`}) ·{' '}
                      {renewal ? `renewal ${INST_LABEL[renewal.state].toLowerCase()}` : 'no renewal started'}
                    </small>
                  </span>
                  {!renewal && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act(
                          (b) => startRenewal(b, i.id, stamp()),
                          'Renewal requested; the current validity is unchanged.',
                        )
                      }
                    >
                      Start renewal
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            Deadlines, effective dates, evidence validity and authorization periods stay separate. A renewal
            submission does not extend the current validity; unknown validity is never treated as permanent.
          </small>
        </Panel>
        <Panel title="Renewal planner">
          <div className="checkout-form">
            <label className="field">
              <span>Planning date</span>
              <input
                type="date"
                value={rp.planning}
                onChange={(e) => setRp({ ...rp, planning: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Expiration date</span>
              <input
                type="date"
                value={rp.expires}
                onChange={(e) => setRp({ ...rp, expires: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Preparation lead time (days)</span>
              <input
                type="number"
                min={0}
                value={rp.lead}
                onChange={(e) => setRp({ ...rp, lead: Math.max(0, Math.round(Number(e.target.value))) })}
              />
            </label>
          </div>
          <p className={`avail-banner ${r.inWindow || r.expired ? 'no' : 'yes'}`} role="status">
            {r.days} days until expiration · prepare from {longDate(r.prep)} ·{' '}
            {r.expired
              ? 'Already expired'
              : r.inWindow
                ? 'Inside the preparation window'
                : 'Outside the preparation window'}
          </p>
          <small className="panel-detail">Calendar-day planning only; it determines no validity.</small>
        </Panel>
      </div>
      <div className="comp-grid">
        <Panel title="Version impact planner">
          <div className="checkout-form">
            {num(vi.existing, (n) => setVi({ ...vi, existing: n }), 'Existing document instances')}
            {num(vi.review, (n) => setVi({ ...vi, review: n }), 'Review only')}
            {num(vi.resign, (n) => setVi({ ...vi, resign: n }), 'New signature workflow required')}
          </div>
          <p className="calc-result" role="status">
            {v.action} instances need action · {v.none} with no additional action assumed
          </p>
          <small className="panel-detail">
            Authorized reviewers decide amendment, notice and re-signing.
          </small>
        </Panel>
        <Panel title="Review capacity planner">
          <div className="checkout-form">
            {num(rc.existing, (n) => setRc({ ...rc, existing: n }), 'Existing review tasks')}
            {num(rc.incoming, (n) => setRc({ ...rc, incoming: n }), 'Expected incoming tasks')}
            {num(rc.minutes, (n) => setRc({ ...rc, minutes: n }), 'Average minutes per task')}
            {num(rc.reviewers, (n) => setRc({ ...rc, reviewers: n }), 'Available reviewers')}
            {num(rc.hours, (n) => setRc({ ...rc, hours: n }), 'Available hours per reviewer')}
          </div>
          <p className="calc-result" role="status">
            Demand {c.demand} h · capacity {c.capacity} h · shortfall {c.shortfall} h
            {c.ratio === null ? '' : ` · demand ${c.ratio}% of capacity`}
          </p>
          <small className="panel-detail">
            Uniform task time assumed; qualifications and complexity need review.
          </small>
        </Panel>
      </div>
      <Panel title="Retention, legal hold and archive" icon={<Archive size={18} />}>
        <label className="field">
          <span>Policy, hold or disposition reference</span>
          <input value={ref} onChange={(e) => setRef(e.target.value)} />
        </label>
        <ul className="supp-rows">
          {book.definitions.map((d) => (
            <li key={d.id}>
              <span>
                <b>{d.name}</b>
                <small>
                  {RECORD_LABEL[d.record]} · retention {d.retention ?? 'policy not verified'}
                  {d.hold ? ' · legal hold' : ''}
                </small>
              </span>
              <span className="asg-actions">
                {!d.retention && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!head}
                    onClick={() =>
                      act(
                        (b) => setRetention(b, d.id, ref, role, stamp()),
                        'Retention policy reference recorded.',
                      )
                    }
                  >
                    Record policy
                  </button>
                )}
                <button
                  type="button"
                  className="secondary"
                  disabled={!head}
                  onClick={() =>
                    act(
                      (b) => setHold(b, d.id, !d.hold, ref, role, stamp()),
                      d.hold ? 'Hold released.' : 'Legal hold placed.',
                    )
                  }
                >
                  {d.hold ? 'Release hold' : 'Place hold'}
                </button>
                {d.record === 'dispositionReview' ? (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!head}
                    onClick={() =>
                      act(
                        (b) => recordDisposition(b, d.id, ref, role, stamp()),
                        'Disposition recorded; nothing deleted here.',
                      )
                    }
                  >
                    Record disposition
                  </button>
                ) : (
                  d.record !== 'disposed' && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        act((b) => advanceRecord(b, d.id, role, stamp()), `${d.name}: records step recorded.`)
                      }
                    >
                      {d.record === 'active'
                        ? 'Mark inactive'
                        : d.record === 'inactive'
                          ? 'Archive'
                          : 'Open disposition review'}
                    </button>
                  )
                )}
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Retention is never hard-coded: it needs a verified policy. A legal hold overrides archive and
          disposition. Deleting a file, revoking access and lawful disposition are separate operations.
        </small>
      </Panel>
    </>
  );
}

const ACCESS: [string, string, string][] = [
  ['Requirement status', 'Shown', 'Shown'],
  ['Standard document contents', 'Shown', 'Shown'],
  [
    'Restricted evidence (medical administrative, financial, staff)',
    'Count and status only',
    'Count and status only',
  ],
  ['Clinical and safeguarding records', 'Not shown (restricted custodian)', 'Not shown'],
  ['Publish versions and requirements', 'Yes', 'No'],
  ['Record verification, acceptance and exemptions', 'Yes', 'No'],
  ['Record submissions and completeness', 'Yes', 'Yes'],
  ['Verify signing or consent authority', 'Yes', 'No'],
  ['Sign or consent for anyone', 'No (personal capacity only)', 'No'],
  ['Legal holds and disposition', 'Yes (recorded reference)', 'No'],
  ['Family document center', 'Planned (Parent Experience)', 'Planned'],
];
function Access() {
  return (
    <Panel title="Document access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Document access">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Information or action</th>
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
        Search, previews and summaries inherit the source restriction. External signing, storage and
        synchronization are not connected; integrations stay at reference level until separately authorized.
      </small>
    </Panel>
  );
}
