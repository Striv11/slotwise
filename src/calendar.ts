/**
 * Pure calendar helpers for the booking UI (no DOM): month grids, day keys,
 * keyboard navigation and zone-aware time formatting. Dates are "YYYY-MM-DD" keys
 * in whatever zone the caller is displaying.
 */
import { local, MS_DAY, parts, weekday } from "./local.js";
import { toLocal, type Instant } from "./zone.js";

export type DayKey = string;

export interface DayCell {
  key: DayKey;
  day: number;
  inMonth: boolean;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function dayKey(year: number, month: number, day: number): DayKey {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function parseDayKey(key: DayKey): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) throw new RangeError(`Bad day key: ${key}`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const p = parts(local(year, month, day));
  if (p.year !== year || p.month !== month || p.day !== day)
    throw new RangeError(`Bad day key: ${key}`);
  return { year, month, day };
}

/** Calendar day (in `zone`) that an instant falls on. */
export function dayKeyOf(instant: Instant, zone: string): DayKey {
  const p = parts(toLocal(instant, zone));
  return dayKey(p.year, p.month, p.day);
}

export function addDays(key: DayKey, n: number): DayKey {
  const { year, month, day } = parseDayKey(key);
  const p = parts(local(year, month, day) + n * MS_DAY);
  return dayKey(p.year, p.month, p.day);
}

/** First day of the month `delta` months away from the month containing `key`. */
export function shiftMonth(key: DayKey, delta: number): DayKey {
  const { year, month } = parseDayKey(key);
  const idx = year * 12 + (month - 1) + delta;
  return dayKey(Math.floor(idx / 12), (((idx % 12) + 12) % 12) + 1, 1);
}

/** Weeks (rows of 7) covering a month. `weekStart`: 0 = Sunday ... 6 = Saturday. */
export function monthGrid(year: number, month: number, weekStart = 1): DayCell[][] {
  const first = local(year, month, 1);
  const lead = (weekday(first) - weekStart + 7) % 7;
  const start = first - lead * MS_DAY;
  const weeks: DayCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const row: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const p = parts(start + (w * 7 + d) * MS_DAY);
      row.push({
        key: dayKey(p.year, p.month, p.day),
        day: p.day,
        inMonth: p.month === month,
      });
    }
    if (!row.some((c) => c.inMonth)) break;
    weeks.push(row);
  }
  return weeks;
}

export type NavKey =
  | "ArrowLeft"
  | "ArrowRight"
  | "ArrowUp"
  | "ArrowDown"
  | "PageUp"
  | "PageDown"
  | "Home"
  | "End";

/**
 * Keyboard navigation for a date grid (WAI-ARIA date picker pattern): arrows move
 * by day/week, PageUp/PageDown by month (day clamped), Home/End to the week's ends.
 */
export function navigate(key: DayKey, k: NavKey, weekStart = 1): DayKey {
  const { year, month, day } = parseDayKey(key);
  const offset = (weekday(local(year, month, day)) - weekStart + 7) % 7;
  switch (k) {
    case "ArrowLeft":
      return addDays(key, -1);
    case "ArrowRight":
      return addDays(key, 1);
    case "ArrowUp":
      return addDays(key, -7);
    case "ArrowDown":
      return addDays(key, 7);
    case "Home":
      return addDays(key, -offset);
    case "End":
      return addDays(key, 6 - offset);
    case "PageUp":
    case "PageDown": {
      const t = parseDayKey(shiftMonth(key, k === "PageUp" ? -1 : 1));
      const last = parts(local(t.year, t.month + 1, 0)).day;
      return dayKey(t.year, t.month, Math.min(day, last));
    }
  }
}

/** "09:30" style time of an instant in `zone` (24h, locale independent). */
export function formatTime(instant: Instant, zone: string): string {
  const p = parts(toLocal(instant, zone));
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function monthName(year: number, month: number, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, 1));
}

export function formatDayLong(key: DayKey, locale = "en-US"): string {
  const { year, month, day } = parseDayKey(key);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, day));
}
