// 011-O.4 operations storage: the equipment book and trip records, browser-only until release 012.
import type { EquipmentBook } from './equipment';
import { emptyBook as emptyMeetOps, type MeetOpsBook } from '../competition/meetops';
import { repository as roster } from '../repository';
import { sampleClearance, type ClearanceBook } from './clearance';
import { sampleFacilities, type FacilityBook } from './facilities';
import { sampleFinance, type FinanceBook } from './finance';
import { sampleHosting, type HostedEvent } from './hosting';
import { sampleHome, type HomeBook } from './home';
import { sampleRegistration, type RegistrationBook } from './registration';
import { sampleStaff, type StaffBook } from './staff';
import { sampleVolunteers, type VolunteerBook } from './volunteers';
import { sampleDocuments, type DocumentBook } from './documents';
import { sampleCommunications, type CommunicationBook } from './communications';
import { sampleIntel, type IntelBook } from './opsintel';
import { emptyTools, type ToolsBook } from './tools';
import { sampleEquipment } from './seed';
import type { Trip } from './travel';
import { announceChange } from './sync';

export interface OperationsRepository {
  equipment(): Promise<EquipmentBook>;
  saveEquipment(b: EquipmentBook): Promise<void>;
  home(): Promise<HomeBook>;
  saveHome(h: HomeBook): Promise<void>;
  registration(): Promise<RegistrationBook>;
  saveRegistration(b: RegistrationBook): Promise<void>;
  clearance(): Promise<ClearanceBook>;
  saveClearance(b: ClearanceBook): Promise<void>;
  finance(): Promise<FinanceBook>;
  saveFinance(b: FinanceBook): Promise<void>;
  staff(): Promise<StaffBook>;
  saveStaff(b: StaffBook): Promise<void>;
  facilities(): Promise<FacilityBook>;
  saveFacilities(b: FacilityBook): Promise<void>;
  meetops(): Promise<MeetOpsBook>;
  saveMeetOps(b: MeetOpsBook): Promise<void>;
  hosting(): Promise<HostedEvent>;
  saveHosting(e: HostedEvent): Promise<void>;
  volunteers(): Promise<VolunteerBook>;
  saveVolunteers(b: VolunteerBook): Promise<void>;
  documents(): Promise<DocumentBook>;
  saveDocuments(b: DocumentBook): Promise<void>;
  communications(): Promise<CommunicationBook>;
  saveCommunications(b: CommunicationBook): Promise<void>;
  intel(): Promise<IntelBook>;
  saveIntel(b: IntelBook): Promise<void>;
  tools(): Promise<ToolsBook>;
  saveTools(b: ToolsBook): Promise<void>;
  trips(): Promise<Trip[]>;
  trip(id: string): Promise<Trip | undefined>;
  saveTrip(t: Trip): Promise<void>;
}

