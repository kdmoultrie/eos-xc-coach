// 011-TA.3 Competition & Meet Operations (EOS-TA-007), extending the accepted Competition screens:
// meet registration and athlete entry submission kept distinct; a submitted entry is never accepted and an
// accepted entry never authorizes participation; participation dependencies come from the existing records
// (registration, clearance, entry acceptance, travel, lineup authorization) and are never combined;
// scratches and substitutions keep the original entry and cannot override a published prohibition;
// official results are versioned and reconciled against coach-recorded finishes, and a missing result is
// never read as DNS. Cross country only. Organizer actions are recorded with references; EOS submits nothing.
import type { EntryStatus } from './competition';

export class MeetOpsError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
interface Event extends Stamp {
  readonly action: string;
  readonly note?: string;
}

export type RegState = 'notStarted' | 'preparing' | 'submitted' | 'confirmed' | 'notAttending';
export const REG_LABEL: Readonly<Record<RegState, string>> = {
  notStarted: 'Not started',
  preparing: 'Preparing',
  submitted: 'Submitted (recorded)',
  confirmed: 'Confirmed by organizer',
  notAttending: 'Not attending',
};
export type EntryState =
  | 'draft'
  | 'prepared'
  | 'submitted'
  | 'accepted'
  | 'waitlisted'
  | 'rejected'
  | 'revisionPending'
  | 'scratched';
export const ENTRY_STATE_LABEL: Readonly<Record<EntryState, string>> = {
  draft: 'Draft',
  prepared: 'Prepared',
  submitted: 'Submitted',
  accepted: 'Accepted by organizer',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  revisionPending: 'Revision pending',
  scratched: 'Scratched',
};
export interface EntryRecord {
  readonly level: 'varsity' | 'jv';
  readonly state: EntryState;
  readonly history: readonly Event[];
}

export type ScratchState = 'proposed' | 'approved' | 'submitted' | 'acknowledged' | 'declined' | 'cancelled';
export const SCRATCH_LABEL: Readonly<Record<ScratchState, string>> = {
  proposed: 'Proposed',
  approved: 'Approved by head coach',
  submitted: 'Submitted to organizer (recorded)',
  acknowledged: 'Organizer acknowledged',
  declined: 'Organizer declined',
  cancelled: 'Cancelled',
};
export interface Scratch extends Stamp {
  readonly id: string;
  readonly athleteId: string;
  readonly replacement: string | null;
  readonly reason: string;
  readonly state: ScratchState;
  readonly reference: string | null;
  readonly history: readonly Event[];
}

export type ResultClass = 'timingProvisional' | 'organizerPublished' | 'officialCorrected' | 'disputed';
export const RESULT_CLASS_LABEL: Readonly<Record<ResultClass, string>> = {
  timingProvisional: 'Timing provider (provisional)',
  organizerPublished: 'Organizer published',
  officialCorrected: 'Official corrected',
  disputed: 'Disputed',
};
export type OfficialStatus = 'finished' | 'dns' | 'dnf' | 'dq';
export const OFFICIAL_LABEL: Readonly<Record<OfficialStatus, string>> = {
  finished: 'Finished',
  dns: 'DNS',
  dnf: 'DNF',
  dq: 'DQ',
};
export interface ResultVersion extends Stamp {
  readonly cls: ResultClass;
  readonly status: OfficialStatus;
  readonly seconds: number | null;
  readonly place: number | null;
  readonly source: string;
}

export interface MeetOps {
  readonly competitionId: string;
  readonly registration: {
    readonly state: RegState;
    readonly deadline: string | null;
    readonly organizer: string;
    readonly entryFeeCents: number;
    readonly teamFeeCents: number;
    readonly reference: string | null;
    readonly history: readonly Event[];
  };
  readonly entries: Readonly<Record<string, EntryRecord>>;
  readonly scratches: readonly Scratch[];
  readonly results: Readonly<Record<string, readonly ResultVersion[]>>;
  readonly closeout: Readonly<Record<string, Stamp | null>>;
  readonly closed?: Stamp & { readonly open: readonly string[] };
}

export interface MeetOpsBook {
  readonly id: 'meetops';
  readonly meets: Readonly<Record<string, MeetOps>>;
}

