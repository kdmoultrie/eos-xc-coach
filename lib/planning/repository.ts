// EEF-008.1 planning repository. Screens use only this interface, so the browser store (008.2+)
// and the authenticated server store (release 012) can replace the memory store unchanged.
import type { PrescriptionVersion } from './lifecycle';

export interface PlanningRepository {
  /** Every version of one prescription, oldest first. */
  versions(prescriptionId: string): Promise<readonly PrescriptionVersion[]>;
  /** The newest version of each prescription. */
  latest(): Promise<readonly PrescriptionVersion[]>;
  /** Published versions scheduled for a date (what Home and Practice show). */
  publishedOn(date: string): Promise<readonly PrescriptionVersion[]>;
  /**
   * Saves a version. A new version number is appended. Re-saving an existing number is allowed only
   * while the stored copy is a draft or validated/in review (state changes); authorized and later
   * versions can only move forward in state and never change their workout.
   */
  save(v: PrescriptionVersion): Promise<void>;
  /** Next free version number for a prescription. */
  nextVersion(prescriptionId: string): Promise<number>;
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
export function checkSave(existing: PrescriptionVersion | undefined, next: PrescriptionVersion) {
  if (!existing) return;
  if (LOCKED.has(existing.state)) {
    if (JSON.stringify(existing.workout) !== JSON.stringify(next.workout))
      throw new ImmutableVersionError(
        `v${existing.version} is ${existing.state}; its workout cannot change. Revise it instead.`,
      );
    if (ORDER.indexOf(next.state) < ORDER.indexOf(existing.state))
      throw new ImmutableVersionError(`v${existing.version} cannot move back from ${existing.state}.`);
  }
  if (next.history.length < existing.history.length)
    throw new ImmutableVersionError('History can only grow.');
}

/** In-memory store for tests and server-side rendering. */
export class MemoryPlanningRepository implements PlanningRepository {
  private rows = new Map<string, PrescriptionVersion[]>();

  async versions(id: string) {
    return [...(this.rows.get(id) ?? [])];
  }
  async latest() {
    return [...this.rows.values()].map((list) => list[list.length - 1]);
  }
  async publishedOn(date: string) {
    return [...this.rows.values()].flat().filter((v) => v.state === 'published' && v.scheduledFor === date);
  }
  async nextVersion(id: string) {
    const list = this.rows.get(id) ?? [];
    return list.length ? Math.max(...list.map((v) => v.version)) + 1 : 1;
  }
  async save(v: PrescriptionVersion) {
    const list = this.rows.get(v.prescriptionId) ?? [];
    const i = list.findIndex((x) => x.version === v.version);
    checkSave(i >= 0 ? list[i] : undefined, v);
    if (i >= 0) list[i] = v;
    else list.push(v);
    list.sort((a, b) => a.version - b.version);
    this.rows.set(v.prescriptionId, list);
  }
}