export class MemoryOperationsRepository implements OperationsRepository {
  private book: EquipmentBook = sampleEquipment();
  private rows = new Map<string, Trip>();
  private homeBook: HomeBook = sampleHome();
  private reg: RegistrationBook = sampleRegistration(roster.list());
  private cl: ClearanceBook = sampleClearance(roster.list());
  async registration() {
    return this.reg;
  }
  async saveRegistration(b: RegistrationBook) {
    this.reg = b;
  }
  async clearance() {
    return this.cl;
  }
  private fin: FinanceBook = sampleFinance(roster.list());
  async finance() {
    return this.fin;
  }
  async saveFinance(b: FinanceBook) {
    this.fin = b;
  }
  private st: StaffBook = sampleStaff();
  async staff() {
    return this.st;
  }
  async saveStaff(b: StaffBook) {
    this.st = b;
  }
  private fac: FacilityBook = sampleFacilities();
  async facilities() {
    return this.fac;
  }
  async saveFacilities(b: FacilityBook) {
    this.fac = b;
  }
  private mo: MeetOpsBook = emptyMeetOps();
  async meetops() {
    return this.mo;
  }
  async saveMeetOps(b: MeetOpsBook) {
    this.mo = b;
  }
  private host: HostedEvent = sampleHosting();
  async hosting() {
    return this.host;
  }
  async saveHosting(e: HostedEvent) {
    this.host = e;
  }
  private vol: VolunteerBook = sampleVolunteers();
  async volunteers() {
    return this.vol;
  }
  async saveVolunteers(b: VolunteerBook) {
    this.vol = b;
  }
  private docs: DocumentBook = sampleDocuments();
  async documents() {
    return this.docs;
  }
  async saveDocuments(b: DocumentBook) {
    this.docs = b;
  }
  private comms: CommunicationBook = sampleCommunications();
  async communications() {
    return this.comms;
  }
  async saveCommunications(b: CommunicationBook) {
    this.comms = b;
  }
  private intl: IntelBook = sampleIntel();
  async intel() {
    return this.intl;
  }
  async saveIntel(b: IntelBook) {
    this.intl = b;
  }
  private tls: ToolsBook = emptyTools();
  async tools() {
    return this.tls;
  }
  async saveTools(b: ToolsBook) {
    this.tls = b;
  }
  async saveClearance(b: ClearanceBook) {
    this.cl = b;
  }
  async home() {
    return this.homeBook;
  }
  async saveHome(h: HomeBook) {
    this.homeBook = h;
  }
  async equipment() {
    return this.book;
  }
  async saveEquipment(b: EquipmentBook) {
    this.book = b;
  }
  async trips() {
    return [...this.rows.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  async trip(id: string) {
    return this.rows.get(id);
  }
  async saveTrip(t: Trip) {
    this.rows.set(t.id, t);
  }
}

const DB = 'eos-xc-operations';
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('books', { keyPath: 'id' });
      req.result.createObjectStore('trips', { keyPath: 'id' });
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

export class BrowserOperationsRepository implements OperationsRepository {
  private db: Promise<IDBDatabase> | null = null;
  private conn() {
    this.db ??= openDb();
    return this.db;
  }
  /** The stored book, or the fictional sample on first use (saved so later changes persist). */
  async equipment() {
    const db = await this.conn();
    const b = (await done(db.transaction('books').objectStore('books').get('equipment'))) as
      EquipmentBook | undefined;
    if (b) return b;
    const s = sampleEquipment();
    await this.putRaw(s);
    return s;
  }
  async saveEquipment(b: EquipmentBook) {
    await this.putRaw(b);
    announceChange('equipment');
  }
  private async book<T extends { id: string }>(id: string, seed: () => T): Promise<T> {
    const db = await this.conn();
    const b = (await done(db.transaction('books').objectStore('books').get(id))) as T | undefined;
    if (b) return b;
    const s = seed();
    await this.putRaw(s);
    return s;
  }
  private async putRaw(b: { id: string }) {
    const db = await this.conn();
    await done(db.transaction('books', 'readwrite').objectStore('books').put(b));
  }
  private async putBook(b: { id: string }) {
    await this.putRaw(b);
    announceChange(b.id);
  }
  registration() {
    return this.book<RegistrationBook>('registration', () => sampleRegistration(roster.list()));
  }
  saveRegistration(b: RegistrationBook) {
    return this.putBook(b);
  }
  clearance() {
    return this.book<ClearanceBook>('clearance', () => sampleClearance(roster.list()));
  }
  saveClearance(b: ClearanceBook) {
    return this.putBook(b);
  }
  finance() {
    return this.book<FinanceBook>('finance', () => sampleFinance(roster.list()));
  }
  saveFinance(b: FinanceBook) {
    return this.putBook(b);
  }
  staff() {
    return this.book<StaffBook>('staff', sampleStaff);
  }
  saveStaff(b: StaffBook) {
    return this.putBook(b);
  }
  facilities() {
    return this.book<FacilityBook>('facilities', sampleFacilities);
  }
  saveFacilities(b: FacilityBook) {
    return this.putBook(b);
  }
  meetops() {
    return this.book<MeetOpsBook>('meetops', emptyMeetOps);
  }
  saveMeetOps(b: MeetOpsBook) {
    return this.putBook(b);
  }
  hosting() {
    return this.book<HostedEvent>('hosting', sampleHosting);
  }
  saveHosting(e: HostedEvent) {
    return this.putBook(e);
  }
  volunteers() {
    return this.book<VolunteerBook>('volunteers', sampleVolunteers);
  }
  saveVolunteers(b: VolunteerBook) {
    return this.putBook(b);
  }
  documents() {
    return this.book<DocumentBook>('documents', sampleDocuments);
  }
  saveDocuments(b: DocumentBook) {
    return this.putBook(b);
  }
  communications() {
    return this.book<CommunicationBook>('communications', sampleCommunications);
  }
  saveCommunications(b: CommunicationBook) {
    return this.putBook(b);
  }
  intel() {
    return this.book<IntelBook>('intel', sampleIntel);
  }
  saveIntel(b: IntelBook) {
    return this.putBook(b);
  }
  tools() {
    return this.book<ToolsBook>('tools', emptyTools);
  }
  saveTools(b: ToolsBook) {
    return this.putBook(b);
  }
  async home() {
    const db = await this.conn();
    const h = (await done(db.transaction('books').objectStore('books').get('home'))) as HomeBook | undefined;
    if (h) return h;
    const s = sampleHome();
    await this.putRaw(s);
    return s;
  }
  async saveHome(h: HomeBook) {
    await this.putRaw(h);
    announceChange('home');
  }
  async trips() {
    const db = await this.conn();
    return ((await done(db.transaction('trips').objectStore('trips').getAll())) as Trip[]).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }
  async trip(id: string) {
    const db = await this.conn();
    return (await done(db.transaction('trips').objectStore('trips').get(id))) as Trip | undefined;
  }
  async saveTrip(t: Trip) {
    const db = await this.conn();
    await done(db.transaction('trips', 'readwrite').objectStore('trips').put(t));
    announceChange('trips');
  }
  /** Removes every operations record on this device (review only). */
  async clear() {
    const db = await this.conn();
    await done(db.transaction('books', 'readwrite').objectStore('books').clear());
    await done(db.transaction('trips', 'readwrite').objectStore('trips').clear());
  }
}
