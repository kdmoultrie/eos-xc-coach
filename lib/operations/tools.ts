// 011-TA15.C Shared Operations tools (TA15-D014, D031–D064): Action Center, Operational Calendar, Operational
// Inbox, Workflow Center and search, built over the records the areas already keep. Each tool references
// its source and never changes it: completing an action verifies nothing, a calendar collision cancels
// nothing, reading an alert resolves nothing, and a workflow sends review requests to the owning area
// instead of changing its decisions. Every view is limited to the acting coach's delegated areas.
// Fictional, browser-only review build; reminders and calendar export are not connected (D045, D050).
import { RecordError } from './errors';
import { allowed, type Delegation } from './delegation';
import { AREA_LABEL, opsPriorities, type Area, type OpsPriority } from './home';
import type { IntelInput } from './opsintel';
import { resourceOf } from './facilities';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}
const need = (v: string, code: string, msg: string) => {
  if (!v.trim()) throw new RecordError(code, msg);
};
function addDays(date: string, n: number) {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export interface Actor {
  readonly id: string;
  readonly role: string;
}
const mayAct = (actor: Actor, deleg: Delegation, area: Area | null) => {
  if (!allowed(deleg, area))
    throw new RecordError(
      'tools.delegation',
      `${area ? AREA_LABEL[area] : 'This area'} is not delegated to you.`,
    );
};
const head = (actor: Actor, what: string) => {
  if (actor.role !== 'head')
    throw new RecordError('tools.role', `Only the head coach ${what} in this review build.`);
};

// ---------- Action Center (D034–D040) ----------

export type ActionState = 'open' | 'inProgress' | 'blocked' | 'review' | 'completed' | 'cancelled';
export const ACTION_LABEL: Readonly<Record<ActionState, string>> = {
  open: 'Open',
  inProgress: 'In progress',
  blocked: 'Blocked',
  review: 'In review',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export interface ActionRecord {
  /** Stable source and policy key: one action per source condition (D040). */
  readonly key: string;
  readonly area: Area;
  readonly title: string;
  readonly href: string;
  readonly owner: string;
  readonly due: string | null;
  readonly state: ActionState;
  readonly blocked: { readonly area: Area; readonly owner: string; readonly note: string } | null;
  readonly review: (Stamp & { readonly to: string }) | null;
  readonly snoozeUntil: string | null;
  readonly completion: (Stamp & { readonly evidence: string }) | null;
  readonly acks: Readonly<Record<string, string>>;
  readonly history: readonly Event[];
}
export interface ActionItem {
  readonly record: ActionRecord;
  /** The source condition is still observed in its area. */
  readonly present: boolean;
  readonly level: OpsPriority['level'] | null;
  readonly rule: string | null;
  /** True until someone acts: nothing is stored for an untouched action. */
  readonly virtual: boolean;
}
export const actionKey = (p: Pick<OpsPriority, 'area' | 'id'>) => `${p.area}:${p.id}`;

/** One action per source condition; untouched actions are derived, records exist once someone acts. */
export function actionItems(t: ToolsBook, x: IntelInput): ActionItem[] {
  const ps = opsPriorities(x, x.home);
  const owner = (a: Area) => x.home.assignments.find((z) => z.area === a)?.owner ?? 'coach-head';
  const seen = new Set<string>();
  const out: ActionItem[] = [];
  for (const p of ps) {
    const key = actionKey(p);
    if (seen.has(key)) continue;
    seen.add(key);
    const rec = t.actions[key];
    out.push({
      record: rec
        ? { ...rec, title: p.title, href: p.href, due: rec.due ?? p.due }
        : {
            key,
            area: p.area,
            title: p.title,
            href: p.href,
            owner: owner(p.area),
            due: p.due,
            state: 'open',
            blocked: null,
            review: null,
            snoozeUntil: null,
            completion: null,
            acks: {},
            history: [],
          },
      present: true,
      level: p.level,
      rule: p.rule,
      virtual: !rec,
    });
  }
  for (const rec of Object.values(t.actions))
    if (!seen.has(rec.key) && !['completed', 'cancelled'].includes(rec.state))
      out.push({ record: rec, present: false, level: null, rule: null, virtual: false });
  return out;
}

function putAction(t: ToolsBook, r: ActionRecord, action: string, s: Stamp, note?: string): ToolsBook {
  return {
    ...t,
    actions: { ...t.actions, [r.key]: { ...r, history: [...r.history, { action, note, ...s }] } },
  };
}
const openStates: readonly ActionState[] = ['open', 'inProgress', 'blocked', 'review'];

export function startAction(t: ToolsBook, item: ActionItem, actor: Actor, deleg: Delegation, s: Stamp) {
  mayAct(actor, deleg, item.record.area);
  if (!['open', 'blocked', 'review'].includes(item.record.state))
    throw new RecordError('act.state', 'Only an open, blocked or in-review action is started.');
  return putAction(t, { ...item.record, state: 'inProgress', blocked: null, review: null }, 'Started', s);
}
/** A block names its source and accountable owner (D039). */
export function blockAction(
  t: ToolsBook,
  item: ActionItem,
  b: { area: Area; owner: string; note: string },
  actor: Actor,
  deleg: Delegation,
  s: Stamp,
) {
  mayAct(actor, deleg, item.record.area);
  need(b.note, 'act.block', 'Say what is blocking it.');
  if (!openStates.includes(item.record.state)) throw new RecordError('act.state', 'This action is closed.');
  return putAction(
    t,
    { ...item.record, state: 'blocked', blocked: { ...b, note: b.note.trim() } },
    'Blocked',
    s,
    `${AREA_LABEL[b.area]}: ${b.note.trim()}`,
  );
}
export function requestReview(
  t: ToolsBook,
  item: ActionItem,
  to: string,
  actor: Actor,
  deleg: Delegation,
  s: Stamp,
) {
  mayAct(actor, deleg, item.record.area);
  if (to === actor.id) throw new RecordError('act.review', 'Ask someone else to review.');
  if (!openStates.includes(item.record.state)) throw new RecordError('act.state', 'This action is closed.');
  return putAction(t, { ...item.record, state: 'review', review: { to, ...s } }, 'Review requested', s, to);
}
/**
 * Completion needs evidence (D035) and is not verification (D037): if the source condition is still observed,
 * the action shows completed while the area still reports the condition.
 */
export function completeAction(
  t: ToolsBook,
  item: ActionItem,
  evidence: string,
  actor: Actor,
  deleg: Delegation,
  s: Stamp,
) {
  mayAct(actor, deleg, item.record.area);
  need(evidence, 'act.evidence', 'Record what was done (completion evidence).');
  if (!openStates.includes(item.record.state))
    throw new RecordError('act.state', 'This action is already closed.');
  return putAction(
    t,
    { ...item.record, state: 'completed', completion: { evidence: evidence.trim(), ...s } },
    'Completed',
    s,
    evidence.trim(),
  );
}
export function cancelAction(t: ToolsBook, item: ActionItem, reason: string, actor: Actor, s: Stamp) {
  head(actor, 'cancels actions');
  need(reason, 'act.reason', 'Give the reason.');
  if (!openStates.includes(item.record.state))
    throw new RecordError('act.state', 'This action is already closed.');
  return putAction(t, { ...item.record, state: 'cancelled' }, 'Cancelled', s, reason.trim());
}
export function reopenAction(t: ToolsBook, item: ActionItem, actor: Actor, deleg: Delegation, s: Stamp) {
  mayAct(actor, deleg, item.record.area);
  if (!['completed', 'cancelled'].includes(item.record.state))
    throw new RecordError('act.state', 'This action is open.');
  return putAction(t, { ...item.record, state: 'open', completion: null }, 'Reopened', s);
}
export function assignAction(t: ToolsBook, item: ActionItem, owner: string, actor: Actor, s: Stamp) {
  head(actor, 'assigns actions');
  return putAction(t, { ...item.record, owner }, 'Assigned', s, owner);
}
/** Acknowledging records that a coach saw it; the state does not change. */
export function ackAction(t: ToolsBook, item: ActionItem, actor: Actor, deleg: Delegation, s: Stamp) {
  mayAct(actor, deleg, item.record.area);
  return putAction(t, { ...item.record, acks: { ...item.record.acks, [actor.id]: s.at } }, 'Acknowledged', s);
}
/** Snoozing hides an action from the default list until a date; immediate items cannot be snoozed. */
export function snoozeAction(
  t: ToolsBook,
  item: ActionItem,
  until: string,
  today: string,
  actor: Actor,
  deleg: Delegation,
  s: Stamp,
) {
  mayAct(actor, deleg, item.record.area);
  if (item.level === 'immediate') throw new RecordError('act.snooze', 'Immediate items cannot be snoozed.');
  if (!until || until <= today) throw new RecordError('act.snooze', 'Snooze until a later date.');
  if (item.record.due && until > item.record.due)
    throw new RecordError('act.snooze', 'Snooze no later than the due date.');
  return putAction(t, { ...item.record, snoozeUntil: until }, 'Snoozed', s, until);
}
export const isSnoozed = (r: ActionRecord, today: string) => !!r.snoozeUntil && r.snoozeUntil > today;

// ---------- Operational Calendar (D041–D044) ----------

export type CalStatus = 'proposed' | 'tentative' | 'confirmed' | 'changed' | 'cancelled';
export const CAL_LABEL: Readonly<Record<CalStatus, string>> = {
  proposed: 'Proposed',
  tentative: 'Tentative',
  confirmed: 'Confirmed',
  changed: 'Changed',
  cancelled: 'Cancelled',
};
export interface CalItem {
  readonly key: string;
  readonly date: string;
  readonly start: string | null;
  readonly end: string | null;
  readonly title: string;
  readonly area: Area | null;
  readonly source: string;
  readonly status: CalStatus;
  readonly resource: string | null;
  readonly href: string;
}
export const ZONE = 'America/New_York';

/** Dated items from their source records, by reference (D041). Nothing here is a copy that can drift. */
export function calendarItems(x: IntelInput, from: string, to: string): CalItem[] {
  const out: CalItem[] = [];
  const add = (c: CalItem) => {
    if (c.date >= from && c.date <= to) out.push(c);
  };
  for (const m of x.meets)
    if (m.date)
      add({
        key: `meet:${m.id}`,
        date: m.date,
        start: null,
        end: null,
        title: m.name,
        area: null,
        source: 'Season plan',
        status: 'confirmed',
        resource: null,
        href: `/competition/meet-preparation/?meet=${m.id}`,
      });
  for (const t of x.trips) {
    const status: CalStatus =
      t.state === 'cancelled'
        ? 'cancelled'
        : ['draft', 'planning'].includes(t.state)
          ? 'proposed'
          : t.state === 'approvalReview'
            ? 'tentative'
            : 'confirmed';
    add({
      key: `trip:${t.id}`,
      date: t.date,
      start: null,
      end: null,
      title: `Trip: ${t.name}`,
      area: 'travel',
      source: 'Travel (TA-006)',
      status,
      resource: null,
      href: `/operations/travel/?trip=${t.id}&tab=overview`,
    });
  }
  for (const r of x.facilities?.reservations ?? []) {
    const moved = r.history.some((h) => /moved|reschedul|changed/i.test(h.action));
    const status: CalStatus = ['cancelled', 'declined'].includes(r.state)
      ? 'cancelled'
      : r.state === 'draft'
        ? 'proposed'
        : ['requested', 'waitlisted'].includes(r.state)
          ? 'tentative'
          : moved
            ? 'changed'
            : 'confirmed';
    const res = resourceOf(x.facilities!, r.resourceId);
    add({
      key: `res:${r.id}`,
      date: r.date,
      start: r.start,
      end: r.end,
      title: `${r.purpose} · ${res?.resource.name ?? r.resourceId}`,
      area: 'facilities',
      source: 'Facilities (TA-011)',
      status,
      resource: res ? `${res.facility.name}: ${res.resource.name}` : r.resourceId,
      href: '/operations/facilities/?tab=reservations',
    });
  }
  for (const i of x.book.items)
    for (const r of i.reservations)
      add({
        key: `eqres:${i.id}:${r.date}:${r.start}`,
        date: r.date,
        start: r.start,
        end: r.end,
        title: `${i.name} reserved: ${r.purpose}`,
        area: 'equipment',
        source: 'Equipment (TA-005)',
        status: r.status === 'cancelled' ? 'cancelled' : 'confirmed',
        resource: i.name,
        href: '/operations/equipment/?tab=reservations',
      });
  for (const o of x.volunteers?.opportunities ?? []) {
    const status: CalStatus = ['cancelled'].includes(o.state)
      ? 'cancelled'
      : o.state === 'postponed'
        ? 'changed'
        : ['draft', 'reviewed'].includes(o.state)
          ? 'proposed'
          : o.state === 'authorized'
            ? 'tentative'
            : 'confirmed';
    add({
      key: `opp:${o.id}`,
      date: o.date,
      start: o.start,
      end: o.end,
      title: `Volunteers: ${o.name}`,
      area: 'volunteers',
      source: 'Volunteers (TA-009)',
      status,
      resource: null,
      href: '/operations/volunteers/?tab=opportunities',
    });
  }
  for (const r of x.documents?.requirements.filter((z) => z.state === 'published') ?? [])
    add({
      key: `doc:${r.id}`,
      date: r.due,
      start: null,
      end: null,
      title: `Due: ${r.name}`,
      area: 'documents',
      source: 'Documents (TA-013)',
      status: 'confirmed',
      resource: null,
      href: '/operations/documents/?tab=requirements',
    });
  for (const g of x.communications?.messages.filter((z) => z.sendAt) ?? []) {
    const status: CalStatus =
      g.state === 'cancelled'
        ? 'cancelled'
        : g.state === 'blocked'
          ? 'changed'
          : g.state === 'published'
            ? 'confirmed'
            : 'tentative';
    add({
      key: `msg:${g.id}`,
      date: g.sendAt!.slice(0, 10),
      start: g.sendAt!.slice(11, 16),
      end: null,
      title: `Send: ${g.subject}`,
      area: 'communication',
      source: 'Team Communication (TA-012)',
      status,
      resource: null,
      href: '/operations/communication/?tab=calendar',
    });
  }
  if (x.hosting?.date)
    add({
      key: `host:${x.hosting.id}`,
      date: x.hosting.date,
      start: null,
      end: null,
      title: `Hosting: ${x.hosting.name}`,
      area: 'hosting',
      source: 'Meet Hosting (TA-008)',
      status: 'confirmed',
      resource: null,
      href: '/operations/meet-hosting/',
    });
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.start ?? '').localeCompare(b.start ?? '') ||
      a.title.localeCompare(b.title),
  );
}

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
/** Items that use the same resource at overlapping times (D044). Cancelled items never collide; nothing is cancelled. */
export function collisions(items: readonly CalItem[]) {
  const live = items.filter((i) => i.resource && i.start && i.end && i.status !== 'cancelled');
  const out: { a: CalItem; b: CalItem; minutes: number }[] = [];
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (a.date !== b.date || a.resource !== b.resource) continue;
      const overlap = Math.min(mins(a.end!), mins(b.end!)) - Math.max(mins(a.start!), mins(b.start!));
      if (overlap > 0) out.push({ a, b, minutes: overlap });
    }
  return out;
}
/** Monday of the week containing the date. */
export function weekStart(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(date, -dow);
}
export function weekDays(start: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// ---------- Operational Inbox (D046–D048) ----------

export type InboxCategory = 'message' | 'alert' | 'workflow';
export const INBOX_LABEL: Readonly<Record<InboxCategory, string>> = {
  message: 'Message',
  alert: 'Alert',
  workflow: 'Workflow activity',
};
export interface InboxItem {
  readonly key: string;
  readonly category: InboxCategory;
  readonly area: Area | null;
  readonly severity: 'critical' | 'timeSensitive' | 'normal';
  readonly title: string;
  readonly detail: string;
  readonly at: string;
  readonly mine: boolean;
  readonly resolved: boolean;
  readonly href: string;
}
/** One reference per underlying record; reading, acknowledging and resolving are separate (D047). */
export function inboxItems(t: ToolsBook, x: IntelInput, actorId: string): InboxItem[] {
  const out: InboxItem[] = [];
  for (const c of x.communications?.conversations ?? [])
    if (actorId in c.members) {
      const last = c.posts.at(-1);
      out.push({
        key: `conv:${c.id}`,
        category: 'message',
        area: 'communication',
        severity: 'normal',
        title: c.title,
        detail: last ? last.text : 'No posts yet',
        at: last?.at ?? x.today,
        mine: c.assigned === actorId,
        resolved: c.state === 'resolved',
        href: `/operations/communication/?tab=inbox&conv=${c.id}`,
      });
    }
  for (const p of opsPriorities(x, x.home))
    if (p.level === 'immediate' || p.level === 'dueSoon')
      out.push({
        key: `alert:${actionKey(p)}`,
        category: 'alert',
        area: p.area,
        severity: p.level === 'immediate' ? 'critical' : 'timeSensitive',
        title: p.title,
        detail: p.detail,
        at: p.due ?? x.today,
        mine: p.owner === actorId,
        resolved: false,
        href: p.href,
      });
  for (const a of Object.values(t.actions))
    if (a.review && a.state === 'review')
      out.push({
        key: `review:${a.key}`,
        category: 'workflow',
        area: a.area,
        severity: 'normal',
        title: `Review requested: ${a.title}`,
        detail: `Action review request`,
        at: a.review.at,
        mine: a.review.to === actorId,
        resolved: false,
        href: '/operations/actions/',
      });
  for (const w of t.workflows)
    for (const st of w.steps)
      if (st.status === 'active' || st.status === 'intervention')
        out.push({
          key: `wf:${w.id}:${st.id}`,
          category: 'workflow',
          area: st.area,
          severity: st.status === 'intervention' ? 'timeSensitive' : 'normal',
          title: `${TEMPLATES[w.template].name}: ${st.title}`,
          detail:
            st.status === 'intervention'
              ? `Needs manual intervention: ${st.note}`
              : 'Review request for the owning area',
          at: w.history.at(-1)?.at ?? x.today,
          mine: st.owner === actorId,
          resolved: w.state === 'complete' || w.state === 'cancelled',
          href: `/operations/workflows/?wf=${encodeURIComponent(w.id)}`,
        });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
export function markRead(t: ToolsBook, coach: string, key: string, read: boolean, at: string): ToolsBook {
  const mine = { ...(t.read[coach] ?? {}) };
  if (read) mine[key] = at;
  else delete mine[key];
  return { ...t, read: { ...t.read, [coach]: mine } };
}
export function ackInbox(t: ToolsBook, coach: string, key: string, at: string): ToolsBook {
  return { ...t, acked: { ...t.acked, [coach]: { ...(t.acked[coach] ?? {}), [key]: at } } };
}

// ---------- Workflow Center (D051–D059) ----------

export type WfState = 'draft' | 'active' | 'waiting' | 'exception' | 'review' | 'complete' | 'cancelled';
export const WF_LABEL: Readonly<Record<WfState, string>> = {
  draft: 'Draft',
  active: 'Active',
  waiting: 'Waiting on another owner',
  exception: 'Exception',
  review: 'Ready for head coach review',
  complete: 'Complete',
  cancelled: 'Cancelled',
};
export type StepStatus = 'pending' | 'active' | 'done' | 'intervention';
export type Condition = 'none' | 'renewalStarted' | 'stillExpiring';
interface StepDef {
  readonly id: string;
  readonly title: string;
  readonly area: Area | null;
  readonly condition: Condition;
}
export interface Template {
  readonly id: 'rollover' | 'renewal';
  readonly name: string;
  readonly version: string;
  readonly trigger: string;
  readonly approval: string;
  readonly steps: readonly StepDef[];
}
export const TEMPLATES: Readonly<Record<Template['id'], Template>> = {
  rollover: {
    id: 'rollover',
    name: 'Season rollover',
    version: '1.0',
    trigger: 'Manual, by the head coach',
    approval: 'Head coach reviews the draft; each owner acts in their own area',
    steps: [
      {
        id: 'members',
        title: 'Review memberships to carry forward',
        area: 'registration',
        condition: 'none',
      },
      {
        id: 'staff',
        title: 'Review staff assignments (expired credentials excluded)',
        area: 'staff',
        condition: 'none',
      },
      {
        id: 'facilities',
        title: 'Review recurring facility requests',
        area: 'facilities',
        condition: 'none',
      },
      {
        id: 'documents',
        title: 'Review document requirements to republish',
        area: 'documents',
        condition: 'none',
      },
    ],
  },
  renewal: {
    id: 'renewal',
    name: 'Renewal exception',
    version: '1.0',
    trigger: 'Accepted document evidence expiring within 30 days with no renewal started',
    approval: 'Head coach reviews any exception',
    steps: [
      {
        id: 'confirm',
        title: 'Confirm the evidence is still expiring',
        area: 'documents',
        condition: 'stillExpiring',
      },
      {
        id: 'renew',
        title: 'Start the renewal in Documents & Agreements',
        area: 'documents',
        condition: 'renewalStarted',
      },
      {
        id: 'notify',
        title: 'Prepare a family reminder in Team Communication',
        area: 'communication',
        condition: 'none',
      },
    ],
  },
};
export interface Step {
  readonly id: string;
  readonly title: string;
  readonly area: Area | null;
  readonly condition: Condition;
  readonly owner: string;
  readonly due: string | null;
  readonly status: StepStatus;
  readonly note: string;
}
export interface Workflow {
  /** Stable correlation id: one workflow per template and source (D053). */
  readonly id: string;
  readonly template: Template['id'];
  readonly version: string;
  readonly source: { readonly ref: string; readonly title: string } | null;
  readonly state: WfState;
  readonly steps: readonly Step[];
  readonly history: readonly Event[];
}
export interface ToolsBook {
  readonly id: 'tools';
  readonly actions: Readonly<Record<string, ActionRecord>>;
  readonly read: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly acked: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly workflows: readonly Workflow[];
}
export function emptyTools(): ToolsBook {
  return { id: 'tools', actions: {}, read: {}, acked: {}, workflows: [] };
}

/** Accepted evidence expiring within 30 days with no renewal: source events for the renewal workflow. */
export function renewalCandidates(x: IntelInput) {
  const b = x.documents;
  if (!b) return [];
  const end = addDays(x.today, 30);
  return b.instances
    .filter(
      (i) =>
        i.state === 'accepted' &&
        i.expires &&
        i.expires >= x.today &&
        i.expires <= end &&
        !b.instances.some((z) => z.renewalOf === i.id),
    )
    .map((i) => ({
      ref: i.id,
      title: `${b.requirements.find((r) => r.id === i.requirementId)?.name ?? i.requirementId} · ${x.roster.find((r) => r.id === i.subject)?.name ?? i.subject} · expires ${i.expires}`,
      expires: i.expires!,
    }));
}

/** Impact preview for the rollover draft (D058, D059): what would carry forward and what never does. */
export function rolloverPreview(x: IntelInput) {
  const docs = x.documents;
  return {
    carry: [
      { label: 'Athlete memberships to re-confirm', n: x.roster.length },
      {
        label: 'Active staff assignments to review',
        n: (x.staff?.members ?? []).filter((m) => m.relationship === 'active').length,
      },
      {
        label: 'Recurring facility requests to resubmit',
        n: new Set((x.facilities?.reservations ?? []).filter((r) => r.series).map((r) => r.series)).size,
      },
      {
        label: 'Published document requirements to republish',
        n: docs?.requirements.filter((r) => r.state === 'published').length ?? 0,
      },
    ],
    excluded: [
      {
        label: 'Accepted documents (renewed, never carried)',
        n: docs?.instances.filter((i) => i.state === 'accepted').length ?? 0,
      },
      {
        label: 'Granted consents (asked again)',
        n: docs?.consents.filter((c) => c.state === 'granted').length ?? 0,
      },
      { label: 'Message approvals', n: x.communications?.messages.filter((g) => g.approval).length ?? 0 },
      { label: 'Lineup authorizations', n: x.lineups.filter((l) => l.state === 'authorized').length },
      { label: 'Clearance determinations', n: x.clearance?.records.length ?? 0 },
    ],
  };
}

const areaOwner = (x: IntelInput, a: Area | null) =>
  a ? (x.home.assignments.find((z) => z.area === a)?.owner ?? 'coach-head') : 'coach-head';

function deriveState(w: Workflow, actorId: string): WfState {
  if (w.state === 'cancelled' || w.state === 'complete') return w.state;
  if (w.steps.some((s) => s.status === 'intervention')) return 'exception';
  if (w.steps.every((s) => s.status === 'done')) return 'review';
  const cur = w.steps.find((s) => s.status === 'active');
  return cur && cur.owner !== actorId ? 'waiting' : 'active';
}
function putWf(t: ToolsBook, w: Workflow, action: string, s: Stamp, note?: string): ToolsBook {
  const next = { ...w, history: [...w.history, { action, note, ...s }] };
  const withState = { ...next, state: deriveState(next, s.by) };
  return {
    ...t,
    workflows: t.workflows.some((z) => z.id === w.id)
      ? t.workflows.map((z) => (z.id === w.id ? withState : z))
      : [...t.workflows, withState],
  };
}

/** Starts a workflow once per template and source (D040, D053). Rollover is the head coach's; it stays a draft. */
export function startWorkflow(
  t: ToolsBook,
  template: Template['id'],
  source: { ref: string; title: string } | null,
  x: IntelInput,
  actor: Actor,
  s: Stamp,
) {
  if (template === 'rollover') head(actor, 'starts a season rollover');
  const id = `WF-${template}-${source?.ref ?? 'season-2027'}`;
  if (t.workflows.some((w) => w.id === id && w.state !== 'cancelled'))
    throw new RecordError('wf.dup', 'This workflow is already running for that source.');
  const tpl = TEMPLATES[template];
  const steps: Step[] = tpl.steps.map((d, i) => ({
    ...d,
    owner: areaOwner(x, d.area),
    due: addDays(x.today, 7 * (i + 1)),
    status: i === 0 ? 'active' : 'pending',
    note: '',
  }));
  return putWf(
    t,
    { id, template, version: tpl.version, source, state: 'active', steps, history: [] },
    template === 'rollover' ? 'Draft rollover started (no record changes)' : 'Started from source event',
    s,
    source?.title,
  );
}

function conditionMet(c: Condition, w: Workflow, x: IntelInput): { ok: boolean; why: string } {
  const inst = x.documents?.instances.find((i) => i.id === w.source?.ref);
  if (c === 'stillExpiring')
    return inst && inst.state === 'accepted' && inst.expires
      ? { ok: true, why: '' }
      : { ok: false, why: 'The source evidence is no longer accepted and expiring; review it in Documents.' };
  if (c === 'renewalStarted')
    return x.documents?.instances.some((i) => i.renewalOf === w.source?.ref)
      ? { ok: true, why: '' }
      : { ok: false, why: 'No renewal has been started in Documents & Agreements yet.' };
  return { ok: true, why: '' };
}
/**
 * Completes the active step as a review by its owner (or the head coach). A prerequisite is checked against
 * the source records (D054); if it is not met the step needs manual intervention and nothing moves (D057).
 */
export function completeStep(t: ToolsBook, wfId: string, x: IntelInput, actor: Actor, s: Stamp): ToolsBook {
  const w = t.workflows.find((z) => z.id === wfId);
  if (!w || ['complete', 'cancelled'].includes(w.state))
    throw new RecordError('wf.state', 'This workflow is closed.');
  const i = w.steps.findIndex((z) => z.status === 'active' || z.status === 'intervention');
  if (i < 0) throw new RecordError('wf.step', 'No step is waiting.');
  const st = w.steps[i];
  if (st.owner !== actor.id && actor.role !== 'head')
    throw new RecordError('wf.owner', 'Only the step owner or the head coach completes this step.');
  const c = conditionMet(st.condition, w, x);
  if (!c.ok) {
    return putWf(
      t,
      { ...w, steps: w.steps.map((z, k) => (k === i ? { ...z, status: 'intervention', note: c.why } : z)) },
      `Needs manual intervention: ${st.title}`,
      s,
      c.why,
    );
  }
  const steps = w.steps.map((z, k) =>
    k === i
      ? { ...z, status: 'done' as const, note: '' }
      : k === i + 1
        ? { ...z, status: 'active' as const }
        : z,
  );
  return putWf(t, { ...w, steps }, `Completed: ${st.title}`, s);
}
/** Scoped reassignment and due-date change, recorded (D056). */
export function reassignStep(
  t: ToolsBook,
  wfId: string,
  stepId: string,
  owner: string,
  due: string,
  actor: Actor,
  s: Stamp,
) {
  head(actor, 'reassigns workflow steps');
  const w = t.workflows.find((z) => z.id === wfId);
  if (!w) throw new RecordError('wf.none', 'No such workflow.');
  const st = w.steps.find((z) => z.id === stepId);
  if (!st || st.status === 'done') throw new RecordError('wf.step', 'Only an open step is changed.');
  return putWf(
    t,
    { ...w, steps: w.steps.map((z) => (z.id === stepId ? { ...z, owner, due: due || z.due } : z)) },
    `Step changed: ${st.title}`,
    s,
    `${owner}${due ? ` · due ${due}` : ''}`,
  );
}
export function finishWorkflow(t: ToolsBook, wfId: string, actor: Actor, s: Stamp) {
  head(actor, 'closes workflows');
  const w = t.workflows.find((z) => z.id === wfId);
  if (!w || w.state !== 'review') throw new RecordError('wf.state', 'Every step must be done first.');
  const next = {
    ...w,
    state: 'complete' as const,
    history: [
      ...w.history,
      {
        action: w.template === 'rollover' ? 'Draft reviewed; nothing applied automatically' : 'Complete',
        ...s,
      },
    ],
  };
  return { ...t, workflows: t.workflows.map((z) => (z.id === wfId ? next : z)) };
}
export function cancelWorkflow(t: ToolsBook, wfId: string, reason: string, actor: Actor, s: Stamp) {
  head(actor, 'cancels workflows');
  need(reason, 'wf.reason', 'Give the reason.');
  const w = t.workflows.find((z) => z.id === wfId);
  if (!w || ['complete', 'cancelled'].includes(w.state))
    throw new RecordError('wf.state', 'This workflow is closed.');
  const next = {
    ...w,
    state: 'cancelled' as const,
    history: [...w.history, { action: 'Cancelled', note: reason.trim(), ...s }],
  };
  return { ...t, workflows: t.workflows.map((z) => (z.id === wfId ? next : z)) };
}

// ---------- Search (D061–D064) ----------

export interface SearchHit {
  readonly area: Area | null;
  readonly group: string;
  readonly title: string;
  readonly summary: string;
  readonly href: string;
}
/**
 * Approved fields only (D064): names, titles and states; no clinical, financial, contact or document content.
 * Results outside the acting coach's delegated areas are never returned (D062).
 */
export function search(q: string, x: IntelInput, t: ToolsBook, deleg: Delegation): SearchHit[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits: SearchHit[] = [];
  const add = (h: SearchHit) => {
    const hay = `${h.title} ${h.summary}`.toLowerCase();
    if (allowed(deleg, h.area) && terms.every((w) => hay.includes(w))) hits.push(h);
  };
  for (const [area, label] of Object.entries(AREA_LABEL) as [Area, string][])
    add({
      area,
      group: 'Workspaces',
      title: label,
      summary: 'Operations area',
      href:
        area === 'competition'
          ? '/competition/meet-operations/'
          : `/operations/${area === 'hosting' ? 'meet-hosting' : area}/`,
    });
  for (const a of x.roster)
    add({ area: null, group: 'Athletes', title: a.name, summary: a.group, href: `/athletes/${a.id}/` });
  for (const i of actionItems(t, x))
    add({
      area: i.record.area,
      group: 'Actions',
      title: i.record.title,
      summary: ACTION_LABEL[i.record.state],
      href: '/operations/actions/',
    });
  for (const r of x.documents?.requirements ?? [])
    add({
      area: 'documents',
      group: 'Documents',
      title: r.name,
      summary: `Requirement · ${r.state}`,
      href: '/operations/documents/?tab=requirements',
    });
  for (const g of x.communications?.messages ?? [])
    add({
      area: 'communication',
      group: 'Messages',
      title: g.subject,
      summary: `Message · ${g.state}`,
      href: '/operations/communication/?tab=compose',
    });
  for (const f of x.facilities?.facilities ?? [])
    add({
      area: 'facilities',
      group: 'Facilities',
      title: f.name,
      summary: `${f.resources.length} resources`,
      href: '/operations/facilities/',
    });
  for (const i of x.book.items)
    add({
      area: 'equipment',
      group: 'Equipment',
      title: i.name,
      summary: i.id,
      href: `/operations/equipment/?tab=registry&item=${i.id}`,
    });
  for (const m of x.staff?.members ?? [])
    add({
      area: 'staff',
      group: 'Staff',
      title: m.name,
      summary: `Staff · ${m.relationship}`,
      href: '/operations/staff/',
    });
  for (const o of x.volunteers?.opportunities ?? [])
    add({
      area: 'volunteers',
      group: 'Volunteer opportunities',
      title: o.name,
      summary: `${o.date} · ${o.state}`,
      href: '/operations/volunteers/?tab=opportunities',
    });
  for (const w of t.workflows)
    add({
      area: null,
      group: 'Workflows',
      title: `${TEMPLATES[w.template].name}${w.source ? `: ${w.source.title}` : ''}`,
      summary: WF_LABEL[w.state],
      href: `/operations/workflows/?wf=${encodeURIComponent(w.id)}`,
    });
  return hits;
}
