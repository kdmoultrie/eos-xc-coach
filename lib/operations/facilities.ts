// 011-TA.2 Facilities & Scheduling (EOS-TA-011). Team-facing coordination, not a facility operations system:
// facility identity, operating status, reservation, allocation, suitability, access and actual use stay
// independent. A confirmed reservation does not make a facility open, safe or suitable. Requests are
// prepared here and their dispositions recorded from the facility authority with a reference; EOS never
// submits, accepts agreements, declares an all-clear or releases a closed facility. Fictional facilities.
import { RecordError } from './errors';

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export type Classification = 'track' | 'xcCourse' | 'strength' | 'indoor' | 'competition';
export const CLASS_LABEL: Readonly<Record<Classification, string>> = {
  track: 'Outdoor track',
  xcCourse: 'Cross country course',
  strength: 'Strength & conditioning',
  indoor: 'Indoor training',
  competition: 'Competition venue',
};
export type Activity = 'intervals' | 'tempo' | 'longRun' | 'easyRun' | 'strength' | 'drills' | 'timeTrial';
export const ACTIVITY_LABEL: Readonly<Record<Activity, string>> = {
  intervals: 'Intervals',
  tempo: 'Tempo',
  longRun: 'Long run',
  easyRun: 'Easy run',
  strength: 'Strength',
  drills: 'Drills & strides',
  timeTrial: 'Time trial',
};
export type OperatingStatus = 'open' | 'limited' | 'closed' | 'unknown';
export const STATUS_LABEL: Readonly<Record<OperatingStatus, string>> = {
  open: 'Open',
  limited: 'Limited',
  closed: 'Closed',
  unknown: 'Unknown',
};

export interface Resource {
  readonly id: string;
  readonly name: string;
  /** Parent resource: reserving the parent conflicts with any child and the reverse. */
  readonly parent: string | null;
  readonly activities: readonly Activity[];
  /** Planning capacity set by the facility authority (athletes), if recorded. */
  readonly authorityLimit: number | null;
}

export interface Notice extends Stamp {
  readonly id: string;
  readonly kind: 'closure' | 'limited' | 'maintenance' | 'weather';
  readonly description: string;
  readonly authority: string;
  readonly from: string;
  readonly to: string;
  readonly released?: Stamp & { readonly authority: string; readonly reference: string };
}

export interface Facility {
  readonly id: string;
  readonly name: string;
  readonly classification: Classification;
  readonly owner: string;
  readonly authority: string;
  readonly hours: string;
  readonly access: string;
  readonly accessibility: string;
  readonly resources: readonly Resource[];
  readonly notices: readonly Notice[];
  /** Status as published by the facility authority, before notices. */
  readonly status: OperatingStatus;
}

export type ResState = 'draft' | 'requested' | 'confirmed' | 'declined' | 'waitlisted' | 'cancelled';
export const RES_LABEL: Readonly<Record<ResState, string>> = {
  draft: 'Draft',
  requested: 'Requested',
  confirmed: 'Confirmed',
  declined: 'Declined',
  waitlisted: 'Waitlisted',
  cancelled: 'Cancelled',
};
export interface ResEvent extends Stamp {
  readonly action: string;
  readonly note?: string;
}
export interface Reservation {
  readonly id: string;
  readonly resourceId: string;
  readonly date: string;
  readonly start: string;
  readonly end: string;
  readonly activity: Activity;
  readonly groups: readonly string[];
  readonly athletes: number;
  readonly purpose: string;
  readonly series: string | null;
  readonly state: ResState;
  readonly reference: string | null;
  readonly used?: Stamp & { readonly athletes: number };
  readonly alternatives?: Readonly<Record<string, boolean>>;
  readonly history: readonly ResEvent[];
}

export interface FacilityBook {
  readonly id: 'facilities';
  readonly facilities: readonly Facility[];
  readonly reservations: readonly Reservation[];
  readonly transitionMinutes: number;
}

