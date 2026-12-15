// 011-C.3 Live Competition (UX-008-C): race-day check-in, a persistent race clock per race, one-tap
// checkpoint capture, corrections that keep the original, field observations, observed team positions
// and post-race reconciliation. Phone timing is manual timing: it is never official, and official
// results stay "pending" until they are recorded from the meet (later release). Every record keeps the
// coach who made it and when. A race day is browser-only until release 012 (no multi-device sync).
import type { Athlete } from '../domain/types';
import { GAP_MS, heartbeat, newTimer, type Timer } from '../execution/timer';
import { DIVISION_LABEL, divisionOf, type Division, type EntryStatus, type Lineup } from './competition';
import { teamScore } from './race';

export class RaceDayError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RaceDayError';
  }
}

export type Level = 'varsity' | 'jv';
export const CHECKPOINTS = ['1 km', '2 km', '3 km', '4 km', 'Finish'] as const;
export const FINISH = CHECKPOINTS.length - 1;

export type CheckIn = 'pending' | 'checkedIn' | 'withdrawn' | 'absent';
export const CHECKIN_LABEL: Readonly<Record<CheckIn, string>> = {
  pending: 'Pending arrival',
  checkedIn: 'Checked in',
  withdrawn: 'Withdrawn',
  absent: 'Absent',
};

export interface Stamp {
  readonly by: string;
  readonly at: string;
}

export interface CheckInRecord extends Stamp {
  readonly status: CheckIn;
  readonly history: readonly ({ status: CheckIn } & Stamp)[];
}

export interface SplitCorrection extends Stamp {
  readonly fromMs: number | null;
  readonly toMs: number | null;
  readonly reason: string;
}

export interface SplitRecord {
  /** Elapsed race time in ms; null when the capture was voided. */
  readonly ms: number | null;
  /** The value first captured, never changed. */
  readonly originalMs: number;
  readonly capturedAt: number;
  readonly by: string;
  readonly source: 'manualPhone';
  readonly afterGap: boolean;
  /** Manual phone timing is "manual" until a coach reviews it. Official results are separate. */
  readonly review: 'manual' | 'reviewed';
  readonly corrections: readonly SplitCorrection[];
}

export const OBSERVATION_TAGS = [
  'Maintaining rhythm',
  'Moving through pack',
  'Losing position',
  'Visible tension',
  'Strong uphill effort',
  'Strong finish',
  'Changed running form',
  'Needs follow-up',
] as const;

export interface Observation extends Stamp {
  readonly id: string;
  readonly athleteId: string;
  readonly checkpoint: number;
  readonly tags: readonly string[];
  readonly note: string;
}

export const RECONCILE_TASKS = [
  {
    id: 'participation',
    label: 'Reconcile athlete participation',
    detail: 'Confirm starters, finishers and non-finishers.',
  },
  { id: 'finish', label: 'Review captured finish times', detail: 'Check manual timing records.' },
  {
    id: 'missing',
    label: 'Review missing checkpoint observations',
    detail: 'Retain missing data where unavailable.',
  },
  {
    id: 'status',
    label: 'Confirm athlete post-race status',
    detail: 'Account for athletes and follow-up requirements.',
  },
  {
    id: 'observations',
    label: 'Review coaching observations',
    detail: 'Preserve field notes and source attribution.',
  },
  {
    id: 'results',
    label: 'Confirm results availability',
    detail: 'Record official results or retain pending status.',
  },
] as const;

export interface Race {
  readonly key: string;
  readonly division: Division;
  readonly level: Level;
  readonly label: string;
  /** Coach-entered start time (HH:MM), if known. */
  readonly startTime: string;
  /** Snapshot of the lineup's entries when race day was opened. */
  readonly entered: readonly string[];
  readonly lineupVersion: number | null;
  readonly checkin: Readonly<Record<string, CheckInRecord>>;
  readonly clock: Timer;
  readonly clockStartedBy?: Stamp;
  readonly checkpoint: number;
  readonly splits: Readonly<Record<string, Readonly<Record<number, SplitRecord>>>>;
  /** Observed places at a checkpoint, entered by the coach (no scoring feed). */
  readonly positions: Readonly<Record<number, Readonly<Record<string, number>>>>;
  readonly observations: readonly Observation[];
  readonly reconcile: Readonly<Record<string, { done: boolean } & Stamp>>;
  readonly status: 'open' | 'closed';
  readonly closed?: Stamp;
}