function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** A new meet record with fictional planning defaults: deadline ten days before, $15 per entry, $50 team fee. */
export function newMeetOps(c: { id: string; name: string; date: string | null }): MeetOps {
  return {
    competitionId: c.id,
    registration: {
      state: 'notStarted',
      deadline: c.date ? addDays(c.date, -10) : null,
      organizer: `${c.name} meet management (fictional)`,
      entryFeeCents: 1500,
      teamFeeCents: 5000,
      reference: null,
      history: [],
    },
    entries: {},
    scratches: [],
    results: {},
    closeout: {},
  };
}

export const emptyBook = (): MeetOpsBook => ({ id: 'meetops', meets: {} });

// ---------- Entries follow the lineup ----------

/**
 * Brings entry records in line with the meet's lineups: newly entered athletes become drafts; athletes
 * removed from the lineup lose a draft or prepared entry, but a submitted or accepted entry is kept and
 * marked revision pending (it changes only through the organizer).
 */
export function syncEntries(m: MeetOps, lineup: Readonly<Record<string, EntryStatus>>, s: Stamp): MeetOps {
  const entries: Record<string, EntryRecord> = { ...m.entries };
  let changed = false;
  for (const [id, st] of Object.entries(lineup)) {
    if (st === 'notEntered') continue;
    const e = entries[id];
    if (!e) {
      entries[id] = { level: st, state: 'draft', history: [{ action: 'Draft entry from the lineup', ...s }] };
      changed = true;
    } else if (e.level !== st && ['draft', 'prepared'].includes(e.state)) {
      entries[id] = { ...e, level: st };
      changed = true;
    }
  }
  for (const [id, e] of Object.entries(entries)) {
    const inLineup = lineup[id] && lineup[id] !== 'notEntered';
    if (inLineup) continue;
    if (e.state === 'draft' || e.state === 'prepared') {
      delete entries[id];
      changed = true;
    } else if (
      ['submitted', 'accepted', 'waitlisted'].includes(e.state) &&
      !m.scratches.some(
        (x) =>
          (x.athleteId === id && x.state !== 'cancelled') ||
          (x.replacement === id && x.state === 'acknowledged'),
      )
    ) {
      entries[id] = {
        ...e,
        state: 'revisionPending',
        history: [
          ...e.history,
          { action: 'Removed from the lineup after submission: revision pending', ...s },
        ],
      };
      changed = true;
    }
  }
  return changed ? { ...m, entries } : m;
}

// ---------- Registration ----------

export function setRegistration(
  m: MeetOps,
  state: RegState,
  reference: string,
  role: string,
  s: Stamp,
): MeetOps {
  if ((state === 'submitted' || state === 'confirmed') && !reference.trim())
    throw new MeetOpsError(
      'reg.ref',
      state === 'submitted'
        ? 'Record the submission evidence (confirmation number or message).'
        : 'Record the organizer’s confirmation reference.',
    );
  if (state === 'confirmed' && role !== 'head')
    throw new MeetOpsError('reg.role', 'Only the head coach records the organizer’s confirmation here.');
  if (state === 'confirmed' && m.registration.state !== 'submitted')
    throw new MeetOpsError('reg.order', 'Record the submission before the organizer’s confirmation.');
  return {
    ...m,
    registration: {
      ...m.registration,
      state,
      reference: reference.trim() || m.registration.reference,
      history: [...m.registration.history, { action: REG_LABEL[state], note: reference || undefined, ...s }],
    },
  };
}

function setEntry(
  m: MeetOps,
  id: string,
  state: EntryState,
  action: string,
  s: Stamp,
  note?: string,
): MeetOps {
  const e = m.entries[id];
  return {
    ...m,
    entries: { ...m.entries, [id]: { ...e, state, history: [...e.history, { action, note, ...s }] } },
  };
}

export function prepareEntries(m: MeetOps, s: Stamp): MeetOps {
  if (m.registration.state === 'notStarted' || m.registration.state === 'notAttending')
    throw new MeetOpsError('entry.reg', 'Start the meet registration before preparing entries.');
  const ids = Object.keys(m.entries).filter((id) => m.entries[id].state === 'draft');
  if (!ids.length) throw new MeetOpsError('entry.none', 'No draft entries to prepare.');
  return ids.reduce((x, id) => setEntry(x, id, 'prepared', 'Prepared for submission', s), m);
}

