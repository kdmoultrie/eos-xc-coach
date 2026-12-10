// EEF-008.1 planning repository (generalized to every record kind in 008.3). Screens use only this
// interface, so the browser store and the authenticated server store (release 012) can replace the
// memory store unchanged.
import type { PlanVersion, RecordKind } from './lifecycle';

export interface PlanningRepository {
  /** Every version of one record, oldest first. */
  versions<K extends RecordKind>(recordId: string): Promise<readonly PlanVersion<K>[]>;
  /** The newest version of each record, optionally of one kind. */
  latest<K extends RecordKind>(kind?: K): Promise<readonly PlanVersion<K>[]>;
  /**
   * The newest published version of each record scheduled for a date (what Home and Practice show),
   * optionally of one kind.
   */
  publishedOn<K extends RecordKind>(date: string, kind?: K): Promise<readonly PlanVersion<K>[]>;
  /**
   * Saves a version. A new version number is appended. Re-saving an existing number is allowed only
   * as a state change; authorized and later versions can only move forward and never change content.
   */
  save(v: PlanVersion): Promise<void>;
  /** Next free version number for a record. */
  nextVersion(recordId: string): Promise<number>;
}

export class ImmutableVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImmutableVersionError';
  }
}

const LOCKED = new Set(['authorized', 'scheduled', 'published']);
const ORDER = ['draft', 'validated', 'inReview', 'authorized', 'scheduled', 'published'];

/** Rules every store must apply on save. Exported so each implementation shares them. */
export function checkSave(existing: PlanVersion | undefined, next: PlanVersion) {
  if (!existing) return;
  if (existing.kind !== next.kind) throw new ImmutableVersionError('A record cannot change kind.');
  if (LOCKED.has(existing.state)) {
    if (JSON.stringify(existing.content) !== JSON.stringify(next.content))
      throw new ImmutableVersionError(
        `v${existing.version} is ${existing.state}; its content cannot change. Revise it instead.`,
      );
    if (ORDER.indexOf(next.state) < ORDER.indexOf(existing.state))
      throw new ImmutableVersionError(`v${existing.version} cannot move back from ${existing.state}.`);
  }
  if (next.history.length < existing.history.length)
    throw new ImmutableVersionError('History can only grow.');
}

/** Newest version of each record in a list. */
export function newestOf(rows: readonly PlanVersion[]) {
  const byId = new Map<string, PlanVersion>();
  for (const v of rows) {
    const cur = byId.get(v.recordId);
    if (!cur || v.version > cur.version) byId.set(v.recordId, v);
  }
  return [...byId.values()];
}

/** Newest published version per record for a date. */
export function publishedFor(rows: readonly PlanVersion[], date: string, kind?: RecordKind) {
  return newestOf(
    rows.filter((v) => v.state === 'published' && v.scheduledFor === date && (!kind || v.kind === kind)),
  );
}

/** In-memory store for tests and server-side rendering. */
export class MemoryPlanningRepository implements PlanningRepository {
  private rows = new Map<string, PlanVersion[]>();

  async versions<K extends RecordKind>(id: string) {
    return [...(this.rows.get(id) ?? [])] as PlanVersion<K>[];
  }
  async latest<K extends RecordKind>(kind?: K) {
    return [...this.rows.values()]
      .map((list) => list[list.length - 1])
      .filter((v) => !kind || v.kind === kind) as PlanVersion<K>[];
  }
  async publishedOn<K extends RecordKind>(date: string, kind?: K) {
    return publishedFor([...this.rows.values()].flat(), date, kind) as PlanVersion<K>[];
  }
  async nextVersion(id: string) {
    const list = this.rows.get(id) ?? [];
    return list.length ? Math.max(...list.map((v) => v.version)) + 1 : 1;
  }
  async save(v: PlanVersion) {
    const list = this.rows.get(v.recordId) ?? [];
    const i = list.findIndex((x) => x.version === v.version);
    checkSave(i >= 0 ? list[i] : undefined, v);
    if (i >= 0) list[i] = v;
    else list.push(v);
    list.sort((a, b) => a.version - b.version);
    this.rows.set(v.recordId, list);
  }
}
