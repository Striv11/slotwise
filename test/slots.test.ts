import { describe, expect, it } from "vitest";
import { overlaps, type Interval } from "../src/intervals.js";
import { formatLocal, MS_MIN, parseLocal } from "../src/local.js";
import {
  generateSlots,
  groupByDay,
  type AvailabilityRule,
  type SlotOptions,
} from "../src/slots.js";
import { toInstant, toLocal } from "../src/zone.js";

const NY = "America/New_York";
const weekdays = (start: string, hours = 8): AvailabilityRule => ({
  rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
  dtstart: parseLocal(start),
  durationMin: hours * 60,
});
const at = (s: string, zone = NY) => toInstant(parseLocal(s), zone);
const wall = (i: Interval, zone = NY) => formatLocal(toLocal(i.start, zone));

const base = (over: Partial<SlotOptions> = {}): SlotOptions => ({
  hostZone: NY,
  rules: [weekdays("2026-03-02T09:00")],
  slotMinutes: 60,
  now: at("2026-03-01T00:00"),
  to: at("2026-03-03T00:00"),
  ...over,
});

describe("generateSlots", () => {
  it("produces hourly slots 09-17 on weekdays only", () => {
    const s = generateSlots(base({ to: at("2026-03-08T00:00") }));
    expect(s).toHaveLength(8 * 5);
    expect(wall(s[0]!)).toBe("2026-03-02T09:00");
    expect(wall(s[7]!)).toBe("2026-03-02T16:00");
  });

  it("keeps 09:00 local across the US spring-forward (Mar 8 2026)", () => {
    const s = generateSlots(
      base({ rules: [weekdays("2026-03-02T09:00")], to: at("2026-03-14T00:00") }),
    );
    const firsts = s.filter((x) => wall(x).endsWith("T09:00")).map((x) => x.start);
    const fri = at("2026-03-06T09:00");
    const mon = at("2026-03-09T09:00");
    expect(firsts).toContain(fri);
    expect(firsts).toContain(mon);
    expect(mon - fri).toBe(3 * 86_400_000 - 3_600_000); // 1h shorter: clocks jumped
  });

  it("DST-day window spanning the gap is one hour shorter in instants", () => {
    const rule: AvailabilityRule = {
      rrule: "FREQ=DAILY;COUNT=1",
      dtstart: parseLocal("2026-03-08T00:00"),
      durationMin: 24 * 60,
    };
    const s = generateSlots(base({ rules: [rule], to: at("2026-03-10T00:00") }));
    expect(s).toHaveLength(23); // 23-hour day
    const fall = generateSlots(
      base({
        rules: [{ ...rule, dtstart: parseLocal("2026-11-01T00:00") }],
        now: at("2026-10-31T00:00"),
        to: at("2026-11-03T00:00"),
      }),
    );
    expect(fall).toHaveLength(25); // 25-hour day
  });

  it("applies exceptions, bookings and buffers", () => {
    const lunch: AvailabilityRule = {
      rrule: "FREQ=DAILY",
      dtstart: parseLocal("2026-03-02T12:00"),
      durationMin: 60,
    };
    const booking = { start: at("2026-03-02T14:00"), end: at("2026-03-02T15:00") };
    const s = generateSlots(
      base({
        exceptions: [lunch],
        bookings: [booking],
        bufferBeforeMin: 15,
        bufferAfterMin: 30,
      }),
    );
    const starts = s
      .filter((x) => wall(x).startsWith("2026-03-02"))
      .map((x) => wall(x).slice(11));
    // 14:00 booking removes [13:30, 15:15); windows restart at 15:15 on the booking's end
    expect(starts).toEqual(["09:00", "10:00", "11:00", "15:15"]);
  });

  it("respects min notice and horizon without shifting the grid", () => {
    const s = generateSlots(
      base({
        now: at("2026-03-02T10:07"),
        minNoticeMin: 60,
        to: undefined,
        maxHorizonDays: 1,
      }),
    );
    expect(wall(s[0]!)).toBe("2026-03-02T12:00");
    const last = s[s.length - 1]!;
    expect(last.end).toBeLessThanOrEqual(at("2026-03-02T10:07") + 86_400_000);
  });

  it("step smaller than length gives overlapping candidates", () => {
    const s = generateSlots(base({ slotMinutes: 60, stepMinutes: 30 }));
    expect(wall(s[1]!)).toBe("2026-03-02T09:30");
  });

  it("groups by guest-zone day (Sydney guest sees next-day slots)", () => {
    const g = groupByDay(
      generateSlots(base({ to: at("2026-03-04T00:00") })),
      "Australia/Sydney",
    );
    expect([...g.keys()]).toEqual(["2026-03-03", "2026-03-04"]);
  });

  it("validates arguments", () => {
    expect(() => generateSlots(base({ slotMinutes: 0 }))).toThrow(RangeError);
    expect(() => generateSlots(base({ to: undefined }))).toThrow(RangeError);
  });
});

describe("property: slots never collide with bookings or buffers", () => {
  function rng(seed: number) {
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  }
  it("1000 random cases", () => {
    const zones = [NY, "Europe/London", "Australia/Lord_Howe", "Asia/Kolkata"];
    for (let c = 0; c < 1000; c++) {
      const r = rng(c + 1);
      const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
      const zone = zones[int(0, zones.length - 1)]!;
      const day0 = parseLocal("2026-10-20T00:00") + int(0, 30) * 86_400_000;
      const now = toInstant(day0, zone);
      const to = now + int(1, 10) * 86_400_000;
      const bookings: Interval[] = [];
      for (let i = int(0, 12); i > 0; i--) {
        const start = now + int(0, 10 * 24 * 12) * 5 * MS_MIN;
        bookings.push({ start, end: start + int(1, 24) * 15 * MS_MIN });
      }
      const before = int(0, 3) * 15;
      const after = int(0, 3) * 15;
      const opts: SlotOptions = {
        hostZone: zone,
        rules: [
          {
            rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA",
            dtstart: parseLocal("2026-10-19T08:00"),
            durationMin: int(1, 12) * 60,
          },
        ],
        exceptions:
          r() < 0.5
            ? [
                {
                  rrule: "FREQ=DAILY",
                  dtstart: parseLocal("2026-10-19T12:00"),
                  durationMin: 45,
                },
              ]
            : [],
        bookings,
        slotMinutes: int(1, 6) * 15,
        stepMinutes: int(1, 4) * 15,
        bufferBeforeMin: before,
        bufferAfterMin: after,
        minNoticeMin: int(0, 5) * 30,
        now,
        to,
      };
      const slots = generateSlots(opts);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i]!;
        expect(s.start).toBeGreaterThanOrEqual(now + (opts.minNoticeMin ?? 0) * MS_MIN);
        expect(s.end).toBeLessThanOrEqual(to);
        const padded = { start: s.start - before * MS_MIN, end: s.end + after * MS_MIN };
        for (const b of bookings) expect(overlaps(padded, b)).toBe(false);
        if (i > 0) {
          const p = slots[i - 1]!;
          expect(s.start >= p.start).toBe(true);
          expect(s.start === p.start && s.end === p.end).toBe(false);
        }
      }
    }
  });
});