export const ALT_CHECKS: readonly string[] = [
  'Required distance and layout',
  'Activity suitability',
  'Authorized availability',
  'Equipment compatibility',
  'Staff coverage',
  'Accessibility and access',
  'Financial authorization',
];

// ---------- Lookups and derived state ----------

export const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};

export function resourceOf(b: FacilityBook, id: string) {
  for (const f of b.facilities) {
    const r = f.resources.find((x) => x.id === id);
    if (r) return { facility: f, resource: r };
  }
  return null;
}

/** Resources that cannot be used at the same time as this one: itself, its ancestors and its descendants. */
export function related(f: Facility, id: string): Set<string> {
  const parentOf = (x: string) => f.resources.find((r) => r.id === x)?.parent ?? null;
  const ancestors = (x: string) => {
    const out: string[] = [];
    for (let p = parentOf(x); p; p = parentOf(p)) out.push(p);
    return out;
  };
  const out = new Set([id, ...ancestors(id)]);
  for (const r of f.resources) if (ancestors(r.id).includes(id)) out.add(r.id);
  return out;
}

/** Operating status on a date: the published status, overridden by unreleased notices covering the date. */
export function statusOn(f: Facility, date: string): { status: OperatingStatus; notice: Notice | null } {
  const n = f.notices.find((x) => !x.released && x.from <= date && x.to >= date);
  if (!n) return { status: f.status, notice: null };
  return { status: n.kind === 'limited' ? 'limited' : 'closed', notice: n };
}

export type ConflictKind =
  'temporal' | 'hierarchical' | 'transition' | 'closure' | 'status' | 'suitability' | 'capacity';
export const CONFLICT_LABEL: Readonly<Record<ConflictKind, string>> = {
  temporal: 'Overlapping reservation',
  hierarchical: 'Overlaps a parent or part of this space',
  transition: 'Insufficient transition time',
  closure: 'Facility closed or limited by notice',
  status: 'Operating status unknown',
  suitability: 'Activity not listed as suitable',
  capacity: 'Above the recorded authority limit',
};
export interface Conflict {
  readonly kind: ConflictKind;
  readonly detail: string;
  readonly with?: string;
}

const ACTIVE: readonly ResState[] = ['draft', 'requested', 'confirmed', 'waitlisted'];

/** Conflicts for a proposed or existing reservation (TA-011 §16), same day only. */
export function conflicts(
  b: FacilityBook,
  r: Pick<Reservation, 'resourceId' | 'date' | 'start' | 'end' | 'activity' | 'athletes'> & { id?: string },
): Conflict[] {
  const loc = resourceOf(b, r.resourceId);
  if (!loc) return [];
  const out: Conflict[] = [];
  const rel = related(loc.facility, r.resourceId);
  const s = mins(r.start);
  const e = mins(r.end);
  for (const o of b.reservations) {
    if (o.id === r.id || o.date !== r.date || !ACTIVE.includes(o.state) || !rel.has(o.resourceId)) continue;
    const os = mins(o.start);
    const oe = mins(o.end);
    const name = resourceOf(b, o.resourceId)!.resource.name;
    if (s < oe && e > os)
      out.push({
        kind: o.resourceId === r.resourceId ? 'temporal' : 'hierarchical',
        detail: `${name} ${o.start}–${o.end} (${RES_LABEL[o.state].toLowerCase()})`,
        with: o.id,
      });
    else if (Math.min(Math.abs(s - oe), Math.abs(os - e)) < b.transitionMinutes)
      out.push({
        kind: 'transition',
        detail: `${name} ${o.start}–${o.end}; ${b.transitionMinutes} min needed`,
        with: o.id,
      });
  }
  const st = statusOn(loc.facility, r.date);
  if (st.status === 'closed' || st.status === 'limited')
    out.push({
      kind: 'closure',
      detail: st.notice ? `${st.notice.description} (${st.notice.authority})` : STATUS_LABEL[st.status],
    });
  if (st.status === 'unknown')
    out.push({ kind: 'status', detail: `${loc.facility.name}: operating status not published` });
  if (!loc.resource.activities.includes(r.activity))
    out.push({
      kind: 'suitability',
      detail: `${ACTIVITY_LABEL[r.activity]} is not listed for ${loc.resource.name}`,
    });
  if (loc.resource.authorityLimit !== null && r.athletes > loc.resource.authorityLimit)
    out.push({
      kind: 'capacity',
      detail: `${r.athletes} athletes; recorded limit ${loc.resource.authorityLimit}`,
    });
  return out;
}

