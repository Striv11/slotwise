import { describe, expect, it } from "vitest";
import { DisjointSet, findOverlaps } from "../src/conflicts.js";
import { BookingConflictError, BookingStore, MemoryStorage } from "../src/store.js";
import { MS_MIN, parseLocal } from "../src/local.js";
import { toInstant } from "../src/zone.js";
import { generateSlots } from "../src/slots.js";

const iv = (start: number, end: number) => ({ start, end });

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe("findOverlaps", () => {
  it("matches brute force on 300 random lists", () => {
    const r = rng(7);
    for (let n = 0; n < 300; n++) {
      const list = Array.from({ length: 25 }, () => {
        const s = Math.floor(r() * 100);
        return iv(s, s + Math.floor(r() * 15));
      });
      const brute: string[] = [];
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++)
          if (
            list[i]!.end > list[i]!.start &&
            list[j]!.end > list[j]!.start &&
            list[i]!.start < list[j]!.end &&
            list[j]!.start < list[i]!.end
          )
            brute.push(`${i}-${j}`);
      const got = findOverlaps(list).map(([a, b]) => `${a}-${b}`);
      expect(got.sort()).toEqual(brute.sort());
    }
  });
  it("treats touching intervals as non-overlapping", () => {
    expect(findOverlaps([iv(0, 5), iv(5, 9)])).toEqual([]);
  });
});

describe("DisjointSet", () => {
  it("rejects overlapping construction and finds conflicts", () => {
    expect(() => new DisjointSet([iv(0, 5), iv(4, 8)])).toThrow();
    const s = new DisjointSet([iv(0, 5), iv(10, 15), iv(20, 25)]);
    expect(s.conflicts(iv(4, 11))).toEqual([iv(0, 5), iv(10, 15)]);
    expect(s.conflicts(iv(5, 10))).toEqual([]);
    expect(s.conflicts(iv(30, 40))).toEqual([]);
  });
});

