// 011-O.4 Equipment & Inventory (EOS-TA-005). Ownership, custody, availability, condition, inspection,
// restriction, maintenance and reconciliation are independent dimensions; operational availability is
// derived from them and is never a safety certification. Every change is kept in the item's history with
// the coach and time. Fictional records, browser-only until release 012. Money is whole cents.
import { RecordError } from './errors';

export type Category = 'uniforms' | 'competition' | 'performance' | 'training' | 'recovery' | 'consumables';
export const CATEGORY_LABEL: Readonly<Record<Category, string>> = {
  uniforms: 'Uniforms & apparel',
  competition: 'Competition operations',
  performance: 'Performance technology',
  training: 'Training equipment',
  recovery: 'Recovery equipment',
  consumables: 'Consumable supplies',
};

export type Tracking = 'serialized' | 'quantity';
export type Lifecycle = 'active' | 'retired';
export type Custody = 'storage' | 'checkedOut' | 'inTransit' | 'unknown';
export type Condition = 'unassessed' | 'serviceable' | 'worn' | 'damaged' | 'unserviceable';
export type Inspection = 'notApplicable' | 'current' | 'due' | 'overdue' | 'failed' | 'unknown';
export type Maintenance = 'none' | 'scheduled' | 'inService';

export const CONDITION_LABEL: Readonly<Record<Condition, string>> = {
  unassessed: 'Unassessed',
  serviceable: 'Serviceable',
  worn: 'Worn',
  damaged: 'Damaged',
  unserviceable: 'Unserviceable',
};
export const INSPECTION_LABEL: Readonly<Record<Inspection, string>> = {
  notApplicable: 'Not applicable',
  current: 'Current',
  due: 'Due',
  overdue: 'Overdue',
  failed: 'Failed',
  unknown: 'Unknown',
};
export const CUSTODY_LABEL: Readonly<Record<Custody, string>> = {
  storage: 'In storage',
  checkedOut: 'Checked out',
  inTransit: 'In transit',
  unknown: 'Unknown',
};
export const MAINTENANCE_LABEL: Readonly<Record<Maintenance, string>> = {
  none: 'None scheduled',
  scheduled: 'Scheduled',
  inService: 'In service',
};

export interface Stamp {
  readonly by: string;
  readonly at: string;
}
export interface HistoryEntry extends Stamp {
  readonly action: string;
  readonly detail: string;
}

export interface Hold extends Stamp {
  readonly reason: string;
}

export interface CheckOut extends Stamp {
  readonly holder: string; // athlete id or staff label
  readonly holderName: string;
  readonly quantity: number;
  readonly due: string; // YYYY-MM-DD
  readonly purpose: string;
}

export interface Reservation extends Stamp {
  readonly id: string;
  readonly date: string;
  readonly start: string; // HH:MM
  readonly end: string;
  readonly setupMinutes: number;
  readonly purpose: string;
  readonly quantity: number;
  readonly status: 'confirmed' | 'cancelled';
}

export interface Item {
  readonly id: string; // EQ-000142
  readonly name: string;
  readonly category: Category;
  readonly tracking: Tracking;
  /** Serialized: 1. Quantity items: units owned and usable is total − unusable. */
  readonly total: number;
  readonly unusable: number;
  readonly owner: string;
  readonly program: string;
  readonly location: string;
  readonly lifecycle: Lifecycle;
  readonly custody: Custody;
  readonly condition: Condition;
  /** Whether this item has an inspection requirement at all. */
  readonly inspectionRequired: boolean;
  readonly inspection: Inspection;
  readonly lastInspection?: string;
  readonly maintenance: Maintenance;
  readonly hold?: Hold;
  readonly checkouts: readonly CheckOut[];
  readonly reservations: readonly Reservation[];
  readonly unitCostCents: number | null;
  readonly replacementCents: number | null;
  readonly history: readonly HistoryEntry[];
}

export interface SizeStock {
  readonly size: string;
  readonly onHand: number;
  readonly reserved: number;
  readonly unusable: number;
}

export interface UniformIssue extends Stamp {
  readonly id: string;
  readonly athleteId: string;
  readonly garment: string;
  readonly size: string;
  readonly tag: string;
  readonly returnRequired: boolean;
  readonly returned?: Stamp & { readonly condition: Condition };
}