// ---------- Actions ----------

function res(b: FacilityBook, id: string) {
  const r = b.reservations.find((x) => x.id === id);
  if (!r) throw new RecordError('res.none', 'No such reservation.');
  return r;
}
function putRes(b: FacilityBook, r: Reservation): FacilityBook {
  return { ...b, reservations: b.reservations.map((x) => (x.id === r.id ? r : x)) };
}

function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export interface Draft {
  readonly resourceId: string;
  readonly start: string;
  readonly end: string;
  readonly activity: Activity;
  readonly groups: readonly string[];
  readonly athletes: number;
  readonly purpose: string;
}

/**
 * Prepares draft requests for one date or a weekly series (weekdays 0–6 between two dates). Drafts are
 * created even with conflicts, which stay visible; nothing is submitted.
 */
export function draftRequests(
  b: FacilityBook,
  d: Draft,
  dates: { from: string; to: string; weekdays: readonly number[] },
  s: Stamp,
) {
  if (!resourceOf(b, d.resourceId)) throw new RecordError('res.resource', 'Choose a facility space.');
  if (!d.purpose.trim()) throw new RecordError('res.purpose', 'Give the training purpose.');
  if (mins(d.end) <= mins(d.start)) throw new RecordError('res.time', 'The end must be after the start.');
  if (dates.to < dates.from)
    throw new RecordError('res.dates', 'The last date must be on or after the first.');
  if (dates.weekdays.length === 0) throw new RecordError('res.days', 'Choose at least one weekday.');
  const out: Reservation[] = [];
  const series = dates.from === dates.to ? null : `SER-${b.reservations.length + 1}`;
  for (let day = dates.from; day <= dates.to; day = addDays(day, 1)) {
    if (!dates.weekdays.includes(weekday(day))) continue;
    out.push({
      ...d,
      id: `RES-${b.reservations.length + out.length + 1}`,
      date: day,
      series,
      state: 'draft',
      reference: null,
      history: [{ action: 'Draft request prepared', ...s }],
    });
    if (out.length > 60) throw new RecordError('res.many', 'A series is limited to 60 sessions.');
  }
  if (!out.length) throw new RecordError('res.none', 'No dates in that range fall on the chosen weekdays.');
  return { ...b, reservations: [...b.reservations, ...out] };
}

/** The coach records that the request was sent to the facility authority outside EOS. */
export function markRequested(b: FacilityBook, id: string, s: Stamp) {
  const r = res(b, id);
  if (r.state !== 'draft') throw new RecordError('res.state', 'Only a draft can be marked as requested.');
  return putRes(b, {
    ...r,
    state: 'requested',
    history: [...r.history, { action: 'Request sent to the facility authority (recorded)', ...s }],
  });
}

/** Records the facility authority's disposition with its reference. Confirmation does not override conflicts. */
export function recordDisposition(
  b: FacilityBook,
  id: string,
  d: 'confirmed' | 'declined' | 'waitlisted',
  reference: string,
  role: string,
  s: Stamp,
) {
  if (role !== 'head')
    throw new RecordError('res.role', 'Only the head coach records a facility disposition here.');
  if (!reference.trim()) throw new RecordError('res.ref', 'Record the facility authority’s reference.');
  const r = res(b, id);
  if (r.state !== 'requested' && r.state !== 'waitlisted')
    throw new RecordError('res.state', 'Record a disposition only for a sent request.');
  return putRes(b, {
    ...r,
    state: d,
    reference,
    history: [
      ...r.history,
      { action: `${RES_LABEL[d]} by facility authority (recorded)`, note: reference, ...s },
    ],
  });
}