describe("BookingStore", () => {
  it("rejects double booking and keeps the original", () => {
    const s = new BookingStore();
    s.add({ ...iv(100, 200), guestName: "A" });
    expect(() => s.add({ ...iv(150, 250), guestName: "B" })).toThrow(
      BookingConflictError,
    );
    expect(s.list()).toHaveLength(1);
    s.add({ ...iv(200, 300), guestName: "C" }); // touching is fine
    expect(s.list().map((b) => b.guestName)).toEqual(["A", "C"]);
  });

  it("rejects invalid intervals and duplicate ids", () => {
    const s = new BookingStore();
    expect(() => s.add({ ...iv(5, 5), guestName: "x" })).toThrow(RangeError);
    expect(() => s.add({ ...iv(NaN, 5), guestName: "x" })).toThrow(RangeError);
    s.add({ id: "a", ...iv(0, 1), guestName: "x" });
    expect(() => s.add({ id: "a", ...iv(5, 6), guestName: "x" })).toThrow(/Duplicate/);
  });

  it("reschedules, ignoring itself, and leaves state intact on conflict", () => {
    const s = new BookingStore();
    const a = s.add({ ...iv(0, 100), guestName: "A" });
    s.add({ ...iv(200, 300), guestName: "B" });
    expect(s.reschedule(a.id, 50, 150)).toMatchObject({ start: 50, end: 150 });
    expect(() => s.reschedule(a.id, 250, 350)).toThrow(BookingConflictError);
    expect(s.get(a.id)).toMatchObject({ start: 50, end: 150 });
    expect(() => s.reschedule("nope", 0, 1)).toThrow(/Unknown/);
  });

  it("cancel frees the time", () => {
    const s = new BookingStore();
    const a = s.add({ ...iv(0, 100), guestName: "A" });
    expect(s.cancel(a.id)).toBe(true);
    expect(s.cancel(a.id)).toBe(false);
    s.add({ ...iv(10, 20), guestName: "B" });
  });

  it("honours buffers on both sides", () => {
    const s = new BookingStore({ bufferBeforeMin: 10, bufferAfterMin: 5 });
    s.add({ ...iv(60 * MS_MIN, 90 * MS_MIN), guestName: "A" });
    // A new booking must start >= end + bufferBefore? Mirror slots: booking blocks [start-after, end+before).
    expect(() => s.add({ ...iv(95 * MS_MIN, 100 * MS_MIN), guestName: "B" })).toThrow();
    s.add({ ...iv(100 * MS_MIN, 110 * MS_MIN), guestName: "B" });
    expect(() => s.add({ ...iv(40 * MS_MIN, 56 * MS_MIN), guestName: "C" })).toThrow();
    s.add({ ...iv(40 * MS_MIN, 55 * MS_MIN), guestName: "C" });
  });

  it("persists via storage and survives corrupt data", () => {
    const storage = new MemoryStorage();
    const s1 = new BookingStore({ storage });
    s1.add({ ...iv(0, 10), guestName: "A" });
    const b = s1.add({ ...iv(20, 30), guestName: "B" });
    s1.cancel(s1.list()[0]!.id);
    const s2 = new BookingStore({ storage });
    expect(s2.list()).toEqual([b]);
    s2.add({ ...iv(40, 50), guestName: "C" }); // id must not collide with loaded ones
    storage.setItem("slotwise.bookings", "{not json");
    expect(new BookingStore({ storage }).list()).toEqual([]);
    storage.setItem(
      "slotwise.bookings",
      JSON.stringify([{ id: "x", start: 5, end: 1 }, 7]),
    );
    expect(new BookingStore({ storage }).list()).toEqual([]);
  });

  it("matches a brute-force model over random operations", () => {
    const r = rng(42);
    const s = new BookingStore();
    const model = new Map<string, { start: number; end: number }>();
    for (let n = 0; n < 2000; n++) {
      const start = Math.floor(r() * 500);
      const q = iv(start, start + 1 + Math.floor(r() * 20));
      const op = r();
      const ids = [...model.keys()];
      if (op < 0.6) {
        const clash = [...model.values()].some((m) => m.start < q.end && q.start < m.end);
        if (clash)
          expect(() => s.add({ ...q, guestName: "g" })).toThrow(BookingConflictError);
        else model.set(s.add({ ...q, guestName: "g" }).id, q);
      } else if (ids.length && op < 0.8) {
        const id = ids[Math.floor(r() * ids.length)]!;
        s.cancel(id);
        model.delete(id);
      } else if (ids.length) {
        const id = ids[Math.floor(r() * ids.length)]!;
        const clash = [...model].some(
          ([k, m]) => k !== id && m.start < q.end && q.start < m.end,
        );
        if (clash) expect(() => s.reschedule(id, q.start, q.end)).toThrow();
        else {
          s.reschedule(id, q.start, q.end);
          model.set(id, q);
        }
      }
    }
    expect(s.list().length).toBe(model.size);
    expect(findOverlaps(s.list())).toEqual([]);
  });

  it("handles DST-day bookings and blocks generated slots", () => {
    const zone = "America/New_York";
    // 2027-03-14 spring-forward: 09:00-10:00 local is EDT (UTC-4).
    const start = toInstant(parseLocal("2027-03-14T09:00"), zone);
    const end = toInstant(parseLocal("2027-03-14T10:00"), zone);
    expect(end - start).toBe(60 * MS_MIN);
    const s = new BookingStore();
    s.add({ ...iv(start, end), guestName: "A" });
    expect(() =>
      s.add({ ...iv(start + 30 * MS_MIN, end + 30 * MS_MIN), guestName: "B" }),
    ).toThrow();
    // Booking spanning the gap is 60 wall minutes but only 30 real ones — still a valid interval.
    const gapStart = toInstant(parseLocal("2027-03-14T01:30"), zone);
    const gapEnd = toInstant(parseLocal("2027-03-14T03:30"), zone);
    expect(gapEnd - gapStart).toBe(60 * MS_MIN);
    s.add({ ...iv(gapStart, gapEnd), guestName: "G" });

    const slots = generateSlots({
      hostZone: zone,
      rules: [
        {
          rrule: "FREQ=DAILY;COUNT=1",
          dtstart: parseLocal("2027-03-14T08:00"),
          durationMin: 180,
        },
      ],
      bookings: s.list(),
      maxHorizonDays: 7,
      slotMinutes: 60,
      now: toInstant(parseLocal("2027-03-10T00:00"), zone),
    });
    expect(slots.length).toBeGreaterThan(0);
    for (const sl of slots) expect(s.conflicts(sl)).toEqual([]);
  });
});
