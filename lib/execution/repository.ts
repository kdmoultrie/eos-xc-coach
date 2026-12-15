// EEF-009.1 execution store. Practice sessions are saved whole after every change, in their own
// IndexedDB database (fictional records, browser only until release 012). A closed session never
// changes again. The interface lets release 012 move sessions to a server without changing screens.
import type { PracticeSession } from './session';

export interface ExecutionRepository {
  get(id: string): Promise<PracticeSession | undefined>;
  /** Sessions for a practice (newest first). */
  forPractice(practiceId: string): Promise<PracticeSession[]>;
  forDate(date: string): Promise<PracticeSession[]>;
  save(s: PracticeSession): Promise<void>;
}

export class ClosedSessionError extends Error {
  constructor() {
    super('This practice session is closed and can no longer change.');
    this.name = 'ClosedSessionError';
  }
}

export function checkSessionSave(existing: PracticeSession | undefined) {
  if (existing?.status === 'closed') throw new ClosedSessionError();
}

const newestFirst = (a: PracticeSession, b: PracticeSession) => b.openedAt.localeCompare(a.openedAt);

export class MemoryExecutionRepository implements ExecutionRepository {
  private rows = new Map<string, PracticeSession>();
  async get(id: string) {
    return this.rows.get(id);
  }
  async forPractice(practiceId: string) {
    return [...this.rows.values()].filter((s) => s.practiceId === practiceId).sort(newestFirst);
  }
  async forDate(date: string) {
    return [...this.rows.values()].filter((s) => s.date === date).sort(newestFirst);
  }
  async save(s: PracticeSession) {
    checkSessionSave(this.rows.get(s.id));
    this.rows.set(s.id, s);
  }
}

const DB_NAME = 'eos-xc-execution';
const STORE = 'sessions';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('practiceId', 'practiceId');
      s.createIndex('date', 'date');
    };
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

export class BrowserExecutionRepository implements ExecutionRepository {
  private db: Promise<IDBDatabase> | null = null;
  private conn() {
    this.db ??= open();
    return this.db;
  }
  async get(id: string) {
    const db = await this.conn();
    return (await done(db.transaction(STORE).objectStore(STORE).get(id))) as PracticeSession | undefined;
  }
  async forPractice(practiceId: string) {
    const db = await this.conn();
    const rows = (await done(
      db.transaction(STORE).objectStore(STORE).index('practiceId').getAll(practiceId),
    )) as PracticeSession[];
    return rows.sort(newestFirst);
  }
  async forDate(date: string) {
    const db = await this.conn();
    const rows = (await done(
      db.transaction(STORE).objectStore(STORE).index('date').getAll(date),
    )) as PracticeSession[];
    return rows.sort(newestFirst);
  }
  async save(s: PracticeSession) {
    const db = await this.conn();
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    checkSessionSave((await done(store.get(s.id))) as PracticeSession | undefined);
    await done(store.put(s));
  }
  /** Every session on this device (newest first), for Intelligence evidence. */
  async all() {
    const db = await this.conn();
    return ((await done(db.transaction(STORE).objectStore(STORE).getAll())) as PracticeSession[]).sort(
      newestFirst,
    );
  }
  /** Removes every session (used by “Reset sample data”). */
  async clear() {
    const db = await this.conn();
    await done(db.transaction(STORE, 'readwrite').objectStore(STORE).clear());
  }
}