export interface Assignment {
  readonly coachId: string;
  readonly role: string;
  readonly location: string;
}

export interface RaceDay {
  readonly id: string;
  readonly competitionId: string;
  readonly competitionName: string;
  readonly date: string;
  readonly openedAt: string;
  readonly openedBy: string;
  readonly races: Readonly<Record<string, Race>>;
  readonly order: readonly string[];
  readonly staff: readonly Assignment[];
}

export const raceDayId = (competitionId: string) => `rd-${competitionId}`;
export const raceKey = (division: Division, level: Level) => `${division}-${level}`;
export const raceLabel = (division: Division, level: Level) =>
  `${DIVISION_LABEL[division].replace(' XC', '')} ${level === 'varsity' ? 'Varsity' : 'JV'} 5K`;

/**
 * Opens race day from the competition's lineups: one race per division and level that has entries.
 * The lineups are snapshotted (entries and version), so a later lineup revision does not rewrite who
 * was entered on the day.
 */
export function openRaceDay(
  c: { id: string; name: string; date: string },
  lineups: readonly { content: Lineup; version: number }[],
  by: string,
  at: string,
): RaceDay {
  const races: Record<string, Race> = {};
  const order: string[] = [];
  for (const d of ['girls', 'boys'] as Division[]) {
    const l = lineups.find((x) => x.content.division === d);
    for (const level of ['varsity', 'jv'] as Level[]) {
      const status: EntryStatus = level;
      const entered = l
        ? Object.keys(l.content.entries).filter((id) => l.content.entries[id] === status)
        : [];
      if (!entered.length) continue;
      const key = raceKey(d, level);
      order.push(key);
      races[key] = {
        key,
        division: d,
        level,
        label: raceLabel(d, level),
        startTime: '',
        entered,
        lineupVersion: l?.version ?? null,
        checkin: {},
        clock: newTimer(`race-${key}`, 'race', key),
        checkpoint: 0,
        splits: {},
        positions: {},
        observations: [],
        reconcile: {},
        status: 'open',
      };
    }
  }
  if (!order.length)
    throw new RaceDayError(
      'raceday.noEntries',
      'No athletes are entered: build a lineup for this competition first.',
    );
  return {
    id: raceDayId(c.id),
    competitionId: c.id,
    competitionName: c.name,
    date: c.date,
    openedAt: at,
    openedBy: by,
    races,
    order,
    staff: [],
  };
}

const put = (d: RaceDay, r: Race): RaceDay => ({ ...d, races: { ...d.races, [r.key]: r } });
function open(r: Race) {
  if (r.status === 'closed')
    throw new RaceDayError('race.closed', `${r.label} is closed; records can no longer change.`);
}

// ---------- Check-in ----------

export const checkInOf = (r: Race, id: string): CheckIn => r.checkin[id]?.status ?? 'pending';

export function setCheckIn(
  d: RaceDay,
  key: string,
  athleteId: string,
  status: CheckIn,
  by: string,
  at: string,
): RaceDay {
  const r = d.races[key];
  open(r);
  if (!r.entered.includes(athleteId))
    throw new RaceDayError('checkin.notEntered', 'This athlete is not entered in the race.');
  const prev = r.checkin[athleteId];
  const rec: CheckInRecord = { status, by, at, history: [...(prev?.history ?? []), { status, by, at }] };
  return put(d, { ...r, checkin: { ...r.checkin, [athleteId]: rec } });
}

