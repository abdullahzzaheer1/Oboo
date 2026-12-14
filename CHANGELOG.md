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

### Changed

- **New logo:** four rounded orange pieces with the Oboo lettering, in the app header, the sign-in and setup pages, and the favicon.
- **New look:** orange and white replace the cyan theme, in the buttons, links, tabs and the sign-in page.
- **App icons:** each of the 13 apps has its own colourful icon, used on the home screen, the app switcher, the setup wizard and Settings.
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
