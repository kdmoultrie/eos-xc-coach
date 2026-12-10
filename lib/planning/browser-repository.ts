// EEF-008.2 browser store for fictional planning records (ruling 10 Dec 2026: browser-only until
// release 012). Each browser keeps its own copy; nothing syncs between devices. Uses IndexedDB
// directly (no dependency). Shares the save rules of every PlanningRepository (checkSave).
import type { PrescriptionVersion } from './lifecycle';
import { checkSave, type PlanningRepository } from './repository';

const DB_NAME = 'eos-xc-planning';
const STORE = 'versions';
const DB_VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: ['prescriptionId', 'version'] });
        s.createIndex('prescriptionId', 'prescriptionId');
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

  private async all(): Promise<PrescriptionVersion[]> {
    const db = await this.conn();
    return done(db.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<PrescriptionVersion[]>);
  }

  async versions(id: string) {
    const db = await this.conn();
    const rows = await done(
      db.transaction(STORE).objectStore(STORE).index('prescriptionId').getAll(id) as IDBRequest<
        PrescriptionVersion[]
      >,
    );
    return rows.sort((a, b) => a.version - b.version);
  }

  async latest() {
    const byId = new Map<string, PrescriptionVersion>();
    for (const v of await this.all()) {
      const cur = byId.get(v.prescriptionId);
      if (!cur || v.version > cur.version) byId.set(v.prescriptionId, v);
    }
    return [...byId.values()];
  }

  async publishedOn(date: string) {
    return (await this.all()).filter((v) => v.state === 'published' && v.scheduledFor === date);
  }

  async nextVersion(id: string) {
    const list = await this.versions(id);
    return list.length ? Math.max(...list.map((v) => v.version)) + 1 : 1;
  }

  async save(v: PrescriptionVersion) {
    const db = await this.conn();
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const existing = (await done(store.get([v.prescriptionId, v.version]))) as
      PrescriptionVersion | undefined;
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
