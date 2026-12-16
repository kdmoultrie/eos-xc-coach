// 011-O.4 Travel & Team Logistics (EOS-TA-006). One trip record connects the roster, transport,
// approvals, itinerary, lodging, meals, budget, equipment and travel-day checkpoints. Traveler states
// are independent (selection, permission, vehicle, accountability); presence is not boarding authority;
// a missing record is never an absence. All arithmetic is planning only, in whole cents and minutes;
// nothing is booked, paid, tracked or authorized outside this review build.
import { RecordError } from './errors';
import { availability, type EquipmentBook } from './equipment';
import type { Stamp } from './equipment';

export type TripState =
  | 'draft'
  | 'planning'
  | 'approvalReview'
  | 'authorized'
  | 'preparation'
  | 'active'
  | 'returned'
  | 'reconciliation'
  | 'closed'
  | 'cancelled';
export const TRIP_FLOW: readonly TripState[] = [
  'draft',
  'planning',
  'approvalReview',
  'authorized',
  'preparation',
  'active',
  'returned',
  'reconciliation',
  'closed',
];
export const TRIP_STATE_LABEL: Readonly<Record<TripState, string>> = {
  draft: 'Draft',
  planning: 'Planning',
  approvalReview: 'Approval review',
  authorized: 'Authorized',
  preparation: 'Preparation',
  active: 'Active travel',
  returned: 'Returned',
  reconciliation: 'Reconciliation',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export type Selection = 'proposed' | 'selected' | 'declined' | 'removed';
export type Permission = 'notRequired' | 'outstanding' | 'submitted' | 'recorded' | 'revoked';
export const PERMISSION_LABEL: Readonly<Record<Permission, string>> = {
  notRequired: 'Not required',
  outstanding: 'Outstanding',
  submitted: 'Submitted',
  recorded: 'Recorded',
  revoked: 'Revoked',
};
export type Accountability = 'expected' | 'present' | 'boarded' | 'arrived' | 'released' | 'exception';
export const ACCOUNT_LABEL: Readonly<Record<Accountability, string>> = {
  expected: 'Expected',
  present: 'Present',
  boarded: 'Boarded',
  arrived: 'Arrived',
  released: 'Released',
  exception: 'Exception',
};
export const CHECKPOINTS = [
  'Assembly',
  'Boarding',
  'Destination arrival',
  'Return departure',
  'Return arrival',
] as const;

export interface Traveler {
  readonly id: string;
  readonly name: string;
  readonly kind: 'athlete' | 'staff';
  readonly selection: Selection;
  readonly permission: Permission;
  readonly vehicle: string | null;
}

export interface Vehicle {
  readonly id: string;
  readonly label: string;
  readonly type: 'schoolBus' | 'charter' | 'van' | 'rental' | 'family';
  readonly seats: number;
  readonly unavailableSeats: number;
  readonly status: 'requested' | 'confirmed' | 'cancelled';
}
export const VEHICLE_TYPE_LABEL: Readonly<Record<Vehicle['type'], string>> = {
  schoolBus: 'School bus',
  charter: 'Charter bus',
  van: 'Organization van',
  rental: 'Rental vehicle',
  family: 'Family transportation',
};

export const APPROVAL_DOMAINS = [
  { id: 'trip', label: 'Organizational trip approval' },
  { id: 'finance', label: 'Financial approval' },
  { id: 'transport', label: 'Transportation authorization' },
  { id: 'permissions', label: 'Required traveler permissions' },
  { id: 'staff', label: 'Staff assignments' },
  { id: 'safety', label: 'Safety and emergency planning review' },
] as const;
export type ApprovalStatus = 'pending' | 'recorded' | 'notRequired';

export interface Checkpoint {
  readonly state: Accountability;
  readonly by: string;
  readonly at: string;
  readonly note?: string;
}

export interface TripEquipment {
  readonly itemId: string;
  readonly name: string;
  readonly quantity: number;
  readonly packed?: Stamp;
  readonly returned?: Stamp;
}

export interface Disruption extends Stamp {
  readonly id: string;
  readonly category: string;
  readonly description: string;
  readonly owner: string;
  readonly resolved?: Stamp & { readonly note: string };
}

export interface Budget {
  readonly entryFeeCents: number;
  readonly transportCents: number;
  readonly roomRateCents: number;
  readonly mealPerDayCents: number;
  readonly otherCents: number;
}

export interface Trip {
  readonly id: string;
  readonly competitionId: string | null;
  readonly name: string;
  readonly date: string;
  readonly nights: number;
  readonly destination: string;
  readonly state: TripState;
  readonly conditions: readonly string[];
  readonly travelers: readonly Traveler[];
  readonly vehicles: readonly Vehicle[];
  readonly approvals: Readonly<Record<string, { status: ApprovalStatus } & Partial<Stamp>>>;
  readonly arrival: string; // HH:MM venue arrival target
  readonly plan: {
    travelMinutes: number;
    stopMinutes: number;
    contingencyMinutes: number;
    assemblyMinutes: number;
  };
  readonly athletesPerRoom: number;
  readonly budget: Budget;
  readonly equipment: readonly TripEquipment[];
  readonly checkpoints: Readonly<Record<string, Readonly<Record<string, Checkpoint>>>>;
  readonly disruptions: readonly Disruption[];
  readonly history: readonly ({ action: string } & Stamp)[];
}

export const tripId = (key: string) => `tr-${key}`;

export function newTrip(
  o: {
    key: string;
    competitionId: string | null;
    name: string;
    date: string;
    nights?: number;
    destination?: string;
  },
  athletes: readonly { id: string; name: string }[],
  staff: readonly { id: string; name: string }[],
  s: Stamp,
): Trip {
  return {
    id: tripId(o.key),
    competitionId: o.competitionId,
    name: o.name,
    date: o.date,
    nights: o.nights ?? 0,
    destination: o.destination ?? '',
    state: 'draft',
    conditions: [],
    travelers: [
      ...athletes.map((a) => ({
        id: a.id,
        name: a.name,
        kind: 'athlete' as const,
        selection: 'proposed' as Selection,
        permission: 'outstanding' as Permission,
        vehicle: null,
      })),
      ...staff.map((a) => ({
        id: a.id,
        name: a.name,
        kind: 'staff' as const,
        selection: 'selected' as Selection,
        permission: 'notRequired' as Permission,
        vehicle: null,
      })),
    ],
    vehicles: [],
    approvals: Object.fromEntries(
      APPROVAL_DOMAINS.map((d) => [d.id, { status: 'pending' as ApprovalStatus }]),
    ),
    arrival: '09:00',
    plan: { travelMinutes: 90, stopMinutes: 0, contingencyMinutes: 15, assemblyMinutes: 30 },
    athletesPerRoom: 4,
    budget: { entryFeeCents: 0, transportCents: 0, roomRateCents: 0, mealPerDayCents: 0, otherCents: 0 },
    equipment: [],
    checkpoints: {},
    disruptions: [],
    history: [{ action: 'Trip created', ...s }],
  };
}

const logged = (t: Trip, action: string, s: Stamp): Trip => ({
  ...t,
  history: [...t.history, { action, ...s }],
});
const editable = (t: Trip) => {
  if (t.state === 'closed' || t.state === 'cancelled')
    throw new RecordError(
      'trip.closed',
      `The trip is ${TRIP_STATE_LABEL[t.state].toLowerCase()}; records can no longer change.`,
    );
};

// ---------- Roster ----------

export const travelling = (t: Trip) => t.travelers.filter((x) => x.selection === 'selected');

export function setTraveler(
  t: Trip,
  id: string,
  patch: Partial<Pick<Traveler, 'selection' | 'permission'>>,
  s: Stamp,
): Trip {
  editable(t);
  const tr = t.travelers.find((x) => x.id === id);
  if (!tr) throw new RecordError('traveler.unknown', 'Unknown traveler.');
  const next = {
    ...tr,
    ...patch,
    vehicle: patch.selection && patch.selection !== 'selected' ? null : tr.vehicle,
  };
  return logged(
    { ...t, travelers: t.travelers.map((x) => (x.id === id ? next : x)) },
    `${tr.name}: ${Object.entries(patch)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}`,
    s,
  );
}

export function rosterCounts(t: Trip) {
  const sel = travelling(t);
  const athletes = sel.filter((x) => x.kind === 'athlete');
  return {
    athletes: athletes.length,
    staff: sel.length - athletes.length,
    proposed: t.travelers.filter((x) => x.selection === 'proposed').length,
    permissionsRecorded: athletes.filter((x) => x.permission === 'recorded' || x.permission === 'notRequired')
      .length,
    unassigned: sel.filter((x) => !x.vehicle).length,
  };
}

// ---------- Transport ----------

export function addVehicle(t: Trip, v: Omit<Vehicle, 'id' | 'status'>, s: Stamp): Trip {
  editable(t);
  if (!(Number.isInteger(v.seats) && v.seats >= 1))
    throw new RecordError('vehicle.seats', 'Seats is a whole number from 1.');
  if (!(Number.isInteger(v.unavailableSeats) && v.unavailableSeats >= 0 && v.unavailableSeats < v.seats))
    throw new RecordError('vehicle.unavailable', 'Unavailable seats must be fewer than seats.');
  const veh: Vehicle = { ...v, id: `v-${t.vehicles.length + 1}`, status: 'requested' };
  return logged({ ...t, vehicles: [...t.vehicles, veh] }, `Vehicle requested: ${v.label}`, s);
}

export const usableSeats = (v: Vehicle) => (v.status === 'cancelled' ? 0 : v.seats - v.unavailableSeats);

export function setVehicleStatus(t: Trip, id: string, status: Vehicle['status'], s: Stamp): Trip {
  editable(t);
  const v = t.vehicles.find((x) => x.id === id);
  if (!v) throw new RecordError('vehicle.unknown', 'Unknown vehicle.');
  const travelers =
    status === 'cancelled'
      ? t.travelers.map((x) => (x.vehicle === id ? { ...x, vehicle: null } : x))
      : t.travelers;
  return logged(
    { ...t, travelers, vehicles: t.vehicles.map((x) => (x.id === id ? { ...x, status } : x)) },
    `${v.label}: ${status}`,
    s,
  );
}

export function assignVehicle(t: Trip, travelerId: string, vehicleId: string | null, s: Stamp): Trip {
  editable(t);
  const tr = t.travelers.find((x) => x.id === travelerId);
  if (!tr || tr.selection !== 'selected')
    throw new RecordError('assign.notSelected', 'Only selected travelers get a seat.');
  if (vehicleId) {
    const v = t.vehicles.find((x) => x.id === vehicleId);
    if (!v || v.status === 'cancelled') throw new RecordError('assign.vehicle', 'Choose an active vehicle.');
    const used = t.travelers.filter((x) => x.vehicle === vehicleId && x.id !== travelerId).length;
    if (used >= usableSeats(v)) throw new RecordError('assign.full', `${v.label} has no usable seat left.`);
  }
  const label = vehicleId ? t.vehicles.find((x) => x.id === vehicleId)!.label : 'no vehicle';
  return logged(
    { ...t, travelers: t.travelers.map((x) => (x.id === travelerId ? { ...x, vehicle: vehicleId } : x)) },
    `Seat: ${tr.name} → ${label}`,
    s,
  );
}

/** Fills empty seats in vehicle order with unassigned selected travelers (athletes first, then staff). */
export function autoAssign(t: Trip, s: Stamp): Trip {
  let next = t;
  const order = [...travelling(t)]
    .filter((x) => !x.vehicle)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'athlete' ? -1 : 1));
  for (const tr of order) {
    const v = next.vehicles.find(
      (x) =>
        x.status !== 'cancelled' && next.travelers.filter((y) => y.vehicle === x.id).length < usableSeats(x),
    );
    if (!v) break;
    next = assignVehicle(next, tr.id, v.id, s);
  }
  return logged(next, 'Seats assigned automatically', s);
}