/** Records that the prepared entries were submitted to the organizer (outside EOS), with the evidence. */
export function submitEntries(m: MeetOps, reference: string, s: Stamp): MeetOps {
  if (!['submitted', 'confirmed'].includes(m.registration.state))
    throw new MeetOpsError('entry.reg', 'Record the meet registration as submitted first.');
  if (!reference.trim()) throw new MeetOpsError('entry.ref', 'Record the submission evidence.');
  const ids = Object.keys(m.entries).filter((id) => m.entries[id].state === 'prepared');
  if (!ids.length) throw new MeetOpsError('entry.none', 'No prepared entries to submit.');
  return ids.reduce((x, id) => setEntry(x, id, 'submitted', 'Submitted (recorded)', s, reference), m);
}

/** The organizer's disposition for submitted entries, from its published entry list or message. */
export function recordEntryDisposition(
  m: MeetOps,
  ids: readonly string[],
  d: 'accepted' | 'waitlisted' | 'rejected',
  reference: string,
  role: string,
  s: Stamp,
): MeetOps {
  if (role !== 'head')
    throw new MeetOpsError('entry.role', 'Only the head coach records organizer dispositions here.');
  if (!reference.trim())
    throw new MeetOpsError(
      'entry.ref',
      'Record the organizer’s reference (published entry list or message).',
    );
  const ok = ids.filter((id) =>
    ['submitted', 'waitlisted', 'revisionPending'].includes(m.entries[id]?.state),
  );
  if (!ok.length) throw new MeetOpsError('entry.none', 'No submitted entries selected.');
  return ok.reduce((x, id) => setEntry(x, id, d, `${ENTRY_STATE_LABEL[d]} (recorded)`, s, reference), m);
}

// ---------- Participation dependencies ----------

export type DepState = 'satisfied' | 'pending' | 'blocked' | 'notApplicable';
export interface Dependency {
  readonly id: string;
  readonly label: string;
  readonly state: DepState;
  readonly detail: string;
  readonly authority: string;
}

/**
 * The TA-007 §14 dependencies for one athlete, each from its own record. Never combined; the result never
 * authorizes participation. A fee balance is never a dependency.
 */
export function dependencies(x: {
  registration: { state: 'verified' | 'unresolved' | 'notConnected'; detail: string };
  medical: 'clear' | 'restricted' | 'prohibited' | 'unresolved';
  medicalNote: string;
  entry: EntryRecord | undefined;
  travel: { state: DepState; detail: string };
  lineupAuthorized: boolean;
}): Dependency[] {
  const e = x.entry?.state;
  return [
    {
      id: 'registration',
      label: 'Administrative registration',
      state:
        x.registration.state === 'verified'
          ? 'satisfied'
          : x.registration.state === 'notConnected'
            ? 'notApplicable'
            : 'pending',
      detail: x.registration.detail,
      authority: 'Registration & Compliance (TA-002)',
    },
    {
      id: 'medical',
      label: 'Medical participation status (competition)',
      state:
        x.medical === 'clear' || x.medical === 'restricted'
          ? 'satisfied'
          : x.medical === 'prohibited'
            ? 'blocked'
            : 'pending',
      detail: x.medicalNote,
      authority: 'Physicals & Clearance (TA-003)',
    },
    {
      id: 'entry',
      label: 'Organizer entry acceptance',
      state: e === 'accepted' ? 'satisfied' : e === 'rejected' || e === 'scratched' ? 'blocked' : 'pending',
      detail: e ? ENTRY_STATE_LABEL[e] : 'Not entered',
      authority: 'Meet organizer',
    },
    {
      id: 'travel',
      label: 'Travel authorization',
      state: x.travel.state,
      detail: x.travel.detail,
      authority: 'Travel & Logistics (TA-006)',
    },
    {
      id: 'lineup',
      label: 'Competition authorization (lineup)',
      state: x.lineupAuthorized ? 'satisfied' : 'pending',
      detail: x.lineupAuthorized ? 'Lineup authorized by the head coach' : 'Lineup not authorized',
      authority: 'Head coach',
    },
  ];
}

// ---------- Scratches and substitutions ----------

