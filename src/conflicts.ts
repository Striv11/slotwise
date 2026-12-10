import { overlaps, type Interval } from "./intervals.js";

/** Every pair (i, j), i < j by input index, whose half-open intervals overlap. Sweep: O(n log n + k). */
export function findOverlaps(list: readonly Interval[]): Array<[number, number]> {
  const order = list
    .map((_, i) => i)
    .filter((i) => list[i]!.end > list[i]!.start)
    .sort((a, b) => list[a]!.start - list[b]!.start || a - b);
  const pairs: Array<[number, number]> = [];
  let active: number[] = [];
  for (const i of order) {
    const cur = list[i]!;
    active = active.filter((j) => list[j]!.end > cur.start);
    for (const j of active) pairs.push(j < i ? [j, i] : [i, j]);
    active.push(i);
  }
  return pairs;
}

/**
 * Sorted set of pairwise-disjoint intervals. Because members never overlap, order by
 * start equals order by end, so conflict lookups are a binary search: O(log n + k).
 */
export class DisjointSet<T extends Interval> {
  private items: T[] = [];

  constructor(items: Iterable<T> = []) {
    for (const it of items) {
      if (this.conflicts(it).length) throw new RangeError("items overlap");
      this.insert(it);
    }
  }

  get size(): number {
    return this.items.length;
  }

  toArray(): T[] {
    return this.items.slice();
  }

  /** Index of the first item whose end is after `t`. */
  private firstEndingAfter(t: number): number {
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid]!.end > t) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  /** Members overlapping `q`. */
  conflicts(q: Interval): T[] {
    const out: T[] = [];
    if (!(q.end > q.start)) return out;
    for (let i = this.firstEndingAfter(q.start); i < this.items.length; i++) {
      const it = this.items[i]!;
      if (it.start >= q.end) break;
      if (overlaps(it, q)) out.push(it);
    }
    return out;
  }

  /** Insert; caller must have checked for conflicts. */
  insert(item: T): void {
    if (!(item.end > item.start)) throw new RangeError("empty interval");
    this.items.splice(this.firstEndingAfter(item.start), 0, item);
  }

  remove(item: T): boolean {
    const i = this.items.indexOf(item);
    if (i < 0) return false;
    this.items.splice(i, 1);
    return true;
  }
}
