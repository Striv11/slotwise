# Work log

Newest entries at the bottom. Each entry records what actually changed, what was learned, and what comes next.

## 2026-12-07 (day 1)

- Picked "Booking & scheduling SaaS" from the backlog (new domain; commercial-grade section). Scoped to a 7-day v1.
- Scaffolded TypeScript + Vitest + ESLint + Prettier; `check.sh` runs format check, lint, typecheck and tests.
- Implemented `Local` wall-clock helpers and the RRULE parser/expander (DAILY, WEEKLY, MONTHLY; INTERVAL, COUNT, UNTIL, WKST, ordinal BYDAY, negative BYMONTHDAY). 21 tests pass, including the RFC 5545 WKST example.
- Added a placeholder landing page and the Pages workflow; the real UI arrives on day 5.
- Learned: always emitting DTSTART first (per RFC) simplifies the expander versus filtering inside the loop.
- Next: the Intl-based time-zone layer with DST gap/overlap handling.
