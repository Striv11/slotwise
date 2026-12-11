import { describe, expect, it } from "vitest";
import {
  BuilderError,
  describeWeeklyHours,
  ruleToWeeklyHours,
  weeklyHoursToRule,
} from "../src/availability-builder.js";
import { generateSlots } from "../src/slots.js";
import { toInstant } from "../src/zone.js";
import { local } from "../src/local.js";

describe("availability builder", () => {
  it("builds a weekly rule and round-trips", () => {
    const h = { days: [3, 1, 1, 5], start: "09:30", end: "12:00" };
    const r = weeklyHoursToRule(h);
    expect(r.rrule).toBe("FREQ=WEEKLY;BYDAY=MO,WE,FR");
    expect(r.durationMin).toBe(150);
    expect(ruleToWeeklyHours(r)).toEqual({
      days: [1, 3, 5],
      start: "09:30",
      end: "12:00",
      everyWeeks: 1,
    });
  });

  it("rejects invalid input", () => {
    const ok = { days: [1], start: "09:00", end: "10:00" };
    expect(() => weeklyHoursToRule({ ...ok, days: [] })).toThrow(BuilderError);
    expect(() => weeklyHoursToRule({ ...ok, days: [7] })).toThrow(BuilderError);
    expect(() => weeklyHoursToRule({ ...ok, end: "09:00" })).toThrow(/after start/);
    expect(() => weeklyHoursToRule({ ...ok, start: "9:00" })).toThrow(BuilderError);
    expect(() => weeklyHoursToRule({ ...ok, end: "24:00" })).toThrow(/range/);
    expect(() => weeklyHoursToRule({ ...ok, everyWeeks: 0 })).toThrow(BuilderError);
  });

  it("describes hours", () => {
    expect(
      describeWeeklyHours({ days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" }),
    ).toBe("Mon-Fri 09:00-17:00");
    expect(
      describeWeeklyHours({ days: [6, 0], start: "10:00", end: "11:00", everyWeeks: 2 }),
    ).toBe("every 2 weeks on Sun, Sat 10:00-11:00");
  });

  it("produces slots that are DST-stable in the host zone", () => {
    const rule = weeklyHoursToRule({ days: [0, 1], start: "09:00", end: "10:00" });
    const zone = "America/New_York";
    const now = toInstant(local(2026, 3, 1, 0, 0), zone);
    const slots = generateSlots({
      hostZone: zone,
      rules: [rule],
      slotMinutes: 60,
      now,
      maxHorizonDays: 21,
    });
    // Monday Mar 9 (after spring-forward) must still start at 09:00 local = 13:00Z.
    const mar9 = slots.find((s) => s.start === Date.UTC(2026, 2, 9, 13));
    const mar2 = slots.find((s) => s.start === Date.UTC(2026, 2, 2, 14));
    expect(mar9).toBeDefined();
    expect(mar2).toBeDefined();
  });
});
