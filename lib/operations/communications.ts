// 011-TA.7 Team Communication (EOS-TA-012), coach and staff side only (founder ruling): nothing is sent.
// Channels, providers and family replies are recorded placeholders; delivery evidence is entered by hand as
// simulated provider events. A message communicates an operational record and never changes it. Approval
// binds a message version, its audience criteria and channels; material changes need renewed approval.
// Publication is not delivery, delivery is not reading, reading is not acknowledgment, and nonresponse is not
// refusal. Recipients come from relationships, not contact lists; private adult-to-minor messaging stays
// restricted. Operational and promotional purposes are kept apart. No engagement or family score. Fictional.
import { RecordError } from './errors';
import { repository as roster } from '../repository';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}

export type Channel = 'inApp' | 'email' | 'sms' | 'push';
export const CHANNEL_LABEL: Readonly<Record<Channel, string>> = {
  inApp: 'In-app',
  email: 'Email',
  sms: 'SMS',
  push: 'Push notification',
};
export const CHANNELS: readonly Channel[] = ['inApp', 'email', 'sms', 'push'];

export type Category =
  | 'team'
  | 'practice'
  | 'competition'
  | 'travel'
  | 'registration'
  | 'finance'
  | 'equipment'
  | 'volunteer'
  | 'staff'
  | 'facility'
  | 'emergency'
  | 'fundraising';
export const CATEGORY_LABEL: Readonly<Record<Category, string>> = {
  team: 'Team announcement',
  practice: 'Practice update',
  competition: 'Competition information',
  travel: 'Travel',
  registration: 'Registration & compliance',
  finance: 'Financial notice',
  equipment: 'Equipment',
  volunteer: 'Volunteer',
  staff: 'Staff & credentials',
  facility: 'Facility',
  emergency: 'Emergency (institution-authorized)',
  fundraising: 'Fundraising',
};
/** Categories whose content needs restricted review before approval. */
export const SENSITIVE: readonly Category[] = ['finance', 'registration', 'staff', 'emergency'];
export const PROMOTIONAL: readonly Category[] = ['fundraising'];

// ---------- People and relationships ----------

export type Destination = 'verified' | 'unverified' | 'none';
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly kind: 'athlete' | 'guardian' | 'staff';
  readonly group: string | null;
  /** Athletes a guardian is related to; each relationship is verified separately. */
  readonly athletes: readonly string[];
  readonly relationship: 'verified' | 'pending' | null;
  readonly minor: boolean;
  readonly active: boolean;
  readonly email: Destination;
  readonly sms: Destination;
  readonly push: boolean;
  /** Channels the person prefers per category; a preference is not consent. */
  readonly prefs: Readonly<Partial<Record<Category, readonly Channel[]>>>;
  /** Consent to promotional communication; operational consent never covers it. */
  readonly promotional: boolean;
  readonly smsConsent: boolean;
}

export interface Audience {
  /** Athletes by group; 'all' or a list of groups. */
  readonly groups: 'all' | readonly string[];
  readonly athletes: boolean;
  readonly families: boolean;
  readonly staff: boolean;
  /** Individually selected people (also used for individualized operational notices). */
  readonly individuals: readonly string[];
}
export function audienceLabel(a: Audience) {
  const parts = [
    a.athletes ? 'athletes' : '',
    a.families ? 'authorized families' : '',
    a.staff ? 'staff' : '',
  ].filter(Boolean);
  const scope = a.groups === 'all' ? 'all groups' : a.groups.join(', ');
  const base = parts.length ? `${parts.join(', ')} (${scope})` : '';
  const ind = a.individuals.length ? `${a.individuals.length} selected` : '';
  return [base, ind].filter(Boolean).join(' + ') || 'No audience';
}
const audienceKey = (a: Audience) => JSON.stringify(a);

// ---------- Messages ----------

export type MsgState =
  'draft' | 'review' | 'approved' | 'scheduled' | 'published' | 'cancelled' | 'corrected' | 'blocked';
export const MSG_LABEL: Readonly<Record<MsgState, string>> = {
  draft: 'Draft',
  review: 'Awaiting approval',
  approved: 'Approved (not published)',
  scheduled: 'Scheduled',
  published: 'Published in EOS',
  cancelled: 'Cancelled',
  corrected: 'Superseded by correction',
  blocked: 'Dispatch blocked: review required',
};
export type DispatchState = 'queued' | 'accepted' | 'delivered' | 'failed' | 'unknown' | 'read' | 'cancelled';
export const DISPATCH_LABEL: Readonly<Record<DispatchState, string>> = {
  queued: 'Queued (not sent)',
  accepted: 'Provider accepted (simulated)',
  delivered: 'Delivered (simulated evidence)',
  failed: 'Failed (simulated evidence)',
  unknown: 'Unknown',
  read: 'Read evidence (simulated)',
  cancelled: 'Cancelled before dispatch',
};
export interface Dispatch {
  readonly id: string;
  readonly personId: string;
  readonly channel: Channel;
  readonly version: number;
  readonly state: DispatchState;
  readonly attempts: number;
}
export interface Version {
  readonly v: number;
  readonly subject: string;
  readonly body: string;
  readonly audience: Audience;
  readonly channels: readonly Channel[];
  readonly at: string;
}
export interface Approval extends Stamp {
  readonly version: number;
  readonly audience: string;
  readonly channels: readonly Channel[];
  readonly expires: string;
  readonly reference: string | null;
}
export interface Snapshot {
  readonly version: number;
  readonly at: string;
  readonly recipients: readonly { readonly id: string; readonly via: string }[];
  readonly exclusions: readonly { readonly id: string; readonly reason: string }[];
}
export interface Message {
  readonly id: string;
  readonly subject: string;
  readonly body: string;
  readonly category: Category;
  readonly source: { readonly pkg: string; readonly ref: string; readonly superseded: boolean } | null;
  readonly audience: Audience;
  readonly channels: readonly Channel[];
  readonly ackRequired: boolean;
  /** Local date-time and its time zone (TA12-AT031). */
  readonly sendAt: string | null;
  readonly zone: string;
  readonly version: number;
  readonly versions: readonly Version[];
  readonly state: MsgState;
  readonly approval: Approval | null;
  readonly snapshot: Snapshot | null;
  readonly dispatches: readonly Dispatch[];
  readonly acks: readonly { readonly personId: string; readonly version: number; readonly at: string }[];
  readonly correctionOf: string | null;
  readonly campaign: string | null;
  readonly history: readonly Event[];
}

