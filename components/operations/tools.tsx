'use client';
// 011-TA15.C Shared Operations tools (TA15-D014, D031–D064): Action Center, Operational Calendar, Operational
// Inbox, Workflow Center and search. Each reads the area records through useOpsInput, keeps only its own
// coordination records (action states, read marks, workflow steps) and links back to the source with a
// return route. Views are limited to the acting coach's delegated areas, with a count of what is withheld.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarDays, GitPullRequest, Inbox, ListTodo, Search as SearchIcon } from 'lucide-react';
import { RecordError } from '../../lib/operations/errors';
import { AREA_LABEL, type Area } from '../../lib/operations/home';
import { allowed, delegatedAreas, scoped, type Delegation } from '../../lib/operations/delegation';
import { withReturn } from '../../lib/operations/links';
import type { IntelInput } from '../../lib/operations/opsintel';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import {
  ACTION_LABEL,
  CAL_LABEL,
  INBOX_LABEL,
  TEMPLATES,
  WF_LABEL,
  ZONE,
  ackAction,
  ackInbox,
  actionItems,
  assignAction,
  blockAction,
  calendarItems,
  cancelAction,
  cancelWorkflow,
  collisions,
  completeAction,
  completeStep,
  finishWorkflow,
  inboxItems,
  isSnoozed,
  markRead,
  reassignStep,
  renewalCandidates,
  reopenAction,
  requestReview,
  rolloverPreview,
  search,
  snoozeAction,
  startAction,
  startWorkflow,
  weekDays,
  weekStart,
  type ActionItem,
  type ActionState,
  type CalStatus,
  type InboxCategory,
  type ToolsBook,
} from '../../lib/operations/tools';
import { STORE_BLOCKED } from '../planning/records';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { useOpsActor } from './delegation';
import { useOpsInput } from './input';
import { OperationsLayout } from './shared';
import { StateNote, useParam } from './states';

const TODAY = SNAPSHOT_DATE;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const areaName = (a: Area | null) => (a ? AREA_LABEL[a] : 'Coaching');
const AREAS = Object.keys(AREA_LABEL) as Area[];

interface Ctx {
  input: IntelInput;
  book: ToolsBook;
  act: (f: (b: ToolsBook) => ToolsBook, ok: string) => Promise<boolean>;
  actor: { id: string; role: string; name: string };
  deleg: Delegation;
  stamp: () => { by: string; at: string };
  here: string;
}