/** Checks in every pending athlete; withdrawn and absent athletes keep their status. */
export function checkInAllPending(d: RaceDay, key: string, by: string, at: string): RaceDay {
  let out = d;
  for (const id of d.races[key].entered)
    if (checkInOf(out.races[key], id) === 'pending') out = setCheckIn(out, key, id, 'checkedIn', by, at);
  return out;
}

export function checkInCounts(r: Race) {
  const c: Record<CheckIn, number> = { pending: 0, checkedIn: 0, withdrawn: 0, absent: 0 };
  for (const id of r.entered) c[checkInOf(r, id)] += 1;
  return { ...c, entered: r.entered.length };
}

/** Athletes who can be timed: checked in (a coach can still time a pending athlete who arrived late). */
export const racing = (r: Race) =>
  r.entered.filter((id) => checkInOf(r, id) === 'checkedIn' || checkInOf(r, id) === 'pending');

// ---------- Clock and captures ----------

export function setClock(d: RaceDay, key: string, clock: Timer, by?: Stamp): RaceDay {
  const r = d.races[key];
  open(r);
  return put(d, { ...r, clock, ...(by && !r.clockStartedBy ? { clockStartedBy: by } : {}) });
}

export function setCheckpoint(d: RaceDay, key: string, checkpoint: number): RaceDay {
  if (!(checkpoint >= 0 && checkpoint <= FINISH))
    throw new RaceDayError('checkpoint.range', 'Unknown checkpoint.');
  return put(d, { ...d.races[key], checkpoint });
}

export function splitOf(r: Race, athleteId: string, checkpoint: number): SplitRecord | null {
  return r.splits[athleteId]?.[checkpoint] ?? null;
}

/**
 * One-tap capture of the race clock for an athlete at the active checkpoint. An existing capture is
 * never overwritten (use a correction), and a withdrawn or absent athlete cannot be timed.
 */
export function capture(
  d: RaceDay,
  key: string,
  athleteId: string,
  elapsedMs: number,
  nowMs: number,
  by: string,
): RaceDay {
  const r0 = d.races[key];
  open(r0);
  const r = { ...r0, clock: heartbeat(r0.clock, nowMs) };
  if (!r.entered.includes(athleteId))
    throw new RaceDayError('capture.notEntered', 'This athlete is not entered in the race.');
  const st = checkInOf(r, athleteId);
  if (st === 'withdrawn' || st === 'absent')
    throw new RaceDayError('capture.notRacing', `This athlete is marked ${CHECKIN_LABEL[st].toLowerCase()}.`);
  if (!r.clock.running && r.clock.accumulatedMs === 0)
    throw new RaceDayError('capture.noClock', 'Start the race clock before capturing splits.');
  if (splitOf(r, athleteId, r.checkpoint))
    throw new RaceDayError('capture.exists', 'Already captured at this checkpoint; correct it instead.');
  const ms = Math.round(elapsedMs / 10) * 10;
  const rec: SplitRecord = {
    ms,
    originalMs: ms,
    capturedAt: nowMs,
    by,
    source: 'manualPhone',
    afterGap: r.clock.gaps.some((g) => nowMs - g.to < GAP_MS),
    review: 'manual',
    corrections: [],
  };
  return put(d, {
    ...r,
    splits: { ...r.splits, [athleteId]: { ...r.splits[athleteId], [r.checkpoint]: rec } },
  });
}

/** Corrects (or voids, with toMs null) a capture; the original stays on the record with the reason. */
export function correctSplit(
  d: RaceDay,
  key: string,
  athleteId: string,
  checkpoint: number,
  toMs: number | null,
  reason: string,
  by: string,
  at: string,
): RaceDay {
  const r = d.races[key];
  open(r);
  const s = splitOf(r, athleteId, checkpoint);
  if (!s) throw new RaceDayError('correct.missing', 'There is no capture to correct.');
  if (!reason.trim()) throw new RaceDayError('correct.reason', 'Give a reason for the correction.');
  if (toMs !== null && !(toMs > 0))
    throw new RaceDayError('correct.value', 'Enter a time greater than zero.');
  const next: SplitRecord = {
    ...s,
    ms: toMs,
    corrections: [...s.corrections, { fromMs: s.ms, toMs, reason, by, at }],
  };
  return put(d, {
    ...r,
    splits: { ...r.splits, [athleteId]: { ...r.splits[athleteId], [checkpoint]: next } },
  });
}

