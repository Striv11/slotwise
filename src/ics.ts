/**
 * Minimal RFC 5545 iCalendar export for bookings. Times are written in UTC so no
 * VTIMEZONE is needed; text is escaped and lines are folded at 75 octets.
 */
import type { Booking } from "./store.js";

const z = (n: number, w = 2) => String(n).padStart(w, "0");

/** Instant -> `YYYYMMDDTHHMMSSZ`. */
export function icsDateTime(instant: number): string {
  const d = new Date(instant);
  return (
    `${z(d.getUTCFullYear(), 4)}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}` +
    `T${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`
  );
}

export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Fold a content line to at most 75 octets per physical line, never splitting a code point. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  // Continuation lines start with a space that counts toward the limit.
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) {
      out.push(cur);
      cur = "";
      curBytes = 0;
      limit = 74;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export interface IcsOptions {
  /** Event title; the guest name is appended. */
  summary?: string;
  /** Value of PRODID. */
  prodId?: string;
  /** DTSTAMP instant; pass explicitly for deterministic output. */
  now?: number;
  /** Domain used in UIDs. */
  uidDomain?: string;
}

export function bookingsToIcs(
  bookings: readonly Booking[],
  opts: IcsOptions = {},
): string {
  const stamp = icsDateTime(opts.now ?? Date.now());
  const domain = opts.uidDomain ?? "slotwise.local";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${opts.prodId ?? "-//slotwise//booking engine//EN"}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  const sorted = [...bookings].sort((a, b) => a.start - b.start);
  for (const b of sorted) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@${domain}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDateTime(b.start)}`,
      `DTEND:${icsDateTime(b.end)}`,
      `SUMMARY:${escapeText(`${opts.summary ?? "Booking"}: ${b.guestName}`)}`,
    );
    const desc = [
      b.guestEmail && `Email: ${b.guestEmail}`,
      b.guestZone && `Guest zone: ${b.guestZone}`,
    ]
      .filter(Boolean)
      .join("\n");
    if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
