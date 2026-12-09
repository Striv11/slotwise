/**
 * Availability + slot generation.
 *
 * Availability is described in the host's wall clock (recurring windows such as
 * "every weekday 09:00-17:00") and converted to instants per occurrence, so 09:00
 * stays 09:00 across DST. Everything after that is interval algebra on instants.
 */
import { clip, merge, subtract, type Interval } from "./intervals.js";
import { MS_MIN, type Local } from "./local.js";
import { between, parseRRule, type RRule } from "./rrule.js";
import { toInstant, toLocal, type Instant } from "./zone.js";

export interface AvailabilityRule {
  /** RRULE text or parsed rule. */
  rrule: string | RRule;
  /** Wall-clock start of the first window (host zone); also gives the time of day. */
  dtstart: Local;
  /** Window length in wall-clock minutes. */
  durationMin: number;
}

export interface SlotOptions {
  hostZone: string;
  /** Recurring windows when the host can be booked. */
  rules: readonly AvailabilityRule[];
  /** Recurring windows that remove availability (holidays, lunch...). */
  exceptions?: readonly AvailabilityRule[];
  /** Existing bookings (instants). Buffers are applied around them. */
  bookings?: readonly Interval[];
  slotMinutes: number;
  /** Distance between slot starts; defaults to slotMinutes. */
  stepMinutes?: number;
  bufferBeforeMin?: number;
  bufferAfterMin?: number;
  /** Earliest bookable start is now + minNoticeMin. */
  minNoticeMin?: number;
  /** Slots must end by now + maxHorizonDays. */
  maxHorizonDays?: number;
  now: Instant;
  /** Search range (instants); defaults to [now, now + horizon]. */
  from?: Instant;
  to?: Instant;
}

const DAY_MIN = 1440;

function expand(
  rules: readonly AvailabilityRule[],
  zone: string,
  from: Instant,
  to: Instant,
): Interval[] {
  const out: Interval[] = [];
  // Wall-clock range padded by a day each side so offset differences never drop a window.
  const lFrom = toLocal(from, zone) - 2 * DAY_MIN * MS_MIN;
  const lTo = toLocal(to, zone) + DAY_MIN * MS_MIN;
  for (const r of rules) {
    if (!(r.durationMin > 0)) throw new RangeError("durationMin must be positive");
    const rule = typeof r.rrule === "string" ? parseRRule(r.rrule) : r.rrule;
    // Windows may start before lFrom and still reach into range, hence the extra padding above.
    for (const s of between(rule, r.dtstart, lFrom - r.durationMin * MS_MIN, lTo)) {
      const start = toInstant(s, zone);
      const end = toInstant(s + r.durationMin * MS_MIN, zone);
      if (end > start) out.push({ start, end });
    }
  }
  return merge(out);
}

function resolve(o: SlotOptions): {
  windows: Interval[];
  earliest: Instant;
  latest: Instant;
} {
  const horizon =
    o.maxHorizonDays === undefined
      ? undefined
      : o.now + o.maxHorizonDays * DAY_MIN * MS_MIN;
  const earliest = Math.max(o.from ?? o.now, o.now + (o.minNoticeMin ?? 0) * MS_MIN);
  let latest = o.to ?? horizon;
  if (latest === undefined) throw new RangeError("provide `to` or `maxHorizonDays`");
  if (horizon !== undefined) latest = Math.min(latest, horizon);
  if (latest <= earliest) return { windows: [], earliest, latest };

  // A slot [s,e) plus buffers occupies [s - before, e + after). It must not overlap a
  // booking [b0,b1), so each booking removes [b0 - after, b1 + before) from the windows.
  const before = (o.bufferBeforeMin ?? 0) * MS_MIN;
  const after = (o.bufferAfterMin ?? 0) * MS_MIN;
  const busy = (o.bookings ?? []).map((b) => ({
    start: b.start - after,
    end: b.end + before,
  }));
  const exceptions = expand(o.exceptions ?? [], o.hostZone, earliest, latest);
  const avail = expand(o.rules, o.hostZone, earliest, latest);
  return { windows: subtract(subtract(avail, exceptions), busy), earliest, latest };
}

/** Free windows (instants) in the search range, after exceptions and buffered bookings. */
export function freeWindows(o: SlotOptions): Interval[] {
  const { windows, earliest, latest } = resolve(o);
  return clip(windows, earliest, latest);
}

/**
 * Bookable slots, sorted and de-duplicated. Each slot is [start, end) in instants.
 * The slot grid is anchored at the start of each free window (so notice or search
 * range never shifts slots to odd times like 10:07).
 */
export function generateSlots(o: SlotOptions): Interval[] {
  const len = o.slotMinutes * MS_MIN;
  const step = (o.stepMinutes ?? o.slotMinutes) * MS_MIN;
  if (!(len > 0) || !(step > 0))
    throw new RangeError("slotMinutes and stepMinutes must be positive");
  const { windows, earliest, latest } = resolve(o);
  const out: Interval[] = [];
  for (const w of windows) {
    for (let s = w.start; s + len <= w.end && s + len <= latest; s += step) {
      if (s >= earliest) out.push({ start: s, end: s + len });
    }
  }
  return out;
}

/** Slot start times grouped by calendar day in an arbitrary (e.g. guest) zone: "YYYY-MM-DD" -> slots. */
export function groupByDay(
  slots: readonly Interval[],
  zone: string,
): Map<string, Interval[]> {
  const map = new Map<string, Interval[]>();
  for (const s of slots) {
    const d = new Date(toLocal(s.start, zone)).toISOString().slice(0, 10);
    const list = map.get(d);
    if (list) list.push(s);
    else map.set(d, [s]);
  }
  return map;
}