export function markReviewed(d: RaceDay, key: string, checkpoint: number): RaceDay {
  const r = d.races[key];
  open(r);
  const splits: Record<string, Record<number, SplitRecord>> = {};
  for (const [id, cps] of Object.entries(r.splits))
    splits[id] = {
      ...cps,
      ...(cps[checkpoint] ? { [checkpoint]: { ...cps[checkpoint], review: 'reviewed' as const } } : {}),
    };
  return put(d, { ...r, splits });
}

export function capturedCount(r: Race, checkpoint: number) {
  return r.entered.filter((id) => splitOf(r, id, checkpoint)?.ms != null).length;
}

// ---------- Execution against the race plan ----------

export interface ExecutionRow {
  readonly checkpoint: string;
  readonly plannedMs: number | null;
  readonly observedMs: number | null;
  /** Observed minus planned, whole seconds (positive = behind plan); null when either is missing. */
  readonly diff: number | null;
}

/** Cumulative plan (from the race strategy's splits) against observed captures. Nothing is estimated. */
export function executionRows(
  r: Race,
  athleteId: string,
  planSplits: readonly (number | null)[] | null,
): ExecutionRow[] {
  let acc: number | null = 0;
  return CHECKPOINTS.map((cp, i) => {
    const s = planSplits?.[i];
    acc = acc === null || s === null || s === undefined ? null : acc + s;
    const plannedMs = planSplits ? (acc === null ? null : acc * 1000) : null;
    const observedMs = splitOf(r, athleteId, i)?.ms ?? null;
    return {
      checkpoint: cp,
      plannedMs,
      observedMs,
      diff: plannedMs === null || observedMs === null ? null : Math.round((observedMs - plannedMs) / 1000),
    };
  });
}

// ---------- Observations ----------

export function addObservation(
  d: RaceDay,
  key: string,
  o: Omit<Observation, 'id' | 'by' | 'at'>,
  by: string,
  at: string,
): RaceDay {
  const r = d.races[key];
  open(r);
  if (!r.entered.includes(o.athleteId))
    throw new RaceDayError('observation.athlete', 'Choose an entered athlete.');
  if (!o.tags.length && !o.note.trim())
    throw new RaceDayError('observation.empty', 'Choose a tag or write a note.');
  const id = `ob-${r.observations.length + 1}`;
  return put(d, { ...r, observations: [...r.observations, { ...o, id, by, at }] });
}

// ---------- Team positions (observed, provisional) ----------

export function setPosition(
  d: RaceDay,
  key: string,
  checkpoint: number,
  athleteId: string,
  place: number | null,
): RaceDay {
  const r = d.races[key];
  open(r);
  const cur = { ...(r.positions[checkpoint] ?? {}) };
  if (place === null) delete cur[athleteId];
  else if (!(Number.isInteger(place) && place >= 1))
    throw new RaceDayError('position.value', 'A place is a whole number from 1.');
  else cur[athleteId] = place;
  return put(d, { ...r, positions: { ...r.positions, [checkpoint]: cur } });
}

/** Provisional points from the five best observed places, and the 1–5 time gap from captures. */
export function teamAtCheckpoint(r: Race, checkpoint: number) {
  const places = Object.values(r.positions[checkpoint] ?? {}).sort((a, b) => a - b);
  const times = r.entered
    .map((id) => splitOf(r, id, checkpoint)?.ms)
    .filter((x): x is number => typeof x === 'number')
    .sort((a, b) => a - b);
  return {
    observedPlaces: places.length,
    points: places.length >= 5 ? teamScore(places.slice(0, 5)) : null,
    gapMs: times.length >= 5 ? times[4] - times[0] : null,
  };
}