export function capacity(t: Trip) {
  const travelers = travelling(t).length;
  const seats = t.vehicles.reduce((n, v) => n + usableSeats(v), 0);
  return { travelers, seats, remaining: seats - travelers };
}

// ---------- Approvals and lifecycle ----------

export function setApproval(t: Trip, domain: string, status: ApprovalStatus, s: Stamp): Trip {
  editable(t);
  if (!APPROVAL_DOMAINS.some((d) => d.id === domain))
    throw new RecordError('approval.unknown', 'Unknown approval domain.');
  return logged(
    { ...t, approvals: { ...t.approvals, [domain]: { status, ...s } } },
    `Approval ${domain}: ${status}`,
    s,
  );
}

export function approvalSummary(t: Trip) {
  const outstanding = APPROVAL_DOMAINS.filter((d) => t.approvals[d.id]?.status === 'pending');
  return {
    satisfied: APPROVAL_DOMAINS.length - outstanding.length,
    total: APPROVAL_DOMAINS.length,
    outstanding: outstanding.map((d) => d.label),
  };
}

/**
 * Moves a trip one step along its lifecycle. Authorization is the head coach's (review-only stand-in for
 * the organizational travel authority); outstanding approvals become recorded conditions, not a silent pass.
 */
export function advance(t: Trip, role: 'head' | 'assistant', s: Stamp): Trip {
  editable(t);
  const i = TRIP_FLOW.indexOf(t.state);
  const next = TRIP_FLOW[i + 1];
  if (!next) throw new RecordError('trip.end', 'The trip is already closed.');
  if (next === 'approvalReview' && travelling(t).filter((x) => x.kind === 'athlete').length === 0)
    throw new RecordError('trip.roster', 'Select at least one athlete before approval review.');
  if (next === 'authorized' && role !== 'head')
    throw new RecordError('role.denied', 'Only the head coach can authorize a trip in this review build.');
  if (next === 'closed') {
    const unreturned = t.equipment.filter((e) => e.packed && !e.returned);
    const open = t.disruptions.filter((d) => !d.resolved);
    if (unreturned.length || open.length)
      throw new RecordError(
        'trip.reconcile',
        `Reconcile first: ${unreturned.length} equipment lines not returned, ${open.length} open exceptions.`,
      );
  }
  const conditions = next === 'authorized' ? approvalSummary(t).outstanding : t.conditions;
  return logged(
    { ...t, state: next, conditions },
    `${TRIP_STATE_LABEL[t.state]} → ${TRIP_STATE_LABEL[next]}`,
    s,
  );
}