export function requestScratch(
  m: MeetOps,
  athleteId: string,
  replacement: string | null,
  reason: string,
  replacementStatus: 'clear' | 'restricted' | 'prohibited' | 'unresolved' | null,
  s: Stamp,
): MeetOps {
  const e = m.entries[athleteId];
  if (!e || !['submitted', 'accepted', 'waitlisted'].includes(e.state))
    throw new MeetOpsError(
      'scratch.entry',
      'Only a submitted or accepted entry is scratched; remove a draft from the lineup instead.',
    );
  if (!reason.trim()) throw new MeetOpsError('scratch.reason', 'Give the reason for the scratch.');
  if (m.scratches.some((x) => x.athleteId === athleteId && !['declined', 'cancelled'].includes(x.state)))
    throw new MeetOpsError('scratch.open', 'A scratch for this athlete is already in progress.');
  if (replacement) {
    if (replacement === athleteId) throw new MeetOpsError('scratch.same', 'Choose a different replacement.');
    if (m.entries[replacement] && m.entries[replacement].state !== 'scratched')
      throw new MeetOpsError('scratch.entered', 'The replacement already has an entry.');
    if (replacementStatus === 'prohibited')
      throw new MeetOpsError(
        'scratch.prohibited',
        'The replacement is not authorized to compete under a published restriction; a substitution cannot override it.',
      );
  }
  const id = `SCR-${m.scratches.length + 1}`;
  return {
    ...m,
    scratches: [
      ...m.scratches,
      {
        id,
        athleteId,
        replacement,
        reason,
        state: 'proposed',
        reference: null,
        history: [{ action: 'Scratch proposed', note: reason, ...s }],
        ...s,
      },
    ],
  };
}

function putScratch(m: MeetOps, x: Scratch): MeetOps {
  return { ...m, scratches: m.scratches.map((y) => (y.id === x.id ? x : y)) };
}
function scratchOf(m: MeetOps, id: string) {
  const x = m.scratches.find((y) => y.id === id);
  if (!x) throw new MeetOpsError('scratch.none', 'No such scratch.');
  return x;
}

export function approveScratch(m: MeetOps, id: string, role: string, s: Stamp): MeetOps {
  if (role !== 'head') throw new MeetOpsError('scratch.role', 'Only the head coach approves a scratch.');
  const x = scratchOf(m, id);
  if (x.state !== 'proposed') throw new MeetOpsError('scratch.state', 'Only a proposed scratch is approved.');
  return putScratch(m, {
    ...x,
    state: 'approved',
    history: [...x.history, { action: 'Approved by head coach', ...s }],
  });
}

export function submitScratch(m: MeetOps, id: string, reference: string, s: Stamp): MeetOps {
  const x = scratchOf(m, id);
  if (x.state !== 'approved')
    throw new MeetOpsError('scratch.state', 'Approve the scratch before recording its submission.');
  if (!reference.trim()) throw new MeetOpsError('scratch.ref', 'Record the submission evidence.');
  return putScratch(m, {
    ...x,
    state: 'submitted',
    reference,
    history: [...x.history, { action: 'Submitted to organizer (recorded)', note: reference, ...s }],
  });
}

/** The organizer's disposition. On acknowledgment the original entry is scratched (kept) and the replacement accepted. */
export function recordScratchDisposition(
  m: MeetOps,
  id: string,
  acknowledged: boolean,
  reference: string,
  role: string,
  s: Stamp,
): MeetOps {
  if (role !== 'head')
    throw new MeetOpsError('scratch.role', 'Only the head coach records the organizer’s disposition.');
  if (!reference.trim()) throw new MeetOpsError('scratch.ref', 'Record the organizer’s reference.');
  const x = scratchOf(m, id);
  if (x.state !== 'submitted') throw new MeetOpsError('scratch.state', 'Record the submission first.');
  let next = putScratch(m, {
    ...x,
    state: acknowledged ? 'acknowledged' : 'declined',
    history: [
      ...x.history,
      { action: acknowledged ? 'Organizer acknowledged' : 'Organizer declined', note: reference, ...s },
    ],
  });
  if (!acknowledged) return next;
  next = setEntry(next, x.athleteId, 'scratched', 'Scratched (organizer acknowledged)', s, reference);
  if (x.replacement) {
    const level = m.entries[x.athleteId].level;
    next = {
      ...next,
      entries: {
        ...next.entries,
        [x.replacement]: {
          level,
          state: 'accepted',
          history: [
            {
              action: `Substitution for ${x.athleteId} accepted by organizer (recorded)`,
              note: reference,
              ...s,
            },
          ],
        },
      },
    };
  }
  return next;
}

export function cancelScratch(m: MeetOps, id: string, s: Stamp): MeetOps {
  const x = scratchOf(m, id);
  if (!['proposed', 'approved'].includes(x.state))
    throw new MeetOpsError('scratch.state', 'A submitted scratch changes only through the organizer.');
  return putScratch(m, { ...x, state: 'cancelled', history: [...x.history, { action: 'Cancelled', ...s }] });
}

