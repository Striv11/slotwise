/**
 * Configuration for the embeddable widget. A host page configures it with data-*
 * attributes on the <script> tag; this module validates them and builds slot options.
 * Invalid values throw WidgetConfigError so the widget can show a clear message
 * instead of silently offering wrong times.
 */
import {
  weeklyHoursToRule,
  BuilderError,
  type WeeklyHours,
} from "./availability-builder.js";
import { DEFAULT_HOURS } from "./host-config.js";
import type { Interval } from "./intervals.js";
import type { SlotOptions } from "./slots.js";
import { isValidZone, type Instant } from "./zone.js";

export class WidgetConfigError extends Error {}

export interface WidgetConfig {
  hostZone: string;
  hours: WeeklyHours;
  slotMinutes: number;
  bufferMin: number;
  minNoticeMin: number;
  horizonDays: number;
  /** Element id to mount into; when absent the widget mounts right after the script tag. */
  target?: string;
}

export const WIDGET_DEFAULTS = {
  hostZone: "America/New_York",
  slotMinutes: 30,
  bufferMin: 0,
  minNoticeMin: 120,
  horizonDays: 30,
} as const;

function int(
  raw: string | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max)
    throw new WidgetConfigError(
      `data-${name} must be an integer ${min}-${max}, got "${raw}"`,
    );
  return n;
}

/** Parse "1,2,3,4,5" (0 = Sunday). */
function parseDays(raw: string): number[] {
  const days = raw.split(",").map((s) => (s.trim() === "" ? NaN : Number(s)));
  if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    throw new WidgetConfigError(`data-days must list weekdays 0-6, got "${raw}"`);
  return days;
}

/**
 * `data` is a script element's `dataset`: camelCase keys such as `hostZone`, `slotMinutes`.
 */
export function parseWidgetConfig(
  data: Readonly<Record<string, string | undefined>>,
): WidgetConfig {
  const hostZone = data["hostZone"] || WIDGET_DEFAULTS.hostZone;
  if (!isValidZone(hostZone))
    throw new WidgetConfigError(`Unknown time zone "${hostZone}"`);
  const hours: WeeklyHours = {
    days: data["days"] ? parseDays(data["days"]) : DEFAULT_HOURS.days,
    start: data["start"] || DEFAULT_HOURS.start,
    end: data["end"] || DEFAULT_HOURS.end,
  };
  try {
    weeklyHoursToRule(hours);
  } catch (e) {
    if (e instanceof BuilderError) throw new WidgetConfigError(e.message);
    throw e;
  }
  const config: WidgetConfig = {
    hostZone,
    hours,
    slotMinutes: int(
      data["slotMinutes"],
      "slot-minutes",
      WIDGET_DEFAULTS.slotMinutes,
      5,
      480,
    ),
    bufferMin: int(
      data["bufferMinutes"],
      "buffer-minutes",
      WIDGET_DEFAULTS.bufferMin,
      0,
      120,
    ),
    minNoticeMin: int(
      data["minNoticeMinutes"],
      "min-notice-minutes",
      WIDGET_DEFAULTS.minNoticeMin,
      0,
      60 * 24 * 14,
    ),
    horizonDays: int(
      data["horizonDays"],
      "horizon-days",
      WIDGET_DEFAULTS.horizonDays,
      1,
      365,
    ),
  };
  if (data["target"]) config.target = data["target"];
  return config;
}

export function widgetSlotOptions(
  config: WidgetConfig,
  now: Instant,
  bookings: readonly Interval[],
): SlotOptions {
  return {
    hostZone: config.hostZone,
    rules: [weeklyHoursToRule(config.hours)],
    bookings,
    slotMinutes: config.slotMinutes,
    bufferBeforeMin: config.bufferMin,
    bufferAfterMin: config.bufferMin,
    minNoticeMin: config.minNoticeMin,
    maxHorizonDays: config.horizonDays,
    now,
  };
}
