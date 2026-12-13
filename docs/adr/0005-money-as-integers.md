# ADR 0005: Exact money: numeric in the database, integer minor units in code

- Status: accepted
- Date: 2026-12-12

## Context

`0.1 + 0.2 !== 0.3` in JavaScript. Floating-point totals drift by a cent and break balanced-entry invariants.

## Decision

- The database stores money as `numeric(14,2)`, quantities as `numeric(14,3)` and percentages as `numeric(5,2)`. The driver returns them as strings.
- Arithmetic is done in integers: cents for money, thousandths for quantities. The helpers are `toCents`, `fromCents`, `lineSubtotalCents` and `taxCents` in `packages/shared/src/money.ts`.
- Tax is rounded per line, half away from zero. Document totals are sums of rounded lines.
- The browser uses the same helpers, so the totals on screen equal the totals saved.

## Consequences

- Exact, reproducible totals, and a balanced trial balance.
- Currencies with 0 or 3 decimals need per-currency precision when multi-currency arrives (phase 4 follow-up).