// ---------- Conversations ----------

export type ConvKind = 'direct' | 'team' | 'staff' | 'family' | 'operational' | 'restricted';
export const CONV_LABEL: Readonly<Record<ConvKind, string>> = {
  direct: 'Direct conversation',
  team: 'Team conversation',
  staff: 'Staff conversation',
  family: 'Family conversation',
  operational: 'Operational conversation',
  restricted: 'Restricted conversation',
};
export interface Conversation {
  readonly id: string;
  readonly title: string;
  readonly kind: ConvKind;
  readonly context: string;
  /** Member id → number of posts already there when they joined; that history is not shown (TA12-AT014). */
  readonly members: Readonly<Record<string, number>>;
  readonly assigned: string | null;
  readonly state: 'open' | 'needsResponse' | 'resolved';
  readonly posts: readonly { readonly by: string; readonly at: string; readonly text: string }[];
}

export interface Campaign {
  readonly id: string;
  readonly name: string;
  readonly purpose: 'operational' | 'promotional';
  readonly steps: readonly {
    readonly week: number;
    readonly title: string;
    readonly messageId: string | null;
  }[];
}

export interface CommunicationBook {
  readonly id: 'communications';
  readonly people: readonly Person[];
  readonly messages: readonly Message[];
  readonly conversations: readonly Conversation[];
  readonly campaigns: readonly Campaign[];
  /** Approval validity in days. */
  readonly approvalDays: number;
  readonly maxAttempts: number;
  /** Organization policy for private adult-to-minor messaging; restricted until verified. */
  readonly minorDirect: 'restricted' | 'guardianIncluded';
}

// ---------- Helpers ----------

