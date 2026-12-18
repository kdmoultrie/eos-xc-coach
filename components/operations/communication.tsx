'use client';
// 011-TA.7 Team Communication (EOS-TA-012), coach and staff side; nothing is sent. Command center with twelve
// independent dimensions, the inbox (membership-scoped, no history before joining, adult-to-minor private
// messaging restricted), audiences resolved from relationships, the composer with approval bound to version,
// audience and channels, the calendar with simulated-clock dispatch revalidation, delivery and
// acknowledgment tracking from simulated provider evidence, campaigns, safety and preferences, and access.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarClock,
  Gauge,
  Inbox,
  Lock,
  Megaphone,
  PenSquare,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { dollars } from '../../lib/operations/equipment';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  CATEGORY_LABEL,
  CHANNELS,
  CHANNEL_LABEL,
  CONV_LABEL,
  DISPATCH_LABEL,
  MSG_LABEL,
  ackPlan,
  ackStatus,
  addMember,
  approve,
  assignConversation,
  audienceLabel,
  audiencePlan,
  cancel,
  commDims,
  correct,
  createMessage,
  deliveryPlan,
  dispatchBlock,
  editMessage,
  exceptions,
  markSourceSuperseded,
  personName,
  publish,
  recordAck,
  recordEvidence,
  recurringPlan,
  reply,
  resolveAudience,
  resolveConversation,
  retry,
  returnToDraft,
  runSchedule,
  schedule,
  setMinorPolicy,
  setPersonFlag,
  setPreference,
  smsCost,
  startDirect,
  submitForReview,
  visiblePosts,
  type Audience,
  type Category,
  type Channel,
  type CommunicationBook,
  type DispatchState,
  type Message,
} from '../../lib/operations/communications';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';
import { StateNote, useParam } from './states';

type Tab =
  'command' | 'inbox' | 'audiences' | 'compose' | 'calendar' | 'delivery' | 'campaigns' | 'safety' | 'access';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['inbox', 'Inbox', Inbox],
  ['audiences', 'Audiences', Users],
  ['compose', 'Compose', PenSquare],
  ['calendar', 'Calendar', CalendarClock],
  ['delivery', 'Delivery', Send],
  ['campaigns', 'Campaigns', Megaphone],
  ['safety', 'Safety & preferences', ShieldCheck],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const GROUPS = ['Girls G1', 'Girls G2', 'Girls G3', 'Girls G4', 'Boys G1', 'Boys G2', 'Boys G3', 'Boys G4'];
type Act = (f: (b: CommunicationBook) => CommunicationBook, ok: string) => Promise<boolean>;
interface P {
  book: CommunicationBook;
  act: Act;
  role: string;
  actorId: string;
  stamp: () => { by: string; at: string };
}
const msgTone = (m: Message) =>
  m.state === 'published'
    ? 'ob-ok'
    : ['blocked', 'cancelled', 'corrected'].includes(m.state)
      ? 'ob-open'
      : m.state === 'draft'
        ? 'ob-na'
        : 'ob-review';
const when = (s: string | null, zone: string) =>
  s
    ? `${longDate(s.slice(0, 10))} ${s.slice(11, 16)} (${zone.split('/')[1].replace('_', ' ')} time)`
    : 'Not scheduled';

