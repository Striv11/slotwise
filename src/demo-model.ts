/**
 * Demo host configuration and the slot view-model used by the booking UI:
 * weekdays 09:00-17:00 in the host zone, 30-minute slots, 15-minute buffers.
 */
import { dayKeyOf, type DayKey } from "./calendar.js";
import type { Interval } from "./intervals.js";
import { weeklyHoursToRule, type WeeklyHours } from "./availability-builder.js";
import { DEFAULT_HOURS } from "./host-config.js";
import { generateSlots, type SlotOptions } from "./slots.js";
import type { Instant } from "./zone.js";

export const HOST_ZONE = "America/New_York";
export const SLOT_MINUTES = 30;
export const BUFFER_MIN = 15;
export const HORIZON_DAYS = 60;

export function demoOptions(
  now: Instant,
  bookings: readonly Interval[],
  hours: WeeklyHours = DEFAULT_HOURS,
): SlotOptions {
  return {
    hostZone: HOST_ZONE,
    rules: [weeklyHoursToRule(hours)],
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
  hours: WeeklyHours = DEFAULT_HOURS,
): Map<DayKey, Interval[]> {
  const map = new Map<DayKey, Interval[]>();
  for (const s of generateSlots(demoOptions(now, bookings, hours))) {
    const k = dayKeyOf(s.start, guestZone);
    const list = map.get(k);
    if (list) list.push(s);
    else map.set(k, [s]);
  }
  return map;
}