export interface CountLine {
  readonly itemId: string;
  readonly expected: number;
  readonly counted: number | null;
}
export interface CountSession extends Stamp {
  readonly id: string;
  readonly lines: readonly CountLine[];
  readonly status: 'open' | 'applied' | 'closed';
  readonly applied?: Stamp;
}

export interface EquipmentBook {
  readonly id: 'equipment';
  readonly items: readonly Item[];
  readonly uniformGarments: readonly { garment: string; sizes: readonly SizeStock[] }[];
  readonly issues: readonly UniformIssue[];
  readonly counts: readonly CountSession[];
  readonly seededAt: string;
}

// ---------- Derived availability ----------

export interface Availability {
  readonly available: boolean;
  readonly units: number;
  readonly reasons: readonly string[];
}

const out = (i: Item) => i.checkouts.reduce((n, c) => n + c.quantity, 0);

/** Units that can be issued now, and why not if none. Unknown inspection status does not count as current. */
export function availability(i: Item): Availability {
  const reasons: string[] = [];
  if (i.lifecycle !== 'active') reasons.push('Retired');
  if (i.hold) reasons.push(`Safety hold: ${i.hold.reason}`);
  if (i.inspectionRequired && ['overdue', 'failed', 'unknown'].includes(i.inspection))
    reasons.push(`Inspection ${INSPECTION_LABEL[i.inspection].toLowerCase()}`);
  if (i.maintenance === 'inService') reasons.push('In service');
  if (i.condition === 'unserviceable') reasons.push('Recorded unserviceable');
  if (i.custody === 'unknown') reasons.push('Custody unknown');
  const units = Math.max(0, i.total - i.unusable - out(i));
  if (!reasons.length && units === 0)
    reasons.push(i.tracking === 'serialized' ? 'Checked out' : 'No usable units in storage');
  return { available: reasons.length === 0, units: reasons.length ? 0 : units, reasons };
}

export function bookCounts(b: EquipmentBook) {
  const items = b.items.filter((i) => i.lifecycle === 'active');
  let available = 0;
  let outCount = 0;
  let unavailable = 0;
  for (const i of items) {
    const a = availability(i);
    if (i.checkouts.length) outCount += 1;
    if (a.available) available += 1;
    else if (!(i.checkouts.length && a.reasons.length === 1 && a.reasons[0] === 'Checked out'))
      unavailable += 1;
  }
  return { tracked: items.length, available, out: outCount, unavailable };
}

// ---------- Priorities ----------

export interface Priority {
  readonly kind: 'overdue' | 'hold' | 'inspection' | 'maintenance' | 'count';
  readonly itemId: string;
  readonly text: string;
}

export function priorities(b: EquipmentBook, today: string): Priority[] {
  const out: Priority[] = [];
  for (const i of b.items.filter((x) => x.lifecycle === 'active')) {
    for (const c of i.checkouts)
      if (c.due < today)
        out.push({
          kind: 'overdue',
          itemId: i.id,
          text: `${i.name}: return overdue from ${c.holderName} (due ${c.due})`,
        });
    if (i.hold)
      out.push({
        kind: 'hold',
        itemId: i.id,
        text: `${i.name}: safety hold, release needs authorized review`,
      });
    if (i.inspectionRequired && ['due', 'overdue', 'failed', 'unknown'].includes(i.inspection))
      out.push({
        kind: 'inspection',
        itemId: i.id,
        text: `${i.name}: inspection ${INSPECTION_LABEL[i.inspection].toLowerCase()}`,
      });
    if (i.maintenance !== 'none')
      out.push({
        kind: 'maintenance',
        itemId: i.id,
        text: `${i.name}: ${MAINTENANCE_LABEL[i.maintenance].toLowerCase()}`,
      });
  }
  const order: Priority['kind'][] = ['hold', 'overdue', 'inspection', 'maintenance', 'count'];
  return out.sort((a, c) => order.indexOf(a.kind) - order.indexOf(c.kind));
}

// ---------- Transactions ----------

function put(b: EquipmentBook, next: Item): EquipmentBook {
  return { ...b, items: b.items.map((i) => (i.id === next.id ? next : i)) };
}
function find(b: EquipmentBook, id: string): Item {
  const i = b.items.find((x) => x.id === id);
  if (!i) throw new RecordError('item.unknown', 'Unknown equipment item.');
  return i;
}
const log = (i: Item, s: Stamp, action: string, detail: string): Item => ({
  ...i,
  history: [...i.history, { ...s, action, detail }],
});

