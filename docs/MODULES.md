# Module system

Every Oboo app is a **module**. A company installs only the modules it needs, either while signing up or later in Settings → Apps.

## Catalog

The single source of truth is [`packages/shared/src/modules/catalog.ts`](../packages/shared/src/modules/catalog.ts).

| Module                            | Category   | Depends on         | Status    | Phase |
| --------------------------------- | ---------- | ------------------ | --------- | ----- |
| Contacts (core, always installed) | Foundation | none               | available | 1     |
| Products                          | Foundation | none               | available | 1     |
| CRM                               | Sales      | Contacts           | available | 2     |
| Sales                             | Sales      | Contacts, Products | available | 2     |
| Inventory                         | Operations | Products           | available | 3     |
| Purchase                          | Operations | Contacts, Products | available | 3     |
| Accounting                        | Finance    | Contacts           | available | 4     |
| HR                                | People     | none               | available | 5     |
| Projects                          | Services   | Contacts           | available | 5     |
| Helpdesk                          | Services   | Contacts           | available | 5     |
| Manufacturing                     | Operations | Inventory          | available | 6     |
| Point of Sale                     | Sales      | Sales, Inventory   | available | 7     |
| Website                           | Sales      | Contacts           | available | 7     |

Industry presets live in [`industries.ts`](../packages/shared/src/modules/industries.ts):

| Preset        | Apps                                                       |
| ------------- | ---------------------------------------------------------- |
| Retail        | POS, Sales, Inventory, Accounting, Website                 |
| Manufacturing | CRM, Sales, Purchase, Inventory, Manufacturing, Accounting |
| Distribution  | CRM, Sales, Purchase, Inventory, Accounting                |
| Services      | CRM, Sales, Projects, Helpdesk, Accounting, HR             |
| Hospitality   | POS, Inventory, Purchase, Accounting, HR                   |
| Custom        | Contacts only                                              |

When CRM is installed, the business type also picks a ready CRM from [`crm.ts`](../packages/shared/src/crm.ts): its stages, the fields of a deal, tags, sources and lost reasons. Retail gets the clothing and shop CRM, Manufacturing the factory one, Distribution wholesale, Services services and Hospitality restaurants and events. Anything else gets the general one. The owner changes all of it later on the CRM setup page (`/crm/setup`), with ready CRMs for eight kinds of business.

A preset is only a starting point. The owner can add or remove apps on the same page before the workspace opens. `DEFAULT_INDUSTRY` is suggested first. Every app in its set works today, so a new company doesn't start with unfinished apps.

## Lifecycle

| Action        | What happens                                                                                                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Install**   | `resolveSelection` adds missing dependencies. `installOrder` sorts dependencies before the apps that need them. A `tenant_modules` row is created or enabled, and each module's `install` hook runs (it is idempotent and seeds defaults). The action is audited |
| **Setup**     | The same as install, for the whole selection. Launcher positions follow the order in which the apps were chosen, with each dependency before the app that needs it                                                                                               |
| **Uninstall** | Refused for core apps, and refused with `409` plus `details.dependents` while an installed app needs it. Otherwise the row is disabled and **data is kept**, so reinstalling brings it back                                                                      |
| **Reorder**   | `PUT /modules/order` sets the company default order. `PUT /me/preferences { appOrder }` sets a personal order, which takes precedence on that user's home screen                                                                                                 |

Uninstalling changes behavior, not data. Route gating (`requireModules`) answers `403 module_not_installed` for a disabled app, and its bridges stop reacting to events.

## Bridges

Integration code lives in [`apps/api/src/modules/bridges.ts`](../apps/api/src/modules/bridges.ts), not inside modules:

| Bridge             | Needs                        | Behavior                                                                                                                                      |
| ------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `sale_stock`       | Sales and Inventory          | `sale.confirmed` creates a delivery for storable lines. Validating it marks the order delivered. Cancelling the order cancels open deliveries |
| `purchase_stock`   | Purchase and Inventory       | `purchase.confirmed` creates a receipt. Validating it marks the order received                                                                |
| `sale_account`     | Sales and Accounting         | `POST /sales/orders/:id/invoice` creates a draft customer invoice from the order                                                              |
| `purchase_account` | Purchase and Accounting      | `POST /purchase/orders/:id/bill` creates a draft vendor bill                                                                                  |
| `sale_crm`         | CRM and Sales                | `POST /crm/leads/:id/quotation` creates a quotation, and the customer too if needed. `sale.confirmed` on that quotation wins the deal         |
| `pos_account`      | Point of Sale and Accounting | Each counter sale becomes a posted invoice, paid in cash or by bank, for the customer or a "Walk-in customer" contact                         |

Event handlers run inside the publisher's transaction (see [ARCHITECTURE.md](ARCHITECTURE.md)).

## Adding a module

Using "helpdesk" as the example:

1. **Catalog.** In `catalog.ts`, set `status: 'available'` and list the real dependencies and features.
2. **Schema.** Create `apps/api/src/db/schema/helpdesk.ts`:
   - give every table `tenantId()`, `unique(tenant_id, id)` and composite foreign keys;
   - export it from `schema/index.ts`.
3. **Migration.**
   - Run `npm run db:generate` and review the SQL.
   - Add a hand-written migration with `select oboo_apply_tenant_rls();`.
4. **Server module.** Create `apps/api/src/modules/helpdesk/index.ts`:

   ```ts
   export const helpdeskModule: ServerModule = {
     key: 'helpdesk',
     requires: ['helpdesk'],
     install: async (tx, ctx) => { /* seed default teams/stages, idempotently */ },
     routes(app) {
       app.get('/helpdesk/tickets', { preHandler: requirePermission('helpdesk.read') }, (req) =>
         inTenant(req, (tx, ctx) => /* always filter by ctx.tenantId */),
       );
     },
   };
   ```

   Then register it in `modules/index.ts`.

5. **Validation.** Put request schemas in `packages/shared/src/schemas.ts`, so the web forms reuse them.
6. **Permissions.** Use `helpdesk.read` and `helpdesk.write`. System roles pick them up automatically through wildcards. Check that the `user` role gets the access you intend in `permissions.ts`.
7. **Integrations.** Add a bridge with `requires: ['helpdesk', 'sales']` (for example). Don't import another module's internals.
8. **Web.**
   - Add the pages under `apps/web/src/pages/helpdesk/`.
   - Add a route in `App.tsx` wrapped in `<ModuleGate module="helpdesk">`.
   - Add its path to `ROUTES` in `lib/apps.ts`.
   - Every module key needs an icon in `components/AppIcon.tsx`. The 13 current modules have one; draw your own for a new module.
   - The sign-up page shows every module too. In `pages/start/look.ts`, choose its group and its person.
   - Its pale colour is in `APP_TINT` (`lib/apps.ts`). What its tile on the home screen says is in `TILE_TEXT` (`pages/home/Apps.tsx`), and the figure comes from `appFigures` in the API's `core/dashboard.ts`.
   - The homepage shows every module. In `pages/landing/AppsSection.tsx`, add what people use today instead (`BEFORE`) and a thread colour, and put a drawing of it in `landing/art/before/<key>.svg`.
9. **Tests.**
   - API tests for each workflow, for permissions (viewer can't write) and for tenant isolation.
   - The global RLS test will fail if a table is missing its policy.
10. **Docs.** Update this file, [API.md](API.md), [DATABASE.md](DATABASE.md) and the changelog.