export function cancelReservation(b: FacilityBook, id: string, reason: string, s: Stamp) {
  if (!reason.trim()) throw new RecordError('res.reason', 'Give the reason for cancelling.');
  const r = res(b, id);
  if (r.state === 'cancelled' || r.state === 'declined')
    throw new RecordError('res.state', 'Already closed.');
  return putRes(b, {
    ...r,
    state: 'cancelled',
    history: [...r.history, { action: 'Cancelled', note: reason, ...s }],
  });
}

/** Actual use is observed separately; a reservation is not proof of use. */
export function recordUse(b: FacilityBook, id: string, athletes: number, s: Stamp) {
  const r = res(b, id);
  if (r.state !== 'confirmed')
    throw new RecordError('res.use', 'Record use only for a confirmed reservation.');
  if (!Number.isInteger(athletes) || athletes < 0)
    throw new RecordError('res.athletes', 'Enter the observed number of athletes.');
  return putRes(b, {
    ...r,
    used: { ...s, athletes },
    history: [...r.history, { action: `Use observed: ${athletes} athletes`, ...s }],
  });
}

export function setAlternative(b: FacilityBook, id: string, item: string, on: boolean) {
  const r = res(b, id);
  return putRes(b, { ...r, alternatives: { ...(r.alternatives ?? {}), [item]: on } });
}

/** Records an authority notice. EOS never declares closures itself. */
export function recordNotice(
  b: FacilityBook,
  facilityId: string,
  n: { kind: Notice['kind']; description: string; authority: string; from: string; to: string },
  s: Stamp,
) {
  if (!n.description.trim() || !n.authority.trim())
    throw new RecordError('notice.text', 'Record the notice and the authority that issued it.');
  if (n.to < n.from) throw new RecordError('notice.dates', 'The end must be on or after the start.');
  const f = b.facilities.find((x) => x.id === facilityId);
  if (!f) throw new RecordError('notice.facility', 'No such facility.');
  const id = `NTC-${facilityId}-${f.notices.length + 1}`;
  return {
    ...b,
    facilities: b.facilities.map((x) =>
      x.id === facilityId ? { ...x, notices: [...x.notices, { ...n, id, ...s }] } : x,
    ),
  };
}

/** Release only on the authority's word, with a reference; a completed repair or checklist never releases. */
export function releaseNotice(
  b: FacilityBook,
  facilityId: string,
  noticeId: string,
  authority: string,
  reference: string,
  role: string,
  s: Stamp,
) {
  if (role !== 'head') throw new RecordError('notice.role', 'Only the head coach records a release here.');
  if (!authority.trim() || !reference.trim())
    throw new RecordError('notice.ref', 'Record the releasing authority and its reference.');
  const f = b.facilities.find((x) => x.id === facilityId);
  const n = f?.notices.find((x) => x.id === noticeId);
  if (!f || !n || n.released) throw new RecordError('notice.none', 'That notice is not active.');
  return {
    ...b,
    facilities: b.facilities.map((x) =>
      x.id === facilityId
        ? {
            ...x,
            notices: x.notices.map((y) =>
              y.id === noticeId ? { ...y, released: { ...s, authority, reference } } : y,
            ),
          }
        : x,
    ),
  };
}

/** Reservations affected by an active notice (closure, limited, maintenance, weather). */
export function affected(b: FacilityBook) {
  return b.reservations.filter((r) => {
    if (!ACTIVE.includes(r.state)) return false;
    const loc = resourceOf(b, r.resourceId);
    if (!loc) return false;
    const st = statusOn(loc.facility, r.date);
    return st.status === 'closed' || st.status === 'limited';
  });
}

