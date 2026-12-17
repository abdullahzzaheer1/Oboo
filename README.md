# Oboo

**Oboo** is a modular, multi-tenant business management platform: one workspace where a company runs its CRM, sales, inventory, purchasing, accounting its own website, its team, projects, helpdesk, a workshop and a shop counter. A non-technical owner picks the apps their business needs while signing up, and the workspace opens with them.

> Status: **v0.1, MVP (roadmap phases 0–4).** Contacts, Products, CRM, Sales, Inventory, Purchase, Accounting and Website work end to end and are covered by automated tests. Employees, Projects, Helpdesk, Manufacturing and Point of Sale work in a first, simple version. Read [Known limitations](#known-limitations) before using it with real data.

Oboo is an original, clean-room implementation inspired by the workflows of ERP suites such as Odoo. It contains no Odoo code and is not affiliated with or endorsed by Odoo S.A.

## Screenshots

The screenshots show a made-up clothing maker, "Noor Garments". All people and companies in them are invented.

|                                                           |                                                                         |
| --------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Homepage](docs/screenshots/landing.jpg)                 | ![Sign-up: build your business app by app](docs/screenshots/signup.jpg) |
| **Homepage** with animated films of each app              | **Sign-up**: pick an industry and tap apps into the building            |
| ![Home](docs/screenshots/home.jpg)                        | ![CRM board](docs/screenshots/crm.jpg)                                  |
| **Home**: apps, sales, unpaid invoices, low stock         | **CRM**: deals on a board with the company's own fields                 |
| ![Sales order](docs/screenshots/sales-order.jpg)          | ![Inventory](docs/screenshots/inventory.jpg)                            |
| **Sales order**: every document shows its steps as a road | **Inventory**: on the shelf, promised and on the way                    |
| ![Manufacturing](docs/screenshots/manufacturing.jpg)      | ![Point of Sale](docs/screenshots/pos-cart.jpg)                         |
| **Manufacturing**: recipes turn parts into products       | **Point of Sale**: a touch counter, cash or card                        |
| ![Accounting](docs/screenshots/accounting.jpg)            | ![Company website](docs/screenshots/public-site.jpg)                    |
| **Accounting**: invoices, bills, journal entries          | **Website**: built from blocks, contact form fills the CRM              |

## Tech stack

| Layer                      | Technology                                                                   |
| -------------------------- | ---------------------------------------------------------------------------- |
| Front-end (`apps/web`)     | React 19, React Router 7, TanStack Query, Tailwind CSS 4, Vite 8, TypeScript |
| Back-end (`apps/api`)      | Node.js, Fastify 5, zod 4, Drizzle ORM, PDFKit, Nodemailer                   |
| Database                   | PostgreSQL 15+ with row-level security (embedded PGlite in development)      |
| Shared (`packages/shared`) | zod schemas, module catalog, permissions, money helpers                      |
| Testing                    | Vitest (unit and workflow tests on a real in-memory PostgreSQL), Playwright  |
| Deployment                 | Docker, nginx, GitHub Actions CI                                             |
| Optional                   | ElevenLabs voice agents ("Talk to Oboo", "Ask Oboo")                         |

## Highlights

- **Sign up by building your shop.** Choose an industry preset (retail, manufacturing, distribution, services, hospitality, custom), then tap or drag apps into a drawn building. Required apps are added automatically, and an app can't be removed while another app depends on it. One short form later the workspace is open.
- **Home screen.** Sales by day and month, unpaid invoices, products running low and recent activity, limited to what each role may see.
- **Personal launcher.** Each user can rearrange the apps on their home screen. Admins set the company default order in Settings.
- **Lead to cash:** CRM board (drag cards between stages, also by touch and keyboard) → quotation → sales order → delivery → invoice → payment. Every document shows its steps as a road, and one button for the next step.
- **Quotations and invoices as PDF, sent by email.** Line discounts and price lists (a percentage off, fixed prices from a quantity) for chosen customers.
- **A CRM that fits the business:** the owner picks a ready CRM (shop, factory, wholesale, services, real estate, restaurant or a general one) and drags stages, deal fields, tags, sources and lost reasons until it fits. CRM reports, and deals closing this week on Home.
- **Notes and follow-ups on every record.** Calls, emails, meetings and to-dos with a day and a person. "Follow-ups" in the top bar shows what is due today and what is late.
- **Procure to pay:** RFQ → purchase order → receipt → vendor bill → payment.
- **Your own website, by dragging blocks.** A banner, text, "why us" points, live products, pictures, customer words and a contact form, in four colour themes, at computer or phone width. Visitors open it at `/site/<company>`, and a message from its contact form becomes a CRM deal.
- **Team, projects and helpdesk.** An employee list by department, project boards with To do, Doing and Done, and numbered helpdesk tickets with urgent ones first.
- **Make and sell.** Recipes of parts that turn into products in one step, and a touch-friendly shop counter that takes cash or card and takes the goods out of stock.
- **Two AI voice agents (optional, run by ElevenLabs).** "Talk to Oboo" on the homepage answers visitors by voice or text and takes them to sign-up. "Ask Oboo" in the top bar answers questions about the company, such as today's sales or what is running low, in English or Roman Urdu, from figures the person's role may read. Set their ids in `apps/web/.env.local` (see `apps/web/.env.example`).
- **Safe sign-in.** People are invited by email and choose their own password. Forgotten passwords are reset by an emailed link. 2-step sign-in with an authenticator app and backup codes, which the owner can make a must for everyone.
- **A sample shop to try everything.** One button fills a made-up pottery shop with a year of customers, deals, orders, stock and invoices, in the company's own currency and apps. The real company stays empty, and the sample can be removed at any time.
- **Real double-entry accounting.** A starter chart of accounts and journals. The database itself rejects unbalanced, edited or deleted posted entries.
- **Inventory ledger.** Stock moves and quants, protection against negative stock, physical-count adjustments, and incoming/outgoing forecasts.
- **Multi-tenant by design.** Every business row carries `tenant_id`, and tenant data is isolated twice:
  - same-tenant composite foreign keys;
  - PostgreSQL row-level security on every tenant table.
