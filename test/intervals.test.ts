import { describe, expect, it } from "vitest";
import { merge, subtract, clip } from "../src/intervals.js";

const iv = (start: number, end: number) => ({ start, end });

describe("intervals", () => {
  it("merges overlapping and touching, drops empty", () => {
    expect(merge([iv(5, 8), iv(1, 3), iv(3, 4), iv(7, 10), iv(2, 2)])).toEqual([
      iv(1, 4),
      iv(5, 10),
    ]);
  });
  it("subtracts holes, edges and full cover", () => {
    expect(subtract([iv(0, 10)], [iv(2, 3), iv(5, 6)])).toEqual([
      iv(0, 2),
      iv(3, 5),
      iv(6, 10),
    ]);
    expect(subtract([iv(0, 10)], [iv(-5, 2), iv(8, 20)])).toEqual([iv(2, 8)]);
    expect(subtract([iv(0, 10)], [iv(0, 10)])).toEqual([]);
    expect(subtract([iv(0, 4), iv(6, 10)], [iv(3, 7)])).toEqual([iv(0, 3), iv(7, 10)]);
  });
  it("clips", () => {
    expect(clip([iv(0, 5), iv(8, 12)], 3, 10)).toEqual([iv(3, 5), iv(8, 10)]);
  });
});