export function TeamCommunication() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [book, setBook] = useState<CommunicationBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => setBook(await repo.communications()), [repo]);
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
      <OperationsLayout current="communication">
        <p>Loading communication records…</p>
      </OperationsLayout>
    );
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveCommunications(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const p: P = { book, act, role: actor.role, actorId, stamp };
  return (
    <OperationsLayout current="communication">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Communication workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <p className="ops-context">
            Coach and staff side · nothing is sent; delivery evidence is simulated
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command book={book} go={go} />}
        {tab === 'inbox' && <InboxTab key={actorId} {...p} />}
        {tab === 'audiences' && <Audiences book={book} />}
        {tab === 'compose' && <Compose {...p} />}
        {tab === 'calendar' && <Calendar {...p} setMsg={setMsg} />}
        {tab === 'delivery' && <Delivery {...p} />}
        {tab === 'campaigns' && <Campaigns {...p} />}
        {tab === 'safety' && <Safety {...p} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Fictional people kept on this device. EOS prepares, approves and records messages; it sends nothing
          by email, SMS or push, and a message never changes the record it communicates.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Command({ book, go }: { book: CommunicationBook; go: (t: Tab) => void }) {
  const dims = commDims(book, TODAY);
  const ex = exceptions(book, TODAY);
  const acks = book.messages.filter((m) => m.state === 'published').map(ackStatus);
  const tiles: [string, number, Tab][] = [
    ['Draft messages', book.messages.filter((m) => m.state === 'draft').length, 'compose'],
    ['Awaiting approval', book.messages.filter((m) => m.state === 'review').length, 'compose'],
    ['Scheduled messages', book.messages.filter((m) => m.state === 'scheduled').length, 'calendar'],
    ['Open conversations', book.conversations.filter((c) => c.state !== 'resolved').length, 'inbox'],
    ['Acknowledgments pending', acks.reduce((n, a) => n + a.pending, 0), 'delivery'],
    ['Delivery exceptions', ex.length, 'delivery'],
  ];
  return (
    <>
      <Panel title="Communication operations" icon={<Gauge size={18} />} detail={longDate(TODAY)}>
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
      </Panel>
      <div className="comp-grid wide-left">
        <Panel title="Twelve communication dimensions" icon={<Gauge size={18} />}>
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
            Independent dimensions with their counting units. No composite score can establish that anyone
            received, understood or acted on a message, and message volume is not engagement.
          </small>
        </Panel>
        <Panel title="Needs attention">
          <ul className="supp-rows">
            {ex.map((e) => (
              <li key={e.id}>
                <span>
                  <b>{e.kind}</b>
                  <small>
                    {book.messages.find((m) => m.id === e.messageId)?.subject} · {e.detail}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <small className="panel-detail">Follow-up is for staff; no athlete or family is penalized.</small>
        </Panel>
      </div>
    </>
  );
}

function InboxTab({ book, act, role, actorId, stamp }: P) {
  const [viewRaw, setView] = useParam('view', 'all');
  const view = viewRaw as 'all' | 'needs' | 'mine';
  const mine = book.conversations.filter((c) => actorId in c.members);
  const list = mine.filter((c) =>
    view === 'needs' ? c.state === 'needsResponse' : view === 'mine' ? c.assigned === actorId : true,
  );
  const [sel, setSel] = useParam('conv', '');
  const cur = list.find((c) => c.id === sel) ?? list[0] ?? null;
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [ath, setAth] = useState('avery');
  const [withG, setWithG] = useState('');
  const [add, setAdd] = useState('');
  const head = role === 'head';
  const athletes = book.people.filter((p) => p.kind === 'athlete').slice(0, 12);
  const guardians = book.people.filter((p) => p.kind === 'guardian');
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel title="Conversations" icon={<Inbox size={18} />} detail={`${mine.length} you are a member of`}>
          <label className="field">
            <span>Show</span>
            <select value={view} onChange={(e) => setView(e.target.value as 'all')}>
              <option value="all">All conversations</option>
              <option value="needs">Needs response</option>
              <option value="mine">Assigned to me</option>
            </select>
          </label>
          <ul className="doc-queue">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" aria-pressed={cur?.id === c.id} onClick={() => setSel(c.id)}>
                  <span>
                    <b>{c.title}</b>
                    <small>
                      {CONV_LABEL[c.kind]} · {c.context}
                    </small>
                  </span>
                  <span
                    className={`ob-cell ${c.state === 'needsResponse' ? 'ob-review' : c.state === 'resolved' ? 'ob-na' : 'ob-ok'}`}
                  >
                    {c.state === 'needsResponse'
                      ? 'Needs response'
                      : c.state === 'resolved'
                        ? 'Resolved'
                        : 'Open'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <small className="panel-detail">
            Only conversations you are a member of appear. Joining a team does not open every past
            conversation.
          </small>
        </Panel>
        <Panel title="Start a conversation">
          <div className="checkout-form">
            <label className="field">
              <span>Conversation subject</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field">
              <span>Athlete</span>
              <select value={ath} onChange={(e) => setAth(e.target.value)}>
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Include guardian</span>
              <select value={withG} onChange={(e) => setWithG(e.target.value)}>
                <option value="">No guardian</option>
                {guardians.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="button"
            className="primary"
            onClick={() =>
              act(
                (b) => startDirect(b, actorId, withG ? [ath, withG] : [ath], title),
                'Conversation started with a verified guardian included.',
              )
            }
          >
            Start conversation
          </button>
          <small className="panel-detail">
            Private adult-to-minor messaging is restricted until the organization’s safeguards are verified
            (Safety &amp; preferences).
          </small>
        </Panel>
      </div>
      {cur ? (
        <Panel
          title={cur.title}
          icon={<Inbox size={18} />}
          detail={`${CONV_LABEL[cur.kind]} · ${cur.context}`}
        >
          <p className="ops-context">
            Members:{' '}
            {Object.keys(cur.members)
              .map((id) => personName(book, id))
              .join(', ')}{' '}
            · assigned to {cur.assigned ? personName(book, cur.assigned) : 'nobody'}
          </p>
          <ul className="conv-posts">
            {visiblePosts(cur, actorId).map((p, k) => (
              <li key={k}>
                <b>{personName(book, p.by)}</b>
                <small>{longDate(p.at.slice(0, 10))}</small>
                <span>{p.text}</span>
              </li>
            ))}
          </ul>
          {visiblePosts(cur, actorId).length < cur.posts.length && (
            <p className="ops-context">Earlier posts from before you joined are not shown.</p>
          )}
          <label className="field">
            <span>Reply to {cur.title}</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} />
          </label>
          <div className="exception-entry">
            <button
              type="button"
              className="primary"
              onClick={async () => {
                if (
                  await act(
                    (b) => reply(b, cur.id, actorId, text, stamp()),
                    'Reply recorded in EOS (nothing sent).',
                  )
                )
                  setText('');
              }}
            >
              Reply
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => act((b) => resolveConversation(b, cur.id), 'Conversation resolved.')}
            >
              Mark resolved
            </button>
            <label className="field">
              <span>Assign to</span>
              <select
                value={cur.assigned ?? ''}
                disabled={!head}
                onChange={(e) =>
                  act((b) => assignConversation(b, cur.id, e.target.value, role), 'Conversation assigned.')
                }
              >
                <option value="" disabled>
                  Choose
                </option>
                {['coach-head', 'coach-asst', 'staff-trainer']
                  .filter((id) => id in cur.members)
                  .map((id) => (
                    <option key={id} value={id}>
                      {personName(book, id)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              <span>Add member</span>
              <select value={add} disabled={!head} onChange={(e) => setAdd(e.target.value)}>
                <option value="">Choose</option>
                {['coach-head', 'coach-asst', 'staff-trainer']
                  .filter((id) => !(id in cur.members))
                  .map((id) => (
                    <option key={id} value={id}>
                      {personName(book, id)}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!head || !add}
              onClick={() =>
                act((b) => addMember(b, cur.id, add, role), 'Member added; earlier history stays hidden.')
              }
            >
              Add member
            </button>
          </div>
          {cur.kind === 'restricted' && (
            <small className="panel-detail">
              Restricted: minimum-necessary status only; clinical and safeguarding detail stays with its
              authority.
            </small>
          )}
        </Panel>
      ) : (
        <Panel title="Conversation">
          <StateNote kind="empty" title="No conversations in this view">
            Show all conversations, or start one from this page.
          </StateNote>
        </Panel>
      )}
    </div>
  );
}

function AudienceFields({ a, set, prefix }: { a: Audience; set: (a: Audience) => void; prefix: string }) {
  return (
    <fieldset className="group-picks">
      <legend>{prefix} audience</legend>
      <label className="field">
        <span>{prefix} team scope</span>
        <select
          value={a.groups === 'all' ? 'all' : (a.groups[0] ?? 'all')}
          onChange={(e) => set({ ...a, groups: e.target.value === 'all' ? 'all' : [e.target.value] })}
        >
          <option value="all">All groups</option>
          {GROUPS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>
      {(['athletes', 'families', 'staff'] as const).map((k) => (
        <label key={k} className="ack">
          <input type="checkbox" checked={a[k]} onChange={(e) => set({ ...a, [k]: e.target.checked })} />
          <span>
            {prefix} {k === 'families' ? 'authorized families' : k}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Audiences({ book }: { book: CommunicationBook }) {
  const [a, setA] = useState<Audience>({
    groups: 'all',
    athletes: true,
    families: true,
    staff: true,
    individuals: [],
  });
  const [cat, setCat] = useState<Category>('team');
  const r = resolveAudience(book, { audience: a, category: cat });
  const [pl, setPl] = useState({ athletes: 48, family: 62, staff: 8, dup: 5, excl: 4 });
  const ap = audiencePlan(pl.athletes, pl.family, pl.staff, pl.dup, pl.excl);
  const num = (v: number, on: (n: number) => void, label: string) => (
    <label key={label} className="field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        value={v}
        onChange={(e) => on(Math.max(0, Math.round(Number(e.target.value))))}
      />
    </label>
  );
  return (
    <div className="comp-grid wide-left">
      <Panel title="Audience builder" icon={<Users size={18} />} detail="Resolved from relationships">
        <AudienceFields a={a} set={setA} prefix="Builder" />
        <label className="field">
          <span>Purpose category</span>
          <select value={cat} onChange={(e) => setCat(e.target.value as Category)}>
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <p className="calc-result" role="status">
          {r.references} relationship references · {r.unique} unique people · {r.recipients.length} eligible ·{' '}
          {r.exclusions.length} excluded
        </p>
        {r.exclusions.length > 0 && (
          <ul className="supp-rows">
            {r.exclusions.map((e) => (
              <li key={e.id}>
                <span>
                  <b>{personName(book, e.id)}</b>
                  <small>Excluded: {e.reason}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
        <details className="audience-list">
          <summary>Show resolved recipients ({r.recipients.length})</summary>
          <ul className="supp-rows">
            {r.recipients.map((x) => (
              <li key={x.id}>
                <span>
                  <b>{personName(book, x.id)}</b>
                  <small>{x.via}</small>
                </span>
              </li>
            ))}
          </ul>
        </details>
        <small className="panel-detail">
          A guardian of two athletes is one person. Unverified relationships, inactive members and missing
          promotional consent are excluded with their reason. Publication resolves the audience again.
        </small>
      </Panel>
      <div>
        <Panel title="Audience planner">
          <div className="checkout-form">
            {num(pl.athletes, (n) => setPl({ ...pl, athletes: n }), 'Athlete membership references')}
            {num(pl.family, (n) => setPl({ ...pl, family: n }), 'Family relationship references')}
            {num(pl.staff, (n) => setPl({ ...pl, staff: n }), 'Staff references')}
            {num(pl.dup, (n) => setPl({ ...pl, dup: n }), 'Duplicate references')}
            {num(pl.excl, (n) => setPl({ ...pl, excl: n }), 'People excluded after review')}
          </div>
          <p className="calc-result" role="status">
            {ap.raw} references · {ap.unique} unique people · {ap.eligible} eligible audience
          </p>
          <small className="panel-detail">
            Arithmetic only; real resolution needs identities and authorization.
          </small>
        </Panel>
        <Panel title="Family and staff directory" detail="Contact details restricted">
          <ul className="supp-rows">
            {book.people
              .filter((p) => p.kind !== 'athlete')
              .map((p) => (
                <li key={p.id}>
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {p.kind === 'guardian'
                        ? `Family of ${p.athletes.map((x) => personName(book, x)).join(', ')} · relationship ${p.relationship}`
                        : 'Staff'}{' '}
                      · email {p.email === 'none' ? 'not on file' : p.email} · mobile{' '}
                      {p.sms === 'none' ? 'not on file' : p.sms}
                    </small>
                  </span>
                </li>
              ))}
          </ul>
          <small className="panel-detail">Addresses and numbers themselves are not shown.</small>
        </Panel>
      </div>
    </div>
  );
}

const EMPTY: Audience = { groups: 'all', athletes: true, families: true, staff: false, individuals: [] };
function MessageCard({
  m,
  book,
  act,
  role,
  stamp,
  onEdit,
}: P & { m: Message; onEdit: (m: Message) => void }) {
  const [ref, setRef] = useState('');
  const [at, setAt] = useState(m.sendAt ?? '2027-07-15T17:00');
  const [note, setNote] = useState('');
  const head = role === 'head';
  const r = resolveAudience(book, m);
  const block = ['approved', 'scheduled'].includes(m.state) ? dispatchBlock(book, m, TODAY) : null;
  return (
    <li className={['cancelled', 'corrected'].includes(m.state) ? 'cancelled' : undefined}>
      <span className="ob-head">
        <b>{m.subject}</b>
        <span className={`ob-cell ${msgTone(m)}`}>
          {MSG_LABEL[m.state]} · v{m.version}
        </span>
      </span>
      <span>
        {CATEGORY_LABEL[m.category]} · {audienceLabel(m.audience)} ·{' '}
        {m.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}
        {m.ackRequired ? ' · acknowledgment requested' : ''}
        {m.source
          ? ` · source ${m.source.pkg} ${m.source.ref}${m.source.superseded ? ' (superseded)' : ''}`
          : ''}
        {m.correctionOf ? ` · corrects ${m.correctionOf}` : ''}
      </span>
      <span>
        {m.state === 'published'
          ? `${m.snapshot!.recipients.length} recipients · ${m.dispatches.length} dispatches`
          : `Resolves now to ${r.recipients.length} people${r.exclusions.length ? `, ${r.exclusions.length} excluded` : ''}`}
        {m.approval ? ` · approved v${m.approval.version} to ${longDate(m.approval.expires)}` : ''}
        {m.state === 'scheduled' ? ` · ${when(m.sendAt, m.zone)}` : ''}
      </span>
      {block && <span className="avail-banner no">{block}</span>}
      <span className="exception-entry">
        {['draft', 'review', 'approved', 'scheduled', 'blocked'].includes(m.state) && (
          <button type="button" className="secondary" onClick={() => onEdit(m)}>
            Edit {m.subject}
          </button>
        )}
        {m.state === 'draft' && (
          <button
            type="button"
            className="primary"
            onClick={() => act((b) => submitForReview(b, m.id, stamp()), 'Submitted for approval.')}
          >
            Submit for approval
          </button>
        )}
        {m.state === 'review' && (
          <>
            <label className="field">
              <span>{m.subject}: review or authority reference</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => approve(b, m.id, ref, role, stamp(), TODAY),
                  `Approved v${m.version} with this audience and these channels.`,
                )
              }
            >
              Approve
            </button>
          </>
        )}
        {['review', 'approved', 'blocked'].includes(m.state) && (
          <>
            <label className="field">
              <span>{m.subject}: return note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => act((b) => returnToDraft(b, m.id, note, stamp()), 'Returned to draft.')}
            >
              Return to draft
            </button>
          </>
        )}
        {m.state === 'approved' && (
          <>
            <button
              type="button"
              className="primary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => publish(b, m.id, role, TODAY, stamp()),
                  'Published in EOS; dispatches queued. Nothing is sent from this review build.',
                )
              }
            >
              Publish now
            </button>
            <label className="field">
              <span>{m.subject}: send at (Eastern)</span>
              <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!head}
              onClick={() =>
                act(
                  (b) => schedule(b, m.id, at, role, stamp()),
                  'Scheduled; it will be revalidated before dispatch.',
                )
              }
            >
              Schedule
            </button>
          </>
        )}
        {m.source && !m.source.superseded && ['review', 'approved', 'scheduled'].includes(m.state) && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act(
                (b) => markSourceSuperseded(b, m.id, stamp()),
                'Source superseded: this message will not go out as written.',
              )
            }
          >
            Record source superseded
          </button>
        )}
        {['draft', 'review', 'approved', 'scheduled', 'blocked'].includes(m.state) && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              act((b) => cancel(b, m.id, 'Cancelled by staff', stamp()), 'Cancelled; nothing dispatched.')
            }
          >
            Cancel {m.subject}
          </button>
        )}
      </span>
    </li>
  );
}

function Compose(props: P) {
  const { book, act, stamp } = props;
  const [editing, setEditing] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [cat, setCat] = useState<Category>('practice');
  const [aud, setAud] = useState<Audience>(EMPTY);
  const [ch, setCh] = useState<Channel[]>(['inApp', 'email']);
  const [ack, setAck] = useState(false);
  const r = resolveAudience(book, { audience: aud, category: cat });
  const load = (m: Message) => {
    setEditing(m.id);
    setSubject(m.subject);
    setBody(m.body);
    setCat(m.category);
    setAud(m.audience);
    setCh([...m.channels]);
    setAck(m.ackRequired);
  };
  const reset = () => {
    setEditing(null);
    setSubject('');
    setBody('');
  };
  const list = [...book.messages].reverse();
  return (
    <div className="comp-grid wide-left">
      <Panel title="Messages" icon={<PenSquare size={18} />} detail={`${book.messages.length} records`}>
        <ul className="obs-log">
          {list.map((m) => (
            <MessageCard key={m.id} m={m} {...props} onEdit={load} />
          ))}
        </ul>
        <small className="panel-detail">
          Approval binds a version, its audience criteria and channels, and expires. Any material change makes
          a new version that needs approval again. Publication is not delivery.
        </small>
      </Panel>
      <Panel title={editing ? `Editing ${editing}` : 'Message composer'}>
        <div className="checkout-form">
          <label className="field">
            <span>Communication type</span>
            <select value={cat} disabled={!!editing} onChange={(e) => setCat(e.target.value as Category)}>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="field">
            <span>Message</span>
            <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
        </div>
        <AudienceFields a={aud} set={setAud} prefix="Message" />
        <fieldset className="group-picks">
          <legend>Proposed channels</legend>
          {CHANNELS.map((c) => (
            <label key={c} className="ack">
              <input
                type="checkbox"
                checked={ch.includes(c)}
                onChange={() => setCh(ch.includes(c) ? ch.filter((x) => x !== c) : [...ch, c])}
              />
              <span>{CHANNEL_LABEL[c]}</span>
            </label>
          ))}
          <label className="ack">
            <input
              type="checkbox"
              checked={ack}
              disabled={!!editing}
              onChange={(e) => setAck(e.target.checked)}
            />
            <span>Request explicit acknowledgment</span>
          </label>
        </fieldset>
        <div className="msg-preview">
          <b>{subject || 'Subject'}</b>
          <p>{body || 'Message preview'}</p>
          <small>
            {audienceLabel(aud)} · {r.recipients.length} people now ·{' '}
            {ch.map((c) => CHANNEL_LABEL[c]).join(', ') || 'no channel'}
          </small>
        </div>
        <div className="exception-entry">
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const ok = editing
                ? await act(
                    (b) => editMessage(b, editing, { subject, body, audience: aud, channels: ch }, stamp()),
                    'Saved. A material change makes a new version and any approval lapses.',
                  )
                : await act(
                    (b) =>
                      createMessage(
                        b,
                        { subject, body, category: cat, audience: aud, channels: ch, ackRequired: ack },
                        stamp(),
                      ),
                    'Draft saved; nothing is published or sent.',
                  );
              if (ok) reset();
            }}
          >
            {editing ? 'Save changes' : 'Save draft'}
          </button>
          {editing && (
            <button type="button" className="secondary" onClick={reset}>
              Stop editing
            </button>
          )}
        </div>
        <small className="panel-detail">
          Selecting a channel does not establish consent, a verified destination or provider availability:
          each recipient’s channels are checked at publication.
        </small>
      </Panel>
    </div>
  );
}

function Calendar({
  book,
  act,
  stamp,
  setMsg,
}: P & { setMsg: (m: { tone: 'ok' | 'error'; text: string }) => void }) {
  const [now, setNow] = useState('2027-07-14T08:00');
  const [rp, setRp] = useState({ weeks: 4, per: 2, recips: 80 });
  const rc = recurringPlan(rp.weeks, rp.per, rp.recips);
  const items = book.messages
    .filter((m) => m.sendAt || ['approved', 'review'].includes(m.state))
    .sort((a, b) => (a.sendAt ?? '9').localeCompare(b.sendAt ?? '9'));
  return (
    <div className="comp-grid wide-left">
      <Panel title="Communication calendar" icon={<CalendarClock size={18} />}>
        <ul className="supp-rows">
          {items.map((m) => (
            <li key={m.id}>
              <span>
                <b>{m.subject}</b>
                <small>
                  {when(m.sendAt, m.zone)} · {MSG_LABEL[m.state]}
                </small>
              </span>
              <span className={`ob-cell ${msgTone(m)}`}>{MSG_LABEL[m.state]}</span>
            </li>
          ))}
        </ul>
        <h4 className="practice-subhead">Simulated dispatch run</h4>
        <label className="field">
          <span>Simulated time (Eastern)</span>
          <input type="datetime-local" value={now} onChange={(e) => setNow(e.target.value)} />
        </label>
        <button
          type="button"
          className="primary"
          onClick={async () => {
            let text = '';
            await act((b) => {
              const r = runSchedule(b, now, stamp());
              text = r.results.length
                ? r.results
                    .map((x) => `${b.messages.find((m) => m.id === x.id)?.subject}: ${x.result}`)
                    .join(' · ')
                : 'Nothing due at this time.';
              return r.book;
            }, '');
            setMsg({ tone: 'ok', text });
          }}
        >
          Run scheduled dispatch
        </button>
        <small className="panel-detail">
          Each due message is revalidated first: an expired approval, changed audience or superseded source
          blocks it for review. Times keep their time zone. Nothing is sent.
        </small>
      </Panel>
      <Panel title="Recurring communication planner">
        <div className="checkout-form">
          {(
            [
              ['weeks', 'Planning duration (weeks)'],
              ['per', 'Messages per week'],
              ['recips', 'Estimated recipients per message'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="field">
              <span>{label}</span>
              <input
                type="number"
                min={0}
                value={rp[k]}
                onChange={(e) => setRp({ ...rp, [k]: Math.max(0, Math.round(Number(e.target.value))) })}
              />
            </label>
          ))}
        </div>
        <p className="calc-result" role="status">
          {rc.occurrences} message occurrences · {rc.instances} recipient-message instances
        </p>
        <small className="panel-detail">
          Each occurrence needs its own eligibility, approval and revalidation.
        </small>
      </Panel>
    </div>
  );
}

function Delivery({ book, act, stamp }: P) {
  const pub = book.messages.filter((m) => m.snapshot);
  const [id, setId] = useState(pub.find((m) => m.state === 'published')?.id ?? pub[0]?.id ?? '');
  const m = pub.find((x) => x.id === id);
  const [note, setNote] = useState('');
  const [dp, setDp] = useState({ d: 108, f: 4, u: 8 });
  const dpl = deliveryPlan(dp.d, dp.f, dp.u);
  const [ap, setAp] = useState({ req: 100, got: 76 });
  const apl = ackPlan(ap.req, ap.got);
  const [sp, setSp] = useState({ r: 100, n: 8, pct: 60, seg: 1, rate: 0.015 });
  const sc = smsCost(sp.r, sp.n, sp.pct, sp.seg, sp.rate);
  const ex = exceptions(book, TODAY);
  const next: Partial<Record<DispatchState, DispatchState[]>> = {
    queued: ['accepted', 'failed', 'unknown'],
    accepted: ['delivered', 'failed', 'unknown'],
    delivered: ['read'],
    unknown: ['delivered', 'failed'],
  };
  const st = m ? ackStatus(m) : null;
  const num = (v: number, on: (n: number) => void, label: string, step = 1) => (
    <label key={label} className="field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={step}
        value={v}
        onChange={(e) => on(Math.max(0, Number(e.target.value)))}
      />
    </label>
  );
  return (
    <>
      <div className="comp-grid wide-left">
        <Panel title="Delivery tracking" icon={<Send size={18} />} detail="Simulated provider evidence">
          <label className="field">
            <span>Published message</span>
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {pub.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.subject} ({MSG_LABEL[x.state]})
                </option>
              ))}
            </select>
          </label>
          {m && (
            <>
              <p className="ops-context">
                v{m.snapshot!.version} · {m.snapshot!.recipients.length} recipients · {m.dispatches.length}{' '}
                dispatches · {m.snapshot!.exclusions.length} exclusions
              </p>
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Dispatches">
                <table className="prescriptions">
                  <thead>
                    <tr>
                      <th scope="col">Recipient</th>
                      <th scope="col">Channel</th>
                      <th scope="col">Evidence</th>
                      <th scope="col">Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.dispatches.map((d) => {
                      const opts =
                        d.channel === 'inApp' && d.state === 'queued' ? ['delivered'] : (next[d.state] ?? []);
                      return (
                        <tr key={d.id}>
                          <th scope="row">{personName(book, d.personId)}</th>
                          <td>{CHANNEL_LABEL[d.channel]}</td>
                          <td>
                            {DISPATCH_LABEL[d.state]}
                            {d.attempts > 1 ? ` · attempt ${d.attempts}` : ''}
                          </td>
                          <td>
                            {m.state === 'published' && opts.length > 0 && (
                              <select
                                aria-label={`${personName(book, d.personId)} ${CHANNEL_LABEL[d.channel]} evidence`}
                                value=""
                                onChange={(e) =>
                                  act(
                                    (b) =>
                                      recordEvidence(b, m.id, d.id, e.target.value as DispatchState, stamp()),
                                    'Simulated evidence recorded.',
                                  )
                                }
                              >
                                <option value="">Record evidence</option>
                                {opts.map((o) => (
                                  <option key={o} value={o}>
                                    {DISPATCH_LABEL[o as DispatchState]}
                                  </option>
                                ))}
                              </select>
                            )}
                            {m.state === 'published' && ['failed', 'unknown'].includes(d.state) && (
                              <button
                                type="button"
                                className="secondary"
                                aria-label={`Retry ${personName(book, d.personId)} ${CHANNEL_LABEL[d.channel]}`}
                                onClick={() =>
                                  act(
                                    (b) => retry(b, m.id, d.id, stamp()),
                                    'Retry queued on the same dispatch record.',
                                  )
                                }
                              >
                                Retry
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <h4 className="practice-subhead">Exclusions</h4>
              <ul className="doc-history">
                {m.snapshot!.exclusions.map((e, k) => (
                  <li key={k}>
                    {personName(book, e.id)}: {e.reason}
                  </li>
                ))}
              </ul>
              {m.state === 'published' && (
                <div className="exception-entry">
                  <label className="field">
                    <span>Correction note</span>
                    <input value={note} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      act(
                        (b) => correct(b, m.id, note, stamp()),
                        'Correction drafted in Compose. Queued dispatches cancelled; delivered messages cannot be recalled.',
                      )
                    }
                  >
                    Prepare correction
                  </button>
                </div>
              )}
            </>
          )}
          <small className="panel-detail">
            Provider acceptance is not delivery; delivery is not reading; reading is not comprehension.
            Unknown is never counted as success. Retries are bounded and reuse the same dispatch record.
          </small>
        </Panel>
        <div>
          {m && st && m.ackRequired && (
            <Panel title="Acknowledgments" detail={`${st.received} of ${st.required} · v${m.version}`}>
              <ul className="supp-rows">
                {m.snapshot!.recipients.map((r) => {
                  const done = m.acks.some((a) => a.personId === r.id && a.version === m.version);
                  return (
                    <li key={r.id}>
                      <span>
                        <b>{personName(book, r.id)}</b>
                        <small>{done ? 'Acknowledged (recorded)' : 'Pending: not a refusal'}</small>
                      </span>
                      {!done && m.state === 'published' && (
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Record acknowledgment from ${personName(book, r.id)}`}
                          onClick={() =>
                            act(
                              (b) => recordAck(b, m.id, r.id, stamp()),
                              'Acknowledgment recorded for this version.',
                            )
                          }
                        >
                          Record acknowledgment
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <small className="panel-detail">
                An acknowledgment is not a signature, consent, payment agreement or clearance.
              </small>
            </Panel>
          )}
          <Panel title="Exceptions" detail={`${ex.length} open`}>
            <ul className="supp-rows">
              {ex.map((e) => (
                <li key={e.id}>
                  <span>
                    <b>{e.kind}</b>
                    <small>{e.detail}</small>
                  </span>
                </li>
              ))}
            </ul>
            <small className="panel-detail">
              No athlete or family is penalized for a failed or unanswered message.
            </small>
          </Panel>
        </div>
      </div>
      <div className="comp-grid">
        <Panel title="Delivery reconciliation planner">
          <div className="checkout-form">
            {num(dp.d, (n) => setDp({ ...dp, d: n }), 'Delivered dispatches')}
            {num(dp.f, (n) => setDp({ ...dp, f: n }), 'Failed dispatches')}
            {num(dp.u, (n) => setDp({ ...dp, u: n }), 'Unknown dispatches')}
          </div>
          <p className="calc-result" role="status">
            {dpl.total} dispatches · delivered {dpl.delivered ?? 0}% · failed {dpl.failed ?? 0}% · unknown{' '}
            {dpl.unknown ?? 0}%
          </p>
          <small className="panel-detail">Dispatches, not unique people reached.</small>
        </Panel>
        <Panel title="Acknowledgment coverage planner">
          <div className="checkout-form">
            {num(ap.req, (n) => setAp({ ...ap, req: n }), 'Recipients requiring acknowledgment')}
            {num(ap.got, (n) => setAp({ ...ap, got: n }), 'Valid acknowledgments received')}
          </div>
          <p className="calc-result" role="status">
            {apl.pending} pending · coverage{' '}
            {apl.coverage === null ? 'not applicable' : `${apl.coverage.toFixed(1)}%`}
          </p>
        </Panel>
        <Panel title="SMS cost scenario">
          <div className="checkout-form">
            {num(sp.r, (n) => setSp({ ...sp, r: n }), 'Estimated recipients')}
            {num(sp.n, (n) => setSp({ ...sp, n: n }), 'Messages per recipient')}
            {num(sp.pct, (n) => setSp({ ...sp, pct: n }), 'Recipients using SMS (%)')}
            {num(sp.seg, (n) => setSp({ ...sp, seg: n }), 'Segments per SMS')}
            {num(sp.rate, (n) => setSp({ ...sp, rate: n }), 'Assumed cost per segment ($)', 0.001)}
          </div>
          <p className="calc-result" role="status">
            {sc.segments} billable segments · {dollars(sc.cents)} estimated
          </p>
          <small className="panel-detail">
            Hypothetical rates, not quotations. Team Finance (TA-004) keeps financial authority.
          </small>
        </Panel>
      </div>
    </>
  );
}

function Campaigns({ book, act, stamp }: P) {
  return (
    <Panel title="Campaigns" icon={<Megaphone size={18} />} detail={`${book.campaigns.length} records`}>
      <ul className="obs-log">
        {book.campaigns.map((c) => (
          <li key={c.id}>
            <span className="ob-head">
              <b>{c.name}</b>
              <span className={`ob-cell ${c.purpose === 'operational' ? 'ob-ok' : 'ob-review'}`}>
                {c.purpose === 'operational' ? 'Operational' : 'Promotional: separate consent'}
              </span>
            </span>
            <ul className="supp-rows asg-list">
              {c.steps.map((s, k) => {
                const draft = book.messages.find((m) => m.campaign === `${c.id}:${k}`);
                return (
                  <li key={k}>
                    <span>
                      <b>
                        Week {s.week} · {s.title}
                      </b>
                      <small>{draft ? `${draft.id} · ${MSG_LABEL[draft.state]}` : 'No message yet'}</small>
                    </span>
                    {!draft && (
                      <button
                        type="button"
                        className="secondary"
                        aria-label={`Prepare draft for ${s.title}`}
                        onClick={() =>
                          act(
                            (b) =>
                              createMessage(
                                b,
                                {
                                  subject: `${c.name}: ${s.title}`,
                                  body: `${s.title}. Details to follow (draft).`,
                                  category: c.purpose === 'promotional' ? 'fundraising' : 'registration',
                                  audience: {
                                    groups: 'all',
                                    athletes: false,
                                    families: true,
                                    staff: /staff/.test(s.title),
                                    individuals: [],
                                  },
                                  channels: ['inApp', 'email'],
                                  ackRequired: false,
                                  campaign: `${c.id}:${k}`,
                                },
                                stamp(),
                              ),
                            'Campaign draft prepared in Compose with its own audience and approval.',
                          )
                        }
                      >
                        Prepare draft
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <small className="panel-detail">
        Each campaign message keeps its own audience, approval and delivery record. Team-administration
        consent never authorizes promotional or fundraising messages.
      </small>
    </Panel>
  );
}

const PREF_CATS: Category[] = ['team', 'practice', 'competition', 'registration', 'fundraising'];
function Safety({ book, act, role }: P) {
  const head = role === 'head';
  const [pid, setPid] = useState('G-avery');
  const p = book.people.find((x) => x.id === pid)!;
  return (
    <div className="comp-grid wide-left">
      <div>
        <Panel title="Minor safeguarding" icon={<ShieldCheck size={18} />}>
          <label className="field">
            <span>Adult-to-minor private messaging policy</span>
            <select
              value={book.minorDirect}
              disabled={!head}
              onChange={(e) =>
                act(
                  (b) => setMinorPolicy(b, e.target.value as 'restricted', role),
                  'Verified policy recorded.',
                )
              }
            >
              <option value="restricted">Restricted (default until safeguards verified)</option>
              <option value="guardianIncluded">Verified: allowed with a verified guardian included</option>
            </select>
          </label>
          <ul className="doc-history">
            <li>Group membership: authorized participants only.</li>
            <li>Guardian inclusion never exposes clinical or safeguarding communication.</li>
            <li>
              Safeguarding concerns route through the organization’s procedures; EOS makes no determination.
            </li>
            <li>Offboarding removes access; age transitions trigger an authority review (Documents).</li>
          </ul>
        </Panel>
        <Panel title="Emergency coordination" detail="No emergency alert has been issued">
          <ol className="doc-history">
            <li>Verify the authoritative notice (facility or institutional authority).</li>
            <li>Identify affected sessions and authorized relationships.</li>
            <li>Prepare instructions from current institutional procedures.</li>
            <li>Approval needs the designated emergency authority reference.</li>
            <li>Reconcile available delivery evidence; escalate through approved procedures.</li>
          </ol>
          <small className="panel-detail">
            EOS does not replace emergency services or institutional systems, and never issues an evacuation,
            all-clear or medical instruction on its own.
          </small>
        </Panel>
      </div>
      <Panel title="Communication preferences" detail="Recorded placeholders">
        <label className="field">
          <span>Person</span>
          <select value={pid} onChange={(e) => setPid(e.target.value)}>
            {book.people
              .filter((x) => x.kind !== 'athlete')
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Preferences">
          <table className="prescriptions compliance-matrix">
            <thead>
              <tr>
                <th scope="col">Category</th>
                {(['inApp', 'email', 'sms'] as Channel[]).map((c) => (
                  <th key={c} scope="col">
                    {CHANNEL_LABEL[c]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PREF_CATS.map((cat) => (
                <tr key={cat}>
                  <th scope="row">{CATEGORY_LABEL[cat]}</th>
                  {(['inApp', 'email', 'sms'] as Channel[]).map((c) => (
                    <td key={c}>
                      <input
                        type="checkbox"
                        aria-label={`${p.name} ${CATEGORY_LABEL[cat]} ${CHANNEL_LABEL[c]}`}
                        checked={(p.prefs[cat] ?? CHANNELS).includes(c)}
                        onChange={(e) => act((b) => setPreference(b, p.id, cat, c, e.target.checked), '')}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className="ack">
          <input
            type="checkbox"
            checked={p.promotional}
            onChange={(e) =>
              act(
                (b) => setPersonFlag(b, p.id, 'promotional', e.target.checked),
                'Promotional consent recorded.',
              )
            }
          />
          <span>Promotional communication consent (separate from team administration)</span>
        </label>
        <label className="ack">
          <input
            type="checkbox"
            checked={p.smsConsent}
            onChange={(e) =>
              act((b) => setPersonFlag(b, p.id, 'smsConsent', e.target.checked), 'SMS consent recorded.')
            }
          />
          <span>SMS consent</span>
        </label>
        <small className="panel-detail">
          Preferences, consent, verified contact ownership and required operational notices are separate.
          Changes apply to future dispatches only. Emergency channels follow verified institutional policy.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Compose drafts and record replies', 'Yes', 'Yes'],
  ['Approve, publish and schedule', 'Yes', 'No'],
  ['Conversations', 'Member conversations only', 'Member conversations only'],
  [
    'Restricted (sports medicine, safeguarding) conversations',
    'If a member; minimum necessary',
    'Not a member',
  ],
  ['Contact addresses and numbers', 'Verification status only', 'Verification status only'],
  ['Private messages with a minor', 'Restricted by policy', 'Restricted by policy'],
  ['Email, SMS and push providers', 'Not connected', 'Not connected'],
  ['Family and athlete inboxes', 'Planned (Parent and Athlete Experiences)', 'Planned'],
];
function Access() {
  return (
    <Panel title="Communication access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Communication access">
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
        Notification previews will carry no sensitive content. Attachments inherit the source document’s
        restrictions (Documents &amp; Agreements).
      </small>
    </Panel>
  );
}