const need = (v: string, code: string, msg: string) => {
  if (!v.trim()) throw new RecordError(code, msg);
};
const head = (role: string, what: string) => {
  if (role !== 'head') throw new RecordError('com.role', `Only the head coach ${what} in this review build.`);
};
function addDays(date: string, n: number) {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function person(b: CommunicationBook, id: string) {
  return b.people.find((p) => p.id === id);
}
export function personName(b: CommunicationBook, id: string) {
  return person(b, id)?.name ?? id;
}

/**
 * Resolves an audience from relationships (TA-012 §8). A guardian of two athletes is one person; every
 * exclusion keeps its reason. Membership and relationships are evaluated now, not when the draft was written.
 */
export function resolveAudience(b: CommunicationBook, m: Pick<Message, 'audience' | 'category'>) {
  const a = m.audience;
  const refs: { id: string; via: string }[] = [];
  const exclusions = new Map<string, string>();
  const inScope = (p: Person) => a.groups === 'all' || (p.group !== null && a.groups.includes(p.group));
  const athletes = b.people.filter((p) => p.kind === 'athlete' && inScope(p));
  if (a.athletes) for (const p of athletes) refs.push({ id: p.id, via: `Team member (${p.group})` });
  if (a.families)
    for (const g of b.people.filter((p) => p.kind === 'guardian'))
      for (const ath of g.athletes)
        if (athletes.some((x) => x.id === ath))
          refs.push({ id: g.id, via: `Family of ${personName(b, ath)}` });
  if (a.staff)
    for (const p of b.people.filter((x) => x.kind === 'staff')) refs.push({ id: p.id, via: 'Staff' });
  for (const id of a.individuals) refs.push({ id, via: 'Individually selected' });
  const recipients: { id: string; via: string }[] = [];
  for (const r of refs) {
    if (recipients.some((x) => x.id === r.id) || exclusions.has(r.id)) continue;
    const p = person(b, r.id);
    if (!p) exclusions.set(r.id, 'No EOS identity');
    else if (!p.active) exclusions.set(r.id, 'No longer an active member');
    else if (p.kind === 'guardian' && p.relationship !== 'verified')
      exclusions.set(r.id, 'Family relationship not verified');
    else if (PROMOTIONAL.includes(m.category) && !p.promotional)
      exclusions.set(r.id, 'No promotional consent (operational consent does not cover it)');
    else recipients.push(r);
  }
  return {
    references: refs.length,
    unique: new Set(refs.map((r) => r.id)).size,
    recipients,
    exclusions: [...exclusions].map(([id, reason]) => ({ id, reason })),
  };
}

/** Channel eligibility for one person: destination, consent and preference are independent. */
export function channelEligibility(p: Person, c: Channel, cat: Category): string | null {
  if (c === 'inApp') return null;
  if (c === 'email' && p.email !== 'verified')
    return p.email === 'none' ? 'No email on file' : 'Email not verified';
  if (c === 'sms') {
    if (p.sms !== 'verified')
      return p.sms === 'none' ? 'No mobile number on file' : 'Mobile number not verified';
    if (!p.smsConsent) return 'No SMS consent';
  }
  if (c === 'push' && !p.push) return 'No device permission';
  const pref = p.prefs[cat];
  if (pref && !pref.includes(c) && cat !== 'emergency')
    return `Prefers not to receive ${CHANNEL_LABEL[c]} for this category`;
  return null;
}

// ---------- Message actions ----------

function msg(b: CommunicationBook, id: string) {
  const m = b.messages.find((x) => x.id === id);
  if (!m) throw new RecordError('msg.none', 'No such message.');
  return m;
}
function putMsg(b: CommunicationBook, m: Message): CommunicationBook {
  return { ...b, messages: b.messages.map((x) => (x.id === m.id ? m : x)) };
}
const ev = (m: Message, action: string, s: Stamp, note?: string) => [...m.history, { action, note, ...s }];

export interface Draft {
  subject: string;
  body: string;
  category: Category;
  audience: Audience;
  channels: readonly Channel[];
  ackRequired: boolean;
  source?: { pkg: string; ref: string } | null;
  campaign?: string | null;
}
export function createMessage(b: CommunicationBook, d: Draft, s: Stamp): CommunicationBook {
  need(d.subject, 'msg.subject', 'Give the message a subject.');
  need(d.body, 'msg.body', 'Write the message.');
  if (!d.channels.length) throw new RecordError('msg.channels', 'Choose at least one channel.');
  const id = `MSG-${b.messages.length + 1}`;
  return {
    ...b,
    messages: [
      ...b.messages,
      {
        id,
        subject: d.subject.trim(),
        body: d.body.trim(),
        category: d.category,
        source: d.source ? { ...d.source, superseded: false } : null,
        audience: d.audience,
        channels: d.channels,
        ackRequired: d.ackRequired,
        sendAt: null,
        zone: 'America/New_York',
        version: 1,
        versions: [
          {
            v: 1,
            subject: d.subject.trim(),
            body: d.body.trim(),
            audience: d.audience,
            channels: d.channels,
            at: s.at,
          },
        ],
        state: 'draft',
        approval: null,
        snapshot: null,
        dispatches: [],
        acks: [],
        correctionOf: null,
        campaign: d.campaign ?? null,
        history: [{ action: 'Draft prepared', ...s }],
      },
    ],
  };
}

/** Editing content, audience or channels makes a new version; any approval lapses (TA12-AT028). */
export function editMessage(
  b: CommunicationBook,
  id: string,
  e: { subject: string; body: string; audience: Audience; channels: readonly Channel[] },
  s: Stamp,
): CommunicationBook {
  const m = msg(b, id);
  if (!['draft', 'review', 'approved', 'scheduled', 'blocked'].includes(m.state))
    throw new RecordError('msg.locked', 'A published message is corrected, not edited.');
  need(e.subject, 'msg.subject', 'Give the message a subject.');
  need(e.body, 'msg.body', 'Write the message.');
  if (!e.channels.length) throw new RecordError('msg.channels', 'Choose at least one channel.');
  const material =
    e.subject.trim() !== m.subject ||
    e.body.trim() !== m.body ||
    audienceKey(e.audience) !== audienceKey(m.audience) ||
    e.channels.join() !== m.channels.join();
  if (!material) return b;
  const v = m.version + 1;
  return putMsg(b, {
    ...m,
    subject: e.subject.trim(),
    body: e.body.trim(),
    audience: e.audience,
    channels: e.channels,
    version: v,
    versions: [
      ...m.versions,
      {
        v,
        subject: e.subject.trim(),
        body: e.body.trim(),
        audience: e.audience,
        channels: e.channels,
        at: s.at,
      },
    ],
    state: 'draft',
    approval: null,
    sendAt: null,
    history: ev(m, `Version ${v}`, s, m.approval ? 'Approval lapsed: material change' : undefined),
  });
}

export function submitForReview(b: CommunicationBook, id: string, s: Stamp): CommunicationBook {
  const m = msg(b, id);
  if (m.state !== 'draft') throw new RecordError('msg.state', 'Only a draft goes to review.');
  if (!resolveAudience(b, m).recipients.length)
    throw new RecordError('msg.audience', 'The audience resolves to nobody.');
  return putMsg(b, { ...m, state: 'review', history: ev(m, 'Submitted for approval', s) });
}

/**
 * Approval binds this version, audience criteria and channels, for a limited time. Sensitive and emergency
 * categories need a review or authority reference; the head coach stands in for the designated authority.
 */
/** `today` is the planning date the approval window starts from (the review build's snapshot date). */
export function approve(
  b: CommunicationBook,
  id: string,
  ref: string,
  role: string,
  s: Stamp,
  today: string = s.at,
): CommunicationBook {
  head(role, 'approves publication');
  const m = msg(b, id);
  if (m.state !== 'review') throw new RecordError('msg.state', 'Nothing awaiting approval.');
  if (m.category === 'emergency' && !ref.trim())
    throw new RecordError(
      'msg.emergency',
      'Emergency communication needs the institutional authority reference; EOS is not an emergency authority.',
    );
  if (SENSITIVE.includes(m.category) && !ref.trim())
    throw new RecordError('msg.sensitive', 'Sensitive content: record the restricted review reference.');
  if (m.source?.superseded)
    throw new RecordError('msg.source', 'The source record was superseded: prepare a correction instead.');
  return putMsg(b, {
    ...m,
    state: 'approved',
    approval: {
      version: m.version,
      audience: audienceKey(m.audience),
      channels: m.channels,
      expires: addDays(today, b.approvalDays),
      reference: ref.trim() || null,
      ...s,
    },
    history: ev(m, `Approved version ${m.version}`, s, ref.trim() || undefined),
  });
}
export function returnToDraft(b: CommunicationBook, id: string, note: string, s: Stamp) {
  need(note, 'msg.note', 'Say what needs changing.');
  const m = msg(b, id);
  if (!['review', 'approved', 'blocked'].includes(m.state))
    throw new RecordError('msg.state', 'Nothing to return.');
  return putMsg(b, { ...m, state: 'draft', approval: null, history: ev(m, 'Returned to draft', s, note) });
}

/** Why a message cannot go out right now, or null. Checked at publication and again at dispatch. */
export function dispatchBlock(b: CommunicationBook, m: Message, today: string): string | null {
  const a = m.approval;
  if (!a) return 'Not approved.';
  if (
    a.version !== m.version ||
    a.audience !== audienceKey(m.audience) ||
    a.channels.join() !== m.channels.join()
  )
    return 'The approval does not cover this version, audience and channels.';
  if (a.expires < today.slice(0, 10)) return 'Approval expired: return the message for review.';
  if (m.source?.superseded) return 'Source information superseded: prepare a correction or cancel.';
  return null;
}

function publishNow(b: CommunicationBook, m: Message, s: Stamp): Message {
  const r = resolveAudience(b, m);
  const exclusions = [...r.exclusions];
  const dispatches: Dispatch[] = [];
  for (const rec of r.recipients) {
    const p = person(b, rec.id)!;
    let any = false;
    for (const c of m.channels) {
      const why = channelEligibility(p, c, m.category);
      if (why) exclusions.push({ id: p.id, reason: `${CHANNEL_LABEL[c]}: ${why}` });
      else {
        any = true;
        dispatches.push({
          id: `${m.id}-v${m.version}-${p.id}-${c}`,
          personId: p.id,
          channel: c,
          version: m.version,
          state: 'queued',
          attempts: 1,
        });
      }
    }
    if (!any) exclusions.push({ id: p.id, reason: 'No eligible channel: in-app view remains available' });
  }
  return {
    ...m,
    state: 'published',
    snapshot: { version: m.version, at: s.at, recipients: r.recipients, exclusions },
    dispatches,
    history: ev(
      m,
      `Published version ${m.version}`,
      s,
      `${r.recipients.length} recipients · ${dispatches.length} dispatches queued (nothing sent)`,
    ),
  };
}

/** Publication resolves the audience again and queues dispatches. It is not delivery (TA12-AT030). */
export function publish(
  b: CommunicationBook,
  id: string,
  role: string,
  today: string,
  s: Stamp,
): CommunicationBook {
  head(role, 'publishes');
  const m = msg(b, id);
  if (m.state !== 'approved') throw new RecordError('msg.state', 'Only an approved message is published.');
  const why = dispatchBlock(b, m, today);
  if (why) throw new RecordError('msg.block', why);
  return putMsg(b, publishNow(b, m, s));
}

export function schedule(b: CommunicationBook, id: string, sendAt: string, role: string, s: Stamp) {
  head(role, 'schedules');
  const m = msg(b, id);
  if (m.state !== 'approved') throw new RecordError('msg.state', 'Only an approved message is scheduled.');
  if (!sendAt) throw new RecordError('msg.when', 'Choose the send time.');
  return putMsg(b, {
    ...m,
    state: 'scheduled',
    sendAt,
    history: ev(m, 'Scheduled', s, `${sendAt} ${m.zone}`),
  });
}
export function cancel(b: CommunicationBook, id: string, reason: string, s: Stamp): CommunicationBook {
  need(reason, 'msg.reason', 'Give the reason.');
  const m = msg(b, id);
  if (!['draft', 'review', 'approved', 'scheduled', 'blocked'].includes(m.state))
    throw new RecordError('msg.state', 'A published message is corrected, not cancelled.');
  return putMsg(b, { ...m, state: 'cancelled', history: ev(m, 'Cancelled: nothing dispatched', s, reason) });
}

/**
 * Runs scheduled messages due by `now` (a simulated clock). Each is revalidated first: an expired approval or
 * superseded source blocks it for review; nothing stale goes out (TA12-AT034, AT036).
 */
export function runSchedule(b: CommunicationBook, now: string, s: Stamp) {
  let next = b;
  const out: { id: string; result: string }[] = [];
  for (const m of b.messages.filter((x) => x.state === 'scheduled' && x.sendAt && x.sendAt <= now)) {
    const why = dispatchBlock(next, m, now);
    if (why) {
      next = putMsg(next, { ...m, state: 'blocked', history: ev(m, 'Dispatch blocked', s, why) });
      out.push({ id: m.id, result: why });
    } else {
      next = putMsg(next, publishNow(next, m, s));
      out.push({ id: m.id, result: 'Published; dispatches queued' });
    }
  }
  return { book: next, results: out };
}

export function markSourceSuperseded(b: CommunicationBook, id: string, s: Stamp): CommunicationBook {
  const m = msg(b, id);
  if (!m.source) throw new RecordError('msg.source', 'No source record.');
  return putMsg(b, {
    ...m,
    source: { ...m.source, superseded: true },
    history: ev(m, 'Source record superseded (recorded from the source area)', s),
  });
}

const NEXT: Partial<Record<DispatchState, readonly DispatchState[]>> = {
  queued: ['accepted', 'failed', 'unknown'],
  accepted: ['delivered', 'failed', 'unknown'],
  delivered: ['read'],
  unknown: ['delivered', 'failed'],
};
/** Simulated provider evidence, in order; read evidence only after delivery; inApp has no provider. */
export function recordEvidence(
  b: CommunicationBook,
  id: string,
  dispatchId: string,
  state: DispatchState,
  s: Stamp,
): CommunicationBook {
  const m = msg(b, id);
  const d = m.dispatches.find((x) => x.id === dispatchId);
  if (!d) throw new RecordError('dsp.none', 'No such dispatch.');
  const allowed = d.channel === 'inApp' && d.state === 'queued' ? ['delivered'] : (NEXT[d.state] ?? []);
  if (!allowed.includes(state))
    throw new RecordError(
      'dsp.order',
      `${DISPATCH_LABEL[d.state]} cannot become ${DISPATCH_LABEL[state].toLowerCase()}.`,
    );
  return putMsg(b, {
    ...m,
    dispatches: m.dispatches.map((x) => (x.id === dispatchId ? { ...x, state } : x)),
    history: ev(
      m,
      `Evidence: ${DISPATCH_LABEL[state]}`,
      s,
      `${personName(b, d.personId)} · ${CHANNEL_LABEL[d.channel]}`,
    ),
  });
}
/** Bounded retry on the same dispatch record: no duplicate dispatch (TA12-AT056, AT057). */
export function retry(b: CommunicationBook, id: string, dispatchId: string, s: Stamp): CommunicationBook {
  const m = msg(b, id);
  const d = m.dispatches.find((x) => x.id === dispatchId);
  if (!d || !['failed', 'unknown'].includes(d.state))
    throw new RecordError('dsp.retry', 'Only a failed or unknown dispatch is retried.');
  if (d.attempts >= b.maxAttempts)
    throw new RecordError(
      'dsp.max',
      `Retry limit (${b.maxAttempts}) reached: review a permitted alternative channel.`,
    );
  return putMsg(b, {
    ...m,
    dispatches: m.dispatches.map((x) =>
      x.id === dispatchId ? { ...x, state: 'queued', attempts: x.attempts + 1 } : x,
    ),
    history: ev(m, `Retry ${d.attempts + 1} of ${b.maxAttempts}`, s, personName(b, d.personId)),
  });
}

/** An acknowledgment binds the version and a recipient; duplicates are reconciled, not double-counted. */
export function recordAck(b: CommunicationBook, id: string, personId: string, s: Stamp): CommunicationBook {
  const m = msg(b, id);
  if (!m.ackRequired) throw new RecordError('ack.none', 'This message does not ask for acknowledgment.');
  if (!m.snapshot?.recipients.some((r) => r.id === personId))
    throw new RecordError('ack.who', 'Not a recipient of this version.');
  if (m.acks.some((a) => a.personId === personId && a.version === m.version))
    throw new RecordError('ack.dup', 'Already acknowledged for this version.');
  return putMsg(b, {
    ...m,
    acks: [...m.acks, { personId, version: m.version, at: s.at }],
    history: ev(m, 'Acknowledgment recorded (placeholder)', s, personName(b, personId)),
  });
}

/**
 * A correction is a linked new message (draft). Queued dispatches of the original are cancelled; anything
 * already delivered cannot be recalled. Prior acknowledgments stay with the original version.
 */
export function correct(b: CommunicationBook, id: string, note: string, s: Stamp): CommunicationBook {
  need(note, 'cor.note', 'Say what the correction changes.');
  const m = msg(b, id);
  if (m.state !== 'published' && m.state !== 'blocked')
    throw new RecordError('cor.state', 'Only a published or blocked message is corrected.');
  const nid = `MSG-${b.messages.length + 1}`;
  const orig: Message = {
    ...m,
    state: 'corrected',
    dispatches: m.dispatches.map((d) => (d.state === 'queued' ? { ...d, state: 'cancelled' } : d)),
    history: ev(m, `Superseded by ${nid}`, s, note),
  };
  return {
    ...b,
    messages: [
      ...b.messages.map((x) => (x.id === id ? orig : x)),
      {
        ...m,
        id: nid,
        subject: `Correction: ${m.subject.replace(/^Correction: /, '')}`,
        state: 'draft',
        version: 1,
        versions: [
          {
            v: 1,
            subject: `Correction: ${m.subject}`,
            body: m.body,
            audience: m.audience,
            channels: m.channels,
            at: s.at,
          },
        ],
        source: m.source ? { ...m.source, superseded: false } : null,
        approval: null,
        snapshot: null,
        dispatches: [],
        acks: [],
        sendAt: null,
        correctionOf: m.id,
        history: [{ action: `Correction of ${m.id}`, note, ...s }],
      },
    ],
  };
}

// ---------- Conversations ----------

function conv(b: CommunicationBook, id: string) {
  const c = b.conversations.find((x) => x.id === id);
  if (!c) throw new RecordError('conv.none', 'No such conversation.');
  return c;
}
function putConv(b: CommunicationBook, c: Conversation): CommunicationBook {
  return { ...b, conversations: b.conversations.map((x) => (x.id === c.id ? c : x)) };
}

/**
 * Private adult-to-minor messaging is restricted by default (TA-012 §20): a direct conversation between a
 * staff member and a minor needs a guardian included, and only once that policy is verified.
 */
export function startDirect(
  b: CommunicationBook,
  staffId: string,
  personIds: readonly string[],
  title: string,
): CommunicationBook {
  need(title, 'conv.title', 'Give the conversation a subject.');
  if (!personIds.length) throw new RecordError('conv.members', 'Choose who the conversation is with.');
  const people = personIds.map((id) => person(b, id)).filter((p): p is Person => !!p);
  const minors = people.filter((p) => p.minor);
  if (minors.length) {
    if (b.minorDirect === 'restricted')
      throw new RecordError(
        'conv.minor',
        'Private adult-to-minor messaging is restricted until organizational safeguards are verified. Use a team conversation or include a guardian once the policy allows.',
      );
    for (const mnr of minors)
      if (
        !people.some(
          (g) => g.kind === 'guardian' && g.relationship === 'verified' && g.athletes.includes(mnr.id),
        )
      )
        throw new RecordError('conv.guardian', `${mnr.name}: include a verified guardian.`);
  }
  return {
    ...b,
    conversations: [
      ...b.conversations,
      {
        id: `CONV-${b.conversations.length + 1}`,
        title: title.trim(),
        kind: minors.length ? 'family' : 'direct',
        context: 'Direct',
        members: Object.fromEntries([staffId, ...personIds].map((id) => [id, 0])),
        assigned: staffId,
        state: 'open',
        posts: [],
      },
    ],
  };
}
export function setMinorPolicy(b: CommunicationBook, p: CommunicationBook['minorDirect'], role: string) {
  head(role, 'records the verified safeguarding policy');
  return { ...b, minorDirect: p };
}
/** Joining grants no earlier history (TA12-AT014). */
export function addMember(b: CommunicationBook, id: string, personId: string, role: string) {
  head(role, 'changes conversation membership');
  const c = conv(b, id);
  if (personId in c.members) throw new RecordError('conv.member', 'Already a member.');
  return putConv(b, { ...c, members: { ...c.members, [personId]: c.posts.length } });
}
export function visiblePosts(c: Conversation, personId: string) {
  if (!(personId in c.members)) return [];
  return c.posts.slice(c.members[personId]);
}
export function reply(
  b: CommunicationBook,
  id: string,
  by: string,
  text: string,
  s: Stamp,
): CommunicationBook {
  need(text, 'conv.text', 'Write the reply.');
  const c = conv(b, id);
  if (!(by in c.members)) throw new RecordError('conv.member', 'Only conversation members reply.');
  return putConv(b, {
    ...c,
    state: by.startsWith('coach') || person(b, by)?.kind === 'staff' ? 'open' : 'needsResponse',
    posts: [...c.posts, { by, at: s.at, text: text.trim() }],
  });
}
export function assignConversation(b: CommunicationBook, id: string, staffId: string, role: string) {
  head(role, 'assigns conversations');
  const c = conv(b, id);
  if (!(staffId in c.members))
    throw new RecordError('conv.member', 'Assign a staff member of the conversation.');
  return putConv(b, { ...c, assigned: staffId });
}
export function resolveConversation(b: CommunicationBook, id: string): CommunicationBook {
  const c = conv(b, id);
  return putConv(b, { ...c, state: 'resolved' });
}

// ---------- Preferences ----------

/** Records a preference change (placeholder for the family experience). Applies to future dispatches only. */
export function setPreference(
  b: CommunicationBook,
  personId: string,
  cat: Category,
  channel: Channel,
  on: boolean,
): CommunicationBook {
  const p = person(b, personId);
  if (!p) throw new RecordError('pref.none', 'No such person.');
  if (cat === 'emergency')
    throw new RecordError('pref.emergency', 'Emergency channels follow verified institutional policy.');
  const cur = p.prefs[cat] ?? CHANNELS;
  const next = on ? [...new Set([...cur, channel])] : cur.filter((c) => c !== channel);
  return {
    ...b,
    people: b.people.map((x) => (x.id === personId ? { ...x, prefs: { ...x.prefs, [cat]: next } } : x)),
  };
}
export function setPersonFlag(
  b: CommunicationBook,
  personId: string,
  flag: 'promotional' | 'smsConsent' | 'active',
  on: boolean,
): CommunicationBook {
  return { ...b, people: b.people.map((x) => (x.id === personId ? { ...x, [flag]: on } : x)) };
}

// ---------- Derived ----------

export function ackStatus(m: Message) {
  const need_ = m.ackRequired && m.snapshot ? m.snapshot.recipients.length : 0;
  const got = m.acks.filter(
    (a) => a.version === m.version && m.snapshot?.recipients.some((r) => r.id === a.personId),
  ).length;
  return { required: need_, received: got, pending: need_ - got };
}

/** Exceptions needing a person's attention. Never a penalty for an athlete or family. */
export function exceptions(b: CommunicationBook, today: string) {
  const out: { id: string; messageId: string; kind: string; detail: string }[] = [];
  for (const m of b.messages) {
    if (m.state === 'blocked')
      out.push({
        id: `${m.id}-blocked`,
        messageId: m.id,
        kind: 'Dispatch blocked',
        detail: m.history.at(-1)?.note ?? '',
      });
    if (m.state === 'approved' || m.state === 'scheduled') {
      const why = dispatchBlock(b, m, today);
      if (why)
        out.push({
          id: `${m.id}-stale`,
          messageId: m.id,
          kind: 'Approval or source no longer valid',
          detail: why,
        });
    }
    if (m.state !== 'published') continue;
    for (const d of m.dispatches)
      if (d.state === 'failed' || d.state === 'unknown')
        out.push({
          id: d.id,
          messageId: m.id,
          kind: d.state === 'failed' ? 'Channel delivery failure' : 'Delivery unknown',
          detail: `${personName(b, d.personId)} · ${CHANNEL_LABEL[d.channel]} · attempt ${d.attempts} of ${b.maxAttempts}`,
        });
    const changed = m.snapshot?.recipients.filter((r) => !person(b, r.id)?.active) ?? [];
    if (changed.length)
      out.push({
        id: `${m.id}-aud`,
        messageId: m.id,
        kind: 'Audience membership changed',
        detail: `${changed.length} recipient(s) no longer active`,
      });
  }
  return out;
}

/** Twelve independent communication dimensions (TA-012 §6.1). Never combined into a score. */
export function commDims(b: CommunicationBook, today: string) {
  const live = b.messages.filter((m) => !['cancelled'].includes(m.state));
  const published = b.messages.filter((m) => m.snapshot);
  const disp = published.flatMap((m) => m.dispatches);
  const ext = disp.filter((d) => d.channel !== 'inApp');
  const excl = published.flatMap((m) => m.snapshot!.exclusions);
  const acks = published.map(ackStatus);
  const convs = b.conversations.filter((c) => c.state !== 'resolved');
  const final_ = (d: Dispatch) => ['delivered', 'failed', 'read', 'cancelled'].includes(d.state);
  return [
    {
      id: 'preparation',
      label: 'Preparation',
      v: live.filter((m) => m.state === 'draft').length,
      n: null,
      unit: 'drafts in preparation',
    },
    {
      id: 'audience',
      label: 'Audience',
      v: published.reduce((n, m) => n + m.snapshot!.recipients.length, 0),
      n: null,
      unit: 'resolved recipients across published messages (people per message)',
    },
    {
      id: 'consent',
      label: 'Consent',
      v: excl.length,
      n: null,
      unit: 'audience or channel exclusions with a recorded reason',
    },
    {
      id: 'review',
      label: 'Review',
      v: live.filter((m) => m.state === 'review').length,
      n: null,
      unit: 'messages awaiting approval',
    },
    {
      id: 'publication',
      label: 'Publication',
      v: published.length,
      n: null,
      unit: 'messages published in EOS (not delivery)',
    },
    {
      id: 'dispatch',
      label: 'Dispatch',
      v: disp.length,
      n: null,
      unit: 'channel dispatch records (not people)',
    },
    {
      id: 'delivery',
      label: 'Delivery',
      v: disp.filter((d) => ['delivered', 'read'].includes(d.state)).length,
      n: disp.length,
      unit: 'dispatches with delivery evidence',
    },
    {
      id: 'read',
      label: 'Read evidence',
      v: ext.filter((d) => d.state === 'read').length,
      n: disp.filter((d) => ['delivered', 'read'].includes(d.state)).length,
      unit: 'delivered dispatches with read evidence (not comprehension)',
    },
    {
      id: 'ack',
      label: 'Acknowledgment',
      v: acks.reduce((n, a) => n + a.received, 0),
      n: acks.reduce((n, a) => n + a.required, 0),
      unit: 'required acknowledgments received; nonresponse is not refusal',
    },
    {
      id: 'response',
      label: 'Response',
      v: convs.filter((c) => c.state === 'needsResponse').length,
      n: null,
      unit: 'conversations needing a staff response',
    },
    {
      id: 'escalation',
      label: 'Escalation',
      v: exceptions(b, today).length,
      n: null,
      unit: 'exceptions for authorized follow-up',
    },
    {
      id: 'reconciliation',
      label: 'Reconciliation',
      v: disp.filter(final_).length,
      n: disp.length,
      unit: 'dispatches with a final disposition',
    },
  ];
}

// ---------- Planners ----------

export function audiencePlan(
  athletes: number,
  family: number,
  staff: number,
  duplicates: number,
  excluded: number,
) {
  const raw = Math.max(0, athletes) + Math.max(0, family) + Math.max(0, staff);
  const unique = Math.max(0, raw - Math.max(0, duplicates));
  const ex = Math.min(unique, Math.max(0, excluded));
  return { raw, unique, excluded: ex, eligible: unique - ex };
}
export function recurringPlan(weeks: number, perWeek: number, recipients: number) {
  const occ = Math.max(0, weeks) * Math.max(0, perWeek);
  return { occurrences: occ, instances: occ * Math.max(0, recipients) };
}
/** Hypothetical SMS cost in whole cents; TA-004 keeps financial authority. */
export function smsCost(
  recipients: number,
  perRecipient: number,
  pct: number,
  segments: number,
  rateDollars: number,
) {
  const smsPeople = Math.round((Math.max(0, recipients) * Math.min(100, Math.max(0, pct))) / 100);
  const segs = smsPeople * Math.max(0, perRecipient) * Math.max(1, segments);
  return { segments: segs, cents: Math.round(segs * Math.max(0, rateDollars) * 100) };
}
export function deliveryPlan(delivered: number, failed: number, unknown: number) {
  const t = Math.max(0, delivered) + Math.max(0, failed) + Math.max(0, unknown);
  const pct = (n: number) => (t ? Math.round((Math.max(0, n) / t) * 1000) / 10 : null);
  return { total: t, delivered: pct(delivered), failed: pct(failed), unknown: pct(unknown) };
}
export function ackPlan(required: number, received: number) {
  const r = Math.max(0, required);
  const got = Math.min(r, Math.max(0, received));
  return { pending: r - got, coverage: r ? Math.round((got / r) * 1000) / 10 : null };
}

// ---------- Fictional seed ----------

export function sampleCommunications(): CommunicationBook {
  const at = '2027-07-10T15:00:00.000Z';
  const by = 'coach-head';
  const athletes: Person[] = roster.list().map((a) => ({
    id: a.id,
    name: a.name,
    kind: 'athlete',
    group: a.group,
    athletes: [],
    relationship: null,
    minor: true,
    active: true,
    email: 'verified',
    sms: 'none',
    push: true,
    prefs: {},
    promotional: false,
    smsConsent: false,
  }));
  const g = (
    id: string,
    name: string,
    of: readonly string[],
    rel: 'verified' | 'pending',
    o: Partial<Person> = {},
  ): Person => ({
    id,
    name,
    kind: 'guardian',
    group: null,
    athletes: of,
    relationship: rel,
    minor: false,
    active: true,
    email: 'verified',
    sms: 'verified',
    push: false,
    prefs: {},
    promotional: false,
    smsConsent: true,
    ...o,
  });
  const guardians: Person[] = [
    g('G-avery', 'Guardian A (fictional)', ['avery'], 'verified', { promotional: true }),
    g('G-jordan', 'Guardian J (fictional)', ['jordan'], 'verified', { sms: 'unverified' }),
    g('G-sydney', 'Guardian S (fictional)', ['sydney'], 'pending'),
    g('G-hayes', 'Guardian H (fictional)', ['demo-1', 'demo-2'], 'verified', {
      prefs: { team: ['inApp', 'email'] },
    }),
    g('G-demo3', 'Guardian R (fictional)', ['demo-3'], 'verified', { smsConsent: false }),
    g('G-demo4', 'Guardian T (fictional)', ['demo-4'], 'verified', { email: 'none' }),
  ];
  const s = (id: string, name: string): Person => ({
    id,
    name,
    kind: 'staff',
    group: null,
    athletes: [],
    relationship: null,
    minor: false,
    active: true,
    email: 'verified',
    sms: 'verified',
    push: true,
    prefs: {},
    promotional: false,
    smsConsent: true,
  });
  const people = [
    ...athletes,
    ...guardians,
    s('coach-head', 'Head Coach'),
    s('coach-asst', 'Assistant Coach'),
    s('staff-trainer', 'Athletic trainer (fictional)'),
  ];
  const aud = (o: Partial<Audience>): Audience => ({
    groups: 'all',
    athletes: false,
    families: false,
    staff: false,
    individuals: [],
    ...o,
  });
  const base = (
    id: string,
    subject: string,
    body: string,
    category: Category,
    audience: Audience,
    channels: Channel[],
    o: Partial<Message> = {},
  ): Message => ({
    id,
    subject,
    body,
    category,
    source: null,
    audience,
    channels,
    ackRequired: false,
    sendAt: null,
    zone: 'America/New_York',
    version: 1,
    versions: [{ v: 1, subject, body, audience, channels, at }],
    state: 'draft',
    approval: null,
    snapshot: null,
    dispatches: [],
    acks: [],
    correctionOf: null,
    campaign: null,
    history: [{ action: 'Draft prepared', by, at }],
    ...o,
  });
  const approval = (m: Message, expires: string): Approval => ({
    version: 1,
    audience: audienceKey(m.audience),
    channels: m.channels,
    expires,
    reference: null,
    by,
    at,
  });
  let book: CommunicationBook = {
    id: 'communications',
    people,
    messages: [],
    conversations: [],
    campaigns: [],
    approvalDays: 7,
    maxAttempts: 3,
    minorDirect: 'restricted',
  };
  const m1 = base(
    'MSG-1',
    'Thursday practice moves to the turf field',
    'Thursday practice moves to the turf field (fictional) because of a facility restriction. Times are unchanged; see your team schedule.',
    'practice',
    aud({ athletes: true, families: true, groups: ['Girls G3'] }),
    ['inApp', 'email'],
    { source: { pkg: 'TA-011', ref: 'Facility restriction FR-3', superseded: false }, state: 'review' },
  );
  const m2pre = base(
    'MSG-2',
    'Season Opener itinerary',
    'The Season Opener itinerary is in your team schedule. Please review it and acknowledge.',
    'travel',
    aud({ athletes: true, families: true, groups: ['Girls G1', 'Girls G2'] }),
    ['inApp', 'email', 'sms'],
    {
      ackRequired: true,
      source: { pkg: 'TA-006', ref: 'Trip itinerary v2', superseded: false },
      state: 'approved',
    },
  );
  const m2: Message = { ...m2pre, approval: approval(m2pre, '2027-07-16') };
  const m3pre = base(
    'MSG-3',
    'Weekly team brief',
    'This week: Saturday breakfast, Thursday turf practice and uniform pickup. Details are in the team calendar.',
    'team',
    aud({ athletes: true, families: true }),
    ['inApp', 'email'],
    { sendAt: '2027-07-14T07:00', state: 'scheduled' },
  );
  const m3: Message = { ...m3pre, approval: approval(m3pre, '2027-07-20') };
  const m4pre = base(
    'MSG-4',
    'Uniform distribution reminder',
    'Uniform and equipment distribution is Tuesday July 20, 4:00–6:00 p.m., in the equipment room (fictional).',
    'equipment',
    aud({ athletes: true, families: true, groups: ['Boys G1', 'Boys G2'] }),
    ['inApp', 'email'],
    {
      sendAt: '2027-07-12T17:00',
      state: 'scheduled',
      source: { pkg: 'TA-005', ref: 'Distribution event ED-2', superseded: false },
    },
  );
  const m4: Message = { ...m4pre, approval: approval(m4pre, '2027-07-11') };
  book = { ...book, messages: [m1, m2, m3, m4] };
  // A published equipment notice with simulated evidence, for delivery and acknowledgment tracking.
  const m5pre = base(
    'MSG-5',
    'Equipment pickup confirmation',
    'Please confirm you have read the equipment pickup instructions.',
    'equipment',
    aud({ individuals: ['avery', 'jordan', 'sydney', 'G-avery', 'G-jordan', 'G-hayes', 'G-demo3'] }),
    ['inApp', 'email', 'sms'],
    { ackRequired: true, state: 'approved' },
  );
  book = { ...book, messages: [...book.messages, { ...m5pre, approval: approval(m5pre, '2027-07-17') }] };
  book = publish(book, 'MSG-5', 'head', '2027-07-10', { by, at });
  const ev5 = (dispatchId: string, states: DispatchState[]) => {
    for (const st of states) book = recordEvidence(book, 'MSG-5', dispatchId, st, { by, at });
  };
  ev5('MSG-5-v1-avery-inApp', ['delivered']);
  ev5('MSG-5-v1-avery-email', ['accepted', 'delivered', 'read']);
  ev5('MSG-5-v1-jordan-email', ['accepted', 'failed']);
  ev5('MSG-5-v1-G-avery-email', ['accepted', 'delivered']);
  ev5('MSG-5-v1-G-avery-sms', ['accepted', 'unknown']);
  ev5('MSG-5-v1-G-hayes-sms', ['accepted', 'delivered']);
  book = recordAck(book, 'MSG-5', 'avery', { by, at });
  book = recordAck(book, 'MSG-5', 'G-avery', { by, at });
  const day = 0;
  const conversations: Conversation[] = [
    {
      id: 'CONV-1',
      title: 'Will practice move indoors on Thursday?',
      kind: 'family',
      context: 'Practice · Girls G3',
      members: { 'coach-head': day, 'coach-asst': day, 'G-avery': day },
      assigned: 'coach-asst',
      state: 'needsResponse',
      posts: [
        {
          by: 'G-avery',
          at: '2027-07-12T21:00:00.000Z',
          text: 'Will practice move indoors on Thursday if it storms?',
        },
      ],
    },
    {
      id: 'CONV-2',
      title: 'Season Opener departure arrangements',
      kind: 'operational',
      context: 'Travel · TA-006 trip',
      members: { 'coach-head': day, 'coach-asst': day },
      assigned: 'coach-head',
      state: 'open',
      posts: [
        {
          by: 'coach-asst',
          at: '2027-07-05T14:00:00.000Z',
          text: 'Proposed 6:15 a.m. departure; please review.',
        },
        {
          by: 'coach-head',
          at: '2027-07-06T14:00:00.000Z',
          text: 'Approved in Travel; notice to families follows.',
        },
      ],
    },
    {
      id: 'CONV-3',
      title: 'Weekly practice planning',
      kind: 'staff',
      context: 'Coaching staff',
      members: { 'coach-head': day, 'coach-asst': day, 'staff-trainer': 1 },
      assigned: null,
      state: 'open',
      posts: [
        { by: 'coach-head', at: '2027-07-02T13:00:00.000Z', text: 'Draft week 8 plan is in Planning.' },
        {
          by: 'staff-trainer',
          at: '2027-07-09T13:00:00.000Z',
          text: 'Two athletes on modified activity this week (details in clearance).',
        },
      ],
    },
    {
      id: 'CONV-4',
      title: 'Athletic trainer coordination',
      kind: 'restricted',
      context: 'Restricted · Sports medicine',
      members: { 'coach-head': day, 'staff-trainer': day },
      assigned: 'staff-trainer',
      state: 'open',
      posts: [
        {
          by: 'staff-trainer',
          at: '2027-07-09T15:00:00.000Z',
          text: 'Restricted: minimum-necessary status only; clinical detail stays in Sports Medicine.',
        },
      ],
    },
  ];
  const campaigns: Campaign[] = [
    {
      id: 'CMP-1',
      name: 'Preseason registration',
      purpose: 'operational',
      steps: [
        { week: 1, title: 'Registration opening', messageId: null },
        { week: 1, title: 'Family information', messageId: null },
        { week: 2, title: 'Outstanding requirements (individualized)', messageId: null },
        { week: 3, title: 'Deadline reminder (applicable recipients)', messageId: null },
        { week: 4, title: 'Final administrative review (staff)', messageId: null },
      ],
    },
    {
      id: 'CMP-2',
      name: 'Booster fall fundraiser',
      purpose: 'promotional',
      steps: [{ week: 1, title: 'Fundraiser announcement', messageId: null }],
    },
  ];
  return { ...book, conversations, campaigns };
}
