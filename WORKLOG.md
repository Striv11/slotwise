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