export function cancelTrip(t: Trip, reason: string, role: 'head' | 'assistant', s: Stamp): Trip {
  editable(t);
  if (role !== 'head')
    throw new RecordError('role.denied', 'Only the head coach can cancel a trip in this review build.');
  if (!reason.trim()) throw new RecordError('trip.reason', 'Give the reason for cancelling.');
  return logged({ ...t, state: 'cancelled' }, `Cancelled: ${reason}`, s);
}

// ---------- Itinerary, lodging, meals, budget ----------

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const hhmm = (m: number) => {
  const d = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
};

/** Departure = venue arrival − travel − stops − contingency; assembly = departure − assembly minutes. */
export function departurePlan(arrival: string, p: Trip['plan']) {
  const allowance = p.travelMinutes + p.stopMinutes + p.contingencyMinutes;
  const departure = mins(arrival) - allowance;
  return {
    allowance,
    departure: hhmm(departure),
    assembly: hhmm(departure - p.assemblyMinutes),
    previousDay: departure - p.assemblyMinutes < 0,
  };
}

export function setPlan(
  t: Trip,
  patch: Partial<Pick<Trip, 'arrival' | 'plan' | 'nights' | 'destination' | 'athletesPerRoom' | 'budget'>>,
): Trip {
  editable(t);
  return { ...t, ...patch };
}

