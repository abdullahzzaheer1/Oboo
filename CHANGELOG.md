# Changelog

All notable changes to Oboo are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [SemVer](https://semver.org).

## [Unreleased]

### Added

- **Public homepage:** visitors who are not signed in see a homepage at `/` instead of the sign-in page.
  - Animated drawings show one sale going from enquiry to payment, and what CRM, Inventory, Accounting and the setup do.
  - "Imagine without Oboo" swaps the app icons for the paper tools they replace. "View all apps" lists all 13 and says which are still coming.
  - The logo forms as you scroll, and the one at the end of the page keeps moving.
  - Two rows of drawn shopkeepers pass by at the end of the page, and the headline names the one in the middle. They are made up, and the page says so.
  - The footer lists every app, the kinds of business and the ways to start. It has no link that leads nowhere.
  - Each film has a pause button. For people who ask their device for less motion, nothing moves until they press play.

- **Sign-up as a story:** choosing apps, a short form, and then your shop opens.
  - Every app you choose moves into a drawn building with its own window and person. Apps that aren't built yet get a window with the blind half down.
  - The company name appears on the shop sign while you type. After the form, the sign is painted and the apps move in one by one. The scene can be skipped.
  - The kind of business picked on the homepage is already chosen. A refresh or the Back button doesn't lose anything.
  - The currency follows the country. All 243 countries and territories are listed, not only 16 currencies.
  - The sign-in page shows the same street in the evening.

- **A home screen that tells you how the business is doing:**
  - The greeting has a street of shops whose sky follows the time of day. One sentence says what needs attention, such as late invoices.
  - Every app tile shows its own figure, such as "3 open deals". In a new company it says what to do first.
  - A sales chart for 30 days or 12 months, also as a table and with the arrow keys.
  - Unpaid invoices, with the late ones first.
  - Products that are running low, and what is on the way.
  - People see only the figures and activity of the apps their role can read.
- **Low stock level** on products. Existing products have none, and warn only when they run out.

### Changed

- `GET /dashboard` returns `apps`, `sales`, `unpaid`, `lowStock` and `recent` instead of `kpis`.
- The time zone in Settings → Company is a list, because it now decides which day a sale belongs to.
- **One page instead of a four-step wizard:** it replaces the old sign-up form and setup wizard. The time zone comes from the device, and the fiscal year starts in January. Both can be changed in Settings → Company.
- A lost connection now says so, instead of "Failed to fetch".
- **New logo:** four rounded orange pieces with the Oboo lettering, in the app header, the sign-up and sign-in pages, and the favicon.
- **New look:** orange and white replace the cyan theme, in the buttons, links and tabs.
- **App icons:** each of the 13 apps has its own colourful icon, used on the home screen, the app switcher, the sign-up page and Settings.
- **Status colours:** "Sent", "Ready" and "Open" are blue and warnings are yellow, so they don't look like the orange brand colour. Success messages are teal.

### Fixed

- Settings → Apps no longer runs off the right edge at phone size.

## [0.1.0] - 2026-12-13

First MVP, covering roadmap phases 0–4.

### Added

- **Platform**
  - Signup creates a company with an owner. Login and logout. Switching between companies.
  - Session cookies with CSRF protection and Bearer tokens.
  - Rate-limited authentication.
  - Roles (owner, admin, manager, user, viewer) with wildcard permissions.
- **Multi-tenancy**
  - Shared schema with `tenant_id`.
  - PostgreSQL row-level security through the `oboo_app` role.
  - Same-tenant composite foreign keys.
- **Module system**
  - A catalog of 13 apps: 7 available, 6 planned with a roadmap page.
  - Dependency resolution, idempotent install hooks, uninstall that keeps data.
  - Bridges between apps.
- **Setup wizard**
  - Industry presets.
  - A drag-and-drop workspace builder (pointer and keyboard), with automatic dependencies.
  - Company details step.
- **Home**
  - KPIs and recent activity.
  - A personal launcher order by drag and drop. The company default order is set in Settings.
- **Contacts and Products,** with search, archiving and the on-hand quantity.
- **CRM:** a kanban with drag-and-drop stages, won/lost with a reason, weighted pipeline, lead → quotation.
- **Sales:** quotations with exact per-line tax, sending, confirmation, cancellation, invoicing.
- **Purchase:** RFQs, confirmation, receipts, vendor bills.
- **Inventory**
  - Warehouse and locations, receipts, deliveries and adjustments.
  - A move ledger with quants.
  - Negative-stock protection with row locks; history.
- **Accounting**
  - A starter chart of accounts and journals.
  - Invoices and bills with draft → posted, payments, journal entries, trial balance.
  - Balanced and immutable posted entries, enforced by the database.
- **Settings:** apps (install, remove, order), users and roles, company settings, activity log.
- **Delivery**
  - Docker images for the API and the web app (nginx).
  - Docker Compose with PostgreSQL 17.
  - GitHub Actions CI: format, typecheck, tests, build, audit, image build and a smoke test.
  - Dependabot.
- **Docs:** architecture, ADRs, database, modules, API, deployment, security, testing, roadmap, commercialization, contributing.

### Verified

Observed on 2026-12-13, Node 26, Windows:

- `npm run typecheck`: pass.
- Tests: shared 8/8, API 44/44.
- `npm run build`: pass.
- Not run locally: the Docker images and compose file, because Docker isn't installed on the development machine. CI covers them.
