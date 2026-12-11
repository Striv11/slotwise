/**
 * Host settings shared by the host view and the booking UI, persisted through a
 * KeyValueStorage. Invalid or missing stored values fall back to the defaults.
 */
import { weeklyHoursToRule, type WeeklyHours } from "./availability-builder.js";
import type { KeyValueStorage } from "./store.js";

export const HOURS_KEY = "slotwise.hours";

export const DEFAULT_HOURS: WeeklyHours = {
  days: [1, 2, 3, 4, 5],
  start: "09:00",
  end: "17:00",
  everyWeeks: 1,
};

export function loadHours(storage: KeyValueStorage | undefined): WeeklyHours {
  const raw = storage?.getItem(HOURS_KEY);
  if (!raw) return DEFAULT_HOURS;
  try {
    const v = JSON.parse(raw) as WeeklyHours;
    if (!Array.isArray(v.days)) return DEFAULT_HOURS;
    weeklyHoursToRule(v); // throws when invalid
    return v;
  } catch {
    return DEFAULT_HOURS;
  }
}

/** Validates before saving; throws BuilderError on bad input. */
export function saveHours(storage: KeyValueStorage, hours: WeeklyHours): void {
  weeklyHoursToRule(hours);
  storage.setItem(HOURS_KEY, JSON.stringify(hours));
}
