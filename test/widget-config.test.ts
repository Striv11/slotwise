import { describe, expect, it } from "vitest";
import { dayKeyOf } from "../src/calendar.js";
import { generateSlots } from "../src/slots.js";
import { local } from "../src/local.js";
import { toInstant } from "../src/zone.js";
import {
  parseWidgetConfig,
  WIDGET_DEFAULTS,
  WidgetConfigError,
  widgetSlotOptions,
} from "../src/widget-config.js";

describe("parseWidgetConfig", () => {
  it("applies defaults for an empty dataset", () => {
    const c = parseWidgetConfig({});
    expect(c.hostZone).toBe(WIDGET_DEFAULTS.hostZone);
    expect(c.hours).toMatchObject({
      days: [1, 2, 3, 4, 5],
      start: "09:00",
      end: "17:00",
    });
    expect(c.slotMinutes).toBe(30);
    expect(c.target).toBeUndefined();
  });

  it("reads camelCase dataset keys", () => {
    const c = parseWidgetConfig({
      hostZone: "Asia/Kolkata",
      days: "1, 3",
      start: "10:00",
      end: "12:30",
      slotMinutes: "45",
      bufferMinutes: "10",
      horizonDays: "14",
      target: "book-here",
    });
    expect(c).toMatchObject({
      hostZone: "Asia/Kolkata",
      hours: { days: [1, 3], start: "10:00", end: "12:30" },
      slotMinutes: 45,
      bufferMin: 10,
      horizonDays: 14,
      target: "book-here",
    });
  });

  it.each([
    [{ hostZone: "Mars/Olympus" }],
    [{ days: "1,x" }],
    [{ days: "1,,2" }],
    [{ days: "7" }],
    [{ start: "17:00", end: "09:00" }],
    [{ start: "9am" }],
    [{ slotMinutes: "0" }],
    [{ slotMinutes: "30.5" }],
    [{ horizonDays: "1000" }],
  ])("rejects invalid config %j", (data) => {
    expect(() => parseWidgetConfig(data)).toThrow(WidgetConfigError);
  });
});

describe("widgetSlotOptions", () => {
  it("produces slots in the configured host zone, with buffers", () => {
    const c = parseWidgetConfig({
      hostZone: "Asia/Kolkata",
      days: "1",
      start: "10:00",
      end: "11:00",
      bufferMinutes: "15",
      minNoticeMinutes: "0",
    });
    // Sunday 2026-12-13 12:00 IST; next Monday is 12-14.
    const now = toInstant(local(2026, 12, 13, 12, 0), "Asia/Kolkata");
    const slots = generateSlots(widgetSlotOptions(c, now, []));
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0]?.start).toBe(toInstant(local(2026, 12, 14, 10, 0), "Asia/Kolkata"));
    expect(slots.every((s) => dayKeyOf(s.start, "Asia/Kolkata") >= "2026-12-14")).toBe(
      true,
    );
    // A booking in the first slot removes it and its buffer-adjacent neighbour.
    const first = slots[0]!;
    const after = generateSlots(widgetSlotOptions(c, now, [first]));
    expect(
      after.some((s) => s.start < first.end + 15 * 60_000 && s.end > first.start),
    ).toBe(false);
  });
});
