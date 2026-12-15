// EEF-009.1 practice and race timers (UX-006.06, UX-008-C.4). A timer is stored as timestamps, not as
// a ticking count, so elapsed time is rebuilt exactly after a reload, a page change or a locked phone.
// Gaps longer than GAP_MS between heartbeats are flagged: the time is still wall-clock correct, but the
// coach could not see the screen, so a split taken just after a gap may need review (CTP-006: flag OS
// suspension uncertainty). Phone timing is manual timing; it is never shown as official.

export const GAP_MS = 15_000;

export interface Timer {
  readonly id: string;
  readonly kind: 'session' | 'repetition' | 'recovery' | 'race';
  /** Group or race this timer belongs to (independent context per group). */
  readonly context: string;
  /** Countdown length for recovery timers, ms. */
  readonly durationMs?: number;
  readonly startedAt: number | null;
  /** Time accumulated before the current run (pauses). */
  readonly accumulatedMs: number;
  readonly running: boolean;
  readonly lastSeen: number | null;
  readonly gaps: readonly { from: number; to: number }[];
  readonly splits: readonly Split[];
  /** Manual corrections, kept with the original value. */
  readonly corrections: readonly { at: number; splitIndex: number; from: number; to: number; by: string }[];
}

export interface Split {
  /** Elapsed ms when captured. */
  readonly ms: number;
  readonly capturedAt: number;
  readonly athleteId?: string;
  readonly label?: string;
  /** True when the capture came within GAP_MS after a flagged gap. */
  readonly afterGap: boolean;
}

export function newTimer(id: string, kind: Timer['kind'], context: string, durationMs?: number): Timer {
  return {
    id,
    kind,
    context,
    durationMs,
    startedAt: null,
    accumulatedMs: 0,
    running: false,
    lastSeen: null,
    gaps: [],
    splits: [],
    corrections: [],
  };
}

export const elapsed = (t: Timer, now: number) =>
  t.accumulatedMs + (t.running && t.startedAt !== null ? now - t.startedAt : 0);

/** Countdown remaining for recovery timers (may go negative: recovery ran over). */
export const remaining = (t: Timer, now: number) => (t.durationMs ?? 0) - elapsed(t, now);

export function start(t: Timer, now: number): Timer {
  if (t.running) return t;
  return { ...t, running: true, startedAt: now, lastSeen: now };
}

export function pause(t: Timer, now: number): Timer {
  if (!t.running) return t;
  return { ...t, running: false, accumulatedMs: elapsed(t, now), startedAt: null, lastSeen: now };
}

export function reset(t: Timer): Timer {
  return { ...newTimer(t.id, t.kind, t.context, t.durationMs) };
}

/** Records that the screen is showing the timer; a long silence before this is kept as a gap. */
export function heartbeat(t: Timer, now: number): Timer {
  if (!t.running) return t;
  const gaps =
    t.lastSeen !== null && now - t.lastSeen > GAP_MS ? [...t.gaps, { from: t.lastSeen, to: now }] : t.gaps;
  return { ...t, lastSeen: now, gaps };
}

/** Captures a split without stopping the timer. */
export function split(t: Timer, now: number, athleteId?: string, label?: string): Timer {
  const beat = heartbeat(t, now);
  const lastGap = beat.gaps[beat.gaps.length - 1];
  const afterGap = !!lastGap && now - lastGap.to <= GAP_MS;
  return {
    ...beat,
    splits: [...beat.splits, { ms: elapsed(beat, now), capturedAt: now, athleteId, label, afterGap }],
  };
}

/** Assigns a captured split to an athlete (finish-order capture, UX-006.07). */
export function assign(t: Timer, splitIndex: number, athleteId: string | undefined): Timer {
  return { ...t, splits: t.splits.map((s, i) => (i === splitIndex ? { ...s, athleteId } : s)) };
}

/** Corrects a split's time; the original stays in the correction record. */
export function correct(t: Timer, splitIndex: number, ms: number, by: string, now: number): Timer {
  const s = t.splits[splitIndex];
  if (!s || !(ms > 0)) return t;
  return {
    ...t,
    splits: t.splits.map((x, i) => (i === splitIndex ? { ...x, ms } : x)),
    corrections: [...t.corrections, { at: now, splitIndex, from: s.ms, to: ms, by }],
  };
}

/** m:ss.t display for timers. */
export function formatMs(ms: number) {
  const neg = ms < 0;
  const t = Math.abs(ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const tenth = Math.floor((t % 1000) / 100);
  return `${neg ? '−' : ''}${m}:${String(s).padStart(2, '0')}.${tenth}`;
}

/** A saved time in seconds: whole seconds as m:ss, finish-order times with tenths as m:ss.t. */
export function formatSeconds(sec: number): string {
  const tenths = Math.round(sec * 10);
  const whole = Math.floor(tenths / 10);
  const base = `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  return tenths % 10 ? `${base}.${tenths % 10}` : base;
}
