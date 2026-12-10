/**
 * Demo host configuration and the slot view-model used by the booking UI:
 * weekdays 09:00-17:00 in the host zone, 30-minute slots, 15-minute buffers.
 */
import { dayKeyOf, type DayKey } from "./calendar.js";
import type { Interval } from "./intervals.js";
import { local } from "./local.js";
import { generateSlots, type SlotOptions } from "./slots.js";
import type { Instant } from "./zone.js";

export const HOST_ZONE = "America/New_York";
export const SLOT_MINUTES = 30;
export const BUFFER_MIN = 15;
export const HORIZON_DAYS = 60;

export function demoOptions(now: Instant, bookings: readonly Interval[]): SlotOptions {
  return {
    hostZone: HOST_ZONE,
    rules: [
      {
        rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
        dtstart: local(2026, 1, 5, 9, 0),
        durationMin: 8 * 60,
      },
    ],
    bookings,
    slotMinutes: SLOT_MINUTES,
    bufferBeforeMin: BUFFER_MIN,
    bufferAfterMin: BUFFER_MIN,
    minNoticeMin: 120,
    maxHorizonDays: HORIZON_DAYS,
    now,
  };
}

/** Bookable slots grouped by calendar day in the guest's zone. */
export function slotsByGuestDay(
  now: Instant,
  bookings: readonly Interval[],
  guestZone: string,
): Map<DayKey, Interval[]> {
  const map = new Map<DayKey, Interval[]>();
  for (const s of generateSlots(demoOptions(now, bookings))) {
    const k = dayKeyOf(s.start, guestZone);
    const list = map.get(k);
    if (list) list.push(s);
    else map.set(k, [s]);
  }
  return map;
}