// ---------- Results ----------

export function addResult(
  m: MeetOps,
  athleteId: string,
  r: {
    cls: ResultClass;
    status: OfficialStatus;
    seconds: number | null;
    place: number | null;
    source: string;
  },
  role: string,
  s: Stamp,
): MeetOps {
  if (role !== 'head')
    throw new MeetOpsError('result.role', 'Only the head coach records official result versions here.');
  if (!r.source.trim())
    throw new MeetOpsError(
      'result.source',
      'Record the result source (organizer, timing provider or correction notice).',
    );
  if (r.status === 'finished' && (r.seconds === null || r.seconds <= 0))
    throw new MeetOpsError('result.time', 'A finish needs a time.');
  if (r.status !== 'finished' && r.seconds !== null)
    throw new MeetOpsError('result.time', 'Only a finish carries a time.');
  const prior = m.results[athleteId] ?? [];
  if (r.cls === 'officialCorrected' && !prior.some((v) => v.cls === 'organizerPublished'))
    throw new MeetOpsError(
      'result.correct',
      'A correction supersedes a published result; record that first.',
    );
  return { ...m, results: { ...m.results, [athleteId]: [...prior, { ...r, ...s }] } };
}

/** The current authoritative version: the latest published or corrected result unless a later dispute holds it. */
export function officialOf(versions: readonly ResultVersion[] | undefined) {
  if (!versions?.length) return { version: null, disputed: false };
  const last = versions[versions.length - 1];
  const auth =
    [...versions].reverse().find((v) => v.cls === 'organizerPublished' || v.cls === 'officialCorrected') ??
    null;
  return {
    version: auth,
    disputed: last.cls === 'disputed',
    provisional: !auth ? (versions.filter((v) => v.cls === 'timingProvisional').at(-1) ?? null) : null,
  };
}

export type Match = 'matched' | 'different' | 'pending' | 'disputed' | 'noCoachRecord';
export const MATCH_LABEL: Readonly<Record<Match, string>> = {
  matched: 'Matched',
  different: 'Differs: review',
  pending: 'Official result pending',
  disputed: 'Disputed',
  noCoachRecord: 'No coach record',
};
/** Compares the authoritative result with the coach-recorded finish (within 1 s). Matching is not validation. */
export function reconcile(
  versions: readonly ResultVersion[] | undefined,
  coachSeconds: number | null,
): Match {
  const o = officialOf(versions);
  if (o.disputed) return 'disputed';
  if (!o.version) return 'pending';
  if (o.version.status !== 'finished') return coachSeconds === null ? 'matched' : 'different';
  if (coachSeconds === null) return 'noCoachRecord';
  return Math.abs((o.version.seconds ?? 0) - coachSeconds) <= 1 ? 'matched' : 'different';
}

// ---------- Costs and closeout ----------

export function entryCost(m: MeetOps) {
  const counted = Object.values(m.entries).filter((e) =>
    ['prepared', 'submitted', 'accepted', 'waitlisted', 'revisionPending'].includes(e.state),
  ).length;
  const entries = counted * m.registration.entryFeeCents;
  const team = m.registration.state === 'notAttending' ? 0 : m.registration.teamFeeCents;
  return { counted, entries, team, total: entries + team };
}

export const CLOSEOUT: readonly string[] = [
  'Entries reconciled',
  'Participation and exceptions recorded',
  'Official results reviewed',
  'Travel closed',
  'Equipment returned',
  'Expenses referenced in Team Finance',
  'Results communication (Team Communication, planned)',
  'Coaching handoff',
];

/** Closeout may be recorded with open items; they stay listed. */
export function closeMeet(
  m: MeetOps,
  derived: Readonly<Record<string, boolean>>,
  role: string,
  s: Stamp,
): MeetOps {
  if (role !== 'head') throw new MeetOpsError('close.role', 'Only the head coach records the closeout.');
  if (m.closed) throw new MeetOpsError('close.done', 'The closeout is already recorded.');
  const open = CLOSEOUT.filter((k) => !(derived[k] ?? !!m.closeout[k]));
  return { ...m, closed: { ...s, open } };
}

export function tickCloseout(m: MeetOps, item: string, on: boolean, s: Stamp): MeetOps {
  return { ...m, closeout: { ...m.closeout, [item]: on ? s : null } };
}
