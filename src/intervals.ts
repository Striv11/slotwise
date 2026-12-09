/** Half-open intervals [start, end) over any numeric axis (here: instants in ms). */
export interface Interval {
  start: number;
  end: number;
}

/** Sort and merge overlapping or touching intervals; drops empty ones. Does not mutate input. */
export function merge(list: readonly Interval[]): Interval[] {
  const sorted = list
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ start: i.start, end: i.end });
  }
  return out;
}

/** Parts of `base` not covered by `cut`. Sweep over both sorted lists: O((n+m) log(n+m)). */
export function subtract(
  base: readonly Interval[],
  cut: readonly Interval[],
): Interval[] {
  const a = merge(base);
  const b = merge(cut);
  const out: Interval[] = [];
  let j = 0;
  for (const seg of a) {
    let cur = seg.start;
    while (j < b.length && b[j]!.end <= cur) j++;
    let k = j;
    while (k < b.length && b[k]!.start < seg.end) {
      if (b[k]!.start > cur) out.push({ start: cur, end: b[k]!.start });
      cur = Math.max(cur, b[k]!.end);
      k++;
    }
    if (cur < seg.end) out.push({ start: cur, end: seg.end });
  }
  return out;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Clip intervals to [start, end). */
export function clip(list: readonly Interval[], start: number, end: number): Interval[] {
  return list
    .map((i) => ({ start: Math.max(i.start, start), end: Math.min(i.end, end) }))
    .filter((i) => i.end > i.start);
}