// ---------- Planners ----------

/** Most restrictive of the represented limits; waves needed. Arithmetic only. */
export function capacity(
  limits: { activity: number; equipment: number; staff: number; authority: number },
  demand: number,
) {
  const vals = Object.values(limits).filter((n) => n > 0);
  const limit = vals.length ? Math.min(...vals) : 0;
  return { limit, above: Math.max(0, demand - limit), waves: limit > 0 ? Math.ceil(demand / limit) : null };
}

export function utilization(available: number, scheduled: number, observed: number, requested: number) {
  const pct = (n: number) => (available > 0 ? Math.round((n / available) * 1000) / 10 : null);
  return {
    scheduled: pct(scheduled),
    observed: pct(observed),
    requested: pct(requested),
    aboveAvailable: Math.max(0, requested - available),
  };
}

/** Weekly use of one resource from records: confirmed hours vs observed use. */
export function weekUse(b: FacilityBook, resourceId: string, from: string) {
  const to = addDays(from, 6);
  const xs = b.reservations.filter((r) => r.resourceId === resourceId && r.date >= from && r.date <= to);
  const hours = (r: Reservation) => (mins(r.end) - mins(r.start)) / 60;
  return {
    confirmed: xs.filter((r) => r.state === 'confirmed').reduce((n, r) => n + hours(r), 0),
    requested: xs.filter((r) => ACTIVE.includes(r.state)).reduce((n, r) => n + hours(r), 0),
    observed: xs.filter((r) => r.used).reduce((n, r) => n + hours(r), 0),
  };
}

// ---------- Fictional seed ----------

