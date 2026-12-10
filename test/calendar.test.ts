import { describe, expect, it } from "vitest";
import {
  addDays,
  dayKeyOf,
  formatTime,
  monthGrid,
  navigate,
  parseDayKey,
  shiftMonth,
} from "../src/calendar.js";
import { local } from "../src/local.js";
import { toInstant } from "../src/zone.js";

describe("calendar", () => {
  it("builds Monday-first grids with leading/trailing days", () => {
    const g = monthGrid(2026, 12, 1); // Dec 1 2026 is a Tuesday
    expect(g[0]?.[0]?.key).toBe("2026-11-30");
    expect(g[0]?.[0]?.inMonth).toBe(false);
    expect(g[0]?.[1]?.key).toBe("2026-12-01");
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });

  it("varies row count with week start (Feb 2026 starts on a Sunday)", () => {
    expect(monthGrid(2026, 2, 0)).toHaveLength(4);
    expect(monthGrid(2026, 2, 1)).toHaveLength(5);
    expect(monthGrid(2026, 2, 0)[0]?.[0]?.key).toBe("2026-02-01");
  });

  it("every month of 2026-27 lists each day exactly once, in order", () => {
    for (let i = 0; i < 24; i++) {
      const year = 2026 + Math.floor(i / 12);
      const month = (i % 12) + 1;
      const days = monthGrid(year, month).flat();
      const inMonth = days.filter((c) => c.inMonth).map((c) => c.day);
      expect(inMonth).toEqual(inMonth.map((_, k) => k + 1));
      for (let k = 1; k < days.length; k++) {
        expect(days[k]?.key).toBe(addDays(days[k - 1]?.key ?? "", 1));
      }
    }
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMonth("2026-12-11", 1)).toBe("2027-01-01");
    expect(shiftMonth("2027-01-31", -1)).toBe("2026-12-01");
    expect(shiftMonth("2026-12-11", -13)).toBe("2025-11-01");
  });

  it("rejects malformed or impossible day keys", () => {
    expect(() => parseDayKey("2026-02-30")).toThrow(RangeError);
    expect(() => parseDayKey("2026-2-3")).toThrow(RangeError);
  });

  it("navigates like a date-picker grid", () => {
    expect(navigate("2026-12-11", "ArrowRight")).toBe("2026-12-12");
    expect(navigate("2026-12-31", "ArrowRight")).toBe("2027-01-01");
    expect(navigate("2026-12-11", "ArrowUp")).toBe("2026-12-04");
    expect(navigate("2026-12-11", "ArrowDown")).toBe("2026-12-18");
    // 2026-12-11 is a Friday
    expect(navigate("2026-12-11", "Home", 1)).toBe("2026-12-07");
    expect(navigate("2026-12-11", "End", 1)).toBe("2026-12-13");
    expect(navigate("2026-12-11", "Home", 0)).toBe("2026-12-06");
    expect(navigate("2026-12-11", "End", 0)).toBe("2026-12-12");
    expect(navigate("2026-03-31", "PageUp")).toBe("2026-02-28");
    expect(navigate("2026-12-11", "PageDown")).toBe("2027-01-11");
  });

  it("formats times and day keys in the display zone, not the host zone", () => {
    // 09:00 in New York is 19:30 the same day in Kolkata and 01:00 the next day in Sydney
    const t = toInstant(local(2026, 12, 11, 9, 0), "America/New_York");
    expect(formatTime(t, "Asia/Kolkata")).toBe("19:30");
    expect(dayKeyOf(t, "Asia/Kolkata")).toBe("2026-12-11");
    expect(formatTime(t, "Australia/Sydney")).toBe("01:00");
    expect(dayKeyOf(t, "Australia/Sydney")).toBe("2026-12-12");
  });
});
