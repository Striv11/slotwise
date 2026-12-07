/**
 * RFC 5545 RRULE subset: FREQ=DAILY|WEEKLY|MONTHLY, INTERVAL, COUNT, UNTIL, WKST,
 * BYDAY (with ordinals for MONTHLY), BYMONTHDAY (negative allowed).
 *
 * Expansion works on wall-clock Local values, so "every Monday 09:00" stays at 09:00
 * across DST changes once the zone layer maps each occurrence to an instant.
 */
import {
  MS_DAY,
  daysInMonth,
  local,
  parseLocal,
  parts,
  startOfDay,
  timeOfDay,
  weekday,
  type Local,
} from "./local.js";

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY";

export interface ByDay {
  /** Ordinal within the month (1..5 or -1..-5); undefined = every such weekday. */
  n?: number;
  /** 0 = Sunday ... 6 = Saturday. */
  wd: number;
}

export interface RRule {
  freq: Freq;
  interval: number;
  count?: number;
  /** Inclusive upper bound, as a wall-clock value. */
  until?: Local;
  byDay: ByDay[];
  byMonthDay: number[];
  /** Week start, 0 = Sunday ... 6 = Saturday. Default Monday. */
  wkst: number;
}

const WD = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export class RRuleError extends Error {}

function int(name: string, v: string): number {
  if (!/^-?\d+$/.test(v)) throw new RRuleError(`${name}: not an integer: ${v}`);
  return Number(v);
}

