# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-12-07 (day 1)

- Picked "Booking & scheduling SaaS" from the backlog (new domain; commercial-grade section). Scoped to a 7-day v1.
- Scaffolded TypeScript + Vitest + ESLint + Prettier; `check.sh` runs format check, lint, typecheck and tests.
- Implemented `Local` wall-clock helpers and the RRULE parser/expander (DAILY, WEEKLY, MONTHLY; INTERVAL, COUNT, UNTIL, WKST, ordinal BYDAY, negative BYMONTHDAY). 21 tests pass, including the RFC 5545 WKST example.
- Added a placeholder landing page and the Pages workflow; the real UI arrives on day 5.
- Learned: always emitting DTSTART first (per RFC) simplifies the expander versus filtering inside the loop.
- Next: the Intl-based time-zone layer with DST gap/overlap handling.

## 2026-12-08 (day 2)

- Added `src/zone.ts`: `toLocal`, `toInstant`, `offsetAt`, `isValidZone`, `formatOffset`, built only on `Intl.DateTimeFormat` (`hourCycle: h23` to avoid "24:00").
- `toInstant` brackets the transition by probing offsets 24h either side, keeps candidates that round-trip, picks the earliest (overlap), or falls back to the pre-transition offset (gap, shifts forward).
- 15 tests: known transitions in New_York, London, Lord_Howe (30-min DST), Kolkata; a 2-year 15-minute round-trip sweep asserting exactly the expected number of gap-affected times per zone; monotonicity.
- Learned: Lord_Howe's 30-minute shift is the case that breaks "assume 1h" shortcuts; the offset-probing approach handles it without special cases.
- Next: day 3, availability rules + slot generator using the zone layer (buffers, notice, horizon, property test).

## 2026-12-09 (day 3)

- Added `src/intervals.ts` (merge, subtract sweep, clip, overlaps) and `src/slots.ts` (`generateSlots`, `freeWindows`, `groupByDay`).
- Availability = RRULE windows in host wall clock -> instants per occurrence; exceptions are RRULE windows subtracted; bookings widened by buffers and subtracted; min notice and horizon clip the search range.
- Tests: DST-day windows (23h spring, 25h fall), exceptions/buffers, notice without grid shift, guest-zone grouping, and a seeded 1000-case property test (4 zones, random bookings/buffers) asserting no slot or its buffers overlap a booking, plus ordering and uniqueness.
- Learned: anchoring the slot grid to the window start (filtering by notice instead of clipping) avoids odd slot times like 10:07.
- Next: day 4, conflict detection and booking store (double-booking rejection, reschedule/cancel, localStorage behind an interface).

## 2026-12-10 (day 4)

- Added `src/conflicts.ts`: `findOverlaps` (sweep, all overlapping pairs) and `DisjointSet` (sorted disjoint intervals, binary-search conflict lookup).
- Added `src/store.ts`: `BookingStore` with add / reschedule / cancel, `BookingConflictError`, buffer-aware conflict checks matching the slot generator, and persistence behind a `KeyValueStorage` interface (`MemoryStorage` included; `localStorage` fits as-is).
- Tests: brute-force comparison for `findOverlaps` (300 lists) and for the store (2000 random add/cancel/reschedule ops), buffers, failed reschedule leaving state intact, corrupt storage, and a DST-day case where store bookings feed `generateSlots` and no slot conflicts.
- Learned: since the store forbids overlaps, ordering by start equals ordering by end, which makes the lookup a plain binary search and avoids a full interval tree. Buffers are handled by widening the query the opposite way rather than the stored bookings.
- Next: day 5, Vite booking UI (month calendar, slot picker, zone selector, states, responsive, keyboard).

## 2026-12-11 (day 5)

- Added `src/calendar.ts` (month grids with configurable week start, day keys, WAI-ARIA-style grid keyboard navigation, zone-aware time/day formatting) and `src/demo-model.ts` (demo host config and `slotsByGuestDay`), with 10 new tests including a Sydney-vs-New-York day-shift case.
- Replaced the placeholder build with Vite (`web/index.html`, `main.ts`, `style.css`): month calendar, slot picker in the guest zone with a zone selector, booking form, cancel list persisted via `localStorage` (falls back to memory with a notice), skeleton loading state, empty states, conflict/error banner, responsive grid, light/dark via `prefers-color-scheme`.
- Learned: a day that is empty in the guest zone is not the same as one empty in the host zone (Sydney's Sunday is New York's Saturday), so slots must be grouped after conversion. Disabled buttons drop out of the tab order, so empty days use `aria-disabled`.
- Caveat: no browser was available here, so the UI is verified by typecheck, lint, unit tests and a successful `vite build`, not by eye; 375px layout and keyboard flow still need the Playwright run planned for day 7. `vite` was added to devDependencies at the already-locked 5.4.21 (lockfile root entry edited by hand because the registry was unreachable).
- Next: day 6, host availability editor (RRULE builder), bookings list, ICS export, embeddable widget.

## 2026-12-12 (day 6, part 1)

- Added `src/ics.ts` (RFC 5545 export: UTC times, text escaping, 75-octet folding that never splits a code point), `src/availability-builder.ts` (weekly-hours form model -> RRULE `AvailabilityRule`, validation, inverse, description) and `src/host-config.ts` (validated persistence with default fallback).
- New host page (`web/host.html`, `host.ts`): weekday/time editor, bookings list, .ics download. The booking page now reads the saved hours (`slotsByGuestDay` takes an optional hours argument). Vite builds two pages via `web/vite.config.ts`.
- 12 new tests (81 total), incl. a DST check that a built rule keeps 09:00 local across spring-forward, and that saved hours change the offered slots.
- Learned: a shell heredoc round trip silently turned `"\\;"` into `"\;"` in the ICS escaper; lint caught it. The vite rollup input paths resolve from the cwd, not the root.
- Caveat: host page is verified by typecheck, lint, tests and `vite build` only, not in a browser. The editor only models one weekly window; exceptions are not exposed in the UI yet.
- Next: the `<script>` embeddable widget plus a demo page (the remaining day 6 item), then day 7 hardening.

## 2026-12-13 (day 6, part 2)

- Added the embeddable widget: `src/widget-config.ts` (parses/validates `data-*` attributes into a `WidgetConfig`, builds `SlotOptions`; throws `WidgetConfigError` on bad zone, weekdays, times or numeric ranges), `web/widget.ts` (shadow-DOM day/slot picker + name form, bookings kept in a `BookingStore`, `slotwise:booked` CustomEvent), `web/vite.widget.config.ts` (IIFE build to `dist/slotwise-widget.js`, 17 kB / 6.8 kB gzip) and the demo page `web/embed.html` (a London-hours widget mounted into a target div, with a host-page event listener).
- `npm run build` now runs the site build, then the widget build without emptying `dist/`.
- 12 new tests (93 total) for config parsing/validation and for slots honouring the configured host zone and buffers.
- Learned: Vite warns that a classic `<script src>` in an HTML entry can't be bundled and leaves it untouched, which is what we want for the embed demo.
- Caveat: as on earlier days, no browser was available, so the widget DOM is verified by typecheck, lint, build and the config tests, not by eye. Playwright on day 7 should cover it.
- Day 6 is complete. Next: day 7 hardening: benchmark with a 50 ms budget for one year of slots, Playwright e2e (including the widget and 375px layout), screenshots in README.
