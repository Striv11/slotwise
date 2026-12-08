/**
 * Time-zone layer built on Intl.DateTimeFormat (no date library).
 *
 * An Instant is epoch milliseconds (a real point in time). A Local (see local.ts)
 * is a wall-clock carrier. This module converts between the two for an IANA zone.
 */
import { local, type Local } from "./local.js";

export type Instant = number;

const MS_HOUR = 3_600_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    // Throws RangeError for unknown zones, which we let propagate.
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    formatters.set(zone, f);
  }
  return f;
}

export function isValidZone(zone: string): boolean {
  try {
    formatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock time in `zone` at the given instant (minute precision). */
export function toLocal(instant: Instant, zone: string): Local {
  const v: Record<string, string> = {};
  for (const p of formatter(zone).formatToParts(new Date(instant))) v[p.type] = p.value;
  let year = Number(v.year);
  if (v.era === "BC" || v.era === "B") year = 1 - year;
  return local(year, Number(v.month), Number(v.day), Number(v.hour), Number(v.minute));
}

/** UTC offset of `zone` at `instant`, in milliseconds (positive east of UTC). */
export function offsetAt(instant: Instant, zone: string): number {
  const floored = Math.floor(instant / 60_000) * 60_000;
  return toLocal(floored, zone) - floored;
}

/**
 * Convert a wall-clock time in `zone` to an instant.
 * - Gap (clock skips forward): the time shifts forward by the gap length,
 *   e.g. 02:30 on a spring-forward day becomes 03:30.
 * - Overlap (clock repeats): the earlier of the two instants is chosen.
 */
export function toInstant(t: Local, zone: string): Instant {
  // Offsets in force a day before and after bracket any single transition.
  const before = offsetAt(t - 24 * MS_HOUR, zone);
  const after = offsetAt(t + 24 * MS_HOUR, zone);
  const candidates = new Set([before, after]);
  const valid: Instant[] = [];
  for (const off of candidates) {
    const u = t - off;
    if (offsetAt(u, zone) === off) valid.push(u);
  }
  if (valid.length > 0) return Math.min(...valid);
  // Gap: interpret with the pre-transition offset, which lands after the gap.
  return t - before;
}

/** Format an instant as "+05:30" style offset for display and ICS/debugging. */
export function formatOffset(offsetMs: number): string {
  const sign = offsetMs < 0 ? "-" : "+";
  const mins = Math.abs(offsetMs) / 60_000;
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${sign}${h}:${m}`;
}
