# Oboo roadmap

Phases follow business dependencies: foundation, then the commercial flow, then operations, then finance. Each phase has exit criteria, and it's only marked done once those criteria have automated tests or a written acceptance check. Effort estimates assume a team of 2–3 developers and are only rough guides.

| Phase | Theme                           | Status                          |
| ----- | ------------------------------- | ------------------------------- |
| 0     | Discovery and foundation        | Done                            |
| 1     | Platform core                   | Done                            |
| 2     | CRM and Sales                   | Done (MVP)                      |
| 3     | Inventory and Purchase          | Done (MVP)                      |
| 4     | Invoicing and accounting        | Done (MVP)                      |
| 5     | HR, Projects, Helpdesk          | Next                            |
| 6     | Manufacturing                   | Planned                         |
| 7     | Point of Sale and Website       | Planned                         |
| 8     | Customization platform          | Planned                         |
| 9     | Commercial SaaS                 | Planned                         |
| 10    | Production hardening and launch | Planned; parts run continuously |

---

## Phase 0: Discovery and foundation (done)

- Product brief: a multi-industry ERP for small and mid-size businesses, configured by the owner without consultants.
- Decisions recorded as [ADRs](adr):
  - TypeScript monorepo;
  - modular monolith;
  - PostgreSQL with shared schema and RLS;
  - module catalog;
  - money in integer minor units.
- Monorepo, formatting, CI and Docker baseline.

## Phase 1: Platform core (done)

- Signup, login, logout, session cookies, CSRF defence and rate-limited auth.
- Tenants (companies), memberships and switching between companies; one identity can belong to many companies.
- Roles and wildcard permissions. Server-side guards on every route.
- Module catalog, dependency resolution, install and uninstall. The setup wizard with drag and drop.
- Contacts and products. Audit log. Dashboard. Settings for apps, users, company and activity.

**Exit criteria:**

- Isolation tests prove a tenant can't read or write another tenant's data, through the API or with raw SQL under RLS.
- Permission tests for each role.

## Phase 2: CRM and Sales (done, MVP)

- Pipeline stages and a kanban with drag and drop. Won/lost with a reason. Weighted pipeline.
- Quotation → sales order. Exact per-line tax. Turning a lead into a quotation also creates the customer.

**Exit criteria:** lead → quotation → confirmed order is tested end to end.

**Remaining:**

- activities and reminders;
- duplicate detection;
- an online quote-signature portal.

**Done in change 8:** line discounts, price lists (a percentage and fixed prices from a quantity), PDF quotations and invoices, and sending them by email with the PDF attached.

## Phase 3: Inventory and Purchase (done, MVP)

- Warehouse, locations, receipts, deliveries, adjustments, a move ledger and quants. Row locks against oversell. Negative-stock policy.
- RFQ → purchase order → receipt. Vendor bills.

**Exit criteria:**

- stock is traceable to moves;
- a delivery can't push stock below zero (tested). Row locks guard concurrent validations; a parallel stress test is still to be written;
- the purchase → receipt → stock flow is tested.

**Remaining:**

- partial deliveries and backorders;
- returns;
- reordering rules;
- multi-warehouse;
- lots and serials;
- valuation (FIFO or average).

## Phase 4: Invoicing and accounting (done, MVP)

- Chart of accounts, journals, customer invoices and vendor bills with draft → posted, and payments.
- The database enforces balanced and immutable posted entries. Trial balance.

**Exit criteria:** every posted transaction balances, and posted records can't be altered, even with raw SQL.

**Remaining:**

- credit notes;
- payment terms;
- bank statement import and reconciliation;
- multi-currency;
- P&L and balance sheet;
- fiscal year closing;
- localization packages (taxes and statutory reports per country).

These need a review by an accountant for each target country before Oboo is sold as accounting software there.

## Phase 5: HR, Projects, Helpdesk (first versions shipped)

Shipped: an employee list with departments; projects with a To do / Doing / Done board, people and days on tasks; helpdesk tickets with numbers, priorities and a person who handles them. Still to do in this phase:

- **HR:** contracts (metadata only), time off with approvals, attendance. Payroll is deliberately out of scope until local legal requirements are researched.
- **Projects:**
  - drag and drop on the task board (reusing the CRM board component), timesheets;
  - billing a sales order by milestones or time.
- **Helpdesk:**
  - teams, SLA timers;
  - email-to-ticket (needs the mail infrastructure from phase 8);
  - a customer portal.

**Exit criteria:** a project → timesheet → invoice flow is tested. Every new table follows the tenancy checklist in [DATABASE.md](DATABASE.md).

## Phase 6: Manufacturing (first version shipped)

Shipped: recipes (bills of materials), manufacturing orders, parts on hand checked before making, and parts used and finished goods made as moves in the existing stock ledger. Still to do:

- Work centers and operations. Scrap. Production costing feeds valuation (depends on phase 3 valuation).

**Exit criteria:** a production order consumes the correct components and creates traceable finished stock.

## Phase 7: Point of Sale and Website

Estimate: 8–12 weeks.

- **POS:** ~~a touch UI that sells at product prices with tax, takes cash or card and takes the goods out of stock at once~~ (first version, December 2026); still to come:
  - working offline;
  - sessions, cash control, receipts, returns;
  - stock and accounting postings at session close.
- **Website:** ~~a drag-and-drop page builder, pages, themes, products shown live, a contact form that fills the CRM~~ (built early, in December 2026); still to come: an online catalog with product pages and photos, and an eCommerce checkout with a payment provider.

**Exit criteria:** a POS session → orders → payments → stock moves → balanced entries at close is reconciled.

## Phase 8: Customization platform

This is the main differentiator for multiple industries.

- Custom fields on any model, stored in typed `jsonb` with zod validation generated per tenant.
- A drag-and-drop form and list view builder.
- Automation rules: "when an X happens and a condition holds, do Y". These build on the existing domain event bus, moved to a durable outbox and job queue.
- Import/export (CSV, XLSX). A webhooks and REST API with per-tenant API keys.
- Infrastructure: object storage for attachments, transactional email, background jobs.

## Phase 9: Commercial SaaS

- Plans, limits and feature flags per module. Subscription billing through a payment provider. Trials. Dunning.
- Self-serve onboarding emails. In-app help. Status page.
- i18n (translated UI and number/date formats) and right-to-left support.
- Data export and account deletion (GDPR), a data processing agreement and a sub-processor list.

## Phase 10: Production hardening and launch

This phase runs continuously. A checklist must be complete before any paying customer is onboarded:

- External penetration test. Dependency and container scanning in CI.
- Load test against agreed targets, e.g. 200 tenants, p95 under 300 ms for list endpoints.
- Restore drills: restore last night's backup into staging and run a smoke test, at least monthly.
- Monitoring:
  - structured logs with a tenant id;
  - metrics;
  - error tracking;
  - uptime alerts.
- A runbook for incidents, rollbacks and migrations ([DEPLOYMENT.md](DEPLOYMENT.md)).
- Admin and end-user guides.
