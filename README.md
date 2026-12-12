# slotwise

**Live demo: https://striv11.github.io/slotwise/** (landing page now; interactive demo planned)

> A time-zone-correct booking and scheduling engine: recurring availability (RRULE), DST-safe slots, conflict detection, and an embeddable booking widget, all client-side.

![CI](https://github.com/Striv11/slotwise/actions/workflows/ci.yml/badge.svg)

## Problem

Booking tools (Calendly, Cal.com) hide hard problems: "every Monday 9:00 in New York" must stay 9:00 across DST changes, a host in Sydney and a guest in Los Angeles must agree on the same instant, and overlapping bookings, buffers and notice periods must never produce a double booking. Most hand-rolled schedulers get these wrong twice a year.

## Motivation

Build the availability engine from scratch, with no date libraries: an RFC 5545 recurrence expander, a wall-clock-to-instant zone layer on `Intl`, and an interval-based slot generator, then wrap it in a product-quality booking UI. Engineering ideas: wall-clock vs instant arithmetic, DST gaps/overlaps, interval algebra, property-based testing against invariants.

## Architecture

```
 RRULE text ──► parseRRule ──► occurrences() ──► wall-clock (Local) values
                                                    │
                                          zone layer (Intl) ──► UTC instants
                                                    │
 availability rules ─┐                              ▼
 existing bookings ──┼──► interval algebra ──► free slots ──► booking UI / widget
 buffers, notice ────┘      (subtract, merge)
```

Key invariants: a `Local` is a calendar carrier, never an instant; slots never overlap a booking or buffer; output is sorted and de-duplicated.

Status: `src/local.ts`, `src/rrule.ts` (day 1), `src/zone.ts` (day 2), `src/intervals.ts` and `src/slots.ts` (day 3), `src/conflicts.ts` and `src/store.ts` (day 4), `src/calendar.ts`, `src/demo-model.ts` and the Vite UI in `web/` (day 5), `src/ics.ts`, `src/availability-builder.ts`, `src/host-config.ts` and the host page `web/host.html`, `src/widget-config.ts` and the embeddable widget `web/widget.ts` (day 6) exist. The rest is in [PLAN.md](PLAN.md).

## Setup

Requires Node 22+.

```
npm ci
bash check.sh      # format check, lint, typecheck, tests
npm run dev        # Vite dev server for the booking UI
npm run build      # static site in dist/
```

## Demo

`npm run dev` opens the booking UI: a month calendar and slot picker shown in the guest's zone (selectable), a booking form, and a cancellable bookings list persisted in `localStorage`. Engine usage, from a test or REPL:

```ts
import { parseRRule, between } from "./src/rrule.js";
import { parseLocal, formatLocal } from "./src/local.js";
const rule = parseRRule("FREQ=MONTHLY;BYDAY=2TU,-1FR");
between(
  rule,
  parseLocal("2026-12-01T09:00"),
  parseLocal("2026-12-01"),
  parseLocal("2027-02-01"),
).map(formatLocal);
```

## Design decisions & trade-offs

- No date library: `Date.UTC` is used only as a calendar carrier; zones go through `Intl.DateTimeFormat`.
- RRULE subset (DAILY/WEEKLY/MONTHLY, BYDAY, BYMONTHDAY, COUNT/UNTIL/WKST): the parts booking needs. YEARLY, BYSETPOS and time-level BY* parts are out of scope for v1.
- Zones: a wall time in a DST gap shifts forward by the gap (02:30 -> 03:30); in an overlap the earlier instant wins. Offsets come from `Intl` at minute precision.
- Slots: availability windows are expanded in host wall-clock time and converted per occurrence, so DST-day windows are 23 or 25 hours long in instants. The slot grid is anchored at each free window's start; a booking removes `[start - bufferAfter, end + bufferBefore)` from availability, so the grid restarts after it.
- Bookings: the store keeps accepted bookings pairwise disjoint, so a sorted array answers conflict queries by binary search (O(log n + k)); `findOverlaps` is a sweep for arbitrary lists. Buffers use the same semantics as the slot generator. Persistence goes through a `getItem`/`setItem` interface (works with `localStorage`); corrupt or conflicting stored entries are skipped on load.
- UI: pure logic (grid, keyboard navigation, zone formatting, slot view-model) lives in `src/` and is unit-tested; `web/main.ts` is a thin DOM layer built with `textContent` only (no `innerHTML`). Days without slots stay focusable via `aria-disabled` so arrow keys can cross them.
- DTSTART is always the first instance, per RFC 5545.

- Host view: weekly hours are validated and converted to RRULE-backed availability rules (`weeklyHoursToRule`); they are saved in `localStorage` and read by the booking page. ICS export writes UTC times (no VTIMEZONE), folds lines at 75 octets and escapes text.

- Embeddable widget: one `<script>` tag configured by `data-*` attributes (`data-host-zone`, `data-days`, `data-start`, `data-end`, `data-slot-minutes`, `data-buffer-minutes`, `data-min-notice-minutes`, `data-horizon-days`, `data-target`). It is built as a separate IIFE (`dist/slotwise-widget.js`), renders in a shadow root so host-page CSS cannot leak in, validates config up front (bad values show a message instead of wrong times) and fires a bubbling `slotwise:booked` event. See `web/embed.html`.

## Roadmap

- [x] Day 1: RRULE parser and expander
- [x] Day 2: Intl-based zone layer (`toInstant`/`toLocal`, DST gap/overlap rules)
- [x] Day 3: availability rules and slot generator (`generateSlots`, buffers, notice, horizon)
- [x] Day 4: conflict detection and booking store (`BookingStore`, `findOverlaps`)
- [x] Day 5: booking UI (Vite, month calendar, slot picker, zone selector, keyboard, light/dark)
- [x] Day 6: host view with weekly-hours editor, bookings list, ICS export; embeddable widget
- [ ] Benchmarks, e2e and screenshots (day 7, see PLAN.md)

## License

MIT. See [LICENSE](LICENSE).
