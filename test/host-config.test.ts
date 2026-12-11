import { describe, expect, it } from "vitest";
import { BuilderError } from "../src/availability-builder.js";
import { DEFAULT_HOURS, HOURS_KEY, loadHours, saveHours } from "../src/host-config.js";
import { slotsByGuestDay } from "../src/demo-model.js";
import { MemoryStorage } from "../src/store.js";

describe("host config", () => {
  it("defaults when nothing or garbage is stored", () => {
    const st = new MemoryStorage();
    expect(loadHours(st)).toEqual(DEFAULT_HOURS);
    expect(loadHours(undefined)).toEqual(DEFAULT_HOURS);
    st.setItem(HOURS_KEY, "{not json");
    expect(loadHours(st)).toEqual(DEFAULT_HOURS);
    st.setItem(HOURS_KEY, JSON.stringify({ days: [1], start: "10:00", end: "09:00" }));
    expect(loadHours(st)).toEqual(DEFAULT_HOURS);
    st.setItem(HOURS_KEY, JSON.stringify({ days: "mon" }));
    expect(loadHours(st)).toEqual(DEFAULT_HOURS);
  });

  it("saves valid hours and rejects invalid ones without writing", () => {
    const st = new MemoryStorage();
    const h = { days: [2, 4], start: "13:00", end: "15:00", everyWeeks: 1 };
    saveHours(st, h);
    expect(loadHours(st)).toEqual(h);
    expect(() => saveHours(st, { ...h, days: [] })).toThrow(BuilderError);
    expect(loadHours(st)).toEqual(h);
  });

  it("changes the slots offered on the booking page", () => {
    const now = Date.UTC(2026, 11, 12);
    const tueOnly = { days: [2], start: "13:00", end: "14:00" };
    const map = slotsByGuestDay(now, [], "America/New_York", tueOnly);
    expect(map.size).toBeGreaterThan(0);
    for (const [, slots] of map) {
      expect(slots).toHaveLength(2); // two 30-minute slots
      for (const s of slots) expect(new Date(s.start).getUTCDay()).toBe(2);
    }
  });
});