/** Rooms: athletes at the stated occupancy (rounded up) plus one per staff member. Arithmetic only. */
export function lodging(t: Trip) {
  const c = rosterCounts(t);
  const athleteRooms = c.athletes ? Math.ceil(c.athletes / Math.max(1, t.athletesPerRoom)) : 0;
  const rooms = t.nights > 0 ? athleteRooms + c.staff : 0;
  return {
    athleteRooms: t.nights > 0 ? athleteRooms : 0,
    staffRooms: t.nights > 0 ? c.staff : 0,
    rooms,
    roomNights: rooms * t.nights,
  };
}

export function tripBudget(t: Trip) {
  const c = rosterCounts(t);
  const travelers = c.athletes + c.staff;
  const days = t.nights + 1;
  const lines = {
    entries: c.athletes * t.budget.entryFeeCents,
    transport: t.budget.transportCents,
    lodging: lodging(t).roomNights * t.budget.roomRateCents,
    meals: travelers * days * t.budget.mealPerDayCents,
    other: t.budget.otherCents,
  };
  const total = Object.values(lines).reduce((a, b) => a + b, 0);
  return { lines, totalCents: total, perAthleteCents: c.athletes ? Math.round(total / c.athletes) : null };
}

// ---------- Equipment (references the equipment book; never duplicates it) ----------