// ---------- Staff ----------

export function setStaff(d: RaceDay, staff: readonly Assignment[]): RaceDay {
  return { ...d, staff };
}

// ---------- Reconciliation ----------

export function toggleReconcile(
  d: RaceDay,
  key: string,
  task: string,
  done: boolean,
  by: string,
  at: string,
): RaceDay {
  const r = d.races[key];
  open(r);
  if (!RECONCILE_TASKS.some((t) => t.id === task)) throw new RaceDayError('reconcile.task', 'Unknown task.');
  return put(d, { ...r, reconcile: { ...r.reconcile, [task]: { done, by, at } } });
}

export function reconcileSummary(r: Race) {
  const done = RECONCILE_TASKS.filter((t) => r.reconcile[t.id]?.done).length;
  const ids = r.entered;
  const started = ids.filter((id) => checkInOf(r, id) === 'checkedIn');
  const finished = started.filter((id) => splitOf(r, id, FINISH)?.ms != null);
  const missingFinish = started.filter((id) => splitOf(r, id, FINISH)?.ms == null);
  const unreviewed = ids.filter((id) => {
    const s = splitOf(r, id, FINISH);
    return s?.ms != null && s.review === 'manual';
  });
  const pending = ids.filter((id) => checkInOf(r, id) === 'pending');
  return {
    done,
    total: RECONCILE_TASKS.length,
    started: started.length,
    finished: finished.length,
    missingFinish,
    unreviewed,
    pending,
  };
}

/** Closing needs every task checked; it records outstanding items rather than hiding them. */
export function closeRace(d: RaceDay, key: string, by: string, at: string): RaceDay {
  const r = d.races[key];
  open(r);
  const s = reconcileSummary(r);
  if (s.done < s.total)
    throw new RaceDayError(
      'close.tasks',
      `Complete the reconciliation checklist first (${s.done}/${s.total}).`,
    );
  if (r.clock.running) throw new RaceDayError('close.clock', 'Stop the race clock before closing.');
  return put(d, { ...r, status: 'closed', closed: { by, at } });
}

export const athletesOf = (r: Race, roster: readonly Athlete[]) =>
  r.entered
    .map((id) => roster.find((a) => a.id === id))
    .filter((a): a is Athlete => !!a && divisionOf(a.group) === r.division);

// ---------- Storage (browser only until release 012) ----------

export interface RaceDayRepository {
  get(id: string): Promise<RaceDay | undefined>;
  save(d: RaceDay): Promise<void>;
}

export class MemoryRaceDayRepository implements RaceDayRepository {
  private rows = new Map<string, RaceDay>();
  async get(id: string) {
    return this.rows.get(id);
  }
  async save(d: RaceDay) {
    this.rows.set(d.id, d);
  }
}

const DB = 'eos-xc-raceday';
const STORE = 'days';
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export class BrowserRaceDayRepository implements RaceDayRepository {
  private db: Promise<IDBDatabase> | null = null;
  private conn() {
    this.db ??= openDb();
    return this.db;
  }
  async get(id: string) {
    const db = await this.conn();
    return (await done(db.transaction(STORE).objectStore(STORE).get(id))) as RaceDay | undefined;
  }
  async save(d: RaceDay) {
    const db = await this.conn();
    await done(db.transaction(STORE, 'readwrite').objectStore(STORE).put(d));
  }
  async remove(id: string) {
    const db = await this.conn();
    await done(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
  }
}

/** Parses m:ss, m:ss.t or m:ss.tt into ms; undefined when it is not a time. */
export function parseRaceTime(text: string): number | undefined {
  const m = /^\s*(\d{1,3}):([0-5]\d)(?:\.(\d{1,2}))?\s*$/.exec(text);
  if (!m) return undefined;
  const frac = m[3] ? Number(m[3].padEnd(2, '0')) * 10 : 0;
  return (Number(m[1]) * 60 + Number(m[2])) * 1000 + frac;
}
