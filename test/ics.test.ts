import { describe, expect, it } from "vitest";
import { bookingsToIcs, escapeText, foldLine, icsDateTime } from "../src/ics.js";

const NOW = Date.UTC(2026, 11, 12, 0, 0, 0);

describe("ics", () => {
  it("formats UTC date-times", () => {
    expect(icsDateTime(Date.UTC(2026, 2, 8, 7, 5, 9))).toBe("20260308T070509Z");
  });

  it("escapes text per RFC 5545", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("folds at 75 octets without splitting code points", () => {
    const line = "X:" + "é".repeat(100);
    const folded = foldLine(line);
    const phys = folded.split("\r\n");
    expect(phys.length).toBeGreaterThan(1);
    for (const p of phys)
      expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(phys.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });

  it("emits sorted VEVENTs with CRLF endings", () => {
    const ics = bookingsToIcs(
      [
        {
          id: "b2",
          start: Date.UTC(2026, 11, 15, 15),
          end: Date.UTC(2026, 11, 15, 15, 30),
          guestName: "Zed, Jr.",
        },
        {
          id: "b1",
          start: Date.UTC(2026, 11, 14, 15),
          end: Date.UTC(2026, 11, 14, 15, 30),
          guestName: "Ada",
          guestEmail: "ada@example.com",
          guestZone: "Australia/Sydney",
        },
      ],
      { now: NOW },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.indexOf("UID:b1@")).toBeLessThan(ics.indexOf("UID:b2@"));
    expect(ics).toContain("DTSTART:20261214T150000Z");
    expect(ics).toContain("DTEND:20261214T153000Z");
    expect(ics).toContain("SUMMARY:Booking: Zed\\, Jr.");
    expect(ics).toContain(
      "DESCRIPTION:Email: ada@example.com\\nGuest zone: Australia/Sydney",
    );
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("exports an empty calendar", () => {
    const ics = bookingsToIcs([], { now: NOW });
    expect(ics).not.toContain("VEVENT");
  });
});