export function sampleFacilities(): FacilityBook {
  const at = '2027-06-20T15:00:00.000Z';
  const H = 'coach-head';
  const run: Activity[] = ['intervals', 'tempo', 'drills', 'timeTrial', 'easyRun'];
  const facilities: Facility[] = [
    {
      id: 'FAC-TRACK',
      name: 'Campus stadium track',
      classification: 'track',
      owner: 'North Atlanta campus (fictional)',
      authority: 'Campus athletics facilities office (fictional)',
      hours: 'Mon–Fri 06:00–21:00; Sat 07:00–14:00',
      access: 'Gate opened by facilities staff; coach on site',
      accessibility: 'Ramp access at the north gate',
      status: 'open',
      resources: [
        { id: 'R-TRACK', name: 'Full track', parent: null, activities: run, authorityLimit: 80 },
        { id: 'R-TRACK-IN', name: 'Track lanes 1–4', parent: 'R-TRACK', activities: run, authorityLimit: 40 },
        {
          id: 'R-TRACK-OUT',
          name: 'Track lanes 5–8',
          parent: 'R-TRACK',
          activities: ['drills', 'easyRun', 'tempo'],
          authorityLimit: 40,
        },
      ],
      notices: [],
    },
    {
      id: 'FAC-PARK',
      name: 'Chastain Park trail loops',
      classification: 'xcCourse',
      owner: 'City parks department (fictional)',
      authority: 'City parks permits office (fictional)',
      hours: 'Daily 06:00–20:00',
      access: 'Public park; group permit required for organized sessions',
      accessibility: 'Paved path to the 1K loop',
      status: 'open',
      resources: [
        {
          id: 'R-PARK-5K',
          name: '5K course loop',
          parent: null,
          activities: ['longRun', 'tempo', 'easyRun', 'timeTrial'],
          authorityLimit: null,
        },
        {
          id: 'R-PARK-1K',
          name: '1K grass loop',
          parent: null,
          activities: ['intervals', 'drills', 'easyRun'],
          authorityLimit: 60,
        },
      ],
      notices: [
        {
          id: 'NTC-FAC-PARK-1',
          kind: 'maintenance',
          description: 'Bridge repair closes the 5K loop',
          authority: 'City parks permits office (fictional)',
          from: '2027-07-19',
          to: '2027-07-21',
          by: H,
          at,
        },
      ],
    },
    {
      id: 'FAC-WEIGHT',
      name: 'Performance center',
      classification: 'strength',
      owner: 'North Atlanta campus (fictional)',
      authority: 'Campus athletics facilities office (fictional)',
      hours: 'Mon–Fri 14:00–19:00',
      access: 'Badge entry for staff; athletes with staff present',
      accessibility: 'Elevator access',
      status: 'open',
      resources: [
        {
          id: 'R-WEIGHT',
          name: 'Strength room',
          parent: null,
          activities: ['strength', 'drills'],
          authorityLimit: 24,
        },
      ],
      notices: [],
    },
    {
      id: 'FAC-FIELDHOUSE',
      name: 'Indoor fieldhouse',
      classification: 'indoor',
      owner: 'North Atlanta campus (fictional)',
      authority: 'Campus athletics facilities office (fictional)',
      hours: 'Mon–Fri 15:00–20:00 (shared)',
      access: 'Shared with other programs; schedule through facilities office',
      accessibility: 'Level entry',
      status: 'unknown',
      resources: [
        {
          id: 'R-FIELDHOUSE',
          name: '200 m indoor loop',
          parent: null,
          activities: ['drills', 'easyRun', 'intervals'],
          authorityLimit: 30,
        },
      ],
      notices: [],
    },
  ];
  const reservations: Reservation[] = [];
  let n = 0;
  const add = (
    resourceId: string,
    date: string,
    start: string,
    end: string,
    activity: Activity,
    groups: string[],
    athletes: number,
    purpose: string,
    state: ResState,
    reference: string | null = null,
  ) =>
    reservations.push({
      id: `RES-${++n}`,
      resourceId,
      date,
      start,
      end,
      activity,
      groups,
      athletes,
      purpose,
      series: null,
      state,
      reference,
      history: [{ action: RES_LABEL[state], by: H, at, note: reference ?? undefined }],
    });
  const all = ['Girls G1', 'Girls G2', 'Girls G3', 'Girls G4', 'Boys G1', 'Boys G2', 'Boys G3', 'Boys G4'];
  add(
    'R-TRACK',
    '2027-07-13',
    '15:30',
    '17:30',
    'intervals',
    all,
    48,
    'Threshold 5 × 1000',
    'confirmed',
    'FAC-2027-311',
  );
  add(
    'R-WEIGHT',
    '2027-07-14',
    '15:00',
    '16:00',
    'strength',
    ['Girls G1', 'Girls G2', 'Boys G1', 'Boys G2'],
    24,
    'Strength circuit',
    'confirmed',
    'FAC-2027-312',
  );
  add('R-PARK-5K', '2027-07-15', '07:00', '09:00', 'longRun', all, 48, 'Long run', 'confirmed', 'PERMIT-771');
  add(
    'R-TRACK-IN',
    '2027-07-15',
    '16:00',
    '17:00',
    'intervals',
    ['Girls G1', 'Girls G2'],
    13,
    'Race-pace 400s',
    'requested',
  );
  add('R-TRACK', '2027-07-15', '16:30', '18:00', 'timeTrial', all, 48, 'Time trial', 'draft');
  add(
    'R-PARK-5K',
    '2027-07-20',
    '15:30',
    '17:30',
    'tempo',
    all,
    48,
    'Tempo on course',
    'confirmed',
    'PERMIT-772',
  );
  add('R-FIELDHOUSE', '2027-07-16', '15:30', '17:00', 'longRun', all, 48, 'Rain plan', 'draft');
  reservations[0] = { ...reservations[0], used: { by: H, at: '2027-07-13T21:00:00.000Z', athletes: 44 } };
  return { id: 'facilities', facilities, reservations, transitionMinutes: 15 };
}
