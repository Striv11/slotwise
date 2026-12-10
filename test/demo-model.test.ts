import { describe, expect, it } from "vitest";
import { dayKeyOf } from "../src/calendar.js";
import { BUFFER_MIN, HOST_ZONE, slotsByGuestDay } from "../src/demo-model.js";
import { local, MS_MIN } from "../src/local.js";
import { toInstant } from "../src/zone.js";

// Friday 2026-12-11 08:00 in New York
const now = toInstant(local(2026, 12, 11, 8, 0), HOST_ZONE);

describe("slotsByGuestDay", () => {
  it("offers no weekend slots in the host zone and honours minimum notice", () => {
    const m = slotsByGuestDay(now, [], HOST_ZONE);
    expect(m.has("2026-12-12")).toBe(false); // Saturday
    expect(m.has("2026-12-13")).toBe(false); // Sunday
    const today = m.get("2026-12-11") ?? [];
    expect(today[0]?.start).toBe(toInstant(local(2026, 12, 11, 10, 0), HOST_ZONE));
    expect(m.get("2026-12-14")).toHaveLength(16);
  });

  it("moves slots onto the guest's calendar day (Sydney is a day ahead)", () => {
    const m = slotsByGuestDay(now, [], "Australia/Sydney");
    // New York Friday 09:00 = Saturday 01:00 in Sydney
    const sat = m.get("2026-12-12") ?? [];
    expect(sat.length).toBeGreaterThan(0);
    for (const s of sat) expect(dayKeyOf(s.start, "Australia/Sydney")).toBe("2026-12-12");
    // Sydney Sunday spans New York Saturday 08:00 to Sunday 08:00: the host is off
    expect(m.has("2026-12-13")).toBe(false);
  });

  it("removes a booking and its buffers from the offered slots", () => {
    const start = toInstant(local(2026, 12, 14, 12, 0), HOST_ZONE);
    const booking = { start, end: start + 30 * MS_MIN };
    const slots = slotsByGuestDay(now, [booking], HOST_ZONE).get("2026-12-14") ?? [];
    const pad = BUFFER_MIN * MS_MIN;
    for (const s of slots) {
      expect(s.end <= booking.start - pad || s.start >= booking.end + pad).toBe(true);
    }
    expect(slots.length).toBeLessThan(16);
  });
});