/** Shared frame for every tool: loading, Acting as, message, and the delegation context. */
function ToolFrame({
  current,
  title,
  children,
}: {
  current: string;
  title: string;
  children: (c: Ctx) => ReactNode;
}) {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const { input, blocked } = useOpsInput();
  const [book, setBook] = useState<ToolsBook | null>(null);
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const params = useSearchParams();
  const load = useCallback(async () => setBook(await repo.tools()), [repo]);
  useEffect(() => {
    void load();
  }, [load]);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId) ?? SAMPLE_COACHES[0];
  if (blocked)
    return (
      <OperationsLayout current={current}>
        <p className="muted-note">{STORE_BLOCKED}</p>
      </OperationsLayout>
    );
  if (!input || !book)
    return (
      <OperationsLayout current={current}>
        <p>Loading operations records…</p>
      </OperationsLayout>
    );
  const act = async (f: (b: ToolsBook) => ToolsBook, ok: string) => {
    try {
      const next = f(book);
      await repo.saveTools(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const q = params.toString();
  const ctx: Ctx = {
    input,
    book,
    act,
    actor,
    deleg: delegatedAreas(input.home, actor),
    stamp: () => ({ by: actor.id, at: new Date().toISOString() }),
    here: `/operations/${current === 'tools-search' ? 'search' : current.replace('tools-', '')}/${q ? `?${q}` : ''}`,
  };
  return (
    <OperationsLayout current={current}>
      <div className="comp-page ops">
        <div className="comp-controls">
          <p className="ops-context">
            {title} · shared tool · reads the area records and changes none of them
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {children(ctx)}
      </div>
    </OperationsLayout>
  );
}
function Withheld({ n }: { n: number }) {
  return n > 0 ? (
    <StateNote kind="restricted">
      {n} item{n === 1 ? '' : 's'} from areas not delegated to you {n === 1 ? 'is' : 'are'} not shown.
    </StateNote>
  ) : null;
}

// ---------- Action Center ----------

const ACTIVE: readonly ActionState[] = ['open', 'inProgress', 'blocked', 'review'];
const actionTone = (s: ActionState) =>
  s === 'completed' ? 'ob-ok' : s === 'cancelled' ? 'ob-na' : s === 'blocked' ? 'ob-open' : 'ob-review';

export function ActionCenter() {
  return (
    <ToolFrame current="tools-actions" title="Action Center">
      {(c) => <Actions {...c} />}
    </ToolFrame>
  );
}
function Actions({ input, book, act, actor, deleg, stamp, here }: Ctx) {
  const [state, setState] = useParam('state', 'active');
  const [area, setArea] = useParam('area', 'all');
  const [owner, setOwner] = useParam('owner', 'all');
  const [sel, setSel] = useParam('action', '');
  const all = actionItems(book, input);
  const sc = scoped(deleg, all, (i) => i.record.area);
  const list = sc.shown.filter(
    (i) =>
      (state === 'active'
        ? ACTIVE.includes(i.record.state) && !isSnoozed(i.record, TODAY)
        : state === 'snoozed'
          ? isSnoozed(i.record, TODAY) && ACTIVE.includes(i.record.state)
          : i.record.state === state) &&
      (area === 'all' || i.record.area === area) &&
      (owner === 'all' || i.record.owner === actor.id),
  );
  const cur = list.find((i) => i.record.key === sel) ?? list[0] ?? null;
  return (
    <div className="comp-grid wide-left">
      <Panel title="Actions" icon={<ListTodo size={18} />} detail={`${list.length} shown`}>
        <Withheld n={sc.withheld} />
        <div className="checkout-form">
          <label className="field">
            <span>Action state</span>
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="active">Open, in progress, blocked or in review</option>
              <option value="snoozed">Snoozed</option>
              {(Object.keys(ACTION_LABEL) as ActionState[]).map((s) => (
                <option key={s} value={s}>
                  {ACTION_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Area</span>
            <select value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="all">All areas</option>
              {AREAS.filter((a) => allowed(deleg, a)).map((a) => (
                <option key={a} value={a}>
                  {AREA_LABEL[a]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Owner</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="all">Everyone</option>
              <option value="me">Assigned to me</option>
            </select>
          </label>
        </div>
        <ul className="doc-queue">
          {list.map((i) => (
            <li key={i.record.key}>
              <button
                type="button"
                aria-pressed={cur?.record.key === i.record.key}
                onClick={() => setSel(i.record.key)}
              >
                <span>
                  <b>{i.record.title}</b>
                  <small>
                    {AREA_LABEL[i.record.area]} · {coach(i.record.owner)}
                    {i.record.due ? ` · due ${longDate(i.record.due)}` : ''}
                    {i.present ? '' : ' · source no longer observed'}
                  </small>
                </span>
                <span className={`ob-cell ${actionTone(i.record.state)}`}>
                  {ACTION_LABEL[i.record.state]}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!list.length && (
          <StateNote kind="empty" title="No actions in this view">
            Change the state, area or owner filter.
          </StateNote>
        )}
      </Panel>
      {cur ? (
        <ActionDetail
          key={cur.record.key}
          i={cur}
          book={book}
          act={act}
          actor={actor}
          deleg={deleg}
          stamp={stamp}
          here={here}
          input={input}
        />
      ) : (
        <Panel title="Action">
          <p className="ops-context">Choose an action.</p>
        </Panel>
      )}
    </div>
  );
}
function ActionDetail({ i, input, act, actor, deleg, stamp, here }: Ctx & { i: ActionItem }) {
  const r = i.record;
  const [note, setNote] = useState('');
  const [blockArea, setBlockArea] = useState<Area>('finance');
  const [reviewer, setReviewer] = useState(SAMPLE_COACHES.find((c) => c.id !== actor.id)?.id ?? 'coach-head');
  const [until, setUntil] = useState('');
  const isHead = actor.role === 'head';
  const open = ACTIVE.includes(r.state);
  return (
    <Panel title={r.title} icon={<ListTodo size={18} />} detail={AREA_LABEL[r.area]}>
      <dl className="dosage">
        <div>
          <dt>State</dt>
          <dd>
            {ACTION_LABEL[r.state]}
            {isSnoozed(r, TODAY) ? ` · snoozed until ${longDate(r.snoozeUntil!)}` : ''}
          </dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>
            {i.present
              ? 'Condition still observed in its area'
              : 'Condition no longer observed: review and complete or cancel'}
          </dd>
        </div>
        <div>
          <dt>Rule</dt>
          <dd>{i.rule ?? 'Source no longer reports this condition'}</dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{coach(r.owner)}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd>{r.due ? longDate(r.due) : 'No date recorded'}</dd>
        </div>
        {r.blocked && (
          <div>
            <dt>Blocked by</dt>
            <dd>
              {AREA_LABEL[r.blocked.area]} ({coach(r.blocked.owner)}): {r.blocked.note}
            </dd>
          </div>
        )}
        {r.review && (
          <div>
            <dt>Review</dt>
            <dd>Requested from {coach(r.review.to)}</dd>
          </div>
        )}
        {r.completion && (
          <div>
            <dt>Completion evidence</dt>
            <dd>
              {r.completion.evidence} · {coach(r.completion.by)}
              {i.present ? ' · the area still reports this condition' : ''}
            </dd>
          </div>
        )}
      </dl>
      {r.state === 'completed' && i.present && (
        <StateNote kind="restricted" title="Completed, not verified">
          Completing an action records what was done. The area still reports this condition until its own
          workflow resolves it.
        </StateNote>
      )}
      <div className="exception-entry">
        <Link className="secondary button-link" href={withReturn(r.href, here)}>
          Open in {AREA_LABEL[r.area]}
        </Link>
        {open && r.state !== 'inProgress' && (
          <button
            type="button"
            className="primary"
            onClick={() => act((b) => startAction(b, i, actor, deleg, stamp()), 'Action started.')}
          >
            Start
          </button>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() =>
            act((b) => ackAction(b, i, actor, deleg, stamp()), 'Acknowledged; the state is unchanged.')
          }
        >
          Acknowledge
        </button>
        {!open && (
          <button
            type="button"
            className="secondary"
            onClick={() => act((b) => reopenAction(b, i, actor, deleg, stamp()), 'Reopened.')}
          >
            Reopen
          </button>
        )}
      </div>
      {Object.keys(r.acks).length > 0 && (
        <p className="ops-context">Acknowledged by {Object.keys(r.acks).map(coach).join(', ')}</p>
      )}
      {open && (
        <>
          <label className="field">
            <span>Note or completion evidence</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="exception-entry">
            <button
              type="button"
              className="primary"
              onClick={() =>
                act(
                  (b) => completeAction(b, i, note, actor, deleg, stamp()),
                  'Completed with evidence; the source is not verified by this.',
                )
              }
            >
              Complete
            </button>
            <label className="field">
              <span>Blocked by area</span>
              <select value={blockArea} onChange={(e) => setBlockArea(e.target.value as Area)}>
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {AREA_LABEL[a]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) =>
                    blockAction(
                      b,
                      i,
                      {
                        area: blockArea,
                        owner:
                          input.home.assignments.find((z) => z.area === blockArea)?.owner ?? 'coach-head',
                        note,
                      },
                      actor,
                      deleg,
                      stamp(),
                    ),
                  'Blocked, with its source and accountable owner recorded.',
                )
              }
            >
              Mark blocked
            </button>
          </div>
          <div className="exception-entry">
            <label className="field">
              <span>Review by</span>
              <select value={reviewer} onChange={(e) => setReviewer(e.target.value)}>
                {SAMPLE_COACHES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => requestReview(b, i, reviewer, actor, deleg, stamp()),
                  'Review requested; it appears in their inbox.',
                )
              }
            >
              Request review
            </button>
            <label className="field">
              <span>Snooze until</span>
              <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => snoozeAction(b, i, until, TODAY, actor, deleg, stamp()),
                  'Snoozed; it returns on that date.',
                )
              }
            >
              Snooze
            </button>
          </div>
          <div className="exception-entry">
            <label className="field">
              <span>Assign to</span>
              <select
                value={r.owner}
                disabled={!isHead}
                onChange={(e) => act((b) => assignAction(b, i, e.target.value, actor, stamp()), 'Assigned.')}
              >
                {SAMPLE_COACHES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!isHead}
              onClick={() => act((b) => cancelAction(b, i, note, actor, stamp()), 'Cancelled; history kept.')}
            >
              Cancel action
            </button>
          </div>
        </>
      )}
      <small className="panel-detail">
        One action per source condition. Completing it does not verify, approve or resolve anything in the
        area; the area’s own workflow does.
      </small>
    </Panel>
  );
}

// ---------- Operational Calendar ----------

const calTone = (s: CalStatus) =>
  s === 'confirmed' ? 'ob-ok' : s === 'cancelled' ? 'ob-na' : s === 'changed' ? 'ob-open' : 'ob-review';

export function OperationalCalendar() {
  return (
    <ToolFrame current="tools-calendar" title="Operational Calendar">
      {(c) => <CalendarView {...c} />}
    </ToolFrame>
  );
}
function CalendarView({ input, deleg, here }: Ctx) {
  const [view, setView] = useParam('view', 'list');
  const [week, setWeek] = useParam('week', weekStart(TODAY));
  const [status, setStatus] = useParam('status', 'all');
  const from = view === 'week' ? week : TODAY;
  const to =
    view === 'week'
      ? weekDays(week)[6]
      : new Date(Date.parse(`${TODAY}T00:00:00Z`) + 45 * 86400000).toISOString().slice(0, 10);
  const sc = scoped(deleg, calendarItems(input, from, to), (i) => i.area);
  const items = sc.shown.filter((i) => status === 'all' || i.status === status);
  const col = collisions(sc.shown);
  const shift = (n: number) =>
    setWeek(new Date(Date.parse(`${week}T00:00:00Z`) + n * 7 * 86400000).toISOString().slice(0, 10));
  const row = (i: (typeof items)[number]) => (
    <li key={i.key}>
      <span>
        <b>
          <Link href={withReturn(i.href, here)}>{i.title}</Link>
        </b>
        <small>
          {i.start ? `${i.start}${i.end ? `–${i.end}` : ''} · ` : ''}
          {i.source}
          {i.resource ? ` · ${i.resource}` : ''}
        </small>
      </span>
      <span className={`ob-cell ${calTone(i.status)}`}>{CAL_LABEL[i.status]}</span>
    </li>
  );
  return (
    <div className="comp-grid wide-left">
      <Panel
        title="Operational calendar"
        icon={<CalendarDays size={18} />}
        detail={`Times in ${ZONE.replace('_', ' ')} (Eastern)`}
      >
        <Withheld n={sc.withheld} />
        <div className="checkout-form">
          <label className="field">
            <span>Calendar view</span>
            <select value={view} onChange={(e) => setView(e.target.value)}>
              <option value="list">Next 45 days (list)</option>
              <option value="week">Week</option>
            </select>
          </label>
          <label className="field">
            <span>Item status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All statuses</option>
              {(Object.keys(CAL_LABEL) as CalStatus[]).map((s) => (
                <option key={s} value={s}>
                  {CAL_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {view === 'week' && (
          <div className="exception-entry">
            <button type="button" className="secondary" onClick={() => shift(-1)}>
              Previous week
            </button>
            <span className="ops-context">Week of {longDate(week)}</span>
            <button type="button" className="secondary" onClick={() => shift(1)}>
              Next week
            </button>
          </div>
        )}
        {view === 'week' ? (
          <ol className="cal-week">
            {weekDays(week).map((d) => (
              <li key={d} aria-current={d === TODAY ? 'date' : undefined}>
                <h4>{longDate(d)}</h4>
                <ul className="supp-rows">{items.filter((i) => i.date === d).map(row)}</ul>
                {!items.some((i) => i.date === d) && (
                  <small className="panel-detail">Nothing scheduled</small>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <ol className="cal-list">
            {[...new Set(items.map((i) => i.date))].map((d) => (
              <li key={d}>
                <h4>{longDate(d)}</h4>
                <ul className="supp-rows">{items.filter((i) => i.date === d).map(row)}</ul>
              </li>
            ))}
          </ol>
        )}
        {!items.length && (
          <StateNote kind="empty" title="Nothing in this period">
            Choose another week or status.
          </StateNote>
        )}
        <small className="panel-detail">
          Items come from their source records with their status: proposed, tentative, confirmed, changed or
          cancelled. Reminders and calendar export are not connected in this build.
        </small>
      </Panel>
      <Panel title="Collisions" detail={`${col.length} found`}>
        <ul className="supp-rows">
          {col.map((c) => (
            <li key={`${c.a.key}-${c.b.key}`}>
              <span>
                <b>{c.a.resource}</b>
                <small>
                  {longDate(c.a.date)}: {c.a.title} ({c.a.start}–{c.a.end}) and {c.b.title} ({c.b.start}–
                  {c.b.end}) overlap {c.minutes} min
                </small>
              </span>
            </li>
          ))}
        </ul>
        {!col.length && (
          <StateNote kind="empty" title="No collisions in this period">
            No two items use the same resource at the same time.
          </StateNote>
        )}
        <small className="panel-detail">
          Collisions are shown for review; nothing is cancelled automatically.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Operational Inbox ----------

export function OperationalInbox() {
  return (
    <ToolFrame current="tools-inbox" title="Operational Inbox">
      {(c) => <InboxView {...c} />}
    </ToolFrame>
  );
}
function InboxView({ input, book, act, actor, deleg, here }: Ctx) {
  const [cat, setCat] = useParam('category', 'all');
  const [sev, setSev] = useParam('severity', 'all');
  const [unread, setUnread] = useParam('unread', 'all');
  const [mine, setMine] = useParam('mine', 'all');
  const [sel, setSel] = useParam('item', '');
  const read = book.read[actor.id] ?? {};
  const acked = book.acked[actor.id] ?? {};
  const sc = scoped(deleg, inboxItems(book, input, actor.id), (i) => i.area);
  const list = sc.shown.filter(
    (i) =>
      (cat === 'all' || i.category === cat) &&
      (sev === 'all' || i.severity === sev) &&
      (unread === 'all' || !read[i.key]) &&
      (mine === 'all' || i.mine),
  );
  const cur = list.find((i) => i.key === sel) ?? null;
  const unreadN = sc.shown.filter((i) => !read[i.key]).length;
  return (
    <div className="comp-grid wide-left">
      <Panel title="Operational inbox" icon={<Inbox size={18} />} detail={`${unreadN} unread`}>
        <Withheld n={sc.withheld} />
        <div className="checkout-form">
          <label className="field">
            <span>Category</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="all">All categories</option>
              {(Object.keys(INBOX_LABEL) as InboxCategory[]).map((k) => (
                <option key={k} value={k}>
                  {INBOX_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Severity</span>
            <select value={sev} onChange={(e) => setSev(e.target.value)}>
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="timeSensitive">Time-sensitive</option>
              <option value="normal">Normal</option>
            </select>
          </label>
          <label className="field">
            <span>Read state</span>
            <select value={unread} onChange={(e) => setUnread(e.target.value)}>
              <option value="all">Read and unread</option>
              <option value="unread">Unread only</option>
            </select>
          </label>
          <label className="field">
            <span>Owner</span>
            <select value={mine} onChange={(e) => setMine(e.target.value)}>
              <option value="all">Everyone</option>
              <option value="mine">Mine</option>
            </select>
          </label>
        </div>
        <ul className="doc-queue inbox-list">
          {list.map((i) => (
            <li key={i.key} className={read[i.key] ? undefined : 'unread'}>
              <button
                type="button"
                aria-pressed={cur?.key === i.key}
                onClick={() => {
                  setSel(i.key);
                  if (!read[i.key])
                    void act((b) => markRead(b, actor.id, i.key, true, new Date().toISOString()), '');
                }}
              >
                <span>
                  <b>
                    {read[i.key] ? '' : 'Unread · '}
                    {i.title}
                  </b>
                  <small>
                    {INBOX_LABEL[i.category]} · {areaName(i.area)}
                    {i.resolved ? ' · resolved' : ''}
                  </small>
                </span>
                <span
                  className={`ob-cell ${i.severity === 'critical' ? 'ob-open' : i.severity === 'timeSensitive' ? 'ob-review' : 'ob-na'}`}
                >
                  {i.severity === 'critical'
                    ? 'Critical'
                    : i.severity === 'timeSensitive'
                      ? 'Time-sensitive'
                      : 'Normal'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!list.length && (
          <StateNote kind="empty" title="Nothing in this view">
            Change the filters to see more.
          </StateNote>
        )}
      </Panel>
      {cur ? (
        <Panel title={cur.title} icon={<Inbox size={18} />} detail={INBOX_LABEL[cur.category]}>
          <p>{cur.detail}</p>
          <dl className="dosage">
            <div>
              <dt>Read</dt>
              <dd>{read[cur.key] ? 'Read' : 'Unread'}</dd>
            </div>
            <div>
              <dt>Acknowledged</dt>
              <dd>{acked[cur.key] ? 'Acknowledged' : 'Not acknowledged'}</dd>
            </div>
            <div>
              <dt>Resolved</dt>
              <dd>{cur.resolved ? 'Resolved in its area' : 'Open in its area'}</dd>
            </div>
          </dl>
          <div className="exception-entry">
            <Link className="secondary button-link" href={withReturn(cur.href, here)}>
              Open source
            </Link>
            <button
              type="button"
              className="secondary"
              onClick={() => act((b) => markRead(b, actor.id, cur.key, false, ''), 'Marked unread.')}
            >
              Mark unread
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() =>
                act(
                  (b) => ackInbox(b, actor.id, cur.key, new Date().toISOString()),
                  'Acknowledged; it stays open in its area.',
                )
              }
            >
              Acknowledge
            </button>
          </div>
          <small className="panel-detail">
            Read, acknowledged and resolved are separate. Only the source area resolves an item.
          </small>
        </Panel>
      ) : (
        <Panel title="Inbox item">
          <p className="ops-context">Choose an item; opening it marks it read.</p>
        </Panel>
      )}
    </div>
  );
}

// ---------- Workflow Center ----------

export function WorkflowCenter() {
  return (
    <ToolFrame current="tools-workflows" title="Workflow Center">
      {(c) => <Workflows {...c} />}
    </ToolFrame>
  );
}
function Workflows({ input, book, act, actor, deleg, stamp, here }: Ctx) {
  const [sel, setSel] = useParam('wf', '');
  const [reason, setReason] = useState('');
  const [owner, setOwner] = useState('coach-asst');
  const [due, setDue] = useState('');
  const isHead = actor.role === 'head';
  const cand = allowed(deleg, 'documents') ? renewalCandidates(input) : [];
  const pv = rolloverPreview(input);
  const visible = book.workflows.filter(
    (w) => isHead || w.steps.some((s) => s.owner === actor.id || allowed(deleg, s.area)),
  );
  const cur = visible.find((w) => w.id === sel) ?? visible[0] ?? null;
  return (
    <>
      <div className="comp-grid">
        <Panel
          title={`${TEMPLATES.rollover.name} v${TEMPLATES.rollover.version}`}
          icon={<GitPullRequest size={18} />}
          detail={TEMPLATES.rollover.trigger}
        >
          <h4 className="practice-subhead">Impact preview</h4>
          <ul className="supp-rows">
            {pv.carry.map((c) => (
              <li key={c.label}>
                <span>{c.label}</span>
                <b>{c.n}</b>
              </li>
            ))}
          </ul>
          <h4 className="practice-subhead">Never carried forward</h4>
          <ul className="supp-rows">
            {pv.excluded.map((c) => (
              <li key={c.label}>
                <span>{c.label}</span>
                <b>{c.n}</b>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="primary"
            disabled={!isHead}
            onClick={async () => {
              if (
                await act(
                  (b) => startWorkflow(b, 'rollover', null, input, actor, stamp()),
                  'Draft rollover started; review requests go to each owner. No record changes.',
                )
              )
                setSel('WF-rollover-season-2027');
            }}
          >
            Start draft rollover
          </button>
          <small className="panel-detail">
            {TEMPLATES.rollover.approval}. Historical approvals and expired credentials never carry forward.
          </small>
        </Panel>
        <Panel
          title={`${TEMPLATES.renewal.name} v${TEMPLATES.renewal.version}`}
          icon={<GitPullRequest size={18} />}
          detail="Started from a source event"
        >
          <p className="ops-context">{TEMPLATES.renewal.trigger}.</p>
          <ul className="supp-rows">
            {cand.map((c) => (
              <li key={c.ref}>
                <span>
                  <b>{c.title}</b>
                </span>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Start renewal exception for ${c.title}`}
                  onClick={async () => {
                    if (
                      await act(
                        (b) => startWorkflow(b, 'renewal', c, input, actor, stamp()),
                        'Renewal exception started.',
                      )
                    )
                      setSel(`WF-renewal-${c.ref}`);
                  }}
                >
                  Start
                </button>
              </li>
            ))}
          </ul>
          {!cand.length && (
            <StateNote kind="empty" title="No source events">
              No accepted evidence expires within 30 days without a renewal, or Documents is not delegated to
              you.
            </StateNote>
          )}
        </Panel>
      </div>
      <div className="comp-grid wide-left">
        <Panel title="Workflows" detail={`${visible.length} records`}>
          <ul className="doc-queue">
            {visible.map((w) => (
              <li key={w.id}>
                <button type="button" aria-pressed={cur?.id === w.id} onClick={() => setSel(w.id)}>
                  <span>
                    <b>{TEMPLATES[w.template].name}</b>
                    <small>
                      {w.id}
                      {w.source ? ` · ${w.source.title}` : ''}
                    </small>
                  </span>
                  <span
                    className={`ob-cell ${w.state === 'complete' ? 'ob-ok' : w.state === 'exception' ? 'ob-open' : w.state === 'cancelled' ? 'ob-na' : 'ob-review'}`}
                  >
                    {WF_LABEL[w.state]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!visible.length && (
            <StateNote kind="empty" title="No workflows yet">
              Start one from a template above.
            </StateNote>
          )}
        </Panel>
        {cur ? (
          <Panel
            title={`${TEMPLATES[cur.template].name} · v${cur.version}`}
            icon={<GitPullRequest size={18} />}
            detail={WF_LABEL[cur.state]}
          >
            <ol className="wf-steps">
              {cur.steps.map((s) => (
                <li key={s.id} className={`wf-${s.status}`}>
                  <b>{s.title}</b>
                  <small>
                    {areaName(s.area)} · {coach(s.owner)}
                    {s.due ? ` · due ${longDate(s.due)}` : ''} ·{' '}
                    {s.status === 'intervention'
                      ? `Needs manual intervention: ${s.note}`
                      : s.status === 'done'
                        ? 'Done'
                        : s.status === 'active'
                          ? 'Current step'
                          : 'Pending'}
                  </small>
                </li>
              ))}
            </ol>
            {!['complete', 'cancelled', 'review'].includes(cur.state) && (
              <div className="exception-entry">
                <button
                  type="button"
                  className="primary"
                  onClick={() => act((b) => completeStep(b, cur.id, input, actor, stamp()), 'Step recorded.')}
                >
                  Complete current step
                </button>
                {cur.source && (
                  <Link
                    className="secondary button-link"
                    href={withReturn('/operations/documents/?tab=lifecycle', here)}
                  >
                    Open Documents
                  </Link>
                )}
              </div>
            )}
            {cur.state === 'review' && (
              <button
                type="button"
                className="primary"
                disabled={!isHead}
                onClick={() => act((b) => finishWorkflow(b, cur.id, actor, stamp()), 'Workflow closed.')}
              >
                Close workflow
              </button>
            )}
            {!['complete', 'cancelled'].includes(cur.state) && (
              <div className="exception-entry">
                <label className="field">
                  <span>Reassign current step to</span>
                  <select value={owner} disabled={!isHead} onChange={(e) => setOwner(e.target.value)}>
                    {SAMPLE_COACHES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>New due date</span>
                  <input
                    type="date"
                    value={due}
                    disabled={!isHead}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={!isHead}
                  onClick={() => {
                    const st = cur.steps.find((s) => s.status === 'active' || s.status === 'intervention');
                    return act(
                      (b) => reassignStep(b, cur.id, st?.id ?? '', owner, due, actor, stamp()),
                      'Step changed; recorded in the history.',
                    );
                  }}
                >
                  Change step
                </button>
                <label className="field">
                  <span>Cancellation reason</span>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={!isHead}
                  onClick={() =>
                    act((b) => cancelWorkflow(b, cur.id, reason, actor, stamp()), 'Workflow cancelled.')
                  }
                >
                  Cancel workflow
                </button>
              </div>
            )}
            <h4 className="practice-subhead">History</h4>
            <ul className="doc-history">
              {cur.history.map((h, k) => (
                <li key={k}>
                  {h.action}
                  {h.note ? `: ${h.note}` : ''} · {coach(h.by)}
                </li>
              ))}
            </ul>
            <small className="panel-detail">
              Workflows send review requests to the owning area and never change its decisions. A prerequisite
              is checked against the source records; if it is not met the step needs manual intervention.
            </small>
          </Panel>
        ) : (
          <Panel title="Workflow">
            <p className="ops-context">Choose a workflow.</p>
          </Panel>
        )}
      </div>
    </>
  );
}

// ---------- Search ----------

export function OperationsSearch() {
  return (
    <ToolFrame current="tools-search" title="Search">
      {(c) => <SearchView {...c} />}
    </ToolFrame>
  );
}
function SearchView({ input, book, deleg, here }: Ctx) {
  const [q, setQ] = useParam('q', '');
  const [text, setText] = useState(q);
  const hits = search(q, input, book, deleg);
  const groups = [...new Set(hits.map((h) => h.group))];
  return (
    <Panel title="Search Operations" icon={<SearchIcon size={18} />} detail="Names, titles and states only">
      <form
        className="exception-entry"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(text.trim());
        }}
      >
        <label className="field">
          <span>Search for</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="submit" className="primary">
          Search
        </button>
      </form>
      {q && (
        <p className="calc-result" role="status">
          {hits.length} result{hits.length === 1 ? '' : 's'} for “{q}”
        </p>
      )}
      {groups.map((g) => (
        <section key={g} className="search-group">
          <h4 className="practice-subhead">{g}</h4>
          <ul className="supp-rows">
            {hits
              .filter((h) => h.group === g)
              .map((h, k) => (
                <li key={k}>
                  <span>
                    <b>
                      <Link href={withReturn(h.href, here)}>{h.title}</Link>
                    </b>
                    <small>
                      {h.summary} · {areaName(h.area)}
                    </small>
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {q && !hits.length && (
        <StateNote kind="empty" title="No results">
          Search covers names, titles and states in areas delegated to you; clinical, financial, contact and
          document contents are never searched.
        </StateNote>
      )}
      <small className="panel-detail">
        Results respect delegation: areas not delegated to you are never searched or shown.
      </small>
    </Panel>
  );
}
