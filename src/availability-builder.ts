/**
 * Host-side availability editor model: turns "weekly hours" form values into
 * AvailabilityRule objects (RRULE-backed) with validation, and describes rules in words.
 */
import { local, parts, weekday } from "./local.js";
import { formatRRule, parseRRule, type RRule } from "./rrule.js";
import type { AvailabilityRule } from "./slots.js";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface WeeklyHours {
  /** Weekdays, 0 = Sunday ... 6 = Saturday. */
  days: readonly number[];
  /** "HH:MM" 24h wall clock in the host zone. */
  start: string;
  end: string;
  /** Repeat every N weeks (default 1). */
  everyWeeks?: number;
}

export class BuilderError extends Error {}

export function parseHHMM(s: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(s);
  if (!m) throw new BuilderError(`Time must look like 09:00, got "${s}"`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new BuilderError(`Time out of range: ${s}`);
  return h * 60 + min;
}

/** Validate and convert. Windows may not cross midnight (end must be after start). */
export function weeklyHoursToRule(h: WeeklyHours): AvailabilityRule {
  const days = [...new Set(h.days)].sort((a, b) => a - b);
  if (days.length === 0) throw new BuilderError("Pick at least one weekday");
  if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    throw new BuilderError("Weekday must be 0-6");
  const start = parseHHMM(h.start);
  const end = parseHHMM(h.end);
  if (end <= start) throw new BuilderError("End time must be after start time");
  const every = h.everyWeeks ?? 1;
  if (!Number.isInteger(every) || every < 1 || every > 52)
    throw new BuilderError("Repeat interval must be 1-52 weeks");

  const rule: RRule = {
    freq: "WEEKLY",
    interval: every,
    byDay: days.map((wd) => ({ wd })),
    byMonthDay: [],
    wkst: 1,
  };
  // Anchor on the first selected weekday on/after a fixed Monday so DTSTART is a real instance.
  const monday = local(2026, 1, 5, 0, 0);
  let anchor = monday;
  for (let i = 0; i < 7; i++) {
    const t = monday + i * 86_400_000;
    if (days.includes(weekday(t))) {
      anchor = t;
      break;
    }
  }
  const p = parts(anchor);
  return {
    rrule: formatRRule(rule),
    dtstart: local(p.year, p.month, p.day, Math.floor(start / 60), start % 60),
    durationMin: end - start,
  };
}

/** Inverse of weeklyHoursToRule for rules it produced; used to prefill the editor. */
export function ruleToWeeklyHours(r: AvailabilityRule): WeeklyHours {
  const rule = typeof r.rrule === "string" ? parseRRule(r.rrule) : r.rrule;
  if (rule.freq !== "WEEKLY") throw new BuilderError("Only weekly rules can be edited");
  const p = parts(r.dtstart);
  const start = p.hour * 60 + p.minute;
  const end = start + r.durationMin;
  if (end >= 24 * 60) throw new BuilderError("Window crosses midnight");
  const f = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return {
    days: rule.byDay.map((d) => d.wd),
    start: f(start),
    end: f(end),
    everyWeeks: rule.interval,
  };
}

export function describeWeeklyHours(h: WeeklyHours): string {
  const days = [...new Set(h.days)].sort((a, b) => a - b);
  const names = days.map((d) => DAY_NAMES[d] ?? "?");
  let label = names.join(", ");
  // Collapse a contiguous run of 3+ days into a range.
  if (
    days.length >= 3 &&
    days.every((d, i) => i === 0 || d === (days[i - 1] as number) + 1)
  ) {
    label = `${names[0]}-${names[names.length - 1]}`;
  }
  const every = h.everyWeeks && h.everyWeeks > 1 ? `every ${h.everyWeeks} weeks on ` : "";
  return `${every}${label} ${h.start}-${h.end}`;
}
