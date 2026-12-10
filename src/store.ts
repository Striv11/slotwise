/**
 * Booking store: rejects double bookings, supports reschedule/cancel, and persists
 * through a minimal key-value interface (localStorage-compatible).
 */
import { DisjointSet } from "./conflicts.js";
import type { Interval } from "./intervals.js";
import { MS_MIN } from "./local.js";

export interface Booking extends Interval {
  id: string;
  guestName: string;
  guestEmail?: string;
  /** Guest's IANA zone, informational. */
  guestZone?: string;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class MemoryStorage implements KeyValueStorage {
  private m = new Map<string, string>();
  getItem(key: string): string | null {
    return this.m.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.m.set(key, value);
  }
}

export class BookingConflictError extends Error {
  constructor(public readonly conflicts: Booking[]) {
    super(`Conflicts with booking(s): ${conflicts.map((c) => c.id).join(", ")}`);
    this.name = "BookingConflictError";
  }
}

export interface StoreOptions {
  storage?: KeyValueStorage;
  key?: string;
  /** Buffers kept free around every booking (same semantics as SlotOptions). */
  bufferBeforeMin?: number;
  bufferAfterMin?: number;
}

export type NewBooking = Omit<Booking, "id"> & { id?: string };

export class BookingStore {
  private set = new DisjointSet<Booking>();
  private byId = new Map<string, Booking>();
  private seq = 0;
  private storage: KeyValueStorage | undefined;
  private key: string;
  private before: number;
  private after: number;

  constructor(opts: StoreOptions = {}) {
    this.storage = opts.storage;
    this.key = opts.key ?? "slotwise.bookings";
    this.before = (opts.bufferBeforeMin ?? 0) * MS_MIN;
    this.after = (opts.bufferAfterMin ?? 0) * MS_MIN;
    this.load();
  }

  list(): Booking[] {
    return this.set.toArray();
  }

  get(id: string): Booking | undefined {
    return this.byId.get(id);
  }

  /** Bookings that clash with `iv`, honouring buffers. `ignoreId` skips one booking (reschedule). */
  conflicts(iv: Interval, ignoreId?: string): Booking[] {
    // A booking blocks [start - bufferAfter, end + bufferBefore); widening the query the
    // other way round lets us search the raw, disjoint bookings.
    const q = { start: iv.start - this.before, end: iv.end + this.after };
    return this.set.conflicts(q).filter((b) => b.id !== ignoreId);
  }

  add(input: NewBooking): Booking {
    this.validate(input);
    const id = input.id ?? this.nextId();
    if (this.byId.has(id)) throw new Error(`Duplicate booking id: ${id}`);
    const hit = this.conflicts(input);
    if (hit.length) throw new BookingConflictError(hit);
    const b: Booking = { ...input, id };
    this.set.insert(b);
    this.byId.set(id, b);
    this.save();
    return b;
  }

  /** Move a booking; on conflict the original stays untouched. */
  reschedule(id: string, start: number, end: number): Booking {
    const old = this.byId.get(id);
    if (!old) throw new Error(`Unknown booking: ${id}`);
    this.validate({ start, end });
    const hit = this.conflicts({ start, end }, id);
    if (hit.length) throw new BookingConflictError(hit);
    this.set.remove(old);
    const moved: Booking = { ...old, start, end };
    this.set.insert(moved);
    this.byId.set(id, moved);
    this.save();
    return moved;
  }

  cancel(id: string): boolean {
    const b = this.byId.get(id);
    if (!b) return false;
    this.set.remove(b);
    this.byId.delete(id);
    this.save();
    return true;
  }

  private validate(iv: Interval): void {
    if (!Number.isFinite(iv.start) || !Number.isFinite(iv.end) || !(iv.end > iv.start)) {
      throw new RangeError("Booking must have finite start < end");
    }
  }

  private nextId(): string {
    let id: string;
    do id = `bk_${++this.seq}`;
    while (this.byId.has(id));
    return id;
  }

  private save(): void {
    this.storage?.setItem(this.key, JSON.stringify(this.set.toArray()));
  }

  private load(): void {
    const raw = this.storage?.getItem(this.key);
    if (!raw) return;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return; // corrupt storage: start empty rather than crash the UI
    }
    if (!Array.isArray(data)) return;
    for (const d of data as Booking[]) {
      try {
        if (typeof d?.id !== "string") continue;
        this.validate(d);
        if (this.byId.has(d.id) || this.set.conflicts(d).length) continue;
        this.set.insert(d);
        this.byId.set(d.id, d);
      } catch {
        /* skip malformed entry */
      }
    }
  }
}
