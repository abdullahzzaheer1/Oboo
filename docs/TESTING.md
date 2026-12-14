# Testing

```bash
npm test            # all workspaces
npm run check       # typecheck + tests + production builds (what CI runs)
npm run test:watch -w @oboo/api
```

API tests start a real Fastify app against a **fresh in-memory PostgreSQL (PGlite)** for each test file. They run all migrations, including the RLS policies and triggers, so they exercise the same SQL as production. No Docker or external database is needed.

## What is covered

| Suite                                 | Scope                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/test/shared.test.ts` | Money rounding (cents, per-line tax), permission wildcards, module dependency resolution and install order, the currency of every country                                                                                                                                                                                                                                                                                  |
| `apps/api/test/auth.test.ts`          | Signup provisioning, duplicate emails (case-insensitive), weak passwords, login and logout, CSRF requirement, Bearer tokens, password hash never returned                                                                                                                                                                                                                                                                  |
| `apps/api/test/tenancy.test.ts`       | Tenant isolation: lists, cross-tenant reads and writes (404), cross-tenant references in documents, RLS without a `WHERE` clause, cross-tenant inserts, composite foreign keys, no access to sessions or password hashes, append-only audit log, the plan can't be changed by the tenant, **every tenant table has RLS**                                                                                                   |
| `apps/api/test/rbac.test.ts`          | Viewer read-only; user can sell but not post accounting or manage users; owner role protections; multi-company membership and switching                                                                                                                                                                                                                                                                                    |
| `apps/api/test/modules.test.ts`       | Wizard order is preserved; dependencies installed; routes blocked for apps that aren't installed; idempotent install hooks; uninstall rules; data kept on reinstall; planned apps; launcher order (personal and company)                                                                                                                                                                                                   |
| `apps/api/test/crm.test.ts`           | Lead creation and position; drag and drop reorder and cross-column moves; won stage and lost leads; lead → quotation (creating the customer); validation                                                                                                                                                                                                                                                                   |
| `apps/api/test/flows.test.ts`         | **Lead to cash and procure to pay, end to end:** exact pricing, delivery creation (goods only), stock moves, invoice posting with balanced entries, partial and final payments with overpayment refused, oversell refused with balances untouched, purchase → receipt → bill → payable, product list on-hand, database rejects unbalanced posted entries and edits to posted entries even when the application is bypassed |
| `apps/api/test/dashboard.test.ts`     | The home screen: what counts as low stock (the level, goods promised to customers, stock that ran out), the day a sale belongs to in the company's time zone, what is late, totals in one currency, and that nobody sees figures or activity from an app they can't read or from another company                                                                                                                           |

At this point: shared 10 tests, API 59 tests. The [CHANGELOG](../CHANGELOG.md) records the latest observed run.

## Not covered yet

These are on the roadmap:

- **Web UI tests.** Planned: component tests with Vitest and Testing Library for forms and the lines editor, and Playwright end-to-end tests for the wizard, the kanban drag and drop and lead to cash in a real browser. The UI is currently verified by hand.
- **Concurrency stress tests.** Parallel validation of deliveries for the same product, to prove the row locks under load.
- **Tests against server PostgreSQL in CI.** The CI Docker job runs a smoke test against PostgreSQL 17. The full suite runs on PGlite.
- **Load tests:** k6 scenarios for list endpoints and order confirmation at the phase 10 targets.
- **Migration tests on representative data.** Snapshot a seeded database and apply new migrations to it before release.

## Writing tests

- Test through the HTTP API (`api.get`, `api.post` from `test/helpers.ts`) unless you're testing a pure function.
- For every new module, add at least one workflow test, one permission test (viewer can't write) and one isolation test (the other tenant gets 404).
- Assert exact money strings (`'60.50'`). Never compare floats.
- Never mark a phase done without its exit criteria tested (see [ROADMAP.md](ROADMAP.md)).
