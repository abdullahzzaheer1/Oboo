# Architecture

Oboo is a **modular monolith**: one deployable API process and one static web app, organised internally into modules with explicit dependencies. This keeps operations simple for a small team, while drawing the module boundaries that would allow modules to be extracted later if a real need appears. See [ADR 0002](adr/0002-modular-monolith.md).

```mermaid
flowchart LR
  subgraph Browser
    SPA[React SPA<br/>apps/web]
  end
  subgraph Edge
    NGINX[nginx / TLS proxy<br/>static files + /api proxy]
  end
  subgraph API[API process - apps/api]
    direction TB
    HOOKS[Hooks: CSRF check, session auth] --> CORE
    CORE[Core: auth, tenancy, modules,<br/>users, settings, audit, dashboard]
    MODS[Modules: contacts, products, crm,<br/>sales, purchase, inventory, accounting]
    BRIDGES[Bridges: sale_stock, purchase_stock,<br/>sale_account, purchase_account, sale_crm]
    BUS[(In-process event bus)]
    MODS -- emit --> BUS -- handlers --> BRIDGES
  end
  PG[(PostgreSQL<br/>RLS per tenant)]
  SPA --> NGINX --> API
  API --> PG
  SHARED[[packages/shared<br/>catalog, schemas, permissions, money]]
  SHARED -.-> SPA
  SHARED -.-> API
```

## Building blocks

| Layer       | Technology                                                              | Why                                                                                                                                                               |
| ----------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language    | TypeScript everywhere                                                   | One language, shared validation and types between client and server                                                                                               |
| API         | Fastify 5                                                               | Fast, schema-friendly, mature plugin model (cookies, helmet, rate limit)                                                                                          |
| Data access | Drizzle ORM and SQL migrations                                          | Typed queries that stay close to SQL, so constraints, triggers and RLS live in the database                                                                       |
| Database    | PostgreSQL 15+ (production); PGlite (dev/tests)                         | Transactions, row-level security, `numeric`, constraint triggers. PGlite is real Postgres compiled to WebAssembly, so tests run on the same engine without Docker |
| Validation  | zod 4 (in `packages/shared`)                                            | One schema validates the request on the server and the form in the browser                                                                                        |
| Web         | React 19, Vite, Tailwind CSS 4, TanStack Query, dnd-kit, React Router 7 | Productive, accessible drag and drop (pointer and keyboard), cache-aware data fetching                                                                            |

## Request lifecycle

1. **CSRF check.** Mutating `/api/*` requests that rely on the cookie must send the `x-oboo-csrf` header. A cross-site form can't set that header. Bearer-token clients are exempt.
2. **Authenticate.** The session token is read from the `oboo_sid` httpOnly cookie or an `Authorization: Bearer` header. Only its SHA-256 hash is stored and looked up. The result is `req.auth`: user, active tenant, permissions and installed modules.
3. **Route guards** (in this order):
   - `requireAuth`;
   - `requireTenant`;
   - `requireModules`: the module must be installed for this tenant;
   - `requirePermission('sales.write')`, for example.
4. **Tenant transaction.** `inTenant(req, fn)` opens a transaction that:
   - runs `SET LOCAL ROLE oboo_app`;
   - sets `app.tenant_id` and `app.user_id`;
   - passes `(tx, ctx)` to the handler.

   Row-level security applies to every statement in that transaction. Handlers also filter by `ctx.tenantId` explicitly, so isolation holds twice. See [ADR 0003](adr/0003-tenancy-shared-schema-rls.md).

5. **Errors.** A central handler maps:
   - zod errors to 400;
   - unique, foreign-key and check violations to 409/400;
   - RLS denials to 403.

   Each response carries a stable `{ error: { code, message, details } }` shape.

## Modules, bridges and events

- Every app is described once in [`packages/shared/src/modules/catalog.ts`](../packages/shared/src/modules/catalog.ts): its name, category, dependencies, status (available or planned) and roadmap phase. The wizard, the launcher and the server all read the same catalog.
- A **server module** (`apps/api/src/modules/<key>`) declares:
  - `requires`: the modules that must be installed for its routes to answer;
  - an optional `install` hook, which seeds data such as CRM stages, the warehouse and locations, or the chart of accounts and journals, idempotently;
  - its routes.
- **Bridges** hold the integration code between two apps, such as Sales and Inventory. A bridge activates only when all the modules it needs are installed. Modules stay ignorant of each other.
  - Example: when a sales order is confirmed, Sales emits `sale.confirmed`, and the `sale_stock` bridge creates the delivery.
- The **event bus** is in-process and synchronous. Handlers run _inside the publisher's transaction_, so either the order is confirmed and the delivery exists, or neither happens. Phase 8 adds a durable outbox for asynchronous consumers such as email and webhooks.

See [MODULES.md](MODULES.md) for how to add a module.

## Data integrity rules

Each rule lives where it can't be bypassed:

| Rule                                                 | Where it's enforced                                                                                      |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A tenant sees only its own rows                      | RLS policies plus explicit filters                                                                       |
| Documents only reference same-tenant records         | Composite foreign keys `(tenant_id, x_id) → x(tenant_id, id)`                                            |
| Posted journal entries balance                       | Deferred constraint trigger, checked at commit                                                           |
| Posted entries and lines never change                | `BEFORE UPDATE/DELETE` triggers                                                                          |
| Stock can't go negative (unless allowed)             | `SELECT ... FOR UPDATE` on quants inside the validation transaction                                      |
| Document numbers are unique and gapless per sequence | Atomic `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` on `sequences`                                   |
| Money is exact                                       | `numeric(14,2)` in the database; integer cents in JavaScript ([ADR 0005](adr/0005-money-as-integers.md)) |
| Audit log is append-only                             | `UPDATE`/`DELETE` revoked from the app role                                                              |

