import { describe, expect, it } from "vitest";
import { formatLocal, parseLocal } from "../src/local.js";
import { formatOffset, isValidZone, offsetAt, toInstant, toLocal } from "../src/zone.js";

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16) + "Z";
const inst = (s: string, zone: string) => iso(toInstant(parseLocal(s), zone));

describe("toLocal / offsetAt", () => {
  it("converts instants to wall clock", () => {
    const t = Date.UTC(2026, 6, 1, 12, 0);
    expect(formatLocal(toLocal(t, "Asia/Kolkata"))).toBe("2026-07-01T17:30");
    expect(formatLocal(toLocal(t, "America/New_York"))).toBe("2026-07-01T08:00");
    expect(formatLocal(toLocal(t, "Australia/Lord_Howe"))).toBe("2026-07-01T22:30");
  });
  it("renders midnight as 00, not 24", () => {
    expect(formatLocal(toLocal(Date.UTC(2026, 0, 1, 5, 0), "America/New_York"))).toBe(
      "2026-01-01T00:00",
    );
  });
  it("reports offsets", () => {
    expect(formatOffset(offsetAt(Date.UTC(2026, 0, 1), "Asia/Kolkata"))).toBe("+05:30");
    expect(formatOffset(offsetAt(Date.UTC(2026, 0, 1), "America/New_York"))).toBe(
      "-05:00",
    );
  });
  it("validates zones", () => {
    expect(isValidZone("Europe/London")).toBe(true);
    expect(isValidZone("Mars/Base")).toBe(false);
  });
});

describe("toInstant: ordinary times", () => {
  it("is a fixed offset in Asia/Kolkata all year", () => {
    expect(inst("2026-01-15T09:00", "Asia/Kolkata")).toBe("2026-01-15T03:30Z");
    expect(inst("2026-07-15T09:00", "Asia/Kolkata")).toBe("2026-07-15T03:30Z");
  });
  it("keeps 09:00 wall-clock across DST in New_York", () => {
    expect(inst("2026-03-02T09:00", "America/New_York")).toBe("2026-03-02T14:00Z");
    expect(inst("2026-03-16T09:00", "America/New_York")).toBe("2026-03-16T13:00Z");
  });
  it("handles UTC", () => {
    expect(inst("2026-05-05T10:00", "UTC")).toBe("2026-05-05T10:00Z");
  });
});

describe("toInstant: DST gaps shift forward", () => {
  it("America/New_York 2026-03-08 02:30 -> 03:30 EDT", () => {
    expect(inst("2026-03-08T02:30", "America/New_York")).toBe("2026-03-08T07:30Z");
    expect(inst("2026-03-08T03:00", "America/New_York")).toBe("2026-03-08T07:00Z");
    expect(inst("2026-03-08T01:59", "America/New_York")).toBe("2026-03-08T06:59Z");
  });
  it("Europe/London 2026-03-29 01:30 -> 02:30 BST", () => {
    expect(inst("2026-03-29T01:30", "Europe/London")).toBe("2026-03-29T01:30Z");
    expect(inst("2026-03-29T00:59", "Europe/London")).toBe("2026-03-29T00:59Z");
  });
  it("Lord_Howe 30-minute gap on 2026-10-04 02:15 -> 02:45", () => {
    expect(inst("2026-10-04T02:15", "Australia/Lord_Howe")).toBe("2026-10-03T15:45Z");
    expect(
      formatLocal(
        toLocal(
          toInstant(parseLocal("2026-10-04T02:15"), "Australia/Lord_Howe"),
          "Australia/Lord_Howe",
        ),
      ),
    ).toBe("2026-10-04T02:45");
  });
});

describe("toInstant: DST overlaps pick the earlier instant", () => {
  it("America/New_York 2026-11-01 01:30 -> EDT", () => {
    expect(inst("2026-11-01T01:30", "America/New_York")).toBe("2026-11-01T05:30Z");
  });
  it("Europe/London 2026-10-25 01:30 -> BST", () => {
    expect(inst("2026-10-25T01:30", "Europe/London")).toBe("2026-10-25T00:30Z");
  });
  it("Lord_Howe 2027-04-04 01:45 -> earlier (+11:00)", () => {
    expect(inst("2027-04-04T01:45", "Australia/Lord_Howe")).toBe("2027-04-03T14:45Z");
  });
});

describe("round trip", () => {
  const zones = [
    "America/New_York",
    "Europe/London",
    "Australia/Lord_Howe",
    "Asia/Kolkata",
  ];
  it("toLocal(toInstant(x)) === x except inside gaps, across 2026-27 every 15 min", () => {
    for (const zone of zones) {
      let gaps = 0;
      for (
        let t = parseLocal("2026-01-01");
        t < parseLocal("2028-01-01");
        t += 15 * 60_000
      ) {
        const back = toLocal(toInstant(t, zone), zone);
        if (back !== t) {
          gaps++;
          expect(back).toBeGreaterThan(t);
        }
      }
      expect(gaps).toBe(
        zone === "Asia/Kolkata" ? 0 : zone === "Australia/Lord_Howe" ? 4 : 8,
      );
    }
  });
  it("toInstant is monotonic non-decreasing", () => {
    let prev = -Infinity;
    for (
      let t = parseLocal("2026-10-30");
      t < parseLocal("2026-11-03");
      t += 15 * 60_000
    ) {
      const u = toInstant(t, "America/New_York");
      if (t > parseLocal("2026-11-01T02:00") || t < parseLocal("2026-11-01T01:00"))
        expect(u).toBeGreaterThanOrEqual(prev);
      prev = u;
    }
  });
});
