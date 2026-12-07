# Plan

Seven-day arc. Every milestone has acceptance criteria that can be checked by a test or a command.

| Day | Milestone                          | Acceptance criteria                                                                                                                                                                                                                            | Status |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Scaffold + RRULE engine            | `bash check.sh` passes; RRULE parse/format round-trips; DAILY/WEEKLY/MONTHLY expansion with INTERVAL, COUNT, UNTIL, WKST, ordinal BYDAY, negative BYMONTHDAY matches RFC 5545 examples; impossible rules terminate                             | [x]    |
| 2   | Time-zone layer                    | `toInstant(local, zone)` and `toLocal(instant, zone)` via Intl; DST gap times shift forward, overlap times pick the earlier offset; tests for America/New_York, Europe/London, Australia/Lord_Howe, Asia/Kolkata around transitions in 2026-27 | [ ]    |
| 3   | Availability + slot generator      | Weekly working hours with RRULE exceptions → free slots in host zone, exact in guest zone; slot length, step, buffers, min notice, max horizon; no slot overlaps a booking (property test, 1000 random cases)                                  | [ ]    |
| 4   | Conflict detection + booking store | Interval tree/sweep finds all overlaps in O(n log n); double-booking attempt rejected; reschedule and cancel; localStorage persistence behind an interface; tests incl. DST-day bookings                                                       | [ ]    |
| 5   | Booking UI                         | Vite build; month calendar + slot picker in guest zone with zone selector; empty state, loading and error states; responsive at 375px; light/dark; keyboard navigation                                                                         | [ ]    |
| 6   | Host view + embeddable widget      | Host availability editor (RRULE builder), bookings list, ICS export; `<script>` embed widget on a demo page                                                                                                                                    | [ ]    |
| 7   | Hardening                          | Playwright e2e for core flows; benchmark with budget (1 year of slots < 50 ms); screenshots in README; Pages live; final docs                                                                                                                  | [ ]    |

## Stretch

- YEARLY and BYSETPOS rules
- Round-robin team scheduling
- Shareable booking links encoded in the URL hash