- **Roles and permissions:** owner, admin, manager, user and viewer, enforced on the server. The UI also hides actions a user can't take.
- **White and orange design system.** Accessible components, keyboard support for drag and drop, and an original icon for each of the 13 apps.

## Quick start (development)

Requirements: Node.js 20.19+ (22 or 24 LTS recommended). No database server is needed: development uses embedded PostgreSQL ([PGlite](https://pglite.dev)) stored in `apps/api/.data`.

```bash
npm install
npm run dev          # API on :3000, web on :5173 (Vite proxies /api)
```

Open http://localhost:5173, press **Sign up**, choose your apps and create a company.

To create a demo company with sample data, run the command below. It prints a one-time login for the demo owner, and it refuses to run when `NODE_ENV=production`.

```bash
npm run db:seed
```

Configuration lives in environment variables. See [`.env.example`](.env.example), and copy it to `apps/api/.env` to override values.

## Scripts

| Command               | What it does                                                                    |
| --------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`         | API (tsx watch) and web (Vite) together                                         |
| `npm run check`       | Typecheck, all tests and production builds, the same checks as CI               |
| `npm test`            | Unit tests (shared, video) and API integration tests on an in-memory PostgreSQL |
| `npm run build`       | Bundles the API (`apps/api/dist`) and builds the web app (`apps/web/dist`)      |
| `npm run db:generate` | Generates a SQL migration from schema changes (drizzle-kit)                     |
| `npm run db:migrate`  | Applies migrations to `DATABASE_URL`                                            |
| `npm run video`       | Renders the 30-second promo video. See [apps/video](apps/video/README.md)       |
| `npm run video:voice` | Makes the video's voice with ElevenLabs (needs a key in `apps/video/.env`)      |
| `npm run format`      | Prettier                                                                        |

## Repository layout

```
apps/
  api/            Fastify + Drizzle ORM modular monolith
    src/core/     auth, tenancy (RLS), module registry, events, settings, users
    src/modules/  contacts, products, crm, sales, purchase, inventory, accounting, bridges
    src/db/       schema (one file per domain) and SQL migrations
    test/         API integration and workflow tests
  web/            React 19 + Vite + Tailwind CSS 4 single-page app
  video/          the promo video, made from code with Remotion (not part of the app)
packages/
  shared/         module catalog, dependency resolution, zod schemas, permissions, money helpers
docs/             architecture, database, modules, API, deployment, security, testing, roadmap
```

## Documentation

- [Roadmap](docs/ROADMAP.md): phases 0–10, exit criteria, what's next
- [Architecture](docs/ARCHITECTURE.md) and [decision records](docs/adr)
- [Database design](docs/DATABASE.md): ERD, data dictionary, tenancy and RLS
- [Module system](docs/MODULES.md): how apps, dependencies and bridges work, and how to add one
- [API reference](docs/API.md)
- [Deployment](docs/DEPLOYMENT.md): Docker Compose, managed platforms, backups, upgrades
- [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md)
- [Commercialization notes](docs/COMMERCIALIZATION.md): licensing, trademark, SaaS plan
- [Contributing and Git workflow](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## Known limitations

These are tracked in the roadmap. In summary:

- Not legally compliant accounting software yet:
  - no localization (tax reports, fiscal positions, e-invoicing);
  - no credit notes, multi-currency or bank reconciliation.
- Amounts have two decimals, so currencies that use three (such as the Kuwaiti dinar) are rounded to two.
- Purchase orders can't be edited after they are saved. Cancel the draft and create a new one.
- Emails (password resets, invitations, quotations and invoices) go through an SMTP service set in `SMTP_URL`. Without it, development keeps them in a test Mailbox at `/mailbox`. They are sent while you wait, as there's no background job queue yet.
- The PDFs use the built-in PDF font, which knows Western European letters only: names in other scripts, such as Urdu or Arabic, print as "?". Purchase orders have no PDF yet.
- There's no file storage yet. Website pictures are links to pictures on the web, not uploads.
- Employees, Projects, Helpdesk, Manufacturing and Point of Sale are first versions: no time off, timesheets, SLA timers, email-to-ticket, work centers, cash sessions or receipts yet. The website has no online shop checkout yet.
- A single warehouse is seeded. Multi-warehouse routes, lots and serials are planned.
- The name "Oboo" hasn't been trademark-cleared. See [Commercialization](docs/COMMERCIALIZATION.md).

## License

[MIT](LICENSE). The fonts in the web app (Barlow, Kalam) are under the SIL Open Font License 1.1. See [Commercialization](docs/COMMERCIALIZATION.md) for the trademark notes on the name.
