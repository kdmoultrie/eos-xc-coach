// EEF-008.2 browser store for fictional planning records (ruling 10 Dec 2026: browser-only until
// release 012). Each browser keeps its own copy; nothing syncs between devices. Uses IndexedDB
// directly (no dependency). Shares the save rules of every PlanningRepository (checkSave).
// 008.3: database version 2 stores every record kind; 008.2 workout rows are carried over.
import type { PlanVersion, RecordKind } from './lifecycle';
import { checkSave, newestOf, publishedFor, type PlanningRepository } from './repository';

const DB_NAME = 'eos-xc-planning';
const STORE = 'records';
const OLD_STORE = 'versions';
const DB_VERSION = 2;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction!;
      const s = db.createObjectStore(STORE, { keyPath: ['recordId', 'version'] });
      s.createIndex('recordId', 'recordId');
      if (db.objectStoreNames.contains(OLD_STORE)) {
        // 008.2 rows: { prescriptionId, workout, ... } → { kind: 'workout', recordId, content, ... }
        const old = tx.objectStore(OLD_STORE);
        old.getAll().onsuccess = (e) => {
          for (const row of (e.target as IDBRequest<Record<string, unknown>[]>).result) {
            const { prescriptionId, workout, ...rest } = row;
            s.put({ ...rest, kind: 'workout', recordId: prescriptionId, content: workout });
          }
          db.deleteObjectStore(OLD_STORE);
        };
      }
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

export class BrowserPlanningRepository implements PlanningRepository {
  private db: Promise<IDBDatabase> | null = null;
  private conn() {
    this.db ??= open();
    return this.db;
  }

  private async all(): Promise<PlanVersion[]> {
    const db = await this.conn();
    return done(db.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<PlanVersion[]>);
  }

  async versions<K extends RecordKind>(id: string) {
    const db = await this.conn();
    const rows = await done(
      db.transaction(STORE).objectStore(STORE).index('recordId').getAll(id) as IDBRequest<PlanVersion<K>[]>,
    );
    return rows.sort((a, b) => a.version - b.version);
  }

  async latest<K extends RecordKind>(kind?: K) {
    return newestOf(await this.all()).filter((v) => !kind || v.kind === kind) as PlanVersion<K>[];
  }

  async publishedOn<K extends RecordKind>(date: string, kind?: K) {
    return publishedFor(await this.all(), date, kind) as PlanVersion<K>[];
  }

  async nextVersion(id: string) {
    const list = await this.versions(id);
    return list.length ? Math.max(...list.map((v) => v.version)) + 1 : 1;
  }

  async save(v: PlanVersion) {
    const db = await this.conn();
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const existing = (await done(store.get([v.recordId, v.version]))) as PlanVersion | undefined;
    checkSave(existing, v);
    await done(store.put(v));
  }

  /** Removes every record (used by "Reset sample data"). */
  async clear() {
    const db = await this.conn();
    await done(db.transaction(STORE, 'readwrite').objectStore(STORE).clear());
  }

  async isEmpty() {
    return (await this.all()).length === 0;
  }
}