export function addTripEquipment(
  t: Trip,
  book: EquipmentBook,
  itemId: string,
  quantity: number,
  s: Stamp,
): Trip {
  editable(t);
  const item = book.items.find((i) => i.id === itemId);
  if (!item) throw new RecordError('equipment.unknown', 'Unknown equipment item.');
  if (!(Number.isInteger(quantity) && quantity >= 1))
    throw new RecordError('equipment.quantity', 'Quantity is a whole number from 1.');
  if (t.equipment.some((e) => e.itemId === itemId))
    throw new RecordError('equipment.duplicate', 'Already on this trip.');
  const cap = item.total - item.unusable;
  if (quantity > cap) throw new RecordError('equipment.quantity', `Only ${cap} usable units are owned.`);
  return logged(
    { ...t, equipment: [...t.equipment, { itemId, name: item.name, quantity }] },
    `Equipment added: ${quantity} × ${item.name}`,
    s,
  );
}

/** Packing records custody leaving; an item on hold or otherwise unavailable cannot be packed. */
export function packEquipment(t: Trip, book: EquipmentBook, itemId: string, s: Stamp): Trip {
  editable(t);
  const item = book.items.find((i) => i.id === itemId);
  const a = item ? availability(item) : null;
  if (!a?.available)
    throw new RecordError(
      'equipment.unavailable',
      `Cannot pack: ${a?.reasons.join('; ') ?? 'unknown item'}.`,
    );
  return logged(
    { ...t, equipment: t.equipment.map((e) => (e.itemId === itemId ? { ...e, packed: s } : e)) },
    `Packed: ${item!.name}`,
    s,
  );
}

export function returnEquipment(t: Trip, itemId: string, s: Stamp): Trip {
  editable(t);
  const e = t.equipment.find((x) => x.itemId === itemId);
  if (!e?.packed) throw new RecordError('equipment.notPacked', 'Only packed equipment can be returned.');
  return logged(
    { ...t, equipment: t.equipment.map((x) => (x.itemId === itemId ? { ...x, returned: s } : x)) },
    `Returned: ${e.name}`,
    s,
  );
}

// ---------- Travel-day checkpoints ----------

export function recordCheckpoint(
  t: Trip,
  cp: string,
  travelerId: string,
  state: Accountability,
  s: Stamp,
  note?: string,
): Trip {
  editable(t);
  if (!CHECKPOINTS.includes(cp as (typeof CHECKPOINTS)[number]))
    throw new RecordError('checkpoint.unknown', 'Unknown checkpoint.');
  if (!travelling(t).some((x) => x.id === travelerId))
    throw new RecordError('checkpoint.traveler', 'Only selected travelers are accounted for.');
  if (state === 'exception' && !note?.trim())
    throw new RecordError('checkpoint.note', 'Describe the exception.');
  return {
    ...t,
    checkpoints: {
      ...t.checkpoints,
      [cp]: { ...(t.checkpoints[cp] ?? {}), [travelerId]: { state, ...s, ...(note ? { note } : {}) } },
    },
  };
}

/** Counts at one checkpoint. Travelers with no record stay "expected": missing is never absence. */
export function checkpointSummary(t: Trip, cp: string) {
  const rec = t.checkpoints[cp] ?? {};
  const out: Record<Accountability, number> = {
    expected: 0,
    present: 0,
    boarded: 0,
    arrived: 0,
    released: 0,
    exception: 0,
  };
  for (const x of travelling(t)) out[rec[x.id]?.state ?? 'expected'] += 1;
  return { ...out, total: travelling(t).length };
}

// ---------- Disruptions ----------

export const DISRUPTION_CATEGORIES = [
  'Transportation',
  'Traveler',
  'Accommodation',
  'Schedule',
  'Equipment',
  'Financial',
  'Authorization',
  'Environmental',
];

export function addDisruption(
  t: Trip,
  d: Pick<Disruption, 'category' | 'description' | 'owner'>,
  s: Stamp,
): Trip {
  editable(t);
  if (!d.description.trim()) throw new RecordError('disruption.description', 'Describe what happened.');
  return logged(
    { ...t, disruptions: [...t.disruptions, { ...d, id: `dx-${t.disruptions.length + 1}`, ...s }] },
    `Exception: ${d.category}`,
    s,
  );
}

export function resolveDisruption(t: Trip, id: string, note: string, s: Stamp): Trip {
  editable(t);
  if (!note.trim()) throw new RecordError('disruption.note', 'Record how it was resolved.');
  return {
    ...t,
    disruptions: t.disruptions.map((d) => (d.id === id ? { ...d, resolved: { ...s, note } } : d)),
  };
}