export function checkOut(
  b: EquipmentBook,
  id: string,
  c: Omit<CheckOut, 'by' | 'at'>,
  s: Stamp,
): EquipmentBook {
  const i = find(b, id);
  const a = availability(i);
  if (!a.available) throw new RecordError('checkout.unavailable', `Not available: ${a.reasons.join('; ')}.`);
  if (!(Number.isInteger(c.quantity) && c.quantity >= 1))
    throw new RecordError('checkout.quantity', 'Quantity is a whole number from 1.');
  if (c.quantity > a.units)
    throw new RecordError('checkout.quantity', `Only ${a.units} usable units are in storage.`);
  if (!c.holderName.trim()) throw new RecordError('checkout.holder', 'Choose who receives it.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.due))
    throw new RecordError('checkout.due', 'Set an expected return date.');
  const remaining = i.total - i.unusable - out(i) - c.quantity;
  const next: Item = {
    ...i,
    checkouts: [...i.checkouts, { ...c, ...s }],
    custody: i.tracking === 'serialized' || remaining === 0 ? 'checkedOut' : i.custody,
  };
  return put(
    b,
    log(
      next,
      s,
      'Checked out',
      `${c.quantity} to ${c.holderName}, due ${c.due}${c.purpose ? ` · ${c.purpose}` : ''}`,
    ),
  );
}

/**
 * Records a return. The condition observed is recorded; an item with an inspection requirement goes to
 * "due" for post-return inspection. A return never removes a safety hold.
 */
export function returnItem(
  b: EquipmentBook,
  id: string,
  checkoutIndex: number,
  observed: Condition,
  note: string,
  s: Stamp,
): EquipmentBook {
  const i = find(b, id);
  const c = i.checkouts[checkoutIndex];
  if (!c) throw new RecordError('return.unknown', 'No such check-out.');
  const checkouts = i.checkouts.filter((_, k) => k !== checkoutIndex);
  const damaged = observed === 'damaged' || observed === 'unserviceable';
  const next: Item = {
    ...i,
    checkouts,
    custody: checkouts.length && i.tracking === 'serialized' ? 'checkedOut' : 'storage',
    condition: i.tracking === 'serialized' ? observed : i.condition,
    unusable: i.tracking === 'quantity' && damaged ? i.unusable + c.quantity : i.unusable,
    inspection: i.inspectionRequired ? 'due' : i.inspection,
  };
  return put(
    b,
    log(
      next,
      s,
      'Returned',
      `${c.quantity} from ${c.holderName}, observed ${CONDITION_LABEL[observed].toLowerCase()}${note ? ` · ${note}` : ''}`,
    ),
  );
}

export function recordInspection(
  b: EquipmentBook,
  id: string,
  passed: boolean,
  note: string,
  s: Stamp,
): EquipmentBook {
  const i = find(b, id);
  if (!i.inspectionRequired)
    throw new RecordError('inspection.notRequired', 'This item has no inspection requirement.');
  const next: Item = { ...i, inspection: passed ? 'current' : 'failed', lastInspection: s.at.slice(0, 10) };
  return put(
    b,
    log(next, s, passed ? 'Inspection recorded: passed' : 'Inspection recorded: failed', note || '—'),
  );
}

export function placeHold(b: EquipmentBook, id: string, reason: string, s: Stamp): EquipmentBook {
  const i = find(b, id);
  if (!reason.trim()) throw new RecordError('hold.reason', 'Give the reason for the hold.');
  if (i.hold) throw new RecordError('hold.exists', 'This item is already on hold.');
  return put(b, log({ ...i, hold: { reason, ...s } }, s, 'Safety hold placed', reason));
}

/** Only the head coach (review-only stand-in for the equipment authority) releases a hold, with a reason. */
export function releaseHold(
  b: EquipmentBook,
  id: string,
  reason: string,
  s: Stamp,
  role: 'head' | 'assistant',
): EquipmentBook {
  const i = find(b, id);
  if (!i.hold) throw new RecordError('hold.none', 'This item is not on hold.');
  if (role !== 'head')
    throw new RecordError(
      'role.denied',
      'Only the head coach can release a safety hold in this review build.',
    );
  if (!reason.trim()) throw new RecordError('hold.reason', 'Record the evidence for the release.');
  const rest: Item = { ...i, hold: undefined };
  return put(b, log(rest, s, 'Safety hold released', `${reason} (hold was: ${i.hold.reason})`));
}

export function setMaintenance(b: EquipmentBook, id: string, m: Maintenance, s: Stamp): EquipmentBook {
  const i = find(b, id);
  return put(b, log({ ...i, maintenance: m }, s, 'Maintenance', MAINTENANCE_LABEL[m]));
}

// ---------- Reservations ----------

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The window the item is needed, setup and breakdown included. */
export const windowOf = (r: Pick<Reservation, 'start' | 'end' | 'setupMinutes'>) => ({
  from: mins(r.start) - r.setupMinutes,
  to: mins(r.end) + r.setupMinutes,
});

export function conflicts(
  i: Item,
  r: Pick<Reservation, 'date' | 'start' | 'end' | 'setupMinutes' | 'quantity'>,
) {
  const w = windowOf(r);
  const overlapping = i.reservations.filter((x) => {
    if (x.status !== 'confirmed' || x.date !== r.date) return false;
    const y = windowOf(x);
    return y.from < w.to && w.from < y.to;
  });
  const capacity = i.total - i.unusable;
  const used = overlapping.reduce((n, x) => n + x.quantity, 0);
  return { overlapping, fits: used + r.quantity <= capacity, capacity, used };
}

export function reserve(
  b: EquipmentBook,
  id: string,
  r: Omit<Reservation, 'id' | 'by' | 'at' | 'status'>,
  s: Stamp,
): EquipmentBook {
  const i = find(b, id);
  if (!(mins(r.end) > mins(r.start)))
    throw new RecordError('reservation.time', 'The end must be after the start.');
  if (!r.purpose.trim()) throw new RecordError('reservation.purpose', 'Give the purpose of the reservation.');
  const c = conflicts(i, r);
  if (!c.fits)
    throw new RecordError(
      'reservation.conflict',
      `Conflicts with ${c.overlapping.map((x) => `${x.purpose} ${x.start}–${x.end}`).join(', ')}.`,
    );
  const res: Reservation = { ...r, id: `rv-${i.reservations.length + 1}`, status: 'confirmed', ...s };
  return put(
    b,
    log(
      { ...i, reservations: [...i.reservations, res] },
      s,
      'Reserved',
      `${r.date} ${r.start}–${r.end} · ${r.purpose}`,
    ),
  );
}

export function cancelReservation(b: EquipmentBook, id: string, resId: string, s: Stamp): EquipmentBook {
  const i = find(b, id);
  const next = {
    ...i,
    reservations: i.reservations.map((r) => (r.id === resId ? { ...r, status: 'cancelled' as const } : r)),
  };
  return put(b, log(next, s, 'Reservation cancelled', resId));
}

// ---------- Uniforms ----------

export const usableStock = (s: SizeStock) => Math.max(0, s.onHand - s.reserved - s.unusable);

export function issueUniform(
  b: EquipmentBook,
  u: Omit<UniformIssue, 'id' | 'by' | 'at' | 'returned'>,
  s: Stamp,
): EquipmentBook {
  const g = b.uniformGarments.find((x) => x.garment === u.garment);
  const st = g?.sizes.find((x) => x.size === u.size);
  if (!g || !st) throw new RecordError('uniform.unknown', 'Unknown garment or size.');
  if (usableStock(st) < 1)
    throw new RecordError('uniform.stock', `No usable ${u.garment} in size ${u.size}.`);
  if (b.issues.some((x) => !x.returned && x.athleteId === u.athleteId && x.garment === u.garment))
    throw new RecordError('uniform.duplicate', 'This athlete already holds one of these.');
  const sizes = g.sizes.map((x) => (x.size === u.size ? { ...x, onHand: x.onHand - 1 } : x));
  return {
    ...b,
    uniformGarments: b.uniformGarments.map((x) => (x.garment === u.garment ? { ...x, sizes } : x)),
    issues: [...b.issues, { ...u, id: `ui-${b.issues.length + 1}`, ...s }],
  };
}

export function returnUniform(
  b: EquipmentBook,
  issueId: string,
  condition: Condition,
  s: Stamp,
): EquipmentBook {
  const u = b.issues.find((x) => x.id === issueId);
  if (!u || u.returned) throw new RecordError('uniform.return', 'Nothing to return.');
  const usable = condition !== 'damaged' && condition !== 'unserviceable';
  return {
    ...b,
    uniformGarments: b.uniformGarments.map((g) =>
      g.garment !== u.garment
        ? g
        : {
            ...g,
            sizes: g.sizes.map((x) =>
              x.size === u.size ? { ...x, onHand: x.onHand + 1, unusable: x.unusable + (usable ? 0 : 1) } : x,
            ),
          },
    ),
    issues: b.issues.map((x) => (x.id === issueId ? { ...x, returned: { ...s, condition } } : x)),
  };
}

/** Size-by-size order: demand plus allowance, rounded up per size, less usable stock (never negative). */
export function uniformOrder(
  rows: readonly { size: string; demand: number; usable: number }[],
  allowancePct: number,
  unitCents: number,
) {
  const lines = rows.map((r) => {
    const need = Math.ceil(r.demand * (1 + allowancePct / 100));
    return { size: r.size, demand: r.demand, usable: r.usable, order: Math.max(0, need - r.usable) };
  });
  const units = lines.reduce((n, l) => n + l.order, 0);
  return { lines, units, costCents: units * unitCents, demand: rows.reduce((n, r) => n + r.demand, 0) };
}

// ---------- Physical count ----------

export function startCount(
  b: EquipmentBook,
  itemIds: readonly string[],
  s: Stamp,
  id: string,
): EquipmentBook {
  if (b.counts.some((c) => c.status === 'open'))
    throw new RecordError('count.open', 'Finish the open count first.');
  const lines = itemIds.map((itemId) => {
    const i = find(b, itemId);
    return { itemId, expected: i.total - out(i), counted: null };
  });
  return { ...b, counts: [...b.counts, { id, lines, status: 'open', ...s }] };
}

export function setCount(
  b: EquipmentBook,
  countId: string,
  itemId: string,
  counted: number | null,
): EquipmentBook {
  return {
    ...b,
    counts: b.counts.map((c) =>
      c.id !== countId || c.status !== 'open'
        ? c
        : { ...c, lines: c.lines.map((l) => (l.itemId === itemId ? { ...l, counted } : l)) },
    ),
  };
}

export function countSummary(c: CountSession) {
  const counted = c.lines.filter((l) => l.counted !== null);
  const diffs = counted.map((l) => l.counted! - l.expected);
  return {
    counted: counted.length,
    total: c.lines.length,
    discrepancies: diffs.filter((d) => d !== 0).length,
    missing: diffs.filter((d) => d < 0).reduce((n, d) => n - d, 0),
    excess: diffs.filter((d) => d > 0).reduce((n, d) => n + d, 0),
  };
}

/**
 * Applies counted quantities to the records (head coach only). Uncounted lines stay as they were; the
 * difference is logged on each item, never silently overwritten.
 */
export function applyCount(
  b: EquipmentBook,
  countId: string,
  s: Stamp,
  role: 'head' | 'assistant',
): EquipmentBook {
  if (role !== 'head')
    throw new RecordError(
      'role.denied',
      'Only the head coach can apply count adjustments in this review build.',
    );
  const c = b.counts.find((x) => x.id === countId);
  if (!c || c.status !== 'open') throw new RecordError('count.closed', 'This count is not open.');
  let next = b;
  for (const l of c.lines) {
    if (l.counted === null || l.counted === l.expected) continue;
    const i = find(next, l.itemId);
    const total = i.total + (l.counted - l.expected);
    next = put(
      next,
      log(
        { ...i, total: Math.max(0, total) },
        s,
        'Count adjustment',
        `Expected ${l.expected}, counted ${l.counted}`,
      ),
    );
  }
  return {
    ...next,
    counts: next.counts.map((x) => (x.id === countId ? { ...x, status: 'applied', applied: s } : x)),
  };
}

// ---------- Replacement forecast ----------

/** Future cost with annual escalation, funding gap and an even annual target (cents). */
export function replacementForecast(
  costCents: number,
  years: number,
  escalationPct: number,
  fundedCents: number,
) {
  const future = Math.round(costCents * (1 + escalationPct / 100) ** years);
  const gap = Math.max(0, future - fundedCents);
  return {
    currentCents: costCents,
    futureCents: future,
    gapCents: gap,
    annualCents: years > 0 ? Math.ceil(gap / years) : gap,
  };
}

export const dollars = (cents: number | null) =>
  cents === null
    ? '—'
    : `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
