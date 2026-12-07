import { describe, expect, it } from "vitest";
import {
  between,
  formatRRule,
  occurrences,
  parseRRule,
  RRuleError,
} from "../src/rrule.js";
import { formatLocal, parseLocal } from "../src/local.js";

const take = (rule: string, start: string, n: number) => {
  const out: string[] = [];
  for (const t of occurrences(parseRRule(rule), parseLocal(start))) {
    out.push(formatLocal(t).slice(0, 16));
    if (out.length >= n) break;
  }
  return out;
};

describe("parseRRule", () => {
  it("parses a full rule and round-trips", () => {
    const r = parseRRule("RRULE:FREQ=MONTHLY;INTERVAL=2;COUNT=5;BYDAY=-1FR,2MO");
    expect(r.freq).toBe("MONTHLY");
    expect(r.interval).toBe(2);
    expect(r.byDay).toEqual([
      { n: -1, wd: 5 },
      { n: 2, wd: 1 },
    ]);
    expect(formatRRule(parseRRule(formatRRule(r)))).toBe(formatRRule(r));
  });
  it.each([
    "",
    "FREQ=YEARLY",
    "FREQ=DAILY;INTERVAL=0",
    "FREQ=DAILY;COUNT=2;UNTIL=20260101",
    "FREQ=WEEKLY;BYDAY=1MO",
    "FREQ=MONTHLY;BYMONTHDAY=0",
    "FREQ=DAILY;FREQ=DAILY",
    "FREQ=DAILY;BYHOUR=3",
    "FREQ=DAILY;UNTIL=20261301",
  ])("rejects %j", (s) => {
    expect(() => parseRRule(s)).toThrow(RRuleError);
  });
});

describe("occurrences", () => {
  it("daily with interval", () => {
    expect(take("FREQ=DAILY;INTERVAL=3;COUNT=3", "2026-12-30T09:00", 10)).toEqual([
      "2026-12-30T09:00",
      "2027-01-02T09:00",
      "2027-01-05T09:00",
    ]);
  });
  it("weekly BYDAY, dtstart mid-week, Monday week start", () => {
    expect(take("FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5", "2026-12-09T10:30", 10)).toEqual([
      "2026-12-09T10:30",
      "2026-12-11T10:30",
      "2026-12-14T10:30",
      "2026-12-16T10:30",
      "2026-12-18T10:30",
    ]);
  });
  it("biweekly respects WKST (RFC 5545 example)", () => {
    // Sun 1997-08-05 start, BYDAY=TU,SU every 2 weeks.
    const mo = take(
      "FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO",
      "1997-08-05T09:00",
      4,
    );
    const su = take(
      "FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU",
      "1997-08-05T09:00",
      4,
    );
    expect(mo.map((s) => s.slice(0, 10))).toEqual([
      "1997-08-05",
      "1997-08-10",
      "1997-08-19",
      "1997-08-24",
    ]);
    expect(su.map((s) => s.slice(0, 10))).toEqual([
      "1997-08-05",
      "1997-08-17",
      "1997-08-19",
      "1997-08-31",
    ]);
  });
  it("weekly defaults to dtstart weekday", () => {
    expect(take("FREQ=WEEKLY;COUNT=2", "2026-12-07T08:00", 5)).toEqual([
      "2026-12-07T08:00",
      "2026-12-14T08:00",
    ]);
  });
  it("monthly on the 31st skips short months", () => {
    expect(
      take("FREQ=MONTHLY;COUNT=4", "2026-01-31T12:00", 10).map((s) => s.slice(0, 10)),
    ).toEqual(["2026-01-31", "2026-03-31", "2026-05-31", "2026-07-31"]);
  });
  it("monthly BYMONTHDAY=-1 is the last day", () => {
    expect(
      take("FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3", "2028-01-31T00:00", 10).map((s) =>
        s.slice(0, 10),
      ),
    ).toEqual(["2028-01-31", "2028-02-29", "2028-03-31"]);
  });
  it("monthly nth weekday: 2nd Tuesday and last Friday", () => {
    expect(
      take("FREQ=MONTHLY;BYDAY=2TU,-1FR;COUNT=4", "2026-12-01T09:00", 10).map((s) =>
        s.slice(0, 10),
      ),
    ).toEqual(["2026-12-01", "2026-12-08", "2026-12-25", "2027-01-12"]);
  });
  it("UNTIL is inclusive", () => {
    expect(take("FREQ=DAILY;UNTIL=20261209T0900", "2026-12-07T09:00", 10).length).toBe(3);
  });
  it("always emits dtstart first, even when it does not match BYDAY", () => {
    expect(take("FREQ=WEEKLY;BYDAY=MO;COUNT=2", "2026-12-09T09:00", 5)).toEqual([
      "2026-12-09T09:00",
      "2026-12-14T09:00",
    ]);
  });
  it("terminates on impossible rules", () => {
    expect(
      take(
        "FREQ=MONTHLY;BYMONTHDAY=31;INTERVAL=1;BYDAY=MO;COUNT=100",
        "2026-12-07T09:00",
        200,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      take("FREQ=MONTHLY;BYMONTHDAY=30", "2026-02-01T09:00", 3).length,
    ).toBeGreaterThanOrEqual(1);
  });
});

describe("between", () => {
  it("windows by [from, to) and counts from dtstart", () => {
    const r = parseRRule("FREQ=DAILY;COUNT=10");
    const got = between(
      r,
      parseLocal("2026-12-01T09:00"),
      parseLocal("2026-12-08"),
      parseLocal("2026-12-20"),
    );
    expect(got.map((t) => formatLocal(t).slice(0, 10))).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });
});
