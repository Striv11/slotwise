/**
 * "Local" wall-clock date-times, with no time zone attached.
 *
 * A Local is a number of milliseconds since 1970-01-01T00:00 on the *wall clock*:
 * it is a UTC epoch value used purely as a calendar carrier, so calendar arithmetic
 * is never perturbed by DST. Converting to real instants happens in the zone layer.
 */
export type Local = number;

export const MS_MIN = 60_000;
export const MS_DAY = 86_400_000;

export interface Parts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
}

export function local(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Local {
  return Date.UTC(year, month - 1, day, hour, minute);
}

export function parts(t: Local): Parts {
  const d = new Date(t);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/** Day of week, 0 = Sunday ... 6 = Saturday. */
export function weekday(t: Local): number {
  return new Date(t).getUTCDay();
}

/** Start of the calendar day containing t. */
export function startOfDay(t: Local): Local {
  return t - (((t % MS_DAY) + MS_DAY) % MS_DAY);
}

export function timeOfDay(t: Local): number {
  return t - startOfDay(t);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/;

/** Parse "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm". Throws on invalid calendar values. */
export function parseLocal(s: string): Local {
  const m = LOCAL_RE.exec(s);
  if (!m) throw new Error(`invalid local date-time: ${s}`);
  const [y, mo, d, h, mi] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x)));
  const t = local(y!, mo!, d!, h!, mi!);
  const p = parts(t);
  if (p.year !== y || p.month !== mo || p.day !== d || p.hour !== h || p.minute !== mi) {
    throw new Error(`invalid local date-time: ${s}`);
  }
  return t;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function formatLocal(t: Local): string {
  const p = parts(t);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