## Web app

- `SessionProvider` loads `/auth/me`: the user, the active company, permissions, installed modules and preferences. `can()` and `has()` drive what the UI shows. The server enforces the same rules.
- Each app's screens are a lazily loaded chunk, so a user downloads only the apps they open.
- Drag and drop uses dnd-kit with pointer and keyboard sensors:
  - the home launcher: personal order;
  - Settings: company default order;
  - the CRM board (also by touch, with a short hold).
- Design tokens live in [`apps/web/src/index.css`](../apps/web/src/index.css):
  - the orange brand scale (white text only on `brand-600` or darker);
  - neutral grays;
  - blue (`info`), teal, yellow (`warning`) and rose for status, so that no status looks like the brand colour.
- Each app has its own icon, drawn for Oboo in [`AppIcon.tsx`](../apps/web/src/components/AppIcon.tsx). The map is typed by module key, so a new module without an icon fails the typecheck.
- Sign-up, setup and sign-in are drawn pages in [`pages/start/`](../apps/web/src/pages/start/Start.tsx). They share the colours and brush strokes of the homepage (`landing/brush.css`).
  - `Start` serves two addresses. `/signup` is for guests: it creates the account (`POST /auth/signup`) and the workspace (`POST /setup`) in one go. `/setup` is for an account whose workspace isn't finished, and leaves out the account fields. If the second call fails, the first kind turns into the second, and nothing typed is lost.
  - Apps are buttons that add or remove. With a mouse they can also be dragged into the building. Space and Enter do the same from the keyboard.
  - The kind of business and the chosen apps stay in `sessionStorage` until the workspace opens. Form details never do.
  - The country is guessed from the time zone of the device, without asking any server. It sets the currency through `COUNTRY_CURRENCY` in `packages/shared`.
- The home screen is in [`pages/home/`](../apps/web/src/pages/home/Home.tsx), and one request (`GET /dashboard`) fills it. It asks again on every visit, because any app and any colleague can change its figures.
  - The API decides what a user may see, in [`core/dashboard.ts`](../apps/api/src/core/dashboard.ts). A card without data isn't drawn, and the card next to it takes the space.
  - The rule for "running low" is in one place, `lowStock` in the inventory service.
  - What each app icon does when it moves is in `components/icon-motion.css`. The sign-up page uses the same file.
- The screens of the apps share their parts in [`components/screens/`](../apps/web/src/components/screens/RecordPage.tsx), styled by `screens.css` in the same drawn look as the home screen.
  - Every app has a coloured band with its own drawing (`Band`, `scenes.tsx`) and one sentence about what needs attention.
  - A contact, product, deal, order, transfer or invoice opens on its own page (`RecordPage`), with its details on the left and its notes and follow-ups on the right. On a phone a bar at the top shows the next follow-up and leads down to them.
  - The steps of a document are a road (`Journey`): a van for a sale, a truck for a purchase, a scooter for a deal and a coin for an invoice, which stops part of the way when part is paid. Which steps are done comes from `packages/shared/src/steps.ts`, the same rules the API uses to count what is waiting.
  - Filters, search, sorting and the board or list choice live in the address (`useFilters`). The Back link and the browser's Back button return to the same list.
  - Lists become cards on a phone. Lines of orders and invoices too.
  - The CRM board keeps the place of cards that a filter hides, and computes the place the server expects in the whole column. On a phone a swipe scrolls the board and holding a card picks it up. The arrow keys move a picked-up card between stages and up and down.
  - "Follow-ups" in the top bar (`MyFollowUps`) lists what the signed-in person has to do, late first.
  - A role that may only read gets no buttons and no forms, and is sent back to the list from an address like `/sales/new`.
- Guests who open `/` see the public homepage in [`pages/landing/`](../apps/web/src/pages/landing/Landing.tsx). Signed-in users get their home screen at the same address, and don't download the homepage.
  - The app list and the starting sets come from `packages/shared`, so the homepage can't promise an app that the catalog marks as planned.
  - The drawings are plain SVG files in `landing/art/`. The scripts in `landing/motion/films.ts` and `belt.ts` move their parts by class name. There is no animation library and no video file.
  - Every film has a pause button and stops when it is off screen. With "reduce motion" on, films rest on one picture until the visitor presses play.
  - The people on the page are drawings, and the page says they are made up. Show real customers, numbers of users or quotes only when they are true and agreed to.
  - The footer (`Footer.tsx`) has only links that work. Contact, legal and social links are still to come.
  - The two fonts (Barlow and Kalam) are served with the app, because the Content-Security-Policy allows no other site.

## Scaling path

1. **Vertical first.** One API instance handles a lot. Add instances behind the proxy; the API is stateless, since sessions live in Postgres.
2. **Postgres:**
   - connection pooling (PgBouncer in transaction mode works with `SET LOCAL`);
   - read replicas for reports;
   - partitioning large ledgers (`stock_moves`, `journal_lines`, `audit_logs`) by tenant or month.
3. **Background work.** An outbox table plus a worker process from the same codebase, for email, webhooks, imports and reports.
4. **Big tenants.** The tenancy model allows moving one tenant to a dedicated database later (the same schema, routed by tenant), without changing module code.