export function parseRRule(input: string): RRule {
  const body = input.trim().replace(/^RRULE:/i, "");
  if (!body) throw new RRuleError("empty rule");
  const kv = new Map<string, string>();
  for (const part of body.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 1) throw new RRuleError(`malformed part: ${part}`);
    const k = part.slice(0, eq).toUpperCase();
    if (kv.has(k)) throw new RRuleError(`duplicate ${k}`);
    kv.set(k, part.slice(eq + 1));
  }
  const freq = kv.get("FREQ")?.toUpperCase();
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY") {
    throw new RRuleError(`unsupported or missing FREQ: ${freq ?? "(none)"}`);
  }
  const known = new Set([
    "FREQ",
    "INTERVAL",
    "COUNT",
    "UNTIL",
    "WKST",
    "BYDAY",
    "BYMONTHDAY",
  ]);
  for (const k of kv.keys())
    if (!known.has(k)) throw new RRuleError(`unsupported part: ${k}`);

  const rule: RRule = { freq, interval: 1, byDay: [], byMonthDay: [], wkst: 1 };
  if (kv.has("INTERVAL")) {
    rule.interval = int("INTERVAL", kv.get("INTERVAL")!);
    if (rule.interval < 1) throw new RRuleError("INTERVAL must be >= 1");
  }
  if (kv.has("COUNT")) {
    rule.count = int("COUNT", kv.get("COUNT")!);
    if (rule.count < 1) throw new RRuleError("COUNT must be >= 1");
  }
  if (kv.has("UNTIL")) {
    if (rule.count !== undefined) throw new RRuleError("COUNT and UNTIL are exclusive");
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?Z?)?$/.exec(
      kv.get("UNTIL")!,
    );
    if (!m) throw new RRuleError(`bad UNTIL: ${kv.get("UNTIL")}`);
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "23"}:${m[5] ?? "59"}`;
    try {
      rule.until = parseLocal(iso);
    } catch {
      throw new RRuleError(`bad UNTIL: ${kv.get("UNTIL")}`);
    }
  }
  if (kv.has("WKST")) {
    const i = WD.indexOf(kv.get("WKST")!.toUpperCase());
    if (i < 0) throw new RRuleError(`bad WKST: ${kv.get("WKST")}`);
    rule.wkst = i;
  }
  if (kv.has("BYDAY")) {
    for (const tok of kv.get("BYDAY")!.split(",")) {
      const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(tok);
      if (!m) throw new RRuleError(`bad BYDAY: ${tok}`);
      const wd = WD.indexOf(m[2]!.toUpperCase());
      if (m[1] === undefined) rule.byDay.push({ wd });
      else {
        if (freq !== "MONTHLY") throw new RRuleError("ordinal BYDAY needs FREQ=MONTHLY");
        const n = Number(m[1]);
        if (n === 0 || Math.abs(n) > 5) throw new RRuleError(`bad BYDAY ordinal: ${tok}`);
        rule.byDay.push({ n, wd });
      }
    }
  }
  if (kv.has("BYMONTHDAY")) {
    if (freq === "WEEKLY") throw new RRuleError("BYMONTHDAY not allowed with WEEKLY");
    for (const tok of kv.get("BYMONTHDAY")!.split(",")) {
      const n = int("BYMONTHDAY", tok);
      if (n === 0 || Math.abs(n) > 31) throw new RRuleError(`bad BYMONTHDAY: ${tok}`);
      rule.byMonthDay.push(n);
    }
  }
  return rule;
}

export function formatRRule(r: RRule): string {
  const out = [`FREQ=${r.freq}`];
  if (r.interval !== 1) out.push(`INTERVAL=${r.interval}`);
  if (r.count !== undefined) out.push(`COUNT=${r.count}`);
  if (r.until !== undefined) {
    const p = parts(r.until);
    const z = (n: number, w = 2) => String(n).padStart(w, "0");
    out.push(
      `UNTIL=${z(p.year, 4)}${z(p.month)}${z(p.day)}T${z(p.hour)}${z(p.minute)}00`,
    );
  }
  if (r.wkst !== 1) out.push(`WKST=${WD[r.wkst]}`);
  if (r.byDay.length)
    out.push(`BYDAY=${r.byDay.map((b) => `${b.n ?? ""}${WD[b.wd]}`).join(",")}`);
  if (r.byMonthDay.length) out.push(`BYMONTHDAY=${r.byMonthDay.join(",")}`);
  return out.join(";");
}

/** Hard cap on empty periods scanned, so impossible rules (Feb 30) terminate. */
const MAX_EMPTY_PERIODS = 5000;

/** Candidate day-starts inside one period, unsorted. */
function periodDays(rule: RRule, dtstart: Local, k: number): Local[] {
  const start = startOfDay(dtstart);
  const sp = parts(dtstart);
  if (rule.freq === "DAILY") {
    const day = start + k * rule.interval * MS_DAY;
    const wd = weekday(day);
    const dom = parts(day);
    if (rule.byDay.length && !rule.byDay.some((b) => b.wd === wd)) return [];
    if (
      rule.byMonthDay.length &&
      !monthDayMatches(rule.byMonthDay, dom.year, dom.month, dom.day)
    )
      return [];
    return [day];
  }
  if (rule.freq === "WEEKLY") {
    const back = (weekday(start) - rule.wkst + 7) % 7;
    const weekStart = start - back * MS_DAY + k * rule.interval * 7 * MS_DAY;
    const wds = rule.byDay.length ? rule.byDay.map((b) => b.wd) : [weekday(start)];
    return wds.map((wd) => weekStart + ((wd - rule.wkst + 7) % 7) * MS_DAY);
  }
  // MONTHLY
  const idx = sp.year * 12 + (sp.month - 1) + k * rule.interval;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;
  const dim = daysInMonth(year, month);
  const days = new Set<number>();
  if (rule.byDay.length) {
    for (const b of rule.byDay) {
      const all: number[] = [];
      for (let d = 1; d <= dim; d++)
        if (weekday(local(year, month, d)) === b.wd) all.push(d);
      if (b.n === undefined) all.forEach((d) => days.add(d));
      else {
        const d = b.n > 0 ? all[b.n - 1] : all[all.length + b.n];
        if (d !== undefined) days.add(d);
      }
    }
    if (rule.byMonthDay.length) {
      for (const d of [...days])
        if (!monthDayMatches(rule.byMonthDay, year, month, d)) days.delete(d);
    }
  } else if (rule.byMonthDay.length) {
    for (const n of rule.byMonthDay) {
      const d = n > 0 ? n : dim + n + 1;
      if (d >= 1 && d <= dim) days.add(d);
    }
  } else if (sp.day <= dim) {
    days.add(sp.day); // RFC 5545: months lacking this day are skipped
  }
  return [...days].map((d) => local(year, month, d));
}

function monthDayMatches(
  list: number[],
  year: number,
  month: number,
  day: number,
): boolean {
  const dim = daysInMonth(year, month);
  return list.some((n) => (n > 0 ? n : dim + n + 1) === day);
}

/**
 * Lazily yields occurrences (wall-clock) in ascending order. DTSTART is always the
 * first instance (RFC 5545), even when it does not match the BY* parts.
 */
export function* occurrences(rule: RRule, dtstart: Local): Generator<Local> {
  if (rule.until !== undefined && dtstart > rule.until) return;
  const tod = timeOfDay(dtstart);
  let emitted = 1;
  yield dtstart; // RFC 5545: DTSTART is always the first instance
  if (rule.count !== undefined && emitted >= rule.count) return;
  let empty = 0;
  for (let k = 0; ; k++) {
    const days = periodDays(rule, dtstart, k)
      .map((d) => d + tod)
      .filter((t) => t > dtstart)
      .sort((a, b) => a - b);
    if (days.length === 0) {
      if (++empty > MAX_EMPTY_PERIODS) return;
      continue;
    }
    empty = 0;
    for (const t of days) {
      if (rule.until !== undefined && t > rule.until) return;
      yield t;
      if (rule.count !== undefined && ++emitted >= rule.count) return;
    }
  }
}

/** Occurrences within [from, to), capped at `limit`. */
export function between(
  rule: RRule,
  dtstart: Local,
  from: Local,
  to: Local,
  limit = 10_000,
): Local[] {
  const out: Local[] = [];
  for (const t of occurrences(rule, dtstart)) {
    if (t >= to || out.length >= limit) break;
    if (t >= from) out.push(t);
  }
  return out;
}
